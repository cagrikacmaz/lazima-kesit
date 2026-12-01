// Smooth scroll (Lenis) driven by the GSAP ticker so ScrollTrigger and Lenis
// share one clock. Touch keeps native scrolling. Reduced motion skips Lenis.

import Lenis from 'lenis';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

const html = document.documentElement;
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Run heavy, below-the-fold setup (pinned sections, smooth scroll) once the
 * opening is over: after the preloader if it plays, otherwise when idle. */
export function whenSettled(fn: () => void) {
  if (html.classList.contains('preload')) {
    window.addEventListener('kesit:intro-done', () => fn(), { once: true });
  } else if ('requestIdleCallback' in window) {
    requestIdleCallback(() => fn(), { timeout: 1200 });
  } else {
    setTimeout(fn, 300);
  }
}

// eslint-disable-next-line import/no-mutable-exports
let lenis: Lenis | null = null;

// Lenis marks the root element with classes; doing that while the page is still
// painting restyles every element, so it starts after the opening. Nobody can
// scroll during the opening anyway (the page is locked while it plays).
if (!reduced) {
  whenSettled(() => {
    lenis = new Lenis({ lerp: 0.1, wheelMultiplier: 1, anchors: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((time) => lenis?.raf(time * 1000));
    gsap.ticker.lagSmoothing(0);
    if (html.classList.contains('menu-open')) lenis.stop();
  });
}

window.addEventListener('kesit:lock', () => lenis?.stop());
window.addEventListener('kesit:unlock', () => {
  if (!html.classList.contains('preload')) lenis?.start();
});

export { lenis, gsap, ScrollTrigger };
