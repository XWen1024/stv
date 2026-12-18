import { describe, expect, it } from 'vitest';
import { compilePostExport, normalizeZhihuLanguage, WECHAT_THEMES, type CompileContext } from '../index';

describe('normalizeZhihuLanguage', () => {
  it('maps common Markdown fence languages to official Zhihu lang IDs', () => {
    expect(normalizeZhihuLanguage('javascript')).toBe('js');
    expect(normalizeZhihuLanguage('tsx')).toBe('ts');
    expect(normalizeZhihuLanguage('jsx')).toBe('js');
    expect(normalizeZhihuLanguage('py')).toBe('python');
    expect(normalizeZhihuLanguage('c++')).toBe('cpp');
    expect(normalizeZhihuLanguage('sh')).toBe('bash');
    expect(normalizeZhihuLanguage('yml')).toBe('yaml');
    expect(normalizeZhihuLanguage('python')).toBe('python');
    expect(normalizeZhihuLanguage('unknown-lang')).toBe('text');
    expect(normalizeZhihuLanguage('')).toBe('');
  });
});

const baseContext: CompileContext = {
  slug: 'sample-post',
  title: { zh: '测试文章标题', en: 'Sample Title', ja: 'サンプル' },
  summary: { zh: '这是一段测试摘要。', en: 'Summary', ja: '要約' },
  date: '2026-09-01',
  lang: 'zh',
  draft: false,
  detailsAltered: true,
  aiAssisted: true,
  canonicalUrl: 'https://stv.pm/blog/posts/sample-post/',
  cover: {
    relativePath: './cover.png',
    filename: 'cover.png',
    width: 1200,
    height: 630,
    bytes: 120_000,
    format: 'png',
    previewUrl: '/__studio/api/asset/sample-post/cover.png',
  },
  localImages: {
    'diagram.png': {
      relativePath: './diagram.png',
      filename: 'diagram.png',
      width: 960,
      height: 540,
      bytes: 80_000,
      format: 'png',
      previewUrl: '/__studio/api/asset/sample-post/diagram.png',
    },
  },
  glossary: {
    rag: {
      id: 'rag',
      term: { zh: '检索增强生成', en: 'RAG', ja: 'RAG' },
      definition: { zh: '先检索再生成。', en: 'Retrieve then generate.', ja: '検索して生成。' },
      source: 'https://en.wikipedia.org/wiki/Retrieval-augmented_generation',
    },
  },
  linkPreviews: {
    'https://example.com/guide': {
      url: 'https://example.com/guide',
      title: 'Example Guide',
      description: 'Concise engineering guide.',
    },
  },
  xPosts: {},
};

