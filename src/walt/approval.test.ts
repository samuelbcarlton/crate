import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createApprovalService } from './approval.ts';
import { persistWaltDraft } from './browser-drafts.ts';

test('Walt approval is owner, revision, content, order, expiry and confirmation bound', () => {
  let time = 1;
  const service = createApprovalService(randomBytes(32), () => time);
  const owner = randomUUID();
  const draft = { draftId: 'draft-1', revision: 1, recordingIds: ['first', 'second'] } as const;
  const token = service.issue(owner, draft);
  const input = { ...draft, token, confirm: true };

  assert.equal(service.approve(owner, { ...input, confirm: false }).ok, false);
  assert.deepEqual(service.approve(randomUUID(), input), { ok: false, reason: 'unauthorized' });
  assert.deepEqual(service.approve(owner, { ...input, recordingIds: ['second', 'first'] }), { ok: false, reason: 'mismatch' });
  assert.equal(service.approve(owner, { ...input, revision: 2 }).ok, false);
  assert.equal(service.approve(owner, { ...input, token: 'x' + token }).ok, false);

  const first = service.approve(owner, input);
  const retry = service.approve(owner, input);
  assert.deepEqual(first, { ok: true, receipt: draft });
  assert.deepEqual(retry, first);
  time += 10 * 60 * 1000;
  assert.deepEqual(service.approve(owner, input), { ok: false, reason: 'expired' });
});

test('Repeated approval receipts create one local draft and reject divergent content', () => {
  const entries = new Map<string, string>();
  const storage = { getItem: (key: string) => entries.get(key) ?? null, setItem: entries.set.bind(entries) };
  const draft = { draftId: 'draft-1', revision: 1, recordingIds: ['first'] } as const;
  assert.equal(persistWaltDraft(storage, draft), 'saved');
  assert.equal(persistWaltDraft(storage, draft), 'already-saved');
  assert.equal(entries.size, 1);
  assert.throws(() => persistWaltDraft(storage, { ...draft, recordingIds: ['second'] }));
});
