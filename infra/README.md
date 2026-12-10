# Shop infrastructure (AWS CDK)

TypeScript CDK app. Today it holds the frontend stack (`lib/frontend-stack.ts`); the backend adds its stacks to `bin/app.ts` later. Nothing here is deployed by CI or by these commands.

## Commands

```bash
npm install
npm test          # Jest: assertions plus a snapshot of the template
npm run build     # tsc --noEmit (type check only)
npx cdk synth \
  -c apiDomain=api.example.test \
  -c imagesDomain=images.example.test \
  -c paymentGatewayApiDomain=sandbox.payment-gateway.example
```

`synth` and the tests need no AWS credentials (the stack is environment-agnostic, no lookups). TypeScript 7 has no JS compiler API, so ts-jest and ts-node do not work: Jest transpiles with Babel (same as `frontend/`) and `cdk` runs the app through `tsx` (see `cdk.json`). `tsc` only type-checks. If the snapshot changes on purpose, run `npx jest -u`.

## Frontend stack parameters (CDK context, `-c key=value`)

| Key | Required | Meaning |
| --- | --- | --- |
| `apiDomain` | yes | Backend API host, used in CSP `connect-src` |
| `imagesDomain` | yes | Images CDN host, used in CSP `img-src` |
| `paymentGatewayApiDomain` | yes | Payment gateway sandbox API host, used in CSP `connect-src` (card tokenization calls) |
| `domainName` + `certificateArn` | both or neither | Custom domain and its ACM certificate (us-east-1) |

Hosts are bare names, no scheme. Outputs: `AppUrl`, `BucketName`, `DistributionId`.

Note: without a custom certificate, CloudFront serves the default `*.cloudfront.net` certificate, whose minimum TLS version is fixed at 1.0. TLS 1.2+ (`TLSv1.2_2021`) is enforced only when `domainName` and `certificateArn` are given.

## Caching

`index.html` (default behavior and the 403/404 SPA fallback): `no-cache`, cache TTL 0. `/assets/*`: `public, max-age=31536000, immutable` (Vite content-hashes these files).

## CSP decision: `style-src 'unsafe-inline'`

Checked against `frontend/dist`: the built `index.html` has no inline `<style>`, `<script>` or `style=` attributes, and Tailwind 4 emits a single external CSS file, so Tailwind alone does not need it. React's `style={{ transform }}` in the product gallery sets styles through the CSSOM, which CSP does not block. However the bundle includes `react-style-singleton` (pulled in by the Radix Dialog scroll lock, `react-remove-scroll`), which creates a `<style>` element at runtime when the checkout modal opens. Without `'unsafe-inline'` that is blocked and the scroll lock breaks. Nonces are not possible on a static CloudFront origin, so `style-src 'self' 'unsafe-inline'` is kept. `script-src` stays `'self'` (no inline scripts).
