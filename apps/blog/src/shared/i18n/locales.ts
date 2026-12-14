import {
  DEFAULT_BLOG_LOCALE,
  LOCALE_META,
  LOCALE_STORAGE_KEY,
  LOCALES,
  blogLocaleBase,
  blogLocaleOfPath,
  blogLocalePath,
  homeLocalePath,
  isLocale,
  localeFromTag,
  resolveLocaleRedirect,
  resolvePreferredLocale,
  siteLocaleOfPath,
  stripBlogLocale,
  type Locale,
  type Localized,
} from '@stv/i18n';

export {
  LOCALE_META,
  LOCALE_STORAGE_KEY,
  blogLocaleBase,
  homeLocalePath,
  isLocale,
  localeFromTag,
  resolveLocaleRedirect,
  resolvePreferredLocale,
  siteLocaleOfPath,
  type Locale,
  type Localized,
};

export const locales = LOCALES;
export const defaultLocale: Locale = DEFAULT_BLOG_LOCALE;

/** BCP 47 tags for `lang` attributes and `hreflang` links. */
export const languageTags: Record<Locale, string> = {
  en: LOCALE_META.en.htmlLang,
  ja: LOCALE_META.ja.htmlLang,
  zh: LOCALE_META.zh.htmlLang,
};

/** Static paths for `[...locale]` routes: the default blog locale (`zh`) has no prefix. */
export function localeParams() {
  return locales.map((locale) => ({
    params: { locale: locale === defaultLocale ? undefined : locale },
    props: { locale },
  }));
}

export function localeFromParam(param: string | undefined): Locale {
  if (param === undefined) return defaultLocale;
  if (!isLocale(param)) throw new Error(`Unknown locale "${param}"`);
  return param;
}

/** Builds the public URL path for a locale-independent blog route. */
export const localizePath = blogLocalePath;

/** The locale-independent part of a blog pathname. */
export const stripLocale = stripBlogLocale;

/** Extracts the blog locale from a pathname. */
export const localeOfPath = blogLocaleOfPath;
