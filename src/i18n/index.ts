import tr from './tr';
import en from './en';
import type { Lang } from '../lib/format';

export type Dict = typeof tr;
export const dict: Record<Lang, Dict> = { tr, en };
export const t = (lang: Lang): Dict => dict[lang];
