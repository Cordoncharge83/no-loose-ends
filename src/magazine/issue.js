/**
 * The issue: which page comes after which.
 *
 * Takes the articles of one issue, lets the typesetter cut them into pages, and puts a cover, a contents page, opening
 * pages and the odd advert around them. Everything comes from the blog's own data, so a new article needs nothing but
 * its own file. The result is a plain list of pages, each a small piece of HTML waiting to be needed.
 */
import { Press, asleep, awake, image, pageGeometry, pageSizes } from './press.js';
import { escapeHtml as esc, fitOpening, glue, isSolid, openingHtml, splitTitle } from './openers.js';

const tidy = (s) => glue(esc(s));
const plain = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&\w+;|&#\d+;/g, 'x');
const wordsIn = (flow) => flow.flatMap((it) => (it.t === 'board' ? [...it.rows, { items: it.more?.items }] : [it])).reduce((n, it) => n + [it.h, it.verdict, it.name, ...(it.items ?? []).map((x) => (typeof x === 'string' ? x : `${x.name} ${x.note}`))].filter(Boolean).reduce((m, s) => m + plain(s).split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length, 0), 0);
const many = (n, one, more) => (n === 1 ? one : more);

/** Newest first, but never two from the same section in a row if it can be helped, so loud pages and quiet pages take turns. */
export function runningOrder(list) {
  const left = [...list]; const out = [];
  const count = (s) => left.filter((a) => a.section === s).length;
  while (left.length) {
    const prev = out.at(-1)?.section;
    const next = left.find((a) => a.section !== prev && count(a.section) > left.length / 2) ?? left.find((a) => a.section !== prev) ?? left[0];
    out.push(next); left.splice(left.indexOf(next), 1);
  }
  return out;
}

/** A page as a real element. This is the moment its pictures start to load. */
export function pageElement(p, shape, { left = false, dark = false, thread = '' } = {}) {
  const el = document.createElement('section'); const card = p.kind === 'cover' || p.kind === 'back';
  el.className = `pg pg--${left ? 'l' : 'r'}${p.solid ? ' pg--solid' : ''}${card ? ' pg--card' : ''}${p.tint ? ' pg--tint' : ''}${p.look ? ` look-${p.look}` : ''}${pageSizes(shape)} pg-${p.kind}`;
  if (p.sec) el.dataset.section = p.sec;
  if (p.tone === 'dark' || (dark && !p.solid)) el.dataset.tone = 'dark';
  el.style.cssText = `${p.print ? `--print:${p.print};` : ''}${p.vars ? `${p.vars};` : ''}${p.solid ? `--solid:${p.solid};` : ''}${p.tint ? `--tint:${p.tint}%;` : ''}${thread ? `--thread:${thread};` : ''}`;
  el.innerHTML = p.html;
  return el;
}

// ---------- Pages with a design of their own ----------

const NUMERALS = '<div aria-hidden="true"><b>3</b><b>2</b><b>1</b></div>';
const TEASE = '<div class="tz"><p>And number one<span>is…</span></p></div>';
const TOP3 = `<div class="t3"><p>The top three</p>${NUMERALS}</div>`;
const QUOTE = (text) => `<div class="qt"><blockquote${text.length > 110 ? ' class="is-long"' : ''}>${tidy(text)}</blockquote></div>`;

// What stands at the foot of a page that has room left.
const SAY = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
const say = (n) => SAY[n] ?? String(n);
const TO_GO = (n, room) => `<div class="tail tail--three" style="height:${room}px"><p>${say(n)} to go.</p></div>`;
const DOWN = (n, rest, room) => `<div class="tail tail--three" style="height:${room}px"><p>${say(n)} down,<br><span>${say(rest).toLowerCase()} to go.</span></p></div>`;
const THREE = (room) => `<div class="tail tail--three" style="height:${room}px"><p>And now,<br>the top three.</p>${room > 250 ? NUMERALS : ''}</div>`;
const ALMOST = (room) => `<div class="tail tail--three" style="height:${room}px"><p>And number one<br><span>is…</span></p></div>`;
const HIDDEN = (room) => `<div class="tail tail--hidden" style="height:${room}px"><p>Covered words are spoilers. Press to read them, <span class="redact">like this</span></p></div>`;
const KNOT = (room) => `<div class="tail tail--knot" style="height:${room}px"><i class="knot" style="--k:${Math.round(room * 0.8)}px"></i></div>`;
const PULL = (text) => (room) => `<div class="tail tail--pull" style="height:${room}px"><blockquote>${tidy(text)}</blockquote></div>`;

