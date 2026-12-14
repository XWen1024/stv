/**
 * A QR code as an SVG document, one square per dark module, for the cards
 * the site draws (a post's share card at build time, a highlight's in the
 * Worker). `modules` is the encoder's matrix, row by row, without a quiet
 * zone; `color` is a hex color.
 */
export function qrSvg(modules: readonly (readonly boolean[])[], color: string): string {
  const count = modules.length;
  const path = modules.flatMap((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : ''))).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${count} ${count}" shape-rendering="crispEdges"><path d="${path}" fill="${color}"/></svg>`;
}
