import test from 'node:test';
import assert from 'node:assert/strict';
import data from './catalog.json' with { type: 'json' };
import type { CatalogRecording } from './contracts.ts';
import { hasTrustedEvidence, validateWaltOutput } from './agent-tools.ts';
import { readDrafts } from './drafts.ts';
import { exampleRequests } from './examples.ts';
import { buildCollection, rankCatalog } from './rank.ts';

const catalog = data as readonly CatalogRecording[];
const ids = new Set(catalog.map(({ id }) => id));

test('the published catalog admits only licensed field assertions and unique recording IDs', () => {
  assert.equal(ids.size, catalog.length);
  assert.ok(catalog.some((recording) => recording.version?.value === 'live'));
  for (const recording of catalog) {
    const { id, confidence, ...fields } = recording;
    assert.ok(id && confidence);
    for (const value of Object.values(fields)) {
      if (!value) continue;
      assert.equal(value.license, 'CC0-1.0');
      assert.ok(value.sourceId && Number.isFinite(Date.parse(value.observedAt)));
      assert.equal(value.kind, value.provider === 'AcousticBrainz' ? 'estimate' : 'catalog');
    }
  }
});

test('the five real-catalog examples are nonempty and respect applicable hard constraints', () => {
  const requests = exampleRequests(catalog);
  assert.equal(requests.length, 5);
  for (const { label, request } of requests) {
    const result = buildCollection(rankCatalog(catalog, request), request.durationLimitMs);
    assert.ok(result.items.length > 0, label);
    assert.ok(result.items.every(({ recording, reasons }) => ids.has(recording.id) && reasons.length > 0));
    assert.equal(new Set(result.items.map(({ recording }) => recording.id)).size, result.items.length);
    if (request.durationLimitMs !== null) {
      assert.ok(result.durationMs !== null && result.durationMs <= request.durationLimitMs);
    }
    if (request.tempo) {
      const { min, max } = request.tempo;
      assert.ok(result.items.every(({ recording }) => recording.bpm && recording.bpm.value >= min && recording.bpm.value <= max));
    }
  }
});

test('independent drafts permit overlap and discard unrecognized or duplicate recording IDs', () => {
  const first = catalog[0]?.id;
  const second = catalog[1]?.id;
  assert.ok(first && second);
  const raw = JSON.stringify([
    { name: 'Short set', recordingIds: [first, second, first, 'foreign-recording'] },
    { name: 'Late show', recordingIds: [second] },
    { name: null, recordingIds: [first] },
  ]);
  assert.deepEqual(readDrafts(raw, ids), [
    { name: 'Short set', recordingIds: [first, second] },
    { name: 'Late show', recordingIds: [second] },
  ]);
  assert.deepEqual(readDrafts('malformed', ids), []);
});

test('deterministic rank output fits the future Walt envelope with evidence from declared seeds', () => {
  const request = exampleRequests(catalog).at(-1)?.request;
  assert.ok(request && request.seedIds.length);
  const matches = rankCatalog(catalog, request).map(({ recording, ...result }) => ({
    ...result, recordingId: recording.id,
  }));
  assert.ok(matches.length);
  assert.ok(validateWaltOutput('rank_candidates', { matches }));
  const trusted = new Map(catalog.map((recording) => [recording.id, recording]));
  assert.ok(matches.every((match) => hasTrustedEvidence(match, trusted, request.seedIds)));
  assert.ok(matches.some((match) => !hasTrustedEvidence(match, trusted)));
});
