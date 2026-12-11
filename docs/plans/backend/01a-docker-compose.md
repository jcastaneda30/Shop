# Backend 01a — Docker Compose: PostgreSQL and LocalStack

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Have the local services every later task needs running with one command: PostgreSQL (with a separate database for e2e tests) and LocalStack (SQS and S3). No application code changes in this task.

**Use cases:** none (local infrastructure).

**Requirements covered:**
- "PostgreSQL for database."

**Branch:** `chore/be-docker-compose` · **Depends on:** nothing.

## Contract

None.

## Files

- Create: `backend/docker-compose.yml`, `backend/localstack/init.sh`
- Modify: `backend/README.md` (getting started: start the services), `backend/AGENTS.md` (host port of PostgreSQL)

## Steps

- [x] **Step 1: PostgreSQL**

  Service `postgres` (`postgres:17`) with a named volume and a healthcheck (`pg_isready`).
  - Host port **5433**, mapped to 5432 in the container, so it does not clash with a PostgreSQL installed on the machine.
  - An init script creates a second database, `shop_test`, used only by the e2e tests.
  - Docker Desktop may refuse to share host folders, so the init SQL is an inline Compose `config` (`content:`), not a bind mount.

- [x] **Step 2: LocalStack**

  Service `localstack` (SQS and S3, port 4566) with `backend/localstack/init.sh` as a Compose `config` in `/etc/localstack/init/ready.d/`. The script creates:
  - the queue `payment-events` and its DLQ `payment-events-dlq` (`maxReceiveCount` 5);
  - the bucket `product-images`, readable by anyone (local only).

  The healthcheck passes once the queue exists.

- [x] **Step 3: Check**

  Run: `docker compose up -d && docker compose ps`. Expected: both services healthy.

  Run: `docker compose exec localstack awslocal sqs list-queues` and `docker compose exec postgres psql -U shop -l`. Expected: both queues, and the databases `shop` and `shop_test`.

- [x] **Step 4: Docs and commit**

  `backend/README.md` getting started: `docker compose up -d`, and the ports (5433, 4566).

  Commit: `chore(backend): add docker compose with postgres and localstack`

## Done when

- [x] `docker compose up -d` from a clean clone leaves both services healthy.
- [x] The gateway's name does not appear in the repo.
