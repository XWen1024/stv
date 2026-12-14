import satori from 'satori';
import sharp from 'sharp';
import { encode } from 'uqr';
import { postPath, type Post } from '@entities/post';
import { site } from '@shared/config';
import { localizePath, type Locale } from '@shared/i18n';
import { lineCount, qrSvg } from '@shared/lib';
import { token } from '@app/styles/tokens';
import { readCover } from './card';
import { div, img, paint, signatureImage, svgData, type Node } from './draw';
import { loadFonts } from './fonts';

/**
 * A post's portrait share card, the image its share button offers to save:
 * the cover, the title in the display face and the summary, then under a
 * rule the signature and a QR code back to the post. Its size,
 * margins and footer are a highlight's portrait card's (drawn by the Worker,
 * `worker/domain/quote-card.ts`), so the two read as one set. Light scheme:
 * a saved image leaves the page.
 */
export const STORY_IMAGE_SIZE = { width: 1080, height: 1440 } as const;

const { width: WIDTH, height: HEIGHT } = STORY_IMAGE_SIZE;
const MARGIN = 96;
const INNER = WIDTH - 2 * MARGIN;
/** The cover keeps the article page's 16:9 and its rounded corners. */
const COVER = { width: INNER, height: Math.round((INNER * 9) / 16), radius: 28, gap: 56 };
const TITLE = { sizes: [92, 80, 72, 64, 56], lines: 3, lineHeight: 1.18 };
const SUMMARY = { sizes: [44, 40, 38], lineHeight: 1.52, gap: 32, minLines: 2 };
const FOOTER = { padding: 40, signature: 84, qr: 176, gap: 48 };
/** Room between the text and the footer's rule. */
const TEXT_BOTTOM_GAP = 40;

const TEXT_TOP = MARGIN + COVER.height + COVER.gap;
const TEXT_HEIGHT = HEIGHT - MARGIN - FOOTER.qr - FOOTER.padding - TEXT_BOTTOM_GAP - TEXT_TOP;

async function cover(post: Post): Promise<Node> {
  const image = await sharp(await readCover(post))
    .resize(COVER.width, COVER.height, { fit: 'cover', position: 'centre' })
    .jpeg({ quality: 90, mozjpeg: true })
    .toBuffer();
  return div({ position: 'absolute', left: MARGIN, top: MARGIN, width: COVER.width, height: COVER.height }, [
    img(`data:image/jpeg;base64,${image.toString('base64')}`, COVER.width, COVER.height, { borderRadius: COVER.radius }),
    // The page's image outline, so a pale cover keeps its edge on the paper.
    div({ position: 'absolute', inset: 0, borderRadius: COVER.radius, border: `2px solid ${paint('image-outline')}` }),
  ]);
}

/**
 * The title at the largest size that fits, and as many lines of the summary
 * as the room left holds. Lines are counted an em short of the column: the
 * estimate does not know which characters may not start or end a line.
 */
function text(title: string, summary: string, locale: Locale, family: Record<'display' | 'body', string>): Node {
  const minSummaryHeight = SUMMARY.minLines * SUMMARY.sizes.at(-1)! * SUMMARY.lineHeight;
  const titleFits = (size: number) => {
    const lines = lineCount(title, size, INNER);
    if (lines > TITLE.lines) return false;
    return TEXT_HEIGHT - lines * size * TITLE.lineHeight - SUMMARY.gap >= minSummaryHeight;
  };
  const titleSize = TITLE.sizes.find(titleFits) ?? TITLE.sizes.at(-1)!;
  const titleLines = Math.min(lineCount(title, titleSize, INNER), TITLE.lines);
  const titleHeight = titleLines * titleSize * TITLE.lineHeight;
  const available = TEXT_HEIGHT - titleHeight - SUMMARY.gap;
  const capacity = (size: number) => Math.floor(available / (size * SUMMARY.lineHeight));
  const summaryFits = (size: number) => lineCount(summary, size, INNER) <= capacity(size);
  const summarySize = SUMMARY.sizes.find(summaryFits) ?? SUMMARY.sizes.at(-1)!;
  const summaryLines = capacity(summarySize);
  return div(
    {
      position: 'absolute',
      left: MARGIN,
      top: TEXT_TOP,
      width: INNER,
      height: TEXT_HEIGHT,
      flexDirection: 'column',
      justifyContent: 'center',
      overflow: 'hidden',
    },
    [
      div(
        {
          display: 'block',
          fontFamily: family.display,
          fontSize: titleSize,
          lineHeight: TITLE.lineHeight,
          letterSpacing: locale === 'en' ? -0.025 * titleSize : 0,
          color: paint('foreground'),
          lineClamp: TITLE.lines,
        },
        title,
      ),
      ...(summaryLines > 0
        ? [
            div(
              {
                display: 'block',
                marginTop: SUMMARY.gap,
                fontFamily: family.body,
                fontSize: summarySize,
                lineHeight: SUMMARY.lineHeight,
                color: paint('muted-foreground'),
                lineClamp: summaryLines,
              },
              summary,
            ),
          ]
        : []),
    ],
  );
}

function footer(url: string): Node {
  const qr = encode(url, { ecc: 'M', border: 0 }).data;
  return div(
    {
      position: 'absolute',
      left: MARGIN,
      right: MARGIN,
      bottom: MARGIN,
      paddingTop: FOOTER.padding,
      borderTop: `2px solid ${paint('border')}`,
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: FOOTER.gap,
    },
    [
      signatureImage(FOOTER.signature, 'light'),
      img(svgData(qrSvg(qr, token('light', 'foreground'))), FOOTER.qr, FOOTER.qr),
    ],
  );
}

export async function renderPostStory(post: Post, locale: Locale): Promise<Buffer> {
  const title = post.data.title[locale];
  const summary = post.data.summary[locale];
  const url = new URL(localizePath(locale, postPath(post.id)), site.url).href;
  // A clamped title or summary ends in an ellipsis, which the subset fonts must carry.
  const fonts = await loadFonts({ display: `${title}…`, body: `${summary}…`, }, locale);
  const svg = await satori(
    div({ position: 'relative', width: WIDTH, height: HEIGHT, backgroundColor: paint('background') }, [
      await cover(post),
      text(title, summary, locale, fonts.family),
      footer(url),
    ]),
    { width: WIDTH, height: HEIGHT, fonts: fonts.fonts },
  );
  return sharp(Buffer.from(svg)).jpeg({ quality: 88, mozjpeg: true }).toBuffer();
}
