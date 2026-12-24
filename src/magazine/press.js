/**
 * The typesetter: turns one article into pages.
 *
 * Every piece of the article (a paragraph, a heading, a picture) is measured once, off screen. After that, filling
 * pages is only arithmetic on line counts, so an issue is set in a fraction of a second and every page number is known
 * before the first page is turned. The result is a list of small HTML strings, one per page. A page costs nothing until
 * somebody turns to it.
 *
 * Pieces are either text (counted in lines, poured into columns, split between lines when they have to be) or spans
 * (pictures, tables, code and the like: as wide as the page and never split). They come from article.js.
 */
import { escapeHtml as esc } from './openers.js';

const EPS = 0.02;
/** A letter of a script that breaks words with a hyphen. (Japanese, for one, goes on in the next line without a mark.) */
const LETTER = /[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}]/u;
const plain = (html) => html.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ');
const node = (cls, html = '') => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; return d; };

/** What begins with a line break would begin with an empty line. */
function trimStart(box) {
  for (;;) {
    let n = box; while (n.firstChild) n = n.firstChild;
    if (n === box || (n.nodeName !== 'BR' && (n.nodeType !== Node.TEXT_NODE || n.data.trim()))) return;
    while (n !== box && !n.firstChild) { const up = n.parentNode; n.remove(); n = up; }
  }
}

/** Pictures on a page that is only being measured stay asleep: their size is known, so there is nothing to fetch yet. */
export const asleep = (html) => html.replace(/<img [^>]*>/g, (m) => m.replace(' src=', ' data-src=').replace(' srcset=', ' data-srcset='));
export const awake = (html) => html.replace(/<img [^>]*>/g, (m) => m.replace(' data-src=', ' src=').replace(' data-srcset=', ' srcset='));

/** The measurements of a text page. Everything on it hangs from these. */
export function pageGeometry({ mode, W, H, scale = 1, look = 'plain', wide = false }) {
  const small = W < 460;
  let lh = Math.round((small ? 25 : 24) * scale); let fs = (small ? 17 : 16.5) * scale;
  let cols = W >= 588 * scale ? 2 : 1;
  let inner = Math.round(small ? 26 : W * 0.092); let outer = Math.round(small ? 22 : W * 0.078);
  if (cols === 2) { lh = Math.round(23 * scale); fs = 15.8 * scale; }
  if (look === 'quiet') { cols = 1; if (!small && !wide) { inner = Math.round(W * 0.15); outer = Math.round(W * 0.13); } }
  const top = small ? 46 : 58; const bottom = small ? 46 : 54;
  const cw = W - inner - outer; const gap = 26;
  const lines = Math.floor((H - top - bottom) / lh);
  return { mode, W, H, small, look, lh, fs, scale, cols, inner, outer, top, cw, gap, lines, ch: lines * lh, colW: (cw - gap * (cols - 1)) / cols, space: Math.round(lh * 0.9) };
}

/** The sizes of page that some designs have to know about, as classes. */
export const pageSizes = ({ W, H }) => `${W < 460 ? ' is-small' : ''}${W < 500 ? ' is-narrow' : ''}${H / W < 1.3 ? ' is-squat' : ''}${H < 450 ? ' is-tiny' : ''}`;

// ---------- What each piece looks like ----------

/** A picture, printed `width` pixels wide. The browser takes the smallest version that is sharp at that size. */
export const image = (i, width, extra = '') => `<img src="${esc(i.src)}"${i.set ? ` srcset="${esc(i.set)}" sizes="${Math.ceil(width)}px"` : ''} alt="${esc(i.alt)}" decoding="sync" width="${i.w}" height="${i.h}"${extra}>`;
const picture = (i, width) => `<button type="button" class="pic" data-live data-zoom aria-label="Enlarge${i.alt ? `: ${esc(i.alt)}` : ' this picture'}" style="aspect-ratio:${i.w}/${i.h}">${image(i, width)}</button>`;
const caption = (html) => (html ? `<figcaption>${html}</figcaption>` : '');

const TEXT = {
  p: (it) => `<p>${it.h}</p>`,
  h2: (it) => `<h3>${it.h}</h3>`,
  h3: (it) => `<h4>${it.h}</h4>`,
  h4: (it) => `<h5>${it.h}</h5>`,
  li: (it) => `<p${it.m ? ` data-m="${esc(it.m)}"` : ''}${it.cont ? ' data-cont' : ''}${it.level ? ` style="margin-left:${it.level * 1.3}em"` : ''}>${it.h}</p>`,
  bq: (it) => `<p>${it.h}</p>`,
  hr: () => '<i></i>',
  quote: (it) => `<blockquote>${it.h}</blockquote>`,
  colfig: (it, g) => `<figure>${picture(it.imgs[0], g.colW)}${caption(it.cap)}</figure>`,
};

/** How a place in a countdown is laid out: title on the picture, picture across the page, picture beside the title, or none. */
const layoutOf = (it) => (!it.img ? 'bare' : it.cine ? 'over' : it.img.h / it.img.w < 0.9 ? 'top' : 'side');
const isSide = (it) => layoutOf(it) === 'side';
/** The size of an entry's picture: its width when it stands beside the title, its height when it lies across the page. */
function pictureSize(it, g) {
  if (it.a) return it.a;
  const r = it.img.h / it.img.w;
  if (isSide(it)) return Math.round(Math.min(g.cw * (g.small ? 0.4 : 0.36), (g.ch * 0.6) / r));
  return Math.round(Math.min(g.cw * r, g.ch * (layoutOf(it) === 'over' ? 0.4 : 0.34)));
}

const CARDS = { covered: 'A spoiler is hidden here', video: 'There is a video here', sound: 'There is something to listen to here', embed: 'There is something from another site here', live: 'There is something to try here', wide: 'There is a table here that is wider than a page', missing: 'The text of this article could not be fetched' };

