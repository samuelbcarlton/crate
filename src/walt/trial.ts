import { mkdir, open, type FileHandle } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { waltLimits } from '../intelligence/agent-tools.ts';
import type { CatalogRecording } from '../intelligence/contracts.ts';
import { maxWaltRequestLength, type WaltRun } from './contracts.ts';
import { runWalt } from './engine.ts';
import { createOpenAIWaltModel, openAIWaltModelId, type OpenAITrialOutcome } from './openai.ts';

export const liveTrialActivation = 'I_APPROVE_CRATE_LIVE_EVALUATION';
export const liveTrialLedgerPath = join(homedir(), '.crate-state', 'milestone-3b-live-trial.ndjson');

// Use integer microdollars. Include uncached input, the 12-hour cache-write charge, output and regional uplift.
export const liveTrialLimits = {
  requests: 30,
  budgetMicros: 2_000_000,
  inputTokensPerRequest: waltLimits.inputTokensPerRun,
  outputTokensPerRequest: waltLimits.outputTokensPerRun,
  reservationMicros: Math.ceil((waltLimits.inputTokensPerRun * 275 + waltLimits.outputTokensPerRun * 550) / 100),
  modelTimeoutMs: 4_000,
  trialTimeoutMs: 180_000,
} as const;

type TrialCase = Readonly<{ id: string; request: string }>;
type TrialOutcome = OpenAITrialOutcome | 'not-sent';
type TrialResult = Readonly<{ id: string; run: WaltRun; outcome: TrialOutcome }>;
type TrialStopReason = 'complete' | 'attempt-budget' | 'time-budget' | 'uncertain-usage' | 'provider-stopped' | 'not-sent';

export type LiveTrialReport = Readonly<{
  model: typeof openAIWaltModelId;
  results: readonly TrialResult[];
  stopReason: TrialStopReason;
  accounting: {
    plannedCases: number;
    countAttempts: number;
    generationAttempts: number;
    meteredGenerations: number;
    reservedMicros: number;
    estimatedCostMicros: number | null;
    budgetMicros: number;
    measuredInputTokens: number | null;
    measuredOutputTokens: number | null;
  };
}>;

export type LiveTrialOptions = Readonly<{
  cases: readonly TrialCase[];
  catalog: readonly CatalogRecording[];
  ledgerPath?: string;
  activation: string | undefined;
  apiKey: string | undefined;
  fetcher?: typeof fetch;
}>;

const shouldStopProvider = new Set<TrialOutcome>(['authentication', 'rate-limited', 'provider-error', 'timeout']);
const meteredOutcomes = new Set<TrialOutcome>(['completed', 'refusal', 'incomplete', 'invalid-response']);

function validatedCases(cases: readonly TrialCase[]): TrialCase[] {
  if (!Array.isArray(cases) || !cases.length || cases.length > liveTrialLimits.requests) throw new Error('Trial must have 1–30 authored cases.');
  const ids = new Set<string>();
  const prompts = new Set<string>();
  return cases.map((entry) => {
    const id = entry?.id;
    const request = entry?.request;
    if (typeof id !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(id)
      || typeof request !== 'string' || request.length > maxWaltRequestLength || !request.trim()
      || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(request)) {
      throw new Error('Invalid authored case.');
    }
    const normalized = request.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
    if (ids.has(id) || prompts.has(normalized)) throw new Error('Duplicate trial case.');
    ids.add(id);
    prompts.add(normalized);
    return { id, request };
  });
}

async function claimLedger(path: string): Promise<FileHandle> {
  try {
    await mkdir(dirname(path), { mode: 0o700, recursive: true });
    return await open(path, 'ax', 0o600);
  } catch {
    throw new Error('Trial ledger could not be claimed. Preserve existing records and reconcile provider usage before further approval.');
  }
}

async function record(ledger: FileHandle, event: object) {
  try {
    await ledger.writeFile(JSON.stringify(event) + '\n');
    await ledger.sync();
  } catch {
    throw new Error('Trial ledger could not be written.');
  }
}

