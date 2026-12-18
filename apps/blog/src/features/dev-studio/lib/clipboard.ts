/**
 * Clipboard & download helpers tailored for WeChat MP Editor & Zhihu Editor.
 *
 * Uses the Async Clipboard API (`ClipboardItem` with `text/html` + `text/plain`)
 * first, and falls back to an offscreen `contenteditable` selection copy so
 * rich inline styles survive in every desktop browser.
 */

export async function copyRichHtml(html: string, plainText: string): Promise<'clipboard-api' | 'exec-command'> {
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof ClipboardItem !== 'undefined') {
    try {
      const item = new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([plainText], { type: 'text/plain' }),
      });
      await navigator.clipboard.write([item]);
      return 'clipboard-api';
    } catch {
      // Fall through to selection copy below (e.g., Safari restrictions or non-secure origin edge cases)
    }
  }

  const host = document.createElement('div');
  host.setAttribute('contenteditable', 'true');
  host.style.position = 'fixed';
  host.style.left = '-99999px';
  host.style.top = '0';
  host.style.opacity = '0';
  host.style.pointerEvents = 'none';
  host.style.color = '#2c2c2c';
  host.style.backgroundColor = 'transparent';
  host.innerHTML = html;
  document.body.appendChild(host);

  try {
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(host);
    selection?.removeAllRanges();
    selection?.addRange(range);
    const ok = document.execCommand('copy');
    selection?.removeAllRanges();
    if (!ok) throw new Error('execCommand copy returned false');
    return 'exec-command';
  } finally {
    host.remove();
  }
}

export async function copyPlainText(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.left = '-99999px';
  document.body.appendChild(textarea);
  textarea.select();
  try {
    document.execCommand('copy');
  } finally {
    textarea.remove();
  }
}

/**
 * Copies any image (data URL or same-origin URL) as a native `image/png` bitmap
 * to the system clipboard. Pasting a clipboard PNG directly into WeChat MP Editor
 * or Zhihu triggers their native image uploader with zero hotlink/CORS issues.
 */
export async function copyImageToClipboard(src: string): Promise<void> {
  if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
    throw new Error('Clipboard image API unavailable in this browser');
  }

  const pngBlob = await imageSrcToPngBlob(src);
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
}

export async function imageSrcToPngBlob(src: string): Promise<Blob> {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Failed to load image for PNG conversion'));
    img.src = src;
  });

  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  ctx.drawImage(img, 0, 0);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode PNG blob'));
    }, 'image/png');
  });
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadDataUrl(dataUrl: string, filename: string): void {
  const anchor = document.createElement('a');
  anchor.href = dataUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}
