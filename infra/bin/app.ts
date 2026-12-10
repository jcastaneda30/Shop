#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib';
import { FrontendStack } from '../lib/frontend-stack';

const app = new cdk.App();

const domainName = app.node.tryGetContext('domainName') as string | undefined;
const certificateArn = app.node.tryGetContext('certificateArn') as string | undefined;
if (Boolean(domainName) !== Boolean(certificateArn)) {
  throw new Error('Pass both domainName and certificateArn context values, or neither.');
}

// Required context values (cdk synth -c apiDomain=... -c imagesDomain=... -c paymentGatewayApiDomain=...).
// Bare host names, no scheme. The backend stacks are added to this app later.
function requireContext(key: string): string {
  const value = app.node.tryGetContext(key);
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`Missing CDK context value "${key}". Pass it with -c ${key}=<host>.`);
  }
  return value;
}

new FrontendStack(app, 'ShopFrontendStack', {
  apiDomain: requireContext('apiDomain'),
  imagesDomain: requireContext('imagesDomain'),
  paymentGatewayApiDomain: requireContext('paymentGatewayApiDomain'),
  customDomain: domainName && certificateArn ? { domainName, certificateArn } : undefined,
});
