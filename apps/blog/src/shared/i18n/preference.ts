import { LOCALE_STORAGE_KEY, isLocale, type Locale } from './locales';

/** Reads the reader's persisted manual locale choice, or `null` if unset/unavailable. */
export function readLocalePreference(): Locale | null {
  try {
    const stored = localStorage.getItem(LOCALE_STORAGE_KEY);
    return isLocale(stored) ? stored : null;
  } catch {
    return null;
  }
}

/** Persists the reader's manual locale choice so automatic redirects stop overriding it. */
export function saveLocalePreference(locale: Locale): void {
  try {
    localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // Ignore storage errors in restricted browsing contexts.
  }
}
