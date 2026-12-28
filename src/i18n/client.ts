import { DEFAULT_LOCALE, LOCALE_META, type Locale } from './config';

export interface ClientI18nPayload {
  locale: Locale;
  dir: 'ltr' | 'rtl';
  messages: Record<string, string>;
}

declare global {
  interface Window {
    __KLIPX_I18N__?: ClientI18nPayload;
    __klipxT?: (key: string, vars?: Record<string, string | number>) => string;
  }
}

export function interpolate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match,
  );
}

export function getClientLocale(): Locale {
  return window.__KLIPX_I18N__?.locale ?? DEFAULT_LOCALE;
}

export function getClientDir(): 'ltr' | 'rtl' {
  return window.__KLIPX_I18N__?.dir ?? LOCALE_META[getClientLocale()].dir;
}

export function formatClientNumber(value: number): string {
  try {
    return new Intl.NumberFormat(LOCALE_META[getClientLocale()].numberLocale).format(value);
  } catch {
    return String(value);
  }
}

export function t(key: string, vars?: Record<string, string | number>): string {
  const payload = window.__KLIPX_I18N__;
  const template = payload?.messages?.[key] ?? key;
  return interpolate(template, vars);
}

export function getClientTranslator(): (key: string, vars?: Record<string, string | number>) => string {
  const payload = window.__KLIPX_I18N__;
  return (key, vars) => {
    const template = payload?.messages?.[key] ?? key;
    return interpolate(template, vars);
  };
}
