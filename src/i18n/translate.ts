import { DEFAULT_LOCALE, LOCALE_META, type Locale } from './config';
import { messages } from './messages';

export type { Locale } from './config';

export function interpolate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match,
  );
}

export function hasMessage(locale: Locale, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(messages[locale], key);
}

export function t(locale: Locale, key: string, vars?: Record<string, string | number>): string {
  const localized = messages[locale]?.[key];
  const template = localized ?? messages[DEFAULT_LOCALE][key] ?? key;
  return interpolate(template, vars);
}

export function translator(locale: Locale): (key: string, vars?: Record<string, string | number>) => string {
  return (key, vars) => t(locale, key, vars);
}

export function formatNumber(value: number, locale: Locale): string {
  try {
    return new Intl.NumberFormat(LOCALE_META[locale].numberLocale).format(value);
  } catch {
    return String(value);
  }
}

export function formatDate(
  value: Date | string | number,
  locale: Locale,
  options: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short', year: 'numeric' },
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  try {
    return new Intl.DateTimeFormat(LOCALE_META[locale].numberLocale, options).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

/** Complete message map for the active locale (English keys + local overrides). */
export function getClientMessages(locale: Locale): Record<string, string> {
  const merged: Record<string, string> = {};
  for (const source of [messages[DEFAULT_LOCALE], messages[locale]]) {
    for (const [key, value] of Object.entries(source ?? {})) {
      if (typeof value === 'string') merged[key] = value;
    }
  }
  return merged;
}

export function getClientPayload(locale: Locale) {
  return {
    locale,
    dir: LOCALE_META[locale].dir,
    messages: getClientMessages(locale),
  };
}
