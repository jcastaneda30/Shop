import { resolveDatabaseUrl } from './database-url';

const parts = {
  DB_HOST: 'db.internal',
  DB_PORT: '5432',
  DB_USERNAME: 'shop',
  DB_PASSWORD: 'secret',
  DB_NAME: 'shop',
};
const ca = '/app/certs/rds-global-bundle.pem';

describe('resolveDatabaseUrl', () => {
  it('returns DATABASE_URL unchanged when it is set', () => {
    const url = 'postgresql://shop:shop@localhost:5433/shop';
    expect(
      resolveDatabaseUrl(
        { ...parts, DATABASE_URL: url, DB_SSL_ROOT_CERT: ca },
        'node-pg',
      ),
    ).toBe(url);
  });

  it('returns undefined when neither DATABASE_URL nor every DB_* part is set', () => {
    expect(
      resolveDatabaseUrl({ ...parts, DB_HOST: undefined }, 'node-pg'),
    ).toBeUndefined();
  });

  it('builds a plain URL from the parts when no CA is given', () => {
    expect(resolveDatabaseUrl(parts, 'node-pg')).toBe(
      'postgresql://shop:secret@db.internal:5432/shop',
    );
  });

  it('encodes reserved characters in the credentials', () => {
    expect(
      resolveDatabaseUrl(
        { ...parts, DB_USERNAME: 'a@b', DB_PASSWORD: 'p@ss/w:rd#' },
        'node-pg',
      ),
    ).toBe('postgresql://a%40b:p%40ss%2Fw%3Ard%23@db.internal:5432/shop');
  });

  it('verifies the server with the CA for the node driver', () => {
    expect(
      resolveDatabaseUrl({ ...parts, DB_SSL_ROOT_CERT: ca }, 'node-pg'),
    ).toBe(
      `postgresql://shop:secret@db.internal:5432/shop?sslmode=verify-full&sslrootcert=${encodeURIComponent(ca)}`,
    );
  });

  it('verifies the server with the CA for the schema engine', () => {
    expect(
      resolveDatabaseUrl({ ...parts, DB_SSL_ROOT_CERT: ca }, 'schema-engine'),
    ).toBe(
      `postgresql://shop:secret@db.internal:5432/shop?sslmode=require&sslaccept=strict&sslcert=${encodeURIComponent(ca)}`,
    );
  });
});
