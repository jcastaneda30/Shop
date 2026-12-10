import { compactDecrypt, decodeProtectedHeader, exportSPKI, generateKeyPair } from 'jose';
import { encryptWithPublicKey } from './jweEncrypt';

describe('encryptWithPublicKey', () => {
  it('builds a RSA-OAEP-256 + A256GCM JWE that only the private key opens', async () => {
    const { publicKey, privateKey } = await generateKeyPair('RSA-OAEP-256', { extractable: true });
    const jwe = await encryptWithPublicKey('{"hello":"world"}', await exportSPKI(publicKey));

    expect(decodeProtectedHeader(jwe)).toMatchObject({ alg: 'RSA-OAEP-256', enc: 'A256GCM' });
    expect(jwe).not.toContain('hello');
    const { plaintext } = await compactDecrypt(jwe, privateKey);
    expect(new TextDecoder().decode(plaintext)).toBe('{"hello":"world"}');
  });
});
