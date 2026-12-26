import { readFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';

const root = new URL('../../.probe/pilot/', import.meta.url);
const read = async (name) => JSON.parse(await readFile(new URL(name, root), 'utf8'));
const search = await read('search.json');
const details = await read('details.json');
const enrichment = await read('enriched.json');
const ambiguity = await read('ambiguity.json').catch((error) => {
  if (error.code !== 'ENOENT') throw error;
  return { results: [], requests: [] };
});

const countBy = (items, key) => Object.fromEntries(Object.entries(Object.groupBy(items, key))
  .map(([label, members]) => [label, members.length]));
const count = (items, predicate) => items.filter(predicate).length;
const has = (value) => value != null;

const joined = details.rows.map((row) => {
  const hits = ['corroborated', 'single-edition'].includes(row.state) ? row.hits : [];
  const track = hits[0];
  const audio = track && enrichment.audioEstimates[track.recordingId];
  const context = track && enrichment.artistContext[row.artistId];
  return {
    ...row, track, audio, context,
    era: hits.map(({ date }) => Number(date?.slice(0, 4))).find((year) => Number.isInteger(year)) ?? null,
    live: hits.some((hit) => hit.live),
    instruments: [...new Set(hits.flatMap((hit) => hit.instruments))],
    credits: [...new Set(hits.flatMap((hit) => hit.creditTypes))],
    recordingGenres: [...new Set(hits.flatMap((hit) => hit.genre))],
    editionGenres: [...new Set(hits.flatMap((hit) => hit.editionGenre))],
  };
});
const matched = joined.filter(({ track }) => track);

function group(input) {
  const bins = {
    live: [], guitarCredits: [], estimatedUnder100: [], pre1990Edition: [],
  };
  for (const track of input) {
    if (!track.track) continue;
    if (track.live) bins.live.push(track.title);
    if (track.instruments.some((name) => /guitar/i.test(name))) bins.guitarCredits.push(track.title);
    if (Number.isFinite(track.audio?.bpm) && track.audio.bpm < 100) bins.estimatedUnder100.push(track.title);
    if (track.era !== null && track.era < 1990) bins.pre1990Edition.push(track.title);
  }
  return bins;
}

const groups = group(joined);
const fixture = JSON.stringify(Array.from({ length: 1000 }, (_, index) => joined[index % joined.length]));
const warmed = JSON.parse(fixture);
for (let index = 0; index < 5; index++) group(warmed);

function timings(run) {
  const elapsed = Array.from({ length: 40 }, () => {
    const start = performance.now();
    run();
    return performance.now() - start;
  }).sort((a, b) => a - b);
  const p95 = elapsed[Math.ceil(0.95 * elapsed.length) - 1];
  return +p95.toFixed(3);
}

const requests = [...search.requests, ...details.requests, ...enrichment.requests, ...ambiguity.requests];
const requestOutcomes = Object.fromEntries(Object.entries(Object.groupBy(requests, ({ provider }) => provider))
  .map(([provider, entries]) => [provider, {
    statuses: countBy(entries, ({ status, error }) => status ?? error),
    rateLimitZones: countBy(entries.filter(({ limit }) => limit), ({ limit }) => limit),
    requestTimeSec: +(entries.reduce((sum, entry) => sum + entry.ms, 0) / 1000).toFixed(1),
  }]));

const evidence = {
  releaseDate: count(matched, (item) => has(item.era)),
  liveEvidence: count(matched, (item) => item.live),
  bpmEstimated: count(matched, (item) => Number.isFinite(item.audio?.bpm)),
  keyEstimated: count(matched, (item) => item.audio?.key && item.audio?.scale),
  recordingGenre: count(matched, (item) => item.recordingGenres.length > 0),
  editionGenre: count(matched, (item) => item.editionGenres.length > 0),
  artistGenre: count(matched, (item) => item.context?.genres.length > 0),
  namedInstruments: count(matched, (item) => item.instruments.length > 0),
  performerProductionOrWritingCredit: count(matched, (item) => item.credits.length > 0),
  recordingSideArtistLinks: count(matched, (item) => item.hits.some(({ collaboratorLinks }) => collaboratorLinks > 0)),
  creditedArtistNetwork: count(matched, (item) => item.context?.relationships > 0),
  workLink: count(matched, (item) => item.hits.some(({ work }) => work)),
  twoGroupingAxes: count(matched, (item) => [
    item.era != null, item.live, item.instruments.length > 0,
    Number.isFinite(item.audio?.bpm) || !!item.audio?.key,
  ].filter(Boolean).length >= 2),
};

console.log(JSON.stringify({
  targets: joined.length, searches: countBy(search.rows, ({ status }) => status),
  identities: countBy(joined, ({ state }) => state),
  cohorts: Object.fromEntries(Object.entries(Object.groupBy(joined, ({ cohort }) => cohort))
    .map(([name, members]) => [name, countBy(members, ({ state }) => state)])),
  editionRequests: countBy(details.releaseRequestStats, ({ status }) => status),
  acousticRequests: countBy(Object.values(enrichment.audioEstimates), ({ status }) => status),
  artistRequests: countBy(Object.values(enrichment.artistContext), ({ status }) => status),
  evidence, groupingCounts: Object.fromEntries(Object.entries(groups).map(([bin, members]) => [bin, members.length])),
  groupingExamples: Object.fromEntries(Object.entries(groups).map(([bin, members]) => [bin, members.slice(0, 5)])),
  groupingWithAnySuggestion: count(matched, (row) => Object.values(group([row])).some((entries) => entries.length)),
  parseP95Ms: timings(() => JSON.parse(fixture)), warmGroupingP95Ms: timings(() => group(warmed)),
  requestOutcomes, ambiguityChecks: ambiguity.results,
  examples: Object.fromEntries(Object.entries(Object.groupBy(joined, ({ state }) => state))
    .map(([state, members]) => [state, members.slice(0, 3).map(({ artist, title, release, hits }) => ({
      artist, title, release, ids: [...new Set(hits.map(({ recordingId }) => recordingId))],
    }))])),
}, null, 2));
