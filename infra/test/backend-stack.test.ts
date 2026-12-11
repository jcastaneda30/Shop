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
