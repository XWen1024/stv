import type {
  Blockquote,
  Code,
  Definition,
  Delete,
  Emphasis,
  Heading,
  Html,
  Image,
  InlineCode,
  Link,
  List,
  ListItem,
  Paragraph,
  PhrasingContent,
  Root,
  RootContent,
  Strong,
  Table,
  TableCell,
} from 'mdast';
import type { ContainerDirective, LeafDirective, TextDirective } from 'mdast-util-directive';
import remarkDirective from 'remark-directive';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkParse from 'remark-parse';
import { createHighlighter, type Highlighter } from 'shiki';
import { unified } from 'unified';
import { site } from '@shared/config';
import { WECHAT_THEMES, type WechatThemePalette } from './themes';
import {
  DEFAULT_EXPORT_OPTIONS,
  PLATFORM_LIMITS,
  type CompileContext,
  type CompiledExport,
  type ExportOptions,
  type PublishDiagnostic,
  type StudioAsset,
  type StudioMathFormula,
  type XPostRecord,
} from './types';
import { normalizeZhihuLanguage } from './zhihu-languages';

interface MathNode {
  type: 'math' | 'inlineMath';
  value: string;
  position?: { start?: { offset?: number }; end?: { offset?: number } };
}

type ExtendedContent = RootContent | ContainerDirective | LeafDirective | TextDirective | MathNode;
type ExtendedPhrasing = PhrasingContent | TextDirective | MathNode;

const FONT_STACK_SANS =
  "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Helvetica Neue', Arial, sans-serif";
const FONT_STACK_MONO =
  "'JetBrains Mono', Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace";

const X_STATUS_RE = /^https?:\/\/(?:www\.)?(?:x\.com|twitter\.com)\/[^/]+\/status\/(\d+)/i;

let highlighterPromise: Promise<Highlighter> | null = null;

async function getHighlighterInstance(): Promise<Highlighter> {
  if (!highlighterPromise) {
    highlighterPromise = createHighlighter({
      themes: ['github-light', 'vitesse-light'],
      langs: [
        'typescript',
        'javascript',
        'tsx',
        'jsx',
        'python',
        'bash',
        'shell',
        'json',
        'yaml',
        'html',
        'css',
        'sql',
        'rust',
        'go',
        'c',
        'cpp',
        'java',
        'swift',
        'markdown',
        'diff',
        'dockerfile',
        'nginx',
        'ini',
        'matlab',
      ],
    });
  }
  return highlighterPromise;
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeAttr(input: string): string {
  return escapeHtml(input).replace(/'/g, '&#39;');
}

function stripHtmlTags(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|section|div|li|h[1-6]|tr|blockquote|pre)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('/posts/')) {
    const clean = trimmed.endsWith('/') ? trimmed : `${trimmed}/`;
    return `${site.url}/blog${clean}`;
  }
  if (trimmed.startsWith('/blog/')) {
    return `${site.url}${trimmed}`;
  }
  return trimmed;
}

function isWechatNativeUrl(url: string): boolean {
  return /^https?:\/\/mp\.weixin\.qq\.com\//i.test(url);
}

function safeHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

function padAssetIndex(index: number): string {
  return String(index).padStart(2, '0');
}

function sanitizeFilename(input: string): string {
  return input
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase() || 'asset';
}

/**
 * Extracts raw LaTeX text between `$...$` or `$$...$$` directly from the source
 * markdown when node offsets are present, preserving exact leading/trailing spaces
 * required by Zhihu's `eeimg` spec.
 */
function extractRawMathTex(node: MathNode, source: string): { tex: string; isDoubleDollar: boolean } {
  const start = node.position?.start?.offset;
  const end = node.position?.end?.offset;
  if (typeof start === 'number' && typeof end === 'number' && end > start) {
    const slice = source.slice(start, end);
    if (slice.startsWith('$$') && slice.endsWith('$$') && slice.length >= 4) {
      return { tex: slice.slice(2, -2), isDoubleDollar: true };
    }
    if (slice.startsWith('$') && slice.endsWith('$') && slice.length >= 2) {
      return { tex: slice.slice(1, -1), isDoubleDollar: false };
    }
  }
  return { tex: node.value, isDoubleDollar: node.type === 'math' };
}

function isStandaloneDisplayMathParagraph(node: Paragraph, source: string): MathNode | null {
  const meaningful = (node.children as ExtendedPhrasing[]).filter(
    (child) => !(child.type === 'text' && !child.value.trim()),
  );
  if (meaningful.length !== 1) return null;
  const only = meaningful[0];
  if (only.type !== 'inlineMath') return null;
  const { isDoubleDollar } = extractRawMathTex(only, source);
  return isDoubleDollar ? only : null;
}

/** Lightweight readable LaTeX -> Unicode text fallback for WeChat text math mode. */
export function latexToReadableText(tex: string): string {
  return tex
    .replace(/\\(?:d)?frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1)/($2)')
    .replace(/\\sqrt\{([^{}]+)\}/g, '√($1)')
    .replace(/\\sum/g, '∑')
    .replace(/\\prod/g, '∏')
    .replace(/\\int/g, '∫')
    .replace(/\\infty/g, '∞')
    .replace(/\\cdots|\\dots|\\ldots/g, '⋯')
    .replace(/\\times/g, '×')
    .replace(/\\cdot/g, '·')
    .replace(/\\pm/g, '±')
    .replace(/\\leq|\\le/g, '≤')
    .replace(/\\geq|\\ge/g, '≥')
    .replace(/\\neq|\\ne/g, '≠')
    .replace(/\\approx/g, '≈')
    .replace(/\\to|\\rightarrow/g, '→')
    .replace(/\\leftarrow/g, '←')
    .replace(/\\Rightarrow/g, '⇒')
    .replace(/\\alpha/g, 'α')
    .replace(/\\beta/g, 'β')
    .replace(/\\gamma/g, 'γ')
    .replace(/\\delta/g, 'δ')
    .replace(/\\epsilon|\\varepsilon/g, 'ε')
    .replace(/\\eta/g, 'η')
    .replace(/\\theta/g, 'θ')
    .replace(/\\lambda/g, 'λ')
    .replace(/\\mu/g, 'μ')
    .replace(/\\pi/g, 'π')
    .replace(/\\sigma/g, 'σ')
    .replace(/\\tau/g, 'τ')
    .replace(/\\phi|\\varphi/g, 'φ')
    .replace(/\\omega/g, 'ω')
    .replace(/\\Delta/g, 'Δ')
    .replace(/\\Sigma/g, 'Σ')
    .replace(/\\Omega/g, 'Ω')
    .replace(/\\left|\\right/g, '')
    .replace(/\\text\{([^{}]+)\}/g, '$1')
    .replace(/\\mathrm\{([^{}]+)\}/g, '$1')
    .replace(/\\mathbf\{([^{}]+)\}/g, '$1')
    .replace(/[{}]/g, '')
    .trim();
}

function parseFigureBlock(html: string): { id: string; ariaLabel: string; caption: string } | null {
  if (!/^<figure\b[^>]*class="[^"]*\bfig\b[^"]*"/i.test(html.trim())) return null;
  const idMatch = html.match(/\bid="([^"]+)"/i);
  const ariaMatch = html.match(/\baria-label="([^"]+)"/i);
  const captionMatch = html.match(/<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/i);
  return {
    id: idMatch?.[1] ?? '',
    ariaLabel: ariaMatch?.[1] ?? '',
    caption: captionMatch ? stripHtmlTags(captionMatch[1]) : '',
  };
}

function isPullQuote(node: Blockquote): boolean {
  if (node.children.length !== 1 || node.children[0].type !== 'paragraph') return false;
  const text = extractPlainPhrasing(node.children[0].children).trim();
  const units = [...text].reduce((sum, ch) => sum + (/[\u2E80-\uFFEF]/.test(ch) ? 2 : 1), 0);
  return units > 0 && units <= 44;
}

function extractPlainPhrasing(nodes: PhrasingContent[]): string {
  let out = '';
  for (const node of nodes as ExtendedPhrasing[]) {
    if (node.type === 'text' || node.type === 'inlineCode') out += node.value;
    else if (node.type === 'inlineMath') out += node.value;
    else if (node.type === 'html') out += '';
    else if ('children' in node && Array.isArray(node.children)) {
      out += extractPlainPhrasing(node.children as PhrasingContent[]);
    }
  }
  return out;
}

function isImageOnlyParagraph(node: Paragraph): Image[] | null {
  const images: Image[] = [];
  for (const child of node.children) {
    if (child.type === 'image') {
      images.push(child);
    } else if (child.type === 'text' && !child.value.trim()) {
      continue;
    } else if (child.type === 'break') {
      continue;
    } else {
      return null;
    }
  }
  return images.length > 0 ? images : null;
}

