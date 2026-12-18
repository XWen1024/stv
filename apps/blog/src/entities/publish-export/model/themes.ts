import type { WechatThemeId } from './types';

export interface WechatThemePalette {
  id: WechatThemeId;
  text: string;
  heading: string;
  muted: string;
  faint: string;
  accent: string;
  accentSoft: string;
  accentText: string;
  border: string;
  surface: string;
  codeBg: string;
  codeBorder: string;
  codeHeaderBg: string;
  inlineCodeBg: string;
  inlineCodeText: string;
  quoteBg: string;
  quoteBorder: string;
  calloutBg: string;
  calloutBorder: string;
  tableHeaderBg: string;
  tableStripeBg: string;
  markBg: string;
  shikiTheme: 'github-light' | 'vitesse-light';
}

/**
 * Curated sRGB hex/rgb palettes for WeChat Official Account inline CSS.
 * WeChat strips CSS custom properties, OKLCH, and color-mix(), so every color
 * is pre-resolved to plain hex/rgb values with >= 4.5:1 text contrast.
 */
export const WECHAT_THEMES: Record<WechatThemeId, WechatThemePalette> = {
  'navy-ink': {
    id: 'navy-ink',
    // Achromatic dark grays prevent WeChat mobile Dark Mode (data-darkmode-color) from preserving blue saturation and turning all body text bright blue.
    text: '#2c2c2c',
    heading: '#1a1a1a',
    muted: '#595959',
    faint: '#888888',
    accent: '#3f7ad4',
    accentSoft: '#eef4fc',
    accentText: '#2660b8',
    border: '#e5e7eb',
    surface: '#f7f7f8',
    codeBg: '#f7f7f8',
    codeBorder: '#e5e7eb',
    codeHeaderBg: '#efefef',
    inlineCodeBg: '#f2f3f5',
    inlineCodeText: '#2660b8',
    quoteBg: '#f7f7f8',
    quoteBorder: '#3f7ad4',
    calloutBg: '#f4f7fc',
    calloutBorder: '#3f7ad4',
    tableHeaderBg: '#f3f4f6',
    tableStripeBg: '#fafafa',
    markBg: '#e1ecfb',
    shikiTheme: 'github-light',
  },
  sunbeam: {
    id: 'sunbeam',
    text: '#262626',
    heading: '#141414',
    muted: '#595959',
    faint: '#8c8c8c',
    accent: '#b88600',
    accentSoft: '#fff7d6',
    accentText: '#8a6700',
    border: '#e5e3df',
    surface: '#f8f7f5',
    codeBg: '#f7f6f4',
    codeBorder: '#e5e3df',
    codeHeaderBg: '#efeeeb',
    inlineCodeBg: '#f2f1ee',
    inlineCodeText: '#8a6700',
    quoteBg: '#f8f7f5',
    quoteBorder: '#d4a100',
    calloutBg: '#fff9e6',
    calloutBorder: '#e6b800',
    tableHeaderBg: '#f4f3f0',
    tableStripeBg: '#fafafa',
    markBg: '#fff3c2',
    shikiTheme: 'vitesse-light',
  },
  editorial: {
    id: 'editorial',
    text: '#262626',
    heading: '#111111',
    muted: '#595959',
    faint: '#8c8c8c',
    accent: '#1f2329',
    accentSoft: '#f2f3f5',
    accentText: '#111111',
    border: '#e5e6eb',
    surface: '#f7f8fa',
    codeBg: '#f7f8fa',
    codeBorder: '#e5e6eb',
    codeHeaderBg: '#eff0f3',
    inlineCodeBg: '#f2f3f5',
    inlineCodeText: '#1f2329',
    quoteBg: '#fafafa',
    quoteBorder: '#262626',
    calloutBg: '#f7f8fa',
    calloutBorder: '#4e5969',
    tableHeaderBg: '#f2f3f5',
    tableStripeBg: '#fafafa',
    markBg: '#eceef2',
    shikiTheme: 'github-light',
  },
};
