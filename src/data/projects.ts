import type { ImageMetadata } from 'astro';
import { num, SPAN_M, type Lang } from '../lib/format';
import type { SystemKey } from './systems';

// Photos
import ig01 from '../assets/photos/instagram/lazima-ig-01-edirne-cihannuma-kubbe.jpg';
import ig02 from '../assets/photos/instagram/lazima-ig-02-sermayecik-cati.jpg';
import ig03 from '../assets/photos/instagram/lazima-ig-03-edirne-clt-istif.jpg';
import ig04 from '../assets/photos/instagram/lazima-ig-04-edirne-arz-odasi-kubbe.jpg';
import ig05 from '../assets/photos/instagram/lazima-ig-05-edirne-kubbe-detay.jpg';
import ig06 from '../assets/photos/instagram/lazima-ig-06-edirne-kubbe-montaj.jpg';
import ter01 from '../assets/photos/tersane-istanbul-01.png';
import ter03 from '../assets/photos/tersane-istanbul-03.png';
import ter04 from '../assets/photos/tersane-istanbul-04.png';
import ter05 from '../assets/photos/tersane-istanbul-05.png';
import ter08 from '../assets/photos/tersane-istanbul-08.png';
import ant01 from '../assets/photos/antalya-caglarca-01.png';
import ant02 from '../assets/photos/antalya-caglarca-02.png';
import ant03 from '../assets/photos/antalya-caglarca-03.png';
import ant04 from '../assets/photos/antalya-caglarca-04.png';
import gur01 from '../assets/photos/gurkoy-01.png';
import gur02 from '../assets/photos/gurkoy-02.png';
import gur10 from '../assets/photos/gurkoy-10.png';
import gur13 from '../assets/photos/gurkoy-13.png';

// Survey drawings, registered to the photos above
import ig01d from '../assets/drawings/ig-01-cizim.webp';
import ig02d from '../assets/drawings/ig-02-cizim.webp';
import ig03d from '../assets/drawings/ig-03-cizim.webp';
import ig04d from '../assets/drawings/ig-04-cizim.webp';
import ig05d from '../assets/drawings/ig-05-cizim.webp';
import ig06d from '../assets/drawings/ig-06-cizim.webp';
import ter01d from '../assets/drawings/tersane-istanbul-01-cizim.webp';
import ter03d from '../assets/drawings/tersane-istanbul-03-cizim.webp';
import ter04d from '../assets/drawings/tersane-istanbul-04-cizim.webp';
import ter05d from '../assets/drawings/tersane-istanbul-05-cizim.webp';
import ter08d from '../assets/drawings/tersane-istanbul-08-cizim.webp';
import ant01d from '../assets/drawings/antalya-caglarca-01-cizim.webp';
import ant02d from '../assets/drawings/antalya-caglarca-02-cizim.webp';
import ant03d from '../assets/drawings/antalya-caglarca-03-cizim.webp';
import ant04d from '../assets/drawings/antalya-caglarca-04-cizim.webp';
import gur01d from '../assets/drawings/gurkoy-01-cizim.webp';
import gur02d from '../assets/drawings/gurkoy-02-cizim.webp';
import gur10d from '../assets/drawings/gurkoy-10-cizim.webp';
import gur13d from '../assets/drawings/gurkoy-13-cizim.webp';

type L = Record<Lang, string>;
export type RowKey =
  | 'place'
  | 'type'
  | 'work'
  | 'parts'
  | 'system'
  | 'material'
  | 'span'
  | 'glulam'
  | 'volume'
  | 'date'
  | 'status';
type Row = [key: RowKey, value: L];

export interface Shot {
  photo: ImageMetadata;
  drawing: ImageMetadata;
  /** from the old website: 1080 px, with a mark top left */
  oldSite?: boolean;
  alt: L;
}

export interface Project {
  slug: string;
  name: L;
  /** the plate on the home page and the head of the project sheet */
  plate: Shot;
  /** register: one short value per column */
  register: { place: L; system: L; year: L };
  /** rows for the home plate; `sheet` adds rows for the project page */
  rows: Row[];
  sheet?: Row[];
  sentence: L;
  strip?: { img: ImageMetadata; alt: L }[];
  gallery: Shot[];
  diagram?: { kind: SystemKey; caption: L };
}

const both = (v: string): L => ({ tr: v, en: v });
const drawn = (a: L): L => ({ tr: `${a.tr}: ölçü çizimi`, en: `${a.en}: survey drawing` });
export const drawingAlt = drawn;