const SPAN = {
  fig(it, g) {
    // An upright picture may take the whole page. Others stay below half of it, so that two charts fit together.
    const n = it.imgs.length; const gap = 12; const per = n <= (g.small ? 3 : 4) ? n : g.small ? 2 : 3;
    const upright = n === 1 && it.imgs[0].h / it.imgs[0].w > 1.25;
    const max = (it.k ?? 1) * (upright ? g.ch - (it.cap ? 26 : 0) - (it.head ? 2.6 * g.lh : 0) : g.ch * (g.small ? 0.6 : 0.46));
    const full = g.cw * (it.k ?? 1) * (n > 1 ? 1 : it.size === 'small' ? (g.small ? 0.62 : 0.5) : it.size === 'medium' ? (g.small ? 0.86 : 0.74) : 1);
    const rows = Array.from({ length: Math.ceil(n / per) }, (_, i) => i * per).map((from) => {
      // Pictures side by side share one height, so a wide one gets more of the width.
      const row = it.imgs.slice(from, from + per); const sum = row.reduce((s, i) => s + i.w / i.h, 0); const gaps = gap * (row.length - 1);
      const h = Math.min((full - gaps) / sum, max / Math.ceil(n / per));
      return `<div class="pics" style="width:${Math.floor(h * sum + gaps)}px">${row.map((i, k) => `<div style="flex:${((100 * i.w) / i.h).toFixed(1)} 1 0">${picture(i, (h * i.w) / i.h)}${caption(it.caps?.[from + k])}</div>`).join('')}</div>`;
    });
    return `<figure>${it.head ? `<h4>${it.head}</h4>` : ''}${rows.join('')}${caption(it.cap)}</figure>`;
  },
  stand: (it) => `<p class="stand__dek">${it.dek}</p><p class="stand__m">${it.meta}</p>`,
  pre: (it) => `<pre class="astro-code">${it.lines.join('\n')}</pre>`,
  table: (it) => `<table${it.tight ? ' class="is-tight"' : ''}>${it.h}</table>`,
  card: (it) => `<a class="onweb" href="${esc(it.url)}"><b>${CARDS[it.what]}</b><span>${it.title ? `${esc(it.title)}. ` : ''}Open the article to see it</span></a>`,
  entry(it, g) {
    const facts = [it.meta, it.score && `${it.score}/10`].filter(Boolean).map(esc).join(' · ');
    const verdict = it.verdict ? `<p class="en__v">${esc(it.verdict)}</p>` : '';
    if (it.plain) return `<div class="en en--plain">${verdict || `<p class="en__v">${esc(it.name)}</p>`}</div>`;
    const kind = layoutOf(it); const title = `<b class="en__no">${it.rank}</b><h3>${esc(it.name)}</h3>${facts ? `<p class="en__yr">${facts}</p>` : ''}`;
    if (kind === 'bare') return `<div class="en en--bare"><div class="en__txt">${title}${verdict}</div></div>`;
    const a = pictureSize(it, g); const r = it.img.h / it.img.w;
    const art = `<div class="en__art"${kind === 'side' ? ` style="aspect-ratio:${it.img.w}/${it.img.h}"` : ''}>${image(it.img, kind === 'side' ? a : Math.max(g.cw, a / r))}${kind === 'over' ? `<div class="en__cap">${title}</div>` : ''}</div>`;
    return `<div class="en en--${kind}" style="--a:${a}px">${art}${kind === 'over' ? verdict : `<div class="en__txt">${title}${verdict}</div>`}</div>`;
  },
  board(it) {
    const row = (r) => {
      const mix = r.i === 0 ? 100 : Math.round(36 - ((r.i - 1) / Math.max(1, r.of - 2)) * 28); // the colours of the blog's own tier lists
      const items = r.items.map((i) => { const ar = i.img && tileShape(i.img); return `<li${ar ? ` class="bd__pic" style="--w:${Math.floor(it.h * ar * 10) / 10}px;--ar:${ar.toFixed(3)}"` : ''}>${ar ? `<span class="tile">${image(i.img, it.h * Math.max(ar, i.img.w / i.img.h))}</span>` : ''}${tierWords(i)}</li>`; }).join('');
      return `<div class="bd__t${r.i ? '' : ' is-top'}" style="--mix:${mix}%">${boardName(r)}${items ? `<ul>${items}</ul>` : '<p class="bd__none">Nothing. Yet.</p>'}</div>`;
    };
    const more = it.more ? `<div class="bd__more"><h5>${esc(it.more.title)}</h5><p>${it.more.items.map(esc).join(' · ')}</p></div>` : '';
    return `<section class="bd${it.names ? '' : ' bd--bands'}${it.cut ? ' is-cut' : ''}${it.rest ? ' is-rest' : ''}" style="--n:${it.names}px;--air:${it.air ?? 0}px">${it.title ? `<h4>${esc(it.title)}</h4>` : ''}${it.rows.map(row).join('')}${more}</section>`;
  },
  tier(it, g) {
    const head = `<header>${it.over ? `<p class="tr__of">${it.over}</p>` : ''}<h3>${esc(it.name)}</h3>${it.label || it.more ? `<p>${it.more ? 'Continued' : esc(it.label)}</p>` : ''}</header>`;
    const size = `--f:${it.f ?? 0.87 * Math.max(1, g.scale)};--air:${it.air ?? 0}px${it.tall ? `;height:${it.tall}px` : ''}`; const more = it.more ? ' is-more' : '';
    if (!it.items.length) return `<section class="tr" style="${size}">${head}<p class="tr__none">Nothing. Yet.</p></section>`;
    if (it.h) return `<section class="tr${more} tr--loose" style="${size}">${head}<ul>${it.items.map((i) => `<li style="width:${Math.floor(it.h * tileShape(i.img) * 10) / 10}px;--ar:${tileShape(i.img).toFixed(3)}"><span class="tile">${image(i.img, it.h * Math.max(tileShape(i.img), i.img.w / i.img.h))}</span></li>`).join('')}</ul></section>`;
    if (!it.pics) return `<section class="tr${more}" style="${size}">${head}<ul class="${it.items.length < 7 && !it.more ? 'few' : ''}" style="--rows:${Math.ceil(it.items.length / 2)}">${it.items.map((i) => `<li>${tierWords(i)}</li>`).join('')}</ul></section>`;
    // With pictures: one below the other with the words beside them (a), or as tiles with c in a row.
    const w = it.a ? it.a : (g.cw - TILE_GAP * (it.c - 1)) / it.c;
    const tile = (i) => (i.img ? `<span class="tile">${image(i.img, Math.max(w, (w / it.ar) * (i.img.w / i.img.h)))}</span>` : `<span class="tile tile--none" aria-hidden="true">${esc([...i.name][0] ?? '')}</span>`);
    return `<section class="tr${more} tr--${it.a ? 'rows' : 'tiles'}" style="${size};--ar:${it.ar.toFixed(3)};${it.a ? `--a:${it.a}px` : `--c:${it.c}`}">${head}<ul>${it.items.map((i) => { const words = tierWords(i); return `<li>${tile(i)}${words && `<div>${words}</div>`}</li>`; }).join('')}</ul></section>`;
  },
};
const TILE_GAP = 12;
/** An item of a tier may be no more than a picture. */
const isBare = (i) => !i.name && !i.note;
const tierWords = (i) => `${i.name ? `<b>${esc(i.name)}</b>` : ''}${i.note ? `<span class="tr__n">${esc(i.note)}</span>` : ''}`;
const usualShape = (items) => { const shapes = items.filter((x) => x.img).map((x) => x.img.w / x.img.h).sort((a, b) => a - b); return Math.min(1.78, Math.max(0.68, shapes[shapes.length >> 1])); };
/** On a board every picture keeps its shape, within the same limits as on the blog's pages. */
const tileShape = (img) => Math.min(16 / 9, Math.max(2 / 3, img.w / img.h));
const isMixed = (items) => { const all = items.map((i) => tileShape(i.img)); return Math.max(...all) > Math.min(...all) * 1.3; };
const BOARD_GAP = 8;
const boardName = (r) => { const n = [...r.name].length; return `<h5 class="bd__n${n > 6 ? ' is-phrase' : n > 3 ? ' is-word' : ''}"><b>${esc(r.name)}</b>${r.label && !r.cont ? `<span>${esc(r.label)}</span>` : ''}</h5>`; };
export class Press {
  /** host: an element off screen in which pieces are measured. */
  constructor(host) { this.host = host; }

