import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';

const agent = process.env.CRATE_PROBE_USER_AGENT;
if (!agent) throw new Error('Set CRATE_PROBE_USER_AGENT to a descriptive name, version and maintainer contact URL or email.');
const sample = JSON.parse(await readFile(new URL('./sample.json', import.meta.url), 'utf8'));
const directory = new URL('../.probe/', import.meta.url);
const listenBrainzOnly = process.argv.includes('--listenbrainz-only');
const prior = listenBrainzOnly || process.argv.includes('--retry')
  ? JSON.parse(await readFile(new URL('results.json', directory), 'utf8')) : null;
await mkdir(directory, { recursive: true });
const started = new Date().toISOString();
const rows = listenBrainzOnly ? prior.rows : [];
const requests = prior?.requests ?? [];
const mb = 'https://musicbrainz.org/ws/2/';
const ab = 'https://acousticbrainz.org/api/v1/';
const lb = 'https://api.listenbrainz.org/1/';
const lastStart = new Map();
const run = promisify(execFile);
const number = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : null);

async function fetchListenBrainz(url, options) {
  // curl also works in environments where Node cannot resolve the provider host.
  const args = ['--silent', '--show-error', '--max-time', '20', '--user-agent', agent,
    '--header', 'Accept: application/json', '--write-out', '\n%{http_code}\n%header{retry-after}'];
  if (options.body) args.push('--header', 'Content-Type: application/json', '--data-binary', options.body);
  const { stdout } = await run('curl', [...args, url], { maxBuffer: 1024 * 1024 });
  const retryStart = stdout.lastIndexOf('\n');
  const statusStart = stdout.lastIndexOf('\n', retryStart - 1);
  const status = Number(stdout.slice(statusStart + 1, retryStart));
  return new Response(stdout.slice(0, statusStart), {
    status, headers: { 'retry-after': stdout.slice(retryStart + 1) },
  });
}

async function query(provider, url, options = {}, retry = true) {
  const wait = (lastStart.get(provider) ?? 0) + 1150 - Date.now();
  if (wait > 0) await delay(wait);
  lastStart.set(provider, Date.now());
  const entry = { provider, url };
  try {
    const response = provider === 'ListenBrainz' ? await fetchListenBrainz(url, options) : await fetch(url, {
      ...options, signal: AbortSignal.timeout(20000),
      headers: { 'User-Agent': agent, Accept: 'application/json', ...options.headers },
    });
    entry.status = response.status;
    entry.zone = response.headers.get('x-ratelimit-zone') ?? undefined;
    if (response.status === 429 || response.status === 503) {
      const header = response.headers.get('retry-after');
      await response.body?.cancel();
      const retryMs = header && /^\d+$/.test(header) ? Number(header) * 1000 : Date.parse(header) - Date.now();
      // Pause or stop rather than exceed the service's retry window.
      if (retryMs > 60000) throw new Error('Provider backoff exceeds run budget');
      await delay(Math.max(6500, retryMs || 0));
      if (retry) return query(provider, url, options, false);
      return { status: entry.status };
    }
    if (!response.ok) {
      await response.body?.cancel();
      return { status: entry.status };
    }
    return { status: entry.status, data: await response.json() };
  } catch (error) {
    entry.error = error.cause?.code ?? error.message;
    if (entry.error === 'Provider backoff exceeds run budget') throw error;
    return { status: entry.status, error: entry.error };
  } finally {
    requests.push(entry);
  }
}

function musicBrainz(path, parameters) {
  return query('MusicBrainz', mb + path + '?' + new URLSearchParams({ fmt: 'json', ...parameters }));
}

