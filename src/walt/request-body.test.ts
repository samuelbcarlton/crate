import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readWaltBody } from './request-body.ts';

const endpoint = 'http://localhost/api/walt';

test('Walt request reader rejects size and malformed payloads before tool execution', async () => {
  assert.deepEqual(await readWaltBody(new Request(endpoint, {
    method: 'POST', headers: { 'Content-Length': '15001' }, body: '{}',
  })), { ok: false, status: 413 });
  assert.deepEqual(await readWaltBody(new Request(endpoint, { method: 'POST', body: 'x'.repeat(15001) })),
    { ok: false, status: 413 });
  assert.deepEqual(await readWaltBody(new Request(endpoint, { method: 'POST', body: '{' })),
    { ok: false, status: 400 });
  assert.deepEqual(await readWaltBody(new Request(endpoint, { method: 'POST', body: '{"action":"run"}' })),
    { ok: true, body: { action: 'run' } });
});

test('Walt request deadline cancels a slow stream even if its cancellation does not settle', async () => {
  const source = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('{'));
    },
    cancel() { return new Promise<void>(() => {}); },
  });
  const init = { method: 'POST', body: source, duplex: 'half' };
  assert.deepEqual(await readWaltBody(new Request(endpoint, init), 15), { ok: false, status: 408 });
  assert.equal(source.locked, false);
});
