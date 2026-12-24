/**
 * The page turn.
 *
 * A turning page is a sheet made of narrow upright strips. Every strip shows its own slice of the same page (ordinary
 * HTML, so the words stay words) and is tilted a little further than the strip before it. Together they bend like
 * paper. Only a sheet that is moving is built this way; pages at rest are plain elements lying flat.
 *
 * Words used here:
 *   view   what the reader sees at rest. In spread mode a view is two facing pages, in single mode one page.
 *   leaf   the sheet of paper between view k and view k + 1. Turning it takes the reader from one to the other.
 *   t      how far a leaf has turned: 0 lies flat on the right, 1 lies flat on the left.
 *   to     the side a leaf is on its way to: 0 or 1.
 */
const DEG = 180 / Math.PI;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smooth = (u) => u * u * (3 - 2 * u);
const ease = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
const easeOut = (u) => 1 - Math.pow(1 - u, 3);
const make = (cls, parent) => { const d = document.createElement('div'); d.className = cls; parent?.append(d); return d; };

// Light falls from the upper left. These say how dark a sheet gets as it turns away from it, and how much a dark
// sheet shines as it passes the light.
const lit = (nx, nz) => 0.5 + 0.5 * Math.max(0, (nx * -0.42 + nz * 0.907) / 0.907);
const dim = (nx, nz) => clamp((1 - lit(nx, nz)) * 0.95, 0, 0.5);
const shine = (nx, nz) => clamp(0.62 * (Math.pow(Math.max(0, nx * -0.215 + nz * 0.976), 12) - 0.747) + 0.11 * Math.abs(nx), 0, 0.3);

class Leaf {
  /** front and back are functions that return a fresh copy of the page on that side. */
  constructor({ k, front, back, W, H, strips, bend }) {
    this.k = k; this.W = W; this.N = strips; this.w = W / strips; this.bend = bend; this.t = 0; this.to = 0;
    // Paper held at its outer edge curves most near the binding and stays flatter further out.
    this.g = Array.from({ length: strips }, (_, i) => 1 - 2 * Math.pow(1 - (i + 0.5) / strips, 2));
    this.el = make('leaf');
    this.el.setAttribute('aria-hidden', 'true');
    this.el.inert = true;
    this.strips = [];
    const over = 0.6; // each strip overlaps its neighbour a hair, so no light shows between them
    for (let i = 0; i < strips; i++) {
      const strip = make('strip', this.el);
      strip.style.cssText = `width:${this.w}px;height:${H}px`;
      const side = (copy, isBack) => {
        const face = make(isBack ? 'face face--b' : 'face', strip);
        face.style.width = `${this.w + over}px`;
        const page = copy();
        page.style.left = `${isBack ? -(W - (i + 1) * this.w - over) : -i * this.w}px`;
        make('cut', face).append(page);
        // Two fades, one from each edge. Their strengths follow the light, so neighbouring strips meet in one tone.
        const dark = page.dataset.tone === 'dark';
        const a = make(`sh sh--a${dark ? ' sh--shine' : ''}`, face); const b = make(`sh sh--b${dark ? ' sh--shine' : ''}`, face);
        return { a, b, light: dark ? shine : dim };
      };
      this.strips.push({ el: strip, f: side(front, false), b: side(back, true) });
    }
  }

  angles(t) {
    const lean = this.bend * Math.sin(Math.PI * t);
    return this.g.map((g) => clamp(Math.PI * t + lean * g, 0, Math.PI));
  }

  /** Where the free edge is: x from the binding, z above the table. */
  edge(t = this.t) {
    let x = 0; let z = 0;
    for (const a of this.angles(t)) { x += Math.cos(a) * this.w; z += Math.sin(a) * this.w; }
    return { x, z };
  }

