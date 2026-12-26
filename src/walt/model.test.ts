import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runWalt } from './engine.ts';
import { syntheticCatalog } from './eval-fixture.ts';

test('unparsed constraints never turn into an unrestricted collection', async () => {
  const variants = [
    'Build a collection with no piano or glockenspiel',
    'Build a collection. Prefer Chimes at 95 BPM',
  ];
  for (const request of variants) {
    const run = await runWalt(request, { catalog: syntheticCatalog });
    assert.equal(run.state, 'abstained', request);
    assert.equal(run.proposal, null, request);
    assert.equal(run.steps.length, 1, request);
  }
});

test('the mock can enforce two distinct duration ranges and multiple explicit exclusions', async () => {
  const run = await runWalt(
    'Build a collection, between 3 and 5 minutes per track; total under 8 minutes; exclude Juniper Bell and Bough',
    { catalog: syntheticCatalog },
  );
  assert.equal(run.state, 'awaiting-approval', run.reason ?? undefined);
  assert.ok(run.proposal?.items.length);
  assert.ok(run.proposal.durationMs && run.proposal.durationMs < 480_000);
  for (const { recording } of run.proposal.items) {
    assert.notEqual(recording.artist.value, 'Juniper Bell');
    assert.notEqual(recording.title.value, 'Bough');
    assert.ok(recording.durationMs && recording.durationMs.value >= 180_000 && recording.durationMs.value <= 300_000);
  }
});

test('an exclusive artist or instrument cannot silently become a soft preference', async () => {
  for (const request of ['Build a collection only by Juniper Bell', 'Build a collection with piano only']) {
    const run = await runWalt(request, { catalog: syntheticCatalog });
    assert.equal(run.reason, 'unsupported-request');
    assert.equal(run.proposal, null);
  }
});

test('recording counts preserve strict ceilings and decline explicit minimum or exact totals', async () => {
  const catalog = syntheticCatalog;
  for (const [request, limit] of [
    ['Make a collection with less than 2 recordings', 1],
    ['Make a collection with under 2 recordings and each under 4 minutes', 1],
    ['Make a collection with 2 recordings or less', 2],
  ] as const) {
    const run = await runWalt(request, { catalog });
    assert.equal(run.intent?.limit, limit, request);
    assert.equal(run.proposal?.items.length, limit, request);
  }
  for (const request of [
    'Make a collection with more than 2 recordings',
    'Make a collection with 2 recordings minimum',
    'Make a collection with exactly 2 recordings',
  ]) {
    assert.equal((await runWalt(request, { catalog })).proposal, null, request);
  }
});

test('entity cues and compound exclusions cannot broaden a collection', async () => {
  for (const request of ['Make a collection by The The', 'Make a collection and prefer The The', 'Make a collection by All']) {
    const run = await runWalt(request, { catalog: syntheticCatalog });
    assert.equal(run.diagnostic?.code, 'entity-unresolved', request);
    assert.equal(run.proposal, null, request);
  }
  for (const request of ['Make a collection; omit live Amber', 'Make a collection; omit Bough with organ']) {
    assert.equal((await runWalt(request, { catalog: syntheticCatalog })).proposal, null, request);
  }
});

test('duration alternatives stay unresolved and explicit per-recording limits execute directly', async () => {
  const catalog = syntheticCatalog;
  const alternatives = await runWalt('Build a collection, each under 4 minutes or total under 8 minutes', { catalog });
  assert.equal(alternatives.proposal, null);
  const explicit = await runWalt('Build a collection under 4 minutes for each track', { catalog });
  assert.equal(explicit.clarification, null);
  assert.deepEqual(explicit.intent?.trackDurationMs, { min: 0, max: 239_999 });
  assert.ok(explicit.proposal);
});

test('ranges with conflicting single-bound comparators never reach proposal', async () => {
  for (const request of [
    'Build a live collection under 2 to 5 minutes each',
    'Build a live collection at least 80 to 100 BPM',
  ]) {
    const run = await runWalt(request, { catalog: syntheticCatalog });
    assert.equal(run.state, 'abstained', request);
    assert.equal(run.proposal, null, request);
  }
});

test('a comma-separated exclusion list survives duration clarification', async () => {
  const request = 'Build a collection under 8 minutes; exclude Juniper Bell, Hollow Road';
  const pending = await runWalt(request, { catalog: syntheticCatalog });
  assert.equal(pending.state, 'needs-clarification');
  assert.equal(pending.proposal, null);
  assert.deepEqual(pending.intent?.excludedArtistIds, ['synthetic:artist:juniper-bell', 'synthetic:artist:hollow-road']);
  const unknown = await runWalt('Build a collection under 8 minutes; exclude Juniper Bell, Total', { catalog: syntheticCatalog });
  assert.equal(unknown.diagnostic?.code, 'entity-unresolved');
  assert.equal(unknown.proposal, null);
  const resumed = await runWalt(request, { catalog: syntheticCatalog, durationScope: 'recording' });
  assert.deepEqual(resumed.intent?.excludedArtistIds, pending.intent?.excludedArtistIds);
  assert.ok(resumed.proposal?.items.length);
  assert.ok(resumed.proposal.items.every(({ recording }) =>
    !pending.intent?.excludedArtistIds.includes(recording.artistId?.value ?? '')));
});
