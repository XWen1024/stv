/**
 * Fits embedded same-origin HTML documents to the article column. A document
 * designed wider than the column (a fixed 920px stage, say) renders at its own
 * width and is scaled down; the frame's height follows the content.
 */
export function fitEmbeds(root: ParentNode, openLabel: string): () => void {
  const observers: ResizeObserver[] = [];
  for (const frame of root.querySelectorAll<HTMLIFrameElement>('iframe[data-embed-frame]')) {
    const clip = frame.parentElement!;
    const viewport = frame.closest<HTMLElement>('.embed-viewport') ?? clip;
    const figure = viewport.closest<HTMLElement>('[data-embed]')!;
    if (figure.dataset.embed === 'local') addOpenLink(viewport, frame.src, openLabel);
    if (figure.dataset.embed === 'remote') {
      frame.addEventListener('load', () => frame.setAttribute('data-ready', ''), { once: true });
      continue;
    }

    const fit = () => {
      const doc = frame.contentDocument;
      if (!doc?.documentElement) return;
      const available = clip === viewport ? viewport.clientWidth - paddingX(viewport) : clip.clientWidth;
      frame.style.width = `${available}px`;
      // Overflow ends at the content's right edge; add the body's right padding
      // back so a centred stage keeps the margin it was designed with.
      const overflow = doc.documentElement.scrollWidth > doc.documentElement.clientWidth;
      const natural = overflow ? doc.documentElement.scrollWidth + parseFloat(getComputedStyle(doc.body).paddingRight) : available;
      const scale = available / natural;
      frame.style.width = `${natural}px`;
      frame.style.transform = scale < 1 ? `scale(${scale})` : '';
      const height = doc.documentElement.scrollHeight;
      frame.style.height = `${height}px`;
      frame.style.marginBottom = `${height * scale - height}px`;
      frame.style.marginRight = `${natural * scale - natural}px`;
    };

    const ready = () => {
      fit();
      frame.setAttribute('data-ready', '');
      const observer = new ResizeObserver(fit);
      observer.observe(viewport);
      observers.push(observer);
    };
    if (frame.contentDocument?.readyState === 'complete' && frame.contentDocument.URL !== 'about:blank') ready();
    else frame.addEventListener('load', ready, { once: true });
  }
  return () => observers.forEach((observer) => observer.disconnect());
}

function paddingX(element: HTMLElement): number {
  const style = getComputedStyle(element);
  return parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
}

function addOpenLink(viewport: HTMLElement, href: string, label: string) {
  if (viewport.querySelector('.embed-open')) return;
  const link = document.createElement('a');
  link.className = 'embed-open';
  link.href = href;
  link.target = '_blank';
  link.rel = 'noopener';
  link.ariaLabel = label;
  link.title = label;
  link.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>';
  viewport.append(link);
}
