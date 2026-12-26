import type { CatalogRecording, Evidence, RankRequest } from './contracts.ts';

type Check<T> = (value: unknown) => value is T;
type Shape = Record<string, Check<unknown>>;
type Checked<T> = T extends Check<infer Value> ? Value : never;
type Fields<T extends Shape> = { readonly [Key in keyof T]: Checked<T[Key]> };
type RecordValue = Record<string, unknown>;

function plain(value: unknown): value is RecordValue {
  return typeof value === 'object' && value !== null
    && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}

function object<T extends Shape>(fields: T): Check<Fields<T>> {
  return (value): value is Fields<T> => {
    if (!plain(value) || Object.keys(value).length !== Object.keys(fields).length) return false;
    return Object.entries(fields).every(([key, check]) => Object.hasOwn(value, key) && check(value[key]));
  };
}

function enumeration<const T extends readonly string[]>(values: T): Check<T[number]> {
  return (value): value is T[number] => typeof value === 'string' && values.includes(value);
}

function text(max: number): Check<string> {
  return (value): value is string => typeof value === 'string' && value.length <= max
    && value.trim().length > 0
    && !Array.from(value).some((character) => {
      const code = character.charCodeAt(0);
      return code < 32 || code === 127;
    });
}

function list<T>(member: Check<T>, max: number, min = 0): Check<readonly T[]> {
  return (value): value is readonly T[] => Array.isArray(value)
    && value.length >= min && value.length <= max
    && Array.from(value).every((item) => member(item));
}

function nullable<T>(check: Check<T>): Check<T | null> {
  return (value): value is T | null => value === null || check(value);
}

function integer(min: number, max: number): Check<number> {
  return (value): value is number => typeof value === 'number' && Number.isSafeInteger(value)
    && value >= min && value <= max;
}

const maxRows = 50;
const maxDuration = 86_400_000;
const id: Check<string> = (value): value is string => typeof value === 'string'
  && /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$/.test(value);
const version = enumeration(['studio', 'live', 'remaster', 'other']);
const positiveDuration = integer(1, maxDuration);
const nonnegativeDuration = integer(0, maxDuration);
const format = enumeration(['json', 'csv']);
const revision = integer(1, Number.MAX_SAFE_INTEGER);
const requestCount = integer(1, maxRows);

const tempoFields = object({ min: integer(20, 400), max: integer(20, 400) });
const tempo: Check<Checked<typeof tempoFields>> = (value): value is Checked<typeof tempoFields> =>
  tempoFields(value) && value.min <= value.max;

const rank: Check<RankRequest> = object({
  seedIds: list(id, 12),
  artistIds: list(id, 12),
  instruments: list(text(60), 12),
  versions: list(version, 4),
  tempo: nullable(tempo),
  durationLimitMs: nullable(positiveDuration),
  limit: requestCount,
});

const preferenceOutput = object({
  seedIds: list(id, 12),
  artistIds: list(id, 12),
  instruments: list(text(60), 12),
  versions: list(version, 4),
});

const recording = object({
  id, title: text(300), artist: text(300), release: text(300),
  version: nullable(version), durationMs: nullable(positiveDuration),
  confidence: enumeration(['edition-linked', 'corroborated']),
});

const evidence = object({
  id,
  provider: enumeration(['MusicBrainz', 'AcousticBrainz', 'ListenBrainz']),
  kind: enumeration(['catalog', 'estimate']),
  license: enumeration(['CC0-1.0']),
  observedAt: text(34),
});

const score: Check<number> = (value): value is number => typeof value === 'number'
  && Number.isFinite(value) && Math.abs(value) <= 1000;
const ranked = object({
  recordingId: id, score, reasons: list(text(300), 10, 1), evidenceIds: list(id, 16),
});
const rankedOutput = object({ matches: list(ranked, maxRows) });
const durationMs = nullable(nonnegativeDuration);

type ToolAccess = 'read' | 'plan' | 'write-local' | 'export-local';

function tool<I, O, A extends ToolAccess>(access: A, input: Check<I>, output: Check<O>) {
  return { access, input, output };
}

export const waltTools = {
  search_catalog: tool('read', object({
    query: text(160), versions: list(version, 4), limit: requestCount,
  }), object({ matches: list(recording, maxRows) })),
  get_recording_details: tool('read', object({
    recordingId: id,
  }), object({ recording: nullable(recording), evidence: list(evidence, 20) })),
  get_user_preferences: tool('read', object({}), preferenceOutput),
  find_related_recordings: tool('read', object({
    seedIds: list(id, 12, 1), limit: requestCount,
  }), rankedOutput),
  rank_candidates: tool('plan', rank, rankedOutput),
  build_collection: tool('plan', object({
    name: text(120), request: rank,
  }), object({
    draftId: id, revision, items: list(ranked, maxRows), durationMs,
    excludedUnknownDuration: integer(0, 100_000),
  })),
  validate_collection: tool('plan', object({
    recordingIds: list(id, maxRows),
    versions: list(version, 4),
    durationLimitMs: nullable(positiveDuration),
  }), object({
    verdict: enumeration(['valid', 'invalid']),
    issues: list(enumeration([
      'empty', 'duplicate', 'missing-recording', 'wrong-version', 'unknown-duration', 'duration-exceeded',
    ]), 15),
    durationMs,
  })),
  save_collection: tool('write-local', object({
    draftId: id, revision, idempotencyKey: id,
  }), object({ collectionId: id, revision })),
  export_collection: tool('export-local', object({
    collectionId: id, revision, format,
  }), object({ artifactId: id, format, rowCount: integer(1, maxRows) })),
} as const;

