/**
 * Local-only Publish Studio (WeChat Official Account + Zhihu one-click export).
 *
 * Strictly dev-only:
 * - `astro:config:setup` returns immediately unless `command === 'dev'`.
 * - `astro:server:setup` runs only under `astro dev` (`make dev`).
 * - Production builds (`astro build`) emit zero studio routes, HTML, JS, CSS, or APIs.
 */
import { execFile } from 'node:child_process';
import type { AstroIntegration } from 'astro';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import sharp from 'sharp';
import { parse as parseYaml } from 'yaml';
import type {
  CompileContext,
  ExportOptions,
  GlossaryRecord,
  LinkPreviewRecord,
  LocalImageMeta,
  StudioPostCounts,
  StudioPostSummary,
  XPostRecord,
  ZipEntryInput,
} from '../../entities/publish-export';
import { readingMinutes } from '../../entities/post/model/post';
import { site } from '../../shared/config/site';
import type { Locale, Localized } from '../../shared/i18n';

const execFileAsync = promisify(execFile);

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter((p): p is string => Boolean(p));

function findChromeBinary(): string | null {
  for (const candidate of CHROME_CANDIDATES) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif']);
const MIME_BY_EXT: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
};

interface ParsedPostFile {
  frontmatter: {
    title: Localized;
    summary: Localized;
    date: string;
    topics: string[];
    cover: string;
    lang: Locale;
    draft: boolean;
    detailsAltered: boolean;
    aiAssisted: boolean;
  };
  body: string;
}

function splitFrontmatter(raw: string): { yamlText: string; body: string } {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return { yamlText: '', body: raw };
  return { yamlText: match[1], body: match[2] };
}

function normalizeLocalized(value: unknown): Localized {
  if (typeof value === 'string') return { zh: value, en: value, ja: value };
  const record = (value ?? {}) as Record<string, unknown>;
  const zh = String(record.zh ?? record.en ?? '');
  const en = String(record.en ?? zh);
  const ja = String(record.ja ?? en);
  return { zh, en, ja };
}

function readPostFile(postsDir: string, slug: string): ParsedPostFile | null {
  const safeSlug = normalize(slug);
  if (!safeSlug || safeSlug.includes('/') || safeSlug.includes('\\') || safeSlug.startsWith('.')) return null;
  const file = join(postsDir, safeSlug, 'index.md');
  if (!existsSync(file)) return null;
  const raw = readFileSync(file, 'utf8');
  const { yamlText, body } = splitFrontmatter(raw);
  const meta = (parseYaml(yamlText) ?? {}) as Record<string, unknown>;
  const dateRaw = meta.date instanceof Date ? meta.date.toISOString().slice(0, 10) : String(meta.date ?? '');
  return {
    frontmatter: {
      title: normalizeLocalized(meta.title),
      summary: normalizeLocalized(meta.summary),
      date: dateRaw.slice(0, 10),
      topics: Array.isArray(meta.topics) ? meta.topics.map(String) : [],
      cover: String(meta.cover ?? './cover.jpg').replace(/^\.\//, ''),
      lang: (meta.lang === 'en' || meta.lang === 'ja' ? meta.lang : 'zh') as Locale,
      draft: Boolean(meta.draft),
      detailsAltered: Boolean(meta.detailsAltered),
      aiAssisted: Boolean(meta.aiAssisted),
    },
    body,
  };
}

function scanPostCounts(body: string): StudioPostCounts {
  const imgMatches = [...body.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)];
  const remoteImages = imgMatches.filter((m) => /^https?:\/\//i.test(m[1].trim())).length;
  const figures = (body.match(/<figure\b[^>]*class="[^"]*\bfig\b[^"]*"/gi) ?? []).length;
  const mermaid = (body.match(/```mermaid\b/gi) ?? []).length;
  const math = (body.match(/\$\$[\s\S]*?\$\$|\$[^$\n]+\$/g) ?? []).length;
  const codeBlocks = Math.max(0, Math.floor((body.match(/^```/gm) ?? []).length / 2) - mermaid);
  const embeds = (body.match(/^:{2,3}embed\b/gm) ?? []).length;
  const bookmarks = (body.match(/^::bookmark\b/gm) ?? []).length;
  return {
    images: imgMatches.length,
    remoteImages,
    figures,
    mermaid,
    math,
    codeBlocks,
    embeds,
    bookmarks,
  };
}

