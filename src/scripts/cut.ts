// The section cut: a vertical line splitting a survey drawing (left) from the
// built photograph (right). Only transforms move:
//   window  translateX(+x)  -> its left edge is the cut, it clips the photo
//   inner   translateX(-x)  -> cancels the shift, the photo stays registered
//   line    translateX(+x)
//
// Hero behaviour
//   load      one sweep, then the line follows the pointer (desktop)
//   click     anywhere on the hero locks the line where it is; again unlocks
//   scroll    locks it as soon as the page moves
//   handle    can always be dragged, locked or not
//   touch     free: drag anywhere; locked: drag the handle; tap toggles
//   keyboard  hidden range input moves it, the state chip is a toggle button

import { gsap } from 'gsap';

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Paint a cut at p (0 = all photo, 1 = all drawing). Used by every cut figure. */
export function paintCut(el: HTMLElement, p: number) {
  const pc = (clamp(p) * 100).toFixed(3);
  const win = el.querySelector<HTMLElement>('[data-cut-win]');
  const inner = el.querySelector<HTMLElement>('[data-cut-inner]');
  const line = el.querySelector<HTMLElement>('[data-cut-line]');
  if (win) win.style.transform = `translate3d(${pc}%,0,0)`;
  if (inner) inner.style.transform = `translate3d(-${pc}%,0,0)`;
  if (line) line.style.transform = `translate3d(${pc}%,0,0)`;
  el.classList.toggle('is-lo', p < 0.12);
  el.classList.toggle('is-hi', p > 0.88);
}

/** A cut the reader drags (gallery images). Press anywhere on the image and slide;
 * a tap moves the line there; arrow keys through the hidden range input. */
export function mountSlider(root: HTMLElement) {
  const stage = root.querySelector<HTMLElement>('[data-cf-stage]');
  const range = root.querySelector<HTMLInputElement>('[data-cf-range]');
  if (!stage || !range) return;
  const tpl = root.dataset.valuetext ?? '{n}';
  let p = parseFloat(root.dataset.start ?? '0.5');
  const paint = () => {
    paintCut(stage, p);
    range.value = String(Math.round(p * 1000));
    range.setAttribute('aria-valuetext', tpl.replace('{n}', String(Math.round(p * 100))));
  };
  const xOf = (x: number) => {
    const r = stage.getBoundingClientRect();
    return clamp((x - r.left) / r.width);
  };
  let drag: { id: number; x0: number; y0: number; on: boolean } | null = null;
  stage.addEventListener('pointerdown', (e) => {
    drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, on: e.pointerType === 'mouse' };
    if (drag.on) {
      stage.setPointerCapture(e.pointerId);
      root.classList.add('is-dragging');
      p = xOf(e.clientX);
      paint();
    }
  });
  stage.addEventListener('pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    if (!drag.on) {
      const dx = Math.abs(e.clientX - drag.x0);
      if (dx > 6 && dx > Math.abs(e.clientY - drag.y0)) {
        drag.on = true;
        stage.setPointerCapture(e.pointerId);
        root.classList.add('is-dragging');
      } else return;
    }
    p = xOf(e.clientX);
    paint();
  });
  const end = (e: PointerEvent) => {
    if (!drag || drag.id !== e.pointerId) return;
    if (!drag.on && e.type === 'pointerup' && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 6) {
      p = xOf(e.clientX);
      paint();
    }
    drag = null;
    root.classList.remove('is-dragging');
  };
  stage.addEventListener('pointerup', end);
  stage.addEventListener('pointercancel', end);
  range.addEventListener('input', () => {
    p = parseInt(range.value, 10) / 1000;
    paint();
  });
  range.addEventListener('focus', () => range.matches(':focus-visible') && root.classList.add('is-focus'));
  range.addEventListener('blur', () => root.classList.remove('is-focus'));
  paint();
}

export interface CutHandle {
  sweep: () => Promise<void>;
  set: (p: number, instant?: boolean) => void;
  lock: (on: boolean) => void;
}

