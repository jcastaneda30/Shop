# Frontend 10a — CDK stack: S3, CloudFront and security headers

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Define, as code, a private S3 bucket behind CloudFront, over HTTPS with security headers, ready to host the SPA. The stack is tested with `cdk synth` and a snapshot test; nothing is deployed in this task.

**Use case:** none.

**Requirements covered:**
- "Infrastructure as code is a plus."
- Bonus: "OWASP alignment, HTTPS and security headers (observatory)."

**Branch:** `chore/fe-cdk-stack` · **Depends on:** [09](09-quality-and-responsive.md).

## Contract

None. The API domain and the images domain are stack parameters, used in the CSP.

## Files

- Create: `infra/lib/frontend-stack.ts` and its snapshot test. If backend task [14b](../backend/14b-deploy-ecs.md) has not created `infra/` yet, create the CDK app with only this stack; the backend adds its stacks later.

## Steps

- [x] **Step 1: Stack**

  - A private S3 bucket (block all public access, encryption on).
  - A CloudFront distribution:
    - Origin Access Control;
    - `defaultRootObject: index.html`;
    - 403 and 404 mapped to `/index.html` with status 200, so client routes like `/products/:id` work on refresh;
    - HTTPS only (redirect HTTP), TLS 1.2+.
  - **Response headers policy:**
    - `Strict-Transport-Security` (max-age 2 years, includeSubDomains);
    - `X-Content-Type-Options: nosniff`;
    - `X-Frame-Options: DENY`;
    - `Referrer-Policy: strict-origin-when-cross-origin`;
    - `Permissions-Policy` (camera, microphone and geolocation off);
    - a `Content-Security-Policy` that allows:
      - `default-src 'self'`;
      - `img-src 'self'` plus the images CDN domain;
      - `connect-src 'self'` plus the API domain and the payment gateway's sandbox API domain;
      - `style-src 'self' 'unsafe-inline'`, only if Tailwind or Radix need it (check first);
      - `frame-ancestors 'none'`.
  - **Caching:**
    - `index.html`: no-cache;
    - hashed assets in `/assets/*`: one year, immutable.
  - Outputs: the app URL, the bucket name and the distribution ID.

- [x] **Step 2: Snapshot test**

  Assert that the bucket is private, the distribution redirects to HTTPS, the 403 and 404 responses serve `index.html`, and the headers policy has the CSP and HSTS.

- [x] **Step 3: Verify and commit**

  Run `cdk synth` and the stack test.

  Commit: `chore(infra): add frontend stack with s3, cloudfront and security headers`

## Risk tests

- A refresh on a deep link (`/products/:id`) serves the app, not an S3 error (the error responses in the template).
- The CSP allows the API, the images and the gateway's tokenization calls.

## Done when

- [x] `cdk synth` and the stack test pass.
- [x] The gateway's name does not appear in the repo.
