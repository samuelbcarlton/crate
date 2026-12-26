import { Fragment, type Ref } from 'react';
import type { WaltRun, WaltTraceStep } from '../walt/contracts.ts';
import styles from './walt-inspector.module.css';

type InspectableRun = Pick<WaltRun, 'runId' | 'state' | 'intent' | 'model' | 'steps' | 'validation' | 'reason'
  | 'diagnostic' | 'clarification'>;
type Diagnostic = NonNullable<InspectableRun['diagnostic']>;
type ApprovalState = 'pending' | 'approved' | 'saved' | 'denied' | 'unavailable';
export type WaltApprovalEvent = Readonly<{
  phase: 'authorization' | 'local save';
  outcome: Exclude<ApprovalState, 'pending'> | 'already-saved';
  durationMs: number;
}>;

const stateLabels = {
  'awaiting-approval': 'Awaiting approval',
  'needs-clarification': 'Awaiting clarification',
  abstained: 'Abstained',
  failed: 'Failed',
} satisfies Record<InspectableRun['state'], string>;

const diagnosticStages = {
  interpretation: 'Interpretation',
  validation: 'Intent validation',
  catalog: 'Catalog and evidence',
  execution: 'Tool execution',
} satisfies Record<Diagnostic['stage'], string>;

const diagnosticLabels = {
  'model-ambiguous': 'The adapter marked the intent ambiguous.',
  'model-unsupported': 'The adapter marked the request unsupported.',
  'entity-unresolved': 'A catalog entity could not be resolved uniquely.',
  'schema-rejected': 'The candidate did not conform to the intent contract.',
  'host-policy-rejected': 'The host blocked the interpretation under request and tool policy.',
  'contradictory-constraints': 'The requested constraints conflict.',
  'clarification-required': 'The duration cap needs a scope before execution.',
  'evidence-insufficient': 'Available catalog evidence could not support a collection within the constraints.',
  'execution-failed': 'A deterministic ranking or execution step did not complete successfully.',
  'provider-failure': 'The provider call failed.',
  timeout: 'Execution exceeded its time limit.',
} satisfies Record<Diagnostic['code'], string>;

const toolOutcomes = {
  ok: 'Completed',
  'invalid-arguments': 'Invalid arguments',
  'invalid-output': 'Invalid result',
  'no-results': 'No results',
  'authentication-required': 'Authentication required',
  'approval-required': 'Approval required',
  unavailable: 'Unavailable',
  timeout: 'Timed out',
  budget: 'Limit reached',
} satisfies Record<WaltTraceStep['outcome'], string>;

const argumentLabels = {
  requestLength: 'Request length',
  limit: 'Result limit',
  versions: 'Versions',
  artistCount: 'Artist preferences',
  instrumentCount: 'Instrument preferences',
  savedArtistCount: 'Saved artist preferences',
  savedInstrumentCount: 'Saved instrument preferences',
  comparisonWinnerCount: 'Preferred recordings from comparisons',
  tempoMin: 'Minimum estimated BPM',
  tempoMax: 'Maximum estimated BPM',
  durationLimitMs: 'Collection duration cap (ms)',
  trackDurationMinMs: 'Minimum track duration (ms)',
  trackDurationMaxMs: 'Maximum track duration (ms)',
  excludedArtistCount: 'Excluded artists',
  excludedRecordingCount: 'Excluded recordings',
  excludedInstrumentCount: 'Excluded instruments',
  recordingCount: 'Recording count',
};

const approvedVersions: readonly string[] = ['studio', 'live', 'remaster', 'other'];

const approvalLabels = {
  pending: 'Awaiting your review',
  approved: 'Approved',
  saved: 'Saved in this browser',
  denied: 'Approval denied',
  unavailable: 'Unavailable',
  'already-saved': 'This proposal was already saved',
} satisfies Record<ApprovalState | WaltApprovalEvent['outcome'], string>;

function range(unit: string, constraint: { min: number; max: number } | null) {
  return constraint ? `${constraint.min}–${constraint.max} ${unit}` : 'Any';
}

function durationLabel(ms: number) {
  const seconds = Math.floor(ms / 1000);
  if (seconds === 0) return ms === 0 ? '0 sec' : 'Under 1 sec';
  const remainder = seconds % 60;
  const minutes = Math.floor(seconds / 60);
  return minutes ? `${minutes} min ${String(remainder).padStart(2, '0')} sec` : `${remainder} sec`;
}

function ToolStep({ step }: { step: WaltTraceStep }) {
  const args = Object.entries(argumentLabels).flatMap(([name, label]) => {
    if (!Object.hasOwn(step.arguments, name)) return [];
    const value = step.arguments[name];
    if (value === null) return [{ name, label, detail: 'None' }];
    if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
      return [{ name, label, detail: String(value) }];
    }
    if (name === 'versions' && Array.isArray(value) && value.length <= approvedVersions.length
        && value.every((entry) => approvedVersions.includes(entry))) {
      return [{ name, label, detail: value.join(', ') || 'Any' }];
    }
    return [];
  });
  return (
    <li>
      <details className="metadata">
        <summary>
          <span className={styles.stepSummary}>
            <code>{step.tool}</code>
            <span className={styles.stepStatus}>{toolOutcomes[step.outcome]} · {step.durationMs} ms
              {step.attempt > 1 && ` · retry ${step.attempt - 1}`}
            </span>
          </span>
        </summary>
        <dl>
          <dt>Tool call</dt><dd>{step.callIndex}</dd>
          <dt>Attempt</dt><dd>{step.attempt}</dd>
          <dt>Result count</dt><dd>{step.resultCount ?? 'Unavailable'}</dd>
          {args.map(({ name, label, detail }) => (
            <Fragment key={name}>
              <dt>{label}</dt>
              <dd>{detail}</dd>
            </Fragment>
          ))}
        </dl>
      </details>
    </li>
  );
}

