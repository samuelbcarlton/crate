import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runWalt } from '../walt/engine.ts';
import { normalizeTerm } from '../walt/intent.ts';
import { libraryCatalog, libraryInstrumentOptions } from './catalog.ts';
import { emptyLibraryPreferences } from './contracts.ts';
import { libraryPreferenceSignals, parseWaltPreferenceSignals } from './preference-signals.ts';

const guitar = 'guitar';
const bbKing = 'dcb03ce3-67a5-4eb3-b2d1-2a12d93a38f3';
const regal = '15fb7b37-bde3-46cb-9bb9-6b96b68fce9e';
const straits = '00e80381-2362-485c-aa47-942ff63f0ac0';

test('preference context accepts only reference IDs, normalized credits, and closed payloads', () => {
  const valid = { artistIds: [bbKing], instruments: [guitar], comparisonWinners: [regal] };
  assert.deepEqual(parseWaltPreferenceSignals(valid, libraryCatalog), valid);
  assert.equal(parseWaltPreferenceSignals({ ...valid, comparisonWinners: ['synthetic:bough'] }, libraryCatalog), null);
  assert.equal(parseWaltPreferenceSignals({ ...valid, instruments: ['guessed instrument'] }, libraryCatalog), null);
  assert.equal(parseWaltPreferenceSignals({ ...valid, artistIds: [bbKing, bbKing] }, libraryCatalog), null);
  assert.equal(parseWaltPreferenceSignals({ ...valid, listeningHistory: ['private'] }, libraryCatalog), null);
});

test('larger saved preference lists project to a valid bounded payload', () => {
  const all = libraryInstrumentOptions.map(normalizeTerm);
  const signals = libraryPreferenceSignals({
    collections: [], comparisons: [], preferences: { ...emptyLibraryPreferences, instruments: [...all, ...all] },
  });
  assert.equal(signals.instruments.length, 12);
  assert.deepEqual(parseWaltPreferenceSignals(signals, libraryCatalog), signals);
});

test('comparison choices require opt-in and net positive wins; neutral pairs add no signal', () => {
  const state = {
    collections: [],
    comparisons: [
      { leftId: regal, rightId: straits, choice: 'left' as const },
      { leftId: straits, rightId: regal, choice: 'tie' as const },
      { leftId: straits, rightId: regal, choice: 'skip' as const },
    ],
    preferences: emptyLibraryPreferences,
  };
  assert.deepEqual(libraryPreferenceSignals(state).comparisonWinners, []);
  assert.deepEqual(libraryPreferenceSignals({
    ...state, preferences: { ...state.preferences, useComparisons: true },
  }).comparisonWinners, [regal]);
  assert.deepEqual(libraryPreferenceSignals({
    ...state, comparisons: [...state.comparisons, { leftId: regal, rightId: straits, choice: 'right' }],
    preferences: { ...state.preferences, useComparisons: true },
  }).comparisonWinners, []);
});

test('opted-in preferences break ties without overriding prompt and version constraints', async () => {
  const preferenceSignals = { artistIds: [bbKing], instruments: [guitar], comparisonWinners: [regal] };
  const baseline = await runWalt('Build 1 track', { catalog: libraryCatalog });
  assert.notEqual(baseline.proposal?.items[0]?.recording.id, regal);
  const personalized = await runWalt('Build 1 track', { catalog: libraryCatalog, preferenceSignals });
  const recommendation = personalized.proposal?.items[0];
  assert.equal(recommendation?.recording.id, regal);
  assert.ok(recommendation?.reasons.includes('Matches a saved artist preference'));
  assert.ok(recommendation?.reasons.includes('Matches a saved instrument preference'));
  assert.ok(recommendation?.reasons.includes('Preferred in your saved comparisons'));

  const explicit = await runWalt('Build 1 track by Dire Straits', { catalog: libraryCatalog, preferenceSignals });
  assert.equal(explicit.proposal?.items[0]?.recording.artist.value, 'Dire Straits');
  assert.ok(!explicit.proposal?.items[0]?.reasons.includes('Matches a saved artist preference'));

  const studio = await runWalt('Build a verified studio collection', { catalog: libraryCatalog, preferenceSignals });
  assert.ok(studio.proposal?.items.length);
  assert.ok(studio.proposal.items.every(({ recording }) => recording.version?.value === 'studio'));
});
