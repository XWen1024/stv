import { highlightUrl, quoteCardPath, type Anchor } from '@entities/highlight';
import type { Shareable } from '@shared/lib';

export interface PassageShareContext {
  postId: string;
  /** The locale's blog base, `/blog` or `/blog/en`, which the card's words follow. */
  localeBase: string;
}

/**
 * What the share dialog offers for a passage: its portrait card, drawn by
 * the Worker, and a link that opens the post with the passage marked and
 * previews as the passage's card.
 */
export function passageShare({ postId, localeBase }: PassageShareContext, anchor: Anchor, quote: string): Shareable {
  return {
    card: quoteCardPath(localeBase, 'story', postId, anchor),
    alt: quote,
    download: `${postId}-${anchor.start.block}-${anchor.start.offset}.png`,
    link: highlightUrl(new URL(location.pathname, location.origin).href, anchor),
  };
}
