// Turns selected project photos into "survey drawings": spruce ink lines on
// charred black, pixel-registered with the source photo so the two can be
// layered under the cut line.
//
// Pipeline per photo
//   1. grayscale + normalise, median filter to flatten texture (grain, cloud)
//   2. one-sided difference of Gaussians -> line response on the dark side of edges
//   3. threshold -> crisp ink mask (small specks removed)
//   4. section hatching on the darkest masses (like cut members on a section)
//   5. tint: ink = raw spruce, paper = charred black
//
// Usage
//   node scripts/make-drawings.mjs              build every photo in PHOTOS
//   node scripts/make-drawings.mjs --sheet      also write .work/drawings-sheet.png

import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'src/assets/photos');
const OUT = path.join(ROOT, 'src/assets/drawings');

const PAPER = [0x0d, 0x0c, 0x0b];
const INK = [0xd9, 0xc3, 0xa0];

// Per-photo overrides; everything else uses DEFAULTS.
export const PHOTOS = {
  'tersane-istanbul-01': {},
  'tersane-istanbul-02': {},
  'tersane-istanbul-05': { median: 11, floor: 0.05 }, // textured cloud sky
  'tersane-istanbul-06': {},
  'antalya-caglarca-01': {},
  'gurkoy-03': {},
  'gurkoy-04': {},
};

export const DEFAULTS = {
  upscale: 2, // drawn at 2x the photo: thinner, crisper ink at hero size
  median: 7, // texture flattening, px (at drawing resolution)
  sigma: 1.0, // inner gaussian
  k: 2.1, // outer / inner sigma ratio
  coverage: 0.05, // share of the sheet that carries ink
  floor: 0.024, // never ink responses weaker than this (flat sky, haze)
  inkLo: 0.75, // ink ramp, as multiples of the coverage threshold
  inkHi: 1.3,
  speck: 3, // drop isolated ink with fewer neighbours than this (3x3)
  hatch: 0, // luminance under which a mass gets hatched (0 = off)
  hatchGap: 7, // px between hatch lines at 1080
  hatchAlpha: 0.38,
  watermark: [0, 0, 250, 62], // x, y, w, h of the source watermark to erase (photo px)
};

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

async function grayRaw(img, blur) {
  let s = img.clone();
  if (blur > 0.3) s = s.blur(blur);
  const { data, info } = await s.extractChannel(0).raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}

export async function drawing(file, opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  const meta = await sharp(file).metadata();
  const base = sharp(file)
    .resize(Math.round(meta.width * o.upscale), null, { kernel: 'lanczos3' })
    .flatten({ background: '#ffffff' })
    .grayscale()
    .normalise({ lower: 1, upper: 99 })
    .median(o.median);
  const prepped = sharp(await base.png().toBuffer());

  const g1 = await grayRaw(prepped, o.sigma);
  const g2 = await grayRaw(prepped, o.sigma * o.k);
  const lum = await grayRaw(prepped, 4);
  const { w, h } = g1;
  const n = w * h;

  // One-sided difference of Gaussians: positive on the dark side of an edge.
  // A dark member against a bright sky therefore gets two parallel outlines,
  // the way a member is drawn on a section, instead of a filled silhouette.
  const resp = new Float32Array(n);
  for (let i = 0; i < n; i++) resp[i] = (g2.data[i] - g1.data[i]) / 255;

  // Threshold adapts to the photo: pick the level that inks `coverage` of
  // the sheet, so low-contrast photos are not lost and busy ones not flooded.
  const sorted = resp.slice().sort();
  const t = Math.max(o.floor, sorted[Math.floor(n * (1 - o.coverage))]);
  const lo = t * o.inkLo;
  const hi = t * o.inkHi;
  const ink = new Float32Array(n);
  for (let i = 0; i < n; i++) ink[i] = smooth(lo, hi, resp[i]);

  // Remove isolated specks so it reads as drawn, not as noise.
  if (o.speck > 0) {
    const copy = ink.slice();
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        if (copy[i] < 0.5) continue;
        let c = 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && copy[i + dy * w + dx] >= 0.5) c++;
        if (c < o.speck) ink[i] = 0;
      }
    }
  }

  // Section hatching on dark masses (45°).
  if (o.hatch > 0) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if ((x + y) % o.hatchGap !== 0) continue;
        const d = smooth(o.hatch, o.hatch * 0.55, lum.data[i] / 255);
        if (d > 0) ink[i] = Math.max(ink[i], d * o.hatchAlpha);
      }
    }
  }

  if (o.watermark) {
    const [wx, wy, ww, wh] = o.watermark.map((v) => Math.round(v * o.upscale));
    for (let y = wy; y < Math.min(h, wy + wh); y++)
      for (let x = wx; x < Math.min(w, wx + ww); x++) ink[y * w + x] = 0;
  }

  const out = Buffer.alloc(n * 3);
  for (let i = 0; i < n; i++) {
    const a = ink[i];
    out[i * 3] = PAPER[0] + (INK[0] - PAPER[0]) * a;
    out[i * 3 + 1] = PAPER[1] + (INK[1] - PAPER[1]) * a;
    out[i * 3 + 2] = PAPER[2] + (INK[2] - PAPER[2]) * a;
  }
  return sharp(out, { raw: { width: w, height: h, channels: 3 } });
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  await mkdir(OUT, { recursive: true });
  const sheet = [];
  for (const [name, opts] of Object.entries(PHOTOS)) {
    const img = await drawing(path.join(SRC, `${name}.png`), opts);
    const dest = path.join(OUT, `${name}-cizim.png`);
    await img.png({ compressionLevel: 9, palette: false }).toFile(dest);
    console.log(`drawn  ${path.relative(ROOT, dest)}`);
    if (process.argv.includes('--sheet')) sheet.push(dest);
  }
  if (sheet.length) {
    const T = 540;
    const cols = 4;
    const tiles = await Promise.all(
      sheet.map(async (f, i) => ({
        input: await sharp(f).resize(T, T, { kernel: 'lanczos3' }).toBuffer(),
        left: (i % cols) * T,
        top: Math.floor(i / cols) * T,
      })),
    );
    await mkdir(path.join(ROOT, '.work'), { recursive: true });
    await sharp({
      create: { width: cols * T, height: Math.ceil(sheet.length / cols) * T, channels: 3, background: '#000' },
    })
      .composite(tiles)
      .png()
      .toFile(path.join(ROOT, '.work/drawings-sheet.png'));
    console.log('sheet  .work/drawings-sheet.png');
  }
}
