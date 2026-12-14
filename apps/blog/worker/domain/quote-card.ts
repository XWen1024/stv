/**
 * The highlight card: the quoted passage in the display face, the words
 * around it fading out above and below, and whose post it is. Two layouts:
 * `og`, the link preview, and `story`, the portrait card a reader saves,
 * which also carries a QR code back to the passage. Pure: returns the tree
 * satori lays out.
 */
import { qrSvg } from '../../src/shared/lib/qr';
import { breakUnits, charsForLines, lineCount } from '../../src/shared/lib/text-fit';
import type { Passage, QuoteCardLayout } from './highlight';

export const CARD_LAYOUTS = {
  og: { width: 1200, height: 630 },
  story: { width: 1080, height: 1440 },
} as const satisfies Record<QuoteCardLayout, { width: number; height: number }>;

export type CardLayout = QuoteCardLayout;

export const isCardLayout = (value: string): value is CardLayout => value in CARD_LAYOUTS;

/** What the build publishes for the card (`/blog/og/quote-kit.json`). */
export interface QuoteKit {
  colors: Record<'background' | 'foreground' | 'muted-foreground' | 'faint' | 'border' | 'signature-heart', string>;
  signature: { width: number; height: number; ink: string; heart: string };
  author: string;
  host: string;
}

export interface CardInput {
  layout: CardLayout;
  passage: Passage;
  title: string;
  kit: QuoteKit;
  /** `font-family` lists for the two roles, naming the fonts the renderer loaded. */
  family: { display: string; label: string };
  /** Modules of the QR code, row by row; the story card only. */
  qr?: boolean[][];
}

/** A React element as a plain object, which satori takes without React. */
export type CardNode = { type: string; key: null; props: Record<string, unknown> & { style?: Record<string, unknown>; children?: unknown } };

const node = (type: string, style: Record<string, unknown>, children?: unknown, props: Record<string, unknown> = {}): CardNode => ({
  type,
  key: null,
  props: { ...props, style, children },
});
const div = (style: Record<string, unknown>, children?: unknown) => node('div', { display: 'flex', ...style }, children);
const span = (style: Record<string, unknown>, text: string) => node('span', style, text);
const img = (src: string, width: number, height: number) => node('img', { width, height }, undefined, { src, width, height });

const LINE_HEIGHT = 1.6;

/** Per layout: page margin, the quote's box and sizes, the footer. */
const SPEC = {
  og: { margin: 72, top: 140, bottom: 140, sizes: [52, 46, 42, 38, 34], label: 22 },
  story: { margin: 96, top: 200, bottom: 400, sizes: [64, 58, 52, 46, 42, 38], label: 28 },
} as const;

/** Lines of surrounding text shown on each side of the quote. */
const CONTEXT_LINES = 1.4;
const FADE = 0.38;

interface QuoteFit {
  size: number;
  quote: string;
  before: string;
  after: string;
}

function fitQuote(passage: Passage, width: number, height: number, sizes: readonly number[]): QuoteFit {
  const capacity = (size: number) => Math.floor(height / (size * LINE_HEIGHT));
  const fits = (size: number) => lineCount(passage.quote, size, width) <= capacity(size) - 2;
  const size = sizes.find(fits) ?? sizes.at(-1)!;
  const quote = fits(size)
    ? passage.quote
    : `${charsForLines(passage.quote, size, width, Math.max(1, capacity(size) - 2) - 0.2, 'start').trimEnd()}…`;
  return {
    size,
    quote,
    before: passage.before && charsForLines(passage.before, size, width, CONTEXT_LINES, 'end'),
    after: passage.after && charsForLines(passage.after, size, width, CONTEXT_LINES, 'start'),
  };
}

function svgData(svg: string): string {
  let binary = '';
  for (const byte of new TextEncoder().encode(svg)) binary += String.fromCharCode(byte);
  return `data:image/svg+xml;base64,${btoa(binary)}`;
}

