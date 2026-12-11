import * as path from 'node:path';
import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as ec2 from 'aws-cdk-lib/aws-ec2';
import * as rds from 'aws-cdk-lib/aws-rds';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as s3deploy from 'aws-cdk-lib/aws-s3-deployment';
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
