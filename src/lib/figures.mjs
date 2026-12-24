/**
 * Pictures in a post's text: sizes, text wrapping round them, and rows of pictures side by side.
 *
 *   ![A description.](./images/map.png)                     a picture as wide as the text (the default)
 *   *A caption: an italic line straight after the picture.*
 *
 *   ![A description.](./images/map.png "small")             small, medium or wide (wider than the text)
 *   ![A description.](./images/map.png "small right")       left or right: the text wraps round it (the
 *                                                           paragraph after it, or the text on the next lines)
 *
 *   ![Before.](./images/before.png)                         pictures on lines straight after each other
 *   ![After.](./images/after.png)                           (no blank line between) sit side by side
 *
 * In a row every picture gets the same height and together they fill the width, whatever their shapes. A caption
 * after each picture captions that picture; a single caption after the last one captions the whole row. Add "wide"
 * to any picture in a row to widen the row.
 *
 * The words in quotes are what Markdown calls the image's title. Only these layout words are read; any other title
 * is left as it is.
 *
 * Every picture is offered in several sizes (`image.breakpoints` in astro.config.mjs), and `sizesOf` tells the browser
 * how wide it will be, so that a phone doesn't fetch the file for a big screen.
 *
 * This is a plugin for Sätteri, Astro's Markdown processor (see astro.config.mjs). It works on the HTML tree and
 * runs before Astro turns the <img> tags into optimised images, so it only rearranges them. To size a row it reads
 * each picture's dimensions from the file next to the post. The studio's preview builds the same markup (its
 * shared/figures.js): change them together. The pure part, `planFigures`, is checked against the studio's copy.
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const SIZES = new Set(['small', 'medium', 'wide']);
const ALIGNS = new Set(['left', 'right']);

/**
 * The layout asked for in an image's title, or null when the title isn't made of layout words (it is then kept
 * as an ordinary title). The last size and the last side win; a side on its own means a small picture.
 * @param {string | undefined | null} title
 * @returns {{size: 'small'|'medium'|'wide'|null, align: 'left'|'right'|null} | null}
 */
