'use client';

import { useState, useSyncExternalStore } from 'react';
import data from '../intelligence/catalog.json';
import type { CatalogRecording, Evidence, RankRequest, Version } from '../intelligence/contracts';
import { readDrafts } from '../intelligence/drafts';
import { emptyRequest, exampleRequests } from '../intelligence/examples';
import { buildCollection, rankCatalog } from '../intelligence/rank';

const catalog = data as readonly CatalogRecording[];
const known = new Map(catalog.map((recording) => [recording.id, recording]));
const knownIds = new Set(known.keys());
const artists = new Map(catalog.flatMap(({ artistId, artist }) => artistId ? [[artistId.value, artist.value]] : []));
const instruments = [...new Set(catalog.flatMap((recording) => recording.instruments?.value ?? []))].sort();
const presets = exampleRequests(catalog);
const storageKey = 'crate-independent-drafts-v1';
const changeEvent = 'crate-independent-drafts';

function getSaved() {
  try {
    return localStorage.getItem(storageKey);
  } catch {
    return null;
  }
}

function subscribe(callback: () => void) {
  window.addEventListener(changeEvent, callback);
  window.addEventListener('storage', callback);
  return () => {
    window.removeEventListener(changeEvent, callback);
    window.removeEventListener('storage', callback);
  };
}