  /**
   * Set one article. Returns its pages:
   *   html, bands   what is printed, and the same as plain boxes for the overview of all pages
   *   first         where in the text the page begins: 12.4 is four tenths into piece 12, whatever the size of the page
   *   begins        the place in the countdown that stands at the top of it, or 0
   *   left, tier    the room that is left at its foot; how far down the tiers it is, from 0 to 1
   *   list          whether it begins with a tier list that stands in the text
   */
  set({ section, url, flow }, g) {
    const box = node(`pg press look-${g.look}${g.small ? ' is-small' : ''}`);
    box.dataset.section = section;
    box.style.cssText = `--fs:${g.fs}px;--lh:${g.lh}px;--cw:${g.cw}px`;
    const col = node('press__col'); col.style.width = `${g.colW}px`;
    const full = node('press__full'); full.style.width = `${g.cw}px`;
    box.append(col, full); this.host.append(box);
    this.g = g; this.url = url; this.col = col; this.full = full; this.range = document.createRange();
    try {
      const items = this.prepare(flow);
      this.measure(items);
      this.heroes(items);
      this.items = this.splitTall(items);
      const pages = [];
      let cur = { q: 0, off: 0 }; const wait = [];
      while (cur.q < this.items.length || wait.length) {
        const page = this.page(cur, wait, pages.length);
        cur = page.cur; pages.push(page);
        if (pages.length > 400) throw new Error('This article does not fit any page.');
      }
      // A page with nothing but a picture begins where the text on the next page does. Each still needs a place of its own.
      for (let i = pages.length - 2; i >= 0; i--) if (pages[i].first >= pages[i + 1].first) pages[i].first = pages[i + 1].first - 1e-4;
      return pages.map(({ html, bands, first, begins, left, tier, list }) => ({ html, bands, first, begins, left, tier, list }));
    } finally { box.remove(); }
  }

  /** Decide how each piece is treated on a page of this size. */
  prepare(flow) {
    const g = this.g; const out = [];
    const list = flow.flatMap((it, i) => {
      if (it.t === 'more') return [{ t: 'h4', h: esc(it.title), src: i }, { t: 'p', h: it.items.map(esc).join(' · '), src: i + 0.5 }];
      if (it.t === 'entry' && !it.plain && it.verdict?.length > (g.ch < 360 ? 70 : 170)) return [{ ...it, verdict: '', src: i }, { t: 'p', h: `<em>${esc(it.verdict)}</em>`, src: i + 0.5 }]; // too long to stand beside a picture
      return [{ ...it, src: i }];
    });
    list.forEach((it, i) => {
      if (it.t === 'fig' && it.imgs.length === 1 && (it.size === 'medium' || it.size === 'small') && g.cols === 2) { it.t = 'colfig'; it.solid = true; }
      if (it.t === 'quote' && g.cols === 1) it.solid = true;
      it.text = it.t in TEXT;
      it.cls = `it it--${it.t}`;
      if (it.t === 'p') { const before = list.slice(0, i).findLast((x) => x.t !== 'fig'); if (!before || before.t !== 'p' || before.pause) it.cls += ' is-first'; if (i === 0 && it.h.length > 180) it.cls += ' is-cap'; }
      if (it.t === 'p') {
        // A line in bold is a small heading. So is the bold beginning of a paragraph, if it ends like one.
        const bold = /^<(strong|b)>(.{1,90}?)<\/\1>\s*[:.]?\s*(.*)$/s.exec(it.h); const alone = bold && !bold[3] && plain(it.h).length < 90;
        if (alone || (bold && /[:.]\s*$/.test(plain(bold[2])))) { it.cls += ' is-head'; it.head = alone; if (i && !/is-head/.test(list[i - 1].cls ?? '')) it.sb = 0.5; if (alone) { it.keep = true; it.solid = true; } }
        else if (list[i - 1]?.head) it.cls += ' is-first';
      }
      if (it.t === 'li') { if (it.first) it.sb = 0.5; if (it.last) it.sa = 0.5; }
      if (it.t === 'bq') { if (it.first) it.sb = 0.5; if (it.last) it.sa = 0.5; }
      if (it.t === 'h2' || it.t === 'h3' || it.t === 'h4') { it.keep = true; it.solid = true; it.sb = 1; }
      if (it.t === 'hr') { it.solid = true; it.sb = 0; }
      if (it.t === 'quote' || it.t === 'colfig') { it.solid = true; it.sb = 0.5; it.sa = 0.5; }
      if (it.pause && it.text) it.sa = (it.sa ?? 0) + it.pause;
      if (['entry', 'tier', 'stand', 'pre', 'table', 'card', 'board'].includes(it.t)) it.inOrder = true; // pictures may drift a little, these may not
      if (it.t === 'tier') { it.over = esc(it.title ?? ''); if (it.items.some((x) => x.img)) { it.pics = true; it.ar = usualShape(it.items); } } // tiles share one shape, the usual one of this tier's pictures
      out.push(it);
    });
    // A heading over nothing but pictures belongs to the first of them. A heading with text stays with its text.
    const alone = (i) => { const next = out.slice(i + 1).find((x) => x.t !== 'fig'); return !next || !['p', 'li', 'bq', 'pre', 'table', 'card', 'board'].includes(next.t); };
    for (let i = 0; i < out.length - 1; i++) if (out[i].keep && out[i + 1].t === 'fig' && alone(i)) { out[i + 1].head = out[i].h; out.splice(i, 1); }
    // The same for a heading over a tier list with pages of its own: it goes on top of each of them, like the list's title.
    for (let i = 0; i < out.length - 1; i++) if (out[i].keep && out[i + 1].t === 'tier') {
      const [{ h }] = out.splice(i, 1);
      for (let k = i; out[k]?.t === 'tier' && (k === i || out[k].i); k++) if (plain(h).trim() !== plain(out[k].over).trim()) out[k].over = [h, out[k].over].filter(Boolean).join(' / ');
    }
    return out;
  }

