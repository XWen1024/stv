import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import remarkDirective from 'remark-directive';
import { describe, expect, it } from 'vitest';
import { remarkBlogDirectives } from './remark-blog-directives';

async function renderPostMarkdown(md: string): Promise<string> {
  const processor = await createMarkdownProcessor({
    remarkPlugins: [remarkDirective, remarkBlogDirectives],
  });
  const result = await processor.render(md, {
    fileURL: pathToFileURL(path.resolve('/repo/content/posts/sample-post/index.md')),
  });
  return result.code;
}

describe('remarkBlogDirectives sticky protocol', () => {
  it('transforms ::::sticky with :::step children and local iframe src', async () => {
    const html = await renderPostMarkdown(`
::::sticky{src="./scene.html" title="Demo stage" columns="40/60" trigger="0.45"}

:::step{step="1"}
First **step** body.
:::

:::step
Second step body.
:::

::::
`);

    expect(html).toContain('class="sticky-story"');
    expect(html).toContain('data-sticky-story');
    expect(html).toContain('data-sticky-side="right"');
    expect(html).toContain('data-sticky-trigger="0.45"');
    expect(html).toContain('--sticky-cols:minmax(0, 40fr) minmax(0, 60fr)');
    expect(html).toContain('data-sticky-step="1"');
    expect(html).toContain('data-sticky-index="0"');
    expect(html).toContain('data-active="true"');
    expect(html).toContain('data-sticky-step="2"');
    expect(html).toContain('data-sticky-index="1"');
    expect(html).toContain('src="/blog/posts/sample-post/scene.html?sticky=1"');
    expect(html).toContain('data-sticky-frame');
    expect(html).toContain('data-embed-frame');
  });

  it('supports side="left" and custom :::stage block', async () => {
    const html = await renderPostMarkdown(`
::::sticky{side="left" columns="38/62"}

:::step{step="alpha"}
Alpha step.
:::

:::stage
Custom **stage** figure.
:::

::::
`);

    expect(html).toContain('data-sticky-side="left"');
    expect(html).toContain('--sticky-cols:minmax(0, 62fr) minmax(0, 38fr)');
    expect(html).toContain('data-sticky-step="alpha"');
    expect(html).toContain('<div class="sticky-stage"><p>Custom <strong>stage</strong> figure.</p></div>');
  });

  it('fails cleanly when sticky has no src and no :::stage', async () => {
    await expect(
      renderPostMarkdown(`
::::sticky

:::step
Missing stage.
:::

::::
`),
    ).rejects.toThrow(/sticky needs a src attribute or a :::stage block/);
  });
});
