# Frontend 10b — Deploy on S3 and CloudFront

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the SPA against the deployed API, publish it with the stack from [10a](10a-cdk-stack.md), and check it in production.

**Use case:** none.

**Requirements covered:**
- "Publish the App and the API using a Cloud provider."
- "The deployed App must be connected to the deployed Backend API."
- Bonus: "OWASP alignment, HTTPS and security headers (observatory)."

**Branch:** `chore/fe-deploy` · **Depends on:** [10a](10a-cdk-stack.md).

## Contract

No change. `VITE_API_URL` is the API URL published by the backend's deployment. Until it exists, this task can be deployed against any reachable backend; the final link is checked in [../final-delivery.md](../final-delivery.md).

## Files

- Create: `frontend/scripts/deploy.sh`
- Modify: `frontend/README.md` (deployment section)

## Steps

- [ ] **Step 1: Build and deploy script**

  `scripts/deploy.sh`:
  1. `VITE_API_URL=<api url> VITE_PAYMENT_GATEWAY_URL=<sandbox url> npm run build`;
  2. `aws s3 sync dist/ s3://<bucket> --delete`, with the cache headers from [10a](10a-cdk-stack.md);
  3. a CloudFront invalidation of `/index.html`.

  Bucket and distribution IDs come from the stack outputs, not hard-coded.

- [ ] **Step 2: CORS on the API**

  The API's `CORS_ORIGIN` must be the app URL. Write it in the README for whoever deploys the backend. This task does not change backend code.

- [ ] **Step 3: Deploy and smoke test**

  `cdk deploy` the frontend stack, run the script, and on the deployed app check:
  - the list loads;
  - a product page loads directly by URL, and also after a refresh;
  - a full sandbox purchase with `4242 4242 4242 4242` reaches `APPROVED`;
  - `4111 1111 1111 1111` reaches `DECLINED`.

  The browser console shows no CSP errors.

- [ ] **Step 4: Observatory**

  Scan the app URL at observatory.mozilla.org. Fix the headers in the stack until the grade is A or better, and record it in the README.

- [ ] **Step 5: README and commit**

  `frontend/README.md` deployment section: the app URL, how to deploy, the headers and the observatory grade.

  Commits:
  - `chore(frontend): add deploy script`
  - `docs(frontend): document deployment`

## Risk tests

- A refresh on a deep link (`/products/:id`) serves the app, not an S3 error.
- The CSP does not block the API, the images or the gateway's tokenization calls.

## Done when

- [ ] The deployed app completes a sandbox purchase against the deployed API.
- [ ] The observatory grade is recorded in the README.
- [ ] The gateway's name does not appear in the repo.
