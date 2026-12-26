import assert from 'node:assert/strict';
import test from 'node:test';
import type { CatalogRecording, Evidence } from './contracts.ts';
import {
  authorizeWaltCall, hasTrustedEvidence, sanitizeWaltTrace, validateWaltInput, validateWaltOutput, waltTools,
} from './agent-tools.ts';

function assertion<T>(value: T, sourceId: string): Evidence<T> {
  return { value, sourceId, provider: 'MusicBrainz', license: 'CC0-1.0', kind: 'catalog', observedAt: '2026-12-26' };
}

const example: CatalogRecording = {
  id: 'example-a',
  confidence: 'edition-linked',
  title: assertion('Fixture title', 'mb-title'),
  artist: assertion('Fixture artist', 'mb-artist'),
  release: assertion('Fixture release', 'mb-release'),
  editionId: assertion('fixture-edition', 'mb-edition'),
  artistId: null, year: null, version: null, durationMs: null, bpm: null, key: null,
  instruments: null, relatedArtistIds: null, relatedRecordingIds: null,
};

const rankRequest = {
  seedIds: ['example-a'], artistIds: [], instruments: [], versions: ['studio'],
  tempo: { min: 78, max: 111 }, durationLimitMs: 1_800_000, limit: 10,
};

test('Walt tool contracts enforce precise, bounded inputs and preserve missing data', () => {
  assert.equal(validateWaltInput('get_user_preferences', {}), true);
  assert.equal(validateWaltInput('get_user_preferences', { ownerId: 'someone-else' }), false);
  assert.equal(validateWaltInput('search_catalog', { query: '  ', versions: [], limit: 10 }), false);
  assert.equal(validateWaltInput('search_catalog', { query: 'a'.repeat(161), versions: [], limit: 10 }), false);
  assert.equal(validateWaltInput('search_catalog', { query: 'Juniper', versions: ['bootleg'], limit: 10 }), false);
  assert.equal(validateWaltInput('search_catalog', { query: 'Juniper', versions: [], limit: 51 }), false);
  assert.equal(validateWaltInput('rank_candidates', rankRequest), true);
  assert.equal(validateWaltInput('rank_candidates', { ...rankRequest, tempo: { min: 110, max: 78 } }), false);
  assert.equal(validateWaltInput('rank_candidates', { ...rankRequest, durationLimitMs: 0 }), false);
  assert.equal(validateWaltInput('rank_candidates', { ...rankRequest, seedIds: Array(4) }), false);
  assert.equal(validateWaltOutput('get_recording_details', { recording: null, evidence: [] }), true);
  assert.equal(validateWaltOutput('rank_candidates', {
    matches: [{ recordingId: 'id', score: Number.NaN, reasons: ['unexpected'], evidenceIds: [] }],
  }), false);
});

test('authorization denies unregistered actions and local export without a matching owner approval', () => {
  const authority = { ownerId: 'owner-a', nowMs: 1000, approval: null };
  const value = { collectionId: 'collection-a', revision: 3, format: 'csv' } as const;
  assert.equal(authorizeWaltCall('search_catalog', { query: 'Juniper', versions: [], limit: 10 }, authority), 'allow');
  assert.equal(authorizeWaltCall('get_user_preferences', {}, { ...authority, ownerId: '' }), 'authentication-required');
  assert.equal(authorizeWaltCall('sync_to_spotify', {}, authority), 'unknown-tool');
  assert.equal(authorizeWaltCall('constructor', {}, authority), 'unknown-tool');
  assert.equal(authorizeWaltCall('export_collection', value, authority), 'approval-required');
  assert.equal(authorizeWaltCall('export_collection', { ...value, approved: true }, authority), 'invalid-arguments');
  const approved = {
    ...authority,
    approval: { ...value, tool: 'export_collection', ownerId: authority.ownerId, expiresAtMs: 1001 } as const,
  };
  assert.equal(authorizeWaltCall('export_collection', value, approved), 'allow');
  assert.equal(authorizeWaltCall('export_collection', { ...value, format: 'json' }, approved), 'approval-required');
  assert.equal(authorizeWaltCall('export_collection', { ...value, revision: 4 }, approved), 'approval-required');
  assert.equal(authorizeWaltCall('export_collection', value, { ...approved, ownerId: 'owner-b' }), 'approval-required');
  assert.equal(authorizeWaltCall('export_collection', value, { ...approved, nowMs: 1001 }), 'approval-required');
});

test('save approval binds a draft revision and idempotency key independently of the model', () => {
  const value = { draftId: 'draft-7', revision: 2, idempotencyKey: 'intent-9' };
  const authority = {
    ownerId: 'owner-a', nowMs: 1000,
    approval: { ...value, ownerId: 'owner-a', expiresAtMs: 5000, tool: 'save_collection' } as const,
  };
  assert.equal(authorizeWaltCall('save_collection', value, authority), 'allow');
  assert.equal(authorizeWaltCall('save_collection', { ...value, idempotencyKey: 'intent-10' }, authority), 'approval-required');
  assert.equal(authorizeWaltCall('save_collection', { ...value, draftId: 'draft-8' }, authority), 'approval-required');
  assert.equal(waltTools.save_collection.access, 'write-local');
  assert.equal(waltTools.export_collection.access, 'export-local');
});

test('ranking references must resolve to the independent catalog and its per-recording evidence', () => {
  const indexed = new Map([['example-a', example]]);
  const match = { recordingId: 'example-a', score: 2, reasons: ['artist match'], evidenceIds: ['mb-artist'] };
  assert.equal(hasTrustedEvidence(match, indexed), true);
  assert.equal(hasTrustedEvidence({ ...match, evidenceIds: [] }, indexed), false);
  assert.equal(hasTrustedEvidence({ ...match, evidenceIds: ['model-invented'] }, indexed), false);
  assert.equal(hasTrustedEvidence({ ...match, recordingId: 'unknown' }, indexed), false);
  assert.equal(hasTrustedEvidence({ ...match, score: 0, evidenceIds: [] }, indexed), true);
});

test('traces accept only bounded typed metrics and discard all private or free-text fields', () => {
  const trace = {
    tool: 'rank_candidates', callIndex: 2, attempt: 1, durationMs: 40,
    inputTokens: null, outputTokens: 30, outcome: 'ok',
  };
  assert.deepEqual(sanitizeWaltTrace({
    ...trace,
    apiKey: 'secret', reasoning: 'hidden', arguments: { query: 'private' }, response: 'personal result',
    userId: 'private-owner', error: 'provider response', approval: { ownerId: 'private-owner' },
  }), trace);
  assert.equal(sanitizeWaltTrace({ ...trace, tool: 'private' }), null);
  assert.equal(sanitizeWaltTrace({ ...trace, outcome: 'untrusted message' }), null);
  assert.equal(sanitizeWaltTrace({ ...trace, callIndex: 9 }), null);
  assert.equal(sanitizeWaltTrace({ ...trace, durationMs: Infinity }), null);
});
