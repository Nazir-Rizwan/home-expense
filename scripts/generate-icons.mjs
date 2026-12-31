/**
 * Generates the app icons (PNG) without any extra library.
 * Run:  npm run icons
 * Draws a white house with a coin on a green background.
 */
import { writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const GREEN = [5, 150, 105];
const WHITE = [255, 255, 255];
const GOLD = [251, 191, 36];

function draw(size) {
  const px = new Uint8Array(size * size * 4);
  const s = size / 100; // design on a 100x100 grid
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / s;
      const v = y / s;
      let color = GREEN;
      // roof (triangle) and walls (rectangle) of the house
      const roof = v >= 22 && v <= 48 && Math.abs(u - 50) <= (v - 22) * 1.15;
      const walls = u >= 28 && u <= 72 && v >= 46 && v <= 78;
      if (roof || walls) color = WHITE;
      // coin inside the house
      if ((u - 50) ** 2 + (v - 62) ** 2 <= 9.5 ** 2) color = GOLD;
      const i = (y * size + x) * 4;
      px.set([...color, 255], i);
    }
  }
  return png(size, px);
}

function png(size, rgba) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0; // no filter
    Buffer.from(rgba.buffer, y * size * 4, size * 4).copy(raw, y * (size * 4 + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr.set([8, 6, 0, 0, 0], 8); // 8-bit RGBA
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function crc32(buf) {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

for (const [file, size] of [["public/icon-192.png", 192], ["public/icon-512.png", 512], ["public/apple-touch-icon.png", 180], ["src/app/icon.png", 64]]) {
  writeFileSync(file, draw(size));
  console.log("wrote", file);
}
