/// <reference types="astro/client" />

declare namespace App {
  interface Locals {
    /** User yang sedang login (diisi oleh `src/middleware.ts`), atau null bila belum login. */
    user: import('./lib/auth').SessionUser | null;
    /** Bahasa aktif berdasarkan cookie `klipx_lang` (default: en). */
    locale: import('./i18n/config').Locale;
    /** Correlation ID untuk respons dan log server. */
    requestId: string;
  }
}
