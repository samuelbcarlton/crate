import type { Comparison } from '../domain/contracts.ts';
import type { WaltDraft } from '../walt/approval.ts';
import { listWaltDrafts } from '../walt/browser-drafts.ts';
import { normalizeTerm } from '../walt/intent.ts';
import { libraryArtistOptions, libraryInstrumentOptions, libraryRecording } from './catalog.ts';
import { emptyLibraryPreferences, type LibraryAction, type LibraryCollection, type LibraryPreferences, type LibraryState } from './contracts.ts';

export const libraryStorageKey = 'crate-reference-library-v1';

type LibraryStorage = Pick<Storage, 'getItem' | 'setItem' | 'key' | 'length'>;
type LibraryDocument = LibraryState & Readonly<{ version: 1; approvals: readonly WaltDraft[] }>;

const artistIds = new Set(libraryArtistOptions.map(({ id }) => id));
const instruments = new Set(libraryInstrumentOptions.map(normalizeTerm));
const identifier = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/;
const mbid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;

export const initialLibraryState: LibraryState = {
  collections: [], comparisons: [], preferences: emptyLibraryPreferences,
};

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === Object.prototype;
}

function validId(value: unknown): value is string {
  return typeof value === 'string' && identifier.test(value);
}

function recordingId(value: unknown): value is string {
  return typeof value === 'string' && libraryRecording(value) !== undefined;
}

function storedMbid(value: unknown): value is string {
  return typeof value === 'string' && mbid.test(value);
}

function recordingOrder(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(storedMbid) && new Set(value).size === value.length;
}

function comparisonValue(value: unknown): value is Comparison {
  return object(value) && storedMbid(value.leftId) && storedMbid(value.rightId) && value.leftId !== value.rightId
    && (value.choice === 'left' || value.choice === 'right' || value.choice === 'tie' || value.choice === 'skip');
}

function currentComparison({ leftId, rightId }: Comparison) {
  return recordingId(leftId) && recordingId(rightId);
}

function comparisonKey({ leftId, rightId }: Comparison) {
  return [leftId, rightId].sort().join(':');
}

function canonicalPreferences(value: unknown, requireCurrent = true): LibraryPreferences {
  if (!object(value) || !Array.isArray(value.artistIds) || !Array.isArray(value.instruments)
      || typeof value.useComparisons !== 'boolean') throw new Error('Invalid library preferences.');
  const selectedArtists: string[] = [];
  for (const id of value.artistIds) {
    if (!storedMbid(id) || (requireCurrent && !artistIds.has(id))) throw new Error('Unknown preferred artist.');
    if (!selectedArtists.includes(id)) selectedArtists.push(id);
  }
  const selectedInstruments = new Set<string>();
  for (const instrument of value.instruments) {
    const key = typeof instrument === 'string' ? normalizeTerm(instrument) : '';
    if (!key || key.length > 128 || (requireCurrent && !instruments.has(key))) throw new Error('Unknown preferred instrument.');
    selectedInstruments.add(key);
  }
  return { artistIds: selectedArtists, instruments: [...selectedInstruments], useComparisons: value.useComparisons };
}

function approvalValue(value: unknown): value is WaltDraft {
  return object(value) && validId(value.draftId) && value.revision === 1 && recordingOrder(value.recordingIds)
    && value.recordingIds.length > 0 && value.recordingIds.length <= 50;
}

function collectionValue(value: unknown): value is LibraryCollection {
  return object(value) && validId(value.id) && typeof value.name === 'string' && value.name.trim() === value.name
    && value.name.length > 0 && value.name.length <= 80 && recordingOrder(value.recordingIds)
    && (value.origin === 'manual' || value.origin === 'staff-picks' || value.origin === 'walt');
}

function readDocument(raw: string | null): LibraryDocument {
  if (raw === null) return { ...initialLibraryState, version: 1, approvals: [] };
  const parsed: unknown = JSON.parse(raw);
  if (!object(parsed) || parsed.version !== 1
      || !Array.isArray(parsed.collections) || !parsed.collections.every(collectionValue)
      || !Array.isArray(parsed.comparisons) || !parsed.comparisons.every(comparisonValue)
      || !Array.isArray(parsed.approvals) || !parsed.approvals.every(approvalValue)) {
    throw new Error('The saved reference library is unreadable or uses an unsupported format.');
  }

  const collectionIds = new Set(parsed.collections.map(({ id }) => id));
  const receiptIds = new Set(parsed.approvals.map(({ draftId }) => draftId));
  const waltIds = parsed.collections.filter(({ origin }) => origin === 'walt').map(({ id }) => id);
  if (collectionIds.size !== parsed.collections.length || receiptIds.size !== parsed.approvals.length
      || new Set(parsed.comparisons.map(comparisonKey)).size !== parsed.comparisons.length
      || receiptIds.size !== waltIds.length || !waltIds.every((id) => receiptIds.has(id))) {
    throw new Error('The saved reference library contains conflicting records.');
  }

  return {
    version: 1,
    collections: parsed.collections,
    comparisons: parsed.comparisons,
    preferences: canonicalPreferences(parsed.preferences, false),
    approvals: parsed.approvals,
  };
}

