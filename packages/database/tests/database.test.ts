import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  decryptString,
  deriveMasterKey,
  encryptString,
  generateApiKey,
  hashApiKey,
  signWebhookPayload,
  verifyWebhookSignature,
} from '../src/crypto.js';

describe('@numa/database crypto', () => {
  it('encrypts and decrypts payloads', () => {
    const key = deriveMasterKey('numa-unit-test-master-key-123');
    const { ciphertext } = encryptString('{"secret":"wa"}', key);
    assert.equal(decryptString(ciphertext, key), '{"secret":"wa"}');
  });

  it('generates and hashes API keys deterministically', () => {
    const { rawKey, keyHash, keyPrefix } = generateApiKey();
    assert.ok(rawKey.startsWith('numa_live_'));
    assert.equal(keyPrefix, rawKey.slice(0, 16));
    assert.equal(hashApiKey(rawKey), keyHash);
  });

  it('signs and verifies HMAC-SHA256 webhook payloads', () => {
    const payload = JSON.stringify({ event: 'message.received' });
    const ts = '1734799999';
    const sig = signWebhookPayload(payload, ts, 'whsec_test');
    assert.equal(verifyWebhookSignature(payload, ts, 'whsec_test', sig), true);
    assert.equal(verifyWebhookSignature(payload, ts, 'wrong', sig), false);
  });
});
