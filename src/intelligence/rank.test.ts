import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildCollection, rankCatalog } from './rank.ts';
import type { CatalogRecording, Evidence, RankedRecording, RankRequest } from './contracts.ts';

function fact<T>(sourceId: string, value: T, kind: Evidence<T>['kind'] = 'catalog'): Evidence<T> {
  return {
    value,
    provider: kind === 'estimate' ? 'AcousticBrainz' : 'MusicBrainz',
    sourceId,
    license: 'CC0-1.0',
    observedAt: '2026-12-25T19:00:00Z',
    kind,
  };
}

function recording(id: string, fields: Partial<CatalogRecording> = {}): CatalogRecording {
  return {
    id,
    confidence: 'edition-linked',
    title: fact(id + ':title', id),
    artist: fact(id + ':artist-name', 'Artist ' + id),
    artistId: fact(id + ':artist', id + '-artist'),
    release: fact(id + ':release', 'Release ' + id),
    editionId: fact(id + ':edition', id + '-edition'),
    year: null,
    version: null,
    durationMs: null,
    bpm: null,
    key: null,
    instruments: null,
    relatedRecordingIds: null,
    relatedArtistIds: null,
    ...fields,
  };
}

function request(change: Partial<RankRequest> = {}): RankRequest {
  return {
    seedIds: [], artistIds: [], instruments: [], versions: [],
    tempo: null, durationLimitMs: null, limit: 20, ...change,
  };
}

function ids(items: readonly RankedRecording[]): string[] {
  return items.map((item) => item.recording.id);
}

test('prefers evidenced artist and instrument matches, with normalized unique terms and stable ties', () => {
  const preferred = recording('preferred', {
    artistId: fact('preferred:artist', 'favorite'),
    instruments: fact('preferred:credits', ['Organ', 'organ', 'Slide Guitar']),
  });
  const instrument = recording('instrument', { instruments: fact('instrument:credits', ['Slide Guitar']) });
  const related = recording('related', { relatedArtistIds: fact('related:artists', ['favorite']) });
  const unmatchedA = recording('alpha');
  const unmatchedB = recording('zulu');
  const catalog = [unmatchedB, related, preferred, unmatchedA, instrument];
  const preferences = request({ artistIds: ['favorite'], instruments: [' slide guitar ', 'SLIDE GUITAR'] });
  const result = rankCatalog(catalog, preferences);
  assert.deepEqual(ids(result), ['preferred', 'instrument', 'related', 'alpha', 'zulu']);
  assert.equal(result[0]?.score, 12);
  assert.deepEqual(result[0]?.evidenceIds, ['preferred:artist', 'preferred:credits']);
  assert.deepEqual(result[2]?.evidenceIds, ['related:artists']);
  assert.equal(result[3]?.score, 0);
  assert.deepEqual(result[3]?.reasons, ['No matching preference or seed evidence']);
  assert.deepEqual(result, rankCatalog([...catalog].reverse(), preferences));
});

test('requires evidence for version and tempo filters and labels tempo estimates', () => {
  const catalog = [
    recording('unknown-version', { bpm: fact('unknown-version:bpm', 100, 'estimate') }),
    recording('unknown-bpm', { version: fact('unknown-bpm:version', 'live') }),
    recording('studio', { version: fact('studio:version', 'studio'), bpm: fact('studio:bpm', 100, 'estimate') }),
    recording('too-fast', { version: fact('too-fast:version', 'live'), bpm: fact('too-fast:bpm', 111, 'estimate') }),
    recording('live-boundary', { version: fact('live-boundary:version', 'live'), bpm: fact('live-boundary:bpm', 110, 'estimate') }),
  ];
  const result = rankCatalog(catalog, request({ versions: ['live'], tempo: { min: 90, max: 110 } }));
  assert.deepEqual(ids(result), ['live-boundary']);
  assert.ok(result[0]?.reasons.includes('Requested version: live'));
  assert.ok(result[0]?.reasons.includes('Estimated tempo in range: 110 BPM'));
  assert.ok(result[0]?.evidenceIds.includes('live-boundary:bpm'));
});

