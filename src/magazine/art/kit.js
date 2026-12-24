/**
 * Small tools shared by the drawings in this folder: repeatable chance, colours, and shapes as SVG paths.
 *
 * Every drawing is made from a number, the seed, which comes from the post's address. The same post always gets the
 * same drawing; another post gets another one. Nothing here touches the page, so it works in the browser, in the
 * build and in the studio.
 */

/** A number from a text (and an optional extra number, for "draw another one"). */
export function seedOf(text, extra = 0) {
  let h = 2166136261;
  for (const ch of `${text}#${extra}`) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return h >>> 0;
}

/** Repeatable chance: the same seed always gives the same row of numbers. */
export function chance(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const r = {
    /** From 0 up to 1. */
    next,
    /** Somewhere from a to b. */
    from: (a_, b) => a_ + (b - a_) * next(),
    /** A whole number from a to b, both included. */
    whole: (a_, b) => a_ + Math.floor(next() * (b - a_ + 1)),
    /** True with probability p. */
    yes: (p = 0.5) => next() < p,
    pick: (list) => list[Math.floor(next() * list.length)],
    /** The list in a new order (a copy). */
    mix: (list) => {
      const out = [...list];
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
  };
  return r;
}

// ---------- Colours ----------

export const INK = '#17140f';
export const PAPER = '#f3ede2';
export const CREAM = '#fffaf2';
export const YELLOW = '#ffd86b';

const channels = (hex) => {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255);
};
const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gamma = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

/** A hex colour in OKLab, where equal steps look equal. */
export function lab(hex) {
  const [r, g, b] = channels(hex).map(linear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}
function unlab([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return `#${rgb.map((v) => Math.round(Math.min(1, Math.max(0, gamma(Math.max(0, v)))) * 255).toString(16).padStart(2, '0')).join('')}`;
}

/** `part` (0 to 1) of colour b mixed into colour a. */
export function mix(a, b, part) {
  const [x, y] = [lab(a), lab(b)];
  return unlab(x.map((v, i) => v + (y[i] - v) * part));
}

/**
 * A section's two colours (site.config.ts: `light` for the cream paper, `dark` for the night theme) as a family of
 * flat inks, from nearly black to nearly paper.
 */
export function shades({ light, dark }) {
  return {
    base: light,
    dark: mix(light, '#000000', 0.2),
    darker: mix(light, '#000000', 0.38),
    mid: mix(light, dark, 0.4),
    light: dark,
    pale: mix(dark, CREAM, 0.48),
  };
}

// ---------- Shapes ----------

/** A number, short: one decimal at most. */
export const n = (v) => String(Math.round(v * 10) / 10);
export const line = (pts) => `M${pts.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}`;
export const poly = (pts) => `${line(pts)}Z`;
export const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

/** A smooth line through points. */
export function curve(pts, { closed = false, tension = 6 } = {}) {
  const count = pts.length;
  const at = (i) => (closed ? pts[(i + count) % count] : pts[Math.max(0, Math.min(count - 1, i))]);
  let d = `M${n(pts[0][0])} ${n(pts[0][1])}`;
  for (let i = 0; i < (closed ? count : count - 1); i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const a = [p1[0] + (p2[0] - p0[0]) / tension, p1[1] + (p2[1] - p0[1]) / tension];
    const b = [p2[0] - (p3[0] - p1[0]) / tension, p2[1] - (p3[1] - p1[1]) / tension];
    d += `C${n(a[0])} ${n(a[1])} ${n(b[0])} ${n(b[1])} ${n(p2[0])} ${n(p2[1])}`;
  }
  return d + (closed ? 'Z' : '');
}

const area = (pts) => pts.reduce((sum, [x, y], i) => { const [u, v] = pts[(i + 1) % pts.length]; return sum + x * v - u * y; }, 0);
/** The points in clockwise order, so that overlapping shapes in one path join into one. */
export const clockwise = (pts) => (area(pts) >= 0 ? pts : [...pts].reverse());

/** What a shape covers when it is pushed along (dx, dy): its flat shadow, as one path. */
export function sweep(pts, dx, dy) {
  let d = poly(clockwise(pts.map(([x, y]) => [x + dx, y + dy])));
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length];
    d += poly(clockwise([p, q, [q[0] + dx, q[1] + dy], [p[0] + dx, p[1] + dy]]));
  });
  return d;
}

/** Collects the parts of a drawing. */
export function sheet(w, h) {
  const parts = [];
  const attrs = (o) => Object.entries(o).map(([k, v]) => (v === undefined || v === null || v === '' ? '' : ` ${k}="${v}"`)).join('');
  const s = {
    w,
    h,
    raw: (svg) => { parts.push(svg); return s; },
    /** A filled shape: a path string or a list of points. */
    fill: (shape, colour, extra = {}) => s.raw(`<path d="${typeof shape === 'string' ? shape : poly(shape)}" fill="${colour}"${attrs(extra)}/>`),
    /** A drawn line, with round ends unless told otherwise. */
    stroke: (shape, colour, width, extra = {}) =>
      s.raw(`<path d="${typeof shape === 'string' ? shape : line(shape)}" fill="none" stroke="${colour}" stroke-width="${n(width)}"${attrs({ 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...extra })}/>`),
    box: (x, y, bw, bh, colour, r = 0) => s.raw(`<rect x="${n(x)}" y="${n(y)}" width="${n(bw)}" height="${n(bh)}" fill="${colour}"${r ? ` rx="${n(r)}"` : ''}/>`),
    dot: (x, y, r, colour) => s.raw(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${colour}"/>`),
    /** Everything drawn inside `fn` is moved, turned or scaled together. */
    group: (transform, fn, extra = {}) => { s.raw(`<g transform="${transform}"${attrs(extra)}>`); fn(); return s.raw('</g>'); },
    svg: () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${parts.join('')}</svg>`,
  };
  return s;
}
