import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const master = process.argv[2];
if (!master) throw new Error('Pass the original After Hours PNG from the private asset library.');

const destination = new URL('../public/after-hours/', import.meta.url);
await mkdir(destination, { recursive: true });
const output = (name) => fileURLToPath(new URL(name + '.webp', destination));

await sharp(master)
  .resize(512, 341, { fit: 'fill', kernel: 'nearest' })
  .webp({ quality: 89, effort: 6 })
  .toFile(output('room'));

function rgb(hex, alpha = 255) {
  return [...Buffer.from(hex, 'hex'), alpha];
}

async function atlas(name, width, height, frameCount, draw) {
  const stripWidth = width * (frameCount + 1);
  const data = Buffer.alloc(stripWidth * height * 4);
  for (let frame = 0; frame <= frameCount; frame++) {
    const pixel = (x, y, color) => {
      x = Math.round(x);
      y = Math.round(y);
      if (x < 0 || x >= width || y < 0 || y >= height) return;
      data.set(color, (y * stripWidth + x + frame * width) * 4);
    };
    draw(pixel, frame % frameCount);
  }
  await sharp(data, { raw: { width: stripWidth, height, channels: 4 } })
    .webp({ lossless: true }).toFile(output(name));
}

const reelSteel = rgb('c0a091');
const darkWindow = rgb('4d352a');
const reelCenter = rgb('211613');
const spindle = rgb('ad8264');

function drawSpool(pixel, cx, cy, angle) {
  for (let y = -10; y <= 10; y++) {
    for (let x = -10; x <= 10; x++) {
      const distance = Math.hypot(x, y);
      if (distance > 10.3) continue;
      const rotation = (Math.atan2(y, x) + angle + 4 * Math.PI) % (Math.PI / 2);
      const window = distance >= 4.2 && rotation > .27 && rotation < .78;
      pixel(cx + x, cy + y, distance <= 3 ? reelCenter : window ? darkWindow : reelSteel);
    }
  }
  pixel(cx, cy, spindle);
  pixel(cx + 1, cy, spindle);
}

await atlas('reels', 47, 23, 8, (pixel, frame) => {
  drawSpool(pixel, 11, 11, frame * Math.PI / 16);
  drawSpool(pixel, 36, 11, .34 + frame * Math.PI / 16);
});

await atlas('vinyl', 21, 7, 8, (pixel, frame) => {
  const label = rgb('a84d30');
  const lettering = rgb('e2a064');
  const angle = frame * Math.PI / 4;
  for (let y = 1; y < 6; y++) {
    for (let x = 0; x < 21; x++) {
      const dx = (x - 10) / 10;
      const dy = (y - 3) / 2.4;
      if (dx * dx + dy * dy > 1) continue;
      const marker = Math.abs(Math.atan2(dy, dx) - angle + Math.PI) % (2 * Math.PI);
      pixel(x, y, marker > 2.7 && marker < 3.4 ? lettering : label);
    }
  }
  pixel(10, 3, spindle);
});

function line(pixel, x, y, endX, endY, color) {
  const points = Math.max(Math.abs(endX - x), Math.abs(endY - y));
  for (let index = 0; index <= points; index++) {
    pixel(x + (endX - x) * index / points, y + (endY - y) * index / points, color);
  }
}

await atlas('meters', 40, 19, 8, (pixel, frame) => {
  const needles = rgb('78381e', 200);
  const left = [6, 8, 12, 10, 7, 6, 9, 7];
  const right = [25, 30, 26, 27, 31, 25, 28, 26];
  line(pixel, 9, 10, left[frame], 6, needles);
  line(pixel, 28, 14, right[frame], 9, needles);
  pixel(36, 9, rgb('dd8a48', [165, 205, 229, 194][frame % 4]));
});

await atlas('walt-blink', 18, 7, 1, (pixel) => {
  const shadow = rgb('5f3526');
  const lid = rgb('88533a');
  line(pixel, 2, 3, 5, 4, shadow);
  line(pixel, 6, 4, 8, 3, shadow);
  line(pixel, 10, 3, 15, 4, shadow);
  line(pixel, 11, 2, 14, 3, lid);
});

await atlas('haze', 100, 65, 8, (pixel, frame) => {
  const origins = [[18, 52], [42, 43], [65, 33], [20, 21], [78, 12]];
  origins.forEach(([x, y], index) => {
    const offset = (frame + index * 3) % 8;
    const alpha = [12, 26, 40, 47, 39, 26, 16, 8][offset];
    const shade = rgb('b59a7a', alpha);
    const left = x + offset * 2 - 8;
    const top = y - offset;
    line(pixel, left, top + 3, left + 7, top + 2, shade);
    line(pixel, left + 5, top + 2, left + 17, top, shade);
    line(pixel, left + 10, top + 1, left + 24, top + 2, rgb('a99176', Math.round(alpha / 2)));
  });
});

await atlas('lamp', 23, 21, 1, (pixel) => {
  for (let y = 4; y < 16; y++) {
    for (let x = 3; x < 20; x++) {
      const distance = Math.hypot((x - 11) * .64, y - 10);
      if (distance < 7) pixel(x, y, rgb('ffad5a', Math.round((7 - distance) * 7)));
    }
  }
});
