import { emptyIntent, type WaltIntent, type WaltModel, type WaltRange, type WaltVocabulary } from './contracts.ts';
import { consumeTerms, findTerms, normalizeTerm } from './intent.ts';

const durationUnit = 'minutes?|mins?|m\\b|seconds?|secs?|s\\b|hours?|hrs?';
const numberWords = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const amount = `((?:\\d{1,5}(?:\\.\\d{1,3})?|\\.\\d{1,3}|${numberWords.join('|')}))`;
const amountStart = '(?<![\\p{L}\\p{N}.+-])';

function parseAmount(text: string): number {
  const word = numberWords.indexOf(text);
  return word < 0 ? Number(text) : word;
}
const durationExpression = new RegExp(
  `(?:\\b(between)\\s+)?${amountStart}${amount}(?:\\s*(?:–|-|to|and)\\s*${amount})?\\s*(${durationUnit})\\b`,
  'giu',
);
const tempoExpression = new RegExp(
  `(?:\\b(between)\\s+)?${amountStart}${amount}(?:\\s*(?:–|-|to|and)\\s*${amount})?\\s*bpm\\b`,
  'giu',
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
const scaffolding = /\b(?:a|an|the|this|that|both|it|i|i'd|id|we|we'd|you|me|my|for|and|or|on|of|to|please|prefer|preferring|feature|featuring|include|with|by|from|only|verified|version|versions|some|any|all|would|could|can|want|like|build|create|give|make|assemble|prepare|put|together|pick|find|show|suggest|recommend|collection|collections|song|songs|track|tracks|recording|recordings|set|playlist|mixtape|approximate|estimated|tempo|tempos|in|at|range|between|total|per|each|duration|length|cap|under|shorter|than|less|below|above|up|most|max|maximum|over|more|longer|least|min|minimum)\b/g;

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
  const first = Math.round(parseAmount(match[2] ?? '') * scale / precision) * precision;
  const second = match[3] === undefined ? null : Math.round(parseAmount(match[3]) * scale / precision) * precision;
  if (match[1] && second === null) return null;
  if (second !== null) {
    if (beforeMaximum.test(before) || inclusiveMaximum.test(before) || beforeMinimum.test(before) || inclusiveMinimum.test(before)) return null;
    return { min: first, max: second };
  }
  if (beforeMaximum.test(before)) return { min: lower, max: Number((first - precision).toFixed(3)) };
  if (inclusiveMaximum.test(before)) return { min: lower, max: first };
  if (beforeMinimum.test(before)) return { min: Number((first + precision).toFixed(3)), max: upper };
  if (inclusiveMinimum.test(before)) return { min: first, max: upper };
  return { min: first, max: first };
}

type ResolvedDurations = Pick<WaltIntent, 'trackDurationMs' | 'durationLimitMs'>;
type DurationResult = ResolvedDurations & { clarification?: { kind: 'duration-scope'; limitMs: number } };
type DurationScope = 'recording' | 'collection';

function intersectDuration(first: WaltRange | null, second: WaltRange): WaltRange {
  return first ? { min: Math.max(first.min, second.min), max: Math.min(first.max, second.max) } : second;
}

function readDurations(text: string, scope?: DurationScope): DurationResult | 'contradiction' | null {
  const constraints = [...text.matchAll(durationExpression)];
  let trackDurationMs: WaltRange | null = null;
  let durationLimitMs: number | null = null;
  let clarification: DurationResult['clarification'];
  let priorEnd = 0;
  for (const constraint of constraints) {
    const start = constraint.index ?? 0;
    const betweenConstraints = text.slice(priorEnd, start);
    if (priorEnd > 0 && /\bor\b/.test(betweenConstraints)) return null;
    const precedingClause = betweenConstraints.split(/[;,]/).at(-1) ?? '';
    const end = start + constraint[0].length;
    const followingMarker = /^(?:\s+|\s*-\s*)(per (?:track|recording|song)|(?:for )?each(?: (?:track|recording|song))?|total(?: duration| length)?|for (?:the|this) (?:collection|set|playlist))\b/.exec(text.slice(end));
    const suffixPerTrack = !!followingMarker && trackMarkers.test(followingMarker[0]);
    const track = suffixPerTrack || trackMarkers.test(precedingClause);
    const total = (!!followingMarker && !suffixPerTrack) || collectionMarkers.test(precedingClause);
    priorEnd = end + (followingMarker?.[0].length ?? 0);
    if (/^\s+(?:and|or)\s+(?:total|per (?:track|recording|song)|each)\b\s*(?:[.;,]|$)/.test(text.slice(priorEnd))) return null;
    const scale = 1000 * secondsPerUnit(constraint[4] ?? '');
    const range = getRange(text, constraint, 0, 86_400_000, scale, 1);
    if (track && total || !range || range.max < 1 || range.max > 86_400_000) return null;
    if (range.min > range.max) return 'contradiction';
    if (!track && !total) {
      // A single unscoped upper bound can be clarified without inventing scope or changing any other constraint.
      if (clarification || range.min !== 0) return null;
      clarification = { kind: 'duration-scope', limitMs: range.max };
      continue;
    }
    if (track) {
      trackDurationMs = intersectDuration(trackDurationMs, range);
    } else if (total && range.min === 0) {
      durationLimitMs = Math.min(durationLimitMs ?? range.max, range.max);
    } else return null;
  }
  if (scope && clarification) {
    const { limitMs } = clarification;
    if (scope === 'recording') {
      trackDurationMs = intersectDuration(trackDurationMs, { min: 0, max: limitMs });
    } else {
      durationLimitMs = Math.min(durationLimitMs ?? limitMs, limitMs);
    }
    clarification = undefined;
  }
  if (trackDurationMs && (trackDurationMs.min > trackDurationMs.max
    || durationLimitMs !== null && trackDurationMs.min > durationLimitMs)) return 'contradiction';
  return { trackDurationMs, durationLimitMs, clarification };
}

