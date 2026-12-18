/**
 * The blog's markdown directives (generic directive syntax, remark-directive):
 *
 *   ::embed{src="./demo.html" title="…" ratio="16/9"}   an iframe, scaled to fit
 *   :::embed{src="./demo.html"} caption :::               …with a caption
 *   ::embed{src="https://x.com/…/status/…"}                an X post, rendered at build time
 *   ::embed{src="https://youtu.be/…"}                      a video player (YouTube, Bilibili, Vimeo)
 *   ::embed{src="https://…"}                               any other page, sandboxed
 *   ::bookmark{href="https://…"}                           a link card
 *   ::video{src="./clip.mov"}                              a native video
 *   :::callout{icon="🔥"} … :::                            an aside
 *   ::::columns / :::column{ratio="50"} … ::: / ::::       side-by-side blocks
 *   ::::sticky{src="./scene.html"} / :::step{step="1"} … ::: / ::::
 *                                                           scrollytelling stage beside steps
 *   :term[RAG]{#rag}                                        a term the glossary explains
 *
 * Any other `:name` sequence is ordinary prose (`localhost:8080`, `a:b`), so
 * unknown directives are turned back into the exact source text they came from.
 */
import type {} from 'mdast-util-to-hast';
import type { Root, Parent, RootContent, PhrasingContent } from 'mdast';
import type { ContainerDirective, LeafDirective, TextDirective } from 'mdast-util-directive';
import type { Element, Properties } from 'hast';
import type { VFile } from 'vfile';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { h } from 'hastscript';
import { SKIP, visit } from 'unist-util-visit';
import { resolvePostAsset } from './post-asset-url';
import { resolveRemoteEmbed } from './embed-providers';
import { siteFavicon } from './site-favicon';
import { loadXPost, xPostElement } from './x-post';

type Directive = ContainerDirective | LeafDirective | TextDirective;

const GLOSSARY = join(dirname(fileURLToPath(import.meta.url)), '../../../../../content/glossary');

const arrowIcon = h('svg', { viewBox: '0 0 24 24', ariaHidden: 'true', className: ['bookmark-arrow'] }, [
  h('path', { d: 'M7 17 17 7M8 7h9v9' }),
]);

function asHast(node: Directive, hName: string, hProperties: Properties, hChildren?: Element[]) {
  node.data = { ...node.data, hName, hProperties, ...(hChildren ? { hChildren } : {}) };
}

function captionChildren(node: ContainerDirective): RootContent[] {
  const body = node.children.filter((child) => !(child.type === 'paragraph' && child.data?.directiveLabel));
  if (body.length === 1 && body[0].type === 'paragraph') return body[0].children;
  return body;
}

const PLAYER_ALLOW = 'accelerometer; clipboard-write; encrypted-media; fullscreen; gyroscope; picture-in-picture; web-share';
const PAGE_SANDBOX = ['allow-scripts', 'allow-same-origin', 'allow-popups', 'allow-forms', 'allow-presentation'];

function withQueryParam(url: string, key: string, value: string): string {
  const [withoutHash, hash = ''] = url.split('#', 2);
  const [base, query = ''] = withoutHash.split('?', 2);
  const params = new URLSearchParams(query);
  if (!params.has(key)) params.set(key, value);
  const qs = params.toString();
  return `${base}${qs ? `?${qs}` : ''}${hash ? `#${hash}` : ''}`;
}

function embedFrame(properties: Properties, ratio: string | undefined): Element {
  return h('div', { className: ['embed-viewport'], style: ratio ? `--embed-ratio:${ratio}` : undefined }, [
    h('div', { className: ['embed-clip'] }, [
      h('iframe', { loading: 'lazy', dataEmbedFrame: '', ...properties }),
    ]),
  ]);
}

/** The figure's kind (`data-embed`) and what it holds, for an embed whose content is not a prepared post. */
function embedContent(
  src: string,
  title: string | undefined,
  ratio: string | undefined,
  file: VFile,
  sticky = false,
): { kind: string; content: Element } {
  const resolved = resolvePostAsset(src, file);
  if (!/^https?:/.test(resolved)) {
    const url = sticky ? withQueryParam(resolved, 'sticky', '1') : resolved;
    return {
      kind: 'local',
      content: embedFrame({ src: url, title, ...(sticky ? { dataStickyFrame: '' } : {}) }, ratio),
    };
  }
  const remote = resolveRemoteEmbed(resolved);
  const shared = { title, referrerPolicy: 'strict-origin-when-cross-origin', ...(sticky ? { dataStickyFrame: '' } : {}) };
  if (remote.kind === 'player') {
    return { kind: 'remote', content: embedFrame({ ...shared, src: remote.src, allow: PLAYER_ALLOW, allowFullScreen: true }, ratio ?? '16/9') };
  }
  return { kind: 'remote', content: embedFrame({ ...shared, src: resolved, sandbox: PAGE_SANDBOX }, ratio ?? '16/9') };
}

