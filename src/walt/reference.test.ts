import assert from 'node:assert/strict';
import { test } from 'node:test';
import editionPairs from './reference-editions.json' with { type: 'json' };
import { referenceCatalog, referenceIdentityEvidence } from './reference.ts';

test('Walt uses the adjudicated reference separately from provisional and synthetic data', () => {
  assert.equal(referenceCatalog.length, 56);
  assert.equal(new Set(referenceCatalog.map(({ id }) => id)).size, 56);
  assert.equal(new Set(referenceCatalog.map(({ artist }) => artist.value)).size, 7);
  for (const item of referenceCatalog) {
    assert.equal(item.confidence, 'corroborated');
    assert.equal(new Set(referenceIdentityEvidence[item.id]).size, 2);
    assert.ok(item.durationMs?.value && item.durationMs.license === 'CC0-1.0');
  }
  assert.equal(referenceCatalog.filter(({ version }) => version?.value === 'live').length, 10);
  assert.equal(referenceCatalog.filter(({ version }) => version?.value === 'studio').length, 16);
  assert.equal(referenceCatalog.filter(({ version }) => version === null).length, 30);
  assert.equal(referenceCatalog.filter(({ bpm }) => bpm?.kind === 'estimate').length, 25);
  assert.equal(referenceCatalog.filter(({ instruments }) => instruments !== null).length, 22);
});

test('reference additions preserve edition durations, explicit studio evidence and quarantines', () => {
  const index = new Map(referenceCatalog.map((recording) => [recording.id, recording]));
  const conflicts = ['97f92f44-f699-4622-9ee6-450beecb6be1', '726a6c8c-5908-429b-ac5b-85cf5649cdc9'];
  for (const id of conflicts) {
    assert.equal(index.has(id), false);
  }
  for (const edition of editionPairs) {
    assert.notEqual(edition.primaryEdition, edition.alternateEdition);
    assert.equal(new Set(edition.tracks.map(({ position }) => position)).size, edition.tracks.length);
    for (const track of edition.tracks) {
      const item = index.get(track.id);
      assert.equal(item?.durationMs?.value, track.durationMs);
      assert.equal(item?.durationMs?.sourceId, edition.primaryEdition);
      assert.equal(item?.title.sourceId, edition.primaryEdition);
      assert.deepEqual(referenceIdentityEvidence[track.id], [edition.primaryEdition, edition.alternateEdition]);
      if (track.studio !== null) {
        assert.equal(item?.version?.value, 'studio');
        assert.equal(item?.version?.sourceId, track.id);
      } else {
        assert.equal(item?.version, null);
      }
    }
  }
});