export function mountCut(root: HTMLElement): CutHandle | null {
  const stage = root.querySelector<HTMLElement>('[data-cut-stage]');
  const range = root.querySelector<HTMLInputElement>('[data-cut-range]');
  const chip = root.querySelector<HTMLButtonElement>('[data-cut-lock]');
  const grip = root.querySelector<HTMLElement>('[data-cut-grip]');
  if (!stage || !range) return null;

  const start = parseFloat(root.dataset.start ?? '0.6');
  const valueText = root.dataset.valuetext ?? '{n}';
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)');

  const state = { p: parseFloat(getComputedStyle(root).getPropertyValue('--p0')) || start };
  let target = state.p;
  let locked = false;
  let ready = false;
  let sweeping = false;
  let sweepTl: gsap.core.Timeline | null = null;
  let raf = 0;
  let last = performance.now();
  let lastX = -1;
  let justDragged = false;

  const render = () => paintCut(stage, state.p);

  const syncRange = () => {
    const n = Math.round(state.p * 100);
    range.value = String(Math.round(state.p * 1000));
    range.setAttribute('aria-valuetext', valueText.replace('{n}', String(n)));
  };

  const loop = (now: number) => {
    const dt = Math.min(64, now - last) / 16.667;
    last = now;
    const d = target - state.p;
    if (Math.abs(d) * (stage.clientWidth || 1) < 0.25) {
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

  const lock = (on: boolean) => {
    locked = on;
    root.classList.toggle('is-locked', on);
    chip?.setAttribute('aria-pressed', String(on));
  };

  const stopSweep = () => {
    if (!sweeping) return;
    sweepTl?.kill();
    sweeping = false;
    target = state.p;
    root.classList.remove('is-sweeping');
    root.classList.add('is-ready');
    ready = true;
  };

  const sweep = () =>
    new Promise<void>((resolve) => {
      if (reduced()) {
        set(start, true);
        root.classList.add('is-ready');
        ready = true;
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
          ready = true;
          target = state.p;
          syncRange();
          root.classList.remove('is-sweeping');
          root.classList.add('is-ready');
          // If the pointer is already over the hero, pick it up.
          if (!locked && lastX >= 0) set(lastX);
          resolve();
        },
      });
      sweepTl
        .to(state, { p: 0.035, duration: 1.55, ease: 'power3.inOut' })
        .to(state, { p: start, duration: 1.15, ease: 'expo.out' }, '+=0.08');
    });

  const xOf = (clientX: number) => {
    const r = stage.getBoundingClientRect();
    return clamp((clientX - r.left) / r.width);
  };
  const lineX = () => {
    const r = stage.getBoundingClientRect();
    return r.left + state.p * r.width;
  };

  // Pointer follow (desktop, unlocked) --------------------------------------
  root.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse' || !fine.matches) return;
      lastX = xOf(e.clientX);
      if (locked || sweeping || drag) return;
      root.classList.add('is-touched');
      set(lastX);
    },
    { passive: true },
  );

  // Dragging: the handle always, anywhere on the stage for touch when free --
  let drag: { id: number; x0: number; y0: number; on: boolean; handle: boolean } | null = null;

  const beginDrag = (e: PointerEvent, handle: boolean) => {
    drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, on: handle, handle };
    if (handle) {
      stopSweep();
      root.classList.add('is-dragging', 'is-touched');
      stage.setPointerCapture(e.pointerId);
      e.preventDefault();
    }
  };

  grip?.addEventListener('pointerdown', (e) => beginDrag(e, true));

  stage.addEventListener('pointerdown', (e) => {
    if (drag || e.pointerType === 'mouse') return;
    // Touch: a press right on the line counts as the handle.
    const near = Math.abs(e.clientX - lineX()) < 32;
    beginDrag(e, near);
  });

  stage.addEventListener(
    'pointermove',
    (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      if (!drag.on) {
        if (locked) return; // locked: only the handle moves the line
        const dx = Math.abs(e.clientX - drag.x0);
        const dy = Math.abs(e.clientY - drag.y0);
        if (dx > 6 && dx > dy) {
          drag.on = true;
          stopSweep();
          root.classList.add('is-dragging', 'is-touched');
          stage.setPointerCapture(e.pointerId);
        } else return;
      }
      set(xOf(e.clientX), true);
    },
    { passive: true },
  );

  const endDrag = (e: PointerEvent) => {
    if (!drag || drag.id !== e.pointerId) return;
    const moved = drag.on && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 4;
    if (drag.on && drag.handle && moved) lock(true); // placed by hand: it stays
    if (moved) {
      justDragged = true;
      setTimeout(() => (justDragged = false), 0);
    }
    drag = null;
    root.classList.remove('is-dragging');
    syncRange();
  };
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);

  // Click or tap anywhere on the hero toggles the lock -----------------------
  root.addEventListener('click', (e) => {
    const t = e.target as Element;
    if (justDragged || t.closest('a, button, input, label, [data-cut-grip]')) return;
    stopSweep();
    root.classList.add('is-touched');
    if (locked) {
      lock(false);
      if (fine.matches) set(xOf(e.clientX));
    } else {
      lock(true);
    }
  });

  chip?.addEventListener('click', () => {
    stopSweep();
    lock(!locked);
  });

  // The page moved: keep the cut where it is --------------------------------
  const onScroll = () => {
    if (window.scrollY > 4 && !locked) {
      stopSweep();
      lock(true);
    }
  };
  window.addEventListener('scroll', onScroll, { passive: true });

  // Keyboard -------------------------------------------------------------
  range.addEventListener('input', () => {
    stopSweep();
    root.classList.add('is-touched');
    lock(true);
    set(parseInt(range.value, 10) / 1000);
  });
  range.addEventListener('focus', () => {
    if (range.matches(':focus-visible')) root.classList.add('is-focus');
  });
  range.addEventListener('blur', () => root.classList.remove('is-focus'));

  render();
  syncRange();
  void ready;
  return { sweep, set, lock };
}
