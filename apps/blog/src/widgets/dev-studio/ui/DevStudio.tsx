import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Check,
  Code2,
  Copy,
  Ellipsis,
  ExternalLink,
  FileCode2,
  Monitor,
  Moon,
  PanelLeft,
  RefreshCw,
  SlidersHorizontal,
  Smartphone,
  Sun,
} from 'lucide-react';
import {
  Button,
  Drawer,
  DrawerPopup,
  DrawerTitle,
  IconButton,
  Menu,
  MenuItem,
  MenuLinkItem,
  MenuPopup,
  MenuSeparator,
  MenuTrigger,
  Segmented,
  Spinner,
  StatusDot,
  ToastProvider,
  Toggle,
  Tooltip,
  TooltipProvider,
  useToast,
} from '@astrafoundry/design/ui';
import {
  PLATFORM_LIMITS,
  WECHAT_THEMES,
  type CompiledExport,
  type ExportOptions,
  type PublishPlatform,
  type StudioPostSummary,
} from '@entities/publish-export';
import {
  compileStudioPost,
  copyImageToClipboard,
  copyPlainText,
  copyRichHtml,
  downloadBlob,
  downloadExportZip,
  fetchOptimizedAssetBase64,
  fetchStudioPosts,
  formatBytes,
  hydrateExportHtml,
  loadStudioOptions,
  rasterizeBlogFigure,
  rasterizeKatexFormula,
  rasterizeMermaid,
  renderEmbedScreenshot,
  saveStudioOptions,
  studioCopy as c,
  type HydratedAssetData,
  type RasterResult,
} from '@features/dev-studio';
import { AssetsPanel } from './AssetsPanel';
import { PostListSidebar } from './PostListSidebar';
import { PreviewStage, type PreviewViewMode, type PreviewViewport } from './PreviewStage';
import { SettingsPanel } from './SettingsPanel';

type InspectorTab = 'settings' | 'assets';

