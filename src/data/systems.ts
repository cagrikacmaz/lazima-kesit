import type { ImageMetadata } from 'astro';
import { num, SPAN_M, type Lang } from '../lib/format';
import trussRow from '../assets/photos/instagram/lazima-ig-07-makas-cati-dizisi.jpg';

type L = Record<Lang, string>;

export type SystemKey = 'log' | 'clt' | 'karkas' | 'makas';

export interface System {
  key: SystemKey;
  name: L;
  /** One plain sentence: what it is and where it is used. */
  sentence: L;
  specs: [label: L, value: L][];
  /** one line under the spec table, e.g. where the figures come from */
  specsNote?: L;
  photo?: { img: ImageMetadata; alt: L };
}

const both = (v: string): L => ({ tr: v, en: v });

export const systems: System[] = [
  {
    key: 'log',
    name: both('Log'),
    sentence: {
      tr: 'Log, üst üste dizilen masif ahşap profillerden kurulan duvar sistemidir; konutlarda, dağ ve bahçe evlerinde kullanılır.',
      en: 'Log is a wall system built from solid timber profiles stacked one on another; it is used for houses, mountain homes and garden homes.',
    },
    specs: [
      [{ tr: 'Profil kalınlığı', en: 'Profile thickness' }, both('80-280 mm')],
      [{ tr: 'Duvar', en: 'Wall' }, { tr: 'Masif ahşap', en: 'Solid timber' }],
      [{ tr: 'Kesim', en: 'Cutting' }, { tr: '5 eksen CNC', en: '5-axis CNC' }],
    ],
  },
  {
    key: 'clt',
    name: both('CLT'),
    sentence: {
      tr: 'CLT (çapraz lamine ahşap), katmanları birbirine dik yönde yapıştırılmış masif ahşap paneldir; çok katlı yapılarda, ek katlarda ve restorasyonlarda duvar, döşeme ve çatı olarak taşır.',
      en: 'CLT (cross-laminated timber) is a solid timber panel glued up from layers laid at right angles; it carries load as walls, floors and roofs in multi-storey buildings, extensions and restorations.',
    },
    specs: [
      [{ tr: 'Kalınlık', en: 'Thickness' }, both('60-300 mm')],
      [{ tr: 'Yangın dayanımı', en: 'Fire resistance' }, { tr: '30-90 dakika (REI 30-90)', en: '30-90 minutes (REI 30-90)' }],
      [{ tr: 'Isı iletkenliği', en: 'Thermal conductivity' }, { tr: '0,13 W/mK', en: '0.13 W/mK' }],
    ],
  },
  {
    key: 'karkas',
    name: { tr: 'Karkas', en: 'Timber frame' },
    sentence: {
      tr: 'Karkas, dikme ve kirişlerden kurulan ahşap iskelettir, duvar ve döşemeler bu iskeletin üzerine kapanır; konutlarda, ek katlarda ve hafif ticari yapılarda kullanılır.',
      en: 'Timber frame is a skeleton of posts and beams that walls and floors close over; it is used for houses, roof-top extensions and light commercial buildings.',
    },
    specs: [
      [{ tr: 'Taşıyıcı', en: 'Structure' }, { tr: 'Dikme ve kiriş', en: 'Posts and beams' }],
      [{ tr: 'Kapama', en: 'Enclosure' }, { tr: 'Duvar ve döşeme panelleri', en: 'Wall and floor panels' }],
      [{ tr: 'Kesim', en: 'Cutting' }, { tr: '5 eksen CNC', en: '5-axis CNC' }],
    ],
  },
  {
    key: 'makas',
    name: { tr: 'Makas', en: 'Truss' },
    sentence: {
      tr: 'Makas, üçgenlerden kurulan çatı taşıyıcısıdır ve arada kolon olmadan geniş açıklık geçer; alışveriş merkezi, spor salonu ve depo gibi geniş çatılarda kullanılır.',
      en: 'A truss is a roof frame built from triangles that crosses a wide span with no column in between; it is used for wide roofs such as shopping centres, sports halls and warehouses.',
    },
    specs: [
      [{ tr: 'Açıklık', en: 'Span' }, { tr: `${num(SPAN_M, 'tr', 2)} m`, en: `${num(SPAN_M, 'en', 2)} m` }],
      [{ tr: 'Lamine kiriş', en: 'Glulam beam' }, both('62 m')],
      [{ tr: 'Çatı', en: 'Roof' }, { tr: `${num(1000, 'tr')} m³`, en: `${num(1000, 'en')} m³` }],
    ],
    specsNote: { tr: 'Tersane İstanbul projesinden', en: 'From the Tersane İstanbul project' },
    photo: {
      img: trussRow,
      alt: {
        tr: 'Ahşap makaslar sıra halinde, iskele arasında, montaj sırasında',
        en: 'Timber trusses in a row between scaffolding, during assembly',
      },
    },
  },
];
