// The section cut: a vertical line splitting a survey drawing (left) from the
// built photograph (right). Only transforms move:
//   window  translateX(+x)  -> its left edge is the cut, it clips the photo
//   inner   translateX(-x)  -> cancels the shift, the photo stays registered
//   line    translateX(+x)
// Pointer follows on desktop, drag on touch, keyboard through a hidden range.

import { gsap } from 'gsap';

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export interface CutHandle {
  sweep: () => Promise<void>;
  set: (p: number, instant?: boolean) => void;
}

export function mountCut(root: HTMLElement): CutHandle | null {
  const stage = root.querySelector<HTMLElement>('[data-cut-stage]');
  const win = root.querySelector<HTMLElement>('[data-cut-win]');
  const inner = root.querySelector<HTMLElement>('[data-cut-inner]');
  const line = root.querySelector<HTMLElement>('[data-cut-line]');
  const read = root.querySelector<HTMLElement>('[data-cut-read]');
  const range = root.querySelector<HTMLInputElement>('[data-cut-range]');
  if (!stage || !win || !inner || !line || !range) return null;

  const span = parseFloat(root.dataset.span ?? '17.65');
  const start = parseFloat(root.dataset.start ?? '0.6');
  const follow = root.dataset.follow !== 'false';
  const lang = document.documentElement.lang === 'en' ? 'en-GB' : 'tr-TR';
  const fmt = new Intl.NumberFormat(lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)');

  const state = { p: parseFloat(getComputedStyle(root).getPropertyValue('--p0')) || start };
  let target = state.p;
  let sweeping = false;
  let sweepTl: gsap.core.Timeline | null = null;
  let raf = 0;
  let last = performance.now();
  let lastText = '';
  let edge = '';

  const render = () => {
    const pc = (state.p * 100).toFixed(3);
    win.style.transform = `translate3d(${pc}%,0,0)`;
    inner.style.transform = `translate3d(-${pc}%,0,0)`;
    line.style.transform = `translate3d(${pc}%,0,0)`;

    const text = `${fmt.format(state.p * span)} m`;
    if (text !== lastText) {
      lastText = text;
      if (read) read.textContent = text;
    }
    const e = state.p < 0.14 ? 'lo' : state.p > 0.86 ? 'hi' : '';
    if (e !== edge) {
      root.classList.toggle('is-lo', e === 'lo');
      root.classList.toggle('is-hi', e === 'hi');
      edge = e;
    }
  };

  const syncRange = () => {
    range.value = String(Math.round(state.p * 1000));
    range.setAttribute('aria-valuetext', lastText);
  };

  const loop = (now: number) => {
    const dt = Math.min(64, now - last) / 16.667;
    last = now;
    const d = target - state.p;
    const width = stage.clientWidth || 1;
    if (Math.abs(d) * width < 0.25) {
      state.p = target;
      render();
      syncRange();
      raf = 0;
      return;
    }
    state.p += d * (1 - Math.pow(1 - 0.2, dt));
    render();
    raf = requestAnimationFrame(loop);
  };

  const set = (p: number, instant = false) => {
    target = clamp(p);
    if (instant || reduced()) {
      state.p = target;
      render();
      syncRange();
      return;
    }
    if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(loop);
    }
  };

  const stopSweep = () => {
    if (!sweeping) return;
    sweepTl?.kill();
    sweeping = false;
    root.classList.remove('is-sweeping');
  };

  const sweep = () =>
    new Promise<void>((resolve) => {
      if (reduced()) {
        set(start, true);
        root.classList.add('is-ready');
        return resolve();
      }
      sweeping = true;
      root.classList.add('is-sweeping');
      state.p = 1;
      render();
      sweepTl = gsap.timeline({
        onUpdate: render,
        onComplete: () => {
          sweeping = false;
          target = state.p;
          syncRange();
          root.classList.remove('is-sweeping');
          root.classList.add('is-ready');
          resolve();
        },
      });
      sweepTl
        .to(state, { p: 0.035, duration: 1.55, ease: 'power3.inOut' })
        .to(state, { p: start, duration: 1.15, ease: 'expo.out' }, '+=0.08');
    });

  // Pointer ---------------------------------------------------------------
  const xOf = (e: PointerEvent) => {
    const r = stage.getBoundingClientRect();
    return clamp((e.clientX - r.left) / r.width);
  };
  const lineX = () => {
    const r = stage.getBoundingClientRect();
    return r.left + state.p * r.width;
  };

  let drag: { id: number; x0: number; y0: number; on: boolean } | null = null;

  stage.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType === 'mouse') {
        if (!follow || sweeping || !fine.matches) return;
        root.classList.add('is-touched');
        set(xOf(e));
        return;
      }
      if (!drag || drag.id !== e.pointerId) return;
      if (!drag.on) {
        const dx = Math.abs(e.clientX - drag.x0);
        const dy = Math.abs(e.clientY - drag.y0);
        if (dx > 6 && dx > dy) {
          drag.on = true;
          stopSweep();
          root.classList.add('is-dragging', 'is-touched');
          stage.setPointerCapture(e.pointerId);
        } else return;
      }
      set(xOf(e), true);
    },
    { passive: true },
  );

  stage.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') return;
    const near = Math.abs(e.clientX - lineX()) < 32;
    drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, on: near };
    if (near) {
      stopSweep();
      root.classList.add('is-dragging', 'is-touched');
      stage.setPointerCapture(e.pointerId);
    }
  });

  const end = (e: PointerEvent) => {
    if (!drag || drag.id !== e.pointerId) return;
    const tap = !drag.on && e.type === 'pointerup' && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 6;
    if (tap) {
      stopSweep();
      root.classList.add('is-touched');
      set(xOf(e));
    }
    drag = null;
    root.classList.remove('is-dragging');
    syncRange();
  };
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', end);

  // Keyboard ----------------------------------------------------------------
  range.addEventListener('input', () => {
    stopSweep();
    root.classList.add('is-touched');
    set(parseInt(range.value, 10) / 1000);
  });
  range.addEventListener('focus', () => {
    if (range.matches(':focus-visible')) root.classList.add('is-focus');
  });
  range.addEventListener('blur', () => root.classList.remove('is-focus'));

  render();
  syncRange();
  return { sweep, set };
}