function transformEmbed(node: ContainerDirective | LeafDirective, file: VFile, prepared: Map<string, Element>) {
  const { src, title, ratio } = node.attributes ?? {};
  if (!src) file.fail('embed needs a src attribute', node);
  const ready = prepared.get(src);
  const { kind, content } = ready
    ? { kind: ready.tagName === 'a' ? 'link' : 'post', content: ready }
    : embedContent(src, title ?? undefined, ratio ?? undefined, file);
  const props = { className: ['embed'], dataEmbed: kind };
  if (node.type === 'leafDirective') {
    asHast(node, 'figure', props, [content]);
    return;
  }
  node.data = { hName: 'figure', hProperties: props };
  node.children = [
    { type: 'paragraph', data: { hName: 'div', hChildren: [content] }, children: [] },
    { type: 'paragraph', data: { hName: 'figcaption' }, children: captionChildren(node) as PhrasingContent[] },
  ];
}

function bookmarkElement(href: string, icon: string | null): Element {
  const url = new URL(href);
  const host = url.hostname.replace(/^www\./, '');
  const path = decodeURI(url.pathname + url.search).replace(/\/$/, '');
  const mark = icon
    ? h('img', { className: ['bookmark-mark'], src: icon, alt: '', width: 40, height: 40 })
    : h('span', { className: ['bookmark-mark'], ariaHidden: 'true' }, host.charAt(0).toUpperCase());
  return h('a', { className: ['bookmark'], href, rel: ['noopener'], target: '_blank', dataBookmark: '' }, [
    mark,
    h('span', { className: ['bookmark-text'] }, [
      h('span', { className: ['bookmark-host'] }, host),
      ...(path ? [h('span', { className: ['bookmark-path'] }, path)] : []),
    ]),
    arrowIcon,
  ]);
}

function transformBookmark(node: LeafDirective, file: VFile, icon: string | null) {
  const href = node.attributes?.href;
  if (!href) file.fail('bookmark needs an href attribute', node);
  const { properties, children } = bookmarkElement(href, icon);
  asHast(node, 'a', properties, children as Element[]);
}

/**
 * Embeds that need the network before they can be drawn: X posts. A post X
 * no longer serves is shown as a link card to it.
 */
async function prepareEmbeds(tree: Root): Promise<Map<string, Element>> {
  const sources = new Set<string>();
  visit(tree, (node) => {
    if ((node.type !== 'leafDirective' && node.type !== 'containerDirective') || (node.name !== 'embed' && node.name !== 'sticky')) return;
    const src = node.attributes?.src;
    if (src && /^https?:/.test(src) && resolveRemoteEmbed(src).kind === 'post') sources.add(src);
  });
  const prepared = new Map<string, Element>();
  await Promise.all([...sources].map(async (src) => {
    const remote = resolveRemoteEmbed(src);
    if (remote.kind !== 'post') return;
    const post = await loadXPost(remote.id);
    prepared.set(src, post ? xPostElement(post) : bookmarkElement(src, await siteFavicon(src)));
  }));
  return prepared;
}

function transformVideo(node: LeafDirective, file: VFile) {
  const src = node.attributes?.src;
  if (!src) file.fail('video needs a src attribute', node);
  asHast(node, 'figure', { className: ['video'] }, [
    h('video', { src: resolvePostAsset(src, file), controls: true, playsInline: true, preload: 'metadata' }),
  ]);
}

function transformCallout(node: ContainerDirective) {
  const icon = node.attributes?.icon;
  node.data = { hName: 'aside', hProperties: { className: ['callout'], dataIcon: icon ?? undefined } };
}

function transformColumns(node: ContainerDirective, file: VFile) {
  const columns = node.children.filter((child): child is ContainerDirective =>
    child.type === 'containerDirective' && child.name === 'column');
  if (columns.length !== node.children.length) file.fail('columns may only contain column blocks', node);
  const track = columns.map((column) => `${Number(column.attributes?.ratio ?? 1)}fr`).join(' ');
  node.data = { hName: 'div', hProperties: { className: ['columns'], style: `--columns:${track}` } };
  for (const column of columns) column.data = { hName: 'div', hProperties: { className: ['column'] } };
}

