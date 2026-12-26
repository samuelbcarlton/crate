export type Evidence = Readonly<{ id: string; source: string; kind: 'fictional'; note: string }>;
export type Field<T> = Readonly<{ value: T; evidence: Evidence }>;
export type Recording = Readonly<{
  id: string;
  workId: string;
  title: Field<string>;
  artist: Field<string>;
  release: Field<string>;
  version: Field<'studio' | 'live'>;
  year: Field<number> | null;
  bpm: Field<number> | null;
  key: Field<string> | null;
  instruments: Field<readonly string[]> | null;
  tags: Field<readonly string[]>;
}>;
export type Draft = Readonly<{ id: string; name: string; recordingIds: readonly string[] }>;
export type Comparison = Readonly<{
  leftId: string;
  rightId: string;
  choice: 'left' | 'right' | 'tie' | 'skip';
}>;
export type ShopState = Readonly<{
  drafts: readonly Draft[];
  comparisons: readonly Comparison[];
}>;
export type ShopAction =
  | { type: 'create'; id: string; name: string }
  | { type: 'add' | 'remove'; draftId: string; recordingId: string }
  | { type: 'move'; draftId: string; recordingId: string; direction: -1 | 1 }
  | { type: 'compare'; comparison: Comparison };
export type Recommendation = Readonly<{
  recording: Recording;
  score: number;
  reasons: readonly string[];
  evidenceIds: readonly string[];
}>;
export type WaltTopic = 'deep-cuts' | 'live' | 'connections' | 'my-picks';
export type WaltReply = Readonly<{
  mode: 'simulation';
  message: string;
  picks: readonly Recommendation[];
}>;
export type WaltAdapter = (topic: WaltTopic, state: ShopState) => WaltReply | Promise<WaltReply>;
