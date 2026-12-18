import {
  WECHAT_THEMES,
  type CompiledExport,
  type ExportOptions,
  type StudioAsset,
} from '@entities/publish-export';
import type { RasterResult } from './rasterizer';

export interface HydratedAssetData {
  dataUrl: string;
  width?: number;
  height?: number;
  bytes: number;
}

export interface HydratedExportResult {
  wechatHtml: string;
  zhihuHtml: string;
  wechatBytes: number;
  zhihuBytes: number;
}

function buildCdnUrl(cdnBaseUrl: string, slug: string, filename: string): string {
  const trimmed = cdnBaseUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (trimmed.includes('{slug}') || trimmed.includes('{file}')) {
    return trimmed.replaceAll('{slug}', slug).replaceAll('{file}', filename);
  }
  return `${trimmed}/${slug}/${filename}`;
}

/**
 * Hydrates compiled WeChat & Zhihu HTML with browser-rasterized diagram PNGs,
 * KaTeX formula PNGs, and server-optimized base64 / CDN image URLs, then strips
 * internal `data-studio-*` markers so the clipboard receives clean paste-ready HTML.
 */
export function hydrateExportHtml(
  compiled: CompiledExport,
  options: ExportOptions,
  hydratedAssets: Record<string, HydratedAssetData>,
  hydratedMath: Record<string, RasterResult>,
): HydratedExportResult {
  const palette = WECHAT_THEMES[options.wechatTheme] ?? WECHAT_THEMES['navy-ink'];
  const assetById = new Map<string, StudioAsset>(compiled.assets.map((a) => [a.id, a]));

  const wechatDoc = new DOMParser().parseFromString(`<div id="root">${compiled.wechatHtml}</div>`, 'text/html');
  const wechatRoot = wechatDoc.getElementById('root')!;

  // 1. Hydrate WeChat image & figure/mermaid slots
  for (const el of Array.from(wechatRoot.querySelectorAll<HTMLElement>('[data-studio-asset]'))) {
    const id = el.getAttribute('data-studio-asset') ?? '';
    const asset = assetById.get(id);
    if (!asset) continue;

    if (options.imageStrategy === 'placeholder') {
      el.removeAttribute('data-studio-asset');
      continue;
    }

    let resolvedSrc: string | null = null;
    if (options.imageStrategy === 'cdn-prefix' && options.cdnBaseUrl.trim()) {
      resolvedSrc = buildCdnUrl(options.cdnBaseUrl, compiled.slug, asset.filename);
    } else if (hydratedAssets[id]?.dataUrl) {
      resolvedSrc = hydratedAssets[id].dataUrl;
    } else if (asset.kind === 'remote-image') {
      resolvedSrc = asset.previewUrl ?? asset.source;
    }

    if (resolvedSrc) {
      if (el.tagName === 'IMG') {
        el.setAttribute('src', resolvedSrc);
      } else {
        const existingImg = el.querySelector('img');
        if (existingImg) {
          existingImg.setAttribute('src', resolvedSrc);
        } else {
          // Replace placeholder box inside <section> with real <img> while preserving caption
          const captionHtml = asset.caption
            ? `<section style="margin-top:8px;text-align:center;font-size:13px;line-height:1.5;color:${palette.faint};">${escapeHtmlBasic(asset.caption)}</section>`
            : '';
          el.innerHTML =
            `<img src="${resolvedSrc}" alt="${escapeAttrBasic(asset.caption || asset.label)}" style="display:block;max-width:100%;height:auto;margin:0 auto;border-radius:8px;border:1px solid ${palette.border};" />` +
            captionHtml;
        }
      }
    }
    el.removeAttribute('data-studio-asset');
  }

  // 2. Hydrate WeChat KaTeX math slots with 2x PNG images
  if (options.wechatMathMode === 'image') {
    for (const el of Array.from(wechatRoot.querySelectorAll<HTMLElement>('[data-studio-math]'))) {
      const id = el.getAttribute('data-studio-math') ?? '';
      const isDisplay = el.getAttribute('data-math-display') === '1';
      const raster = hydratedMath[id];
      if (raster) {
        if (isDisplay) {
          el.innerHTML = `<img src="${raster.dataUrl}" alt="formula" style="display:block;max-width:100%;width:${raster.width}px;height:auto;margin:0 auto;" />`;
        } else {
          el.innerHTML = `<img src="${raster.dataUrl}" alt="formula" style="display:inline-block;vertical-align:middle;width:${raster.width}px;height:${raster.height}px;max-width:100%;" />`;
        }
      }
      el.removeAttribute('data-studio-math');
      el.removeAttribute('data-math-display');
    }
  }

  // 3. Hydrate Zhihu image & figure/mermaid slots
  const zhihuDoc = new DOMParser().parseFromString(`<div id="root">${compiled.zhihuHtml}</div>`, 'text/html');
  const zhihuRoot = zhihuDoc.getElementById('root')!;

  for (const img of Array.from(zhihuRoot.querySelectorAll<HTMLImageElement>('img[data-studio-asset]'))) {
    const id = img.getAttribute('data-studio-asset') ?? '';
    const asset = assetById.get(id);
    if (!asset) continue;

    if (options.imageStrategy === 'cdn-prefix' && options.cdnBaseUrl.trim()) {
      img.setAttribute('src', buildCdnUrl(options.cdnBaseUrl, compiled.slug, asset.filename));
    } else if (hydratedAssets[id]?.dataUrl) {
      img.setAttribute('src', hydratedAssets[id].dataUrl);
      if (hydratedAssets[id].width) img.setAttribute('data-rawwidth', String(hydratedAssets[id].width));
      if (hydratedAssets[id].height) img.setAttribute('data-rawheight', String(hydratedAssets[id].height));
    } else if (asset.kind === 'remote-image') {
      img.setAttribute('src', asset.previewUrl ?? asset.source);
    }
    img.removeAttribute('data-studio-asset');
  }

  const wechatHtml = wechatRoot.innerHTML;
  const zhihuHtml = zhihuRoot.innerHTML;

  return {
    wechatHtml,
    zhihuHtml,
    wechatBytes: new Blob([wechatHtml]).size,
    zhihuBytes: new Blob([zhihuHtml]).size,
  };
}

function escapeHtmlBasic(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeAttrBasic(str: string): string {
  return escapeHtmlBasic(str).replace(/"/g, '&quot;');
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
