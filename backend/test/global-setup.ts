import { execSync } from 'node:child_process';
import './setup-env';

// Brings the test database to the latest migration and reloads the seed
// before the e2e suites run.
export default function globalSetup(): void {
  const options = { stdio: 'inherit' as const, env: process.env };
  execSync('npx prisma migrate deploy', options);
  execSync('npx prisma db seed', options);
}
