import type { Lang } from './format';

const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');

/** Prefixes a site path with the deploy base (GitHub Pages project path). */
export const href = (p: string) => `${BASE}${p.startsWith('/') ? p : `/${p}`}`;

export type RouteKey = 'home' | 'projects' | 'workshop' | 'quote';

export const ROUTES: Record<RouteKey, Record<Lang, string>> = {
  home: { tr: '/', en: '/en/' },
  projects: { tr: '/projeler/', en: '/en/projects/' },
  workshop: { tr: '/atolye/', en: '/en/workshop/' },
  quote: { tr: '/teklif/', en: '/en/quote/' },
};

export const route = (key: RouteKey, lang: Lang) => href(ROUTES[key][lang]);

export const projectPath = (slug: string, lang: Lang) =>
  href(lang === 'tr' ? `/projeler/${slug}/` : `/en/projects/${slug}/`);

/** The same page in the other language. `key` is a RouteKey or `project:slug`. */
export function alternate(key: string, lang: Lang): string {
  if (key.startsWith('project:')) return projectPath(key.slice(8), lang);
  return route(key as RouteKey, lang);
}