function resolveLocalImageKey(src: string): string {
  return src.replace(/^\.\//, '');
}

function buildCdnUrl(cdnBaseUrl: string, slug: string, filename: string): string {
  const trimmed = cdnBaseUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (trimmed.includes('{slug}') || trimmed.includes('{file}')) {
    return trimmed.replaceAll('{slug}', slug).replaceAll('{file}', filename);
  }
  return `${trimmed}/${slug}/${filename}`;
}

interface FootnoteEntry {
  index: number;
  label: string;
  url: string;
  note?: string;
}

function renderWechatInlineHtmlTag(raw: string, palette: WechatThemePalette): string {
  const tag = raw.trim();
  if (/^<b\b[^>]*>$/i.test(tag)) return `<strong style="font-weight:600;color:${palette.heading};">`;
  if (/^<\/b>$/i.test(tag)) return '</strong>';
  if (/^<strong\b[^>]*>$/i.test(tag)) return `<strong style="font-weight:600;color:${palette.heading};">`;
  if (/^<\/strong>$/i.test(tag)) return '</strong>';
  if (/^<i\b[^>]*>$/i.test(tag)) return '<em style="font-style:italic;">';
  if (/^<\/i>$/i.test(tag)) return '</em>';
  if (/^<em\b[^>]*>$/i.test(tag)) return '<em style="font-style:italic;">';
  if (/^<\/em>$/i.test(tag)) return '</em>';
  if (/^<mark\b[^>]*>$/i.test(tag)) {
    return `<span style="background-color:${palette.markBg};color:${palette.heading};padding:1px 4px;border-radius:3px;">`;
  }
  if (/^<\/mark>$/i.test(tag)) return '</span>';
  if (/^<u\b[^>]*>$/i.test(tag)) {
    return `<span style="border-bottom:1.5px solid ${palette.accent};padding-bottom:1px;">`;
  }
  if (/^<\/u>$/i.test(tag)) return '</span>';
  if (/^<del\b[^>]*>$/i.test(tag)) return `<span style="text-decoration:line-through;color:${palette.faint};">`;
  if (/^<\/del>$/i.test(tag)) return '</span>';
  if (/^<sup\b[^>]*>$/i.test(tag)) return '<sup style="font-size:0.75em;line-height:0;">';
  if (/^<\/sup>$/i.test(tag)) return '</sup>';
  if (/^<sub\b[^>]*>$/i.test(tag)) return '<sub style="font-size:0.75em;line-height:0;">';
  if (/^<\/sub>$/i.test(tag)) return '</sub>';
  if (/^<kbd\b[^>]*>$/i.test(tag)) {
    return `<code style="font-family:${FONT_STACK_MONO};font-size:0.86em;background-color:${palette.inlineCodeBg};border:1px solid ${palette.border};border-radius:4px;padding:1px 5px;color:${palette.heading};">`;
  }
  if (/^<\/kbd>$/i.test(tag)) return '</code>';
  if (/^<br\s*\/?>$/i.test(tag)) return '<br/>';
  return '';
}

function renderZhihuInlineHtmlTag(raw: string): string {
  const tag = raw.trim();
  if (/^<(b|strong)\b[^>]*>$/i.test(tag)) return '<b>';
  if (/^<\/(b|strong)>$/i.test(tag)) return '</b>';
  if (/^<(i|em)\b[^>]*>$/i.test(tag)) return '<i>';
  if (/^<\/(i|em)>$/i.test(tag)) return '</i>';
  if (/^<mark\b[^>]*>$/i.test(tag)) return '<b>';
  if (/^<\/mark>$/i.test(tag)) return '</b>';
  if (/^<br\s*\/?>$/i.test(tag)) return '<br>';
  return '';
}

function renderMarkdownInlineHtmlTag(raw: string): string {
  const tag = raw.trim();
  if (/^<\/?(b|strong|mark)\b[^>]*>$/i.test(tag)) return '**';
  if (/^<\/?(i|em)\b[^>]*>$/i.test(tag)) return '*';
  if (/^<\/?del\b[^>]*>$/i.test(tag)) return '~~';
  if (/^<br\s*\/?>$/i.test(tag)) return '  \n';
  return '';
}

async function highlightCodeForWechat(
  code: string,
  lang: string | null | undefined,
  palette: WechatThemePalette,
  options: ExportOptions,
): Promise<string> {
  const cleanLang = (lang ?? '').trim().toLowerCase();
  const highlighter = await getHighlighterInstance();
  const loadedLangs = highlighter.getLoadedLanguages();
  const shikiLang = loadedLangs.includes(cleanLang) ? cleanLang : 'text';

  let linesHtml: string;
  if (shikiLang === 'text') {
    linesHtml = code
      .split('\n')
      .map((line) => (line.length ? preserveSpaces(escapeHtml(line)) : '&nbsp;'))
      .join('<br/>');
  } else {
    const result = highlighter.codeToTokens(code, {
      lang: shikiLang as never,
      theme: palette.shikiTheme,
    });
    linesHtml = result.tokens
      .map((lineTokens) => {
        if (lineTokens.length === 0) return '&nbsp;';
        const html = lineTokens
          .map((token) => {
            const safe = preserveSpaces(escapeHtml(token.content));
            const color = token.color ? `color:${token.color};` : '';
            return color ? `<span style="${color}">${safe}</span>` : safe;
          })
          .join('');
        return html || '&nbsp;';
      })
      .join('<br/>');
  }

  const headerHtml = options.showMacCodeBar
    ? `<section style="display:flex;align-items:center;justify-content:space-between;padding:8px 14px;background-color:${palette.codeHeaderBg};border-bottom:1px solid ${palette.codeBorder};">` +
      `<span style="display:inline-flex;align-items:center;gap:6px;">` +
      `<span style="display:inline-block;width:10px;height:10px;border-radius:50%;background-color:#ff5f56;"></span>` +
      `<span style="display:inline-block;width:10px;height:10px;border-radius:50%;background-color:#ffbd2e;"></span>` +
      `<span style="display:inline-block;width:10px;height:10px;border-radius:50%;background-color:#27c93f;"></span>` +
      `</span>` +
      (cleanLang
        ? `<span style="font-family:${FONT_STACK_MONO};font-size:11px;color:${palette.faint};letter-spacing:0.02em;">${escapeHtml(cleanLang)}</span>`
        : '') +
      `</section>`
    : '';

  const whiteSpace = options.codeWrap ? 'pre-wrap' : 'pre';
  const wordBreak = options.codeWrap ? 'break-all' : 'normal';

  return (
    `<section style="margin:20px 0;border:1px solid ${palette.codeBorder};border-radius:10px;overflow:hidden;background-color:${palette.codeBg};">` +
    headerHtml +
    `<pre style="margin:0;padding:14px 16px;overflow-x:auto;background-color:${palette.codeBg};font-family:${FONT_STACK_MONO};font-size:13px;line-height:1.65;color:${palette.text};-webkit-overflow-scrolling:touch;">` +
    `<code style="display:block;font-family:${FONT_STACK_MONO};font-size:13px;line-height:1.65;white-space:${whiteSpace};word-break:${wordBreak};background:transparent;padding:0;color:${palette.text};">${linesHtml}</code>` +
    `</pre></section>`
  );
}

/**
 * Preserves leading & consecutive spaces with `&nbsp;` so WeChat UEditor
 * never collapses code indentation on paste.
 */
function preserveSpaces(text: string): string {
  return text.replace(/\t/g, '&nbsp;&nbsp;').replace(/ {2,}/g, (m) => '&nbsp;'.repeat(m.length)).replace(/^ /, '&nbsp;');
}

function renderWechatAssetPlaceholder(asset: StudioAsset, palette: WechatThemePalette, indexLabel: string): string {
  const captionHtml = asset.caption
    ? `<section style="margin-top:8px;text-align:center;font-size:13px;line-height:1.5;color:${palette.faint};">${escapeHtml(asset.caption)}</section>`
    : '';
  return (
    `<section data-studio-asset="${escapeAttr(asset.id)}" style="margin:22px 0;text-align:center;">` +
    `<section style="padding:18px 16px;border:1.5px dashed ${palette.border};border-radius:10px;background-color:${palette.surface};text-align:center;">` +
    `<section style="font-size:13px;font-weight:600;color:${palette.heading};">[${escapeHtml(indexLabel)} · ${escapeHtml(asset.filename)}]</section>` +
    `<section style="margin-top:4px;font-size:12px;color:${palette.faint};">${escapeHtml(asset.label)}</section>` +
    `</section>` +
    captionHtml +
    `</section>`
  );
}

function renderWechatImageFigure(
  asset: StudioAsset,
  src: string,
  palette: WechatThemePalette,
  caption: string,
  inScrollGallery = false,
): string {
  const captionHtml = caption
    ? `<section style="margin-top:8px;text-align:center;font-size:13px;line-height:1.5;color:${palette.faint};">${escapeHtml(caption)}</section>`
    : '';
  const wrapperStyle = inScrollGallery
    ? 'flex:0 0 82%;margin:0;text-align:center;'
    : 'margin:22px 0;text-align:center;';
  return (
    `<section data-studio-asset="${escapeAttr(asset.id)}" style="${wrapperStyle}">` +
    `<img src="${escapeAttr(src)}" alt="${escapeAttr(caption || asset.label)}" style="display:block;max-width:100%;height:auto;margin:0 auto;border-radius:8px;border:1px solid ${palette.border};" />` +
    captionHtml +
    `</section>`
  );
}

function renderZhihuImageTag(asset: StudioAsset, src: string, caption: string): string {
  const size = asset.width && asset.width < 343 ? 'small' : 'normal';
  const attrs = [
    `data-studio-asset="${escapeAttr(asset.id)}"`,
    `src="${escapeAttr(src)}"`,
    `data-caption="${escapeAttr(caption.slice(0, 140))}"`,
    `data-size="${size}"`,
  ];
  if (asset.width) attrs.push(`data-rawwidth="${asset.width}"`);
  if (asset.height) attrs.push(`data-rawheight="${asset.height}"`);
  return `<img ${attrs.join(' ')} />`;
}

function renderWechatXPostBody(
  post: XPostRecord,
  palette: WechatThemePalette,
  registerPublicImage: (src: string, label: string, caption: string, hidden?: boolean) => StudioAsset,
  resolveSrc: (asset: StudioAsset) => string | null,
  quoted: boolean,
): string {
  const avatarSize = quoted ? 24 : 36;
  let avatarHtml = '';
  if (post.author.avatar) {
    const avatarAsset = registerPublicImage(
      post.author.avatar,
      `${post.author.name} avatar`,
      '',
      true,
    );
    const avatarSrc = resolveSrc(avatarAsset);
    if (avatarSrc) {
      avatarHtml =
        `<img data-studio-asset="${escapeAttr(avatarAsset.id)}" src="${escapeAttr(avatarSrc)}" alt="${escapeAttr(post.author.name)}" ` +
        `style="display:inline-block;vertical-align:middle;width:${avatarSize}px;height:${avatarSize}px;border-radius:50%;object-fit:cover;margin-right:10px;border:1px solid ${palette.border};" />`;
    }
  }

  const headHtml = quoted
    ? `<section style="margin-bottom:8px;line-height:1.3;">` +
      avatarHtml +
      `<span style="display:inline-block;vertical-align:middle;">` +
      `<strong style="font-size:13px;font-weight:600;color:${palette.heading};">${escapeHtml(post.author.name)}</strong>` +
      `<span style="font-size:12px;color:${palette.faint};margin-left:6px;">@${escapeHtml(post.author.handle)}</span>` +
      `</span>` +
      `</section>`
    : `<section style="margin-bottom:10px;line-height:1.3;">` +
      avatarHtml +
      `<span style="display:inline-block;vertical-align:middle;">` +
      `<span style="display:block;font-size:14px;font-weight:600;color:${palette.heading};">${escapeHtml(post.author.name)}</span>` +
      `<span style="display:block;font-size:12px;color:${palette.faint};margin-top:2px;">@${escapeHtml(post.author.handle)}</span>` +
      `</span>` +
      `</section>`;

  const body = post.text
    .map((part) => {
      const safe = escapeHtml(part.text).replace(/\n/g, '<br/>');
      return part.href ? `<span style="color:${palette.accentText};">${safe}</span>` : safe;
    })
    .join('');

  const mediaHtml = (post.media ?? [])
    .map((item, idx) => {
      const label = item.alt || `${post.author.name} 推文配图 ${idx + 1}`;
      const caption = item.video ? '▶ 视频截图（点击文末原文可播放）' : item.alt || '';
      const mediaAsset = registerPublicImage(item.src, label, caption, false);
      const mediaSrc = resolveSrc(mediaAsset);
      if (!mediaSrc) return '';
      return (
        `<section data-studio-asset="${escapeAttr(mediaAsset.id)}" style="margin-top:10px;text-align:center;">` +
        `<img src="${escapeAttr(mediaSrc)}" alt="${escapeAttr(label)}" style="display:block;width:100%;max-width:100%;height:auto;border-radius:8px;border:1px solid ${palette.border};" />` +
        (item.video
          ? `<section style="margin-top:5px;font-size:12px;color:${palette.faint};">${escapeHtml(caption)}</section>`
          : '') +
        `</section>`
      );
    })
    .join('');

  return (
    headHtml +
    (body
      ? `<section style="font-size:${quoted ? 13 : 14}px;line-height:1.7;color:${palette.text};word-break:break-word;">${body}</section>`
      : '') +
    mediaHtml
  );
}

function renderWechatXPostCard(
  post: XPostRecord,
  palette: WechatThemePalette,
  registerPublicImage: (src: string, label: string, caption: string, hidden?: boolean) => StudioAsset,
  resolveSrc: (asset: StudioAsset) => string | null,
): string {
  const mainBody = renderWechatXPostBody(post, palette, registerPublicImage, resolveSrc, false);
  const quotedHtml = post.quoted
    ? `<section style="margin-top:12px;padding:12px;border:1px solid ${palette.border};border-radius:10px;background-color:#ffffff;">` +
      renderWechatXPostBody(post.quoted, palette, registerPublicImage, resolveSrc, true) +
      `</section>`
    : '';
  const dateLabel = post.createdAt ? post.createdAt.slice(0, 10) : '';
  const footerText = dateLabel ? `${dateLabel} · ${post.url}` : post.url;

  return (
    `<section style="margin:20px 0;padding:16px;border:1px solid ${palette.border};border-radius:12px;background-color:${palette.surface};">` +
    mainBody +
    quotedHtml +
    `<section style="margin-top:10px;padding-top:8px;border-top:1px solid ${palette.border};font-size:12px;color:${palette.faint};word-break:break-all;">${escapeHtml(footerText)}</section>` +
    `</section>`
  );
}

function renderZhihuXPostQuote(
  post: XPostRecord,
  registerPublicImage: (src: string, label: string, caption: string, hidden?: boolean) => StudioAsset,
  resolveSrc: (asset: StudioAsset) => string | null,
  imageStrategy: string,
): string {
  const lines: string[] = [];
  const mainText = post.text.map((part) => escapeHtml(part.text).replace(/\n/g, '<br>')).join('');
  lines.push(`<b>${escapeHtml(post.author.name)} (@${escapeHtml(post.author.handle)})</b><br>${mainText}`);

  if (post.quoted) {
    const qText = post.quoted.text.map((part) => escapeHtml(part.text).replace(/\n/g, '<br>')).join('');
    lines.push(
      `引用 <b>${escapeHtml(post.quoted.author.name)} (@${escapeHtml(post.quoted.author.handle)})</b>：<br>${qText}`,
    );
  }
  lines.push(`<a href="${escapeAttr(post.url)}">${escapeHtml(post.url)}</a>`);

  const allMedia = [...(post.media ?? []), ...(post.quoted?.media ?? [])];
  const mediaTags = allMedia
    .map((item, idx) => {
      const label = item.alt || `${post.author.name} 推文配图 ${idx + 1}`;
      const caption = item.video ? '视频截图' : item.alt || '';
      const asset = registerPublicImage(item.src, label, caption, false);
      if (imageStrategy === 'placeholder') {
        return `<p>[图片 · ${escapeHtml(asset.filename)}${caption ? ` — ${escapeHtml(caption)}` : ''}]</p>`;
      }
      const src = resolveSrc(asset) ?? '';
      return renderZhihuImageTag(asset, src, caption);
    })
    .join('\n');

  return `<blockquote>${lines.join('<br><br>')}</blockquote>${mediaTags ? `\n${mediaTags}` : ''}`;
}

export async function compilePostExport(
  markdownBody: string,
  context: CompileContext,
  partialOptions: Partial<ExportOptions> = {},
): Promise<CompiledExport> {
  const options: ExportOptions = { ...DEFAULT_EXPORT_OPTIONS, ...partialOptions };
  const palette = WECHAT_THEMES[options.wechatTheme] ?? WECHAT_THEMES['navy-ink'];
  const processor = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkMath)
    .use(remarkDirective);

  const tree = processor.parse(markdownBody) as Root;

  // Only shift headings down by 1 when the Markdown body itself contains top-level `#` headings;
  // standard `##`-rooted posts must keep `##` as `<h2>` rather than demoting sections to `<h3>`.
  const hasH1Heading = tree.children.some((node) => node.type === 'heading' && node.depth === 1);
  const headingShift = hasH1Heading ? 1 : 0;

  // Collect reference-style link definitions ([label]: url)
  const definitions = new Map<string, Definition>();
  for (const child of tree.children) {
    if (child.type === 'definition') {
      definitions.set(child.identifier.toLowerCase(), child);
    }
  }

  const assets: StudioAsset[] = [];
  const formulas: StudioMathFormula[] = [];
  const diagnostics: PublishDiagnostic[] = [];
  const wechatFootnotes: FootnoteEntry[] = [];
  const zhihuRefs: FootnoteEntry[] = [];
  let assetCounter = 0;
  let figureCounter = 0;
  let mermaidCounter = 0;
  let embedCounter = 0;
  let mathCounter = 0;
  let externalLinkCount = 0;
  let downgradedEmbeds = 0;
  let downgradedVideos = 0;

  // Register cover asset first
  if (context.cover) {
    const ext = context.cover.filename.split('.').pop()?.toLowerCase() ?? 'png';
    assets.push({
      id: 'cover',
      kind: 'cover',
      filename: `00-${context.cover.filename}`,
      label: '文章封面图',
      caption: context.title.zh || context.title.en,
      source: `./${context.cover.filename}`,
      previewUrl: context.cover.previewUrl,
      width: context.cover.width,
      height: context.cover.height,
      bytes: context.cover.bytes,
      format: context.cover.format ?? ext,
      needsTranscode: ext === 'webp' || ext === 'avif',
    });
  }

  function registerWechatFootnote(label: string, url: string, note?: string): number {
    const existing = wechatFootnotes.find((item) => item.url === url && item.note === note);
    if (existing) return existing.index;
    const index = wechatFootnotes.length + 1;
    wechatFootnotes.push({ index, label, url, note });
    return index;
  }

  function registerZhihuReference(text: string, url: string): number {
    const existing = zhihuRefs.find((item) => item.url === url && item.label === text);
    if (existing) return existing.index;
    const index = zhihuRefs.length + 1;
    zhihuRefs.push({ index, label: text, url });
    return index;
  }

  function registerImageAsset(src: string, alt: string): { asset: StudioAsset; indexLabel: string } {
    assetCounter += 1;
    const indexLabel = `图 ${assetCounter}`;
    const isRemote = /^https?:\/\//i.test(src);
    if (isRemote) {
      const host = safeHost(src);
      const rawName = decodeURIComponent(src.split('?')[0].split('/').pop() ?? `remote-${assetCounter}.png`);
      const ext = /\.(png|jpe?g|gif|webp)$/i.test(rawName) ? '' : '.png';
      const asset: StudioAsset = {
        id: `img:${assetCounter}`,
        kind: 'remote-image',
        filename: `${padAssetIndex(assetCounter)}-${sanitizeFilename(rawName)}${ext}`,
        label: alt || host,
        caption: alt,
        source: src,
        previewUrl: `/__studio/api/remote-image?url=${encodeURIComponent(src)}`,
        remoteHost: host,
        needsTranscode: true,
      };
      assets.push(asset);
      return { asset, indexLabel };
    }

    const key = resolveLocalImageKey(src);
    const meta = context.localImages[key];
    const baseFilename = meta?.filename ?? key.split('/').pop() ?? `image-${assetCounter}.png`;
    const ext = baseFilename.split('.').pop()?.toLowerCase() ?? 'png';
    const asset: StudioAsset = {
      id: `img:${assetCounter}`,
      kind: 'local-image',
      filename: `${padAssetIndex(assetCounter)}-${sanitizeFilename(baseFilename)}`,
      label: alt || baseFilename,
      caption: alt,
      source: src,
      previewUrl: meta?.previewUrl,
      width: meta?.width,
      height: meta?.height,
      bytes: meta?.bytes,
      format: meta?.format ?? ext,
      needsTranscode: ext === 'webp' || ext === 'avif',
    };
    assets.push(asset);
    return { asset, indexLabel };
  }

  function registerPublicImageAsset(
    publicSrc: string,
    label: string,
    caption: string,
    hiddenFromAssets = false,
  ): StudioAsset {
    const clean = publicSrc.replace(/^\/+/, '');
    const existing = assets.find((a) => a.kind === 'public-image' && a.source === publicSrc);
    if (existing) return existing;

    const rawName = clean.split('/').pop() ?? 'embed-media.webp';
    const baseNoExt = rawName.replace(/\.[^.]+$/, '');
    let id: string;
    let filename: string;
    if (hiddenFromAssets) {
      id = `pub:${sanitizeFilename(baseNoExt)}`;
      filename = `${sanitizeFilename(baseNoExt)}.png`;
    } else {
      assetCounter += 1;
      id = `img:${assetCounter}`;
      filename = `${padAssetIndex(assetCounter)}-${sanitizeFilename(baseNoExt)}.jpg`;
    }
    const asset: StudioAsset = {
      id,
      kind: 'public-image',
      filename,
      label,
      caption,
      source: publicSrc,
      previewUrl: `/__studio/api/public-asset/${clean}`,
      needsTranscode: true,
      hiddenFromAssets,
    };
    assets.push(asset);
    return asset;
  }

  function resolveAssetRenderSrc(asset: StudioAsset): string | null {
    if (options.imageStrategy === 'placeholder') return null;
    if (options.imageStrategy === 'cdn-prefix') {
      const url = buildCdnUrl(options.cdnBaseUrl, context.slug, asset.filename);
      if (url) return url;
    }
    return asset.previewUrl ?? asset.source;
  }

  function renderPhrasingWechat(nodes: PhrasingContent[]): string {
    let out = '';
    for (const rawNode of nodes as ExtendedPhrasing[]) {
      switch (rawNode.type) {
        case 'text':
          out += escapeHtml(rawNode.value);
          break;
        case 'break':
          out += '<br/>';
          break;
        case 'strong':
          out += `<strong style="font-weight:600;color:${palette.heading};">${renderPhrasingWechat((rawNode as Strong).children)}</strong>`;
          break;
        case 'emphasis':
          out += `<em style="font-style:italic;">${renderPhrasingWechat((rawNode as Emphasis).children)}</em>`;
          break;
        case 'delete':
          out += `<span style="text-decoration:line-through;color:${palette.faint};">${renderPhrasingWechat((rawNode as Delete).children)}</span>`;
          break;
        case 'inlineCode':
          out += `<code style="font-family:${FONT_STACK_MONO};font-size:0.88em;background-color:${palette.inlineCodeBg};color:${palette.inlineCodeText};padding:2px 5px;border-radius:4px;word-break:break-word;">${escapeHtml((rawNode as InlineCode).value)}</code>`;
          break;
        case 'html':
          out += renderWechatInlineHtmlTag((rawNode as Html).value, palette);
          break;
        case 'inlineMath': {
          mathCounter += 1;
          const id = `math:${mathCounter}`;
          const { tex, isDoubleDollar } = extractRawMathTex(rawNode, markdownBody);
          formulas.push({ id, tex, display: isDoubleDollar });
          const readable = escapeHtml(latexToReadableText(tex));
          if (options.wechatMathMode === 'image') {
            out += `<span data-studio-math="${id}" data-math-display="${isDoubleDollar ? '1' : '0'}" style="display:inline-block;vertical-align:middle;font-family:${FONT_STACK_MONO};font-size:0.9em;color:${palette.heading};">${readable}</span>`;
          } else {
            out += `<span style="font-family:${FONT_STACK_MONO};font-size:0.92em;color:${palette.heading};">${readable}</span>`;
          }
          break;
        }
        case 'link': {
          const link = rawNode as Link;
          const url = normalizeUrl(link.url);
          const inner = renderPhrasingWechat(link.children);
          const plainLabel = extractPlainPhrasing(link.children).trim() || safeHost(url);
          if (isWechatNativeUrl(url)) {
            out += `<a href="${escapeAttr(url)}" style="color:${palette.accentText};text-decoration:none;border-bottom:1px solid ${palette.accent};">${inner}</a>`;
          } else {
            externalLinkCount += 1;
            if (options.footnoteExternalLinks) {
              const idx = registerWechatFootnote(plainLabel, url);
              out += `<span style="color:${palette.accentText};border-bottom:1px solid ${palette.accent};">${inner}</span><sup style="color:${palette.accentText};font-size:11px;font-weight:600;margin-left:2px;">[${idx}]</sup>`;
            } else {
              out += `<a href="${escapeAttr(url)}" style="color:${palette.accentText};text-decoration:none;border-bottom:1px solid ${palette.accent};">${inner}</a>`;
            }
          }
          break;
        }
        case 'linkReference': {
          const def = definitions.get(rawNode.identifier.toLowerCase());
          const inner = renderPhrasingWechat(rawNode.children);
          if (!def) {
            out += inner;
            break;
          }
          const url = normalizeUrl(def.url);
          const plainLabel = extractPlainPhrasing(rawNode.children).trim() || safeHost(url);
          if (isWechatNativeUrl(url) || !options.footnoteExternalLinks) {
            out += `<a href="${escapeAttr(url)}" style="color:${palette.accentText};text-decoration:none;border-bottom:1px solid ${palette.accent};">${inner}</a>`;
          } else {
            externalLinkCount += 1;
            const idx = registerWechatFootnote(plainLabel, url);
            out += `<span style="color:${palette.accentText};border-bottom:1px solid ${palette.accent};">${inner}</span><sup style="color:${palette.accentText};font-size:11px;font-weight:600;margin-left:2px;">[${idx}]</sup>`;
          }
          break;
        }
        case 'image': {
          const img = rawNode as Image;
          const { asset, indexLabel } = registerImageAsset(img.url, img.alt ?? '');
          const src = resolveAssetRenderSrc(asset);
          out += src
            ? renderWechatImageFigure(asset, src, palette, img.alt ?? '')
            : renderWechatAssetPlaceholder(asset, palette, indexLabel);
          break;
        }
        case 'textDirective': {
          const directive = rawNode as TextDirective;
          if (directive.name === 'term') {
            const label = extractPlainPhrasing(directive.children).trim();
            const id = directive.attributes?.id ?? label.toLowerCase().replace(/\s+/g, '-');
            const record = context.glossary[id];
            if (record && options.expandGlossaryTerms) {
              const defText = record.definition.zh || record.definition.en;
              const idx = registerWechatFootnote(record.term.zh || label, record.source ?? '', defText);
              out += `<span style="border-bottom:1px dotted ${palette.accent};">${escapeHtml(label)}</span><sup style="color:${palette.accentText};font-size:11px;margin-left:2px;">[${idx}]</sup>`;
            } else {
              out += escapeHtml(label);
            }
          } else {
            // Restore unknown text directives verbatim (e.g. localhost:8080)
            out += `:${escapeHtml(directive.name)}${renderPhrasingWechat(directive.children)}`;
          }
          break;
        }
        default:
          break;
      }
    }
    return out;
  }

  function renderPhrasingZhihu(nodes: PhrasingContent[], plainTableCell = false): string {
    let out = '';
    for (const rawNode of nodes as ExtendedPhrasing[]) {
      switch (rawNode.type) {
        case 'text':
          out += escapeHtml(rawNode.value);
          break;
        case 'break':
          out += '<br>';
          break;
        case 'strong':
          out += plainTableCell
            ? renderPhrasingZhihu((rawNode as Strong).children, true)
            : `<b>${renderPhrasingZhihu((rawNode as Strong).children)}</b>`;
          break;
        case 'emphasis':
          out += plainTableCell
            ? renderPhrasingZhihu((rawNode as Emphasis).children, true)
            : `<i>${renderPhrasingZhihu((rawNode as Emphasis).children)}</i>`;
          break;
        case 'delete':
          out += renderPhrasingZhihu((rawNode as Delete).children, plainTableCell);
          break;
        case 'inlineCode':
          out += plainTableCell
            ? escapeHtml((rawNode as InlineCode).value)
            : `<code>${escapeHtml((rawNode as InlineCode).value)}</code>`;
          break;
        case 'html':
          out += plainTableCell ? (/^<br\s*\/?>$/i.test(rawNode.value.trim()) ? '<br>' : '') : renderZhihuInlineHtmlTag(rawNode.value);
          break;
        case 'inlineMath': {
          const { tex, isDoubleDollar } = extractRawMathTex(rawNode, markdownBody);
          if (plainTableCell) {
            out += escapeHtml(latexToReadableText(tex));
          } else {
            out += `<img eeimg="${isDoubleDollar ? '2' : '1'}" src="//www.zhihu.com/equation?tex=${encodeURIComponent(tex)}" alt="${escapeAttr(tex)}" />`;
          }
          break;
        }
        case 'link': {
          const link = rawNode as Link;
          const url = normalizeUrl(link.url);
          const inner = renderPhrasingZhihu(link.children, plainTableCell);
          const plainLabel = extractPlainPhrasing(link.children).trim() || safeHost(url);
          if (plainTableCell) {
            out += inner;
          } else if (options.zhihuExternalLinksAsReferences) {
            const idx = registerZhihuReference(plainLabel, url);
            out += `${inner}<sup data-text="${escapeAttr(plainLabel)}" data-url="${escapeAttr(url)}" data-draft-node="inline" data-draft-type="reference" data-numero="${idx}">[${idx}]</sup>`;
          } else {
            out += `<a href="${escapeAttr(url)}" data-draft-title="${escapeAttr(plainLabel)}">${inner}</a>`;
          }
          break;
        }
        case 'linkReference': {
          const def = definitions.get(rawNode.identifier.toLowerCase());
          const inner = renderPhrasingZhihu(rawNode.children, plainTableCell);
          if (!def || plainTableCell) {
            out += inner;
          } else {
            const url = normalizeUrl(def.url);
            const plainLabel = extractPlainPhrasing(rawNode.children).trim() || safeHost(url);
            out += `<a href="${escapeAttr(url)}" data-draft-title="${escapeAttr(plainLabel)}">${inner}</a>`;
          }
          break;
        }
        case 'image': {
          const img = rawNode as Image;
          const matched = assets.find((a) => a.source === img.url && a.caption === (img.alt ?? ''));
          if (matched) {
            const src = resolveAssetRenderSrc(matched);
            out += src ? renderZhihuImageTag(matched, src, img.alt ?? '') : `[图片：${escapeHtml(matched.filename)}]`;
          }
          break;
        }
        case 'textDirective': {
          const directive = rawNode as TextDirective;
          if (directive.name === 'term') {
            const label = extractPlainPhrasing(directive.children).trim();
            const id = directive.attributes?.id ?? label.toLowerCase().replace(/\s+/g, '-');
            const record = context.glossary[id];
            if (record && options.expandGlossaryTerms && !plainTableCell) {
              const defText = `${record.term.zh || label}：${record.definition.zh || record.definition.en}`;
              const idx = registerZhihuReference(defText, record.source ?? '');
              out += `${escapeHtml(label)}<sup data-text="${escapeAttr(defText)}" data-url="${escapeAttr(record.source ?? '')}" data-draft-node="inline" data-draft-type="reference" data-numero="${idx}">[${idx}]</sup>`;
            } else {
              out += escapeHtml(label);
            }
          } else {
            out += `:${escapeHtml(directive.name)}${renderPhrasingZhihu(directive.children, plainTableCell)}`;
          }
          break;
        }
        default:
          break;
      }
    }
    return out;
  }

  function renderPhrasingMarkdown(nodes: PhrasingContent[]): string {
    let out = '';
    for (const rawNode of nodes as ExtendedPhrasing[]) {
      switch (rawNode.type) {
        case 'text':
          out += rawNode.value;
          break;
        case 'break':
          out += '  \n';
          break;
        case 'strong':
          out += `**${renderPhrasingMarkdown((rawNode as Strong).children)}**`;
          break;
        case 'emphasis':
          out += `*${renderPhrasingMarkdown((rawNode as Emphasis).children)}*`;
          break;
        case 'delete':
          out += `~~${renderPhrasingMarkdown((rawNode as Delete).children)}~~`;
          break;
        case 'inlineCode':
          out += `\`${(rawNode as InlineCode).value}\``;
          break;
        case 'html':
          out += renderMarkdownInlineHtmlTag((rawNode as Html).value);
          break;
        case 'inlineMath': {
          const { tex, isDoubleDollar } = extractRawMathTex(rawNode, markdownBody);
          out += isDoubleDollar ? `$$${tex}$$` : `$${tex}$`;
          break;
        }
        case 'link': {
          const link = rawNode as Link;
          out += `[${renderPhrasingMarkdown(link.children)}](${normalizeUrl(link.url)})`;
          break;
        }
        case 'linkReference': {
          const def = definitions.get(rawNode.identifier.toLowerCase());
          const inner = renderPhrasingMarkdown(rawNode.children);
          out += def ? `[${inner}](${normalizeUrl(def.url)})` : inner;
          break;
        }
        case 'image': {
          const img = rawNode as Image;
          const matched = assets.find((a) => a.source === img.url && a.caption === (img.alt ?? ''));
          const target = matched ? `./${matched.filename}` : img.url;
          out += `![${img.alt ?? ''}](${target})`;
          break;
        }
        case 'textDirective': {
          const directive = rawNode as TextDirective;
          if (directive.name === 'term') {
            const label = extractPlainPhrasing(directive.children).trim();
            out += label;
          } else {
            out += `:${directive.name}${renderPhrasingMarkdown(directive.children)}`;
          }
          break;
        }
        default:
          break;
      }
    }
    return out;
  }

  const wechatBlocks: string[] = [];
  const zhihuBlocks: string[] = [];
  const zhihuMdBlocks: string[] = [];

  // Optional cover banner at top
  if (options.includeCover && context.cover) {
    const coverAsset = assets[0];
    if (coverAsset) {
      const src = resolveAssetRenderSrc(coverAsset);
      wechatBlocks.push(
        src
          ? renderWechatImageFigure(coverAsset, src, palette, '')
          : renderWechatAssetPlaceholder(coverAsset, palette, '封面图'),
      );
      zhihuBlocks.push(
        src
          ? renderZhihuImageTag(coverAsset, src, '')
          : `<p>[封面图：${escapeHtml(coverAsset.filename)}]</p>`,
      );
      zhihuMdBlocks.push(`![${context.title.zh || context.title.en}](./${coverAsset.filename})`);
    }
  }

  async function renderBlocks(
    nodes: RootContent[],
    targets: { wechat: string[]; zhihu: string[]; md: string[] },
  ): Promise<void> {
    for (const rawNode of nodes as ExtendedContent[]) {
      switch (rawNode.type) {
        case 'definition':
          break;

        case 'heading': {
          const heading = rawNode as Heading;
          const depth = Math.min(heading.depth + headingShift, 4);
          const wechatInner = renderPhrasingWechat(heading.children);
          const zhihuInner = renderPhrasingZhihu(heading.children);
          const mdInner = renderPhrasingMarkdown(heading.children);

          if (depth <= 2) {
            targets.wechat.push(
              `<h2 style="margin:34px 0 16px;padding:2px 0 8px 12px;border-left:4px solid ${palette.accent};border-bottom:1px solid ${palette.border};font-size:${options.fontSize + 6}px;font-weight:700;line-height:1.38;color:${palette.heading};letter-spacing:0.01em;">${wechatInner}</h2>`,
            );
            targets.zhihu.push(`<h2>${zhihuInner}</h2>`);
            targets.md.push(`## ${mdInner}`);
          } else if (depth === 3) {
            targets.wechat.push(
              `<h3 style="margin:26px 0 12px;padding-left:10px;border-left:3px solid ${palette.accent};font-size:${options.fontSize + 3}px;font-weight:700;line-height:1.42;color:${palette.heading};">${wechatInner}</h3>`,
            );
            targets.zhihu.push(`<h3>${zhihuInner}</h3>`);
            targets.md.push(`### ${mdInner}`);
          } else {
            targets.wechat.push(
              `<h4 style="margin:20px 0 10px;font-size:${options.fontSize + 1}px;font-weight:600;line-height:1.48;color:${palette.heading};">${wechatInner}</h4>`,
            );
            // Zhihu only indexes h2 & h3 for article TOC; degrade h4+ to bold paragraph cleanly.
            targets.zhihu.push(`<p><b>${zhihuInner}</b></p>`);
            targets.md.push(`### ${mdInner}`);
          }
          break;
        }

        case 'paragraph': {
          const paragraph = rawNode as Paragraph;
          const displayMath = isStandaloneDisplayMathParagraph(paragraph, markdownBody);
          if (displayMath) {
            mathCounter += 1;
            const id = `math:${mathCounter}`;
            const { tex } = extractRawMathTex(displayMath, markdownBody);
            formulas.push({ id, tex, display: true });
            const readable = escapeHtml(latexToReadableText(tex));
            if (options.wechatMathMode === 'image') {
              targets.wechat.push(
                `<section data-studio-math="${id}" data-math-display="1" style="margin:18px 0;padding:12px 14px;text-align:center;overflow-x:auto;background-color:${palette.surface};border-radius:8px;font-family:${FONT_STACK_MONO};font-size:14px;color:${palette.heading};">${readable}</section>`,
              );
            } else {
              targets.wechat.push(
                `<section style="margin:18px 0;padding:12px 14px;text-align:center;overflow-x:auto;background-color:${palette.surface};border-radius:8px;font-family:${FONT_STACK_MONO};font-size:14px;color:${palette.heading};">${readable}</section>`,
              );
            }
            targets.zhihu.push(
              `<p><img eeimg="2" src="//www.zhihu.com/equation?tex=${encodeURIComponent(tex)}" alt="${escapeAttr(tex)}" /></p>`,
            );
            targets.md.push(`$$\n${tex}\n$$`);
            break;
          }
          const galleryImages = isImageOnlyParagraph(paragraph);
          if (galleryImages) {
            const registered = galleryImages.map((img) => ({
              img,
              ...registerImageAsset(img.url, img.alt ?? ''),
            }));

            if (registered.length > 1 && options.wechatGalleryLayout === 'scroll') {
              const items = registered
                .map(({ img, asset, indexLabel }) => {
                  const src = resolveAssetRenderSrc(asset);
                  return src
                    ? renderWechatImageFigure(asset, src, palette, img.alt ?? '', true)
                    : renderWechatAssetPlaceholder(asset, palette, indexLabel);
                })
                .join('');
              targets.wechat.push(
                `<section style="margin:22px 0;">` +
                  `<section style="display:flex;gap:10px;overflow-x:auto;-webkit-overflow-scrolling:touch;padding-bottom:6px;">${items}</section>` +
                  `<section style="text-align:center;font-size:12px;color:${palette.faint};margin-top:4px;">← 左右滑动查看更多图片 →</section>` +
                  `</section>`,
              );
            } else {
              for (const { img, asset, indexLabel } of registered) {
                const src = resolveAssetRenderSrc(asset);
                targets.wechat.push(
                  src
                    ? renderWechatImageFigure(asset, src, palette, img.alt ?? '')
                    : renderWechatAssetPlaceholder(asset, palette, indexLabel),
                );
              }
            }

            for (const { img, asset, indexLabel } of registered) {
              const src = resolveAssetRenderSrc(asset);
              targets.zhihu.push(
                src
                  ? renderZhihuImageTag(asset, src, img.alt ?? '')
                  : `<p>[${escapeHtml(indexLabel)} · ${escapeHtml(asset.filename)}${img.alt ? ` — ${escapeHtml(img.alt)}` : ''}]</p>`,
              );
              targets.md.push(`![${img.alt ?? ''}](./${asset.filename})`);
            }
            break;
          }

          const wechatInner = renderPhrasingWechat(paragraph.children);
          const zhihuInner = renderPhrasingZhihu(paragraph.children);
          const mdInner = renderPhrasingMarkdown(paragraph.children);
          if (!wechatInner.trim() && !zhihuInner.trim()) break;

          const align = options.justifyText ? 'text-align:justify;' : '';
          targets.wechat.push(
            `<p style="margin:0 0 16px;font-size:${options.fontSize}px;line-height:${options.lineHeight};color:${palette.text};${align}letter-spacing:0.015em;word-break:break-word;">${wechatInner}</p>`,
          );
          targets.zhihu.push(`<p>${zhihuInner}</p>`);
          targets.md.push(mdInner);
          break;
        }

        case 'blockquote': {
          const quote = rawNode as Blockquote;
          const pull = isPullQuote(quote);
          const subWechat: string[] = [];
          const subZhihuLines: string[] = [];
          const subMd: string[] = [];

          for (const child of quote.children) {
            if (child.type === 'paragraph') {
              const w = renderPhrasingWechat(child.children);
              const z = renderPhrasingZhihu(child.children);
              const m = renderPhrasingMarkdown(child.children);
              subWechat.push(
                `<p style="margin:0 0 8px;font-size:${pull ? options.fontSize + 1 : options.fontSize - 1}px;line-height:${options.lineHeight};color:${pull ? palette.heading : palette.muted};">${w}</p>`,
              );
              subZhihuLines.push(z);
              subMd.push(`> ${m}`);
            } else {
              const nested = { wechat: [] as string[], zhihu: [] as string[], md: [] as string[] };
              await renderBlocks([child], nested);
              subWechat.push(...nested.wechat);
              subZhihuLines.push(...nested.zhihu.map((line) => stripHtmlTags(line)));
              subMd.push(...nested.md.map((line) => `> ${line}`));
            }
          }

          if (pull) {
            targets.wechat.push(
              `<section style="margin:24px 12px;padding:14px 18px;border-top:1px solid ${palette.border};border-bottom:1px solid ${palette.border};text-align:center;font-weight:500;">${subWechat.join('')}</section>`,
            );
          } else {
            targets.wechat.push(
              `<blockquote style="margin:18px 0;padding:12px 16px;border-left:3px solid ${palette.quoteBorder};background-color:${palette.quoteBg};border-radius:0 8px 8px 0;color:${palette.muted};">${subWechat.join('')}</blockquote>`,
            );
          }
          // Zhihu spec: multi-paragraph blockquote separated by `<br>` inside a single <blockquote>.
          targets.zhihu.push(`<blockquote>${subZhihuLines.filter(Boolean).join('<br>')}</blockquote>`);
          targets.md.push(subMd.join('\n>\n'));
          break;
        }

        case 'list': {
          const list = rawNode as List;
          const tag = list.ordered ? 'ol' : 'ul';
          const listStyleType = list.ordered ? 'decimal' : 'disc';
          const wechatItems: string[] = [];
          const zhihuItems: string[] = [];
          const mdItems: string[] = [];

          for (let i = 0; i < list.children.length; i++) {
            const item = list.children[i] as ListItem;
            const wechatParts: string[] = [];
            const zhihuParts: string[] = [];
            const mdParts: string[] = [];

            for (const child of item.children) {
              if (child.type === 'paragraph') {
                wechatParts.push(renderPhrasingWechat(child.children));
                zhihuParts.push(renderPhrasingZhihu(child.children));
                mdParts.push(renderPhrasingMarkdown(child.children));
              } else {
                const nested = { wechat: [] as string[], zhihu: [] as string[], md: [] as string[] };
                await renderBlocks([child], nested);
                wechatParts.push(nested.wechat.join(''));
                zhihuParts.push(nested.zhihu.join(''));
                mdParts.push(nested.md.map((line) => `   ${line}`).join('\n'));
              }
            }

            // WeChat critical fix: wrap <li> contents in <section>, NEVER <p>, to avoid UEditor double-spacing bugs.
            wechatItems.push(
              `<li style="margin:6px 0;color:${palette.text};"><section style="margin:0;padding:0;font-size:${options.fontSize}px;line-height:${options.lineHeight};color:${palette.text};">${wechatParts.join('<br/>')}</section></li>`,
            );
            zhihuItems.push(`<li>${zhihuParts.join('<br>')}</li>`);
            const prefix = list.ordered ? `${(list.start ?? 1) + i}. ` : '- ';
            mdItems.push(`${prefix}${mdParts.join('\n   ')}`);
          }

          targets.wechat.push(
            `<${tag} style="margin:0 0 16px;padding-left:22px;list-style-type:${listStyleType};color:${palette.text};">${wechatItems.join('')}</${tag}>`,
          );
          targets.zhihu.push(`<${tag}>${zhihuItems.join('')}</${tag}>`);
          targets.md.push(mdItems.join('\n'));
          break;
        }

        case 'code': {
          const code = rawNode as Code;
          const lang = (code.lang ?? '').trim().toLowerCase();

          if (lang === 'mermaid') {
            mermaidCounter += 1;
            assetCounter += 1;
            const id = `mermaid:${mermaidCounter}`;
            const asset: StudioAsset = {
              id,
              kind: 'mermaid',
              filename: `${padAssetIndex(assetCounter)}-mermaid-${mermaidCounter}.png`,
              label: `Mermaid 图表 ${mermaidCounter}`,
              caption: '',
              source: `mermaid-${mermaidCounter}`,
              mermaidCode: code.value,
            };
            assets.push(asset);
            targets.wechat.push(renderWechatAssetPlaceholder(asset, palette, `图表 ${assetCounter}`));
            targets.zhihu.push(
              options.imageStrategy === 'placeholder'
                ? `<p>[图表 ${assetCounter} · ${escapeHtml(asset.filename)}]</p>`
                : renderZhihuImageTag(asset, '', ''),
            );
            targets.md.push(`![Mermaid 图表 ${mermaidCounter}](./${asset.filename})`);
            break;
          }

          if (lang === 'html' && /\bembed\b/i.test(code.meta ?? '')) {
            downgradedEmbeds += 1;
            targets.wechat.push(
              `<section style="margin:18px 0;padding:12px 14px;border:1px dashed ${palette.border};border-radius:8px;background-color:${palette.surface};font-size:13px;color:${palette.muted};">此处原博客包含交互式 HTML 演示，可前往原文查看：${escapeHtml(context.canonicalUrl)}</section>`,
            );
            targets.zhihu.push(
              `<blockquote>此处原博客包含交互式演示，可前往原文体验：<a href="${escapeAttr(context.canonicalUrl)}">${escapeHtml(context.canonicalUrl)}</a></blockquote>`,
            );
            targets.md.push(`> 此处原博客包含交互式演示，可前往原文体验：[${context.canonicalUrl}](${context.canonicalUrl})`);
            break;
          }

          targets.wechat.push(await highlightCodeForWechat(code.value, code.lang, palette, options));
          const zhihuLang = normalizeZhihuLanguage(code.lang);
          // Zhihu spec: `<pre lang="id">code</pre>` without inner `<code>`.
          targets.zhihu.push(`<pre lang="${escapeAttr(zhihuLang)}">${escapeHtml(code.value)}</pre>`);
          targets.md.push(`\`\`\`${zhihuLang}\n${code.value}\n\`\`\``);
          break;
        }

        case 'math': {
          mathCounter += 1;
          const id = `math:${mathCounter}`;
          const { tex } = extractRawMathTex(rawNode, markdownBody);
          formulas.push({ id, tex, display: true });
          const readable = escapeHtml(latexToReadableText(tex));
          if (options.wechatMathMode === 'image') {
            targets.wechat.push(
              `<section data-studio-math="${id}" data-math-display="1" style="margin:18px 0;padding:12px 14px;text-align:center;overflow-x:auto;background-color:${palette.surface};border-radius:8px;font-family:${FONT_STACK_MONO};font-size:14px;color:${palette.heading};">${readable}</section>`,
            );
          } else {
            targets.wechat.push(
              `<section style="margin:18px 0;padding:12px 14px;text-align:center;overflow-x:auto;background-color:${palette.surface};border-radius:8px;font-family:${FONT_STACK_MONO};font-size:14px;color:${palette.heading};">${readable}</section>`,
            );
          }
          targets.zhihu.push(
            `<p><img eeimg="2" src="//www.zhihu.com/equation?tex=${encodeURIComponent(tex)}" alt="${escapeAttr(tex)}" /></p>`,
          );
          targets.md.push(`$$\n${tex}\n$$`);
          break;
        }

        case 'table': {
          const table = rawNode as Table;
          const wechatRows: string[] = [];
          const zhihuRows: string[] = [];
          const mdRows: string[] = [];

          for (let r = 0; r < table.children.length; r++) {
            const row = table.children[r];
            const isHeader = r === 0;
            const bg = isHeader ? palette.tableHeaderBg : r % 2 === 0 ? palette.tableStripeBg : '#ffffff';
            const wechatCells = row.children.map((cell: TableCell, cIdx) => {
              const align = table.align?.[cIdx] ?? 'left';
              const tag = isHeader ? 'th' : 'td';
              return `<${tag} style="border:1px solid ${palette.border};padding:8px 12px;text-align:${align};font-size:14px;line-height:1.55;font-weight:${isHeader ? 600 : 400};color:${isHeader ? palette.heading : palette.text};background-color:${bg};">${renderPhrasingWechat(cell.children)}</${tag}>`;
            });
            wechatRows.push(`<tr>${wechatCells.join('')}</tr>`);

            // Zhihu spec: <tbody> only (no <thead>), plain text + <br> inside cells.
            const zhihuCells = row.children.map((cell: TableCell) => {
              const tag = isHeader ? 'th' : 'td';
              return `<${tag}>${renderPhrasingZhihu(cell.children, true)}</${tag}>`;
            });
            zhihuRows.push(`<tr>${zhihuCells.join('')}</tr>`);

            const mdCells = row.children.map((cell: TableCell) =>
              renderPhrasingMarkdown(cell.children).replace(/\|/g, '\\|').replace(/\n/g, ' '),
            );
            mdRows.push(`| ${mdCells.join(' | ')} |`);
            if (isHeader) {
              mdRows.push(`| ${row.children.map(() => '---').join(' | ')} |`);
            }
          }

          targets.wechat.push(
            `<section style="margin:20px 0;overflow-x:auto;-webkit-overflow-scrolling:touch;">` +
              `<table style="width:100%;border-collapse:collapse;border-spacing:0;font-size:14px;"><tbody>${wechatRows.join('')}</tbody></table>` +
              `</section>`,
          );
          targets.zhihu.push(
            `<table data-draft-node="block" data-draft-type="table" data-size="normal" data-row-style="normal"><tbody>${zhihuRows.join('')}</tbody></table>`,
          );
          targets.md.push(mdRows.join('\n'));
          break;
        }

        case 'thematicBreak': {
          targets.wechat.push(
            `<section style="margin:28px auto;text-align:center;color:${palette.faint};letter-spacing:0.6em;font-size:14px;">· · ·</section>`,
          );
          targets.zhihu.push('<hr />');
          targets.md.push('---');
          break;
        }

        case 'html': {
          const htmlNode = rawNode as Html;
          const figInfo = parseFigureBlock(htmlNode.value);
          if (figInfo) {
            figureCounter += 1;
            assetCounter += 1;
            const figId = figInfo.id || `figure-${figureCounter}`;
            const asset: StudioAsset = {
              id: `fig:${figId}`,
              kind: 'figure',
              filename: `${padAssetIndex(assetCounter)}-${sanitizeFilename(figId)}.png`,
              label: figInfo.ariaLabel || figInfo.caption || `架构图 ${figureCounter}`,
              caption: figInfo.caption,
              source: figId,
              figureHtml: htmlNode.value,
            };
            assets.push(asset);
            targets.wechat.push(renderWechatAssetPlaceholder(asset, palette, `图 ${assetCounter}`));
            targets.zhihu.push(
              options.imageStrategy === 'placeholder'
                ? `<p>[图 ${assetCounter} · ${escapeHtml(asset.filename)}${figInfo.caption ? ` — ${escapeHtml(figInfo.caption)}` : ''}]</p>`
                : renderZhihuImageTag(asset, '', figInfo.caption),
            );
            targets.md.push(`![${figInfo.caption || asset.label}](./${asset.filename})`);
            break;
          }

          if (/<iframe\b/i.test(htmlNode.value)) {
            downgradedEmbeds += 1;
            targets.wechat.push(
              `<section style="margin:18px 0;padding:12px 14px;border:1px dashed ${palette.border};border-radius:8px;background-color:${palette.surface};font-size:13px;color:${palette.muted};">此处原博客包含嵌入式页面，可前往原文查看：${escapeHtml(context.canonicalUrl)}</section>`,
            );
            targets.zhihu.push(
              `<blockquote>此处原博客包含嵌入式内容，可前往原文查看：<a href="${escapeAttr(context.canonicalUrl)}">${escapeHtml(context.canonicalUrl)}</a></blockquote>`,
            );
            targets.md.push(`> 此处原博客包含嵌入式内容，可前往原文查看：[${context.canonicalUrl}](${context.canonicalUrl})`);
          }
          break;
        }

        case 'leafDirective':
        case 'containerDirective': {
          const directive = rawNode as LeafDirective | ContainerDirective;
          const name = directive.name;

          if (name === 'bookmark') {
            const href = normalizeUrl(directive.attributes?.href ?? '');
            if (!href) break;
            const preview = context.linkPreviews[href];
            const host = safeHost(href);
            const title = preview?.title || host;
            const desc = preview?.description || '';
            externalLinkCount += 1;
            const footIdx = options.footnoteExternalLinks ? registerWechatFootnote(title, href) : null;
            targets.wechat.push(
              `<section style="margin:18px 0;padding:12px 16px;border:1px solid ${palette.border};border-radius:8px;background-color:${palette.surface};">` +
                `<section style="font-size:14px;font-weight:600;color:${palette.heading};line-height:1.45;">${escapeHtml(title)}${footIdx ? `<sup style="color:${palette.accentText};font-size:11px;margin-left:3px;">[${footIdx}]</sup>` : ''}</section>` +
                (desc ? `<section style="margin-top:4px;font-size:13px;color:${palette.muted};line-height:1.55;">${escapeHtml(desc)}</section>` : '') +
                `<section style="margin-top:6px;font-size:12px;color:${palette.faint};word-break:break-all;">${escapeHtml(href)}</section>` +
                `</section>`,
            );
            // Zhihu spec: block-level link-card (must NOT be wrapped in <p>).
            targets.zhihu.push(
              `<a href="${escapeAttr(href)}" data-draft-node="block" data-draft-type="link-card" data-draft-title="${escapeAttr(title)}" data-draft-cover="">${escapeHtml(title)}</a>`,
            );
            targets.md.push(`[${title}](${href})`);
            break;
          }

          if (name === 'embed') {
            const src = directive.attributes?.src ?? '';
            const xMatch = X_STATUS_RE.exec(src);
            if (xMatch) {
              const xPost = context.xPosts[xMatch[1]];
              if (xPost) {
                targets.wechat.push(
                  renderWechatXPostCard(xPost, palette, registerPublicImageAsset, resolveAssetRenderSrc),
                );
                targets.zhihu.push(
                  renderZhihuXPostQuote(
                    xPost,
                    registerPublicImageAsset,
                    resolveAssetRenderSrc,
                    options.imageStrategy,
                  ),
                );
                const xText = xPost.text.map((t) => t.text).join('');
                targets.md.push(`> **${xPost.author.name} (@${xPost.author.handle})**\n>\n> ${xText.replace(/\n/g, '\n> ')}\n>\n> ${xPost.url}`);
                break;
              }
            }

            // Local HTML interactive demo (`./demo.html`): capture final scene screenshot
            const isLocalHtml = !/^https?:\/\//i.test(src) && /\.html(?:[?#].*)?$/i.test(src);
            if (isLocalHtml) {
              embedCounter += 1;
              assetCounter += 1;
              const cleanRel = src.replace(/^\.\//, '').split(/[?#]/)[0] ?? 'demo.html';
              const baseName = cleanRel.replace(/\.html$/i, '');
              const captionText =
                directive.attributes?.title ||
                (directive.type === 'containerDirective'
                  ? directive.children
                      .map((child) =>
                        child.type === 'paragraph' ? extractPlainPhrasing(child.children) : '',
                      )
                      .join(' ')
                      .trim()
                  : '') ||
                '';
              const asset: StudioAsset = {
                id: `embed:${embedCounter}`,
                kind: 'embed',
                filename: `${padAssetIndex(assetCounter)}-${sanitizeFilename(baseName)}.png`,
                label: captionText || `${baseName}.html`,
                caption: captionText,
                source: cleanRel,
              };
              assets.push(asset);
              targets.wechat.push(
                renderWechatAssetPlaceholder(asset, palette, `演示 ${assetCounter}`),
              );
              targets.zhihu.push(
                options.imageStrategy === 'placeholder'
                  ? `<p>[演示 ${assetCounter} · ${escapeHtml(asset.filename)}${captionText ? ` — ${escapeHtml(captionText)}` : ''}]</p>`
                  : renderZhihuImageTag(asset, '', captionText),
              );
              targets.md.push(`![${captionText || asset.label}](./${asset.filename})`);
              break;
            }

            downgradedEmbeds += 1;
            const targetUrl = /^https?:\/\//i.test(src) ? src : context.canonicalUrl;
            const title = directive.attributes?.title || safeHost(targetUrl);
            if (options.footnoteExternalLinks) registerWechatFootnote(title, targetUrl);
            targets.wechat.push(
              `<section style="margin:18px 0;padding:12px 14px;border:1px dashed ${palette.border};border-radius:8px;background-color:${palette.surface};font-size:13px;color:${palette.muted};">嵌入式内容（${escapeHtml(title)}）：${escapeHtml(targetUrl)}</section>`,
            );
            targets.zhihu.push(
              `<blockquote>嵌入式内容（${escapeHtml(title)}）：<a href="${escapeAttr(targetUrl)}">${escapeHtml(targetUrl)}</a></blockquote>`,
            );
            targets.md.push(`> 嵌入式内容（${title}）：[${targetUrl}](${targetUrl})`);
            break;
          }

          if (name === 'video') {
            downgradedVideos += 1;
            targets.wechat.push(
              `<section style="margin:18px 0;padding:12px 14px;border:1px dashed ${palette.border};border-radius:8px;background-color:${palette.surface};font-size:13px;color:${palette.muted};">原博客此处包含视频演示，可前往原文观看：${escapeHtml(context.canonicalUrl)}</section>`,
            );
            targets.zhihu.push(
              `<blockquote>原博客此处包含视频演示，可前往原文观看：<a href="${escapeAttr(context.canonicalUrl)}">${escapeHtml(context.canonicalUrl)}</a></blockquote>`,
            );
            targets.md.push(`> 原博客此处包含视频演示，可前往原文观看：[${context.canonicalUrl}](${context.canonicalUrl})`);
            break;
          }

          if (name === 'callout' && directive.type === 'containerDirective') {
            const icon = directive.attributes?.icon ? `${directive.attributes.icon} ` : '';
            const nested = { wechat: [] as string[], zhihu: [] as string[], md: [] as string[] };
            await renderBlocks(directive.children as RootContent[], nested);
            targets.wechat.push(
              `<section style="margin:18px 0;padding:14px 16px;border-left:3.5px solid ${palette.calloutBorder};background-color:${palette.calloutBg};border-radius:0 10px 10px 0;">` +
                (icon ? `<section style="font-size:15px;margin-bottom:6px;">${escapeHtml(icon.trim())}</section>` : '') +
                nested.wechat.join('') +
                `</section>`,
            );
            targets.zhihu.push(`<blockquote>${escapeHtml(icon)}${nested.zhihu.map((h) => stripHtmlTags(h)).join('<br>')}</blockquote>`);
            targets.md.push(nested.md.map((line, i) => `> ${i === 0 ? icon : ''}${line}`).join('\n'));
            break;
          }

          if ((name === 'columns' || name === 'column' || name === 'sticky' || name === 'step' || name === 'stage') && directive.type === 'containerDirective') {
            await renderBlocks(directive.children as RootContent[], targets);
            break;
          }

          break;
        }

        default:
          break;
      }
    }
  }

  await renderBlocks(tree.children, { wechat: wechatBlocks, zhihu: zhihuBlocks, md: zhihuMdBlocks });

  // Append WeChat footnotes section when collected
  if (wechatFootnotes.length > 0) {
    const itemsHtml = wechatFootnotes
      .map((entry) => {
        const desc = entry.note
          ? `${escapeHtml(entry.label)}：${escapeHtml(entry.note)}${entry.url ? ` (${escapeHtml(entry.url)})` : ''}`
          : `${escapeHtml(entry.label)}：${escapeHtml(entry.url)}`;
        return `<section style="margin:4px 0;font-size:12px;line-height:1.65;color:${palette.muted};word-break:break-all;"><span style="color:${palette.accentText};font-weight:600;margin-right:6px;">[${entry.index}]</span>${desc}</section>`;
      })
      .join('');
    wechatBlocks.push(
      `<section style="margin-top:32px;padding-top:16px;border-top:1px solid ${palette.border};">` +
        `<section style="font-size:13px;font-weight:600;color:${palette.heading};margin-bottom:8px;">参考链接与注释</section>` +
        itemsHtml +
        `</section>`,
    );
  }

  // Append closing attribution / notice
  if (options.includeNotice || options.includeCanonicalLink) {
    const noticeLines: string[] = [];
    if (options.includeNotice) {
      if (context.detailsAltered) {
        noticeLines.push('为保护相关人员隐私，文中部分人名、机构与细节已做匿名或改动处理。');
      }
      if (context.aiAssisted) {
        noticeLines.push('本文经 AI 辅助润色，观点与内容由作者本人负责。');
      }
      noticeLines.push(`本文采用 ${site.license.name} 许可协议，转载请注明作者与出处。`);
    }
    if (options.includeCanonicalLink) {
      noticeLines.push(`原文发布于：${context.canonicalUrl}`);
    }

    wechatBlocks.push(
      `<section style="margin-top:28px;padding-top:14px;border-top:1px solid ${palette.border};">` +
        noticeLines
          .map(
            (line) =>
              `<p style="margin:0 0 6px;font-size:12px;line-height:1.65;color:${palette.faint};word-break:break-all;">${escapeHtml(line)}</p>`,
          )
          .join('') +
        `</section>`,
    );

    zhihuBlocks.push('<hr />');
    for (const line of noticeLines) {
      if (line.startsWith('原文发布于：')) {
        zhihuBlocks.push(
          `<p>原文发布于：<a href="${escapeAttr(context.canonicalUrl)}">${escapeHtml(context.canonicalUrl)}</a></p>`,
        );
      } else {
        zhihuBlocks.push(`<p>${escapeHtml(line)}</p>`);
      }
    }

    zhihuMdBlocks.push('---');
    for (const line of noticeLines) {
      if (line.startsWith('原文发布于：')) {
        zhihuMdBlocks.push(`原文发布于：[${context.canonicalUrl}](${context.canonicalUrl})`);
      } else {
        zhihuMdBlocks.push(line);
      }
    }
  }

  const wechatHtml =
    `<section style="font-family:${FONT_STACK_SANS};font-size:${options.fontSize}px;line-height:${options.lineHeight};color:${palette.text};word-break:break-word;box-sizing:border-box;">` +
    wechatBlocks.join('\n') +
    `</section>`;

  const zhihuHtml = zhihuBlocks.join('\n');
  const zhihuMarkdown = zhihuMdBlocks.join('\n\n');
  const wechatPlainText = stripHtmlTags(wechatHtml);
  const zhihuPlainText = stripHtmlTags(zhihuHtml);

  const title = context.title.zh || context.title.en;
  const summary = context.summary.zh || context.summary.en;

  // Build platform-aware preflight diagnostics
  if (title.length > PLATFORM_LIMITS.wechatTitleMax) {
    diagnostics.push({
      level: 'danger',
      code: 'WECHAT_TITLE_TOO_LONG',
      title: '公众号标题超过 64 字上限',
      detail: `当前 ${title.length} 字，粘贴到微信公众号后台会被截断。`,
    });
  }
  if (summary.length > PLATFORM_LIMITS.wechatSummaryMax) {
    diagnostics.push({
      level: 'warning',
      code: 'WECHAT_SUMMARY_TOO_LONG',
      title: '公众号摘要超过 120 字上限',
      detail: `当前 ${summary.length} 字，建议精简后再填入公众号摘要栏。`,
    });
  }
  if (title.length > PLATFORM_LIMITS.zhihuTitleMax) {
    diagnostics.push({
      level: 'danger',
      code: 'ZHIHU_TITLE_TOO_LONG',
      title: '知乎文章标题超过 100 字上限',
      detail: `当前 ${title.length} 字，发布前需要精简。`,
    });
  }
  if (zhihuPlainText.length < PLATFORM_LIMITS.zhihuBodyMin) {
    diagnostics.push({
      level: 'warning',
      code: 'ZHIHU_BODY_TOO_SHORT',
      title: '知乎正文少于 9 个字',
      detail: '知乎专栏要求正文至少 9 个字符。',
    });
  }
  if (figureCounter > 0) {
    diagnostics.push({
      level: 'info',
      code: 'FIGURES_RASTERIZED',
      title: `检测到 ${figureCounter} 张 HTML 架构图`,
      detail: '公众号与知乎不支持博客 CSS Grid 架构图，工作台会自动将其渲染为 2× 高清 PNG 图片。',
    });
  }
  if (mermaidCounter > 0) {
    diagnostics.push({
      level: 'info',
      code: 'MERMAID_RASTERIZED',
      title: `检测到 ${mermaidCounter} 张 Mermaid 图表`,
      detail: '工作台会自动将其渲染为 2× 高清 PNG 图片并纳入素材包。',
    });
  }
  const remoteImages = assets.filter((a) => a.kind === 'remote-image');
  if (remoteImages.length > 0) {
    const hosts = [...new Set(remoteImages.map((a) => a.remoteHost).filter(Boolean))].join(', ');
    diagnostics.push({
      level: 'warning',
      code: 'REMOTE_IMAGES_HOTLINK',
      title: `包含 ${remoteImages.length} 张外链图片`,
      detail: `来源域名：${hosts}。外链可能因防盗链导致公众号/知乎抓图失败，建议通过右侧素材面板逐图复制或压缩内嵌。`,
    });
  }
  const webpOrAvif = assets.filter((a) => a.kind === 'local-image' && a.needsTranscode);
  if (webpOrAvif.length > 0) {
    diagnostics.push({
      level: 'info',
      code: 'WEBP_TRANSCODE',
      title: `${webpOrAvif.length} 张本地图片为 WebP/AVIF`,
      detail: '导出与内嵌时已自动转码为兼容性更好的 JPEG/PNG。',
    });
  }
  if (formulas.length > 0) {
    diagnostics.push({
      level: 'info',
      code: 'MATH_FORMULAS',
      title: `包含 ${formulas.length} 处 LaTeX 公式`,
      detail: '知乎已转为原生 eeimg 公式标签；公众号默认渲染为高清公式图片，避免微信过滤 MathML。',
    });
  }
  if (downgradedEmbeds > 0 || downgradedVideos > 0) {
    diagnostics.push({
      level: 'warning',
      code: 'INTERACTIVE_DOWNGRADED',
      title: `已降级 ${downgradedEmbeds + downgradedVideos} 处交互嵌入或视频`,
      detail: '微信与知乎不支持 iframe 演示和本地视频直传，已自动替换为原文链接引导卡片。',
    });
  }
  if (options.imageStrategy === 'cdn-prefix' && !options.cdnBaseUrl.trim()) {
    diagnostics.push({
      level: 'warning',
      code: 'CDN_PREFIX_EMPTY',
      title: '未填写自定义图床前缀',
      detail: '当前图床前缀为空，图片暂回退为本地预览地址（线上编辑器无法抓取 localhost）。',
    });
  }

  return {
    slug: context.slug,
    title,
    summary,
    canonicalUrl: context.canonicalUrl,
    wechatHtml,
    wechatPlainText,
    zhihuHtml,
    zhihuMarkdown,
    zhihuPlainText,
    assets,
    formulas,
    diagnostics,
    stats: {
      charCount: zhihuPlainText.length,
      wechatTitleLen: title.length,
      wechatSummaryLen: summary.length,
      zhihuTitleLen: title.length,
      externalLinks: externalLinkCount,
      footnotes: wechatFootnotes.length,
    },
  };
}
