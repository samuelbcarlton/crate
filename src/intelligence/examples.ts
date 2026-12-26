import type { CatalogRecording, RankRequest } from './contracts.ts';

export const emptyRequest: RankRequest = {
  seedIds: [], artistIds: [], instruments: [], versions: [], tempo: null, durationLimitMs: null, limit: 8,
};

export function exampleRequests(catalog: readonly CatalogRecording[]) {
  const anchor = catalog.find((recording) => recording.artistId !== null);
  const seeded = catalog.find((recording) => recording.bpm !== null && recording.instruments !== null);
  return [
    { label: 'Short set · 18 minutes', request: { ...emptyRequest, durationLimitMs: 18 * 60_000 } },
    { label: 'Under 100 estimated BPM', request: { ...emptyRequest, tempo: { min: 1, max: 99.99 } } },
    { label: '100–140 estimated BPM', request: { ...emptyRequest, tempo: { min: 100, max: 140 } } },
    { label: anchor ? `Artist preference · ${anchor.artist.value}` : 'Guitar preference', request: {
      ...emptyRequest,
      artistIds: anchor?.artistId ? [anchor.artistId.value] : [],
      instruments: anchor ? [] : ['guitar'],
    } },
    { label: seeded ? `Similar to ${seeded.title.value}` : 'Piano preference', request: {
      ...emptyRequest, seedIds: seeded ? [seeded.id] : [], instruments: seeded ? [] : ['piano'],
    } },
  ];
}
