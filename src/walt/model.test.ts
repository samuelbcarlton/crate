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
