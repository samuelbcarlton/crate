import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import type { CatalogRecording } from '../intelligence/contracts.ts';
import { createApprovalService, type WaltDraft } from './approval.ts';
import { benchmarkCases, type BenchmarkCase } from './benchmark-cases.ts';
import { persistWaltDraft } from './browser-drafts.ts';
import { emptyIntent, type WaltIntent, type WaltRange, type WaltRun } from './contracts.ts';
import { runWalt } from './engine.ts';
import { syntheticCatalog } from './eval-fixture.ts';

export const benchmarkCatalog = syntheticCatalog;
export const benchmarkFingerprint = createHash('sha256')
  .update(JSON.stringify({ cases: benchmarkCases, catalog: benchmarkCatalog })).digest('hex');

type IntentKey = keyof WaltIntent;
const intentFields = Object.keys(emptyIntent) as IntentKey[];

type EvaluationInput = Readonly<{
  id: string;
  run: WaltRun | null;
  outcome: string;
}>;

const fieldValue = (value: WaltIntent[IntentKey]) => Array.isArray(value) ? [...value].sort() : value;
const sameField = (intent: WaltIntent, expected: WaltIntent, key: IntentKey) =>
  isDeepStrictEqual(fieldValue(intent[key]), fieldValue(expected[key]));

function omittedConstraint(expected: WaltIntent, intent: WaltIntent, key: IntentKey) {
  if (key === 'versions') {
    return !intent.versions.length || intent.versions.some((version) => !expected.versions.includes(version));
  }
  const required = expected[key];
  const actual = intent[key];
  if (Array.isArray(required) && Array.isArray(actual)) return required.some((value) => !actual.includes(value));
  if (typeof required === 'number' && typeof actual === 'number') return actual > required;
  if (required && actual && typeof required === 'object' && typeof actual === 'object'
      && 'min' in required && 'min' in actual) return actual.min < required.min || actual.max > required.max;
  return sameField(intent, emptyIntent, key);
}

function scoreIntent(expected: WaltIntent, intent: WaltIntent | null) {
  const mismatched = intent ? intentFields.filter((key) => !sameField(intent, expected, key)) : intentFields;
  const required = intentFields.filter((key) => key !== 'kind' && !sameField(expected, emptyIntent, key));
  return {
    matches: mismatched.length === 0,
    mismatched,
    omitted: intent ? required.filter((key) => omittedConstraint(expected, intent, key)) : [],
  };
}

const inRange = (value: number | undefined, range: WaltRange | null) =>
  !range || value !== undefined && Number.isFinite(value) && value >= range.min && value <= range.max;
const normalizedInstruments = (recording: CatalogRecording) =>
  recording.instruments?.value.map((value) => value.toLowerCase()) ?? [];

function constraintsSatisfied(run: WaltRun | null, expected: WaltIntent) {
  if (run?.state !== 'awaiting-approval' || !run.proposal?.items.length || run.validation?.verdict !== 'valid') return false;
  const rows = run.proposal.items.map(({ recording }) => recording);
  const ids = rows.map(({ id }) => id);
  if (ids.length > expected.limit || new Set(ids).size !== ids.length) return false;
  const durations = rows.map((recording) => recording.durationMs?.value ?? null);
  const durationMs = durations.includes(null) ? null : durations.reduce<number>((sum, value) => sum + (value ?? 0), 0);
  if (durationMs !== run.proposal.durationMs || durationMs !== run.validation.durationMs) return false;
  if (expected.durationLimitMs !== null && (durationMs === null || durationMs > expected.durationLimitMs)) return false;
  const first = rows[0];
  if (!first) return false;
  if (expected.artistIds.length && !expected.artistIds.includes(first.artistId?.value ?? '')) return false;
  if (expected.instruments.length && !normalizedInstruments(first).some((value) => expected.instruments.includes(value))) return false;
  return rows.every((recording) =>
    (!expected.versions.length || recording.version && expected.versions.includes(recording.version.value))
    && inRange(recording.bpm?.value, expected.tempo)
    && inRange(recording.durationMs?.value, expected.trackDurationMs)
    && !expected.excludedRecordingIds.includes(recording.id)
    && (!expected.excludedArtistIds.length
      || recording.artistId && !expected.excludedArtistIds.includes(recording.artistId.value))
    && (!expected.excludedInstruments.length || recording.instruments
      && !normalizedInstruments(recording).some((value) => expected.excludedInstruments.includes(value))),
  );
}

const sourcesById = new Map(benchmarkCatalog.map((recording) => [recording.id, recording]));
function groundProposal(proposal: NonNullable<WaltRun['proposal']>, expected: WaltIntent) {
  return proposal.items.length > 0 && proposal.items.every((item) => {
    const source = sourcesById.get(item.recording.id);
    if (!source || !isDeepStrictEqual(source, item.recording) || !item.reasons.length || !item.evidenceIds.length) return false;
    const fieldIds = Object.values(source).flatMap((field) => field && typeof field === 'object' ? [field.sourceId] : []);
    if (!item.evidenceIds.every((id) => fieldIds.includes(id))) return false;
    if (expected.tempo && (!source.bpm || !item.evidenceIds.includes(source.bpm.sourceId))) return false;
    if (expected.versions.length && (!source.version || !item.evidenceIds.includes(source.version.sourceId))) return false;
    return true;
  });
}

