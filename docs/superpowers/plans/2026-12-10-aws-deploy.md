# AWS Deployment from CI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On every push to `main`, run all test suites and, only if they pass, deploy the backend (ECS Fargate behind an HTTP API on `api.shop.jaider.dev`) and then the frontend (CloudFront on `shop.jaider.dev`) with CDK.

**Architecture:** One CDK app in `infra/` with two stacks. `ShopBackendStack` holds the VPC (no NAT), RDS, SQS + DLQ, the images bucket and CDN, an ECS service registered in Cloud Map, and an HTTP API that sends `POST /payment-events` to SQS and everything else to the service over a VPC Link. The existing `ShopFrontendStack` gets the custom domain and publishes `frontend/dist`. GitHub Actions authenticates to AWS with OIDC.

**Tech Stack:** AWS CDK v2 (TypeScript, `aws-cdk-lib`), GitHub Actions, Docker, NestJS 12, Prisma 7 with `@prisma/adapter-pg`, Jest.

**Spec:** [docs/superpowers/specs/2026-12-10-aws-deploy-design.md](../specs/2026-12-10-aws-deploy-design.md)

## Global Constraints

- Account `666809319313`, region `us-east-1`, CDK bootstrap qualifier `hnb659fds` (default).
- Domains: API `api.shop.jaider.dev`, app `shop.jaider.dev`. One ACM certificate covers both; its ARN arrives as CDK context `certificateArn`.
- The payment gateway's name never appears in the repo. Its base URL arrives as CDK context `paymentGatewayBaseUrl` (GitHub variable `PAYMENT_GATEWAY_BASE_URL`), and it must be `https` and contain `sandbox`.
- Payment gateway secrets live in the Secrets Manager secret `shop/payment-gateway` (keys `PAYMENT_GATEWAY_PUBLIC_KEY`, `PAYMENT_GATEWAY_PRIVATE_KEY`, `PAYMENT_GATEWAY_INTEGRITY_SECRET`, `PAYMENT_GATEWAY_EVENTS_SECRET`), referenced by name, never created by CDK.
- No secret value in the repo, the CDK code, the template, or a task definition's plain `Environment`.
- No NAT gateway. RDS in isolated subnets. Task security group: inbound only from the VPC Link security group on 3000.
- Task size 0.5 vCPU / 1 GB, `X86_64` (the GitHub runner builds it natively; ARM would need QEMU emulation), desired count 1.
- Queue `payment-events` with DLQ `payment-events-dlq`, `maxReceiveCount` 5.
- HTTP API stage throttling: rate 50, burst 100.
- Log retention 14 days.
- RDS CA bundle path inside the image: `/app/certs/rds-global-bundle.pem`.
- Node 26 in CI (same as `backend/Dockerfile`).
- Commits follow the repo's style (`feat(backend): …`, `chore(infra): …`, `ci: …`), one branch per task off `develop`, no `Co-Authored-By` trailer.

## Review Focus

1. **The first deploy, before the Cloudflare CNAME exists:** the smoke test must not depend on `api.shop.jaider.dev` resolving. It calls the API's default `execute-api` URL from the stack outputs (Task 6).
2. **A database password with URL-reserved characters:** the generated password excludes them, and the URL helper still percent-encodes user and password (Task 1 test `encodes reserved characters in the credentials`).
3. **A failing migration:** the API container must not start and ECS must roll back. The `api` container depends on `migrate` with condition `SUCCESS`, and the deployment circuit breaker has rollback on (Task 5 test).
4. **Local development and the e2e tests set `DATABASE_URL`:** it must win over `DB_*` variables and be returned unchanged, with no TLS parameters added (Task 1 test `returns DATABASE_URL unchanged when it is set`).
5. **A non-sandbox or non-HTTPS gateway URL in the GitHub variable:** synth must fail before anything deploys (Task 4 test `rejects a gateway URL without sandbox`).

---

## Phase 1 — Backend

### Task 1: Compose the database URL from the RDS secret fields

ECS injects the RDS secret's fields separately. The Node driver (`pg`) and Prisma's schema engine (used by `migrate deploy`) take different TLS parameters, so the helper builds one URL per client.

**Files:**
- Create: `backend/src/shared/infrastructure/config/database-url.ts`
- Test: `backend/src/shared/infrastructure/config/database-url.spec.ts`
- Modify: `backend/src/shared/infrastructure/config/app-config.ts` (line 65, `databaseUrl`)
- Modify: `backend/src/shared/infrastructure/config/app-config.spec.ts`
- Modify: `backend/prisma.config.ts` (`datasource.url`)
- Modify: `backend/prisma/seed.ts` (the `connectionString`)
- Modify: `backend/.env.example` (comment documenting the `DB_*` alternative)

