// Summarize identity outcomes separately from field presence and request failures.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const [baseline, followup, file = 'src/intelligence/catalog.json'] = process.argv.slice(2);
if (!baseline || !followup) throw new Error('Pass baseline and follow-up checkpoint directories.');
const read = async (path) => JSON.parse(await readFile(path, 'utf8'));
const [previous, enriched, retry, retryAudio, catalog] = await Promise.all([
  read(resolve(baseline, 'details.json')), read(resolve(baseline, 'enriched.json')),
  read(resolve(followup, 'details.json')), read(resolve(followup, 'enriched.json')), read(file),
]);
const failures = new Set(['search-unavailable', 'edition-unavailable']);
const countBy = (items, selector) => Object.fromEntries(Object.entries(Object.groupBy(items, selector))
  .map(([key, values]) => [key, values.length]));
const tuple = (row) => JSON.stringify([row.artist, row.release, row.title, row.cohort,
  row.cohort === 'remaster' ? row.evidenceEditionId : null]);
const targets = new Map(previous.rows.map((row) => [tuple(row), row]));
for (const row of retry.rows) {
  if (!targets.has(tuple(row)) || !failures.has(row.state)) targets.set(tuple(row), row);
}
const rows = [...targets.values()];
const acoustics = { ...enriched.audioEstimates, ...retryAudio.audioEstimates };
const coverage = Object.fromEntries(['artistId', 'editionId', 'year', 'version', 'durationMs', 'bpm', 'key', 'instruments', 'relatedArtistIds', 'relatedRecordingIds']
  .map((field) => [field, catalog.filter((recording) => recording[field] !== null).length]));
const decade = ({ year }) => year ? Math.floor(year.value / 10) * 10 + 's' : 'Unknown';
const compareEvidence = (items) => ({
  total: items.length,
  bpm: items.filter(({ bpm }) => bpm).length,
  key: items.filter(({ key }) => key).length,
});
const byEra = Object.fromEntries(Object.entries(Object.groupBy(catalog, decade)).map(([era, items]) => [era, compareEvidence(items)]));
const byVersion = Object.fromEntries(Object.entries(Object.groupBy(catalog, ({ version }) => version?.value ?? 'Unknown'))
  .map(([version, items]) => [version, compareEvidence(items)]));
console.log(JSON.stringify({
  targets: rows.length,
  outcomes: countBy(rows, ({ state }) => state),
  cohorts: Object.fromEntries(Object.entries(Object.groupBy(rows, ({ cohort }) => cohort))
    .map(([name, items]) => [name, countBy(items, ({ state }) => state)])),
  coverage,
  byEra,
  byVersion,
  acousticFetch: countBy(catalog, ({ id }) => acoustics[id]?.status ?? 'not-requested'),
  followupMusicBrainz: countBy(retry.requests, ({ status, error }) => status ?? error),
  followupAcousticBrainz: countBy(retryAudio.requests, ({ status, error }) => status ?? error),
  elapsedMs: retryAudio.elapsedMs,
  conflicts: rows.filter(({ state }) => state === 'ambiguous').map(({ title, previousId, hits }) =>
    ({ title, previousId, alternatives: [...new Set(hits.map(({ recordingId }) => recordingId))] })),
}, null, 2));
