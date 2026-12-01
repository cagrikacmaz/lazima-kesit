# Lazima Wood · KESİT

Concept prototype for the Lazima Wood website. Not the production site: every page
carries `noindex, nofollow` and `robots.txt` disallows everything.

The idea is a section cut. Each project is shown as a survey drawing and a
photograph registered in the same frame; a laser-red line moves between the two.

## Stack

- Astro (static output), TypeScript, hand-written CSS with custom properties
- GSAP with ScrollTrigger, Lenis for smooth scrolling
- Archivo Variable and IBM Plex Mono through Fontsource
- Images through `astro:assets` (AVIF with WebP fallback)

## Run

```sh
npm ci
npm run dev        # http://localhost:4321/lazima-kesit/
npm run build      # static site in dist/
npm run preview
```

## Pages

| Turkish | English |
| --- | --- |
| `/` | `/en/` |
| `/projeler/` | `/en/projects/` |
| `/projeler/{proje}/` | `/en/projects/{project}/` |
| `/atolye/` | `/en/workshop/` |
| `/teklif/` | `/en/quote/` |

The quote form runs in the browser only. It stores and sends nothing; the last
step opens the summary in WhatsApp or the visitor's email app.

## Survey drawings

`scripts/drawings.py` turns each photo into a line drawing (OpenCV): texture
suppression, Canny edges, thinning, tracing, straight-line fitting, curve
smoothing, pruning and two line weights. Output is lossless WebP at twice the
photo size in `src/assets/drawings/`.

```sh
python -m venv .venv
.venv/Scripts/python -m pip install -r scripts/requirements.txt   # Windows
.venv/Scripts/python scripts/drawings.py [name ...] [--review]
```

`npm run photos` downloads the original photos from the current website into
`src/assets/photos/`; only the photos the pages use are tracked in git.

## Deploy

Pushes to `main` build and publish to GitHub Pages through
`.github/workflows/deploy.yml`. The Astro `base` is `/lazima-kesit`.
