# Backend 14b — Deploy on AWS ECS Fargate

> **Superseded** by [the AWS deployment design](../../superpowers/specs/2026-12-10-aws-deploy-design.md) and [its plan](../../superpowers/plans/2026-12-10-aws-deploy.md): one HTTP API with Cloud Map instead of CloudFront + ALB, deployed from CI.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deploy the API image from [14a](14a-docker-image.md) with infrastructure as code (AWS CDK in TypeScript) so it is reachable over HTTPS. The deployment includes:
- the database;
- the payment events queue and its webhook endpoint;
- the product images bucket behind a CDN;
- a public Swagger.

**Use cases:** none.

**Requirements covered:**
- "Publish the App and the API using a Cloud provider (AWS recommended: Lambda, ECS, EKS, CloudFront, S3, RDS or DynamoDB)."
- "Infrastructure as code is a plus."
- "Keys and secrets in environment variables, never in the repository."
- "Postman Collection or Public Swagger URL."
- Bonus: "HTTPS and security headers."

**Branch:** `chore/be-deploy-ecs` · **Depends on:** [14a](14a-docker-image.md).

## Contract

Unchanged. The deployed base URL is the `VITE_API_URL` of the deployed frontend.

## Architecture

```text
Internet ──HTTPS──► CloudFront (API) ──HTTP──► ALB ──► ECS Fargate service (NestJS, 1–2 tasks)
                                                         ├── RDS PostgreSQL (private subnet)
                                                         ├── SQS payment-events (+ DLQ)  ◄── API Gateway (webhook URL) ◄── Payment gateway
                                                         └── Secrets Manager (keys and secrets)
Internet ──HTTPS──► CloudFront (images) ──OAC──► S3 product-images (private)
```

- CloudFront in front of the ALB gives the API an HTTPS URL without buying a domain. The ALB only accepts traffic from CloudFront: use the CloudFront managed prefix list in its security group, plus a secret header that CloudFront adds and the app checks.
- The API's CloudFront distribution uses `CachingDisabled` and forwards every header the app needs (`Idempotency-Key`, `Content-Type`, `Origin`).

## Files

- Create: `infra/` (CDK app, its own `package.json`): `bin/app.ts`, `lib/network-stack.ts`, `lib/data-stack.ts`, `lib/api-stack.ts`, `lib/images-stack.ts`, `lib/events-stack.ts`, and a snapshot test per stack
- Create: `infra/README.md`
- Modify: `backend/README.md` (deployment section, public URLs)

The frontend's stack is added to the same `infra/` app in frontend task 10. Each stack is independent; they share only outputs.

## Steps

- [ ] **Step 1: CDK app**

  Run: `npx cdk init app --language typescript` in `infra/`. Then write the stacks:
  - **Network:** a VPC with 2 AZs, public and private subnets, and one NAT gateway (cost-conscious).
  - **Data:** RDS PostgreSQL 17 `t4g.micro` in private subnets. Credentials are generated in Secrets Manager.
  - **Images:** a private S3 bucket and a CloudFront distribution with Origin Access Control. Output: `IMAGES_BASE_URL`.
  - **Events:**
    - the SQS `payment-events` queue and its DLQ (`maxReceiveCount` 5);
    - an API Gateway REST API with `POST /payment-events`, integrated directly with SQS `SendMessage` (the body and the checksum header go in the message);
    - a request size limit on that route.

    Output: the webhook URL.
  - **API:**
    - an ECS cluster and a Fargate service (0.5 vCPU, 1 GB) behind an ALB, with the `/health` check;
    - a CloudFront distribution in front of the ALB;
    - task env vars from config, secrets from Secrets Manager (gateway keys, integrity and events secrets, database URL);
    - a migration task definition from the `migrate` image target of [14a](14a-docker-image.md), with the database owner's URL. The API's database user has data permissions only (no DDL);
    - IAM to receive and delete on the queue;
    - logs in CloudWatch with 14-day retention.

    Output: the API URL.

- [ ] **Step 2: Snapshot tests**

  One Jest snapshot test per stack (`aws-cdk-lib/assertions`). Assert:
  - the bucket is not public;
  - the ALB is not open to `0.0.0.0/0`;
  - the queue has a DLQ;
  - secrets are not plain env vars.

- [ ] **Step 3: Secrets**

  Put the sandbox keys and secrets in Secrets Manager by hand, or with a documented `aws secretsmanager put-secret-value` command run from the console. **Never** in the repo or in CDK code.

- [ ] **Step 4: Deploy**

  Run: `npx cdk deploy --all` with a profile of the user's AWS account. On every deploy, run the migration task (`aws ecs run-task`) and wait for it to exit with 0 before updating the API service. Then, the first time:
  - `npm run seed:images` with the bucket name;
  - an ECS one-off task that runs `npx prisma db seed`.

  Document both commands in `infra/README.md`.

- [ ] **Step 5: Configure the gateway's events URL**

  In the gateway's sandbox dashboard, set the events URL to the webhook output. If there is no access to the dashboard, write that in the README: the status still arrives by sync-on-read.

- [ ] **Step 6: Smoke test**

  Against the deployed URL:
  - `GET /health`;
  - `GET /products`;
  - `GET /checkout/config` (real sandbox tokens);
  - `/docs` loads.

  Check the security headers at observatory.mozilla.org on the API URL, and record the grade in the README.

- [ ] **Step 7: README and commit**

  `backend/README.md` deployment section:
  - the architecture diagram above;
  - the public API URL;
  - the public Swagger URL;
  - how to deploy;
  - the cost notes;
  - how to tear down (`cdk destroy`).

  Commits:
  - `chore(infra): add cdk stacks for network, data, images, events and api`
  - `docs(backend): document deployment and public urls`

## Risk tests

- The deployed API answers only over HTTPS. A direct call to the ALB is refused.
- A forged webhook reaches the queue, but the consumer rejects it (bad checksum).
- Losing a task does not lose events: they stay in SQS.

## Done when

- [ ] The public API URL and the public Swagger URL are in the README.
- [ ] No secret is in the repo, the CDK code or the task definition's plain env vars.
- [ ] `cdk synth` and the stack tests pass.
- [ ] The gateway's name does not appear in the repo.