  measure(items) {
    for (const it of items) if (it.t === 'board') this.fitBoard(it);
    for (const it of items) if (!it.pics) this.mount(it); // tiers with pictures have a way of their own, tierPages()
    const { lh, cw, ch } = this.g;
    // A table with many columns is set smaller. If it still sticks out, it can only be read in the article.
    items.forEach((it) => {
      if (it.t !== 'table') return; const wide = () => it.el.scrollWidth > cw + 1 || it.el.firstChild.scrollWidth > cw + 1;
      if (wide()) { it.tight = true; this.mount(it, it.el); }
      if (wide()) { Object.assign(it, { t: 'card', what: 'wide', title: '', url: this.url }); this.mount(it, it.el); }
    });
    const heights = items.map((it) => it.el?.getBoundingClientRect().height ?? ch);
    items.forEach((it, i) => this.size(it, heights[i], lh));
    // A short line that announces a list, a table or code is treated like a heading: it is not left behind.
    items.forEach((it, i) => { if (it.t === 'p' && /:\s*$/.test(it.el.textContent) && ['li', 'pre', 'table', 'board'].includes(items[i + 1]?.t)) { it.lead = true; if (it.n <= 4) { it.keep = true; it.solid = true; } } });
  }
  /** Put a piece on the measuring table (in the place of an earlier version of it). */
  mount(it, instead) {
    const el = node(it.text ? it.cls : `sp sp--${it.t}`, asleep((it.text ? TEXT : SPAN)[it.t](it, this.g)));
    if (instead) instead.replaceWith(el); else (it.text ? this.col : this.full).append(el);
    it.el = el;
  }
  /** Measure a piece in another version, without keeping it. */
  try(it) {
    this.mount(it); let h = it.el.getBoundingClientRect().height;
    if (it.a && it.t === 'tier' && [...it.el.querySelectorAll('li b')].some((b) => b.scrollWidth > b.clientWidth + 1)) h = Infinity; // a name that is too long for the room beside its picture
    it.el.remove(); return h;
  }
  size(it, h, lh) {
    it.sb ??= 0; it.sa ??= 0;
    if (it.text) it.n = ['p', 'li', 'bq'].includes(it.t) ? Math.round(h / lh) : Math.ceil(h / lh - 0.05);
    else it.px = h;
  }

  /**
   * A tier list in the text. Its pictures are as large as they can be with all of it on one page: one, two, three …
   * of the usual shape fill a line. A list that is too long for that is cut later, by startBoard().
   */
  fitBoard(it) {
    const { g } = this;
    // The names stand beside their tiers, in a column as wide as their longest word. If that is a lot on a small page, each stands above its tier.
    const probe = node('sp', `<section class="bd is-probe">${it.rows.map(boardName).join('')}</section>`); this.full.append(probe);
    const wide = Math.max(44, g.cw * 0.12, ...[...probe.querySelectorAll('.bd__n')].map((n) => n.offsetWidth)); probe.remove();
    it.names = g.small && wide > g.cw * 0.2 ? 0 : Math.ceil(Math.min(wide, g.cw * 0.3));
    const big = Math.max(1, g.scale); const pics = it.rows.flatMap((r) => r.items).filter((i) => i.img); it.h = 0; it.sizes = [];
    if (!pics.length) return;
    const ar = usualShape(pics); const room = g.cw - (it.names && it.names + 12); const words = !pics.every(isBare);
    for (let c = 1; c < 9; c++) {
      const w = (room - BOARD_GAP * (c - 1)) / c; const h = w / ar; if (h > g.ch * 0.27) continue;
      if (it.sizes.length && (Math.sqrt(w * h) < (g.small ? 64 : 76) || (words && w < 84 * big))) break; // smaller than that there is nothing to see
      it.sizes.push(h);
    }
    it.h = it.sizes.find((h) => this.try({ ...it, h }) <= g.ch) ?? it.sizes.at(-1);
  }

  /**
   * The last places before the winner (on low pages all of them) get a picture across the page, as tall as it takes for
   * the text to end at the foot of a page.
   */
  heroes(items) {
    const { g } = this; const cap = g.ch;
    items.forEach((it, i) => {
      if (it.t !== 'entry' || it.plain || !it.img || isSide(it) || (it.rank > 3 && cap > 520)) return;
      let lines = 0; for (let j = i + 1; j < items.length && items[j].text; j++) lines += items[j].n + items[j].sb + items[j].sa;
      const min = Math.round(cap * 0.27); const max = Math.max(min, Math.min(cap * (g.small ? 0.5 : 0.6), ((g.cw * it.img.h) / it.img.w) * (layoutOf(it) === 'over' ? 1.6 : 1.3)));
      it.hero = true; it.a = min; it.el.remove(); this.mount(it);
      const rest = it.el.getBoundingClientRect().height - it.a; const used = rest + g.space + Math.ceil(lines / g.cols + 0.5) * g.lh;
      it.a = Math.floor(Math.min(max, Math.ceil((used + min) / cap) * cap - used)); it.px = rest + it.a;
    });
    // On a low page a picture gives way, so that the number, the title and the verdict fit below it.
    for (const it of items) if (it.t === 'entry' && it.img && it.px > cap) for (const f of [0.24, 0.2, 0.16, 0.12, 0]) {
      const v = f ? { ...it, a: Math.round((isSide(it) ? g.cw : cap) * f) } : { ...it, img: null }; const px = this.try(v);
      if (px <= cap || !f) { Object.assign(it, { a: v.a, img: v.img, px }); break; }
    }
  }

