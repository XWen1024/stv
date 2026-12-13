import satori from 'satori';
import sharp from 'sharp';
import { signatureArt } from '@shared/ui';
import { fitText, lineCount, type TextFit } from '@shared/lib';
import { parseColor, rgba, token, type Color } from '@app/styles/tokens';
import { OG_IMAGE_SIZE, type Card } from './card';
import { loadFonts, type LoadedFonts } from './fonts';
import background from './assets/background.jpg?inline';

/**
 * Renders a card as a JPEG. Text is laid out by satori; the signature and
 * the backdrop are a hand-written SVG underneath, and sharp rasterizes the
 * two together.
 *
 * A post is its cover, edge to edge. The title and signature sit at the
 * lower left on a dark scrim, so the picture stays the card and the type
 * still reads on a light cover. Site, page and talk cards have no cover: they
 * use the light scheme over a veiled photo, because link previews are shown
 * on surfaces the site does not control. A talk's card is a page card with
 * the event and date under the title.
 */
const { width: WIDTH, height: HEIGHT } = OG_IMAGE_SIZE;
const MARGIN_X = 64;
const MARGIN_Y = 72;
const COVER_BOTTOM = 52;
/** Title column. The rest of the width stays picture, where a cover's subject often sits. */
const COVER_TITLE_WIDTH = 760;

const SIGNATURE_SMALL = 40;
const SIGNATURE_LARGE = 180;
const SIGNATURE_ON_COVER = 36;

/** Opacity of the background veil over the photo, at the text side and the far side. */
const VEIL = { text: [0.82, 0.4], site: [0.5, 0.5] } satisfies Record<string, [number, number]>;

type Scheme = 'light' | 'dark';

const colorOf = (name: string, scheme: Scheme = 'light'): Color => parseColor(token(scheme, name));
const paint = (name: string, scheme: Scheme = 'light') => rgba(colorOf(name, scheme));
const fill = (name: string, scheme: Scheme = 'light') => {
  const { r, g, b, alpha } = colorOf(name, scheme);
  return `fill="rgb(${r},${g},${b})" fill-opacity="${alpha}"`;
};

const titleSizes = {
  post: { sizes: [52, 46, 40, 36], lines: 2 },
  page: { sizes: [104, 88, 76, 64], lines: 2 },
  /** Talk titles run long; the summary line takes the room of a smaller size. */
  talk: { sizes: [84, 72, 62, 54], lines: 3 },
};
const TALK_SUMMARY_SIZE = 30;

/** One line when a readable size allows it, so a short title does not break mid-word. */
function postTitleFit(text: string, width: number): TextFit {
  const single = [52, 48, 44, 40].find((size) => lineCount(text, size, width) <= 1);
  if (single) return { size: single, lines: 1 };
  return fitText(text, width, titleSizes.post);
}

/** A React element as a plain object, which satori takes without React. */
type Node = {
  type: string;
  key: null;
  props: {
    style?: Record<string, unknown>;
    src?: string;
    width?: number;
    height?: number;
    children?: Node | string | Array<Node | string>;
  };
};
const div = (style: Record<string, unknown>, children?: Node['props']['children']): Node => ({
  type: 'div',
  key: null,
  props: { style: { display: 'flex', ...style }, children },
});

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

function title(text: string, fit: TextFit, card: Card, fonts: LoadedFonts, width: number, scheme: Scheme = 'light'): Node {
  const shadow = colorOf('substrate');
  return div(
    {
      display: 'block',
      width,
      fontFamily: fonts.family.display,
      fontSize: fit.size,
      lineHeight: 1.12,
      letterSpacing: card.locale === 'en' ? -0.025 * fit.size : 0,
      color: paint('foreground', scheme),
      lineClamp: fit.lines,
      ...(scheme === 'dark' ? { textShadow: `0 1px 2px rgba(${shadow.r},${shadow.g},${shadow.b},0.7)` } : {}),
    },
    text,
  );
}

/** The signature as an image, so it stacks with the title instead of being placed by hand. */
function signatureImage(height: number): Node {
  const width = Math.round((height * signatureArt.width) / signatureArt.height);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${signatureArt.width} ${signatureArt.height}"><path d="${signatureArt.ink}" ${fill('foreground', 'dark')}/><path d="${signatureArt.heart}" ${fill('signature-heart')}/></svg>`;
  const src = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
  return { type: 'img', key: null, props: { src, width, height, style: { width, height } } };
}

/** The event and date under a talk's title, in the interface face. */
function summary(text: string, fonts: LoadedFonts): Node {
  return div(
    {
      display: 'block',
      fontFamily: fonts.family.label,
      fontSize: TALK_SUMMARY_SIZE,
      lineHeight: 1.3,
      color: paint('muted-foreground'),
    },
    text,
  );
}

