'use client';

import { useMemo, useSyncExternalStore } from 'react';
import { initialState, readShop, updateShop } from '../domain';
import type { ShopAction, ShopState } from '../domain/contracts';

const storageKey = 'crate-shop-v1';
const changeEvent = 'crate-shop-state';
let temporaryState: string | undefined;

function readStorage() {
  if (temporaryState !== undefined) return temporaryState;
  try {
    return window.localStorage.getItem(storageKey);
  } catch {
    return null;
  }
}

function saveState(state: ShopState) {
  const payload = JSON.stringify(state);
  try {
    window.localStorage.setItem(storageKey, payload);
    temporaryState = undefined;
  } catch {
    temporaryState = payload;
  }
  window.dispatchEvent(new Event(changeEvent));
}

function subscribe(callback: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === null || event.key === storageKey) callback();
  }
  window.addEventListener(changeEvent, callback);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(changeEvent, callback);
    window.removeEventListener('storage', onStorage);
  };
}

export function useShopState() {
  const raw = useSyncExternalStore(subscribe, readStorage, () => null);
  const state = useMemo(() => readShop(raw), [raw]);

  return {
    state,
    dispatch: (action: ShopAction) => saveState(updateShop(readShop(readStorage()), action)),
    reset: () => saveState(initialState),
  };
}
