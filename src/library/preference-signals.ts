import type { CatalogRecording, RankedRecording } from '../intelligence/contracts.ts';
import type { WaltIntent } from '../walt/contracts.ts';
import { normalizeTerm } from '../walt/intent.ts';
import type { LibraryState } from './contracts.ts';

export type WaltPreferenceSignals = Readonly<{
  artistIds: readonly string[];
  instruments: readonly string[];
  comparisonWinners: readonly string[];
}>;

export const preferenceSignalLimit = 12;

export function libraryPreferenceSignals(state: LibraryState): WaltPreferenceSignals {
  const net = new Map<string, number>();
  if (state.preferences.useComparisons) {
    for (const { leftId, rightId, choice } of state.comparisons) {
      if (choice === 'tie' || choice === 'skip') continue;
      const [winner, loser] = choice === 'left' ? [leftId, rightId] : [rightId, leftId];
      net.set(winner, (net.get(winner) ?? 0) + 1);
      net.set(loser, (net.get(loser) ?? 0) - 1);
    }
  }
  const comparisonWinners = [...net].filter(([, votes]) => votes > 0)
    .sort(([a, aVotes], [b, bVotes]) => bVotes - aVotes || a.localeCompare(b, 'en'))
    .slice(0, preferenceSignalLimit).map(([id]) => id);
  return {
    artistIds: [...new Set(state.preferences.artistIds)].slice(0, preferenceSignalLimit),
    instruments: [...new Set(state.preferences.instruments)].slice(0, preferenceSignalLimit),
    comparisonWinners,
  };
}

export function parseWaltPreferenceSignals(
  value: unknown, catalog: readonly CatalogRecording[],
): WaltPreferenceSignals | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value) || Object.keys(value).length !== 3) return null;
  const { artistIds, instruments, comparisonWinners } = value as Record<string, unknown>;
  const allowedArtists = new Set(catalog.flatMap(({ artistId }) => artistId ? [artistId.value] : []));
  const allowedInstruments = new Set(catalog.flatMap(({ instruments: field }) => (field?.value ?? []).map(normalizeTerm)));
  const allowedRecordings = new Set(catalog.map(({ id }) => id));

  function choices(input: unknown, allowed: ReadonlySet<string>): readonly string[] | null {
    if (!Array.isArray(input) || input.length > preferenceSignalLimit || new Set(input).size !== input.length
        || !input.every((item) => typeof item === 'string' && allowed.has(item))) return null;
    return input;
  }

  const artists = choices(artistIds, allowedArtists);
  const credits = choices(instruments, allowedInstruments);
  const winners = choices(comparisonWinners, allowedRecordings);
  return artists && credits && winners ? { artistIds: artists, instruments: credits, comparisonWinners: winners } : null;
}

export function savedPreferenceReasons(
  recording: CatalogRecording, intent: WaltIntent, signals: WaltPreferenceSignals,
) {
  const reasons: { weight: number; text: string; sourceId: string }[] = [];
  const artist = recording.artistId;
  if (!intent.artistIds.length && artist && signals.artistIds.includes(artist.value)) {
    reasons.push({ weight: 4, text: 'Matches a saved artist preference', sourceId: artist.sourceId });
  }
  const instruments = recording.instruments;
  if (!intent.instruments.length && instruments &&
      instruments.value.some((name) => signals.instruments.includes(normalizeTerm(name)))) {
    reasons.push({ weight: 2, text: 'Matches a saved instrument preference', sourceId: instruments.sourceId });
  }
  if (signals.comparisonWinners.includes(recording.id)) {
    reasons.push({ weight: 1, text: 'Preferred in your saved comparisons', sourceId: recording.title.sourceId });
  }
  return reasons;
}

export function rankWithSavedPreferences(
  rows: readonly RankedRecording[], intent: WaltIntent, signals: WaltPreferenceSignals,
): RankedRecording[] {
  return rows.map((entry, index) => {
    const matches = savedPreferenceReasons(entry.recording, intent, signals);
    return { entry, index, matches, weight: matches.reduce((score, match) => score + match.weight, 0) };
  }).sort((a, b) => {
    const known = (row: RankedRecording) => Number((row.recording.durationMs?.value ?? 0) > 0);
    const durationOrder = intent.durationLimitMs === null ? 0 : known(b.entry) - known(a.entry);
    return durationOrder || b.entry.score - a.entry.score || b.weight - a.weight || a.index - b.index;
  }).map(({ entry, matches }) => matches.length ? {
    ...entry,
    reasons: [...entry.reasons, ...matches.map(({ text }) => text)],
    evidenceIds: [...new Set([...entry.evidenceIds, ...matches.map(({ sourceId }) => sourceId)])],
  } : entry);
}
