import { encode } from 'uqr';
import type { Env } from '../env';
import { highlightUrl, passageOf, postUrl, type Anchor, type Locale } from '../domain/highlight';
import { CARD_LAYOUTS, quoteCard, type CardLayout, type QuoteKit } from '../domain/quote-card';
import { readSiteJson } from '../infrastructure/assets';
import { loadFonts } from '../infrastructure/google-fonts';
import { renderPng } from '../infrastructure/rasterize';
import { readPostText } from './post-text';

const KIT_PATH = '/blog/og/quote-kit.json';

export interface QuoteCardRequest {
  locale: Locale;
  layout: CardLayout;
  id: string;
  anchor: Anchor;
}

/** The card as PNG, or `undefined` when the post or the passage is not there. */
export async function renderQuoteCard(env: Env, origin: string, { locale, layout, id, anchor }: QuoteCardRequest): Promise<Uint8Array | undefined> {
  const [text, kit] = await Promise.all([readPostText(env, origin, id), readSiteJson<QuoteKit>(env, origin, KIT_PATH)]);
  if (!kit) throw new Error(`quote card: ${KIT_PATH} is missing from the build`);
  const passage = text && passageOf(text.blocks, anchor);
  if (!passage) return undefined;

  const title = text.title[locale];
  const { fonts, family } = await loadFonts(
    {
      display: `${passage.before}${passage.quote}${passage.after}…`,
      label: title,
    },
    locale,
  );
  const qr = layout === 'story' ? encode(highlightUrl(postUrl(locale, id), anchor), { ecc: 'M', border: 0 }).data : undefined;
  return renderPng(quoteCard({ layout, passage, title, kit, family, qr }), CARD_LAYOUTS[layout], fonts);
}
