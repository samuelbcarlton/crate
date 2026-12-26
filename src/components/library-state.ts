'use client';

import { useMemo, useSyncExternalStore } from 'react';
import type { LibraryAction, LibraryState } from '../library/contracts';
import { applyLibraryAction, initialLibraryState, libraryStorageKey, readLibrary, saveLibraryApproval } from '../library/store';
import type { WaltDraft } from '../walt/approval';

const changed = 'crate-reference-library-change';
type Snapshot = Readonly<{ state: LibraryState; storageError: string | null }>;
const emptySnapshot = JSON.stringify({ state: initialLibraryState, storageError: null });

function snapshot() {
  try {
    return JSON.stringify({ state: readLibrary(window.localStorage), storageError: null });
  } catch {
    return JSON.stringify({
      state: initialLibraryState,
      storageError: 'This browser could not read the reference library. Existing saved data is preserved.',
    });
  }
}

function subscribe(callback: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === null || event.key === libraryStorageKey || event.key.startsWith('crate-walt-draft-v1:')) callback();
  }
  window.addEventListener(changed, callback);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(changed, callback);
    window.removeEventListener('storage', onStorage);
  };
}

async function commit<T>(write: (storage: Storage) => T): Promise<T> {
  const transaction = () => write(window.localStorage);
  const result = navigator.locks ? await navigator.locks.request(libraryStorageKey, transaction) : transaction();
  window.dispatchEvent(new Event(changed));
  return result;
}

export function useLibraryState() {
  const raw = useSyncExternalStore(subscribe, snapshot, () => emptySnapshot);
  const { state, storageError } = useMemo(() => JSON.parse(raw) as Snapshot, [raw]);

  return {
    state,
    storageError,
    dispatch: (action: LibraryAction) => commit((storage) => applyLibraryAction(storage, action)),
    commitApproval: (receipt: WaltDraft) => commit((storage) => saveLibraryApproval(storage, receipt)),
  };
}
