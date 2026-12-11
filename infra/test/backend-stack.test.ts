import * as cdk from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { BackendStack } from '../lib/backend-stack';

// No snapshot: the Docker asset hashes change with every backend commit.
const template = Template.fromStack(
  new BackendStack(new cdk.App(), 'TestBackend', {
    env: { account: '111111111111', region: 'us-east-1' },
    apiDomainName: 'api.example.test',
    certificateArn: 'arn:aws:acm:us-east-1:111111111111:certificate/abc',
    appOrigin: 'https://shop.jaider.dev',
    paymentGatewayBaseUrl: 'https://sandbox.example.test/v1',
    paymentGatewaySecretName: 'shop/payment-gateway',
  }),
);

describe('BackendStack: network, database, queue and images', () => {
  it('has no NAT gateway', () => {
    template.resourceCountIs('AWS::EC2::NatGateway', 0);
  });

  it('keeps the database private and encrypted', () => {
    template.hasResourceProperties('AWS::RDS::DBInstance', {
      PubliclyAccessible: false,
      StorageEncrypted: true,
      Engine: 'postgres',
      DBInstanceClass: 'db.t4g.micro',
      MultiAZ: false,
      DBName: 'shop',
    });
  });

  it('pins the RDS CA to the first certificate of the bundle the images ship', () => {
    // prisma migrate deploy trusts only the first certificate of DB_SSL_ROOT_CERT.
    template.hasResourceProperties('AWS::RDS::DBInstance', { CACertificateIdentifier: 'rds-ca-rsa2048-g1' });
  });

  it('generates a URL-safe database password', () => {
    const secrets = template.findResources('AWS::SecretsManager::Secret', {
      Properties: { GenerateSecretString: Match.anyValue() },
    });
    const [secret] = Object.values(secrets);
    const excluded: string = secret.Properties.GenerateSecretString.ExcludeCharacters;
    for (const character of `@/:?#%&=+ "'\\`) expect(excluded).toContain(character);
  });

  it('sends failed payment events to a dead-letter queue after 5 receives', () => {
    template.hasResourceProperties('AWS::SQS::Queue', {
      QueueName: 'payment-events',
      RedrivePolicy: { maxReceiveCount: 5, deadLetterTargetArn: Match.anyValue() },
    });
    template.hasResourceProperties('AWS::SQS::Queue', { QueueName: 'payment-events-dlq' });
  });

  it('keeps the images bucket private behind CloudFront', () => {
    template.hasResourceProperties('AWS::S3::Bucket', {
      PublicAccessBlockConfiguration: {
        BlockPublicAcls: true,
        BlockPublicPolicy: true,
        IgnorePublicAcls: true,
        RestrictPublicBuckets: true,
      },
    });
    template.resourceCountIs('AWS::CloudFront::OriginAccessControl', 1);
  });

  it('uploads the seed images under products/', () => {
    template.hasResourceProperties('Custom::CDKBucketDeployment', {
      DestinationBucketKeyPrefix: 'products/',
      Prune: false,
    });
  });
});

type ContainerDefinition = {
  Name: string;
  Environment?: { Name: string; Value: unknown }[];
  Secrets?: { Name: string }[];
};

/** The container definitions of the API service's task definition (the one with an `api` container). */
function apiTaskContainers(): ContainerDefinition[] {
  const definitions = Object.values(template.findResources('AWS::ECS::TaskDefinition')).map(
    (resource) => resource.Properties.ContainerDefinitions as ContainerDefinition[],
  );
  const api = definitions.find((containers) => containers.some((c) => c.Name === 'api'));
  if (!api) throw new Error('No task definition with an api container');
  return api;
}