const ter = {
  t01: { photo: ter01, drawing: ter01d, oldSite: true, alt: { tr: 'Makas dizisi, tarihi taş duvarların üzerinde', en: 'Rows of trusses above the historic stone walls' } },
  t03: { photo: ter03, drawing: ter03d, oldSite: true, alt: { tr: 'Ahşap kirişler ve çelik bağlantı plakaları, montaj sırasında', en: 'Timber beams with steel connector plates during assembly' } },
  t04: { photo: ter04, drawing: ter04d, oldSite: true, alt: { tr: 'Ahşap makaslar ve çelik bağlantı plakaları', en: 'Timber trusses with steel connector plates' } },
  t05: { photo: ter05, drawing: ter05d, oldSite: true, alt: { tr: 'Makaslar gökyüzüne karşı, alttan görünüş', en: 'Trusses against the sky, seen from below' } },
  t08: { photo: ter08, drawing: ter08d, oldSite: true, alt: { tr: 'Yapının dışı: çatı makasları taş cephenin üzerinde', en: 'Outside: the roof trusses on top of the stone facade' } },
};
const edi = {
  i06: { photo: ig06, drawing: ig06d, alt: { tr: 'Kubbe vinçle yerine alınıyor', en: 'The dome lifted into place by crane' } },
  i04: { photo: ig04, drawing: ig04d, alt: { tr: 'Arz Odası: lamine ahşap kubbe kaburgaları', en: 'Audience Hall: glulam dome ribs' } },
  i05: { photo: ig05, drawing: ig05d, alt: { tr: 'Kubbe, çatı taşıyıcısının içinde', en: 'The dome inside the roof structure' } },
  i03: { photo: ig03, drawing: ig03d, alt: { tr: 'CLT paneller şantiyede istiflenmiş', en: 'CLT panels stacked on site' } },
  i01: { photo: ig01, drawing: ig01d, alt: { tr: 'Cihannüma Kulesi: kubbe taşıyıcıları, alttan görünüş', en: 'Cihannüma Tower: the dome structure seen from below' } },
};
const ant = {
  a01: { photo: ant01, drawing: ant01d, oldSite: true, alt: { tr: 'Sedir ahşap çatı ve doğal taş ocak', en: 'Cedar roof and natural stone chimney' } },
  a02: { photo: ant02, drawing: ant02d, oldSite: true, alt: { tr: 'Taş ocak ve şömine, üstte ahşap çatı', en: 'Stone chimney and fireplace under the timber roof' } },
  a03: { photo: ant03, drawing: ant03d, oldSite: true, alt: { tr: 'Taş ocak ve çatı makasları', en: 'Stone chimney and roof trusses' } },
  a04: { photo: ant04, drawing: ant04d, oldSite: true, alt: { tr: 'Ahşap çatı ve doğal taş duvar', en: 'Timber roof and natural stone wall' } },
};
const gur = {
  g01: { photo: gur01, drawing: gur01d, oldSite: true, alt: { tr: 'Zeytin ağaçlarının arasında ahşap ev', en: 'The timber house among olive trees' } },
  g02: { photo: gur02, drawing: gur02d, oldSite: true, alt: { tr: 'Ahşap ev, merdiven ve taş temel', en: 'The timber house, its stair and stone base' } },
  g10: { photo: gur10, drawing: gur10d, oldSite: true, alt: { tr: 'Yapım sırasında ahşap iskelet, zeytinlikte', en: 'The timber frame during construction, in the olive grove' } },
  g13: { photo: gur13, drawing: gur13d, oldSite: true, alt: { tr: 'Ahşap verandadan zeytinliğe bakış', en: 'The view from the timber porch over the olive grove' } },
};

