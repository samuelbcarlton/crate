import { rankWithSavedPreferences } from '../library/preference-signals.ts';
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import {
  authorizeWaltCall, hasTrustedEvidence, sanitizeWaltTrace, validateWaltOutput, waltLimits, waltTools,
  type WaltInput, type WaltOutput, type WaltToolName,
} from '../intelligence/agent-tools.ts';
import {
  emptyIntent, maxWaltRequestLength, type WaltExecutionLimits, type WaltIntent, type WaltReason,
  type WaltRun, type WaltRunOptions, type WaltTraceStep,
} from './contracts.ts';
import { catalogVocabulary, parseWaltIntent } from './intent.ts';
import { mockWaltModel } from './model.ts';
import {
  constructWaltCollection, matchesWaltIntent, projectRanked, rankWaltCatalog, searchWaltCatalog,
  uniqueWaltCatalog, validateWaltCollection, waltRankRequest,
} from './tools.ts';

type ReadTool = 'search_catalog' | 'rank_candidates' | 'build_collection' | 'validate_collection';

class WaltFailure extends Error {
  readonly reason: WaltReason;
  constructor(reason: WaltReason) {
    super(reason);
    this.reason = reason;
  }
}

function budget(requested: number | undefined, cap: number): number {
  return Number.isInteger(requested) && requested !== undefined && requested > 0 ? Math.min(requested, cap) : cap;
}

function executionLimits(tuning: WaltRunOptions['limits']): WaltExecutionLimits {
  return {
    maxSteps: budget(tuning?.maxSteps, waltLimits.callsPerRun),
    runTimeoutMs: budget(tuning?.runTimeoutMs, waltLimits.runTimeoutMs),
    toolTimeoutMs: budget(tuning?.toolTimeoutMs, waltLimits.toolTimeoutMs),
    modelTimeoutMs: budget(tuning?.modelTimeoutMs, 4000),
  };
}

async function within<T>(limit: number, operation: (signal: AbortSignal) => T | Promise<T>): Promise<T> {
  if (limit <= 0) throw new WaltFailure('timeout');
  const controller = new AbortController();
  const deadline = performance.now() + limit;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const result = await Promise.race([
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new WaltFailure('timeout'));
          controller.abort();
        }, limit);
      }),
      Promise.resolve().then(() => operation(controller.signal)),
    ]);
    if (performance.now() > deadline) {
      controller.abort();
      throw new WaltFailure('timeout');
    }
    return result;
  } finally {
    clearTimeout(timer);
  }
}

function argsSummary(intent: WaltIntent, limit: number): WaltTraceStep['arguments'] {
  return {
    limit, versions: intent.versions, artistCount: intent.artistIds.length, instrumentCount: intent.instruments.length,
    tempoMin: intent.tempo?.min ?? null, tempoMax: intent.tempo?.max ?? null, durationLimitMs: intent.durationLimitMs,
    trackDurationMinMs: intent.trackDurationMs?.min ?? null, trackDurationMaxMs: intent.trackDurationMs?.max ?? null,
    excludedArtistCount: intent.excludedArtistIds.length, excludedRecordingCount: intent.excludedRecordingIds.length,
    excludedInstrumentCount: intent.excludedInstruments.length,
  };
}

function modelId(id: string): string {
  return /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,99}$/.test(id) ? id : 'unavailable';
}

function elapsed(start: number, cap: number): number {
  return Math.min(cap, Math.max(0, Math.round(performance.now() - start)));
}

function sameRecognizedIntent(baseline: WaltIntent, proposed: WaltIntent): boolean {
  return (Object.keys(emptyIntent) as (keyof WaltIntent)[]).every((field) => {
    const expected = baseline[field];
    const actual = proposed[field];
    if (Array.isArray(expected)) {
      return Array.isArray(actual) && isDeepStrictEqual([...expected].sort(), [...actual].sort());
    }
    return isDeepStrictEqual(expected, actual);
  });
}

