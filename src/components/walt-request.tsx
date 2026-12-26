'use client';

import { useEffect, useRef, useState } from 'react';
import type { FormEvent, MouseEvent } from 'react';
import type { WaltDraft } from '../walt/approval';
import { formatRecordingDuration, libraryArtistOptions, libraryCatalog, libraryInstrumentOptions, libraryRecording } from '../library/catalog';
import type { LibraryPreferences, LibraryWorkspaceProps } from '../library/contracts';
import { libraryPreferenceSignals, type WaltPreferenceSignals } from '../library/preference-signals';
import { normalizeTerm } from '../walt/intent';
import { ReferenceEvidence } from './reference-workspaces';
import { maxWaltRequestLength, type WaltDurationScope, type WaltReason, type WaltRun } from '../walt/contracts';
import { WaltInspector, type WaltApprovalEvent } from './walt-inspector';

type RunResponse = { run: WaltRun; token: string | null; continuation?: string; executionMs: number };
type RequestContext = { request: string; preferences?: WaltPreferenceSignals };
type PendingQuestion = RequestContext & { continuation?: string };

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
  'clarification-required': 'Tell Walt whether the time limit applies per track or to the collection total.',
  'execution-error': 'A collection step could not finish. Try again or open the inspector.',
};

function describeOutcome(run: WaltRun) {
  if (run.diagnostic?.code === 'entity-unresolved') {
    return 'Walt could not identify a requested artist, recording or instrument. Use a name from the reference catalog, and include the artist and release if recordings share a title.';
  }
  if (run.diagnostic?.code === 'contradictory-constraints') {
    return 'Some requested constraints conflict. Revise the request so they can all apply together.';
  }
  return run.reason ? outcomeMessage[run.reason] : 'No validated collection is available.';
}

async function submitToWalt(body: unknown) {
  return fetch('/api/walt', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12000),
  });
}

