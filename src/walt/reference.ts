import frozen from '../intelligence/catalog.json' with { type: 'json' };
import type { CatalogRecording, Evidence } from '../intelligence/contracts.ts';
import editionPairs from './reference-editions.json' with { type: 'json' };

const regalEdition = '4c884d96-8e0e-34cf-8f75-b6db47687d5f';
const regalAlternate = '0364504e-544d-43c1-ae8b-8d905a48c0d6';
const regalArtist = 'dcb03ce3-67a5-4eb3-b2d1-2a12d93a38f3';
const brothersEdition = '42147fee-c976-45ab-bff6-70f603221eb2';
const brothersAlternate = '0ab9aaef-5fa3-48f6-b109-a596d1114ac9';

// Assigned positions on two MusicBrainz editions. See docs/walt-reference.md.
const regalTracks = [
  ['e87236ae-1a47-4646-b605-e5d6a7fe468e', 'Every Day I Have the Blues', 189133],
  ['3c82a9db-9c99-4787-bca6-6551ec01b6b1', 'Sweet Little Angel', 249640],
  ['18cfa4b0-61a1-4a11-a121-3df3cadeee52', "It's My Own Fault", 189333],
  ['865d01f9-4810-4543-83a4-eda236c1481a', 'How Blue Can You Get?', 214960],
  ['15fb7b37-bde3-46cb-9bb9-6b96b68fce9e', 'Please Love Me', 181000],
  ['928be528-cf7c-45af-8487-bb29711e8d65', 'You Upset Me Baby', 159173],
  ['6f01882b-b2ef-43a0-97ba-072ecbbf40a9', 'Worry, Worry', 383333],
  ['b10acd9e-78b1-4d5d-a737-f696efedbd9b', "Woke Up This Mornin'", 104466],
  ['555e061f-e281-4e64-962b-2f6948953f8a', 'You Done Lost Your Good Thing Now', 273160],
  ['20963dcb-4c15-4228-b8bc-2dd5b822a116', 'Help the Poor', 159000],
] as const;

const direStraitsIds = ['00e80381-2362-485c-aa47-942ff63f0ac0', '14aa051a-051f-4faf-8a08-ed46dc32c65b'];

const byId = new Map((frozen as readonly CatalogRecording[]).map((recording) => [recording.id, recording]));
const observedAt = '2026-12-26';
function assertion<T>(value: T, sourceId = regalEdition): Evidence<T> {
  return { value, provider: 'MusicBrainz', sourceId, license: 'CC0-1.0', observedAt, kind: 'catalog' };
}

export const referenceCatalog: readonly CatalogRecording[] = [
  ...direStraitsIds.map((id) => {
    const recording = byId.get(id);
    if (recording?.confidence !== 'corroborated') throw new Error('Missing corroborated recording.');
    return recording;
  }),
  ...regalTracks.map(([id, title, durationMs]): CatalogRecording => {
    const prior = byId.get(id);
    return {
      id, confidence: 'corroborated',
      title: assertion(title), artist: assertion('B.B. King'), artistId: assertion(regalArtist, regalArtist),
      release: assertion('Live at the Regal'), editionId: assertion(regalEdition), year: assertion(1965),
      version: assertion('live', id), durationMs: assertion(durationMs, id),
      bpm: prior?.bpm ?? null, key: prior?.key ?? null, instruments: prior?.instruments ?? null,
      relatedArtistIds: null, relatedRecordingIds: null,
    };
  }),
  ...editionPairs.flatMap((edition) => edition.tracks.map((track): CatalogRecording => {
    const prior = byId.get(track.id);
    const source = edition.primaryEdition;
    return {
      id: track.id,
      confidence: 'corroborated',
      title: assertion(track.title, source),
      artist: assertion(edition.artist, source),
      artistId: assertion(edition.artistId, edition.artistId),
      release: assertion(edition.release, source),
      editionId: assertion(source, source),
      year: assertion(edition.year, source),
      version: track.studio === null ? null : assertion('studio', track.id),
      durationMs: assertion(track.durationMs, source),
      bpm: prior?.bpm ?? null,
      key: prior?.key ?? null,
      instruments: prior?.instruments ?? null,
      relatedArtistIds: null,
      relatedRecordingIds: null,
    };
  })),
];

export const referenceIdentityEvidence: Readonly<Record<string, readonly string[]>> = Object.fromEntries([
  ...direStraitsIds.map((id) => [id, [brothersEdition, brothersAlternate]]),
  ...regalTracks.map(([id]) => [id, [regalEdition, regalAlternate]]),
  ...editionPairs.flatMap(({ primaryEdition, alternateEdition, tracks }) =>
    tracks.map(({ id }) => [id, [primaryEdition, alternateEdition]])),
]);
