import { emptyIntent, type WaltIntent, type WaltModel, type WaltRange } from './contracts.ts';
import { consumeTerms, findTerms, normalizeTerm } from './intent.ts';

const durationUnit = 'minutes?|mins?|m\\b|seconds?|secs?|s\\b|hours?|hrs?';
const amount = '(\\d{1,5}(?:\\.\\d{1,3})?)';
const durationExpression = new RegExp(
  `(?:\\b(between)\\s+)?${amount}(?:\\s*(?:–|-|to|and)\\s*${amount})?\\s*(${durationUnit})\\b`,
  'gi',
);
const tempoExpression = new RegExp(
  `(?:\\b(between)\\s+)?${amount}(?:\\s*(?:–|-|to|and)\\s*${amount})?\\s*bpm\\b`,
  'gi',
);
const beforeMaximum = /\b(?:under|below|less than|shorter than)\s*$/;
const inclusiveMaximum = /\b(?:up to|at most|max(?:imum)?(?: of)?)\s*$/;
const beforeMinimum = /\b(?:over|above|more than|longer than)\s*$/;
const inclusiveMinimum = /\b(?:at least|min(?:imum)?(?: of)?)\s*$/;
const trackMarkers = /\b(?:per (?:track|recording|song)|each(?: (?:track|recording|song))?|(?:track|recording|song) (?:duration|length))\b/;
const collectionMarkers = /\b(?:total(?: duration| length)?|collection (?:duration|length|cap)|set (?:duration|length|cap))\b/;
const versionWords = ['studio', 'live', 'remaster', 'other'] as const;
const versionExpression = /\b(studio|live|remaster|other)(?:ed|s)?\b/g;
const countExpression = /\b(\d{1,3})\s+(?:tracks?|recordings?|songs?)\b/g;
const scaffolding = /\b(?:a|an|the|i|i'd|id|we|we'd|you|me|my|for|and|or|on|of|to|please|prefer|preferring|feature|featuring|include|with|by|from|only|verified|version|versions|some|any|all|would|could|can|want|like|build|create|give|make|assemble|put|together|pick|find|show|suggest|recommend|collection|collections|song|songs|track|tracks|recording|recordings|set|playlist|mixtape|approximate|estimated|tempo|tempos|in|at|range|between|total|per|each|duration|length|cap|under|shorter|than|less|below|above|up|most|max|maximum|over|more|longer|least|min|minimum)\b/g;

function tokensRemain(text: string): boolean {
  return /[\p{L}\p{N}]/u.test(text.replace(scaffolding, ' '));
}

function secondsPerUnit(unit: string): number {
  if (unit.startsWith('m')) return 60;
  if (unit.startsWith('h')) return 3600;
  return 1;
}

function getRange(
  text: string, match: RegExpMatchArray, lower: number, upper: number, scale: number, precision: number,
): WaltRange | null {
  const start = match.index ?? 0;
  const before = text.slice(Math.max(0, start - 30), start);
  const first = Math.round(Number(match[2]) * scale / precision) * precision;
  const second = match[3] === undefined ? null : Math.round(Number(match[3]) * scale / precision) * precision;
  if (match[1] && second === null) return null;
  if (second !== null) return { min: first, max: second };
  if (beforeMaximum.test(before)) return { min: lower, max: Number((first - precision).toFixed(3)) };
  if (inclusiveMaximum.test(before)) return { min: lower, max: first };
  if (beforeMinimum.test(before)) return { min: Number((first + precision).toFixed(3)), max: upper };
  if (inclusiveMinimum.test(before)) return { min: first, max: upper };
  return { min: first, max: first };
}

function readDurations(text: string): Pick<WaltIntent, 'trackDurationMs' | 'durationLimitMs'> | null {
  const constraints = [...text.matchAll(durationExpression)];
  let trackDurationMs: WaltRange | null = null;
  let durationLimitMs: number | null = null;
  for (const [index, constraint] of constraints.entries()) {
    const start = constraint.index ?? 0;
    const previous = constraints[index - 1];
    const priorEnd = previous ? (previous.index ?? 0) + previous[0].length : 0;
    const precedingClause = text.slice(priorEnd, start).split(/[;,]/).at(-1) ?? '';
    const end = start + constraint[0].length;
    const followingMarker = /^(?:\s+|\s*-\s*)(per (?:track|recording|song)|each|total(?: duration| length)?|for (?:the|this) (?:collection|set))\b/.exec(text.slice(end));
    const track = followingMarker ? trackMarkers.test(followingMarker[0]) : trackMarkers.test(precedingClause);
    const total = followingMarker ? !track : collectionMarkers.test(precedingClause);
    const range = getRange(text, constraint, 0, 86_400_000, 1000 * secondsPerUnit(constraint[4] ?? ''), 1);
    if (track === total || !range || range.min > range.max || range.max < 1 || range.max > 86_400_000) return null;
    if (track && trackDurationMs === null) trackDurationMs = range;
    else if (total && durationLimitMs === null && (range.min === 0 || range.min === range.max && !constraint[1] && constraint[3] === undefined)) {
      durationLimitMs = range.max;
    } else return null;
  }
  return { trackDurationMs, durationLimitMs };
}

