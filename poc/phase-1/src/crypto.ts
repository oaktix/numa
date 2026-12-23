import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;

export interface EncryptedPayload {
  ciphertext: string; // base64(iv + authTag + encrypted)
  version: number;
}

/**
 * Derives a 32-byte AES-256 key from a secret string (e.g., NUMA_ENCRYPTION_KEY).
 */
export function deriveMasterKey(secret: string): Buffer {
  if (!secret || secret.length < 16) {
    throw new Error('Master encryption secret must be at least 16 characters.');
  }
  return createHash('sha256').update(secret, 'utf8').digest();
}

/**
 * Encrypts a UTF-8 string using AES-256-GCM.
 */
export function encryptString(plaintext: string, masterKey: Buffer): EncryptedPayload {
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, masterKey, iv, { authTagLength: AUTH_TAG_LENGTH });
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  const combined = Buffer.concat([iv, authTag, encrypted]);
  return {
    ciphertext: combined.toString('base64'),
    version: 1,
  };
}

/**
 * Decrypts a base64 AES-256-GCM payload back to UTF-8 string.
 */
export function decryptString(ciphertextBase64: string, masterKey: Buffer): string {
  const combined = Buffer.from(ciphertextBase64, 'base64');
  if (combined.length < IV_LENGTH + AUTH_TAG_LENGTH) {
    throw new Error('Invalid encrypted payload: too short.');
  }

  const iv = combined.subarray(0, IV_LENGTH);
  const authTag = combined.subarray(IV_LENGTH, IV_LENGTH + AUTH_TAG_LENGTH);
  const encrypted = combined.subarray(IV_LENGTH + AUTH_TAG_LENGTH);

  const decipher = createDecipheriv(ALGORITHM, masterKey, iv, { authTagLength: AUTH_TAG_LENGTH });
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return decrypted.toString('utf8');
}
