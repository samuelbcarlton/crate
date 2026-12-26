'use client';

import { useMemo, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { duplicateIds, exportDraft, recommend, recordings, simulateWalt, sourceRecordings } from '../domain';
import type {
  Comparison, Draft, Field, Recommendation, Recording, ShopAction, ShopState, WaltTopic,
} from '../domain/contracts';

type WorkspaceProps = {
  state: ShopState;
  dispatch: (action: ShopAction) => void;
  notify: (message: string) => void;
};

const byId = new Map(recordings.map((recording) => [recording.id, recording]));
const titleCounts = new Map<string, number>();
for (const { title } of recordings) titleCounts.set(title.value, (titleCounts.get(title.value) ?? 0) + 1);

function recordingLabel(recording: Recording) {
  const { title, version } = recording;
  return (titleCounts.get(title.value) ?? 0) > 1 ? `${title.value} (${version.value})` : title.value;
}
const waltTopics: readonly { id: WaltTopic; label: string }[] = [
  { id: 'deep-cuts', label: 'Deep cuts' },
  { id: 'live', label: 'Live recordings' },
  { id: 'connections', label: 'Musical connections' },
  { id: 'my-picks', label: 'My picks' },
];

function DraftSelect({ label, drafts, value, onChange }: Readonly<{
  label: string;
  drafts: ShopState['drafts'];
  value: string;
  onChange: (id: string) => void;
}>) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)} disabled={!drafts.length}>
        {!drafts.length && <option value="">Create a collection first</option>}
        {drafts.map((draft) => <option key={draft.id} value={draft.id}>{draft.name}</option>)}
      </select>
    </label>
  );
}

function EvidenceValue<T>({ field, format }: Readonly<{
  field: Field<T> | null;
  format: (value: T) => ReactNode;
}>) {
  if (field === null) return <span className="unknown">Unknown</span>;
  return <>{format(field.value)} <small>{field.evidence.source} · {field.evidence.note}</small></>;
}

function RecordingDetails({ recording }: { recording: Recording }) {
  return (
    <details className="metadata">
      <summary>Metadata and sources for {recordingLabel(recording)}</summary>
      <dl>
        <dt>Title</dt><dd><EvidenceValue field={recording.title} format={String} /></dd>
        <dt>Artist</dt><dd><EvidenceValue field={recording.artist} format={String} /></dd>
        <dt>Release</dt><dd><EvidenceValue field={recording.release} format={String} /></dd>
        <dt>Version</dt><dd><EvidenceValue field={recording.version} format={String} /></dd>
        <dt>Year</dt><dd><EvidenceValue field={recording.year} format={String} /></dd>
        <dt>BPM</dt><dd><EvidenceValue field={recording.bpm} format={String} /></dd>
        <dt>Key</dt><dd><EvidenceValue field={recording.key} format={String} /></dd>
        <dt>Instruments</dt><dd><EvidenceValue field={recording.instruments} format={(value) => value.join(', ')} /></dd>
        <dt>Labels</dt><dd><EvidenceValue field={recording.tags} format={(value) => value.join(', ')} /></dd>
      </dl>
    </details>
  );
}

function RecordingTitle({ recording }: { recording: Recording }) {
  return (
    <>
      <h3>{recording.title.value}</h3>
      <p>{recording.artist.value} <span aria-hidden="true">·</span> {recording.release.value}</p>
    </>
  );
}

function matchesSearch(recording: Recording, search: string) {
  const terms = search.toLowerCase().trim().split(/\s+/);
  const text = [recording.title.value, recording.artist.value, recording.release.value,
    recording.version.value, ...recording.tags.value].join(' ').toLowerCase();
  return terms.every((term) => text.includes(term));
}