function loadGlossary(glossaryDir: string): Record<string, GlossaryRecord> {
  const records: Record<string, GlossaryRecord> = {};
  if (!existsSync(glossaryDir)) return records;
  for (const name of readdirSync(glossaryDir)) {
    if (!name.endsWith('.yaml')) continue;
    const id = name.replace(/\.yaml$/, '');
    try {
      const parsed = (parseYaml(readFileSync(join(glossaryDir, name), 'utf8')) ?? {}) as Record<string, unknown>;
      records[id] = {
        id,
        term: normalizeLocalized(parsed.term),
        definition: normalizeLocalized(parsed.definition),
        source: typeof parsed.source === 'string' ? parsed.source : undefined,
      };
    } catch {
      // Ignore malformed individual glossary file during dev inspection
    }
  }
  return records;
}

function loadLinkPreviews(linksDir: string): Record<string, LinkPreviewRecord> {
  const records: Record<string, LinkPreviewRecord> = {};
  if (!existsSync(linksDir)) return records;
  for (const name of readdirSync(linksDir)) {
    if (!name.endsWith('.json')) continue;
    try {
      const parsed = JSON.parse(readFileSync(join(linksDir, name), 'utf8')) as LinkPreviewRecord;
      if (parsed.url) records[parsed.url] = parsed;
    } catch {
      // Ignore unreadable cache file
    }
  }
  return records;
}

function loadXPosts(xDir: string): Record<string, XPostRecord> {
  const records: Record<string, XPostRecord> = {};
  if (!existsSync(xDir)) return records;
  for (const name of readdirSync(xDir)) {
    if (!name.endsWith('.json')) continue;
    try {
      const parsed = JSON.parse(readFileSync(join(xDir, name), 'utf8')) as XPostRecord;
      if (parsed.id) records[parsed.id] = parsed;
    } catch {
      // Ignore unreadable cache file
    }
  }
  return records;
}

async function readLocalImageMeta(postsDir: string, slug: string): Promise<Record<string, LocalImageMeta>> {
  const dir = join(postsDir, slug);
  const result: Record<string, LocalImageMeta> = {};
  if (!existsSync(dir)) return result;

  const files = readdirSync(dir).filter((name) => IMAGE_EXTENSIONS.has(extname(name).toLowerCase()));
  await Promise.all(
    files.map(async (filename) => {
      const full = join(dir, filename);
      try {
        const stats = statSync(full);
        const meta = await sharp(full).metadata();
        const swap = meta.orientation && meta.orientation >= 5;
        result[filename] = {
          relativePath: `./${filename}`,
          filename,
          width: swap ? meta.height : meta.width,
          height: swap ? meta.width : meta.height,
          bytes: stats.size,
          format: meta.format ?? extname(filename).slice(1).toLowerCase(),
          previewUrl: `/__studio/api/asset/${encodeURIComponent(slug)}/${encodeURIComponent(filename)}`,
        };
      } catch {
        result[filename] = {
          relativePath: `./${filename}`,
          filename,
          previewUrl: `/__studio/api/asset/${encodeURIComponent(slug)}/${encodeURIComponent(filename)}`,
        };
      }
    }),
  );
  return result;
}

async function readJsonBody<T>(req: IncomingMessage): Promise<T> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8');
  return (raw ? JSON.parse(raw) : {}) as T;
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

