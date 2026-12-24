/**
 * Sets the opening pages of the magazine (/archive/): their words and their layout. Which page a post gets is decided
 * in styles.js, the drawings are made in ./art/, the looks are in openers.css. This file runs in the build, in the
 * reader's browser and in the studio.
 */

const SIGNS = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', times: '×', copy: '©' };
/** "Q&amp;A" as it reads: "Q&A" */
const signs = (s) => s.replace(/&(?:#(\d{1,6})|#x([\da-f]{1,5})|(\w+));/gi, (all, n, hex, name) => (n || hex ? String.fromCodePoint(n ? Number(n) : parseInt(hex, 16)) : SIGNS[name] ?? all));

/** The labelled parts of a blueprint: the post's headings (## lines, or ### when there are hardly any ##), as plain text. Not those in code or in comments. */
export function headingsOf(markdown) {
  const text = String(markdown ?? '').replace(/^(\s*)(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^\s*\2[`~]*\s*$|(?![\s\S]))|<!--[\s\S]*?-->|\{\/\*[\s\S]*?\*\/\}/gm, '');
  const lines = (marks) => [...text.matchAll(new RegExp(`^ {0,3}${marks}[ \\t]+(.+?)[ \\t]*#*[ \\t]*$`, 'gm'))]
    .map((m) => m[1].replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/<[^>]+>/g, '').replace(/\|\|/g, '').replace(/(\*\*|__|`|~~)/g, '').replace(/(^|\W)[*_](\S(?:.*?\S)?)[*_](?=\W|$)/g, '$1$2').replace(/\\([^\w\s])/g, '$1')).map((s) => signs(s).trim())
    .filter(Boolean);
  const main = lines('##');
  return main.length > 1 ? main : [...main, ...lines('###')];
}

/**
 * The lines of a receipt, from the tiers of a list (or of several). A tier with a very short name says little there, so
 * its label comes along. Tiers of the same name in different lists are added up.
 */
export function receiptRows(...lists) {
  const rows = [];
  lists.forEach((tiers, n) => tiers.forEach((t) => {
    const same = n > 0 && rows.find((r) => r.tier === t.tier);
    if (same) same.count += t.items.length;
    else rows.push({ tier: t.tier, name: t.tier.length <= 2 && t.label ? `${t.tier}: ${t.label}` : t.tier, count: t.items.length });
  }));
  return rows.map(({ name, count }) => ({ name, count }));
}

export const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
/** Titles written with a space before ? or ! keep it, but the mark never starts a line of its own. */
export const glue = (html) => html.replace(/ (?=[?!:;]+(?:[\s<]|$))/g, '\u00a0');
const tidy = (s) => glue(escapeHtml(s));

/** "Building a Finder: The engineering behind it" has a title and a second line. */
export function splitTitle(title) {
  const m = title.length > 30 && /^(.{3,60}?)(?:\s*:|\s+[–—])\s+(\S.{7,})$/.exec(title);
  return m ? { title: m[1].trim(), sub: m[2].trim() } : { title, sub: '' };
}

// ---------- The pages ----------

const kicker = (o) => `<p class="op__k">${escapeHtml(o.section)}</p>`;
const heading = (o) => { const { title, sub } = splitTitle(o.title); return `<h2>${tidy(title)}</h2>${sub ? `<p class="op__sub">${tidy(sub)}</p>` : ''}`; };
const head = (o) => `<div class="op__head">${kicker(o)}${heading(o)}</div>`;

/** A picture that spans `share` of the page. `srcset` and the page's width let the browser fetch the size it needs. */
const img = (src, o, { cls = '', srcset, share = 1, alt, w, h }) => `<img${cls ? ` class="${cls}"` : ''} src="${escapeHtml(src)}"${srcset ? ` srcset="${escapeHtml(srcset)}" sizes="${o.width ? `${Math.ceil(o.width * share)}px` : '(min-width: 860px) 45vw, 100vw'}"` : ''} alt="${escapeHtml(alt ?? '')}" decoding="sync" width="${w}" height="${h}">`;

/** A drawing with the words that stand on it. `calm`: how much of its height, from the top, belongs to the title. */
function board(o, calm) {
  const { art } = o;
  const label = (l) => `<span style="left:${((l.x / art.w) * 100).toFixed(2)}%;top:${((l.y / art.h) * 100).toFixed(2)}%;width:${((l.w / art.w) * 100).toFixed(2)}%;font-size:calc(var(--u) * ${((l.size / art.w) * 100).toFixed(2)});text-align:${l.align ?? 'left'};font-weight:${l.weight ?? 600};color:${l.tone ?? '#fff'}${l.style ? `;${l.style}` : ''}"${l.face ? ` class="is-${l.face}"` : ''}>${l.text}</span>`;
  const words = art.labels?.length ? `<div class="op__words" aria-hidden="true">${art.labels.map(label).join('')}</div>` : '';
  return `<div class="op__board" data-calm="${calm}" style="aspect-ratio:${art.w} / ${art.h}">${img(art.src, o, art)}${words}</div>`;
}

const day = (iso) => iso.split('-').reverse().join('.');

const PAGES = {
  tactics: (o) => `${board(o, 0.46)}${head(o)}`,
  blueprint: (o) => `${board(o, 0.4)}${head(o)}`,
  still: (o) => {
    const { art } = o; const picture = (src, name) => img(src, o, { ...art, srcset: src === art.src ? art.srcset : '', share: 0.84, cls: `op__still${name}` });
    return `${kicker(o)}${heading(o)}<p class="op__orn" aria-hidden="true">❦</p>${art.night ? picture(art.src, ' on-day') + picture(art.night, ' on-night') : picture(art.src, ' is-card')}<p class="op__dek">${tidy(o.dek)}</p>`;
  },
  receipt: (o) => {
    const count = o.tiers.reduce((n, t) => n + t.count, 0);
    return `${head(o)}<div class="rcpt"><p class="rcpt__top">${escapeHtml(o.site)}<br>${day(o.date)}</p><table><caption class="sr-only">How many landed in each tier</caption><tbody>${o.tiers.map((t) => `<tr><td>${t.count}</td><th scope="row">${tidy(t.name)}</th></tr>`).join('')}</tbody><tfoot><tr><td>${count}</td><th scope="row">${escapeHtml(o.total ?? 'in total')}</th></tr></tfoot></table></div>`;
  },
  numbers: (o) => {
    // Up to eleven numerals have a place on the page. A longer list starts with its real number and skips ahead.
    const shown = Math.min(o.count, 11);
    const text = (i) => (o.count > 11 && i === 11 ? o.count : o.count > 11 && i === 10 ? '⋮' : i);
    return `<div class="op__nums" data-top="${shown}" aria-hidden="true">${Array.from({ length: shown }, (_, i) => shown - i).map((i) => `<span class="n${i}">${text(i)}</span>`).join('')}</div>${head(o)}`;
  },
  letters: (o) => `${kicker(o)}${heading(o)}`,
  poster: (o) => {
    const p = o.picture; const upright = p.h / p.w > 1.12;
    return `${img(p.src, o, { ...p, cls: 'op__photo', share: Math.max(1, (upright ? 1.4 : 0.85) * (p.w / p.h)) })}${upright ? '<div class="op__shade"></div>' : ''}${head(o)}`;
  },
};

/** Pages printed in the section's colour from edge to edge. The others stand on paper. */
export const isSolid = (style) => style !== 'still';

/**
 * The opening page of a post.
 *
 * @param {object} o
 * @param {string} o.style   one of the STYLES in styles.js
 * @param {string} o.title
 * @param {string} o.dek     the post's description
 * @param {string} o.section the section's name
 * @param {string} o.site    the blog's name
 * @param {string} o.date    2026-12-20
 * @param {number} [o.width] the page's width in pixels, for choosing among the sizes of a picture
 * @param {{src: string, srcset?: string, night?: string, w: number, h: number, alt: string, labels?: object[]}} [o.art]
 * @param {number} [o.count] places in the countdown
 * @param {{name: string, count: number}[]} [o.tiers]
 * @param {string} [o.total] what the receipt counts ("bundles judged")
 * @param {{src: string, srcset?: string, w: number, h: number, alt?: string}} [o.picture]
 * @returns {string} HTML for the inside of a page
 */
export function openingHtml(o) {
  const upright = o.style === 'poster' && o.picture.h / o.picture.w > 1.12;
  return `<div class="op op--${o.style}${upright ? ' is-upright' : ''}">${PAGES[o.style](o)}</div>`;
}

// ---------- Making it fit ----------

/** The largest size (as a factor) between `lo` and `hi` for which `fits` says yes. */
function largest(fits, lo, hi) {
  if (fits(hi)) return hi;
  if (!fits(lo)) return lo;
  for (let i = 0; i < 8; i++) { const mid = (lo + hi) / 2; if (fits(mid)) lo = mid; else hi = mid; }
  fits(lo);
  return lo;
}

/**
 * Sets the title as large as its page allows. Call it once the page is in the document and the typefaces are there.
 * The sizes are written into the page's own HTML in units of its width, so a copy of that HTML looks the same.
 */
export function fitOpening(page) {
  const op = page.querySelector('.op'); const h = op?.querySelector('h2');
  if (!h) return;
  const W = page.clientWidth; const H = page.clientHeight; const u = W / 100;
  const box = op.querySelector('.op__head');
  const wide = () => h.scrollWidth <= h.clientWidth + 1;
  const size = (name, digits = 3) => (t) => op.style.setProperty(name, t.toFixed(digits));
  /** The largest title that fits. A long word makes it smaller; only a word that would make it tiny is broken. */
  const title = (fits, from, to) => {
    const set = size('--t'); const ok = (v) => { set(v); return fits() && wide(); };
    h.removeAttribute('style'); const t = largest(ok, from, to); if (t > 0.5) return t;
    h.style.overflowWrap = 'break-word'; return largest(ok, from, to);
  };

  if (op.classList.contains('op--letters')) return fitLetters(op, h, u);

  if (op.classList.contains('op--still')) {
    const within = () => op.scrollHeight <= op.clientHeight + 1; const t = title(within, 0.5, 1.2);
    // A very low page: the drawing gives way as well.
    if (t <= 0.5 && !within()) { const art = size('--v'); largest((v) => { art(v); return within(); }, 0.3, 1); }
    return;
  }

  // Everything else has the title at the top and something below that it must not touch.
  const top = box.offsetTop; const gap = 3 * u; let foot;
  const picture = op.querySelector('.op__board'); const nums = op.querySelector('.op__nums'); const paper = op.querySelector('.rcpt'); const photo = op.querySelector('.op__photo');
  if (picture) foot = H - picture.offsetHeight * (1 - Number(picture.dataset.calm));
  else if (nums) foot = H - Math.max(74 * u, ...[...nums.children].filter((n) => n.offsetHeight && !n.matches('.n1')).map((n) => H - n.offsetTop));
  else if (paper) foot = Math.max(H * 0.4, Math.min(H * 0.62, H - paper.offsetHeight + 5 * u));
  else if (op.classList.contains('is-upright')) { title(() => box.offsetHeight < H * 0.52, 0.4, 1.35); return; }
  else if (photo) foot = photo.offsetTop;
  const room = Math.max(12 * u, foot - top - gap);
  title(() => box.offsetHeight <= room, 0.34, 1.35);
}

const SMALL_WORDS = new Set('a an and are as at but by for from in into is it its my of on or so than that the their this to vs was were with your'.split(' '));

/** The big title: broken into lines that each fill the width, so that short lines get huge and long lines stay calm. */
function fitLetters(op, h, u) {
  const words = h.textContent.split(/[ \n]+/).filter(Boolean);
  const width = h.clientWidth / u; const height = (h.dataset.room ? Number(h.dataset.room) : (op.clientHeight - h.offsetTop) / u - 7) - (op.querySelector('.op__sub') ? op.querySelector('.op__sub').offsetHeight / u + 3 : 0);
  const small = words.map((w, i) => i > 0 && SMALL_WORDS.has(w.toLowerCase().replace(/[^a-z]/g, '')));
  const mark = (w, i) => (small[i] ? `<i>${escapeHtml(w)}</i>` : escapeHtml(w));
  // How wide every word is: `a` for each unit of its size, and `b` whatever its size, because the heading sets the space
  // between letters and between words for all lines alike. Two sizes tell the two apart.
  const probe = document.createElement('span'); probe.className = 'ln'; probe.style.cssText = 'position:absolute;visibility:hidden;white-space:pre';
  h.append(probe);
  const scale = op.getBoundingClientRect().width / op.offsetWidth || 1; // the page may be shown smaller than it is
  const measure = (html) => { probe.innerHTML = html; const [x, y] = [100, 200].map((size) => { probe.style.fontSize = `${size}px`; return probe.getBoundingClientRect().width / scale; }); return { a: (y - x) / 100, b: (2 * x - y) / u }; };
  const wide = words.map((w, i) => measure(mark(w, i))); const space = measure(' ');
  probe.remove();
  const MAX = 40; const LEAD = 0.83;
  // Try every way to break the title (long titles: only lines of up to five words) and keep the one that fills best.
  let best = null; const lines = [];
  const visit = (from, used) => {
    if (used > height) return;
    if (from === words.length) {
      const sizes = lines.map((l) => l.size); const spread = Math.max(...sizes) / Math.min(...sizes);
      const lonely = lines.filter((l) => l.to - l.from === 1 && (small[l.from] || words[l.from].length === 1)).length;
      const score = used / height - Math.max(0, spread - 2.4) * 0.35 - lonely * 0.6 - Math.max(0, 9 - Math.min(...sizes)) * 0.12;
      if (!best || score > best.score) best = { score, lines: lines.map((l) => ({ ...l })), used };
      return;
    }
    let a = -space.a; let b = -space.b;
    for (let to = from + 1; to <= Math.min(words.length, from + 5); to++) {
      a += wide[to - 1].a + space.a; b += wide[to - 1].b + space.b; const s = Math.min(MAX, (width - b) / a);
      lines.push({ from, to, size: s }); visit(to, used + s * LEAD); lines.pop();
    }
  };
  if (words.length <= 14) visit(0, 0);
  if (!best) { // too long for the big treatment: ordinary lines, as large as they fit
    h.classList.add('is-plain'); const fits = (t) => { op.style.setProperty('--t', t.toFixed(3)); return h.offsetHeight / u <= height && h.scrollWidth <= h.clientWidth + 1; };
    largest(fits, 0.3, 1.2); return;
  }
  const write = (k) => { h.innerHTML = best.lines.map((l) => `<span class="ln" style="font-size:calc(var(--u) * ${(l.size * 0.995 * k).toFixed(2)})${l.drop ? `;margin-top:calc(var(--u) * ${(l.drop * k).toFixed(2)})` : ''}">${words.slice(l.from, l.to).map((w, i) => mark(w, l.from + i)).join(' ')}</span>`).join(' '); };
  write(1);
  // Where the tail of a letter would run into a tall letter below it, the lower line moves down.
  const spans = [...h.querySelectorAll('.ln')];
  for (let i = 1; i < spans.length; i++) {
    const [above, below] = [best.lines[i - 1], best.lines[i]];
    const tails = /[gjpqyQ,;]/; const low = /[acegmnopqrsuvwxyz]/; const tall = /[^acegmnopqrsuvwxyz.,;:…·-]/;
    if (meet(spans[i - 1], tails, spans[i], tall)) below.drop = Math.max(0, 0.18 * above.size - 0.02 * below.size);
    else if (meet(spans[i - 1], tails, spans[i], low)) below.drop = Math.max(0, 0.19 * above.size - 0.26 * below.size);
  }
  const used = best.used + best.lines.reduce((n, l) => n + (l.drop ?? 0), 0);
  write(Math.min(1, height / used));
  const left = height - used;
  if (left > 24) h.insertAdjacentHTML('afterend', thread(left - 6, words.join('').length));
}

/** Whether a letter like `low` in one line stands above a letter like `tall` in the next. In italics an f has a tail too. */
function meet(upper, low, lower, tall) {
  const spots = (line, wanted) => {
    const out = []; const walk = document.createTreeWalker(line, NodeFilter.SHOW_TEXT); const range = document.createRange();
    for (let node = walk.nextNode(); node; node = walk.nextNode()) for (let i = 0; i < node.data.length; i++) {
      const c = node.data[i];
      if (c === ' ' || !(wanted.test(c) || (wanted === low && c === 'f' && node.parentNode.localName === 'i'))) continue;
      range.setStart(node, i); range.setEnd(node, i + 1); const r = range.getBoundingClientRect(); out.push([r.left, r.right]);
    }
    return out;
  };
  const below = spots(lower, tall);
  return spots(upper, low).some(([a, b]) => below.some(([c, d]) => a < d - 1 && c < b - 1));
}

/** One thread that runs across the page and loops a few times, with both ends out of sight. `high`: in hundredths of the page's width. */
function thread(high, pick) {
  const h = Math.min(44, high); const loops = Math.max(1 + (pick % 3), Math.ceil(55 / h - 0.5)); // the lower the thread, the more loops it takes for them to close
  const r = Math.min(h * 0.44, 62 / (loops + 1));
  // A point on a rolling circle. Towards both ends the circle shrinks, and the loops open into waves.
  const from = -1.5 * Math.PI; const span = 2 * Math.PI * (loops - 1) + 3 * Math.PI;
  const at = (t) => { const a = from + span * t; const size = r * (0.42 + 0.58 * Math.sin(Math.PI * t) ** 0.8); return [50 + 108 * (t - 0.5) - Math.sin(a) * size * 1.2, h * 0.5 + Math.cos(a) * size]; };
  const pts = Array.from({ length: 151 }, (_, i) => at(i / 150)); const n = (v) => (v * 9).toFixed(1);
  const piece = (a, b) => `M${pts.slice(Math.max(0, a), Math.min(150, b) + 1).map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}`;
  // Later pieces lie over earlier ones, with a gap of paper beside them.
  let d = ''; for (let i = 0; i < 150; i += 10) d += `<path d="${piece(i, i + 10)}" stroke="var(--print)" stroke-width="50" stroke-linecap="butt"/><path d="${piece(i - 3, i + 10)}" stroke="var(--accent-dark)" stroke-width="24"/>`;
  return `<svg class="op__thread" viewBox="0 0 900 ${n(h)}" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="height:calc(var(--u) * ${h.toFixed(1)})">${d}</svg>`;
}