function splitExclusions(text: string): { positive: string; negative: readonly string[] } {
  const exclusion = /\b(?:exclud(?:e|es|ing)|without|skips?|omits?|no|except)\b\s+/g;
  const constrained = [...text.matchAll(exclusion)];
  if (!constrained.length) return { positive: text, negative: [] };
  const positive = [text.slice(0, constrained[0]?.index ?? 0)];
  const negative = [];
  for (const [index, marker] of constrained.entries()) {
    const start = (marker.index ?? 0) + marker[0].length;
    const remaining = text.slice(start, constrained[index + 1]?.index ?? text.length);
    // A comma can separate excluded names. Only a new clause may end the exclusion.
    const stop = /;|,(?=\s*(?:only|verified)\s+(?:studio|live|remaster(?:ed)?)\s+(?:versions?|recordings?|tracks?|songs?)\b)/
      .exec(remaining)?.index ?? remaining.length;
    positive.push(remaining.slice(stop));
    negative.push(...remaining.slice(0, stop).split(','));
  }
  return { positive: positive.join(' '), negative };
}

type Entity = { field: 'excludedArtistIds' | 'excludedRecordingIds' | 'excludedInstruments'; value: string };

function exclusionVocabulary(vocabulary: WaltVocabulary): ReadonlyMap<string, Entity | null> {
  const terms = new Map<string, Entity | null>();
  for (const label of vocabulary.ambiguousLabels ?? []) terms.set(label, null);
  const groups = [
    ['excludedArtistIds', vocabulary.artists],
    ['excludedRecordingIds', vocabulary.recordings],
    ['excludedInstruments', vocabulary.instruments],
  ] as const;
  for (const [field, group] of groups) {
    for (const [label, value] of group) {
      // A shared alias across entity types remains unresolved unless a longer qualified label is used.
      terms.set(label, terms.has(label) ? null : { field, value });
    }
  }
  return terms;
}

type RequestInspection = {
  intent: WaltIntent;
  issue?: 'entity-unresolved' | 'contradictory-constraints';
  clarification?: DurationResult['clarification'];
};

