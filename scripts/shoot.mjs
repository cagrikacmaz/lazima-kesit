// Review screenshots of the home page at desktop and phone widths, plus a short
// scroll recording of the projects section. Needs a running server
// (npm run preview) and the installed Edge or Chrome; ffmpeg for the recording.
//
// node scripts/shoot.mjs [baseUrl] [--only=desk|mob|rec]

import { chromium } from 'playwright-core';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const args = process.argv.slice(2);
const BASE = args.find((a) => a.startsWith('http')) ?? 'http://127.0.0.1:4321/lazima-kesit/';
const ONLY = (args.find((a) => a.startsWith('--only=')) ?? '').slice(7);
const OUT = 'shots/round2';
await mkdir(OUT, { recursive: true });

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'msedge' });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function open(view, path = '') {
  const ctx = await browser.newContext({ ...view, locale: 'tr-TR' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(BASE + path, { waitUntil: 'load' });
  await page.waitForSelector('.hero.is-ready', { timeout: 15000 });
  await wait(600);
  return { ctx, page, errors };
}

const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png` });

/** Absolute scroll position for an element's top, minus an offset. */
const topOf = (page, sel, off = 0) =>
  page.evaluate(([s, o]) => document.querySelector(s).getBoundingClientRect().top + window.scrollY - o, [sel, off]);

async function scrollTo(page, y, settle = 900) {
  await page.evaluate((v) => window.scrollTo(0, v), y);
  await wait(settle);
}

/** Pinned section: where the pin starts and how far it runs. */
const pinRange = (page, sel) =>
  page.evaluate((s) => {
    const pin = document.querySelector(s);
    const spacer = pin.parentElement.classList.contains('pin-spacer') ? pin.parentElement : pin;
    const start = spacer.getBoundingClientRect().top + window.scrollY;
    return { start, run: spacer.offsetHeight - pin.offsetHeight };
  }, sel);

const readState = (page) =>
  page.evaluate(() => {
    const h = document.querySelector('.hero');
    const line = document.querySelector('.hero [data-cut-line]');
    return { locked: h.classList.contains('is-locked'), line: line.style.transform };
  });

// ---------------------------------------------------------------- desktop
if (!ONLY || ONLY === 'desk') {
  const { ctx, page, errors } = await open({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const N = 'd1440';

  await page.mouse.move(880, 380, { steps: 10 });
  await wait(900);
  console.log(N, 'free', await readState(page));
  await shot(page, `${N}-01-hero-serbest`);

  await page.mouse.click(880, 380);
  await page.mouse.move(420, 300, { steps: 10 });
  await wait(700);
  console.log(N, 'locked', await readState(page));
  await shot(page, `${N}-02-hero-kilitli`);

  await scrollTo(page, await topOf(page, '.intro', 0));
  await shot(page, `${N}-03-giris`);

  // Projects: each plate halfway through its cut.
  const r = await pinRange(page, '[data-prj-pin]');
  const plates = await page.locator('[data-plate]').count();
  const per = 1.75;
  const dur = per * (plates - 1) + 1 + 0.25;
  for (let i = 0; i < plates; i++) {
    const t = per * i + 0.5;
    await scrollTo(page, r.start + (t / dur) * r.run, 1400);
    await shot(page, `${N}-04-proje-${i + 1}`);
  }

  await scrollTo(page, await topOf(page, '.sys', 0));
  await shot(page, `${N}-05-sistemler-log`);
  await page.click('#sys-tab-makas');
  await wait(400);
  await scrollTo(page, (await topOf(page, '.sys__list', 0)) - 120, 600);
  await shot(page, `${N}-06-sistemler-makas`);

  const p = await pinRange(page, '[data-proc-pin]');
  await scrollTo(page, p.start + 2, 1000);
  await shot(page, `${N}-07-surec-1`);
  await scrollTo(page, p.start + p.run * 0.62, 1200);
  await shot(page, `${N}-08-surec-3`);

  await scrollTo(page, await topOf(page, '.nums', 0));
  await shot(page, `${N}-09-rakamlar`);
  await scrollTo(page, await topOf(page, '.quote', 0));
  await shot(page, `${N}-10-teklif`);
  await scrollTo(page, 1e6);
  await shot(page, `${N}-11-alt`);

  if (errors.length) console.log(N, 'errors', errors);
  await ctx.close();
}

// ------------------------------------------------------------------- phone
if (!ONLY || ONLY === 'mob') {
  const view = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };
  const { ctx, page, errors } = await open(view);
  const N = 'm390';
  await shot(page, `${N}-01-hero-serbest`);
  const box = await page.locator('[data-cut-stage]').boundingBox();
  await page.touchscreen.tap(box.x + box.width * 0.3, box.y + box.height * 0.3);
  await wait(500);
  console.log(N, 'after tap', await readState(page));
  await shot(page, `${N}-02-hero-kilitli`);

  await scrollTo(page, await topOf(page, '.intro', 0));
  await shot(page, `${N}-03-giris`);

  // Plates: scroll each so its cut is halfway (scrub runs from top 78% to bottom 28%).
  const figs = await page.locator('[data-plate] [data-cf-stage]').count();
  for (let i = 0; i < figs; i++) {
    const y = await page.evaluate((k) => {
      const f = document.querySelectorAll('[data-plate] [data-cf-stage]')[k];
      const r = f.getBoundingClientRect();
      const T = r.top + window.scrollY;
      const vh = window.innerHeight;
      const s0 = T - 0.78 * vh;
      const s1 = T + r.height - 0.28 * vh;
      return (s0 + s1) / 2 - 0; // middle of the scrub
    }, i);
    await scrollTo(page, y, 900);
    await shot(page, `${N}-04-proje-${i + 1}`);
  }

  await scrollTo(page, await topOf(page, '.sys', 0));
  await shot(page, `${N}-05-sistemler`);
  await scrollTo(page, (await topOf(page, '.sys__list', 0)) - 60);
  await shot(page, `${N}-06-sistemler-acik`);
  await scrollTo(page, await topOf(page, '.proc', 0));
  await shot(page, `${N}-07-surec`);
  await scrollTo(page, await topOf(page, '.proc__step:nth-child(2)', 70));
  await shot(page, `${N}-08-surec-2`);
  await scrollTo(page, await topOf(page, '.nums', 0));
  await shot(page, `${N}-09-rakamlar`);
  await scrollTo(page, await topOf(page, '.quote', 0));
  await shot(page, `${N}-10-teklif`);
  await scrollTo(page, (await topOf(page, '.doors', 0)) + 300);
  await shot(page, `${N}-11-teklif-2`);

  if (errors.length) console.log(N, 'errors', errors);
  await ctx.close();
}

// ------------------------------------------------------------ English
if (!ONLY || ONLY === 'en') {
  const { ctx, page, errors } = await open({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }, 'en/');
  await page.mouse.move(700, 400, { steps: 8 });
  await wait(800);
  await shot(page, 'en-d1440-01-hero');
  const r = await pinRange(page, '[data-prj-pin]');
  await scrollTo(page, r.start + ((1.75 + 0.5) / 8.25) * r.run, 1400);
  await shot(page, 'en-d1440-02-project');
  await scrollTo(page, await topOf(page, '.quote', 0));
  await shot(page, 'en-d1440-03-quote');
  if (errors.length) console.log('en errors', errors);
  await ctx.close();
  const m = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }, 'en/');
  await shot(m.page, 'en-m390-01-hero');
  await m.ctx.close();
}

// ------------------------------------------- recording: projects at 1440
if (!ONLY || ONLY === 'rec') {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: 'tr-TR' });
  const page = await ctx.newPage();
  await page.goto(BASE, { waitUntil: 'load' });
  await page.waitForSelector('.hero.is-ready', { timeout: 15000 });
  const r = await pinRange(page, '[data-prj-pin]');
  await scrollTo(page, r.start - 2, 1200);

  const dir = join(OUT, '.frames');
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  const cdp = await ctx.newCDPSession(page);
  const frames = [];
  cdp.on('Page.screencastFrame', async (f) => {
    frames.push({ t: f.metadata.timestamp, data: f.data });
    await cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 82, maxWidth: 1440, maxHeight: 900 });
  await wait(300);
  // Six seconds through the whole pinned run, eased at both ends.
  await page.evaluate(
    ([y0, y1, ms]) =>
      new Promise((done) => {
        const t0 = performance.now();
        const ease = (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
        const step = (now) => {
          const k = Math.min(1, (now - t0) / ms);
          window.scrollTo(0, y0 + (y1 - y0) * ease(k));
          if (k < 1) requestAnimationFrame(step);
          else done();
        };
        requestAnimationFrame(step);
      }),
    [r.start, r.start + r.run, 5600],
  );
  await wait(700);
  await cdp.send('Page.stopScreencast');

  // Resample to a steady 30 fps and encode.
  const t0 = frames[0].t;
  const fps = 30;
  const total = Math.ceil((frames.at(-1).t - t0) * fps);
  let k = 0;
  for (let i = 0; i <= total; i++) {
    const t = t0 + i / fps;
    while (k + 1 < frames.length && frames[k + 1].t <= t) k++;
    await writeFile(join(dir, `${String(i).padStart(4, '0')}.jpg`), Buffer.from(frames[k].data, 'base64'));
  }
  const ffmpeg = process.env.FFMPEG ?? 'ffmpeg';
  const res = spawnSync(
    ffmpeg,
    ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', join(dir, '%04d.jpg'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-movflags', '+faststart', `${OUT}/d1440-projeler-kaydirma.mp4`],
    { stdio: 'inherit' },
  );
  console.log('recording', frames.length, 'frames ->', total + 1, 'at', fps, 'fps; ffmpeg', res.status);
  await rm(dir, { recursive: true, force: true });
  await ctx.close();
}

await browser.close();
console.log('done');
