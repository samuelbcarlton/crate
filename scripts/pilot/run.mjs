import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';

const root = new URL('../../.probe/pilot/', import.meta.url);
await mkdir(root, { recursive: true });
const agent = process.env.CRATE_PROBE_USER_AGENT;
if (!agent) throw new Error('Set CRATE_PROBE_USER_AGENT to a versioned app name and maintainer contact.');
const groups = JSON.parse(await readFile(new URL('manifest.json', import.meta.url)));
if (groups.flatMap((group) => group[3]).length !== 100) throw new Error('Expected 100 recording targets.');
const base = 'https://musicbrainz.org/ws/2/';
const requests = [];
const nextStart = new Map();
const norm = (input = '') => input.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const quote = (input) => '"' + input.replace(/[“”]/g, '"').replace(/[’‘]/g, "'").replace(/…/g, '...').replace(/["\\]/g, '\\$&') + '"';
const creditMatches = (entity, artist) => entity['artist-credit']?.some(({ name, artist: credited }) =>
  [name, credited?.name].some((value) => norm(value) === norm(artist)));
function mb(path, params) {
  return base + path + '?' + new URLSearchParams({ fmt: 'json', ...params });
}
async function query(provider, url) {
  const wait = (nextStart.get(provider) ?? 0) - Date.now();
  if (wait > 0) await delay(wait);
  const start = Date.now();
  nextStart.set(provider, start + 1250);
  const entry = { provider, url };
  try {
    const response = await fetch(url, {
      headers: { 'User-Agent': agent, Accept: 'application/json' },
      signal: AbortSignal.timeout(15_000),
    });
    entry.status = response.status;
    if (response.status === 429 || response.status === 503) {
      const deadline = response.headers.get('retry-after');
      const cooldown = deadline && /^\d+$/.test(deadline) ? Number(deadline) * 1000 : Date.parse(deadline) - Date.now();
      if (cooldown > 60_000) throw new Error('Server requires a cooldown beyond this controlled run.');
      nextStart.set(provider, Math.max(nextStart.get(provider), Date.now() + Math.max(cooldown || 0, 4000)));
      entry.limit = response.headers.get('x-ratelimit-zone');
    }
    if (response.ok) return { status: entry.status, data: await response.json() };
    await response.body?.cancel();
    return { status: entry.status };
  } catch (error) {
    entry.error = error.cause?.code ?? error.message;
    if (error.message.startsWith('Server requires')) throw error;
    return { status: entry.error };
  } finally {
    entry.ms = Date.now() - start;
    requests.push(entry);
  }
}
const output = new URL('search.json', root);
const status = (value) => value?.status ?? 'not-requested';
async function search() {
  const searchGroup = async (group) => {
    const [cohort, artist, release, titles] = group;
    const result = await query('MusicBrainz', mb('release', {
      query: `release:${quote(release)} AND artist:${quote(artist)} AND status:official`, limit: '100',
    }));
    const matching = (result.data?.releases ?? []).filter((candidate) =>
      norm(candidate.title) === norm(release) && creditMatches(candidate, artist));
    return { cohort, artist, release, titles, status: status(result), hits: result.data?.count ?? null, candidates: matching };
  };
  let prior = [];
  if (process.argv.includes('--retry')) {
    const checkpoint = JSON.parse(await readFile(output, 'utf8'));
    prior = checkpoint.rows;
    requests.push(...checkpoint.requests);
  }
  const rows = [];
  for (const [index, group] of groups.entries()) {
    const previous = prior[index];
    const row = previous?.status === 200 ? previous : await searchGroup(group);
    console.error('search', row.artist, row.release, row.status, row.candidates.length);
    rows.push(row);
    await writeFile(output, JSON.stringify({ rows, requests }, null, 2));
  }
}

if (process.argv.includes('--search')) await search();

const detailsFile = new URL('details.json', root);
const evidenceInc = 'recordings+artist-credits+artist-rels+work-rels+recording-level-rels+work-level-rels+genres';
const genres = (entity) => (entity?.genres ?? []).map(({ name }) => name);
const getTracks = (edition) => (edition.media ?? []).flatMap(({ tracks }) => tracks ?? []);

function selectEditions(candidates) {
  const ordered = [...candidates].sort((a, b) =>
    (a.date || '9999').localeCompare(b.date || '9999') || a.id.localeCompare(b.id));
  const first = ordered[0];
  if (!first) return [];
  const second = ordered.find((edition) => edition.id !== first.id && edition.date && edition.date !== first.date)
    ?? ordered[1];
  return [first, second].filter(Boolean);
}

function summarizeTrack(recording, release, track) {
  const relations = recording.relations ?? [];
  const workRelations = relations.flatMap(({ work }) => work?.relations ?? []);
  const creditTypes = new Set(['performer', 'instrument', 'vocal', 'producer', 'composer', 'lyricist', 'writer', 'engineer', 'mix']);
  const artistRelations = relations.filter((relation) => relation['target-type'] === 'artist');
  return {
    recordingId: recording.id, editionId: release.id, date: release.date || null,
    displayTitle: track.title, length: recording.length ?? track.length ?? null,
    genre: genres(recording), editionGenre: genres(release),
    instruments: [...new Set(artistRelations.filter(({ type }) => type === 'instrument')
      .flatMap(({ attributes }) => attributes ?? []))],
    creditTypes: [...new Set([...artistRelations, ...workRelations]
      .filter(({ type }) => creditTypes.has(type)).map(({ type }) => type))],
    collaboratorLinks: artistRelations.length,
    live: relations.some(({ attributes }) => attributes?.includes('live')) ||
      release['release-group']?.['secondary-types']?.includes('Live') === true,
    work: relations.some(({ work }) => work?.id),
  };
}

async function detail() {
  const searchData = JSON.parse(await readFile(output, 'utf8'));
  const rows = [];
  const releaseRequestStats = [];
  for (const group of searchData.rows) {
    const editions = selectEditions(group.candidates);
    const loaded = [];
    for (const edition of editions) {
      const result = await query('MusicBrainz', mb('release/' + edition.id, { inc: evidenceInc }));
      releaseRequestStats.push({ id: edition.id, status: status(result) });
      if (result.data) loaded.push(result.data);
    }
    for (const title of group.titles) {
      const hits = loaded.flatMap((release) => getTracks(release)
        .filter((track) => track.recording?.id && [track.title, track.recording.title]
          .some((candidate) => norm(candidate) === norm(title)) &&
          (creditMatches(track, group.artist) || creditMatches(track.recording, group.artist) ||
            ((!track['artist-credit'] && !track.recording['artist-credit']) && creditMatches(release, group.artist))))
        .map((track) => summarizeTrack(track.recording, release, track)));
      const ids = [...new Set(hits.map(({ recordingId }) => recordingId))];
      const state = group.status !== 200 ? 'search-unavailable' : !editions.length ? 'release-unmatched'
        : !loaded.length ? 'edition-unavailable' : ids.length > 1 ? 'ambiguous'
        : ids.length === 0 ? 'track-unmatched' : loaded.length > 1 && hits.length > 1 ? 'corroborated' : 'single-edition';
      rows.push({
        cohort: group.cohort, artist: group.artist, release: group.release, title,
        search: group.status, indexedEditions: group.candidates.length,
        attemptedEditions: editions.length, checkedEditions: loaded.length,
        artistId: group.candidates[0]?.['artist-credit']?.[0]?.artist?.id, state, hits,
      });
    }
    console.error('detail', group.artist, group.release, loaded.length, '/', editions.length);
    await writeFile(detailsFile, JSON.stringify({ rows, releaseRequestStats, requests }, null, 2));
  }
}

const resolved = (row) => ['corroborated', 'single-edition'].includes(row.state);

async function acoustic(rows) {
  const ids = [...new Set(rows.filter(resolved).map(({ hits }) => hits[0].recordingId))];
  const measurements = {};
  for (const id of ids) {
    const result = await query('AcousticBrainz', 'https://acousticbrainz.org/api/v1/' + id + '/low-level');
    const data = result.data;
    measurements[id] = {
      status: status(result), bpm: data?.rhythm?.bpm ?? null,
      key: data?.tonal?.key_key ?? null, scale: data?.tonal?.key_scale ?? null,
      extractor: data?.metadata?.version?.essentia ?? null,
    };
  }
  return measurements;
}

async function artists(rows) {
  const ids = [...new Set(rows.filter(resolved).map(({ artistId }) => artistId).filter(Boolean))];
  const measurements = {};
  for (const id of ids) {
    const result = await query('MusicBrainz', mb('artist/' + id, { inc: 'artist-rels+genres' }));
    measurements[id] = {
      status: status(result), genres: genres(result.data),
      relationships: (result.data?.relations ?? []).filter((edge) => edge['target-type'] === 'artist').length,
    };
  }
  return measurements;
}

if (process.argv.includes('--detail')) await detail();
if (process.argv.includes('--enrich')) {
  const checkpoint = JSON.parse(await readFile(detailsFile, 'utf8'));
  const start = requests.length;
  const [audioEstimates, artistContext] = await Promise.all([acoustic(checkpoint.rows), artists(checkpoint.rows)]);
  await writeFile(new URL('enriched.json', root), JSON.stringify({ audioEstimates, artistContext, requests: requests.slice(start) }, null, 2));
}

if (process.argv.includes('--ambiguity')) {
  const start = requests.length;
  const checks = [
    ['Dire Straits', 'Money for Nothing'], ['Jason Isbell', 'Cover Me Up'],
    ['Buddy Guy', 'Mustang Sally'], ['Pearl Jam', 'Dark Matter'],
  ];
  const results = [];
  for (const [artist, title] of checks) {
    const result = await query('MusicBrainz', mb('recording', {
      query: `recording:${quote(title)} AND artist:${quote(artist)}`, limit: '25',
    }));
    const candidates = (result.data?.recordings ?? []).filter((recording) =>
      norm(recording.title) === norm(title) && creditMatches(recording, artist));
    results.push({
      artist, title, status: status(result), hits: result.data?.count ?? null,
      matches: candidates.map((candidate) => ({
        id: candidate.id, length: candidate.length, disambiguation: candidate.disambiguation,
      })),
    });
  }
  await writeFile(new URL('ambiguity.json', root), JSON.stringify({ results, requests: requests.slice(start) }, null, 2));
}