function signature(kit: QuoteKit, height: number): CardNode {
  const { width: w, height: h, ink, heart } = kit.signature;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><path d="${ink}" fill="${kit.colors.foreground}"/><path d="${heart}" fill="${kit.colors['signature-heart']}"/></svg>`;
  return img(svgData(svg), Math.round((height * w) / h), height);
}

function qrCode(modules: boolean[][], size: number, kit: QuoteKit): CardNode {
  return img(svgData(qrSvg(modules, kit.colors.foreground)), size, size);
}

/** A `#rgb` or `#rrggbb` color at an opacity; the palette writes its plain colors in hex. */
function withAlpha(color: string, alpha: number): string {
  const hex = color.match(/^#([\da-f]{3}|[\da-f]{6})$/i)?.[1];
  if (!hex) throw new Error(`quote card: expected a hex color, got "${color}"`);
  const full = hex.length === 3 ? [...hex].map((digit) => digit + digit).join('') : hex;
  const [r, g, b] = [0, 2, 4].map((at) => parseInt(full.slice(at, at + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * A band of the background fading out over an edge of the quote. It fades
 * to the background at no opacity, not to `transparent`, which the
 * rasterizer blends through black.
 */
function fade(kit: QuoteKit, edge: 'top' | 'bottom', size: number): CardNode {
  const direction = edge === 'top' ? 'to bottom' : 'to top';
  return div({
    position: 'absolute',
    left: 0,
    right: 0,
    [edge]: 0,
    height: size * LINE_HEIGHT * 1.2,
    backgroundImage: `linear-gradient(${direction}, ${kit.colors.background}, ${withAlpha(kit.colors.background, 0)})`,
  });
}

/**
 * Text in runs of different colors, set as one paragraph. The satori the
 * Worker runs lays out a box's children as flex items, not inline runs, so
 * every unit a line may break between is its own item in a wrapping row.
 */
function paragraph(runs: Array<{ text: string; style: Record<string, unknown> }>, style: Record<string, unknown>): CardNode {
  const items = runs.flatMap(({ text, style: runStyle }) =>
    breakUnits(text).map((unit) =>
      unit === '\n' ? div({ width: '100%', height: 0 }) : span({ ...runStyle, whiteSpace: 'pre' }, unit),
    ),
  );
  return div({ flexWrap: 'wrap', alignItems: 'baseline', ...style }, items);
}

function quoteBlock(input: CardInput, width: number, height: number): CardNode {
  const { kit, passage, family } = input;
  const fit = fitQuote(passage, width, height, SPEC[input.layout].sizes);
  const faint = { color: kit.colors.faint, opacity: FADE };
  const runs = [
    { text: fit.before, style: faint },
    { text: fit.quote, style: {} },
    { text: fit.after, style: faint },
  ].filter(({ text }) => text);
  return div({ position: 'relative', width, height, flexDirection: 'column', justifyContent: 'center', overflow: 'hidden' }, [
    paragraph(runs, { width, fontFamily: family.display, fontSize: fit.size, lineHeight: LINE_HEIGHT, color: kit.colors.foreground }),
    ...(fit.before ? [fade(kit, 'top', fit.size)] : []),
    ...(fit.after ? [fade(kit, 'bottom', fit.size)] : []),
  ]);
}

export function quoteCard(input: CardInput): CardNode {
  const { layout, kit, family, title } = input;
  const { width, height } = CARD_LAYOUTS[layout];
  const spec = SPEC[layout];
  const inner = width - 2 * spec.margin;
  const label = { fontFamily: family.label, fontSize: spec.label, lineHeight: 1.4, color: kit.colors['muted-foreground'] };
  const page = { width, height, backgroundColor: kit.colors.background, position: 'relative' };
  const quote = div({ position: 'absolute', left: spec.margin, top: spec.top }, [quoteBlock(input, inner, height - spec.top - spec.bottom)]);

  if (layout === 'og') {
    return div(page, [
      div({ position: 'absolute', left: spec.margin, top: 64 }, [signature(kit, 36)]),
      quote,
      div({ position: 'absolute', left: spec.margin, right: spec.margin, bottom: 60, ...label }, [
        div({ display: 'block', lineClamp: 1 }, title),
      ]),
    ]);
  }

  const qrSize = 176;
  return div(page, [
    quote,
    div(
      {
        position: 'absolute',
        left: spec.margin,
        right: spec.margin,
        bottom: spec.margin,
        paddingTop: 56,
        borderTop: `2px solid ${kit.colors.border}`,
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        gap: 48,
      },
      [
        div({ flexDirection: 'column', gap: 24, flex: 1 }, [
          signature(kit, 80),
          div({ display: 'block', ...label, color: kit.colors.foreground, lineClamp: 2 }, title),
        ]),
        ...(input.qr ? [qrCode(input.qr, qrSize, kit)] : []),
      ],
    ),
  ]);
}
