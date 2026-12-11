# syntax=docker/dockerfile:1

# Three images from one Dockerfile:
#   docker build -t shop-backend .                           API (default, last stage)
#   docker build --target migrate -t shop-backend-migrate .  migrations, run before each new task
#   docker build --target seed -t shop-backend-seed .        dummy products, run once by hand
# Secrets are not baked in: they arrive as environment variables at runtime
# (Secrets Manager through ECS, or --env-file locally).

FROM node:26-alpine AS base
WORKDIR /app
# CA bundle to verify the RDS server certificate (DB_SSL_ROOT_CERT). ADD from a URL
# creates the file with mode 600, which the node user could not read. --chmod also
# applies to the folders ADD creates, and a 644 folder cannot be entered, so the
# folder is created first with mkdir (755).
# The us-east-1 bundle, not the global one: prisma migrate deploy trusts only the
# first certificate of the file, and here it is the CA the database is pinned to.
RUN mkdir -p /app/certs
ADD --chmod=644 https://truststore.pki.rds.amazonaws.com/us-east-1/us-east-1-bundle.pem /app/certs/rds-us-east-1-bundle.pem

# Build: install everything, generate the Prisma client (postinstall) and compile.
# OpenSSL lets the Prisma engines postinstall pick the right schema engine for Alpine.
FROM base AS build
RUN apk add --no-cache openssl
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma/schema.prisma ./prisma/
# prisma.config.ts imports it, and the postinstall `prisma generate` loads that config.
COPY src/shared/infrastructure/config/database-url.ts ./src/shared/infrastructure/config/
RUN npm ci
COPY nest-cli.json tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build

# Production dependencies only. The Prisma client is compiled into dist/, so no scripts run.
# --omit=optional drops the Prisma CLI and TypeScript, which @prisma/client lists as
# optional peers (npm marks them devOptional, so --omit=dev alone keeps them).
FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --omit=optional --ignore-scripts

# Migrations: Prisma CLI, schema and migrations. Runs `prisma migrate deploy` and exits.
# Use it with database credentials that may change the schema.
FROM base AS migrate
RUN apk add --no-cache openssl
COPY --from=build /app/node_modules ./node_modules
COPY package.json prisma.config.ts ./
COPY prisma/schema.prisma ./prisma/
COPY prisma/migrations ./prisma/migrations
COPY src/shared/infrastructure/config/database-url.ts ./src/shared/infrastructure/config/
USER node
ENTRYPOINT ["node_modules/.bin/prisma", "migrate", "deploy"]

# Seed: loads the dummy products (idempotent upsert). Not part of the deploy: it would
# reset the stock. Run once as a one-off task.
FROM base AS seed
RUN apk add --no-cache openssl
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/src/generated ./src/generated
COPY package.json prisma.config.ts ./
COPY tsconfig.json ./
COPY prisma/schema.prisma prisma/seed.ts prisma/seed-data.ts ./prisma/
COPY src/shared/infrastructure/config/database-url.ts ./src/shared/infrastructure/config/
USER node
# ts-node directly: `prisma db seed` would look it up on PATH, which has no node_modules/.bin here.
ENTRYPOINT ["node_modules/.bin/ts-node", "--transpile-only", "prisma/seed.ts"]

# API: only the compiled app and its production dependencies. No Prisma CLI.
FROM base AS runtime
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
# Files stay owned by root; the app runs as the unprivileged node user.
USER node
EXPOSE 3000
# node is PID 1 and receives SIGTERM; Nest's shutdown hooks close it cleanly.
ENTRYPOINT ["node", "dist/main.js"]