**Interfaces:**
- Produces: `export type DatabaseClient = 'node-pg' | 'schema-engine';` and `export function resolveDatabaseUrl(env: Record<string, string | undefined>, client: DatabaseClient): string | undefined` in `database-url.ts`. It reads `DATABASE_URL`, `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, `DB_NAME` and `DB_SSL_ROOT_CERT`. Task 5 sets these env names.
- `database-url.ts` must import nothing outside `node:` modules: the Dockerfile copies it alone into the `migrate` and `seed` images (Task 2).

- [ ] **Step 1: Write the failing tests** in `database-url.spec.ts`

```ts
import { resolveDatabaseUrl } from './database-url';

const parts = {
  DB_HOST: 'db.internal',
  DB_PORT: '5432',
  DB_USERNAME: 'shop',
  DB_PASSWORD: 'secret',
  DB_NAME: 'shop',
};
const ca = '/app/certs/rds-global-bundle.pem';

describe('resolveDatabaseUrl', () => {
  it('returns DATABASE_URL unchanged when it is set', () => {
    const url = 'postgresql://shop:shop@localhost:5433/shop';
    expect(resolveDatabaseUrl({ ...parts, DATABASE_URL: url, DB_SSL_ROOT_CERT: ca }, 'node-pg')).toBe(url);
  });

  it('returns undefined when neither DATABASE_URL nor every DB_* part is set', () => {
    expect(resolveDatabaseUrl({ ...parts, DB_HOST: undefined }, 'node-pg')).toBeUndefined();
  });

  it('builds a plain URL from the parts when no CA is given', () => {
    expect(resolveDatabaseUrl(parts, 'node-pg')).toBe('postgresql://shop:secret@db.internal:5432/shop');
  });

  it('encodes reserved characters in the credentials', () => {
    expect(resolveDatabaseUrl({ ...parts, DB_USERNAME: 'a@b', DB_PASSWORD: 'p@ss/w:rd#' }, 'node-pg')).toBe(
      'postgresql://a%40b:p%40ss%2Fw%3Ard%23@db.internal:5432/shop',
    );
  });

  it('verifies the server with the CA for the node driver', () => {
    expect(resolveDatabaseUrl({ ...parts, DB_SSL_ROOT_CERT: ca }, 'node-pg')).toBe(
      `postgresql://shop:secret@db.internal:5432/shop?sslmode=verify-full&sslrootcert=${encodeURIComponent(ca)}`,
    );
  });

  it('verifies the server with the CA for the schema engine', () => {
    expect(resolveDatabaseUrl({ ...parts, DB_SSL_ROOT_CERT: ca }, 'schema-engine')).toBe(
      `postgresql://shop:secret@db.internal:5432/shop?sslmode=require&sslaccept=strict&sslcert=${encodeURIComponent(ca)}`,
    );
  });
});
```

- [ ] **Step 2: Run them and see them fail**

Run (in `backend/`): `npm test -- database-url`
Expected: FAIL, `Cannot find module './database-url'`.

- [ ] **Step 3: Implement `resolveDatabaseUrl`** in `database-url.ts`

Trim every value; treat empty as missing. Encode user and password with `encodeURIComponent`. Without `DB_SSL_ROOT_CERT`, add no query string.

- [ ] **Step 4: Run the tests and see them pass**

Run: `npm test -- database-url`
Expected: 6 passed.

- [ ] **Step 5: Use it in `loadAppConfig`**

Add to `app-config.spec.ts`:
- `it('builds databaseUrl from DB_* when DATABASE_URL is absent')`: `validEnv` without `DATABASE_URL`, plus the five `DB_*` parts → `config.databaseUrl === 'postgresql://shop:secret@db.internal:5432/shop'`.
- `it('reports a missing database configuration')`: `validEnv` without `DATABASE_URL` → throws with `DATABASE_URL (or DB_HOST, DB_PORT, DB_USERNAME, DB_PASSWORD, DB_NAME) is required`.

In `app-config.ts`, replace `required('DATABASE_URL')` with `resolveDatabaseUrl(env, 'node-pg')`. When it is `undefined`, push that exact problem message.

Run: `npm test -- app-config`. Expected: all pass, including the existing cases.

- [ ] **Step 6: Use it in `prisma.config.ts` and `prisma/seed.ts`**

- `prisma.config.ts`: `url: resolveDatabaseUrl(process.env, 'schema-engine') ?? ''`, importing from `./src/shared/infrastructure/config/database-url`.
- `seed.ts`: `connectionString: resolveDatabaseUrl(process.env, 'node-pg')`.
- `.env.example`: add a comment under `DATABASE_URL` naming the `DB_*` and `DB_SSL_ROOT_CERT` alternative used in AWS.

Run: `npm run lint && npm test && npm run test:e2e`. Start the stack first with `docker compose up -d --wait`.
Expected: all green. The e2e tests prove that the unchanged `DATABASE_URL` path still migrates and seeds.

- [ ] **Step 7: Commit**

```bash
git add backend/src/shared/infrastructure/config backend/prisma.config.ts backend/prisma/seed.ts backend/.env.example
git commit -m "feat(backend): build the database url from separate parts with tls verification"
```

---

### Task 2: Docker images — RDS CA, migrate helper, seed target

**Files:**
- Modify: `backend/Dockerfile`
- Modify: `backend/.dockerignore`

**Interfaces:**
- Consumes: `database-url.ts` from Task 1.
- Produces: three build targets for Task 5:
  - `runtime`: the default, the API;
  - `migrate`: runs `prisma migrate deploy`;
  - `seed`: new, runs `prisma db seed`.

  All three contain `/app/certs/rds-global-bundle.pem`, readable by the user `node`.

- [ ] **Step 1: Add the CA to the `base` stage**

Add `ADD --chmod=644 https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem /app/certs/rds-global-bundle.pem`. The `--chmod` is required: `ADD` from a URL creates the file with mode 600, which the user `node` cannot read.

- [ ] **Step 2: Copy the helper into `migrate`**

Add `COPY src/shared/infrastructure/config/database-url.ts ./src/shared/infrastructure/config/` next to the other `COPY` lines of the stage.

- [ ] **Step 3: Add the `seed` stage**

Place it after `migrate` and before `runtime`, so the default target stays `runtime`. It contains:
- `FROM base AS seed`;
- `apk add --no-cache openssl`;
- `node_modules` from `build`;
- `package.json`, `prisma.config.ts`;
- `prisma/schema.prisma`, `prisma/seed.ts`, `prisma/seed-data.ts`;
- `src/generated` from `build`;
- the helper from Step 2;
- `USER node`;
- `ENTRYPOINT ["node_modules/.bin/prisma", "db", "seed"]`.

- [ ] **Step 4: Let the seed files into the build context**

In `.dockerignore`, replace `prisma/seed*` with `prisma/seed-images`. The seed scripts are needed; the images are uploaded by CDK, not baked in.

- [ ] **Step 5: Build the three targets and check the CA**

Run (in `backend/`):
```bash
docker build -t shop-backend . && docker build --target migrate -t shop-backend-migrate . && docker build --target seed -t shop-backend-seed .
for i in shop-backend shop-backend-migrate shop-backend-seed; do docker run --rm --entrypoint sh $i -c 'test -r /app/certs/rds-global-bundle.pem && echo ok'; done
```
Expected: three builds succeed, then three `ok`.

- [ ] **Step 6: Run migrate and seed against local Postgres**

Run with `docker compose up -d --wait` first:
```bash
docker run --rm --network host -e DATABASE_URL=postgresql://shop:shop@localhost:5433/shop shop-backend-migrate
docker run --rm --network host -e DATABASE_URL=postgresql://shop:shop@localhost:5433/shop shop-backend-seed
```
Expected: `No pending migrations to apply` (or the list applied), then `Seeded N products.`

- [ ] **Step 7: Commit**

```bash
git add backend/Dockerfile backend/.dockerignore
git commit -m "chore(backend): add the rds ca and a seed image target"
```

---

### Task 3: CI workflow — test jobs

**Files:**
- Create: `.github/workflows/ci.yml`

**Interfaces:**
- Produces: job ids `backend`, `frontend`, `infra`. Task 6 adds `deploy` with `needs: [backend, frontend, infra]`.

- [ ] **Step 1: Write the workflow**

- **Triggers:** `pull_request` to `develop`/`main`, `push` to `develop`/`main`.
- **Permissions:** `permissions: contents: read` at the top level.
- **Each job:** `actions/checkout@v4`, then `actions/setup-node@v4` with `node-version: 26`, `cache: npm`, and `cache-dependency-path: <dir>/package-lock.json`. Each job uses `defaults.run.working-directory` for its folder.
- **`backend`:**
  - `npm ci`;
  - `npm run lint`;
  - `npm test`;
  - `cp .env.example .env`;
  - `docker compose up -d --wait`, which reuses `docker-compose.yml`, including the LocalStack init script and the `shop_test` database;
  - `npm run test:e2e`.
- **`frontend`:** `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.
- **`infra`:** `npm ci`, `npm run build`, `npm test`, then:

  `npx cdk synth -c certificateArn=arn:aws:acm:us-east-1:111111111111:certificate/00000000-0000-0000-0000-000000000000 -c paymentGatewayBaseUrl=https://sandbox.example.test/v1`

  Task 4 makes the infra app need exactly these values. Until then, this step uses the current frontend context.

