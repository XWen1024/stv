/**
 * Coordinates client-router View Transitions so only meaningful elements morph:
 *
 * - Topic switches (`/` ↔ `/topics/*`) pin the topic bar in place and swap the
 *   grid with a short, single-pass settle instead of detaching every cover.
 * - Opening or leaving a post morphs only that post's cover (`post-cover`).
 * - Above-the-fold images in the incoming document are pre-decoded before the
 *   transition starts so swapped cards never flash an empty placeholder.
 * - Marks `<html>` with `data-client-navigated` so initial-load entrance
 *   animations never replay when `data-astro-transition` clears at transition end.
 */
import { swapFunctions } from 'astro:transitions/client';
import { blogBasePath, postsBasePath } from '@shared/config/site';
import { stripLocale } from '@shared/i18n';

const EAGER_DECODE_LIMIT = 8;
const DECODE_BUDGET_MS = 120;
const TRANSITIONS_KEY = '__stvTransitionsInit';
const MUSIC_HOST_SELECTOR = '[data-astro-transition-persist="music-host"]';
const PERSIST_ATTR = 'data-astro-transition-persist';

function postSlugOf(url: URL): string | null {
  if (!url.pathname.startsWith(`${blogBasePath}/`)) return null;
  const path = stripLocale(url.pathname);
  const prefix = `${postsBasePath}/`;
  if (!path.startsWith(prefix)) return null;
  const slug = path.slice(prefix.length).replace(/\/$/, '');
  return slug && !slug.includes('/') ? slug : null;
}

function isPostIndex(url: URL): boolean {
  if (!url.pathname.startsWith(`${blogBasePath}/`)) return false;
  const path = stripLocale(url.pathname);
  return path === '/' || path.startsWith('/topics/');
}

function clearDynamicNames(root: Document) {
  for (const el of root.querySelectorAll<HTMLElement>('[style*="view-transition-name"]')) {
    el.style.viewTransitionName = '';
  }
}

function predecodeEagerImages(doc: Document): Promise<unknown> {
  const images = [...doc.querySelectorAll<HTMLImageElement>('img[loading="eager"]')].slice(0, EAGER_DECODE_LIMIT);
  if (images.length === 0) return Promise.resolve();
  return Promise.race([
    Promise.all(
      images.map(async (img) => {
        const probe = new Image();
        if (img.sizes) probe.sizes = img.sizes;
        if (img.srcset) probe.srcset = img.srcset;
        probe.src = img.src;
        try {
          await probe.decode();
        } catch {
          // Ignore broken or cross-origin decode errors; never block navigation.
        }
      }),
    ),
    new Promise((resolve) => setTimeout(resolve, DECODE_BUDGET_MS)),
  ]);
}

/**
 * Swaps `document.body` contents in place while leaving the persistent music
 * host untouched as a direct child of `document.body`. This guarantees that
 * browsers without `Element.prototype.moveBefore` (e.g. Safari, Firefox) never
 * detach or reload the YouTube iframe during client-router navigations.
 */
