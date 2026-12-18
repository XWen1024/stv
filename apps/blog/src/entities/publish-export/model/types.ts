import type { Locale, Localized } from '@shared/i18n';

export type PublishPlatform = 'wechat' | 'zhihu';
export type WechatThemeId = 'navy-ink' | 'sunbeam' | 'editorial';
export type ImageStrategy = 'inline-compressed' | 'placeholder' | 'cdn-prefix';
export type WechatMathMode = 'image' | 'text';
export type WechatGalleryLayout = 'stack' | 'scroll';

export interface ExportOptions {
  platform: PublishPlatform;
  wechatTheme: WechatThemeId;
  fontSize: 15 | 16 | 17;
  lineHeight: 1.75 | 1.85;
  justifyText: boolean;
  imageStrategy: ImageStrategy;
  cdnBaseUrl: string;
  imageMaxWidth: number;
  imageQuality: number;
  footnoteExternalLinks: boolean;
  expandGlossaryTerms: boolean;
  showMacCodeBar: boolean;
  codeWrap: boolean;
  includeCover: boolean;
  includeNotice: boolean;
  includeCanonicalLink: boolean;
  wechatMathMode: WechatMathMode;
  wechatGalleryLayout: WechatGalleryLayout;
  zhihuExternalLinksAsReferences: boolean;
}

export const DEFAULT_EXPORT_OPTIONS: ExportOptions = {
  platform: 'wechat',
  wechatTheme: 'navy-ink',
  fontSize: 16,
  lineHeight: 1.75,
  justifyText: true,
  imageStrategy: 'inline-compressed',
  cdnBaseUrl: '',
  imageMaxWidth: 1080,
  imageQuality: 85,
  footnoteExternalLinks: true,
  expandGlossaryTerms: false,
  showMacCodeBar: true,
  codeWrap: false,
  includeCover: false,
  includeNotice: true,
  includeCanonicalLink: true,
  wechatMathMode: 'image',
  wechatGalleryLayout: 'stack',
  zhihuExternalLinksAsReferences: false,
};

export interface StudioPostCounts {
  images: number;
  remoteImages: number;
  figures: number;
  mermaid: number;
  math: number;
  codeBlocks: number;
  embeds: number;
  bookmarks: number;
}

export interface StudioPostSummary {
  slug: string;
  title: Localized;
  summary: Localized;
  date: string;
  topics: string[];
  lang: Locale;
  draft: boolean;
  detailsAltered: boolean;
  aiAssisted: boolean;
  coverFile: string;
  coverUrl: string;
  canonicalUrl: string;
  readingMinutes: number;
  charCount: number;
  counts: StudioPostCounts;
}

export type StudioAssetKind = 'cover' | 'local-image' | 'remote-image' | 'figure' | 'mermaid' | 'embed' | 'public-image';

export interface StudioAsset {
  /** Stable identifier used for DOM hydration (`cover`, `img:1`, `fig:fig-id`, `mermaid:1`). */
  id: string;
  kind: StudioAssetKind;
  /** Suggested export filename (`00-cover.png`, `01-agent-patch-panel.png`, `02-fig-token-funnel.png`). */
  filename: string;
  label: string;
  caption: string;
  /** Source URL or relative file path from the post. */
  source: string;
  /** Local dev preview URL (for cover/local-image/remote proxy). */
  previewUrl?: string;
  /** Raw HTML of `<figure class="fig">` for browser rasterization. */
  figureHtml?: string;
  /** Raw Mermaid source for browser rasterization. */
  mermaidCode?: string;
  width?: number;
  height?: number;
  bytes?: number;
  format?: string;
  /** Whether the original file uses WebP/AVIF or remote hotlink risk. */
  needsTranscode?: boolean;
  remoteHost?: string;
  /** Omit internal small icons (e.g. X post avatars) from the user-facing Assets panel. */
  hiddenFromAssets?: boolean;
}

export interface StudioMathFormula {
  id: string;
  /** Exact raw LaTeX inside `$` / `$$` (without trimming whitespace). */
  tex: string;
  display: boolean;
}

export type DiagnosticLevel = 'info' | 'warning' | 'danger';

export interface PublishDiagnostic {
  level: DiagnosticLevel;
  code: string;
  title: string;
  detail: string;
}

export interface LinkPreviewRecord {
  url: string;
  title?: string;
  description?: string;
}

export interface XPostRecord {
  id: string;
  url: string;
  createdAt?: string;
  author: {
    name: string;
    handle: string;
    avatar?: string | null;
  };
  text: { text: string; href?: string }[];
  media?: { src: string; width?: number; height?: number; alt?: string; video?: boolean }[];
  quoted?: XPostRecord;
}

export interface GlossaryRecord {
  id: string;
  term: Localized;
  definition: Localized;
  source?: string;
}

export interface LocalImageMeta {
  relativePath: string;
  filename: string;
  width?: number;
  height?: number;
  bytes?: number;
  format?: string;
  previewUrl: string;
}

export interface CompileContext {
  slug: string;
  title: Localized;
  summary: Localized;
  date: string;
  lang: Locale;
  draft: boolean;
  detailsAltered: boolean;
  aiAssisted: boolean;
  canonicalUrl: string;
  cover?: LocalImageMeta;
  localImages: Record<string, LocalImageMeta>;
  glossary: Record<string, GlossaryRecord>;
  linkPreviews: Record<string, LinkPreviewRecord>;
  xPosts: Record<string, XPostRecord>;
}

export interface CompiledExport {
  slug: string;
  title: string;
  summary: string;
  canonicalUrl: string;
  wechatHtml: string;
  wechatPlainText: string;
  zhihuHtml: string;
  zhihuMarkdown: string;
  zhihuPlainText: string;
  assets: StudioAsset[];
  formulas: StudioMathFormula[];
  diagnostics: PublishDiagnostic[];
  stats: {
    charCount: number;
    wechatTitleLen: number;
    wechatSummaryLen: number;
    zhihuTitleLen: number;
    externalLinks: number;
    footnotes: number;
  };
}

export interface PlatformLimits {
  wechatTitleMax: number;
  wechatSummaryMax: number;
  wechatPayloadWarnBytes: number;
  wechatPayloadDangerBytes: number;
  zhihuTitleMax: number;
  zhihuBodyMin: number;
  zhihuBodyMax: number;
}

export const PLATFORM_LIMITS: PlatformLimits = {
  wechatTitleMax: 64,
  wechatSummaryMax: 120,
  wechatPayloadWarnBytes: 1_500_000,
  wechatPayloadDangerBytes: 3_000_000,
  zhihuTitleMax: 100,
  zhihuBodyMin: 9,
  zhihuBodyMax: 100_000,
};
