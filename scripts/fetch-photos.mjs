// Collects project photos from lazimawood.com and stores the full-size originals.
// WordPress serves resized copies as name-WIDTHxHEIGHT.ext; the suffix is stripped
// to reach the original upload. The header logo is fetched separately.
//
// Usage: node scripts/fetch-photos.mjs

import { mkdir, writeFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'src/assets/photos');
const LOGO_OUT = path.join(ROOT, 'src/assets/brand');

const PAGES = {
  'tersane-istanbul': 'https://lazimawood.com/urun/tersane-istanbul-makas-cati-projesi/',
  'antalya-caglarca': 'https://lazimawood.com/urun/antalya-caglarca-masif-cati-projesi/',
  'gurkoy': 'https://lazimawood.com/urun/gurkoy-proje-evleri/',
};

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140 Safari/537.36';
const IMG_RE = /https?:\/\/lazimawood\.com\/wp-content\/uploads\/[^"'\s,)]+?\.(?:png|jpe?g|webp)/gi;
const SIZE_SUFFIX = /-\d{2,5}x\d{2,5}(?=\.(?:png|jpe?g|webp)$)/i;

const original = (url) => url.replace(SIZE_SUFFIX, '');

async function get(url, as = 'text') {
  const res = await fetch(url, { headers: { 'user-agent': UA } });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} — ${url}`);
  return as === 'text' ? res.text() : Buffer.from(await res.arrayBuffer());
}

/** Gallery images only: WooCommerce marks them with data-large_image. */
function galleryUrls(html) {
  const tagged = [...html.matchAll(/data-large_image="([^"]+)"/g)].map((m) => original(m[1]));
  if (tagged.length) return [...new Set(tagged)];
  // Fallback: everything under uploads, minus theme and favicon assets.
  return [...new Set((html.match(IMG_RE) ?? []).map(original))].filter(
    (u) => !/cropped-|logo|favicon|placeholder/i.test(u),
  );
}

function logoUrl(html) {
  const tag = html.match(/<img[^>]*class="[^"]*custom-logo[^"]*"[^>]*>/i)?.[0];
  if (!tag) return null;
  const srcset = tag.match(/srcset="([^"]+)"/i)?.[1];
  if (srcset) {
    const best = srcset
      .split(',')
      .map((s) => s.trim().split(/\s+/))
      .map(([u, w]) => ({ u, w: parseInt(w, 10) || 0 }))
      .sort((a, b) => b.w - a.w)[0];
    if (best) return original(best.u);
  }
  const src = tag.match(/\ssrc="([^"]+)"/i)?.[1];
  return src ? original(src) : null;
}

async function save(url, dir, name) {
  const file = path.join(dir, name);
  try {
    const s = await stat(file);
    if (s.size > 0) return { file, bytes: s.size, cached: true };
  } catch {}
  const buf = await get(url, 'buffer');
  await writeFile(file, buf);
  return { file, bytes: buf.length, cached: false };
}

await mkdir(OUT, { recursive: true });
await mkdir(LOGO_OUT, { recursive: true });

const manifest = {};
let failures = 0;
let headerHtml = null;

for (const [slug, page] of Object.entries(PAGES)) {
  let html;
  try {
    html = await get(page);
  } catch (err) {
    console.error(`page failed: ${err.message}`);
    failures++;
    continue;
  }
  headerHtml ??= html;
  const urls = galleryUrls(html);
  manifest[slug] = [];
  for (const [i, url] of urls.entries()) {
    const ext = path.extname(new URL(url).pathname).toLowerCase();
    const name = `${slug}-${String(i + 1).padStart(2, '0')}${ext}`;
    try {
      const r = await save(url, OUT, name);
      manifest[slug].push({ name, source: url, bytes: r.bytes });
      console.log(`${r.cached ? 'cached ' : 'saved  '} ${name}  ${(r.bytes / 1024).toFixed(0)} KB`);
    } catch (err) {
      console.error(`image failed: ${err.message}`);
      failures++;
    }
  }
}

if (headerHtml) {
  const url = logoUrl(headerHtml);
  if (url) {
    try {
      const r = await save(url, LOGO_OUT, `logo${path.extname(new URL(url).pathname)}`);
      manifest.logo = { name: path.basename(r.file), source: url, bytes: r.bytes };
      console.log(`logo    ${url}`);
    } catch (err) {
      console.error(`logo failed: ${err.message}`);
      failures++;
    }
  }
}

await writeFile(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log(`\n${Object.values(manifest).flat().length} files, ${failures} failures`);
process.exit(failures ? 1 : 0);