function swapBodyPreservingMusicHost(newBody: HTMLElement): void {
  const currentBody = document.body;
  const musicHost = currentBody.querySelector<HTMLElement>(MUSIC_HOST_SELECTOR);
  if (!musicHost || musicHost.parentElement !== currentBody) {
    swapFunctions.swapBodyElement(newBody, currentBody);
    return;
  }

  // Carry over any other persisted elements (e.g. `brand-signature`) into `newBody`.
  for (const el of currentBody.querySelectorAll<HTMLElement>(`[${PERSIST_ATTR}]`)) {
    if (el === musicHost) continue;
    const id = el.getAttribute(PERSIST_ATTR);
    if (!id) continue;
    const target = newBody.querySelector<HTMLElement>(`[${PERSIST_ATTR}="${CSS.escape(id)}"]`);
    if (target) target.replaceWith(el);
  }

  // Remove the incoming placeholder music host so the live one stays unique.
  newBody.querySelector(MUSIC_HOST_SELECTOR)?.remove();

  // Sync body attributes.
  for (const attr of [...currentBody.attributes]) {
    if (!newBody.hasAttribute(attr.name)) currentBody.removeAttribute(attr.name);
  }
  for (const attr of [...newBody.attributes]) {
    currentBody.setAttribute(attr.name, attr.value);
  }

  // Remove every current body child except the live music host.
  for (const node of [...currentBody.childNodes]) {
    if (node !== musicHost) node.remove();
  }

  // Reify inert <video>/<audio> elements from DOMParser so their media stack initializes.
  for (const media of newBody.querySelectorAll('video, audio')) {
    const fresh = document.createElement(media.localName) as HTMLMediaElement;
    for (const attr of media.attributes) fresh.setAttribute(attr.name, attr.value);
    fresh.innerHTML = media.innerHTML;
    if (fresh.hasAttribute('muted')) fresh.muted = true;
    media.replaceWith(fresh);
  }

  // Insert incoming body nodes right before the live music host.
  const fragment = document.createDocumentFragment();
  while (newBody.firstChild) {
    fragment.append(newBody.firstChild);
  }
  currentBody.insertBefore(fragment, musicHost);
}

export function initTransitions() {
  const scope = globalThis as typeof globalThis & { [TRANSITIONS_KEY]?: boolean };
  if (scope[TRANSITIONS_KEY]) return;
  scope[TRANSITIONS_KEY] = true;

  document.addEventListener('astro:before-preparation', (event) => {
    const originalLoader = event.loader;

    event.loader = async () => {
      await originalLoader();
      const next = event.newDocument;

      clearDynamicNames(document);
      clearDynamicNames(next);

      document.documentElement.dataset.clientNavigated = '';
      next.documentElement.dataset.clientNavigated = '';

      const topicSwitch = isPostIndex(event.from) && isPostIndex(event.to);
      const fromSlug = postSlugOf(event.from);
      const toSlug = postSlugOf(event.to);
      const morphSlug = toSlug ?? fromSlug;

      if (topicSwitch) {
        document.documentElement.dataset.transitionKind = 'topic';
        next.documentElement.dataset.transitionKind = 'topic';
        const currentBar = document.querySelector<HTMLElement>('[data-topic-bar]');
        const nextBar = next.querySelector<HTMLElement>('[data-topic-bar]');
        if (currentBar && nextBar) {
          currentBar.style.viewTransitionName = 'topic-bar';
          nextBar.style.viewTransitionName = 'topic-bar';
        }
      } else {
        delete document.documentElement.dataset.transitionKind;
        delete next.documentElement.dataset.transitionKind;

        if (morphSlug) {
          const selector = `[data-post-cover="${CSS.escape(morphSlug)}"]`;
          const currentCover = document.querySelector<HTMLElement>(selector);
          const nextCover = next.querySelector<HTMLElement>(selector);
          if (currentCover && nextCover) {
            currentCover.style.viewTransitionName = 'post-cover';
            nextCover.style.viewTransitionName = 'post-cover';
          }
        }
      }

      await predecodeEagerImages(next);
    };
  });

  document.addEventListener('astro:before-swap', (event) => {
    // Always preserve the live music host in place so the YouTube iframe is
    // never detached or reloaded in any browser (Chrome, Edge, Safari, Firefox).
    if (!document.body.querySelector(MUSIC_HOST_SELECTOR)) return;
    event.swap = () => {
      swapFunctions.deselectScripts(event.newDocument);
      swapFunctions.swapRootAttributes(event.newDocument);
      swapFunctions.swapHeadElements(event.newDocument);
      const restoreFocus = swapFunctions.saveFocus();
      swapBodyPreservingMusicHost(event.newDocument.body);
      restoreFocus();
    };
  });
}
