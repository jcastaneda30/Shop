# Backend 14a — Docker image of the API

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Two production Docker images built from one Dockerfile: the API, and a migration image that applies the pending migrations and exits. [14b](14b-deploy-ecs.md) runs the migration as a one-off ECS task before each deploy, then the API as the service. No AWS resources are created in this task.

**Use cases:** none.

**Requirements covered:**
- "Publish the App and the API using a Cloud provider." This task prepares the artifact that is published.
- "Keys and secrets in environment variables, never in the repository." The image holds no `.env`.

**Branch:** `chore/be-docker-image` · **Depends on:** [13](13-quality-and-security.md).

## Contract

Unchanged.

## Files

- Create: `backend/Dockerfile`, `backend/.dockerignore`
- Modify: `backend/prisma.config.ts` (`DATABASE_URL` is not required to load the config, so `prisma generate` runs in the build without a database), `backend/README.md` (how to build and run the images)

## Steps

- [x] **Step 1: Dockerfile**

  Multi-stage build on `node:26-alpine`:
  - `build`: `npm ci` (generates the Prisma client) and `npm run build`;
  - `migrate` target: the Prisma CLI, `prisma.config.ts`, the schema and `prisma/migrations`; its entrypoint is `prisma migrate deploy`;
  - default (API) target: only `dist/` (with the compiled client) and production dependencies (`npm ci --omit=dev --omit=optional`, which leaves out the Prisma CLI); its entrypoint is `node dist/main.js`.

  Both images run as the non-root `node` user, with files owned by root.

  Migrations are not run when the API starts: the API's database user then needs no DDL permissions, the API image does not carry the Prisma CLI, and a failed migration stops the deploy instead of crash-looping the service.

  `.dockerignore` leaves out `.env`, `node_modules`, `dist`, `coverage`, the tests and the seed.

- [x] **Step 2: Check locally**

  1. `docker build -t shop-backend .` and `docker build --target migrate -t shop-backend-migrate .`
  2. Run the migration image, then the API image, against the Compose database from [01a](01a-docker-compose.md) with `--env-file .env` (the database host is `host.docker.internal:5433`).
  3. `curl localhost:3000/health` returns 200.
  4. `docker run --rm --entrypoint ls shop-backend -a` shows no `.env`.

- [x] **Step 3: Docs and commit**

  `backend/README.md`: how to build and run the image.

  Commit: `chore(backend): add dockerfile with separate migration image`

## Done when

- [x] The migration image applies the migrations and the API image answers `/health` locally.
- [x] The images have no secrets and run as a non-root user; the API image has no Prisma CLI.
- [ ] The gateway's name does not appear in the repo.