- [ ] **Step 2: Push the branch and open a PR to `develop`**

Run: `git push -u origin ci/test-workflow && gh pr create --base develop --fill`
Then: `gh pr checks --watch`
Expected: `backend`, `frontend` and `infra` pass. If one fails, fix the cause in this task; the workflow must not skip a suite.

- [ ] **Step 3: Commit** (before the push in Step 2)

```bash
git add .github/workflows/ci.yml
git commit -m "ci: run backend, frontend and infra tests on every push and pull request"
```

---

### Task 4: Deploy config, network, database, queue and images

**Files:**
- Create: `infra/lib/deploy-config.ts`
- Create: `infra/lib/backend-stack.ts` (this task: network, database, queue, images)
- Create: `infra/test/deploy-config.test.ts`
- Create: `infra/test/backend-stack.test.ts`
- Modify: `infra/bin/app.ts`
- Modify: `infra/cdk.json` (context defaults `apiDomainName`, `appDomainName`)
- Modify: `infra/lib/frontend-stack.ts` (`assertHost` skips unresolved tokens)
- Modify: `infra/test/frontend-stack.test.ts` (a token test)

**Interfaces:**
- Produces, in `deploy-config.ts`:
  ```ts
  export interface DeployConfig {
    apiDomainName: string;           // 'api.shop.jaider.dev'
    appDomainName: string;           // 'shop.jaider.dev'
    certificateArn: string;
    paymentGatewayBaseUrl: string;   // https, contains 'sandbox'
    paymentGatewayApiDomain: string; // host of paymentGatewayBaseUrl
    frontendDist?: string;           // path to frontend/dist; only set on deploy (Task 7)
  }
  export function readDeployConfig(get: (key: string) => unknown): DeployConfig;
  ```
