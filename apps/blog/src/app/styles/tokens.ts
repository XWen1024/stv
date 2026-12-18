import foundation from '@stv/design/foundation.css?raw';
import palette from '@stv/design/navy-ink.css?raw';
import site from './tokens.css?raw';

/**
 * The design tokens as values, for output the browser does not style: the
 * Open Graph card and the giscus theme. Read from the same stylesheets the
 * site uses, so the two never drift.
 */
export type Scheme = 'light' | 'dark';
export type Tokens = Readonly<Record<string, string>>;

function block(css: string, selector: string): Record<string, string> {
  const normalized = css.replace(/\r\n/g, '\n');
  const start = normalized.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`tokens: no "${selector}" block`);
  const body = normalized.slice(normalized.indexOf('{', start) + 1, normalized.indexOf('}', start));
  const declarations: Record<string, string> = {};
  for (const match of body.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)) {
    declarations[match[1]] = match[2].replace(/\s+/g, ' ').trim();
  }
  return declarations;
}

function resolve(declarations: Record<string, string>): Tokens {
  const resolved: Record<string, string> = {};
  const value = (name: string, seen: string[]): string => {
    if (name in resolved) return resolved[name];
    if (seen.includes(name)) throw new Error(`tokens: --${[...seen, name].join(' → --')} is circular`);
    const raw = declarations[name];
    if (raw === undefined) throw new Error(`tokens: --${name} is not defined`);
    return (resolved[name] = raw.replace(/var\(--([\w-]+)\)/g, (_, ref: string) => value(ref, [...seen, name])));
  };
  for (const name of Object.keys(declarations)) value(name, []);
  return resolved;
}

const light = { ...block(foundation, ':root'), ...block(site, ':root'), ...block(palette, ':root,\n.light') };

export const tokens: Record<Scheme, Tokens> = {
  light: resolve(light),
  dark: resolve({ ...light, ...block(palette, '.dark') }),
};

/** A token's value, by name without the leading `--`. */
export function token(scheme: Scheme, name: string): string {
  const value = tokens[scheme][name];
  if (value === undefined) throw new Error(`tokens: --${name} is not defined`);
  return value;
}

export interface Color {
  r: number;
  g: number;
  b: number;
  alpha: number;
}

/** Parses the color syntaxes the tokens use: `#rgb`, `#rrggbb`, `rgb()` and `hsl()`. */
export function parseColor(value: string): Color {
  const hex = value.match(/^#([\da-f]{3}|[\da-f]{6})$/i);
  if (hex) {
    const digits = hex[1].length === 3 ? [...hex[1]].map((digit) => digit + digit).join('') : hex[1];
    const [r, g, b] = [0, 2, 4].map((at) => parseInt(digits.slice(at, at + 2), 16));
    return { r, g, b, alpha: 1 };
  }
  const fn = value.match(/^(rgb|hsl)a?\(\s*([^)]*)\)$/);
  if (!fn) throw new Error(`tokens: "${value}" is not a color`);
  const [channels, alphaPart] = fn[2].split('/');
  const [a, b, c] = channels.trim().split(/[\s,]+/).map((part) => parseFloat(part));
  const alpha = alphaPart === undefined ? 1 : parseFloat(alphaPart) * (alphaPart.includes('%') ? 0.01 : 1);
  if (fn[1] === 'rgb') return { r: a, g: b, b: c, alpha };
  const s = b / 100;
  const l = c / 100;
  const channel = (n: number) => {
    const k = (n + a / 30) % 12;
    return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return { r: channel(0), g: channel(8), b: channel(4), alpha };
}

export const rgba = ({ r, g, b, alpha }: Color) => `rgba(${r}, ${g}, ${b}, ${alpha})`;