function normalize(text = '') {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function exact(value) {
  return '"' + value.replace(/["\\]/g, '\\$&') + '"';
}

async function inspectMusicBrainz() {
  for (const [artist, title, release, cohort] of sample) {
    const previous = prior?.rows.find((row) => row.artist === artist && row.title === title && row.release === release);
    if (previous?.searchStatus === 200 && (previous.candidates.length !== 1 ||
        (previous.lookupStatus === 200 && (!previous.mb.workId || previous.workStatus === 200)))) {
      rows.push(previous);
      continue;
    }
    const result = await musicBrainz('recording', {
      query: `recording:${exact(title)} AND artist:${exact(artist)} AND release:${exact(release)}`,
      limit: '25',
    });
    const candidates = (result.data?.recordings ?? []).filter((recording) =>
      normalize(recording.title) === normalize(title) &&
      recording['artist-credit']?.some((credit) =>
        [credit.name, credit.artist?.name, recording['artist-credit-phrase']]
          .some((name) => normalize(name) === normalize(artist))) &&
      recording.releases?.some((edition) => normalize(edition.title) === normalize(release)));
    const row = { artist, title, release, cohort, searchStatus: result.status ?? result.error,
      hits: result.data?.count ?? null,
      candidates: candidates.map((candidate) => ({ id: candidate.id, length: candidate.length,
        disambiguation: candidate.disambiguation, credit: candidate['artist-credit'],
        date: candidate['first-release-date'], score: candidate.score })),
    };
    if (row.searchStatus !== 200 && previous?.searchStatus === 200) {
      rows.push(previous);
      continue;
    }
    rows.push(row);
    console.error(artist, title, row.searchStatus, candidates.length);
    if (candidates.length !== 1) continue;
    row.id = candidates[0].id;
    if (previous?.id === row.id) {
      row.ab = previous.ab;
      row.lb = previous.lb;
    }
    const lookup = await musicBrainz('recording/' + row.id, {
      inc: 'artist-credits+isrcs+releases+genres+tags+artist-rels+work-rels+url-rels',
    });
    row.lookupStatus = lookup.status ?? lookup.error;
    const record = lookup.data;
    if (!record) {
      if (previous?.id === row.id && previous.lookupStatus === 200) {
        row.lookupStatus = previous.lookupStatus;
        row.workStatus = previous.workStatus;
        row.mb = previous.mb;
      }
      continue;
    }
    const relations = record.relations ?? [];
    const artists = relations.filter((relation) => relation['target-type'] === 'artist');
    const work = relations.find((relation) => relation.type === 'performance' && relation.work?.id);
    const searchEdition = candidates[0].releases.find((edition) => normalize(edition.title) === normalize(release));
    row.mb = {
      duration: number(record.length), isrcs: record.isrcs?.length ?? 0,
      firstRelease: record['first-release-date'] || null,
      targetEditionDate: searchEdition.date || null, markedLive: Boolean(work?.attributes?.includes('live')),
      releaseCount: record.releases?.length ?? 0, genres: record.genres?.length ?? 0,
      tags: record.tags?.length ?? 0, artistRoles: [...new Set(artists.map((relation) => relation.type))],
      instruments: [...new Set(artists.filter((relation) => relation.type === 'instrument').flatMap((relation) => relation.attributes ?? []))],
      recordingDate: artists.find((relation) =>
        ['recording', 'instrument', 'vocal', 'performer'].includes(relation.type) && relation.begin)?.begin ?? null,
      workId: work?.work.id ?? null, externalLinks: relations.filter((relation) => relation.url).length,
    };
    if (!row.mb.workId) continue;
    const detail = await musicBrainz('work/' + row.mb.workId, { inc: 'artist-rels' });
    row.workStatus = detail.status ?? detail.error;
    if (detail.data) row.mb.writingRoles = [...new Set((detail.data.relations ?? [])
      .filter((relation) => ['composer', 'lyricist', 'writer'].includes(relation.type) && relation.artist)
      .map((relation) => relation.type))];
  }
}

async function inspectAcoustics() {
  for (const row of rows.filter(({ id }) => id)) {
    if ([200, 404].includes(row.ab?.lowStatus) && [200, 404].includes(row.ab?.highStatus)) continue;
    const low = await query('AcousticBrainz', ab + row.id + '/low-level');
    const high = await query('AcousticBrainz', ab + row.id + '/high-level');
    const classifiers = high.data?.highlevel ?? {};
    row.ab = {
      lowStatus: low.status ?? low.error, highStatus: high.status ?? high.error,
      bpm: number(low.data?.rhythm?.bpm),
      key: low.data?.tonal?.key_key ?? null, scale: low.data?.tonal?.key_scale ?? null,
      timeSignature: number(low.data?.rhythm?.time_signature),
      averageLoudness: number(low.data?.lowlevel?.average_loudness),
      danceability: number(low.data?.rhythm?.danceability),
      moodClassifiers: Object.keys(classifiers).filter((key) => key.startsWith('mood_')),
      genreClassifiers: Object.keys(classifiers).filter((key) => key.startsWith('genre_')),
      timbreClassifier: Object.hasOwn(classifiers, 'timbre'),
    };
  }
}

async function inspectPopularity() {
  const ids = rows.map(({ id }) => id).filter(Boolean);
  if (!ids.length) return {};
  const result = await query('ListenBrainz', lb + 'popularity/recording', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ recording_mbids: ids }),
  });
  if (Array.isArray(result.data)) {
    const counts = new Map(result.data.map((recording) => [recording.recording_mbid, recording]));
    for (const row of rows.filter(({ id }) => id)) {
      const recording = counts.get(row.id);
      row.lb = { listens: number(recording?.total_listen_count), listeners: number(recording?.total_user_count) };
    }
  }
  const artistId = rows.find((row) => row.id && row.candidates[0].credit?.[0]?.artist?.id)?.candidates[0].credit[0].artist.id;
  if (!artistId) return { popularityStatus: result.status ?? result.error };
  const radio = await query('ListenBrainz', lb + 'lb-radio/artist/' + artistId + '?' + new URLSearchParams({
    mode: 'medium', max_recordings_per_artist: '3', max_similar_artists: '2', pop_begin: '0', pop_end: '100',
  }));
  return { popularityStatus: result.status ?? result.error, radioStatus: radio.status ?? radio.error,
    radioCount: Array.isArray(radio.data?.recordings) ? radio.data.recordings.length :
      Array.isArray(radio.data) ? radio.data.length : radio.data && typeof radio.data === 'object'
        ? Object.values(radio.data).flat().filter((item) => item?.recording_mbid).length : null, radioKeys: Object.keys(radio.data ?? {}), artistId };
}

if (!listenBrainzOnly) await inspectMusicBrainz();
const [, discovery] = await Promise.all([
  listenBrainzOnly ? Promise.resolve() : inspectAcoustics(), inspectPopularity(),
]);
await writeFile(new URL('results.json', directory), JSON.stringify({
  started: prior?.started ?? started, finished: new Date().toISOString(), rows, discovery, requests,
}, null, 2) + '\n');
