/**
 * Marks links between blog pages so the site can localize them for the reader's
 * locale, opens off-site links in a new tab, and gives inline external links
 * the site's cached favicon and what the page says about itself, for the hover
 * card (`data-preview-title`, `data-preview-text`).
 */
import type { Element, ElementContent, Root } from 'hast';
import { h } from 'hastscript';
import { toString } from 'hast-util-to-string';
import { SKIP, visit } from 'unist-util-visit';
import { postsBasePath } from '../../shared/config/site';
import { defaultLocale, localizePath } from '../../shared/i18n/locales';
import { linkPreview } from './link-preview';
import { siteFavicon } from './site-favicon';

function hasClass(node: Element, name: string): boolean {
  const value = node.properties.className;
  return Array.isArray(value) ? value.includes(name) : value === name;
}

function containsMedia(children: ElementContent[]): boolean {
  for (const child of children) {
    if (child.type !== 'element') continue;
    if (child.tagName === 'img' || child.tagName === 'svg' || child.tagName === 'picture') return true;
    if (containsMedia(child.children)) return true;
  }
  return false;
}

const postPage = new RegExp(`^${postsBasePath}/[^/]+/?$`);
const blogPage = /^\/(?:about|projects|friends|archive|topics(?:\/[^/]+)?)\/?$/;

export function rehypeInternalLinks() {
  return async (tree: Root) => {
    const external: Array<{ node: Element; href: string }> = [];

    visit(tree, 'element', (node) => {
      // Bookmarks and X embeds already render their own brand marks.
      if (hasClass(node, 'bookmark') || hasClass(node, 'x-post')) return SKIP;
      if (node.tagName !== 'a') return;

      const href = String(node.properties.href ?? '');
      const path = href.split(/[?#]/, 1)[0];
      if (postPage.test(path) || blogPage.test(path)) {
        const pagePath = path.endsWith('/') ? path : `${path}/`;
        const blogPath = `${pagePath}${href.slice(path.length)}`;
        node.properties.href = localizePath(defaultLocale, blogPath);
        node.properties.dataInternal = blogPath;
      } else if (path.startsWith(`${postsBasePath}/`)) {
        node.properties.href = localizePath(defaultLocale, href);
      } else if (/^https?:\/\//.test(href)) {
        node.properties.target = '_blank';
        node.properties.rel = ['noopener'];
        if (!containsMedia(node.children) && toString(node).trim().length > 0) {
          external.push({ node, href });
        }
      }
    });

    await Promise.all(
      external.flatMap(({ node, href }) => [addFavicon(node, href), addPreview(node, href)]),
    );
  };
}

/** Sets the card's text on the link, unless the page offers nothing beyond the link's own words. */
async function addPreview(node: Element, href: string) {
  const preview = await linkPreview(href);
  if (!preview?.title && !preview?.description) return;
  if (!preview.description && preview.title === toString(node).trim()) return;
  if (preview.title) node.properties.dataPreviewTitle = preview.title;
  if (preview.description) node.properties.dataPreviewText = preview.description;
}

async function addFavicon(node: Element, href: string) {
  const icon = await siteFavicon(href);
  if (!icon) return;
  node.properties.dataFavicon = '';
  const img = h('img', {
    className: ['link-favicon'],
    src: icon,
    width: 16,
    height: 16,
    alt: '',
    loading: 'lazy',
    decoding: 'async',
    ariaHidden: 'true',
  });
  const first = node.children[0];
  if (first?.type === 'text' && first.value.length > 0) {
    // Keep the favicon glued to the opening characters/host so it never orphans at line end.
    const match = /^(\s*\S{1,12}(?:\/)?)/.exec(first.value);
    if (match) {
      const head = match[1];
      const rest = first.value.slice(head.length);
      first.value = rest;
      const headSpan = h('span', { className: ['link-head'] }, [img, head]);
      if (rest) node.children.unshift(headSpan);
      else node.children.splice(0, 1, headSpan);
      return;
    }
  }
  node.children.unshift(img);
}
