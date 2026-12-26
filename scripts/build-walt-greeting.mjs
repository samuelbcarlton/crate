import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const art = new URL('../public/after-hours/', import.meta.url);
const crop = { left: 405, top: 64, width: 51, height: 55 };
const source = await sharp(fileURLToPath(new URL('room.webp', art)))
  .extract(crop).removeAlpha().raw().toBuffer();
const nod = [0, 1, 2, 2, 1, 0];
const stripWidth = crop.width * nod.length;
const channels = 3;
const strip = Buffer.alloc(stripWidth * crop.height * 4);

for (const [frame, depth] of nod.entries()) {
  for (let y = 0; y < crop.height; y++) {
    for (let x = 0; x < crop.width; x++) {
      // Use a local, feathered displacement so the hat and face dip while the room stays fixed.
      const head = Math.hypot((x - 25) / 24, (y - 27) / 24);
      const falloff = Math.min(1, Math.max(0, (1 - head) * 4));
      const sourceY = Math.max(0, y - Math.round(falloff * depth));
      if (sourceY === y) continue;
      const from = (sourceY * crop.width + x) * channels;
      const to = (y * stripWidth + frame * crop.width + x) * 4;
      source.copy(strip, to, from, from + channels);
      strip[to + 3] = 255;
    }
  }
}

await sharp(strip, { raw: { width: stripWidth, height: crop.height, channels: 4 } })
  .webp({ lossless: true })
  .toFile(fileURLToPath(new URL('walt-greeting.webp', art)));
