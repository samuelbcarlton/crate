'use client';

import { useMemo, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import type { Comparison } from '../domain/contracts';
import type { CatalogRecording, Evidence } from '../intelligence/contracts';
import { exampleRequests } from '../intelligence/examples';
import { buildCollection, rankCatalog } from '../intelligence/rank';
import {
  formatRecordingDuration, libraryCatalog, libraryIdentityEditions, libraryRecording,
  recordingLabel, searchLibraryCatalog, versionLabel,
} from '../library/catalog';
import type { LibraryWorkspaceProps } from '../library/contracts';

type CompareProps = LibraryWorkspaceProps & { onCompare: (id: string) => void };
type VersionFilter = Parameters<typeof searchLibraryCatalog>[1];

function SourcedValue<T>({ evidence, display }: { evidence: Evidence<T> | null; display: (value: T) => ReactNode }) {
  if (!evidence) return <span className="unknown">Unknown</span>;
  return (
    <>
      {display(evidence.value)}{' '}
      <small>{evidence.provider} · {evidence.sourceId} · {evidence.observedAt.slice(0, 10)} · {evidence.license}</small>
    </>
  );
}

export function ReferenceEvidence({ recording }: { recording: CatalogRecording }) {
  return (
    <details className="metadata">
      <summary>Metadata and sources for {recording.title.value}</summary>
      <dl>
        <dt>Recording identity</dt>
        <dd>
          <a href={`https://musicbrainz.org/recording/${recording.id}`}>MusicBrainz recording</a>
          {' · Corroborated across editions'}
          {libraryIdentityEditions(recording.id).map((id, index) => (
            <span key={id}> · <a href={`https://musicbrainz.org/release/${id}`}>Edition {index + 1}</a></span>
          ))}
        </dd>
        <dt>Title</dt><dd><SourcedValue evidence={recording.title} display={String} /></dd>
        <dt>Artist</dt><dd><SourcedValue evidence={recording.artist} display={String} /></dd>
        <dt>Release</dt><dd><SourcedValue evidence={recording.release} display={String} /></dd>
        <dt>Edition year</dt><dd><SourcedValue evidence={recording.year} display={String} /></dd>
        <dt>Version</dt><dd><SourcedValue evidence={recording.version} display={() => versionLabel(recording)} /></dd>
        <dt>Duration</dt><dd><SourcedValue evidence={recording.durationMs} display={formatRecordingDuration} /></dd>
        <dt>Estimated BPM</dt><dd><SourcedValue evidence={recording.bpm} display={String} /></dd>
        <dt>Estimated key</dt><dd><SourcedValue evidence={recording.key} display={String} /></dd>
        <dt>Instrument credits</dt><dd><SourcedValue evidence={recording.instruments} display={(instruments) => instruments.join(', ')} /></dd>
      </dl>
    </details>
  );
}

function RecordingHeading({ recording }: { recording: CatalogRecording }) {
  return (
    <>
      <span className={`version-label version-${recording.version?.value ?? 'unknown'}`}>{versionLabel(recording)}</span>
      <h3>{recording.title.value}</h3>
      <p>{recording.artist.value} <span aria-hidden="true">·</span> {recording.release.value}</p>
    </>
  );
}

export function ReferenceCrates({ state, dispatch, notify, onCompare }: CompareProps) {
  const [query, setQuery] = useState('');
  const [version, setVersion] = useState<VersionFilter>('all');
  const [collectionId, setCollectionId] = useState('');
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);
  const collection = state.collections.find(({ id }) => id === collectionId) ?? state.collections[0];
  const visible = useMemo(() => searchLibraryCatalog(query, version), [query, version]);

  async function createCollection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = newName.trim();
    if (!name || busy) return;
    const id = crypto.randomUUID();
    setBusy(true);
    try {
      await dispatch({ type: 'create', id, name });
      setCollectionId(id);
      setNewName('');
      notify(`Created ${name}.`);
    } catch {
      notify('This browser could not create the collection.');
    } finally {
      setBusy(false);
    }
  }

  async function addRecording(recording: CatalogRecording) {
    if (!collection || busy) return;
    setBusy(true);
    try {
      await dispatch({ type: 'add', collectionId: collection.id, recordingId: recording.id });
      notify(`Added ${recording.title.value} to ${collection.name}.`);
    } catch {
      notify('This browser could not save the recording.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="workspace-tools">
        <label className="field">
          <span>Search recordings</span>
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)}
            placeholder="Title, artist, release, or instrument" />
        </label>
        <label className="field">
          <span>Recording version</span>
          <select value={version} onChange={(event) => setVersion(event.target.value as VersionFilter)}>
            <option value="all">Any version</option>
            <option value="studio">Verified studio</option>
            <option value="live">Verified live</option>
            <option value="unknown">Unknown version</option>
          </select>
        </label>
        <label className="field">
          <span>Add to collection</span>
          <select value={collection?.id ?? ''} onChange={(event) => setCollectionId(event.target.value)}
            disabled={!state.collections.length}>
            {!state.collections.length && <option value="">Create a collection first</option>}
            {state.collections.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <form onSubmit={createCollection} className="create-collection">
          <label className="field">
            <span>New collection name</span>
            <input type="text" value={newName} maxLength={60} required onChange={(event) => setNewName(event.target.value)} />
          </label>
          <button className="button button-dark" type="submit" disabled={!newName.trim() || busy}>Create collection</button>
        </form>
      </div>
      <div className="results-heading">
        <p role="status"><strong>{visible.length}</strong> of {libraryCatalog.length} corroborated recordings</p>
      </div>
      {!visible.length && <p className="empty-state">No recordings match that search.</p>}
      <ul className="record-list">
        {visible.map((recording) => {
          const title = recording.title.value;
          const added = collection?.recordingIds.includes(recording.id);
          return (
            <li key={recording.id} className="record-row">
              <div className="record-info">
                <RecordingHeading recording={recording} />
                <ReferenceEvidence recording={recording} />
              </div>
              <div className="record-actions">
                <button type="button" className="button button-dark" disabled={!collection || added || busy}
                  aria-label={added ? `${title} already in ${collection?.name}` : `Add ${title} to ${collection?.name ?? 'collection'}`}
                  onClick={() => void addRecording(recording)}>{added ? 'Added' : 'Add to collection'}</button>
                <button type="button" className="button button-outline" aria-label={`Compare ${title}`}
                  onClick={() => onCompare(recording.id)}>Compare</button>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function ReferenceComparisonSlot({ label, value, otherId, onChange }: {
  label: string;
  value: string;
  otherId: string;
  onChange: (id: string) => void;
}) {
  const recording = libraryRecording(value);
  return (
    <div className="comparison-slot">
      <label className="field">
        <span>{label}</span>
        <select value={value} onChange={(event) => onChange(event.target.value)}>
          <option value="">Choose a recording</option>
          {libraryCatalog.map((option) => (
            <option key={option.id} value={option.id} disabled={option.id === otherId}>{recordingLabel(option)}</option>
          ))}
        </select>
      </label>
      {recording && <div className="comparison-recording">
        <RecordingHeading recording={recording} />
        <ReferenceEvidence recording={recording} />
      </div>}
    </div>
  );
}

export function ReferenceListeningBooth({ state, dispatch, notify, comparisonSeed }: LibraryWorkspaceProps & {
  comparisonSeed: string | null;
}) {
  const [leftId, setLeftId] = useState(comparisonSeed && libraryRecording(comparisonSeed) ? comparisonSeed : libraryCatalog[0]?.id ?? '');
  const [rightId, setRightId] = useState(libraryCatalog.find(({ id }) => id !== leftId)?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const validPair = !!libraryRecording(leftId) && !!libraryRecording(rightId) && leftId !== rightId;

  async function choose(choice: Comparison['choice']) {
    if (!validPair || busy) return;
    setBusy(true);
    try {
      await dispatch({ type: 'compare', comparison: { leftId, rightId, choice } });
      const winner = choice === 'left' ? libraryRecording(leftId) : choice === 'right' ? libraryRecording(rightId) : undefined;
      notify(winner ? `Saved preference for ${winner.title.value}.` : choice === 'tie' ? 'Saved as a tie.' : 'Marked comparison as skipped.');
      setShowHistory(true);
    } catch {
      notify('This browser could not save the comparison.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="comparison-grid">
        <ReferenceComparisonSlot label="First recording" value={leftId} otherId={rightId} onChange={setLeftId} />
        <ReferenceComparisonSlot label="Second recording" value={rightId} otherId={leftId} onChange={setRightId} />
      </div>
      <div className="comparison-actions" role="group" aria-label="Record a preference">
        <button type="button" className="button button-dark" disabled={!validPair || busy} onClick={() => void choose('left')}>Prefer first</button>
        <button type="button" className="button button-dark" disabled={!validPair || busy} onClick={() => void choose('right')}>Prefer second</button>
        <button type="button" className="button button-outline" disabled={!validPair || busy} onClick={() => void choose('tie')}>Tie</button>
        <button type="button" className="button button-outline" disabled={!validPair || busy} onClick={() => void choose('skip')}>Skip</button>
      </div>
      <p>{state.comparisons.length} saved {state.comparisons.length === 1 ? 'comparison' : 'comparisons'}. Choose whether Walt uses them at the Counter.</p>
      {!!state.comparisons.length && <details className="source-order" open={showHistory} onToggle={(event) => setShowHistory(event.currentTarget.open)}>
        <summary>Comparison history</summary>
        <ol>
          {state.comparisons.map(({ leftId: left, rightId: right, choice }) => {
            const first = libraryRecording(left)?.title.value ?? 'Unknown recording';
            const second = libraryRecording(right)?.title.value ?? 'Unknown recording';
            const outcome = choice === 'left' ? first : choice === 'right' ? second : choice === 'tie' ? 'Tie' : 'Skipped';
            return <li key={JSON.stringify([left, right])}>{first} / {second} <small>· {outcome}</small></li>;
          })}
        </ol>
      </details>}
    </>
  );
}

const presets = exampleRequests(libraryCatalog);

export function ReferenceStaffPicks({ state, dispatch, notify, onCompare }: CompareProps) {
  const [active, setActive] = useState(0);
  const [busy, setBusy] = useState(false);
  const preset = presets[active] ?? presets[0]!;
  const result = useMemo(() => buildCollection(rankCatalog(libraryCatalog, preset.request), preset.request.durationLimitMs), [preset]);
  const recordingIds = result.items.map(({ recording }) => recording.id);
  const alreadySaved = state.collections.some((collection) => collection.origin === 'staff-picks'
    && collection.name === preset.label && collection.recordingIds.join() === recordingIds.join());

  async function save() {
    if (busy || alreadySaved || !recordingIds.length) return;
    setBusy(true);
    try {
      await dispatch({ type: 'create', id: crypto.randomUUID(), name: preset.label, recordingIds, origin: 'staff-picks' });
      notify(`Saved ${preset.label} to the library.`);
    } catch {
      notify('This browser could not save the collection.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="reference-picks-title">
      <div className="shelf-heading">
        <h2 id="reference-picks-title">Reference collection presets</h2>
      </div>
      <div className="comparison-actions" role="group" aria-label="Reference collection presets">
        {presets.map(({ label }, index) => (
          <button key={label} type="button" className="button button-outline" aria-pressed={index === active}
            onClick={() => setActive(index)}>{label}</button>
        ))}
      </div>
      <section aria-labelledby="reference-preset-result">
        <h3 id="reference-preset-result">{preset.label}</h3>
        <p>{result.items.length} recordings · {formatRecordingDuration(result.durationMs)}</p>
        {!!result.items.length && (
          <button type="button" className="button button-dark" disabled={alreadySaved || busy}
            onClick={() => void save()}>{alreadySaved ? 'Saved to library' : 'Save collection to library'}</button>
        )}
        {result.items.length ? <ol className="record-list">
          {result.items.map(({ recording, reasons }) => (
            <li className="record-row" key={recording.id}>
              <div className="record-info">
                <RecordingHeading recording={recording} />
                <ul className="tags" aria-label="Why this recording">{reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
                <ReferenceEvidence recording={recording} />
              </div>
              <div className="record-actions">
                <button type="button" className="button button-outline" aria-label={`Compare ${recording.title.value}`}
                  onClick={() => onCompare(recording.id)}>Compare in the booth</button>
              </div>
            </li>
          ))}
        </ol> : <p className="empty-state">No reference recordings meet this preset.</p>}
      </section>
    </section>
  );
}
