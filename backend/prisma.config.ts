import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'ts-node --transpile-only prisma/seed.ts',
  },
  datasource: {
    // Not required when the config loads: `prisma generate` (docker build) needs no
    // database. Commands that connect fail with a clear error if it is missing.
    url: process.env.DATABASE_URL ?? '',
  },
});
