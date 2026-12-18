# Local development

```sh
nvm use
corepack enable
make dev
```

Open `http://localhost:4321/` for the homepage, `/ja/` and `/zh/` for its translations, and `/blog/` or `/blog/en/` for the blog. Astro serves embedded HTML, PDF and video at `/blog/posts/<slug>/<file>`.

`make dev` installs workspace dependencies, stops the project's existing Astro dev server, and starts a fresh one. After installing, use `pnpm dev` to start Astro directly. Edits across `apps/blog`, `apps/home`, `packages/*`, and `content/` reload automatically (`apps/blog/astro.config.ts` disables FSEvents in Vite's watcher so macOS uses Node's kqueue watcher reliably).

## Writing

1. Create `content/posts/<slug>/index.md` with the frontmatter in [the Markdown guide](../frontend/markdown.md).
2. Put `cover.jpg` or `cover.png`, and any images, HTML demos or videos, in the same directory.
3. Use `pnpm check` to validate the content schema. New topics require a slug in `apps/blog/src/entities/topic/model/topics.ts` and a name in both blog dictionaries.

The first build optimizes every image. Later builds reuse `apps/blog/node_modules/.astro`. If a Markdown plugin change appears stale, restart after removing the data-store cache under `apps/blog/.astro` and `apps/blog/node_modules/.astro`.

## Publish Studio (dev only)

While `make dev` (or `pnpm dev`) is running, open `http://localhost:4321/studio/` to export any post (including `draft: true` posts) for WeChat Official Account (`微信公众号`) or Zhihu (`知乎专栏`).

