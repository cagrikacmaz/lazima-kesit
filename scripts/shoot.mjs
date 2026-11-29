// Screenshots of the opening at desktop and phone widths.
// Needs a running server (npm run preview). Uses the installed Edge/Chrome.
//
// node scripts/shoot.mjs [baseUrl]

import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';

const BASE = process.argv[2] ?? 'http://localhost:4321/lazima-kesit/';
const OUT = 'shots';
await mkdir(OUT, { recursive: true });

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'msedge' });

const VIEWS = [
  { name: '1440', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  { name: '390', viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
];

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

for (const v of VIEWS) {
  const ctx = await browser.newContext({ ...v, locale: 'tr-TR' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

  const t0 = Date.now();
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  const at = async (ms, file) => {
    await wait(Math.max(0, ms - (Date.now() - t0)));
    await page.screenshot({ path: `${OUT}/${v.name}-${file}.png` });
  };
  await at(900, '1-preloader-drawing');
  await at(1900, '2-preloader-span');
  await at(2900, '3-dissolve');
  await at(3700, '4-sweep');
  await page.waitForSelector('.cut.is-ready', { timeout: 12000 });
  await wait(900);
  await page.screenshot({ path: `${OUT}/${v.name}-5-rest.png` });

  if (!v.hasTouch) {
    await page.mouse.move(470, 520, { steps: 8 });
    await wait(900);
    await page.screenshot({ path: `${OUT}/${v.name}-6-follow.png` });
  } else {
    const box = await page.locator('[data-cut-stage]').boundingBox();
    const y = box.y + box.height * 0.5;
    const x0 = box.x + box.width * 0.6;
    const cdp = await ctx.newCDPSession(page);
    const touch = (type, x) =>
      cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    await touch('touchStart', x0);
    for (let i = 1; i <= 12; i++) await touch('touchMove', x0 - (x0 - box.x - box.width * 0.22) * (i / 12));
    await touch('touchEnd');
    await wait(500);
    await page.screenshot({ path: `${OUT}/${v.name}-6-drag.png` });
  }

  // Keyboard: focus the hidden range and step it.
  await page.focus('[data-cut-range]');
  await page.keyboard.press('End');
  for (let i = 0; i < 25; i++) await page.keyboard.press('ArrowLeft');
  await wait(700);
  const kb = await page.evaluate(() => {
    const r = document.querySelector('[data-cut-range]');
    return { value: r.value, text: r.getAttribute('aria-valuetext'), read: document.querySelector('[data-cut-read]').textContent };
  });
  await page.screenshot({ path: `${OUT}/${v.name}-7-keyboard.png` });
  console.log(v.name, 'keyboard', kb);

  if (errors.length) console.log(v.name, 'errors', errors);
  await ctx.close();
}

// Reduced motion: no preloader, no sweep, line at rest.
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto(BASE, { waitUntil: 'load' });
  await wait(400);
  const s = await page.evaluate(() => ({
    preload: document.documentElement.classList.contains('preload'),
    hasPreloader: !!document.querySelector('[data-preloader]') && getComputedStyle(document.querySelector('[data-preloader]')).display,
    read: document.querySelector('[data-cut-read]').textContent,
  }));
  console.log('reduced-motion', s);
  await page.screenshot({ path: `${OUT}/1440-rm.png` });
  await ctx.close();
}

// English page at rest
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(BASE + 'en/', { waitUntil: 'load' });
  await page.waitForSelector('.cut.is-ready', { timeout: 12000 });
  await wait(900);
  await page.screenshot({ path: `${OUT}/1440-en-rest.png` });
  await ctx.close();
}

await browser.close();
console.log('done');