function parseStickyColumns(raw: string | undefined, side: 'left' | 'right', node: ContainerDirective, file: VFile): string {
  if (!raw) return side === 'left' ? 'minmax(0, 58fr) minmax(0, 42fr)' : 'minmax(0, 42fr) minmax(0, 58fr)';
  const parts = raw.trim().split(/[/:\s]+/).map(Number);
  if (parts.length !== 2 || parts.some((n) => !Number.isFinite(n) || n <= 0)) {
    file.fail(`sticky columns "${raw}" must be two positive numbers like "42/58"`, node);
  }
  const [stepsCol, stageCol] = parts;
  return side === 'left'
    ? `minmax(0, ${stageCol}fr) minmax(0, ${stepsCol}fr)`
    : `minmax(0, ${stepsCol}fr) minmax(0, ${stageCol}fr)`;
}

/**
 * Sticky scrollytelling container (`::::sticky`) pairing scrolling `:::step`
 * prose blocks with a pinned visual stage (typically an interactive HTML embed).
 */
function transformSticky(node: ContainerDirective, file: VFile, prepared: Map<string, Element>) {
  const { src, title, ratio, side: rawSide, columns: rawColumns, trigger: rawTrigger } = node.attributes ?? {};
  const side = rawSide ?? 'right';
  if (side !== 'left' && side !== 'right') file.fail(`sticky side must be "left" or "right", got "${side}"`, node);

  const trigger = rawTrigger !== undefined ? Number(rawTrigger) : 0.42;
  if (!Number.isFinite(trigger) || trigger <= 0 || trigger >= 1) {
    file.fail(`sticky trigger "${rawTrigger}" must be a number between 0 and 1`, node);
  }

  let stageNode: ContainerDirective | undefined;
  const steps: ContainerDirective[] = [];
  for (const child of node.children) {
    if (child.type !== 'containerDirective') {
      file.fail('sticky may only contain :::step and optional :::stage blocks', child);
    }
    if (child.name === 'step') {
      steps.push(child);
    } else if (child.name === 'stage') {
      if (stageNode) file.fail('sticky may contain at most one :::stage block', child);
      stageNode = child;
    } else {
      file.fail(`unexpected directive :::${child.name} inside sticky`, child);
    }
  }
  if (!steps.length) file.fail('sticky needs at least one :::step block', node);
  if (!src && !stageNode) file.fail('sticky needs a src attribute or a :::stage block', node);

  steps.forEach((step, index) => {
    const key = step.attributes?.step ?? step.attributes?.id ?? step.attributes?.key ?? String(index + 1);
    step.data = {
      hName: 'div',
      hProperties: {
        className: ['sticky-step'],
        dataStickyStep: String(key),
        dataStickyIndex: String(index),
        ...(index === 0 ? { dataActive: 'true' } : {}),
      },
    };
  });

  const cols = parseStickyColumns(rawColumns ?? undefined, side, node, file);
  node.data = {
    hName: 'section',
    hProperties: {
      className: ['sticky-story'],
      dataStickyStory: '',
      dataStickySide: side,
      dataStickyTrigger: String(trigger),
      style: `--sticky-cols:${cols}`,
    },
  };

  const stepsWrapper = {
    type: 'paragraph' as const,
    data: { hName: 'div', hProperties: { className: ['sticky-steps'] } },
    children: steps as unknown as PhrasingContent[],
  };

  let stageWrapper: RootContent;
  if (stageNode) {
    stageNode.data = { hName: 'div', hProperties: { className: ['sticky-stage'] } };
    stageWrapper = stageNode;
  } else {
    const ready = prepared.get(src!);
    const { kind, content } = ready
      ? { kind: ready.tagName === 'a' ? 'link' : 'post', content: ready }
      : embedContent(src!, title ?? undefined, ratio ?? undefined, file, true);
    const fig = h('figure', { className: ['embed'], dataEmbed: kind }, [content]);
    stageWrapper = {
      type: 'paragraph',
      data: { hName: 'div', hProperties: { className: ['sticky-stage'] }, hChildren: [fig] },
      children: [],
    };
  }

  node.children = [stepsWrapper, stageWrapper];
}

