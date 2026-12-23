import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { NumaMcpClient } from '../src/client.js';

describe('@numa/mcp client', () => {
  it('sends Bearer token and sender_id on numa_send_message', async () => {
    let capturedUrl = '';
    let capturedAuth = '';
    let capturedBody = '';

    const mockFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      capturedUrl = String(input);
      capturedAuth = (init?.headers as Record<string, string>)?.Authorization ?? '';
      capturedBody = String(init?.body ?? '');
      return new Response(
        JSON.stringify({ success: true, message_id: 'msg-1', status: 'queued' }),
        { status: 202, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    const client = new NumaMcpClient({
      baseUrl: 'http://localhost:3000',
      apiKey: 'numa_live_test123',
      fetchFn: mockFetch,
    });

    const res = await client.sendMessage({
      sender_id: '9f8c2a10-4b3e-4e1a-9a11-112233445566',
      to: '+2348012345678',
      text: 'Hello from MCP!',
    });

    assert.equal(capturedUrl, 'http://localhost:3000/api/v1/messages');
    assert.equal(capturedAuth, 'Bearer numa_live_test123');
    assert.ok(capturedBody.includes('Hello from MCP!'));
    assert.equal(res.status, 'queued');
  });

  it('throws clear error when NUMA_API_KEY is missing on authenticated calls', async () => {
    const client = new NumaMcpClient({ baseUrl: 'http://localhost:3000', apiKey: '' });
    await assert.rejects(() => client.listSenders(), /NUMA_API_KEY is required/);
  });
});
