# Design system (`@stv/design`)

Both sites import one stylesheet from `packages/design` right after Tailwind:

```css
@import "tailwindcss";              /* the homepage adds source(none) and @source lines */
@import "@stv/design/styles.css";
```

## What is in the package

| File | Holds |
| --- | --- |
| `src/navy-ink.css` | Every color, light and dark: the Navy Ink ink and cornflower scales, semantic colors (`--background`, `--foreground`, `--muted-foreground`, `--faint`, `--primary`, `--accent`, `--border` …), shadows, material faces. sRGB hex and `rgb()` only, so the blog's Open Graph renderer and Mermaid can parse them. |
| `src/sunbeam/` | Vendored from AstraFoundry/design (MIT): font stacks per language (`cjk.css`), the Tailwind mapping (`theme.css`), flat and raised materials (`material.css`), document defaults (`base.css`). Local changes are listed in its README. |
| `src/foundation.css` | What both sites share beyond color: font families, concentric radii, easing and durations, the signature heart's pink, typographic defaults, and the utilities `segmented*`, `display-face`, `capsule`, `pressable`, `list-row`, `page-card`, `visually-hidden`. |
| `src/styles.css` | The entry: Fontsource faces (Fraunces, IBM Plex Sans, JetBrains Mono), then the files above in order. |

The package also exports `navy-ink.css`, `foundation.css` and `sunbeam/cjk.css` on their own, for code that reads token values outside the browser (the blog's `app/styles/tokens.ts`, its giscus theme).

## How the sites look alike

- **Color.** Navy Ink: cool ink text on a near-white page, cornflower (`--primary`) for the one accent. See [ADR 002](../decisions/002-navy-ink-palette.md).
- **Type.** Display in Fraunces through `display-face` (light, largest optical size, softened, tightly tracked): the blog's page titles (`page-title`) and the homepage's name. Text in IBM Plex Sans with its `ss01` and `cv05` alternates, code in JetBrains Mono. Chinese and Japanese fall back to the system's faces per `lang`.
- **Chrome.** A site's chrome is one raised `capsule` (`data-material="raised"`): the blog's header. Inside it, the only shape is a `material-thumb` under the current item. Language and theme live in one raised menu opened from a button in the header; on the homepage, which has no bar, the button stands alone without a capsule (see [UI patterns](ui-patterns.md#language-and-theme-menu)).
- **Materials.** The page is flat; anything that floats (cards, panels, dialogs, embed bezels) is raised. The one primary action uses `material-face-primary`.
- **Radii.** Concentric: `--radius-panel` (28px) outside, `--radius-panel-inner` inside a `--panel-inset` (8px) bezel. Pills stay pills.
- **Motion.** The shared easings (`--ease-out`, `--ease-spring` …) and durations; every pressable control settles in a little (`pressable`). Everything honours `prefers-reduced-motion`.

- **Hover.** Controls take Sunbeam's faces (`material-face`, `material-thumb`) and settle when pressed (`pressable`); a row in a list of links takes `list-row`, the flat face under the pointer. Text links only change color. Both sites keep the system cursor.

**Components.** The blog's talk console and remote (`/talks/console/`, `/talks/remote/`) are built from `@astrafoundry/design/ui` (Button, IconButton, Dialog, Drawer, Switch, Segmented, Panel, StatusDot, Empty, Tooltip) on top of these tokens; their stylesheet, `apps/blog/src/app/styles/talk-tools.css`, adds an `@source` for the package's `dist`. Use those components there rather than hand-built controls. The local-only Publish Studio (`/studio/`, injected only in `astro dev` by `app/integrations/dev-studio.ts`) loads `@astrafoundry/design/styles.css` (Sunbeam's warm ink and yellow palette) and `@astrafoundry/design/ui` directly via `apps/blog/src/app/styles/dev-studio.css`.

What stays a site's own: the blog's figure kit, prose and article layout; the homepage's avatar with its story ring and note bubble, its story viewer and photo viewer. Neither site adds its own cursor, hover glow or pointer-following effect.

## Rules

- Never write a color in a component, and never write `dark:` (it exists only for vendored beUI code). Use the semantic colors; theme differences live in `navy-ink.css`.
- A new color goes in `navy-ink.css`, in both themes, in hex or `rgb()`. Check text against its background for 4.5:1.
- A token or utility both sites need goes in `foundation.css`; one only a site needs goes in that site's styles (`apps/blog/src/app/styles/tokens.css`, `apps/home/frontend/src/app/styles/globals.css`).
- Do not edit `src/sunbeam/`; if a change there is unavoidable, record it in its README.
