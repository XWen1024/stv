export const site = {
  url: 'https://stv.pm',
  author: 'Steven Lynn',
  handle: 'stvlynn',
  repository: 'https://github.com/stvlynn/stv',
  links: {
    github: 'https://github.com/stvlynn',
    x: 'https://x.com/Stv_Lynn',
  },
  /**
   * Comments are GitHub Discussions on this repository, shown by giscus.
   * The ids come from GitHub's GraphQL API (`repository.id` and the
   * discussion category's `id`).
   */
  /** License every post is published under, named at the end of each post. */
  license: {
    name: 'CC BY-NC-SA 4.0',
    url: 'https://creativecommons.org/licenses/by-nc-sa/4.0/',
  },
  comments: {
    repo: 'stvlynn/stv',
    repoId: 'R_kgDOV9qoRg',
    category: 'Announcements',
    categoryId: 'DIC_kwDOV9qoRs4DMFA4',
  },
} as const;

/**
 * Files next to a post that are served verbatim instead of going through the
 * image pipeline: embedded HTML documents and video.
 */
export const passthroughAssetExtensions = ['.html', '.mov', '.mp4', '.webm', '.pdf'] as const;

/** Public URL prefix that a post and its passthrough assets live under. */
export const blogBasePath = '/blog';
export const postsBasePath = '/posts';

/** Public URL prefix that each talk's deck is served under: `/talks/<slug>/`. */
export const talksBasePath = '/talks';

/**
 * Where one edition of a talk's deck is served: the default language at
 * `/talks/<slug>/`, each translation under `/talks/<slug>/<locale>/`.
 */
export const talkEditionPath = (slug: string, edition: string, defaultEdition: string) =>
  `${talksBasePath}/${slug}/${edition === defaultEdition ? '' : `${edition}/`}`;

/** A post's portrait share card inside a blog locale, in that locale's words: `/blog[/<locale>]/og/posts/<slug>/story.jpg`. */
export const postStoryPath = (slug: string) => `/og/posts/${slug}/story.jpg`;

/** A talk's Open Graph card inside a blog locale, the edition's language: `/blog[/<locale>]/og/talks/<slug>.jpg`. */
export const talkOgPath = (slug: string) => `/og/talks/${slug}.jpg`;

/**
 * Paths under `/talks/` that are pages of this site, not decks: the console a
 * deck opens on Esc, the phone remote, and the deck-side scripts. A talk slug
 * may not take one of them.
 */
export const talkToolPaths = { console: 'console', remote: 'remote', shared: '_shared' } as const;

/** The console page a deck in `locale` loads into its frame. */
export const talkConsolePath = (locale: string) => `${talksBasePath}/${talkToolPaths.console}/${locale}/`;
/** The remote page a phone opens from the pairing QR code. */
export const talkRemotePath = (locale: string) => `${talksBasePath}/${talkToolPaths.remote}/${locale}/`;

/**
 * A talk's short link, declared under `links` in its `talk.yaml`: the name is
 * the last path segment of `/talks/<slug>/<name>`, which redirects (302) to
 * the declared URL. Slides encode these in QR codes instead of long URLs.
 */
export const talkLinkName = /^[a-z0-9][a-z0-9-]*$/;
export const talkLinkPath = (slug: string, name: string) => `${talksBasePath}/${slug}/${name}`;
