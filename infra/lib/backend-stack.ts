import * as path from 'node:path';
import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as apigwv2 from 'aws-cdk-lib/aws-apigatewayv2';
import * as integrations from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import { Platform } from 'aws-cdk-lib/aws-ecr-assets';
import * as ecs from 'aws-cdk-lib/aws-ecs';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as rds from 'aws-cdk-lib/aws-rds';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as s3deploy from 'aws-cdk-lib/aws-s3-deployment';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import * as servicediscovery from 'aws-cdk-lib/aws-servicediscovery';
import * as sqs from 'aws-cdk-lib/aws-sqs';

export interface BackendStackProps extends cdk.StackProps {
  /** Custom domain of the HTTP API, e.g. api.shop.jaider.dev. */
  apiDomainName: string;
  /** ACM certificate (same region) that covers apiDomainName. */
  certificateArn: string;
  /** Origin allowed by CORS, e.g. https://shop.jaider.dev. */
  appOrigin: string;
  paymentGatewayBaseUrl: string;
  /** Secrets Manager secret created by hand, holding the PAYMENT_GATEWAY_* keys. */
  paymentGatewaySecretName: string;
}

// Characters that would need escaping in a postgresql:// URL, plus the ones RDS refuses.
const URL_UNSAFE_CHARACTERS = ` %+~\`#$&*()|[]{}:;<>?!'/@"\\=,^`;

const BACKEND_DIR = path.join(__dirname, '../../backend');
const API_PORT = 3000;
// Region bundle baked into the images. prisma migrate deploy trusts only its first
// certificate, so the database is pinned to that CA (RDS_CA_RSA2048_G1).
const RDS_CA_PATH = '/app/certs/rds-us-east-1-bundle.pem';
const PAYMENT_GATEWAY_SECRET_KEYS = [
  'PAYMENT_GATEWAY_PUBLIC_KEY',
  'PAYMENT_GATEWAY_PRIVATE_KEY',
  'PAYMENT_GATEWAY_INTEGRITY_SECRET',
  'PAYMENT_GATEWAY_EVENTS_SECRET',
] as const;

export class BackendStack extends cdk.Stack {
  /** Domain of the images distribution, for the frontend CSP and IMAGES_BASE_URL. */
  readonly imagesDomainName: string;

  protected readonly vpc: ec2.Vpc;
  protected readonly database: rds.DatabaseInstance;
  protected readonly paymentEvents: sqs.Queue;

  constructor(scope: Construct, id: string, props: BackendStackProps) {
    super(scope, id, props);

    // No NAT gateway (about 33 USD/month): tasks get a public IP for outbound calls,
    // and their security group lets nothing in from the Internet.
    this.vpc = new ec2.Vpc(this, 'Vpc', {
      // The account's AZs are pinned in cdk.json, so synth needs no AWS credentials.
      maxAzs: 2,
      natGateways: 0,
      subnetConfiguration: [
        { name: 'public', subnetType: ec2.SubnetType.PUBLIC },
        { name: 'isolated', subnetType: ec2.SubnetType.PRIVATE_ISOLATED },
      ],
    });

    this.database = new rds.DatabaseInstance(this, 'Database', {
      engine: rds.DatabaseInstanceEngine.postgres({ version: rds.PostgresEngineVersion.VER_17 }),
      instanceType: ec2.InstanceType.of(ec2.InstanceClass.T4G, ec2.InstanceSize.MICRO),
      vpc: this.vpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_ISOLATED },
      databaseName: 'shop',
      caCertificate: rds.CaCertificate.RDS_CA_RSA2048_G1,
      credentials: rds.Credentials.fromGeneratedSecret('shop', {
        excludeCharacters: URL_UNSAFE_CHARACTERS,
      }),
      allocatedStorage: 20,
      storageType: rds.StorageType.GP3,
      storageEncrypted: true,
      multiAz: false,
      publiclyAccessible: false,
      backupRetention: cdk.Duration.days(1),
      deletionProtection: false,
      removalPolicy: cdk.RemovalPolicy.SNAPSHOT,
    });

    const deadLetters = new sqs.Queue(this, 'PaymentEventsDlq', {
      queueName: 'payment-events-dlq',
      encryption: sqs.QueueEncryption.SQS_MANAGED,
      retentionPeriod: cdk.Duration.days(14),
    });
    this.paymentEvents = new sqs.Queue(this, 'PaymentEvents', {
      queueName: 'payment-events',
      encryption: sqs.QueueEncryption.SQS_MANAGED,
      deadLetterQueue: { queue: deadLetters, maxReceiveCount: 5 },
    });

    this.imagesDomainName = this.createImages();

