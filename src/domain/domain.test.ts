import assert from 'node:assert/strict';
import test from 'node:test';

import {
  duplicateIds, exportDraft, initialState, readShop, recommend, recordings,
  simulateWalt, sourceRecordings, updateShop,
} from './index.ts';
import type { Draft, ShopAction, ShopState, WaltTopic } from './index.ts';

const studio = 'dry-creek-studio';
const live = 'dry-creek-live';
const unknownFields = 'green-ink-hours';

function apply(...actions: ShopAction[]): ShopState {
  return actions.reduce(updateShop, initialState);
}

test('catalog preserves source order, reports duplicates, and keeps recording versions', () => {
  assert.equal(recordings.length, 22);
  assert.equal(sourceRecordings.length, 23);
  assert.deepEqual(duplicateIds, ['signal-at-dusk']);
  assert.deepEqual(recordings.map(({ id }) => id), [...new Set(sourceRecordings.map(({ id }) => id))]);
  const [first, second] = recordings;
  assert.ok(first && second);
  assert.equal(first.id, studio);
  assert.equal(second.id, live);
  assert.equal(first.workId, second.workId);
  assert.equal(first.title.value, second.title.value);
  assert.equal(first.version.value, 'studio');
  assert.equal(second.version.value, 'live');
  assert.ok(Object.isFrozen(sourceRecordings));
  assert.ok(Object.isFrozen(first.tags.value));
});

test('authored catalog fields expose fictional provenance and unknowns stay null', () => {
  const missing = recordings.find(({ id }) => id === unknownFields);
  assert.ok(missing);
  assert.equal(missing.year, null);
  assert.equal(missing.bpm, null);
  assert.equal(missing.key, null);
  assert.equal(missing.instruments, null);
  const allEvidence = recordings.flatMap((recording) => [
    recording.title, recording.artist, recording.release, recording.version, recording.year,
    recording.bpm, recording.key, recording.instruments, recording.tags,
  ].flatMap((field) => field ? [field.evidence] : []));

  assert.ok(allEvidence.every((evidence) => evidence.kind === 'fictional' && evidence.source));
  assert.equal(allEvidence.length, new Set(allEvidence.map(({ id }) => id)).size);
});

test('collections overlap, reject duplicate additions, and leave source order intact', () => {
  const original = sourceRecordings.map(({ id }) => id);
  const state = apply(
    { type: 'create', id: 'closing', name: ' Closing Time ' },
    { type: 'add', draftId: 'closing', recordingId: studio },
    { type: 'add', draftId: 'closing', recordingId: studio },
    { type: 'add', draftId: 'closing', recordingId: live },
    { type: 'add', draftId: 'after-hours', recordingId: studio },
    { type: 'move', draftId: 'closing', recordingId: live, direction: -1 },
  );

  assert.deepEqual(state.drafts[0]?.recordingIds, [studio]);
  assert.deepEqual(state.drafts[2], { id: 'closing', name: 'Closing Time', recordingIds: [live, studio] });
  assert.deepEqual(initialState.drafts[0]?.recordingIds, []);
  assert.deepEqual(sourceRecordings.map(({ id }) => id), original);
  assert.strictEqual(updateShop(state, { type: 'create', id: 'closing', name: 'Existing' }), state);
  assert.strictEqual(updateShop(state, { type: 'add', draftId: 'closing', recordingId: 'unlisted' }), state);
  assert.strictEqual(updateShop(state, { type: 'move', draftId: 'closing', recordingId: live, direction: -1 }), state);
  assert.deepEqual(
    updateShop(state, { type: 'remove', draftId: 'closing', recordingId: studio }).drafts[2]?.recordingIds,
    [live],
  );
});

test('persisted collections and comparisons round trip', () => {
  const state = apply(
    { type: 'add', draftId: 'after-hours', recordingId: live },
    { type: 'add', draftId: 'after-hours', recordingId: studio },
    { type: 'compare', comparison: { leftId: studio, rightId: live, choice: 'left' } },
  );

  assert.deepEqual(readShop(JSON.stringify(state)), state);
  assert.strictEqual(readShop(null), initialState);
  assert.strictEqual(readShop('{incomplete'), initialState);
  assert.strictEqual(readShop('{"drafts": []}'), initialState);
});

test('storage parser discards invalid entries and retains the latest comparison per pair', () => {
  const raw = JSON.stringify({
    drafts: [
      { id: 'draft', name: 'Stacks', recordingIds: [live, 'bad', studio, live, 2] },
      { id: 'draft', name: 'Duplicate', recordingIds: [] },
      { id: 'invalid', name: [], recordingIds: [] },
    ],
    comparisons: [
      { leftId: studio, rightId: live, choice: 'left' },
      { leftId: studio, rightId: studio, choice: 'left' },
      { leftId: studio, rightId: 'bad', choice: 'right' },
      { leftId: live, rightId: studio, choice: 'right', extra: true },
    ],
  });

  assert.deepEqual(readShop(raw), {
    drafts: [{ id: 'draft', name: 'Stacks', recordingIds: [live, studio] }],
    comparisons: [{ leftId: live, rightId: studio, choice: 'right' }],
  });
});

