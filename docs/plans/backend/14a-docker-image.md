# Backend 14a — Docker image of the API

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A production Docker image of the API that applies the pending migrations and starts the app. [14b](14b-deploy-ecs.md) runs it on ECS. No AWS resources are created in this task.

**Use cases:** none.

**Requirements covered:**
- "Publish the App and the API using a Cloud provider." This task prepares the artifact that is published.
- "Keys and secrets in environment variables, never in the repository." The image holds no `.env`.

**Branch:** `chore/be-docker-image` · **Depends on:** [13](13-quality-and-security.md).

## Contract

Unchanged.

## Files

- Create: `backend/Dockerfile`, `backend/.dockerignore`, `backend/scripts/migrate-and-start.sh`
- Modify: `backend/README.md` (how to build and run the image)

## Steps

- [ ] **Step 1: Dockerfile**

  Multi-stage build on `node:26-alpine`:
  - build with `npm ci` and `npm run build`, and generate the Prisma client;
  - the runtime image holds only `dist/`, production dependencies, `prisma/` and the generated client, and runs as a non-root user.

  `.dockerignore` leaves out `.env`, `node_modules`, `dist`, `coverage` and the tests.

  `migrate-and-start.sh` runs `npx prisma migrate deploy`, then `node dist/main`.

- [ ] **Step 2: Check locally**

  1. `docker build -t shop-backend .`
  2. Run it against the Compose database from [01a](01a-docker-compose.md) with `--env-file .env` (the database host is `host.docker.internal:5433`).
  3. `curl localhost:3000/health` returns 200.
  4. `docker run --rm shop-backend ls -a` shows no `.env`.

- [ ] **Step 3: Docs and commit**

  `backend/README.md`: how to build and run the image.

  Commit: `chore(backend): add dockerfile with migrations on start`

## Done when

- [ ] The image builds, migrates and answers `/health` locally.
- [ ] The image has no secrets and runs as a non-root user.
- [ ] The gateway's name does not appear in the repo.
