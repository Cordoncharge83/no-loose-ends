/**
 * Tier lists in the middle of a post. The lists are written at the top of the post, under `tierlists:`, and a line of
 * its own in the text says where each of them goes:
 *
 *   [[tier list 1]]
 *
 * is the place of the first one, [[tier list 2]] of the second, and so on. A list the text doesn't mention comes after
 * the text. (A post that is one tier list can have it under `ranking:` instead, which always comes after the text.)
 *
 * It takes two steps. The plugin below, for Sätteri, Astro's Markdown processor (see astro.config.mjs), turns each of
 * these lines into an empty <div data-tierlist="1">. Then PostText.astro cuts the finished text at these places and
 * puts the lists there. The studio writes the same lines: its shared/tierlists.js.
 */

/** Capitals and spaces don't matter: [[ Tier list 1 ]] works as well. */
const LINE = /^[ \t]*\[\[[ \t]*tier[ \t]*list[ \t]*(\d{1,3})[ \t]*\]\][ \t]*$/i;
const LINES = new RegExp(LINE.source, 'gim');

const text = (value) => ({ type: 'text', value });
const place = (n) => ({ type: 'element', tagName: 'div', properties: { dataTierlist: String(Number(n)) }, children: [] });
const isBreak = (n) => n?.type === 'element' && n.tagName === 'br';
const isSpace = (n) => isBreak(n) || (n.type === 'text' && !/\S/.test(n.value));

/** A paragraph cut at these lines: what stands above and below them stays a paragraph. Null when it has none. */
function cutParagraph(p) {
  const out = [];
  let run = [];
  let found = false;
  const flush = () => {
    while (run.length && isSpace(run[0])) run.shift();
    while (run.length && isSpace(run[run.length - 1])) run.pop();
    if (run.length) out.push({ ...p, children: run });
    run = [];
  };
  p.children.forEach((child, i) => {
    if (child.type !== 'text' || !child.value.includes('[[')) {
      run.push(child);
      return;
    }
    const lines = child.value.split('\n');
    lines.forEach((line, j) => {
      const m = LINE.exec(line);
      const alone = (j > 0 || i === 0 || isBreak(p.children[i - 1])) && (j < lines.length - 1 || i === p.children.length - 1 || isBreak(p.children[i + 1]));
      if (m && alone) {
        found = true;
        flush();
        out.push(place(m[1]));
      } else run.push(text(j < lines.length - 1 ? `${line}\n` : line));
    });
  });
  flush();
  return found ? out : null;
}

/** The Sätteri hast plugin. Only for lines in the text itself: in a list, a quote or code they stay as they are. */
export const tierListsPlugin = {
  name: 'tierlists',
  element: {
    filter: ['p'],
    visit(node, ctx) {
      if (ctx.parent(node)?.type !== 'root' || !ctx.textContent(node).includes('[[')) return;
      const next = cutParagraph(node);
      if (next) ctx.replaceNode(node, next);
    },
  },
};

/**
 * Whether a post's Markdown has such a line.
 * @param {string | undefined} markdown
 */
export const hasPlaces = (markdown) => (markdown ?? '').search(LINES) !== -1;

/**
 * The Markdown without these lines, for counting its words.
 * @param {string} markdown
 */
export const withoutPlaces = (markdown) => markdown.replace(LINES, '');

/**
 * The finished text of a post, cut where its lists go.
 *
 * @param {string} html
 * @param {number} count how many lists the post has under `tierlists:`
 * @returns {{parts: (string | number)[], problems: string[]}} the pieces in order: HTML, or a list's index (0 for the
 *   first). `problems`: what the writer should know
 */
export function cutText(html, count) {
  /** @type {(string | number)[]} */
  const parts = [];
  /** @type {string[]} */
  const problems = [];
  let run = ''; // the text since the last list
  let from = 0;
  const flush = () => {
    if (run.trim()) parts.push(run);
    run = '';
  };
  for (const m of html.matchAll(/<div[^>]*\sdata-tierlist="(\d+)"[^>]*>\s*<\/div>/g)) {
    const n = Number(m[1]);
    run += html.slice(from, m.index);
    from = m.index + m[0].length;
    if (n < 1 || n > count) problems.push(`the text says [[tier list ${n}]], but there ${count === 1 ? 'is only 1 list' : `are ${count || 'no'} lists`} under \`tierlists:\`.`);
    else if (parts.includes(n - 1)) problems.push(`[[tier list ${n}]] is in the text twice. The list is shown at the first of them.`);
    else {
      flush();
      parts.push(n - 1);
    }
  }
  run += html.slice(from);
  flush();
  for (let i = 0; i < count; i++) {
    if (parts.includes(i)) continue;
    parts.push(i);
    problems.push(`tier list ${i + 1} comes after the text, because the text doesn't say where it goes. Write [[tier list ${i + 1}]] on a line of its own, with an empty line above and below it.`);
  }
  return { parts, problems };
}
