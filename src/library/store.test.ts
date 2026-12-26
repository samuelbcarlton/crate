import assert from 'node:assert/strict';
import { test } from 'node:test';
import { referenceCatalog } from '../walt/reference.ts';
import type { WaltDraft } from '../walt/approval.ts';
import { exportLibraryCollection } from './exports.ts';
import { applyLibraryAction, libraryStorageKey, readLibrary, saveLibraryApproval } from './store.ts';

const liveRecording = referenceCatalog.find(({ version }) => version?.value === 'live')!;
const unknownVersion = referenceCatalog.find(({ version }) => version === null)!;
const knownIds = [liveRecording.id, unknownVersion.id];
const provisionalId = '97f92f44-f699-4622-9ee6-450beecb6be1';
const receipt: WaltDraft = { draftId: 'approved-walt', revision: 1, recordingIds: knownIds };
const legacyKey = 'crate-walt-draft-v1:' + receipt.draftId;

function memoryStorage(entries: readonly (readonly [string, string])[] = []) {
  const data = new Map(entries);
  return {
    getItem: (name: string) => data.get(name) ?? null,
    setItem: (name: string, raw: string) => { data.set(name, raw); },
    key: (position: number) => [...data.keys()][position] ?? null,
    get length() { return data.size; },
  };
}

test('legacy Walt receipts migrate exact recording identities in order without altering any legacy bucket', () => {
  const colliding = JSON.stringify({ draftId: 'mixed', revision: 1, recordingIds: [knownIds[0], provisionalId] });
  const oldShop = JSON.stringify({ drafts: [{ id: 'old', name: 'Demo', recordingIds: ['invented'] }], comparisons: [] });
  const research = JSON.stringify([{ name: 'Research', recordingIds: [knownIds[0], provisionalId] }]);
  const storage = memoryStorage([
    [legacyKey, JSON.stringify(receipt)], ['crate-walt-draft-v1:mixed', colliding],
    ['crate-shop-v1', oldShop], ['crate-independent-drafts-v1', research],
  ]);

  assert.equal(storage.getItem(libraryStorageKey), null);
  assert.deepEqual(readLibrary(storage).collections, [{
    id: receipt.draftId, name: `Walt · ${liveRecording.title.value}`, origin: 'walt', recordingIds: knownIds,
  }]);
  assert.equal(storage.getItem(libraryStorageKey), null, 'reading does not write');
  applyLibraryAction(storage, { type: 'rename', collectionId: receipt.draftId, name: 'Night Shift' });
  applyLibraryAction(storage, { type: 'move', collectionId: receipt.draftId, recordingId: liveRecording.id, direction: 1 });

  assert.equal(storage.getItem(legacyKey), JSON.stringify(receipt));
  assert.equal(storage.getItem('crate-walt-draft-v1:mixed'), colliding);
  assert.equal(storage.getItem('crate-shop-v1'), oldShop);
  assert.equal(storage.getItem('crate-independent-drafts-v1'), research);
  assert.deepEqual(readLibrary(storage).collections, [{
    id: receipt.draftId, name: 'Night Shift', origin: 'walt', recordingIds: [...knownIds].reverse(),
  }]);
  assert.equal(saveLibraryApproval(storage, receipt), 'already-saved');
  assert.equal(readLibrary(storage).collections.length, 1);
});

test('approved original order never changes when the editable collection changes', () => {
  const storage = memoryStorage();
  assert.equal(saveLibraryApproval(storage, receipt), 'saved');
  applyLibraryAction(storage, { type: 'remove', collectionId: receipt.draftId, recordingId: liveRecording.id });
  const afterEdit = storage.getItem(libraryStorageKey);
  assert.equal(saveLibraryApproval(storage, receipt), 'already-saved');
  assert.equal(storage.getItem(libraryStorageKey), afterEdit);
  assert.throws(() => saveLibraryApproval(storage, { ...receipt, recordingIds: [unknownVersion.id] }), /different original approval/);
  assert.throws(() => saveLibraryApproval(storage, { ...receipt, recordingIds: [...knownIds].reverse() }), /different original approval/);
  assert.deepEqual(readLibrary(storage).collections[0]?.recordingIds, [unknownVersion.id]);
});

test('reference collections and comparisons reject provisional identities, reuse exact MBIDs, and deduplicate', () => {
  const storage = memoryStorage();
  assert.throws(() => applyLibraryAction(storage, {
    type: 'create', id: 'set', name: 'Set', recordingIds: [liveRecording.id, liveRecording.id],
  }), /Could not create/);
  assert.throws(() => applyLibraryAction(storage, { type: 'create', id: 'set', name: 'Set', recordingIds: [provisionalId] }),
    /Could not create/);
  applyLibraryAction(storage, { type: 'create', id: 'set', name: 'Set', recordingIds: [liveRecording.id] });
  applyLibraryAction(storage, { type: 'add', collectionId: 'set', recordingId: liveRecording.id });
  assert.throws(() => applyLibraryAction(storage, { type: 'add', collectionId: 'set', recordingId: provisionalId }),
    /Reference recording not found/);
  assert.throws(() => applyLibraryAction(storage, {
    type: 'compare', comparison: { leftId: liveRecording.id, rightId: provisionalId, choice: 'left' },
  }), /distinct reference recordings/);
  applyLibraryAction(storage, { type: 'compare', comparison: { leftId: liveRecording.id, rightId: unknownVersion.id, choice: 'left' } });
  applyLibraryAction(storage, { type: 'compare', comparison: { leftId: unknownVersion.id, rightId: liveRecording.id, choice: 'right' } });
  assert.deepEqual(readLibrary(storage).collections[0]?.recordingIds, [liveRecording.id]);
  assert.deepEqual(readLibrary(storage).comparisons, [{ leftId: unknownVersion.id, rightId: liveRecording.id, choice: 'right' }]);
});

