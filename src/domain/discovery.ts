import { getRecording, recordings } from './catalog.ts';
import type { Field, Recommendation, Recording, ShopState, WaltReply, WaltTopic } from './contracts.ts';

const areas = [
  { name: 'tags', weight: 1 },
  { name: 'instruments', weight: 0.75 },
] as const;

type Signal = { weight: number; label: string; evidenceId: string };

function features(name: string, field: Field<readonly string[]>): Map<string, string> {
  return new Map(field.value.map((label) => [`${name}:${label.toLowerCase()}`, label]));
}

function preferences(state: ShopState): Map<string, number> {
  const weights = new Map<string, number>();

  for (const { leftId, rightId, choice } of state.comparisons) {
    if (choice === 'tie' || choice === 'skip') continue;
    const preferred = getRecording(choice === 'left' ? leftId : rightId);
    const other = getRecording(choice === 'left' ? rightId : leftId);
    if (!preferred || !other) continue;

    for (const { name, weight } of areas) {
      const winner = preferred[name];
      const loser = other[name];
      if (!winner || !loser) continue;
      const liked = features(name, winner);
      const passed = features(name, loser);

      for (const key of liked.keys()) {
        if (!passed.has(key)) weights.set(key, (weights.get(key) ?? 0) + weight);
      }
      for (const key of passed.keys()) {
        if (!liked.has(key)) weights.set(key, (weights.get(key) ?? 0) - weight);
      }
    }
  }

  return weights;
}

function observedSignals(recording: Recording, weights: ReadonlyMap<string, number>): Signal[] {
  const signals: Signal[] = [];
  for (const { name } of areas) {
    const field = recording[name];
    if (!field) continue;
    for (const [key, label] of features(name, field)) {
      const weight = weights.get(key) ?? 0;
      if (weight !== 0) signals.push({ label, weight, evidenceId: field.evidence.id });
    }
  }
  return signals;
}

function catalogPick(
  recording: Recording, reason: string, ...fields: readonly (Field<unknown> | null)[]
): Recommendation {
  const evidenceIds = fields.flatMap((field) => field ? [field.evidence.id] : []);
  return { recording, score: 0, reasons: [reason], evidenceIds };
}

export function recommend(state: ShopState): readonly Recommendation[] {
  const weights = preferences(state);
  const compared = new Set(state.comparisons
    .filter(({ choice }) => choice === 'left' || choice === 'right')
    .flatMap(({ leftId, rightId }) => [leftId, rightId]));
  const fresh = recordings.filter(({ id }) => !compared.has(id));
  const candidates = fresh.length > 0 ? fresh : recordings;
  const total = [...weights.values()].reduce((sum, weight) => sum + Math.abs(weight), 0);
  const ranked: Recommendation[] = [];

  if (total > 0) {
    for (const recording of candidates) {
      const signals = observedSignals(recording, weights);
      const score = signals.reduce((sum, signal) => sum + signal.weight, 0) / total;
      if (score <= 0) continue;
      ranked.push({
        recording,
        score,
        reasons: signals.map(({ label, weight }) =>
          weight > 0 ? `${label} appeared more often in your picks` : `${label} appeared more often in tracks you passed`),
        evidenceIds: [...new Set(signals.map(({ evidenceId }) => evidenceId))],
      });
    }
  }

  if (ranked.length === 0) {
    return candidates.slice(0, 6).map((recording) =>
      catalogPick(recording, 'Browse this recording from the shop’s fictional catalog', recording.title));
  }

  return ranked.sort((a, b) => {
    if (a.score !== b.score) return b.score - a.score;
    if (a.recording.id === b.recording.id) return 0;
    return a.recording.id < b.recording.id ? -1 : 1;
  }).slice(0, 6);
}

function describeArrangement({ recording }: Recommendation): string {
  const instruments = recording.instruments?.value.join(' and ').toLowerCase();
  return instruments ? `“${recording.title.value}” for ${instruments}` : `“${recording.title.value}”`;
}

export function simulateWalt(topic: WaltTopic, state: ShopState): WaltReply {
  switch (topic) {
    case 'deep-cuts': {
      const picks = ['tin-roof-reprise', 'moss-on-the-speaker'].flatMap((id) => {
        const recording = getRecording(id);
        return recording ? [catalogPick(recording, 'A slow burn tucked into the studio bin', recording.tags, recording.instruments)] : [];
      });
      return {
        mode: 'simulation',
        message: picks.length
          ? `I’d start a little deeper in the bins. Try ${picks.map(describeArrangement).join(', then ')}.`
          : 'I’m short on details for that shelf today.',
        picks,
      };
    }
    case 'live': {
      const picks = recordings.filter((recording) => recording.version.value === 'live').slice(0, 3)
        .map((recording) => catalogPick(
          recording, 'Live version in the shop catalog', recording.version, recording.release, recording.instruments,
        ));
      return {
        mode: 'simulation',
        message: picks[0]
          ? `Try the take from ${picks[0].recording.release.value}, ${describeArrangement(picks[0])}. I’d put it next to the studio take.`
          : 'The live bin is thin today.',
        picks,
      };
    }
    case 'connections': {
      const picks = recordings.filter(({ workId }) => workId === 'dry-creek')
        .map((recording) => catalogPick(
          recording, 'Two takes of the same song to compare', recording.title, recording.version, recording.instruments,
        ));
      return {
        mode: 'simulation',
        message: picks.length > 1
          ? `Here’s how two takes can change a song. Compare ${picks.map(describeArrangement).join(', then ')}.`
          : 'I need two documented takes for that comparison.',
        picks,
      };
    }
    case 'my-picks': {
      const picks = recommend(state).slice(0, 3);
      const tailored = picks.some(({ score }) => score > 0);
      return {
        mode: 'simulation',
        message: tailored
          ? 'A few more from the bins, based on what you chose in the booth. I’ve left the details with each one.'
          : 'Here are a few to get you started. Give me a couple of picks in the booth and I’ll look for a thread.',
        picks,
      };
    }
  }
}