  /** The turn that brings the free edge to x. where(t) says where the edge is; it falls as t grows. */
  turnFor(x, where = (t) => this.edge(t).x) {
    let lo = 0; let hi = 1;
    for (let i = 0; i < 14; i++) { const mid = (lo + hi) / 2; if (where(mid) > x) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
  }

  set(t) {
    this.t = t;
    const a = this.angles(t);
    let x = 0; let z = 0.5;
    for (let i = 0; i < this.N; i++) {
      const s = this.strips[i]; const phi = a[i];
      s.el.style.transform = `translate3d(${x.toFixed(2)}px,0,${z.toFixed(2)}px) rotateY(${(-phi * DEG).toFixed(3)}deg)`;
      const inner = i ? (a[i - 1] + phi) / 2 : phi;
      const outer = i < this.N - 1 ? (a[i + 1] + phi) / 2 : phi;
      if (phi < 1.95) {
        s.f.a.style.opacity = s.f.light(-Math.sin(inner), Math.cos(inner)).toFixed(3);
        s.f.b.style.opacity = s.f.light(-Math.sin(outer), Math.cos(outer)).toFixed(3);
      }
      if (phi > 1.2) {
        s.b.a.style.opacity = s.b.light(Math.sin(outer), -Math.cos(outer)).toFixed(3);
        s.b.b.style.opacity = s.b.light(Math.sin(inner), -Math.cos(inner)).toFixed(3);
      }
      x += Math.cos(phi) * this.w;
      z += Math.sin(phi) * this.w;
    }
  }
}

export class Book {
  /**
   * stage: the element the book lies on. hooks:
   *   count()            how many pages there are
   *   page(i)            a fresh element for page i
   *   ghost(i)           a cheap stand-in for page i, for sheets that fly past during a long jump
   *   hides(i)           must page i not be seen in passing?       busy()  is this not the moment to touch the book?
   *   onStart(from, to)  a turn has begun        onProgress(position)  the book is open here, between views too
   *   onTurn()           a hand let go of a page that will turn      onSettle(view)  everything lies flat again
   *   onBack(view)       a page that was lifted falls back           onBeyond(dir)   somebody wants to go past the end
   */
  constructor(stage, hooks) {
    this.stage = stage; this.hooks = hooks;
    this.mode = 'spread'; this.W = 0; this.H = 0; this.view = 0;
    this.air = []; this.ready = new Map(); this.held = null; this.riffle = null; this.grip = 0;
    this.calm = matchMedia('(prefers-reduced-motion: reduce)');
    this.el = make('book', stage);
    this.baseL = make('base base--l', this.el); this.baseR = make('base base--r', this.el);
    this.slotL = make('slot slot--l', this.el); this.slotR = make('slot slot--r', this.el);
    this.castL = make('cast__bar', make('cast cast--l', this.el)); this.castR = make('cast__bar', make('cast cast--r', this.el));
    this.sky = make('air', make('scene', this.el));
    this.frame = this.frame.bind(this);
    this.listen();
  }

  get count() { return this.hooks.count(); }
  get last() { return this.mode === 'spread' ? Math.floor(this.count / 2) : this.count - 1; }
  get moving() { return this.air.length > 0; }

  /** The pages a view shows: [left, right]. Null where there is only table. */
  pagesOf(view) {
    if (this.mode === 'single') return [null, view < this.count ? view : null];
    const l = 2 * view - 1; const r = 2 * view;
    return [l >= 0 ? l : null, r < this.count ? r : null];
  }
  viewOf(page) { return this.mode === 'single' ? page : Math.floor((page + 1) / 2); }
  /** The two sides of leaf k. In single mode the back of a page is bare paper. */
  sidesOf(k) { return this.mode === 'single' ? [k, null] : [2 * k, 2 * k + 1]; }

  setSize({ mode, W, H }) {
    this.finish();
    this.mode = mode; this.W = W; this.H = H;
    this.el.className = `book book--${mode}`;
    this.stage.style.setProperty('--W', `${W}px`); this.stage.style.setProperty('--H', `${H}px`);
    this.strips = W > 480 ? 12 : 9;
    this.ready.clear();
  }

  show(view) {
    this.finish();
    this.ready.clear();
    this.view = clamp(view, 0, this.last);
    const [l, r] = this.pagesOf(this.view);
    this.put(this.slotL, l); this.put(this.slotR, r);
    this.rest();
  }

