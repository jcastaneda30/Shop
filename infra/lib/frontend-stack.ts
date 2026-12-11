import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import * as path from 'node:path';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as s3deploy from 'aws-cdk-lib/aws-s3-deployment';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';

export interface FrontendStackProps extends cdk.StackProps {
  /** Host of the backend API, e.g. api.example.com (no scheme). */
  apiDomain: string;
  /** Host of the images CDN, e.g. images.example.com (no scheme). */
  imagesDomain: string;
  /** Host of the payment gateway sandbox API, e.g. sandbox.payment-gateway.example (no scheme). */
  paymentGatewayApiDomain: string;
  /**
   * Optional custom domain and its ACM certificate ARN (must live in us-east-1). CloudFront only
   * enforces the TLS 1.2 minimum with a custom certificate; the default *.cloudfront.net
   * certificate always allows TLS 1.0.
   */
  customDomain?: { domainName: string; certificateArn: string };
  /** Built SPA (frontend/dist) to publish. Without it the stack publishes nothing, so tests and synth need no build. */
  siteContentPath?: string;
}

const HOST_PATTERN = /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:\d+)?$/i;

function assertHost(name: string, value: string): void {
  // A token (e.g. another stack's distribution domain) is only known at deploy time.
  if (cdk.Token.isUnresolved(value)) return;
  if (!HOST_PATTERN.test(value)) {
    throw new Error(`${name} must be a bare host name without scheme or path, got "${value}"`);
  }
}

export function buildCsp(props: FrontendStackProps): string {
  return [
    `default-src 'self'`,
    `img-src 'self' https://${props.imagesDomain}`,
    `connect-src 'self' https://${props.apiDomain} https://${props.paymentGatewayApiDomain}`,
    // Radix Dialog (react-remove-scroll) injects a <style> tag at runtime for the scroll lock.
    `style-src 'self' 'unsafe-inline'`,
    `script-src 'self'`,
    `font-src 'self'`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    `frame-ancestors 'none'`,
  ].join('; ');
}

export class FrontendStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: FrontendStackProps) {
    super(scope, id, props);

    assertHost('apiDomain', props.apiDomain);
    assertHost('imagesDomain', props.imagesDomain);
    assertHost('paymentGatewayApiDomain', props.paymentGatewayApiDomain);

    const bucket = new s3.Bucket(this, 'SiteBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });

    const headers = this.headersPolicy('SecurityHeaders', props, 'no-cache');
    const assetHeaders = this.headersPolicy(
      'AssetsHeaders',
      props,
      'public, max-age=31536000, immutable',
    );

    const noCache = new cloudfront.CachePolicy(this, 'IndexNoCache', {
      minTtl: cdk.Duration.seconds(0),
      defaultTtl: cdk.Duration.seconds(0),
      maxTtl: cdk.Duration.seconds(0),
    });

    // S3 origin with Origin Access Control (the bucket stays private).
    const origin = origins.S3BucketOrigin.withOriginAccessControl(bucket);

    const distribution = new cloudfront.Distribution(this, 'Distribution', {
      defaultRootObject: 'index.html',
      ...(props.customDomain && {
        minimumProtocolVersion: cloudfront.SecurityPolicyProtocol.TLS_V1_2_2021,
        domainNames: [props.customDomain.domainName],
        certificate: acm.Certificate.fromCertificateArn(
          this,
          'Certificate',
          props.customDomain.certificateArn,
        ),
      }),
      httpVersion: cloudfront.HttpVersion.HTTP2_AND_3,
      defaultBehavior: {
        origin,
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        allowedMethods: cloudfront.AllowedMethods.ALLOW_GET_HEAD,
        // index.html (and the SPA fallback) must never be cached: it points at hashed assets.
        cachePolicy: noCache,
        responseHeadersPolicy: headers,
        compress: true,
      },
      additionalBehaviors: {
        // Vite emits content-hashed files under /assets/*; safe to cache for a year.
        '/assets/*': {
          origin,
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          allowedMethods: cloudfront.AllowedMethods.ALLOW_GET_HEAD,
          cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
          responseHeadersPolicy: assetHeaders,
          compress: true,
        },
      },
      // Client-side routes (/products/:id) are not S3 keys: serve the SPA instead of the S3 error.
      errorResponses: [403, 404].map((httpStatus) => ({
        httpStatus,
        responseHttpStatus: 200,
        responsePagePath: '/index.html',
        ttl: cdk.Duration.seconds(0),
      })),
    });

    if (props.siteContentPath) this.publish(props.siteContentPath, bucket, distribution);

    new cdk.CfnOutput(this, 'AppUrl', { value: `https://${distribution.distributionDomainName}` });
    new cdk.CfnOutput(this, 'BucketName', { value: bucket.bucketName });
    new cdk.CfnOutput(this, 'DistributionId', { value: distribution.distributionId });
  }

  /**
   * Uploads the hashed assets first and index.html last, so a new index.html never points at
   * missing files. Old assets are kept: a tab opened before the deploy may still request them.
   */
  private publish(dist: string, bucket: s3.Bucket, distribution: cloudfront.Distribution): void {
    const assets = new s3deploy.BucketDeployment(this, 'SiteAssets', {
      sources: [s3deploy.Source.asset(path.join(dist, 'assets'))],
      destinationBucket: bucket,
      destinationKeyPrefix: 'assets/',
      prune: false,
      cacheControl: [s3deploy.CacheControl.fromString('public, max-age=31536000, immutable')],
    });
    const site = new s3deploy.BucketDeployment(this, 'SiteIndex', {
      sources: [s3deploy.Source.asset(dist, { exclude: ['assets/**'] })],
      destinationBucket: bucket,
      // Excluded keys are also left alone by the prune.
      exclude: ['assets/*'],
      prune: true,
      cacheControl: [s3deploy.CacheControl.fromString('no-cache')],
      distribution,
      distributionPaths: ['/index.html'],
    });
    site.node.addDependency(assets);
  }

  /** Security headers plus an explicit Cache-Control for the browser. */
  private headersPolicy(id: string, props: FrontendStackProps, cacheControl: string) {
    return new cloudfront.ResponseHeadersPolicy(this, id, {
      securityHeadersBehavior: {
        strictTransportSecurity: {
          accessControlMaxAge: cdk.Duration.days(730),
          includeSubdomains: true,
          override: true,
        },
        contentTypeOptions: { override: true },
        frameOptions: { frameOption: cloudfront.HeadersFrameOption.DENY, override: true },
        referrerPolicy: {
          referrerPolicy: cloudfront.HeadersReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN,
          override: true,
        },
        contentSecurityPolicy: { contentSecurityPolicy: buildCsp(props), override: true },
      },
      customHeadersBehavior: {
        customHeaders: [
          { header: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()', override: true },
          { header: 'Cache-Control', value: cacheControl, override: true },
        ],
      },
    });
  }
}
