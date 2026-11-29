export type Lang = 'tr' | 'en';

const LOCALE: Record<Lang, string> = { tr: 'tr-TR', en: 'en-GB' };

/** 17,65 · 1.000 in Turkish; 17.65 · 1,000 in English. */
export function num(value: number, lang: Lang, digits = 0): string {
  return new Intl.NumberFormat(LOCALE[lang], {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    useGrouping: true,
  }).format(value);
}

/** Splits a formatted number at the decimal separator for typographic control. */
export function numParts(value: number, lang: Lang, digits = 0): { int: string; dec: string; sep: string } {
  const s = num(value, lang, digits);
  const sep = lang === 'tr' ? ',' : '.';
  const i = s.lastIndexOf(sep);
  return digits > 0 && i > -1 ? { int: s.slice(0, i), dec: s.slice(i + 1), sep } : { int: s, dec: '', sep };
}

export const SPAN_M = 17.65;
