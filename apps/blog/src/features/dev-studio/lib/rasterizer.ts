/**
 * Browser-side 2x Retina PNG rasterizer for blog-specific visuals that WeChat
 * and Zhihu editors cannot render natively:
 * - Static HTML `<figure class="fig">` architecture diagrams
 * - Mermaid diagrams
 * - KaTeX math formulas (for WeChat, using embedded woff2 fonts)
 */
import katex from 'katex';
import { fetchInlinedKatexCss } from '../api/client';

export interface RasterResult {
  dataUrl: string;
  /** Logical CSS width in pixels. */
  width: number;
  /** Logical CSS height in pixels. */
  height: number;
  /** Actual PNG pixel width (2x). */
  pixelWidth: number;
  /** Actual PNG pixel height (2x). */
  pixelHeight: number;
  bytes: number;
}

const INLINED_STYLE_PROPS = [
  'position',
  'left',
  'top',
  'right',
  'bottom',
  'inset',
  'width',
  'height',
  'min-width',
  'min-height',
  'max-width',
  'max-height',
  'box-sizing',
  'display',
  'flex',
  'flex-direction',
  'flex-wrap',
  'align-items',
  'justify-content',
  'justify-self',
  'align-self',
  'gap',
  'row-gap',
  'column-gap',
  'grid-template-columns',
  'grid-template-rows',
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'margin-top',
  'margin-right',
  'margin-bottom',
  'margin-left',
  'border-top-width',
  'border-right-width',
  'border-bottom-width',
  'border-left-width',
  'border-top-style',
  'border-right-style',
  'border-bottom-style',
  'border-left-style',
  'border-top-color',
  'border-right-color',
  'border-bottom-color',
  'border-left-color',
  'border-top-left-radius',
  'border-top-right-radius',
  'border-bottom-right-radius',
  'border-bottom-left-radius',
  'background-color',
  'color',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'font-variant-numeric',
  'line-height',
  'letter-spacing',
  'text-align',
  'white-space',
  'word-break',
  'overflow',
  'box-shadow',
  'transform',
  'translate',
  'opacity',
  'z-index',
  'fill',
  'stroke',
  'stroke-width',
  'stroke-dasharray',
  'stroke-linecap',
  'stroke-linejoin',
] as const;

const FIGURE_MARKER_DEFS =
  `<defs>` +
  `<marker id="fig-arrow" markerWidth="4.4" markerHeight="4.4" viewBox="0 0 10 10" refX="8.5" refY="5" orient="auto-start-reverse"><path d="M0.5 0.8 L9.5 5 L0.5 9.2 Z" fill="#394356"/></marker>` +
  `<marker id="fig-arrow-accent" markerWidth="4.4" markerHeight="4.4" viewBox="0 0 10 10" refX="8.5" refY="5" orient="auto-start-reverse"><path d="M0.5 0.8 L9.5 5 L0.5 9.2 Z" fill="#3f7ad4"/></marker>` +
  `<marker id="fig-arrow-muted" markerWidth="4.4" markerHeight="4.4" viewBox="0 0 10 10" refX="8.5" refY="5" orient="auto-start-reverse"><path d="M0.5 0.8 L9.5 5 L0.5 9.2 Z" fill="#98a1b0"/></marker>` +
  `</defs>`;

function estimateDataUrlBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(',');
  if (comma < 0) return dataUrl.length;
  return Math.floor(((dataUrl.length - comma - 1) * 3) / 4);
}

async function svgStringToPng(
  svgMarkup: string,
  width: number,
  height: number,
  scale: number,
  background?: string,
): Promise<RasterResult> {
  const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('SVG rasterization image load failed'));
    img.src = dataUrl;
  });

  const pixelWidth = Math.max(1, Math.round(width * scale));
  const pixelHeight = Math.max(1, Math.round(height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = pixelWidth;
  canvas.height = pixelHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, pixelWidth, pixelHeight);
  }
  ctx.scale(scale, scale);
  ctx.drawImage(img, 0, 0, width, height);

  const pngUrl = canvas.toDataURL('image/png');
  return {
    dataUrl: pngUrl,
    width: Math.round(width),
    height: Math.round(height),
    pixelWidth,
    pixelHeight,
    bytes: estimateDataUrlBytes(pngUrl),
  };
}