/** Number one gets a page to itself: the numeral behind its picture. */
function numberOne(e, W) {
  const facts = [e.meta, e.score && `${e.score}/10`].filter(Boolean).map(esc).join(' · ');
  const r = e.img ? e.img.h / e.img.w : 0; const kind = !e.img ? 'bare' : r > 1.15 ? 'tall' : r < 0.8 ? 'wide' : 'square';
  return `<div class="one one--${kind}"><b class="one__no" aria-hidden="true">1</b>${e.img ? image(e.img, W * 0.95) : ''}<h3${e.name.length > 22 ? ' class="is-long"' : ''}><span class="sr-only">Number one: </span>${tidy(e.name)}</h3>${facts ? `<p>${facts}</p>` : ''}</div>`;
}

/**
 * Set the whole issue for one page size.
 *
 * @param {object} o
 * @param {object} o.site    the blog (SiteData in src/lib/magazine.ts)
 * @param {object} o.issue   the issue (IssueData)
 * @param {Map<string, {flow: object[], facts: object}>} o.texts what article.js read, by the article's id
 * @param {'spread'|'single'} o.mode two pages side by side, or one
 * @param {number} o.W       a page's width, H its height, scale the size of the text (1 is normal)
 * @param {HTMLElement} o.host an element off screen, for measuring
 * @param {() => Promise<void>} [o.pause] called after every article, so that the page stays responsive
 * @returns {Promise<{pages: object[], starts: Record<string, number>, order: object[]}>} starts: an article's first page
 */
