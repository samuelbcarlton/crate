import type { CatalogRecording, Version } from '../intelligence/contracts.ts';
import { referenceCatalog, referenceIdentityEvidence } from '../walt/reference.ts';

export const libraryCatalog = referenceCatalog;

const byId = new Map(libraryCatalog.map((recording) => [recording.id, recording]));
const collator = new Intl.Collator('en', { sensitivity: 'base' });

export const libraryArtistOptions: readonly { id: string; name: string }[] = [...new Map(
  libraryCatalog.flatMap(({ artistId, artist }) => artistId ? [[artistId.value, artist.value] as const] : []),
)].map(([id, name]) => ({ id, name })).sort((a, b) => collator.compare(a.name, b.name));

export const libraryInstrumentOptions: readonly string[] = [...new Set(
  libraryCatalog.flatMap(({ instruments }) => instruments?.value ?? []),
)].sort(collator.compare);

export function libraryRecording(id: string): CatalogRecording | undefined {
  return byId.get(id);
}

export function libraryIdentityEditions(id: string): readonly string[] {
  return byId.has(id) ? referenceIdentityEvidence[id] ?? [] : [];
}

export function versionLabel(recording: CatalogRecording): string {
  switch (recording.version?.value) {
    case 'studio': return 'Studio';
    case 'live': return 'Live';
    case 'remaster': return 'Remaster';
    case 'other': return 'Other version';
    default: return 'Version unknown';
  }
}

export function recordingLabel(recording: CatalogRecording): string {
  return `${recording.title.value} — ${recording.artist.value} (${versionLabel(recording)})`;
}

export function formatRecordingDuration(ms: number | null): string {
  if (ms === null) return 'Unknown';
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
}

type VersionFilter = Version | 'all' | 'unknown';

function normalize(text: string): string {
  return text.normalize('NFKD').replace(/\p{Mark}/gu, '')
    .toLowerCase().replace(/[.'’]/gu, '').replace(/[^\p{Letter}\p{Number}]+/gu, ' ').trim();
}

export function searchLibraryCatalog(query: string, version: VersionFilter = 'all'): readonly CatalogRecording[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  return libraryCatalog.filter((recording) => {
    if (version === 'unknown' && recording.version !== null) return false;
    if (version !== 'all' && version !== 'unknown' && recording.version?.value !== version) return false;
    const searchable = normalize([
      recording.title.value, recording.artist.value, recording.release.value,
      versionLabel(recording), ...(recording.instruments?.value ?? []),
    ].join(' '));
    return words.every((word) => searchable.includes(word));
  });
}