export async function runWalt(request: string, options: WaltRunOptions): Promise<WaltRun> {
  const runId = options.runId && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,80}$/.test(options.runId) ? options.runId : randomUUID();
  const limits = executionLimits(options.limits);
  const deadline = performance.now() + limits.runTimeoutMs;
  const model = options.model ?? mockWaltModel;
  const steps: WaltTraceStep[] = [];
  let intent: WaltIntent | null = null;
  let validation: WaltRun['validation'] = null;
  let metrics: WaltRun['model'] = { mode: model.mode, id: modelId(model.id), usage: null, estimatedCostUsd: null };
  let callIndex = 0;

  const result = (state: WaltRun['state'], reason: WaltReason | null, proposal: WaltRun['proposal'] = null): WaltRun =>
    ({ runId, state, reason, model: metrics, steps, intent, validation, proposal });

  const nextCall = () => {
    if (performance.now() >= deadline) throw new WaltFailure('timeout');
    if (callIndex >= limits.maxSteps) {
      throw new WaltFailure('step-limit');
    }
    return ++callIndex;
  };

  const trace = (
    tool: WaltTraceStep['tool'], call: number, attempt: number, start: number, outcome: WaltTraceStep['outcome'],
    args: WaltTraceStep['arguments'], resultCount: number | null,
  ) => {
    const basic = { tool, callIndex: call, attempt, durationMs: elapsed(start, limits.runTimeoutMs), outcome };
    if (tool !== 'interpret_request' && !sanitizeWaltTrace({ ...basic, inputTokens: null, outputTokens: null })) return;
    steps.push({ ...basic, arguments: args, resultCount });
  };

  async function attempt<T>(
    tool: WaltToolName | 'interpret_request', retryable: boolean,
    args: WaltTraceStep['arguments'], maximum: number,
    operation: (signal: AbortSignal) => T | Promise<T>, count: (value: T) => number | null,
  ): Promise<T> {
    const call = nextCall();
    const maxAttempts = retryable ? waltLimits.attemptsPerRead : 1;
    for (let tryIndex = 1; tryIndex <= maxAttempts; tryIndex++) {
      const start = performance.now();
      try {
        const value = await within(Math.min(maximum, deadline - start), operation);
        const size = count(value);
        trace(tool, call, tryIndex, start, size === 0 ? 'no-results' : 'ok', args, size);
        return value;
      } catch (error) {
        const reason = error instanceof WaltFailure ? error.reason : 'provider-unavailable';
        const outcome = reason === 'timeout' || reason === 'invalid-output' || reason === 'invalid-arguments'
          ? reason : reason === 'step-limit' ? 'budget' : 'unavailable';
        trace(tool, call, tryIndex, start, outcome, args, null);
        if (tryIndex === maxAttempts || performance.now() >= deadline || (outcome !== 'timeout' && outcome !== 'unavailable')) {
          throw new WaltFailure(reason);
        }
      }
    }
    throw new WaltFailure('provider-unavailable');
  }

  function invoke<K extends ReadTool>(
    tool: K, args: WaltInput<K>, summary: WaltTraceStep['arguments'],
    hostOutput: () => WaltOutput<K>, count: (value: WaltOutput<K>) => number | null,
  ): Promise<WaltOutput<K>> {
    return attempt(tool, waltTools[tool].access === 'read', summary, limits.toolTimeoutMs, async (signal) => {
      const permission = authorizeWaltCall(tool, args, { ownerId: '', nowMs: Date.now(), approval: null });
      if (permission !== 'allow') throw new WaltFailure('invalid-arguments');
      const trusted = hostOutput();
      const output = options.invokeTool ? await options.invokeTool(tool, structuredClone(args), () => structuredClone(trusted), signal) : trusted;
      if (!validateWaltOutput(tool, output) || !isDeepStrictEqual(output, trusted)) throw new WaltFailure('invalid-output');
      return trusted;
    }, count);
  }

  if (typeof request !== 'string' || !request.trim() || request.length > maxWaltRequestLength || Array.from(request).some((character) => {
    const code = character.charCodeAt(0);
    return code === 127 || code < 32 && ![9, 10, 13].includes(code);
  })) {
    return result('abstained', 'invalid-request');
  }
  try {
    const catalog = uniqueWaltCatalog(options.catalog);
    const vocabulary = catalogVocabulary([...catalog.values()]);
    const interpreted = await attempt('interpret_request', false, { requestLength: request.length }, limits.modelTimeoutMs, async (signal) => {
      const output = await model.interpret(request, vocabulary, signal);
      if (model.mode === 'live' && output?.modelId) metrics = { ...metrics, id: modelId(output.modelId) };
      if (model.mode === 'live' && output?.usage) {
        const { inputTokens, outputTokens } = output.usage;
        if (Number.isSafeInteger(inputTokens) && inputTokens >= 0 && Number.isSafeInteger(outputTokens) && outputTokens >= 0) {
          const cost = output.estimatedCostUsd;
          metrics = { ...metrics, usage: { inputTokens, outputTokens }, estimatedCostUsd: cost !== null && Number.isFinite(cost) && cost >= 0 ? cost : null };
          if (inputTokens > waltLimits.inputTokensPerRun || outputTokens > waltLimits.outputTokensPerRun) throw new WaltFailure('step-limit');
        }
      }
      const checked = parseWaltIntent(output?.intent, vocabulary);
      if (!checked) throw new WaltFailure('invalid-output');
      return checked;
    }, () => null);
    intent = interpreted;
    if (intent.kind === 'ambiguous') return result('abstained', 'ambiguous-request');
    if (intent.kind === 'unsupported') return result('abstained', 'unsupported-request');

    // Keep the validated model interpretation visible to the evaluator, including rejected proposals.
    if (model.mode === 'live') {
      const baseline = await within(deadline - performance.now(), (signal) => mockWaltModel.interpret(request, vocabulary, signal));
      const recognized = parseWaltIntent(baseline.intent, vocabulary);
      if (recognized?.kind === 'unsupported') return result('abstained', 'unsupported-request');
      if (recognized?.kind === 'collection' && !sameRecognizedIntent(recognized, interpreted)) {
        validation = { verdict: 'invalid', issues: ['recognized-intent-mismatch'], durationMs: null };
        return result('abstained', 'constraint-mismatch');
      }
    }

    const searchArgs = { query: 'independent catalog', versions: interpreted.versions, limit: 50 };
    const signals = model.mode === 'mock' ? options.preferenceSignals : undefined;
    const preferenceSummary: WaltTraceStep['arguments'] = signals ? {
      savedArtistCount: signals.artistIds.length,
      savedInstrumentCount: signals.instruments.length,
      comparisonWinnerCount: signals.comparisonWinners.length,
    } : {};
    const retrieved = await invoke('search_catalog', searchArgs, argsSummary(interpreted, searchArgs.limit),
      () => searchWaltCatalog(catalog, interpreted, searchArgs, signals), ({ matches }) => matches.length);
    if (!retrieved.matches.length) return result('abstained', 'no-matches');
    const candidates = retrieved.matches.flatMap(({ id }) => {
      const recording = catalog.get(id);
      return recording ? [recording] : [];
    });

    const rankArgs = waltRankRequest(interpreted, 50);
    let ranked: ReturnType<typeof rankWaltCatalog> = [];
    await invoke('rank_candidates', rankArgs, { ...argsSummary(interpreted, rankArgs.limit), ...preferenceSummary }, () => {
      const base = rankWaltCatalog(candidates, interpreted);
      ranked = signals ? rankWithSavedPreferences(base, interpreted, signals) : base;
      const matches = ranked.map(projectRanked);
      if (!matches.every((match) => hasTrustedEvidence(match, catalog))) throw new WaltFailure('invalid-output');
      return { matches };
    }, ({ matches }) => matches.length);
    const buildArgs = { name: 'Walt collection', request: waltRankRequest(interpreted, interpreted.limit) };
    let selected: ReturnType<typeof rankWaltCatalog> = [];
    const proposed = await invoke('build_collection', buildArgs,
      { ...argsSummary(interpreted, buildArgs.request.limit), recordingCount: ranked.length }, () => {
        const collection = constructWaltCollection(ranked, interpreted);
        selected = collection.items;
        return {
          draftId: runId, revision: 1, items: collection.items.map(projectRanked),
          durationMs: collection.durationMs, excludedUnknownDuration: collection.excludedUnknownDuration,
        };
      }, ({ items }) => items.length);

    const validationArgs = {
      recordingIds: proposed.items.map(({ recordingId }) => recordingId),
      versions: interpreted.versions,
      durationLimitMs: interpreted.durationLimitMs,
    };
    validation = await invoke('validate_collection', validationArgs, {
      recordingCount: validationArgs.recordingIds.length, versions: interpreted.versions,
      durationLimitMs: interpreted.durationLimitMs,
    }, () => validateWaltCollection(validationArgs, catalog), ({ issues }) => issues.length || null);
    if (validation.verdict === 'invalid') return result('abstained', 'constraints-unsatisfied');
    if (proposed.durationMs !== validation.durationMs || selected.length > interpreted.limit
      || !selected.every(({ recording }) => matchesWaltIntent(recording, interpreted))) {
      validation = { verdict: 'invalid', issues: ['intent-constraint-violated'], durationMs: validation.durationMs };
      return result('failed', 'invalid-output');
    }
    return result('awaiting-approval', null, {
      draftId: proposed.draftId, revision: 1, items: selected, durationMs: proposed.durationMs,
    });
  } catch (error) {
    return result('failed', error instanceof WaltFailure ? error.reason : 'provider-unavailable');
  }
}
