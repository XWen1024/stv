import { Copy, Image as ImageIcon } from 'lucide-react';
import {
  Button,
  IconButton,
  ScrollArea,
  Segmented,
  Skeleton,
  StatusDot,
  Tooltip,
} from '@astrafoundry/design/ui';
import { PLATFORM_LIMITS, type CompiledExport, type PublishPlatform } from '@entities/publish-export';
import { studioCopy as c } from '@features/dev-studio';

export type PreviewViewMode = 'preview' | 'html' | 'markdown';
export type PreviewViewport = 'mobile' | 'desktop';

interface Props {
  platform: PublishPlatform;
  compiled: CompiledExport | null;
  loading: boolean;
  hydratedWechatHtml: string;
  hydratedZhihuHtml: string;
  viewMode: PreviewViewMode;
  onViewModeChange: (mode: PreviewViewMode) => void;
  viewport: PreviewViewport;
  onCopyTitle: () => void;
  onCopySummary: () => void;
  onCopyCover: () => void;
  onCopyCodeView: () => void;
  hasCover: boolean;
}

export function PreviewStage({
  platform,
  compiled,
  loading,
  hydratedWechatHtml,
  hydratedZhihuHtml,
  viewMode,
  onViewModeChange,
  viewport,
  onCopyTitle,
  onCopySummary,
  onCopyCover,
  onCopyCodeView,
  hasCover,
}: Props) {
  const isWechat = platform === 'wechat';
  const titleMax = isWechat ? PLATFORM_LIMITS.wechatTitleMax : PLATFORM_LIMITS.zhihuTitleMax;
  const titleLen = compiled?.title.length ?? 0;
  const summaryLen = compiled?.summary.length ?? 0;
  const titleOver = titleLen > titleMax;
  const summaryOver = isWechat && summaryLen > PLATFORM_LIMITS.wechatSummaryMax;

  const activeHtml = isWechat ? hydratedWechatHtml : hydratedZhihuHtml;
  const activeMarkdown = compiled?.zhihuMarkdown ?? '';
  const sheetWidthClass = isWechat
    ? viewport === 'mobile'
      ? 'max-w-[390px]'
      : 'max-w-[677px]'
    : 'max-w-[690px]';

  return (
    <ScrollArea className="min-h-0 flex-1 bg-canvas">
      <div className="mx-auto flex w-full flex-col items-center px-4 py-6 sm:px-8">
        {loading || !compiled ? (
          <div className="w-full max-w-[677px] rounded-2xl border border-border bg-card p-8 shadow-1">
            <Skeleton className="mb-4 h-7 w-2/3" />
            <Skeleton className="mb-3 h-4 w-full" />
            <Skeleton className="mb-3 h-4 w-11/12" />
            <Skeleton className="h-44 w-full rounded-xl" />
          </div>
        ) : viewMode === 'preview' ? (
          <div className={`w-full transition-[max-width] duration-200 ${sheetWidthClass}`}>
            {/* Always-light reading surface matching WeChat / Zhihu */}
            <article className="light overflow-hidden rounded-2xl border border-border bg-card px-5 py-6 text-foreground shadow-2 sm:px-7">
              <header className="mb-5 border-b border-border pb-4">
                <div className="flex items-start justify-between gap-2">
                  <h1 className="text-[22px] font-semibold leading-snug text-foreground">
                    {compiled.title}
                  </h1>
                  <div className="flex shrink-0 items-center gap-1 pt-0.5">
                    {titleOver ? <StatusDot tone="danger" /> : null}
                    <span className="px-1 text-[11px] text-muted-foreground tabular-nums">
                      {titleLen}/{titleMax}
                    </span>
                    <Tooltip content={c.actions.copyTitle}>
                      <IconButton size="sm" label={c.actions.copyTitle} onClick={onCopyTitle}>
                        <Copy className="size-3.5" aria-hidden />
                      </IconButton>
                    </Tooltip>
                    {hasCover ? (
                      <Tooltip content={c.actions.copyCover}>
                        <IconButton size="sm" label={c.actions.copyCover} onClick={onCopyCover}>
                          <ImageIcon className="size-3.5" aria-hidden />
                        </IconButton>
                      </Tooltip>
                    ) : null}
                  </div>
                </div>

                {compiled.summary ? (
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <p className="min-w-0 truncate text-xs text-muted-foreground">
                      {compiled.summary}
                    </p>
                    <div className="flex shrink-0 items-center gap-1">
                      {isWechat ? (
                        <span className="inline-flex items-center gap-1 px-1 text-[11px] text-muted-foreground tabular-nums">
                          {summaryOver ? <StatusDot tone="danger" /> : null}
                          {summaryLen}/{PLATFORM_LIMITS.wechatSummaryMax}
                        </span>
                      ) : null}
                      <Tooltip content={c.actions.copySummary}>
                        <IconButton size="sm" label={c.actions.copySummary} onClick={onCopySummary}>
                          <Copy className="size-3.5" aria-hidden />
                        </IconButton>
                      </Tooltip>
                    </div>
                  </div>
                ) : null}
              </header>

              {isWechat ? (
                <div dangerouslySetInnerHTML={{ __html: activeHtml }} />
              ) : (
                <div className="zhihu-preview-prose" dangerouslySetInnerHTML={{ __html: activeHtml }} />
              )}
            </article>
          </div>
        ) : (
          <div className="w-full max-w-4xl">
            <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-1">
              <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-2">
                <div className="flex items-center gap-3">
                  {!isWechat ? (
                    <Segmented
                      label={c.view.label}
                      value={viewMode}
                      onValueChange={(v) => onViewModeChange(v as PreviewViewMode)}
                      options={[
                        { value: 'html', label: c.view.html },
                        { value: 'markdown', label: c.view.markdown },
                      ]}
                    />
                  ) : null}
                  <span className="font-mono text-xs text-muted-foreground">
                    {viewMode === 'markdown' ? `${compiled.slug}.md` : `${compiled.slug}-${platform}.html`}
                  </span>
                </div>
                <Button size="sm" variant="secondary" onClick={onCopyCodeView}>
                  <Copy className="size-3.5" aria-hidden />
                  {viewMode === 'markdown' ? c.actions.copyZhihuMd : c.actions.copyRawHtml}
                </Button>
              </div>
              <pre className="max-h-[78vh] overflow-auto p-4 font-mono text-xs leading-relaxed text-foreground">
                <code>{viewMode === 'markdown' ? activeMarkdown : activeHtml}</code>
              </pre>
            </div>
          </div>
        )}
      </div>
    </ScrollArea>
  );
}