function inlineComputedStyles(source: Element, clone: Element): void {
  const computed = window.getComputedStyle(source);
  const styleParts: string[] = [];
  for (const prop of INLINED_STYLE_PROPS) {
    const val = computed.getPropertyValue(prop);
    if (!val || val === 'none' && (prop === 'box-shadow' || prop === 'transform' || prop === 'translate' || prop === 'stroke-dasharray')) {
      continue;
    }
    styleParts.push(`${prop}:${val}`);
  }
  clone.setAttribute('style', styleParts.join(';'));
  clone.removeAttribute('class');

  const sourceChildren = Array.from(source.children);
  const cloneChildren = Array.from(clone.children);
  for (let i = 0; i < sourceChildren.length && i < cloneChildren.length; i++) {
    inlineComputedStyles(sourceChildren[i], cloneChildren[i]);
  }
}

/**
 * Renders a blog `<figure class="fig">` block offscreen using `.studio-figure-stage`,
 * inlines all computed styles + arrow marker `<defs>`, and captures a crisp 2x PNG.
 */
export async function rasterizeBlogFigure(figureHtml: string): Promise<RasterResult> {
  const host = document.createElement('div');
  host.className = 'studio-figure-stage';
  host.style.position = 'fixed';
  host.style.left = '-20000px';
  host.style.top = '0';
  host.style.pointerEvents = 'none';
  host.style.background = '#ffffff';
  host.innerHTML = figureHtml;
  document.body.appendChild(host);

  try {
    if (document.fonts?.ready) {
      await document.fonts.ready;
    }
    const canvasEl = host.querySelector<HTMLElement>('.fig-canvas');
    if (!canvasEl) throw new Error('Figure block missing .fig-canvas');

    const rect = canvasEl.getBoundingClientRect();
    const fw = Math.max(320, Math.ceil(rect.width || 960));
    const fh = Math.max(120, Math.ceil(rect.height || 300));
    const pad = 28;
    const totalW = fw + pad * 2;
    const totalH = fh + pad * 2;

    const clone = canvasEl.cloneNode(true) as HTMLElement;
    inlineComputedStyles(canvasEl, clone);
    clone.style.position = 'relative';
    clone.style.left = '0';
    clone.style.top = '0';
    clone.style.width = `${fw}px`;
    clone.style.height = `${fh}px`;

    // Embed arrow marker <defs> into every child <svg> so standalone SVG draws arrowheads accurately.
    for (const svg of Array.from(clone.querySelectorAll('svg'))) {
      svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      const existingDefs = svg.querySelector('defs');
      if (!existingDefs) {
        svg.insertAdjacentHTML('afterbegin', FIGURE_MARKER_DEFS);
      }
    }

    const xhtml = new XMLSerializer().serializeToString(clone);
    const wrappedSvg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}" viewBox="0 0 ${totalW} ${totalH}">` +
      `<rect width="100%" height="100%" fill="#ffffff"/>` +
      `<foreignObject x="${pad}" y="${pad}" width="${fw}" height="${fh}">` +
      `<div xmlns="http://www.w3.org/1999/xhtml" style="margin:0;padding:0;width:${fw}px;height:${fh}px;">${xhtml}</div>` +
      `</foreignObject>` +
      `</svg>`;

    return await svgStringToPng(wrappedSvg, totalW, totalH, 2, '#ffffff');
  } finally {
    host.remove();
  }
}

let mermaidInitialized = false;

