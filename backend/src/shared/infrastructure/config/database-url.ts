// Imports nothing on purpose: the migrate and seed images copy this file alone.

/**
 * The Node driver (`pg`) and Prisma's schema engine (`prisma migrate deploy`)
 * read different TLS parameters from the connection URL.
 */
export type DatabaseClient = 'node-pg' | 'schema-engine';

type Env = Record<string, string | undefined>;

const PART_NAMES = [
  'DB_HOST',
  'DB_PORT',
  'DB_USERNAME',
  'DB_PASSWORD',
  'DB_NAME',
] as const;

const read = (env: Env, name: string): string | undefined =>
  env[name]?.trim() || undefined;

/**
 * Returns `DATABASE_URL` as is when it is set (local development, tests).
 * Otherwise builds it from the separate `DB_*` values that ECS injects from
 * the RDS secret and, when `DB_SSL_ROOT_CERT` is set, makes the client verify
 * the server's certificate against that CA bundle.
 */
export function resolveDatabaseUrl(
  env: Env,
  client: DatabaseClient,
): string | undefined {
  const databaseUrl = read(env, 'DATABASE_URL');
  if (databaseUrl) return databaseUrl;

  const [host, port, username, password, name] = PART_NAMES.map((part) =>
    read(env, part),
  );
  if (!host || !port || !username || !password || !name) return undefined;

  const credentials = `${encodeURIComponent(username)}:${encodeURIComponent(password)}`;
  const url = `postgresql://${credentials}@${host}:${port}/${name}`;

  const rootCert = read(env, 'DB_SSL_ROOT_CERT');
  if (!rootCert) return url;
  const ca = encodeURIComponent(rootCert);
  return client === 'node-pg'
    ? `${url}?sslmode=verify-full&sslrootcert=${ca}`
    : `${url}?sslmode=require&sslaccept=strict&sslcert=${ca}`;
}
