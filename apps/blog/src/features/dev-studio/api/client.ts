import type { CompiledExport, ExportOptions, StudioAsset, StudioPostSummary } from '@entities/publish-export';

export interface OptimizedImagePayload {
  dataUrl: string;
  width: number;
  height: number;
  bytes: number;
  mime: string;
}

export async function fetchStudioPosts(): Promise<StudioPostSummary[]> {
  const res = await fetch('/__studio/api/posts');
  if (!res.ok) throw new Error(`Failed to load posts (${res.status})`);
  const data = (await res.json()) as { posts: StudioPostSummary[] };
  return data.posts;
}

export async function compileStudioPost(
  slug: string,
  options: Partial<ExportOptions>,
): Promise<CompiledExport> {
  const res = await fetch('/__studio/api/compile', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ slug, options }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
    throw new Error((err as { error?: string }).error ?? `Compile failed (${res.status})`);
  }
  return (await res.json()) as CompiledExport;
}

export async function fetchOptimizedAssetBase64(
  asset: StudioAsset,
  params: { maxWidth: number; quality: number; format?: 'auto' | 'png' | 'jpeg' },
): Promise<OptimizedImagePayload> {
  const query = new URLSearchParams({
    encoding: 'base64',
    maxWidth: String(params.maxWidth),
    quality: String(params.quality),
    format: params.format ?? 'auto',
  });
  const baseUrl =
    asset.kind === 'remote-image'
      ? `/__studio/api/remote-image?url=${encodeURIComponent(asset.source)}&${query.toString()}`
      : `${asset.previewUrl}?${query.toString()}`;

  const res = await fetch(baseUrl);
  if (!res.ok) throw new Error(`Failed to optimize ${asset.filename} (${res.status})`);
  return (await res.json()) as OptimizedImagePayload;
}

export async function renderEmbedScreenshot(
  slug: string,
  src: string,
  maxWidth: number,
): Promise<OptimizedImagePayload> {
  const res = await fetch('/__studio/api/render-embed', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ slug, src, maxWidth }),
  });
  if (!res.ok) throw new Error(`Failed to capture embed ${src} (${res.status})`);
  return (await res.json()) as OptimizedImagePayload;
}

let katexCssPromise: Promise<string> | null = null;

export function fetchInlinedKatexCss(): Promise<string> {
  if (!katexCssPromise) {
    katexCssPromise = fetch('/__studio/api/katex-inline.css').then((res) =>
      res.ok ? res.text() : '',
    );
  }
  return katexCssPromise;
}

export async function downloadExportZip(
  slug: string,
  payload: {
    wechatHtml: string;
    zhihuHtml: string;
    zhihuMarkdown: string;
    assets: StudioAsset[];
    renderedDataUrls: Record<string, string>;
    maxWidth: number;
    quality: number;
  },
): Promise<Blob> {
  const res = await fetch(`/__studio/api/export-zip/${encodeURIComponent(slug)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`ZIP export failed (${res.status})`);
  return res.blob();
}