export function Crates({ state, dispatch, notify, onCompare }: WorkspaceProps & { onCompare: (id: string) => void }) {
  const [query, setQuery] = useState('');
  const [draftId, setDraftId] = useState('');
  const [newName, setNewName] = useState('');
  const draft = state.drafts.find(({ id }) => id === draftId) ?? state.drafts[0];
  const shown = useMemo(() => recordings.filter((recording) => matchesSearch(recording, query)), [query]);

  function createCollection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = newName.trim();
    if (!name) return;
    const id = crypto.randomUUID();
    dispatch({ type: 'create', id, name });
    setDraftId(id);
    setNewName('');
    notify(`Created ${name}.`);
  }

  return (
    <>
      <div className="workspace-tools">
        <label className="field">
          <span>Search recordings</span>
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)}
            placeholder="Title, artist, live, or label" />
        </label>
        <DraftSelect label="Add to collection" drafts={state.drafts} value={draft?.id ?? ''} onChange={setDraftId} />
        <form onSubmit={createCollection} className="create-collection">
          <label className="field">
            <span>New collection name</span>
            <input type="text" value={newName} maxLength={60} required onChange={(event) => setNewName(event.target.value)}
              placeholder="e.g. Sunday morning" />
          </label>
          <button className="button button-dark" type="submit" disabled={!newName.trim()}>Create collection</button>
        </form>
      </div>
      <div className="results-heading">
        <p><strong>{shown.length}</strong> of {recordings.length} unique recordings</p>
        <p>{sourceRecordings.length} source entries · {duplicateIds.length} duplicate {duplicateIds.length === 1 ? 'ID' : 'IDs'} grouped</p>
      </div>
      {shown.length === 0 && <p className="empty-state">No recordings match that search.</p>}
      <ul className="record-list">
        {shown.map((recording) => {
          const title = recordingLabel(recording);
          const added = Boolean(draft?.recordingIds.includes(recording.id));
          return (
            <li key={recording.id} className="record-row">
              <div className="record-info">
                <span className={`version-label version-${recording.version.value}`}>{recording.version.value}</span>
                <RecordingTitle recording={recording} />
                <ul className="tags" aria-label="Catalog labels">{recording.tags.value.map((tag) => <li key={tag}>{tag}</li>)}</ul>
                <RecordingDetails recording={recording} />
              </div>
              <div className="record-actions">
                <button className="button button-dark" type="button" disabled={!draft || added}
                  aria-label={added ? `${title} already in ${draft?.name}` : `Add ${title} to ${draft?.name ?? 'collection'}`}
                  onClick={() => {
                    if (!draft) return;
                    dispatch({ type: 'add', draftId: draft.id, recordingId: recording.id });
                    notify(`Added ${title} to ${draft.name}.`);
                  }}>{added ? 'Added' : 'Add to collection'}</button>
                <button className="button button-outline" type="button" aria-label={`Compare ${title}`}
                  onClick={() => onCompare(recording.id)}>Compare</button>
              </div>
            </li>
          );
        })}
      </ul>
      <details className="source-order">
        <summary>View original source order</summary>
        <ol>
          {sourceRecordings.map((recording, index) => (
            <li key={`${recording.id}-${index}`}>{recording.title.value} <small>({recording.version.value})</small></li>
          ))}
        </ol>
      </details>
    </>
  );
}

function ComparisonSlot({ label, value, otherId, onChange }: {
  label: string;
  value: string;
  otherId: string;
  onChange: (id: string) => void;
}) {
  const recording = byId.get(value);
  return (
    <div className="comparison-slot">
      <label className="field">
        <span>{label}</span>
        <select value={value} onChange={(event) => onChange(event.target.value)}>
          <option value="">Choose a recording</option>
          {recordings.map((option) => (
            <option key={option.id} value={option.id} disabled={option.id === otherId}>
              {option.title.value} — {option.artist.value} ({option.version.value})
            </option>
          ))}
        </select>
      </label>
      {recording && (
        <div className="comparison-recording">
          <span className={`version-label version-${recording.version.value}`}>{recording.version.value}</span>
          <RecordingTitle recording={recording} />
          <p>{recording.instruments?.value.join(', ') ?? 'Instrumentation unknown'}</p>
          <RecordingDetails recording={recording} />
        </div>
      )}
    </div>
  );
}