export function WaltRequest({ state, dispatch, commitApproval, onOpenCollection }: LibraryWorkspaceProps & {
  commitApproval: (receipt: WaltDraft) => Promise<'saved' | 'already-saved'>;
  onOpenCollection: (event: MouseEvent<HTMLAnchorElement>, id: string) => void;
}) {
  const [request, setRequest] = useState('');
  const [current, setCurrent] = useState<RunResponse | null>(null);
  const [question, setQuestion] = useState<PendingQuestion | null>(null);
  const [busy, setBusy] = useState<'run' | 'save' | null>(null);
  const [message, setMessage] = useState('');
  const [approvalEvents, setApprovalEvents] = useState<WaltApprovalEvent[]>([]);
  const [useSavedPreferences, setUseSavedPreferences] = useState(false);
  const [updatingPreferences, setUpdatingPreferences] = useState(false);
  const [preferenceMessage, setPreferenceMessage] = useState('');
  const saved = state.collections.filter(({ origin }) => origin === 'walt');
  const signals = libraryPreferenceSignals(state);
  const [view, setView] = useState<'collection' | 'inspector' | 'saved'>('collection');
  const reviewHeading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (view === 'collection' && current) reviewHeading.current?.focus();
  }, [current, view]);

  async function changePreferences(preferences: LibraryPreferences) {
    setUpdatingPreferences(true);
    try {
      await dispatch({ type: 'preferences', preferences });
      setPreferenceMessage('Preferences saved in this browser.');
    } catch {
      setPreferenceMessage('This browser could not save the preferences.');
    } finally {
      setUpdatingPreferences(false);
    }
  }

  function showResult(data: RunResponse) {
    setCurrent(data);
    const status = data.run.state;
    setMessage(status === 'awaiting-approval' ? 'Collection ready for review.' :
      status === 'needs-clarification' ? 'Walt has a follow-up question.' :
      status === 'abstained' ? 'Walt needs a clearer request or more catalog evidence.' :
        'The run could not finish. Try again or open the inspector.');
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !request.trim()) return;
    setBusy('run');
    setMessage('Walt is checking the reference catalog.');
    setCurrent(null);
    setQuestion(null);
    setApprovalEvents([]);
    setView('collection');
    const context: RequestContext = { request, ...(useSavedPreferences ? { preferences: signals } : {}) };
    setUseSavedPreferences(false);
    try {
      const result = await submitToWalt({ action: 'run', ...context });
      if (!result.ok) throw new Error('Run request failed.');
      const data: RunResponse = await result.json();
      showResult(data);
      if (data.run.state === 'needs-clarification') setQuestion({ ...context, continuation: data.continuation });
    } catch {
      setMessage('Walt could not complete the request. Try again.');
    } finally {
      setBusy(null);
    }
  }

  async function clarify(durationScope: WaltDurationScope) {
    if (busy || !question?.continuation) return;
    setBusy('run');
    setMessage('Walt is checking the clarified request.');
    setView('collection');
    try {
      const result = await submitToWalt({ action: 'clarify', ...question, durationScope });
      if (result.status === 403 || result.status === 409) {
        setQuestion({ ...question, continuation: undefined });
        setMessage('This follow-up is no longer available. Run the request again.');
        return;
      }
      if (!result.ok) throw new Error('Clarification request failed.');
      const data: RunResponse = await result.json();
      setQuestion(null);
      showResult(data);
    } catch {
      setMessage('Walt could not finish the follow-up. Try again.');
    } finally {
      setBusy(null);
    }
  }

  async function approve() {
    const proposal = current?.run.proposal;
    if (busy || current?.run.state !== 'awaiting-approval' || !proposal || !current.token) return;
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
      const expectedIds = proposal.items.map(({ recording }) => recording.id);
      if (receipt?.draftId !== proposal.draftId || receipt.revision !== proposal.revision
          || !Array.isArray(receipt.recordingIds) || receipt.recordingIds.length !== expectedIds.length
          || !receipt.recordingIds.every((id, index) => id === expectedIds[index])) {
        recordEvent('authorization', 'denied');
        setMessage('The approval receipt did not match the reviewed collection.');
        return;
      }
      authorized = true;
      recordEvent('authorization', 'approved');
      stageStarted = performance.now();
      const outcome = await commitApproval(receipt);
      recordEvent('local save', outcome);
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
  const clarification = run?.state === 'needs-clarification' ? run.clarification : null;
  const lastEvent = approvalEvents.at(-1);
  const last = lastEvent?.outcome;
  const approval = last === 'saved' || last === 'already-saved' ? 'saved' :
    lastEvent?.phase === 'local save' ? 'approved' :
    last === 'approved' || last === 'denied' || last === 'unavailable' ? last : current?.token ? 'pending' : 'unavailable';

  return (
    <section className="catalog-lab walt-request" aria-labelledby="walt-request-title">
      <div className="shelf-heading">
        <h2 id="walt-request-title">Build a collection with Walt</h2>
        <p>Mock execution with {libraryCatalog.length} adjudicated recordings. Ask for live takes, artist or instrument preferences, tempo or duration limits, and exclusions.</p>
      </div>
      <details className="metadata">
        <summary>Walt preferences</summary>
        <div className="walt-preference-controls">
          <label className="field"><span>Preferred artist</span>
            <select value={state.preferences.artistIds[0] ?? ''} disabled={updatingPreferences}
              onChange={(event) => void changePreferences({ ...state.preferences, artistIds: event.target.value ? [event.target.value] : [] })}>
              <option value="">No saved artist</option>
              {libraryArtistOptions.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <label className="field"><span>Preferred instrument</span>
            <select value={state.preferences.instruments[0] ?? ''} disabled={updatingPreferences}
              onChange={(event) => void changePreferences({ ...state.preferences, instruments: event.target.value ? [event.target.value] : [] })}>
              <option value="">No saved instrument</option>
              {libraryInstrumentOptions.map((name) => <option key={normalizeTerm(name)} value={normalizeTerm(name)}>{name}</option>)}
            </select>
          </label>
        </div>
        <label className="counter-control">
          <input type="checkbox" checked={state.preferences.useComparisons} disabled={updatingPreferences}
            onChange={(event) => void changePreferences({ ...state.preferences, useComparisons: event.target.checked })} />
          Include my comparison choices
        </label>
        <p>Saved preferences break ranking ties. Directional comparison choices favor recordings with more wins than losses. Ties and skips have no effect.</p>
        <p role="status">{preferenceMessage}</p>
      </details>
      <form className="walt-request-form" onSubmit={create}>
        <label className="field" htmlFor="walt-request"><span>Your request</span></label>
        <textarea id="walt-request" required maxLength={maxWaltRequestLength} rows={3} value={request}
          onChange={(event) => setRequest(event.target.value)} />
        <label className="counter-control">
          <input type="checkbox" checked={useSavedPreferences} onChange={(event) => setUseSavedPreferences(event.target.checked)} />
          Use saved preferences for this request
        </label>
        <div className="comparison-actions">
          <button type="submit" className="button button-dark" disabled={busy !== null || updatingPreferences || !request.trim()}>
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
          onClick={() => setView('saved')}>Saved Walt collections</button>
      </div>

      {view === 'collection' && run && (
        <section className="walt-review" aria-labelledby="walt-review-title">
          <h3 id="walt-review-title" ref={reviewHeading} tabIndex={-1} aria-describedby={clarification ? 'walt-scope-question' : undefined}>
            {proposal ? 'Proposed collection' : clarification ? 'Walt’s follow-up' : 'Request outcome'}
          </h3>
          {proposal ? <>
            <p>{proposal.items.length} recordings · {formatRecordingDuration(proposal.durationMs)} total</p>
            <ol>
              {proposal.items.map(({ recording, reasons }) => (
                <li key={recording.id}>
                  <strong>{recording.title.value}</strong> · <span>{recording.artist.value}</span>
                  <p>{reasons.join(' · ')}</p>
                  <ReferenceEvidence recording={recording} />
                </li>
              ))}
            </ol>
            {current.token ? <button type="button" className="button button-dark"
              disabled={busy !== null || approval === 'saved'} onClick={approve}>Approve and save in this browser</button>
              : <p>Saving is unavailable on this deployment.</p>}
            {approval === 'saved' && <p><a href="#checkout" onClick={(event) => onOpenCollection(event, proposal.draftId)}>Open in Checkout</a></p>}
          </> : clarification ? <>
            {question && <p><strong>Original request</strong> · {question.request}</p>}
            <p id="walt-scope-question">Does that time limit apply to each recording or the whole collection?</p>
            {question?.continuation ? <div className="comparison-actions" role="group" aria-label="Duration limit scope">
              <button type="button" className="button button-dark" disabled={busy !== null}
                onClick={() => void clarify('recording')}>Each recording</button>
              <button type="button" className="button button-outline" disabled={busy !== null}
                onClick={() => void clarify('collection')}>Whole collection</button>
            </div> : <p>Run the request again with “per track” or “total” to specify the duration.</p>}
          </> : <p>{describeOutcome(run)}</p>}
        </section>
      )}
      {view === 'inspector' && run && <WaltInspector run={run} executionMs={current.executionMs} approval={approval} approvalEvents={approvalEvents} />}
      {view === 'saved' && <section className="walt-review" aria-labelledby="walt-saved-title">
        <h3 id="walt-saved-title">Saved Walt collections</h3>
        {saved.length === 0 ? <p>No approved Walt collections in this browser.</p> :
          <ul>{saved.map((draft) => <li key={draft.id}><details>
            <summary>{draft.name} · {draft.recordingIds.length} recordings</summary>
            <ol>{draft.recordingIds.map((id) => <li key={id}>{libraryRecording(id)?.title.value ?? 'Recording unavailable'}</li>)}</ol>
            <a href="#checkout" onClick={(event) => onOpenCollection(event, draft.id)}>Open in Checkout</a>
          </details></li>)}</ul>}
      </section>}
    </section>
  );
}
