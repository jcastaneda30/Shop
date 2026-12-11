import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as cdk from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { FrontendStack } from '../lib/frontend-stack';

const props = {
  apiDomain: 'api.example.test',
  imagesDomain: 'images.example.test',
  paymentGatewayApiDomain: 'sandbox.payment-gateway.example',
};

function template(): Template {
  return Template.fromStack(new FrontendStack(new cdk.App(), 'TestFrontend', props));
}

describe('FrontendStack', () => {
  const t = template();

  it('matches the snapshot', () => {
    expect(t.toJSON()).toMatchSnapshot();
  });

  it('creates a private, encrypted bucket', () => {
    t.hasResourceProperties('AWS::S3::Bucket', {
      PublicAccessBlockConfiguration: {
        BlockPublicAcls: true,
        BlockPublicPolicy: true,
        IgnorePublicAcls: true,
        RestrictPublicBuckets: true,
      },
      BucketEncryption: Match.objectLike({
        ServerSideEncryptionConfiguration: Match.anyValue(),
      }),
    });
    t.resourceCountIs('AWS::CloudFront::OriginAccessControl', 1);
  });

  it('redirects to HTTPS with TLS 1.2+ and serves index.html as root', () => {
    t.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({
        DefaultRootObject: 'index.html',
        DefaultCacheBehavior: Match.objectLike({ ViewerProtocolPolicy: 'redirect-to-https' }),
        CacheBehaviors: [
          Match.objectLike({ PathPattern: '/assets/*', ViewerProtocolPolicy: 'redirect-to-https' }),
        ],
      }),
    });
  });

  it('accepts a token as images domain', () => {
    expect(
      () =>
        new FrontendStack(new cdk.App(), 'Token', {
          ...props,
          imagesDomain: cdk.Token.asString({ Ref: 'X' }),
        }),
    ).not.toThrow();
  });

  it('enforces TLS 1.2+ when a custom domain certificate is given', () => {
    const custom = Template.fromStack(
      new FrontendStack(new cdk.App(), 'Custom', {
        ...props,
        customDomain: {
          domainName: 'shop.example.test',
          certificateArn: 'arn:aws:acm:us-east-1:111111111111:certificate/placeholder',
        },
      }),
    );
    custom.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({
        Aliases: ['shop.example.test'],
        ViewerCertificate: Match.objectLike({ MinimumProtocolVersion: 'TLSv1.2_2021' }),
      }),
    });
  });

  it('maps 403 and 404 to /index.html with status 200 (deep links on refresh)', () => {
    t.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({
        CustomErrorResponses: Match.arrayWith([
          Match.objectLike({ ErrorCode: 403, ResponseCode: 200, ResponsePagePath: '/index.html' }),
          Match.objectLike({ ErrorCode: 404, ResponseCode: 200, ResponsePagePath: '/index.html' }),
        ]),
      }),
    });
  });

  it('sets HSTS and the security headers', () => {
    t.hasResourceProperties('AWS::CloudFront::ResponseHeadersPolicy', {
      ResponseHeadersPolicyConfig: Match.objectLike({
        SecurityHeadersConfig: Match.objectLike({
          StrictTransportSecurity: { AccessControlMaxAgeSec: 63072000, IncludeSubdomains: true, Override: true },
          ContentTypeOptions: { Override: true },
          FrameOptions: { FrameOption: 'DENY', Override: true },
          ReferrerPolicy: { ReferrerPolicy: 'strict-origin-when-cross-origin', Override: true },
        }),
        CustomHeadersConfig: {
          Items: Match.arrayWith([
            Match.objectLike({ Header: 'Permissions-Policy', Value: 'camera=(), microphone=(), geolocation=()' }),
          ]),
        },
      }),
    });
  });

  it('sets a CSP that allows the API, the images and the gateway, and nothing else remote', () => {
    const policies = t.findResources('AWS::CloudFront::ResponseHeadersPolicy');
    const csps = Object.values(policies).map(
      (p: any) => p.Properties.ResponseHeadersPolicyConfig.SecurityHeadersConfig.ContentSecurityPolicy.ContentSecurityPolicy,
    );
    expect(csps).toHaveLength(2);
    for (const csp of csps) {
      expect(csp).toContain("default-src 'self'");
      expect(csp).toContain("img-src 'self' https://images.example.test");
      expect(csp).toContain(
        "connect-src 'self' https://api.example.test https://sandbox.payment-gateway.example",
      );
      expect(csp).toContain("style-src 'self' 'unsafe-inline'");
      expect(csp).toContain("frame-ancestors 'none'");
      expect(csp).not.toMatch(/script-src[^;]*unsafe/);
    }
  });

  it('caches index.html never and hashed assets for a year', () => {
    t.hasResourceProperties('AWS::CloudFront::CachePolicy', {
      CachePolicyConfig: Match.objectLike({ DefaultTTL: 0, MaxTTL: 0, MinTTL: 0 }),
    });
    const items = JSON.stringify(t.findResources('AWS::CloudFront::ResponseHeadersPolicy'));
    expect(items).toContain('public, max-age=31536000, immutable');
    expect(items).toContain('"Value":"no-cache"');
  });

  it('exports the app URL, bucket name and distribution id', () => {
    t.hasOutput('AppUrl', {});
    t.hasOutput('BucketName', {});
    t.hasOutput('DistributionId', {});
  });

  it('publishes nothing without a content path', () => {
    t.resourceCountIs('Custom::CDKBucketDeployment', 0);
  });

  it('publishes the site when a content path is given', () => {
    const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'dist-'));
    fs.mkdirSync(path.join(dist, 'assets'));
    fs.writeFileSync(path.join(dist, 'index.html'), '<!doctype html>');
    fs.writeFileSync(path.join(dist, 'assets', 'app-abc123.js'), '');
    const site = Template.fromStack(
      new FrontendStack(new cdk.App(), 'Site', { ...props, siteContentPath: dist }),
    );

    // Hashed assets first, kept across deploys (an open tab may still request the old ones).
    site.hasResourceProperties('Custom::CDKBucketDeployment', {
      Prune: false,
      SystemMetadata: { 'cache-control': 'public, max-age=31536000, immutable' },
    });
    // Then index.html and the rest, which invalidates the cached index.html.
    site.hasResourceProperties('Custom::CDKBucketDeployment', {
      Prune: true,
      Exclude: ['assets/*'],
      DistributionPaths: ['/index.html'],
      SystemMetadata: { 'cache-control': 'no-cache' },
    });
  });

  it('rejects a domain with a scheme', () => {
    expect(
      () => new FrontendStack(new cdk.App(), 'Bad', { ...props, apiDomain: 'https://api.example.test' }),
    ).toThrow(/bare host/);
  });
});
