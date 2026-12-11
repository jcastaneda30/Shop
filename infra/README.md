# Shop infrastructure (AWS CDK)

TypeScript CDK app with two stacks: `ShopBackendStack` (`lib/backend-stack.ts`) and `ShopFrontendStack` (`lib/frontend-stack.ts`). GitHub Actions deploys them from `main` after every test job passes (`.github/workflows/ci.yml`); nobody deploys from a laptop. Design: [docs/superpowers/specs/2026-12-10-aws-deploy-design.md](../docs/superpowers/specs/2026-12-10-aws-deploy-design.md).

## Backend architecture

```text
Payment gateway ──POST /payment-events──┐
Browser ──HTTPS── api.shop.jaider.dev ──┤
                                        ▼
                         API Gateway HTTP API (custom domain, ACM cert)
                          ├─ POST /payment-events ─► SQS payment-events ─(5 receives)─► DLQ
                          └─ $default ─► VPC Link ─► Cloud Map ─► ECS Fargate task (NestJS :3000)
                                                                   └─► RDS PostgreSQL 17 (isolated subnet)
Browser ──HTTPS── <id>.cloudfront.net ─► CloudFront ─► S3 product images
```

- No NAT gateway: tasks run in public subnets with a public IP for outbound calls; their security group accepts only the VPC Link on port 3000.
- Each new task runs `prisma migrate deploy` in a `migrate` container first; the API container starts only if it succeeds, and the ECS circuit breaker rolls back a failed deployment.
- One database user for migrations and the API (known trade-off: a data-only user needs an extra SQL step and secret).
- Rough cost: 35–40 USD/month (Fargate ~18, RDS ~14, public IPv4 ~3.6, the rest under 3).

## CI deploy setup (done once, 2026-12-10)

- Account `666809319313`, `us-east-1`, `cdk bootstrap` done.
- IAM role `shop-github-deploy`, trusted through GitHub OIDC only for this repo's `production` environment; it may only assume the `cdk-hnb659fds-*` roles. GitHub sends the `sub` claim with the owner and repository IDs, so the trust condition is `repo:jcastaneda30@119982731/Shop@1490084304:environment:production` (a recreated repository with the same name gets another ID and cannot use the role).
- Secrets Manager secret `shop/payment-gateway` with `PAYMENT_GATEWAY_PUBLIC_KEY`, `PAYMENT_GATEWAY_PRIVATE_KEY`, `PAYMENT_GATEWAY_INTEGRITY_SECRET`, `PAYMENT_GATEWAY_EVENTS_SECRET` (created by hand, never in code).
- GitHub environment `production` (branch `main`) variables: `AWS_REGION`, `AWS_DEPLOY_ROLE_ARN`, `CERTIFICATE_ARN`, `PAYMENT_GATEWAY_BASE_URL` (the gateway sandbox base URL), `API_DOMAIN_NAME` (`api.shop.jaider.dev`).

## After the first backend deploy (once)

The deploy job prints the stack outputs.

1. In Cloudflare, add `api.shop` CNAME → `ApiDomainTarget`, proxy **DNS only**. Check: `curl https://api.shop.jaider.dev/health`.
2. In CloudShell (`us-east-1`), run the `SeedCommand` output to load the products.
3. In the payment gateway's sandbox dashboard, set the events URL to `https://api.shop.jaider.dev/payment-events` (no trailing slash).

## After the first frontend deploy (once)

The `deploy-frontend` job runs after `deploy-backend` (its CSP needs the images domain from the backend stack). It builds `frontend/` with `VITE_API_URL=https://$API_DOMAIN_NAME`, uploads the hashed `assets/` first (kept across deploys) and `index.html` last, then invalidates `/index.html`.

1. In Cloudflare, add `shop` CNAME → the host of the `AppUrl` output (`<id>.cloudfront.net`), proxy **DNS only**.
2. Open `https://shop.jaider.dev`, buy with a sandbox card and check the console has no CSP errors.

Tear down from CloudShell with `npx cdk destroy --all` (same context values). The images bucket is retained and the database leaves a final snapshot.

## Commands

```bash
npm install
npm test          # Jest: assertions plus a snapshot of the template
npm run build     # tsc --noEmit (type check only)
npx cdk synth \
  -c certificateArn=arn:aws:acm:us-east-1:111111111111:certificate/00000000-0000-0000-0000-000000000000 \
  -c paymentGatewayBaseUrl=https://sandbox.example.test/v1 \
  -c apiDomainName=api.example.test
```

`synth` and the tests need no AWS credentials: the account's availability zones are pinned in `cdk.json`. `appDomainName` defaults to the value in `cdk.json`. TypeScript 7 has no JS compiler API, so ts-jest and ts-node do not work: Jest transpiles with Babel (same as `frontend/`) and `cdk` runs the app through `tsx` (see `cdk.json`). `tsc` only type-checks. If the snapshot changes on purpose, run `npx jest -u`.

## CDK context (`-c key=value`), read by `lib/deploy-config.ts`

| Key | Required | Meaning |
| --- | --- | --- |
| `certificateArn` | yes | ACM certificate (us-east-1) covering both domains |
| `paymentGatewayBaseUrl` | yes | Payment gateway sandbox base URL (`https`, must contain `sandbox`). Its host goes in the frontend CSP `connect-src` |
| `apiDomainName` | yes | API custom domain (`api.shop.jaider.dev`), from the GitHub variable `API_DOMAIN_NAME`. The frontend build uses `https://<apiDomainName>` as `VITE_API_URL` |
| `appDomainName` | default in `cdk.json` | `shop.jaider.dev` |
| `frontendDist` | deploy only | Path to the built SPA |

The frontend CSP gets the API host from `apiDomainName` and the images host from the backend stack's images distribution.

Hosts are bare names, no scheme. Outputs: `AppUrl`, `BucketName`, `DistributionId`.

Note: without a custom certificate, CloudFront serves the default `*.cloudfront.net` certificate, whose minimum TLS version is fixed at 1.0. TLS 1.2+ (`TLSv1.2_2021`) is enforced only when `domainName` and `certificateArn` are given.

## Caching

`index.html` (default behavior and the 403/404 SPA fallback): `no-cache`, cache TTL 0. `/assets/*`: `public, max-age=31536000, immutable` (Vite content-hashes these files).

## CSP decision: `style-src 'unsafe-inline'`

Checked against `frontend/dist`: the built `index.html` has no inline `<style>`, `<script>` or `style=` attributes, and Tailwind 4 emits a single external CSS file, so Tailwind alone does not need it. React's `style={{ transform }}` in the product gallery sets styles through the CSSOM, which CSP does not block. However the bundle includes `react-style-singleton` (pulled in by the Radix Dialog scroll lock, `react-remove-scroll`), which creates a `<style>` element at runtime when the checkout modal opens. Without `'unsafe-inline'` that is blocked and the scroll lock breaks. Nonces are not possible on a static CloudFront origin, so `style-src 'self' 'unsafe-inline'` is kept. `script-src` stays `'self'` (no inline scripts).
