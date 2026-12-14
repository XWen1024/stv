import { readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import type { InfoPage } from '@entities/info-page';
import type { Post } from '@entities/post';
import type { Talk } from '@entities/talk';
import { talkOgPath } from '@shared/config';
import { localizePath, type Locale } from '@shared/i18n';
import { talkSummary } from '@app/integrations/talk-head';
import { OG_IMAGE_SIZE } from './size';

export { OG_IMAGE_SIZE };

/** What an Open Graph card shows; one card per page and locale. */
export type Card =
  | { kind: 'site'; locale: Locale }
  | { kind: 'post'; locale: Locale; title: string; cover: Buffer }
  | { kind: 'page'; locale: Locale; title: string }
  | { kind: 'talk'; locale: Locale; title: string; summary: string };

/** Public path of a card image; the route files under `pages/[...locale]/og/` serve them. */
export const ogImagePath = {
  site: (locale: Locale) => localizePath(locale, '/og/site.jpg'),
  post: (locale: Locale, id: string) => localizePath(locale, `/og/posts/${id}.jpg`),
  page: (locale: Locale, id: string) => localizePath(locale, `/og/pages/${id}.jpg`),
  /** Drawn only in the languages the talk has an edition in. */
  talk: (locale: Locale, id: string) => localizePath(locale, talkOgPath(id)),
};

export const siteCard = (locale: Locale): Card => ({ kind: 'site', locale });

/**
 * A post's cover, read from the source file beside the post. Posts name it
 * `cover.<ext>` (see docs/frontend/markdown.md); Astro does not expose the
 * source path of an imported image.
 */
export const readCover = (post: Post) => readFile(join(dirname(resolve(post.filePath!)), `cover.${post.data.cover.format}`));

export async function postCard(post: Post, locale: Locale): Promise<Card> {
  return {
    kind: 'post',
    locale,
    title: post.data.title[locale],
    cover: await readCover(post),
  };
}

export const pageCard = (page: InfoPage, locale: Locale): Card => ({ kind: 'page', locale, title: page.data.title[locale] });

/** A talk's card in one edition's language: its title, and the event and date under it. */
export const talkCard = (talk: Talk, locale: Locale): Card => ({
  kind: 'talk',
  locale,
  title: talk.data.title[locale],
  summary: talkSummary(locale, talk.data.event, talk.data.date),
});