export function WaltInspector({ run, executionMs, approval, approvalEvents = [], headingRef, onReturn }: {
  run: InspectableRun;
  executionMs: number;
  approval: ApprovalState;
  approvalEvents?: readonly WaltApprovalEvent[];
  headingRef: Ref<HTMLHeadingElement>;
  onReturn: () => void;
}) {
  const { runId, state, model, validation, intent, steps, reason, diagnostic, clarification } = run;
  const retries = steps.filter(({ attempt }) => attempt > 1).length;
  const executionState = approval === 'saved' ? 'Completed' : approval === 'approved' ? 'Approved' : stateLabels[state];
  return (
    <section className={`counter-board ${styles.inspector}`} aria-labelledby="walt-inspector-title">
      <h2 id="walt-inspector-title" tabIndex={-1} ref={headingRef}>Execution inspector</h2>
      <p>{model.mode === 'mock' ? 'Browser run with a deterministic adapter.' : 'Live model run.'}</p>
      <div className="metadata">
        <dl>
          <dt>Run ID</dt><dd><code>{runId}</code></dd>
          <dt>Execution state</dt><dd>{executionState}</dd>
          <dt>Browser execution</dt><dd>{executionMs} ms</dd>
          <dt>Tool retries</dt><dd>{retries}</dd>
          <dt>Adapter</dt><dd><code>{model.id}</code></dd>
          {model.mode === 'live' && <>
            <dt>Input tokens</dt><dd>{model.usage?.inputTokens ?? 'Unavailable'}</dd>
            <dt>Output tokens</dt><dd>{model.usage?.outputTokens ?? 'Unavailable'}</dd>
            <dt>Estimated cost</dt><dd>{model.estimatedCostUsd === null ? 'Unavailable' : `$${model.estimatedCostUsd.toFixed(6)} USD`}</dd>
          </>}
          <dt>Validation</dt>
          <dd>
            {validation ? validation.verdict === 'valid' ? 'Passed' : 'Failed' : 'Not run'}
            {validation?.issues.length ? ` · ${validation.issues.join(', ')}` : ''}
          </dd>
          <dt>Validated duration</dt>
          <dd>
            {validation?.durationMs == null ? 'Unavailable' : (
              <time dateTime={`PT${validation.durationMs / 1000}S`}>
                {durationLabel(validation.durationMs)} ({validation.durationMs} ms)
              </time>
            )}
          </dd>
          <dt>Approval state</dt><dd>{state === 'awaiting-approval' ? approvalLabels[approval] : 'Not requested'}</dd>
          {diagnostic ? (
            <>
              <dt>Stopped at</dt><dd>{diagnosticStages[diagnostic.stage]}</dd>
              <dt>Reason code</dt><dd><code>{diagnostic.code}</code> · {diagnosticLabels[diagnostic.code]}</dd>
            </>
          ) : reason && <><dt>Outcome</dt><dd>{reason}</dd></>}
          {clarification && <><dt>Pending duration cap</dt><dd>{durationLabel(clarification.limitMs)} ({clarification.limitMs} ms)</dd></>}
        </dl>
      </div>
      {approvalEvents.length > 0 && (
        <ol aria-label="Approval events" className="suggestions">
          {approvalEvents.map(({ phase, outcome, durationMs }, index) => (
            <li key={`${phase}-${index}`}>{phase} · {approvalLabels[outcome]} · {durationMs} ms</li>
          ))}
        </ol>
      )}
      <details className="metadata">
        <summary>{clarification ? 'Resolved constraints' : 'Structured intent'}</summary>
        {intent ? (
          <dl>
            <dt>Intent</dt><dd>{intent.kind}</dd>
            <dt>Preferred artist IDs</dt><dd>{intent.artistIds.join(', ') || 'Any'}</dd>
            <dt>Preferred instruments</dt><dd>{intent.instruments.join(', ') || 'Any'}</dd>
            <dt>Versions</dt><dd>{intent.versions.join(', ') || 'Any'}</dd>
            <dt>Estimated tempo</dt><dd>{range('BPM', intent.tempo)}</dd>
            <dt>Track duration</dt><dd>{range('ms', intent.trackDurationMs)}</dd>
            <dt>Collection cap</dt><dd>{intent.durationLimitMs === null ? 'None' : `${intent.durationLimitMs} ms`}</dd>
            <dt>Excluded artist IDs</dt><dd>{intent.excludedArtistIds.join(', ') || 'None'}</dd>
            <dt>Excluded recording IDs</dt><dd>{intent.excludedRecordingIds.join(', ') || 'None'}</dd>
            <dt>Excluded instruments</dt><dd>{intent.excludedInstruments.join(', ') || 'None'}</dd>
            <dt>Track limit</dt><dd>{intent.limit}</dd>
          </dl>
        ) : <p>Unavailable</p>}
      </details>
      <section className={styles.trace} aria-labelledby="walt-trace-title">
        <h3 id="walt-trace-title">Tool execution</h3>
        {steps.length ? (
          <ol className={styles.timeline}>
            {steps.map((step) => <ToolStep key={`${step.callIndex}-${step.attempt}`} step={step} />)}
          </ol>
        ) : <p>No tool calls recorded.</p>}
      </section>
      <div className="comparison-actions">
        <button type="button" className="button button-outline" onClick={onReturn}>Back to collection review</button>
      </div>
    </section>
  );
}