  /** Lay a page down. Returns what lay there, so that a page that falls back is the same one that was lifted. */
  put(slot, page, node) {
    const was = { page: slot.page, node: slot.firstChild }; const focused = slot.contains(document.activeElement);
    slot.page = page;
    if (page === null) slot.replaceChildren(); else slot.replaceChildren(node ?? this.hooks.page(page));
    if (focused) this.stage.focus({ preventScroll: true }); // not back to the top of the document
    return was;
  }

  // ---------- Where the book is ----------

  /** Closed, the cover sits in the middle of the table; open, the binding does. */
  shiftAt(position) {
    if (this.mode !== 'spread') return 0;
    if (position < 1) return (-0.5 * (1 - smooth(clamp(position, 0, 1)))) * this.W;
    if (position > this.last - 1) return 0.5 * smooth(clamp(position - this.last + 1, 0, 1)) * this.W;
    return 0;
  }

  pose(position) {
    const { mode, last } = this;
    const shift = this.shiftAt(position);
    this.el.style.transform = shift ? `translateX(${shift.toFixed(2)}px)` : '';
    const done = last ? position / last : 0;
    const thick = clamp(this.count * 0.17, 4, 14);
    this.el.style.setProperty('--el', `${(thick * done).toFixed(1)}px`);
    this.el.style.setProperty('--er', `${(thick * (1 - done)).toFixed(1)}px`);
    this.baseL.style.opacity = mode === 'spread' ? clamp(position * 6 - 4.6, 0, 1).toFixed(2) : 0;
    this.baseR.style.opacity = mode === 'spread' ? clamp((last - position) * 6 - 4.6, 0, 1).toFixed(2) : 1;
    this.hooks.onProgress(position);
  }

  rest() {
    this.pose(this.view);
    this.castL.style.opacity = 0; this.castR.style.opacity = 0;
    this.el.classList.remove('is-turning');
    this.hooks.onSettle(this.view);
    clearTimeout(this.idle);
    this.idle = setTimeout(() => this.prepare(), 140);
    const { later } = this; this.later = undefined;
    if (later !== undefined) this.jump(later);
  }

  // ---------- Building sheets ----------

  /** Milliseconds for one turn: pages are quick, the card covers take their time. */
  pace(k) { return k === 0 || k === this.last - 1 ? 880 : this.mode === 'single' ? 520 : 640; }
  bendFor(k) { return k === 0 || k === this.last - 1 ? 0.34 : 0.84; } // covers are card, stiffer than the pages

  build(k, { strips = this.strips, front, back } = {}) {
    const [f, b] = this.sidesOf(k);
    const copy = (page, from) => {
      const master = page === null ? make('pg pg--bare') : (from ?? this.hooks.page)(page);
      return () => master.cloneNode(true);
    };
    return new Leaf({ k, front: copy(f, front), back: copy(b, back), W: this.W, H: this.H, strips, bend: this.bendFor(k) });
  }

  /** Build the next and previous sheets while nothing is happening, so a turn starts the instant it is asked for. */
  prepare() {
    if (this.moving || this.calm.matches) return;
    const want = [this.view, this.view - 1].filter((k) => k >= 0 && k < this.last);
    for (const k of [...this.ready.keys()]) if (!want.includes(k)) this.ready.delete(k);
    const next = want.find((k) => !this.ready.has(k)); const { count } = this;
    if (next === undefined) return;
    const job = () => {
      if (this.moving || this.ready.has(next) || !want.includes(this.view) || this.count !== count) return;
      this.ready.set(next, this.build(next));
      this.idle = setTimeout(() => this.prepare(), 50);
    };
    if (window.requestIdleCallback) requestIdleCallback(job, { timeout: 600 }); else setTimeout(job, 50);
  }

  /** Put a sheet in the air. Sheets are kept in reading order. */
  launch(leaf, t) {
    this.sky.append(leaf.el);
    leaf.set(t);
    this.air.push(leaf);
    this.air.sort((a, b) => a.k - b.k);
    this.el.classList.add('is-turning');
    if (!this.ticking) { this.ticking = true; requestAnimationFrame(this.frame); }
  }

