export type Version = 'studio' | 'live' | 'remaster' | 'other';
export type IdentityConfidence = 'edition-linked' | 'corroborated';

export type Evidence<T> = Readonly<{
  value: T;
  provider: 'MusicBrainz' | 'AcousticBrainz' | 'ListenBrainz';
  sourceId: string;
  license: 'CC0-1.0';
  observedAt: string;
  kind: 'catalog' | 'estimate';
}>;

export type CatalogRecording = Readonly<{
  id: string;
  confidence: IdentityConfidence;
  title: Evidence<string>;
  artist: Evidence<string>;
  artistId: Evidence<string> | null;
  release: Evidence<string>;
  editionId: Evidence<string>;
  year: Evidence<number> | null;
  version: Evidence<Version> | null;
  durationMs: Evidence<number> | null;
  bpm: Evidence<number> | null;
  key: Evidence<string> | null;
  instruments: Evidence<readonly string[]> | null;
  relatedRecordingIds: Evidence<readonly string[]> | null;
  relatedArtistIds: Evidence<readonly string[]> | null;
}>;

export type RankRequest = Readonly<{
  seedIds: readonly string[];
  artistIds: readonly string[];
  instruments: readonly string[];
  versions: readonly Version[];
  tempo: { min: number; max: number } | null;
  durationLimitMs: number | null;
  limit: number;
}>;

export type RankedRecording = Readonly<{
  recording: CatalogRecording;
  score: number;
  reasons: readonly string[];
  evidenceIds: readonly string[];
}>;

export type CollectionResult = Readonly<{
  items: readonly RankedRecording[];
  durationMs: number | null;
  excludedUnknownDuration: number;
}>;
