import assert from 'node:assert/strict';
import { test } from 'node:test';
import { recordings as fictional } from '../domain/catalog.ts';
import research from '../intelligence/catalog.json' with { type: 'json' };
import {
  formatRecordingDuration, libraryCatalog, libraryIdentityEditions,
  libraryRecording, searchLibraryCatalog, versionLabel,
} from './catalog.ts';

test('the real library resolves only corroborated recording IDs with two edition citations', () => {
  assert.equal(libraryCatalog.length, 56);
  assert.equal(new Set(libraryCatalog.map(({ id }) => id)).size, 56);
  for (const recording of libraryCatalog) {
    assert.equal(libraryRecording(recording.id), recording);
    assert.equal(recording.confidence, 'corroborated');
    assert.equal(new Set(libraryIdentityEditions(recording.id)).size, 2);
  }
  for (const { id } of fictional) assert.equal(libraryRecording(id), undefined);
  assert.ok(research.some(({ id, confidence }) => confidence === 'edition-linked' && !libraryRecording(id)));
});

test('library search tolerates title punctuation and keeps unknown versions out of verified filters', () => {
  const matches = searchLibraryCatalog('BB King', 'live');
  assert.equal(matches.length, 10);
  assert.equal(searchLibraryCatalog('B.B. King', 'live').length, 10);
  assert.equal(searchLibraryCatalog('it’s my own fault').length, 1);
  assert.equal(searchLibraryCatalog('Brothers in Arms', 'studio').length, 0);
  assert.ok(searchLibraryCatalog('Brothers in Arms', 'unknown').length > 0);
  assert.ok(matches.every((recording) => recording.version?.value === 'live'));
  assert.equal(versionLabel(libraryCatalog[0]!), 'Version unknown');
  assert.equal(formatRecordingDuration(688506), '11:28');
  assert.equal(formatRecordingDuration(null), 'Unknown');
});
