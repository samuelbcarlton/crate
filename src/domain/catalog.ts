import type { Field, Recording } from './contracts.ts';

type Details = {
  year: number | null;
  bpm: number | null;
  key: string | null;
  instruments: readonly string[] | null;
  tags: readonly string[];
};

function field<T>(recordingId: string, name: string, value: T): Field<T> {
  return Object.freeze({
    value,
    evidence: Object.freeze({
      id: `fictional:${recordingId}:${name}`,
      source: 'Crate fictional catalog',
      kind: 'fictional',
      note: 'Authored for this demonstration. No real recording or credits are represented.',
    }),
  });
}

function entry(
  id: string,
  workId: string,
  artist: string,
  title: string,
  release: string,
  version: 'studio' | 'live',
  details: Details,
): Recording {
  return Object.freeze({
    id,
    workId,
    artist: field(id, 'artist', artist),
    title: field(id, 'title', title),
    release: field(id, 'release', release),
    version: field(id, 'version', version),
    year: details.year === null ? null : field(id, 'year', details.year),
    bpm: details.bpm === null ? null : field(id, 'bpm', details.bpm),
    key: details.key === null ? null : field(id, 'key', details.key),
    instruments: details.instruments === null
      ? null
      : field(id, 'instruments', Object.freeze([...details.instruments])),
    tags: field(id, 'tags', Object.freeze([...details.tags])),
  });
}

