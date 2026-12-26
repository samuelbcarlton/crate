import { getRecording } from './catalog.ts';
import type { Comparison, Draft, ShopAction, ShopState } from './contracts.ts';

export const initialState: ShopState = Object.freeze({
  drafts: Object.freeze([
    Object.freeze({ id: 'after-hours', name: 'After Hours', recordingIds: Object.freeze([]) }),
    Object.freeze({ id: 'roadside-radio', name: 'Roadside Radio', recordingIds: Object.freeze([]) }),
  ]),
  comparisons: Object.freeze([]),
});

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validRecordingId(value: unknown): value is string {
  return typeof value === 'string' && getRecording(value) !== undefined;
}

function isComparison(value: unknown): value is Comparison {
  if (!isObject(value)) return false;
  const { leftId, rightId, choice } = value;
  return validRecordingId(leftId) && validRecordingId(rightId) && leftId !== rightId
    && (choice === 'left' || choice === 'right' || choice === 'tie' || choice === 'skip');
}

function comparisonKey({ leftId, rightId }: Comparison): string {
  const pair = leftId < rightId ? [leftId, rightId] : [rightId, leftId];
  return JSON.stringify(pair);
}

export function readShop(raw: string | null): ShopState {
  if (raw === null) return initialState;

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return initialState;
  }

  if (!isObject(parsed) || !Array.isArray(parsed.drafts) || !Array.isArray(parsed.comparisons)) {
    return initialState;
  }

  const drafts = new Map<string, Draft>();
  for (const draft of parsed.drafts) {
    if (!isObject(draft)) continue;
    const { id, name, recordingIds } = draft;
    if (typeof id !== 'string' || !id.trim() || drafts.has(id)) continue;
    if (typeof name !== 'string' || !name.trim() || !Array.isArray(recordingIds)) continue;
    drafts.set(id, { id, name: name.trim(), recordingIds: [...new Set(recordingIds.filter(validRecordingId))] });
  }

  const comparisons = new Map<string, Comparison>();
  for (const value of parsed.comparisons) {
    if (!isComparison(value)) continue;
    const { leftId, rightId, choice } = value;
    const key = comparisonKey(value);
    comparisons.delete(key);
    comparisons.set(key, { leftId, rightId, choice });
  }

  return { drafts: [...drafts.values()], comparisons: [...comparisons.values()] };
}

export function updateShop(state: ShopState, action: ShopAction): ShopState {
  switch (action.type) {
    case 'create': {
      const name = action.name.trim();
      if (!name || !action.id.trim() || state.drafts.some(({ id }) => id === action.id)) return state;
      return { ...state, drafts: [...state.drafts, { id: action.id, name, recordingIds: [] }] };
    }
    case 'compare': {
      if (!isComparison(action.comparison)) return state;
      const key = comparisonKey(action.comparison);
      return {
        ...state,
        comparisons: [
          ...state.comparisons.filter((comparison) => comparisonKey(comparison) !== key),
          action.comparison,
        ],
      };
    }
    default: {
      if (!validRecordingId(action.recordingId)) return state;
      const draft = state.drafts.find(({ id }) => id === action.draftId);
      if (!draft) return state;
      const index = draft.recordingIds.indexOf(action.recordingId);
      const recordingIds = [...draft.recordingIds];

      if (action.type === 'add') {
        if (index >= 0) return state;
        recordingIds.push(action.recordingId);
      } else if (action.type === 'move') {
        const destination = index + action.direction;
        if (index === -1 || destination < 0 || destination >= recordingIds.length) return state;
        recordingIds.splice(index, 1);
        recordingIds.splice(destination, 0, action.recordingId);
      } else {
        if (index === -1) return state;
        recordingIds.splice(index, 1);
      }

      return {
        ...state,
        drafts: state.drafts.map((candidate) => candidate === draft ? { ...draft, recordingIds } : candidate),
      };
    }
  }
}
