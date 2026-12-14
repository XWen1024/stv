# @stv/i18n

Shared trilingual (`en`, `ja`, `zh`) locale definitions, metadata, and URL path helpers for the homepage (`@stv/home`), the blog (`@stv/blog`), and the Cloudflare Worker.

- Homepage routes: `/` (`en`), `/ja/`, `/zh/`
- Blog routes: `/blog/` (`zh`), `/blog/en/`, `/blog/ja/`
- Each surface keeps its own UI copy dictionaries; this package holds the single source of truth for locale identifiers, BCP 47 / Open Graph / giscus tags, path helpers, and browser language redirect resolution (`LOCALE_STORAGE_KEY`, `resolvePreferredLocale`, `resolveLocaleRedirect`).
