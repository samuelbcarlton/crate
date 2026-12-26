import type {
  CatalogRecording, CollectionResult, Evidence, RankedRecording, RankRequest,
} from './contracts.ts';

type Signal = Readonly<{
  score: number;
  reason: string;
  evidence: readonly Evidence<unknown>[];
}>;

const normalize = (value: string): string => value.trim().normalize('NFKC').toLowerCase();
const compareId = (a: string, b: string): number => a < b ? -1 : a > b ? 1 : 0;

function positiveMeasurement(field: Evidence<number> | null): number | null {
  return field && Number.isFinite(field.value) && field.value > 0 ? field.value : null;
}

function validateDurationLimit(limit: number | null): void {
  if (limit !== null && (!Number.isSafeInteger(limit) || limit < 0)) {
    throw new RangeError('Duration limit must be a nonnegative whole number of milliseconds.');
  }
}

function validateRequest(request: RankRequest): void {
  validateDurationLimit(request.durationLimitMs);
  if (!Number.isSafeInteger(request.limit) || request.limit < 0) {
    throw new RangeError('Candidate limit must be a nonnegative whole number.');
  }
  const range = request.tempo;
  if (range && (!Number.isFinite(range.min) || !Number.isFinite(range.max) || range.min <= 0 || range.min > range.max)) {
    throw new RangeError('Tempo range must be positive, finite and ordered.');
  }
}

function overlap(values: readonly string[], accepted: ReadonlySet<string>): string[] {
  const matches = new Map<string, string>();
  for (const name of values) {
    const key = normalize(name);
    if (accepted.has(key) && !matches.has(key)) matches.set(key, name);
  }
  return [...matches.values()];
}

function similarity(recording: CatalogRecording, seed: CatalogRecording): Signal[] {
  const signals: Signal[] = [];
  const a = recording.artistId;
  const b = seed.artistId;
  const seedTitle = seed.title.value;
  const forwardRecording = recording.relatedRecordingIds;
  const reverseRecording = seed.relatedRecordingIds;
  const recordingLink = forwardRecording?.value.includes(seed.id) ? forwardRecording
    : reverseRecording?.value.includes(recording.id) ? reverseRecording : null;
  if (recordingLink) {
    signals.push({ score: 4, reason: `Catalog recording relationship to “${seedTitle}”`, evidence: [recordingLink, seed.title] });
  }

  if (a && b) {
    if (a.value === b.value) {
      signals.push({ score: 5, reason: `Same catalog artist as “${seedTitle}”`, evidence: [a, b, seed.title] });
    } else {
      const forward = recording.relatedArtistIds;
      const reverse = seed.relatedArtistIds;
      if (forward?.value.includes(b.value)) {
        signals.push({ score: 3, reason: `Catalog artist relationship to “${seedTitle}”`, evidence: [a, b, forward, seed.title] });
      } else if (reverse?.value.includes(a.value)) {
        signals.push({ score: 3, reason: `Catalog artist relationship to “${seedTitle}”`, evidence: [a, b, reverse, seed.title] });
      }
    }
  }

  const instruments = recording.instruments;
  const seedInstruments = seed.instruments;
  if (instruments && seedInstruments) {
    const shared = overlap(instruments.value, new Set(seedInstruments.value.map(normalize)));
    if (shared.length) {
      signals.push({
        score: Math.min(3, shared.length),
        reason: `Shares instrument credits with “${seedTitle}”: ${shared.join(', ')}`,
        evidence: [instruments, seedInstruments, seed.title],
      });
    }
  }

  const bpm = positiveMeasurement(recording.bpm);
  const seedBpm = positiveMeasurement(seed.bpm);
  if (recording.bpm && seed.bpm && bpm !== null && seedBpm !== null) {
    const distance = Math.abs(bpm - seedBpm);
    if (distance <= 15) {
      const observed = recording.bpm.kind === 'estimate' || seed.bpm.kind === 'estimate' ? 'Estimated tempos' : 'Catalog tempos';
      signals.push({
        score: 3 - Math.max(0, Math.ceil(distance / 5) - 1),
        reason: `${observed} within 15 BPM of “${seedTitle}”`,
        evidence: [recording.bpm, seed.bpm, seed.title],
      });
    }
  }

  if (recording.key && seed.key && normalize(recording.key.value) === normalize(seed.key.value)) {
    const observed = recording.key.kind === 'estimate' || seed.key.kind === 'estimate' ? 'estimated key' : 'catalog key';
    signals.push({ score: 1, reason: `Same ${observed} as “${seedTitle}”`, evidence: [recording.key, seed.key, seed.title] });
  }

  return signals;
}

