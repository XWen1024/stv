# Blog (`apps/blog`)

Steven Lynn's blog, served at <https://stv.pm/blog/>: a static site built from markdown in [`content/`](../../content) and served by the same Cloudflare Worker as the homepage.

- Three locales: Chinese (`/blog/`), English (`/blog/en/`) and Japanese (`/blog/ja/`), sharing locale definitions with the homepage through `@stv/i18n`. The interface, titles, summaries and glossary terms are translated; post bodies keep the language they were written in (`lang` in frontmatter).
- Content was exported once from the Notion database "Steven Lynn's Blog". The repository is now the source of truth; see [`operations/notion-export.md`](../operations/notion-export.md).
- No database or user accounts. Comments live in GitHub Discussions of this repository through giscus, loaded only when a reader scrolls to them. No analytics.
- One small runtime: the Worker script in `worker/` ([ADR 006](../decisions/006-highlight-worker.md)) draws highlight cards, rewrites link previews for shared highlights, fronts giscus for inline comments, and relays a talk's remote control between the presenter's console and phone ([ADR 008](../decisions/008-talk-remote-relay.md)).

Paths below are relative to `apps/blog/` unless they start with `content/`.

## Overview

```text
content/                       apps/blog/ (Astro, FSD)                    Cloudflare Worker
  posts/<slug>/index.md   ─┐
  posts/<slug>/cover.jpg   ├─► content collections ─► routes ─► static HTML ─► stv.pm/blog/
  posts/<slug>/*.html      │   (src/app/content.config.ts)            + /blog/posts/<slug>/*.html
  pages/*.md              ─┘   markdown pipeline (src/app/markdown)   + optimized images
```

Pages are decided at build time. The client-side code is progressive enhancement: the client router, the language and theme menu, search, the signature write-on, comments, the article enhancements (embed fitting, image zoom, code copy, Mermaid, marks drawn on as they are read, hover cards for links and glossary terms) and highlights (below).

## Content model

