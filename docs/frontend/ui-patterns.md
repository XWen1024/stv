# UI Patterns

This document defines how UI is written in this project. The goal is a consistent, maintainable, and accessible interface.

## Language

- Each site is published in several languages and keeps its copy in its own dictionaries: the blog in Chinese and English (`apps/blog/src/shared/i18n/dictionaries/`), the homepage in English, Japanese and Chinese (`apps/home/frontend/src/shared/i18n/{en,ja,zh}.ts`, checked by a test to have the same keys). Add a new key to every language of that site.
- All code, comments, prop names, and CSS custom properties must be in English.

## No hardcoded strings

- Every user-facing string must come from a centralized source: i18n keys, design-system tokens, or a constants file.
- Do not write labels, placeholders, or error messages directly in components.

```tsx
// ✅ Good
import { t } from 'shared/i18n';

<Button>{t('order.submit')}</Button>
```

```tsx
// ❌ Bad
<Button>Submit order</Button>
```

## No redundant copy

- Do not repeat information already shown by a title, icon, selected state, or surrounding section.
- Prefer concise labels over explanatory text when the state is self-evident.
- Remove disabled placeholder actions unless they teach a real next step.

```tsx
// ❌ Bad
<div>
  <h1>Orders</h1>
  <p>This section shows your orders.</p>
</div>
```

```tsx
// ✅ Good
<div>
  <h1>{t('orders.title')}</h1>
  <OrderList />
</div>
```

## Semantic styling

- Use semantic design tokens instead of physical colors.
- ❌ Avoid: `bg-white`, `text-black`, `zinc-500`.
- ✅ Prefer: `bg-bg`, `text-text`, `border-border`, `text-muted`.
- Theme differences must live in one place (global theme file or CSS variables). Do not scatter `dark:` or media queries across components.

## Components are small and focused

- A component should do one thing.
- Extract a new component when a file grows beyond ~300 lines or when a block is reused.
- Components receive data and callbacks through props; they do not fetch their own data unless they live in a feature slice and that is the slice's explicit responsibility.

## Layout rules

- Use Flexbox to partition the screen into stable regions (header, content, footer).
- Only designated containers scroll. Do not allow the body or arbitrary containers to scroll.
- Set `min-height: 0` on every flex container that participates in the scroll chain.
- The page root should fill the viewport (`min-h-dvh` / `h-dvh`).

## Agent skills

When building or reviewing UI, apply the project Agent Skills in [`.agents/skills/`](../../.agents/skills/). See [`docs/quality/agent-skills.md`](../quality/agent-skills.md) for the catalog.

- `make-interfaces-feel-better` and `emil-design-eng` for polish, motion, and detail work.
- `kill-ai-slop` when the UI or copy looks generic, templated, or machine-default.
- `animate` / `review-animations` / `improve-animations` when adding or auditing motion.

Do not introduce a second styling system just to apply a polish fix. Express the change in the project's existing tokens and FSD layers.

## Accessibility

- Use semantic HTML (`button`, `a`, `label`, `nav`, `main`).
- Every interactive element must have an accessible name.
- Do not build fake buttons or links with `div` + click handlers.

## Blog chrome