async function optimizeImageBuffer(
  input: Buffer,
  options: { maxWidth?: number; quality?: number; format?: 'auto' | 'png' | 'jpeg' },
): Promise<{ buffer: Buffer; mime: string; ext: string; width: number; height: number }> {
  const maxWidth = Math.min(2400, Math.max(320, options.maxWidth ?? 1080));
  const quality = Math.min(98, Math.max(40, options.quality ?? 85));
  const format = options.format ?? 'auto';

  const base = sharp(input).rotate();
  const meta = await base.metadata();
  const resized = base.resize({ width: maxWidth, withoutEnlargement: true });

  let outFormat: 'png' | 'jpeg';
  if (format === 'png') outFormat = 'png';
  else if (format === 'jpeg') outFormat = 'jpeg';
  else {
    // Keep PNG for images with alpha channel or small crisp screenshots; use JPEG for large photos
    outFormat = meta.hasAlpha || (meta.format === 'png' && input.byteLength < 240_000) ? 'png' : 'jpeg';
  }

  const pipeline =
    outFormat === 'png'
      ? resized.png({ compressionLevel: 8, palette: false })
      : resized.flatten({ background: '#ffffff' }).jpeg({ quality, mozjpeg: true });

  const { data, info } = await pipeline.toBuffer({ resolveWithObject: true });
  return {
    buffer: data,
    mime: outFormat === 'png' ? 'image/png' : 'image/jpeg',
    ext: outFormat === 'png' ? 'png' : 'jpg',
    width: info.width,
    height: info.height,
  };
}

function isSafeRemoteUrl(raw: string): URL | null {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function buildKatexInlinedCss(blogRootDir: string): string {
  const katexDist = join(blogRootDir, 'node_modules/katex/dist');
  const cssPath = join(katexDist, 'katex.min.css');
  if (!existsSync(cssPath)) return '';
  const css = readFileSync(cssPath, 'utf8');
  // Replace @font-face font URL lists with single base64 woff2 sources so SVG <foreignObject> can draw them cleanly.
  return css.replace(/src:[^;]+;/g, (srcDecl) => {
    const woff2Match = srcDecl.match(/url\((fonts\/[^)]+\.woff2)\)/);
    if (!woff2Match) return srcDecl;
    const fontPath = join(katexDist, woff2Match[1]);
    if (!existsSync(fontPath)) return srcDecl;
    const base64 = readFileSync(fontPath).toString('base64');
    return `src:url("data:font/woff2;base64,${base64}") format("woff2");`;
  });
}

function dataUrlToBuffer(dataUrl: string): Buffer | null {
  const match = dataUrl.match(/^data:[^;]+;base64,(.+)$/);
  if (!match) return null;
  return Buffer.from(match[1], 'base64');
}

