import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const dist = new URL('../dist/', import.meta.url);
const content = new URL('../../../content/posts/', import.meta.url);
const output = (path) => readFile(new URL(path, dist), 'utf8');

test('the homepage keeps three locales and links to published posts in the same build', async () => {
  for (const [path, lang, blog] of [
    ['', 'en', '/blog/en/'],
    ['ja/', 'ja', '/blog/ja/'],
    ['zh/', 'zh-CN', '/blog/'],
  ]) {
    const html = await output(`${path}index.html`);
    assert.match(html, new RegExp(`<html lang="${lang}"`));
    assert.ok(html.includes(`href="https://stv.pm/${path}"`));
    assert.ok(html.includes(`href="${blog}"`));
    assert.match(html, /<astro-island\b/);
    assert.match(html, /https:\/\/images\.unsplash\.com\//);
    const posts = [...html.matchAll(/href="(\/blog\/(?:(?:en|ja)\/)?posts\/[^"]+\/)"/g)];
    assert.equal(posts.length, 5);
    for (const [, url] of posts) {
      assert.ok(url.startsWith(blog), url);
      assert.ok(await output(`${url.slice(1)}index.html`));
    }
  }
});

test('blog pages, alternate languages, search, OG and giscus point to the new URLs', async () => {
  const search = JSON.parse(await output('blog/search-index.json'));
  for (const [prefix, lang] of [
    ['blog/', 'zh-CN'],
    ['blog/en/', 'en'],
    ['blog/ja/', 'ja'],
  ]) {
    for (const path of ['', 'archive/', 'about/', 'projects/', 'friends/', 'topics/product/']) {
      const html = await output(`${prefix}${path}index.html`);
      assert.ok(html.includes(`<html lang="${lang}"`));
      assert.ok(html.includes(`rel="canonical" href="https://stv.pm/${prefix}${path}"`));
    }
    const post = 'posts/amex-debit-cgbc/';
    const html = await output(`${prefix}${post}index.html`);
    assert.ok(html.includes(`rel="canonical" href="https://stv.pm/${prefix}${post}"`));
    assert.ok(html.includes(`hreflang="en" href="https://stv.pm/blog/en/${post}"`));
    assert.ok(html.includes(`hreflang="ja" href="https://stv.pm/blog/ja/${post}"`));
    assert.ok(html.includes(`hreflang="zh-CN" href="https://stv.pm/blog/${post}"`));
    assert.ok(html.includes(`hreflang="x-default" href="https://stv.pm/blog/${post}"`));
    assert.ok(html.includes('href="/blog/posts/amex-debit-citic/"'));
    assert.ok(html.includes('data-term="amex-debit-cgbc"'));
    assert.ok(html.includes('https://stv.pm/blog/giscus/light.css'));
    const og = await readFile(new URL(`${prefix}og/posts/amex-debit-cgbc.jpg`, dist));
    assert.equal(og.readUInt16BE(), 0xffd8);
    const story = await readFile(new URL(`${prefix}og/posts/amex-debit-cgbc/story.jpg`, dist));
    assert.equal(story.readUInt16BE(), 0xffd8);
    assert.ok(html.includes(`data-card="/${prefix}og/posts/amex-debit-cgbc/story.jpg"`));
  }
  assert.ok(JSON.stringify(search).includes('/blog/en/posts/amex-debit-cgbc/'));
  assert.ok(JSON.stringify(search).includes('/blog/ja/posts/amex-debit-cgbc/'));
  assert.match(await output('blog/giscus/dark.css'), /@font-face/);
  assert.match(await output('404.html'), /name="robots" content="noindex"/);
  assert.doesNotMatch(await output('404.html'), /rel="alternate"[^>]*hreflang=/);
  const og = await readFile(new URL('opengraph-image.png', dist));
  assert.equal(og.readUInt32BE(16), 1200);
  assert.equal(og.readUInt32BE(20), 630);
});

test('all three feeds publish links at the new address and keep legacy GUIDs for zh/en', async () => {
  for (const [locale, legacy] of [
    ['', true],
    ['en/', true],
    ['ja/', false],
  ]) {
    const rss = await output(`blog/${locale}rss.xml`);
    const items = [...rss.matchAll(/<item>.*?<\/item>/gs)];
    assert.ok(items.length > 0);
    for (const [item] of items) {
      const [, suffix] = item.match(/<link>https:\/\/stv\.pm\/blog\/([^<]+)<\/link>/) ?? [];
      assert.ok(suffix?.startsWith(`${locale}posts/`), item);
      const expectedGuid = legacy ? `https://blog.stv.pm/${suffix}` : `https://stv.pm/blog/${suffix}`;
      assert.ok(item.includes(`<guid isPermaLink="true">${expectedGuid}</guid>`));
    }
  }
  const sitemap = await output('sitemap-0.xml');
  assert.ok(sitemap.includes('<loc>https://stv.pm/</loc>'));
  assert.ok(sitemap.includes('<loc>https://stv.pm/blog/en/</loc>'));
  assert.ok(sitemap.includes('<loc>https://stv.pm/blog/ja/</loc>'));
  assert.ok(!sitemap.includes('blog.stv.pm'));
});

test('embedded HTML and other passthrough files keep their bytes at the migrated URL', async () => {
  let attachments = 0;
  for (const post of await readdir(content, { withFileTypes: true })) {
    if (!post.isDirectory()) continue;
    for (const file of await readdir(new URL(`${post.name}/`, content))) {
      if (!/\.(html|mov|mp4|webm|pdf)$/i.test(file)) continue;
      const asset = `${post.name}/${encodeURIComponent(file)}`;
      assert.deepEqual(
        await readFile(new URL(`blog/posts/${asset}`, dist)),
        await readFile(new URL(asset, content)),
        asset,
      );
      attachments += 1;
    }
  }
  assert.ok(attachments > 0);
});

test('each talk deck is served whole at /talks/<slug>/ and the homepage links to it', async () => {
  const talks = new URL('../../../content/talks/', import.meta.url);
  const home = await output('index.html');
  let decks = 0;
  for (const talk of await readdir(talks, { withFileTypes: true })) {
    if (!talk.isDirectory()) continue;
    const slides = new URL(`${talk.name}/slides/`, talks);
    for (const file of await readdir(slides, { recursive: true, withFileTypes: true })) {
      if (!file.isFile() || file.name === '.DS_Store') continue;
      const path = relative(fileURLToPath(slides), join(file.parentPath, file.name)).replaceAll('\\', '/');
      const built = await readFile(new URL(`talks/${talk.name}/${path}`, dist));
      const source = await readFile(new URL(path, slides));
      if (/^(?:[a-z]{2}\/)?index\.html$/.test(path)) {
        // An edition's page gains its link-preview tags before </head> and is otherwise the deck's own.
        const [page, deck] = [built.toString(), source.toString()];
        const end = deck.indexOf('</head>');
        assert.ok(page.startsWith(deck.slice(0, end)) && page.endsWith(deck.slice(end)), path);
        assert.match(page.slice(end, page.length - deck.length + end), /^(?:<(?:meta|link) [^>]*>\n)+$/, path);
      } else {
        assert.deepEqual(built, source, path);
      }
    }
    assert.ok(home.includes(`href="/talks/${talk.name}/`), talk.name);
    decks += 1;
  }
  assert.ok(decks > 0);
});

test('muShenzhen publishes Chinese and English editions with matching slide anchors', async () => {
  const path = 'talks/mushenzhen-aaif-2026/';
  const chinese = await output(`${path}index.html`);
  const english = await output(`${path}en/index.html`);
  const slideIds = (html) => [...html.matchAll(/<section\b[^>]*\bid="([^"]+)"/g)].map(([, id]) => id);
  assert.match(chinese, /<html lang="zh-CN"/);
  assert.match(english, /<html lang="en"/);
  assert.ok(slideIds(chinese).length > 1);
  assert.deepEqual(slideIds(english), slideIds(chinese));
  for (const html of [chinese, english]) {
    assert.equal([...html.matchAll(/<aside\b/g)].length, slideIds(html).length);
    assert.ok(html.includes('hreflang="en"'));
    assert.ok(html.includes('hreflang="zh-CN"'));
    assert.ok(!html.includes('hreflang="ja"'));
    assert.doesNotMatch(html, /<a\b[^>]*\bhreflang=/i);
  }
  for (const [page, edition, lang] of [['', 'en/', 'en'], ['zh/', '', 'zh-CN'], ['ja/', '', 'zh-CN']]) {
    const home = await output(`${page}index.html`);
    assert.ok(home.includes(`href="/${path}${edition}" hrefLang="${lang}"`));
  }
  for (const [page, url, image, locale, title] of [
    [chinese, path, 'blog/og/talks/mushenzhen-aaif-2026.jpg', 'zh_CN', 'PowerContext：多 Coding Agent 共享上下文实践'],
    [english, `${path}en/`, 'blog/en/og/talks/mushenzhen-aaif-2026.jpg', 'en_US', 'PowerContext: Sharing Context Across Coding Agents'],
  ]) {
    const meta = (property) => page.match(new RegExp(`<meta property="${property}" content="([^"]*)">`))?.[1];
    assert.equal(meta('og:url'), `https://stv.pm/${url}`);
    assert.equal(meta('og:title'), title);
    assert.equal(meta('og:locale'), locale);
    assert.equal(meta('og:image'), `https://stv.pm/${image}`);
    assert.match(meta('og:description'), /^muShenzhen × AAIF · /);
    assert.ok(page.includes(`<link rel="canonical" href="https://stv.pm/${url}">`));
    assert.ok(page.includes('<meta name="twitter:card" content="summary_large_image">'));
    const card = await readFile(new URL(image, dist));
    assert.deepEqual([...card.subarray(0, 3)], [0xff, 0xd8, 0xff]);
  }
  await assert.rejects(readFile(new URL('blog/ja/og/talks/mushenzhen-aaif-2026.jpg', dist)));
  const redirects = await output('_redirects');
  assert.match(redirects, /^\/opengraph-image \/opengraph-image\.png 301$/m);
  assert.match(redirects, /^\/talks\/mushenzhen-aaif-2026\/grok https:\/\/cursor\.com\/grok-bot\/link\/v1\/prompt\?text=\S+ 302$/m);
  assert.match(await output('talks/_shared/mobile-guide.js'), /export function mountMobileGuide\b/);
  assert.match(await output('talks/_shared/mobile-guide.css'), /prefers-reduced-motion/);
  assert.match(await output('talks/_shared/deck-console.js'), /redirectToPreferredLocale/);
  assert.ok((await output('index.html')).includes('localStorage.getItem(key)'));
  assert.ok((await output('blog/index.html')).includes('localStorage.getItem(key)'));
  assert.ok((await output('talks/remote/zh/index.html')).includes('hreflang="en"'));
  assert.doesNotMatch(await output('talks/console/zh/index.html'), /rel="alternate"[^>]*hreflang=/);
});

test('each post publishes the text of its numbered blocks for highlight anchors', async () => {
  // Drafts are not built, so the posts are the ones in the output.
  for (const post of await readdir(new URL('blog/posts/', dist), { withFileTypes: true })) {
    if (!post.isDirectory()) continue;
    const html = await output(`blog/posts/${post.name}/index.html`);
    const text = JSON.parse(await output(`blog/posts/${post.name}/text.json`));
    const numbers = [...html.matchAll(/data-block="(\d+)"/g)].map(([, n]) => Number(n));
    assert.deepEqual(numbers, numbers.map((_, i) => i), post.name);
    assert.equal(text.blocks.length, numbers.length, post.name);
    assert.ok(text.blocks.every((block) => typeof block === 'string'), post.name);
    assert.ok(text.title.zh && text.title.en && text.title.ja, post.name);
  }
  const kit = JSON.parse(await output('blog/og/quote-kit.json'));
  for (const color of Object.values(kit.colors)) assert.match(color, /^#[\da-f]{3,6}$/i);
  assert.ok(kit.signature.ink && kit.host === 'stv.pm');
});

test('dev-only publish studio is completely absent from production builds', async () => {
  await assert.rejects(readdir(new URL('studio/', dist)));
  await assert.rejects(readFile(new URL('studio/index.html', dist)));
  const sitemap = await output('sitemap-0.xml');
  assert.ok(!sitemap.includes('/studio'));
  const entries = await readdir(dist, { recursive: true, withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const rel = relative(fileURLToPath(dist), join(entry.parentPath, entry.name));
    assert.ok(!rel.startsWith('studio/'), `unexpected studio build file: ${rel}`);
    if (/\.(html|js|mjs|css)$/.test(entry.name)) {
      const text = await readFile(join(entry.parentPath, entry.name), 'utf8');
      assert.ok(!text.includes('/__studio/api/'), `unexpected studio API reference in ${rel}`);
    }
  }
});
