# Markdown dialect

Posts are CommonMark + GFM, with math and a few directives. The pipeline lives in `apps/blog/src/app/markdown/`.

## Frontmatter

```yaml
---
title: { zh: 标题, en: Title, ja: タイトル }
summary: { zh: 摘要, en: Summary, ja: 要約 }
date: 2026-08-07
topics: [agent, coding]   # slugs from entities/topic
cover: ./cover.jpg                           # required, named cover.<ext>, next to index.md
icon: 🛶                                     # optional
lang: zh                                     # language of the body
detailsAltered: true                         # optional, default false: names or details changed
aiAssisted: true                             # optional, default false: body polished with AI
music: https://music.youtube.com/watch?v=<id> # optional: a song to play beside the text
---
```

Pages (`content/pages/*.md`) take `music:` too.

Every post ends with the license notice. `detailsAltered: true` adds a line saying names, organizations or details were anonymized or changed; `aiAssisted: true` adds one saying the text was polished with AI.

The cover file must be named `cover` (`cover.jpg`, `cover.png`, …): the Open Graph card reads it from that path, because Astro does not expose an imported image's source file. A post whose cover has another name fails the build.

## Music

`music:` sets a song on a post or page: a YouTube Music watch link (`music.youtube.com/watch?v=…`; `youtube.com/watch?v=…` and `youtu.be/…` work too). Any other link fails the build. The page shows a player between its header and its body, with the song's lyrics in time with it and, where a source has them, translations.

The build resolves the song once (`apps/blog/src/app/music/`) and keeps it, as it keeps X posts:

- **Song.** Title, artist, length and cover come from YouTube Music's web client. The song is stored in `apps/blog/embeds/music/<id>.json`, its cover, cut square, in `apps/blog/public/embeds/music/<id>.webp`; commit both. Delete the JSON to resolve the song again. A song YouTube Music does not know, with nothing stored, fails the build.
- **Song names.** YouTube Music is read in English and Japanese, so a song is known by both names (Hitchcock / ヒッチコック, Yorushika / ヨルシカ).
- **Lyrics.** Line-synced lyrics from LRCLib and NetEase Cloud Music. A candidate must carry one of the song's titles and one of its artists (for NetEase, also the artist its artist search returns first, which maps Kenshi Yonezu to 米津玄師), so covers are never taken for it. Its timing is used only within 3 seconds of the song's length. NetEase's lyrics win when they fit and carry Chinese translations; otherwise LRCLib's, with NetEase's translations matched to them by their words (a music video runs longer than the album take NetEase times). Leading credits (`作词 : …`) are dropped. Timing is the source's own. A song with no synced lyrics plays without them, and the build prints a warning.
- **Corrections.** The JSON is the source of truth once written: fix a line, its time or its translation there. `lyrics.lang` (judged from the script) sets each line's `lang`; `translationLang` says what the translations are in.

Translations are in the page and shown when the page's active locale matches `translationLang` (currently Chinese) and differs from the lyrics' own language.

## Headings

Body headings start at `#`; the pipeline moves them one level down so the page title is the only `h1`.

## Dividers

`***`, `---` or `___` alone on a line, with a blank line above it, is a thematic break: three dots centered in the column, with room above and below. Without the blank line, `---` turns the line above into a heading.

## Images

`![caption](./image.png)` on its own line becomes a figure; non-empty alt text is the caption. Click to zoom.

A single figure stays in the text column and is capped at about half the screen's height, so portrait photos do not fill the page; zoom shows it full size.

Images on consecutive lines, with no blank line between them, form a gallery: they sit side by side at one shared height, each with its own caption, uncropped. A row holds up to three images; more wrap into balanced rows (4 → 2 + 2, 5 → 3 + 2). Gallery images must be files next to the post, since the build reads their size.

```md
![Left caption](./a.jpg)
![Right caption](./b.jpg)
```

Chinese body text (`lang: zh`) is justified, so lines that break before a Latin word keep a straight right edge.

A quote (`> …`) of a single short paragraph, about one line on a phone (44 half-width units, a Chinese character counting two), is a pull quote: centered between an opening and a closing quotation mark, in the heading face, a size up and in full text color. Longer quotes stay left-aligned and muted.

## Embedded HTML

Put the document next to the post and embed it:

```md
::embed{src="./demo.html" title="Accessible name"}

:::embed{src="./demo.html"}
Caption, with **markdown**.
:::
```

Same-origin documents are scaled to fit the column (a demo designed on a 920px stage keeps its layout) and grow to their content's height.

## Embedded links

`::embed` with a remote URL embeds what the link points to. The same link in `::bookmark` stays a link card.

```md
::embed{src="https://x.com/<user>/status/<id>"}
::embed{src="https://www.youtube.com/watch?v=<id>"}
::embed{src="https://example.com/demo" ratio="4/3"}
```

| Link | Renders |
| --- | --- |
| X post (`x.com`, `twitter.com`) | the post as static markup: author, text, images, the post it quotes. A video is its poster and plays on X. |
| YouTube, Bilibili, Vimeo video | the provider's player in a lazy iframe; YouTube through `youtube-nocookie.com`, Vimeo with `dnt=1` |
| any other page | a lazy, sandboxed iframe at 16:9 unless `ratio` is set |