  /** Take leaf k off its pile. What lies beneath it is laid down first. */
  lift(k, from) {
    const leaf = this.ready.get(k) ?? this.build(k);
    this.ready.delete(k);
    if (from === 0) leaf.was = this.put(this.slotR, this.pagesOf(k + 1)[1]);
    else leaf.was = this.put(this.slotL, this.pagesOf(k)[0]);
    leaf.from = from; leaf.to = from;
    this.launch(leaf, from);
    return leaf;
  }

  /** Send a leaf to a side: 0 is right, 1 is left. */
  send(leaf, to, { ms, curve = ease, rest = to } = {}) {
    leaf.to = to; leaf.held = false; leaf.peek = rest !== to;
    const way = Math.abs(rest - leaf.t);
    leaf.run = { from: leaf.t, rest, ms: ms ?? this.pace(leaf.k) * clamp(0.35 + 0.65 * way, 0.35, 1), curve };
  }

  land(leaf) {
    const left = leaf.to === 1;
    const slot = left ? this.slotL : this.slotR;
    const page = left ? this.pagesOf(leaf.k + 1)[0] : this.pagesOf(leaf.k)[1];
    if (leaf.landed) leaf.landed(slot); else this.put(slot, page, leaf.from === leaf.to ? leaf.was?.node : undefined);
    leaf.el.remove();
    this.air.splice(this.air.indexOf(leaf), 1);
  }

  // ---------- Turning ----------

  /** One page on (1) or back (-1). A sheet still in the air can be sent back the way it came. */
  step(dir) {
    if (this.held) return;
    if (this.riffle) { this.later = clamp((this.later ?? this.view) + dir, 0, this.last); return; } // asked for in mid-jump: done after it
    const to = this.view + dir;
    if (to < 0 || to > this.last) { this.hooks.onBeyond?.(dir); return; }
    if (this.calm.matches) { this.change(to); return; }
    let leaf = this.catch(dir);
    if (!leaf && this.air.length > 4) return;
    this.settlePeeks(leaf);
    leaf ??= this.lift(dir > 0 ? this.view : to, dir > 0 ? 0 : 1);
    this.hooks.onStart(this.view, to);
    this.view = to;
    this.send(leaf, dir > 0 ? 1 : 0);
  }

  /** The sheet in the air that a turn in this direction would move, if there is one. */
  catch(dir) { return dir > 0 ? this.air.find((l) => l.to === 0) : this.air.findLast((l) => l.to === 1); }

  settlePeeks(except) { for (const l of this.air) if (l.peek && l !== except) this.send(l, l.to, { ms: 130, curve: easeOut }); }

  /** Lift the edge of a page a little, to show that it can be turned. */
  peek(dir, amount = 0.05, ms = 260) {
    if (this.moving || this.calm.matches) return;
    const k = dir > 0 ? this.view : this.view - 1;
    if (k < 0 || k >= this.last || !this.ready.has(k)) return;
    const side = dir > 0 ? 0 : 1;
    // Remember where the links are on the page being lifted: a sheet in the air cannot be clicked.
    const lying = side ? this.slotL : this.slotR; if (lying.contains(document.activeElement)) return; // somebody is on this page with the keyboard
    this.links = [...lying.querySelectorAll('a,button,[data-live]')].map((e) => e.getBoundingClientRect());
    const leaf = this.lift(k, side);
    this.send(leaf, side, { ms, curve: easeOut, rest: side ? 1 - amount : amount });
  }

  /** Drop lifted edges at once, because somebody pressed on something that lies under them. */
  layDown() { for (const l of [...this.air]) this.land(l); this.el.classList.remove('is-turning'); }