/**
 * A term the glossary explains: `:term[RAG]{#rag}` explains "RAG" with
 * `content/glossary/rag.yaml`. Without an id, the label is the id
 * (`:term[RAG]` → `rag`). The page reads the ids used from `terms` in the
 * frontmatter and renders their definitions.
 */
function transformTerm(node: TextDirective, file: VFile, terms: Set<string>) {
  const label = node.children.map((child) => ('value' in child ? child.value : '')).join('');
  const id = node.attributes?.id ?? label.trim().toLowerCase().replace(/\s+/g, '-');
  if (!/^[a-z0-9-]+$/.test(id)) file.fail(`term "${label}" needs an id: :term[${label}]{#id}`, node);
  if (!existsSync(join(GLOSSARY, `${id}.yaml`))) file.fail(`term "${id}" is not in content/glossary`, node);
  terms.add(id);
  asHast(node, 'span', { className: ['term'], dataGlossary: id, role: 'term', tabIndex: 0, ariaDescribedBy: [`term-${id}`] });
}

function restoreSource(node: Directive, file: VFile): RootContent {
  const { start, end } = node.position ?? {};
  if (start?.offset === undefined || end?.offset === undefined) file.fail('directive without position', node);
  const value = String(file.value).slice(start.offset, end.offset);
  const text = { type: 'text' as const, value };
  return node.type === 'textDirective' ? text : { type: 'paragraph', children: [text] };
}

const BOOKMARKS = 'bookmarks';
const isBookmarkGroup = (node: { data?: { hProperties?: { className?: unknown } } }) =>
  Array.isArray(node.data?.hProperties?.className) && node.data.hProperties.className.includes(BOOKMARKS);

/** Wraps runs of consecutive bookmarks in a grid. */
function groupBookmarks(parent: Parent) {
  const next: RootContent[] = [];
  let run: RootContent[] = [];
  const flush = () => {
    if (run.length > 1) next.push({ type: 'paragraph', data: { hName: 'div', hProperties: { className: [BOOKMARKS] } }, children: run as PhrasingContent[] });
    else next.push(...run);
    run = [];
  };
  for (const child of parent.children as RootContent[]) {
    if (child.type === 'leafDirective' && child.name === 'bookmark') run.push(child);
    else {
      flush();
      next.push(child);
    }
  }
  flush();
  parent.children = next as Parent['children'];
}

export function remarkBlogDirectives() {
  return async (tree: Root, file: VFile) => {
    const hrefs = new Set<string>();
    visit(tree, (node) => {
      if (node.type === 'leafDirective' && node.name === 'bookmark' && typeof node.attributes?.href === 'string') hrefs.add(node.attributes.href);
    });
    const icons = new Map<string, string | null>();
    const [prepared] = await Promise.all([
      prepareEmbeds(tree),
      ...[...hrefs].map(async (href) => icons.set(href, await siteFavicon(href))),
    ]);

    const terms = new Set<string>();
    visit(tree, (node, index, parent) => {
      if (node.type !== 'containerDirective' && node.type !== 'leafDirective' && node.type !== 'textDirective') return;
      const key = `${node.type}:${node.name}`;
      switch (key) {
        case 'leafDirective:embed':
        case 'containerDirective:embed':
          return transformEmbed(node as LeafDirective | ContainerDirective, file, prepared);
        case 'leafDirective:bookmark':
          return transformBookmark(node as LeafDirective, file, icons.get(String(node.attributes?.href)) ?? null);
        case 'leafDirective:video':
          return transformVideo(node as LeafDirective, file);
        case 'containerDirective:callout':
          return transformCallout(node as ContainerDirective);
        case 'containerDirective:columns':
          return transformColumns(node as ContainerDirective, file);
        case 'containerDirective:column':
          return;
        case 'containerDirective:sticky':
          return transformSticky(node as ContainerDirective, file, prepared);
        case 'containerDirective:step':
        case 'containerDirective:stage':
          return;
        case 'textDirective:term':
          return transformTerm(node as TextDirective, file, terms);
        default:
          if (parent && index !== undefined) parent.children.splice(index, 1, restoreSource(node, file) as never);
          return SKIP;
      }
    });
    visit(tree, (node) => {
      if (isBookmarkGroup(node as never)) return SKIP;
      if ('children' in node) groupBookmarks(node as Parent);
    });
    (file.data as { astro: { frontmatter: Record<string, unknown> } }).astro.frontmatter.terms = [...terms];
  };
}
