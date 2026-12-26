import { isDeepStrictEqual } from 'node:util';
import { parseWaltIntent, consumeTerms, normalizeTerm } from './intent.ts';
import { inspectWaltRequest } from './model.ts';
import type { WaltIntent, WaltVocabulary } from './contracts.ts';

const entityFields = {
  artistNames: 'artistIds',
  instrumentNames: 'instruments',
  excludedArtistNames: 'excludedArtistIds',
  excludedRecordingNames: 'excludedRecordingIds',
  excludedInstrumentNames: 'excludedInstruments',
} as const;

type CandidateFailure = 'schema-rejected' | 'entity-unresolved';
type ResolvedCandidate = { intent: WaltIntent } | { code: CandidateFailure };
type IntentVerdict =
  | { intent: WaltIntent; clarification?: { kind: 'duration-scope'; limitMs: number } }
  | { code: CandidateFailure | 'model-ambiguous' | 'model-unsupported' | 'host-policy-rejected' | 'contradictory-constraints';
      intent?: WaltIntent; reason?: 'constraint-mismatch' };

function resolveCandidate(candidate: unknown, request: string, vocabulary: WaltVocabulary): ResolvedCandidate {
  if (typeof candidate !== 'object' || candidate === null || Object.getPrototypeOf(candidate) !== Object.prototype) {
    return { code: 'schema-rejected' };
  }
  const input = candidate as Record<string, unknown>;
  if (!Object.keys(entityFields).some((field) => Object.hasOwn(input, field))) {
    if (!parseWaltIntent(input)) return { code: 'schema-rejected' };
    const intent = parseWaltIntent(input, vocabulary);
    return intent ? { intent } : { code: 'entity-unresolved' };
  }

  const named = { ...input };
  const vocabularies = {
    artistNames: vocabulary.artists, instrumentNames: vocabulary.instruments, excludedArtistNames: vocabulary.artists,
    excludedRecordingNames: vocabulary.recordings, excludedInstrumentNames: vocabulary.instruments,
  };
  for (const [field, target] of Object.entries(entityFields) as [keyof typeof entityFields, string][]) {
    if (!Object.hasOwn(input, field) || Object.hasOwn(input, target)) return { code: 'schema-rejected' };
    named[target] = input[field];
    delete named[field];
  }
  if (!parseWaltIntent(named)) return { code: 'schema-rejected' };

  for (const [field, target] of Object.entries(entityFields) as [keyof typeof entityFields, string][]) {
    // The schema check above validated these bounded arrays; resolve each label against catalog evidence and the request.
    const labels = input[field] as string[];
    const known = vocabularies[field];
    const mentionedIds = new Set(labels.length ? consumeTerms(request, known).matches : []);
    const resolved = new Set<string>();
    for (const label of labels) {
      const id = known.get(normalizeTerm(label));
      if (!id || !mentionedIds.has(id)) return { code: 'entity-unresolved' };
      resolved.add(id);
    }
    named[target] = [...resolved];
  }
  const intent = parseWaltIntent(named, vocabulary);
  return intent ? { intent } : { code: 'schema-rejected' };
}

function agreesWithRequest(candidate: WaltIntent, recognized: WaltIntent): boolean {
  return (Object.keys(recognized) as (keyof WaltIntent)[]).every((field) => {
    const expected = recognized[field];
    const actual = candidate[field];
    return Array.isArray(expected) && Array.isArray(actual)
      ? isDeepStrictEqual([...expected].sort(), [...actual].sort())
      : isDeepStrictEqual(expected, actual);
  });
}

export function validateWaltCandidate(
  request: string, candidate: unknown, vocabulary: WaltVocabulary, durationScope?: 'recording' | 'collection',
): IntentVerdict {
  const resolved = resolveCandidate(candidate, request, vocabulary);
  if ('code' in resolved) return resolved;
  const { intent } = resolved;
  const inspected = inspectWaltRequest(request, vocabulary);
  if (intent.kind === 'unsupported') return { code: 'model-unsupported', intent };
  if (inspected.intent.kind === 'unsupported') return { code: 'host-policy-rejected', intent: inspected.intent };
  if (inspected.issue) return { code: inspected.issue, intent: inspected.intent };

  if (durationScope !== undefined) {
    if (!inspected.clarification || (durationScope !== 'recording' && durationScope !== 'collection')) {
      return { code: 'host-policy-rejected', intent: inspected.intent };
    }
    const answered = inspectWaltRequest(request, vocabulary, durationScope);
    if (answered.issue) return { code: answered.issue, intent: answered.intent };
    const validated = parseWaltIntent(answered.intent, vocabulary);
    return validated?.kind === 'collection' ? { intent: validated } : { code: 'host-policy-rejected' };
  }

  if (inspected.clarification) return { intent: inspected.intent, clarification: inspected.clarification };
  if (intent.kind === 'ambiguous') return { code: 'model-ambiguous', intent };
  if (inspected.intent.kind !== 'collection' || !agreesWithRequest(intent, inspected.intent)) {
    return { code: 'host-policy-rejected', reason: 'constraint-mismatch', intent };
  }
  return { intent };
}
