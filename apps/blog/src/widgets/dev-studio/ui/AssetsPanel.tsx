import { useState } from 'react';
import { Copy, Download, Expand, Image as ImageIcon, RefreshCw } from 'lucide-react';
import {
  Badge,
  Dialog,
  DialogPopup,
  DialogTitle,
  Empty,
  IconButton,
  ScrollArea,
  Skeleton,
  Tooltip,
} from '@astrafoundry/design/ui';
import type { StudioAsset, StudioAssetKind } from '@entities/publish-export';
import {
  copyImageToClipboard,
  downloadDataUrl,
  formatBytes,
  studioCopy as c,
  type HydratedAssetData,
} from '@features/dev-studio';

interface Props {
  assets: StudioAsset[];
  hydratedAssets: Record<string, HydratedAssetData>;
  renderingAssets: boolean;
  onRerenderDiagrams: () => void;
  onToast: (title: string, type: 'success' | 'danger' | 'info') => void;
}

const KIND_LABELS: Record<StudioAssetKind, string> = {
  cover: c.assets.kindCover,
  'local-image': c.assets.kindLocal,
  'remote-image': c.assets.kindRemote,
  figure: c.assets.kindFigure,
  mermaid: c.assets.kindMermaid,
  embed: c.assets.kindEmbed,
  'public-image': c.assets.kindPublic,
};

export function AssetsPanel({
  assets,
  hydratedAssets,
  renderingAssets,
  onRerenderDiagrams,
  onToast,
}: Props) {
  const [previewAsset, setPreviewAsset] = useState<{ asset: StudioAsset; src: string } | null>(null);
  const [copyingId, setCopyingId] = useState<string | null>(null);

  const visibleAssets = assets.filter((a) => !a.hiddenFromAssets);
  const hasDiagrams = visibleAssets.some(
    (a) => a.kind === 'figure' || a.kind === 'mermaid' || a.kind === 'embed',
  );

  const resolveSrc = (asset: StudioAsset): string | null => {
    return hydratedAssets[asset.id]?.dataUrl ?? asset.previewUrl ?? null;
  };

  const handleCopyImage = async (asset: StudioAsset) => {
    const src = resolveSrc(asset);
    if (!src) return;
    setCopyingId(asset.id);
    try {
      await copyImageToClipboard(src);
      onToast(c.toast.copiedImage, 'success');
    } catch {
      onToast(c.toast.imageFailed, 'danger');
    } finally {
      setCopyingId(null);
    }
  };

  const handleDownload = (asset: StudioAsset) => {
    const hydrated = hydratedAssets[asset.id]?.dataUrl;
    if (hydrated) {
      downloadDataUrl(hydrated, asset.filename);
      return;
    }
    if (asset.previewUrl) {
      const joinChar = asset.previewUrl.includes('?') ? '&' : '?';
      window.open(`${asset.previewUrl}${joinChar}format=png&download=1`, '_blank', 'noopener');
    }
  };

  if (visibleAssets.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <Empty
          icon={<ImageIcon className="size-5" aria-hidden />}
          title={c.assets.emptyTitle}
          description={c.assets.emptyDesc}
        />
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      {hasDiagrams ? (
        <div className="flex items-center justify-end border-b border-border px-3 py-1.5">
          <button
            type="button"
            disabled={renderingAssets}
            onClick={onRerenderDiagrams}
            className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs text-muted-foreground transition-colors hover:bg-flat-face-hover hover:text-foreground disabled:opacity-50"
          >
            <RefreshCw className={`size-3 ${renderingAssets ? 'animate-spin' : ''}`} aria-hidden />
            {c.actions.rerenderDiagrams}
          </button>
        </div>
      ) : null}

      <ScrollArea className="min-h-0 flex-1">
        <div className="flex flex-col divide-y divide-border">
          {visibleAssets.map((asset) => {
            const hydrated = hydratedAssets[asset.id];
            const src = resolveSrc(asset);
            const width = hydrated?.width ?? asset.width;
            const height = hydrated?.height ?? asset.height;
            const bytes = hydrated?.bytes ?? asset.bytes;
            const isDiagram = asset.kind === 'figure' || asset.kind === 'mermaid' || asset.kind === 'embed';

            return (
              <div key={asset.id} className="flex flex-col gap-2 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <Badge variant="soft" className="shrink-0">
                      {KIND_LABELS[asset.kind]}
                    </Badge>
                    {asset.kind === 'remote-image' ? (
                      <Badge variant="outline" tone="danger" className="shrink-0">
                        {c.assets.hotlinkTag}
                      </Badge>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <Tooltip content={c.actions.copyImage}>
                      <IconButton
                        size="sm"
                        label={c.actions.copyImage}
                        disabled={!src || copyingId === asset.id}
                        onClick={() => handleCopyImage(asset)}
                      >
                        <Copy className="size-3.5" aria-hidden />
                      </IconButton>
                    </Tooltip>
                    <Tooltip content={c.actions.downloadImage}>
                      <IconButton
                        size="sm"
                        label={c.actions.downloadImage}
                        disabled={!src}
                        onClick={() => handleDownload(asset)}
                      >
                        <Download className="size-3.5" aria-hidden />
                      </IconButton>
                    </Tooltip>
                    <Tooltip content={c.actions.previewImage}>
                      <IconButton
                        size="sm"
                        label={c.actions.previewImage}
                        disabled={!src}
                        onClick={() => src && setPreviewAsset({ asset, src })}
                      >
                        <Expand className="size-3.5" aria-hidden />
                      </IconButton>
                    </Tooltip>
                  </div>
                </div>

                <div
                  className={[
                    'overflow-hidden rounded-lg border border-border',
                    isDiagram ? 'bg-substrate-focus' : 'bg-muted',
                  ].join(' ')}
                >
                  {src ? (
                    <img
                      src={src}
                      alt={asset.label}
                      className={[
                        'max-h-32 w-full cursor-pointer',
                        isDiagram ? 'object-contain' : 'object-cover',
                      ].join(' ')}
                      loading="lazy"
                      onClick={() => setPreviewAsset({ asset, src })}
                    />
                  ) : (
                    <div className="flex h-24 flex-col items-center justify-center gap-1.5 p-3">
                      <Skeleton className="h-14 w-full rounded-md" />
                      {isDiagram ? (
                        <span className="text-[11px] text-muted-foreground">{c.assets.rendering}</span>
                      ) : null}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span className="truncate font-mono text-foreground">{asset.filename}</span>
                  <span className="shrink-0 font-mono text-[11px] tabular-nums">
                    {width && height ? `${width}×${height}` : ''}
                    {bytes ? ` · ${formatBytes(bytes)}` : ''}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </ScrollArea>

      <Dialog open={Boolean(previewAsset)} onOpenChange={(open) => !open && setPreviewAsset(null)}>
        <DialogPopup size="lg" closeLabel={c.app.close}>
          <DialogTitle>{previewAsset?.asset.filename ?? c.assets.dialogTitle}</DialogTitle>
          {previewAsset ? (
            <div className="mt-4 flex flex-col gap-3">
              <div className="overflow-auto rounded-xl border border-border bg-substrate-focus p-3">
                <img
                  src={previewAsset.src}
                  alt={previewAsset.asset.label}
                  className="mx-auto max-h-[65vh] w-auto object-contain"
                />
              </div>
              {previewAsset.asset.caption ? (
                <p className="text-sm text-muted-foreground">{previewAsset.asset.caption}</p>
              ) : null}
            </div>
          ) : null}
        </DialogPopup>
      </Dialog>
    </div>
  );
}
