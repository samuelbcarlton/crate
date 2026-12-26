import type { CatalogRecording } from '../intelligence/contracts.ts';
import { emptyIntent, type WaltIntent, type WaltRange, type WaltVocabulary } from './contracts.ts';

const versions = ['studio', 'live', 'remaster', 'other'] as const;
const maxDurationMs = 86_400_000;
const idPattern = /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$/;
const instrumentPattern = /^[\p{L}\p{N}][\p{L}\p{N} &'().-]{0,59}$/u;

export function normalizeTerm(value: string): string {
  return value.normalize('NFKC').toLowerCase().trim().replace(/\s+/g, ' ');
}

function addUnique(map: Map<string, string>, rejected: Set<string>, label: string, value: string): void {
  const key = normalizeTerm(label);
  if (!key || key.length > 150 || rejected.has(key)) return;
  if (!map.has(key) || map.get(key) === value) {
    map.set(key, value);
  } else {
    map.delete(key);
    rejected.add(key);
  }
}

export function catalogVocabulary(catalog: readonly CatalogRecording[]): WaltVocabulary {
  const artists = new Map<string, string>();
  const recordings = new Map<string, string>();
  const instruments = new Map<string, string>();
  const ambiguousArtists = new Set<string>();
  const ambiguousRecordings = new Set<string>();
  for (const recording of catalog) {
    if (recording.artistId && idPattern.test(recording.artistId.value)) {
      addUnique(artists, ambiguousArtists, recording.artist.value, recording.artistId.value);
    }
    if (idPattern.test(recording.id)) {
      addUnique(recordings, ambiguousRecordings, recording.title.value, recording.id);
      addUnique(recordings, ambiguousRecordings, `${recording.title.value} by ${recording.artist.value}`, recording.id);
    }
    for (const instrument of recording.instruments?.value ?? []) {
      if (instrumentPattern.test(instrument)) instruments.set(normalizeTerm(instrument), normalizeTerm(instrument));
    }
  }
  return { artists, recordings, instruments };
}

function plain(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && Object.getPrototypeOf(value) === Object.prototype;
}

function num(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function choices(value: unknown, allowed: ReadonlySet<string>, max: number): value is readonly string[] {
  return Array.isArray(value) && value.length <= max && new Set(value).size === value.length
    && value.every((part) => typeof part === 'string' && allowed.has(part));
}

function range(value: unknown, min: number, max: number, whole: boolean): value is WaltRange | null {
  if (value === null) return true;
  return plain(value) && Object.keys(value).length === 2 && num(value.min, min, max)
    && num(value.max, value.min, max) && (!whole || Number.isInteger(value.min) && Number.isInteger(value.max));
}

export function parseWaltIntent(value: unknown, vocabulary: WaltVocabulary): WaltIntent | null {
  if (!plain(value) || Object.keys(value).length !== Object.keys(emptyIntent).length) return null;
  const { kind, artistIds, instruments, versions: requestedVersions, tempo, trackDurationMs,
    durationLimitMs, excludedArtistIds, excludedRecordingIds, excludedInstruments, limit } = value;
  const artistValues = new Set(vocabulary.artists.values());
  const instrumentValues = new Set(vocabulary.instruments.values());
  if ((kind !== 'collection' && kind !== 'ambiguous' && kind !== 'unsupported')
    || !choices(artistIds, artistValues, 12) || !choices(instruments, instrumentValues, 12)
    || !choices(requestedVersions, new Set(versions), versions.length)
    || !range(tempo, 20, 400, false) || !range(trackDurationMs, 0, maxDurationMs, true)
    || !(durationLimitMs === null || num(durationLimitMs, 1, maxDurationMs) && Number.isInteger(durationLimitMs))
    || !choices(excludedArtistIds, artistValues, 12)
    || !choices(excludedRecordingIds, new Set(vocabulary.recordings.values()), 12)
    || !choices(excludedInstruments, instrumentValues, 12)
    || !num(limit, 1, 50) || !Number.isInteger(limit)) {
    return null;
  }
  if (kind !== 'collection') return { ...emptyIntent, kind };
  return {
    kind, artistIds, instruments, versions: requestedVersions as WaltIntent['versions'],
    tempo, trackDurationMs, durationLimitMs, excludedArtistIds, excludedRecordingIds, excludedInstruments, limit,
  };
}

export function consumeTerms<T>(text: string, vocabulary: ReadonlyMap<string, T>): { matches: T[]; remaining: string } {
  const matches: T[] = [];
  let rest = normalizeTerm(text);
  const longestFirst = [...vocabulary.entries()].sort(([a], [b]) => b.length - a.length);
  for (const [label, id] of longestFirst) {
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'gu');
    const matched = rest.replace(pattern, ' ');
    if (matched !== rest) matches.push(id);
    rest = matched;
  }
  return { matches: [...new Set(matches)], remaining: rest };
}

export function findTerms(text: string, vocabulary: ReadonlyMap<string, string>): string[] {
  return consumeTerms(text, vocabulary).matches;
}