function fromReceipt(receipt: WaltDraft): LibraryCollection {
  const title = libraryRecording(receipt.recordingIds[0] ?? '')?.title.value;
  const name = title ? `Walt · ${title}`.slice(0, 80).trim() : 'Walt collection';
  return { id: receipt.draftId, name, recordingIds: [...receipt.recordingIds], origin: 'walt' };
}

function readWithLegacy(storage: LibraryStorage): LibraryDocument {
  const current = readDocument(storage.getItem(libraryStorageKey));
  const ids = new Set(current.collections.map(({ id }) => id));
  const collections = [...current.collections];
  const approvals = [...current.approvals];
  for (const legacy of listWaltDrafts(storage)) {
    if (!approvalValue(legacy) || !legacy.recordingIds.every(recordingId) || ids.has(legacy.draftId)) continue;
    ids.add(legacy.draftId);
    collections.push(fromReceipt(legacy));
    approvals.push(legacy);
  }
  return { ...current, collections, approvals };
}

export function readLibrary(storage: LibraryStorage): LibraryState {
  const { collections, comparisons, preferences } = readWithLegacy(storage);
  return {
    collections,
    comparisons: comparisons.filter(currentComparison),
    preferences: {
      ...preferences,
      artistIds: preferences.artistIds.filter((id) => artistIds.has(id)),
      instruments: preferences.instruments.filter((instrument) => instruments.has(instrument)),
    },
  };
}

function save(storage: LibraryStorage, document: LibraryDocument) {
  storage.setItem(libraryStorageKey, JSON.stringify(document));
}

export function applyLibraryAction(storage: LibraryStorage, action: LibraryAction) {
  const current = readWithLegacy(storage);
  if (action.type === 'preferences') {
    save(storage, { ...current, preferences: canonicalPreferences(action.preferences) });
    return;
  }
  if (action.type === 'compare') {
    const value = action.comparison;
    if (!comparisonValue(value) || !currentComparison(value)) throw new Error('Select two distinct reference recordings.');
    const comparisons = current.comparisons.filter((choice) => comparisonKey(choice) !== comparisonKey(value));
    const { leftId, rightId, choice } = value;
    save(storage, { ...current, comparisons: [...comparisons, { leftId, rightId, choice }] });
    return;
  }
  if (action.type === 'create') {
    const recordingIds = action.recordingIds ?? [];
    const collection = {
      id: action.id, name: action.name.trim().slice(0, 80).trim(),
      recordingIds, origin: action.origin ?? 'manual',
    };
    if ((collection.origin !== 'manual' && collection.origin !== 'staff-picks') || !collectionValue(collection) || !recordingIds.every(recordingId)
        || current.collections.some(({ id }) => id === collection.id)) {
      throw new Error('Could not create this reference collection.');
    }
    save(storage, { ...current, collections: [...current.collections, collection] });
    return;
  }

  const collection = current.collections.find(({ id }) => id === action.collectionId);
  if (!collection) throw new Error('Reference collection not found.');
  let updated: LibraryCollection;
  if (action.type === 'rename') {
    const name = action.name.trim().slice(0, 80).trim();
    if (!name) throw new Error('A collection name is required.');
    updated = { ...collection, name };
  } else {
    if (action.type !== 'remove' && !recordingId(action.recordingId)) throw new Error('Reference recording not found.');
    if (action.type === 'remove' && !storedMbid(action.recordingId)) throw new Error('Invalid reference recording ID.');
    const ids = [...collection.recordingIds];
    const position = ids.indexOf(action.recordingId);
    if (action.type === 'add') {
      if (position === -1) ids.push(action.recordingId);
    } else if (action.type === 'remove') {
      if (position !== -1) ids.splice(position, 1);
    } else if (action.type === 'move') {
      const destination = position + action.direction;
      if (position !== -1 && destination >= 0 && destination < ids.length) {
        ids.splice(position, 1);
        ids.splice(destination, 0, action.recordingId);
      }
    }
    updated = { ...collection, recordingIds: ids };
  }
  save(storage, { ...current, collections: current.collections.map((item) => item.id === collection.id ? updated : item) });
}

function sameReceipt(first: WaltDraft, second: WaltDraft) {
  return first.revision === second.revision && first.recordingIds.length === second.recordingIds.length
    && first.recordingIds.every((id, index) => id === second.recordingIds[index]);
}

export function saveLibraryApproval(storage: LibraryStorage, receipt: WaltDraft): 'saved' | 'already-saved' {
  if (!approvalValue(receipt)) throw new Error('The approval does not identify an exact reference collection.');
  const current = readWithLegacy(storage);
  const previous = current.approvals.find(({ draftId }) => draftId === receipt.draftId);
  if (previous) {
    if (!sameReceipt(previous, receipt)) throw new Error('This collection has a different original approval.');
    // A migrated receipt may still exist only in the legacy store. It is already durable there.
    return 'already-saved';
  }
  if (!receipt.recordingIds.every(recordingId)) throw new Error('The approval does not identify an exact reference collection.');
  if (current.collections.some(({ id }) => id === receipt.draftId)) throw new Error('This collection identity is in use.');
  const canonical = { draftId: receipt.draftId, revision: receipt.revision, recordingIds: [...receipt.recordingIds] };
  save(storage, {
    ...current,
    collections: [...current.collections, fromReceipt(canonical)],
    approvals: [...current.approvals, canonical],
  });
  return 'saved';
}