describe('compilePostExport', () => {
  it('wraps WeChat list items in <section> instead of <p> and converts external links to footnotes', async () => {
    const md = [
      '## 第一节',
      '',
      '这里有[外部链接](https://example.com/doc)和[站内文章](/posts/other-post)以及 :term[RAG]{#rag}。',
      '',
      '1. <b>第一项</b>：保留加粗',
      '2. 第二项内容',
    ].join('\n');

    const result = await compilePostExport(md, baseContext, {
      footnoteExternalLinks: true,
      expandGlossaryTerms: true,
    });

    // WeChat list items must wrap content in <section>, never <p> inside <li>
    expect(result.wechatHtml).toMatch(/<li[^>]*><section[^>]*>/);
    expect(result.wechatHtml).not.toMatch(/<li[^>]*><p\b/);
    // External links become numbered footnotes + reference section
    expect(result.wechatHtml).toContain('参考链接与注释');
    expect(result.wechatHtml).toContain('https://example.com/doc');
    expect(result.wechatHtml).toContain('https://stv.pm/blog/posts/other-post/');
    expect(result.wechatHtml).toContain('先检索再生成。');
    expect(result.stats.footnotes).toBe(3);

    // Zhihu uses native <sup data-draft-type="reference"> for expanded glossary terms and preserves links
    expect(result.zhihuHtml).toContain('href="https://example.com/doc"');
    expect(result.zhihuHtml).toContain('href="https://stv.pm/blog/posts/other-post/"');
    expect(result.zhihuHtml).toContain('data-draft-type="reference"');
  });

  it('preserves exact LaTeX inner whitespace for Zhihu eeimg formulas and registers formulas for WeChat', async () => {
    const md = [
      '行内公式 $E=mc^2$ 与块级公式：',
      '',
      '$$ \\eta = \\frac{t_s}{t_s + 2t_p} $$',
    ].join('\n');

    const result = await compilePostExport(md, baseContext);

    expect(result.formulas).toHaveLength(2);
    expect(result.formulas[0]).toEqual({ id: 'math:1', tex: 'E=mc^2', display: false });
    expect(result.formulas[1]).toEqual({ id: 'math:2', tex: ' \\eta = \\frac{t_s}{t_s + 2t_p} ', display: true });

    // Zhihu eeimg spec: inline eeimg="1", display eeimg="2", exact spaces encoded as %20
    expect(result.zhihuHtml).toContain('eeimg="1" src="//www.zhihu.com/equation?tex=E%3Dmc%5E2" alt="E=mc^2"');
    expect(result.zhihuHtml).toContain('eeimg="2" src="//www.zhihu.com/equation?tex=%20%5Ceta%20%3D%20%5Cfrac%7Bt_s%7D%7Bt_s%20%2B%202t_p%7D%20"');
    expect(result.zhihuHtml).toContain('alt=" \\eta = \\frac{t_s}{t_s + 2t_p} "');

    // WeChat embeds hydration hooks
    expect(result.wechatHtml).toContain('data-studio-math="math:1"');
    expect(result.wechatHtml).toContain('data-studio-math="math:2"');
  });

  it('formats WeChat code blocks with inline Shiki spans, preserved spaces, and Zhihu <pre lang>', async () => {
    const md = ['```typescript', 'function add(a: number) {', '  return a + 1;', '}', '```'].join('\n');
    const result = await compilePostExport(md, baseContext, { showMacCodeBar: true });

    // WeChat: inline colors (no var(--shiki-*)), &nbsp; indentation, <br/> line breaks
    expect(result.wechatHtml).not.toContain('--shiki-');
    expect(result.wechatHtml).toContain('&nbsp;&nbsp;');
    expect(result.wechatHtml).toContain('<br/>');
    expect(result.wechatHtml).toContain('#ff5f56');

    // Zhihu: <pre lang="ts"> with raw escaped code, never <pre><code>
    expect(result.zhihuHtml).toContain('<pre lang="ts">function add(a: number) {\n  return a + 1;\n}</pre>');
    expect(result.zhihuHtml).not.toContain('<pre lang="ts"><code>');
  });

  it('extracts <figure class="fig"> diagrams and tables per platform rules', async () => {
    const md = [
      '<figure class="fig" id="fig-funnel">',
      '<div class="fig-canvas" style="--fw:960;--fh:300" role="img" aria-label="漏斗图"></div>',
      '<figcaption>图 1：漏斗说明</figcaption>',
      '</figure>',
      '',
      '| 列 A | 列 B |',
      '| --- | --- |',
      '| **值 1** | 值 2 |',
      '',
      '::bookmark{href="https://example.com/guide"}',
    ].join('\n');

    const result = await compilePostExport(md, baseContext);

    const figAsset = result.assets.find((a) => a.id === 'fig:fig-funnel');
    expect(figAsset).toBeDefined();
    expect(figAsset?.kind).toBe('figure');
    expect(figAsset?.caption).toBe('图 1：漏斗说明');

    // Zhihu table: data-draft-type="table", <tbody> only, plain text inside cells
    expect(result.zhihuHtml).toContain('data-draft-type="table"');
    expect(result.zhihuHtml).not.toContain('<thead>');
    expect(result.zhihuHtml).toContain('<td>值 1</td>');

    // Zhihu bookmark: block-level link-card (not wrapped in <p>)
    expect(result.zhihuHtml).toContain('data-draft-type="link-card"');
    expect(result.zhihuHtml).toContain('data-draft-title="Example Guide"');
  });

  it('emits diagnostics for remote images and oversized titles', async () => {
    const md = '![远程图](https://img-blog.csdnimg.cn/test.png)';
    const result = await compilePostExport(md, {
      ...baseContext,
      title: { ...baseContext.title, zh: '超'.repeat(70) },
    });

    expect(result.diagnostics.some((d) => d.code === 'WECHAT_TITLE_TOO_LONG')).toBe(true);
    expect(result.diagnostics.some((d) => d.code === 'REMOTE_IMAGES_HOTLINK')).toBe(true);
  });

  it('renders rich X post cards with avatar, quoted tweet, media, and registers local HTML embeds', async () => {
    const md = [
      '::embed{src="https://x.com/Stv_Lynn/status/2119698589849161814"}',
      '',
      '::embed{src="./arion-0-1-4-agent-feedback.html" title="反馈流程演示"}',
    ].join('\n');

    const result = await compilePostExport(md, {
      ...baseContext,
      xPosts: {
        '2119698589849161814': {
          id: '2119698589849161814',
          url: 'https://x.com/Stv_Lynn/status/2119698589849161814',
          createdAt: '2026-11-09T07:48:20.000Z',
          author: {
            name: 'Steven Lynn',
            handle: 'Stv_Lynn',
            avatar: '/embeds/x/avatar-123.webp',
          },
          text: [{ text: '主推文正文' }],
          media: [],
          quoted: {
            id: '2119687669366276474',
            url: 'https://x.com/Stv_Lynn/status/2119687669366276474',
            createdAt: '2026-11-09T07:04:56.000Z',
            author: {
              name: 'Steven Lynn',
              handle: 'Stv_Lynn',
              avatar: '/embeds/x/avatar-123.webp',
            },
            text: [{ text: '被引用推文' }],
            media: [{ src: '/embeds/x/quoted-1.webp', width: 1120, height: 735, video: true }],
          },
        },
      },
    });

    // WeChat X post card renders avatar, main text, quoted post, video poster media, and clean border (no border-left hook)
    expect(result.wechatHtml).toContain('主推文正文');
    expect(result.wechatHtml).toContain('被引用推文');
    expect(result.wechatHtml).toContain('avatar-123');
    expect(result.wechatHtml).toContain('quoted-1');
    expect(result.wechatHtml).not.toContain('border-left:3px solid');

    // Local HTML embed registers as an embed asset with caption
    const embedAsset = result.assets.find((a) => a.kind === 'embed');
    expect(embedAsset).toBeDefined();
    expect(embedAsset?.source).toBe('arion-0-1-4-agent-feedback.html');
    expect(embedAsset?.caption).toBe('反馈流程演示');
    expect(result.wechatHtml).toContain('data-studio-asset="embed:1"');
    expect(result.zhihuHtml).toContain('data-studio-asset="embed:1"');
  });

  it('never emits unescaped double quotes inside style="..." attributes and uses achromatic neutral prose colors', async () => {
    const md = [
      '正文包含行内代码 `const x = 1;`、按键 <kbd>Cmd</kbd> 与 [链接](https://example.com)。',
      '',
      '```ts',
      'const y = 2;',
      '```',
      '',
      '$$E = mc^2$$',
    ].join('\n');

    const result = await compilePostExport(md, baseContext);

    // Every font-family inside style="..." must use single quotes so DOMParser/UEditor never truncates styles
    expect(result.wechatHtml).not.toMatch(/style="[^"]*(?:"PingFang|"JetBrains|"Hiragino|"Microsoft|"Helvetica|"Liberation|"Courier)/);
    expect(result.wechatHtml).toContain("'PingFang SC'");
    expect(result.wechatHtml).toContain("'JetBrains Mono'");

    // Prose text colors across all WeChat themes must be achromatic gray (R=G=B) so Dark Mode never turns prose blue
    const parseHexRgb = (hex: string): [number, number, number] => [
      Number.parseInt(hex.slice(1, 3), 16),
      Number.parseInt(hex.slice(3, 5), 16),
      Number.parseInt(hex.slice(5, 7), 16),
    ];
    for (const palette of Object.values(WECHAT_THEMES)) {
      for (const token of [palette.text, palette.heading, palette.muted, palette.faint]) {
        const [r, g, b] = parseHexRgb(token);
        expect(r).toBe(g);
        expect(g).toBe(b);
      }
    }
  });

  it('keeps ## headings at <h2> with clear visual distinction when the post has no body # heading', async () => {
    const h2Post = await compilePostExport('## 一级章节\n\n### 二级小节\n\n正文内容', baseContext);
    expect(h2Post.wechatHtml).toContain('<h2 style="margin:34px 0 16px;padding:2px 0 8px 12px;border-left:4px solid');
    expect(h2Post.wechatHtml).toContain('font-size:22px;font-weight:700');
    expect(h2Post.wechatHtml).toContain('一级章节</h2>');
    expect(h2Post.wechatHtml).toContain('<h3 style="margin:26px 0 12px;padding-left:10px;border-left:3px solid');
    expect(h2Post.wechatHtml).toContain('font-size:19px;font-weight:700');
    expect(h2Post.zhihuHtml).toContain('<h2>一级章节</h2>');
    expect(h2Post.zhihuHtml).toContain('<h3>二级小节</h3>');

    const h1Post = await compilePostExport('# 一级章节\n\n## 二级小节\n\n正文内容', baseContext);
    expect(h1Post.wechatHtml).toContain('<h2 ');
    expect(h1Post.wechatHtml).toContain('一级章节</h2>');
    expect(h1Post.wechatHtml).toContain('<h3 ');
    expect(h1Post.wechatHtml).toContain('二级小节</h3>');
  });
});