export async function buildIssue({ site, issue, texts, mode, W, H, scale, host, pause }) {
  const spread = mode === 'spread'; const shape = { mode, W, H };
  const order = runningOrder(issue.articles);
  const titleOf = (section) => esc(site.sections[section].title);
  const date = (iso, o = { day: 'numeric', month: 'long', year: 'numeric' }) => new Date(`${iso}T12:00:00Z`).toLocaleDateString(site.locale, { ...o, timeZone: 'UTC' });
  const amount = (n) => n.toLocaleString(site.locale);
  /** The title without what follows its colon, for the places where there is little room. Unless two would then be the same. */
  const stems = [...order, ...issue.earlier].map((a) => splitTitle(a.title).title);
  const short = (a) => { const stem = splitTitle(a.title).title; return tidy(stems.filter((s) => s === stem).length > 1 ? a.title : stem); };
  const cover = `<img class="NAME" src="${esc(site.issues.find((i) => i.no === issue.no).cover)}" alt="ALT" decoding="sync" width="1200" height="1200">`;
  /** An address inside the magazine opens there, any other as a normal link. */
  const goes = (href) => { const id = Object.keys(site.where).find((k) => `/${k}/` === `${href.replace(/\/?$/, '/')}`); return `href="${esc(href)}"${id ? ` data-go="${esc(id)}"` : /^https?:/.test(href) ? ' target="_blank" rel="noopener"' : ''}`; };

  host.style.cssText = `--W:${W}px;--H:${H}px`;
  const press = new Press(host); const pages = []; const starts = {};
  const onRight = () => spread && pages.length % 2 === 0;
  const add = (kind, html, o = {}) => { const p = { kind, html, ...o }; if (o.sec) p.print = site.sections[o.sec].light; pages.push(p); return p; };
  /** The foot of a page, if it is as tall as the room there: tail(room) is its HTML. */
  const atFoot = (tail, room, p) => { const html = tail(room); const el = pageElement({ ...p, html: `<div class="body">${html}</div>` }, shape); host.append(el); const inside = el.querySelector('.tail').firstElementChild; const h = inside.getBoundingClientRect().height; el.remove(); return h + 14 <= room ? html : ''; };
  /** For pages whose type is fitted to them: on the measuring table, change what has to be changed, take the result. */
  const fitted = (p, change) => { const el = pageElement({ ...p, html: asleep(p.html) }, shape); host.append(el); try { change(el); p.html = awake(el.innerHTML); } finally { el.remove(); } return p; };

  // ---------- The first pages ----------

  const seen = new Set(); const firsts = order.filter((a) => !seen.has(a.section) && seen.add(a.section));
  const headlines = [...firsts, ...order.filter((a) => !firsts.includes(a))].slice(0, 3);
  fitted(add('cover', `<div class="cv"><p class="cv__top"><span>No. ${issue.no}</span><span>${esc(site.tagline.replace(/\.$/, ''))}</span><span>${esc(issue.title)}</span></p>
    <h1 class="cv__mast">${esc(site.name)}</h1>${cover.replace('NAME', 'cv__knot').replace('ALT', 'One thick thread tied into a closed knot, in the colours of the sections in this issue.')}
    <ul class="cv__lines" style="--n:${headlines.length}">${headlines.map((a) => `<li data-section="${a.section}"><a href="#${esc(a.id)}" data-go="${esc(a.id)}"><small>${titleOf(a.section)}</small><b>${short(a)}</b></a></li>`).join('')}</ul></div>`, { tone: 'dark', solid: 'var(--ink-cover)' }), (el) => {
    // The name runs across the cover. A very long one takes two lines.
    const mast = el.querySelector('.cv__mast'); const u = W / 100; const set = (v) => { mast.style.fontSize = `calc(var(--u) * ${v.toFixed(2)})`; };
    set(23); const one = Math.min(23, (23 * mast.clientWidth * 0.995) / mast.scrollWidth);
    if (one > 8.6) set(one); else { mast.classList.add('is-long'); let v = 15; while (v > 5) { set(v); if (mast.scrollWidth <= mast.clientWidth + 1 && mast.offsetHeight <= 30 * u) break; v -= 0.4; } }
  });

  const facts = { pictures: 0, ranked: 0, spoilers: 0, code: 0 }; let words = 0;
  for (const a of order) { const t = texts.get(a.id); for (const k of Object.keys(facts)) facts[k] += t.facts[k]; words += wordsIn(t.flow); }
  const minutes = order.reduce((n, a) => n + a.minutes, 0);
  const ranked = order.find((a) => texts.get(a.id).facts.ranked); const coded = order.find((a) => texts.get(a.id).facts.code); const hiding = order.find((a) => texts.get(a.id).facts.spoilers);
  const numbers = [
    [order.length, many(order.length, 'article', 'articles')], [words, many(words, 'word', 'words')], [facts.ranked, many(facts.ranked, 'thing ranked', 'things ranked'), ranked],
    [facts.pictures, many(facts.pictures, 'picture', 'pictures')], [facts.code, many(facts.code, 'line of code', 'lines of code'), coded], [facts.spoilers, many(facts.spoilers, 'spoiler, covered up', 'spoilers, covered up'), hiding], [minutes, many(minutes, 'minute of reading', 'minutes of reading')],
  ].filter(([n]) => n > 0).slice(0, 6);
  // Every number is printed in the colour of a section: its own, if it has one, else the one used least so far.
  const used = new Map(firsts.map((a) => [a.section, 0])); const tally = (s) => { used.set(s, (used.get(s) ?? 0) + 1); return s; };
  const inks = numbers.map(([, , a]) => (a ? tally(a.section) : null)).map((s) => s ?? tally([...used].sort((x, y) => x[1] - y[1])[0][0]));
  add('letter', `<div class="lt"><p class="lt__big">${tidy(site.welcome).replace(/ (\S+)$/, '\u00a0$1')}</p><div><p class="lt__in">This issue in numbers</p><dl>${numbers.map(([n, what], i) => `<div data-section="${inks[i]}"><dt>${amount(n)}</dt><dd>${what}</dd></div>`).join('')}</dl></div></div>`);

  const contents = (list, part, says) => `<div class="ct${list.length < 5 && !part ? ' is-few' : ''}"><h2>Contents</h2><p class="ct__vol">${part ? 'Continued' : `No. ${issue.no}, ${esc(issue.title)}`}</p><ol>${list.map((a) => `<li data-section="${a.section}" data-id="${esc(a.id)}"><a href="#${esc(a.id)}" data-go="${esc(a.id)}"><b class="ct__no">${(starts[a.id] ?? 0) + 1}</b><span class="ct__t">${short(a)}</span>${says ? `<span class="ct__d">${tidy(a.dek)}</span>` : ''}<span class="ct__m"><i>${titleOf(a.section)}</i> ${date(a.date, { day: 'numeric', month: 'short' })}, ${a.minutes} min<span class="ct__done"><i class="knot"></i>read</span></span></a></li>`).join('')}</ol></div>`;
  /** As many articles to a contents page as have room there. With few of them, their descriptions fit as well. */
  const shareContents = (says) => {
    const parts = [[]]; let y = 0; const probe = { kind: 'contents', html: contents(order, 0, says) };
    fitted(probe, (el) => {
      const ct = el.firstElementChild; const ol = ct.querySelector('ol'); ol.style.flex = 'none';
      const room = el.getBoundingClientRect().bottom - parseFloat(getComputedStyle(ct).paddingBottom) - ol.getBoundingClientRect().top;
      [...ol.children].forEach((li, i) => { const h = li.getBoundingClientRect().height; if (y + h > room && parts.at(-1).length) { parts.push([]); y = 0; } parts.at(-1).push(order[i]); y += h; });
    });
    return parts;
  };
  let parts = shareContents(true); const says = parts.length === 1; if (!says) parts = shareContents(false);
  const contentsAt = pages.length; parts.forEach(() => add('contents', ''));

  // ---------- Pages between the articles ----------

  const adverts = [...issue.adverts]; const quoted = new Set(); let teased = false; let fillers = 0;
  const quoteOf = (a) => a.quote ?? (a.dek.length < 120 ? a.dek : a.title);
  const advert = (ad) => add('ad', `<div class="ad">${image({ ...ad.picture, set: ad.picture.srcset }, W)}<a class="ad__h" ${goes(ad.link)}>${ad.title.split('\n').map(tidy).join('<br>')}</a><p class="ad__f">${ad.text.split('\n').map((l, i, all) => (i && i === all.length - 1 ? `<b>${tidy(l)}</b>` : tidy(l))).join('<br>')}</p></div>`, { solid: '#141210', tone: 'dark' });
  const earlier = () => { teased = true; const { no, title } = issue.older; return add('earlier', `<div class="er"><a class="er__c" href="#no-${no}" data-issue="${no}"><img src="${esc(site.issues.find((i) => i.no === no).cover)}" alt="" decoding="sync" width="1200" height="1200"><span>No. ${no}</span></a><h2>Missed No.&nbsp;${no}?</h2><p>${esc(title)}</p><ul>${issue.earlier.map((a) => `<li data-section="${a.section}"><a href="#${esc(a.id)}" data-go="${esc(a.id)}">${short(a)}</a></li>`).join('')}</ul></div>`); };
  /** Something to put on a right-hand page when what follows has to begin on the left. */
  const filler = (after) => {
    fillers++;
    const ad = adverts.shift(); if (ad) return advert(ad);
    if (!teased && issue.older && (fillers > 2 || !after)) return earlier();
    const a = [after, ...order].find((x) => x && !quoted.has(x.id)) ?? after ?? order[0]; quoted.add(a.id);
    return add('quote', QUOTE(quoteOf(a)), { sec: a.section, art: a, solid: 'var(--print)' });
  };

  // ---------- The articles ----------

  let prev = null;
  for (const a of order) {
    const look = site.sections[a.section].look; const { style } = a.opening; const quiet = style === 'still';
    if (onRight()) filler(prev);
    starts[a.id] = pages.length;
    const o = { ...a.opening, title: a.title, dek: a.dek, section: site.sections[a.section].title, site: site.name, date: a.date, width: W };
    // Some drawings come twice, the second one with large words for small pages. (On a phone they have to be larger than on a laptop, which shows two pages.)
    if (o.art?.small && W < (mode === 'single' ? 500 : 460)) o.art = { ...o.art, ...o.art.small };
    fitted(add('open', openingHtml(o), { sec: a.section, art: a, solid: isSolid(style) ? 'var(--print)' : undefined, opens: a.id }), fitOpening);

    // The text, with a standfirst before it and its last line tied off with a knot.
    const flow = texts.get(a.id).flow.map((f) => ({ ...f }));
    for (const pull of a.pulls) { const at = flow.findIndex((f) => f.t === 'p' && plain(f.h).replace(/\s+/g, ' ').trim().startsWith(pull.before)); if (at > 0) flow.splice(at, 0, { t: 'quote', h: esc(pull.text) }); }
    // (The knot holds on to the last word. In a script without spaces, to the last three signs.)
    if (flow.at(-1)?.t === 'p') flow.at(-1).h = flow.at(-1).h.replace(/((?:&[^\s;&]+;|[^\s<>&\p{Lo}]){1,20}|[^\s<>&]{0,3})$/u, '<span class="tied">$1<i class="knot"></i></span>');
    for (const f of flow) if (f.t === 'entry' && f.rank === 1) f.plain = true;
    if (!quiet || !flow.length) flow.unshift({ t: 'stand', dek: tidy(a.dek), meta: `${date(a.date)}, ${a.minutes} min read` });

    // Copyfitting: short essays are set as large as one page allows; longer pieces shift a hair if that saves a nearly empty last page.
    const tries = quiet ? [[1.3], [1.2], [1.12], [1.05], [1], [1, true], [0.97, true]] : [[1], [0.985], [0.97], [1.015], [1.03]];
    let g; let set; let best;
    for (const [s, wide] of tries) {
      g = pageGeometry({ mode, W, H, scale: scale * s, look: quiet ? 'quiet' : look === 'quiet' ? 'plain' : look, wide }); set = press.set({ section: a.section, url: a.url, flow }, g);
      const good = quiet ? set.length === 1 : set.at(-1).left < g.ch * 0.72;
      if (!best || good || (quiet && set.length < best[1].length)) best = [g, set];
      if (good) break;
      if (quiet && set.length > 3) { best = null; g = pageGeometry({ mode, W, H, scale, look: 'quiet' }); set = press.set({ section: a.section, url: a.url, flow }, g); break; } // a long essay: one page is out of reach, so the normal size it is
    }
    if (best) [g, set] = best;

    const vars = `--fs:${g.fs}px;--lh:${g.lh}px;--cw:${g.cw}px;--in:${g.inner}px;--out:${g.outer}px;--top:${g.top}px;--ch:${g.ch}px`;
    const spoilers = flow.some((f) => f.h?.includes('class="redact"'));
    const winner = flow.find((f) => f.t === 'entry' && f.rank === 1); const three = a.secret && a.places > 3; const black = { sec: a.section, art: a, solid: 'var(--ink-page)', tone: 'dark' };
    let secret = false; // from the third place on: these pages are not shown in passing
    set.forEach((p, n) => {
      if (three && p.begins === 3 && onRight()) add('top3', TOP3, { ...black, first: p.first });
      if (a.secret && p.begins && p.begins <= 3) secret = true;
      if (p.begins === 1) {
        if (onRight() && a.secret) add('tease', TEASE, { ...black, first: p.first });
        add('one', numberOne(winner, W), { sec: a.section, art: a, solid: 'var(--print)', secret, first: p.first });
      }
      // Room left over at the foot of a page is put to use: a teaser before the last places, a line from the text before a list.
      const room = Math.round(p.left - g.lh); const follows = set[n + 1]; const beside = spread && pages.length % 2 === 0; const calm = !spread || beside;
      const up = a.secret && follows ? follows.begins : 0; // the place that begins overleaf
      let tail = '';
      if (room > 130 && up === 3 && three) tail = calm ? THREE(room) : DOWN(a.places - 3, 3, room);
      else if (room > 130 && up === 1) tail = calm ? ALMOST(room) : DOWN(a.places - 1, 1, room);
      else if (room > 190 && up) tail = TO_GO(up, room);
      else if (room > 120 && (follows?.tier === 0 || (follows?.list && !quoted.has(a.id) && (n > 0 || a.quote)))) { tail = atFoot(PULL(quoteOf(a)), room, { sec: a.section, vars }); if (tail) quoted.add(a.id); }
      else if (n === 0 && room > 130 && follows && spoilers) tail = HIDDEN(room);
      const tier = p.tier === undefined ? {} : p.tier === 0 ? { solid: 'var(--print)' } : { tint: Math.round(46 - p.tier * 40) };
      add('text', `<div class="body">${p.html}${tail}</div>`, { sec: a.section, art: a, bands: p.bands, look: g.look, vars, folio: true, first: p.first, secret, starts: n === 0, ...tier, ...(n === set.length - 1 ? { ends: a.id, room } : {}) });
    });
    prev = a;
    await pause?.();
  }

  // ---------- The last pages ----------

  if (!onRight() && spread) filler(prev);
  add('last', `<div class="ls"><h2>That’s No.&nbsp;${issue.no}.<br>${tidy(site.goodbye)}</h2><p>${order.length} ${many(order.length, 'article', 'articles')}, ${amount(words)} words. Written in Markdown, set in Fraunces &amp; Newsreader.</p>${issue.older ? `<p><a href="#no-${issue.older.no}" data-issue="${issue.older.no}">Next on the pile: No.&nbsp;${issue.older.no}, ${esc(issue.older.title)}</a></p>` : ''}<p><a href="/rss.xml">Get the next one by RSS</a></p></div>`, { solid: '#ffd86b' });
  add('back', `<div class="bk">${cover.replace('NAME', '').replace('ALT', '')}<p>${esc(site.host)}</p></div>`, { tone: 'dark', solid: 'var(--ink-cover)' });

  parts.forEach((part, n) => { pages[contentsAt + n].html = contents(part, n, says); });
  pages.forEach((p, i) => {
    if (p.ends) {
      const next = order[order.findIndex((a) => a.id === p.ends) + 1];
      const nx = (room) => `<div class="tail" style="height:${room}px"><a class="nx" data-section="${next.section}" href="#${esc(next.id)}" data-go="${esc(next.id)}"><small>Next</small><b>${short(next)}</b><i>${starts[next.id] + 1}</i></a></div>`;
      const tail = next ? (p.room > 60 ? atFoot(nx, p.room, p) : '') : p.room > 190 ? KNOT(p.room) : '';
      p.html = p.html.replace(/<\/div>$/, () => `${tail}</div>`);
    }
    if (p.folio) { // the line above the text and the page number below it
      const left = spread && i % 2 === 1; const title = `<span>${short(p.art)}</span>`; const desk = `<b>${titleOf(p.sec)}</b>`;
      const own = `<a href="${esc(p.art.url)}">Read as a web page<span class="sr-only">: ${esc(p.art.title)}</span></a>`; // where an article begins and ends
      p.html = `<header class="rh">${left ? desk + title : title + desk}</header>${p.html}<footer class="fo"><b>${i + 1}</b>${p.starts || p.ends ? own : `<span>${esc(site.name)}</span>`}</footer>`;
    }
  });
  return { pages, starts, order };
}