  /** Tiers too long for one page become several shorter ones. (Tables and code are cut where a page ends, by start().) */
  splitTall(items) {
    const cap = this.g.ch; const out = [];
    const cut = (it, end = Math.floor(it.src) + 1) => {
      if (it.pics) { out.push(...this.tierPages(it)); return; }
      const half = Math.ceil((it.items?.length ?? 0) / 2); const middle = (it.src + end) / 2;
      if (it.t !== 'tier' || it.px <= cap || half === it.items.length) { out.push(it); return; }
      for (const [part, to] of [[{ ...it, items: it.items.slice(0, half) }, middle], [{ ...it, items: it.items.slice(half), more: true, src: middle }, end]]) { this.mount(part); this.size(part, part.el.getBoundingClientRect().height, this.g.lh); cut(part, to); }
    };
    items.forEach((it) => cut(it));
    return out;
  }

  /**
   * A tier with pictures. If it fits on one page, its pictures are as large as the page allows. Otherwise the first
   * page takes as many full rows as it can hold, and what is left gets a page of its own, with larger pictures again.
   */
  tierPages(it) {
    const { g } = this; const cap = g.ch; const big = Math.max(1, g.scale); const pages = [];
    const bare = it.items.every(isBare); const some = it.items.some(isBare); // items that are only a picture have no words to stand beside it
    const most = bare ? (g.small ? 4 : 5) : (g.small ? 2 : 3) + (it.items.some((i) => i.note) ? 0 : 1) + (it.ar < 1 ? 1 : 0); // words need wider tiles
    /** Room that is left goes to taller tiles first (a little of each side is cut off), then between the rows. */
    const done = (v, h) => {
      const out = { ...v, px: cap, sb: 0, sa: 0, tall: cap, air: 0 }; if (v.a) return out;
      const rows = Math.ceil(v.items.length / v.c); const w = (g.cw - TILE_GAP * (v.c - 1)) / v.c; const spare = Math.max(0, (cap - h) / rows - 1);
      const taller = Math.min(spare, (w / v.ar) * (bare ? 0.1 : 0.26)); return { ...out, ar: w / (w / v.ar + taller), air: Math.min(30, Math.floor(spare - taller)) };
    };
    // Without words the picture is all there is, so it isn't cropped to the shape of the others: they share a height instead.
    if (bare && isMixed(it.items)) {
      for (let left = it.items; left.length;) {
        const part = { ...it, more: pages.length > 0, src: it.src + 1 - left.length / it.items.length, f: 0.87 * big, px: cap, sb: 0, sa: 0, tall: cap }; let h = cap * 0.56; let k = left.length;
        while (h > (g.small ? 78 : 96) && this.try({ ...part, items: left, h, tall: 0 }) > cap) h *= 0.96;
        while (k > 1 && this.try({ ...part, items: left.slice(0, k), h, tall: 0 }) > cap) k--;
        if (k > 5 && left.length > k) k = Math.min(k, left.length - 3); // no page for one or two alone
        pages.push({ ...part, items: left.slice(0, k), h }); left = left.slice(k);
      }
      return pages;
    }
    for (let left = it.items; ;) {
      const n = left.length; const part = { ...it, items: left, more: pages.length > 0, src: it.src + 1 - n / it.items.length };
      const list = (sizes) => sizes.flatMap((a) => (n < 4 ? [1.5, 1.25, 1.05] : [1.25, 1.05]).map((f) => ({ a: Math.round(g.cw * a), f: f * big })));
      const tiles = (c) => (c > most ? [] : [1.3, 1.12, 0.98, 0.92, 0.9].slice(c - 1, c + 1).map((f) => ({ c, f: f * big })));
      const alone = (sizes) => sizes.map((a) => ({ a: Math.round(g.cw * a), f: big })); // now on the left, now on the right
      const ways = bare && n < 6 ? [...tiles(1), ...alone([0.9, 0.84, 0.78, 0.72, 0.66, 0.6]), ...[2, 3, 4, 5].flatMap(tiles), ...alone([0.5, 0.4, 0.3])] : some && n > 1 ? [1, 2, 3, 4, 5].flatMap(tiles) : n === 1 ? [...tiles(1), ...list([0.5, 0.3])] : n < 6 ? [...list(g.small ? [0.5, 0.46, 0.42, 0.38, 0.34, 0.3] : [0.62, 0.58, 0.54, 0.5, 0.46, 0.42, 0.38, 0.34, 0.3]), ...[2, 3, 4].flatMap(tiles)] : [2, 3, 4, 5].flatMap(tiles);
      let best = null;
      for (const way of ways) { const v = { ...part, ...way }; const h = this.try(v); if (h <= cap) { best = done(v, h); break; } }
      if (best) { pages.push(best); return pages; }
      // Too much for one page.
      const c = Math.min(n, most); let rows = Math.ceil(n / c) - 1; let v; let h;
      for (; rows > 0; rows--) { v = { ...part, items: left.slice(0, rows * c), c, f: 0.9 * big }; h = this.try(v); if (h <= cap) break; }
      if (rows < 1) { v = { ...part, items: left.slice(0, c), c, f: 0.87 * big }; h = cap; rows = 1; }
      if (rows > 1 && n - rows * c < 3) { v = { ...v, items: left.slice(0, (rows - 1) * c) }; h = this.try(v); } // no page for one or two alone
      pages.push(done(v, h)); left = left.slice(v.items.length); if (!left.length) return pages;
    }
  }

  // ---------- Filling pages ----------

