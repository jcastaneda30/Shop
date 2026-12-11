/** Values the CDK app reads from context (`cdk.json` defaults, or `-c key=value` in CI). */
export interface DeployConfig {
  apiDomainName: string;
  appDomainName: string;
  certificateArn: string;
  /** Payment gateway sandbox base URL. Comes from a GitHub variable so its name stays out of the repo. */
  paymentGatewayBaseUrl: string;
  /** Host of `paymentGatewayBaseUrl`, for the frontend CSP. */
  paymentGatewayApiDomain: string;
  /** Path to the built SPA. Only set when deploying, so tests and synth need no build. */
  frontendDist?: string;
}

const REQUIRED = ['apiDomainName', 'appDomainName', 'certificateArn', 'paymentGatewayBaseUrl'] as const;

/** Reads and validates the context, reporting every problem at once. */
export function readDeployConfig(get: (key: string) => unknown): DeployConfig {
  const problems: string[] = [];
  const value = (key: string): string => {
    const raw = get(key);
    return typeof raw === 'string' ? raw.trim() : '';
  };

  const [apiDomainName, appDomainName, certificateArn, paymentGatewayBaseUrl] = REQUIRED.map((key) => {
    const found = value(key);
    if (!found) problems.push(`Missing context value "${key}" (pass it with -c ${key}=...)`);
    return found;
  });

  let paymentGatewayApiDomain = '';
  if (paymentGatewayBaseUrl) {
    if (!URL.canParse(paymentGatewayBaseUrl)) {
      problems.push('paymentGatewayBaseUrl must be a valid URL');
    } else {
      const url = new URL(paymentGatewayBaseUrl);
      if (url.protocol !== 'https:') problems.push('paymentGatewayBaseUrl must use https');
      // Guards against charging real cards by mistake, like the backend's config does.
      if (!paymentGatewayBaseUrl.toLowerCase().includes('sandbox')) {
        problems.push('paymentGatewayBaseUrl must point to the sandbox');
      }
      paymentGatewayApiDomain = url.host;
    }
  }

  if (problems.length > 0) throw new Error(`Invalid deploy configuration:\n- ${problems.join('\n- ')}`);

  return {
    apiDomainName,
    appDomainName,
    certificateArn,
    paymentGatewayBaseUrl,
    paymentGatewayApiDomain,
    frontendDist: value('frontendDist') || undefined,
  };
}