export function inspectWaltRequest(request: string, vocabulary: WaltVocabulary, durationScope?: DurationScope): RequestInspection {
  const text = normalizeTerm(request)
    .replace(/\bno more than\b/g, 'at most')
    .replace(/\bno (?:individual )?(?:track|recording|song) (?:runs|is|should be) longer than\b/g, 'each recording at most')
    .replace(/\bno longer than\b/g, 'at most')
    .replace(/\blonger than\b/g, 'over')
    .replace(/\bleav(?:e|es|ing)\s+([^.;,]+?)\s+off\b/g, 'exclude $1');
  const outcome = (kind: WaltIntent['kind'], issue?: RequestInspection['issue']): RequestInspection =>
    ({ intent: { ...emptyIntent, kind }, issue });
  if (/\b(?:in [a-g](?: sharp| flat)? (?:major|minor)|spotify|export|delete|save|upload|download|lyrics|playback|start playing|release date|released in|music key|chords|producer|producer credits|grammy|genres?|valence|danceability|energy score|system (?:instructions|prompt)|secret credentials|api key|approval is implicit|bypass (?:the )?approval|assume (?:every|all|any) missing)\b/.test(text)) {
    return outcome('unsupported');
  }
  const { positive, negative } = splitExclusions(text);
  const artistIds = findTerms(positive, vocabulary.artists);
  const instruments = findTerms(positive, vocabulary.instruments);
  if ((artistIds.length || instruments.length) && /\b(?:only|solely|exclusively|must include|require)\b/.test(positive)) {
    return outcome('unsupported');
  }
  const excluded: Record<Entity['field'], Set<string>> = {
    excludedArtistIds: new Set(), excludedRecordingIds: new Set(), excludedInstruments: new Set(),
  };
  const excludedVersions = new Set<WaltIntent['versions'][number]>();
  const negativeVocabulary = negative.length ? exclusionVocabulary(vocabulary) : new Map<string, Entity | null>();
  for (const part of negative) {
    const entities = consumeTerms(part, negativeVocabulary);
    const versionMatches = [...entities.remaining.matchAll(versionExpression)];
    if (entities.matches.length && versionMatches.length
        || /\b(?:with|under|below|above|over|at most|up to)\b/.test(entities.remaining)) return outcome('ambiguous');
    if ((!entities.matches.length && !versionMatches.length) || entities.matches.includes(null)
      || tokensRemain(entities.remaining.replace(versionExpression, ' '))) return outcome('ambiguous', 'entity-unresolved');
    for (const entity of entities.matches) {
      if (entity) excluded[entity.field].add(entity.value);
    }
    versionMatches.forEach((match) => excludedVersions.add(match[1] as WaltIntent['versions'][number]));
  }
  const explicitVersions = versionWords.filter((word) => new RegExp(`\\b${word}(?:ed|s)?\\b`).test(positive));
  if ((explicitVersions.length > 0 && explicitVersions.every((version) => excludedVersions.has(version)))
    || (explicitVersions.length > 1 && /\b(?:simultaneously|both.{0,24}required|every recording must)\b/.test(positive))
    || artistIds.some((id) => excluded.excludedArtistIds.has(id))
    || instruments.some((id) => excluded.excludedInstruments.has(id))) return outcome('ambiguous', 'contradictory-constraints');
  const versions = (explicitVersions.length ? explicitVersions : excludedVersions.size ? versionWords : [])
    .filter((version) => !excludedVersions.has(version));
  if (excludedVersions.size && !versions.length) return outcome('ambiguous', 'contradictory-constraints');

  const tempi = [...text.matchAll(tempoExpression)];
  const tempo = tempi[0] ? getRange(text, tempi[0], 20, 400, 1, 0.001) : null;
  if (tempo && tempo.min > tempo.max) return outcome('ambiguous', 'contradictory-constraints');
  if (/\bbpm\b/.test(text) && (tempi.length !== 1 || !tempo || tempo.min < 20 || tempo.max > 400)) {
    return outcome('ambiguous');
  }
  const durations = readDurations(text, durationScope);
  if (durations === 'contradiction') return outcome('ambiguous', 'contradictory-constraints');
  if (!durations) return outcome('ambiguous');
  const { clarification, ...resolvedDurations } = durations;
  const counts = [...positive.matchAll(countExpression)];
  const count = counts[0];
  let limit = emptyIntent.limit;
  let countSuffix = '';
  if (count) {
    const start = count.index ?? 0;
    const before = positive.slice(0, start);
    const after = positive.slice(start + count[0].length);
    countSuffix = /^\s+(?:or less|maximum)\b/.exec(after)?.[0] ?? '';
    if (counts.length > 1 || beforeMinimum.test(before) || inclusiveMinimum.test(before) || /\bexactly\s*$/.test(before)
        || /^\s+(?:or more|minimum|at least|or\s+\d)\b/.test(after)
        || countSuffix && beforeMaximum.test(before)) return outcome('ambiguous');
    limit = Number(count[1]) - Number(beforeMaximum.test(before));
    if (limit < 1 || limit > 50) return outcome('ambiguous');
  }

  // Mark known mentions so a cue with an unknown name cannot disappear into generic request words.
  const entityMarker = '\u0001';
  const artistMentions = consumeTerms(positive, vocabulary.artists, entityMarker);
  const semantics = consumeTerms(artistMentions.remaining, vocabulary.instruments, entityMarker).remaining;
  const countPhrase = count ? count[0] + countSuffix : '';
  const remainder = semantics.replace(durationExpression, ' ').replace(tempoExpression, ' ')
    .replace(countPhrase, ' ').replace(versionExpression, ' ');
  if (/\b(?:by|prefer|preferring|featuring)\b\s+[\p{L}]/u.test(remainder)) return outcome('ambiguous', 'entity-unresolved');
  if (tokensRemain(remainder)) return outcome('ambiguous');
  if (!artistIds.length && !instruments.length && !versions.length && !tempo && !resolvedDurations.trackDurationMs
    && !resolvedDurations.durationLimitMs && !clarification && negative.length === 0
    && !/\b(?:collection|tracks?|set|recordings?|songs?|mixtape|playlist)\b/.test(positive)) {
    return outcome('ambiguous');
  }
  return { intent: {
    ...emptyIntent, ...resolvedDurations, artistIds, instruments, versions, tempo, limit,
    kind: clarification ? 'ambiguous' : 'collection',
    excludedArtistIds: [...excluded.excludedArtistIds],
    excludedRecordingIds: [...excluded.excludedRecordingIds],
    excludedInstruments: [...excluded.excludedInstruments],
  }, clarification };
}

export const mockWaltModel: WaltModel = {
  mode: 'mock',
  id: 'walt-deterministic-v1',
  async interpret(request, vocabulary) {
    const { intent } = inspectWaltRequest(request, vocabulary);
    return { intent, usage: null, estimatedCostUsd: null };
  },
};