test('uses a documented artist relationship, credit overlap and comparable acoustic estimates from seeds', () => {
  const seed = recording('seed', {
    artistId: fact('seed:artist', 'seed-performer'),
    relatedArtistIds: fact('seed:related-artists', ['related-performer']),
    instruments: fact('seed:credits', ['Piano']),
    bpm: fact('seed:bpm', 95, 'estimate'),
    key: fact('seed:key', 'E major', 'estimate'),
  });
  const similar = recording('similar', {
    artistId: fact('similar:artist', 'related-performer'),
    instruments: fact('similar:credits', ['Piano']),
    bpm: fact('similar:bpm', 99, 'estimate'),
    key: fact('similar:key', 'E major', 'estimate'),
  });
  const incomplete = recording('incomplete', { bpm: fact('incomplete:bpm', 99, 'estimate') });
  const result = rankCatalog([seed, incomplete, similar], request({ seedIds: ['seed', 'absent', 'seed'] }));
  assert.deepEqual(ids(result), ['similar', 'incomplete']);
  assert.equal(result[0]?.score, 8);
  assert.equal(result[1]?.score, 3);
  assert.deepEqual(result[0]?.reasons, [
    'Catalog artist relationship to “seed”',
    'Shares instrument credits with “seed”: Piano',
    'Estimated tempos within 15 BPM of “seed”',
    'Same estimated key as “seed”',
  ]);
  assert.ok(result[0]?.evidenceIds.includes('seed:related-artists'));
  assert.ok(result[0]?.evidenceIds.includes('similar:key'));
  assert.deepEqual(result[1]?.evidenceIds, ['incomplete:bpm', 'seed:bpm', 'seed:title']);
});

test('scores direct recording relationships without merging distinct recordings', () => {
  const seed = recording('seed', { relatedRecordingIds: fact('seed:recording-links', ['linked']) });
  const result = rankCatalog([seed, recording('unlinked'), recording('linked')], request({ seedIds: ['seed'] }));
  assert.deepEqual(ids(result), ['linked', 'unlinked']);
  assert.deepEqual(result[0]?.reasons, ['Catalog recording relationship to “seed”']);
  assert.deepEqual(result[0]?.evidenceIds, ['seed:recording-links', 'seed:title']);
});

test('recognizes duplicate recording IDs and keeps separate editions represented by distinct recording identities', () => {
  const provisional = recording('same-id', { artist: fact('first:artist', 'provisional display credit') });
  const corroborated = recording('same-id', {
    confidence: 'corroborated',
    artist: fact('second:artist', 'corroborated display credit'),
  });
  const liveVersion = recording('separate-take', {
    title: fact('different:title', corroborated.title.value),
    version: fact('different:version', 'live'),
  });
  const result = rankCatalog([provisional, liveVersion, corroborated, liveVersion], request());
  assert.deepEqual(ids(result), ['same-id', 'separate-take']);
  assert.equal(result[0]?.recording.artist.value, 'corroborated display credit');
  assert.equal(rankCatalog([provisional, liveVersion], request({ limit: 0 })).length, 0);
});

test('ranks a viable known-duration track ahead of an unknown or over-budget match when capped', () => {
  const unknown = recording('unknown', { artistId: fact('unknown:artist', 'favorite') });
  const oversized = recording('oversized', {
    artistId: fact('oversized:artist', 'favorite'),
    durationMs: fact('oversized:duration', 120_001),
  });
  const fits = recording('fits', { durationMs: fact('fits:duration', 120_000) });
  const ranked = rankCatalog([unknown, oversized, fits], request({ artistIds: ['favorite'], durationLimitMs: 120_000, limit: 2 }));
  assert.deepEqual(ids(ranked), ['fits', 'unknown']);
  const collection = buildCollection(ranked, 120_000);
  assert.deepEqual(ids(collection.items), ['fits']);
  assert.equal(collection.durationMs, 120_000);
  assert.equal(collection.excludedUnknownDuration, 1);
});

test('duration packing skips records that do not fit, records unknowns, and avoids duplicates', () => {
  const entry = (id: string, durationMs: number | null): RankedRecording => ({
    recording: recording(id, { durationMs: durationMs === null ? null : fact(id + ':duration', durationMs) }),
    reasons: [], evidenceIds: [], score: 0,
  });
  const first = entry('first', 110_000);
  const ranked = [first, entry('does-not-fit', 90_000), entry('unknown', null), entry('fits', 70_000), first];
  const collection = buildCollection(ranked, 180_000);
  assert.deepEqual(ids(collection.items), ['first', 'fits']);
  assert.equal(collection.durationMs, 180_000);
  assert.equal(collection.excludedUnknownDuration, 1);
  const uncapped = buildCollection(ranked, null);
  assert.deepEqual(ids(uncapped.items), ['first', 'does-not-fit', 'unknown', 'fits']);
  assert.equal(uncapped.durationMs, null);
});

test('rejects invalid ranking or duration constraints instead of removing them', () => {
  assert.throws(() => rankCatalog([], request({ limit: Infinity })), RangeError);
  assert.throws(() => rankCatalog([], request({ tempo: { min: 110, max: 90 } })), RangeError);
  assert.throws(() => buildCollection([], -1), RangeError);
});
