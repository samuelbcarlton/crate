import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createClarificationService } from './continuation.ts';
import { createApprovalService } from './approval.ts';

const key = Buffer.alloc(32, 3);
const owner = '00000000-0000-4000-8000-000000000001';
const anotherOwner = '00000000-0000-4000-8000-000000000002';
const context = {
  owner,
  request: 'Original request',
  preferences: { artistIds: ['artist-id'], instruments: [], comparisonWinners: [] },
};

test('clarification capability binds the browser and original request context and expires', () => {
  let now = 1000;
  const service = createClarificationService(key, () => now);
  const token = service.issue(context);
  assert.match(token, /^\d+\.[A-Za-z0-9_-]{43}$/);
  assert.equal(service.verify(context, token), 'valid');
  assert.equal(service.verify({ ...context, owner: anotherOwner }, token), 'invalid');
  assert.equal(service.verify({ ...context, request: 'Changed request' }, token), 'invalid');
  assert.equal(service.verify({ ...context, preferences: undefined }, token), 'invalid');
  assert.equal(service.verify({ ...context, preferences: { ...context.preferences, artistIds: [] } }, token), 'invalid');
  assert.equal(service.verify(context, token.slice(1)), 'invalid');
  now += 10 * 60 * 1000;
  assert.equal(service.verify(context, token), 'expired');
});

test('clarification and approval capabilities are separate', () => {
  const clarification = createClarificationService(key);
  const approval = createApprovalService(key);
  const draft = { draftId: 'draft', revision: 1 as const, recordingIds: ['recording'] };
  assert.equal(clarification.verify(context, approval.issue(owner, draft)), 'invalid');
  assert.deepEqual(approval.approve(owner, { ...draft, confirm: true, token: clarification.issue(context) }), {
    ok: false, reason: 'unauthorized',
  });
});
