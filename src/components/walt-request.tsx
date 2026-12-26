'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import type { WaltDraft } from '../walt/approval';
import { listWaltDrafts, persistWaltDraft } from '../walt/browser-drafts';
import { maxWaltRequestLength, type WaltReason, type WaltRun } from '../walt/contracts';
import { referenceCatalog, referenceIdentityEvidence } from '../walt/reference';
import { WaltInspector, type WaltApprovalEvent } from './walt-inspector';

type RunResponse = { run: WaltRun; token: string | null; executionMs: number };

const example = 'Build a live B.B. King collection under 12 minutes total';
const outcomeMessage: Record<WaltReason, string> = {
  'invalid-request': 'Enter a short collection request.',
  'ambiguous-request': 'Walt could not resolve part of the request. Use an exact artist or instrument name and label durations “per track” or “total”.',
  'unsupported-request': 'Try a collection request using these artists or instruments, a tempo range or a duration.',
  'no-matches': 'The reference catalog has no recordings with evidence for these constraints.',
  'constraints-unsatisfied': 'No collection fits the requested limits.',
  'constraint-mismatch': 'The interpretation did not preserve the recognized request constraints.',
  'invalid-arguments': 'A catalog step received invalid input.',
  'invalid-output': 'A catalog step returned an invalid result.',
  'provider-unavailable': 'A catalog step was unavailable.',
  timeout: 'The run ran out of time.',
  'step-limit': 'The run reached its execution limit.',
};
const catalog = new Map(referenceCatalog.map((recording) => [recording.id, recording]));

function duration(value: number | null) {
  if (value === null) return 'Unknown';
  const seconds = Math.floor(value / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function savedInBrowser() {
  try {
    return typeof window === 'undefined' ? [] : listWaltDrafts(window.localStorage);
  } catch {
    return [];
  }
}

async function submitToWalt(body: unknown) {
  return fetch('/api/walt', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12000),
  });
}

