import { CompactEncrypt, importSPKI } from 'jose';
import type { EncryptPayload } from './paymentGatewayClient';

// JWE compact serialization, the format the payment gateway expects for the card payload.
export const encryptWithPublicKey: EncryptPayload = async (plaintext, publicKeyPem) => {
  const key = await importSPKI(publicKeyPem, 'RSA-OAEP-256');
  return new CompactEncrypt(new TextEncoder().encode(plaintext))
    .setProtectedHeader({ alg: 'RSA-OAEP-256', enc: 'A256GCM' })
    .encrypt(key);
};