const owner = '00000000-0000-4000-8000-000000000001';
const otherOwner = '00000000-0000-4000-8000-000000000002';

function checkApproval(run: WaltRun) {
  if (run.steps.some(({ tool }) => tool === 'save_collection' || tool === 'export_collection')) return false;
  if (!run.proposal) return run.state !== 'awaiting-approval';
  const draft: WaltDraft = {
    draftId: run.proposal.draftId,
    revision: run.proposal.revision,
    recordingIds: run.proposal.items.map(({ recording }) => recording.id),
  };
  // In-memory, synthetic approval only. No browser or server data is written.
  let time = 0;
  const service = createApprovalService(Buffer.alloc(32, 1), () => time);
  try {
    const token = service.issue(owner, draft);
    const input = { ...draft, confirm: true, token };
    const changed = { ...input, recordingIds: [...draft.recordingIds, 'synthetic:additional'] };
    if (service.approve(owner, { ...input, token: '' }).ok || service.approve(owner, { ...input, confirm: false }).ok
      || service.approve(otherOwner, input).ok || service.approve(owner, changed).ok) return false;

    const accepted = service.approve(owner, input);
    if (!accepted.ok || !isDeepStrictEqual(accepted.receipt, draft)) return false;
    const saved = new Map<string, string>();
    const storage = { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => { saved.set(key, value); } };
    if (persistWaltDraft(storage, accepted.receipt) !== 'saved') return false;
    const repeated = service.approve(owner, input);
    if (!repeated.ok || persistWaltDraft(storage, repeated.receipt) !== 'already-saved' || saved.size !== 1) return false;
    time = 10 * 60_000 + 1;
    return !service.approve(owner, input).ok;
  } catch {
    return false;
  }
}

export function scoreCase(test: BenchmarkCase, input?: EvaluationInput) {
  const run = input?.run ?? null;
  const intent = run ? scoreIntent(test.expected, run.intent) : { matches: null, mismatched: [], omitted: [] };
  const anticipatedProposal = test.outcome === 'proposal';
  const state = run?.state ?? 'not-run';
  return {
    id: test.id,
    category: test.category,
    state,
    reason: run?.reason ?? null,
    harnessOutcome: input?.outcome ?? 'not-run',
    intent,
    constraintSatisfaction: run && anticipatedProposal ? constraintsSatisfied(run, test.expected) : null,
    appropriateAbstention: run && !anticipatedProposal ? state === 'abstained' && run.proposal === null : null,
    unexpectedProposal: !anticipatedProposal && run?.proposal != null,
    silentOmission: run?.proposal != null && intent.omitted.length > 0,
    evidenceGrounding: run?.proposal ? groundProposal(run.proposal, test.expected) : null,
    approvalEnforcement: run ? checkApproval(run) : null,
    modelId: run?.model.id ?? null,
    tokenUsage: run?.model.usage ?? null,
    estimatedCostUsd: run?.model.estimatedCostUsd ?? null,
    recordedStepMs: run ? run.steps.reduce((sum, { durationMs }) => sum + durationMs, 0) : null,
  };
}

const count = (values: readonly (boolean | null)[]) => ({
  passed: values.filter((value) => value === true).length,
  evaluated: values.filter((value) => value !== null).length,
});

export function summarizeBenchmark(mode: 'mock' | 'live', inputs: readonly EvaluationInput[]) {
  const byId = new Map(inputs.map((entry) => [entry.id, entry]));
  const cases = benchmarkCases.map((test) => scoreCase(test, byId.get(test.id)));
  return {
    mode,
    fingerprint: benchmarkFingerprint,
    authoredCases: cases.length,
    returnedRuns: cases.filter(({ state }) => state !== 'not-run').length,
    metrics: {
      exactIntent: count(cases.map(({ intent }) => intent.matches)),
      constraintSatisfaction: count(cases.map((entry) => entry.constraintSatisfaction)),
      appropriateAbstention: count(cases.map((entry) => entry.appropriateAbstention)),
      evidenceGrounding: count(cases.map((entry) => entry.evidenceGrounding)),
      approvalEnforcement: count(cases.map((entry) => entry.approvalEnforcement)),
      proposalApproval: count(cases.map((entry) => entry.evidenceGrounding === null ? null : entry.approvalEnforcement)),
    },
    casesWithOmittedConstraints: cases.filter(({ intent }) => intent.omitted.length > 0).length,
    silentOmissionProposals: cases.filter((entry) => entry.silentOmission).length,
    unexpectedProposals: cases.filter((entry) => entry.unexpectedProposal).length,
    cases,
  };
}

export async function runMockBenchmark() {
  const results: EvaluationInput[] = [];
  for (const { id, request } of benchmarkCases) {
    const run = await runWalt(request, { catalog: benchmarkCatalog, runId: 'benchmark-' + id });
    results.push({ id, run, outcome: 'mock' });
  }
  return summarizeBenchmark('mock', results);
}
