import { readDeployConfig } from '../lib/deploy-config';

const valid: Record<string, string> = {
  apiDomainName: 'api.shop.jaider.dev',
  appDomainName: 'shop.jaider.dev',
  certificateArn: 'arn:aws:acm:us-east-1:111111111111:certificate/abc',
  paymentGatewayBaseUrl: 'https://sandbox.example.test/v1',
};

const read = (values: Record<string, string>) => readDeployConfig((key) => values[key]);

describe('readDeployConfig', () => {
  it('reads the values and derives the gateway API host', () => {
    const config = read(valid);

    expect(config).toEqual({
      ...valid,
      paymentGatewayApiDomain: 'sandbox.example.test',
      frontendDist: undefined,
    });
  });

  it('rejects a gateway URL without sandbox', () => {
    expect(() => read({ ...valid, paymentGatewayBaseUrl: 'https://production.example.test/v1' })).toThrow(
      /sandbox/,
    );
  });

  it('rejects a gateway URL that is not https', () => {
    expect(() => read({ ...valid, paymentGatewayBaseUrl: 'http://sandbox.example.test/v1' })).toThrow(/https/);
  });

  it('names every missing key', () => {
    expect(() => read({})).toThrow(/certificateArn[\s\S]*paymentGatewayBaseUrl/);
  });
});
