'use client';

import { useState } from 'react';
import { formatRecordingDuration, libraryRecording, versionLabel } from '../library/catalog';
import type { LibraryAction, LibraryCollection, LibraryWorkspaceProps } from '../library/contracts';
import { exportLibraryCollection } from '../library/exports';

const originLabels = { manual: 'From the crates', 'staff-picks': 'Staff Picks', walt: 'Approved Walt collection' } as const;

function download(collection: LibraryCollection, format: 'json' | 'csv') {
  const content = exportLibraryCollection(collection, format);
  const url = URL.createObjectURL(new Blob([content], { type: format === 'json' ? 'application/json' : 'text/csv' }));
  const link = document.createElement('a');
  const filename = collection.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'crate-collection';
  try {
    link.href = url;
    link.download = `${filename}.${format}`;
    document.body.append(link);
    link.click();
  } finally {
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

function CollectionEditor({ collection, dispatch, notify }: {
  collection: LibraryCollection;
  dispatch: LibraryWorkspaceProps['dispatch'];
  notify: LibraryWorkspaceProps['notify'];
}) {
  const [name, setName] = useState(collection.name);
  const [pending, setPending] = useState(false);
  const unresolved = collection.recordingIds.some((id) => !libraryRecording(id));

  async function edit(action: LibraryAction, message: string) {
    setPending(true);
    try {
      await dispatch(action);
      notify(message);
    } catch {
      notify('This browser could not save the collection change.');
    } finally {
      setPending(false);
    }
  }

  function exportCollection(format: 'json' | 'csv') {
    try {
      download(collection, format);
      notify(`Exported ${collection.name}.`);
    } catch {
      notify('This collection could not be exported.');
    }
  }

  return (
    <div className="draft-receipt">
      <div className="receipt-heading">
        <span className="eyebrow">{originLabels[collection.origin]}</span>
        <h2>{collection.name}</h2>
        <p>{collection.recordingIds.length} {collection.recordingIds.length === 1 ? 'recording' : 'recordings'}</p>
      </div>
      <form className="workspace-tools" onSubmit={(event) => {
        event.preventDefault();
        const nextName = name.trim();
        if (!nextName || pending) return;
        void edit({ type: 'rename', collectionId: collection.id, name: nextName }, `Renamed collection to ${nextName}.`);
      }}>
        <label className="field">
          <span>Collection name</span>
          <input required maxLength={80} value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <button type="submit" className="button button-outline" disabled={pending || !name.trim() || name.trim() === collection.name}>
          Rename collection
        </button>
      </form>
      {!collection.recordingIds.length && <p className="empty-state">Add recordings from the crates to fill this collection.</p>}
      <ol className="receipt-list" aria-label={`${collection.name} track order`}>
        {collection.recordingIds.map((recordingId, position) => {
          const recording = libraryRecording(recordingId);
          const title = recording?.title.value ?? 'Unavailable reference recording';
          function move(direction: -1 | 1) {
            void edit({ type: 'move', collectionId: collection.id, recordingId, direction }, `Moved ${title} to position ${position + 1 + direction}.`);
          }
          return (
            <li key={recordingId}>
              <div className="receipt-record">
                <span className="track-number" aria-hidden="true">{position + 1}.</span>
                <div>
                  <strong>{title}</strong>
                  <span>{recording
                    ? `${recording.artist.value} · ${recording.release.value} · ${versionLabel(recording)} · ${formatRecordingDuration(recording.durationMs?.value ?? null)}`
                    : recordingId}</span>
                </div>
              </div>
              <div className="row-controls">
                <button type="button" className="button button-outline" aria-label={`Move ${title} up`}
                  disabled={pending || !recording || position === 0} onClick={() => move(-1)}>↑</button>
                <button type="button" className="button button-outline" aria-label={`Move ${title} down`}
                  disabled={pending || !recording || position === collection.recordingIds.length - 1} onClick={() => move(1)}>↓</button>
                <button type="button" className="button button-outline" aria-label={`Remove ${title}`}
                  disabled={pending} onClick={() => void edit({ type: 'remove', collectionId: collection.id, recordingId }, `Removed ${title}.`)}>
                  Remove
                </button>
              </div>
            </li>
          );
        })}
      </ol>
      <div className="receipt-export">
        <p>{unresolved ? 'Remove unavailable recordings before exporting.' : 'Export this order with MusicBrainz recording IDs and source evidence.'}</p>
        <button type="button" className="button button-dark" disabled={unresolved || !collection.recordingIds.length} onClick={() => exportCollection('json')}>
          Export JSON
        </button>
        <button type="button" className="button button-outline" disabled={unresolved || !collection.recordingIds.length} onClick={() => exportCollection('csv')}>
          Export CSV
        </button>
      </div>
    </div>
  );
}

export function ReferenceCheckout({ state, dispatch, notify, collectionSeed = null }: LibraryWorkspaceProps & {
  collectionSeed?: string | null;
}) {
  const [selection, setSelection] = useState<{ seed: string | null; id: string } | null>(null);
  const selected = selection?.seed === collectionSeed ? selection.id : collectionSeed;
  const collection = state.collections.find(({ id }) => id === selected) ?? state.collections[0];
  return (
    <>
      <div className="workspace-tools">
        <label className="field">
          <span>Reference collection</span>
          <select value={collection?.id ?? ''} disabled={!collection} onChange={(event) => setSelection({ seed: collectionSeed, id: event.target.value })}>
            {!collection && <option value="">No saved collections</option>}
            {state.collections.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
          </select>
        </label>
        <a href="#crates" className="button button-outline">Add recordings from the crates</a>
      </div>
      {collection ? <CollectionEditor key={collection.id} collection={collection} dispatch={dispatch} notify={notify} />
        : <p className="empty-state">Create a collection in Crates, save Staff Picks, or approve a proposal from Walt.</p>}
    </>
  );
}