    const { service, securityGroup, cluster, logGroup } = this.createService(props);
    this.createSeedTask(cluster, securityGroup, logGroup);
    this.createApi(props, service, securityGroup);
  }

  /** The RDS secret's fields as separate variables; the backend builds DATABASE_URL from them. */
  private databaseSecrets(): Record<string, ecs.Secret> {
    // The secret always exists: the instance was created with a generated secret.
    const secret = this.database.secret!;
    return {
      DB_HOST: ecs.Secret.fromSecretsManager(secret, 'host'),
      DB_PORT: ecs.Secret.fromSecretsManager(secret, 'port'),
      DB_USERNAME: ecs.Secret.fromSecretsManager(secret, 'username'),
      DB_PASSWORD: ecs.Secret.fromSecretsManager(secret, 'password'),
      DB_NAME: ecs.Secret.fromSecretsManager(secret, 'dbname'),
    };
  }

  private image(target: string): ecs.ContainerImage {
    return ecs.ContainerImage.fromAsset(BACKEND_DIR, { target, platform: Platform.LINUX_AMD64 });
  }

  private taskDefinition(id: string): ecs.FargateTaskDefinition {
    return new ecs.FargateTaskDefinition(this, id, {
      cpu: 512,
      memoryLimitMiB: 1024,
      runtimePlatform: {
        operatingSystemFamily: ecs.OperatingSystemFamily.LINUX,
        cpuArchitecture: ecs.CpuArchitecture.X86_64,
      },
    });
  }

  private createService(props: BackendStackProps) {
    const cluster = new ecs.Cluster(this, 'Cluster', { vpc: this.vpc });
    const namespace = new servicediscovery.PrivateDnsNamespace(this, 'Namespace', {
      name: 'shop.internal',
      vpc: this.vpc,
    });
    const logGroup = new logs.LogGroup(this, 'Logs', {
      retention: logs.RetentionDays.TWO_WEEKS,
      // Kept when a failed deploy rolls the stack back, so its errors can still be read.
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });
    const gatewaySecret = secretsmanager.Secret.fromSecretNameV2(
      this,
      'PaymentGatewaySecret',
      props.paymentGatewaySecretName,
    );
    const sharedEnvironment = { DB_SSL_ROOT_CERT: RDS_CA_PATH, AWS_REGION: this.region };

    const taskDefinition = this.taskDefinition('ApiTask');
    // Runs `prisma migrate deploy` before every new task; the API starts only if it succeeds.
    const migrate = taskDefinition.addContainer('migrate', {
      image: this.image('migrate'),
      essential: false,
      environment: sharedEnvironment,
      secrets: this.databaseSecrets(),
      logging: ecs.LogDrivers.awsLogs({ logGroup, streamPrefix: 'migrate' }),
    });
    const api = taskDefinition.addContainer('api', {
      image: this.image('runtime'),
      essential: true,
      environment: {
        ...sharedEnvironment,
        PORT: String(API_PORT),
        CORS_ORIGIN: props.appOrigin,
        PAYMENT_GATEWAY_BASE_URL: props.paymentGatewayBaseUrl,
        IMAGES_BASE_URL: `https://${this.imagesDomainName}`,
        PAYMENT_EVENTS_QUEUE_URL: this.paymentEvents.queueUrl,
        BASE_FEE_IN_CENTS: '300000',
        DELIVERY_FEE_IN_CENTS: '1000000',
        TRANSACTION_TTL_MINUTES: '15',
        // 1000 ms is a local-development value; once a minute is enough in production.
        STOCK_RELEASE_INTERVAL_MS: '60000',
      },
      secrets: {
        ...this.databaseSecrets(),
        ...Object.fromEntries(
          PAYMENT_GATEWAY_SECRET_KEYS.map((key) => [key, ecs.Secret.fromSecretsManager(gatewaySecret, key)]),
        ),
      },
      portMappings: [{ containerPort: API_PORT }],
      healthCheck: {
        command: ['CMD-SHELL', `wget -qO- http://localhost:${API_PORT}/health || exit 1`],
        startPeriod: cdk.Duration.seconds(30),
      },
      logging: ecs.LogDrivers.awsLogs({ logGroup, streamPrefix: 'api' }),
    });
    api.addContainerDependencies({ container: migrate, condition: ecs.ContainerDependencyCondition.SUCCESS });
    this.paymentEvents.grantConsumeMessages(taskDefinition.taskRole);

    const securityGroup = new ec2.SecurityGroup(this, 'ServiceSecurityGroup', {
      vpc: this.vpc,
      description: 'API tasks: inbound only from the API Gateway VPC Link',
      allowAllOutbound: true,
    });
    const service = new ecs.FargateService(this, 'Service', {
      cluster,
      taskDefinition,
      desiredCount: 1,
      assignPublicIp: true,
      vpcSubnets: { subnetType: ec2.SubnetType.PUBLIC },
      securityGroups: [securityGroup],
      circuitBreaker: { rollback: true },
      minHealthyPercent: 100,
      cloudMapOptions: {
        name: 'api',
        cloudMapNamespace: namespace,
        dnsRecordType: servicediscovery.DnsRecordType.SRV,
        container: api,
        containerPort: API_PORT,
      },
    });
    this.database.connections.allowDefaultPortFrom(securityGroup);
    return { service, securityGroup, cluster, logGroup };
  }

  /** One-off task that loads the dummy products. Not run on deploy: it would reset the stock. */
  private createSeedTask(cluster: ecs.Cluster, securityGroup: ec2.SecurityGroup, logGroup: logs.LogGroup): void {
    const taskDefinition = this.taskDefinition('SeedTask');
    taskDefinition.addContainer('seed', {
      image: this.image('seed'),
      environment: { DB_SSL_ROOT_CERT: RDS_CA_PATH },
      secrets: this.databaseSecrets(),
      logging: ecs.LogDrivers.awsLogs({ logGroup, streamPrefix: 'seed' }),
    });
    const subnets = this.vpc.publicSubnets.map((subnet) => subnet.subnetId);
    new cdk.CfnOutput(this, 'SeedCommand', {
      description: 'Run once from CloudShell after the first deploy',
      value: cdk.Fn.join('', [
        'aws ecs run-task --cluster ',
        cluster.clusterName,
        ' --task-definition ',
        taskDefinition.family,
        ' --launch-type FARGATE --network-configuration "awsvpcConfiguration={subnets=[',
        cdk.Fn.join(',', subnets),
        '],securityGroups=[',
        securityGroup.securityGroupId,
        '],assignPublicIp=ENABLED}"',
      ]),
    });
  }

  private createApi(props: BackendStackProps, service: ecs.FargateService, serviceSecurityGroup: ec2.SecurityGroup): void {
    const vpcLinkSecurityGroup = new ec2.SecurityGroup(this, 'VpcLinkSecurityGroup', {
      vpc: this.vpc,
      description: 'API Gateway VPC Link',
      allowAllOutbound: true,
    });
    serviceSecurityGroup.addIngressRule(vpcLinkSecurityGroup, ec2.Port.tcp(API_PORT), 'API Gateway VPC Link');
    const vpcLink = new apigwv2.VpcLink(this, 'VpcLink', {
      vpc: this.vpc,
      subnets: { subnetType: ec2.SubnetType.PUBLIC },
      securityGroups: [vpcLinkSecurityGroup],
    });

    // The service is always registered in Cloud Map (cloudMapOptions above).
    const cloudMapService = service.cloudMapService!;
    const httpApi = new apigwv2.HttpApi(this, 'HttpApi', {
      createDefaultStage: false,
      defaultIntegration: new integrations.HttpServiceDiscoveryIntegration('Backend', cloudMapService, { vpcLink }),
    });
    // The webhook goes straight to the queue; the backend verifies the checksum when it consumes it.
    httpApi.addRoutes({
      path: '/payment-events',
      methods: [apigwv2.HttpMethod.POST],
      integration: new integrations.HttpSqsIntegration('PaymentEventsQueue', { queue: this.paymentEvents }),
    });

    const domainName = new apigwv2.DomainName(this, 'ApiDomain', {
      domainName: props.apiDomainName,
      certificate: acm.Certificate.fromCertificateArn(this, 'Certificate', props.certificateArn),
    });
    new apigwv2.HttpStage(this, 'DefaultStage', {
      httpApi,
      stageName: '$default',
      autoDeploy: true,
      throttle: { rateLimit: 50, burstLimit: 100 },
      domainMapping: { domainName },
    });

    new cdk.CfnOutput(this, 'ApiEndpoint', { value: httpApi.apiEndpoint });
    new cdk.CfnOutput(this, 'ApiDomainTarget', {
      description: 'Cloudflare CNAME target for the API domain (DNS only)',
      value: domainName.regionalDomainName,
    });
  }

  /** Private bucket behind CloudFront, preloaded with the seed images. Returns the CDN domain. */
  private createImages(): string {
    const bucket = new s3.Bucket(this, 'ImagesBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });
    const distribution = new cloudfront.Distribution(this, 'ImagesDistribution', {
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(bucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
      },
      httpVersion: cloudfront.HttpVersion.HTTP2_AND_3,
    });
    // Same object keys as imageObjectKey() in backend/prisma/seed-data.ts.
    new s3deploy.BucketDeployment(this, 'SeedImages', {
      sources: [s3deploy.Source.asset(path.join(BACKEND_DIR, 'prisma/seed-images'))],
      destinationBucket: bucket,
      destinationKeyPrefix: 'products/',
      prune: false,
      cacheControl: [s3deploy.CacheControl.fromString('public, max-age=31536000, immutable')],
    });
    new cdk.CfnOutput(this, 'ImagesBaseUrl', { value: `https://${distribution.distributionDomainName}` });
    return distribution.distributionDomainName;
  }
}
