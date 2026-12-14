import { signatureArt } from '@shared/ui';
import { parseColor, rgba, token, type Color, type Scheme } from '@app/styles/tokens';

/** Pieces both card renderers draw with: the Open Graph cards and a post's portrait share card. */

export const colorOf = (name: string, scheme: Scheme = 'light'): Color => parseColor(token(scheme, name));
export const paint = (name: string, scheme: Scheme = 'light') => rgba(colorOf(name, scheme));
/** A color as SVG fill attributes; SVG takes the alpha separately. */
export const fill = (name: string, scheme: Scheme = 'light') => {
  const { r, g, b, alpha } = colorOf(name, scheme);
  return `fill="rgb(${r},${g},${b})" fill-opacity="${alpha}"`;
};

/** A React element as a plain object, which satori takes without React. */
export type Node = {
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

export const div = (style: Record<string, unknown>, children?: Node['props']['children']): Node => ({
  type: 'div',
  key: null,
  props: { style: { display: 'flex', ...style }, children },
});

export const img = (src: string, width: number, height: number, style: Record<string, unknown> = {}): Node => ({
  type: 'img',
  key: null,
  props: { src, width, height, style: { width, height, ...style } },
});

export const svgData = (svg: string) => `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;

/**
 * The signature as an image, so it stacks with the text beside it instead
 * of being placed by hand. The ink takes the scheme's text color; the heart
 * keeps its own.
 */
export function signatureImage(height: number, scheme: Scheme): Node {
  const width = Math.round((height * signatureArt.width) / signatureArt.height);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${signatureArt.width} ${signatureArt.height}"><path d="${signatureArt.ink}" ${fill('foreground', scheme)}/><path d="${signatureArt.heart}" ${fill('signature-heart')}/></svg>`;
  return img(svgData(svg), width, height);
}