function Suggestions({ suggestions }: { suggestions: readonly Recommendation[] }) {
  if (!suggestions.length) return <p className="empty-state">There’s no suggestion supported by the available catalog details.</p>;
  return (
    <ol className="suggestions">
      {suggestions.map(({ recording, reasons, evidenceIds }) => (
        <li key={recording.id}>
          <RecordingTitle recording={recording} />
          <ul>{reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
          {evidenceIds.length > 0 && (
            <details className="metadata"><summary>Catalog evidence</summary><p>{evidenceIds.join(', ')}</p></details>
          )}
          <RecordingDetails recording={recording} />
        </li>
      ))}
    </ol>
  );
}

export function ListeningBooth({ state, dispatch, notify, comparisonSeed }: WorkspaceProps & { comparisonSeed: string | null }) {
  const [leftId, setLeftId] = useState(comparisonSeed ?? recordings[0]?.id ?? '');
  const [rightId, setRightId] = useState(recordings.find(({ id }) => id !== leftId)?.id ?? '');
  const suggestions = useMemo(() => recommend(state).slice(0, 3), [state]);
  const validPair = leftId !== '' && rightId !== '' && leftId !== rightId;
  const [showActivity, setShowActivity] = useState(false);

  function choose(choice: Comparison['choice']) {
    if (!validPair) return;
    dispatch({ type: 'compare', comparison: { leftId, rightId, choice } });
    const picked = choice === 'left' ? byId.get(leftId) : choice === 'right' ? byId.get(rightId) : undefined;
    notify(picked ? `Saved preference for ${recordingLabel(picked)}.` : choice === 'tie' ? 'Saved as a tie.' : 'Marked comparison as skipped.');
    setShowActivity(true);
  }

  return (
    <>
      <div className="comparison-grid">
        <ComparisonSlot label="First recording" value={leftId} otherId={rightId} onChange={setLeftId} />
        <ComparisonSlot label="Second recording" value={rightId} otherId={leftId} onChange={setRightId} />
      </div>
      <div className="comparison-actions" role="group" aria-label="Record a preference">
        <button className="button button-dark" type="button" disabled={!validPair} onClick={() => choose('left')}>Prefer first</button>
        <button className="button button-dark" type="button" disabled={!validPair} onClick={() => choose('right')}>Prefer second</button>
        <button className="button button-outline" type="button" disabled={!validPair} onClick={() => choose('tie')}>Tie</button>
        <button className="button button-outline" type="button" disabled={!validPair} onClick={() => choose('skip')}>Skip</button>
        <p>{state.comparisons.length} saved {state.comparisons.length === 1 ? 'comparison' : 'comparisons'}</p>
      </div>
      {state.comparisons.length > 0 && (
        <details className="source-order" open={showActivity} onToggle={(event) => setShowActivity(event.currentTarget.open)}>
          <summary>Comparison history</summary>
          <ol>
            {state.comparisons.map(({ leftId, rightId, choice }, index) => {
              const leftRecording = byId.get(leftId);
              const rightRecording = byId.get(rightId);
              const left = leftRecording ? recordingLabel(leftRecording) : 'Unknown recording';
              const right = rightRecording ? recordingLabel(rightRecording) : 'Unknown recording';
              const outcome = choice === 'left' ? left : choice === 'right' ? right : choice === 'tie' ? 'Tie' : 'Skipped';
              return <li key={index}>{left} / {right} <small>· {outcome}</small></li>;
            })}
          </ol>
        </details>
      )}
      <div className="shelf-heading">
        <h2>Recommendations</h2>
        <p>{suggestions.some(({ score }) => score > 0)
          ? 'Based on your comparisons and the demo catalog.' : 'A few catalog picks to start. Choose a recording to shape the next set.'}</p>
      </div>
      <Suggestions suggestions={suggestions} />
    </>
  );
}

const staffSelections = ['signal-at-dusk', 'most-of-midnight', 'moss-on-the-speaker'];

export function StaffPicks({ onCompare }: { onCompare: (recordingId: string) => void }) {
  return (
    <ul className="record-list">
      {staffSelections.map((id) => {
        const recording = byId.get(id);
        if (!recording) return null;
        return (
          <li className="record-row" key={id}>
            <div className="record-info">
              <RecordingTitle recording={recording} />
              <ul className="tags" aria-label="Catalog labels">
                {recording.tags.value.map((tag) => <li key={tag}>{tag}</li>)}
              </ul>
              <RecordingDetails recording={recording} />
            </div>
            <div className="record-actions">
              <button className="button button-dark" type="button" aria-label={`Compare ${recordingLabel(recording)}`}
                onClick={() => onCompare(id)}>Compare in the booth</button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function Counter({ state, enabled }: { state: ShopState; enabled: boolean }) {
  const [topic, setTopic] = useState<WaltTopic | null>(null);
  const reply = topic === null || !enabled ? null : simulateWalt(topic, state);
  return (
    <div className="walt-counter">
      <section className="walt-dialogue" aria-labelledby="walt-speaker">
        <div className="walt-portrait" aria-hidden="true" />
        <div className="walt-dialogue-body">
          <div className="walt-speaker">
            <h2 id="walt-speaker">Walt</h2>
            <span>Simulated shopkeeper</span>
          </div>
          <p className="walt-line" aria-live="polite">
            {enabled
              ? reply?.message ?? 'Evening. Pull up a stool. What are you digging for?'
              : 'Walt is off. Use Enable Walt below to talk records.'}
          </p>
          {enabled && (
            <div className="walt-topics" role="group" aria-label="Ask Walt">
              {waltTopics.map((item) => (
                <button type="button" key={item.id} aria-pressed={topic === item.id}
                  onClick={() => setTopic(item.id)}>{item.label}</button>
              ))}
            </div>
          )}
        </div>
      </section>
      {reply && (
        <section className="walt-picks" aria-labelledby="walt-picks-title">
          <h2 id="walt-picks-title">From the bins</h2>
          <Suggestions suggestions={reply.picks} />
        </section>
      )}
    </div>
  );
}

function download(draft: Draft, format: 'json' | 'csv') {
  const content = exportDraft(draft, format);
  const url = URL.createObjectURL(new Blob([content], { type: format === 'json' ? 'application/json' : 'text/csv' }));
  const link = document.createElement('a');
  const filename = draft.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'crate-draft';
  link.href = url;
  link.download = `${filename}.${format}`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function Checkout({ state, dispatch, reset, notify }: WorkspaceProps & { reset: () => void }) {
  const [draftId, setDraftId] = useState('');
  const draft = state.drafts.find(({ id }) => id === draftId) ?? state.drafts[0];
  const [confirmingReset, setConfirmingReset] = useState(false);
  return (
    <>
      <div className="workspace-tools checkout-tools">
        <DraftSelect label="Draft collection" drafts={state.drafts} value={draft?.id ?? ''} onChange={setDraftId} />
        <a href="#crates" className="button button-outline">Add recordings from the crates</a>
      </div>
      {draft && (
        <div className="draft-receipt">
          <div className="receipt-heading"><span className="eyebrow">Crate Record Shop</span><h2>{draft.name}</h2>
            <p>{draft.recordingIds.length} {draft.recordingIds.length === 1 ? 'recording' : 'recordings'}</p></div>
          {draft.recordingIds.length === 0 && <p className="empty-state">This draft is empty. Add some recordings from the crates first.</p>}
          <ol className="receipt-list" aria-label={`${draft.name} track order`}>
            {draft.recordingIds.map((id, index) => {
              const recording = byId.get(id);
              if (!recording) return null;
              const title = recordingLabel(recording);
              function move(direction: -1 | 1) {
                if (!draft) return;
                dispatch({ type: 'move', draftId: draft.id, recordingId: id, direction });
                notify(`Moved ${title} to position ${index + 1 + direction}.`);
              }
              return (
                <li key={id}>
                  <div className="receipt-record"><span className="track-number" aria-hidden="true">{index + 1}.</span>
                    <div><strong>{title}</strong><span>{recording.artist.value} · {recording.version.value}</span></div></div>
                  <div className="row-controls">
                    <button type="button" className="button button-outline" aria-label={`Move ${title} up`}
                      disabled={index === 0} onClick={() => move(-1)}>↑</button>
                    <button type="button" className="button button-outline" aria-label={`Move ${title} down`}
                      disabled={index === draft.recordingIds.length - 1} onClick={() => move(1)}>↓</button>
                    <button type="button" className="button button-outline" aria-label={`Remove ${title}`} onClick={() => {
                      dispatch({ type: 'remove', draftId: draft.id, recordingId: id });
                      notify(`Removed ${title} from ${draft.name}.`);
                    }}>Remove</button>
                  </div>
                </li>
              );
            })}
          </ol>
          <div className="receipt-export">
            <p>Download an independent playlist draft in the order shown.</p>
            <button type="button" className="button button-dark" disabled={!draft.recordingIds.length} onClick={() => download(draft, 'json')}>Export JSON</button>
            <button type="button" className="button button-outline" disabled={!draft.recordingIds.length} onClick={() => download(draft, 'csv')}>Export CSV</button>
          </div>
        </div>
      )}
      <div className="local-controls">
        {!confirmingReset ? (
          <button type="button" className="button button-outline" onClick={() => setConfirmingReset(true)}>Reset shop data</button>
        ) : (
          <>
            <p>Reset the collections and comparisons saved in this browser?</p>
            <button type="button" className="button button-dark" onClick={() => {
              reset();
              setDraftId('');
              setConfirmingReset(false);
              notify('Shop data reset.');
            }}>Confirm reset</button>
            <button type="button" className="button button-outline" onClick={() => setConfirmingReset(false)}>Cancel</button>
          </>
        )}
      </div>
    </>
  );
}