function useStudioTheme() {
  const [dark, setDark] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : false,
  );

  const toggle = useCallback(() => {
    setDark((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle('dark', next);
      try {
        window.localStorage.setItem('stv:dev-studio:theme', next ? 'dark' : 'light');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  return { dark, toggle };
}

export function DevStudio() {
  return (
    <TooltipProvider>
      <ToastProvider closeLabel={c.app.close} position="bottom-right">
        <StudioWorkbench />
      </ToastProvider>
    </TooltipProvider>
  );
}

function StudioWorkbench() {
  const toast = useToast();
  const { dark, toggle: toggleTheme } = useStudioTheme();

  const [posts, setPosts] = useState<StudioPostSummary[]>([]);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [options, setOptions] = useState<ExportOptions>(() => loadStudioOptions());
  const [compiled, setCompiled] = useState<CompiledExport | null>(null);
  const [loadingPost, setLoadingPost] = useState(false);

  const [hydratedAssets, setHydratedAssets] = useState<Record<string, HydratedAssetData>>({});
  const [hydratedMath, setHydratedMath] = useState<Record<string, RasterResult>>({});
  const [assetProgress, setAssetProgress] = useState<{ done: number; total: number } | null>(null);

  const [viewMode, setViewMode] = useState<PreviewViewMode>('preview');
  const [viewport, setViewport] = useState<PreviewViewport>('mobile');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('settings');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);
  const [copiedJustNow, setCopiedJustNow] = useState(false);
  const [exportingZip, setExportingZip] = useState(false);

  const runTokenRef = useRef(0);

  const notify = useCallback(
    (title: string, type: 'success' | 'danger' | 'info' = 'info', description?: string) => {
      toast.add({ title, description, type });
    },
    [toast],
  );

  const updateOptions = useCallback((patch: Partial<ExportOptions>) => {
    setOptions((prev) => {
      const next = { ...prev, ...patch };
      saveStudioOptions(next);
      return next;
    });
  }, []);

  useEffect(() => {
    if (options.platform === 'wechat' && viewMode === 'markdown') {
      setViewMode('html');
    }
  }, [options.platform, viewMode]);

  useEffect(() => {
    let active = true;
    fetchStudioPosts()
      .then((list) => {
        if (!active) return;
        setPosts(list);
        const params = new URLSearchParams(window.location.search);
        const fromQuery = params.get('post');
        const initial =
          list.find((p) => p.slug === fromQuery)?.slug ??
          list.find((p) => !p.draft && p.counts.figures > 0)?.slug ??
          list[0]?.slug ??
          null;
        setSelectedSlug(initial);
      })
      .catch((err) => {
        if (active) notify(err instanceof Error ? err.message : 'Failed to load posts', 'danger');
      });
    return () => {
      active = false;
    };
  }, [notify]);

  const compileDeps = useMemo(
    () => ({
      wechatTheme: options.wechatTheme,
      fontSize: options.fontSize,
      lineHeight: options.lineHeight,
      justifyText: options.justifyText,
      imageStrategy: options.imageStrategy,
      cdnBaseUrl: options.cdnBaseUrl,
      footnoteExternalLinks: options.footnoteExternalLinks,
      expandGlossaryTerms: options.expandGlossaryTerms,
      showMacCodeBar: options.showMacCodeBar,
      codeWrap: options.codeWrap,
      includeCover: options.includeCover,
      includeNotice: options.includeNotice,
      includeCanonicalLink: options.includeCanonicalLink,
      wechatMathMode: options.wechatMathMode,
      wechatGalleryLayout: options.wechatGalleryLayout,
      zhihuExternalLinksAsReferences: options.zhihuExternalLinksAsReferences,
    }),
    [
      options.wechatTheme,
      options.fontSize,
      options.lineHeight,
      options.justifyText,
      options.imageStrategy,
      options.cdnBaseUrl,
      options.footnoteExternalLinks,
      options.expandGlossaryTerms,
      options.showMacCodeBar,
      options.codeWrap,
      options.includeCover,
      options.includeNotice,
      options.includeCanonicalLink,
      options.wechatMathMode,
      options.wechatGalleryLayout,
      options.zhihuExternalLinksAsReferences,
    ],
  );

  const runAssetHydration = useCallback(
    async (nextCompiled: CompiledExport, opts: ExportOptions) => {
      const token = ++runTokenRef.current;
      const needInlineImages = opts.imageStrategy === 'inline-compressed';
      const figureAssets = nextCompiled.assets.filter(
        (a) => a.kind === 'figure' || a.kind === 'mermaid' || a.kind === 'embed',
      );
      const photoAssets = needInlineImages
        ? nextCompiled.assets.filter(
            (a) =>
              a.kind === 'cover' ||
              a.kind === 'local-image' ||
              a.kind === 'remote-image' ||
              a.kind === 'public-image',
          )
        : [];
      const mathFormulas = opts.wechatMathMode === 'image' ? nextCompiled.formulas : [];

      const total = figureAssets.length + photoAssets.length + mathFormulas.length;
      if (total === 0) {
        setHydratedAssets({});
        setHydratedMath({});
        setAssetProgress(null);
        return;
      }

      let done = 0;
      const nextAssets: Record<string, HydratedAssetData> = {};
      const nextMath: Record<string, RasterResult> = {};
      setAssetProgress({ done: 0, total });

      for (const asset of figureAssets) {
        if (runTokenRef.current !== token) return;
        try {
          if (asset.kind === 'embed') {
            const captured = await renderEmbedScreenshot(
              nextCompiled.slug,
              asset.source,
              opts.imageMaxWidth,
            );
            nextAssets[asset.id] = {
              dataUrl: captured.dataUrl,
              width: captured.width,
              height: captured.height,
              bytes: captured.bytes,
            };
          } else {
            const raster =
              asset.kind === 'figure' && asset.figureHtml
                ? await rasterizeBlogFigure(asset.figureHtml)
                : asset.mermaidCode
                  ? await rasterizeMermaid(asset.mermaidCode, asset.id)
                  : null;
            if (raster) {
              nextAssets[asset.id] = {
                dataUrl: raster.dataUrl,
                width: raster.pixelWidth,
                height: raster.pixelHeight,
                bytes: raster.bytes,
              };
            }
          }
        } catch (err) {
          console.warn(`Studio: failed to rasterize ${asset.id}`, err);
        }
        done += 1;
        if (runTokenRef.current === token) {
          setHydratedAssets({ ...nextAssets });
          setAssetProgress({ done, total });
        }
      }

      for (let i = 0; i < photoAssets.length; i += 3) {
        if (runTokenRef.current !== token) return;
        const batch = photoAssets.slice(i, i + 3);
        await Promise.all(
          batch.map(async (asset) => {
            try {
              const res = await fetchOptimizedAssetBase64(asset, {
                maxWidth: opts.imageMaxWidth,
                quality: opts.imageQuality,
              });
              nextAssets[asset.id] = {
                dataUrl: res.dataUrl,
                width: res.width,
                height: res.height,
                bytes: res.bytes,
              };
            } catch (err) {
              console.warn(`Studio: failed to optimize ${asset.id}`, err);
            }
            done += 1;
          }),
        );
        if (runTokenRef.current === token) {
          setHydratedAssets({ ...nextAssets });
          setAssetProgress({ done, total });
        }
      }

      const mathColor = WECHAT_THEMES[opts.wechatTheme]?.heading ?? '#131d32';
      for (const formula of mathFormulas) {
        if (runTokenRef.current !== token) return;
        try {
          nextMath[formula.id] = await rasterizeKatexFormula(formula.tex, formula.display, mathColor);
        } catch (err) {
          console.warn(`Studio: failed to rasterize formula ${formula.id}`, err);
        }
        done += 1;
        if (runTokenRef.current === token) {
          setHydratedMath({ ...nextMath });
          setAssetProgress({ done, total });
        }
      }

      if (runTokenRef.current === token) {
        setAssetProgress(null);
      }
    },
    [],
  );

  const reloadSelectedPost = useCallback(async () => {
    if (!selectedSlug) return;
    setLoadingPost(true);
    try {
      const next = await compileStudioPost(selectedSlug, options);
      setCompiled(next);
      setLoadingPost(false);
      await runAssetHydration(next, options);
    } catch (err) {
      setLoadingPost(false);
      notify(err instanceof Error ? err.message : 'Compile failed', 'danger');
    }
  }, [selectedSlug, options, runAssetHydration, notify]);

  useEffect(() => {
    if (!selectedSlug) return;
    const url = new URL(window.location.href);
    url.searchParams.set('post', selectedSlug);
    window.history.replaceState({}, '', url.toString());
    void reloadSelectedPost();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedSlug, compileDeps, options.imageMaxWidth, options.imageQuality]);

  const hydrated = useMemo(() => {
    if (!compiled) {
      return { wechatHtml: '', zhihuHtml: '', wechatBytes: 0, zhihuBytes: 0 };
    }
    return hydrateExportHtml(compiled, options, hydratedAssets, hydratedMath);
  }, [compiled, options, hydratedAssets, hydratedMath]);

  const activePayloadBytes = options.platform === 'wechat' ? hydrated.wechatBytes : hydrated.zhihuBytes;

  const handlePrimaryCopy = useCallback(async () => {
    if (!compiled) return;
    try {
      if (options.platform === 'wechat') {
        await copyRichHtml(hydrated.wechatHtml, compiled.wechatPlainText);
        notify(c.toast.copiedWechat, 'success', formatBytes(hydrated.wechatBytes));
      } else {
        await copyRichHtml(hydrated.zhihuHtml, compiled.zhihuPlainText);
        notify(c.toast.copiedZhihuHtml, 'success', formatBytes(hydrated.zhihuBytes));
      }
      setCopiedJustNow(true);
      setTimeout(() => setCopiedJustNow(false), 1800);
    } catch {
      notify(c.toast.copyFailed, 'danger');
    }
  }, [compiled, options.platform, hydrated, notify]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        void handlePrimaryCopy();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handlePrimaryCopy]);

  const handleCopyZhihuMd = async () => {
    if (!compiled) return;
    try {
      await copyPlainText(compiled.zhihuMarkdown);
      notify(c.toast.copiedZhihuMd, 'success');
    } catch {
      notify(c.toast.copyFailed, 'danger');
    }
  };

  const handleCopyCodeView = async () => {
    if (!compiled) return;
    try {
      if (viewMode === 'markdown') {
        await copyPlainText(compiled.zhihuMarkdown);
        notify(c.toast.copiedZhihuMd, 'success');
      } else {
        await copyPlainText(options.platform === 'wechat' ? hydrated.wechatHtml : hydrated.zhihuHtml);
        notify(c.toast.copiedHtml, 'success');
      }
    } catch {
      notify(c.toast.copyFailed, 'danger');
    }
  };

  const handleExportZip = async () => {
    if (!compiled || exportingZip) return;
    setExportingZip(true);
    try {
      const renderedDataUrls: Record<string, string> = {};
      for (const [id, data] of Object.entries(hydratedAssets)) {
        renderedDataUrls[id] = data.dataUrl;
      }
      const blob = await downloadExportZip(compiled.slug, {
        wechatHtml: hydrated.wechatHtml,
        zhihuHtml: hydrated.zhihuHtml,
        zhihuMarkdown: compiled.zhihuMarkdown,
        assets: compiled.assets,
        renderedDataUrls,
        maxWidth: options.imageMaxWidth,
        quality: options.imageQuality,
      });
      downloadBlob(blob, `${compiled.slug}-publish-pack.zip`);
      notify(c.toast.downloadedZip, 'success', `${compiled.slug}-publish-pack.zip`);
    } catch {
      notify(c.toast.zipFailed, 'danger');
    } finally {
      setExportingZip(false);
    }
  };

  const coverAsset = compiled?.assets.find((a) => a.kind === 'cover');
  const assetCount = compiled?.assets.filter((a) => !a.hiddenFromAssets).length ?? 0;
  const isWechat = options.platform === 'wechat';
  const payloadDanger = isWechat && activePayloadBytes >= PLATFORM_LIMITS.wechatPayloadDangerBytes;
  const payloadWarn = isWechat && activePayloadBytes >= PLATFORM_LIMITS.wechatPayloadWarnBytes;

  const inspectorContent = (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 px-3 pt-3">
        <Segmented
          label={c.inspector.tabsLabel}
          value={inspectorTab}
          onValueChange={(value) => setInspectorTab(value as InspectorTab)}
          className="w-full"
          options={[
            { value: 'settings', label: c.inspector.tabSettings },
            {
              value: 'assets',
              label: assetCount > 0 ? `${c.inspector.tabAssets} · ${assetCount}` : c.inspector.tabAssets,
            },
          ]}
        />
      </div>

      <div className="min-h-0 flex-1">
        {inspectorTab === 'settings' ? (
          <SettingsPanel
            options={options}
            onChange={updateOptions}
            diagnostics={compiled?.diagnostics ?? []}
            payloadBytes={activePayloadBytes}
          />
        ) : (
          <AssetsPanel
            assets={compiled?.assets ?? []}
            hydratedAssets={hydratedAssets}
            renderingAssets={Boolean(assetProgress)}
            onRerenderDiagrams={() => compiled && void runAssetHydration(compiled, options)}
            onToast={(title, type) => notify(title, type)}
          />
        )}
      </div>
    </div>
  );

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-background text-foreground">
      {/* The ONE unified top bar across the entire app */}
      <header className="flex h-13 shrink-0 items-center justify-between gap-2 border-b border-border bg-background px-3 sm:px-4">
        <div className="flex min-w-0 shrink items-center gap-2">
          <IconButton
            size="sm"
            label={c.app.openSidebar}
            onClick={() => setMobileNavOpen(true)}
            className="shrink-0 lg:hidden"
          >
            <PanelLeft className="size-4" aria-hidden />
          </IconButton>
          <span className="truncate font-display text-lg font-normal tracking-tight text-foreground sm:text-xl">
            {c.app.title}
          </span>
        </div>

        <div className="hidden shrink-0 md:block">
          <Segmented
            label={c.platform.label}
            value={options.platform}
            onValueChange={(value) => updateOptions({ platform: value as PublishPlatform })}
            options={[
              { value: 'wechat', label: c.platform.wechat },
              { value: 'zhihu', label: c.platform.zhihu },
            ]}
          />
        </div>

        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          {compiled ? (
            <div className="mr-1.5 hidden items-center gap-1.5 text-xs text-muted-foreground tabular-nums xl:flex">
              {assetProgress ? (
                <>
                  <Spinner size="sm" label={c.meta.preparingAssets} />
                  <span>
                    {assetProgress.done}/{assetProgress.total}
                  </span>
                </>
              ) : (
                <>
                  <StatusDot tone={payloadDanger ? 'danger' : payloadWarn ? 'info' : 'success'} />
                  <span>{formatBytes(activePayloadBytes)}</span>
                </>
              )}
            </div>
          ) : null}

          {isWechat && viewMode === 'preview' ? (
            <Tooltip content={viewport === 'mobile' ? c.viewport.desktop : c.viewport.mobile}>
              <IconButton
                size="sm"
                label={c.viewport.label}
                onClick={() => setViewport((prev) => (prev === 'mobile' ? 'desktop' : 'mobile'))}
                className="hidden sm:inline-flex"
              >
                {viewport === 'mobile' ? (
                  <Smartphone className="size-4" aria-hidden />
                ) : (
                  <Monitor className="size-4" aria-hidden />
                )}
              </IconButton>
            </Tooltip>
          ) : null}

          <Tooltip content={c.view.source}>
            <Toggle
              size="sm"
              aria-label={c.view.source}
              pressed={viewMode !== 'preview'}
              onPressedChange={(pressed) => setViewMode(pressed ? 'html' : 'preview')}
              className="hidden sm:inline-flex"
            >
              <Code2 className="size-4" aria-hidden />
            </Toggle>
          </Tooltip>

          <Tooltip content={c.app.toggleTheme}>
            <IconButton size="sm" label={c.app.toggleTheme} onClick={toggleTheme}>
              {dark ? <Sun className="size-4" aria-hidden /> : <Moon className="size-4" aria-hidden />}
            </IconButton>
          </Tooltip>

          <Menu>
            <MenuTrigger
              render={
                <IconButton size="sm" label={c.app.moreActions}>
                  <Ellipsis className="size-4" aria-hidden />
                </IconButton>
              }
            />
            <MenuPopup align="end">
              <MenuItem disabled={!compiled || exportingZip} onClick={() => void handleExportZip()}>
                <Archive aria-hidden />
                {exportingZip ? c.app.exportingZip : c.app.exportZip}
              </MenuItem>
              <MenuItem disabled={!compiled} onClick={() => void handleCopyZhihuMd()}>
                <FileCode2 aria-hidden />
                {c.actions.copyZhihuMd}
              </MenuItem>
              <MenuItem
                disabled={!compiled}
                onClick={() => setViewMode((prev) => (prev === 'preview' ? 'html' : 'preview'))}
              >
                <Code2 aria-hidden />
                {viewMode === 'preview' ? c.view.source : c.view.preview}
              </MenuItem>
              <MenuSeparator />
              {compiled ? (
                <MenuLinkItem href={`/blog/posts/${compiled.slug}/`} target="_blank" rel="noopener">
                  <ExternalLink aria-hidden />
                  {c.app.openBlog}
                </MenuLinkItem>
              ) : null}
              <MenuItem disabled={loadingPost} onClick={() => void reloadSelectedPost()}>
                <RefreshCw aria-hidden />
                {c.app.refresh}
              </MenuItem>
            </MenuPopup>
          </Menu>

          <IconButton
            size="sm"
            label={c.app.openInspector}
            onClick={() => setMobileInspectorOpen(true)}
            className="md:hidden"
          >
            <SlidersHorizontal className="size-4" aria-hidden />
          </IconButton>

          {/* The ONE Sunbeam primary yellow action on screen */}
          <Button
            variant="primary"
            size="sm"
            disabled={!compiled || loadingPost}
            onClick={() => void handlePrimaryCopy()}
            className="ml-0.5 shrink-0"
          >
            {copiedJustNow ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
            {isWechat ? c.actions.copyWechat : c.actions.copyZhihuHtml}
          </Button>
        </div>
      </header>

      {/* Mobile-only compact platform switch (< md) */}
      <div className="flex shrink-0 items-center justify-center border-b border-border bg-background px-3 py-1.5 md:hidden">
        <Segmented
          label={c.platform.label}
          value={options.platform}
          onValueChange={(value) => updateOptions({ platform: value as PublishPlatform })}
          className="w-full"
          options={[
            { value: 'wechat', label: c.platform.wechat },
            { value: 'zhihu', label: c.platform.zhihu },
          ]}
        />
      </div>

      {/* 3-Pane Workbench */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <aside className="hidden h-full w-64 shrink-0 lg:block xl:w-72">
          <PostListSidebar
            posts={posts}
            selectedSlug={selectedSlug}
            onSelect={(slug) => setSelectedSlug(slug)}
          />
        </aside>

        <main className="flex min-h-0 min-w-0 flex-1 flex-col">
          <PreviewStage
            platform={options.platform}
            compiled={compiled}
            loading={loadingPost}
            hydratedWechatHtml={hydrated.wechatHtml}
            hydratedZhihuHtml={hydrated.zhihuHtml}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            viewport={viewport}
            hasCover={Boolean(coverAsset)}
            onCopyTitle={() => {
              if (!compiled) return;
              void copyPlainText(compiled.title)
                .then(() => notify(c.toast.copiedTitle, 'success'))
                .catch(() => notify(c.toast.copyFailed, 'danger'));
            }}
            onCopySummary={() => {
              if (!compiled) return;
              void copyPlainText(compiled.summary)
                .then(() => notify(c.toast.copiedSummary, 'success'))
                .catch(() => notify(c.toast.copyFailed, 'danger'));
            }}
            onCopyCover={() => {
              if (!coverAsset) return;
              const src = hydratedAssets[coverAsset.id]?.dataUrl ?? coverAsset.previewUrl;
              if (!src) return;
              void copyImageToClipboard(src)
                .then(() => notify(c.toast.copiedImage, 'success'))
                .catch(() => notify(c.toast.imageFailed, 'danger'));
            }}
            onCopyCodeView={() => void handleCopyCodeView()}
          />
        </main>

        <aside className="hidden h-full w-76 shrink-0 flex-col border-l border-border bg-background md:flex xl:w-84">
          {inspectorContent}
        </aside>
      </div>

      <Drawer side="left" open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <DrawerPopup closeLabel={c.app.closeSidebar} className="w-80 max-w-[88vw] p-0">
          <div className="px-4 pt-4 pb-1">
            <DrawerTitle>{c.app.title}</DrawerTitle>
          </div>
          <div className="h-[calc(100%-3.25rem)] min-h-0">
            <PostListSidebar
              inDrawer
              posts={posts}
              selectedSlug={selectedSlug}
              onSelect={(slug) => {
                setSelectedSlug(slug);
                setMobileNavOpen(false);
              }}
            />
          </div>
        </DrawerPopup>
      </Drawer>

      <Drawer side="right" open={mobileInspectorOpen} onOpenChange={setMobileInspectorOpen}>
        <DrawerPopup closeLabel={c.app.closeInspector} className="w-80 max-w-[90vw] p-0">
          <div className="px-4 pt-4 pb-1">
            <DrawerTitle>{c.inspector.tabsLabel}</DrawerTitle>
          </div>
          <div className="h-[calc(100%-3.25rem)] min-h-0">{inspectorContent}</div>
        </DrawerPopup>
      </Drawer>
    </div>
  );
}