- **One raised layer.** The header is a single floating capsule (`capsule`, shared with the homepage; see [`design-system.md`](design-system.md)). Nothing inside it has a container of its own: links, the language link and the search button sit directly on the capsule, and the only shape within is the thumb under the current page. Do not nest a pill inside a pill.
- **Language** is one link to the other language; the page already shows the current one. **Theme** lives in the footer.
- **Topic bar** is a row of underline tabs on a hairline, not a pill, so it does not compete with the header capsule. It shows "All", the largest topics, and a "More" tab that opens the full list and takes the chosen topic's name when that topic is not in the bar.
- **Corners.** Panels, cards, covers and popups use `rounded-continuous-*`; pills stay pills. Inner radius = outer radius − inset.
- **Signature.** `Signature` in `shared/ui` draws the author's signature once (on load in the header, on first view in the footer) and rests on the result. Its paths are generated data in `signature.data.json`; do not edit them by hand.
- **Comments.** `features/post-comments` embeds giscus, keyed by post id so both languages share a thread. Settings are in `shared/config/site.ts`. The giscus GitHub app must be installed on the repository.
  - giscus loads a theme stylesheet into its iframe, which cannot read the site's styles. `/blog/giscus/{light,dark}.css` (route `src/app/pages/blog/giscus/[scheme].css.ts`) is built from the feature's palette (`theme/{light,dark}.css`, Primer color variables), its component rules (`theme/components.css`, Sunbeam's cards, underline tabs and pills), and the fonts, font stacks and tokens the route passes in.
  - giscus's stock CSS sets margins and its own focus rings on the comment box's parts. `components.css` zeroes those margins. The comment box follows Sunbeam's `PromptInput`: its border darkens on focus, with no ring or shadow, and nothing inside it draws a focus indicator. Keyboard focus outlines elsewhere in the widget use `--ring`, like Sunbeam's buttons.
  - giscus fetches the theme and fonts cross-origin; `public/_headers` serves `/blog/giscus/*` and `/_astro/*` with `Access-Control-Allow-Origin`. Without it the widget silently falls back to its default look.
  - The widget scopes its own utilities under `#__next`, so component rules start there.
  - Dev uses giscus's stock themes, since giscus cannot fetch from localhost.
- **Article layout.** Figures, embeds and code reach `--breakout` past the text column. The contents sit beside the column only from the `toc` breakpoint (`--breakpoint-toc` in `tokens.css`), with a gap of `--breakout` + 32px; below it they are a floating pill. Use `@media (width >= theme(--breakpoint-toc))` in component styles, not `@variant`: Astro scopes a component's styles before Tailwind expands `@variant`, so rules inside it lose their scope.
- **Class names.** Scoped class names must not reuse a Tailwind utility name (`ring`, `shadow`, `border`, `hidden`, …): Tailwind generates that utility and applies it on top of the scoped style.
- **Back link.** A post starts with a back link (`features/go-back`). It points at the home page; a reader who came from a list within the site is taken back through history instead, so the list keeps its topic and scroll position.

## Language and theme menu

Both sites fold language and theme into one menu behind a button in the header (`MenuPopover` in the blog's `shared/ui`, a native `popover` placed under its button, closed on outside click, Escape, navigation and resize). Inside it:

- **Language** (`features/switch-locale`, `LocaleOptions`, `LocaleScript`): every language, each named in itself, the current one marked with a check. The caller passes the options, so the blog lists its editions and the homepage its three locales. With nothing stored under `locale`, first-time visitors on any multi-edition page (homepage, blog, talk remote, and standalone talk decks via `/talks/_shared/deck-console.js`) are redirected before paint based on `navigator.languages` and the page's `<link rel="alternate" hreflang>` links, preserving query and hash; picking a language in `LocaleOptions` or a deck's `DeckSettings` persists `locale` in `localStorage` so subsequent visits are never overridden.
- **Dark mode** (`features/switch-theme`, `ThemeToggle`): one switch (`role="switch"`), on when the page is dark. It stores `light` or `dark` under `theme`; with nothing stored the page follows the system. The new theme opens as a circle from the switch. There is no "system" option and no theme control anywhere else.

## Homepage chrome

- **Header and footer** are the blog's pieces, rendered by the Astro route around the island: the language and theme menu's button, and `SiteFooter`. The homepage has no bar for the button to float in, so it stands on the page without a capsule, a quiet icon on the column's right edge. Being static HTML, it would show before the island's intro has played, so it fades in just after it (`home-chrome`). The theme preference is shared with the blog. Switching language is a full page load: each locale is its own prerendered document.
- **Hover** is the design system's (`list-row`, `pressable`, color on text links). No custom cursor, glow or magnetic effect.
- **Avatar, note and stories.** See [the homepage](../project/home.md#notes-and-stories). The note bubble and ring are `shared/ui/avatar`; the story viewer sits on the always-dark `substrate` colors.
- **Third-party embed.** The coffee-chat section renders Feishu's scheduler; it is the only third-party script and loads after hydration. It is light-only, so it sits on `bg-embed-surface`. Feishu's widget only fills its box and never reports its height, so the box is sized to the scheduler's own layout with a container query: 800px from 576px wide (two columns in a fixed card), 880px below (one column). Check those heights again if Feishu changes its layout.
