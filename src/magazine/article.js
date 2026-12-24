/**
 * Reads a finished article page and takes it apart into the pieces the magazine is set from: paragraphs, headings,
 * pictures, lists, places of a ranking. It works from the page's HTML, so everything the blog can show arrives here
 * by itself, whatever it was written in. What can't be printed (a video, an interactive part) becomes a small card
 * with a link to the article.
 *
 * A piece is { t: its kind, h: its HTML, … }. press.js knows how each kind looks.
 */
import { escapeHtml, glue } from './openers.js';

const INLINE = new Set('a abbr b bdi bdo big br button cite code data del dfn em font i img input ins kbd label mark picture q ruby s samp small span strong sub sup time tt u var wbr'.split(' '));
const BLOCK = new Set('address article aside blockquote center dd details div dl dt figcaption figure footer h1 h2 h3 h4 h5 h6 header hr li main nav ol p pre section summary table ul'.split(' '));
const KEEP = new Set('a abbr b cite code del em i ins kbd mark q s samp small strong sub sup u var br'.split(' '));
const SKIP = new Set('script style template noscript link meta'.split(' '));
/** What only works on a screen. */
const LIVE = new Set('video iframe object embed audio canvas form'.split(' '));
const isLive = (el) => LIVE.has(el.localName) || el.localName.includes('-') || (el.localName === 'svg' && !el.closest('[aria-hidden="true"]') && Boolean(el.getAttribute('aria-label') ?? el.querySelector('title')));
const squash = (s) => s.replace(/\s+/g, ' ').trim();
/** Part of a line of text? A link or a <b> around whole paragraphs isn't: it wraps them like a <div>. */
const isText = (n) => n.nodeType === 3 || (n.nodeType === 1 && INLINE.has(n.localName) && !n.querySelector([...BLOCK].join()));

/**
 * @param {Document} doc the article's page
 * @param {string} url its address, for links that only work there
 * @param {(path: string) => string | undefined} idOf the id of another article in the magazine, from its address
 * @returns {{flow: object[], facts: {pictures: number, ranked: number, spoilers: number, code: number}, unsized: object[]}}
 *   unsized: the pictures whose size the page doesn't say (the ones from other sites)
 */
