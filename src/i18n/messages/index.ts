import { en } from './en';
import { hi } from './hi';
import { ur } from './ur';
import { ar } from './ar';
import { zh } from './zh';
import { ja } from './ja';
import { pt } from './pt';
import { nl } from './nl';
import type { Locale } from '../config';

export const messages: Record<Locale, Partial<Record<string, string>>> = {
  en,
  hi,
  ur,
  ar,
  zh,
  ja,
  pt,
  nl,
};
