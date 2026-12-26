import { readFile } from 'node:fs/promises';
import { exampleRequests } from '../../src/intelligence/examples.ts';
import { buildCollection, rankCatalog } from '../../src/intelligence/rank.ts';

const catalog = JSON.parse(await readFile(new URL('../../src/intelligence/catalog.json', import.meta.url), 'utf8'));
const examples = exampleRequests(catalog).map(({ label, request }) => {
  const result = buildCollection(rankCatalog(catalog, request), request.durationLimitMs);
  return {
    label, request, durationMs: result.durationMs,
    items: result.items.map(({ recording, score, reasons, evidenceIds }) => ({
      id: recording.id, title: recording.title.value, artist: recording.artist.value,
      score, reasons, evidenceIds,
    })),
  };
});
console.log(JSON.stringify(examples, null, 2));