export function readArticle(doc, url, idOf = () => undefined) {
  const facts = { pictures: 0, ranked: 0, spoilers: 0, code: 0 }; const unsized = [];
  const here = new URL(url, location.href);

  // ---------- Text ----------

  /** Where a link leads: another article opens inside the magazine. A place in this article (a footnote, a heading) has no address on paper. */
  function link(a) {
    const raw = a.getAttribute('href') ?? ''; let to;
    try { to = new URL(raw, here); } catch { return ''; }
    if (!/^(https?|mailto):$/.test(to.protocol)) return '';
    if (to.hash && to.origin === here.origin && to.pathname === here.pathname) return '';
    const id = to.origin === location.origin && to.pathname !== here.pathname ? idOf(to.pathname) : undefined;
    if (id) return ` href="${escapeHtml(to.pathname)}" data-go="${escapeHtml(id)}"`;
    return ` href="${escapeHtml(to.href)}"${to.origin === location.origin || to.protocol === 'mailto:' ? '' : ' target="_blank" rel="noopener"'}`;
  }

  /** A run of text as clean HTML: only what a line of print can hold. Pictures and videos inside it are collected as pieces of their own. */
  function words(nodes, found) {
    let out = '';
    for (const n of nodes) {
      if (n.nodeType === 3) { out += escapeHtml(n.data); continue; }
      if (n.nodeType !== 1 || SKIP.has(n.localName)) continue;
      const name = n.localName;
      if (n.classList.contains('spoiler')) {
        const hidden = []; const inner = words((n.querySelector('.spoiler__text') ?? n).childNodes, hidden);
        facts.spoilers++; if (hidden.length) found.push(...card('covered')); // a picture can't be covered up on paper
        if (inner.trim()) out += `<span class="redact" aria-label="Spoiler, press to read it">${inner}</span>`;
        continue;
      }
      if (n.classList.contains('sr-only') || n.classList.contains('data-footnote-backref') || n.classList.contains('heading-anchor')) continue;
      if (name === 'img') { found.push(single(n)); continue; }
      if (isLive(n)) { found.push(...block(n)); continue; }
      if (name === 'svg') continue; // a small ornament
      if (name === 'input' && n.type === 'checkbox') { out += n.checked ? '☑ ' : '☐ '; continue; }
      const inner = words(n.childNodes, found);
      if (name === 'br') { out += '<br>'; continue; }
      if (name === 'a') { const attrs = link(n); out += attrs && inner.trim() ? `<a${attrs}>${inner}</a>` : inner; continue; }
      if (BLOCK.has(name)) { out += `<br>${inner}<br>`; continue; } // a list in a table, for instance
      out += KEEP.has(name) ? `<${name}>${inner}</${name}>` : inner;
    }
    return out;
  }
  const line = (el, found = []) => glue(words(el.childNodes ?? el, found)).replace(/[ \t\n\r]+/g, ' ').replace(/^(?:\s|<br>)+|(?:\s|<br>)+$/g, '');

  // ---------- Pictures ----------

  function picture(img) {
    facts.pictures++;
    const w = Number(img.getAttribute('width')); const h = Number(img.getAttribute('height'));
    const it = { src: new URL(img.getAttribute('src') ?? '', here).href.replace(location.origin, ''), set: img.getAttribute('srcset') ?? '', alt: img.getAttribute('alt') ?? '', w: w || 1200, h: h || 800 };
    if (!w || !h) unsized.push(it); return it;
  }
  const single = (img) => ({ t: 'fig', imgs: [picture(img)], cap: '' });
  const caption = (fig) => { const c = [...fig.children].find((n) => n.localName === 'figcaption'); return c ? line(c) : ''; };

  function figure(fig) {
    if (fig.classList.contains('fig-row')) {
      const items = [...fig.querySelectorAll('.fig')]; const imgs = items.map((f) => picture(f.querySelector('img')));
      const caps = items.map(caption); const cap = caption(fig);
      return [{ t: 'fig', imgs, cap, caps: caps.some(Boolean) ? caps : undefined }];
    }
    const imgs = [...fig.querySelectorAll('img')];
    if (!imgs.length || fig.querySelector('video, iframe, audio, table, pre')) return blocks(fig);
    const size = ['small', 'medium', 'wide'].find((s) => fig.classList.contains(`fig--${s}`));
    return [{ t: 'fig', imgs: imgs.map(picture), cap: caption(fig), size }];
  }

  // ---------- Blocks ----------

  function list(el, level = 0) {
    const out = []; let n = Number(el.getAttribute('start') ?? 1);
    for (const li of el.children) {
      if (li.localName !== 'li') { out.push(...(li.localName === 'ul' || li.localName === 'ol' ? list(li, level + 1) : block(li))); continue; }
      const mark = el.localName === 'ol' ? `${n++}.` : ''; const inside = []; let run = [];
      const flush = () => { const found = []; const h = line({ childNodes: run }, found); if (h) inside.push({ t: 'li', h, level }); inside.push(...found); run = []; };
      for (const n of li.childNodes) {
        if (n.nodeType === 1 && !isText(n)) {
          flush();
          if (n.localName === 'p') { run = [...n.childNodes]; flush(); } else if (n.localName === 'ul' || n.localName === 'ol') inside.push(...list(n, level + 1)); else inside.push(...block(n));
        } else run.push(n);
      }
      flush();
      const first = inside.find((x) => x.t === 'li' && x.level === level);
      if (first) { first.m = mark; first.own = true; }
      for (const x of inside) if (x.t === 'li' && x.level === level && !x.own) x.cont = true;
      out.push(...inside);
    }
    if (level === 0 && out.length) { const items = out.filter((x) => x.t === 'li'); if (items.length) { items[0].first = true; items.at(-1).last = true; } }
    return out;
  }

  /** A table holds words. The pictures in its cells come after it. */
  function table(t) {
    const found = [];
    const cell = (c) => `<${c.localName}${c.colSpan > 1 ? ` colspan="${c.colSpan}"` : ''}${c.style.textAlign ? ` style="text-align:${c.style.textAlign}"` : ''}>${line(c, found)}</${c.localName}>`;
    const row = (r) => `<tr>${[...r.cells].map(cell).join('')}</tr>`;
    const head = t.tHead ? `<thead>${[...t.tHead.rows].map(row).join('')}</thead>` : '';
    const body = `<tbody>${[...t.tBodies, ...(t.tFoot ? [t.tFoot] : [])].flatMap((b) => [...b.rows]).map(row).join('')}</tbody>`;
    return [...(t.caption ? heading('h4', t.caption) : []), { t: 'table', h: head + body }, ...found];
  }
  const heading = (t, el) => { const found = []; const h = line(el, found); return [...(h ? [{ t, h }] : []), ...found]; };

  /** Something that only works on a screen. */
  const card = (what, title = '') => [{ t: 'card', what, title: squash(title), url }];

  function block(el) {
    const name = el.localName;
    if (SKIP.has(name) || el.hidden || el.classList.contains('sr-only')) return [];
    if (name === 'p') return paragraph(el.childNodes);
    if (/^h[1-6]$/.test(name)) return heading(name === 'h1' || name === 'h2' ? 'h2' : name === 'h3' ? 'h3' : 'h4', el);
    if (name === 'ul' || name === 'ol') return list(el);
    if (name === 'hr') return [{ t: 'hr' }];
    if (name === 'blockquote') {
      const inner = blocks(el);
      if (inner.length === 1 && inner[0].t === 'p' && el.textContent.trim().length < 170) return [{ t: 'quote', h: inner[0].h }];
      return inner.map((x, i) => (x.t === 'p' ? { ...x, t: 'bq', first: i === 0, last: i === inner.length - 1 } : x));
    }
    if (name === 'pre') {
      const code = el.querySelector('code') ?? el; const spans = [...code.querySelectorAll(':scope > .line')];
      const lines = spans.length ? spans.map((l) => [...l.childNodes].map((n) => (n.nodeType === 3 ? escapeHtml(n.data) : `<span${n.getAttribute('style') ? ` style="${escapeHtml(n.getAttribute('style'))}"` : ''}>${escapeHtml(n.textContent)}</span>`)).join('')) : code.textContent.replace(/\n$/, '').split('\n').map(escapeHtml);
      facts.code += lines.length; return [{ t: 'pre', lines }];
    }
    if (name === 'table') return table(el);
    if (name === 'figure') return figure(el);
    if (name === 'details') { const s = [...el.children].find((c) => c.localName === 'summary'); return [...(s ? heading('h4', s) : []), ...blocks([...el.childNodes].filter((c) => c !== s))]; }
    if (name === 'dt') return heading('h4', el);
    if (name === 'section' && el.classList.contains('footnotes')) return [{ t: 'h4', h: 'Notes' }, ...[...el.querySelectorAll('li')].map((li, i) => ({ t: 'li', m: `${i + 1}.`, h: [...li.children].map((p) => line(p)).join(' ') || line(li), level: 0 }))];
    if (name === 'video' || name === 'iframe' || name === 'object' || name === 'embed') return card(name === 'video' || /youtu|vimeo|twitch|video/i.test(el.src ?? '') ? 'video' : 'embed', el.title);
    if (name === 'audio') return card('sound', el.title);
    if (isLive(el)) return card('live', el.getAttribute('aria-label') ?? el.querySelector('title')?.textContent ?? '');
    if (name === 'svg') return [];
    return isText(el) ? paragraph([el]) : blocks(el); // a wrapper of some kind: what is inside counts
  }

  /** A paragraph. Pictures and videos that stand in it come after it. An empty one is a pause: it leaves a line of space. */
  function paragraph(nodes) {
    const found = []; const h = line({ childNodes: nodes }, found); const out = [];
    if (h && h !== '\u00a0') out.push({ t: 'p', h }); else if (!found.length) out.push({ t: 'gap' });
    return [...out, ...found];
  }

  /** What stands in an element (or a list of nodes), piece by piece. */
  function blocks(el) {
    const out = []; let run = [];
    const flush = () => { if (run.some((n) => n.nodeType === 1 || /\S/.test(n.data))) out.push(...paragraph(run)); run = []; };
    for (const n of el.childNodes ?? el) {
      if (isText(n)) run.push(n);
      else if (n.nodeType === 1) { flush(); out.push(...block(n)); }
    }
    flush(); return out;
  }

  // ---------- Rankings ----------

  function countdown(box) {
    const cine = box.classList.contains('cine'); const out = [];
    for (const li of box.querySelectorAll('ol > .entry')) {
      facts.ranked++;
      const title = li.querySelector('h3'); const meta = title.querySelector('.m'); const img = li.querySelector('img'); const score = li.querySelector('.score');
      const name = title.cloneNode(true); name.querySelectorAll('.m, .sr-only').forEach((n) => n.remove());
      out.push({
        t: 'entry', cine, rank: Number(li.id.replace('no-', '')), name: squash(name.textContent), meta: meta ? squash(meta.textContent) : '',
        verdict: squash(li.querySelector('.v')?.textContent ?? ''), img: img ? picture(img) : null,
        score: score ? squash((score.querySelector('.s') ?? score.firstChild).textContent) : '',
      });
      const note = li.querySelector('.n'); if (note) out.push(...blocks(note));
    }
    return out;
  }
  /** The tiers of a list. An item is a picture, words, or both. */
  function tiers(box) {
    const all = [...box.querySelectorAll(':scope > .row')]; const say = (el, what) => squash(el.querySelector(what)?.textContent ?? '');
    return all.map((row, i) => {
      const items = [...row.querySelectorAll('.items > li:not(.empty)')].map((li) => { const img = li.querySelector('img'); facts.ranked++; return { name: say(li, '.it'), note: say(li, '.note'), img: img ? picture(img) : null }; });
      return { name: say(row, '.letter'), label: say(row, '.label'), items, i, of: all.length };
    });
  }
  const left = (box) => { const more = box.querySelector('.hm'); return more ? { title: squash(more.firstElementChild.textContent), items: squash(more.lastElementChild.textContent).split(' · ') } : null; };
  /** A tier list. Printed large it takes a page for every tier, otherwise it is a board that stands in the text. */
  function tierList(box, large) {
    const title = squash(box.querySelector('.heading')?.textContent ?? ''); const more = left(box);
    if (!large) return [{ t: 'board', title, rows: tiers(box), more }];
    return [...tiers(box).map((x) => ({ t: 'tier', title, ...x })), ...(more ? [{ t: 'more', ...more }] : [])];
  }

  // ---------- The article ----------

  const flow = []; const all = [...(doc.querySelector('.prose, .tierlist, .ranking-block')?.parentElement.children ?? [])];
  const lists = all.filter((el) => el.matches('.tierlist')); const others = doc.querySelector('.ranking-block .tierlist');
  for (const el of all) {
    if (el.matches('.prose')) flow.push(...blocks(el));
    else if (el.matches('.tierlist')) flow.push(...tierList(el, lists.length === 1 && !others && Boolean(el.querySelector('img')))); // the only list of an article, with pictures, gets the large pages
    else if (el.matches('.ranking-block')) for (const box of el.querySelectorAll('.countdown, .cine, .tierlist')) {
      if (box.matches('.tierlist')) { flow.push(...tierList(box, true)); continue; }
      flow.push(...countdown(box)); const more = left(box); if (more) flow.push({ t: 'more', ...more });
    }
  }
  // A pause is only worth something between two pieces of text.
  const out = [];
  for (const it of flow) { if (it.t === 'gap') { if (out.length) out.at(-1).pause = Math.min(2, (out.at(-1).pause ?? 0) + 1); } else out.push(it); }
  return { flow: out, facts, unsized };
}
