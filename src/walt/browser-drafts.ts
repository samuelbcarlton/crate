import type { WaltDraft } from './approval';

const prefix = 'crate-walt-draft-v1:';

export function persistWaltDraft(storage: Pick<Storage, 'getItem' | 'setItem'>, draft: WaltDraft) {
  const key = prefix + draft.draftId;
  const payload = JSON.stringify(draft);
  const existing = storage.getItem(key);
  if (existing === payload) return 'already-saved';
  if (existing !== null) throw new Error('A different collection uses this draft identifier.');
  storage.setItem(key, payload);
  return 'saved';
}

export function listWaltDrafts(storage: Pick<Storage, 'getItem' | 'key' | 'length'>): WaltDraft[] {
  const result: WaltDraft[] = [];
  for (let index = 0; index < storage.length; index++) {
    const key = storage.key(index);
    if (!key?.startsWith(prefix)) continue;
    try {
      const value = JSON.parse(storage.getItem(key) ?? 'null');
      if (value?.draftId === key.slice(prefix.length) && /^[A-Za-z0-9_.:-]{1,128}$/.test(value.draftId)
          && value.revision === 1 && Array.isArray(value.recordingIds) && value.recordingIds.length > 0
          && value.recordingIds.length <= 50 && new Set(value.recordingIds).size === value.recordingIds.length
          && value.recordingIds.every((id: unknown) => typeof id === 'string' && /^[A-Za-z0-9_.:-]{1,128}$/.test(id))) {
        result.push({ draftId: value.draftId, revision: 1, recordingIds: value.recordingIds });
      }
    } catch {
      continue;
    }
  }
  return result;
}
