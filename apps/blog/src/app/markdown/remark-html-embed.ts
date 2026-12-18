/**
 * A fenced ```html block whose meta contains `embed` renders as a live,
 * sandboxed iframe instead of highlighted source:
 *
 *   ```html embed title="Bouncing ball"
 *   <canvas></canvas><script>…</script>
 *   ```
 */
import type {} from 'mdast-util-to-hast';
import type { Root } from 'mdast';
import { h } from 'hastscript';
import { visit } from 'unist-util-visit';

const metaAttribute = (meta: string, name: string) => new RegExp(`${name}="([^"]*)"`).exec(meta)?.[1];

export function remarkHtmlEmbed() {
  return (tree: Root) => {
    visit(tree, 'code', (node, index, parent) => {
      if (node.lang !== 'html' || !node.meta || !/(^|\s)embed(\s|$)/.test(node.meta) || !parent || index === undefined) return;
      const title = metaAttribute(node.meta, 'title');
      const frame = h('div', { className: ['embed-viewport'] }, [
        h('div', { className: ['embed-clip'] }, [
          h('iframe', { srcdoc: node.value, title, loading: 'lazy', sandbox: 'allow-scripts allow-same-origin', dataEmbedFrame: '' }),
        ]),
      ]);
      parent.children[index] = {
        type: 'paragraph',
        data: { hName: 'figure', hProperties: { className: ['embed'], dataEmbed: 'inline' }, hChildren: [frame] },
        children: [],
      };
    });
  };
}
