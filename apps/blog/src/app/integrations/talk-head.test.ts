import { describe, expect, it } from 'vitest';
import { talkHead, withTalkHead, type TalkInfo } from './talk-head';

const talk: TalkInfo = {
  slug: 'example-2026',
  title: { en: 'Context & "Agents"', ja: 'コンテキスト', zh: '上下文' },
  event: 'muShenzhen × AAIF',
  date: new Date('2026-12-12'),
  lang: 'zh',
  translations: ['en'],
};

const page = '<!doctype html><html><head><title>Deck</title></head><body></body></html>';

describe('talkHead', () => {
  it('points the default edition at the deck root and its card in the default blog locale', () => {
    const head = talkHead(talk, 'zh');
    expect(head).toContain('<meta property="og:url" content="https://stv.pm/talks/example-2026/">');
    expect(head).toContain('<link rel="canonical" href="https://stv.pm/talks/example-2026/">');
    expect(head).toContain('<meta property="og:image" content="https://stv.pm/blog/og/talks/example-2026.jpg">');
    expect(head).toContain('<meta property="og:title" content="上下文">');
    expect(head).toContain('<meta property="og:locale" content="zh_CN">');
    expect(head).toContain('<meta property="og:locale:alternate" content="en_US">');
    expect(head).not.toContain('ja_JP');
  });

  it('points a translation at its folder and card, and escapes attribute values', () => {
    const head = talkHead(talk, 'en');
    expect(head).toContain('<meta property="og:url" content="https://stv.pm/talks/example-2026/en/">');
    expect(head).toContain('<meta property="og:image" content="https://stv.pm/blog/en/og/talks/example-2026.jpg">');
    expect(head).toContain('<meta property="og:title" content="Context &amp; &quot;Agents&quot;">');
    expect(head).toContain('<meta name="description" content="muShenzhen × AAIF · December 12, 2026">');
  });
});

describe('withTalkHead', () => {
  it('puts the tags at the end of the head', () => {
    const html = withTalkHead(page, talk, 'zh', 'deck');
    expect(html.indexOf('og:title')).toBeGreaterThan(html.indexOf('<title>'));
    expect(html.indexOf('og:title')).toBeLessThan(html.indexOf('</head>'));
  });

  it('refuses a deck that declares its own preview tags', () => {
    const own = page.replace('</head>', '<meta property="og:title" content="x"></head>');
    expect(() => withTalkHead(own, talk, 'zh', 'deck')).toThrow(/talk\.yaml/);
  });

  it('refuses a page without a head', () => {
    expect(() => withTalkHead('<p>deck</p>', talk, 'zh', 'deck')).toThrow(/<\/head>/);
  });
});