export function devStudio(): AstroIntegration {
  let blogRoot = '';
  let publicDir = '';
  let postsDir = '';
  let glossaryDir = '';
  let linksDir = '';
  let xDir = '';
  let cachedKatexCss: string | null = null;
  const embedCache = new Map<string, { mtimeMs: number; dataUrl: string; width: number; height: number; bytes: number; mime: string }>();

  return {
    name: 'dev-studio',
    hooks: {
      'astro:config:setup': ({ command, injectRoute }) => {
        if (command !== 'dev') return;
        injectRoute({
          pattern: '/studio',
          entrypoint: './src/app/dev-studio/studio.astro',
        });
      },
      'astro:config:done': ({ config }) => {
        blogRoot = fileURLToPath(config.root);
        publicDir = fileURLToPath(new URL('./public/', config.root));
        postsDir = fileURLToPath(new URL('../../content/posts/', config.root));
        glossaryDir = fileURLToPath(new URL('../../content/glossary/', config.root));
        linksDir = fileURLToPath(new URL('./embeds/links/', config.root));
        xDir = fileURLToPath(new URL('./embeds/x/', config.root));
      },
      'astro:server:setup': ({ server, logger }) => {
        logger.info('Publish Studio (WeChat / Zhihu) enabled in dev: http://localhost:4321/studio/');

        server.middlewares.use(async (req, res, next) => {
          const rawUrl = req.url ?? '';

          if (!rawUrl.startsWith('/__studio/api/')) return next();

          try {
            const url = new URL(rawUrl, 'http://localhost');
            const pathname = url.pathname;

            // 1. GET /__studio/api/posts — list all blog posts (including drafts)
            if (req.method === 'GET' && pathname === '/__studio/api/posts') {
              const summaries: StudioPostSummary[] = [];
              for (const slug of readdirSync(postsDir)) {
                const full = join(postsDir, slug);
                if (!statSync(full).isDirectory()) continue;
                const parsed = readPostFile(postsDir, slug);
                if (!parsed) continue;
                const { frontmatter, body } = parsed;
                const cleanText = body.replace(/```[\s\S]*?```/g, '').replace(/<[^>]+>/g, '');
                summaries.push({
                  slug,
                  title: frontmatter.title,
                  summary: frontmatter.summary,
                  date: frontmatter.date,
                  topics: frontmatter.topics,
                  lang: frontmatter.lang,
                  draft: frontmatter.draft,
                  detailsAltered: frontmatter.detailsAltered,
                  aiAssisted: frontmatter.aiAssisted,
                  coverFile: frontmatter.cover,
                  coverUrl: `/__studio/api/asset/${encodeURIComponent(slug)}/${encodeURIComponent(frontmatter.cover)}`,
                  canonicalUrl: `${site.url}/blog/posts/${slug}/`,
                  readingMinutes: readingMinutes(body),
                  charCount: cleanText.replace(/\s+/g, '').length,
                  counts: scanPostCounts(body),
                });
              }
              summaries.sort((a, b) => b.date.localeCompare(a.date));
              return sendJson(res, 200, { posts: summaries });
            }

            // 2. POST /__studio/api/compile — compile a post into WeChat HTML, Zhihu HTML, Zhihu Markdown, assets & diagnostics
            if (req.method === 'POST' && pathname === '/__studio/api/compile') {
              const payload = await readJsonBody<{ slug?: string; options?: Partial<ExportOptions> }>(req);
              const slug = String(payload.slug ?? '');
              const parsed = readPostFile(postsDir, slug);
              if (!parsed) return sendJson(res, 404, { error: 'Post not found' });

              const localImages = await readLocalImageMeta(postsDir, slug);
              const cover = localImages[parsed.frontmatter.cover];
              const context: CompileContext = {
                slug,
                title: parsed.frontmatter.title,
                summary: parsed.frontmatter.summary,
                date: parsed.frontmatter.date,
                lang: parsed.frontmatter.lang,
                draft: parsed.frontmatter.draft,
                detailsAltered: parsed.frontmatter.detailsAltered,
                aiAssisted: parsed.frontmatter.aiAssisted,
                canonicalUrl: `${site.url}/blog/posts/${slug}/`,
                cover,
                localImages,
                glossary: loadGlossary(glossaryDir),
                linkPreviews: loadLinkPreviews(linksDir),
                xPosts: loadXPosts(xDir),
              };
              const { compilePostExport } = await import('../../entities/publish-export');
              const compiled = await compilePostExport(parsed.body, context, payload.options ?? {});
              return sendJson(res, 200, compiled);
            }

            // 3. GET /__studio/api/asset/:slug/:file — serve or optimize local post image
            const assetMatch = pathname.match(/^\/__studio\/api\/asset\/([^/]+)\/(.+)$/);
            if (req.method === 'GET' && assetMatch) {
              const slug = decodeURIComponent(assetMatch[1]);
              const filename = decodeURIComponent(assetMatch[2]);
              const postFolder = normalize(join(postsDir, slug));
              const target = normalize(join(postFolder, filename));
              if (!target.startsWith(postFolder + sep) || !existsSync(target)) {
                return sendJson(res, 404, { error: 'Asset not found' });
              }

              const encoding = url.searchParams.get('encoding');
              const formatParam = url.searchParams.get('format') as 'auto' | 'png' | 'jpeg' | null;
              const maxWidthParam = url.searchParams.get('maxWidth');
              const qualityParam = url.searchParams.get('quality');
              const download = url.searchParams.get('download') === '1';

              if (encoding === 'base64' || formatParam) {
                const rawBuffer = readFileSync(target);
                const optimized = await optimizeImageBuffer(rawBuffer, {
                  maxWidth: maxWidthParam ? Number(maxWidthParam) : 1080,
                  quality: qualityParam ? Number(qualityParam) : 85,
                  format: formatParam ?? 'auto',
                });
                if (encoding === 'base64') {
                  return sendJson(res, 200, {
                    dataUrl: `data:${optimized.mime};base64,${optimized.buffer.toString('base64')}`,
                    width: optimized.width,
                    height: optimized.height,
                    bytes: optimized.buffer.byteLength,
                    mime: optimized.mime,
                  });
                }
                res.statusCode = 200;
                res.setHeader('Content-Type', optimized.mime);
                res.setHeader('Cache-Control', 'no-cache');
                if (download) {
                  const base = filename.replace(/\.[^.]+$/, '');
                  res.setHeader('Content-Disposition', `attachment; filename="${base}.${optimized.ext}"`);
                }
                return res.end(optimized.buffer);
              }

              const ext = extname(target).toLowerCase();
              res.statusCode = 200;
              res.setHeader('Content-Type', MIME_BY_EXT[ext] ?? 'application/octet-stream');
              res.setHeader('Cache-Control', 'no-cache');
              if (download) {
                res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
              }
              return res.end(readFileSync(target));
            }

            // 3b. GET /__studio/api/public-asset/* — serve or optimize static public assets (e.g. X post media & avatars)
            if (req.method === 'GET' && pathname.startsWith('/__studio/api/public-asset/')) {
              const relPath = decodeURIComponent(pathname.slice('/__studio/api/public-asset/'.length));
              const publicRoot = normalize(publicDir);
              const target = normalize(join(publicRoot, relPath));
              if (!target.startsWith(publicRoot) || !existsSync(target)) {
                return sendJson(res, 404, { error: 'Public asset not found' });
              }

              const encoding = url.searchParams.get('encoding');
              const formatParam = url.searchParams.get('format') as 'auto' | 'png' | 'jpeg' | null;
              const maxWidthParam = url.searchParams.get('maxWidth');
              const qualityParam = url.searchParams.get('quality');
              const download = url.searchParams.get('download') === '1';

              if (encoding === 'base64' || formatParam) {
                const optimized = await optimizeImageBuffer(readFileSync(target), {
                  maxWidth: maxWidthParam ? Number(maxWidthParam) : 1080,
                  quality: qualityParam ? Number(qualityParam) : 85,
                  format: formatParam ?? 'auto',
                });
                if (encoding === 'base64') {
                  return sendJson(res, 200, {
                    dataUrl: `data:${optimized.mime};base64,${optimized.buffer.toString('base64')}`,
                    width: optimized.width,
                    height: optimized.height,
                    bytes: optimized.buffer.byteLength,
                    mime: optimized.mime,
                  });
                }
                res.statusCode = 200;
                res.setHeader('Content-Type', optimized.mime);
                res.setHeader('Cache-Control', 'no-cache');
                if (download) {
                  const base = (relPath.split('/').pop() ?? 'asset').replace(/\.[^.]+$/, '');
                  res.setHeader('Content-Disposition', `attachment; filename="${base}.${optimized.ext}"`);
                }
                return res.end(optimized.buffer);
              }

              const ext = extname(target).toLowerCase();
              res.statusCode = 200;
              res.setHeader('Content-Type', MIME_BY_EXT[ext] ?? 'application/octet-stream');
              res.setHeader('Cache-Control', 'no-cache');
              return res.end(readFileSync(target));
            }

            // 4. GET /__studio/api/remote-image?url=... — local proxy for remote post images (bypasses CORS/Referer blocks)
            if (req.method === 'GET' && pathname === '/__studio/api/remote-image') {
              const target = isSafeRemoteUrl(url.searchParams.get('url') ?? '');
              if (!target) return sendJson(res, 400, { error: 'Invalid remote image URL' });

              const baseHeaders: Record<string, string> = {
                'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/128.0.0.0 Safari/537.36',
                Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
              };
              let response = await fetch(target.toString(), {
                headers: baseHeaders,
                redirect: 'follow',
              });
              if (response.status === 403) {
                response = await fetch(target.toString(), {
                  headers: { ...baseHeaders, Referer: `${target.origin}/` },
                  redirect: 'follow',
                });
              }
              if (!response.ok) {
                return sendJson(res, 502, { error: `Upstream returned ${response.status}` });
              }
              const rawBuffer = Buffer.from(await response.arrayBuffer());
              const encoding = url.searchParams.get('encoding');
              const formatParam = (url.searchParams.get('format') as 'auto' | 'png' | 'jpeg' | null) ?? 'auto';
              const maxWidthParam = url.searchParams.get('maxWidth');
              const qualityParam = url.searchParams.get('quality');
              const optimized = await optimizeImageBuffer(rawBuffer, {
                maxWidth: maxWidthParam ? Number(maxWidthParam) : 1080,
                quality: qualityParam ? Number(qualityParam) : 85,
                format: formatParam,
              });
              if (encoding === 'base64') {
                return sendJson(res, 200, {
                  dataUrl: `data:${optimized.mime};base64,${optimized.buffer.toString('base64')}`,
                  width: optimized.width,
                  height: optimized.height,
                  bytes: optimized.buffer.byteLength,
                  mime: optimized.mime,
                });
              }
              res.statusCode = 200;
              res.setHeader('Content-Type', optimized.mime);
              res.setHeader('Cache-Control', 'max-age=300');
              return res.end(optimized.buffer);
            }

            // 5. GET /__studio/api/katex-inline.css — KaTeX stylesheet with embedded woff2 fonts for clean SVG rasterization
            if (req.method === 'GET' && pathname === '/__studio/api/katex-inline.css') {
              cachedKatexCss ??= buildKatexInlinedCss(blogRoot);
              res.statusCode = 200;
              res.setHeader('Content-Type', 'text/css; charset=utf-8');
              res.setHeader('Cache-Control', 'max-age=3600');
              return res.end(cachedKatexCss);
            }

            // 5b. POST /__studio/api/render-embed — capture local interactive HTML demo at its finished still frame
            if (req.method === 'POST' && pathname === '/__studio/api/render-embed') {
              const payload = await readJsonBody<{ slug?: string; src?: string; maxWidth?: number }>(req);
              const slug = normalize(String(payload.slug ?? ''));
              const rawSrc = String(payload.src ?? '').replace(/^\.\//, '');
              const [relSrc, rawQuery = ''] = rawSrc.split('?');
              const postFolder = normalize(join(postsDir, slug));
              const htmlFile = normalize(join(postFolder, relSrc));
              if (!slug || !relSrc || !htmlFile.startsWith(postFolder + sep) || !existsSync(htmlFile)) {
                return sendJson(res, 404, { error: 'Embed HTML not found' });
              }

              const mtimeMs = statSync(htmlFile).mtimeMs;
              const maxWidth = Math.min(1600, Math.max(640, payload.maxWidth ?? 1280));
              const cacheKey = `${slug}:${rawSrc}:${maxWidth}`;
              const cached = embedCache.get(cacheKey);
              if (cached && cached.mtimeMs === mtimeMs) {
                return sendJson(res, 200, {
                  dataUrl: cached.dataUrl,
                  width: cached.width,
                  height: cached.height,
                  bytes: cached.bytes,
                  mime: cached.mime,
                });
              }

              const chrome = findChromeBinary();
              if (!chrome) {
                return sendJson(res, 501, { error: 'Local Chrome/Chromium binary not found for embed capture' });
              }

              const address = server.httpServer?.address();
              const port = typeof address === 'object' && address ? address.port : 4321;
              const embedUrl = `http://localhost:${port}/blog/posts/${encodeURIComponent(slug)}/${encodeURIComponent(relSrc)}${rawQuery ? `?${rawQuery}` : ''}`;

              const workDir = join(tmpdir(), 'stv-studio-embeds');
              const runId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
              const profileDir = join(workDir, `profile-${runId}`);
              const outPng = join(workDir, `${runId}.png`);
              mkdirSync(profileDir, { recursive: true });

              try {
                await execFileAsync(
                  chrome,
                  [
                    '--headless=new',
                    '--disable-gpu',
                    '--no-first-run',
                    '--no-default-browser-check',
                    `--user-data-dir=${profileDir}`,
                    '--window-size=1280,800',
                    '--force-prefers-reduced-motion',
                    '--virtual-time-budget=3000',
                    '--hide-scrollbars',
                    `--screenshot=${outPng}`,
                    embedUrl,
                  ],
                  { timeout: 20_000 },
                );
                if (!existsSync(outPng)) {
                  return sendJson(res, 502, { error: 'Headless Chrome did not produce screenshot' });
                }
                const rawPng = readFileSync(outPng);
                const optimized = await optimizeImageBuffer(rawPng, {
                  maxWidth,
                  quality: 90,
                  format: 'png',
                });
                const result = {
                  mtimeMs,
                  dataUrl: `data:${optimized.mime};base64,${optimized.buffer.toString('base64')}`,
                  width: optimized.width,
                  height: optimized.height,
                  bytes: optimized.buffer.byteLength,
                  mime: optimized.mime,
                };
                embedCache.set(cacheKey, result);
                return sendJson(res, 200, {
                  dataUrl: result.dataUrl,
                  width: result.width,
                  height: result.height,
                  bytes: result.bytes,
                  mime: result.mime,
                });
              } finally {
                rmSync(outPng, { force: true });
                rmSync(profileDir, { recursive: true, force: true });
              }
            }

            // 6. POST /__studio/api/export-zip/:slug — bundle all optimized images, rendered diagrams & HTML/MD into one ZIP
            const zipMatch = pathname.match(/^\/__studio\/api\/export-zip\/([^/]+)$/);
            if (req.method === 'POST' && zipMatch) {
              const slug = decodeURIComponent(zipMatch[1]);
              const parsed = readPostFile(postsDir, slug);
              if (!parsed) return sendJson(res, 404, { error: 'Post not found' });

              const body = await readJsonBody<{
                wechatHtml?: string;
                zhihuHtml?: string;
                zhihuMarkdown?: string;
                assets?: { id: string; kind: string; filename: string; source: string }[];
                renderedDataUrls?: Record<string, string>;
                maxWidth?: number;
                quality?: number;
              }>(req);

              const entries: ZipEntryInput[] = [];
              if (body.wechatHtml) entries.push({ name: `${slug}/wechat.html`, data: body.wechatHtml });
              if (body.zhihuHtml) entries.push({ name: `${slug}/zhihu.html`, data: body.zhihuHtml });
              if (body.zhihuMarkdown) entries.push({ name: `${slug}/zhihu.md`, data: body.zhihuMarkdown });

              const renderedMap = body.renderedDataUrls ?? {};
              for (const asset of body.assets ?? []) {
                const rendered = renderedMap[asset.id];
                if (rendered) {
                  const buf = dataUrlToBuffer(rendered);
                  if (buf) entries.push({ name: `${slug}/images/${asset.filename}`, data: buf });
                  continue;
                }
                if (asset.kind === 'cover' || asset.kind === 'local-image') {
                  const rel = asset.source.replace(/^\.\//, '');
                  const full = normalize(join(postsDir, slug, rel));
                  const postFolder = normalize(join(postsDir, slug));
                  if (full.startsWith(postFolder + sep) && existsSync(full)) {
                    const optimized = await optimizeImageBuffer(readFileSync(full), {
                      maxWidth: body.maxWidth ?? 1280,
                      quality: body.quality ?? 88,
                      format: 'auto',
                    });
                    const base = asset.filename.replace(/\.[^.]+$/, '');
                    entries.push({ name: `${slug}/images/${base}.${optimized.ext}`, data: optimized.buffer });
                  }
                }
              }

              const { createZipArchive } = await import('../../entities/publish-export');
              const zipBytes = createZipArchive(entries);
              res.statusCode = 200;
              res.setHeader('Content-Type', 'application/zip');
              res.setHeader('Content-Disposition', `attachment; filename="${slug}-publish-pack.zip"`);
              res.setHeader('Content-Length', String(zipBytes.byteLength));
              return res.end(Buffer.from(zipBytes));
            }

            return sendJson(res, 404, { error: 'Unknown studio endpoint' });
          } catch (error) {
            const message = error instanceof Error ? error.message : 'Studio API error';
            return sendJson(res, 500, { error: message });
          }
        });
      },
    },
  };
}
