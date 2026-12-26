import assert from 'node:assert/strict';
import { test } from 'node:test';
import { referenceCatalog, referenceIdentityEvidence } from './reference.ts';

test('Walt uses the adjudicated reference separately from provisional and synthetic data', () => {
  assert.equal(referenceCatalog.length, 12);
  assert.equal(new Set(referenceCatalog.map(({ id }) => id)).size, 12);
  for (const item of referenceCatalog) {
    assert.equal(item.confidence, 'corroborated');
    assert.equal(new Set(referenceIdentityEvidence[item.id]).size, 2);
  }
  assert.equal(referenceCatalog.filter(({ version }) => version?.value === 'live').length, 10);
  assert.equal(referenceCatalog.filter(({ version }) => version === null).length, 2);
  assert.equal(referenceCatalog.filter(({ bpm }) => bpm?.kind === 'estimate').length, 7);
});
