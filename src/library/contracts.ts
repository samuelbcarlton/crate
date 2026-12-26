import type { Comparison } from '../domain/contracts.ts';

export type LibraryCollection = Readonly<{
  id: string;
  name: string;
  recordingIds: readonly string[];
  origin: 'manual' | 'staff-picks' | 'walt';
}>;

export type LibraryPreferences = Readonly<{
  artistIds: readonly string[];
  instruments: readonly string[];
  useComparisons: boolean;
}>;

export const emptyLibraryPreferences: LibraryPreferences = { artistIds: [], instruments: [], useComparisons: false };

export type LibraryState = Readonly<{
  collections: readonly LibraryCollection[];
  comparisons: readonly Comparison[];
  preferences: LibraryPreferences;
}>;

export type LibraryAction =
  | { type: 'create'; id: string; name: string; recordingIds?: readonly string[]; origin?: 'manual' | 'staff-picks' }
  | { type: 'rename'; collectionId: string; name: string }
  | { type: 'add' | 'remove'; collectionId: string; recordingId: string }
  | { type: 'move'; collectionId: string; recordingId: string; direction: -1 | 1 }
  | { type: 'compare'; comparison: Comparison }
  | { type: 'preferences'; preferences: LibraryPreferences };

export type LibraryWorkspaceProps = Readonly<{
  state: LibraryState;
  dispatch: (action: LibraryAction) => Promise<void>;
  notify: (message: string) => void;
}>;
