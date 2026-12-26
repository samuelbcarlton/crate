import { getRecording } from './catalog.ts';
import type { Draft } from './contracts.ts';

function csvCell(value: string | number): string {
  const text = String(value);
  const spreadsheetFormula = /^[\s]*[=+\-@]|^[\t\r\n]/.test(text);
  const safeText = spreadsheetFormula ? `'${text}` : text;
  return `"${safeText.replaceAll('"', '""')}"`;
}

export function exportDraft(draft: Draft, format: 'json' | 'csv'): string {
  const tracks = draft.recordingIds.map(getRecording).filter((recording) => recording !== undefined)
    .map((recording, index) => ({
      position: index + 1,
      recordingId: recording.id,
      workId: recording.workId,
      title: recording.title.value,
      artist: recording.artist.value,
      release: recording.release.value,
      version: recording.version.value,
      year: recording.year?.value ?? null,
      source: recording.title.evidence.source,
    }));

  if (format === 'json') {
    return JSON.stringify({ format: 'crate-playlist-v1', name: draft.name, tracks }, null, 2) + '\n';
  }

  const header = ['Position', 'Playlist', 'Recording ID', 'Work ID', 'Title', 'Artist', 'Release', 'Version', 'Year', 'Source'];
  const rows = tracks.map((track) => [
    track.position, draft.name, track.recordingId, track.workId, track.title,
    track.artist, track.release, track.version, track.year ?? '', track.source,
  ]);
  return [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