| Collection | Location | Id | Notes |
| --- | --- | --- | --- |
| `posts` | `content/posts/<slug>/index.md` | folder name | localized `title` / `summary`, `date`, `topics` (slugs from `entities/topic`), local `cover`, body `lang`, `detailsAltered` and `aiAssisted` (both default `false`), optional `music` |
| `pages` | `content/pages/<id>.md` | file name | about, projects, friends; `order` sets navigation order; optional `music` |
| `glossary` | `content/glossary/<id>.yaml` | file name | localized `term` and `definition`, optional `source` URL; explained in posts with `:term[…]{#id}` |
| `talks` | `content/talks/<slug>/talk.yaml` | folder name | localized `title`, `event`, `date`, default deck `lang`, optional `translations`; the built deck sits beside it in `slides/` ([adding a talk](../operations/local-dev.md#adding-a-talk)) |

Every post ends with a notice (`widgets/article/ArticleNotice`): a line for each flag the post sets, then the license from `site.license` in `shared/config` (CC BY-NC-SA 4.0). `detailsAltered: true` says names, organizations or details were anonymized or changed; set it whenever the body deviates from the facts for privacy. `aiAssisted: true` says the text was polished with AI.

Assets live next to the post that uses them. Images go through Astro's image pipeline; embedded HTML and video are copied verbatim to `/blog/posts/<slug>/<file>` by `src/app/integrations/post-assets.ts`. A `::bookmark` card's favicon is fetched from that site during the build and stored in `apps/blog/public/favicons/`; an existing file is reused, and deleting it fetches again. A site with no icon shows its initial. An X post embedded with `::embed` is fetched the same way: its data goes to `apps/blog/embeds/x/`, its images to `apps/blog/public/embeds/x/`, and the page is built from those files. Each external link in the text has its page's title and description read the same way, into `apps/blog/embeds/links/`, for its hover card ([markdown](../frontend/markdown.md#link-previews)). A song set with `music:` is resolved while the content syncs (the `music` schema in `content.config.ts` calls `loadTrack` in `app/music`), before the build copies `public/`, into `apps/blog/embeds/music/` and its cover into `apps/blog/public/embeds/music/` ([markdown](../frontend/markdown.md#music)).

## Routing and locales

| URL | Route file |
| --- | --- |
| `/blog/`, `/blog/en/`, `/blog/ja/` | `src/app/pages/blog/[...locale]/index.astro` |
| `/blog/posts/<slug>/` | `src/app/pages/blog/[...locale]/posts/[slug].astro` |
| `/blog/topics/<topic>/` | `src/app/pages/blog/[...locale]/topics/[topic].astro` |
| `/blog/archive/` | `src/app/pages/blog/[...locale]/archive.astro` |
| `/blog/about/`, `/blog/projects/`, `/blog/friends/` | `src/app/pages/blog/[...locale]/[page].astro` |
| `/blog/rss.xml`, `/blog/en/rss.xml`, `/blog/ja/rss.xml` | `src/app/pages/blog/[...locale]/rss.xml.ts` |
| `/blog/search-index.json` | `src/app/pages/blog/search-index.json.ts` |
| `/blog/og/site.jpg`, `/blog/og/posts/<slug>.jpg`, `/blog/og/pages/<id>.jpg`, `/blog/og/talks/<slug>.jpg` (and under `/blog/en/`, `/blog/ja/`; a talk's card only in its editions' languages) | `src/app/pages/blog/[...locale]/og/` |
| `/blog/giscus/light.css`, `/blog/giscus/dark.css` | `src/app/pages/blog/giscus/[scheme].css.ts` |
| `/blog/posts/<slug>/text.json` | `src/app/pages/blog/posts/[slug]/text.json.ts` |
| `/blog/og/posts/<slug>/story.jpg` (and under `/blog/en/`, `/blog/ja/`) | `src/app/pages/blog/[...locale]/og/posts/[id]/story.jpg.ts` |
| `/blog/og/quote-kit.json` | `src/app/pages/blog/og/quote-kit.json.ts` |
| `/blog[/(en|ja)]/og/quote/<og\|story>/<slug>/<anchor>.png` | Worker, `worker/interfaces/http/quote-card.ts` |
| `/blog/api/v1/highlights` (GET, POST) | Worker, `worker/interfaces/http/highlights.ts` |
| `/api/v1/talks/remote/<room>` (WebSocket) | Worker, `worker/interfaces/http/talk-remote.ts` |
| `/talks/<slug>/`, `/talks/<slug>/<locale>/` | `content/talks/<slug>/slides/`, served in dev and copied into the build by `src/app/integrations/talk-decks.ts`, with link-preview tags added to each edition's `index.html` (`talk-head.ts`) |
| `/talks/_shared/…` | `public/talks/_shared/`, shared viewer assets for standalone decks |
| `/talks/console/<locale>/` | `src/app/pages/talks/console/[locale].astro`, the console a deck frames on Esc (`widgets/talk-console`) |
| `/talks/remote/<locale>/` | `src/app/pages/talks/remote/[locale].astro`, the phone or tablet remote (`widgets/talk-remote`) |

`[...locale]` is `undefined` for Chinese, `en` for English, and `ja` for Japanese (`localeParams()` in `shared/i18n`, backed by `@stv/i18n`). Post bodies are rendered once; links between posts are written locale-free (`/posts/<slug>`) and pointed at the reader's locale in the browser by `features/localize-links`. With no manual `locale` stored in `localStorage`, `features/switch-locale/LocaleScript` redirects visitors before paint to the edition matching `navigator.languages` (and `/talks/_shared/deck-console.js` does the same for talk decks that publish multiple `hreflang` editions).

## Module boundaries

| Layer | In this project |
| --- | --- |
| `app` (Astro `srcDir`) | route files, document layout, global styles (on `@stv/design`), content config, markdown plugins, build integrations (`post-assets`, `talk-decks`, and dev-only `dev-studio`), the build-time song and lyrics lookup (`app/music`) |
| `pages` | one component per screen: home, topic, post, archive, info, not-found, the talk console, the talk remote, and the dev-only publish studio (`dev-studio`) |
| `widgets` | site header and footer, post grid, topic bar, article parts, the selection toolbar (`article-highlights`), archive timeline, post neighbours, the talk console (`talk-console`), remote (`talk-remote`), and the dev-only publish studio (`dev-studio`) |
| `features` | theme toggle, language options, search, post comments, the post's back link, embed fitting, image zoom, code copy, Mermaid, link localization, reveal on read, back to top, highlight sharing, post sharing (`share-post`), inline comments, link previews, glossary terms, the music player, the dev-only WeChat/Zhihu export client & rasterizer (`dev-studio`), and for talks: slide previews (`preview-slides`), deck settings (`configure-deck`), pairing and the encrypted channel (`remote-control`), ink on the stage (`annotate-slide`) |
| `entities` | `post`, `topic`, `info-page`, `highlight`, `glossary`, `track`, `talk`, `talk-remote` (the deck host contract, the remote's messages and wire), `publish-export` (WeChat/Zhihu AST compilers, Zhihu language map, ZIP packager) — content queries and pure rules |
| `shared` | i18n, site config, DOM helpers, the hover card (`hoverCards`, `HoverCard`), the share dialog (`ShareDialog`, `createShareDialog`), icons, the signature |

### Documented exception

Astro only routes files under `<srcDir>/pages`. `srcDir` is therefore `src/app`, and the route files in `src/app/pages/` belong to the **app** layer (routing entry). They stay thin: build static paths, wrap an FSD page from `src/pages/` in `app/layouts/Document.astro` (the talk console and remote use `app/layouts/TalkTool.astro`: no site chrome, `noindex`, dark, and their own stylesheet `app/styles/talk-tools.css`).

## Cross-cutting concerns

- **Design** — `app/styles/global.css` imports `@stv/design` (Navy Ink colors, Sunbeam's materials, the shared type and foundation; see [`frontend/design-system.md`](../frontend/design-system.md)), then the blog's own `tokens.css` (layout, figure kit), `prose.css`, `figures.css`, `reveal.css` and `transitions.css`.
- **Theme** — Sunbeam's `.dark` class on `<html>`, set before paint by `features/switch-theme/ui/ThemeScript.astro` from the stored `theme` (`light` or `dark`; the system's when nothing is stored) and reapplied on every client-side swap. Readers change it with the Dark mode switch in the header's menu. Components never branch on the theme.
- **Hover cards** — one card per article (`shared/ui/HoverCard`, driven by `hoverCards` in `shared/lib`) serves two sources: external links (`features/preview-link`) and glossary terms (`features/explain-term`). It opens after the pointer rests on an element for a moment, at once when the reader moves on to the next one, and on keyboard focus; terms also open on a tap. It stays open while the pointer is over it, and closes on Escape, on a text selection or a resize. The renderer reads the terms a body uses from `terms` in the rendered entry's frontmatter, which the markdown pipeline sets, and passes their entries to `ArticleBody`.
- **Reading aids** — `widgets/article/ArticleToc` follows the reader through a post. On wide screens it sits beside the column: the contents (a post needs three or more second- and third-level headings for them), then "back to top" once the reader is into the article. Narrower, both live in one floating dock that rises while the article is being read: the current section with a progress dial opens the contents, and past a hairline an arrow returns to the top; a post without contents keeps the arrow alone. Back to top (`features/scroll-to-top`) glides unless reduced motion is preferred, and moves focus to the post's title.
- **Motion** — Sunbeam easings and durations; view transitions name the header, page body, nav pill, switch thumbs, cards and covers. As the reader reaches them, a `<mark>` highlight sweeps across its words, a `<u>` underline is drawn beneath them, and a figure's solid wires are drawn one after another, each arrowhead landing as its wire arrives (`features/reveal-on-read`, `app/styles/reveal.css`). They wait only where the page runs scripts on a screen; in print, without scripts and with reduced motion they are simply there. Everything honours `prefers-reduced-motion`.
- **Copy** — every interface string is a key in `shared/i18n/dictionaries`.
- **Tokens outside the browser** — `app/styles/tokens.ts` reads the design tokens from `@stv/design` (`foundation.css`, `navy-ink.css`) and `tokens.css` at build time, for output the site's CSS cannot style: the Open Graph cards and the giscus theme.
- **Open Graph cards** — every page links a 1200×630 JPEG card (`app/og`). A post's card is the cover, edge to edge: the title in the display face and the signature sit at the lower left on a dark scrim. The card does not repeat the date, the reading time, the topics or the site host. Home, archive, topic and 404 pages use the site card (the signature alone); an info page uses its title; a talk's card, one per edition in its language, is its title with the event and date under it. Those have no cover, so they sit on a veiled photo (`app/og/assets/background.jpg`, "A close up of a wave" by Theo Bickel on Unsplash, Unsplash License). satori lays out the text; the scrim, signature and backdrop are SVG; sharp rasterizes both. Fonts are cut per card to the glyphs it uses and pinned to the site's variable-font settings with `subset-font`, since satori draws variable fonts at their default instance. A character no face covers fails the build.
- **Talk link previews** — a deck is a standalone page outside `Document.astro`, so `app/integrations/talk-head.ts` writes its description, canonical link, `og:` and `twitter:card` tags into the `<head>` of each edition's `index.html`, from `talk.yaml`: the title in the edition's language, `{event} · {date}` (`talk.summary`) as the description, the edition's URL, and its card. A deck that declares its own description or `og:` tags fails the build, as does a declared translation without `slides/<locale>/index.html`.

## Sharing a post

Every post has a share button across from its back link (`features/share-post`, placed by `widgets/article/ArticleHeader`). It opens the same dialog as sharing a highlight: the post's portrait card to save and the post's address to copy.

The card is drawn at build time for each post and locale (`app/og/story.ts`, served at `postStoryPath` from `shared/config`): 1080×1440 in the light scheme, the cover at 16:9 with rounded corners, the title in the display face, as many lines of the summary as fit, then under a rule the signature and a QR code to the post in that locale. It shares its size, margins and footer with a highlight's portrait card and names no host. The button fetches the card as the pointer reaches it, so the dialog usually opens on it drawn.

## Music player

A post or page with `music:` shows a raised card under its header (`features/play-music`): the cover, the title linking to YouTube Music, the artist, a primary play button and a position slider. Once the song starts, its lyrics open below: the sung line in full text color, the others muted, the list gliding to keep the sung line a little above the middle, a translation under each line when the page's active locale matches the translation's language and differs from the lyrics'. A line seeks there. While the song plays, the cover gives way to the video, cut to the same square.

- **Player.** youtube-nocookie.com's player in an iframe inside a single persistent host (`features/play-music/ui/PersistentMusicHost.astro`, mounted in `SiteShell.astro` with `transition:persist="music-host"` and driven by `@stv/music/player-store`). The page loads no script from YouTube: `@stv/music/youtube-embed` speaks the messages the IFrame API exchanges with the embed (`listening`, `command`, `infoDelivery`, `onStateChange`, `onError`), and counts the position forward between the player's reports so the lyrics move smoothly.
- **Dock.** Once a song has started (on the homepage or on any post/page), scrolling the active card out of view or navigating to another page keeps a floating capsule at the bottom of the window: the cover, the line being sung (title and artist between lines), next track (for multi-track playlists), and play/pause. Tapping the line returns to the active card (scrolling to it in place, or navigating back to its source page). Below the contents breakpoint it rides above the contents dock when that is shown.
- **Unplayable.** A video its owner does not allow in embeds (or removed) reports an error; the card then says it cannot be played here and links to YouTube Music in place of the controls.
- **Navigation.** Client-router swaps preserve the live `music-host` DOM node in place (`app/transitions.ts`), so playback continues uninterrupted across the homepage, blog, posts, topics, archive, and info pages.

## Highlights

Selecting text in a post shows a toolbar above it (below it on touch screens, where the system's menu sits above); the browser's own context menu stays. The toolbar comments on the passage or shares it.

- **Anchors.** `app/markdown/rehype-text-blocks` numbers the article's leaf text blocks (`data-block`). A passage is `start.offset-end.offset` in those blocks, counted as `textContent` counts (`entities/highlight`). The build publishes each post's block texts as `text.json`, so the Worker resolves an anchor to the same words. Editing a post above a passage can move it; an anchor that no longer fits is ignored.
- **Sharing** (`features/share-highlight`). The dialog shows the passage's portrait card (`story`, with a QR code back to the passage) to save, and copies `…/posts/<slug>/?hl=<anchor>`. That link opens the post with the passage marked and scrolled into view; its link preview is the landscape card (`og`), which the Worker puts into the page's `og:` tags. The landscape card is the passage and the post's title. The portrait card is the passage, the signature, the post's title and the QR code. The dialog itself (`ShareDialog` and `createShareDialog` in `shared`) is the one a post's share button opens (below).
- **Inline comments** (`features/highlight-comments`). A comment on a passage is an ordinary comment in the post's giscus discussion. It opens with the passage quoted and linked back to it, for people reading the thread under the post; at the end of that line an empty link, `[](…/posts/<slug>/?hl=<anchor>)`, is the comment's meta (`entities/highlight/model/comment.ts`). giscus returns only GitHub's rendered HTML, which drops HTML comments, unused link definitions and `data-` attributes but keeps a link with no text, invisible to readers. Comments carrying that link are drawn beside their passage: a dashed underline in the text, a card in a rail beside the column where there is room, a popover on narrower screens. Readers sign in through giscus; the session giscus keeps in `localStorage` (`giscus-session`) is shared with its widget. A comment written before signing in survives the round trip through GitHub.
- **Worker** (`worker/`, DDD). `domain` holds the card layout and reuses the anchor and comment rules from `src/entities/highlight/model` and the talk remote wire contract from `src/entities/talk-remote/model/wire.ts`; `application` the use cases (share page, card, list and add comments, and `/api/music/<videoId>` song resolution for the homepage playlist via `@stv/music/lookup`); `infrastructure` giscus, GitHub, Google Fonts, the assets binding, the cache, rasterizing and the talk-remote room; `interfaces/http` the routes and the API envelope. Cards are cached a day, the comment list a minute (cleared when a comment is added), and resolved songs a week.