export const projects: Project[] = [
  {
    slug: 'edirne-sarayi',
    name: { tr: 'Edirne Sarayı', en: 'Edirne Palace' },
    plate: edi.i06,
    register: {
      place: both('Edirne'),
      system: { tr: 'Restorasyon, ahşap kubbe', en: 'Restoration, timber dome' },
      year: both(''),
    },
    rows: [
      ['place', both('Edirne')],
      ['work', { tr: 'Restorasyon, ahşap işleri', en: 'Restoration, timber works' }],
      ['system', { tr: 'Ahşap kubbe', en: 'Timber dome' }],
    ],
    sheet: [
      ['parts', { tr: 'Cihannüma Kulesi, Arz Odası', en: 'Cihannüma Tower, Audience Hall' }],
      ['material', { tr: 'CLT paneller', en: 'CLT panels' }],
    ],
    sentence: {
      tr: 'Saray restorasyonunun ahşap işleri: Cihannüma Kulesi ve Arz Odası kubbeleri.',
      en: 'The timber works of the palace restoration: the domes of the Cihannüma Tower and the Audience Hall.',
    },
    strip: [
      { img: ig04, alt: edi.i04.alt },
      { img: ig05, alt: edi.i05.alt },
    ],
    gallery: [edi.i06, edi.i04, edi.i05, edi.i03, edi.i01],
    diagram: {
      kind: 'clt',
      caption: { tr: 'CLT panel kesiti. Şantiyede kullanılan panellerin yapısı.', en: 'Section through a CLT panel, as used on site.' },
    },
  },
  {
    slug: 'tersane-istanbul',
    name: both('Tersane İstanbul'),
    plate: ter.t04,
    register: {
      place: both('İstanbul'),
      system: { tr: 'Makas çatı, lamine kiriş', en: 'Truss roof, glulam' },
      year: both('2023'),
    },
    rows: [
      ['place', both('İstanbul')],
      ['system', { tr: 'Makas çatı, lamine kiriş', en: 'Truss roof, glulam beams' }],
      ['span', { tr: `${num(SPAN_M, 'tr', 2)} m`, en: `${num(SPAN_M, 'en', 2)} m` }],
      ['volume', { tr: `${num(1000, 'tr')} m³`, en: `${num(1000, 'en')} m³` }],
      ['date', { tr: '10.03.2023', en: '10 March 2023' }],
    ],
    sheet: [
      ['type', { tr: 'Alışveriş merkezi çatısı', en: 'Shopping centre roof' }],
      ['glulam', both('62 m')],
    ],
    sentence: {
      tr: 'Alışveriş merkezi çatısı. Makaslar (üçgenlerden kurulan çatı taşıyıcıları) 17,65 m açıklığı arada kolon olmadan geçer; 62 m lamine kiriş (ince ahşap katmanların yapıştırılmasıyla üretilen kiriş) kullanıldı.',
      en: 'A shopping centre roof. The trusses (roof frames built from triangles) cross 17.65 m with no column in between; 62 m of glulam beam (beams glued up from thin layers of timber) went into it.',
    },
    gallery: [ter.t04, ter.t03, ter.t05, ter.t01, ter.t08],
    diagram: {
      kind: 'makas',
      caption: {
        tr: 'Makas kesiti · 17,65 m açıklık',
        en: 'Truss section · 17.65 m span',
      },
    },
  },
  {
    slug: 'sermayecik',
    name: both('Sermayecik'),
    plate: {
      photo: ig02,
      drawing: ig02d,
      alt: { tr: 'Sermayecik: yapım sürerken ahşap çatı taşıyıcısı, alttan', en: 'Sermayecik: the timber roof structure under construction, from below' },
    },
    register: {
      place: { tr: 'Altınova, Yalova', en: 'Altınova, Yalova' },
      system: { tr: 'Ahşap çatı', en: 'Timber roof' },
      year: { tr: 'Devam ediyor', en: 'In progress' },
    },
    rows: [
      ['place', { tr: 'Altınova, Yalova', en: 'Altınova, Yalova' }],
      ['system', { tr: 'Ahşap çatı', en: 'Timber roof' }],
      ['status', { tr: 'Devam ediyor', en: 'In progress' }],
    ],
    sentence: {
      tr: "Yalova Altınova'da süren bir iş: ahşap çatı taşıyıcısı yerinde kuruluyor.",
      en: 'Work in progress in Altınova, Yalova: the timber roof structure is going up on site.',
    },
    gallery: [
      {
        photo: ig02,
        drawing: ig02d,
        alt: { tr: 'Ahşap çatı taşıyıcısı, alttan görünüş', en: 'The timber roof structure, seen from below' },
      },
    ],
  },
  {
    slug: 'antalya-caglarca',
    name: both('Antalya Çağlarca'),
    plate: ant.a01,
    register: {
      place: both('Antalya'),
      system: { tr: 'Sedir, doğal taş', en: 'Cedar, natural stone' },
      year: both(''),
    },
    rows: [
      ['place', both('Antalya')],
      ['material', { tr: 'Sedir, doğal taş', en: 'Cedar, natural stone' }],
    ],
    sentence: {
      tr: 'Sedir ahşap ile doğal taş bir arada: ahşap çatı, taş ocak.',
      en: 'Cedar and natural stone together: a timber roof over a stone chimney.',
    },
    gallery: [ant.a01, ant.a02, ant.a03, ant.a04],
  },
  {
    slug: 'gurkoy',
    name: { tr: 'Muğla Dalaman Gürköy', en: 'Gürköy, Dalaman' },
    plate: gur.g01,
    register: {
      place: { tr: 'Dalaman, Muğla', en: 'Dalaman, Muğla' },
      system: { tr: 'Ahşap ev', en: 'Timber house' },
      year: both(''),
    },
    rows: [
      ['place', { tr: 'Dalaman, Muğla', en: 'Dalaman, Muğla' }],
      ['system', { tr: 'Ahşap ev', en: 'Timber house' }],
    ],
    sentence: {
      tr: 'Zeytin ağaçlarının arasında bir ahşap ev.',
      en: 'A timber house among olive trees.',
    },
    gallery: [gur.g01, gur.g02, gur.g10, gur.g13],
  },
];

export const projectBySlug = (slug: string) => projects.find((p) => p.slug === slug)!;
export const nextProject = (slug: string) => {
  const i = projects.findIndex((p) => p.slug === slug);
  return projects[(i + 1) % projects.length];
};