export type WaltToolName = keyof typeof waltTools;
export type WaltInput<K extends WaltToolName> = Checked<(typeof waltTools)[K]['input']>;
export type WaltOutput<K extends WaltToolName> = Checked<(typeof waltTools)[K]['output']>;

export function isWaltTool(value: unknown): value is WaltToolName {
  return typeof value === 'string' && Object.hasOwn(waltTools, value);
}

export function validateWaltInput<K extends WaltToolName>(name: K, value: unknown): value is WaltInput<K> {
  return isWaltTool(name) && waltTools[name].input(value);
}

export function validateWaltOutput<K extends WaltToolName>(name: K, value: unknown): value is WaltOutput<K> {
  return isWaltTool(name) && waltTools[name].output(value);
}

/** The caller supplies assertions read by the independent-catalog adapter, never model-supplied evidence. */
export function hasTrustedEvidence(
  match: Checked<typeof ranked>,
  catalog: ReadonlyMap<string, CatalogRecording>,
  seedIds: readonly string[] = [],
): boolean {
  const recording = catalog.get(match.recordingId);
  if (!recording || (match.score !== 0 && match.evidenceIds.length === 0)) return false;
  const scope = [recording, ...seedIds.flatMap((id) => {
    const seed = catalog.get(id);
    return seed ? [seed] : [];
  })];
  const catalogEvidence: readonly (Evidence<unknown> | null)[] = scope.flatMap((entry) => [
    entry.title, entry.artist, entry.artistId, entry.release, entry.editionId,
    entry.year, entry.version, entry.durationMs, entry.bpm, entry.key,
    entry.instruments, entry.relatedArtistIds, entry.relatedRecordingIds,
  ]);
  return match.evidenceIds.every((sourceId) =>
    catalogEvidence.some((assertion) => assertion?.sourceId === sourceId && assertion.license === 'CC0-1.0'),
  );
}

type LocalApproval = Readonly<
  { ownerId: string; expiresAtMs: number; revision: number } & (
    | { tool: 'save_collection'; draftId: string; idempotencyKey: string }
    | { tool: 'export_collection'; collectionId: string; format: Checked<typeof format> }
  )
>;

export type ToolAuthority = Readonly<{
  ownerId: string;
  nowMs: number;
  /** Retrieved by the host from a signed-in user's approval, never from tool arguments. */
  approval: LocalApproval | null;
}>;

export type ToolDecision = 'allow' | 'unknown-tool' | 'invalid-arguments' | 'authentication-required' | 'approval-required';

export function authorizeWaltCall(name: unknown, value: unknown, authority: ToolAuthority): ToolDecision {
  if (!isWaltTool(name)) return 'unknown-tool';
  if (!validateWaltInput(name, value)) return 'invalid-arguments';

  if (name === 'get_user_preferences' && !authority.ownerId.trim()) return 'authentication-required';
  if (name !== 'save_collection' && name !== 'export_collection') return 'allow';
  const approval = authority.approval;
  if (!approval || !authority.ownerId || approval.ownerId !== authority.ownerId
      || !Number.isFinite(authority.nowMs) || !Number.isFinite(approval.expiresAtMs) || !(approval.expiresAtMs > authority.nowMs)) {
    return 'approval-required';
  }

  const matches = name === 'save_collection'
    ? approval.tool === 'save_collection' && validateWaltInput(name, value)
      && value.draftId === approval.draftId && value.revision === approval.revision
      && value.idempotencyKey === approval.idempotencyKey
    : approval.tool === 'export_collection' && validateWaltInput(name, value)
      && value.collectionId === approval.collectionId && value.revision === approval.revision
      && value.format === approval.format;
  return matches ? 'allow' : 'approval-required';
}

export const waltLimits = {
  callsPerRun: 8,
  attemptsPerRead: 2,
  runTimeoutMs: 8000,
  toolTimeoutMs: 1500,
  inputTokensPerRun: 6000,
  outputTokensPerRun: 1200,
} as const;

const traceFields = {
  callIndex: integer(1, waltLimits.callsPerRun),
  attempt: integer(1, waltLimits.attemptsPerRead),
  durationMs: integer(0, waltLimits.runTimeoutMs),
  inputTokens: nullable(integer(0, waltLimits.inputTokensPerRun)),
  outputTokens: nullable(integer(0, waltLimits.outputTokensPerRun)),
  outcome: enumeration([
    'ok', 'invalid-arguments', 'invalid-output', 'no-results', 'authentication-required', 'approval-required', 'unavailable', 'timeout', 'budget',
  ]),
};
const traceNumbers = object(traceFields);
export type SafeWaltTrace = Checked<typeof traceNumbers> & { readonly tool: WaltToolName };

/** Drop all extra fields, including model text, arguments, user IDs, approvals and provider responses. */
export function sanitizeWaltTrace(value: unknown): SafeWaltTrace | null {
  if (!plain(value) || !isWaltTool(value.tool)) return null;
  const { tool, callIndex, attempt, durationMs, inputTokens, outputTokens, outcome } = value;
  const metrics = { callIndex, attempt, durationMs, inputTokens, outputTokens, outcome };
  return traceNumbers(metrics) ? { tool, ...metrics } : null;
}
