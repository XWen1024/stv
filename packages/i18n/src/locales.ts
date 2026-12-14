/** Locales published across the site (homepage and blog). */
export const LOCALES = ['en', 'ja', 'zh'] as const;
export type Locale = (typeof LOCALES)[number];

/** LocalStorage key that records a reader's manual language choice across surfaces. */
export const LOCALE_STORAGE_KEY = 'locale';

/** An `<link rel="alternate" hreflang="...">` entry read from the document head. */
export interface AlternateLink {
  hreflang: string;
  href: string;
}

/** A value localized into every published locale. */
export type Localized<T = string> = Record<Locale, T>;

/** Homepage default locale, served at `/`. */
export const DEFAULT_HOME_LOCALE: Locale = 'en';

/** Blog default locale, served at `/blog/`. */
export const DEFAULT_BLOG_LOCALE: Locale = 'zh';

/** Public URL prefix for the blog surface. */
export const BLOG_BASE_PATH = '/blog';

/**
 * Per-locale metadata shared by every surface:
 * - `htmlLang`: BCP 47 tag for `<html lang>`, `hreflang`, and CJK font selection
 * - `label`: short uppercase code
 * - `name`: language name in its own script, for the language switcher
 * - `intl`: locale identifier for `Intl` formatters
 * - `og`: Open Graph locale tag
 * - `giscus`: giscus widget language code
 */
export const LOCALE_META = {
  en: { htmlLang: 'en', label: 'EN', name: 'English', intl: 'en-US', og: 'en_US', giscus: 'en' },
  ja: { htmlLang: 'ja', label: 'JA', name: '日本語', intl: 'ja-JP', og: 'ja_JP', giscus: 'ja' },
  zh: { htmlLang: 'zh-CN', label: 'ZH', name: '简体中文', intl: 'zh-CN', og: 'zh_CN', giscus: 'zh-CN' },
} as const satisfies Record<
  Locale,
  { htmlLang: string; label: string; name: string; intl: string; og: string; giscus: string }
>;

export function isLocale(value: string | null | undefined): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}

/** Public path of the homepage in a locale: `/` for the default (`en`), `/ja/`, `/zh/`. */
export function homeLocalePath(locale: Locale): string {
  return locale === DEFAULT_HOME_LOCALE ? '/' : `/${locale}/`;
}

/** Public URL base of the blog in a locale: `/blog` for the default (`zh`), `/blog/en`, `/blog/ja`. */
export function blogLocaleBase(locale: Locale): string {
  return locale === DEFAULT_BLOG_LOCALE ? BLOG_BASE_PATH : `${BLOG_BASE_PATH}/${locale}`;
}

/** Public URL path for a locale-independent blog route (e.g. `/`, `/posts/slug/`). */
export function blogLocalePath(locale: Locale, path = '/'): string {
  return `${blogLocaleBase(locale)}${path}`;
}

/** Removes the `/blog[/<locale>]` prefix from a blog pathname, leaving a leading `/`. */
export function stripBlogLocale(pathname: string): string {
  if (!pathname.startsWith(`${BLOG_BASE_PATH}/`)) return '/';
  const path = pathname.slice(BLOG_BASE_PATH.length);
  const [, first, ...rest] = path.split('/');
  return first && first !== DEFAULT_BLOG_LOCALE && isLocale(first) ? `/${rest.join('/')}` : path;
}

/** Extracts the blog locale from a `/blog/...` pathname. */
export function blogLocaleOfPath(pathname: string): Locale {
  const first = pathname.split('/')[2];
  return first && first !== DEFAULT_BLOG_LOCALE && isLocale(first) ? first : DEFAULT_BLOG_LOCALE;
}

/** Extracts the locale from any site pathname (homepage or blog). */
export function siteLocaleOfPath(pathname: string): Locale {
  if (pathname === BLOG_BASE_PATH || pathname.startsWith(`${BLOG_BASE_PATH}/`)) {
    return blogLocaleOfPath(pathname);
  }
  const first = pathname.split('/')[1];
  return first && first !== DEFAULT_HOME_LOCALE && isLocale(first) ? first : DEFAULT_HOME_LOCALE;
}

/** Picks the reader's locale from a localized record. */
export function pick<T>(value: Localized<T>, locale: Locale): T {
  return value[locale];
}

/** Extracts a supported `Locale` from a BCP 47 language tag (e.g. `zh-CN` -> `zh`). */
export function localeFromTag(tag: string | null | undefined): Locale | null {
  if (!tag) return null;
  const base = tag.trim().toLowerCase().split(/[-_]/)[0];
  return isLocale(base) ? base : null;
}

/** Picks the first browser language that matches one of the available locales. */
export function resolvePreferredLocale(
  languages: readonly string[],
  available: readonly Locale[] = LOCALES,
): Locale | null {
  for (const tag of languages) {
    const locale = localeFromTag(tag);
    if (locale && available.includes(locale)) return locale;
  }
  return null;
}

/**
 * Resolves the pathname a visitor should be redirected to based on browser
 * language preferences and the page's `<link rel="alternate">` links.
 * Returns `null` when a manual preference is stored, no alternate edition
 * matches, or the current page already matches the preferred language.
 */
export function resolveLocaleRedirect(options: {
  currentLang: string;
  currentPathname: string;
  baseHref: string;
  alternates: readonly AlternateLink[];
  browserLanguages: readonly string[];
  storedLocale: string | null;
}): string | null {
  if (isLocale(options.storedLocale)) return null;

  const targets = new Map<Locale, string>();
  for (const link of options.alternates) {
    if (!link.href || link.hreflang.toLowerCase() === 'x-default') continue;
    const locale = localeFromTag(link.hreflang);
    if (!locale) continue;
    try {
      targets.set(locale, new URL(link.href, options.baseHref).pathname);
    } catch {
      // Ignore malformed alternate URLs.
    }
  }
  if (targets.size < 2) return null;

  const preferred = resolvePreferredLocale(options.browserLanguages, [...targets.keys()]);
  if (!preferred) return null;

  const currentLocale = localeFromTag(options.currentLang);
  const targetPath = targets.get(preferred);
  if (!targetPath || preferred === currentLocale || targetPath === options.currentPathname) {
    return null;
  }
  return targetPath;
}
