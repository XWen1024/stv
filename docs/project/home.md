# Homepage

`apps/blog/src/app/pages/[...homeLocale].astro` generates English at `/`, Japanese at `/ja/` and Chinese at `/zh/`. The Astro route resolves metadata and published articles, prerenders `@stv/home` as a React island and hydrates it. Each homepage locale links directly to its matching blog edition (`/blog/en/`, `/blog/ja/`, `/blog/`) via `@stv/i18n`.

`apps/home/frontend/src` holds the homepage's components and dictionaries. The page uses the blog's document shell, design package, theme script, header menu and footer: before the island the route renders the blog's language and theme menu (the homepage's three locales, and the Dark mode switch) as a plain icon button that fades in after the intro, and after it the blog's `SiteFooter` (signature, years, feed, source and social links), both in the homepage's column. Theme preference is the shared `theme` key, so a choice made on either surface holds on both. Hover, press and chrome come from `@stv/design` (`list-row`, `pressable`, `capsule`, `material-thumb`); the homepage has no cursor, hover effects or theme control of its own. It keeps its photo viewer and Motion entrances. The Feishu scheduler script loads after React hydration.

The gallery images and attribution are read from `apps/home/photos.json`. The snapshot was initially taken from the live stv.pm homepage. The optional update command uses the Unsplash adapter to refresh the metadata. Photos are served directly by Unsplash's CDN. The Pale Blue Dot photograph is used only by the homepage's Open Graph card (`/opengraph-image.png`). [Refresh procedure](../operations/local-dev.md#updating-the-gallery)

## Talks

Below Writing, the Talks section (`widgets/talks`) lists every talk in `content/talks/`, newest first: the title in the reader's language, the event under it, and the date. A row opens a standalone deck outside the site's shell. It links to the reader's edition when available and to `/talks/<slug>/` for the default edition otherwise. The Astro route reads the `talks` collection and passes each talk's link, title, event, date and edition language to the island; with no talks the section is not shown. There is no separate talks index page. [Adding a talk](../operations/local-dev.md#adding-a-talk)

## Avatar

The intro starts with the owner's GitHub avatar, loaded from GitHub's avatar host by login (`avatars.githubusercontent.com/stvlynn?s=…`, 1×, 2× and 3× sources; `entities/profile`). It is in the prerendered page, a new avatar shows up without a deploy (GitHub caches it for five minutes), and the build makes no GitHub request: an unauthenticated REST call from Cloudflare's shared build machines hits GitHub's hourly limit and failed deploys.

## Notes and stories

Notes and stories are *moments*: issues that `stvlynn` opens on this repository. The reader's browser lists the open issues from GitHub's public API after hydration (`GET /repos/stvlynn/stv/issues?creator=stvlynn`, bodies as GitHub's sanitized HTML), so posting one needs no deploy. Issues by anyone else, pull requests and issues without a kind label are ignored.

| Label | Effect |
| --- | --- |
| `note` | The title is shown in a thought bubble over the avatar, like an Instagram note ("Obsessed with…"). Only the newest live note shows. |
| `story` | The avatar wears a story ring and opens the story viewer. The title is the story's caption; the body's first image fills the slide, and the rest of the body is its text. |
| `ttl:<n>h`, `ttl:<n>d`, `ttl:<n>w` | How long the moment lives, counted from when the issue was opened. Without one it lives 24 hours; with several, the longest wins. |

An issue labelled both `note` and `story` is both. The rules live in `apps/home/backend/src/domain/moment/moment.ts`.

- **Ring.** A cornflower sweep that draws itself on while there are stories this browser has not watched; a quiet hairline once all have been watched. Watched stories are kept in `localStorage` (`stories-seen`).
- **Viewer.** Opens as a circle growing out of the avatar and closes back into it. Each story runs five seconds plus 40 ms per character (at most fifteen), shown by a segment at the top. A story's time starts only once its picture has loaded: until then the segment waits at the start and the picture is hidden, and it fades in when it arrives (a picture that fails to load lets the story run anyway). While one story plays, the next one's picture is fetched. Tap the right of a story to go on, the left to go back, hold to pause, pull down or press Escape to close; arrow keys and Space work from the keyboard. Each story links to its issue for replies. GitHub serves pictures in issue bodies through signed links that expire five minutes after the API answered, so opening the viewer more than four minutes after the moments were read reads them again first; the open story is kept by issue number across that refresh.
- **Expiry.** The site hides a moment as soon as its time is up. `.github/workflows/moments.yml` runs `apps/home/scripts/expire-moments.ts` every hour with the workflow's token and closes the issues whose moments have all expired. Run it by hand from the Actions tab (`workflow_dispatch`), or locally with `GITHUB_TOKEN=… pnpm --filter @stv/home expire:moments`.

The labels `note`, `story` and the `ttl:*` labels you use must exist on the repository.

## Playlist

A raised music player sits directly under the intro bio (`features/play-music`), configured through GitHub issues labelled `music` on `stvlynn/stv`. Opening an issue adds a song immediately without a deploy; closing the issue removes it.

- **Configuration.** Open an issue as `stvlynn` with the `music` label and paste a YouTube Music (or YouTube) link in the body. The issue title is for your own reference. Multiple open `music` issues form a playlist ordered by creation time, newest first (duplicate video ids keep the newest). Unlike moments, `music` issues never expire. The rules live in `apps/home/backend/src/domain/playlist/playlist.ts`.
- **Resolution.** The browser shares the single GitHub open-issues request with moments (`shared/api/owner-issues.ts`), then resolves each video id through the site Worker's `GET /api/music/<videoId>` endpoint (cached a week at the edge), which uses `@stv/music/lookup` to fetch title, artist, duration, cover art and synced lyrics with translations.
- **Playback.** Shares the site-wide persistent player (`@stv/music/player-store`, `@stv/music/youtube-embed`, and `PersistentMusicHost.astro` in `SiteShell.astro`), with Sunbeam raised panel, synced lyrics that open on play, and a floating capsule dock that stays alive across client-router navigations into the blog, posts, archive, and info pages. When multiple songs are configured, the card shows previous/next controls, auto-advances to the next track when a song finishes, and includes an expandable playlist drawer. Resolved tracks are cached in memory across client navigations.

The `music` label must exist on the repository.

## Stories from Telegram

A bot copies the owner's posts in their Telegram channel (`@stv_diary`) into stories, asking first or offering an undo. It is a Worker of its own, `stv-stories-bot` (`apps/home/worker/index.ts`, configured in `apps/home/wrangler.jsonc`), which Telegram calls for every new or edited post ([ADR 007](../decisions/007-telegram-stories-bot.md)). The rules live in `apps/home/backend/src/domain/channel-post/` and `application/sync-channel-post.ts`.

- **Review in a private chat.** The bot talks to the owner (`TELEGRAM_OWNER_ID`) in their private chat with it; every post it handles arrives there as a copy of the post with buttons under it. `STORY_SYNC_MODE` in `wrangler.jsonc` picks how:
  - `approve` (default): the post waits (in the `PENDING_POSTS` KV namespace, for up to seven days) under **Sync to stories** and **Skip**. Sync makes it a story, using its latest edit; the buttons then become **View story** and **Undo**.
  - `optimistic`: the post becomes a story at once, and the copy comes with **View story** and **Undo**. If the message cannot be sent (the owner never started the bot, or blocked it), the story stands and the log says why.
  - **Undo** closes the story's issue as *not planned*, so it leaves the site, and offers **Restore**, which reopens it. A story keeps its original 24 hours either way.
  - Only the owner's presses count. `/start` answers the owner with the channel and mode, and anyone else with their own Telegram id (how the owner finds theirs).
- **What becomes a story.** Text posts and photo posts in the channel `TELEGRAM_CHANNEL` names. Reposts (anything forwarded, which carries `forward_origin`) are left out, as are videos, polls, files and other posts without text or a photo, and posts in any other channel the bot is added to.
- **The issue.** The bot opens a `story` issue with the owner's token, so it is a moment like any other and lives 24 hours. The post's first line is the caption (the issue title; cut to GitHub's 256 characters, with the whole text kept in the body). The lines after it are the body, with bold, italic, underline, strikethrough, code, quotes and links kept, written as one line of HTML so Markdown characters in the post stay as typed. A photo without a caption is captioned with the channel's name. The body ends with a hidden comment naming the post (`<!-- stories-bot:telegram-message:<chat>/<message> … -->`).
- **Albums.** An album makes one story, from its first post, and is asked about once.
- **Edits.** Editing a post rewrites its story while the story is open, or the held post while it waits. An edit to a post whose story has expired or was undone, or that was skipped, changes nothing. Deleting a post does not reach the bot (Telegram does not tell bots); close the issue by hand.
- **Photos.** The issue links to the photo at the Worker, `/photos/<file id>/<signature>`; the Worker signs the link with the bot's token, fetches the file from Telegram on request and keeps it in the data center's cache. GitHub's image proxy caches it too.
- **Delivery.** Telegram retries an update until the Worker answers 2xx. The Worker answers 502 when GitHub fails, and the bot looks for an open story with the post's key before opening one, so a redelivered post makes no second story. Button presses are always answered and never redelivered; a failed one shows *Try again*. Each update is logged as one JSON line (`story.sync` with `result` and `reason`, `owner.button` with the action).

[Setting up the bot](../operations/deployment.md#stories-bot)