function textLayer(card: Card, fonts: LoadedFonts): Node[] {
  if (card.kind === 'site') return [];
  if (card.kind === 'talk') {
    const width = WIDTH - 2 * MARGIN_X - 120;
    return [
      div({ position: 'absolute', left: MARGIN_X, top: 0, height: HEIGHT, flexDirection: 'column', justifyContent: 'center', gap: 28 }, [
        title(card.title, fitText(card.title, width, titleSizes.talk), card, fonts, width),
        summary(card.summary, fonts),
      ]),
    ];
  }
  if (card.kind === 'page') {
    const width = WIDTH - 2 * MARGIN_X - 120;
    return [
      div({ position: 'absolute', left: MARGIN_X, top: 0, height: HEIGHT, flexDirection: 'column', justifyContent: 'center' }, [
        title(card.title, fitText(card.title, width, titleSizes.page), card, fonts, width),
      ]),
    ];
  }
  return [
    div(
      {
        position: 'absolute',
        left: MARGIN_X,
        bottom: COVER_BOTTOM,
        width: COVER_TITLE_WIDTH,
        flexDirection: 'column',
        alignItems: 'flex-start',
        gap: 18,
      },
      [
        signatureImage(SIGNATURE_ON_COVER),
        title(card.title, postTitleFit(card.title, COVER_TITLE_WIDTH), card, fonts, COVER_TITLE_WIDTH, 'dark'),
      ],
    ),
  ];
}

const signatureBox = (card: Card): Box => {
  const height = card.kind === 'site' ? SIGNATURE_LARGE : SIGNATURE_SMALL;
  const width = (height * signatureArt.width) / signatureArt.height;
  return card.kind === 'site'
    ? { x: (WIDTH - width) / 2, y: (HEIGHT - height) / 2, width, height }
    : { x: MARGIN_X, y: MARGIN_Y, width, height };
};

function signature(card: Card): string {
  const box = signatureBox(card);
  const scale = box.height / signatureArt.height;
  return `<g transform="translate(${box.x} ${box.y}) scale(${scale})">
    <path d="${signatureArt.ink}" ${fill('foreground')}/>
    <path d="${signatureArt.heart}" ${fill('signature-heart')}/>
  </g>`;
}

/**
 * The photo under a veil of the page background, heavier where text sits so
 * the title keeps its contrast. Posts do not use it: the cover is the card.
 */
function backdrop(card: Card): string {
  const [textSide, farSide] = card.kind === 'site' ? VEIL.site : VEIL.text;
  return `<defs>
    <linearGradient id="og-veil" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="${paint('background')}" stop-opacity="${textSide}"/>
      <stop offset="1" stop-color="${paint('background')}" stop-opacity="${farSide}"/>
    </linearGradient>
  </defs>
  <image href="${background}" width="${WIDTH}" height="${HEIGHT}" preserveAspectRatio="xMidYMid slice"/>
  <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#og-veil)"/>`;
}

/** The cover, full-bleed, with a scrim gathered at the lower left where the title sits. */
async function coverBackdrop(cover: Buffer): Promise<string> {
  const image = await sharp(cover).resize(WIDTH, HEIGHT, { fit: 'cover', position: 'centre' }).jpeg({ quality: 90, mozjpeg: true }).toBuffer();
  const { r, g, b } = colorOf('substrate');
  const scrim = `rgb(${r},${g},${b})`;
  return `<defs>
    <radialGradient id="og-scrim" cx="0" cy="1" r="0.95" gradientUnits="objectBoundingBox">
      <stop offset="0" stop-color="${scrim}" stop-opacity="0.94"/>
      <stop offset="0.42" stop-color="${scrim}" stop-opacity="0.78"/>
      <stop offset="0.72" stop-color="${scrim}" stop-opacity="0.28"/>
      <stop offset="1" stop-color="${scrim}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <image href="data:image/jpeg;base64,${image.toString('base64')}" width="${WIDTH}" height="${HEIGHT}" preserveAspectRatio="xMidYMid slice"/>
  <rect width="${WIDTH}" height="${HEIGHT}" fill="url(#og-scrim)"/>`;
}

async function decor(card: Card): Promise<string> {
  const layers = [card.kind === 'post' ? await coverBackdrop(card.cover) : backdrop(card)];
  if (card.kind !== 'post') layers.push(signature(card));
  return layers.join('\n');
}

function cardText(card: Card): Parameters<typeof loadFonts>[0] {
  switch (card.kind) {
    case 'site':
      return {};
    case 'page':
      return { display: card.title };
    case 'post':
      return { display: card.title };
    case 'talk':
      return { display: card.title, label: card.summary };
  }
}

export async function renderOgImage(card: Card): Promise<Buffer> {
  const fonts = await loadFonts(cardText(card), card.locale);
  const text = await satori(div({ position: 'relative', width: WIDTH, height: HEIGHT }, textLayer(card, fonts)), {
    width: WIDTH,
    height: HEIGHT,
    fonts: fonts.fonts,
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}">
    ${await decor(card)}
    ${text}
  </svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 90, mozjpeg: true }).toBuffer();
}
