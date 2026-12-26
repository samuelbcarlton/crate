// A bounded follow-up against public metadata. It consumes the previous pilot's release anchors.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { setTimeout as wait } from 'node:timers/promises';

const [priorDir, outputDir = '.probe/catalog/followup'] = process.argv.slice(2);
const agent = process.env.CRATE_PROBE_USER_AGENT;
if (!agent || !priorDir) throw new Error('Pass the prior pilot checkpoint directory and set CRATE_PROBE_USER_AGENT.');
const read = async (dir, name) => JSON.parse(await readFile(resolve(dir, name), 'utf8'));
const [search, prior, enriched] = await Promise.all([
  read(priorDir, 'search.json'), read(priorDir, 'details.json'), read(priorDir, 'enriched.json'),
]);
const attempted = new Set(prior.releaseRequestStats.map(({ id }) => id));
const norm = (text = '') => (text ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const credits = (item) => item['artist-credit'] ?? [];
const matchesArtist = (item, artist) =>
  credits(item).some((entry) => [entry.name, entry.artist?.name].some((name) => norm(name) === norm(artist)));
const metadataRoot = 'https://musicbrainz.org/ws/2/';
const acousticRoot = 'https://acousticbrainz.org/api/v1/';
const nextRequest = new Map();
const requests = [];
const started = performance.now();
const observed = new Date().toISOString().slice(0, 10);
const details = { observed, rows: [], releaseRequestStats: [], requests };
await mkdir(outputDir, { recursive: true });
const write = (name, value) => writeFile(resolve(outputDir, name), JSON.stringify(value, null, 2) + '\n');

async function get(provider, url, events) {
  const cooldown = (nextRequest.get(provider) ?? 0) - performance.now();
  if (cooldown > 0) await wait(cooldown);
  const requestStart = performance.now();
  nextRequest.set(provider, requestStart + 1_250);
  const entry = { provider, url };
  try {
    const response = await fetch(url, { headers: { 'User-Agent': agent, Accept: 'application/json' }, signal: AbortSignal.timeout(15_000) });
    entry.status = response.status;
    if (entry.status === 429 || entry.status === 503) {
      const retry = response.headers.get('retry-after');
      const retryMs = retry && /^\d+$/.test(retry) ? Number(retry) * 1_000 : Date.parse(retry) - Date.now();
      entry.limit = response.headers.get('x-ratelimit-zone');
      nextRequest.set(provider, Math.max(nextRequest.get(provider), performance.now() + Math.max(retryMs || 0, 4_000)));
      if (retryMs > 60_000) return { status: 'cooldown-deferred' };
    }
    if (!response.ok) {
      await response.body?.cancel();
      return entry;
    }
    return { status: entry.status, data: await response.json() };
  } catch (error) {
    entry.error = error.cause?.code ?? error.name;
    return { status: entry.error };
  } finally {
    entry.ms = Math.round(performance.now() - requestStart);
    events.push(entry);
  }
}

function remasterMention(edition) {
  return /remaster/i.test(edition.disambiguation ?? '');
}

function mayReplaceEdition(edition) {
  return !attempted.has(edition.id) && !remasterMention(edition) &&
    !/remix|deluxe|karaoke|anniversary|5\.1|surround|instrumental|bonus/i.test(edition.disambiguation ?? '');
}

function crosscheck(groups) {
  const rows = [];
  for (const group of groups) {
    const suitable = group.candidates.filter(mayReplaceEdition);
    const selected = suitable.sort((left, right) => (left.date || '9999').localeCompare(right.date || '9999') || left.id.localeCompare(right.id))[0];
    if (selected) rows.push({ group, selected, remaster: false });
  }
  // Explicitly indexed, independently chosen remasters. Do not fall back to an unmarked edition.
  const remasterGroups = ['Brothers in Arms', 'Music From Big Pink', 'Second Helping'];
  for (const release of remasterGroups) {
    const group = groups.find((candidate) => candidate.release === release);
    const selected = group?.candidates.find((edition) => !attempted.has(edition.id) && remasterMention(edition));
    if (selected) rows.push({ group, selected, remaster: true });
  }
  return rows;
}

const identities = new Map(prior.rows.map((row) => [JSON.stringify([row.artist, row.release, row.title]), row]));
const blockedProviders = new Set();
for (const { group, selected, remaster } of crosscheck(search.rows)) {
  const queryString = new URLSearchParams({ fmt: 'json', inc: 'recordings+artist-credits+release-groups+artist-rels+recording-rels+recording-level-rels' });
  const result = blockedProviders.has('MusicBrainz') ? { status: 'cooldown-deferred' }
    : await get('MusicBrainz', `${metadataRoot}release/${selected.id}?${queryString}`, requests);
  if (result.status === 'cooldown-deferred') blockedProviders.add('MusicBrainz');
  details.releaseRequestStats.push({ id: selected.id, status: result.status });
  const edition = result.data;
  const tracks = (edition?.media ?? []).flatMap(({ tracks }) => tracks ?? []);
  for (const title of group.titles) {
    const previous = identities.get(JSON.stringify([group.artist, group.release, title]));
    const matching = tracks.filter((track) =>
      track.recording?.id && norm(track.title) === norm(title) &&
      (matchesArtist(track, group.artist) || matchesArtist(track.recording, group.artist) ||
        (!credits(track).length && !credits(track.recording).length && matchesArtist(edition, group.artist))));
    const distinct = new Set(matching.map((track) => track.recording.id));
    const matched = distinct.size === 1 ? matching[0] : null;
    const oldId = ['single-edition', 'corroborated'].includes(previous?.state) ? previous.hits[0].recordingId : null;
    let state = edition ? distinct.size > 1 ? 'ambiguous' : !matched ? 'track-unmatched' : 'single-edition' : 'edition-unavailable';
    if (matched && !remaster && oldId) state = oldId === matched.recording.id ? 'corroborated' : 'ambiguous';
    const performer = matched && (credits(matched.recording)[0] ?? credits(matched)[0] ?? credits(edition)[0]);
    const live = edition?.['release-group']?.['secondary-types']?.includes('Live') ||
      matched?.recording.relations?.some((edge) => edge.attributes?.includes('live'));
    details.rows.push({
      title, release: group.release, artist: group.artist, cohort: remaster ? 'remaster' : group.cohort,
      evidenceCredits: performer?.name ?? performer?.artist?.name ?? group.artist,
      artistId: performer?.artist?.id ?? null, state, previousId: oldId,
      evidenceEditionId: selected.id, observedAt: observed,
      hits: matching.map((track) => ({
        recordingId: track.recording.id, editionId: edition.id, displayTitle: track.title,
        date: edition.date || '', length: track.recording.length ?? track.length ?? null,
        lengthBasis: track.recording.length != null ? 'recording' : 'edition',
        version: remaster ? 'remaster' : live ? 'live' : null, live: Boolean(live),
        relatedRecordingIds: (track.recording.relations ?? [])
          .filter((edge) => edge['target-type'] === 'recording' && edge.recording?.id)
          .map((edge) => edge.recording.id),
        instruments: [...new Set((track.recording.relations ?? [])
          .filter((edge) => edge['target-type'] === 'artist' && edge.type === 'instrument')
          .flatMap((edge) => edge.attributes ?? []))],
      })),
    });
  }
  await write('details.json', details);
}

const acousticEvents = [];
const audioEstimates = { ...enriched.audioEstimates };
const candidates = details.rows.filter((row) => ['single-edition', 'corroborated'].includes(row.state));
for (const id of new Set(candidates.map(({ hits }) => hits[0].recordingId))) {
  if (audioEstimates[id]?.status === 200) {
    audioEstimates[id] = { ...audioEstimates[id], observedAt: audioEstimates[id].observedAt ?? enriched.observed ?? '2026-12-25' };
    continue;
  }
  if (blockedProviders.has('AcousticBrainz')) break;
  const result = await get('AcousticBrainz', `${acousticRoot}${id}/low-level`, acousticEvents);
  if (result.status === 'cooldown-deferred') blockedProviders.add('AcousticBrainz');
  audioEstimates[id] = {
    status: result.status, observedAt: observed, bpm: result.data?.rhythm?.bpm ?? null,
    key: result.data?.tonal?.key_key ?? null, scale: result.data?.tonal?.key_scale ?? null,
    extractor: result.data?.metadata?.version?.essentia ?? null,
  };
  await write('enriched.json', { observed, audioEstimates, requests: acousticEvents });
}
await write('enriched.json', { observed, audioEstimates, requests: acousticEvents, elapsedMs: Math.round(performance.now() - started) });
console.log(JSON.stringify({
  releaseStatuses: Object.fromEntries(Object.entries(Object.groupBy(details.releaseRequestStats, ({ status }) => status)).map(([status, value]) => [status, value.length])),
  rows: details.rows.length,
  matches: candidates.length,
  requestCount: requests.length + acousticEvents.length,
  elapsedMs: Math.round(performance.now() - started),
}, null, 2));