function score(signals: readonly Signal[]): number {
  return signals.reduce((total, signal) => total + signal.score, 0);
}

export function rankCatalog(catalog: readonly CatalogRecording[], request: RankRequest): readonly RankedRecording[] {
  validateRequest(request);
  if (request.limit === 0) return [];

  const unique = new Map<string, CatalogRecording>();
  for (const recording of catalog) {
    const previous = unique.get(recording.id);
    if (!previous || (previous.confidence === 'edition-linked' && recording.confidence === 'corroborated')) {
      unique.set(recording.id, recording);
    }
  }
  const seedIds = new Set(request.seedIds);
  const seeds = [...seedIds].sort(compareId).flatMap((id) => {
    const seed = unique.get(id);
    return seed ? [seed] : [];
  });
  const artists = new Set(request.artistIds);
  const instruments = new Set(request.instruments.map(normalize));
  const versions = new Set(request.versions);
  const ranked: RankedRecording[] = [];

  for (const recording of unique.values()) {
    if (seedIds.has(recording.id)) continue;
    const version = recording.version;
    if (versions.size && (!version || !versions.has(version.value))) continue;
    const bpm = positiveMeasurement(recording.bpm);
    if (request.tempo && (bpm === null || bpm < request.tempo.min || bpm > request.tempo.max)) continue;
    const duration = positiveMeasurement(recording.durationMs);
    if (duration !== null && request.durationLimitMs !== null && duration > request.durationLimitMs) continue;

    const signals: Signal[] = [];
    if (recording.artistId) {
      if (artists.has(recording.artistId.value)) {
        signals.push({ score: 8, reason: 'Preferred artist', evidence: [recording.artistId] });
      } else if (recording.relatedArtistIds?.value.some((id) => artists.has(id))) {
        signals.push({ score: 3, reason: 'Catalog relationship to a preferred artist', evidence: [recording.relatedArtistIds] });
      }
    }
    if (recording.instruments) {
      const matches = overlap(recording.instruments.value, instruments);
      if (matches.length) {
        signals.push({
          score: 4 * matches.length,
          reason: `Preferred instrument credits: ${matches.join(', ')}`,
          evidence: [recording.instruments],
        });
      }
    }

    let closest: Signal[] = [];
    let closestScore = 0;
    for (const seed of seeds) {
      const observed = similarity(recording, seed);
      const observedScore = score(observed);
      if (observedScore > closestScore) {
        closest = observed;
        closestScore = observedScore;
      }
    }
    signals.push(...closest);

    if (versions.size && version) signals.push({ score: 0, reason: `Requested version: ${version.value}`, evidence: [version] });
    if (request.tempo && recording.bpm && bpm !== null) {
      const origin = recording.bpm.kind === 'estimate' ? 'Estimated tempo' : 'Catalog tempo';
      signals.push({ score: 0, reason: `${origin} in range: ${Math.round(bpm * 10) / 10} BPM`, evidence: [recording.bpm] });
    }

    const total = score(signals);
    if (total === 0) {
      signals.push({
        score: 0,
        reason: artists.size || instruments.size || seedIds.size ? 'No matching preference or seed evidence' : 'Independent catalog entry',
        evidence: [recording.title, recording.editionId],
      });
    }
    ranked.push({
      recording,
      score: total,
      reasons: signals.map(({ reason }) => reason),
      evidenceIds: [...new Set(signals.flatMap(({ evidence }) => evidence.map(({ sourceId }) => sourceId)))],
    });
  }

  return ranked.sort((a, b) => {
    const durationPriority = request.durationLimitMs === null
      ? 0
      : Number(positiveMeasurement(a.recording.durationMs) === null) - Number(positiveMeasurement(b.recording.durationMs) === null);
    return durationPriority || b.score - a.score || compareId(a.recording.id, b.recording.id);
  }).slice(0, request.limit);
}

export function buildCollection(ranked: readonly RankedRecording[], durationLimitMs: number | null): CollectionResult {
  validateDurationLimit(durationLimitMs);
  const items: RankedRecording[] = [];
  const seen = new Set<string>();
  let total = 0;
  let totalKnown = true;
  let excludedUnknownDuration = 0;

  for (const entry of ranked) {
    if (seen.has(entry.recording.id)) continue;
    seen.add(entry.recording.id);
    const duration = positiveMeasurement(entry.recording.durationMs);
    if (durationLimitMs !== null) {
      if (duration === null) {
        excludedUnknownDuration++;
        continue;
      }
      if (duration > durationLimitMs - total) continue;
    }
    if (duration === null) totalKnown = false;
    else total += duration;
    items.push(entry);
  }

  return { items, durationMs: totalKnown ? total : null, excludedUnknownDuration };
}
