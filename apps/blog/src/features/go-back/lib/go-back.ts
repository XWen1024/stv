import { postsBasePath } from '@shared/config/site';

/** Where the reader was before the page they are on, when they got here by following a link within the site. */
let cameFrom: URL | null = null;
const GO_BACK_KEY = '__stvGoBackInit';

/**
 * Makes `a[data-back]` return to the list the reader came from, at the scroll
 * position they left it, instead of loading its `href` afresh. Readers who
 * arrived from elsewhere, or from another post, follow the link as written.
 */
export function initGoBack() {
  const scope = globalThis as typeof globalThis & { [GO_BACK_KEY]?: boolean };
  if (scope[GO_BACK_KEY]) return;
  scope[GO_BACK_KEY] = true;

  document.addEventListener('astro:before-preparation', (event) => {
    cameFrom = event.navigationType === 'traverse' ? null : event.from;
  });
  document.addEventListener('click', (event) => {
    const link = (event.target as Element).closest('a[data-back]');
    if (!link || !cameFrom || isPost(cameFrom)) return;
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    history.back();
  });
}

const isPost = (url: URL) => url.pathname.includes(`${postsBasePath}/`);