function splitExclusions(text: string): { positive: string; negative: readonly string[] } {
  const exclusion = /\b(?:exclude|excluding|without|skip|omit|no|except)\b\s+/g;
  const constrained = [...text.matchAll(exclusion)];
  if (!constrained.length) return { positive: text, negative: [] };
  const positive = [text.slice(0, constrained[0]?.index ?? 0)];
  const negative = [];
  for (const [index, marker] of constrained.entries()) {
    const start = (marker.index ?? 0) + marker[0].length;
    const remaining = text.slice(start, constrained[index + 1]?.index ?? text.length);
    const stop = /[;]|\b(?:with|prefer|include|total|each|between|under|above|over|at most|up to)\b/.exec(remaining)?.index ?? remaining.length;
    positive.push(remaining.slice(stop));
    negative.push(remaining.slice(0, stop));
  }
  return { positive: positive.join(' '), negative };
}

export const mockWaltModel: WaltModel = {
  mode: 'mock',
  id: 'walt-deterministic-v1',
  async interpret(request, vocabulary) {
    const text = normalizeTerm(request).replace(/\bno more than\b/g, 'at most').replace(/\blonger than\b/g, 'over');
    const outcome = (kind: WaltIntent['kind'], fields: Partial<WaltIntent> = {}) =>
      ({ intent: { ...emptyIntent, ...fields, kind }, usage: null, estimatedCostUsd: null });
    if (/\b(?:in [a-g](?: sharp| flat)? (?:major|minor)|spotify|export|delete|save|upload|download|lyrics|playback|start playing|release date|released in|music key|chords|producer|producer credits|grammy|genres?|valence|danceability|energy score)\b/.test(text)) {
      return outcome('unsupported');
    }
    const { positive, negative } = splitExclusions(text);
    const artistIds = findTerms(positive, vocabulary.artists);
    const instruments = findTerms(positive, vocabulary.instruments);
    if ((artistIds.length || instruments.length) && /\b(?:only|solely|exclusively)\b/.test(positive)) {
      return outcome('unsupported');
    }
    const excludedArtistIds: string[] = [];
    const excludedRecordingIds: string[] = [];
    const excludedInstruments: string[] = [];
    const excludedVersions = new Set<WaltIntent['versions'][number]>();
    for (const part of negative) {
      const recordings = consumeTerms(part, vocabulary.recordings);
      const artists = consumeTerms(recordings.remaining, vocabulary.artists);
      const instrumentNames = consumeTerms(artists.remaining, vocabulary.instruments);
      const versionMatches = [...instrumentNames.remaining.matchAll(versionExpression)];
      if ((!recordings.matches.length && !artists.matches.length && !instrumentNames.matches.length && !versionMatches.length)
        || tokensRemain(instrumentNames.remaining.replace(versionExpression, ' '))) return outcome('ambiguous');
      excludedRecordingIds.push(...recordings.matches);
      excludedArtistIds.push(...artists.matches);
      excludedInstruments.push(...instrumentNames.matches);
      versionMatches.forEach((match) => excludedVersions.add(match[1] as WaltIntent['versions'][number]));
    }
    const explicitVersions = versionWords.filter((word) => new RegExp(`\\b${word}(?:ed|s)?\\b`).test(positive));
    const versions = (explicitVersions.length ? explicitVersions : excludedVersions.size ? versionWords : [])
      .filter((version) => !excludedVersions.has(version));
    if ((explicitVersions.length || excludedVersions.size) && versions.length === 0) return outcome('ambiguous');

    const tempi = [...text.matchAll(tempoExpression)];
    const tempo = tempi[0] ? getRange(text, tempi[0], 20, 400, 1, 0.001) : null;
    if (/\bbpm\b/.test(text) && (tempi.length !== 1 || !tempo || tempo.min < 20 || tempo.max > 400 || tempo.min > tempo.max)) {
      return outcome('ambiguous');
    }
    const durations = readDurations(text);
    if (!durations) return outcome('ambiguous');
    const counts = [...positive.matchAll(countExpression)];
    const count = counts[0];
    const limit = count?.[1] ? Number(count[1]) : emptyIntent.limit;
    if (limit < 1 || limit > 50 || counts.length > 1
      || count && /\b(?:exactly|at least)\s*$/.test(positive.slice(0, count.index))) return outcome('ambiguous');

    const semantics = consumeTerms(consumeTerms(positive, vocabulary.artists).remaining, vocabulary.instruments).remaining;
    const remainder = semantics.replace(durationExpression, ' ').replace(tempoExpression, ' ')
      .replace(countExpression, ' ').replace(versionExpression, ' ');
    if (tokensRemain(remainder)) return outcome('ambiguous');
    if (!artistIds.length && !instruments.length && !versions.length && !tempo && !durations.trackDurationMs
      && !durations.durationLimitMs && negative.length === 0
      && !/\b(?:collection|tracks?|set|recordings?|songs?|mixtape|playlist)\b/.test(positive)) {
      return outcome('ambiguous');
    }
    if (artistIds.some((id) => excludedArtistIds.includes(id)) || instruments.some((id) => excludedInstruments.includes(id))) {
      return outcome('ambiguous');
    }
    return outcome('collection', {
      ...durations, artistIds, instruments, versions, tempo, limit,
      excludedArtistIds: [...new Set(excludedArtistIds)],
      excludedRecordingIds: [...new Set(excludedRecordingIds)],
      excludedInstruments: [...new Set(excludedInstruments)],
    });
  },
};