  /** Pour text from a position into columns of L lines, going no further than piece `stop`. */
  fill(cur, L, stop, must) {
    let { q, off } = cur; const cols = []; let placed = 0; const { items, g } = this;
    for (let c = 0; c < g.cols; c++) {
      let y = 0; const col = [];
      while (q < stop) {
        const it = items[q];
        if (it.gone) { q++; continue; }
        const sb = y === 0 || off ? 0 : it.sb;
        const room = L - y - sb; const rest = it.n - off;
        if (it.keep) {
          // A heading never ends a column: it needs two lines of what follows.
          let j = q + 1; let need = it.n;
          while (j < stop && (items[j].gone || items[j].keep)) { if (!items[j].gone) need += items[j].sb + items[j].n; j++; }
          if (j < stop) need += items[j].solid ? items[j].sb + items[j].n : items[j].n < 4 ? items[j].n : 2;
          if (need > room + EPS && (y > 0 || c > 0 || !must)) break;
        }
        if (rest <= room + EPS) { col.push({ it, a: off, b: it.n, sb, y: y + sb }); y += sb + rest + it.sa; q++; off = 0; placed++; continue; }
        if (!it.solid) {
          let k = Math.floor(room + EPS);
          if (rest - k < 2) k = rest - 2; // at least two lines go over to the next column
          while (k > 2 && this.splitsWord(it, off + k)) k--; // and no word is left half on this side
          if (k >= 2) { col.push({ it, a: off, b: off + k, sb, y: y + sb }); off += k; placed++; }
        }
        break;
      }
      cols.push(col);
    }
    while (q < stop && items[q].gone) q++;
    return { cols, cur: { q, off }, done: q >= stop, placed, L };
  }

  /** The shortest columns that hold everything up to `stop`, or nothing if that is more than max lines. */
  balance(cur, stop, max, must) {
    let total = 0;
    for (let q = cur.q; q < stop; q++) { const it = this.items[q]; if (!it.gone) total += it.n + (q > cur.q ? it.sb + it.sa : -cur.off); }
    if (total <= 0) return { cols: [], cur: { q: stop, off: 0 }, done: true, placed: 0, L: 0, total: 0 };
    for (let L = Math.max(1, Math.ceil(total / this.g.cols - EPS)); L <= max; L++) { const r = this.fill(cur, L, stop, must); if (r.done) return { ...r, total }; }
    return null;
  }

  page(cur, wait, index) {
    const { items, g } = this; const cap = g.ch; const bands = []; let y = 0;
    const room = () => cap - y - (bands.length ? g.space : 0);
    const put = (band, h) => { if (bands.length) y += g.space; bands.push({ ...band, y, h }); y += h; };
    const nextSpan = (from) => { let q = from; while (q < items.length && (items[q].text || items[q].gone)) q++; return q; };
    const [here, after] = [items[cur.q]?.src ?? Infinity, items[cur.q + 1]?.src ?? Infinity].map((src) => Math.min(src, Math.floor(items.at(-1)?.src ?? 0) + 1));
    const first = here + (cur.off ? (after - here) * (cur.off / items[cur.q].n) : 0);
    const end = () => {
      this.stretch(bands, cap);
      const last = bands.at(-1); const tier = bands[0]?.it?.t === 'tier' ? bands[0].it.i / Math.max(1, bands[0].it.of - 1) : undefined;
      return { cur, bands: bands.map((b) => this.wire(b)), html: bands.map((b) => this.render(b)).join(''), first, begins: bands[0]?.it?.t === 'entry' ? bands[0].it.rank : 0, index, left: last ? cap - last.y - last.h : cap, tier, list: bands.slice(0, 2).some((b) => b.it?.t === 'board' && !b.it.rest) };
    };

    // Pictures that did not fit on the page before come first.
    while (wait.length && (!bands.length || (wait[0].px <= room() && y < cap * (wait.length > 1 ? 1 : 0.45)))) { const it = wait.shift(); put({ k: 'span', it }, Math.min(it.px, cap)); }

    for (;;) {
      let stop = nextSpan(cur.q); let fit; let S; let wall = false;
      for (;;) {
        const max = Math.floor(room() / g.lh + EPS);
        fit = this.balance(cur, stop, max, !bands.length); S = items[stop];
        if (fit && wall) { if (fit.placed) put({ k: 'cols', ...fit }, fit.L * g.lh); cur = { q: stop, off: 0 }; return end(); }
        if (!fit) {
          const f = this.fill(cur, max, stop, !bands.length);
          if (f.placed && max >= 2) { put({ k: 'cols', ...f }, max * g.lh); cur = f.cur; }
          else if (!bands.length) { const it = items[cur.q]; put({ k: 'cols', cols: [[{ it, a: cur.off, b: it.n, sb: 0, y: 0 }]], L: max }, cap); cur = { q: cur.q + 1, off: 0 }; }
          return end();
        }
        if (!S) { if (fit.placed) put({ k: 'cols', ...fit }, fit.L * g.lh); cur = fit.cur; return end(); }
        const h = fit.placed ? fit.L * g.lh : 0;
        const left = room() - h - (h ? g.space : 0);
        const startsPage = (S.t === 'tier' || (S.t === 'entry' && S.rank <= 3)) && (bands.length > 0 || h > 0);
        const company = S.t === 'entry' && items[stop + 1]?.text ? g.space + 2 * g.lh : 0; // a countdown entry needs some of its text below it
        if (S.t === 'entry' && S.img && !S.hero && !S.plain && !startsPage && S.px + company > left && S.px * 0.7 + company < left) {
          for (const a of isSide(S) ? [0.34, 0.3, 0.26].map((f) => g.cw * f) : [0.28, 0.24, 0.2].map((f) => cap * f)) { // nearly fits: try it with a smaller picture
            if (a >= pictureSize(S, g)) continue;
            const px = this.try({ ...S, a: Math.round(a) });
            if (px + company <= left) { Object.assign(S, { a: Math.round(a), px }); break; }
          }
        }
        if (S.t === 'fig' && !S.k && S.px > left && S.px * 0.74 <= left) { // the same for a picture in the text
          for (const k of [0.94, 0.88, 0.82, 0.76, 0.7]) { const px = this.try({ ...S, k }); if (px <= left) { Object.assign(S, { k, px }); break; } }
        }
        if (S.t === 'board' && S.px > left) { // and for a list with pictures
          for (const h of S.sizes) { if (h >= S.h || h < S.h * 0.64) continue; const px = this.try({ ...S, h }); if (px <= left) { Object.assign(S, { h, px }); break; } }
        }
        if (S.px + company <= left && !startsPage) { if (h) put({ k: 'cols', ...fit }, h); put({ k: 'span', it: S }, S.t === 'tier' ? cap : S.px); cur = { q: stop + 1, off: 0 }; break; }
        if (S.inOrder || startsPage) { // order matters here: the page ends and this comes next
          if (S.t === 'pre' || S.t === 'table' || S.t === 'board') {
            // What announces it goes along to the next page, if both fit there. If they do not, or if that leaves a hole, it begins here.
            let to = stop; while (to > cur.q && items[to - 1].keep) to--;
            const along = items.slice(to, stop).reduce((sum, it) => sum + it.n + it.sb, 0) * g.lh; const together = along + g.space + S.px <= cap;
            const top = !h && !bands.length;
            const first = S.t === 'table' || !together || along + left > cap * 0.36 ? this.start(S, top ? cap : left, stop, top) : null;
            if (first) { if (h) put({ k: 'cols', ...fit }, h); put({ k: 'span', it: first }, Math.min(first.px, cap)); cur = { q: stop + 1, off: 0 }; return end(); }
            if (h && together) {
              if (to === cur.q && cur.off === 0 && bands.length) return end();
              const less = to === stop ? (items[stop - 1].lead ? this.fill(cur, fit.L - (g.cols === 1 ? 2 : 1), stop) : null) : to > cur.q ? this.balance(cur, to, max, !bands.length) : null;
              if (less?.placed) { put({ k: 'cols', ...less }, less.L * g.lh); cur = less.cur; return end(); }
            }
          }
          if (h) { put({ k: 'cols', ...fit }, h); cur = { q: stop, off: 0 }; }
          if (!bands.length) { put({ k: 'span', it: S }, cap); cur = { q: stop + 1, off: 0 }; }
          return end();
        }
        // It does not fit here: it waits for the top of the next page, and the text goes on.
        S.gone = true; wait.push(S); const next = nextSpan(stop + 1);
        // But not past the next heading, or the picture would turn up in somebody else's section. (Unless that leaves half a page empty.)
        const head = items.findIndex((x, i) => i > stop && i < next && (x.t === 'h2' || x.t === 'h3') && !x.gone);
        const upTo = head > 0 ? this.balance(cur, head, max, !bands.length) : null;
        wall = !!upTo && y + (bands.length ? g.space : 0) + upTo.L * g.lh > cap * 0.6; stop = wall ? head : next;
      }
    }
  }