  /** Go straight to a view. One page turns as usual; further away, a handful of sheets fly past. */
  jump(to) {
    to = clamp(to, 0, this.last);
    const from = this.view; const dir = Math.sign(to - from); const far = Math.abs(to - from);
    if (this.held) return;
    if (this.riffle) { this.later = to; return; }
    if (!far) return;
    if (this.calm.matches) { this.change(to); return; }
    if (far === 1) { this.step(dir); return; }
    if (this.moving) { this.show(from); }
    const n = Math.min(far, this.mode === 'single' ? 4 : 5);
    const lo = Math.min(from, to); const hi = Math.max(from, to) - 1;
    const [toL, toR] = this.pagesOf(to);
    // Which sheets fly past: evenly spread between here and there, always including the first and the last.
    const ks = Array.from({ length: n }, (_, i) => Math.round(lo + ((hi - lo) * i) / (n - 1)));
    if (dir < 0) ks.reverse();
    const run = (this.riffle = { from, to, n, left: n, gap: 65, ms: 540 });
    this.hooks.onStart(from, to);
    this.view = to;
    ks.forEach((k, i) => {
      const first = i === 0; const end = i === n - 1;
      const plain = (p) => this.hooks.ghost(p);
      const solid = (p) => this.hooks.page(p);
      setTimeout(() => {
        if (this.riffle !== run) return;
        const open = first && !this.sidesOf(k).some((p) => p !== null && this.hooks.hides(p)); // else the page behind the open one would show
        const leaf = (open && this.ready.get(k)) || this.build(k, {
          strips: 7, front: (dir > 0 ? first : end) ? solid : plain, back: (dir > 0 ? end : first) ? solid : plain,
        });
        if (first) { if (dir > 0) this.put(this.slotR, toR); else this.put(this.slotL, toL); }
        leaf.landed = (slot) => {
          run.left--;
          if (end) { this.put(slot, dir > 0 ? toL : toR); return; }
          const face = this.sidesOf(k)[dir > 0 ? 1 : 0];
          slot.page = undefined;
          slot.replaceChildren(...(face === null ? [] : [plain(face)]));
        };
        this.launch(leaf, dir > 0 ? 0 : 1);
        this.send(leaf, dir > 0 ? 1 : 0, { ms: run.ms });
      }, i * run.gap);
    });
    this.ready.clear();
  }

  /** For readers who asked for less motion: the next page is simply there. */
  change(to) { this.hooks.onStart(this.view, to); this.show(to); }

  frame(now) {
    try { this.fly(now); } catch (err) { // whatever it was, the book must not stay stuck with a sheet in the air
      this.ticking = false; this.finish(); console.error(err); if (this.count) this.show(this.view);
    }
  }
  fly(now) {
    const air = this.air;
    const want = air.map((l) => {
      if (!l.run) return l.t;
      l.run.start ??= now;
      const u = clamp((now - l.run.start) / l.run.ms, 0, 1);
      l.run.done = u >= 1;
      return l.run.from + (l.run.rest - l.run.from) * l.run.curve(u);
    });
    // Paper does not pass through paper: a sheet waits for the one ahead of it.
    const GAP = 0.013;
    for (let i = 1; i < air.length; i++) if (air[i].to === 1 || air[i].held) want[i] = Math.min(want[i], Math.max(0, want[i - 1] - GAP));
    for (let i = air.length - 2; i >= 0; i--) if (air[i].to === 0 || air[i].held) want[i] = Math.max(want[i], Math.min(1, want[i + 1] + GAP));
    air.forEach((l, i) => l.set(want[i]));
    const down = air.filter((l) => l.run?.done && !l.peek && Math.abs(l.t - l.to) < 1e-6);
    for (const l of down.filter((d) => d.to === 1)) this.land(l);
    for (const l of down.filter((d) => d.to === 0).reverse()) this.land(l);

    this.shadows();
    if (this.riffle) {
      const r = this.riffle; r.start ??= now;
      this.pose(r.from + (r.to - r.from) * ease(clamp((now - r.start) / (r.gap * (r.n - 1) + r.ms), 0, 1)));
      if (!r.left) this.riffle = null;
    } else if (air.length) {
      this.pose(air.reduce((p, l) => p + (l.peek ? 0 : l.to ? l.t - 1 : l.t), this.view));
    }
    if (air.length || this.riffle) {
      // A page held still, or resting with its edge up, needs no more frames until something changes.
      requestAnimationFrame(this.frame);
    } else { this.ticking = false; this.rest(); }
  }

