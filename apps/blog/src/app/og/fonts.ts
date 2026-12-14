import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import type { Font } from 'satori';
import subsetFont from 'subset-font';
import type { Locale } from '@shared/i18n';

/**
 * Faces for the card, the same the site sets type in. Each is a fontsource
 * package split into unicode subsets; a card only loads the subsets its text
 * touches, cut down to those glyphs and pinned to one instance of the
 * variable axes (satori renders variable fonts at their default instance).
 */
interface Face {
  package: string;
  file: (subset: string) => string;
  axes: Record<string, number>;
}

const fraunces = (axes: Record<string, number>): Face => ({
  package: '@fontsource-variable/fraunces',
  file: (subset) => `fraunces-${subset}-full-normal.woff2`,
  axes: { WONK: 0, ...axes },
});
const plex = (wght: number): Face => ({
  package: '@fontsource-variable/ibm-plex-sans',
  file: (subset) => `ibm-plex-sans-${subset}-wght-normal.woff2`,
  axes: { wght },
});
const notoSerifSc = (wght: number): Face => ({
  package: '@fontsource-variable/noto-serif-sc',
  file: (subset) => `noto-serif-sc-${subset}-wght-normal.woff2`,
  axes: { wght },
});
const notoSerifJp = (wght: number): Face => ({
  package: '@fontsource-variable/noto-serif-jp',
  file: (subset) => `noto-serif-jp-${subset}-wght-normal.woff2`,
  axes: { wght },
});
const notoSansSc = (wght: number): Face => ({
  package: '@fontsource-variable/noto-sans-sc',
  file: (subset) => `noto-sans-sc-${subset}-wght-normal.woff2`,
  axes: { wght },
});
const notoSansJp = (wght: number): Face => ({
  package: '@fontsource-variable/noto-sans-jp',
  file: (subset) => `noto-sans-jp-${subset}-wght-normal.woff2`,
  axes: { wght },
});

/** Latin faces first, then the locale's preferred CJK face with the other CJK face as fallback. */
export function rolesFor(locale: Locale): Record<Role, Face[]> {
  const serif = locale === 'ja' ? [notoSerifJp(500), notoSerifSc(500)] : [notoSerifSc(500), notoSerifJp(500)];
  const sans = (wght: number) => (locale === 'ja' ? [notoSansJp(wght), notoSansSc(wght)] : [notoSansSc(wght), notoSansJp(wght)]);
  return {
    /** Titles: the article title's settings (opsz 144, SOFT 40). */
    display: [fraunces({ opsz: 144, wght: 400, SOFT: 40 }), ...serif],
    label: [plex(500), ...sans(500)],
    /** Running text, such as a post's summary: the page's body weight. */
    body: [plex(400), ...sans(400)],
  };
}

export type Role = 'display' | 'label' | 'body';

const require = createRequire(import.meta.url);
const packageDir = (name: string) => dirname(require.resolve(`${name}/package.json`));

type Ranges = Array<[number, number]>;
const parseRanges = (spec: string): Ranges =>
  spec.split(',').map((part) => {
    const [from, to] = part.trim().replace(/^U\+/i, '').split('-');
    return [parseInt(from, 16), parseInt(to ?? from, 16)];
  });

const subsetsOf = new Map<string, Promise<Array<{ name: string; ranges: Ranges }>>>();
function subsets(pkg: string) {
  let pending = subsetsOf.get(pkg);
  if (!pending) {
    pending = readFile(join(packageDir(pkg), 'unicode.json'), 'utf8').then((json) =>
      Object.entries(JSON.parse(json) as Record<string, string>).map(([key, spec]) => ({
        name: key.replace(/^\[(\d+)\]$/, '$1'),
        ranges: parseRanges(spec),
      })),
    );
    subsetsOf.set(pkg, pending);
  }
  return pending;
}

const files = new Map<string, Promise<Buffer>>();
function fontFile(pkg: string, file: string) {
  const path = join(packageDir(pkg), 'files', file);
  let pending = files.get(path);
  if (!pending) {
    pending = readFile(path);
    files.set(path, pending);
  }
  return pending;
}

const covers = (ranges: Ranges, codePoint: number) => ranges.some(([from, to]) => codePoint >= from && codePoint <= to);

export interface LoadedFonts {
  fonts: Font[];
  /** A `font-family` per role, listing every subset font the role uses. */
  family: Record<Role, string>;
}

/** Fonts for the given text in each role. Throws on a character no face covers. */
export async function loadFonts(text: Partial<Record<Role, string>>, locale: Locale): Promise<LoadedFonts> {
  const roles = rolesFor(locale);
  const fonts: Font[] = [];
  const family = {} as Record<Role, string>;

  for (const role of Object.keys(roles) as Role[]) {
    const chars = [...new Set(text[role] ?? '')].filter((char) => !/[\n\r\t]/.test(char));
    const groups = new Map<string, { face: Face; subset: string; chars: string[] }>();
    for (const char of chars) {
      const codePoint = char.codePointAt(0)!;
      let placed = false;
      for (const face of roles[role]) {
        const subset = (await subsets(face.package)).find(({ ranges }) => covers(ranges, codePoint));
        if (!subset) continue;
        const key = `${face.package} ${subset.name}`;
        const group = groups.get(key) ?? { face, subset: subset.name, chars: [] };
        group.chars.push(char);
        groups.set(key, group);
        placed = true;
        break;
      }
      if (!placed) throw new Error(`og: no ${role} font covers "${char}" (U+${codePoint.toString(16).toUpperCase()})`);
    }

    const names: string[] = [];
    for (const [key, { face, subset, chars: groupChars }] of groups) {
      const name = `${role} ${key}`;
      const data = await subsetFont(await fontFile(face.package, face.file(subset)), groupChars.join(''), {
        targetFormat: 'sfnt',
        variationAxes: face.axes,
      });
      fonts.push({ name, data, weight: 400, style: 'normal' });
      names.push(JSON.stringify(name));
    }
    family[role] = names.join(', ');
  }
  return { fonts, family };
}
