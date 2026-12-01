// Full-page screenshots of every page at the given widths, plus a layout check
// (horizontal overflow, console errors, broken images). Reduced motion is on, so
// pinned sections lie flat and the whole page fits in one picture.
//
// node scripts/pages.mjs [baseUrl] [--widths=1440,390] [--only=home,projeler] [--out=shots/pages]

import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';

const args = process.argv.slice(2);
const opt = (k, d) => (args.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).split('=')[1];
const BASE = args.find((a) => a.startsWith('http')) ?? 'http://127.0.0.1:4321/lazima-kesit/';
const WIDTHS = opt('widths', '1440,390').split(',').map(Number);
const ONLY = opt('only', '').split(',').filter(Boolean);
const OUT = opt('out', 'shots/pages');
const SHOT = opt('shot', '1') === '1';
await mkdir(OUT, { recursive: true });

const slugs = ['edirne-sarayi', 'tersane-istanbul', 'sermayecik', 'antalya-caglarca', 'gurkoy'];
const PAGES = [
  ['tr-home', ''],
  ['tr-projeler', 'projeler/'],
  ...slugs.map((s) => [`tr-proje-${s}`, `projeler/${s}/`]),
  ['tr-atolye', 'atolye/'],
  ['tr-teklif', 'teklif/'],
  ['en-home', 'en/'],
  ['en-projects', 'en/projects/'],
  ...slugs.map((s) => [`en-project-${s}`, `en/projects/${s}/`]),
  ['en-workshop', 'en/workshop/'],
  ['en-quote', 'en/quote/'],
].filter(([n]) => !ONLY.length || ONLY.some((o) => n.includes(o)));

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'msedge' });
const problems = [];

for (const w of WIDTHS) {
  const mobile = w < 768;
  const ctx = await browser.newContext({
    viewport: { width: w, height: mobile ? 844 : w >= 1900 ? 1080 : 900 },
    deviceScaleFactor: mobile ? 2 : 1,
    isMobile: mobile,
    hasTouch: mobile,
    reducedMotion: 'reduce',
  });
  for (const [name, path] of PAGES) {
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));
    await page.goto(BASE + path, { waitUntil: 'load' });
    // Walk down the page so every lazy image loads, then back to the top.
    await page.evaluate(async () => {
      const step = window.innerHeight * 0.8;
      for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 120));
      }
      // Hidden images (other breakpoint, closed panels) never load: do not wait on them forever.
      const settle = (i) =>
        i.complete && i.naturalWidth
          ? 0
          : Promise.race([i.decode().catch(() => 0), new Promise((r) => setTimeout(r, 2500))]);
      await Promise.all([...document.images].map(settle));
      window.scrollTo(0, 0);
    });
    await page.waitForTimeout(400);
    const check = await page.evaluate(() => {
      const wide = [...document.querySelectorAll('body *')]
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.right > document.documentElement.clientWidth + 1 && getComputedStyle(el).position !== 'fixed';
        })
        .slice(0, 5)
        .map((el) => `${el.tagName.toLowerCase()}.${[...el.classList].join('.')} right=${Math.round(el.getBoundingClientRect().right)}`);
      const broken = [...document.images].filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.currentSrc || i.src);
      const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
      return { overflow, wide, broken, height: document.documentElement.scrollHeight };
    });
    if (check.overflow > 0 || check.broken.length || errors.length) problems.push({ w, name, ...check, errors });
    if (SHOT) await page.screenshot({ path: `${OUT}/${name}-${w}.png`, fullPage: true });
    console.log(w, name, 'h', check.height, check.overflow > 0 ? `OVERFLOW ${check.overflow}` : '', errors.length ? `ERR ${errors.length}` : '');
    await page.close();
  }
  await ctx.close();
}
await browser.close();
console.log(problems.length ? JSON.stringify(problems, null, 1) : 'no problems');
