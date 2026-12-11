/**
 * Spoilers: `||hidden text||` in a post becomes a "Reveal spoiler" button that shows the text when clicked
 * (the click handling is in src/components/Spoilers.astro).
 *
 * The markers must hug the text: `||like this||` is a spoiler, `a || b` is left alone, and so is anything in code.
 * The spoiler can hold formatting (`||the **twist**||`) but stays inside one paragraph. A marker without a partner
 * is shown as written. They work in paragraphs and lists, not in headings or inside tables (where `|` divides
 * the columns).
 *
 * This is a plugin for Sätteri, Astro's Markdown processor (see astro.config.mjs). It works on the HTML tree, after
 * Markdown has turned `**twist**` into <strong>. The same markup comes out of src/lib/writeup.ts (ranking
 * write-ups) and the studio's preview: change them together.
 */

/** Elements whose text is never searched for markers. */
const SKIP = new Set(['code', 'pre', 'kbd', 'samp', 'script', 'style', 'textarea', 'button']);
/**
 * The blocks the plugin starts from; everything inside them is handled from there. Not headings: their text also
 * goes into the "On this page" list and the link anchors, where it would give the spoiler away.
 */
const BLOCKS = ['p', 'li', 'td', 'th', 'dt', 'dd', 'figcaption'];
const MARK = '||';

const text = (value) => ({ type: 'text', value });

/** The spoiler element around `children` (hast nodes). */
export function spoilerNode(children) {
  return {
    type: 'element',
    tagName: 'span',
    // data-pagefind-ignore keeps the hidden text out of search results.
    properties: { className: ['spoiler'], dataPagefindIgnore: '' },
    children: [
      {
        type: 'element',
        tagName: 'button',
        properties: { type: 'button', className: ['spoiler__btn'] },
        children: [text('Reveal spoiler')],
      },
      { type: 'element', tagName: 'span', properties: { className: ['spoiler__text'], hidden: true }, children },
    ],
  };
}

/** One parent's children with every `||…||` pair among them wrapped in a spoiler (new nodes; inputs untouched). */
function wrapPairs(children) {
  // Split text nodes into pieces, with each marker as its own {mark: true} piece.
  const parts = [];
  for (const child of children) {
    if (child.type !== 'text') {
      parts.push(child);
      continue;
    }
    child.value.split(MARK).forEach((piece, i) => {
      if (i > 0) parts.push({ mark: true });
      if (piece) parts.push(text(piece));
    });
  }
  // A marker opens when text follows it directly, and closes when text comes directly before it.
  const hugs = (part, edge) => Boolean(part) && !part.mark && (part.type !== 'text' || /\S/.test(edge(part.value)));
  const canOpen = (i) => hugs(parts[i + 1], (v) => v[0]);
  const canClose = (i) => hugs(parts[i - 1], (v) => v[v.length - 1]);
  const asNode = (part) => (part.mark ? text(MARK) : part);

  const out = [];
  for (let i = 0; i < parts.length; i++) {
    if (parts[i].mark && canOpen(i)) {
      let j = i + 1;
      while (j < parts.length && !(parts[j].mark && canClose(j))) j++;
      if (j < parts.length) {
        out.push(spoilerNode(parts.slice(i + 1, j).map(asNode)));
        i = j;
        continue;
      }
    }
    out.push(asNode(parts[i]));
  }
  // Join neighbouring text nodes again.
  const joined = [];
  for (const node of out) {
    const last = joined[joined.length - 1];
    if (node.type === 'text' && last?.type === 'text') joined[joined.length - 1] = text(last.value + node.value);
    else joined.push(node);
  }
  return joined;
}

/** Spoilers through a whole subtree: the new children for a node, or null when nothing changes. */
export function spoilerChildren(children) {
  let changed = false;
  const inner = children.map((child) => {
    if (child.type !== 'element' || SKIP.has(child.tagName) || !Array.isArray(child.children)) return child;
    const next = spoilerChildren(child.children);
    if (!next) return child;
    changed = true;
    return { ...child, children: next };
  });
  if (inner.some((c) => c.type === 'text' && c.value.includes(MARK))) {
    const wrapped = wrapPairs(inner);
    if (wrapped.length !== inner.length || wrapped.some((n, i) => n !== inner[i])) return wrapped;
  }
  return changed ? inner : null;
}

/** The Sätteri hast plugin. */
export const spoilersPlugin = {
  name: 'spoilers',
  element: {
    filter: BLOCKS,
    visit(node, ctx) {
      // A block inside another (a <p> in a <li>) was already handled with its parent.
      for (let p = ctx.parent(node); p; p = p.type === 'root' ? undefined : ctx.parent(p)) {
        if (p.type === 'element' && BLOCKS.includes(p.tagName)) return;
      }
      if (!ctx.textContent(node).includes(MARK)) return;
      const next = spoilerChildren(node.children);
      if (next) ctx.setField(node, 'children', next);
    },
  },
};