- Produces, in `backend-stack.ts`:
  ```ts
  export interface BackendStackProps extends cdk.StackProps {
    apiDomainName: string;
    certificateArn: string;
    appOrigin: string;                 // 'https://shop.jaider.dev'
    paymentGatewayBaseUrl: string;
    paymentGatewaySecretName: string;  // 'shop/payment-gateway'
  }
  export class BackendStack extends cdk.Stack {
    readonly imagesDomainName: string; // token: images distribution domain
  }
  ```
- Stack ids: `ShopBackendStack`, `ShopFrontendStack`. In `bin/app.ts`:
  - the stack environment is pinned to `{ account: '666809319313', region: 'us-east-1' }`;
  - `FrontendStack` gets `apiDomain = apiDomainName`, `imagesDomain = backend.imagesDomainName` and `paymentGatewayApiDomain`;
  - `customDomain` stays unset until Task 7.

- [ ] **Step 1: Write the failing config tests** in `deploy-config.test.ts`

Build a `get` from a plain object. Valid input: `apiDomainName`, `appDomainName`, `certificateArn`, `paymentGatewayBaseUrl: 'https://sandbox.example.test/v1'`.
- `it('reads the values and derives the gateway API host')`: `paymentGatewayApiDomain === 'sandbox.example.test'`, `frontendDist === undefined`.
- `it('rejects a gateway URL without sandbox')`: `paymentGatewayBaseUrl: 'https://production.example.test/v1'` throws `/sandbox/`.
- `it('rejects a gateway URL that is not https')`: `'http://sandbox.example.test/v1'` throws `/https/`.
- `it('names every missing key')`: `{}` throws a message containing `certificateArn` and `paymentGatewayBaseUrl`.

- [ ] **Step 2: Run them and see them fail**

Run (in `infra/`): `npx jest deploy-config`
Expected: FAIL, the module is missing.

- [ ] **Step 3: Implement `readDeployConfig`**, then run `npx jest deploy-config`

Collect every problem before throwing, like `loadAppConfig` does in the backend.
Expected: 4 passed.

- [ ] **Step 4: Write the failing stack tests** in `backend-stack.test.ts`