export async function rasterizeMermaid(code: string, uid: string): Promise<RasterResult> {
  const { default: mermaid } = await import('mermaid');
  if (!mermaidInitialized) {
    mermaid.initialize({
      startOnLoad: false,
      theme: 'base',
      themeVariables: {
        background: '#ffffff',
        primaryColor: '#eef4fc',
        primaryTextColor: '#222d42',
        primaryBorderColor: '#3f7ad4',
        lineColor: '#394356',
        secondaryColor: '#f2f5f9',
        tertiaryColor: '#ffffff',
        fontFamily: 'IBM Plex Sans, PingFang SC, sans-serif',
      },
      securityLevel: 'strict',
    });
    mermaidInitialized = true;
  }

  const safeId = `studio-mmd-${uid.replace(/[^a-zA-Z0-9_-]/g, '')}-${Date.now()}`;
  const { svg } = await mermaid.render(safeId, code);

  const parser = new DOMParser();
  const doc = parser.parseFromString(svg, 'image/svg+xml');
  const svgEl = doc.documentElement;
  const viewBox = svgEl.getAttribute('viewBox')?.split(/\s+/).map(Number);
  const rawW = viewBox && viewBox.length === 4 ? viewBox[2] : Number.parseFloat(svgEl.getAttribute('width') ?? '720');
  const rawH = viewBox && viewBox.length === 4 ? viewBox[3] : Number.parseFloat(svgEl.getAttribute('height') ?? '360');
  const pad = 24;
  const width = Math.max(240, Math.ceil(rawW)) + pad * 2;
  const height = Math.max(120, Math.ceil(rawH)) + pad * 2;

  svgEl.setAttribute('width', String(Math.ceil(rawW)));
  svgEl.setAttribute('height', String(Math.ceil(rawH)));
  const serialized = new XMLSerializer().serializeToString(svgEl);

  const framed =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<rect width="100%" height="100%" fill="#ffffff"/>` +
    `<g transform="translate(${pad},${pad})">${serialized}</g>` +
    `</svg>`;

  return svgStringToPng(framed, width, height, 2, '#ffffff');
}

/**
 * Renders a LaTeX formula with KaTeX + inlined base64 woff2 fonts into a 2x PNG
 * so WeChat Official Account articles show authentic math typography without MathML loss.
 */
export async function rasterizeKatexFormula(
  tex: string,
  display: boolean,
  color = '#131d32',
): Promise<RasterResult> {
  const katexCss = await fetchInlinedKatexCss();
  const renderedHtml = katex.renderToString(tex, {
    displayMode: display,
    throwOnError: false,
    strict: false,
    output: 'html',
  });

  // Measure offscreen using the same inlined KaTeX stylesheet
  const host = document.createElement('div');
  host.style.position = 'fixed';
  host.style.left = '-20000px';
  host.style.top = '0';
  host.style.display = 'inline-block';
  host.style.padding = display ? '10px 16px' : '2px 4px';
  host.style.fontSize = display ? '18px' : '16px';
  host.style.lineHeight = '1.2';
  host.style.color = color;
  host.style.whiteSpace = 'nowrap';
  host.innerHTML = `<style>${katexCss}</style><div class="katex-box">${renderedHtml}</div>`;
  document.body.appendChild(host);

  try {
    if (document.fonts?.ready) {
      await document.fonts.ready;
    }
    const rect = host.getBoundingClientRect();
    const width = Math.max(16, Math.ceil(rect.width) + 4);
    const height = Math.max(18, Math.ceil(rect.height) + 4);

    const box = host.querySelector('.katex-box') as HTMLElement;
    const xhtml = new XMLSerializer().serializeToString(box);
    const wrappedSvg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
      `<foreignObject x="0" y="0" width="${width}" height="${height}">` +
      `<div xmlns="http://www.w3.org/1999/xhtml" style="margin:0;padding:${display ? '10px 16px' : '2px 4px'};font-size:${display ? '18px' : '16px'};line-height:1.2;color:${color};display:inline-block;white-space:nowrap;">` +
      `<style>${katexCss}</style>${xhtml}</div>` +
      `</foreignObject>` +
      `</svg>`;

    return await svgStringToPng(wrappedSvg, width, height, 2);
  } finally {
    host.remove();
  }
}