Rules the pipeline follows (`embed-providers.ts`, `x-post.ts`):

- **No third-party script.** Nothing from the provider loads until a player iframe scrolls into view; an X post loads nothing from X at all.
- **X posts are fetched once, at build time.** The post is stored in `apps/blog/embeds/x/<id>.json` and its images in `apps/blog/public/embeds/x/`; commit both. Delete the JSON to fetch the post again.
- **A post X no longer serves** (deleted, protected, or X unreachable with no stored copy) renders as a link card, and the build prints a warning.
- **To add a provider**, map its URLs to a player URL in `embed-providers.ts`. Only add providers whose player is made to be framed.

Inline HTML can be embedded without a file:

````md
```html embed title="Bouncing ball"
<canvas></canvas><script>…</script>
```
````

A raw `<iframe>` in markdown is passed through unchanged.

## Other directives

| Syntax | Renders |
| --- | --- |
| `::bookmark{href="https://…"}` | link card with the site's favicon; consecutive cards form a grid |
| `::video{src="./clip.mov"}` | native video |
| `:::callout{icon="🔥"}` … `:::` | aside |
| `::::columns` / `:::column{ratio="50"}` … `:::` / `::::` | side-by-side blocks |
| `::::sticky{src="./scene.html"}` / `:::step{step="1"}` … `:::` / `::::` | sticky scrollytelling stage synced with scrolling steps |
| `:term[RAG]{#rag}` | a glossary term: dotted underline, its definition in a card (see below) |

### Sticky scrollytelling protocol (`::::sticky`)

Pair scrolling narrative `:::step` blocks with a pinned visual stage (typically an interactive HTML canvas embed):

```md
::::sticky{src="./scene.html" title="Accessible title" side="right" columns="42/58" trigger="0.42"}

:::step{step="1"}
Step prose…
:::

:::step{step="2"}
Next step prose…
:::

::::
```

- **Attributes on `::::sticky`**: `src` (or a `:::stage` child block holding custom markdown/media), `title`, `ratio`, `side` (`right` default or `left`), `columns` (narrative/stage ratio such as `42/58`), and `trigger` (viewport activation ratio `0..1`, default `0.42`).
- **Attributes on `:::step`**: optional `step` / `id` / `key` identifier (auto-numbered `1..N` when omitted).
- **Embed runtime protocol (`features/sync-sticky`)**: Local `src` frames receive `?sticky=1`. As the active step changes (via scroll or step click), the host dispatches a `stv:sticky-step` `CustomEvent` on `[data-sticky-story]` and sends `{ type: 'stv:sticky-step', version: 1, step, index, total, direction, source }` via `postMessage` to the iframe. An embedded document may post `{ type: 'stv:sticky-ready', version: 1 }` to `window.parent` on mount to receive the current active step immediately. On narrow screens (`<= 860px`), the stage stacks at the top and stays pinned above the scrolling steps.

The favicon is fetched from the linked site at build time and cached in `apps/blog/public/favicons/`. Delete a file there to fetch it again. A site that has no icon shows its initial instead.

Text such as `host:8080` stays text: unknown directives are restored verbatim.

## Code, math, diagrams

- Fenced code is highlighted by Shiki (light and dark themes).
- Static architecture, loop, pyramid, matrix, and pipeline diagrams are authored as `<figure class="fig" id="fig-...">` HTML blocks using the figure kit (`apps/blog/src/app/styles/figures.css` and `.agents/skills/blog-figures/SKILL.md`), with no blank lines inside `<figure>`.
- ` ```mermaid ` blocks render in the browser, themed from the current tokens.
- `$inline$` and `$$display$$` math renders with KaTeX.

## Link previews

An external link in the text shows a card when the reader rests the pointer on it or focuses it from the keyboard: the site's favicon and host, then the page's title and description. Touch screens leave the tap to the link.

The card's text is what the page says about itself (`og:title` / `og:description`, else `twitter:*`, else `<title>` and the meta description), read once at build time and kept in `apps/blog/embeds/links/<key>.json`, one file per URL; commit them. Delete a file to read the page again. The build stores pages that answered with nothing too, and tries an unreachable page again on the next build. A link whose page offers no more than the link's own words gets no card. Bookmarks, embeds and links around images get none.

## Glossary terms

`:term[label]{#id}` marks a term explained by `content/glossary/<id>.yaml`. Without `{#id}` the label is the id, lowercased with spaces as hyphens (`:term[RAG]` → `rag`). An id with no file fails the build.

```yaml
# content/glossary/rag.yaml
term: { zh: 检索增强生成, en: Retrieval-augmented generation }
definition:
  zh: 一两句话的解释。
  en: A sentence or two.
source: https://en.wikipedia.org/wiki/Retrieval-augmented_generation   # optional, "read more"
```

The term gets a dotted underline. Resting on it, focusing it or tapping it opens a card: the term in the reader's language in the display face, its name in the other language unless the title already shows it, the definition, and the source's host. Definitions are plain text, written in both languages; the card follows the reader's language, not the body's. Screen readers hear the definition as the term's description (`aria-describedby`).

## Links between posts

Write `/posts/<slug>`; the site links to `/blog/posts/<slug>/` in Chinese and `/blog/en/posts/<slug>/` in English.