Use fixed props, `env: { account: '111111111111', region: 'us-east-1' }`, and one shared `Template`. No snapshot: the Docker asset hashes change with every backend commit.
- `it('has no NAT gateway')`: `resourceCountIs('AWS::EC2::NatGateway', 0)`.
- `it('keeps the database private and encrypted')`: `AWS::RDS::DBInstance` has `PubliclyAccessible: false`, `StorageEncrypted: true`, `Engine: 'postgres'`, `DBInstanceClass: 'db.t4g.micro'`, `MultiAZ: false`, `DBName: 'shop'`.
- `it('generates a URL-safe database password')`: the `AWS::SecretsManager::Secret` with `GenerateSecretString` has an `ExcludeCharacters` that contains each of `@/:?#%&=+ "'\`.
- `it('sends failed payment events to a dead-letter queue after 5 receives')`: `AWS::SQS::Queue` with `QueueName: 'payment-events'` and `RedrivePolicy: { maxReceiveCount: 5, deadLetterTargetArn: Match.anyValue() }`, and one with `QueueName: 'payment-events-dlq'`.
- `it('keeps the images bucket private behind CloudFront')`: `PublicAccessBlockConfiguration` all `true`; one `AWS::CloudFront::OriginAccessControl`.
- `it('uploads the seed images under products/')`: `Custom::CDKBucketDeployment` with `DestinationBucketKeyPrefix: 'products/'` and `Prune: false`.

Also add to `frontend-stack.test.ts`:
- `it('accepts a token as images domain')`: constructing with `imagesDomain: cdk.Token.asString({ Ref: 'X' })` does not throw.

- [ ] **Step 5: Run them and see them fail**

Run: `npx jest`
Expected: the backend-stack and token tests FAIL. The existing frontend tests still pass.

- [ ] **Step 6: Implement** `BackendStack` (this task's resources), the `assertHost` token skip, `bin/app.ts` and the `cdk.json` defaults

Resources:
- VPC: `maxAzs: 2`, `natGateways: 0`, subnet groups `public` (`PUBLIC`) and `isolated` (`PRIVATE_ISOLATED`).
- RDS: `DatabaseInstance` with `PostgresEngineVersion.VER_17` and `t4g.micro`, `allocatedStorage: 20`, gp3, `databaseName: 'shop'`.
  - Credentials: `Credentials.fromGeneratedSecret('shop', { excludeCharacters: <the set above> })`.
  - `backupRetention: Duration.days(1)`, `removalPolicy: SNAPSHOT`, `deletionProtection: false`, in the isolated subnets.
- Queues: names as in the tests, `encryption: SQS_MANAGED`.
- Images: private bucket (`BLOCK_ALL`, `enforceSSL`, `RETAIN`) plus a `Distribution` with `S3BucketOrigin.withOriginAccessControl`, redirect to HTTPS.
  - `BucketDeployment` from `path.join(__dirname, '../../backend/prisma/seed-images')`, with `destinationKeyPrefix: 'products/'`, `prune: false` and `cacheControl: [CacheControl.fromString('public, max-age=31536000, immutable')]`.- `imagesDomainName = distribution.distributionDomainName`.

Run: `npx jest && npm run build && npx cdk synth -c certificateArn=arn:aws:acm:us-east-1:111111111111:certificate/00000000-0000-0000-0000-000000000000 -c paymentGatewayBaseUrl=https://sandbox.example.test/v1`
Expected: every test passes, tsc is clean, and synth prints both stacks.

- [ ] **Step 7: Commit** (and update the `infra` synth line in `ci.yml` if Task 3 used the old context)

```bash
git add infra .github/workflows/ci.yml
git commit -m "chore(infra): add the backend stack with network, database, queue and images"
```

---

### Task 5: ECS service, HTTP API and seed task

**Files:**
- Modify: `infra/lib/backend-stack.ts`
- Modify: `infra/test/backend-stack.test.ts`

