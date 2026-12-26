import { readFile } from 'node:fs/promises';

const { rows, requests, discovery, started, finished } = JSON.parse(
  await readFile(new URL('../.probe/results.json', import.meta.url), 'utf8'),
);
const count = (records, predicate) => records.filter(predicate).length;
const matched = rows.filter(({ id }) => id);
const lookups = matched.filter(({ lookupStatus }) => lookupStatus === 200);
const works = lookups.filter(({ workStatus }) => workStatus === 200);
const lowLevel = matched.filter(({ ab }) => ab?.lowStatus === 200);
const highLevel = matched.filter(({ ab }) => ab?.highStatus === 200);
const popularity = matched.filter(({ lb }) => lb);
const mb = (predicate) => count(lookups, ({ mb }) => predicate(mb));
const acoustics = (records, field) => count(records, ({ ab }) =>
  Array.isArray(ab[field]) ? ab[field].length > 0 : ab[field] != null,
);

console.log(JSON.stringify({
  started, finished, sample: rows.length,
  searchesOK: count(rows, (row) => row.searchStatus === 200),
  zeroMatches: count(rows, (row) => row.searchStatus === 200 && row.candidates.length === 0),
  multipleMatches: count(rows, (row) => row.candidates.length > 1),
  accepted: matched.length,
  successfulRecordingLookups: lookups.length,
  successfulWorkLookups: works.length,
  musicBrainz: {
    duration: mb((record) => record.duration != null),
    isrc: mb((record) => record.isrcs > 0),
    firstRelease: mb((record) => record.firstRelease != null),
    targetEditionDate: mb((record) => record.targetEditionDate != null),
    recordingDate: mb((record) => record.recordingDate != null),
    recordingArtistRelation: mb((record) => record.artistRoles.length > 0),
    creditedProducer: mb((record) => record.artistRoles.includes('producer')),
    instrument: mb((record) => record.instruments.length > 0),
    workLinks: mb((record) => record.workId != null),
    writingCredits: count(works, ({ mb }) => mb.writingRoles.length > 0),
    liveAttribute: mb((record) => record.markedLive),
    genre: mb((record) => record.genres > 0),
    tag: mb((record) => record.tags > 0),
  },
  acousticBrainz: {
    lowLevel: lowLevel.length, highLevel: highLevel.length,
    bpm: acoustics(lowLevel, 'bpm'), key: count(lowLevel, ({ ab }) => ab.key && ab.scale),
    timeSignature: acoustics(lowLevel, 'timeSignature'),
    loudness: acoustics(lowLevel, 'averageLoudness'), danceability: acoustics(lowLevel, 'danceability'),
    mood: acoustics(highLevel, 'moodClassifiers'), genre: acoustics(highLevel, 'genreClassifiers'),
    timbre: count(highLevel, ({ ab }) => ab.timbreClassifier),
  },
  listenBrainz: {
    ...discovery, popularityRows: popularity.length,
    listens: count(popularity, ({ lb }) => lb.listens != null),
    listeners: count(popularity, ({ lb }) => lb.listeners != null),
  },
  cohorts: Object.fromEntries(Object.entries(Object.groupBy(rows, ({ cohort }) => cohort)).map(([name, group]) =>
    [name, { sample: group.length, searchesOK: count(group, ({ searchStatus }) => searchStatus === 200),
      accepted: count(group, ({ id }) => id), acoustics: count(group, ({ ab }) => ab?.lowStatus === 200) }],
  )),
  http: Object.fromEntries(Object.entries(Object.groupBy(requests, ({ provider }) => provider)).map(([name, group]) =>
    [name, Object.fromEntries(Object.entries(Object.groupBy(group, ({ status, error }) => status ?? error))
      .map(([status, entries]) => [status, entries.length]))],
  )),
}, null, 2));

console.log('\nTitle | Exact candidates or search error | Recording/work HTTP | Acoustic low/high HTTP | Listen counts present');
for (const row of rows) {
  const match = row.searchStatus === 200 ? row.candidates.length : row.searchStatus;
  console.log([row.title, match, [row.lookupStatus ?? '—', row.workStatus ?? '—'].join('/'),
    [row.ab?.lowStatus ?? '—', row.ab?.highStatus ?? '—'].join('/'),
    row.lb == null ? '—' : row.lb.listens != null && row.lb.listeners != null ? 'yes' : 'missing'].join(' | '));
}
