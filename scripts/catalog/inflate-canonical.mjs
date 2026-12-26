// Inflate a bounded official archive prefix into an ignored scratch directory.
import { createReadStream, createWriteStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { constants, createZstdDecompress } from 'node:zlib';

const [input, output] = process.argv.slice(2);
if (!input || !output || input === output || (await stat(input)).size > 2 * 1024 ** 2) {
  throw new Error('Pass a distinct input prefix of at most 2 MiB and a local tar output.');
}
let bytes = 0;
const cap = new Transform({
  transform(chunk, encoding, callback) {
    bytes += chunk.length;
    if (bytes > 32 * 1024 ** 2) callback(new Error('Expanded data exceeds the pilot limit.'));
    else callback(null, chunk);
  },
});
await pipeline(
  createReadStream(input), createZstdDecompress({ finishFlush: constants.ZSTD_e_flush }),
  cap, createWriteStream(output, { mode: 0o600 }),
);