**Interfaces:**
- Consumes:
  - from Task 1: the env names `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, `DB_NAME`, `DB_SSL_ROOT_CERT`;
  - from Task 2: the Docker targets `runtime` (default), `migrate` and `seed`;
  - from Task 4: `BackendStackProps`.
- Produces: stack outputs `ApiEndpoint` (the default `execute-api` URL), `ApiDomainTarget` (regional domain name for the Cloudflare CNAME) and `SeedCommand` (a ready-to-run `aws ecs run-task …` string).

- [ ] **Step 1: Write the failing tests** in `backend-stack.test.ts`

- `it('runs migrations before the API starts')`: the task definition's `ContainerDefinitions` contain:
  - `{ Name: 'migrate', Essential: false }`;
  - `{ Name: 'api', Essential: true, DependsOn: [{ ContainerName: 'migrate', Condition: 'SUCCESS' }] }`.
- `it('rolls back a failed deployment')`: `AWS::ECS::Service` has `DeploymentConfiguration.DeploymentCircuitBreaker: { Enable: true, Rollback: true }` and `DesiredCount: 1`.
- `it('passes secrets only as ECS secrets')`:
  - the `api` container's `Secrets` names include the 4 `PAYMENT_GATEWAY_*` keys and `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD`, `DB_NAME`;
  - its `Environment` names include none of them;
  - its `Environment` has `DB_SSL_ROOT_CERT=/app/certs/rds-global-bundle.pem` and `CORS_ORIGIN=https://shop.jaider.dev`.
- `it('accepts traffic to the tasks only from the VPC Link')`: no `AWS::EC2::SecurityGroup` and no `AWS::EC2::SecurityGroupIngress` has `CidrIp: '0.0.0.0/0'`.
- `it('queues payment events straight from API Gateway')`:
  - `AWS::ApiGatewayV2::Route` with `RouteKey: 'POST /payment-events'`;
  - `AWS::ApiGatewayV2::Integration` with `IntegrationSubtype: 'SQS-SendMessage'`.
- `it('routes everything else to the service over a VPC Link')`:
  - a route with `RouteKey: '$default'`;
  - an integration with `ConnectionType: 'VPC_LINK'`.
- `it('throttles the API')`: `AWS::ApiGatewayV2::Stage` with `StageName: '$default'` and `DefaultRouteSettings: { ThrottlingRateLimit: 50, ThrottlingBurstLimit: 100 }`.
- `it('serves the API on the custom domain')`: `AWS::ApiGatewayV2::DomainName` with `DomainName: 'api.example.test'` (test props).
- `it('keeps logs for 14 days')`: every `AWS::Logs::LogGroup` has `RetentionInDays: 14`.

- [ ] **Step 2: Run them and see them fail**

Run: `npx jest backend-stack`
Expected: the new tests FAIL; the Task 4 ones still pass.

- [ ] **Step 3: Implement the service**

- **Cluster:** an ECS `Cluster` in the VPC, plus a `PrivateDnsNamespace` named `shop.internal`.
- **Task definition:** a `FargateTaskDefinition` with `cpu: 512`, `memoryLimitMiB: 1024` and `runtimePlatform` `LINUX` / `X86_64`.
- **Images:** one `ContainerImage.fromAsset(path.join(__dirname, '../../backend'), { platform: Platform.LINUX_AMD64, target })` per target (`runtime`, `migrate`, `seed`).
- **Secrets:**
  - the gateway secret via `Secret.fromSecretNameV2(this, …, props.paymentGatewaySecretName)` and `ecs.Secret.fromSecretsManager(secret, '<KEY>')`;
  - the database fields via `ecs.Secret.fromSecretsManager(db.secret!, 'host' | 'port' | 'username' | 'password' | 'dbname')`.
- **Shared environment of every container:** `DB_SSL_ROOT_CERT`, `AWS_REGION`.
- **`migrate` container:** non-essential; database secrets only.
- **`api` container:**
  - all secrets;
  - env `PORT=3000`, `CORS_ORIGIN=props.appOrigin`, `PAYMENT_GATEWAY_BASE_URL`, `IMAGES_BASE_URL=https://<imagesDomainName>`, `PAYMENT_EVENTS_QUEUE_URL`, plus the defaults from `backend/.env.example`: `BASE_FEE_IN_CENTS=300000`, `DELIVERY_FEE_IN_CENTS=1000000`, `TRANSACTION_TTL_MINUTES=15` and `STOCK_RELEASE_INTERVAL_MS=60000` (1000 ms is a local-dev value);
  - port mapping 3000;
  - health check `CMD-SHELL wget -qO- http://localhost:3000/health || exit 1`;
  - `addContainerDependencies({ container: migrate, condition: SUCCESS })`.
- **Logs:** `LogDrivers.awsLogs` with a `LogGroup` set to `RetentionDays.TWO_WEEKS`.
- **Service:** `FargateService` in the public subnets with `assignPublicIp: true`, `desiredCount: 1` and `circuitBreaker: { rollback: true }`.
  - Its `cloudMapOptions` are `{ name: 'api', cloudMapNamespace, dnsRecordType: SRV, container: api, containerPort: 3000 }`.
  - Its security group has no ingress except from the VPC Link security group on 3000.
