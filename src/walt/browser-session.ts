import { libraryCatalog } from '../library/catalog.ts';
import { parseWaltPreferenceSignals, type WaltPreferenceSignals } from '../library/preference-signals.ts';
import type { WaltDraft } from './approval.ts';
import type { WaltDurationScope, WaltRun } from './contracts.ts';
import { runWalt } from './engine.ts';

type RequestContext = Readonly<{ request: string; preferences?: WaltPreferenceSignals }>;
export type BrowserWaltRun = Readonly<{ run: WaltRun; executionMs: number }>;

type ActiveReview = Readonly<
  | { kind: 'clarification'; runId: string; context: RequestContext }
  | { kind: 'proposal'; runId: string; draft: WaltDraft }
>;

/** One in-memory local workflow. Approval is a step in the demo, not a server authorization boundary. */
export function createBrowserWaltSession() {
  let generation = 0;
  let active: ActiveReview | null = null;

  async function execute(input: RequestContext, durationScope?: WaltDurationScope): Promise<BrowserWaltRun> {
    const started = performance.now();
    const current = ++generation;
    active = null;

    const preferences = input.preferences === undefined
      ? undefined : parseWaltPreferenceSignals(input.preferences, libraryCatalog);
    if (preferences === null) throw new Error('Invalid saved preferences.');
    // Own a snapshot before interpretation yields. Follow-ups take only a scope answer.
    const context = { request: input.request.trim(), preferences: structuredClone(preferences) };
    const run = await runWalt(context.request, { catalog: libraryCatalog, preferenceSignals: context.preferences, durationScope });
    if (current !== generation) throw new Error('This request has been superseded.');

    if (run.state === 'needs-clarification' && run.clarification && durationScope === undefined) {
      active = { kind: 'clarification', runId: run.runId, context };
    } else if (run.state === 'awaiting-approval' && run.validation?.verdict === 'valid' && run.proposal) {
      const { draftId, revision, items } = run.proposal;
      active = { kind: 'proposal', runId: run.runId, draft: { draftId, revision, recordingIds: items.map(({ recording }) => recording.id) } };
    }

    // A rendered proposal may contain references to the fixed catalog. Keep those separate from the UI.
    return { run: structuredClone(run), executionMs: Math.round(performance.now() - started) };
  }

  return {
    run: (context: RequestContext) => execute(context),
    async clarify(runId: string, scope: WaltDurationScope): Promise<BrowserWaltRun> {
      if (active?.kind !== 'clarification' || active.runId !== runId || (scope !== 'recording' && scope !== 'collection')) {
        throw new Error('This follow-up is no longer available.');
      }
      return execute(active.context, scope);
    },
    approve(runId: string): WaltDraft {
      if (active?.kind !== 'proposal' || active.runId !== runId) throw new Error('This collection is no longer available for approval.');
      return structuredClone(active.draft);
    },
  };
}