function duration(ms: number | null) {
  if (ms === null) return 'Duration unknown';
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function source(field: Evidence<unknown>) {
  return `${field.provider} · ${field.sourceId} · ${field.observedAt.slice(0, 10)} · ${field.license}`;
}

function Provenance({ recording }: { recording: CatalogRecording }) {
  return (
    <details className="metadata">
      <summary>Sources for {recording.title.value}</summary>
      <dl>
        <dt>Identity</dt><dd>{recording.confidence === 'corroborated' ? 'Corroborated' : 'Single-edition candidate'} · {source(recording.title)}</dd>
        <dt>Artist</dt><dd>{recording.artist.value} · {source(recording.artist)}</dd>
        <dt>Release edition</dt><dd>{recording.release.value} · {source(recording.editionId)}</dd>
        <dt>Version</dt><dd>{recording.version ? `${recording.version.value} · ${source(recording.version)}` : 'Unknown'}</dd>
        <dt>Duration</dt><dd>{recording.durationMs ? `${duration(recording.durationMs.value)} · ${source(recording.durationMs)}` : 'Unknown'}</dd>
        <dt>Estimated BPM</dt><dd>{recording.bpm ? `${Math.round(recording.bpm.value)} · ${source(recording.bpm)}` : 'Unknown'}</dd>
        <dt>Estimated key</dt><dd>{recording.key ? `${recording.key.value} · ${source(recording.key)}` : 'Unknown'}</dd>
        <dt>Instrument credits</dt><dd>{recording.instruments ? `${recording.instruments.value.join(', ')} · ${source(recording.instruments)}` : 'Unknown'}</dd>
      </dl>
    </details>
  );
}

export function CatalogLab() {
  const [preference, setPreference] = useState<RankRequest>(emptyRequest);
  const [query, setQuery] = useState<{ label: string; request: RankRequest } | null>(null);
  const [message, setMessage] = useState('');
  const saved = readDrafts(useSyncExternalStore(subscribe, getSaved, () => null), knownIds);
  const result = query ? buildCollection(rankCatalog(catalog, query.request), query.request.durationLimitMs) : null;

  function saveCollection() {
    if (!query || !result?.items.length) return;
    const ids = result.items.map(({ recording }) => recording.id);
    const next = [...readDrafts(getSaved(), knownIds)];
    if (next.some((existing) => existing.name === query.label && existing.recordingIds.join() === ids.join())) {
      setMessage('This draft is already saved.');
      return;
    }
    try {
      localStorage.setItem(storageKey, JSON.stringify([{ name: query.label, recordingIds: ids }, ...next].slice(0, 25)));
      window.dispatchEvent(new Event(changeEvent));
      setMessage('Saved in this browser.');
    } catch {
      setMessage('This browser could not save the draft.');
    }
  }

  return (
    <section aria-labelledby="catalog-lab-title" className="catalog-lab">
      <div className="shelf-heading">
        <h2 id="catalog-lab-title">Independent catalog</h2>
        <p>{catalog.length} real recordings. Review the identity and evidence before using a suggestion.</p>
      </div>
      <details className="source-order">
        <summary>Browse catalog recordings</summary>
        <ol>
          {catalog.map((recording) => (
            <li key={recording.id}>
              {recording.title.value} · {recording.artist.value}
              <Provenance recording={recording} />
            </li>
          ))}
        </ol>
      </details>
      <h3>Example collections</h3>
      <div className="comparison-actions" aria-label="Example collections" role="group">
        {presets.map((preset) => <button type="button" className="button button-outline" key={preset.label}
          onClick={() => { setQuery(preset); setMessage(''); }}>{preset.label}</button>)}
      </div>
      <form className="workspace-tools catalog-preferences" onSubmit={(event) => {
        event.preventDefault();
        setMessage('');
        setQuery({ request: preference, label: 'Custom selection' });
      }}>
        <label className="field"><span>Seed recording</span>
          <select value={preference.seedIds[0] ?? ''} onChange={(event) => setPreference({
            ...preference, seedIds: event.target.value ? [event.target.value] : [],
          })}>
            <option value="">Any</option>
            {catalog.map(({ id, title, release }) => <option key={id} value={id}>{title.value} · {release.value}</option>)}
          </select>
        </label>
        <label className="field"><span>Preferred artist</span>
          <select value={preference.artistIds[0] ?? ''} onChange={(event) => setPreference({
            ...preference, artistIds: event.target.value ? [event.target.value] : [],
          })}>
            <option value="">Any</option>
            {[...artists].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <label className="field"><span>Preferred instrument</span>
          <select value={preference.instruments[0] ?? ''} onChange={(event) => setPreference({
            ...preference, instruments: event.target.value ? [event.target.value] : [],
          })}>
            <option value="">Any</option>
            {instruments.map((instrument) => <option key={instrument} value={instrument}>{instrument}</option>)}
          </select>
        </label>
        <label className="field"><span>Recording version</span>
          <select value={preference.versions[0] ?? ''} onChange={(event) => setPreference({
            ...preference, versions: event.target.value ? [event.target.value as Version] : [],
          })}>
            <option value="">Any</option>
            <option value="studio">Studio</option><option value="live">Live</option>
            <option value="remaster">Remaster</option><option value="other">Other</option>
          </select>
        </label>
        <label className="field"><span>Estimated tempo range</span>
          <select value={preference.tempo?.max ?? ''} onChange={(event) => {
            const choice = event.target.value;
            const tempo = choice === '99.99' ? { min: 1, max: 99.99 }
              : choice === '140' ? { min: 100, max: 140 } : null;
            setPreference({ ...preference, tempo });
          }}>
            <option value="">Any</option>
            <option value="99.99">Under 100 BPM</option>
            <option value="140">100–140 BPM</option>
          </select>
        </label>
        <label className="field"><span>Maximum minutes</span>
          <input type="number" min="1" max="240" step="1"
            value={preference.durationLimitMs === null ? '' : preference.durationLimitMs / 60_000}
            onChange={(event) => setPreference({
              ...preference,
              durationLimitMs: event.target.value ? event.target.valueAsNumber * 60_000 : null,
            })} />
        </label>
        <button type="submit" className="button button-dark">Build independent collection</button>
      </form>
      {result && query && (
        <section aria-labelledby="independent-result-title">
          <h3 id="independent-result-title">{query.label}</h3>
          <p aria-live="polite">{result.items.length} recordings · {duration(result.durationMs)}</p>
          {result.excludedUnknownDuration > 0 && <p>{result.excludedUnknownDuration} excluded because duration is unknown.</p>}
          {result.items.length === 0 ? <p>No catalog entries meet the known constraints.</p> : (
            <>
              <ol className="suggestions">
                {result.items.map(({ recording, reasons }) => (
                  <li key={recording.id}>
                    <strong>{recording.title.value}</strong> · {recording.artist.value}
                    <ul>{reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
                    <Provenance recording={recording} />
                  </li>
                ))}
              </ol>
              <button type="button" className="button button-dark" onClick={saveCollection}>Save independent draft</button>
            </>
          )}
        </section>
      )}
      <p role="status">{message}</p>
      {saved.length > 0 && <details className="source-order">
        <summary>Saved independent drafts ({saved.length})</summary>
        <ul>{saved.map((draft) => (
          <li key={JSON.stringify(draft)}>{draft.name}
            <ol>{draft.recordingIds.map((id) => <li key={id}>{known.get(id)?.title.value}</li>)}</ol>
          </li>
        ))}</ul>
      </details>}
    </section>
  );
}
