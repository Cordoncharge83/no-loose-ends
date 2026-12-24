/**
 * The reading room on /archive/: fetches an issue, lays it on the table and connects the controls.
 *
 * An issue is only text until somebody turns to a page. The open pages and one turn either way exist as real elements
 * with their pictures. Everything further off is a string, so a thick issue takes no more memory than a thin one.
 *
 * The page itself (buttons, stage, dialogs) is src/components/Magazine.astro. The parts used here:
 *   article.js  takes an article's web page apart        press.js  sets it into pages
 *   issue.js    puts the pages of an issue in order      paper.js  turns them
 */
import { readArticle } from './article.js';
import { buildIssue, pageElement } from './issue.js';
import { escapeHtml as esc, glue } from './openers.js';
import { Book } from './paper.js';

const SIZES = [[1, 'normal'], [1.15, 'large'], [1.3, 'larger']];
const FACES = ['900 20px "Fraunces Variable"', 'italic 500 20px "Fraunces Variable"', '400 16px "Newsreader Variable"', 'italic 400 16px "Newsreader Variable"', '700 16px "Instrument Sans Variable"', '500 13px "JetBrains Mono Variable"'];
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const CLOSE = '<button type="button" class="mag-x" aria-label="Close"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="m4 4 12 12M16 4 4 16"/></svg></button>';
const tidy = (s) => glue(esc(s));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** The browser's memory. Where it is switched off, things are simply not remembered. */
const remembered = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const remember = (key, value) => { try { localStorage.setItem(key, value); } catch { /* not remembered then */ } };

/**
 * @param {HTMLElement} mag the element made by Magazine.astro
 * @param {import('../lib/magazine').SiteData & { newest?: import('../lib/magazine').IssueData }} site
 */