/** A single operator invocation owns the trial, including all attempts with unknown usage. */
export async function runLiveTrial(options: LiveTrialOptions): Promise<LiveTrialReport> {
  if (options.activation !== liveTrialActivation) throw new Error('Explicit live trial approval is required.');
  const key = options.apiKey;
  if (!key || !/^[!-~]{1,512}$/.test(key)) throw new Error('A restricted server API key is required.');

  const cases = validatedCases(options.cases);
  const catalog = structuredClone(options.catalog);
  if (!catalog.length || catalog.length > 100) throw new Error('Trial requires 1–100 local reference recordings.');
  const path = resolve(options.ledgerPath ?? liveTrialLedgerPath);
  if (!options.fetcher && path !== liveTrialLedgerPath) throw new Error('Live traffic requires the canonical trial ledger.');
  const ledger = await claimLedger(path);
  const results: TrialResult[] = [];
  let stopReason: TrialStopReason = 'complete';
  let countAttempts = 0;
  let generationAttempts = 0;
  let meteredGenerations = 0;
  let reservedMicros = 0;
  let estimatedCostMicros = 0;
  let measuredInputTokens = 0;
  let measuredOutputTokens = 0;
  const deadline = performance.now() + liveTrialLimits.trialTimeoutMs;

  try {
    await record(ledger, { type: 'start', model: openAIWaltModelId, cases: cases.map(({ id }) => id), limits: liveTrialLimits });
    for (const { id, request } of cases) {
      const timeRemaining = Math.floor(deadline - performance.now());
      if (timeRemaining < 1) {
        stopReason = 'time-budget';
        break;
      }
      if (countAttempts >= liveTrialLimits.requests || generationAttempts >= liveTrialLimits.requests
        || reservedMicros + liveTrialLimits.reservationMicros > liveTrialLimits.budgetMicros) {
        stopReason = 'attempt-budget';
        break;
      }

      const status: { outcome: TrialOutcome; generation: boolean; ledgerFailure: boolean } = {
        outcome: 'not-sent', generation: false, ledgerFailure: false,
      };
      const model = createOpenAIWaltModel(key, options.fetcher, {
        async beforeCount() {
          countAttempts++;
          reservedMicros += liveTrialLimits.reservationMicros;
          try {
            await record(ledger, { type: 'count-reserved', id, reservedMicros, countAttempts });
          } catch (error) {
            status.ledgerFailure = true;
            throw error;
          }
        },
        async beforeGenerate(inputTokens) {
          generationAttempts++;
          status.generation = true;
          try {
            await record(ledger, { type: 'generation-reserved', id, inputTokens, generationAttempts });
          } catch (error) {
            status.ledgerFailure = true;
            throw error;
          }
        },
        onOutcome(outcome) {
          status.outcome = outcome;
        },
      });
      const run = await runWalt(request, {
        catalog, model,
        limits: { modelTimeoutMs: Math.min(timeRemaining, liveTrialLimits.modelTimeoutMs), runTimeoutMs: timeRemaining },
      });
      if (status.ledgerFailure) throw new Error('Trial ledger could not be written.');
      const outcome: TrialOutcome = run.reason === 'timeout' && !meteredOutcomes.has(status.outcome) ? 'timeout' : status.outcome;
      const hasUsage = status.generation && meteredOutcomes.has(outcome)
        && run.model.usage !== null && run.model.estimatedCostUsd !== null;
      if (hasUsage && run.model.usage && run.model.estimatedCostUsd !== null) {
        meteredGenerations++;
        estimatedCostMicros += Math.round(run.model.estimatedCostUsd * 1e6);
        measuredInputTokens += run.model.usage.inputTokens;
        measuredOutputTokens += run.model.usage.outputTokens;
      }

      results.push({ id, outcome, run });
      await record(ledger, {
        type: 'result', id, state: run.state, reason: run.reason, outcome,
        usage: run.model.usage, estimatedCostUsd: run.model.estimatedCostUsd,
      });
      if (status.generation && !hasUsage) stopReason = 'uncertain-usage';
      else if (shouldStopProvider.has(outcome) || outcome === 'input-budget' || outcome === 'invalid-response' && !status.generation) {
        stopReason = 'provider-stopped';
      } else if (outcome === 'not-sent') stopReason = 'not-sent';
      if (stopReason !== 'complete') break;
    }

    const accounting = {
      plannedCases: cases.length, countAttempts, generationAttempts, meteredGenerations, reservedMicros,
      budgetMicros: liveTrialLimits.budgetMicros,
      estimatedCostMicros: meteredGenerations ? estimatedCostMicros : null,
      measuredInputTokens: meteredGenerations ? measuredInputTokens : null,
      measuredOutputTokens: meteredGenerations ? measuredOutputTokens : null,
    };
    await record(ledger, { type: 'finished', model: openAIWaltModelId, stopReason, accounting });
    return { model: openAIWaltModelId, results, stopReason, accounting };
  } finally {
    await ledger.close();
  }
}
