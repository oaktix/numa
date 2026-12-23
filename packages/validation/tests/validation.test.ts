import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { sendOutboundMessageSchema } from '../src/index.js';

describe('@numa/validation', () => {
  it('accepts valid outbound message payload with sender_id', () => {
    const parsed = sendOutboundMessageSchema.safeParse({
      sender_id: '550e8400-e29b-41d4-a716-446655440000',
      to: '+2348012345678',
      type: 'text',
      text: 'Your payment has been confirmed.',
    });
    assert.equal(parsed.success, true);
  });

  it('rejects payload missing sender_id', () => {
    const parsed = sendOutboundMessageSchema.safeParse({
      to: '+2348012345678',
      type: 'text',
      text: 'Hello',
    });
    assert.equal(parsed.success, false);
  });
});