const stock = [
  entry('dry-creek-studio', 'dry-creek', 'The Wren County Line', 'Dry Creek Mercy', 'Tin Roof Weather', 'studio', {
    year: 1977, bpm: 93, key: 'A major', instruments: ['Slide guitar', 'Piano'], tags: ['Loose groove', 'Backroads'],
  }),
  entry('dry-creek-live', 'dry-creek', 'The Wren County Line', 'Dry Creek Mercy', 'Saturday at the Grange', 'live', {
    year: 1982, bpm: null, key: 'A major', instruments: ['Slide guitar', 'Organ'], tags: ['Loose groove', 'Long jam'],
  }),
  entry('south-of-sable', 'south-of-sable', 'The Wren County Line', 'South of Sable', 'Tin Roof Weather', 'studio', {
    year: 1977, bpm: 107, key: 'E major', instruments: ['Slide guitar', 'Bass'], tags: ['Backroads', 'Loose groove'],
  }),
  entry('tin-roof-reprise', 'tin-roof-reprise', 'The Wren County Line', 'Tin Roof Reprise', 'Tin Roof Weather', 'studio', {
    year: 1977, bpm: null, key: null, instruments: ['Piano', 'Acoustic guitar'], tags: ['Slow burn', 'Backroads'],
  }),
  entry('signal-at-dusk', 'signal-at-dusk', 'June Harlowe', 'Signal at Dusk', 'After the Last Train', 'studio', {
    year: 1981, bpm: 76, key: 'D minor', instruments: ['Piano', 'Brush drums'], tags: ['After hours', 'Slow burn'],
  }),
  entry('hickory-street', 'hickory-street', 'June Harlowe', 'Hickory Street', 'After the Last Train', 'studio', {
    year: 1981, bpm: 85, key: null, instruments: ['Piano', 'Bass'], tags: ['After hours', 'Loose groove'],
  }),
  entry('train-window', 'train-window', 'June Harlowe', 'Train Window Letter', 'After the Last Train', 'studio', {
    year: 1981, bpm: null, key: null, instruments: ['Acoustic guitar', 'Pedal steel'], tags: ['After hours', 'Story song'],
  }),
  entry('blue-lantern', 'blue-lantern', 'Calder & the Night Shift', 'Blue Lantern', 'Second Light', 'studio', {
    year: 1978, bpm: 88, key: 'G minor', instruments: ['Organ', 'Electric guitar'], tags: ['Slow burn', 'After hours'],
  }),
  entry('brass-tacks', 'brass-tacks', 'Calder & the Night Shift', 'Brass Tacks', 'Second Light', 'studio', {
    year: 1978, bpm: 116, key: 'C minor', instruments: ['Organ', 'Horns'], tags: ['Loose groove', 'Bright lift'],
  }),
  entry('most-of-midnight', 'most-of-midnight', 'Calder & the Night Shift', 'Most of Midnight', 'Live at the Lantern', 'live', {
    year: 1983, bpm: null, key: null, instruments: ['Organ', 'Electric guitar'], tags: ['Long jam', 'After hours'],
  }),
  entry('bow-of-the-river', 'bow-of-the-river', 'Hollis Vale', 'Bow of the River', 'High Water Mark', 'studio', {
    year: 1974, bpm: 82, key: 'D major', instruments: ['Acoustic guitar', 'Fiddle'], tags: ['Backroads', 'Story song'],
  }),
  entry('change-for-the-ferry', 'change-for-the-ferry', 'Hollis Vale', 'Change for the Ferry', 'High Water Mark', 'studio', {
    year: 1974, bpm: 99, key: 'G major', instruments: ['Acoustic guitar', 'Pedal steel'], tags: ['Story song', 'Bright lift'],
  }),
  entry('high-water-reel', 'high-water-reel', 'Hollis Vale', 'High Water Reel', 'July at Harrow Hall', 'live', {
    year: 1979, bpm: null, key: null, instruments: ['Fiddle', 'Mandolin'], tags: ['Bright lift', 'Long jam'],
  }),
  entry('paper-plane-town', 'paper-plane-town', 'The Cedar Signals', 'Paper Plane Town', 'Spare Rooms', 'studio', {
    year: 1984, bpm: 109, key: 'C major', instruments: ['Electric guitar', 'Bass'], tags: ['Bright lift', 'Loose groove'],
  }),
  entry('rooms-with-no-number', 'rooms-with-no-number', 'The Cedar Signals', 'Rooms With No Number', 'Spare Rooms', 'studio', {
    year: 1984, bpm: 71, key: 'E minor', instruments: null, tags: ['After hours', 'Slow burn'],
  }),
  entry('moss-on-the-speaker', 'moss-on-the-speaker', 'The Cedar Signals', 'Moss on the Speaker', 'Spare Rooms', 'studio', {
    year: 1984, bpm: null, key: null, instruments: ['Organ', 'Pedal steel'], tags: ['Slow burn', 'Long jam'],
  }),
  entry('gold-at-the-curb', 'gold-at-the-curb', 'Ruthie Flint', 'Gold at the Curb', 'Porchlight Tapes', 'studio', {
    year: 1980, bpm: 98, key: 'B major', instruments: ['Piano', 'Horns'], tags: ['Bright lift', 'Story song'],
  }),
  entry('coffee-and-change', 'coffee-and-change', 'Ruthie Flint', 'Coffee and Change', 'Porchlight Tapes', 'studio', {
    year: 1980, bpm: 86, key: 'F major', instruments: ['Piano', 'Brush drums'], tags: ['Loose groove', 'Story song'],
  }),
  entry('lights-down-in-lyle', 'lights-down-in-lyle', 'Ruthie Flint', 'Lights Down in Lyle', 'Porchlight Tapes', 'studio', {
    year: 1980, bpm: null, key: null, instruments: ['Acoustic guitar', 'Brush drums'], tags: ['After hours', 'Story song'],
  }),
  entry('sugar-maple-run', 'sugar-maple-run', 'Parker Switchyard', 'Sugar Maple Run', 'Milepost Waltz', 'studio', {
    year: 1983, bpm: 104, key: 'D major', instruments: ['Mandolin', 'Slide guitar'], tags: ['Backroads', 'Bright lift'],
  }),
  entry('milepost-waltz', 'milepost-waltz', 'Parker Switchyard', 'Milepost Waltz', 'Milepost Waltz', 'studio', {
    year: 1983, bpm: 72, key: null, instruments: ['Fiddle', 'Pedal steel'], tags: ['Backroads', 'Slow burn'],
  }),
  entry('green-ink-hours', 'green-ink-hours', 'Parker Switchyard', 'Green Ink Hours', 'Stockroom Session', 'live', {
    year: null, bpm: null, key: null, instruments: null, tags: ['After hours', 'Long jam'],
  }),
] as const;

export const sourceRecordings: readonly Recording[] = Object.freeze([...stock, stock[4]]);
const byId = new Map<string, Recording>();
const duplicates = new Set<string>();

for (const recording of sourceRecordings) {
  if (byId.has(recording.id)) duplicates.add(recording.id);
  else byId.set(recording.id, recording);
}

export const recordings: readonly Recording[] = Object.freeze([...byId.values()]);
export const duplicateIds: readonly string[] = Object.freeze([...duplicates]);

export function getRecording(id: string): Recording | undefined {
  return byId.get(id);
}
