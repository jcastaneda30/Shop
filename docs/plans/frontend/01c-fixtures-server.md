# Frontend 01c — Fixtures server for manual checks

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A small local server that answers like the backend, using the contract fixtures, so every screen can be checked in the browser without running the backend. It is a development tool: not part of the app bundle or of coverage.

**Use cases:** none.

**Requirements covered:** none directly. It makes the browser checks in the "Done when" lists of later tasks possible without the backend.

**Branch:** `chore/fe-fixtures-server` · **Depends on:** [01b](01b-store-and-router.md).

## Contract

Every endpoint of [../api-contract.md](../api-contract.md), answered with the fixtures from [01a](01a-api-client.md).

## Files

- Create: `dev/fixtures-server.mjs` (a Node `http` server, no dependency)
- Modify: `package.json` (`dev:fixtures` script), `frontend/README.md` (running against fixtures)

## Steps

- [ ] **Step 1: Server**

  `dev/fixtures-server.mjs` serves the contract fixtures on port 3001, with CORS for the Vite dev server. It has scripted behavior for manual checks:
  - `POST /transactions` returns `PENDING`;
  - `GET /transactions/:id` returns `APPROVED` after 3 calls;
  - a product with `stock: 0`;
  - a quantity above 5 returns `409 INSUFFICIENT_STOCK`.

  Run with `npm run dev:fixtures`, then `VITE_API_URL=http://localhost:3001 npm run dev`.

- [ ] **Step 2: README**

  Add **Running against fixtures** to `frontend/README.md`.

- [ ] **Step 3: Verify and commit**

  Start the server and check each scripted behavior with `curl`. Run: `npm run lint && npm run build && npm run test:cov`.

  Commit: `chore(frontend): add fixtures server for manual checks`

## Done when

- [ ] Every contract endpoint answers with its fixture, and the scripted behaviors work.
- [ ] `npm run lint`, `npm run build` and `npm run test:cov` pass.
- [ ] The gateway's name does not appear in the repo.
