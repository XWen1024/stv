/**
 * Link-preview metadata for a talk's standalone deck. A deck is a finished
 * static site that knows nothing of the blog, so the talk-deck integration
 * writes these tags into the `<head>` of each edition's `index.html`, from
 * `talk.yaml`. They point at the card `pages/blog/[...locale]/og/talks/`
 * draws for the edition's language.
 *
 * Loaded by `astro.config.ts`, where the `@shared` aliases do not resolve:
 * imports stay relative.
 */
import { site, talkEditionPath, talkOgPath } from '../../shared/config/site';
import { LOCALE_META, formatDate, localizePath, t, type Locale, type Localized } from '../../shared/i18n';
import { OG_IMAGE_SIZE } from '../og/size';

export interface TalkInfo {
  slug: string;
  title: Localized;
  event: string;
  date: Date;
  /** The language served at the deck's root. */
  lang: Locale;
  translations: readonly Locale[];
}

/** Every language a talk is published in, the default first. */
export const talkEditions = ({ lang, translations }: Pick<TalkInfo, 'lang' | 'translations'>): Locale[] => [lang, ...translations];

/** Where it was given and when, in the edition's language. */
export const talkSummary = (locale: Locale, event: string, date: Date) => t(locale, 'talk.summary', { event, date: formatDate(date, locale) });

const escapeAttribute = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const tag = (name: 'meta' | 'link', attributes: Record<string, string>) =>
  `<${name} ${Object.entries(attributes)
    .map(([key, value]) => `${key}="${escapeAttribute(value)}"`)
    .join(' ')}>`;

/** The tags for one edition, one per line. */
export function talkHead(talk: TalkInfo, edition: Locale): string {
  const title = talk.title[edition];
  const description = talkSummary(edition, talk.event, talk.date);
  const url = new URL(talkEditionPath(talk.slug, edition, talk.lang), site.url).href;
  const image = new URL(localizePath(edition, talkOgPath(talk.slug)), site.url).href;
  const og = (property: string, content: string) => tag('meta', { property, content });
  return [
    tag('meta', { name: 'description', content: description }),
    tag('meta', { name: 'author', content: site.author }),
    tag('link', { rel: 'canonical', href: url }),
    og('og:type', 'website'),
    og('og:title', title),
    og('og:description', description),
    og('og:url', url),
    og('og:site_name', t(edition, 'site.title')),
    og('og:locale', LOCALE_META[edition].og),
    ...talkEditions(talk)
      .filter((other) => other !== edition)
      .map((other) => og('og:locale:alternate', LOCALE_META[other].og)),
    og('og:image', image),
    og('og:image:type', 'image/jpeg'),
    og('og:image:width', String(OG_IMAGE_SIZE.width)),
    og('og:image:height', String(OG_IMAGE_SIZE.height)),
    og('og:image:alt', title),
    tag('meta', { name: 'twitter:card', content: 'summary_large_image' }),
  ].join('\n');
}

/**
 * The edition's page with the tags placed at the end of its `<head>`. A deck
 * that declares its own description or Open Graph tags is an error:
 * `talk.yaml` is their one source.
 */
export function withTalkHead(html: string, talk: TalkInfo, edition: Locale, source: string): string {
  if (/<meta\b[^>]*\b(?:property=["']?og:|name=["']?description\b)/i.test(html)) {
    throw new Error(`${source}: declares its own description or og: tags; they come from talk.yaml`);
  }
  const end = html.search(/<\/head>/i);
  if (end < 0) throw new Error(`${source}: no </head> to put the link-preview tags in`);
  return `${html.slice(0, end)}${talkHead(talk, edition)}\n${html.slice(end)}`;
}