export function layoutOf(title) {
  const words = String(title ?? '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length || !words.every((w) => SIZES.has(w) || ALIGNS.has(w))) return null;
  let size = words.filter((w) => SIZES.has(w)).pop() ?? null;
  let align = words.filter((w) => ALIGNS.has(w)).pop() ?? null;
  if (size === 'wide') align = null; // a wide picture can't have text beside it
  if (align && !size) size = 'small';
  return { size, align };
}

/**
 * How a paragraph made only of pictures (and their captions) is laid out.
 * @param {{title?: string|null, caption: boolean}[]} pictures in order; `caption`: an italic line follows it
 * @returns {{row: boolean, wide: boolean, rowCaption: boolean,
 *   items: {size: string|null, align: string|null, caption: boolean, keepTitle: boolean}[]}}
 */
export function planFigures(pictures) {
  const layouts = pictures.map((p) => layoutOf(p.title));
  const row = pictures.length > 1;
  const captions = pictures.filter((p) => p.caption).length;
  // One caption, after the last picture of a row: it captions the row.
  const rowCaption = row && captions === 1 && pictures[pictures.length - 1].caption;
  const items = pictures.map((p, i) => {
    const layout = layouts[i];
    return {
      // In a row the pictures share the width, so only "wide" (for the whole row) means anything.
      size: row ? null : (layout?.size ?? null),
      align: row ? null : (layout?.align ?? null),
      caption: p.caption && !rowCaption,
      keepTitle: !layout && Boolean(p.title),
    };
  });
  return { row, wide: row && layouts.some((l) => l?.size === 'wide'), rowCaption, items };
}

/**
 * How wide a picture gets on the page, for its `sizes` attribute. The widths are the ones in global.css ("Pictures in
 * the text"): the text is up to 44.5rem wide, a wide picture 64rem, and below 560px nothing has text beside it.
 * @param {{size: string|null, align: string|null}} item
 * @param {{wide?: boolean, ratios?: (number|null)[], at?: number}} [row] the row it's in, and its place there
 */
export function sizesOf({ size, align }, row) {
  if (row?.ratios?.length) {
    const ratio = row.ratios[row.at] ?? 1;
    const share = ratio / row.ratios.reduce((sum, r) => sum + (r ?? 1), 0);
    const vw = `${Math.ceil(share * 100)}vw`;
    const phone = row.ratios.length > 2 ? `(max-width: 560px) ${(12 * ratio).toFixed(1)}rem, ` : '';
    return `${phone}(max-width: ${row.wide ? 66 : 48}rem) ${vw}, ${(share * (row.wide ? 64 : 44.5)).toFixed(1)}rem`;
  }
  if (size === 'wide') return '(max-width: 66rem) 100vw, 64rem';
  if (size === 'small') return align ? '19rem' : '20rem';
  if (size === 'medium') return align ? '(max-width: 560px) 70vw, 24.5rem' : '(max-width: 48rem) 70vw, 31.5rem';
  return '(max-width: 48rem) 100vw, 44.5rem';
}

// ---------------------------------------------------------------------------------------------------------------

const el = (tagName, properties, children) => ({ type: 'element', tagName, properties, children });
const isBlank = (n) => (n.type === 'text' && !/\S/.test(n.value)) || (n.type === 'element' && n.tagName === 'br');
const isImg = (n) => n.type === 'element' && n.tagName === 'img';
const isEm = (n) => n.type === 'element' && n.tagName === 'em';

/** A paragraph's pictures and captions, or null when it holds anything else. */
function readParagraph(p) {
  const kids = p.children.filter((n) => !isBlank(n));
  const pictures = [];
  for (const n of kids) {
    if (isImg(n)) pictures.push({ img: n, caption: null });
    else if (isEm(n) && pictures.length && !pictures[pictures.length - 1].caption) pictures[pictures.length - 1].caption = n;
    else return null;
  }
  return pictures.length ? pictures : null;
}

/** Width ÷ height of a local picture, or null (remote, missing, or a format that can't be measured). */
async function ratioOf(src, fileURL) {
  if (!fileURL || typeof src !== 'string' || !/^\.\.?\//.test(src)) return null;
  try {
    const { imageMetadata } = await import('astro/assets/utils');
    const file = fileURLToPath(new URL(decodeURI(src), fileURL));
    const { width, height } = await imageMetadata(new Uint8Array(await readFile(file)), src);
    return width && height ? width / height : null;
  } catch {
    return null; // the build reports a missing picture itself; the row just falls back to equal widths
  }
}

function figure(img, caption, classes, ratio, keepTitle, sizes) {
  const { title, ...rest } = img.properties ?? {};
  const image = { ...img, properties: { ...rest, ...(keepTitle && { title }), layout: 'constrained', sizes } };
  const props = { className: classes };
  if (ratio) props.style = `--ar:${ratio.toFixed(4)}`;
  const children = [image];
  if (caption) children.push(el('figcaption', {}, caption.children));
  return el('figure', props, children);
}

export const figuresPlugin = {
  name: 'figures',
  element: {
    filter: ['p'],
    async visit(node, ctx) {
      const pictures = readParagraph(node);
      if (!pictures) {
        // A left or right picture leading a paragraph of text: the picture comes out, the text wraps round it.
        const first = node.children.findIndex((n) => !isBlank(n));
        const img = node.children[first];
        const layout = img && isImg(img) ? layoutOf(img.properties?.title) : null;
        if (!layout?.align) return;
        const rest = node.children.slice(first + 1);
        while (rest.length && isBlank(rest[0])) rest.shift();
        if (rest[0]?.type === 'text') rest[0] = { ...rest[0], value: rest[0].value.replace(/^\s+/, '') };
        const classes = ['fig', `fig--${layout.size}`, `fig--${layout.align}`];
        ctx.replaceNode(node, [figure(img, null, classes, null, false, sizesOf(layout)), { ...node, children: rest }]);
        return;
      }
      const plan = planFigures(pictures.map((p) => ({ title: p.img.properties?.title, caption: Boolean(p.caption) })));
      const ratios = plan.row ? await Promise.all(pictures.map((p) => ratioOf(p.img.properties?.src, ctx.fileURL))) : [];
      const figures = pictures.map((p, i) => {
        const it = plan.items[i];
        const classes = ['fig', it.size && `fig--${it.size}`, it.align && `fig--${it.align}`].filter(Boolean);
        return figure(p.img, it.caption ? p.caption : null, classes, ratios[i], it.keepTitle, sizesOf(it, { wide: plan.wide, ratios, at: i }));
      });
      if (!plan.row) {
        ctx.replaceNode(node, figures[0]);
        return;
      }
      const children = [el('div', { className: ['fig-row__items'] }, figures)];
      if (plan.rowCaption) children.push(el('figcaption', {}, pictures[pictures.length - 1].caption.children));
      ctx.replaceNode(node, el('figure', { className: ['fig-row', plan.wide && 'fig-row--wide'].filter(Boolean) }, children));
    },
  },
};
