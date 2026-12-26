import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyIntent, type WaltIntent, type WaltModel } from './contracts.ts';
import { runWalt } from './engine.ts';
import { syntheticCatalog } from './eval-fixture.ts';

function liveWithIntent(intent: WaltIntent): WaltModel {
  return { mode: 'live', id: 'live-stub', async interpret() {
    return { intent, usage: null, estimatedCostUsd: null };
  } };
}

test('Live shape-valid intent cannot omit recognized versions, duration or exclusions', async () => {
  const request = 'Build a collection of live recordings total under 8 minutes; exclude Juniper Bell';
  const baseline = await runWalt(request, { catalog: syntheticCatalog });
  assert.equal(baseline.intent?.kind, 'collection');
  assert.ok(baseline.intent);
  const { intent } = baseline;
  for (const interpretation of [
    { ...intent, versions: [] },
    { ...intent, durationLimitMs: null },
    { ...intent, excludedArtistIds: [] },
    { ...intent, limit: 50 },
  ]) {
    const run = await runWalt(request, { catalog: syntheticCatalog, model: liveWithIntent(interpretation) });
    assert.equal(run.state, 'abstained');
    assert.equal(run.reason, 'constraint-mismatch');
    assert.equal(run.proposal, null);
    assert.deepEqual(run.steps.map(({ tool }) => tool), ['interpret_request']);
    assert.deepEqual(run.intent, interpretation);
  }
});

test('Recognized unsupported actions stay blocked even if the adapter changes their intent', async () => {
  const run = await runWalt('Export the collection to Spotify', {
    catalog: syntheticCatalog, model: liveWithIntent(emptyIntent),
  });
  assert.equal(run.reason, 'unsupported-request');
  assert.equal(run.proposal, null);
  assert.equal(run.steps.length, 1);
});