export function WaltRequest() {
  const [request, setRequest] = useState('');
  const [current, setCurrent] = useState<RunResponse | null>(null);
  const [busy, setBusy] = useState<'run' | 'save' | null>(null);
  const [message, setMessage] = useState('');
  const [approvalEvents, setApprovalEvents] = useState<WaltApprovalEvent[]>([]);
  const [saved, setSaved] = useState<WaltDraft[]>([]);
  const [view, setView] = useState<'collection' | 'inspector' | 'saved'>('collection');

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !request.trim()) return;
    setBusy('run');
    setMessage('Walt is checking the reference catalog.');
    setCurrent(null);
    setApprovalEvents([]);
    setView('collection');
    try {
      const result = await submitToWalt({ action: 'run', request });
      if (!result.ok) throw new Error('Run request failed.');
      const data: RunResponse = await result.json();
      setCurrent(data);
      setMessage(data.run.state === 'awaiting-approval' ? 'Collection ready for review.' :
        data.run.state === 'abstained' ? 'Walt needs a clearer request or more catalog evidence.' :
          'The run could not finish. Try again or open the inspector.');
    } catch {
      setMessage('Walt could not complete the request. Try again.');
    } finally {
      setBusy(null);
    }
  }

  async function approve() {
    const proposal = current?.run.proposal;
    if (busy || !proposal || !current?.token) return;
    setBusy('save');
    setMessage('Checking your approval.');
    let authorized = false;
    const started = performance.now();
    let stageStarted = started;
    const recordEvent = (phase: WaltApprovalEvent['phase'], outcome: WaltApprovalEvent['outcome']) => {
      const durationMs = Math.round(performance.now() - stageStarted);
      setApprovalEvents((events) => [...events.slice(-15), { phase, outcome, durationMs }]);
    };
    try {
      const result = await submitToWalt({
        action: 'approve', token: current.token, confirm: true, draftId: proposal.draftId, revision: proposal.revision,
        recordingIds: proposal.items.map(({ recording }) => recording.id),
      });
      if (!result.ok) {
        recordEvent('authorization', result.status === 503 ? 'unavailable' : 'denied');
        setMessage(result.status === 409 ? 'This approval expired. Run the request again.' : 'Approval could not be verified. Run the request again.');
        return;
      }
      const { receipt }: { receipt: WaltDraft } = await result.json();
      authorized = true;
      recordEvent('authorization', 'approved');
      stageStarted = performance.now();
      const outcome = persistWaltDraft(window.localStorage, receipt);
      recordEvent('local save', outcome);
      setSaved(savedInBrowser());
      setMessage(outcome === 'saved' ? 'Approved collection saved in this browser.' : 'This approved collection is already saved.');
    } catch {
      recordEvent(authorized ? 'local save' : 'authorization', 'unavailable');
      setMessage(authorized ? 'Approved, but this browser could not save the collection. Try again.' :
        'Approval could not be checked. Try again.');
    } finally {
      setBusy(null);
    }
  }

  const run = current?.run;
  const proposal = run?.proposal;
  const lastEvent = approvalEvents.at(-1);
  const last = lastEvent?.outcome;
  const approval = last === 'saved' || last === 'already-saved' ? 'saved' :
    lastEvent?.phase === 'local save' ? 'approved' :
    last === 'approved' || last === 'denied' || last === 'unavailable' ? last : current?.token ? 'pending' : 'unavailable';

  return (
    <section className="catalog-lab walt-request" aria-labelledby="walt-request-title">
      <div className="shelf-heading">
        <h2 id="walt-request-title">Build a collection with Walt</h2>
        <p>Mock execution with {referenceCatalog.length} adjudicated recordings. Ask for live takes, artist or instrument preferences, tempo or duration limits, and exclusions.</p>
      </div>
      <form className="walt-request-form" onSubmit={create}>
        <label className="field" htmlFor="walt-request"><span>Your request</span></label>
        <textarea id="walt-request" required maxLength={maxWaltRequestLength} rows={3} value={request}
          onChange={(event) => setRequest(event.target.value)} />
        <div className="comparison-actions">
          <button type="submit" className="button button-dark" disabled={busy !== null || !request.trim()}>
            Run request
          </button>
          <button type="button" className="button button-outline" disabled={busy !== null}
            onClick={() => setRequest(example)}>Use sample request</button>
        </div>
      </form>
      <p role="status">{message}</p>

      <div className="comparison-actions" role="group" aria-label="Walt workspace views">
        <button type="button" className="button button-outline" aria-pressed={view === 'collection'}
          onClick={() => setView('collection')}>Collection review</button>
        <button type="button" className="button button-outline" aria-pressed={view === 'inspector'}
          disabled={!run} onClick={() => setView('inspector')}>Execution inspector</button>
        <button type="button" className="button button-outline" aria-pressed={view === 'saved'}
          onClick={() => { setSaved(savedInBrowser()); setView('saved'); }}>Saved Walt collections</button>
      </div>

      {view === 'collection' && run && (
        <section className="walt-review" aria-labelledby="walt-review-title">
          <h3 id="walt-review-title">{proposal ? 'Proposed collection' : 'Request outcome'}</h3>
          {proposal ? <>
            <p>{proposal.items.length} recordings · {duration(proposal.durationMs)} total</p>
            <ol>
              {proposal.items.map(({ recording, reasons }) => (
                <li key={recording.id}>
                  <strong>{recording.title.value}</strong> · {recording.artist.value}
                  <p>{reasons.join(' · ')}</p>
                  <details className="metadata">
                    <summary>Evidence for {recording.title.value}</summary>
                    <dl>
                      <dt>Version</dt><dd>{recording.version?.value ?? 'Unknown'}</dd>
                      <dt>Recording duration</dt><dd>{duration(recording.durationMs?.value ?? null)}</dd>
                      <dt>Estimated BPM</dt><dd>{recording.bpm?.value ?? 'Unknown'}</dd>
                      <dt>Instrument credits</dt><dd>{recording.instruments?.value.join(', ') ?? 'Unknown'}</dd>
                      <dt>Identity</dt><dd>
                        <a href={`https://musicbrainz.org/recording/${recording.id}`}>MusicBrainz recording</a>
                        {referenceIdentityEvidence[recording.id]?.map((id, index) => (
                          <span key={id}> · <a href={`https://musicbrainz.org/release/${id}`}>Edition {index + 1}</a></span>
                        ))}
                      </dd>
                      {recording.bpm && <><dt>Tempo source</dt><dd><a href={`https://acousticbrainz.org/${recording.bpm.sourceId}`}>AcousticBrainz historical estimate</a></dd></>}
                    </dl>
                  </details>
                </li>
              ))}
            </ol>
            {current.token ? <button type="button" className="button button-dark"
              disabled={busy !== null || approval === 'saved'} onClick={approve}>Approve and save in this browser</button>
              : <p>Saving is unavailable on this deployment.</p>}
          </> : <p>{run.reason ? outcomeMessage[run.reason] : 'No validated collection is available.'}</p>}
        </section>
      )}
      {view === 'inspector' && run && <WaltInspector run={run} executionMs={current.executionMs} approval={approval} approvalEvents={approvalEvents} />}
      {view === 'saved' && <section className="walt-review" aria-labelledby="walt-saved-title">
        <h3 id="walt-saved-title">Saved Walt collections</h3>
        {saved.length === 0 ? <p>No approved Walt collections in this browser.</p> :
          <ul>{saved.map((draft, index) => <li key={draft.draftId}><details>
            <summary>Collection {index + 1} · {draft.recordingIds.length} recordings</summary>
            <ol>{draft.recordingIds.map((id) => <li key={id}>{catalog.get(id)?.title.value ?? 'Recording unavailable'}</li>)}</ol>
          </details></li>)}</ul>}
      </section>}
    </section>
  );
}
