# Frontend 10 — Deploy on S3 and CloudFront

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Publish the SPA on a private S3 bucket behind CloudFront, over HTTPS with security headers, using CDK. It points to the deployed API.

**Use case:** none.

**Requirements covered:**
- "Publish the App and the API using a Cloud provider."
- "The deployed App must be connected to the deployed Backend API."
- "Infrastructure as code is a plus."
- Bonus: "OWASP alignment, HTTPS and security headers (observatory)."

**Branch:** `chore/fe-deploy-s3-cloudfront` · **Depends on:** [09](09-quality-and-responsive.md).

## Contract

No change. `VITE_API_URL` is the API URL published by the backend's deployment. Until it exists, this task can be deployed against any reachable backend; the final link is checked in [../final-delivery.md](../final-delivery.md).

## Files

- Create: `infra/lib/frontend-stack.ts` and its snapshot test. If backend task 14 has not created `infra/` yet, create the CDK app with only this stack; the backend adds its stacks later.
- Create: `frontend/scripts/deploy.sh`
- Modify: `frontend/README.md` (deployment section)

## Steps

- [ ] **Step 1: Stack**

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
  - Output: the app URL.

- [ ] **Step 2: Snapshot test**

  Assert that the bucket is private, the distribution redirects to HTTPS, and the headers policy has the CSP and HSTS.

- [ ] **Step 3: Build and deploy script**

  `scripts/deploy.sh`:
  1. `VITE_API_URL=<api url> VITE_PAYMENT_GATEWAY_URL=<sandbox url> npm run build`;
  2. `aws s3 sync dist/ s3://<bucket> --delete`, with the cache headers above;
  3. a CloudFront invalidation of `/index.html`.

  Bucket and distribution IDs come from the stack outputs, not hard-coded.

- [ ] **Step 4: CORS on the API**

  The API's `CORS_ORIGIN` must be the app URL. Write it in the README for whoever deploys the backend. This task does not change backend code.

- [ ] **Step 5: Smoke test**

  On the deployed app:
  - the list loads;
  - a product page loads directly by URL, and also after a refresh;
  - a full sandbox purchase with `4242 4242 4242 4242` reaches `APPROVED`;
  - `4111 1111 1111 1111` reaches `DECLINED`.

  The browser console shows no CSP errors.

- [ ] **Step 6: Observatory**

  Scan the app URL at observatory.mozilla.org. Fix the headers until the grade is A or better, and record it in the README.

- [ ] **Step 7: README and commit**

  `frontend/README.md` deployment section: the app URL, how to deploy, the headers and the observatory grade.

  Commits:
  - `chore(infra): add frontend stack with s3, cloudfront and security headers`
  - `chore(frontend): add deploy script`
  - `docs(frontend): document deployment`

## Risk tests

- A refresh on a deep link (`/products/:id`) serves the app, not an S3 error.
- The CSP does not block the API, the images or the gateway's tokenization calls.

## Done when

- [ ] The deployed app completes a sandbox purchase against the deployed API.
- [ ] The observatory grade is recorded in the README.
- [ ] `cdk synth` and the stack test pass.
- [ ] The gateway's name does not appear in the repo.
