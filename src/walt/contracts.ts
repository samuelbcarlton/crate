import type { WaltPreferenceSignals } from '../library/preference-signals.ts';
import type { SafeWaltTrace, WaltToolName } from '../intelligence/agent-tools.ts';
import type { CatalogRecording, RankedRecording, Version } from '../intelligence/contracts.ts';

export const maxWaltRequestLength = 500;

export type WaltRange = Readonly<{ min: number; max: number }>;

export type WaltIntent = Readonly<{
  kind: 'collection' | 'ambiguous' | 'unsupported';
  artistIds: readonly string[];
  instruments: readonly string[];
  versions: readonly Version[];
  tempo: WaltRange | null;
  trackDurationMs: WaltRange | null;
  durationLimitMs: number | null;
  excludedArtistIds: readonly string[];
  excludedRecordingIds: readonly string[];
  excludedInstruments: readonly string[];
  limit: number;
}>;

export const emptyIntent: WaltIntent = {
  kind: 'collection', artistIds: [], instruments: [], versions: [], tempo: null,
  trackDurationMs: null, durationLimitMs: null, excludedArtistIds: [],
  excludedRecordingIds: [], excludedInstruments: [], limit: 8,
};

export type WaltVocabulary = Readonly<{
  artists: ReadonlyMap<string, string>;
  recordings: ReadonlyMap<string, string>;
  instruments: ReadonlyMap<string, string>;
  ambiguousLabels?: ReadonlySet<string>;
}>;

export type WaltUsage = Readonly<{ inputTokens: number; outputTokens: number }>;

export type WaltModelResult = Readonly<{
  intent: unknown;
  modelId?: string;
  failure?: 'provider-failure' | 'schema-rejected';
  usage: WaltUsage | null;
  estimatedCostUsd: number | null;
}>;

export interface WaltModel {
  readonly mode: 'mock' | 'live';
  readonly id: string;
  interpret(request: string, vocabulary: WaltVocabulary, signal: AbortSignal): Promise<WaltModelResult>;
}

export type WaltDurationScope = 'recording' | 'collection';

export type WaltClarification = Readonly<{ kind: 'duration-scope'; limitMs: number }>;

export type WaltDiagnosticCode =
  | 'model-ambiguous' | 'model-unsupported' | 'entity-unresolved' | 'schema-rejected'
  | 'host-policy-rejected' | 'contradictory-constraints' | 'clarification-required'
  | 'evidence-insufficient' | 'execution-failed' | 'provider-failure' | 'timeout';

export type WaltDiagnostic = Readonly<{
  stage: 'interpretation' | 'validation' | 'catalog' | 'execution';
  code: WaltDiagnosticCode;
}>;

export type WaltReason =
  | 'invalid-request' | 'ambiguous-request' | 'unsupported-request' | 'no-matches'
  | 'constraints-unsatisfied' | 'constraint-mismatch' | 'invalid-arguments' | 'invalid-output'
  | 'provider-unavailable' | 'timeout' | 'step-limit' | 'clarification-required' | 'execution-error';

type ArgumentSummary = Readonly<Record<string, string | number | null | readonly string[]>>;
export type WaltTraceStep = Readonly<{
  tool: WaltToolName | 'interpret_request';
  callIndex: number;
  attempt: number;
  durationMs: number;
  outcome: SafeWaltTrace['outcome'];
  arguments: ArgumentSummary;
  resultCount: number | null;
}>;

export type WaltProposal = Readonly<{
  draftId: string;
  revision: 1;
  items: readonly RankedRecording[];
  durationMs: number | null;
}>;

export type WaltRun = Readonly<{
  runId: string;
  state: 'awaiting-approval' | 'needs-clarification' | 'abstained' | 'failed';
  clarification: WaltClarification | null;
  diagnostic: WaltDiagnostic | null;
  intent: WaltIntent | null;
  model: { mode: WaltModel['mode']; id: string; usage: WaltUsage | null; estimatedCostUsd: number | null };
  steps: readonly WaltTraceStep[];
  validation: { verdict: 'valid' | 'invalid'; issues: readonly string[]; durationMs: number | null } | null;
  proposal: WaltProposal | null;
  reason: WaltReason | null;
}>;

export type WaltExecutionLimits = Readonly<{
  maxSteps: number;
  runTimeoutMs: number;
  toolTimeoutMs: number;
  modelTimeoutMs: number;
}>;

export type WaltToolInterceptor = (
  tool: WaltToolName, args: unknown, run: () => unknown, signal: AbortSignal,
) => unknown | Promise<unknown>;

export type WaltRunOptions = Readonly<{
  catalog: readonly CatalogRecording[];
  model?: WaltModel;
  preferenceSignals?: WaltPreferenceSignals;
  runId?: string;
  durationScope?: WaltDurationScope;
  limits?: Partial<WaltExecutionLimits>;
  invokeTool?: WaltToolInterceptor;
}>;
