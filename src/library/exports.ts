import { libraryIdentityEditions, libraryRecording } from './catalog.ts';
import type { LibraryCollection } from './contracts.ts';

function csvCell(value: string | number): string {
  const text = String(value);
  const spreadsheetFormula = /^[\s]*[=+\-@]|^[\t\r\n]/.test(text);
  const safeText = spreadsheetFormula ? `'${text}` : text;
  return `"${safeText.replaceAll('"', '""')}"`;
}

export function exportLibraryCollection(collection: LibraryCollection, format: 'json' | 'csv') {
  const tracks = collection.recordingIds.map((recordingId, index) => {
    const recording = libraryRecording(recordingId);
    const editionIds = libraryIdentityEditions(recordingId);
    if (!recording || editionIds.length < 2) throw new Error('This track lacks reference catalog evidence.');
    return {
      position: index + 1,
      recordingId,
      title: recording.title.value,
      artist: recording.artist.value,
      release: recording.release.value,
      version: recording.version?.value ?? null,
      durationMs: recording.durationMs?.value ?? null,
      editionIds,
      evidence: {
        title: recording.title,
        artist: recording.artist,
        release: recording.release,
        version: recording.version,
        durationMs: recording.durationMs,
      },
    };
  });

  if (format === 'json') {
    return JSON.stringify({
      format: 'crate-reference-collection-v1', name: collection.name, origin: collection.origin, tracks,
    }, null, 2) + '\n';
  }
  const headings = [
    'Position', 'Collection', 'Recording ID', 'Title', 'Artist', 'Release', 'Version', 'Duration (ms)', 'Corroborating edition IDs',
    'Catalog source', 'Version source', 'Version source ID', 'Version observed', 'Catalog observed', 'Catalog license',
  ];
  const rows = tracks.map((track) => [
    track.position, collection.name, track.recordingId, track.title, track.artist, track.release, track.version ?? '',
    track.durationMs ?? '', track.editionIds.join(' | '), track.evidence.title.provider, track.evidence.version?.provider ?? '',
    track.evidence.version?.sourceId ?? '', track.evidence.version?.observedAt ?? '', track.evidence.title.observedAt, track.evidence.title.license,
  ]);
  return [headings, ...rows].map((line) => line.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
