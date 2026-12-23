import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;

export function deriveMasterKey(secret: string): Buffer {
  if (!secret || secret.length < 16) {
    throw new Error('NUMA_ENCRYPTION_KEY must be at least 16 characters.');
  }
  return createHash('sha256').update(secret, 'utf8').digest();
}

export function encryptString(
  plaintext: string,
  masterKey: Buffer,
): { ciphertext: string; version: number } {
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, masterKey, iv, { authTagLength: AUTH_TAG_LENGTH });
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    ciphertext: Buffer.concat([iv, authTag, encrypted]).toString('base64'),
    version: 1,
  };
}

export function decryptString(ciphertextBase64: string, masterKey: Buffer): string {
  const combined = Buffer.from(ciphertextBase64, 'base64');
  if (combined.length < IV_LENGTH + AUTH_TAG_LENGTH) {
    throw new Error('Invalid encrypted payload.');
  }
  const iv = combined.subarray(0, IV_LENGTH);
  const authTag = combined.subarray(IV_LENGTH, IV_LENGTH + AUTH_TAG_LENGTH);
  const encrypted = combined.subarray(IV_LENGTH + AUTH_TAG_LENGTH);
  const decipher = createDecipheriv(ALGORITHM, masterKey, iv, { authTagLength: AUTH_TAG_LENGTH });
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
}

export function generateApiKey(): { rawKey: string; keyHash: string; keyPrefix: string } {
  const token = randomBytes(24).toString('hex');
  const rawKey = `numa_live_${token}`;
  return {
    rawKey,
    keyHash: hashApiKey(rawKey),
    keyPrefix: rawKey.slice(0, 16),
  };
}

export function hashApiKey(rawKey: string): string {
  return createHash('sha256').update(rawKey, 'utf8').digest('hex');
}

export function generateWebhookSecret(): string {
  return `whsec_${randomBytes(24).toString('hex')}`;
}

export function signWebhookPayload(payloadJson: string, timestamp: string, secret: string): string {
  const signedContent = `${timestamp}.${payloadJson}`;
  return `sha256=${createHmac('sha256', secret).update(signedContent, 'utf8').digest('hex')}`;
}

export function verifyWebhookSignature(
  payloadJson: string,
  timestamp: string,
  secret: string,
  signatureHeader: string,
): boolean {
  const expected = signWebhookPayload(payloadJson, timestamp, secret);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signatureHeader, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}
