import { Fragment } from 'react';
import type { WaltRun, WaltTraceStep } from '../walt/contracts.ts';

type InspectableRun = Pick<WaltRun, 'runId' | 'state' | 'intent' | 'model' | 'steps' | 'validation' | 'reason'>;
type ApprovalState = 'pending' | 'approved' | 'saved' | 'denied' | 'unavailable';
export type WaltApprovalEvent = Readonly<{
  phase: 'authorization' | 'local save';
  outcome: Exclude<ApprovalState, 'pending'> | 'already-saved';
  durationMs: number;
}>;

const stateLabels = {
  'awaiting-approval': 'Awaiting approval',
  abstained: 'Abstained',
  failed: 'Failed',
} as const;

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

function ToolStep({ step }: { step: WaltTraceStep }) {
  const args = Object.entries(step.arguments);
  return (
    <li>
      <details className="metadata">
        <summary>
          <code>{step.tool}</code> · {step.outcome} · {step.durationMs} ms
          {step.attempt > 1 && ` · retry ${step.attempt - 1}`}
        </summary>
        <dl>
          <dt>Tool call</dt><dd>{step.callIndex}</dd>
          <dt>Attempt</dt><dd>{step.attempt}</dd>
          <dt>Result count</dt><dd>{step.resultCount ?? 'Unavailable'}</dd>
          {args.map(([name, value]) => (
            <Fragment key={name}>
              <dt><code>{name}</code></dt>
              <dd>{Array.isArray(value) ? value.join(', ') || 'None' : value ?? 'None'}</dd>
            </Fragment>
          ))}
        </dl>
      </details>
    </li>
  );
}

export function WaltInspector({ run, executionMs, approval, approvalEvents = [] }: {
  run: InspectableRun;
  executionMs: number;
  approval: ApprovalState;
  approvalEvents?: readonly WaltApprovalEvent[];
}) {
  const { runId, state, model, validation, intent, steps, reason } = run;
  const retries = steps.filter(({ attempt }) => attempt > 1).length;
  const executionState = approval === 'saved' ? 'Completed' : approval === 'approved' ? 'Approved' : stateLabels[state];
  return (
    <section className="counter-board" aria-labelledby="walt-inspector-title" style={{ overflowWrap: 'anywhere' }}>
      <h2 id="walt-inspector-title">Execution inspector</h2>
      <p>{model.mode === 'mock' ? 'Mock run with a deterministic adapter.' : 'Live model run.'}</p>
      <div className="metadata">
        <dl>
          <dt>Run ID</dt><dd><code>{runId}</code></dd>
          <dt>State</dt><dd>{executionState}</dd>
          <dt>Server execution</dt><dd>{executionMs} ms</dd>
          <dt>Tool retries</dt><dd>{retries}</dd>
          <dt>Model</dt><dd><code>{model.id}</code></dd>
          <dt>Input tokens</dt><dd>{model.usage?.inputTokens ?? 'Unavailable'}</dd>
          <dt>Output tokens</dt><dd>{model.usage?.outputTokens ?? 'Unavailable'}</dd>
          <dt>Estimated cost</dt><dd>{model.estimatedCostUsd === null ? 'Unavailable' : `$${model.estimatedCostUsd.toFixed(6)} USD`}</dd>
          <dt>Validation</dt>
          <dd>
            {validation ? validation.verdict === 'valid' ? 'Passed' : 'Failed' : 'Unavailable'}
            {validation?.issues.length ? ` · ${validation.issues.join(', ')}` : ''}
          </dd>
          <dt>Validated duration</dt><dd>{validation?.durationMs == null ? 'Unavailable' : `${validation.durationMs} ms`}</dd>
          <dt>Approval</dt><dd>{approvalLabels[approval]}</dd>
          {reason && <><dt>Outcome</dt><dd>{reason}</dd></>}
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
        <summary>Validated structured intent</summary>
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
      <details className="metadata" open>
        <summary>Tool execution</summary>
        {steps.length ? (
          <ol className="suggestions">
            {steps.map((step) => <ToolStep key={`${step.callIndex}-${step.attempt}`} step={step} />)}
          </ol>
        ) : <p>No tool calls recorded.</p>}
      </details>
    </section>
  );
}
