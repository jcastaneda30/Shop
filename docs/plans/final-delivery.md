# Final delivery

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Join the two tracks once both are deployed:
- check the deployed app against the deployed API end to end;
- complete the root README;
- check every rule of the requirements before handing in.

**Requirements covered:**
- "Deliverables: Completed Frontend App and Backend API; Link of the GitHub repository with README.md updated; Link of the deployed App working connected with the Backend API."
- "README completed correctly."
- "Use AI as coding assistant (mention it in the README)."
- "Do NOT use the payment gateway company name anywhere in the repository."
- "Show continuous progress: commits, feature branches and pull requests."

**Branch:** `docs/final-delivery` · **Depends on:** [backend 14b](backend/14b-deploy-ecs.md) and [frontend 10](frontend/10-deploy-s3-cloudfront.md).

## Steps

- [ ] **Step 1: Connect**

  - The deployed frontend is built with `VITE_API_URL` pointing to the deployed API.
  - The API's `CORS_ORIGIN` is the app URL.
  - Redeploy whichever side changed.

- [ ] **Step 2: End-to-end smoke test**

  On a phone-sized window (375 × 667) and on desktop:
  1. List, search, page 2.
  2. Product page, gallery, quantity 2.
  3. Modal: customer, delivery, card `4242 4242 4242 4242` → summary with the amounts from the backend → accept the terms → pay → `APPROVED` → back to the product page with the stock reduced by 2.
  4. Repeat with `4111 1111 1111 1111` → `DECLINED`. Within a few seconds the stock is back to its previous value.
  5. Refresh during "Processing" → polling resumes, and the network panel shows one `POST /transactions`.
  6. Check that the delivery exists: `GET /transactions/:id/delivery` returns 200.

  Write the results in the PR.

- [ ] **Step 3: Root README**

  Sections:
  - Overview.
  - **Live links:** app, API, Swagger.
  - **Architecture:** the monorepo layout and the AWS diagram from backend 14b.
  - **Checkout flow:** the diagram from [README.md](README.md).
  - **Backend:** link to `backend/README.md`.
  - **Frontend:** link to `frontend/README.md`.
  - **Data model:** link.
  - **Test coverage:** both summary tables, with dates.
  - **Security:** card tokenization, secrets, headers, observatory grades.
  - **AI assistance:** an AI coding assistant was used, and how.

- [ ] **Step 4: Requirements check**

  Walk the coverage table in [README.md](README.md#requirements-coverage) line by line and confirm each one against the deployed app or the code. Fix anything that does not hold before handing in.

- [ ] **Step 5: Repository rules**

  - Search the whole repo and its history for the gateway's name, with `git grep -i <name>` and `git log -p | grep -i <name>`. Both must be empty. The name is left out of this file on purpose; if the person doing this does not know it, ask the user to run the search.
  - No `.env`, keys or secrets in the history (`git log -p | grep -E "prv_|_integrity_|_events_"` is empty).
  - The repository is public.
  - The history shows feature branches and merged pull requests.

- [ ] **Step 6: Commit and merge**

  Commit: `docs: complete root readme with live links, coverage and ai assistance`

  Merge `develop` into `main` with a pull request.

## Done when

- [ ] The deployed app completes approved and declined sandbox purchases against the deployed API.
- [ ] The root README has the live links, both coverage results and the AI mention.
- [ ] Every row of the requirements coverage table holds.
- [ ] The gateway's name does not appear in the repository or its history.
