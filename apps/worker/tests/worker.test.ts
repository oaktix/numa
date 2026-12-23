import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isAuthorizedInternalRequest } from '../src/server.js';

describe('@numa/worker internal auth', () => {
  it('accepts valid x-numa-internal-secret or Bearer token', () => {
    assert.equal(
      isAuthorizedInternalRequest({ 'x-numa-internal-secret': 'sec-123' }, 'sec-123'),
      true,
    );
    assert.equal(
      isAuthorizedInternalRequest({ authorization: 'Bearer sec-123' }, 'sec-123'),
      true,
    );
  });

  it('rejects missing or invalid internal secret', () => {
    assert.equal(isAuthorizedInternalRequest({}, 'sec-123'), false);
    assert.equal(
      isAuthorizedInternalRequest({ 'x-numa-internal-secret': 'wrong' }, 'sec-123'),
      false,
    );
  });
});