- **Database access:** `db.connections.allowDefaultPortFrom(service)`.
- **Queue access:** `queue.grantConsumeMessages(taskDefinition.taskRole)`.

- [ ] **Step 4: Implement the HTTP API**

- **API:** `HttpApi` with `createDefaultStage: false`, plus `HttpStage` with `stageName: '$default'`, `autoDeploy: true`, `throttle: { rateLimit: 50, burstLimit: 100 }` and `domainMapping: { domainName }`.
- **Domain:** a `DomainName` for `props.apiDomainName` with `Certificate.fromCertificateArn`.
- **VPC Link:** a `VpcLink` in the public subnets with its own security group.
- **Routes:**
  - `$default` → `HttpServiceDiscoveryIntegration` (`service.cloudMapService`, `vpcLink`);
  - `POST /payment-events` → `HttpSqsIntegration({ queue, subtype: SQS_SEND_MESSAGE })`, whose default parameter mapping sends `$request.body`.
- **Outputs:**
  - `ApiEndpoint = httpApi.apiEndpoint`;
  - `ApiDomainTarget = domainName.regionalDomainName`.

- [ ] **Step 5: Implement the seed task and its output**

- A second `FargateTaskDefinition` with the `seed` container: database secrets plus the shared environment, same log group.
- Allow it to reach the database.
- Output `SeedCommand` with `Fn.join`:

  `aws ecs run-task --cluster <cluster> --task-definition <family> --launch-type FARGATE --network-configuration "awsvpcConfiguration={subnets=[<public subnet ids, comma>],securityGroups=[<service sg>],assignPublicIp=ENABLED}"`

- [ ] **Step 6: Run everything**

Run: `npx jest && npm run build && npx cdk synth <same context as Task 4>`
Expected: all tests pass, tsc is clean, synth succeeds. Docker images are not built at synth.

- [ ] **Step 7: Commit**

```bash
git add infra
git commit -m "chore(infra): run the api on ecs behind an http api with the payment events route"
```

---

### Task 6: Deploy job and first backend deploy

**Files:**
- Modify: `.github/workflows/ci.yml`
- Modify: `infra/README.md`
- Modify: `docs/plans/backend/14b-deploy-ecs.md` (a note at the top: superseded by the spec, link)

**Interfaces:**
- Consumes:
  - from Task 3: the job ids;
  - from Task 5: the outputs `ApiEndpoint`, `ApiDomainTarget` and `SeedCommand`.
- GitHub environment `production` already has `AWS_REGION`, `AWS_DEPLOY_ROLE_ARN` and `CERTIFICATE_ARN`. The owner adds `PAYMENT_GATEWAY_BASE_URL` before the first deploy.

- [ ] **Step 1: Add the `deploy` job**

- **Job settings:**
  - `needs: [backend, frontend, infra]`;
  - `if: github.event_name == 'push' && github.ref == 'refs/heads/main'`;
  - `environment: production`;
  - `permissions: { id-token: write, contents: read }`;
  - `concurrency: { group: production, cancel-in-progress: false }`.
- **Steps:**
  1. Checkout, then setup-node 26.
  2. `aws-actions/configure-aws-credentials@v4` with `role-to-assume: ${{ vars.AWS_DEPLOY_ROLE_ARN }}` and `aws-region: ${{ vars.AWS_REGION }}`.
  3. In `infra/`, run `npm ci`.
  4. `npx cdk deploy ShopBackendStack --require-approval never --outputs-file cdk-outputs.json -c certificateArn=${{ vars.CERTIFICATE_ARN }} -c paymentGatewayBaseUrl=${{ vars.PAYMENT_GATEWAY_BASE_URL }}`.
  5. Smoke test: `curl -fsS --retry 10 --retry-delay 15 --retry-all-errors "$(jq -r '.ShopBackendStack.ApiEndpoint' cdk-outputs.json)/health"`. It uses the default `execute-api` URL, so it works before the Cloudflare record exists.

- [ ] **Step 2: Document in `infra/README.md`**

- The architecture diagram from the spec.
- The GitHub variables.
- The manual once-only steps:
  - the Cloudflare CNAME `api.shop` → `ApiDomainTarget`, DNS only;
  - run `SeedCommand` from CloudShell;
  - set the gateway events URL `https://api.shop.jaider.dev/payment-events`.
- The cost table.
- The single database user trade-off.
- How to tear down: `cdk destroy`, from CloudShell. The data bucket and database snapshot are retained.