describe('BackendStack: service and API', () => {
  it('runs migrations before the API starts', () => {
    template.hasResourceProperties('AWS::ECS::TaskDefinition', {
      ContainerDefinitions: Match.arrayWith([
        Match.objectLike({ Name: 'migrate', Essential: false }),
        Match.objectLike({
          Name: 'api',
          Essential: true,
          DependsOn: [{ ContainerName: 'migrate', Condition: 'SUCCESS' }],
        }),
      ]),
    });
  });

  it('rolls back a failed deployment', () => {
    template.hasResourceProperties('AWS::ECS::Service', {
      DesiredCount: 1,
      DeploymentConfiguration: Match.objectLike({
        DeploymentCircuitBreaker: { Enable: true, Rollback: true },
      }),
    });
  });

  it('passes secrets only as ECS secrets', () => {
    const api = apiTaskContainers().find((c) => c.Name === 'api');
    const secretNames = (api?.Secrets ?? []).map((s) => s.Name);
    const environment = api?.Environment ?? [];
    const secretKeys = [
      'PAYMENT_GATEWAY_PUBLIC_KEY',
      'PAYMENT_GATEWAY_PRIVATE_KEY',
      'PAYMENT_GATEWAY_INTEGRITY_SECRET',
      'PAYMENT_GATEWAY_EVENTS_SECRET',
      'DB_HOST',
      'DB_PORT',
      'DB_USERNAME',
      'DB_PASSWORD',
      'DB_NAME',
    ];

    expect(secretNames).toEqual(expect.arrayContaining(secretKeys));
    expect(environment.map((e) => e.Name)).not.toEqual(expect.arrayContaining([expect.stringMatching(/KEY|SECRET|PASSWORD/)]));
    expect(environment).toEqual(
      expect.arrayContaining([
        { Name: 'DB_SSL_ROOT_CERT', Value: '/app/certs/rds-us-east-1-bundle.pem' },
        { Name: 'CORS_ORIGIN', Value: 'https://shop.jaider.dev' },
      ]),
    );
  });

  it('accepts traffic to the tasks only from the VPC Link', () => {
    // Egress to 0.0.0.0/0 is expected (outbound calls); ingress from it is not.
    const openToWorld = (resource: { Properties?: { SecurityGroupIngress?: unknown; CidrIp?: string } }) =>
      resource.Properties?.CidrIp === '0.0.0.0/0' ||
      JSON.stringify(resource.Properties?.SecurityGroupIngress ?? []).includes('0.0.0.0/0');
    const groups = Object.values(template.findResources('AWS::EC2::SecurityGroup'));
    const ingresses = Object.values(template.findResources('AWS::EC2::SecurityGroupIngress'));
    expect([...groups, ...ingresses].filter(openToWorld)).toEqual([]);
  });

  it('queues payment events straight from API Gateway', () => {
    template.hasResourceProperties('AWS::ApiGatewayV2::Route', { RouteKey: 'POST /payment-events' });
    template.hasResourceProperties('AWS::ApiGatewayV2::Integration', { IntegrationSubtype: 'SQS-SendMessage' });
  });

  it('routes everything else to the service over a VPC Link', () => {
    template.hasResourceProperties('AWS::ApiGatewayV2::Route', { RouteKey: '$default' });
    template.hasResourceProperties('AWS::ApiGatewayV2::Integration', { ConnectionType: 'VPC_LINK' });
  });

  it('throttles the API', () => {
    template.hasResourceProperties('AWS::ApiGatewayV2::Stage', {
      StageName: '$default',
      DefaultRouteSettings: Match.objectLike({ ThrottlingRateLimit: 50, ThrottlingBurstLimit: 100 }),
    });
  });

  it('serves the API on the custom domain', () => {
    template.hasResourceProperties('AWS::ApiGatewayV2::DomainName', { DomainName: 'api.example.test' });
  });

  it('keeps logs for 14 days', () => {
    const groups = Object.values(template.findResources('AWS::Logs::LogGroup'));
    expect(groups.length).toBeGreaterThan(0);
    for (const group of groups) expect(group.Properties.RetentionInDays).toBe(14);
  });

  it('keeps the logs when a failed deploy rolls the stack back', () => {
    for (const group of Object.values(template.findResources('AWS::Logs::LogGroup'))) {
      expect(group.DeletionPolicy).toBe('Retain');
    }
  });
});