test('invalid approvals and colliding manual collection identities do not modify the library', () => {
  const storage = memoryStorage();
  assert.throws(() => saveLibraryApproval(storage, { ...receipt, recordingIds: [provisionalId] }), /exact reference collection/);
  assert.equal(storage.getItem(libraryStorageKey), null);
  applyLibraryAction(storage, { type: 'create', id: receipt.draftId, name: 'Manual' });
  const before = storage.getItem(libraryStorageKey);
  assert.throws(() => saveLibraryApproval(storage, receipt), /identity is in use/);
  assert.equal(storage.getItem(libraryStorageKey), before);
});

test('preferences are explicit, catalog keyed, normalized, and off by default', () => {
  const storage = memoryStorage();
  assert.deepEqual(readLibrary(storage).preferences, { artistIds: [], instruments: [], useComparisons: false });
  const credited = referenceCatalog.find(({ instruments }) => instruments?.value.length);
  assert.ok(credited?.artistId && credited.instruments);
  const instrument = credited.instruments.value[0]!;
  const artist = credited.artistId.value;
  applyLibraryAction(storage, {
    type: 'preferences', preferences: { artistIds: [artist, artist], instruments: [instrument, ' ' + instrument.toUpperCase() + ' '], useComparisons: true },
  });
  assert.deepEqual(readLibrary(storage).preferences,
    { artistIds: [artist], instruments: [instrument.toLowerCase().normalize('NFKC')], useComparisons: true });
  assert.throws(() => applyLibraryAction(storage, {
    type: 'preferences', preferences: { artistIds: ['fictional'], instruments: [], useComparisons: true },
  }), /Unknown preferred artist/);
});

test('future versions and corrupt state are never overwritten, and write failures propagate', () => {
  const storage = memoryStorage([[libraryStorageKey, '{"version":2}'], [legacyKey, JSON.stringify(receipt)]]);
  for (const malformed of ['{"version":2}', '{"version":1,"collections":[],' ]) {
    storage.setItem(libraryStorageKey, malformed);
    assert.throws(() => readLibrary(storage));
    assert.throws(() => saveLibraryApproval(storage, receipt));
    assert.equal(storage.getItem(libraryStorageKey), malformed);
  }
  const writeFailure = {
    ...memoryStorage(), setItem() { throw new Error('Storage quota exceeded'); },
  };
  assert.throws(() => saveLibraryApproval(writeFailure, receipt), /Storage quota exceeded/);
  assert.deepEqual(readLibrary(writeFailure).collections, []);
});

test('exports preserve editable order and keep unknown version null and spreadsheet formulas inert', () => {
  const collection = { id: 'export', name: '=2+3', origin: 'manual' as const, recordingIds: [...knownIds].reverse() };
  const json = JSON.parse(exportLibraryCollection(collection, 'json'));
  assert.equal(json.format, 'crate-reference-collection-v1');
  assert.equal(json.name, '=2+3');
  assert.deepEqual(json.tracks.map(({ recordingId }: { recordingId: string }) => recordingId), [...knownIds].reverse());
  const [unknown, live] = json.tracks;
  assert.equal(unknown.version, null);
  assert.equal(unknown.evidence.version, null);
  assert.equal(live.version, 'live');
  assert.equal(live.evidence.version.provider, 'MusicBrainz');
  assert.equal(live.editionIds.length, 2);

  const csv = exportLibraryCollection(collection, 'csv');
  assert.match(csv, /"Recording ID"/);
  assert.ok(csv.includes(`"'=2+3","${unknownVersion.id}"`));
  assert.ok(csv.indexOf(unknownVersion.id) < csv.indexOf(liveRecording.id));
});

test('persisted collections and immutable receipts survive a later catalog change', () => {
  const futureReceipt = { ...receipt, recordingIds: [liveRecording.id, provisionalId] };
  const stored = {
    version: 1,
    collections: [
      { id: futureReceipt.draftId, origin: 'walt', name: 'Prior library', recordingIds: futureReceipt.recordingIds },
      { id: 'other', origin: 'manual', name: 'Still valid', recordingIds: [unknownVersion.id] },
    ],
    approvals: [futureReceipt],
    comparisons: [{ leftId: liveRecording.id, rightId: provisionalId, choice: 'right' }],
    preferences: { artistIds: ['00000000-0000-0000-0000-000000000001'], instruments: ['retired instrument'], useComparisons: true },
  };
  const storage = memoryStorage([[libraryStorageKey, JSON.stringify(stored)]]);
  const library = readLibrary(storage);
  assert.deepEqual(library.collections, stored.collections);
  assert.deepEqual(library.comparisons, []);
  assert.deepEqual(library.preferences, { artistIds: [], instruments: [], useComparisons: true });
  assert.equal(saveLibraryApproval(storage, futureReceipt), 'already-saved');
  assert.throws(() => exportLibraryCollection(library.collections[0]!, 'json'), /lacks reference catalog evidence/);

  applyLibraryAction(storage, { type: 'remove', collectionId: futureReceipt.draftId, recordingId: provisionalId });
  const edited = readLibrary(storage);
  assert.deepEqual(edited.collections.map(({ recordingIds }) => recordingIds), [[liveRecording.id], [unknownVersion.id]]);
  assert.equal(saveLibraryApproval(storage, futureReceipt), 'already-saved');
  assert.deepEqual(JSON.parse(storage.getItem(libraryStorageKey)!).approvals, [futureReceipt]);
});