test('directional comparison ranks unseen recordings with stable ties and traceable evidence', () => {
  const secondChoice = { leftId: studio, rightId: live, choice: 'left' } as const;
  const state = apply({ type: 'compare', comparison: secondChoice });
  const ranked = recommend(state);
  assert.deepEqual(ranked, recommend(state));
  const [first, second] = ranked;
  assert.ok(first && second);
  assert.equal(first.recording.id, 'tin-roof-reprise');
  assert.deepEqual(
    ranked.filter(({ score }) => score === second.score).map(({ recording }) => recording.id),
    ['bow-of-the-river', 'milepost-waltz', 'south-of-sable', 'sugar-maple-run'],
  );
  assert.ok(first.reasons.some((reason) => reason.includes('Backroads')));
  assert.ok(ranked.every(({ score, recording }) => score > 0 && score <= 1 && recording.workId !== 'dry-creek'));
  assert.ok(ranked.every(({ evidenceIds, recording }) => evidenceIds.every(
    (id) => [recording.tags.evidence.id, recording.instruments?.evidence.id].includes(id),
  )));
});

test('tie and skip are retained as neutral, and an inverted pair updates rather than duplicates a vote', () => {
  const state = apply(
    { type: 'compare', comparison: { leftId: studio, rightId: live, choice: 'left' } },
    { type: 'compare', comparison: { leftId: live, rightId: studio, choice: 'tie' } },
  );
  assert.equal(state.comparisons.length, 1);
  assert.deepEqual(recommend(state), recommend(initialState));

  const skipped = updateShop(state, { type: 'compare', comparison: { leftId: studio, rightId: live, choice: 'skip' } });
  assert.equal(skipped.comparisons[0]?.choice, 'skip');
  assert.deepEqual(recommend(skipped), recommend(initialState));
  assert.strictEqual(updateShop(skipped, { type: 'compare', comparison: { leftId: studio, rightId: studio, choice: 'left' } }), skipped);
});

test('comparison against a missing instrument field does not infer an instrument preference', () => {
  const state = apply({ type: 'compare', comparison: { leftId: studio, rightId: unknownFields, choice: 'left' } });
  const ranked = recommend(state);

  assert.ok(ranked.length > 0);
  assert.ok(ranked.some(({ score }) => score > 0));
  assert.ok(ranked.every(({ evidenceIds, recording }) => evidenceIds.every((id) => id === recording.tags.evidence.id)));
});

test('JSON and CSV export follow draft order and guard spreadsheet formulas', () => {
  const draft: Draft = { id: 'closing', name: '  =1+"Hi"', recordingIds: [live, studio] };
  const json = JSON.parse(exportDraft(draft, 'json'));
  assert.equal(json.format, 'crate-playlist-v1');
  assert.equal(json.name, draft.name);
  assert.deepEqual(json.tracks.map((track: { position: number; recordingId: string }) => [track.position, track.recordingId]),
    [[1, live], [2, studio]]);
  assert.deepEqual(json.tracks.map((track: { version: string }) => track.version), ['live', 'studio']);
  const csv = exportDraft(draft, 'csv');
  const [header, first, second, end] = csv.split('\r\n');
  assert.ok(header && first && second);
  assert.match(header, /"Position","Playlist","Recording ID"/);
  assert.ok(first.startsWith(`"1","'  =1+""Hi""","${live}"`));
  assert.ok(second.startsWith(`"2","'  =1+""Hi""","${studio}"`));
  assert.equal(end, '');
});

test('Walt is read-only, marked simulated, and cites fixture fields', () => {
  const topics: WaltTopic[] = ['deep-cuts', 'live', 'connections', 'my-picks'];
  const state = apply({ type: 'compare', comparison: { leftId: studio, rightId: live, choice: 'right' } });
  const before = JSON.stringify(state);

  for (const topic of topics) {
    const reply = simulateWalt(topic, state);
    assert.equal(reply.mode, 'simulation');
    assert.ok(reply.message);
    assert.ok(reply.picks.length > 0);
    assert.ok(reply.picks.every(({ recording, evidenceIds }) =>
      recordings.includes(recording) && evidenceIds.every((id) => id.startsWith(`fictional:${recording.id}:`)),
    ));
  }

  const connected = simulateWalt('connections', state).picks;
  assert.deepEqual(connected.map(({ recording }) => recording.id), [studio, live]);
  assert.ok(connected.every(({ evidenceIds }) => evidenceIds.some((id) => id.endsWith(':instruments'))));
  assert.equal(JSON.stringify(state), before);
});
