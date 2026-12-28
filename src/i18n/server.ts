import { DEFAULT_LOCALE, resolveLocale, type Locale } from './config';
import { getClientPayload, t, translator } from './translate';

export function getLocale(Astro: { locals?: { locale?: Locale } }): Locale {
  return resolveLocale(Astro.locals?.locale ?? DEFAULT_LOCALE);
}

export function useTranslator(locale: Locale) {
  return translator(locale);
}

export { getClientPayload, t };