export function createReader(mag, site) {
  const $ = (s, r = mag) => r.querySelector(s);
  const root = document.documentElement;
  const [stage, track, tools] = ['.mag-stage', '.mag-track', '.mag-top'].map((s) => $(s));
  const [prev, next, back, where, tip, plan, shelf, zoomed, issueButton] = ['.mag-prev', '.mag-next', '.mag-return', '.mag-where', '.mag-tip', '.mag-plan', '.mag-shelf', '.mag-zoom', '.mag-issue'].map((s) => $(s));
  const night = matchMedia('(prefers-color-scheme: dark)');
  const isDark = () => (root.dataset.theme ? root.dataset.theme === 'dark' : night.matches);
  const isOpen = () => root.classList.contains('is-magazine');
  const brand = Object.values(site.sections)[0].dark;
  const color = (section) => (isDark() ? site.sections[section].dark : site.sections[section].light);

  let data = null; // the issue on the table, as the blog describes it
  let texts = new Map(); // its articles, taken apart
  let issue = null; // its pages, as they are set for this window
  let shape = null; // the size of a page
  let size = Math.min(SIZES.length - 1, Math.max(0, Number(remembered('magazine-text')) || 0));
  const uncovered = new Set(); // spoilers the reader has opened
  const read = new Set(JSON.parse(remembered('magazine-read') ?? '[]')); // articles read to their last page
  const ready = new Map(); // the few pages that exist as real elements right now, by page number

  // ---------- Fetching ----------

  /** "/tech/my-post/" -> "tech/my-post", if there is such an article */
  const idOf = (path) => { let id = path.replace(/^\/|\/$/g, ''); try { id = decodeURIComponent(id); } catch { /* as it is, then */ } return Object.hasOwn(site.where, id) ? id : undefined; };

  async function text(a) {
    try {
      const res = await fetch(a.url); if (!res.ok) throw new Error(`${a.url}: ${res.status}`);
      const article = readArticle(new DOMParser().parseFromString(await res.text(), 'text/html'), a.url, idOf);
      await Promise.all(article.unsized.map(lookAt)); return article;
    } catch (err) { // the rest of the issue still opens
      console.warn(err); return { missing: true, flow: [{ t: 'card', what: 'missing', title: '', url: a.url }], facts: { pictures: 0, ranked: 0, spoilers: 0, code: 0 } };
    }
  }
  /** A picture from another site has no size in the page. The typesetter needs one, so it is fetched first, if that is quick. */
  const lookAt = (pic) => new Promise((done) => {
    const im = new Image(); setTimeout(done, 2500); im.onerror = done;
    im.onload = () => { if (im.naturalWidth && im.naturalHeight) Object.assign(pic, { w: im.naturalWidth, h: im.naturalHeight }); done(); };
    im.src = pic.src;
  });
  const fetched = new Map();
  /** An issue with the texts of its articles. Fetched once, unless something was missing. */
  function load(no) {
    if (!fetched.has(no)) {
      const job = (async () => {
        let about = site.newest?.no === no ? site.newest : null;
        if (!about) { const res = await fetch(site.issues.find((i) => i.no === no).data); if (!res.ok) throw new Error(`No. ${no}: ${res.status}`); about = await res.json(); }
        const all = new Map(await Promise.all(about.articles.map(async (a) => [a.id, await text(a)])));
        if ([...all.values()].some((t) => t.missing)) fetched.delete(no);
        return { data: about, texts: all };
      })();
      fetched.set(no, job); job.catch(() => fetched.delete(no));
    }
    return fetched.get(no);
  }

  // ---------- Pages, made when they are needed ----------

  /** Turn a page's text into real elements. This is the moment its pictures start to load. */
  function make(i, html = issue.pages[i].html) {
    const p = issue.pages[i]; const dark = isDark();
    // By night a still life has a drawing of its own. Only the one that shows is fetched.
    const el = pageElement({ ...p, html: html.replace(dark ? /<img class="[^"]*\bon-day\b[^>]*>/g : /<img class="[^"]*\bon-night\b[^>]*>/g, '') }, shape, { left: shape.mode === 'spread' && i % 2 === 1, dark, thread: thread(i) });
    el.dataset.n = i;
    for (const id of read) el.querySelector(`.ct [data-id="${CSS.escape(id)}"]`)?.classList.add('is-read');
    for (const r of el.querySelectorAll('.redact')) {
      const open = uncovered.has(r.textContent);
      r.dataset.live = ''; r.setAttribute('role', 'button'); r.tabIndex = 0; r.classList.toggle('is-open', open);
      if (open) r.removeAttribute('aria-label'); else { r.setAttribute('aria-label', 'Hidden spoiler. Press to read it.'); r.title = 'Spoiler. Press to read it.'; }
    }
    return el;
  }
  /** Facing pages are sewn with one thread: where a colour page meets a paper page it takes a colour that shows on both. */
  function thread(i) {
    const p = issue.pages[i]; const mate = shape.mode === 'spread' ? issue.pages[i % 2 ? i + 1 : i - 1] : null;
    if (!mate || (!p.solid === !mate.solid && ![p.kind, mate.kind].includes('last'))) return '';
    if (p.kind === 'last' || mate.kind === 'last') return '#17140f';
    return (p.tone ?? mate.tone) === 'dark' ? brand : 'var(--ink)';
  }
  function page(i) { if (!ready.has(i)) ready.set(i, make(i)); return ready.get(i).cloneNode(true); }
  /** The last places of a countdown, until the reader has got there: they fly past as blank paper. */
  const hides = (i) => Boolean(issue.pages[i].secret) && !read.has(issue.pages[i].art.id);
  /** A page flying past in a long jump: its words and shapes, but no pictures fetched for it. */
  const ghost = (i) => (hides(i) ? make(i, '') : ready.has(i) ? page(i) : make(i, issue.pages[i].html.replace(/<img [^>]*>/g, (m) => m.replace(/ src="[^"]*"/, ` src="${BLANK}"`).replace(/ srcset="[^"]*"/, '').replace(/ alt="[^"]*"/, ' alt=""'))));

  const book = new Book(stage, {
    count: () => issue?.pages.length ?? 0, page, ghost, hides, busy: () => changing,
    onStart: (from, to) => { anchor = null; if (!book.held) toTop(); rustle(); dress(to); hint.stop(); if (Math.abs(to - from) === 1) wayBack(null); },
    onProgress: (p) => sew(p),
    onSettle: (view) => { if (!issue) return; keepNear(view); settle(view); },
    onBack: (view) => dress(view),
    onTurn: () => toTop(),
    onTouch: () => hint.stop(),
    onBeyond: (dir) => { const other = dir > 0 ? data?.older : data?.newer; if (other) open(other.no, dir > 0 ? { kind: 'cover' } : { kind: 'back' }, dir); },
  });

  /** In a low window the page is taller than the window. A new page begins at its top. */
  function toTop() { if (root.classList.contains('is-low') && scrollY > stage.offsetTop) scrollTo({ top: stage.offsetTop, behavior: book.calm.matches ? 'auto' : 'smooth' }); }

  const facing = (view) => book.pagesOf(view).filter((n) => n !== null);

  /** Keep the open pages and one turn either way. Everything further off goes back to being text. */
  function keepNear(view) {
    const near = new Set([view, view - 1, view + 1].filter((v) => v >= 0 && v <= book.last).flatMap(facing));
    for (const i of ready.keys()) if (!near.has(i)) ready.delete(i);
    for (const i of near) if (!ready.has(i)) ready.set(i, make(i));
    const fetchAhead = () => {
      if ([...stage.querySelectorAll('.slot img')].some((m) => !m.complete)) { ahead = setTimeout(fetchAhead, 300); return; } // first what the reader is looking at
      for (const v of [view + 2, view + 3, view - 2]) for (const i of v >= 0 && v <= book.last ? facing(v) : []) for (const [tag, src] of issue.pages[i].html.matchAll(/<img [^>]*?src="([^"]+)"[^>]*>/g)) {
        if (asked.has(src) || tag.includes(isDark() ? 'on-day' : 'on-night')) continue;
        asked.add(src); const im = new Image(); const get = (name) => new RegExp(` ${name}="([^"]*)"`).exec(tag)?.[1].replace(/&amp;/g, '&');
        if (get('srcset')) { im.sizes = get('sizes'); im.srcset = get('srcset'); } im.src = src.replace(/&amp;/g, '&');
      }
      if (view >= book.last - 1 && data.older) load(data.older.no).catch(() => {}); // near the end: the next issue may be wanted soon
    };
    clearTimeout(ahead); ahead = setTimeout(fetchAhead, 400);
  }
  let ahead = 0; const asked = new Set(); // pictures fetched for pages a little further on, so that they are there in time

  // ---------- How much room there is ----------

  function measure() {
    root.classList.toggle('is-low', innerHeight - tools.offsetHeight - $('.mag-bot').offsetHeight < 390); // a phone held sideways: then the window scrolls
    const { width: vw, height: vh } = stage.getBoundingClientRect(); const low = vh < 640;
    const pad = vw < 760 ? 7 : low ? 11 : 20;
    let H = Math.min(vh - pad * 2, 960); let W = Math.min(H * (low ? 0.8 : 0.745), (vw - pad * 2 - 34) / 2);
    if (vw >= 860 && W >= 376) { H = Math.min(H, W / 0.66); return { mode: 'spread', W: Math.round(W), H: Math.round(H) }; }
    H = vh - pad * 2; W = Math.min(vw - pad * 2 - (vw < 760 ? 4 : 60), H * 0.8, 640);
    H = Math.min(H, W / 0.5);
    return { mode: 'single', W: Math.round(W), H: Math.round(H) };
  }

  /** Remember a place by article and position in its text, because page numbers change with the size of the page. */
  const place = (view = book.view) => {
    if (!issue) return null;
    const { pages } = issue; const open = facing(view).filter((n) => pages[n].kind !== 'quote'); // those may come from another article
    const i = open.find((n) => pages[n].art) ?? open[0] ?? facing(view)[0]; const p = pages[i];
    return { no: data.no, kind: p.kind, id: p.art?.id, first: p.first ?? -1, i, of: pages.length };
  };
  /** The page where a place is now. */
  const find = (at) => {
    if (!at || !issue) return 0;
    const { pages } = issue; const like = (p) => p.kind === at.kind && p.art?.id === at.id; const same = at.of === pages.length && pages[at.i];
    if (same && like(same) && (same.first ?? -1) === at.first) return at.i; // the pages are as they were then
    if (!at.id) return Math.max(0, pages.findIndex((p) => p.kind === at.kind));
    const upTo = [...pages.keys()].filter((i) => pages[i].art?.id === at.id && pages[i].kind !== 'quote' && (pages[i].first ?? -1) <= (at.first ?? -1));
    return upTo.findLast((i) => like(pages[i])) ?? upTo.at(-1) ?? issue.starts[at.id] ?? 0;
  };

  let building = 0; let anchor = null; // the place where the last page was turned: setting the type again and again does not move it
  /**
   * Set an issue for the window as it is now, and open it at a place (or where it was open). The pages on the table stay
   * there until the new ones are ready. Says whether it worked.
   */
  async function lay(wanted, next = { data, texts }) {
    let at = wanted ?? anchor ?? place(); if (!wanted) anchor = at; const was = book.view; const room = { ...measure(), size };
    if (room.W < 40) return false; // the magazine isn't on the screen
    root.classList.add('is-setting'); const run = ++building; let made = null;
    try { made = await buildIssue({ site, issue: next.data, texts: next.texts, ...room, scale: SIZES[size][0], host: $('.mag-press'), pause: () => wait(0) }); } catch (err) { console.error(err); $('.mag-press').replaceChildren(); }
    if (run !== building) return false;
    if (made) {
      if (!wanted && book.view !== was) at = place(); // somebody turned a page meanwhile
      ({ data, texts } = next); issue = made; shape = room;
      ready.clear(); book.setSize(shape); threadTrack();
      const target = book.viewOf(find(at));
      dress(target); book.show(target); if (origin) wayBack(origin);
      root.classList.add('has-issue'); if (plan.open) openPlan();
    }
    root.classList.remove('is-setting'); return Boolean(made);
  }
  /** The window or the text size has changed: set the pages again. While another issue is on its way, that waits. */
  let later = 0;
  function refit(ms = 180) {
    clearTimeout(later);
    later = setTimeout(() => {
      if (changing) { refit(); return; }
      if (!isOpen() || !issue) return;
      const now = measure(); if (now.mode === shape.mode && now.W === shape.W && now.H === shape.H && size === shape.size) { threadTrack(); return; }
      lay().catch((err) => console.error(err));
    }, ms);
  }

  let changing = false; // another issue is on its way
  let wish = null; // where somebody wants to go meanwhile: { at, go }
  /** Put another issue on the table (or the first one). dir: which way it comes from, 1 is from the right. */
  async function open(no, at, dir = 1) {
    if (changing) return; changing = true;
    const glide = async (frames, ms) => { // out over the edge of the table, and in from the other side
      if (!issue || book.calm.matches || !book.el.animate) return; await book.el.animate(frames, { duration: ms, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'both', composite: 'add' }).finished.catch(() => {}); };
    try {
      const job = load(no); job.catch(() => {}); const had = issue; if (had && (book.moving || book.riffle)) book.show(book.view); letGo();
      hint.stop(); $('.mag-say').textContent = ''; await fonts();
      if (had) { const slow = setTimeout(() => note(`Fetching No. ${no}`), 700); try { await Promise.all([job, glide([{ transform: 'none', opacity: 1 }, { transform: `translateX(${-110 * dir}vw) rotate(${-3 * dir}deg)`, opacity: 1 }], 420)]); } finally { clearTimeout(slow); } }
      let got = await job;
      while (wish) { ({ at } = wish); wish = null; no = at.no; got = await load(no); } // somebody has thought better of it
      anchor = null; if (origin?.no === no) wayBack(null);
      const done = await lay(at, got); if (!done && isOpen()) throw new Error(`No. ${no}: the pages could not be set`);
      if (done) { sayIssue(); rustle(); }
      if (done && had) { const gone = book.el.getAnimations?.() ?? []; const coming = glide([{ transform: `translateX(${110 * dir}vw) rotate(${3 * dir}deg)`, opacity: 1 }, { transform: 'none', opacity: 1 }], 480); gone.forEach((a) => a.cancel()); await coming; }
    } catch (err) {
      if (!issue) throw err; // there is still the list
      console.error(err); note(`No. ${no} could not be fetched`);
    } finally { changing = false; for (const a of book.el.getAnimations?.() ?? []) a.cancel(); }
    const then = wish; wish = null; if (then) await then.go();
  }
  function sayIssue() {
    const { title } = data; $('.mag-issue__no').textContent = `No. ${data.no}`; $('.mag-issue__t').textContent = title;
    document.title = document.title.replace(/^(Archive)(, No\. \d+)?/, `$1, No. ${data.no}`);
  }

  // ---------- What changes with the page ----------

  const number = (view) => { const n = facing(view).map((i) => i + 1); return n.length > 1 ? `${n[0]}–${n[1]}` : `${n[0]}`; };
  let sec = null; // the section whose colour the table has
  /** An arrow turns the page. At the end of the issue it leads to the next one, at the cover back to the one before. */
  const arrow = (button, more, other, word, label) => {
    const leaves = !more && Boolean(other); button.disabled = !more && !other; button.classList.toggle('is-other', leaves);
    button.querySelector('span').textContent = leaves ? `No. ${other.no}` : word; button.setAttribute('aria-label', leaves ? `To No. ${other.no}, ${other.title}` : label);
  };
  function dress(view) {
    const here = facing(view).map((i) => issue.pages[i]); const s = here.some((p) => p.tint) ? '' : ((here.findLast((p) => p.sec) ?? here[0]).sec ?? ''); // coloured paper lies on a neutral table
    if (s !== sec) { sec = s; for (const i of $('.mag-desk').children) i.classList.toggle('on', i.dataset.for === s); $('.mag-bot').style.setProperty('--desk-now', s ? `color-mix(in srgb, ${site.sections[s].light} var(--desk-mix), var(--desk-base))` : 'var(--desk-none)'); }
    where.textContent = `${number(view)} of ${issue.pages.length}`;
    arrow(prev, view > 0, data.newer, 'Back', 'Previous page'); arrow(next, view < book.last, data.older, 'Next', 'Next page');
    const art = here.findLast((p) => p.art)?.art;
    track.setAttribute('aria-valuemax', issue.pages.length); track.setAttribute('aria-valuenow', facing(view)[0] + 1);
    track.setAttribute('aria-valuetext', `Page ${number(view)} of ${issue.pages.length}${art ? `, ${art.title}` : ''}`);
  }
  let said = '';
  function settle(view) {
    if (!issue) return;
    dress(view);
    const here = facing(view).map((i) => issue.pages[i]); const art = here.find((p) => p.art)?.art;
    for (const p of here) if (p.ends && !read.has(p.ends)) {
      read.add(p.ends); remember('magazine-read', JSON.stringify([...read]));
      track.querySelector(`[data-knot="${CSS.escape(p.ends)}"]`)?.classList.add('is-tied');
      for (const i of [...ready.keys()]) if (issue.pages[i].kind === 'contents') ready.delete(i);
    }
    const words = `Page ${number(view)}${art ? `, ${art.title}` : ''}`;
    if (words !== said) { $('.mag-say').textContent = said ? words : ''; said = words; }
    const at = place(); if (isOpen()) { try { history.replaceState({ at }, '', `#${at.id ?? `no-${data.no}`}`); } catch { /* the address cannot be changed here */ } }
  }

  // ---------- The thread along the bottom: how far you have read ----------

  let T = null;
  function threadTrack() {
    if (!issue || !track.clientWidth) return; // the list is open: it is drawn when the magazine comes back
    const w = track.clientWidth; const h = track.clientHeight; const phone = innerWidth <= 760; const y = phone ? 14 : h / 2;
    const x0 = 6; const x1 = w - (phone ? 26 : 38); const at = (v) => x0 + ((x1 - x0) * v) / Math.max(1, book.last);
    const { pages, starts, order } = issue;
    const runs = order.map((a, n) => ({ a, from: book.viewOf(starts[a.id]), to: n < order.length - 1 ? book.viewOf(starts[order[n + 1].id]) : book.viewOf(pages.length - 2) }));
    const crowded = (x1 - x0) / runs.length < 15; // too many articles for a knot each: then only the colours of the thread show
    const line = (u0, u1, c) => `<path d="M${u0.toFixed(1)} ${y}H${u1.toFixed(1)}" stroke="${c}"/>`;
    const sewn = line(x0, at(runs[0].from), 'var(--ink)') + runs.map((r) => line(at(r.from), at(r.to), color(r.a.section))).join('') + line(at(runs.at(-1).to), x1, 'var(--ink)');
    track.querySelector('svg')?.remove();
    track.insertAdjacentHTML('afterbegin', `<svg aria-hidden="true"><defs><clipPath id="mag-read"><rect x="0" y="0" width="0" height="${h}"/></clipPath></defs>
      <g fill="none" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="0.1 8" opacity=".5">${line(x0, x1, 'currentColor')}</g>
      <g fill="none" stroke-width="4.4"${crowded ? '' : ' stroke-linecap="round" stroke-dasharray="9 7"'} clip-path="url(#mag-read)">${sewn}</g>
      ${crowded ? '' : runs.map((r) => `<circle data-knot="${esc(r.a.id)}"${read.has(r.a.id) ? ' class="is-tied"' : ''} style="--c:${color(r.a.section)}" cx="${at(r.from).toFixed(1)}" cy="${y}" r="5.4" stroke-width="3"/>`).join('')}
      <g class="mag-needle"><path d="M-3 0C-3-2.4 0-3.1 4-3.1L34-.5Q36 0 34 .5L4 3.1C0 3.1-3 2.4-3 0ZM0 0C0 1 1 1.3 2.5 1.3H8C9 1.3 9.4.7 9.4 0S9-1.3 8-1.3H2.5C1-1.3 0-1 0 0Z" fill="currentColor" fill-rule="evenodd" transform="rotate(-5)${phone ? ' scale(.72)' : ''}"/></g></svg>`);
    T = { at, x0, x1, y, runs, clip: track.querySelector('clipPath rect'), needle: track.querySelector('.mag-needle') };
    if (book.count) sew(book.view);
  }
  function sew(p) { if (!T) return; const x = T.at(p); T.clip.setAttribute('width', x.toFixed(1)); T.needle.style.transform = `translate(${x.toFixed(1)}px,${T.y}px)`; }

  /** The view at a point of the thread. Close to a knot it is the first page of that article. */
  const viewAt = (clientX, reach = 7) => {
    const x = clientX - track.getBoundingClientRect().left; const near = T.runs.length < 60 ? T.runs.map((r) => [Math.abs(T.at(r.from) - x), r.from]).sort((a, b) => a[0] - b[0])[0] : null;
    return near && near[0] <= reach ? near[1] : Math.round(Math.min(1, Math.max(0, (x - T.x0) / (T.x1 - T.x0))) * book.last);
  };
  function showTip(clientX, reach) {
    const v = viewAt(clientX, reach); const art = facing(v).map((i) => issue.pages[i]).findLast((p) => p.art)?.art;
    tip.textContent = `${art ? `${art.title}, ` : v === 0 ? 'Cover, ' : ''}page ${number(v)}`;
    tip.classList.add('on'); const half = tip.offsetWidth / 2; const r = track.getBoundingClientRect();
    const min = half - r.left + 6; const max = innerWidth - r.left - half - 6;
    tip.style.left = `${Math.min(max, Math.max(min, T.at(v)))}px`;
  }
  let steer = null; const reachOf = (e) => (e.pointerType === 'mouse' ? 7 : 11);
  const steerTo = (e) => { showTip(e.clientX, reachOf(e)); if (!steer) return; const v = viewAt(e.clientX, reachOf(e)); sew(v); where.textContent = `${number(v)} of ${issue.pages.length}`; };
  track.addEventListener('pointerdown', (e) => {
    if (!issue || changing || e.button || book.riffle) return;
    const r = track.getBoundingClientRect(); if (e.pointerType !== 'mouse' && (e.clientX < r.left + 10 || e.clientX > r.right - 10)) return; // that thumb meant the arrow beside it
    steer = { id: e.pointerId }; try { track.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ } steerTo(e);
  });
  track.addEventListener('pointermove', (e) => { if (issue && (e.pointerType === 'mouse' || steer)) steerTo(e); });
  track.addEventListener('pointerleave', () => { if (!steer) tip.classList.remove('on'); });
  track.addEventListener('pointerup', (e) => { if (!steer) return; steer = null; const v = viewAt(e.clientX, reachOf(e)); if (e.pointerType !== 'mouse') tip.classList.remove('on'); if (v === book.view) { sew(v); dress(v); } else go(v); });
  function letGo() { tip.classList.remove('on'); if (!steer) return; steer = null; if (issue) { sew(book.view); dress(book.view); } }
  track.addEventListener('pointercancel', letGo);

  // ---------- Going places ----------

  const step = (dir) => { if (issue && !changing) book.step(dir); };
  /** From now on, the browser's Back button leads to where the reader is now. */
  const push = (to) => { try { history.pushState({ at: to }, ''); } catch { /* the address cannot be changed here */ } };
  /** Go to a view. After a long jump, offer the way back. */
  function go(view) {
    const from = book.view; if (!issue || changing || (view === from && !book.riffle)) return;
    if (Math.abs(view - from) > 1 && !book.riffle) { if (from > 0) wayBack(place()); push(place(view)); }
    book.jump(view);
  }
  let origin = null; // where the reader came from, as a place, because page numbers change with the window
  function wayBack(at) {
    origin = at; back.hidden = !at; if (!at) return;
    back.textContent = at.no === data.no ? `Back to page ${facing(book.viewOf(find(at)))[0] + 1}` : `Back to No. ${at.no}`;
  }
  const towards = (no) => (data && no > data.no ? -1 : 1); // older issues come from the right
  /** Go to a place, in this issue or in another one. */
  async function visit(at, { remind = true } = {}) {
    if (changing) { wish = { at, go: () => visit(at, { remind }) }; return; }
    if (!issue) return;
    if (at.no === data.no) { go(book.viewOf(find(at))); return; }
    const from = remind && book.view > 0 ? place() : null; push(at);
    await open(at.no, at, towards(at.no)); if (from && from.no !== data.no) wayBack(from);
  }
  /** Go to a place that the address already has: there is nothing to add to the browser's history. */
  async function arrive(at) {
    if (changing) { wish = { at, go: () => arrive(at) }; return; }
    if (!issue || at.no !== data.no) { await open(at.no, at, towards(at.no)); return; }
    const view = book.viewOf(find(at)); if (view === book.view && !book.riffle) settle(view); else book.jump(view);
  }
  const toArticle = (id) => visit({ no: site.where[id], id, kind: 'open' });
  back.onclick = () => { const at = origin; wayBack(null); if (changing || at.no === data.no) arrive(at); else visit(at, { remind: false }); };
  prev.onclick = () => step(-1);
  next.onclick = () => step(1);

  /** Where the address leads: #no-2 is an issue, #tech/my-post an article. The browser's history knows the page as well. Nothing, if there is no such place. */
  function addressed() {
    let hash = location.hash.slice(1); try { hash = decodeURIComponent(hash); } catch { /* as it is, then */ }
    const at = history.state?.at ?? (Object.hasOwn(site.where, hash) ? { id: hash, kind: 'open' } : { no: Number(/^no-(\d+)$/.exec(hash)?.[1]), kind: 'cover' });
    const no = site.where[at.id] ?? at.no; // the article may be in another issue by now
    return site.issues.some((i) => i.no === no) ? { ...at, no } : null;
  }
  addEventListener('popstate', () => { const at = addressed(); if (at && isOpen() && (issue || changing)) { wayBack(null); arrive(at); } }); // back to the list: see Magazine.astro

  // ---------- Controls ----------

  $('.mag-contents').onclick = () => { if (issue) go(book.viewOf(issue.pages.findIndex((p) => p.kind === 'contents'))); };
  $('.mag-size').onclick = () => {
    size = (size + 1) % SIZES.length; remember('magazine-text', size); saySize(); if (!$('.mag-size span').offsetWidth) note(`Text: ${SIZES[size][1]}`); refit(0);
  };
  const saySize = () => { $('.mag-size').setAttribute('aria-label', `Text size: ${SIZES[size][1]}`); $('.mag-size span').textContent = size ? `Text: ${SIZES[size][1]}` : 'Text size'; };
  let noted = 0; const note = (words) => { const n = $('.mag-note'); n.textContent = words; n.classList.add('on'); clearTimeout(noted); noted = setTimeout(() => n.classList.remove('on'), 1600); };
  addEventListener('keydown', () => { hint.stop(); book.settlePeeks(); }, { once: true }); // with a keyboard, pages should not move by themselves
  addEventListener('keydown', (e) => {
    if (!issue || !isOpen() || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || mag.querySelector('dialog[open]')) return;
    if (e.target.matches?.('input,select,textarea')) return;
    const live = e.target.closest?.('.redact:not(.is-open)'); if (live && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); uncover(live); return; }
    const on = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1, ...(e.target === track && { ArrowUp: 1, ArrowDown: -1 }) }[e.key];
    if (on) { e.preventDefault(); step(on); } else if (e.key === 'Home') { e.preventDefault(); go(0); } else if (e.key === 'End') { e.preventDefault(); go(book.last); }
  });

  // Zoomed in with two fingers, one finger moves the view and does not turn the page.
  window.visualViewport?.addEventListener('resize', () => { book.zoomed = visualViewport.scale > 1.05; stage.style.touchAction = book.zoomed ? 'auto' : ''; });

  // Links, pictures and spoilers on the pages.
  function uncover(el) { uncovered.add(el.textContent); ready.clear(); book.ready.clear(); keepNear(book.view); el.classList.add('is-open'); el.removeAttribute('aria-label'); el.removeAttribute('title'); book.rest(); }
  mag.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return; // in a new tab, please
    const link = e.target.closest('[data-go]'); if (link) { e.preventDefault(); closeAll(); toArticle(link.dataset.go); return; }
    const other = e.target.closest('[data-issue]'); if (other) { e.preventDefault(); closeAll(); visit({ no: Number(other.dataset.issue), kind: 'cover' }, { remind: false }); return; }
    const spoiler = e.target.closest('.mag-stage .redact:not(.is-open)'); if (spoiler) { uncover(spoiler); return; }
    const pic = e.target.closest('.mag-stage [data-zoom]'); if (pic) zoom(pic);
  });
  const closeAll = () => { for (const d of mag.querySelectorAll('dialog[open]')) d.close(); };
  for (const d of mag.querySelectorAll('dialog')) d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('.mag-x') || e.target.matches('.mag-zoom__at')) d.close(); });

  function zoom(pic) {
    const img = $('img', pic); const w = Number(img.getAttribute('width')); const h = Number(img.getAttribute('height'));
    const largest = (img.getAttribute('srcset') ?? '').split(/,\s+/).map((c) => c.trim().split(/\s+/)).filter((c) => c[1]).sort((a, b) => parseFloat(b[1]) - parseFloat(a[1]))[0]?.[0] ?? img.src;
    zoomed.innerHTML = `${CLOSE}<div class="mag-zoom__at" tabindex="0" aria-label="Picture, can be scrolled when it is close up"><img src="${esc(largest)}" alt="${esc(img.alt)}"></div>${img.alt ? `<p>${esc(img.alt)}</p>` : ''}`;
    const at = $('.mag-zoom__at', zoomed); const big = $('img', at); big.style.backgroundImage = `url("${(img.currentSrc || img.src).replace(/["\\]/g, '\\$&')}")`; // until the large one is there
    zoomed.showModal();
    // The whole picture, or close enough to read what is in it. Where the whole picture is hardly larger than it was on the page, close up comes first.
    const whole = () => Math.min(at.clientWidth, (at.clientHeight * w) / h, w * 1.6);
    const close = () => Math.max(whole() * 2, Math.min(w * 1.1, 1400)); let near = whole() < pic.getBoundingClientRect().width * 1.5 && w > whole() * 1.2;
    const draw = () => { const W = near ? close() : whole(); big.style.width = `${W}px`; big.style.height = `${(W * h) / w}px`; big.classList.toggle('is-close', near); };
    draw();
    big.onclick = (e) => { const r = big.getBoundingClientRect(); const u = (e.clientX - r.left) / r.width; const v = (e.clientY - r.top) / r.height; near = !near; draw(); at.scrollTo(u * big.offsetWidth - at.clientWidth / 2, v * big.offsetHeight - at.clientHeight / 2); };
    addEventListener('resize', draw); zoomed.addEventListener('close', () => { removeEventListener('resize', draw); zoomed.replaceChildren(); }, { once: true });
  }

  // ---------- The shelf: all issues ----------

  function openShelf() {
    shelf.innerHTML = `<div class="mag-sheet"><header><h2 id="mag-shelf-h">All issues</h2>${CLOSE}</header><ol class="mag-covers">${site.issues.map((i) => `<li><a href="#no-${i.no}" data-issue="${i.no}"${i.no === data?.no ? ' aria-current="true"' : ''}><span class="mag-cover"><b>No. ${i.no}</b><img src="${esc(i.cover)}" alt="" loading="lazy" width="1200" height="1200"></span><strong>${esc(i.title)}</strong><small>${i.count} ${i.count === 1 ? 'article' : 'articles'}</small></a></li>`).join('')}</ol></div>`;
    shelf.showModal();
  }
  if (issueButton.matches('button')) issueButton.onclick = openShelf;

  // ---------- All pages of this issue ----------

  const wires = (p) => {
    if (p.bands) return p.bands.flat().map((b) => `<rect class="w-${b.t}" x="${(7 + b.x * 60).toFixed(1)}" y="${(9 + b.y * 80).toFixed(1)}" width="${(b.w * 60).toFixed(1)}" height="${Math.max(0.8, b.h * 80 - 1.1).toFixed(1)}"/>`).join('');
    const on = p.solid ? 'w-on' : 'w-h2'; const tint = p.solid ? 'w-tint' : 'w-fig';
    const big = { cover: '<circle cx="37" cy="54" r="24" class="w-ring"/><path d="M8 17h58v8H8z" class="w-on"/>', letter: '<path d="M8 12h50v5H8zM8 20h56v5H8zM8 28h40v5H8z" class="w-h2"/>', contents: `<path d="M8 9h44v9H8z" class="w-h2"/>${[0, 1, 2, 3, 4, 5, 6].map((i) => `<path d="M8 ${26 + i * 10}h8v6h-8zM20 ${27 + i * 10}h42v2.4h-42z" class="w-p"/>`).join('')}`, open: `<path d="M8 9h52v7H8zM8 19h38v7H8z" class="${on}"/><path d="M8 48h58v38H8z" class="${tint}"/>`, one: '<path d="M22 14h30v30H22z" class="w-tint"/><path d="M8 62h50v8H8zM8 73h36v8H8z" class="w-on"/>' }[p.kind];
    return big ?? `<path d="M8 38h52v7H8zM8 48h44v7H8z" class="${on}"/>`;
  };
  const thumb = (i) => { const p = issue.pages[i]; return `<svg class="mag-th"${p.sec ? ` data-section="${p.sec}"` : ''} viewBox="0 0 74 100" aria-hidden="true" style="${p.print ? `--print:${p.print};` : ''}${p.solid ? `background:${p.solid}` : ''}">${wires(p)}</svg>`; };
  function openPlan() {
    if (!issue) return;
    const views = Array.from({ length: book.last + 1 }, (_, v) => v);
    plan.innerHTML = `<div class="mag-sheet"><header><h2 id="mag-plan-h">All pages</h2>${CLOSE}</header><ol class="mag-grid">${views.map((v) => { const n = facing(v); const art = n.map((i) => issue.pages[i]).find((p) => p.opens)?.art; return `<li><button type="button" data-v="${v}" aria-label="Page ${number(v)}${art ? `, ${esc(art.title)} begins` : ''}"${v === book.view ? ' aria-current="page"' : ''}><span class="mag-pair"></span><small${art ? ` data-section="${art.section}"` : ''}>${art ? tidy(art.title) : number(v)}</small></button></li>`; }).join('')}</ol></div>`;
    if (!plan.open) plan.showModal();
    // The small pictures are drawn as they scroll into view.
    const seen = new IntersectionObserver((list) => { for (const e of list) if (e.isIntersecting) { const v = Number(e.target.dataset.v); $('.mag-pair', e.target).innerHTML = facing(v).map(thumb).join(''); seen.unobserve(e.target); } }, { root: $('.mag-sheet', plan), rootMargin: '300px' });
    for (const b of plan.querySelectorAll('[data-v]')) { seen.observe(b); b.onclick = () => { plan.close(); go(Number(b.dataset.v)); }; }
    plan.querySelector('[aria-current]')?.scrollIntoView({ block: 'center' });
  }
  $('.mag-pages').onclick = () => { menu(false); openPlan(); };

  // On a phone, what is needed less often waits behind three dots.
  const more = $('.mag-more');
  const menu = (on) => { tools.classList.toggle('is-open', on); more.setAttribute('aria-expanded', String(on)); };
  more.onclick = () => menu(!tools.classList.contains('is-open'));
  addEventListener('pointerdown', (e) => { if (!e.target.closest?.('.mag-more, .mag-tools')) menu(false); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && tools.classList.contains('is-open')) { menu(false); more.focus(); } });

  // ---------- Sound, off until asked for ----------

  let audio = null; let noise = null; let loud = false;
  $('.mag-sound').onclick = (e) => {
    loud = !loud; e.currentTarget.setAttribute('aria-pressed', loud);
    if (loud && !audio) {
      audio = new (window.AudioContext ?? window.webkitAudioContext)(); noise = audio.createBuffer(1, audio.sampleRate * 0.7, audio.sampleRate);
      const d = noise.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = 0.86 * b + 0.14 * w; d[i] = w * 0.42 + b * 1.4; }
    }
    if (loud) { audio.resume(); rustle(); }
  };
  /** Paper: a soft hiss that rises as the page lifts and drops as it lands. */
  function rustle() {
    if (!loud || !audio) return;
    const t = audio.currentTime; const src = audio.createBufferSource(); src.buffer = noise; src.playbackRate.value = 0.85 + Math.random() * 0.3;
    const band = audio.createBiquadFilter(); band.type = 'bandpass'; band.Q.value = 0.7; band.frequency.setValueAtTime(1500, t); band.frequency.linearRampToValueAtTime(4200, t + 0.2); band.frequency.exponentialRampToValueAtTime(700, t + 0.55);
    const vol = audio.createGain(); vol.gain.setValueAtTime(0.0001, t); vol.gain.linearRampToValueAtTime(0.26, t + 0.13); vol.gain.exponentialRampToValueAtTime(0.06, t + 0.36); vol.gain.linearRampToValueAtTime(0.18, t + 0.44); vol.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    src.connect(band).connect(vol).connect(audio.destination); src.start(t, Math.random() * 0.05, 0.62);
  }

  // The cover lifts its edge now and then until somebody touches it.
  const hint = { n: 0, start() { this.timer = setTimeout(() => { if (issue && isOpen() && book.view === 0 && !book.moving && !document.hidden) { book.peek(1, 0.085, 420); setTimeout(() => book.settlePeeks(), 700); this.n++; } if (this.n < 3) this.start(); }, this.n ? 4200 : 1500); }, stop() { clearTimeout(this.timer); this.n = 9; } };

  // ---------- Begin ----------

  let faces; /** Lines can only be measured once the typefaces are there. */
  function fonts() { faces ??= Promise.all(FACES.map((f) => document.fonts.load(f).catch(() => {}))); return faces; }

  saySize();
  new ResizeObserver(() => refit()).observe(stage); addEventListener('resize', () => refit());
  new ResizeObserver(() => threadTrack()).observe(track);
  const repaint = () => { if (!issue) return; ready.clear(); if (isOpen()) { book.show(book.view); threadTrack(); } };
  night.addEventListener('change', repaint); new MutationObserver(repaint).observe(root, { attributes: true, attributeFilter: ['data-theme'] });

  const reader = {
    /** Open the magazine: at the address, else where the reader was before, else at the newest cover. Also when it comes back after the list. */
    async start() {
      const at = addressed();
      if (issue || changing) { refit(0); if (at) await arrive(at); else if (issue) settle(book.view); return; }
      await arrive(at ?? { no: site.issues[0].no, kind: 'cover' });
      if (issue && book.view === 0) hint.start();
    },
    /** The list has taken over: the address no longer points into the magazine. */
    leave() { hint.stop(); closeAll(); try { history.replaceState(null, '', location.pathname + location.search); } catch { /* the address cannot be changed here */ } },
    // For the tests, and for looking around in the browser's console: document.querySelector('.mag').reader
    book, go, lay, open, visit, ready, get issue() { return issue; }, get data() { return data; }, get shape() { return shape; }, get texts() { return texts; },
    show(view) { anchor = null; dress(view); book.show(view); },
  };
  mag.reader = reader;
  return reader;
}
