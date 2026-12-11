#!/usr/bin/env node
import * as path from 'node:path';
import * as cdk from 'aws-cdk-lib';
import { BackendStack } from '../lib/backend-stack';
import { readDeployConfig } from '../lib/deploy-config';
import { FrontendStack } from '../lib/frontend-stack';

const app = new cdk.App();
const config = readDeployConfig((key) => app.node.tryGetContext(key));
const env = { account: '666809319313', region: 'us-east-1' };

const backend = new BackendStack(app, 'ShopBackendStack', {
  env,
  apiDomainName: config.apiDomainName,
  certificateArn: config.certificateArn,
  appOrigin: `https://${config.appDomainName}`,
  paymentGatewayBaseUrl: config.paymentGatewayBaseUrl,
  paymentGatewaySecretName: 'shop/payment-gateway',
});

new FrontendStack(app, 'ShopFrontendStack', {
  env,
  apiDomain: config.apiDomainName,
  imagesDomain: backend.imagesDomainName,
  paymentGatewayApiDomain: config.paymentGatewayApiDomain,
  customDomain: { domainName: config.appDomainName, certificateArn: config.certificateArn },
  siteContentPath: config.frontendDist && path.resolve(config.frontendDist),
});