  /** The shadow a moving sheet drops on the page it leaves and on the page it lands on. */
  shadows() {
    if (!this.air.length) return;
    const low = this.air[this.air.length - 1]; const high = this.air[0];
    const cast = (bar, leaf, side) => {
      const { x, z } = leaf.edge();
      const near = side > 0 ? 1 - leaf.t : leaf.t;
      const strength = (side > 0 ? 0.62 : 0.42) * Math.pow(Math.sin(Math.PI * clamp(leaf.t, 0, 1)), 0.55) * Math.pow(near, 0.6);
      const under = side > 0 ? this.slotR : this.slotL; // on the bare table there is no page to darken
      bar.style.opacity = under.firstChild ? clamp(strength, 0, 0.6).toFixed(3) : 0;
      const reach = Math.max(0, side * x) * side;
      bar.style.transform = `translateX(${reach.toFixed(1)}px) scaleX(${((22 + z * 0.55) / 100).toFixed(3)})`;
    };
    cast(this.castR, low, 1); cast(this.castL, high, -1);
  }

  finish() {
    for (const l of this.air) l.el.remove();
    this.air.length = 0; this.riffle = null; this.held = null; this.later = undefined;
    this.el.classList.remove('is-turning'); this.stage.classList.remove('is-dragging');
  }

  // ---------- Hands ----------

  /** The middle of the stage on screen. */
  middle() { const r = this.stage.getBoundingClientRect(); return r.left + r.width / 2; }

  /** Which way a hand at clientX would turn: 1 on, -1 back, 0 not at the edge of a page. */
  zone(clientX, touch) {
    const W = this.W; const grip = W * 0.07; // a mouse gets the margin only, so that every word can be selected
    if (this.mode === 'single') {
      const x = clientX - this.middle() + W / 2;
      if (touch) return x > W * 0.74 ? 1 : x < W * 0.26 ? -1 : 0;
      return x > W - grip && x < W + 46 ? 1 : x < grip && x > -46 ? -1 : 0;
    }
    const x = clientX - this.middle() - this.shiftAt(this.view);
    if (this.view === 0) return x > 0 && x < W + 34 ? 1 : 0;
    if (this.view === this.last) return x < 0 && x > -W - 34 ? -1 : 0;
    return x > W - grip && x < W + 46 ? 1 : x < grip - W && x > -W - 46 ? -1 : 0;
  }