  /**
   * The beginning of a table or of code that does not fit: as many rows or lines as there is room for. The rest follows
   * overleaf, a table under the same headings. Nothing, if only a scrap would fit (unless the page is still empty: must).
   */
  start(S, left, at, must) {
    if (S.t === 'board') return this.startBoard(S, left, at, must);
    const code = S.t === 'pre'; const table = code ? null : S.el.querySelector('table'); const head = table?.tHead?.outerHTML ?? '';
    const all = code ? S.lines : [...table.tBodies[0].rows].map((r) => r.outerHTML);
    const part = (list) => (code ? { ...S, lines: list } : { ...S, h: `${head}<tbody>${list.join('')}</tbody>` });
    const least = must ? 1 : code ? 4 : this.g.ch < 420 ? 2 : 3;
    let k = 0; for (let hi = all.length - (must ? 1 : 2); k < hi;) { const mid = (k + hi + 1) >> 1; if (this.try(part(all.slice(0, mid))) <= left) k = mid; else hi = mid - 1; }
    const blank = (i) => code && !plain(all[i] ?? '').trim();
    for (let i = k; i >= Math.max(least, k * 0.6); i--) if (blank(i)) { k = i; break; } // code is best cut at an empty line
    if (k < least) { if (!must || all.length < 2) return null; k = 1; }
    return this.parted(at, k / all.length, part(all.slice(0, k)), part(all.slice(blank(k) ? k + 1 : k)));
  }
  /** Put the two parts of a piece in its place. */
  parted(at, share, ...parts) {
    const { src } = this.items[at]; for (const it of parts) { this.mount(it); this.size(it, it.el.getBoundingClientRect().height, this.g.lh); }
    parts[1].src = src + ((this.items[at + 1]?.src ?? Math.floor(src) + 1) - src) * share;
    this.items.splice(at, 1, ...parts); return parts[0];
  }

  /** The same for a tier list: best cut between two tiers, else between two lines of one. Its name is then repeated. */
  startBoard(S, left, at, must) {
    const all = S.rows.flatMap((r, n) => (r.items.length ? r.items.map((_, i) => ({ n, i })) : [{ n, i: 0 }])); if (S.more) all.push({ n: -1, i: 0 });
    const part = (from, to) => {
      const mine = all.slice(from, to); const more = mine.at(-1)?.n === -1 ? S.more : null;
      const rows = S.rows.flatMap((r, n) => { const its = mine.filter((x) => x.n === n); return its.length ? [{ ...r, items: r.items.slice(its[0].i, its.at(-1).i + 1), cont: r.cont || its[0].i > 0 }] : []; });
      return { ...S, rows, more, title: from ? '' : S.title };
    };
    const height = (k) => this.try(part(0, k)); let k = 0;
    for (let hi = all.length - 1; k < hi;) { const mid = (k + hi + 1) >> 1; if (height(mid) <= left) k = mid; else hi = mid - 1; }
    if (k && all[k].i) { let tier = k; while (tier && all[tier].i) tier--; if (tier && height(tier) > height(k) * 0.7) k = tier; }
    if (!must && (!k || height(k) < this.g.ch * 0.2)) return null;
    k ||= Math.min(1, all.length - 1); if (!k) return null;
    return this.parted(at, k / all.length, { ...part(0, k), cut: true }, { ...part(k, all.length), rest: true });
  }