- [ ] **Step 3: Commit, merge through `develop` to `main`**

```bash
git add .github/workflows/ci.yml infra/README.md docs/plans/backend/14b-deploy-ecs.md
git commit -m "ci: deploy the backend stack from main after every test suite passes"
```
Open the PR to `develop`, then `develop` → `main`. The owner merges.

- [ ] **Step 4: Verify the first deploy**

Run: `gh run watch` on the `main` run.
Expected:
- `deploy` succeeds;
- the smoke test prints `{"status":"ok"}`;
- in the run log, `cdk-outputs.json` has the three outputs.

- [ ] **Step 5: Once-only manual steps, with the owner**

1. The owner adds the Cloudflare CNAME `api.shop` → `ApiDomainTarget` (DNS only).
   Verify: `curl -fsS https://api.shop.jaider.dev/health` returns `{"status":"ok"}`.
2. The owner runs `SeedCommand` in CloudShell.
   Verify: `curl -fsS https://api.shop.jaider.dev/products` returns the seeded products, and an image URL from it returns 200.
3. Send a forged webhook: `curl -X POST https://api.shop.jaider.dev/payment-events -d '{"event":"x"}'` returns 200. The ECS log shows `Discarded an invalid payment event`, and the DLQ stays empty.
4. The owner sets the gateway's events URL in its sandbox dashboard.

---

## Phase 2 — Frontend

### Task 7: Frontend domain and publication

**Files:**
- Modify: `infra/lib/frontend-stack.ts` (optional `siteContentPath`, `BucketDeployment`)
- Modify: `infra/test/frontend-stack.test.ts` (+ snapshot update)
- Modify: `infra/bin/app.ts` (`customDomain`, `siteContentPath` from `DeployConfig`)
- Modify: `.github/workflows/ci.yml` (deploy job)
- Modify: `infra/README.md`

**Interfaces:**
- Consumes: `DeployConfig.frontendDist` and `appDomainName` from Task 4.
- Produces: `FrontendStackProps.siteContentPath?: string`. Without it, no `BucketDeployment` is created, so tests and the CI synth need no `dist`.

- [ ] **Step 1: Write the failing tests**

- `it('publishes the site when a content path is given')`:
  - build with `siteContentPath` pointing to a temp dir containing `index.html`;
  - expect `Custom::CDKBucketDeployment` with `DistributionPaths: ['/index.html']` and `Prune: true`.
- `it('publishes nothing without a content path')`: `resourceCountIs('Custom::CDKBucketDeployment', 0)`.

Run: `npx jest frontend-stack`. Expected: the first FAILS.

- [ ] **Step 2: Implement**

- **Assets:** one `BucketDeployment` for `assets/**` with `cacheControl` `public, max-age=31536000, immutable` and `prune: false`.
- **Everything else:** a second one, excluding `assets/**`, with `no-cache`, `prune: true`, `distribution` and `distributionPaths: ['/index.html']`. The second depends on the first, so `index.html` never points at missing assets.
- **`bin/app.ts`:**
  - pass `customDomain: { domainName: appDomainName, certificateArn }`;
  - pass `siteContentPath: frontendDist`.
- **Snapshot:** run `npx jest -u` once, after checking that the diff is only the expected one.

Run: `npx jest && npm run build`. Expected: green.

- [ ] **Step 3: Extend the deploy job**

Before `cdk deploy`, build the frontend:
- in `frontend/`, `npm ci && npm run build`;
- with `VITE_API_URL=https://api.shop.jaider.dev` and `VITE_PAYMENT_GATEWAY_URL=${{ vars.PAYMENT_GATEWAY_BASE_URL }}`.

Then change the deploy command:
- deploy `--all` instead of `ShopBackendStack`;
- add `-c frontendDist=../frontend/dist`.

Add a second smoke test: `curl -fsS "https://$(jq -r '.ShopFrontendStack.AppUrl' …)"` returns HTML. `AppUrl` is the `*.cloudfront.net` URL.

- [ ] **Step 4: Commit, merge to `main`, verify**

```bash
git add infra .github/workflows/ci.yml
git commit -m "chore(infra): publish the frontend on its custom domain from ci"
```
Expected: the deploy succeeds. Then the owner adds the Cloudflare CNAME `shop` → the distribution domain (DNS only). On `https://shop.jaider.dev`:
- the product list loads with images;
- a deep link refresh works;
- the sandbox card `4242 4242 4242 4242` reaches `APPROVED`;
- the console has no CSP errors.
