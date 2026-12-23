import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { apiErrorResponse } from '../src/lib/api-auth.js';
import { NumaApiError } from '@numa/shared';

describe('@numa/dashboard API error formatting', () => {
  it('formats NumaApiError consistently', async () => {
    const res = apiErrorResponse(new NumaApiError('missing_sender_id', 400, 'sender_id is required'));
    assert.equal(res.status, 400);
    const body = (await res.json()) as { success: boolean; error: string };
    assert.equal(body.success, false);
    assert.equal(body.error, 'missing_sender_id');
  });
});