  /** Room left at the foot of a page of a ranking goes to its pictures; between tiers it becomes air. */
  stretch(bands, cap) {
    const { g } = this; const last = bands.at(-1); if (!last) return;
    let spare = cap - last.y - last.h;
    const entries = bands.filter((b) => b.it?.t === 'entry' && !b.it.plain && b.it.img);
    if (entries.length && spare > 12) {
      for (const b of entries.filter((e) => !e.it.hero)) {
        const { it } = b; const now = pictureSize(it, g); const r = it.img.h / it.img.w; const share = spare / entries.length; let best = null;
        const sizes = isSide(it) ? [0.6, 0.56, 0.52, 0.48, 0.45, 0.42, 0.4, 0.38].map((f) => g.cw * f).filter((a) => a * r < cap * 0.82) : [0.6, 0.55, 0.5, 0.46, 0.42, 0.38, 0.34, 0.3].map((f) => cap * f).filter((a) => a <= g.cw * r * (it.cine ? 1.6 : 1.15));
        for (const a of sizes) { if (a <= now) break; const bigger = { ...it, a: Math.round(a) }; const h = this.try(bigger); if (h <= b.h + share + 0.5) { best = { it: bigger, h }; break; } }
        if (best) { const grow = best.h - b.h; b.it = best.it; b.h = best.h; for (const o of bands) if (o.y > b.y) o.y += grow; spare -= grow; }
      }
    }
    // So does the room below a tier list that goes on overleaf.
    if (last.it?.cut && spare > 0) { const it = { ...last.it, air: Math.min(9, Math.floor(spare / last.it.rows.length / 2)) }; const h = this.try(it); if (h <= last.h + spare) { last.it = it; last.h = h; } }
    // A tier is set as large as its page allows.
    const tier = bands.find((b) => b.it?.t === 'tier'); if (!tier) return;
    const { it: t } = tier; if (t.pics) return; // tierPages() has done that already
    const big = Math.max(1, g.scale); const sizes = [1.7, 1.5, 1.3, 1.2, 1.12, 1.05, 1, 0.95, 0.9, 0.87];
    const few = t.items.length < 7 && !t.more; const top = !few ? 1.12 : t.i === 0 ? 1.7 : 1.3;
    for (const x of sizes.filter((v) => v <= top)) {
      const it = { ...t, f: x * big }; const h = this.try(it);
      if (h > cap && x !== 0.87) continue;
      if (!few && !g.small) { it.air = Math.max(0, Math.min(9, Math.floor((cap - h) / Math.ceil(it.items.length / 2)) - 1)); if (this.try(it) > cap) it.air = 0; }
      tier.it = { ...it, tall: cap }; break;
    }
  }

  // ---------- Cutting ----------

  /** Does this line begin in the middle of a word? */
  splitsWord(it, line) {
    it.splits ??= {};
    if (it.splits[line] === undefined) { const at = this.lineStart(it, line); const text = it.el.textContent; it.splits[line] = LETTER.test(text[at - 1] ?? '') && LETTER.test(text[at] ?? ''); }
    return it.splits[line];
  }

  /** The character at which a line of a piece begins, as a position in its text. */
  lineStart(it, line) {
    if (!it.runs) {
      it.runs = []; let at = 0;
      const walk = document.createTreeWalker(it.el, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) { it.runs.push({ node: walk.currentNode, at }); at += walk.currentNode.length; }
      it.len = at; it.top = it.el.getBoundingClientRect().top;
    }
    const y = it.top + line * this.g.lh;
    const middle = (pos) => {
      for (let p = pos; p < Math.min(it.len, pos + 40); p++) {
        const run = it.runs.findLast((r) => r.at <= p);
        this.range.setStart(run.node, p - run.at); this.range.setEnd(run.node, p - run.at + 1);
        const r = [...this.range.getClientRects()].findLast((c) => c.width > 0);
        if (r) return (r.top + r.bottom) / 2;
      }
      return Infinity;
    };
    let lo = 1; let hi = it.len;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (middle(mid) > y) hi = mid; else lo = mid + 1; }
    return lo;
  }

  /** Lines a to b of a piece, as HTML. */
  fragment({ it, a, b, sb }) {
    const { lh } = this.g; let { el } = it;
    if (a > 0 || b < it.n) {
      const place = (pos) => { const run = it.runs.findLast((r) => r.at <= pos); return [run.node, pos - run.at]; };
      const from = a ? this.lineStart(it, a) : 0; const to = b < it.n ? this.lineStart(it, b) : it.len;
      this.range.setStart(...(a ? place(from) : [it.el, 0]));
      if (b < it.n) this.range.setEnd(...place(to)); else this.range.setEnd(it.el, it.el.childNodes.length);
      el = it.el.cloneNode(false);
      const inside = this.range.cloneContents(); if (a) trimStart(inside);
      // Cut inside the paragraph element: put the wrapper back when the range began within it.
      if (inside.firstElementChild?.tagName === 'P' && inside.childNodes.length === 1) el.append(inside);
      else { const p = it.el.firstElementChild.cloneNode(false); p.append(inside); el.append(p); }
      if (a) el.classList.add('is-rest');
      if (b < it.n) {
        el.classList.add('is-cut');
        const text = it.el.textContent; // a word broken across lines keeps its hyphen
        if (LETTER.test(text[to - 1] ?? '') && LETTER.test(text[to] ?? '')) { let n = el; while (n.lastChild) n = n.lastChild; n.textContent += '-'; }
      }
    }
    const style = `${sb ? `margin-top:${sb * lh}px;` : ''}${it.sa && b === it.n ? `margin-bottom:${it.sa * lh}px;` : ''}${['p', 'li', 'bq'].includes(it.t) ? '' : `height:${it.n * lh}px`}`;
    const out = el.cloneNode(true); if (style) out.style.cssText = style; else out.removeAttribute('style');
    return awake(out.outerHTML);
  }

  render(b) {
    const { g } = this;
    if (b.k === 'span') return `<div class="sp sp--${b.it.t}" style="top:${b.y.toFixed(1)}px">${SPAN[b.it.t](b.it, g)}</div>`;
    return b.cols.map((c, i) => (c.length ? `<div class="col" style="top:${b.y.toFixed(1)}px;left:${(i * (g.colW + g.gap)).toFixed(1)}px;width:${g.colW.toFixed(2)}px">${c.map((f) => this.fragment(f)).join('')}</div>` : '')).join('');
  }

  /** The same band as plain boxes, for the overview of all pages. Units: fractions of the text area. */
  wire(b) {
    const { g } = this; const cap = g.ch;
    if (b.k === 'span') return [{ t: b.it.t, x: 0, y: b.y / cap, w: 1, h: b.h / cap }];
    return b.cols.flatMap((c, i) => c.map((f) => ({ t: f.it.t, x: (i * (g.colW + g.gap)) / g.cw, y: (b.y + f.y * g.lh) / cap, w: g.colW / g.cw, h: ((f.b - f.a) * g.lh) / cap })));
  }
}
