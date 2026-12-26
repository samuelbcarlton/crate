import assert from 'node:assert/strict';
import { test } from 'node:test';
import { libraryCatalog } from '../library/catalog.ts';
import { createBrowserWaltSession } from './browser-session.ts';
import { equalPlainData } from './plain-data.ts';

test('browser clarification preserves exclusions, a version and the original preferences before explicit approval', async () => {
  const session = createBrowserWaltSession();
  const preferred = libraryCatalog.find(({ title, version }) => title.value === 'Help the Poor' && version?.value === 'live');
  assert.ok(preferred);
  const comparisonWinners = [preferred.id];
  const first = session.run({
    request: 'Build a live collection under 12 minutes; exclude Please Love Me, The Weight; at most 2 tracks',
    preferences: { artistIds: [], instruments: [], comparisonWinners },
  });
  comparisonWinners.pop();
  const { run: pending } = await first;
  assert.equal(pending.state, 'needs-clarification');
  assert.equal(pending.proposal, null);
  assert.throws(() => session.approve(pending.runId));

  const { run: resolved } = await session.clarify(pending.runId, 'collection');
  assert.equal(resolved.state, 'awaiting-approval');
  assert.equal(resolved.model.mode, 'mock');
  assert.equal(resolved.model.usage, null);
  assert.ok(resolved.intent);
  assert.equal(resolved.intent.durationLimitMs, 719999);
  assert.equal(resolved.intent.limit, 2);
  assert.deepEqual(resolved.intent.versions, ['live']);
  assert.equal(resolved.intent.excludedRecordingIds.length, 2);
  const items = resolved.proposal?.items;
  assert.ok(items && items.length === 2);
  assert.equal(items[0]?.recording.id, preferred.id);
  assert.ok(items[0]?.reasons.includes('Preferred in your saved comparisons'));
  assert.ok(items.every(({ recording }) => recording.version?.value === 'live'
    && !['Please Love Me', 'The Weight'].includes(recording.title.value)));

  const receipt = { draftId: resolved.runId, revision: 1, recordingIds: items.map(({ recording }) => recording.id) };
  assert.ok(items[0]);
  Object.assign(items[0].recording, { id: 'changed-by-view' });
  assert.ok(libraryCatalog.some(({ id }) => id === receipt.recordingIds[0]));
  assert.throws(() => createBrowserWaltSession().approve(resolved.runId));
  assert.deepEqual(session.approve(resolved.runId), receipt);
  assert.deepEqual(session.approve(resolved.runId), receipt);
  await assert.rejects(session.clarify(pending.runId, 'recording'));
});

test('new requests invalidate pending continuation and approval and supersede unfinished work', async () => {
  const session = createBrowserWaltSession();
  const { run: pending } = await session.run({ request: 'Make a collection under 12 minutes' });
  assert.equal(pending.state, 'needs-clarification');
  const { run: proposal } = await session.run({ request: 'Make a live collection' });
  assert.equal(proposal.state, 'awaiting-approval');
  await assert.rejects(session.clarify(pending.runId, 'recording'));
  const older = session.run({ request: 'Make a studio collection' });
  const newer = session.run({ request: 'Make a live collection' });
  const [superseded, latest] = await Promise.allSettled([older, newer]);
  assert.equal(superseded.status, 'rejected');
  assert.equal(latest.status, 'fulfilled');
  assert.throws(() => session.approve(proposal.runId));
  assert.equal(latest.value.run.state, 'awaiting-approval');
  assert.equal(session.approve(latest.value.run.runId).draftId, latest.value.run.runId);
});

test('browser-neutral equality preserves exact ordered data and rejects getters and forged shapes', () => {
  assert.equal(equalPlainData({ count: 2, ids: ['a', 'b'] }, { ids: ['a', 'b'], count: 2 }), true);
  assert.equal(equalPlainData({ count: 2, ids: ['a', 'b'] }, { ids: ['b', 'a'], count: 2 }), false);
  assert.equal(equalPlainData({ count: 2 }, { count: '2' }), false);
  assert.equal(equalPlainData(new Array(2), []), false);
  assert.equal(equalPlainData({ get count() { throw new Error('getter must not be called'); } }, { count: 2 }), false);
});
