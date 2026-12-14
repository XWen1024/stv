/** How long "Link copied" stays before the button reads "Copy link" again. */
const COPIED_FOR = 1800;

/** What the share dialog offers: a portrait card to save and a link to copy. */
export interface Shareable {
  /** Path of the card image. */
  card: string;
  /** The card's text alternative. */
  alt: string;
  /** File name the card is saved under. */
  download: string;
  /** The address the copy button puts on the clipboard. */
  link: string;
}

export interface ShareDialogController {
  open(share: Shareable): void;
  destroy(): void;
}

/**
 * Drives a `ShareDialog` (`shared/ui`): shows the card, breathing while it
 * loads, saves it, and copies the link.
 */
export function createShareDialog(dialog: HTMLDialogElement): ShareDialogController {
  const controller = new AbortController();
  const { signal } = controller;
  const preview = dialog.querySelector<HTMLElement>('[data-share-preview]')!;
  const card = dialog.querySelector<HTMLImageElement>('[data-share-card]')!;
  const failed = dialog.querySelector<HTMLElement>('[data-share-failed]')!;
  const save = dialog.querySelector<HTMLAnchorElement>('[data-share-save]')!;
  const copy = dialog.querySelector<HTMLButtonElement>('[data-share-copy]')!;
  const copyLabel = dialog.querySelector<HTMLElement>('[data-share-copy-label]')!;
  const { labelCopy, labelCopied } = dialog.dataset;

  let link = '';
  let copiedTimer = 0;

  const setState = (state: 'loading' | 'ready' | 'failed') => {
    preview.dataset.state = state;
    failed.hidden = state !== 'failed';
    save.setAttribute('aria-disabled', String(state !== 'ready'));
  };

  card.addEventListener('load', () => setState('ready'), { signal });
  card.addEventListener('error', () => setState('failed'), { signal });
  copy.addEventListener('click', async () => {
    await navigator.clipboard.writeText(link);
    copyLabel.textContent = labelCopied!;
    clearTimeout(copiedTimer);
    copiedTimer = window.setTimeout(() => (copyLabel.textContent = labelCopy!), COPIED_FOR);
  }, { signal });
  dialog.addEventListener('click', (event) => event.target === dialog && dialog.close(), { signal });

  return {
    open(share) {
      link = share.link;
      setState('loading');
      card.alt = share.alt;
      card.src = share.card;
      save.href = share.card;
      save.download = share.download;
      copyLabel.textContent = labelCopy!;
      dialog.showModal();
      if (card.complete && card.naturalWidth) setState('ready');
    },
    destroy() {
      controller.abort();
      clearTimeout(copiedTimer);
      if (dialog.open) dialog.close();
    },
  };
}
