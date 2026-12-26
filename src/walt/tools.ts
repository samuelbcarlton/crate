import { savedPreferenceReasons, type WaltPreferenceSignals } from '../library/preference-signals.ts';
import type { WaltInput, WaltOutput } from '../intelligence/agent-tools.ts';
import type { CatalogRecording, RankedRecording, RankRequest } from '../intelligence/contracts.ts';
import { buildCollection, rankCatalog } from '../intelligence/rank.ts';
import { normalizeTerm } from './intent.ts';
import type { WaltIntent, WaltRange } from './contracts.ts';

export function inWaltRange(value: number | null, range: WaltRange): boolean {
  return value !== null && Number.isFinite(value) && value >= range.min && value <= range.max;
}

export function matchesWaltIntent(recording: CatalogRecording, intent: WaltIntent): boolean {
  const artist = recording.artistId?.value;
  const instruments = recording.instruments?.value;
  return (!intent.versions.length || !!recording.version && intent.versions.includes(recording.version.value))
    && (!intent.tempo || inWaltRange(recording.bpm?.value ?? null, intent.tempo))
    && (!intent.trackDurationMs || inWaltRange(recording.durationMs?.value ?? null, intent.trackDurationMs))
    && (!intent.excludedArtistIds.length || !!artist && !intent.excludedArtistIds.includes(artist))
    && (!intent.excludedInstruments.length || !!instruments
      && !instruments.some((instrument) => intent.excludedInstruments.includes(normalizeTerm(instrument))))
    && !intent.excludedRecordingIds.includes(recording.id);
}

export function uniqueWaltCatalog(source: readonly CatalogRecording[]): ReadonlyMap<string, CatalogRecording> {
  const unique = new Map<string, CatalogRecording>();
  for (const recording of source) {
    if (!unique.has(recording.id) || recording.confidence === 'corroborated') unique.set(recording.id, recording);
  }
  return unique;
}

export function searchWaltCatalog(
  catalog: ReadonlyMap<string, CatalogRecording>, intent: WaltIntent, args: WaltInput<'search_catalog'>,
  signals?: WaltPreferenceSignals,
): WaltOutput<'search_catalog'> {
  const preferred = (row: CatalogRecording) => Number(intent.artistIds.includes(row.artistId?.value ?? ''))
    + Number(row.instruments?.value.some((instrument) => intent.instruments.includes(normalizeTerm(instrument))) ?? false);
  const fitting = (row: CatalogRecording) => Number(intent.durationLimitMs === null
    || row.durationMs !== null && row.durationMs.value <= intent.durationLimitMs);
  const context = (row: CatalogRecording) => signals
    ? savedPreferenceReasons(row, intent, signals).reduce((sum, { weight }) => sum + weight, 0) : 0;
  const matches = [...catalog.values()]
    .filter((recording) => matchesWaltIntent(recording, intent))
    .sort((left, right) => fitting(right) - fitting(left) || preferred(right) - preferred(left)
      || context(right) - context(left) || left.id.localeCompare(right.id, 'en'))
    .slice(0, args.limit)
    .map((recording) => ({
      id: recording.id, title: recording.title.value, artist: recording.artist.value, release: recording.release.value,
      version: recording.version?.value ?? null, durationMs: recording.durationMs?.value ?? null, confidence: recording.confidence,
    }));
  return { matches };
}

export function waltRankRequest(intent: WaltIntent, limit: number): RankRequest {
  const tempo = intent.tempo;
  return {
    seedIds: [], artistIds: intent.artistIds, instruments: intent.instruments, versions: intent.versions,
    // Fractional bounds were enforced during retrieval and are checked again during validation.
    tempo: tempo && Number.isInteger(tempo.min) && Number.isInteger(tempo.max) ? tempo : null,
    durationLimitMs: intent.durationLimitMs,
    limit,
  };
}

export function projectRanked(entry: RankedRecording): WaltOutput<'rank_candidates'>['matches'][number] {
  return { recordingId: entry.recording.id, score: entry.score, reasons: entry.reasons, evidenceIds: entry.evidenceIds };
}

export function rankWaltCatalog(catalog: readonly CatalogRecording[], intent: WaltIntent): readonly RankedRecording[] {
  const request = waltRankRequest(intent, 50);
  const ranked = rankCatalog(catalog, request);
  if (!intent.tempo || request.tempo) return ranked;
  return ranked.map((entry) => {
    const bpm = entry.recording.bpm;
    if (!bpm) return entry;
    return {
      ...entry,
      reasons: [...entry.reasons, `Estimated tempo in requested range: ${bpm.value} BPM`],
      evidenceIds: [...new Set([...entry.evidenceIds, bpm.sourceId])],
    };
  });
}

export function constructWaltCollection(ranked: readonly RankedRecording[], intent: WaltIntent) {
  const packed = buildCollection(ranked, intent.durationLimitMs);
  const chosen = packed.items.slice(0, intent.limit);
  const collection = buildCollection(chosen, intent.durationLimitMs);
  return { ...collection, excludedUnknownDuration: packed.excludedUnknownDuration };
}

export function validateWaltCollection(
  args: WaltInput<'validate_collection'>, catalog: ReadonlyMap<string, CatalogRecording>,
): WaltOutput<'validate_collection'> {
  const issues = new Set<WaltOutput<'validate_collection'>['issues'][number]>();
  const uniqueIds = new Set(args.recordingIds);
  if (!args.recordingIds.length) issues.add('empty');
  if (uniqueIds.size !== args.recordingIds.length) issues.add('duplicate');
  let total = 0;
  let durationKnown = true;
  for (const id of uniqueIds) {
    const recording = catalog.get(id);
    if (!recording) {
      issues.add('missing-recording');
      durationKnown = false;
      continue;
    }
    if (args.versions.length && (!recording.version || !args.versions.includes(recording.version.value))) issues.add('wrong-version');
    const duration = recording.durationMs?.value;
    if (!duration || !Number.isFinite(duration) || duration < 0) {
      durationKnown = false;
      if (args.durationLimitMs !== null) issues.add('unknown-duration');
    } else total += duration;
  }
  if (args.durationLimitMs !== null && total > args.durationLimitMs) issues.add('duration-exceeded');
  return { verdict: issues.size ? 'invalid' : 'valid', issues: [...issues], durationMs: durationKnown ? total : null };
}