  listen() {
    const s = this.stage;
    const LIVE = 'a,button,input,select,label,summary,[data-live]';
    const onLink = (e) => (this.moving
      ? (this.links ?? []).some((r) => e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom)
      : !!e.target.closest?.(LIVE));
    let down = null; let tap = null;

    const hover = (e) => {
      if (e.pointerType !== 'mouse' || this.held) return;
      const peeking = this.air.length === 1 && this.air[0].peek;
      if (this.moving && !peeking) return;
      const over = s.contains(e.target) && !onLink(e) && e.buttons === 0 && getSelection().isCollapsed;
      let z = over ? this.zone(e.clientX) : 0;
      if ((z > 0 && this.view >= this.last) || (z < 0 && this.view <= 0)) z = 0;
      if (z === this.grip) return;
      this.grip = z;
      s.dataset.grip = z > 0 ? 'next' : z < 0 ? 'prev' : '';
      if (z) this.peek(z); else this.settlePeeks();
    };

    s.addEventListener('pointerdown', (e) => {
      if (e.button || this.riffle || this.held || this.hooks.busy()) return;
      const touch = e.pointerType !== 'mouse'; const live = onLink(e);
      if (touch && (this.zoomed || down)) { down = null; return; } // zoomed in, or a second finger: the hand wants to move the view
      if (live && this.air.length && this.air.every((l) => l.peek)) { this.layDown(); if (!touch) tap = { id: e.pointerId, x: e.clientX, y: e.clientY }; }
      const z = live ? 0 : this.zone(e.clientX, touch);
      if (!touch && !z) return;
      // A finger may start its swipe on a link or a picture. Only a tap belongs to them.
      down = { id: e.pointerId, x0: e.clientX, y0: e.clientY, z, touch, at: e.timeStamp, lx: e.clientX, lt: e.timeStamp, v: 0 };
      if (!touch) { e.preventDefault(); getSelection().removeAllRanges(); }
      this.hooks.onTouch?.();
    });

    const grab = (dir) => {
      const to = this.view + dir;
      if (to < 0 || to > this.last) { if (down.touch) this.hooks.onBeyond?.(dir); down = null; return; }
      if (this.calm.matches) { down = null; this.step(dir); return; }
      const leaf = this.catch(dir) ?? this.lift(dir > 0 ? this.view : to, dir > 0 ? 0 : 1);
      this.settlePeeks(leaf);
      leaf.held = true; leaf.run = null; leaf.peek = false;
      this.held = { leaf, dir, x0: leaf.edge().x };
      this.hooks.onStart(this.view, to);
      s.classList.add('is-dragging');
    };

    addEventListener('pointermove', (e) => {
      if (!down || e.pointerId !== down.id) { hover(e); return; }
      const dx = e.clientX - down.x0; const dy = e.clientY - down.y0;
      if (!this.held) {
        if (Math.abs(dx) < (down.touch ? 12 : 6) || (down.touch && Math.abs(dx) < Math.abs(dy) * 1.1)) return;
        const dir = dx < 0 ? 1 : -1;
        if (!down.touch && dir !== down.z) { down = null; return; }
        grab(dir);
        if (!this.held) return;
        try { s.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
      }
      if (e.timeStamp > down.lt) { down.v = 0.7 * ((e.clientX - down.lx) / (e.timeStamp - down.lt)) + 0.3 * down.v; down.lx = e.clientX; down.lt = e.timeStamp; }
      const { leaf, x0 } = this.held; const W = this.W;
      if (down.touch) {
        // A finger may start anywhere, so the edge travels with it, stretched: a comfortable swipe is a whole page.
        leaf.t = leaf.turnFor(clamp(x0 + dx * (this.mode === 'single' ? 1.7 : 2.4), -W, W));
      } else {
        // A mouse holds the edge itself, wherever the book has moved to meanwhile.
        const base = leaf.k; const x = clamp(e.clientX - this.middle(), -W * 1.5, W * 1.5);
        leaf.t = leaf.turnFor(x, (t) => this.shiftAt(base + t) + leaf.edge(t).x);
      }
    });

    const up = (e) => {
      if (tap?.id === e.pointerId) { const { x, y } = tap; tap = null; if (e.type === 'pointerup' && Math.hypot(e.clientX - x, e.clientY - y) < 8) document.elementFromPoint(x, y)?.closest(LIVE)?.click(); }
      if (!down || e.pointerId !== down.id) return;
      const d = down; down = null;
      s.classList.remove('is-dragging');
      if (this.held) {
        const { leaf, dir } = this.held; this.held = null; leaf.held = false; this.grip = 0; s.dataset.grip = '';
        const speed = e.timeStamp - d.lt > 90 ? 0 : d.v; // a hand that has stopped does not throw
        const fling = Math.abs(speed) > (d.touch ? 0.15 : 0.3) ? -Math.sign(speed) : 0; const far = d.touch ? 0.2 : 0.36; // a gentle swipe is enough
        const go = e.type === 'pointercancel' ? false : fling ? fling === dir : dir > 0 ? leaf.t > far : leaf.t < 1 - far;
        const to = dir > 0 ? (go ? 1 : 0) : go ? 0 : 1;
        this.view = to ? leaf.k + 1 : leaf.k;
        this.send(leaf, to, { ms: 220 + 420 * Math.abs(to - leaf.t), curve: easeOut });
        if (go) this.hooks.onTurn?.(); else this.hooks.onBack?.(this.view);
        return;
      }
      const still = Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 8 && e.timeStamp - d.at < 700;
      if (e.type === 'pointerup' && still && d.z) { this.grip = 0; this.step(d.z); this.hooks.onTurn?.(); }
    };
    addEventListener('pointerup', up); addEventListener('pointercancel', up);

    // A sideways push on a trackpad turns one page.
    let pushed = 0; let quiet = 0;
    s.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || e.ctrlKey) return;
      e.preventDefault();
      if (e.timeStamp < quiet) return;
      pushed += e.deltaX;
      if (Math.abs(pushed) > 60) { this.step(Math.sign(pushed)); this.hooks.onTurn?.(); pushed = 0; quiet = e.timeStamp + 600; }
    }, { passive: false });
  }
}