- **Dev-only boundary.** `apps/blog/src/app/integrations/dev-studio.ts` injects `/studio` only when `command === 'dev'` and serves its local API under `/__studio/api/*` through Vite's dev middleware. `pnpm build` omits `/studio` and all studio assets completely (checked by `pnpm test:build`).
- **WeChat export.** Inlines all styles as sRGB hex/rgb (no `<style>` or CSS variables), wraps list items in `<li><section>`, highlights code blocks via Shiki with `&nbsp;` indentation and `<br/>` line breaks, converts external links to numbered footnotes, rasterizes `<figure class="fig">` diagrams, Mermaid blocks and KaTeX formulas to 2× PNGs, and supports compressed Base64 embedding, placeholder + per-image PNG clipboard copy, or a custom CDN prefix.
- **Zhihu export.** Produces Zhihu-ready rich HTML (`<img eeimg="1|2">` preserving exact inner whitespace, `<pre lang>` mapped to Zhihu's official language IDs, `data-draft-type="table"` / `link-card` / `reference`) as well as clean GFM Markdown for Zhihu's Markdown import, plus a one-click `.zip` bundle of all optimized images and rendered diagrams.

## Updating the gallery

Export `UNSPLASH_ACCESS_KEY` and run `pnpm refresh:photos`. Review and commit the resulting `apps/home/photos.json` with the update. The command validates every returned photo and replaces the snapshot only after a successful fetch. `UNSPLASH_USERNAME` and `UNSPLASH_API_URL` can point to another profile or a local test stub. Ordinary builds read the checked-in snapshot.

## Adding a talk

Each talk is a folder, `content/talks/<slug>/`, served at `/talks/<slug>/` and listed in the homepage's Talks section ([homepage](../project/home.md#talks)):

```text
content/talks/<slug>/
  talk.yaml     title (en, ja, zh), event, date, lang (the default deck language)
                and optional translations (additional locale codes) and links (short links for QR codes)
  slides/
    index.html            default edition at /talks/<slug>/
    <locale>/index.html   additional edition at /talks/<slug>/<locale>/
    assets/               assets shared by the editions
```

Use the [`talk-slides` skill](../../.claude/skills/talk-slides/SKILL.md) to author a deck from the muShenzhen template. Build in the deck's source project and copy the complete output into `slides/`. The site copies that directory as it is, except that it adds the link-preview tags (title, event and date from `talk.yaml`, and an Open Graph card drawn for each edition) to each edition's `index.html`; leave description and `og:` tags out of the deck ([talk link previews](../project/blog.md)). Use relative links to deck assets and keep the site integration when syncing a new build. A talk folder without `slides/index.html` fails the build. When a slide's QR code would encode a long link, declare a short link under `links` in `talk.yaml`, for example `grok: https://…`, and encode `https://stv.pm/talks/<slug>/grok` instead. The dev server answers it, and the build appends it to `_redirects` as a 302, so the code stays scannable from the back of a room and the target can change without a new slide. A link name must not also be a file or folder of the deck.

List additional editions in `translations`, for example `translations: [en]` for a deck with `lang: zh`. Use matching slide IDs and order across editions so the same URL fragment opens the same slide in each edition. Readers select an edition by its URL. The homepage links to the reader's edition when available and to the default edition otherwise. A translated homepage title only affects the listing.

Call `mountMobileGuide({ step, locale })` from `/talks/_shared/mobile-guide.js` in the viewer. Pass the deck's own `step(-1 | 1)` callback so taps advance intermediate animation steps. The module loads its styles and returns `true` on mobile devices (detected from the user agent) when it takes over mobile taps. Use that return value to disable the deck's own click-to-step listener. Leave the guide out of the presenter view. On first entry per tab it opens a full-screen translucent overlay: on mobile it starts with a rotate-phone step (Skip / Next) while portrait and requests motion access immediately on entry (retrying once on an ordinary touch if the browser requires a user gesture), then moves to full-screen left/right tap zones once the viewport turns landscape, motion detects a steady landscape grip, or the reader taps Next; on desktop it shows an arrow-key navigation hint that passes the first arrow/page keypress straight through to the deck. Viewport detection works independently of motion permission.

Call `mountDeckConsole(adapter)` from `/talks/_shared/deck-console.js` in the main view (not the presenter window) and call the returned `changed()` after every slide change. The adapter gives the `locale` (`zh`, `en` or `ja`), the fixed-size `stage` element with its `size`, the ordered `slides`, and the deck's own `index()`, `go(i)` and `step(-1 | 1)`; optionally the `options` it supports (`notes`, `progress`, `clickToAdvance`, `reducedMotion`, each `{ get, set }`) and `actions` (`presenter`, `replay`), and `still(slide)` for decks whose slides a script draws: it returns a detached copy of the slide at its finished frame (or `null` when the markup alone shows it). The module asks for each slide once, one at a time, after the deck loads, and the overview and the remote then preview those copies; without `still`, a scene that has not run previews empty. The module sets `window.talkDeck` and, on Esc, shows the site's console page `/talks/console/<locale>/` in a same-origin frame over the deck: every slide as a tile, a settings dialog (the deck's options plus hide-pointer, full screen and the edition switch from the deck's `hreflang` links), and remote control. Settings persist per browser. A slide's title is its first `h1`/`h2` in the deck's language and its notes are its `aside`, which is what the remote shows. An `aside` of plain text is read as Markdown (its shared indent is removed); one of `p`/`li` elements becomes paragraphs and bullets. Raw HTML in notes is shown as text.

Remote control pairs a phone or tablet by QR code: the phone opens `/talks/remote/<locale>/`, shows a four-digit code, and the presenter allows it on the laptop. Frames are AES-GCM encrypted with a key that only travels in the URL fragment, relayed by the Worker ([ADR 008](../decisions/008-talk-remote-relay.md)) and moved to a WebRTC DataChannel when the network allows. The phone can go to any slide, step, and draw with a pen or laser on the presenting screen. A reload of the deck tab keeps the session. The slugs `console`, `remote` and `_shared` are reserved under `/talks/`.

## Checking the build

```sh
pnpm check
pnpm build
pnpm test:build
pnpm preview
```

Use desktop and phone widths to check both surfaces and both themes when changing UI.

## Highlights and the Worker

`pnpm dev` runs Astro alone: selecting text shows the toolbar, but highlight cards, shared-highlight previews and inline comments come from the Worker script and fail there. To try them, build and run the Worker over the output:

```sh
pnpm build
pnpm preview
```

`pnpm preview` is `wrangler dev` at `http://localhost:8787/`; rebuild to pick up page changes, while changes under `apps/blog/worker/` reload by themselves. `pnpm check` typechecks the Worker (`tsc -p worker`) as well as the site. The talk remote relay also needs the Worker: `pnpm build && pnpm preview` serves everything at 8787, or keep `pnpm preview` running beside `pnpm dev`, whose Vite server proxies `/api/v1/talks` (WebSockets included) to it.
