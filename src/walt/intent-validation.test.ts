import assert from 'node:assert/strict';
import { test } from 'node:test';
import { emptyIntent } from './contracts.ts';
import { syntheticCatalog } from './eval-fixture.ts';
import { catalogVocabulary } from './intent.ts';
import { validateWaltCandidate } from './intent-validation.ts';
import { mockWaltModel } from './model.ts';
import { referenceCatalog } from './reference.ts';

const synthetic = catalogVocabulary(syntheticCatalog);
const reference = catalogVocabulary(referenceCatalog);
const ambiguous = { ...emptyIntent, kind: 'ambiguous' } as const;
const named = {
  kind: 'collection', artistNames: [], instrumentNames: [], versions: [], tempo: null, trackDurationMs: null,
  durationLimitMs: null, excludedArtistNames: [], excludedRecordingNames: [], excludedInstrumentNames: [], limit: 8,
};

test('provider candidate stages distinguish schema, entity, model and host rejection', () => {
  const schema = validateWaltCandidate('Make a set', { ...named, limit: 'eight' }, synthetic);
  const entity = validateWaltCandidate('Make a set and skip Juniper Bells', {
    ...named, excludedArtistNames: ['Juniper Bell'],
  }, synthetic);
  const modelAmbiguity = validateWaltCandidate('Make a set', ambiguous, synthetic);
  const unsupported = validateWaltCandidate('Make a set', { ...emptyIntent, kind: 'unsupported' }, synthetic);
  const host = validateWaltCandidate('Make a live set', named, synthetic);
  assert.deepEqual([schema, entity, modelAmbiguity, unsupported, host].map((result) => 'code' in result && result.code),
    ['schema-rejected', 'entity-unresolved', 'model-ambiguous', 'model-unsupported', 'host-policy-rejected']);
  assert.equal('reason' in host && host.reason, 'constraint-mismatch');
});

test('orthographic aliases and mixed exclusions resolve to independent reference identities', () => {
  const result = validateWaltCandidate('Make a collection; exclude BB King and The Weight', {
    ...named, excludedArtistNames: ['B.B. King'], excludedRecordingNames: ['The Weight'],
  }, reference);
  assert.ok(!('code' in result), JSON.stringify(result));
  assert.deepEqual(result.intent.excludedArtistIds, [reference.artists.get('b.b. king')]);
  assert.deepEqual(result.intent.excludedRecordingIds, [reference.recordings.get('the weight')]);
});

test('unqualified recording title collisions cannot be resolved to one edition', async () => {
  const cinder = syntheticCatalog.find((row) => row.title.value === 'Cinder');
  assert.ok(cinder);
  const duplicate = {
    ...cinder, id: 'synthetic:alternate-cinder',
    release: { ...cinder.release, value: 'A different edition' },
  };
  const vocabulary = catalogVocabulary([...syntheticCatalog, duplicate]);
  const broad = 'Make a set; exclude Cinder';
  const specific = 'Make a set; exclude Cinder by Hollow Road on A different edition';
  const controller = new AbortController();
  const unresolved = await mockWaltModel.interpret(broad, vocabulary, controller.signal);
  const resolved = await mockWaltModel.interpret(specific, vocabulary, controller.signal);
  const broadResult = validateWaltCandidate(broad, unresolved.intent, vocabulary);
  const specificResult = validateWaltCandidate(specific, resolved.intent, vocabulary);
  assert.equal('code' in broadResult && broadResult.code, 'entity-unresolved');
  assert.deepEqual(!('code' in specificResult) && specificResult.intent.excludedRecordingIds, [duplicate.id]);
});

test('host duration clarification supersedes a schema-valid guess and retains verified constraints', () => {
  const request = 'Make a live collection under 4 minutes; exclude Amber and Hollow Road';
  const guessed = { ...named, durationLimitMs: 239999 };
  const pending = validateWaltCandidate(request, guessed, synthetic);
  const perTrack = validateWaltCandidate(request, guessed, synthetic, 'recording');
  const total = validateWaltCandidate(request, guessed, synthetic, 'collection');
  assert.ok(!('code' in pending) && !('code' in perTrack) && !('code' in total));
  assert.deepEqual(pending.clarification, { kind: 'duration-scope', limitMs: 239999 });
  assert.equal(pending.intent.durationLimitMs, null);
  assert.equal(pending.intent.trackDurationMs, null);
  for (const result of [pending, perTrack, total]) {
    assert.deepEqual(result.intent.versions, ['live']);
    assert.deepEqual(result.intent.excludedRecordingIds, ['synthetic:amber']);
    assert.deepEqual(result.intent.excludedArtistIds, ['synthetic:artist:hollow-road']);
  }
  assert.deepEqual(perTrack.intent.trackDurationMs, { min: 0, max: 239999 });
  assert.equal(perTrack.intent.durationLimitMs, null);
  assert.equal(total.intent.durationLimitMs, 239999);
  assert.equal(total.intent.trackDurationMs, null);
});

test('a positive version qualifier after an exclusion does not become a version exclusion', async () => {
  const request = 'Make a set; skip Amber, only live recordings';
  const candidate = await mockWaltModel.interpret(request, synthetic, new AbortController().signal);
  const result = validateWaltCandidate(request, candidate.intent, synthetic);
  assert.ok(!('code' in result));
  assert.deepEqual(result.intent.versions, ['live']);
  assert.deepEqual(result.intent.excludedRecordingIds, ['synthetic:amber']);
});

test('there is no clarification for unsupported operations, contradictory filters or conflicting scope markers', () => {
  const attempts = [
    ['Export a playlist under 4 minutes to Spotify', 'host-policy-rejected'],
    ['Make a studio set under 4 minutes; exclude studio', 'contradictory-constraints'],
    ['Build a set with each recording under 4 minutes total', 'host-policy-rejected'],
    ['Build a set exactly 4 minutes total', 'host-policy-rejected'],
    ['Build a set at least 4 minutes total', 'host-policy-rejected'],
    ['Build a set under 4 minutes; exclude a mystery artist', 'entity-unresolved'],
  ] as const;
  for (const [request, reason] of attempts) {
    const result = validateWaltCandidate(request, named, synthetic);
    assert.equal('code' in result && result.code, reason, request);
  }
});
