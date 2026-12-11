/**
 * A ranking entry's write-up (`note:`) as HTML: a deliberately small slice of Markdown, so the text can be as long
 * as you like without breaking the page.
 *
 * - A blank line starts a new paragraph; a single line break stays a line break.
 * - **bold**, *italic* or _italic_, and [links](https://…). Links may be http(s), mailto, or site paths (/…, #…).
 * - ||spoilers||: hidden until the reader clicks them (as in posts: src/lib/spoilers.mjs).
 * - Everything else is shown as written (HTML is escaped, not run).
 *
 * The studio's preview has a copy of this (public/preview.js, `writeupHtml`): change both together.
 */
/** The same markup as spoilers.mjs's `spoilerNode`. */
const spoiler = (html: string) =>
  `<span class="spoiler" data-pagefind-ignore=""><button type="button" class="spoiler__btn">Reveal spoiler</button>` +
  `<span class="spoiler__text" hidden="">${html}</span></span>`;

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function inline(text: string): string {
  return escapeHtml(text)
    .replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, (whole, label: string, url: string) =>
      /^(https?:\/\/|mailto:|\/|#)/i.test(url) ? `<a href="${url}">${label}</a>` : whole,
    )
    .replace(/\*\*(?=\S)([^*]+?)(?<=\S)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*\w])\*(?=\S)([^*]+?)(?<=\S)\*(?![*\w])/g, '$1<em>$2</em>')
    .replace(/(^|[^\w])_(?=\S)([^_]+?)(?<=\S)_(?!\w)/g, '$1<em>$2</em>')
    .replace(/\|\|(?=\S)([\s\S]+?)(?<=\S)\|\|/g, (_, html: string) => spoiler(html))
    .replace(/\n/g, '<br>');
}

export function writeupHtml(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .trim()
    .split(/\n[ \t]*\n+/)
    .map((p) => `<p>${inline(p.trim())}</p>`)
    .join('');
}
