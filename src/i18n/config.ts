export const LOCALE_COOKIE = 'klipx_lang';

export const LOCALES = ['en', 'hi', 'ur', 'ar', 'zh', 'ja', 'pt', 'nl'] as const;
export type Locale = (typeof LOCALES)[number];

export interface LocaleMeta {
  code: Locale;
  /** English label used in documentation and fallbacks. */
  label: string;
  /** Name shown in the language switcher. */
  nativeName: string;
  dir: 'ltr' | 'rtl';
  htmlLang: string;
  ogLocale: string;
  numberLocale: string;
  flagLabel: string;
}

export const DEFAULT_LOCALE: Locale = 'en';

export const LOCALE_META: Record<Locale, LocaleMeta> = {
  en: {
    code: 'en',
    label: 'English (Default)',
    nativeName: 'English',
    dir: 'ltr',
    htmlLang: 'en',
    ogLocale: 'en_US',
    numberLocale: 'en-US',
    flagLabel: 'United Kingdom',
  },
  hi: {
    code: 'hi',
    label: 'India',
    nativeName: 'हिन्दी',
    dir: 'ltr',
    htmlLang: 'hi',
    ogLocale: 'hi_IN',
    numberLocale: 'hi-IN',
    flagLabel: 'India',
  },
  ur: {
    code: 'ur',
    label: 'Pakistan',
    nativeName: 'اردو',
    dir: 'rtl',
    htmlLang: 'ur',
    ogLocale: 'ur_PK',
    numberLocale: 'ur-PK',
    flagLabel: 'Pakistan',
  },
  ar: {
    code: 'ar',
    label: 'Arab',
    nativeName: 'العربية',
    dir: 'rtl',
    htmlLang: 'ar',
    ogLocale: 'ar_AR',
    numberLocale: 'ar-SA',
    flagLabel: 'Arab',
  },
  zh: {
    code: 'zh',
    label: 'China',
    nativeName: '中文',
    dir: 'ltr',
    htmlLang: 'zh-CN',
    ogLocale: 'zh_CN',
    numberLocale: 'zh-CN',
    flagLabel: 'China',
  },
  ja: {
    code: 'ja',
    label: 'Japan',
    nativeName: '日本語',
    dir: 'ltr',
    htmlLang: 'ja',
    ogLocale: 'ja_JP',
    numberLocale: 'ja-JP',
    flagLabel: 'Japan',
  },
  pt: {
    code: 'pt',
    label: 'Portugal',
    nativeName: 'Português',
    dir: 'ltr',
    htmlLang: 'pt-PT',
    ogLocale: 'pt_PT',
    numberLocale: 'pt-PT',
    flagLabel: 'Portugal',
  },
  nl: {
    code: 'nl',
    label: 'Belanda (Dutch)',
    nativeName: 'Nederlands',
    dir: 'ltr',
    htmlLang: 'nl',
    ogLocale: 'nl_NL',
    numberLocale: 'nl-NL',
    flagLabel: 'Netherlands',
  },
};

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}

export function resolveLocale(value: unknown): Locale {
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

export function getLocaleMeta(locale: Locale): LocaleMeta {
  return LOCALE_META[locale];
}
