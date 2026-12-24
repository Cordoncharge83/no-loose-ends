/**
 * Still lifes for the opening page of an essay: a shelf, a window, a lamp on a table... Every seed gives another one.
 *
 * How a drawing is made: `still` picks a scene, the scene picks its things and one small idea, and every thing is
 * drawn by its own function further down. A thing stands on the point (0, 0) and grows upwards, so it can be put on
 * any shelf, table or floor. Light comes from the upper left: a thin light strip on the left of things, a darker
 * strip on the right, and one flat shadow on the wall, down and to the right.
 */
import { chance, shades, mix, curve, line, poly, sheet, n, INK, CREAM, YELLOW } from './kit.js';

const W = 900;
const H = 640;

// ---------- Colours ----------

const DAY = {
  ink: INK, inkDark: '#0a0806', inkLight: '#4a4339',
  white: CREAM, paper: '#ebe3d4', cream: '#e1d7c4', shade: '#c7b996',
  wood: '#b89b6c', woodDark: '#8d7148', woodLight: '#d6bd90',
  cast: '#e0d5c0', glow: '#fbe6ab', pool: '#f2d27f', poolCast: '#d6b25c', steam: '#dbcfb9', glass: '#f8f3e9',
};
const NIGHT = {
  ink: '#544b3e', inkDark: '#3b342a', inkLight: '#7d7261',
  white: '#f6eddd', paper: '#ddd2be', cream: '#d2c6af', shade: '#a4967b',
  wood: '#a88c60', woodDark: '#7c6440', woodLight: '#c6ac7e',
  cast: '#13100b', glow: '#86692b', pool: '#a5843a', poolCast: '#5f4a1e', steam: '#4b4436', glass: '#39332a',
};

/** Every colour of one drawing. A coat is [body, shaded side, lit edge]. */
function inks(color, night) {
  const f = shades(night ? { light: mix(color.light, color.dark, 0.28), dark: color.dark } : color);
  const c = { ...f, ...(night ? NIGHT : DAY), night, pen: INK, yellow: YELLOW, yellowDark: '#dfae35', yellowLight: '#ffe7a3', hot: '#fff6db', amber: '#d08a2a' };
  c.coat = {
    base: [c.base, c.dark, c.mid],
    deep: [c.darker, mix(c.darker, '#000000', 0.3), c.mid],
    mid: [c.mid, c.base, c.light],
    light: [c.light, c.mid, c.pale],
    pale: [c.pale, c.light, c.white],
    ink: [c.ink, c.inkDark, c.inkLight],
    paper: [c.paper, c.shade, c.white],
    cream: [c.cream, c.shade, c.white],
    wood: [c.wood, c.woodDark, c.woodLight],
    yellow: [c.yellow, c.yellowDark, c.yellowLight],
  };
  return c;
}

/** Decides who wears what: of the coats that suit a thing, the one not seen for longest. Yellow is kept for a few. */
function wardrobe(c, r) {
  const rail = r.mix(Object.keys(c.coat));
  c.wear = (...suits) => {
    const name = rail.find((k) => suits.includes(k));
    rail.push(...rail.splice(rail.indexOf(name), 1));
    return name;
  };
  const [red, green, blue] = [1, 3, 5].map((i) => parseInt(c.dark.slice(i, i + 2), 16));
  const black = { name: 'black', coat: [mix(c.ink, c.inkLight, c.night ? 0 : 0.12), c.night ? c.inkDark : c.ink, c.inkLight], bib: null, eyes: c.yellow };
  const white = { name: 'white', coat: [c.white, c.shade, c.cream], bib: null, eyes: red > 1.5 * Math.max(green, blue) ? c.amber : c.base }; // no cat has red eyes
  const striped = { name: 'striped', coat: c.coat.light, bib: c.white, eyes: c.pen, stripes: c.base };
  c.fur = r.pick([{ ...black, bib: r.yes(0.5) ? c.white : null }, black, white, striped]);
  c.guest = { ...c, fur: c.fur.name === 'white' ? black : white }; // a second cat, if there is one, looks different from the first
  c.sparks = 2;
  c.spark = (other = 'light') => (c.sparks-- > 0 ? 'yellow' : other);
}

// ---------- Shapes ----------

const DEG = Math.PI / 180;
const at = (x, y, turn = 0, size = 1) =>
  `translate(${n(x)} ${n(y)})${turn ? ` rotate(${n(turn)})` : ''}${size === 1 ? '' : ` scale(${Math.round(size * 1000) / 1000})`}`;
const shift = (pts, dx, dy) => pts.map(([x, y]) => [x + dx, y + dy]);
const spin = (pts, turn) => {
  const [cos, sin] = [Math.cos(turn * DEG), Math.sin(turn * DEG)];
  return pts.map(([x, y]) => [x * cos - y * sin, x * sin + y * cos]);
};

/** Several runs of points joined into one closed shape: a run of two is a straight edge, a longer one is smooth. */
const joined = (...runs) =>
  `${runs.map((run, i) => (i ? 'L' : 'M') + (run.length > 2 ? curve(run) : line(run)).slice(1)).join('')}Z`;

/**
 * Something turned on a lathe. The runs are [radius, height] from top to bottom. The result draws the slice between
 * two parts of the radius: (-1, 1) is all of it, (0.5, 1) the shaded side, (-1, -0.8) the lit edge.
 */
const lathe = (...runs) => (a = -1, b = 1) => joined(
  ...runs.map((run) => run.map(([r, y]) => [r * b, y])),
  ...runs.map((run) => run.map(([r, y]) => [r * a, y]).reverse()).reverse(),
);

/** A box with its own rounding for each corner: top left, top right, bottom right, bottom left. */
function soft(x, y, w, h, [a = 0, b = 0, c = 0, d = 0] = []) {
  const arc = (r, px, py) => (r ? `A${n(r)} ${n(r)} 0 0 1 ${n(px)} ${n(py)}` : '');
  return `M${n(x + a)} ${n(y)}H${n(x + w - b)}${arc(b, x + w, y + b)}V${n(y + h - c)}${arc(c, x + w - c, y + h)}`
    + `H${n(x + d)}${arc(d, x, y + h - d)}V${n(y + a)}${arc(a, x + a, y)}Z`;
}
const oval = (x, y, rx, ry = rx) =>
  `M${n(x - rx)} ${n(y)}a${n(rx)} ${n(ry)} 0 1 0 ${n(rx * 2)} 0a${n(rx)} ${n(ry)} 0 1 0 ${n(-rx * 2)} 0Z`;

/** The crescent along the right (side 1) or left (side -1) edge of a circle, `width` wide in the middle. */
function crescent(x, y, q, width, side = 1) {
  const deep = q - width;
  const big = Math.min(9999, (q * q + deep * deep) / (2 * Math.abs(deep) || 0.001));
  const out = side > 0 ? 1 : 0;
  return `M${n(x)} ${n(y - q)}A${n(q)} ${n(q)} 0 0 ${out} ${n(x)} ${n(y + q)}A${n(big)} ${n(big)} 0 0 ${deep > 0 ? 1 - out : out} ${n(x)} ${n(y - q)}Z`;
}

/** The strip along the lit left edge of a box, following its round corners. */
const litEdge = (x, y, h, r, width) => (r
  ? `M${n(x + r)} ${n(y)}A${n(r)} ${n(r)} 0 0 0 ${n(x)} ${n(y + r)}V${n(y + h - r)}A${n(r)} ${n(r)} 0 0 0 ${n(x + r)} ${n(y + h)}`
    + `H${n(x + r + width)}A${n(r)} ${n(r)} 0 0 1 ${n(x + width)} ${n(y + h - r)}V${n(y + r)}A${n(r)} ${n(r)} 0 0 1 ${n(x + r + width)} ${n(y)}Z`
  : poly([[x, y], [x + width, y], [x + width, y + h], [x, y + h]]));

/** A box in a coat: body, lit edge on the left, shaded strip on the right. */
function block(s, x, y, w, h, [body, dark, lit], { r = 0, edge = 5, side = 10 } = {}) {
  s.box(x, y, w, h, body, r);
  if (edge) s.fill(litEdge(x, y, h, r, edge), lit);
  if (side) s.fill(soft(x + w - Math.max(side, r), y, Math.max(side, r), h, [0, r, r, 0]), dark);
}

/** Something turned on a lathe, in a coat. */
function turned(s, slice, [body, dark, lit], { side = 0.46, edge = 0 } = {}) {
  s.fill(slice(), body);
  if (edge) s.fill(slice(-1, edge - 1), lit);
  s.fill(slice(side, 1), dark);
}

/** Points along a smooth line, close together. */
function along(pts, steps = 14) {
  const at_ = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))];
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const [p0, p1, p2, p3] = [at_(i - 1), at_(i), at_(i + 1), at_(i + 2)];
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      const u = 1 - t;
      out.push([0, 1].map((q) => u ** 3 * p1[q] + 3 * u * u * t * (p1[q] + (p2[q] - p0[q]) / 6)
        + 3 * u * t * t * (p2[q] - (p3[q] - p1[q]) / 6) + t ** 3 * p2[q]));
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}
/** The part of a lathe outline between two heights: for a painted band, water, sand. */
function belt(run, top, bottom) {
  const pts = along(run);
  const radius = (y) => {
    const i = Math.max(1, pts.findIndex((p) => p[1] >= y));
    const [[r0, y0], [r1, y1]] = [pts[i - 1], pts[i]];
    return r0 + (r1 - r0) * ((y - y0) / (y1 - y0 || 1));
  };
  const steps = Math.max(2, Math.ceil((bottom - top) / 9));
  return Array.from({ length: steps + 1 }, (_, i) => top + ((bottom - top) * i) / steps).map((y) => [radius(y), y]);
}

/** One pointed leaf from (x, y): `turn` from upright, and a bend to one side. Returns its lit and its shaded half. */
function leaf(x, y, turn, length, width, bend = 0) {
  const place = (pts) => shift(spin(pts, turn), x, y);
  const [l, w] = [length, width / 2];
  const left = place([[0, 0], [-w * 1.15, -l * 0.26], [-w * 1.3 + bend * 0.3, -l * 0.66], [bend, -l]]);
  const right = place([[bend, -l], [w * 1.3 + bend * 0.3, -l * 0.66], [w * 1.15, -l * 0.26], [0, 0]]);
  const rib = place([[bend, -l], [bend * 0.1, -l * 0.55], [-bend * 0.18, -l * 0.3], [0, 0]]);
  const back = [...rib].reverse();
  const c = (p) => `C${p.slice(1).map((q) => `${n(q[0])} ${n(q[1])}`).join(' ')}`;
  const start = (p) => `M${n(p[0][0])} ${n(p[0][1])}`;
  return { all: `${start(left)}${c(left)}${c(right)}Z`, lit: `${start(left)}${c(left)}${c(rib)}Z`, dark: `${start(back)}${c(back)}${c(right)}Z` };
}

// ---------- Putting things down ----------

const put = (thing, x, y, turn = 0, size = 1) => ({ thing, x, y, turn, size, place: at(x, y, turn, size) });
/** Several things that belong together, as one: a duck on a pile of books. */
const together = (name, w, h, parts) => ({ name, w, h, parts });
/** The same thing at another size. */
const smaller = (thing, size) => together(thing.name, thing.w * size, thing.h * size, [put(thing, 0, 0, 0, size)]);

/** The outlines of things, all in one flat colour. An outline is a shape, or [line, width]. What shines has no shadow. */
function outlines(s, placed, colour) {
  for (const { thing, place } of placed) if (!thing.light) s.group(place, () => (thing.parts
    ? outlines(s, thing.parts, colour)
    : (thing.cast ?? []).forEach((d) => (typeof d === 'string' ? s.raw(`<path d="${d}"/>`) : s.stroke(d[0], colour, d[1])))));
}
/** Their shadows on the wall behind them. */
const shadows = (s, placed, colour, dx = 26, dy = 22) => s.group(at(dx, dy), () => outlines(s, placed, colour), { fill: colour });
/** What shines when it is dark (a lamp, a candle) lights up the wall behind it. */
const shines = (thing) => Boolean(thing.light || thing.parts?.some((p) => shines(p.thing)));
const lights = (s, placed) => placed.filter((p) => shines(p.thing)).forEach(({ thing, place }) => s.group(place, () => (thing.parts ? lights(s, thing.parts) : thing.light(s))));
const drawAll = (s, placed) => placed.forEach(({ thing, place }) => s.group(place, () => (thing.parts ? drawAll(s, thing.parts) : thing.draw(s))));

/** Puts things in a row from x0 to x1 on the line y, with equal gaps. */
function spread(things, x0, x1, y) {
  const gap = (x1 - x0 - things.reduce((sum, t) => sum + t.w, 0)) / Math.max(1, things.length - 1);
  let x = x0;
  return things.map((t) => { const p = put(t, x + t.w / 2, y); x += t.w + gap; return p; });
}
/** "a, b and c" */
const list = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

// ---------- Things ----------

/** What is printed on the back of a standing book. */
function spine(s, c, r, x, h, w, name) {
  const [one, two] = { base: [c.light, c.pale], deep: [c.light, c.mid], mid: [c.pale, c.white], light: [c.base, c.base], pale: [c.base, c.mid], ink: [c.white, c.light], paper: [c.base, c.base], cream: [c.base, c.ink], yellow: [c.pen, c.pen] }[name];
  const y = -h;
  const style = name === 'ink' ? r.pick(['label', 'label', 'twin']) : r.pick(['bands', 'rails', 'twin', 'ribs', 'medal']);
  const band = (dy, bh, colour = one) => s.box(x, y + dy, w, bh, colour);
  if (style === 'bands') { band(18, 7); band(31, 3); band(h - 30, 7); }
  if (style === 'twin') { band(24, 5); band(h - 36, 5); }
  if (style === 'ribs') for (let i = 1; i < 5; i++) band((h * i) / 5, 4);
  if (style === 'rails') { s.stroke(`M${n(x + w * 0.32)} ${n(y + 24)}V${n(y + h * 0.6)}M${n(x + w * 0.58)} ${n(y + 24)}V${n(y + h * 0.42)}`, one, 4); band(h - 44, 20); }
  if (style === 'medal') { s.dot(x + w / 2 - 2, y + 34, Math.min(9, w * 0.24), two); band(h - 26, 6); }
  if (style === 'label') {
    s.box(x + w * 0.24, y + 22, w * 0.46, 66, c.white);
    s.stroke(`M${n(x + w * 0.35)} ${n(y + 38)}h${n(w * 0.22)}m${n(-w * 0.22)} 12h${n(w * 0.22)}m${n(-w * 0.22)} 12h${n(w * 0.12)}`, c.pen, 3);
  }
}

/** A row of standing books, `width` wide; the last one may lean on the others. */
function books(c, r, { width = 210, lean = true } = {}) {
  const angle = lean ? r.from(11, 17) : 0;
  const [lw, lh] = [r.from(30, 38), r.from(136, 160)];
  const reach = lean ? lh * Math.sin(angle * DEG) + lw * Math.cos(angle * DEG) : 0;
  const count = Math.max(2, Math.round((width - reach) / 42));
  const raw = Array.from({ length: count }, () => r.from(28, 52));
  const fit = (width - reach) / raw.reduce((a, b) => a + b, 0);
  const names = r.mix(['base', 'ink', 'light', 'cream', 'mid', 'deep']);
  const high = r.whole(0, 1);
  const row = raw.map((w, i) => ({ w: w * fit, h: i % 2 === high ? r.from(178, 198) : r.from(144, 170), name: names[i % names.length] }));
  if (lean) { const last = row[row.length - 1]; last.h = Math.max(last.h, 166); }
  let x = -width / 2;
  for (const b of row) { b.x = x; x += b.w; }
  const foot = x + lh * Math.sin(angle * DEG);
  const seeds = row.map(() => r.whole(0, 1e6));
  const slant = shift(spin([[0, 0], [lw, 0], [lw, -lh], [0, -lh]], -angle), foot, 0);
  return {
    name: 'books', w: width, h: 198,
    cast: [...row.map((b) => poly([[b.x, 0], [b.x, -b.h], [b.x + b.w, -b.h], [b.x + b.w, 0]])), ...(lean ? [poly(slant)] : [])],
    draw(s) {
      row.forEach((b, i) => { block(s, b.x, -b.h, b.w, b.h, c.coat[b.name]); spine(s, c, chance(seeds[i]), b.x, b.h, b.w, b.name); });
      if (lean) s.group(at(foot, 0, -angle), () => {
        block(s, 0, -lh, lw, lh, c.coat[row[row.length - 1].name === 'base' ? 'deep' : 'base'], { side: 9 });
        s.box(0, -lh + 26, lw, 20, c.yellow);
      });
    },
  };
}

/** Books lying on top of each other. */
function pile(c, r, { count = r.whole(2, 4), width = 150 } = {}) {
  const names = r.mix(['base', 'cream', 'ink', 'light', 'mid']);
  let y = 0;
  const all = Array.from({ length: count }, (_, i) => {
    const [w, t] = [width * (1 - (0.38 * i) / Math.max(5, count - 1)) * r.from(0.9, 1), r.from(22, 33)];
    y -= t;
    return { x: r.from(-9, 9) - w / 2, y, w, t, name: names[i % names.length], pages: r.yes(0.45) };
  });
  return {
    name: 'a pile of books', w: width, h: -y,
    cast: all.map((b) => soft(b.x, b.y, b.w, b.t)),
    draw(s) {
      for (const { x, y: top, w, t, name, pages } of all) {
        const [body, dark, lit] = c.coat[name];
        if (pages) { // the open side: boards above and below, paper between
          s.box(x, top, w, t, body); s.box(x, top, w, 2.5, lit);
          s.box(x + 9, top + 5, w - 9, t - 10, c.white); s.box(x + w - 14, top + 5, 14, t - 10, c.shade);
          s.stroke(`M${n(x + 18)} ${n(top + t * 0.42)}h${n(w - 40)}m${n(-w * 0.55)} ${n(t * 0.2)}h${n(w * 0.4)}`, c.cream, 2);
        } else {
          block(s, x, top, w, t, c.coat[name], { side: 13 });
          const mark = name === 'ink' ? c.light : name === 'cream' ? c.base : name === 'light' ? c.base : c.pale;
          s.box(x + 18, top, 6, t, mark); s.box(x + w - 30, top, 6, t, mark);
          s.stroke(`M${n(x + w * 0.36)} ${n(top + t / 2)}h${n(w * 0.24)}`, mark, 4);
        }
      }
    },
  };
}

/** A mug, usually with something hot in it. */
function mug(c, r, { steam = r.yes(0.75) } = {}) {
  const [w, h, side] = [r.whole(68, 84), r.whole(58, 70), r.pick([-1, 1])];
  const name = c.wear('paper', 'base', 'light', 'cream');
  const [body, dark, lit] = c.coat[name];
  const [mark, markDark] = c.coat[{ paper: 'light', base: 'pale', light: 'base', cream: 'base' }[name]];
  const style = r.pick(['band', 'dipped', 'dots', 'tag', 'lines']);
  const [x, fold] = [-w / 2, w * 0.24]; // the shaded part is the last quarter
  const shape = soft(x, -h, w, h, [0, 0, 14, 14]);
  const ear = `M${n(side * (w / 2 - 4))} ${n(-h + 14)}c${side * 31} -6 ${side * 31} ${n(h - 22)} 0 ${n(h - 28)}`;
  const ring = (y, t) => (s) => { s.box(x, y, w - fold, t, mark); s.box(-x - fold, y, fold, t, markDark); };
  return {
    name: steam ? 'a steaming mug' : 'a mug', w: w + 26, h: steam ? h + 48 : h,
    cast: [shape, [ear, 11]],
    draw(s) {
      s.stroke(ear, side > 0 ? dark : body, 11).fill(shape, body);
      s.fill(soft(-x - fold, -h, fold, h, [0, 0, 14, 0]), dark);
      if (style === 'band') ring(-h * 0.6, 13)(s);
      if (style === 'lines') { ring(-h * 0.62, 5)(s); ring(-h * 0.46, 5)(s); }
      if (style === 'dipped') { s.fill(soft(x, -h * 0.42, w - fold, h * 0.42, [0, 0, 0, 14]), mark); s.fill(soft(-x - fold, -h * 0.42, fold, h * 0.42, [0, 0, 14, 0]), markDark); }
      if (style === 'dots') [[0.16, 0.66], [0.38, 0.66], [0.6, 0.66], [0.27, 0.4], [0.49, 0.4]].forEach(([u, v]) => s.dot(x + u * w, -h * v, 4.5, mark));
      s.box(x, -h, w - fold, 7, lit);
      if (style === 'tag') { s.stroke(`M${n(x + 18)} ${n(-h)}v20`, c.pen, 2); s.box(x + 10, -h + 20, 16, 19, name === 'light' ? c.white : c.yellow); }
      if (steam) wisps(s, c, -4, -h - 10);
    },
  };
}
const wisps = (s, c, x, y, size = 1) => s.group(at(x, y, 0, size), () =>
  s.stroke('M-11 0c-9 -11 9 -19 0 -32M12 -4c-9 -11 9 -19 0 -34', c.steam, 6));

/** Something to plant in: its height, its mouth, its outline and how it is drawn. */
function pot(c, r, { wide = r.whole(78, 92), suits = ['paper', 'cream', 'ink', 'light', 'wood'] } = {}) {
  const kind = r.pick(['cup', 'rim', 'rim', 'bowl', 'stand']);
  const name = c.wear(...suits);
  const coat = c.coat[name];
  const [body, dark, lit] = coat;
  const [mark, markDark] = c.coat[{ paper: 'light', cream: 'base', ink: 'light', light: 'base', wood: 'cream', base: 'pale' }[name]];
  const h = kind === 'stand' ? 82 : kind === 'bowl' ? 60 : 66;
  const [a, half] = [wide / 2, wide / 2 - 7];
  const bowl = [[a, -h], [a + 5, -h * 0.62], [a * 0.78, -h * 0.14], [a * 0.5, 0]];
  const round = lathe(bowl);
  const asleep = r.yes(0.3); // some pots have a face
  const face = (y) => (s) => s.stroke(`M-22 ${y}q6 6 12 0M6 ${y}q6 6 12 0M-6 ${y + 11}q4 4 8 0`, name === 'ink' ? c.white : c.pen, 3);
  if (kind === 'cup') return {
    h, mouth: wide, cast: [soft(-a, -h, wide, h, [0, 0, 8, 8])],
    draw(s) {
      s.box(-a, -h, wide, h, body, 0).fill(soft(a - 22, -h, 22, h), dark);
      s.box(-a, -h, wide - 22, 7, lit);
      if (asleep) face(-h * 0.5)(s); else { s.box(-a, -h * 0.55, wide - 22, 12, mark); s.box(a - 22, -h * 0.55, 22, 12, markDark); }
    },
  };
  if (kind === 'rim') return {
    h, mouth: wide - 8, cast: [poly([[-a, -h], [a, -h], [a, -h + 17], [a - 7, -h + 17], [a * 0.68, 0], [-a * 0.68, 0], [-half, -h + 17], [-a, -h + 17]])],
    draw(s) {
      s.fill([[-half, -h + 15], [half, -h + 15], [a * 0.68, 0], [-a * 0.68, 0]], body);
      s.fill([[half * 0.5, -h + 15], [half, -h + 15], [a * 0.68, 0], [a * 0.36, 0]], dark);
      if (asleep) face(-h * 0.36)(s);
      block(s, -a, -h, wide, 17, coat, { side: 20 });
      s.box(-half, -h + 17, half * 1.5, 4, dark);
    },
  };
  if (kind === 'bowl') return {
    h, mouth: wide - 4, cast: [round()],
    draw(s) {
      turned(s, round, coat, { side: 0.5 });
      if (asleep) face(-h * 0.46)(s); else { const b = lathe(belt(bowl, -h * 0.62, -h * 0.42)); s.fill(b(-1, 0.5), mark).fill(b(0.5, 1), markDark); }
      s.box(-a, -h, wide * 0.75, 6, lit);
    },
  };
  return { // a round tub on wooden legs
    h, mouth: wide, cast: [soft(-a, -h, wide, 56, [0, 0, 16, 16]), poly([[-a + 8, -30], [-a + 18, -30], [-a + 9, 0], [-a + 3, 0]]), poly([[a - 18, -30], [a - 8, -30], [a - 3, 0], [a - 9, 0]])],
    draw(s) {
      s.fill([[-a + 8, -32], [-a + 19, -32], [-a + 9, 0], [-a + 3, 0]], c.wood).fill([[a - 19, -32], [a - 8, -32], [a - 3, 0], [a - 9, 0]], c.woodDark);
      s.fill(soft(-a, -h, wide, 56, [0, 0, 16, 16]), body).fill(soft(a - 22, -h, 22, 56, [0, 0, 16, 0]), dark);
      s.box(-a, -h, wide - 22, 6, lit);
      if (asleep) face(-h + 26)(s);
    },
  };
}

/** Puts leaves and a pot together into one thing. */
const planted = (name, p, w, h, cast, draw) => ({ name, w: Math.max(w, p.mouth + 14), h, cast: [...cast, ...p.cast], draw(s) { draw(s); p.draw(s); } });

/** A few big pointed leaves. */
function leafy(c, r, o) {
  const p = pot(c, r, o);
  const count = r.whole(3, 5);
  const tallest = r.whole(1, count - 2);
  const all = Array.from({ length: count }, (_, i) => {
    const turn = -46 + (96 * i) / (count - 1) + r.from(-5, 5);
    const length = i === tallest ? r.from(142, 158) : r.from(84, 118);
    return { ...leaf(turn * 0.3, -p.h + 8, turn, length, r.from(40, 50), turn * 0.32), length, pair: i % 2 === 0 ? [c.mid, c.base] : [c.base, c.dark] };
  }).sort((a, b) => a.length - b.length);
  return planted('a plant with big leaves', p, 178, p.h + 150, all.map((l) => l.all), (s) =>
    all.forEach((l) => s.fill(l.lit, l.pair[0]).fill(l.dark, l.pair[1])));
}

/** Upright leaves like swords. */
function swords(c, r, o) {
  const p = pot(c, r, o);
  const count = r.whole(5, 7);
  const all = Array.from({ length: count }, (_, i) => {
    const u = i / (count - 1) - 0.5;
    const [x, turn, length, w] = [u * p.mouth * 0.62, u * 30 + r.from(-4, 4), r.from(88, 142) * (1 - Math.abs(u) * 0.35), r.from(20, 26)];
    const place = (pts) => shift(spin(pts, turn), x, -p.h + 8);
    const [left, right] = [[[-w * 0.36, 0], [-w * 0.52, -length * 0.5], [-w * 0.3, -length * 0.84], [0, -length]], [[0, -length], [w * 0.36, -length * 0.8], [w * 0.5, -length * 0.45], [w * 0.36, 0]]];
    const mid = [[0, -length], [w * 0.08, -length * 0.6], [w * 0.02, -length * 0.3], [0, 0]];
    return { all: joined(place(left), place(right)), dark: joined(place(right), place([...mid].reverse())), edge: curve(place(left)), z: length, back: i % 2 };
  }).sort((a, b) => b.back - a.back);
  return planted('a snake plant', p, 120, p.h + 136, all.map((l) => l.all), (s) =>
    all.forEach((l) => s.fill(l.all, l.back ? c.base : c.mid).fill(l.dark, l.back ? c.dark : c.base).stroke(l.edge, c.pale, 3.5)));
}

/** Round leaves on thin stems. */
function coins(c, r, o) {
  const p = pot(c, r, o);
  const count = r.whole(8, 10);
  const all = Array.from({ length: count }, (_, i) => {
    const turn = (-78 + (156 * i) / (count - 1) + r.from(-5, 5)) * DEG;
    const length = (i % 2 ? r.from(56, 70) : r.from(84, 104)) * (1 - 0.12 * Math.abs(turn));
    return { x: Math.sin(turn) * length, y: -p.h - Math.cos(turn) * length + 6, q: i % 2 ? r.from(17, 21) : r.from(14, 19), front: i % 2 };
  }).sort((a, b) => a.front - b.front);
  const stems = all.map((l) => curve([[l.x * 0.12, -p.h + 6], [l.x * 0.55, (l.y - p.h) / 2 - 6], [l.x, l.y]])).join('');
  return planted('a plant with round leaves', p, 200, p.h + 118, [[stems, 3.5], ...all.map((l) => oval(l.x, l.y, l.q))], (s) => {
    s.stroke(stems, c.dark, 3.5);
    for (const { x, y, q, front } of all) {
      const k = q * 0.7071;
      s.dot(x, y, q, front ? c.mid : c.base);
      s.fill(`M${n(x + k)} ${n(y - k)}A${n(q)} ${n(q)} 0 0 1 ${n(x - k)} ${n(y + k)}Z`, front ? c.base : c.dark);
      s.dot(x, y, 2.6, c.pale);
    }
  });
}

/** A cactus: a round one or a tall one with arms, and now and then a flower. */
function cactus(c, r, o) {
  const p = pot(c, r, { wide: 74, ...o });
  const y = -p.h + 8;
  const bloom = r.yes(0.6) ? c.coat[c.spark('pale')] : null;
  const flower = (s, x, top) => bloom && [-34, 34, 0].forEach((turn, i) => s.fill(leaf(x, top + 4, turn, i === 2 ? 20 : 18, 14).all, bloom[i === 2 ? 0 : 1]));
  const pricks = (list) => list.map(([x, py]) => `M${n(x - 3)} ${n(py - 3)}l6 6M${n(x + 3)} ${n(py - 3)}l-6 6`).join('');
  if (r.yes(0.5)) { // round
    const [a, b] = [r.whole(44, 50), r.whole(40, 46)];
    const cy = y - b + 6;
    const rib = (u) => `M${n(a * u * 0.35)} ${n(cy - b + 1)}Q${n(a * u * 1.5)} ${n(cy)} ${n(a * u * 0.5)} ${n(cy + b)}`;
    return planted('a cactus', p, a * 2, p.h + b * 2 + (bloom ? 14 : 0), [oval(0, cy, a, b)], (s) => {
      flower(s, 0, cy - b);
      s.fill(oval(0, cy, a, b), c.mid);
      s.fill(`M${n(a * 0.2)} ${n(cy - b * 0.98)}Q${n(a * 1.02)} ${n(cy)} ${n(a * 0.2)} ${n(cy + b * 0.98)}A${n(a)} ${n(b)} 0 0 0 ${n(a * 0.2)} ${n(cy - b * 0.98)}Z`, c.base);
      s.stroke([-0.62, -0.2, 0.24, 0.66].map(rib).join(''), c.dark, 3);
      s.stroke(pricks([[-a * 0.68, cy - 8], [-a * 0.36, cy - 20], [-a * 0.36, cy + 10], [0, cy - 14], [0, cy + 14], [a * 0.42, cy - 6]]), c.pale, 2.4);
    });
  }
  const [h, w] = [r.whole(110, 132), 40];
  const [la, ra] = [r.from(0.3, 0.42), r.from(0.48, 0.6)];
  const arm = (side, u, up) => `M${side * 12} ${n(y - h * u)}H${side * 28}Q${side * 38} ${n(y - h * u)} ${side * 38} ${n(y - h * u - 10)}v${-up}`;
  const arms = arm(-1, la, 22) + arm(1, ra, 16);
  const trunk = soft(-w / 2, y - h, w, h, [w / 2, w / 2, 0, 0]);
  return planted('a tall cactus', p, 104, p.h + h - 8 + (bloom ? 14 : 0), [trunk, [arms, 22]], (s) => {
    flower(s, 0, y - h);
    s.stroke(arms, c.mid, 22).stroke(`M20 ${n(y - h * ra + 7)}H28Q45 ${n(y - h * ra + 7)} 45 ${n(y - h * ra - 10)}v-16`, c.base, 8);
    s.fill(trunk, c.mid).fill(soft(5, y - h + 2, w / 2 - 5, h - 2, [0, w / 2 - 5, 0, 0]), c.base);
    s.stroke(`M-7 ${n(y - h + 14)}V${n(y - 6)}`, c.dark, 3);
    s.stroke(pricks([[-13, y - h * 0.8], [-13, y - h * 0.5], [0, y - h * 0.65], [0, y - h * 0.3], [-38, y - h * la - 24], [38, y - h * ra - 16]]), c.pale, 2.4);
  });
}

/** Long arching fronds, each with a row of small leaves on both sides. */
function fern(c, r, o) {
  const p = pot(c, r, o);
  const y0 = -p.h + 8;
  const fronds = [-80, 80, -50, 52, -20, 24].map((a, i) => {
    const turn = a + r.from(-6, 6);
    const [dx, dy] = [Math.sin(turn * DEG), -Math.cos(turn * DEG)];
    const [length, droop] = [r.from(104, 128), 74 * Math.abs(dx)];
    const pts = along([[dx * 4, y0], [dx * length * 0.42, y0 + dy * length * 0.6 - droop * 0.24], [dx * length * 0.84, y0 + dy * length - droop * 0.06], [dx * length * 1.02, y0 + dy * length * 1.1 + droop * 0.52]], 3);
    let [lit, dark] = ['', ''];
    for (let k = 1; k < pts.length; k++) {
      const [x, y] = pts[k];
      const [[x0, y1], [x2, y2]] = [pts[k - 1], pts[Math.min(pts.length - 1, k + 1)]];
      const along_ = Math.atan2(x2 - x0, y1 - y2) / DEG;
      const size = 34 * Math.sin(Math.PI * (0.2 + 0.68 * (k / pts.length)));
      const pair = [-58, 58].map((side) => leaf(x, y, along_ + side, size, size * 0.42).all);
      lit += pair[a < 0 ? 1 : 0]; dark += pair[a < 0 ? 0 : 1];
    }
    const [tx, ty] = pts[pts.length - 1];
    lit += leaf(tx, ty, Math.atan2(tx - pts[pts.length - 2][0], pts[pts.length - 2][1] - ty) / DEG, 20, 11).all;
    return { stem: curve(pts.filter((_, k) => k % 3 === 0)), lit, dark, tones: i % 4 < 2 ? [c.base, c.dark] : [c.mid, c.base] };
  });
  return planted('a fern', p, 292, p.h + 128, fronds.map((f) => f.lit + f.dark), (s) => fronds.forEach((f) =>
    s.fill(f.dark, f.tones[1]).fill(f.lit, f.tones[0]).stroke(f.stem, c.dark, 2.8)));
}

/** A round teapot. */
function teapot(c, r, { side = r.pick([-1, 1]), steam = r.yes(0.5) } = {}) {
  const name = c.wear('base', 'light', 'paper', 'deep', 'cream', 'mid');
  const coat = c.coat[name];
  const [mark, markDark] = c.coat[{ base: 'pale', deep: 'light', mid: 'pale', light: 'base', paper: 'base', cream: 'ink' }[name]];
  const run = [[30, -88], [56, -72], [65, -44], [55, -15], [36, 0]];
  const [round, lid] = [lathe(run), lathe([[7, -101], [27, -97], [35, -86]])];
  const mirror = (pts) => pts.map(([x, y]) => [x * side, y]);
  const spout = joined(mirror([[46, -16], [72, -24], [84, -46], [90, -68], [108, -84]]), mirror([[108, -84], [88, -90]]), mirror([[88, -90], [76, -78], [70, -62], [60, -52], [44, -52]]));
  const grip = `M${side * -44} -72C${side * -100} -96 ${side * -104} -14 ${side * -50} -18`;
  const style = r.pick(['belt', 'dots', 'leaves']);
  return {
    name: 'a teapot', w: 190, h: steam ? 128 : 116,
    cast: [round(), lid(), oval(0, -106, 8), spout, [grip, 10]],
    draw(s) {
      s.stroke(grip, side > 0 ? coat[0] : coat[1], 10).fill(spout, side > 0 ? coat[1] : coat[0]);
      turned(s, round, coat, { side: 0.5, edge: 0.08 });
      if (style === 'belt') { const b = lathe(belt(run, -58, -40)); s.fill(b(-1, 0.5), mark).fill(b(0.5, 1), markDark); }
      if (style === 'dots') [[-38, -46], [-14, -46], [10, -46], [-26, -26], [-2, -26]].forEach(([x, y]) => s.dot(x, y, 5.5, mark));
      if (style === 'leaves') { s.stroke('M-14 -14V-62', mark, 3); [[-14, -26, -48], [-14, -26, 48], [-14, -42, -44], [-14, -42, 44]].forEach(([x, y, a]) => s.fill(leaf(x, y, a, 26, 12).all, mark)); }
      s.dot(0, -106, 8, mark);
      turned(s, lid, coat, { side: 0.5 });
      s.stroke('M-34 -87H34', coat[1], 3.5);
      if (steam) wisps(s, c, side * 116, -96, 0.8);
    },
  };
}

/** An alarm clock on two feet. */
function clock(c, r) {
  const name = c.wear('base', 'ink', 'light', 'mid', 'deep');
  const [body, dark, lit] = c.coat[name];
  const bell = c.coat[c.spark(name === 'light' ? 'base' : 'pale')];
  const [hour, minute] = [r.from(0, 360), r.whole(0, 11) * 30];
  const cy = -52;
  const dome = 'M-18 0A18 18 0 0 1 18 0Z';
  const hand = (turn, len) => { const [[x, y]] = spin([[0, -len]], turn); return `M0 ${cy}l${n(x)} ${n(y)}`; };
  return {
    name: 'an alarm clock', w: 100, h: 118,
    cast: [oval(0, cy, 43), ['M-26 -14L-34 -2M26 -14L34 -2', 8], oval(-27, -96, 16), oval(27, -96, 16), 'M-4 -112h8v20h-8Z'],
    draw(s) {
      s.stroke('M-24 -18L-34 -3', c.pen, 8).stroke('M24 -18L34 -3', c.night ? c.inkDark : c.pen, 8);
      s.box(-3, -106, 6, 16, c.inkLight).box(-10, -114, 20, 9, c.night ? c.inkLight : c.ink, 4);
      for (const [x, turn] of [[-27, -32], [27, 32]]) s.group(at(x, -90, turn), () => { s.fill(dome, bell[0]).fill('M4 -17.500A18 18 0 0 1 18 0H8A28 28 0 0 0 4 -17.500Z', bell[1]).box(-3, -23, 6, 6, bell[1]); });
      s.dot(0, cy, 43, body).fill(crescent(0, cy, 43, 20), dark).fill(crescent(0, cy, 43, 6, -1), lit);
      s.dot(0, cy, 32, c.white).fill(crescent(0, cy, 32, 13), c.cream);
      s.stroke([0, 90, 180, 270].map((a) => { const [p, q] = spin([[0, -27], [0, -23]], a); return `M${n(p[0])} ${n(p[1] + cy)}L${n(q[0])} ${n(q[1] + cy)}`; }).join(''), c.pen, 3);
      s.stroke(hand(hour, 13), c.pen, 5).stroke(hand(minute, 21), c.pen, 3.5).dot(0, cy, 4, bell[1]);
    },
  };
}

/** An old camera; its strap may hang over the edge. */
function camera(c, r, { strap = r.yes(0.5) } = {}) {
  const name = c.wear('ink', 'base', 'wood', 'deep', 'light');
  const [body, dark, lit] = c.coat[name];
  const top = c.coat.cream;
  const button = c.coat[c.spark('light')][0];
  const belt_ = 'M-62 -58C-92 -40 -78 58 -34 60C2 62 -6 30 26 30C64 30 88 -30 62 -58';
  return {
    name: 'an old camera', w: 136, h: 96,
    cast: [soft(-66, -80, 132, 80, [9, 9, 9, 9]), poly([[-30, -78], [-22, -96], [22, -96], [30, -78]])],
    draw(s) {
      s.box(-54, -87, 24, 9, c.inkLight, 2).box(38, -86, 18, 8, button, 2);
      s.fill([[-30, -78], [-22, -96], [22, -96], [30, -78]], top[0]).fill([[14, -78], [10, -96], [22, -96], [30, -78]], top[1]);
      block(s, -66, -80, 132, 80, [body, dark, lit], { r: 9, side: 13 });
      s.fill(soft(-66, -80, 119, 21, [9, 0, 0, 0]), top[0]).fill(soft(53, -80, 13, 21, [0, 9, 0, 0]), top[1]).box(-58, -80, 111, 4, top[2]);
      s.box(-12, -91, 22, 11, c.pen, 2).box(-52, -73, 20, 10, c.pale, 2);
      s.dot(0, -34, 31, top[1]).dot(-1.5, -35, 28, top[0]).dot(0, -34, 23, c.pen).dot(0, -34, 16, name === 'base' || name === 'light' ? c.darker : c.base).dot(0, -34, 9, c.pen).dot(-6, -41, 4.5, c.white);
      if (strap) s.stroke(belt_, c.inkLight, 5);
    },
  };
}

/** A candle in a holder with a ring to carry it by. */
function candle(c, r, { tall = r.whole(46, 104) } = {}) {
  const coat = c.coat[c.wear('ink', 'base', 'wood', 'light')];
  const dish = lathe([[46, -13], [42, -5], [26, 0]]);
  const y = -26 - tall;
  const drip = r.whole(16, 30);
  return {
    name: 'a candle', w: 116, h: tall + 64, light: c.night && ((s) => halo(s, c, 0, y - 18)),
    cast: [dish(), poly([[-11, y], [11, y], [11, 0], [-11, 0]]), ['M44 -13a10 10 0 1 1 6 12', 5]],
    draw(s) {
      s.stroke('M43 -14a11 11 0 1 1 5 13', coat[1], 5);
      block(s, -11, y, 22, tall + 10, [c.white, c.shade, c.white], { side: 7, edge: 0 });
      s.fill(`M-14 ${y}H11V${y + 8}H-1Q-5 ${y + 8} -5 ${y + 12}V${y + drip}A4.5 4.5 0 0 1 -14 ${y + drip}Z`, c.night ? c.white : c.paper);
      block(s, -17, -27, 34, 16, coat, { side: 9 });
      turned(s, dish, coat, { side: 0.5 });
      s.box(-46, -14, 69, 4, coat[2]).box(23, -14, 23, 4, coat[0]);
      flame(s, c, 0, y);
    },
  };
}
/** The round light of a small flame. */
const halo = (s, c, x, y, size = 1) => s.fill(oval(x, y, 78 * size) + oval(x, y, 46 * size), c.yellow, { 'fill-opacity': 0.13 }).fill(oval(x, y, 46 * size), c.yellow, { 'fill-opacity': 0.13 });
const flame = (s, c, x, y) => s.group(at(x, y), () => s.stroke('M0 0V-7', c.pen, 3)
  .fill('M1 -42C6 -30 14 -24 12 -13A12 12 0 0 1 -12 -13C-12 -22 -3 -28 1 -42Z', c.yellow)
  .fill('M0 -24C3 -18 7 -15 6 -9A6 6 0 0 1 -6 -9C-6 -14 -2 -17 0 -24Z', c.white));

/** A portable radio. */
function radio(c, r, { aerial = r.yes(0.6) } = {}) {
  const name = c.wear('base', 'wood', 'light', 'ink', 'mid');
  const coat = c.coat[name];
  const [grille, slats] = { base: [c.darker, c.light], wood: [c.pen, c.wood], light: [c.base, c.pale], ink: [c.inkDark, c.light], mid: [c.darker, c.pale] }[name];
  const handle = r.yes(0.6);
  const needle = r.whole(20, 56);
  const [y, bail] = [-102, 'M-48 -100V-113Q-48 -122 -39 -122H39Q48 -122 48 -113V-100'];
  return {
    name: 'a radio', w: 164, h: handle ? 126 : 104,
    cast: [soft(-80, y, 160, 96, [14, 14, 14, 14]), ...(handle ? [[bail, 8]] : []), ...(aerial ? [['M64 -100L92 -178', 4]] : [])],
    draw(s) {
      if (aerial) s.stroke('M64 -100L92 -176', c.night ? c.inkLight : c.ink, 4).dot(92, -178, 6, c.night ? c.inkLight : c.ink);
      if (handle) s.stroke(bail, coat[1], 8);
      s.box(-62, -8, 20, 8, c.pen).box(42, -8, 20, 8, c.pen);
      block(s, -80, y, 160, 96, coat, { r: 14 });
      s.dot(-34, -54, 33, grille);
      s.stroke([-18, -6, 6, 18].map((d) => { const half = Math.sqrt(33 * 33 - d * d) - 7; return `M${n(-34 - half)} ${-54 + d}h${n(half * 2)}`; }).join(''), slats, 4.5);
      s.box(8, -88, 56, 28, c.white, 3).stroke('M16 -66v-6M25 -66v-6M34 -66v-6M43 -66v-6M52 -66v-6', c.pen, 2.4).box(needle, -84, 3.5, 20, c.yellowDark);
      for (const x of [22, 50]) s.dot(x, -36, 11, c.cream).fill(crescent(x, -36, 11, 7), c.shade).stroke(`M${x} -36l${x === 22 ? -4 : 5} -6`, c.pen, 3);
    },
  };
}

/** A globe on its stand. */
function globe(c, r) {
  const sea = c.wear('light', 'base', 'deep', 'pale');
  const [body, dark, lit] = c.coat[sea];
  const [land, landDark] = { light: [c.base, c.dark], base: [c.pale, c.light], deep: [c.light, c.mid], pale: [c.mid, c.base] }[sea];
  const foot = c.coat[c.wear('ink', 'wood')];
  const stand = lathe([[7, -34], [9, -22], [34, -11], [42, 0]]);
  const [cy, q] = [-98, 51];
  const ring = `M20.500 ${cy - 56.400}A60 60 0 0 1 -20.500 ${cy + 56.400}`;
  const lands = r.pick([
    ['M-30 -30C-22 -42 4 -48 12 -40C18 -32 6 -28 2 -20C-2 -10 -12 -14 -20 -10C-30 -8 -38 -20 -30 -30ZM-22 6C-12 0 0 6 -2 16C-4 26 -10 38 -16 38C-24 30 -32 14 -22 6Z', 'M26 -20C34 -26 42 -18 44 -6C44 6 38 16 32 12C24 6 20 -12 26 -20Z'],
    ['M-42 -20C-36 -34 -20 -32 -14 -24C-8 -14 -18 -8 -26 -4C-36 0 -46 -8 -42 -20ZM-12 2C0 -6 16 -2 14 10C12 22 2 30 -6 40C-14 34 -20 10 -12 2ZM-4 -44C6 -48 16 -44 14 -38C8 -34 -2 -36 -4 -44Z', 'M30 -16C38 -18 44 -10 45 0C44 8 36 10 32 4C26 -2 24 -12 30 -16Z'],
  ]);
  return {
    name: 'a globe', w: 128, h: 160,
    cast: [oval(0, cy, q), [ring, 8], stand()],
    draw(s) {
      turned(s, stand, foot, { side: 0.4 });
      s.stroke(ring, foot[0], 8);
      s.dot(0, cy, q, body);
      s.fill(crescent(0, cy, q, 28), dark);
      s.group(at(0, cy), () => s.fill(lands[0], land).fill(lands[1], landDark).stroke('M-44 -8C-42 -24 -34 -36 -22 -43', lit, 5));
      s.dot(19, cy - 53, 6, c.yellow).dot(-19, cy + 53, 5, foot[1]);
    },
  };
}

/** An hourglass that has been running for a while. */
function hourglass(c, r) {
  const wood = c.coat[c.wear('wood', 'ink', 'base')];
  const run = [[27, -122], [28, -100], [20, -80], [4, -67], [20, -54], [28, -34], [27, -12]];
  const level = r.whole(-106, -86);
  const heap = r.whole(-44, -28);
  return {
    name: 'an hourglass', w: 92, h: 134,
    cast: [poly([[-43, -134], [43, -134], [43, -120], [38, -120], [38, -14], [43, -14], [43, 0], [-43, 0], [-43, -14], [-38, -14], [-38, -120], [-43, -120]])],
    draw(s) {
      s.box(-38, -122, 6, 110, wood[0]).box(32, -122, 6, 110, wood[1]);
      s.fill(lathe(run)(), c.glass).fill(lathe(run)(0.6, 1), c.cream);
      s.fill(lathe(belt(run, level, -67))(), c.yellow).fill(lathe(belt(run, level, -67))(0.45, 1), c.yellowDark);
      s.stroke(`M0 -66V${heap}`, c.yellow, 3);
      s.fill(`M-27.500 -12V-22Q-14 -26 0 ${heap - 8}Q14 -26 27.500 -22V-12Z`, c.yellow).fill('M12 -12V-32Q18 -25 27.500 -22V-12Z', c.yellowDark);
      s.stroke('M-19 -108Q-21 -98 -16 -88', c.white, 4);
      block(s, -43, -134, 86, 14, wood);
      block(s, -43, -14, 86, 14, wood);
    },
  };
}

/** A cassette standing on its long edge. */
function cassette(c, r) {
  const name = c.wear('deep', 'ink', 'base', 'light');
  const [body, dark, lit] = c.coat[name];
  const sticker = c.coat[c.spark(name === 'light' ? 'base' : 'light')][0];
  const hub = name === 'ink' ? c.base : body;
  return {
    name: 'a cassette', w: 112, h: 72,
    cast: [soft(-56, -72, 112, 72, [7, 7, 7, 7])],
    draw(s) {
      s.box(-56, -72, 112, 72, body, 7).fill(soft(-56, -72, 112, 7, [7, 7, 0, 0]), lit).fill(soft(46, -65, 10, 65, [0, 0, 7, 0]), dark);
      s.box(-46, -59, 88, 35, c.white, 3).fill(soft(-46, -59, 88, 9, [3, 3, 0, 0]), sticker);
      s.box(-32, -46, 60, 18, hub, 9);
      for (const x of [-21, 17]) s.dot(x, -37, 6.5, c.white).dot(x, -37, 2.4, hub);
      s.fill([[-32, 0], [-26, -17], [22, -17], [28, 0]], lit);
    },
  };
}

/** A cup somebody won for something; sometimes it is used as a flower pot. */
function trophy(c, r, { planted: green = r.yes(0.3) } = {}) {
  c.sparks -= 1;
  const wide = r.yes(0.5);
  const cup = wide ? [[44, -164], [42, -122], [28, -88], [6, -74]] : [[38, -170], [37, -128], [26, -92], [6, -76]];
  const round = lathe(cup);
  const [rim, top] = [cup[0][0] + 5, cup[0][1]];
  const ears = `M${-rim + 9} ${top + 20}c-34 -6 -38 38 6 54M${rim - 9} ${top + 20}c34 -6 38 38 -6 54`;
  const sprout = green ? [leaf(-6, top, -40, 60, 30, -8), leaf(8, top, 34, 66, 32, 8), leaf(0, top, -4, 78, 34, 0)] : [];
  const [, dark, lit] = c.coat.ink;
  const plate = r.yes(0.5);
  return {
    name: green ? 'a trophy with a plant in it' : 'a trophy', w: 130, h: -top + (green ? 80 : 6),
    cast: [round(), [ears, 10], ...sprout.map((l) => l.all), 'M-6 -80h12v40h26v40h-64v-40h26Z'],
    draw(s) {
      sprout.forEach((l, i) => s.fill(l.lit, i === 2 ? c.mid : c.base).fill(l.dark, i === 2 ? c.base : c.dark));
      s.stroke(ears, c.yellowDark, 10);
      s.box(-6, -78, 12, 34, c.yellowDark);
      turned(s, round, c.coat.yellow, { side: 0.5 });
      s.box(-rim, top - 6, rim * 2, 11, c.yellowLight).box(rim * 0.62, top - 6, rim * 0.38, 11, c.yellow);
      s.fill('M-25 -34C-21 -48 21 -48 25 -34Z', c.yellow).fill('M7 -44.500C16 -43 22 -39 25 -34H7Z', c.yellowDark);
      s.box(-32, -34, 64, 34, c.ink).box(-32, -34, 6, 34, lit).box(22, -34, 10, 34, dark);
      if (plate) s.box(-12, -24, 24, 13, c.yellowDark, 1);
    },
  };
}

/** What is in a picture frame: a small world in w by h, with the corner at (0, 0). */
const views = {
  hills: (s, c, w, h) => s.box(0, 0, w, h, c.pale).dot(w * 0.66, h * 0.3, w * 0.14, c.yellow)
    .fill(joined([[0, h * 0.62], [w * 0.3, h * 0.46], [w * 0.62, h * 0.66], [w, h * 0.54]], [[w, h], [0, h]]), c.light)
    .fill(joined([[0, h * 0.84], [w * 0.36, h * 0.74], [w * 0.7, h * 0.62], [w, h * 0.74]], [[w, h], [0, h]]), c.base),
  peak: (s, c, w, h) => s.box(0, 0, w, h, c.light).fill([[w * 0.1, h], [w * 0.52, h * 0.24], [w * 0.98, h]], c.base)
    .fill([[w * 0.52, h * 0.24], [w * 0.98, h], [w * 0.6, h]], c.dark).fill([[w * 0.36, h * 0.5], [w * 0.52, h * 0.24], [w * 0.67, h * 0.48], [w * 0.58, h * 0.44], [w * 0.5, h * 0.52], [w * 0.43, h * 0.45]], c.white)
    .dot(w * 0.2, h * 0.22, w * 0.09, c.white),
  boat: (s, c, w, h) => s.box(0, 0, w, h, c.white).fill(joined([[0, h * 0.66], [w, h * 0.66]], [[w, h], [0, h]]), c.mid)
    .fill([[w * 0.5, h * 0.16], [w * 0.5, h * 0.58], [w * 0.22, h * 0.58]], c.base).fill([[w * 0.56, h * 0.26], [w * 0.8, h * 0.58], [w * 0.56, h * 0.58]], c.yellow)
    .fill([[w * 0.18, h * 0.63], [w * 0.86, h * 0.63], [w * 0.74, h * 0.76], [w * 0.3, h * 0.76]], c.pen)
    .stroke(`M${n(w * 0.1)} ${n(h * 0.86)}h${n(w * 0.3)}M${n(w * 0.55)} ${n(h * 0.9)}h${n(w * 0.3)}`, c.pale, 3),
  shapes: (s, c, w, h) => s.box(0, 0, w, h, c.white).dot(w * 0.4, h * 0.36, w * 0.24, c.base).fill(`M${n(w * 0.16)} ${n(h * 0.84)}A${n(w * 0.34)} ${n(w * 0.34)} 0 0 1 ${n(w * 0.84)} ${n(h * 0.84)}Z`, c.pen).dot(w * 0.72, h * 0.3, w * 0.1, c.yellow),
  sprig: (s, c, w, h) => {
    const long = Math.min(w * 0.4, h * 0.28);
    s.box(0, 0, w, h, c.white).stroke(curve([[w * 0.5, h * 0.92], [w * 0.49, h * 0.5], [w * 0.51, h * 0.2]]), c.dark, 3);
    for (const [y, a] of [[0.76, -52], [0.74, 50], [0.55, -50], [0.53, 52], [0.35, -44], [0.34, 48]]) { const l = leaf(w * 0.495, h * y, a, long, long * 0.5); s.fill(l.lit, c.mid).fill(l.dark, c.base); }
    s.fill(leaf(w * 0.51, h * 0.24, 2, long * 0.62, long * 0.34).all, c.mid);
  },
  cat: (s, c, w, h) => { // the lady or gentleman of the house
    s.box(0, 0, w, h, c.fur.stripes ? c.base : c.light);
    s.group(at(w / 2, h / 2, 0, Math.min(w / 88, h / 104)), () => {
      s.fill('M-34 52C-32 18 32 18 34 52Z', c.fur.coat[1]);
      s.group(at(0, -3), () => catHead(s, c, c.fur));
      s.fill('M0 30L-13 23V38ZM-3 27H3V33H-3Z', c.yellow).fill('M0 30L13 23V38Z', c.yellowDark);
    });
  },
};

/** A cat's head seen from the front, about 64 wide, with its chin near (0, 26). */
const HEAD = 'M-35 0C-36 -11 -34 -24 -32 -37C-31 -41 -28 -41 -25 -39L-12 -27Q0 -30 12 -27L25 -39C28 -41 31 -41 32 -37C34 -24 36 -11 35 0C34 18 19 27 0 27C-19 27 -34 18 -35 0Z';
const HEAD_AT = (x, y) => HEAD.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, a, b) => `${n(+a + x)} ${n(+b + y)}`).replace(/Q0/, `Q${x}`);
function catHead(s, c, { coat: [body, dark, lit], eyes, stripes, bib }, { asleep = false, look = 0, back = false } = {}) {
  s.fill(HEAD, body).fill('M32 -37C34 -24 36 -11 35 0C34 18 19 27 0 27C17 22 25 10 25 -6C25 -18 25 -28 28 -40C30 -41 31.500 -40 32 -37Z', dark);
  if (stripes) s.stroke('M-7.500 -26V-17M0 -27V-14M7.500 -26V-17', stripes, 3.8);
  if (back) return;
  s.fill('M-28 -32.500L-27.500 -19L-17 -25ZM28 -32.500L27.500 -19L17 -25Z', lit);
  if (bib) s.fill('M-14 14C-14 6 -5 4 0 8C5 4 14 6 14 14C14 22 8 27 0 27C-8 27 -14 22 -14 14Z', bib);
  const mark = lum(body) > 0.5 ? c.pen : c.white;
  if (asleep) s.stroke('M-23 1q6 6 12 0M11 1q6 6 12 0', mark, 3);
  else s.fill(`${oval(-16, 0, 7, 7.4)}${oval(16, 0, 7, 7.4)}`, eyes).fill(`${oval(-16 + look * 2.4, 0, 2.6, 6)}${oval(16 + look * 2.4, 0, 2.6, 6)}`, lum(eyes) > 0.3 ? c.pen : c.white);
  s.fill('M-4.500 8H4.500L0 13Z', bib || lum(body) > 0.5 ? c.pen : c.light);
}
const lum = (hex) => [1, 3, 5].reduce((sum, i, k) => sum + (parseInt(hex.slice(i, i + 2), 16) / 255) * [0.3, 0.59, 0.11][k], 0);

/** A cat asleep, its nose on its paws; the tail goes round it or hangs over the edge. */
function catAsleep(c, r, { tail = 'round' } = {}) {
  const { coat: [body, dark, lit], stripes, bib } = c.fur;
  const back = [[-70, 0], [-80, -16], [-60, -52], [-18, -80], [32, -80], [68, -56], [84, -22], [72, 0]];
  const shape = joined(back);
  const tails = { round: 'M74 -12C66 -2 40 -5 14 -6C-2 -7 -8 -12 -14 -14', down: 'M66 -10C94 -14 90 22 86 50C82 80 96 96 110 82' };
  return {
    name: `a ${c.fur.name} cat asleep`, w: 170, h: 84,
    cast: [shape, ...(tail === 'down' ? [[tails.down, 14]] : [])],
    draw(s) {
      s.fill(shape, body).fill(joined([[72, 0], [84, -22], [68, -56], [32, -80], [22, -81]], [[22, -81], [50, -54], [56, -26], [40, 0]]), dark);
      if (stripes) s.stroke('M-8 -79C-12 -66 -10 -56 -6 -48M12 -80C8 -68 10 -58 14 -48M34 -78C30 -68 34 -58 38 -50', stripes, 6);
      s.stroke('M12 -8C10 -34 34 -50 58 -44', stripes ?? (lum(body) > 0.5 ? dark : lit), 3.6);
      s.fill(oval(-66, -6, 17, 7), bib ?? lit).fill(oval(-40, -6, 17, 7), bib ?? lit);
      s.fill(oval(-42, -28, 37, 29), dark);
      s.group(at(-51, -29, -7), () => catHead(s, c, c.fur, { asleep: true }));
      if (tails[tail]) s.stroke(tails[tail], tail === 'down' ? body : lit, 14);
      if (tail === 'down') s.stroke('M87 46C82 80 96 96 110 82', lit, 14);
    },
  };
}

/** A cat sitting up and looking at you, or, from behind, at something else. */
function catSitting(c, r, { back = false, look = 0, reach = 0, tail = r.pick(['left', 'right']) } = {}) {
  const { coat: [body, dark, lit], stripes, bib } = c.fur;
  const wide = back ? 1.12 : 1;
  const left = [[-13, -112], [-30, -88], [-42, -46], [-46, -14], [-34, 0]].map(([x, y]) => [x * wide, y]);
  const right = left.map(([x, y]) => [-x, y]);
  const shape = joined(left, [...right].reverse());
  const side = tail === 'left' ? -1 : 1;
  const tails = tail === 'down' ? 'M4 -8C22 -6 26 22 24 46C22 74 38 88 52 74' : `M${side * 30} -9C${side * 72} -2 ${side * 82} -34 ${side * 62} -56`;
  const arm = `M${reach * 22} -70C${reach * 44} -78 ${reach * 60} -72 ${reach * 80} -62`;
  return {
    name: `a ${c.fur.name} cat`, w: 116, h: 170,
    cast: [shape, HEAD_AT(0, -132), ...(tail === 'none' ? [] : [[tails, 14]]), ...(reach ? [[arm, 17]] : [])],
    draw(s) {
      if (tail !== 'down' && tail !== 'none') s.stroke(tails, side > 0 ? dark : body, 14);
      s.fill(shape, body).fill(joined(right, [[right[4][0], 0], [24 * wide, 0]], [[24 * wide, 0], [25 * wide, -50], [5, -112]]), dark);
      s.stroke(curve([[-24 * wide, -92], [-37 * wide, -52], [-42 * wide, -18]]), lit, 4.5);
      if (stripes) s.stroke(back ? 'M-14 -92q14 8 28 0M-22 -72q22 11 44 0M-28 -50q28 13 56 0' : 'M-34 -62l13 5M-39 -46l13 4M34 -62l-13 5M39 -46l-13 4', stripes, 5.5);
      if (!back) {
        if (bib) s.fill('M-17 -110C-22 -84 -14 -62 0 -58C14 -62 22 -84 17 -110Z', bib);
        s.stroke('M0 -44V-4', dark, 3.4).stroke('M-20 -34C-24 -18 -22 -8 -20 -4M20 -34C24 -18 22 -8 20 -4', lum(body) > 0.5 ? dark : lit, 3);
        s.fill(`${oval(-11, -5, 11, 6)}${oval(11, -5, 11, 6)}`, bib ?? lit);
      }
      if (reach) s.stroke(arm, body, 17).stroke(`M${reach * 70} -67L${reach * 80} -62`, bib ?? lit, 17);
      s.group(at(0, -136, back ? -5 : look * 5), () => { s.fill(HEAD, dark, { transform: 'translate(2 6)' }); catHead(s, c, c.fur, { look, back }); });
      if (tail === 'down') s.stroke(tails, body, 14).stroke('M24 44C22 74 38 88 52 74', lit, 14);
    },
  };
}
/** The same path, mirrored when `looks` is -1. */
const facing = (looks, d) => (looks > 0 ? d : d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x, y) => `${n(-x)} ${y}`));

/** A cat's head from the side, looking right (or left). */
function catHeadAside(s, c, looks) {
  const { coat: [body, dark, lit], eyes, stripes, bib } = c.fur;
  const m = (d) => facing(looks, d);
  const mark = lum(eyes) > 0.3 ? c.pen : c.white;
  s.fill(m('M4 -26L15 -43C17 -45 20 -44 20 -41L21 -18Z'), dark);
  s.fill(m('M-27 4C-31 -10 -27 -21 -20 -27L-14 -45C-13 -48 -10 -48 -8 -45L3 -29C13 -28 21 -21 25 -12C31 -10 36 -8 36 -3C36 3 31 8 25 10C19 19 8 25 -4 25C-17 25 -25 16 -27 4Z'), body);
  s.fill(m('M-15 -27L-11 -39L-3 -28Z'), lit);
  s.fill(m('M18 4C21 -5 31 -10 36 -3C36 3 31 8 25 10C20 12 16 10 18 4Z'), bib ?? lit);
  if (stripes) s.stroke(m('M-26 -6L-15 -7M-25 4L-15 2'), stripes, 3.8);
  s.fill(oval(13 * looks, -9, 5.4, 6.4), eyes).fill(oval(15 * looks, -9, 2.4, 5.4), mark);
  s.fill(m('M30 -8C34 -8 37 -6 36 -3L31 -4Z'), c.pen);
}

/** A cat sitting sideways, watching something to the right (or left), up or down. */
function catWatching(c, r, { looks = r.pick([-1, 1]), nod = 0 } = {}) {
  const { coat: [body, dark, lit], stripes, bib } = c.fur;
  const m = (d) => facing(looks, d);
  const shape = m('M22 -114C37 -92 38 -70 32 -44L31 -12C41 -13 51 -9 51 -3L47 0L-32 0C-60 0 -64 -30 -51 -55C-39 -80 -32 -98 -15 -118Z');
  const tail = m('M-40 -8C-76 -2 -88 -34 -70 -56');
  return {
    name: `a ${c.fur.name} cat`, w: 130, h: 172,
    cast: [shape, oval(looks * 6, -132, 28), [tail, 13]],
    draw(s) {
      s.stroke(tail, looks > 0 ? body : dark, 13);
      s.fill(m('M30 -52C42 -40 40 -14 41 -10C52 -11 61 -8 61 -3L57 0L36 0Z'), dark).fill(shape, body);
      s.fill(looks > 0 ? 'M22 -114C37 -92 38 -70 32 -44L31 -12C41 -13 51 -9 51 -3L47 0L20 0C22 -30 26 -66 8 -110Z' : m('M-32 0C-60 0 -64 -30 -51 -55C-39 -80 -32 -98 -15 -118L-4 -110C-24 -86 -48 -40 -32 0Z'), dark);
      s.stroke(looks > 0 ? 'M-20 -104C-36 -82 -50 -58 -52 -34' : m('M29 -88C32 -74 30 -60 28 -46'), lit, 4.5);
      if (bib) s.fill(m('M20 -112C36 -92 37 -76 33 -58C22 -66 12 -90 12 -108Z'), bib);
      if (stripes) s.stroke(m('M-28 -86L-14 -78M-40 -68L-24 -60M-49 -48L-32 -42'), stripes, 5.5);
      s.stroke(m('M4 -4C14 -24 2 -48 -20 -48'), stripes ?? (lum(body) > 0.5 ? dark : lit), 3.6).fill(oval(looks * 41, -4, 10, 5), bib ?? lit);
      s.fill(oval(looks * 6, -124, 26, 22), dark);
      s.group(at(looks * 6, -134, nod * looks), () => catHeadAside(s, c, looks));
    },
  };
}

/** A cat in the middle of a jump to the right (or left). */
function catLeaping(c, r, { looks = r.pick([-1, 1]) } = {}) {
  const { coat: [body, dark, lit], stripes, bib } = c.fur;
  const m = (d) => facing(looks, d);
  const shape = m('M-70 -50C-44 -76 8 -80 54 -80L70 -52C40 -42 -8 -40 -42 -26C-66 -16 -84 -34 -70 -50Z');
  const near = m('M50 -58C72 -52 90 -50 114 -56M-52 -38C-72 -26 -90 -14 -108 -2');
  const far = m('M42 -50C62 -38 82 -34 102 -34M-46 -32C-60 -18 -74 -4 -84 8');
  const tail = m('M-66 -50C-92 -66 -108 -90 -136 -80');
  return {
    name: `a ${c.fur.name} cat in mid-air`, w: 262, h: 128,
    cast: [shape, oval(looks * 76, -80, 28), [near, 14], [far, 13], [tail, 12]],
    draw(s) {
      s.stroke(far, dark, 13).stroke(tail, body, 12).fill(shape, body);
      s.fill(m('M70 -52C40 -42 -8 -40 -42 -26C-58 -18 -72 -22 -76 -32C-40 -40 10 -58 62 -62Z'), dark);
      s.stroke(m('M-58 -58C-34 -72 6 -76 40 -76'), lit, 4.5).stroke(near, body, 14);
      s.stroke(m('M106 -54.500L114 -56M-101 -7L-108 -2'), bib ?? lit, 14);
      if (stripes) s.stroke(m('M-34 -70L-28 -54M-10 -75L-6 -58M14 -77L18 -60'), stripes, 6);
      s.group(at(looks * 78, -80, looks * 4), () => catHeadAside(s, c, looks));
    },
  };
}

/** A framed picture, leaning against the wall. */
function picture(c, r, { view = r.pick(Object.keys(views)), wide = false, big = 1 } = {}) {
  const coat = c.coat[c.wear('wood', 'ink', 'base', 'white')] ?? c.coat.wood;
  const [w, h] = (wide && view !== 'cat' ? [158, 122] : [r.whole(112, 124), r.whole(144, 158)]).map((v) => v * big);
  const [frame, mat] = [9, r.yes(0.6) ? 13 : 5];
  const inset = frame + mat;
  return {
    name: { hills: 'a picture of hills', peak: 'a picture of a mountain', boat: 'a picture of a sailing boat', shapes: 'a framed print', sprig: 'a pressed plant in a frame', cat: 'a portrait of a cat' }[view], w, h,
    cast: [poly([[-w / 2, 0], [-w / 2, -h], [w / 2, -h], [w / 2, 0]])],
    draw(s) {
      block(s, -w / 2, -h, w, h, coat, { edge: 4, side: 9 });
      s.box(-w / 2 + frame, -h + frame, w - frame * 2, h - frame * 2, c.cream).box(-w / 2 + frame + 4, -h + frame + 4, w - frame * 2 - 4, h - frame * 2 - 4, c.white);
      s.group(at(-w / 2 + inset, -h + inset), () => views[view](s, c, w - inset * 2, h - inset * 2));
    },
  };
}

/** A telephone with a dial. `off` leaves the receiver out: somebody is on the line. */
function telephone(c, r, { off = false } = {}) {
  const name = c.wear('base', 'ink', 'cream', 'deep', 'light');
  const [body, dark, lit] = c.coat[name];
  const mark = name === 'cream' ? c.pen : name === 'light' ? c.dark : c.pen;
  const [left, right] = [[[-34, -66], [-40, -48], [-56, -32], [-62, 0]], [[62, 0], [56, -32], [40, -48], [34, -66]]];
  const holes = Array.from({ length: 9 }, (_, i) => spin([[0, -17]], 60 + i * 34)[0]);
  return {
    name: off ? 'a telephone off the hook' : 'an old telephone', w: 154, h: off ? 76 : 102, coat: c.coat[name],
    cast: [joined(left, right), ...(off ? [] : [receiverShape])],
    draw(s) {
      s.fill(joined(left, right), body).fill(joined([[62, 0], [56, -32], [40, -48], [34, -66]], [[20, -66], [22, -48], [34, -30], [38, 0]]), dark);
      s.box(-66, -8, 132, 8, c.night ? c.inkDark : c.pen).box(-34, -66, 54, 5, lit);
      s.box(-36, -76, 12, 14, lit).box(24, -76, 12, 14, dark);
      s.dot(0, -34, 25, c.white).fill(crescent(0, -34, 25, 11), c.cream).dot(0, -34, 8, name === 'cream' ? c.base : body);
      s.fill(holes.map(([x, y]) => oval(x, y - 34, 3.4)).join(''), mark);
      if (!off) receiver(s, c, c.coat[name]);
    },
  };
}
const receiverShape = 'M-74 -82C-70 -108 70 -108 74 -82V-72A8 8 0 0 1 66 -64H46A8 8 0 0 1 38 -72V-82C30 -89 -30 -89 -38 -82V-72A8 8 0 0 1 -46 -64H-66A8 8 0 0 1 -74 -72Z';
const receiver = (s, c, [body, dark, lit]) => s.fill(receiverShape, body)
  .fill('M50 -96C64 -93 73 -88 74 -82V-72A8 8 0 0 1 66 -64H56C62 -70 62 -88 50 -96Z', dark).stroke('M-62 -88C-44 -99 -20 -100 8 -99.500', lit, 4.5);

/** A game controller. `cable` lets its lead hang over the edge. */
function controller(c, r, { cable = false } = {}) {
  const name = c.wear('ink', 'base', 'cream', 'light', 'deep');
  const [body, dark, lit] = c.coat[name];
  const pad = name === 'ink' ? c.cream : name === 'cream' ? c.pen : name === 'light' ? c.dark : c.darker;
  const half = [[0, -80], [34, -82], [60, -76], [74, -46], [79, -12], [66, 0], [52, -12], [40, -28], [18, -31], [0, -31]];
  const shape = curve([...half, ...half.slice(1, -1).reverse().map(([x, y]) => [-x, y])], { closed: true });
  const lead = curve([[0, -80], [4, -96], [30, -102], [64, -92], [92, -56], [90, 0]]);
  const spark = c.coat[c.spark('light')][0];
  return {
    name: 'a game controller', w: 166, h: 84,
    cast: [shape, ...(cable ? [[lead, 5]] : [])],
    draw(s) {
      if (cable) s.stroke(lead, c.inkLight, 5);
      s.fill(soft(-52, -86, 34, 14, [6, 6, 0, 0]), dark).fill(soft(18, -86, 34, 14, [6, 6, 0, 0]), dark);
      s.fill(shape, body).fill(joined([[60, -76], [74, -46], [79, -12], [66, 0], [58, -5]], [[58, -5], [66, -20], [63, -48], [46, -80]]), dark);
      s.stroke(curve([[-34, -78], [-56, -72], [-69, -46], [-74, -14]]), lit, 5);
      s.fill('M-43 -72h10v9h9v10h-9v9h-10v-9h-9v-10h9Z', pad);
      s.dot(38, -69, 5.5, spark).dot(27, -58, 5.5, pad).dot(49, -58, 5.5, pad).dot(38, -47, 5.5, name === 'light' ? c.white : c.light);
      s.box(-10, -62, 8, 5, pad, 2.5).box(2, -62, 8, 5, pad, 2.5);
      for (const x of [-18, 16]) s.dot(x, -40, 9.5, dark).dot(x - 1, -42, 7, pad);
    },
  };
}

/** Headphones, standing on their cups. */
function headphones(c, r) {
  const name = c.wear('base', 'light', 'ink', 'cream');
  const [body, dark, lit] = c.coat[name];
  const band = 'M-47 -34V-66A47 47 0 0 1 47 -66V-34';
  const pads = name === 'ink' ? [c.light, c.mid] : [c.night ? c.inkLight : c.ink, c.inkDark];
  return {
    name: 'headphones', w: 132, h: 120,
    cast: [[band, 12], soft(-64, -56, 34, 56, [14, 8, 8, 14]), soft(30, -56, 34, 56, [8, 14, 14, 8])],
    draw(s) {
      s.stroke(band, pads[0], 12).stroke('M-38 -78A41 41 0 0 1 38 -78', name === 'ink' ? c.pale : lit, 4);
      s.fill(soft(-40, -52, 13, 48, [5, 5, 5, 5]), pads[0]).fill(soft(27, -52, 13, 48, [5, 5, 5, 5]), pads[1]);
      s.fill(soft(-64, -57, 27, 57, [14, 4, 4, 14]), body).fill(litEdge(-64, -57, 57, 14, 5), lit);
      s.fill(soft(37, -57, 27, 57, [4, 14, 14, 4]), body).fill(soft(51, -57, 13, 57, [0, 13, 13, 0]), dark);
    },
  };
}

/** A goldfish in its bowl. */
function fishbowl(c, r, { looks = r.pick([-1, 1]) } = {}) {
  const run = [[38, -112], [46, -100], [64, -58], [52, -14], [36, 0]];
  const gold = c.coat[c.spark('base')];
  const [x, y, up] = [r.whole(-14, 10), r.whole(-60, -46), r.from(-10, 10)];
  const water = belt(run, -92, 0);
  return {
    name: 'a goldfish in a bowl', w: 134, h: 118,
    cast: [lathe(run)()],
    draw(s) {
      s.fill(lathe(run)(), c.glass).fill(lathe(water)(), c.pale).fill(lathe(water)(0.55, 1), c.light);
      const bed = lathe(belt(run, -15, 0));
      s.fill(bed(), c.wood).fill(bed(0.5, 1), c.woodDark);
      for (const [px, turn, len] of [[24, 12, 46], [32, 26, 34], [18, -10, 32]]) s.fill(leaf(px, -13, turn, len, 13, turn > 0 ? -7 : 7).all, len > 40 ? c.base : c.mid);
      s.group(`${at(x, y, up)} scale(${looks} 1)`, () => s.fill('M-14 0L-34 -13C-30 -4 -30 4 -34 13Z', gold[1]).fill(oval(0, 0, 20, 12.5), gold[0]).fill('M-6 -11C0 -22 10 -19 9 -10Z', gold[1])
        .stroke('M4 -8q5 8 0 16', gold[1], 2.6).dot(12, -3, 2.8, c.pen));
      s.dot(x + looks * 32, y - 14, 3.4, c.white).dot(x + looks * 36, y - 25, 2.4, c.white);
      s.stroke('M-54 -66Q-58 -54 -53 -40', c.white, 4.5).box(-44, -117, 88, 7, c.white, 3.5);
    },
  };
}

/** A boat folded from a sheet of paper. */
function paperBoat(c, r, { size = 1 } = {}) {
  const hull = [[-68, -38], [0, -25], [68, -38], [40, 0], [-40, 0]].map(([x, y]) => [x * size, y * size]);
  const sail = [[0, -82], [35, -31], [0, -25], [-35, -31]].map(([x, y]) => [x * size, y * size]);
  return {
    name: 'a paper boat', w: 136 * size, h: 82 * size,
    cast: [poly(hull), poly(sail)],
    draw(s) {
      s.fill([sail[0], sail[2], sail[3]], c.white).fill([sail[0], sail[1], sail[2]], c.shade);
      s.fill(hull, c.white).fill([hull[1], hull[2], hull[3], [0, 0]], c.cream).fill([hull[2], hull[3], [18 * size, 0]], c.shade);
      s.fill([hull[0], hull[1], [-22 * size, -14 * size]], c.paper);
    },
  };
}

/** The chess pieces, turned on a lathe: outlines from top to bottom. */
const foot = [[22, -20], [27, -14], [30, -8], [30, 0]];
const pieces = {
  pawn: [[[13, -56], [13, -51]], [[8, -51], [10, -36], [20, -20]], foot],
  bishop: [[[15, -82], [15, -76]], [[9, -76], [10, -48], [20, -20]], foot],
  queen: [[[17, -96], [17, -89]], [[10, -89], [11, -50], [21, -20]], foot],
  king: [[[18, -98], [18, -91]], [[11, -91], [12, -50], [22, -20]], foot],
  rook: [[[20, -92], [20, -64]], [[13, -60], [14, -40], [22, -20]], foot],
};
const crowns = {
  pawn: [71, (s, c, k) => s.dot(0, -70, 15, k[0]).fill(crescent(0, -70, 15, 9), k[1])],
  bishop: [118, (s, c, k) => s.fill('M0 -114C14 -104 20 -92 11 -82H-11C-20 -92 -14 -104 0 -114Z', k[0]).fill('M0 -114C14 -104 20 -92 11 -82H3C10 -92 8 -104 0 -114Z', k[1]).stroke('M3 -100L-5 -91', k[2], 3.5).dot(0, -115, 5, k[0])],
  queen: [124, (s, c, k) => s.fill('M-14 -96L-22 -120L-11 -110L0 -124L11 -110L22 -120L14 -96Z', k[0]).fill('M4 -96L8 -113L11 -110L22 -120L14 -96Z', k[1]).dot(0, -126, 4.5, c.yellow).dot(-22, -121, 3.6, k[0]).dot(22, -121, 3.6, k[1])],
  king: [130, (s, c, k) => s.fill('M-12 -98L-18 -116Q0 -124 18 -116L12 -98Z', k[0]).fill('M4 -98L6 -120Q14 -119 18 -116L12 -98Z', k[1]).stroke('M0 -120V-134M-6 -128H6', k[0], 5)],
  rook: [92, (s, c, k) => s.fill('M-20 -90V-104H-10V-97H-5V-104H5V-97H10V-104H20V-90Z', k[0]).fill('M10 -90V-104H20V-90Z', k[1])],
};
const knight = {
  body: 'M-20 -20C-18 -40 -2 -46 -2 -58C-10 -54 -18 -50 -26 -52C-32 -54 -34 -60 -30 -65L-14 -84C-12 -94 -8 -98 -6 -106L4 -96C20 -90 28 -66 24 -40L22 -20Z',
  mane: 'M4 -96C20 -90 28 -66 24 -40L22 -20H8C16 -44 18 -76 -2 -92L-6 -106Z',
};
function chess(c, r, { piece = r.pick(['pawn', 'knight', 'queen', 'king', 'rook', 'bishop']), suit = r.pick(['ink', 'cream', 'base']) } = {}) {
  const coat = c.coat[suit];
  const horse = piece === 'knight';
  const round = lathe(...(horse ? [foot] : pieces[piece]));
  const [h, top] = horse ? [106] : crowns[piece];
  return {
    name: `a chess ${piece}`, w: 62, h,
    cast: [round(), horse ? knight.body : piece === 'pawn' ? oval(0, -70, 15) : poly([[-16, -90], [-19, -h + 6], [19, -h + 6], [16, -90]])],
    draw(s) {
      if (horse) s.fill(knight.body, coat[0]).fill(knight.mane, coat[1]).dot(-10, -78, 3, coat[2]);
      else top(s, c, coat);
      turned(s, round, coat, { side: 0.35 });
      s.box(-30, -8, 40, 3, coat[2]);
      if (!horse) { const [w, y] = pieces[piece][0][0]; s.box(-w, y, w * 1.3, 3, coat[2]); }
    },
  };
}

/** A telescope on its tripod, aimed up to the right (or to the left). */
function telescope(c, r, { aim = r.pick([-1, 1]), tilt = r.whole(26, 38) } = {}) {
  const name = c.wear('base', 'ink', 'light', 'deep');
  const [body, dark, lit] = c.coat[name];
  const turn = -tilt * aim;
  const legs = [[-44, 1], [44, 1], [6, 0]];
  const tube = (pts) => poly(shift(spin(pts.map(([x, y]) => [x * aim, y]), turn), 0, -112));
  const slab = (x0, x1, h0, h1 = h0) => (from = -1, to = 1) => tube([[x0, h0 * from], [x1, h1 * from], [x1, h1 * to], [x0, h0 * to]]);
  const parts = [[slab(-88, -64, 7), c.coat.ink], [slab(-64, -10, 11), [lit, body, c.coat[name][2]]], [slab(-10, 74, 16, 18), [body, dark, lit]], [slab(-14, -4, 18), c.coat.yellow], [slab(74, 86, 23), c.coat.yellow]];
  return {
    name: 'a telescope', w: 176, h: 118 + Math.sin(tilt * DEG) * 88,
    cast: [...parts.map(([part]) => part()), ['M0 -100L-44 -3M0 -100L44 -3', 8]],
    draw(s) {
      legs.forEach(([x, wide], i) => s.fill([[-5, -102], [5, -102], [x + 3, 0], [x - 4, 0]], [c.wood, c.woodDark, wide ? c.wood : c.woodDark][i]));
      s.fill([[-24, -44], [24, -44], [22, -39], [-22, -39]], c.woodDark);
      s.box(-10, -114, 20, 18, c.night ? c.inkDark : c.pen, 3);
      for (const [part, coat] of parts) s.fill(part(), coat[0]).fill(part(0.3, 1), coat[1]).fill(part(-1, -0.72), coat[2]);
    },
  };
}

/** A small lamp with a shade. It is on when it is dark. */
function lamp(c, r, { on = c.night, tall = 176 } = {}) {
  const idle = c.coat[c.spark('pale')];
  const name = c.wear('ink', 'wood', 'base', 'cream', 'light');
  const coat = c.coat[name];
  const shadeCoat = on ? c.coat.yellow : idle;
  const run = r.pick([
    [[8, -92], [9, -78], [30, -56], [31, -30], [16, -10]],
    [[7, -92], [18, -80], [9, -66], [24, -48], [12, -30], [20, -12]],
    [[10, -92], [14, -60], [22, -30], [24, -10]],
  ]);
  const [round, base] = [lathe(run), lathe([[33, -13], [37, 0]])];
  const y = -tall;
  const hood = (a, b) => poly([[34 * a, y], [34 * b, y], [60 * b, y + 76], [60 * a, y + 76]]);
  return {
    name: 'a small lamp', w: 136, h: tall,
    light: on && ((s) => s.fill([[-32, y + 2], [32, y + 2], [45, y - 26], [-45, y - 26]], c.glow).fill([[-57, y + 74], [57, y + 74], [84, 0], [-84, 0]], c.glow)),
    cast: [hood(-1, 1), round(), base()],
    draw(s) {
      s.box(-3, y + 70, 6, 20, c.yellowDark);
      turned(s, round, coat, { side: 0.4, edge: 0.14 });
      turned(s, base, coat, { side: 0.4 });
      s.fill(hood(-1, 1), shadeCoat[0]).fill(hood(0.52, 1), shadeCoat[1]).fill(hood(-1, -0.86), on ? c.hot : shadeCoat[2]);
      s.stroke(`M44 ${y + 76}v18`, c.inkLight, 2.4).dot(44, y + 97, 4, c.yellowDark);
    },
  };
}

/** A jar of pencils and brushes. */
function jar(c, r) {
  const name = c.wear('light', 'paper', 'ink', 'base', 'cream');
  const coat = c.coat[name];
  const kinds = r.mix(['pencil', 'brush', 'pencil', 'ruler', 'pencil']).slice(0, r.whole(4, 5));
  const tones = r.mix([c.coat.yellow, c.coat.base, c.coat.ink, c.coat.cream, c.coat.mid]);
  const sticks = kinds.map((kind, i) => ({ kind, turn: -17 + (34 * i) / (kinds.length - 1) + r.from(-3, 3), length: r.from(112, 142), coat: tones[i % tones.length] }));
  const stick = (s, { kind, length: l, coat: [body, dark, lit] }) => {
    if (kind === 'ruler') { s.box(-7, -l, 14, l, c.wood).box(3, -l, 4, l, c.woodDark).stroke(`M-7 ${-l + 8}h5M-7 ${-l + 17}h8M-7 ${-l + 26}h5M-7 ${-l + 35}h8`, c.pen, 2); return; }
    s.box(-5, -l + 16, 10, l - 16, body).box(1.5, -l + 16, 3.5, l - 16, dark).box(-5, -l + 16, 2, l - 16, lit);
    if (kind === 'pencil') s.fill([[-5, -l + 17], [0, -l], [5, -l + 17]], c.woodLight).fill([[-1.8, -l + 6], [0, -l], [1.8, -l + 6]], c.pen);
    else s.box(-5.5, -l + 10, 11, 12, c.shade).fill(`M-5.500 ${n(-l + 11)}C-10 ${n(-l - 2)} -2 ${n(-l - 8)} 1 ${n(-l - 16)}C4 ${n(-l - 6)} 10 ${n(-l)} 5.500 ${n(-l + 11)}Z`, c.night ? c.inkLight : c.ink);
  };
  return {
    name: 'a jar of pencils', w: 92, h: 140,
    cast: [soft(-32, -62, 64, 62, [0, 0, 8, 8]), ...sticks.map((k) => poly(shift(spin([[-5, -k.length], [5, -k.length], [5, 0], [-5, 0]], k.turn), k.turn * 0.5, -10)))],
    draw(s) {
      sticks.forEach((k) => s.group(at(k.turn * 0.5, -10, k.turn), () => stick(s, k)));
      s.fill(soft(-32, -62, 64, 62, [0, 0, 8, 8]), coat[0]).fill(soft(14, -62, 18, 62, [0, 0, 8, 0]), coat[1]).box(-32, -62, 46, 6, coat[2]);
      s.box(-32, -34, 46, 5, coat[1]).box(-32, -24, 46, 5, coat[1]);
    },
  };
}

/** A notebook with an elastic band and a pencil leaning on it. */
function notebook(c, r) {
  const name = c.wear('base', 'ink', 'light', 'deep');
  const coat = c.coat[name];
  const [w, h] = [r.whole(84, 92), r.whole(116, 130)];
  const band = name === 'ink' ? c.light : name === 'light' ? c.base : c.pen;
  const pencil = c.coat[c.spark('cream')];
  const lean = r.from(13, 17);
  return {
    name: 'a notebook with a pencil', w: w + 34, h,
    cast: [soft(-w / 2 - 12, -h, w, h, [4, 8, 8, 4]), poly(shift(spin([[-5, 0], [-5, -118], [5, -118], [5, 0]], -lean), w / 2 + 20, 0))],
    draw(s) {
      const x = -w / 2 - 12;
      s.fill(soft(x + 4, -h + 5, w, h - 5, [4, 8, 8, 4]), c.shade);
      s.fill(soft(x, -h, w, h - 4, [4, 8, 8, 4]), coat[0]).box(x, -h + 3, 9, h - 10, coat[1]).box(x + 9, -h, 3, h - 4, coat[2]);
      s.box(x + 24, -h + 24, w - 50, 30, c.white, 2).stroke(`M${n(x + 32)} ${-h + 35}h${n(w - 68)}M${n(x + 32)} ${-h + 44}h${n((w - 68) * 0.6)}`, c.shade, 3);
      s.box(x + w - 18, -h, 6, h - 4, band);
      s.group(at(w / 2 + 20, 0, -lean), () => s.box(-5, -106, 10, 92, pencil[0]).box(1.5, -106, 3.5, 92, pencil[1]).fill([[-5, -15], [5, -15], [0, 0]], c.woodLight).fill([[-1.8, -5.4], [1.8, -5.4], [0, 0]], c.pen)
        .box(-5, -112, 10, 7, c.shade).fill(soft(-5, -120, 10, 9, [4, 4, 0, 0]), c.light));
    },
  };
}

/** Tulips or daisies in a bottle vase. */
function flowers(c, r) {
  const coat = c.coat[c.wear('paper', 'ink', 'light', 'base', 'cream')];
  const vase = r.pick([
    [[[13, -96], [12, -74], [32, -50], [34, -18], [24, 0]]],
    [[[26, -92], [24, -76], [17, -62], [31, -34], [26, 0]]],
    [[[17, -88], [17, -64]], [[17, -64], [35, -34], [16, 0]]],
  ]);
  const round = lathe(...vase);
  const petal = c.coat[c.spark('pale')];
  const other = c.coat.light;
  const top = vase[0][0][1];
  const tulip = r.yes(0.6);
  const stems = [[-30, 58], [-9, 92], [14, 70], [36, 44]].slice(0, r.whole(3, 4)).map(([a, l], i) => {
    const x = l * Math.sin((a * DEG)) * 1.25;
    return { x, y: top - l, turn: a * 0.7, line: curve([[a * 0.12, top + 12], [x * 0.45, top - l * 0.42], [x, top - l]]), coat: i % 2 ? petal : tulip ? petal : other };
  });
  return {
    name: tulip ? 'tulips in a vase' : 'daisies in a vase', w: 132, h: -top + 122,
    cast: [round(), ...stems.map((f) => [f.line, 5]), ...stems.map((f) => oval(f.x, f.y - 8, 15))],
    draw(s) {
      for (const f of stems) s.stroke(f.line, c.base, 4.5);
      [[stems[0], -62], [stems[1], 48]].forEach(([f, a]) => { const l = leaf(f.x * 0.3, top - 8, a, 58, 22, a / 8); s.fill(l.lit, c.mid).fill(l.dark, c.base); });
      for (const f of stems) s.group(at(f.x, f.y, f.turn), () => (tulip
        ? s.fill('M-15 -28C-17 -8 -12 2 0 2C12 2 17 -8 15 -28L6 -18L0 -31L-6 -18Z', f.coat[0]).fill('M0 -31L6 -18L15 -28C17 -8 12 2 0 2C7 -8 6 -20 0 -31Z', f.coat[1])
        : s.fill([0, 60, 120, 180, 240, 300].map((a) => leaf(0, -4, a, 21, 13).all).join(''), c.white).dot(0, -4, 7, c.yellow)));
      turned(s, round, coat, { side: 0.45 });
      s.box(-vase[0][0][0], top, vase[0][0][0] * 1.45, 5, coat[2]);
    },
  };
}

/** A small tree that somebody has been clipping for forty years. */
function bonsai(c, r) {
  const tray = c.coat[c.wear('ink', 'base', 'cream', 'light')];
  const trunk = joined([[-20, -26], [-10, -56], [16, -74], [2, -112]], [[2, -112], [12, -114]], [[12, -114], [32, -72], [10, -50], [22, -26]]);
  const cloud = (x, y, a, b) => ({
    all: `M${n(x - a)} ${n(y)}C${n(x - a * 1.12)} ${n(y - b * 0.7)} ${n(x - a * 0.6)} ${n(y - b)} ${n(x - a * 0.36)} ${n(y - b * 0.8)}C${n(x - a * 0.2)} ${n(y - b * 1.4)} ${n(x + a * 0.34)} ${n(y - b * 1.36)} ${n(x + a * 0.42)} ${n(y - b * 0.78)}C${n(x + a * 0.8)} ${n(y - b)} ${n(x + a * 1.12)} ${n(y - b * 0.56)} ${n(x + a)} ${n(y)}Z`,
    low: `M${n(x - a)} ${n(y)}Q${n(x)} ${n(y - b * 0.5)} ${n(x + a * 0.5)} ${n(y - b * 0.42)}Q${n(x + a * 0.74)} ${n(y - b * 0.4)} ${n(x + a * 0.86)} ${n(y - b * 0.74)}Q${n(x + a * 1.08)} ${n(y - b * 0.4)} ${n(x + a)} ${n(y)}Z`,
  });
  const pads = [cloud(62, -72, 38, 24), cloud(-52, -84, 42, 27), cloud(r.whole(2, 12), -112, 50, 34)];
  return {
    name: 'a bonsai tree', w: 200, h: 160,
    cast: [trunk, ['M-6 -60L-46 -82M20 -66L58 -72', 9], ...pads.map((k) => k.all), soft(-62, -27, 124, 22, [0, 0, 8, 8])],
    draw(s) {
      s.stroke('M-2 -58L-48 -84', c.woodDark, 8).stroke('M20 -62L60 -72', c.woodDark, 7);
      s.fill(trunk, c.wood).fill(joined([[12, -114], [32, -72], [10, -50], [22, -26]], [[8, -26], [0, -52], [23, -74], [8, -112]]), c.woodDark);
      s.fill('M-46 -27Q-10 -40 46 -27Z', c.base);
      pads.forEach((k, i) => s.fill(k.all, i === 2 ? c.mid : c.base).fill(k.low, i === 2 ? c.base : c.dark));
      s.box(-48, -7, 16, 7, tray[1]).box(32, -7, 16, 7, tray[1]);
      s.fill(soft(-62, -27, 124, 22, [0, 0, 8, 8]), tray[0]).fill(soft(42, -27, 20, 22, [0, 0, 8, 0]), tray[1]).box(-66, -29, 104, 6, tray[2]).box(38, -29, 28, 6, tray[0]);
    },
  };
}

/** Three nesting dolls, in order of size. */
function dolls(c, r) {
  const names = r.mix(['base', 'light', 'ink']);
  const last = c.spark('cream');
  const run = [[0.1, -112], [23, -102], [29, -80], [27, -66], [39, -38], [36, -8], [26, 0]];
  const round = lathe(run);
  const all = [[-48, 1, names[0]], [17, 0.76, names[1]], [64, 0.52, last]];
  return {
    name: 'three nesting dolls', w: 176, h: 114,
    cast: all.map(([x, k]) => joined(...[1, -1].map((side) => shift(run.map(([q, y]) => [q * k * side, y * k]), x, 0)).map((half, i) => (i ? half.reverse() : half)))),
    draw(s) {
      for (const [x, k, name] of all) s.group(at(x, 0, 0, k), () => {
        const [body, dark, lit] = c.coat[name];
        const mark = { base: c.pale, light: c.base, ink: c.light, yellow: c.pen, cream: c.base }[name];
        turned(s, round, [body, dark, lit], { side: 0.55, edge: 0.12 });
        s.dot(-2, -81, 17, c.woodLight).fill('M-19 -83A17 17 0 0 1 15 -83C8 -92 2 -95 -2 -98C-6 -95 -12 -92 -19 -83Z', c.pen);
        s.stroke('M-10 -80q3 3 6 0M1 -80q3 3 6 0', c.pen, 2.2).stroke('M-5 -71q3 3 6 0', c.coat.base[0], 2.4);
        s.fill('M-24 -56C-10 -64 8 -64 22 -56C24 -30 14 -14 -1 -12C-18 -14 -26 -30 -24 -56Z', mark);
        s.fill([0, 72, 144, 216, 288].map((a) => leaf(-1, -37, a, 14, 10).all).join(''), body).dot(-1, -37, 3.6, c.yellow);
      });
    },
  };
}

/** A ship that somehow got into a bottle. */
function bottle(c, r) {
  const shape = 'M-66 -90H38C58 -90 62 -65 78 -63H94V-39H78C62 -37 58 -12 38 -12H-66A26 26 0 0 1 -92 -38V-64A26 26 0 0 1 -66 -90Z';
  const flag = c.coat[c.spark('base')][0];
  const sail = (x, w, y, h) => (s) => s.fill(`M${x} ${y}Q${x + w * 0.28} ${y + h / 2} ${x} ${y + h}H${x + w}Q${x + w * 1.28} ${y + h / 2} ${x + w} ${y}Z`, c.white).fill(`M${x + w * 0.62} ${y}Q${x + w * 0.9} ${y + h / 2} ${x + w * 0.62} ${y + h}H${x + w}Q${x + w * 1.28} ${y + h / 2} ${x + w} ${y}Z`, c.shade);
  return {
    name: 'a ship in a bottle', w: 196, h: 92,
    cast: [shape, 'M-66 -20h20l7 20h-34ZM16 -20h20l7 20h-34Z'],
    draw(s) {
      s.fill('M-66 -20h20l7 20h-34Z', c.wood).fill('M-52 -20h6l7 20h-9Z', c.woodDark).fill('M16 -20h20l7 20h-34Z', c.wood).fill('M30 -20h6l7 20h-9Z', c.woodDark);
      s.fill(shape, c.night ? c.darker : c.pale);
      s.fill('M-92 -43Q-78 -50 -64 -43T-36 -43T-8 -43T20 -43T48 -43L62 -42C58 -24 54 -12 38 -12H-66A26 26 0 0 1 -92 -38Z', c.mid);
      s.stroke('M-39 -50V-83M-10 -50V-85', c.wood, 2.6).fill([[-10, -85], [6, -81], [-10, -77]], flag);
      sail(-52, 20, -78, 13)(s); sail(-54, 24, -63, 11)(s); sail(-23, 20, -76, 13)(s); sail(-26, 26, -61, 10)(s);
      s.fill('M-66 -50H14L4 -36H-54Z', c.wood).fill('M-6 -50H14L4 -36H-10Z', c.woodDark).box(-66, -52, 80, 4, c.pen);
      s.fill('M-91 -34Q-78 -42 -64 -35T-36 -35T-8 -35T20 -35T46 -35L58 -34C55 -20 50 -12 38 -12H-66A26 26 0 0 1 -91 -34Z', c.base);
      s.stroke('M-60 -24h34M-10 -22h22', c.light, 3.4).stroke('M-74 -80H-30M-18 -80H-6', c.white, 4.5);
      s.box(88, -60, 18, 18, c.wood, 2).box(99, -60, 7, 18, c.woodDark, 2);
    },
  };
}

/** A typewriter with a sheet in it. */
function typewriter(c, r) {
  const name = c.wear('base', 'ink', 'light', 'deep');
  const [body, dark, lit] = c.coat[name];
  const key = name === 'light' ? c.dark : c.white;
  const slope = [[-66, -48], [66, -48], [80, 0], [-80, 0]];
  const rows = [[8, 12.5, -39], [9, 12.7, -26], [8, 13.4, -13]];
  const written = r.whole(2, 4);
  return {
    name: 'a typewriter', w: 184, h: 162,
    cast: [poly(slope), soft(-72, -90, 144, 46, [10, 10, 0, 0]), poly([[-44, -162], [44, -162], [44, -90], [-44, -90]]), soft(-90, -104, 180, 16, [6, 6, 6, 6])],
    draw(s) {
      s.box(-44, -162, 88, 70, c.white).box(34, -162, 10, 70, c.cream);
      s.stroke(Array.from({ length: written }, (_, i) => `M-32 ${-148 + i * 13}h${i === written - 1 ? 26 : 56}`).join(''), c.inkLight, 3.2);
      s.stroke('M-80 -100C-96 -108 -98 -118 -96 -126', c.shade, 5).dot(-96, -128, 5, c.coat[c.spark('light')][0]);
      s.box(-90, -104, 180, 15, c.night ? c.inkDark : c.pen, 6).box(-84, -101, 12, 9, c.shade, 2).box(72, -101, 12, 9, c.shade, 2);
      s.fill(soft(-72, -90, 144, 46, [10, 10, 0, 0]), body).fill(litEdge(-72, -90, 46, 10, 5), lit).fill(soft(58, -90, 14, 46, [0, 10, 0, 0]), dark);
      s.box(-40, -78, 80, 12, dark, 3).box(-34, -74, 68, 4, lit);
      s.fill(slope, body).fill([[52, -48], [66, -48], [80, 0], [63, 0]], dark).stroke('M-64 -48H50', lit, 3);
      s.fill(rows.map(([n_, gap, y], i) => Array.from({ length: n_ }, (_, k) => oval((k - (n_ - 1) / 2) * gap * (1 + i * 0.07) - 3, y, 4.6)).join('')).join(''), key);
      s.box(-32, -6, 58, 4, key, 2);
    },
  };
}

/** A rubber duck. */
function duck(c, r, { looks = r.pick([-1, 1]) } = {}) {
  c.sparks -= 1;
  const m = (d) => facing(-looks, d);
  const body = m('M-36 -18C-40 -4 -22 0 -4 0C24 0 42 -8 44 -28C45 -36 50 -42 46 -46C36 -44 28 -38 14 -38C2 -38 -30 -40 -36 -18Z');
  return {
    name: 'a rubber duck', w: 96, h: 74,
    cast: [body, oval(looks * 14, -53, 21)],
    draw(s) {
      s.fill(body, c.yellow).fill(m('M-30 -6C-10 -4 26 -8 44 -28C42 -8 24 0 -4 0C-18 0 -26 -2 -30 -6Z'), c.yellowDark);
      s.dot(looks * 14, -53, 21, c.yellow).fill(crescent(looks * 14, -53, 21, 9), c.yellowDark).stroke(looks < 0 ? 'M-29 -62Q-25 -70 -17 -71' : 'M0 -63Q4 -70 11 -71', c.yellowLight, 4);
      s.fill(m('M-32 -58C-44 -60 -52 -54 -49 -48C-44 -43 -34 -45 -31 -48Z'), c.amber);
      s.dot(looks * 21, -58, 3.4, c.pen).fill(m('M-6 -26C6 -34 24 -32 32 -28C28 -14 6 -10 -6 -26Z'), c.yellowLight);
    },
  };
}

/** A watering can. */
function wateringCan(c, r, { looks = r.pick([-1, 1]) } = {}) {
  const name = c.wear('light', 'base', 'mid', 'cream', 'ink');
  const [body, dark, lit] = c.coat[name];
  const mark = { light: c.base, base: c.pale, mid: c.pale, cream: c.base, ink: c.light }[name];
  const m = (pts) => pts.map(([x, y]) => [x * looks, y]);
  const spout = poly(m([[32, -14], [84, -78], [92, -72], [32, 2]]));
  const rose = poly(m([[74, -92], [106, -70], [98, -62], [72, -80]]));
  const grip = `M${looks * 20} -76C${looks * 12} -122 ${looks * -66} -114 ${looks * -46} -18`;
  return {
    name: 'a watering can', w: 168, h: 106,
    cast: [poly([[-38, -72], [38, -72], [44, 0], [-44, 0]]), spout, rose, [grip, 9]],
    draw(s) {
      s.stroke(grip, looks > 0 ? lit : dark, 9).fill(spout, looks > 0 ? dark : body).fill(rose, looks > 0 ? body : lit);
      s.fill([[-38, -72], [38, -72], [44, 0], [-44, 0]], body).fill([[18, -72], [38, -72], [44, 0], [22, 0]], dark).fill([[-38, -72], [-33, -72], [-39, 0], [-44, 0]], lit);
      s.box(-40, -76, 80, 7, dark, 2).fill([[-41.5, -40], [20, -40], [21, -26], [-42, -26]], mark);
    },
  };
}

/** A gramophone with a big horn. */
function gramophone(c, r, { looks = r.pick([-1, 1]) } = {}) {
  const name = c.wear('base', 'deep', 'light');
  const [body, dark, lit] = c.coat[name];
  const inside = name === 'light' ? [c.base, c.dark] : [c.darker, c.pen];
  const brass = c.coat.yellow; c.sparks -= 1;
  // the horn grows along its own axis, from the elbow to the mouth
  const [bx, by, turn] = [30 * looks, -100, -47 * looks];
  const place = (pts) => shift(spin(pts, turn), bx, by);
  const rim = (k) => Array.from({ length: 16 }, (_, i) => { const a = i * 22.5 * DEG; const q = k * (i % 2 ? 1 : 0.88); return [Math.cos(a) * 62 * q, -86 + Math.sin(a) * 25 * q]; });
  const [mouth, throat] = [curve(place(rim(1)), { closed: true }), curve(place(rim(0.86)), { closed: true })];
  const flare = (a, b) => joined(place([[5 * a, 4], [8 * a, -28], [22 * a, -56], [55 * a, -86]]), place([[55 * b, -86], [22 * b, -56], [8 * b, -28], [5 * b, 4]]));
  const elbow = curve([[-14 * looks, -70], [18 * looks, -76], [31 * looks, -84], [bx, by + 2]]);
  const ribs = rim(0.86).filter((_, i) => i % 2 === 0).map(([x, y]) => line(place([[x * 0.3, -86 + (y + 86) * 0.3], [x * 0.96, -86 + (y + 86) * 0.96]]))).join('');
  return {
    name: 'a gramophone', w: 156, h: 196,
    cast: [mouth, flare(-1, 1), [elbow, 9], soft(-66, -56, 132, 56), soft(-52, -66, 104, 10)],
    draw(s) {
      s.stroke(`M${looks * 62} -30h${looks * 18}v13`, c.inkLight, 5).box(looks * 80 - 5, -20, 10, 13, c.wood, 3);
      block(s, -62, -52, 124, 44, c.coat.wood, { side: 14 });
      block(s, -70, -10, 140, 10, c.coat.wood, { side: 14 });
      s.box(-66, -56, 132, 6, c.woodLight).box(48, -56, 18, 6, c.wood);
      s.box(-40, -40, 76, 20, c.woodDark, 3).stroke('M-32 -30H28', c.woodLight, 3);
      s.box(-52, -66, 104, 5, c.night ? c.inkLight : c.ink, 2.5).box(-14, -66, 28, 5, brass[0]).box(-40, -61, 80, 5, c.shade);
      s.stroke(elbow, brass[1], 9);
      s.fill(flare(-1, 1), body).fill(looks > 0 ? flare(0.25, 1) : flare(0.3, 1), dark);
      s.fill(mouth, lit).fill(throat, inside[0]).stroke(ribs, inside[1], 3).fill(oval(...place([[0, -86]])[0], 10), inside[1]);
    },
  };
}

/** A snow globe with a house in it. */
function snowGlobe(c, r) {
  const base = c.coat[c.wear('wood', 'ink', 'base')];
  const stand = lathe([[34, -30], [36, -24]], [[42, -22], [46, 0]]);
  const flakes = Array.from({ length: 13 }, () => { const [a, q] = [r.from(-2.9, -0.2), r.from(8, 40)]; return oval(Math.cos(a) * q, -70 + Math.sin(a) * q, r.pick([2, 2.6])); }).join('');
  return {
    name: 'a snow globe', w: 104, h: 122,
    cast: [oval(0, -70, 48), stand()],
    draw(s) {
      s.dot(0, -70, 48, c.light).fill(crescent(0, -70, 48, 22), c.mid);
      s.fill([[20, -86], [33, -50], [7, -50]], c.dark).fill([[20, -86], [33, -50], [21, -50]], c.darker);
      s.box(-24, -62, 32, 22, c.white).box(0, -62, 8, 22, c.shade).fill([[-30, -60], [-8, -80], [14, -60]], c.base).fill([[-8, -80], [14, -60], [0, -60]], c.dark).box(-18, -56, 9, 9, c.yellow);
      s.fill('M-41 -45Q-20 -52 0 -46T41 -45A48 48 0 0 1 0 -22A48 48 0 0 1 -41 -45Z', c.white).fill('M18 -45Q30 -43 41 -45A48 48 0 0 1 8 -23Q22 -32 18 -45Z', c.cream);
      s.fill(flakes, c.white).stroke('M-36 -86Q-30 -99 -18 -105', c.white, 5);
      turned(s, stand, base, { side: 0.45 }); s.box(-34, -30, 52, 4, base[2]);
    },
  };
}

/** A bowl of fruit, as in any proper still life. */
function fruit(c, r) {
  const name = c.wear('ink', 'cream', 'wood', 'base');
  const coat = c.coat[name];
  const bowl = lathe([[70, -46], [60, -22], [30, -9]], [[24, -8], [28, 0]]);
  const lemon = c.coat[c.spark('pale')];
  const apple = (s, x, y, [a, b, l]) => s.dot(x, y, 23, a).fill(crescent(x, y, 23, 13), b).stroke(`M${x - 15} ${y - 6}Q${x - 13} ${y - 13} ${x - 7} ${y - 15}`, l, 4).stroke(`M${x} ${y - 20}q0 -8 5 -12`, c.woodDark, 3.6);
  const pear = (s, x, y, tilt, [a, b]) => s.group(at(x, y, tilt), () => s.fill('M0 -40C10 -40 10 -26 14 -18C24 -4 20 20 0 20C-20 20 -24 -4 -14 -18C-10 -26 -10 -40 0 -40Z', a).fill('M0 -40C10 -40 10 -26 14 -18C24 -4 20 20 0 20C10 8 8 -10 4 -20C2 -28 4 -36 0 -40Z', b).stroke('M0 -39q1 -8 6 -11', c.woodDark, 3.6));
  return {
    name: 'a bowl of fruit', w: 146, h: 110,
    cast: [bowl(), oval(-36, -56, 23), oval(34, -58, 23), 'M0 -108C10 -108 10 -94 14 -86C24 -70 20 -40 0 -40C-20 -40 -24 -70 -14 -86C-10 -94 -10 -108 0 -108Z'],
    draw(s) {
      apple(s, 36, -57, c.coat.mid); pear(s, 0, -64, 8, c.coat.light); apple(s, -38, -56, c.coat[name === 'base' ? 'deep' : 'base']);
      s.group(at(6, -50, -14), () => s.fill('M-30 0C-24 -20 20 -22 27 -4C32 -4 34 2 28 4C20 20 -22 20 -30 0Z', lemon[0]).fill('M27 -4C32 -4 34 2 28 4C20 20 -22 20 -30 0C-14 10 14 10 27 -4Z', lemon[1]));
      turned(s, bowl, coat, { side: 0.5 }); s.box(-73, -49, 108, 6, coat[2]).box(35, -49, 38, 6, coat[0]);
    },
  };
}

/** A suitcase with two straps. */
function suitcase(c, r, { w = 176, h = 116 } = {}) {
  const name = c.wear('base', 'wood', 'light', 'deep', 'cream');
  const coat = c.coat[name];
  const strap = { base: c.coat.wood, wood: c.coat.base, light: c.coat.ink, deep: c.coat.wood, cream: c.coat.base }[name];
  const x = -w / 2;
  return {
    name: 'a suitcase', w, h: h + 16,
    cast: [soft(x, -h, w, h, [12, 12, 12, 12]), ['M-24 -114V-124Q-24 -130 -18 -130H18Q24 -130 24 -124V-114'.replace(/-1(14|24|30)/g, (m) => String(+m + 116 - h)), 8]],
    draw(s) {
      s.stroke(`M-24 ${-h + 2}v-10q0 -6 6 -6h36q6 0 6 6v10`, strap[1], 8);
      block(s, x, -h, w, h, coat, { r: 12, side: 14 });
      s.box(x, -h * 0.62, w, 4, coat[1]);
      for (const q of [x + 26, x + w - 46]) s.box(q, -h, 18, h, strap[0]).box(q + 13, -h, 5, h, strap[1]).box(q - 2, -h * 0.7, 22, 15, c.yellowDark, 2).box(q + 4, -h * 0.7 + 4, 10, 7, strap[0]);
    },
  };
}

/** A tin robot with a key in its side. */
function robot(c, r) {
  const name = c.wear('light', 'base', 'mid', 'cream');
  const [body, dark, lit] = c.coat[name];
  const eye = c.coat[c.spark('pale')][0];
  const metal = c.coat.cream;
  const up = r.yes(0.5) ? 'M42 -76C58 -80 62 -96 58 -108' : 'M42 -76C58 -72 60 -58 56 -46';
  return {
    name: 'a tin robot', w: 118, h: 158,
    cast: [soft(-28, -136, 56, 42, [8, 8, 8, 8]), soft(-38, -90, 76, 60, [8, 8, 8, 8]), soft(-30, -32, 24, 32), soft(6, -32, 24, 32), ['M0 -136V-150', 4], ['M-42 -76C-60 -72 -62 -58 -58 -46', 10], [up, 10]],
    draw(s) {
      s.stroke('M0 -134V-150', c.inkLight, 4).dot(0, -153, 6, eye);
      s.stroke('M-40 -76C-58 -72 -60 -58 -56 -46', c.shade, 10).stroke(up.replace('M42', 'M40'), c.shade, 10);
      s.box(-10, -96, 20, 8, metal[1]);
      block(s, -28, -32, 22, 24, metal, { side: 8 }); block(s, 6, -32, 22, 24, metal, { side: 8 });
      s.fill(soft(-34, -11, 30, 11, [8, 6, 0, 0]), c.night ? c.inkLight : c.ink).fill(soft(4, -11, 30, 11, [6, 8, 0, 0]), c.night ? c.inkLight : c.ink);
      block(s, -38, -90, 76, 60, [body, dark, lit], { r: 8, side: 12 });
      s.box(-24, -78, 44, 24, c.white, 3).stroke('M-19 -60l9 -11l8 8l8 -12l9 10', c.base, 3);
      for (const [x, tone] of [[-18, eye], [-4, c.pen], [10, name === 'light' ? c.base : c.light]]) s.dot(x, -42, 4.6, tone);
      block(s, -28, -136, 56, 42, [body, dark, lit], { r: 8, side: 10 });
      s.dot(-12, -118, 8.5, c.pen).dot(10, -118, 8.5, c.pen).dot(-12, -118, 5, eye).dot(10, -118, 5, eye);
      s.stroke('M-12 -102H10', c.pen, 4);
    },
  };
}

/** A small television with its aerial up. */
function television(c, r) {
  const coat = c.coat[c.wear('wood', 'cream', 'base', 'light')];
  const screen = 'M-66 -104C-40 -109 0 -109 26 -104C31 -80 31 -46 26 -22C0 -17 -40 -17 -66 -22C-71 -46 -71 -80 -66 -104Z';
  const inner = 'M-60 -98C-38 -102 -2 -102 20 -98C24 -78 24 -48 20 -28C-2 -24 -38 -24 -60 -28C-64 -48 -64 -78 -60 -98Z';
  return {
    name: 'a small television', w: 176, h: 200,
    cast: [soft(-84, -120, 168, 112, [14, 14, 14, 14]), ['M-8 -120L-52 -194M8 -120L48 -204', 5]],
    draw(s) {
      const aerial = c.night ? c.inkLight : c.ink;
      s.stroke('M-8 -120L-52 -194', aerial, 5).stroke('M8 -120L48 -204', aerial, 5).dot(-52, -194, 6, aerial).dot(48, -204, 6, aerial).fill('M-26 -119A26 15 0 0 1 26 -119Z', aerial);
      s.box(-62, -10, 18, 10, c.pen).box(44, -10, 18, 10, c.pen);
      block(s, -84, -120, 168, 112, coat, { r: 14, side: 14 });
      s.fill(screen, c.pen).fill(inner, c.pale).fill('M-60 -98C-38 -102 -2 -102 20 -98L-63 -48C-64 -64 -63 -84 -60 -98Z', c.night ? c.yellowLight : c.white);
      s.dot(50, -92, 9.5, c.pen).dot(50, -68, 9.5, c.pen).stroke('M50 -98v6M50 -68l5 -4', c.white, 3);
      s.stroke('M41 -46h18M41 -37h18M41 -28h18', coat[1], 3.6);
    },
  };
}

/** A shoot along some points, with leaves left and right that get smaller towards the end. */
function shoot(r, points, { from = 40, to = 24, start = 3 } = {}) {
  const pts = along(points, 10);
  let [lit, dark, all, gap, side] = ['', '', '', 0, r.pick([-1, 1])];
  for (let k = start; k < pts.length; k++) {
    gap += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
    const size = from + (to - from) * (k / pts.length);
    if (gap < size * 0.74) continue;
    gap = 0; side = -side;
    const way = Math.atan2(pts[k][0] - pts[k - 1][0], pts[k - 1][1] - pts[k][1]) / DEG;
    const l = leaf(pts[k][0], pts[k][1], way + side * r.from(46, 62), size, size * 0.74, side * 4);
    lit += l.lit; dark += l.dark; all += l.all;
  }
  const [[x0, y0], [x1, y1]] = pts.slice(-2);
  const tip = leaf(x1, y1, Math.atan2(x1 - x0, y0 - y1) / DEG, to, to * 0.7);
  return { stem: curve(pts.filter((_, k) => k % 5 === 0).concat([[x1, y1]])), lit: lit + tip.lit, dark: dark + tip.dark, all: all + tip.all };
}
const drawShoot = (s, c, v, near) => s.stroke(v.stem, c.dark, 3.4).fill(v.lit, near ? c.mid : c.base).fill(v.dark, near ? c.base : c.dark);

/** A pot plant whose shoots hang down over the edge, further than anybody expected. */
function trailing(c, r, { drops }) {
  const p = pot(c, r, { suits: ['paper', 'cream', 'ink', 'wood'] });
  const vines = drops.map((drop, i) => {
    const u = drops.length < 2 ? 0 : i / (drops.length - 1) - 0.5;
    const [x, out] = [u * p.mouth * 0.7, u * 176];
    return { ...shoot(r, [[x, -p.h + 6], [x + out * 0.3, -p.h - 16], [x + out * 0.82, -p.h * 0.5], [x + out, 20], [x + out + r.from(-12, 12), 20 + drop * 0.5], [x + out + r.from(-16, 16), 20 + drop]]), near: i % 2 === 1 };
  }).sort((a, b) => a.near - b.near);
  const crown = [[-62, 40], [58, 42], [-24, 46], [26, 44], [0, 50]].map(([turn, l]) => leaf(turn * 0.25, -p.h + 6, turn, l, l * 0.72));
  return {
    name: 'a trailing plant', w: 170, h: p.h + 40,
    cast: [...p.cast, ...vines.map((v) => v.all), ...crown.map((l) => l.all)],
    draw(s) {
      p.draw(s);
      vines.forEach((v) => drawShoot(s, c, v, v.near));
      crown.forEach((l, i) => s.fill(l.lit, i > 1 ? c.mid : c.base).fill(l.dark, i > 1 ? c.base : c.dark));
    },
  };
}

// ---------- Groups that go on a shelf ----------

const TALL = { leafy, swords, globe, trophy, lamp, flowers, picture, hourglass, robot, cactus, coins, candle, jar, gramophone, bonsai };
const LOW = { mug, cassette, camera, paperBoat, controller, clock, headphones, notebook, snowGlobe, teapot, radio, duck, bottle, dolls, fruit, typewriter };
const TINY = { mug, clock, duck, paperBoat, cactus, cassette, snowGlobe, chess };

/** Takes a thing from a pool that is not in the drawing yet, so that nothing is there twice. */
const deal = (r, pool, used) => { const name = r.mix(Object.keys(pool)).find((k) => !used.has(k)); used.add(name); return pool[name]; };
/** A few books with something small on top. */
function onBooks(c, r, make) {
  const below = pile(c, r, { count: r.whole(2, 3), width: 140 });
  const above = make(c, r, { steam: false });
  return together(`${above.name} on some books`, Math.max(140, above.w), below.h + above.h, [put(below, 0, 0), put(above, r.from(-10, 10), -below.h, 0, 0.86)]);
}

/**
 * What stands on a shelf `room` wide: books, something tall, something low, and the star of the drawing if there is
 * one, in an order that goes up and down. The row of books is made to fit. `uses` names what the idea shows already.
 */
function company(c, r, room, { star = null, place = r.pick(['left', 'middle', 'right']), high = 230, uses = [] } = {}) {
  const used = new Set(uses);
  const fit = (t) => (t.h > high ? smaller(t, high / t.h) : t);
  const tall = fit(deal(r, TALL, used)(c, r));
  const low = fit(r.yes(0.35) ? onBooks(c, r, deal(r, TINY, used)) : deal(r, LOW, used)(c, r));
  let row = star ? [star, tall, low] : [tall, low, fit(deal(r, TALL, used)(c, r))];
  const gaps = 14 * 3;
  let left = room - gaps - row.reduce((sum, t) => sum + t.w, 0);
  if (left > 330) { const extra = deal(r, TINY, used)(c, r); row.push(extra); left -= extra.w + 14; }
  if (left < 120) { row = row.filter((t) => t !== low); left += low.w + 14; }
  const shelfful = books(c, r, { width: Math.min(300, Math.max(130, left)), lean: left > 150 });
  const [others, ends] = [row.filter((t) => t !== star), r.yes()];
  const order = !star ? (ends ? [shelfful, ...others] : [others[0], others[1], shelfful, ...others.slice(2)])
    : place === 'left' ? [star, shelfful, ...others.reverse()]
      : place === 'right' ? (ends ? [shelfful, ...others, star] : [...others, shelfful, star])
        : [shelfful, star, ...others.reverse()];
  return order;
}

// ---------- Scene: a shelf ----------

/** The plank, what holds it up, and their shadow. */
function plank(s, c, r, { x0, x1, y, thick = 34, holders = [0.13, 0.87], paint = r.pick(['wood', 'wood', 'wood', 'white', 'ink']) }) {
  const wide = x1 - x0;
  const [body, dark, lit] = paint === 'white' ? [c.cream, c.shade, c.white] : c.coat[paint];
  const legs = holders.map((u) => x0 + wide * u - 13);
  const leg = (x) => poly([[x, y + thick], [x + 26, y + thick], [x + 26, y + thick + 54], [x + 13, y + thick + 67], [x, y + thick + 54]]);
  const grain = [[0.06, 0.32], [0.35, 0.42], [0.5, 0.76], [0.84, 0.95]].map(([a, b], i) => { const [p, q, h] = [x0 + wide * a, x0 + wide * b, y + thick * 0.5]; return `M${n(p)} ${n(h)}Q${n(p + (q - p) * 0.3)} ${n(h + (i % 2 ? 4 : -5))} ${n((p + q) / 2)} ${n(h + 1)}T${n(q)} ${n(h)}`; }).join('');
  return {
    legs,
    cast() { s.group(at(26, 22), () => s.box(x0 + 14, y, wide, thick + 2, c.cast).raw(legs.map((x) => `<path d="${leg(x)}"/>`).join('')), { fill: c.cast }); },
    draw() {
      for (const x of legs) s.fill(leg(x), c.woodDark).box(x, y + thick, 8, 54, c.wood);
      s.box(x0, y, wide, thick, body).box(x0, y, wide, 8, lit).box(x0, y + thick - 8, wide, 8, dark);
      s.fill([[x1, y], [x1 + 13, y + 5], [x1 + 13, y + thick - 5], [x1, y + thick]], dark);
      if (paint === 'wood') s.stroke(grain, dark, 2.4);
    },
  };
}

/** The flat shadow of something that stands on the floor. */
const onFloor = (s, colour, x, y, w) => s.fill([[x - w / 2, y - 3], [x + w / 2, y - 3], [x + w / 2 + 22, y + 11], [x - w / 2 + 22, y + 11]], colour);

/** Points on the curve of something that hangs between two points: a line, a cloth. */
const sag = ([x0, y0], [x1, y1], deep, steps = 12) => Array.from({ length: steps + 1 }, (_, i) => {
  const u = i / steps;
  return [x0 + (x1 - x0) * u, y0 + (y1 - y0) * u + deep * 4 * u * (1 - u)];
});

/** A striped hammock between two hooks, with somebody asleep in it. */
function hammock(c, r, [x0, y0], [x1, y1]) {
  const [a, b] = [[x0 + 62, y0 + 40], [x1 - 62, y1 + 40]];
  const [top, low] = [sag(a, b, 62, 24), sag(a, b, 142, 24)];
  const [cloth, clothDark] = r.pick([c.coat.light, c.coat.pale, [c.white, c.shade]]);
  const stripe = r.pick([c.base, c.dark]);
  const bands = [3, 7, 11, 15, 19].map((i) => poly([top[i], top[i + 1], top[i + 2], low[i + 2], low[i + 1], low[i]])).join('');
  const shape = joined(top.filter((_, i) => i % 4 === 0), low.filter((_, i) => i % 4 === 0).reverse());
  const cords = `${line([[x0, y0], a])}${line([[x1, y1], b])}`;
  const cat = catAsleep(c, r, { tail: 'none' });
  const mid = [(x0 + x1) / 2, top[12][1]];
  const tail = curve([[mid[0] + 74, mid[1] - 6], [mid[0] + 96, mid[1] + 14], [mid[0] + 94, mid[1] + 58], [mid[0] + 104, mid[1] + 92], [mid[0] + 122, mid[1] + 86]]);
  return {
    name: 'a hammock', w: x1 - x0, h: 0,
    cast: [shape, [cords, 5]],
    draw(s) {
      s.stroke(cords, c.woodDark, 5).dot(x0, y0, 7, c.yellowDark).dot(x1, y1, 7, c.yellowDark);
      s.group(at(mid[0], mid[1] + 3, 0, 1.06), () => cat.draw(s));
      s.fill(shape, cloth).fill(bands, stripe);
      const inner = low.map(([x, y], i) => [x, y - 17 * Math.sin((Math.PI * Math.max(0, i - 8)) / 16)]);
      s.fill(joined(low.slice(8).filter((_, i) => i % 2 === 0), inner.slice(8).filter((_, i) => i % 2 === 0).reverse()), clothDark);
      s.stroke(low.slice(2, -2).filter((_, i) => i % 2 === 0).map(([x, y]) => `M${n(x)} ${n(y)}v13`).join(''), cloth, 3.6);
      s.stroke(tail, c.fur.coat[0], 14).stroke(curve([[mid[0] + 95, mid[1] + 66], [mid[0] + 104, mid[1] + 92], [mid[0] + 122, mid[1] + 86]]), c.fur.bib ?? c.fur.coat[2], 14);
    },
  };
}

/** A curly telephone cord along some points. */
function curly(points, q = 9, step = 7.5) {
  const pts = along(points, 40);
  const out = [];
  let far = 0;
  for (let i = 1; i < pts.length; i++) {
    const [dx, dy] = [pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]];
    far += Math.hypot(dx, dy);
    const turn = (far / step) * 2;
    const len = Math.hypot(dx, dy) || 1;
    if (out.length && far - out[out.length - 1][2] < step * 0.42) continue;
    out.push([pts[i][0] + Math.cos(turn) * q * (-dy / len) + Math.sin(turn) * q * 0.7 * (dx / len), pts[i][1] + Math.cos(turn) * q * (dx / len) + Math.sin(turn) * q * 0.7 * (dy / len), far]);
  }
  return curve(out);
}

/** A thing made of a few marks only: it has no width of its own and is put at (0, 0). */
const marks = (draw, cast = []) => put({ name: '', w: 0, h: 0, cast, draw }, 0, 0);

/** A brass hook under a plank; what hangs on it hangs from (0, 0). */
const hook = (s, c) => s.stroke('M0 -18V-6M8 -12A8 8 0 0 1 -7 -4', c.yellowDark, 4.5);

/** A cup hanging from a hook by its handle: its bottom is on the left, and on the right one can see into it. */
function hangingCup(c, r) {
  const name = c.wear('paper', 'base', 'light', 'cream', 'mid');
  const [body, dark, lit] = c.coat[name];
  const [mark, markDark] = c.coat[{ paper: 'light', base: 'pale', light: 'base', cream: 'base', mid: 'pale' }[name]];
  const [w, h, y] = [r.whole(54, 62), r.whole(58, 68), 25];
  const [x0, x1, mid, low] = [-w / 2 - 5, w / 2 - 5, y + h / 2, h * 0.32]; // the side away from the light is below
  // the wall of the cup between two heights; the bottom is rounded, the mouth is an ellipse
  const wall = (a, b) => { const bow = (v) => 11 * Math.sqrt(Math.max(0, 1 - ((v - mid) / (h / 2)) ** 2)); return joined([[x1, a], [x0 + 14 - bow(a), a]], Array.from({ length: 7 }, (_, i) => { const v = a + ((b - a) * i) / 6; return [x0 + 12 - bow(v) * 1.1, v]; }), [[x0 + 14 - bow(b), b], [x1, b]]); };
  const ear = `M-18 ${y + 5}V14C-18 -6 14 -6 14 14V${y + 5}`;
  const style = r.pick(['band', 'lines', 'dots', 'plain']);
  const stripe = (s, x, wide) => s.box(x, y, wide, h - low, mark).box(x, y + h - low, wide, low, markDark);
  return {
    name: 'a cup', w, h: 0,
    cast: [wall(y, y + h), oval(x1, mid, 10, h / 2), [ear, 10]],
    draw(s) {
      hook(s, c);
      s.stroke(ear, body, 10).fill(wall(y, y + h), body).fill(wall(y + h - low, y + h), dark);
      if (style === 'band') stripe(s, -10, 14);
      if (style === 'lines') { stripe(s, -14, 5); stripe(s, -3, 5); }
      if (style === 'dots') [[-18, 0.26], [0, 0.26], [-9, 0.5], [9, 0.5]].forEach(([dx, v]) => s.dot(dx, y + h * v, 4.5, mark));
      s.fill(oval(x1, mid, 10, h / 2), lit).fill(oval(x1 + 1.5, mid, 6.5, h / 2 - 5), name === 'base' || name === 'mid' ? c.darker : name === 'light' ? c.base : c.shade);
    },
  };
}

/** A bat asleep, upside down, wrapped in its wings. */
function bat(c) {
  const [body, dark, lit] = c.coat.ink;
  const wing = 'M-3 6C-20 8 -31 30 -29 54C-28 70 -20 82 -12 88Q-10 80 -4 84Q-2 78 0 80V10Z';
  const other = facing(-1, wing.replace(/V10Z/, 'L0 10Z'));
  const head = 'M-17 92C-17 80 17 80 17 92C17 98 16 101 15 103L19 122L7 112Q0 115 -7 112L-19 122L-15 103C-16 101 -17 98 -17 92Z';
  return {
    name: 'a sleeping bat', w: 58, h: 0,
    cast: [wing, other, head],
    draw(s) {
      hook(s, c);
      s.stroke('M-6 -3V10M6 -3V10', body, 5);
      s.fill(head, body).fill('M17 92C17 98 16 101 15 103L19 122L7 112Q4 113 0 113C8 108 9 96 8 85C14 86 17 89 17 92Z', dark);
      s.stroke('M-11 98q4 -5 8 0M3 98q4 -5 8 0', c.white, 2.6);
      s.fill(wing, body).fill(other, dark).stroke('M-22 28C-26 44 -24 62 -19 74', lit, 4).stroke('M-4 20C-12 40 -12 60 -9 76M5 22C13 40 14 60 11 76', c.night ? c.inkLight : lit, 2.6);
    },
  };
}

/** A photograph with a white border, held by a peg. */
function photo(c, r, subject) {
  const [w, h] = [92, 110];
  const ground = r.pick(c.fur.stripes ? [c.pale, c.base] : [c.light, c.pale, c.mid, c.base]);
  const [body, dark, lit] = c.fur.coat;
  const shoulders = (s) => s.fill('M12 76C13 62 22 55 38 55C54 55 62 62 64 76Z', dark);
  const who = {
    front: (s) => { shoulders(s); s.group(at(38, 45, 0, 0.88), () => catHead(s, c, c.fur)); },
    aside: (s) => { shoulders(s); s.group(at(35, 45, 0, 0.92), () => catHeadAside(s, c, 1)); },
    asleep: (s) => s.group(at(39, 73, 0, 0.42), () => catAsleep(c, r).draw(s)),
    // too late: only the tail is still in the picture
    gone: (s) => s.fill('M0 60H76V76H0Z', c.cream).fill('M76 30C64 34 60 48 62 67H76Z', body).stroke('M66 44C50 50 40 34 46 20', body, 7).stroke('M43.500 28Q43 24 46 20', c.fur.bib ?? lit, 7),
  };
  return {
    name: 'a photograph', w, h,
    cast: [poly([[-w / 2, 8], [w / 2, 8], [w / 2, 8 + h], [-w / 2, 8 + h]])],
    draw(s) {
      s.box(-w / 2, 8, w, h, c.white).box(w / 2 - 5, 8, 5, h, c.cream);
      s.group(at(-38, 16), () => { if (who[subject]) { s.box(0, 0, 76, 76, ground); who[subject](s); } else views[subject](s, c, 76, 76); });
      s.box(-4, -6, 8, 24, c.wood).box(1, -6, 3, 24, c.woodDark);
    },
  };
}

/**
 * A small idea for the shelf. Each gives the star on the shelf (if there is one), where it goes, what is going on
 * below, and how to say it. `hang` is on the wall and has a shadow there, `floor` stands on the ground.
 */
const shelfIdeas = {
  /** A plant that has grown much further than the shelf. */
  vines(c, r) {
    const side = r.pick([-1, 1]);
    const drops = r.mix([r.whole(190, 250), r.whole(60, 90), r.whole(130, 170), r.whole(90, 120)]);
    return {
      star: trailing(c, r, { drops }), place: side < 0 ? 'left' : 'right', y: 236, say: 'one shoot has made it all the way to the other end',
      hang(star, { x0, x1, y, legs }) {
        const far = side < 0 ? legs[1] + 13 : legs[0] + 13;
        const [a, b] = [star.x - side * 60, far];
        const at_ = (u, dy) => [a + (b - a) * u, y + dy];
        const long = shoot(r, [[star.x - side * 20, y - 58], at_(0, 6), at_(0.16, 62), at_(0.36, 88), at_(0.54, 56), at_(0.74, 78), at_(0.93, 66), [far - side * 26, y + 74], [far - side * 34, y + 130], [far - side * 22, y + 196]], { from: 36, to: 26, start: 8 });
        const bud = c.coat[c.spark('pale')];
        const [ex, ey] = [far - side * 22, y + 196];
        return [marks((s) => { drawShoot(s, c, long, true); s.fill([0, 72, 144, 216, 288].map((q) => leaf(ex, ey + 12, q, 19, 13).all).join(''), bud[0]).dot(ex, ey + 12, 5, bud[1]); }, [long.all])];
      },
    };
  },

  /** A cat that has hung itself a hammock. */
  hammock(c, r) {
    return { y: 264, say: 'below it a cat sleeps in a hammock', hang: (_, { y, legs }) => [put(hammock(c, r, [legs[0] + 13, y + 74], [legs[1] + 13, y + 74]), 0, 0)] };
  },

  /** Somebody is on the line. */
  phone(c, r) {
    const side = r.pick([-1, 1]);
    return {
      star: telephone(c, r, { off: true }), place: side < 0 ? 'left' : 'middle', y: 214, say: 'the receiver hangs down on its cord and the cat below is listening',
      hang(star, { y }) {
        const { x } = star;
        const [rx, ry] = [x + 92, y + 204];
        const cord = curly([[x + 62, y - 14], [x + 88, y - 4], [x + 90, y + 40], [rx - 6, y + 82], [rx + 2, ry - 66]]);
        const coat = star.thing.coat;
        return [marks((s) => s.stroke(cord, c.inkLight, 3.6), [[cord, 3.6]]),
          put({ name: '', w: 0, h: 0, cast: [receiverShape], draw: (s) => receiver(s, c, coat) }, rx + 78, ry, -86, 0.95),
          marks((s) => s.stroke(`M${rx + 30} ${ry + 36}q9 12 4 27M${rx + 43} ${ry + 26}q17 22 8 48`, c.yellowDark, 5))];
      },
      floor: ({ x }) => [put(catWatching(c, r, { looks: -1, nod: 4 }), Math.min(x + 222, 752), 606)],
    };
  },

  /** Gravity, once more, works. */
  push(c, r) {
    const fallen = mug(c, r, { steam: false });
    const lost = r.pick(['duck', 'clock', 'cassette']);
    return {
      uses: ['mug', lost],
      star: catSitting(c, r, { reach: 1, look: 1, tail: 'left' }), place: 'right', y: 232, x0: 56, x1: 682, say: `${c.fur.name === 'black' ? 'a black cat' : `a ${c.fur.name} cat`} has just pushed a mug over the edge`,
      hang({ x }, { y }) {
        const [mx, my] = [x + 158, y + 104];
        const drop = (dx, dy, q) => `M${n(mx + dx)} ${n(my + dy - q * 1.8)}C${n(mx + dx + q * 0.4)} ${n(my + dy - q * 0.8)} ${n(mx + dx + q)} ${n(my + dy - q * 0.3)} ${n(mx + dx + q)} ${n(my + dy + q * 0.3)}A${q} ${q} 0 1 1 ${n(mx + dx - q)} ${n(my + dy + q * 0.3)}C${n(mx + dx - q)} ${n(my + dy - q * 0.3)} ${n(mx + dx - q * 0.4)} ${n(my + dy - q * 0.8)} ${n(mx + dx)} ${n(my + dy - q * 1.8)}Z`;
        const coffee = drop(-34, -62, 9) + drop(2, -84, 6) + drop(-60, -38, 6);
        return [put(fallen, mx, my, 34), marks((s) => s.fill(coffee, c.woodDark).stroke(`M${mx - 34} ${my - 128}v26M${mx + 2} ${my - 142}v30M${mx + 34} ${my - 118}v26`, c.steam, 5))];
      },
      floor: ({ x }) => {
        const man = chess(c, r, { piece: r.pick(['pawn', 'queen', 'bishop']), suit: 'ink' });
        return [put(pile(c, r, { count: 2, width: 132 }), x - 66, 606), put(THINGS[lost](c, r), x + 74, 606), { ...put(man, x + 146, 578, 90, 0.92), lies: man.h }];
      },
    };
  },

  /** The family album: mostly one member of the family. */
  photos(c, r) {
    const place = r.pick(['left', 'middle', 'right']);
    return {
      star: catAsleep(c, r, { tail: 'round' }), place, y: 256, say: 'on a line below it hang photographs, nearly all of them of the cat',
      hang(_, { y, legs }) {
        const [a, b] = [[legs[0] + 13, y + 82], [legs[1] + 13, y + 82]];
        const cord = sag(a, b, 46, 16);
        const shots = r.mix(['front', 'aside', 'asleep', 'gone']).concat(r.pick(['hills', 'boat', 'peak']));
        const row = r.mix(shots).slice(0, 4).map((subject, i) => { const [x, py] = cord[2 + i * 4]; return put(photo(c, r, subject), x, py, r.from(-5, 5)); });
        return [marks((s) => s.stroke(curve(cord.filter((_, i) => i % 4 === 0)), c.inkLight, 3.4).dot(...a, 6, c.yellowDark).dot(...b, 6, c.yellowDark), [[curve(cord.filter((_, i) => i % 4 === 0)), 3.4]]), ...row];
      },
    };
  },

  /** Six hooks for the cups, but not everybody read the sign. */
  cups(c, r) {
    const guest = r.whole(1, 4);
    return {
      y: 308, uses: ['mug'], say: 'below it hang five cups on hooks and, in between, a sleeping bat',
      hang: (_, { y, legs }) => Array.from({ length: 6 }, (__, i) => put(i === guest ? bat(c) : hangingCup(c, r), legs[0] + 13 + ((legs[1] - legs[0]) * (i + 0.5)) / 6, y + 52, i === guest ? 0 : r.from(-6, 6), 1.06)),
    };
  },

  /** The tape has come out of the cassette, and a cat has found it. */
  tape(c, r) {
    const side = r.pick([-1, 1]);
    return {
      star: cassette(c, r), uses: ['cassette'], place: 'middle', y: 226, paint: 'wood', say: 'the tape has come out of the cassette and the cat below has got hold of it',
      hang({ x }, { y }) {
        const catX = x + side * 140;
        const loops = Array.from({ length: 42 }, (_, i) => { const u = i / 45; const turn = u * Math.PI * 7; const q = 34 * Math.sin(Math.PI * u) ** 0.5; return [x + side * 118 * u ** 1.6 + Math.cos(turn) * q * 1.2 - 12, y + 24 + 296 * u + Math.sin(turn) * q]; });
        const heap = Array.from({ length: 20 }, (_, i) => { const turn = -Math.PI / 2 + (i / 19) * Math.PI * 4.4 * side; return [catX - side * 22 + Math.cos(turn) * (56 - i * 1.6) + (i % 7) * 2, y + 364 + Math.sin(turn) * (15 - i * 0.3)]; });
        const ribbon = curve([[x - 14, y - 6], [x - 13, y + 8], ...loops, ...heap]);
        return [marks((s) => s.stroke(ribbon, c.night ? c.inkLight : c.ink, 4.5), [[ribbon, 4.5]])];
      },
      floor: ({ x }) => [put(catWatching(c, r, { looks: -side, nod: -12 }), x + side * 214, 606)],
    };
  },

  /** The plant on the floor gets its water from upstairs. */
  water(c, r) {
    const can = wateringCan(c, r, { looks: 1 });
    return {
      star: together('a watering can', 150, 104, [put(can, 18, -14, 17)]), place: 'right', y: 224, x0: 62, x1: 690, say: 'the watering can has tipped over and waters the plant on the floor',
      hang({ x }, { y }) {
        const [sx, sy] = [x + 118, y - 50];
        const rain = [0, 1, 2].map((k) => Array.from({ length: 6 }, (_, i) => { const u = (i + 0.3 * k) / 5; return `M${n(sx + k * 11 - 6 + u * 20)} ${n(sy + 8 + k * 7 + u * u * 232 + u * 30)}v${n(9 + u * 9)}`; }).join('')).join('');
        return [marks((s) => s.stroke(rain, c.night ? c.pale : mix(c.light, c.pale, 0.45), 5.5))];
      },
      floor: ({ x }) => [put(r.pick([leafy, coins, swords])(c, r, { wide: 96 }), Math.min(x + 122, 772), 606, 0, 1.1), put(pile(c, r, { count: 3, width: 150 }), x - 60, 606)],
    };
  },

  /** All the books are on the floor, for a reason. */
  fish(c, r) {
    return {
      star: fishbowl(c, r, { looks: -1 }), place: 'left', y: 246, x0: 470, x1: 806, few: true, say: 'a cat has built stairs out of the other books to get to the goldfish',
      floor: () => [put(pile(c, r, { count: 2, width: 132 }), 124, 606), put(pile(c, r, { count: 5, width: 140 }), 244, 606),
        ...((tower) => [put(tower, 378, 606), put(catWatching(c, r, { looks: 1, nod: -10 }), 384, 606 - tower.h)])(pile(c, r, { count: 8, width: 156 })),
        put(deal(r, { fern, leafy, coins, swords }, new Set())(c, r), 706, 606)],
    };
  },

  /** A swing for somebody small. */
  swing(c, r) {
    const who = r.pick(['cat', 'cat', 'robot', 'duck']);
    const rider = who === 'cat' ? catSitting(c, r, { tail: 'right' }) : THINGS[who](c, r);
    return {
      y: 226, uses: [who], say: `below it ${rider.name} sits on a swing`, behind: true,
      hang(_, { y, legs }) {
        const [cx, tilt, long] = [(legs[0] + legs[1]) / 2 + 13, r.pick([-1, 1]) * r.from(6, 10), 296];
        const half = Math.max(64, rider.w / 2 + 10);
        const cords = `M${-half} -24V${long}M${half} -24V${long}`;
        return [{ ...put(together('', 0, 0, [
          put({ cast: [[cords, 5]], draw: (s) => s.stroke(cords, c.woodDark, 5) }, 0, 0),
          put(rider, 0, long),
          put({ cast: [soft(-half - 14, long, half * 2 + 28, 14)], draw: (s) => block(s, -half - 14, long, half * 2 + 28, 14, c.coat.wood) }, 0, 0)]), cx, y + 34, tilt) }];
      },
    };
  },
};

function shelf(s, c, r, wish) {
  const idea = shelfIdeas[wish ?? r.pick(Object.keys(shelfIdeas))](c, r);
  const { x0 = 102, x1 = 790, y } = idea;
  const board = { x0, x1, y, ...plank(s, c, r, { x0, x1, y, paint: idea.paint }) };
  const all = idea.few ? [idea.star, books(c, r, { width: 122, lean: true })] : company(c, r, x1 - x0 - 56, { ...idea, high: y - 16 });
  const row = spread(all, x0 + 28, x1 - 28, y);
  const star = row.find((p) => p.thing === idea.star);
  const [hung, stood] = [idea.hang?.(star, board) ?? [], idea.floor?.(star, board) ?? []];
  lights(s, row);
  shadows(s, row, c.cast); shadows(s, hung, c.cast); board.cast();
  if (idea.behind) drawAll(s, hung);
  board.draw(); drawAll(s, row);
  for (const p of stood) if (p.y === 606) onFloor(s, c.cast, p.x, p.y, p.thing.w * 0.8); else if (p.lies) onFloor(s, c.cast, p.x + p.lies / 2, 606, p.lies);
  if (!idea.behind) drawAll(s, hung);
  drawAll(s, stood);
  const named = idea.star?.name.includes('cat') ? row.filter((p) => p.thing !== idea.star) : row;
  return `A shelf with ${list(named.map((p) => p.thing.name))}; ${idea.say}.`;
}

/** Two shelves, and a cat on its way from one to the other. */
function leap(s, c, r) {
  const [from, to] = [{ x0: 58, x1: 350, y: 462 }, { x0: 556, x1: 834, y: 262 }];
  const paint = r.pick(['wood', 'wood', 'white']);
  const boards = [from, to].map((b) => plank(s, c, r, { ...b, paint, holders: [0.2, 0.8] }));
  const used = new Set();
  const tall = deal(r, { leafy, swords, globe, flowers, hourglass, trophy, lamp }, used)(c, r);
  const [low, small] = [deal(r, { clock, teapot, snowGlobe, camera, radio }, used)(c, r, { steam: false, aerial: false }), deal(r, TINY, used)(c, r)];
  const row = [
    ...spread([books(c, r, { width: 138, lean: false }), smaller(low, Math.min(1, 118 / low.w))], from.x0 + 14, from.x1 - 14, from.y),
    ...spread([smaller(small, Math.min(1, 92 / small.w)), smaller(tall, Math.min(1, 160 / tall.w, 226 / tall.h))], to.x0 + 14, to.x1 - 8, to.y),
  ];
  const cat = put(catLeaping(c, r, { looks: 1 }), 448, 322, -25, 1.16);
  lights(s, row);
  shadows(s, row, c.cast); boards.forEach((b) => b.cast()); shadows(s, [cat], c.cast, 30, 34);
  boards.forEach((b) => b.draw()); drawAll(s, row);
  drawAll(s, [cat]);
  return `Two shelves with ${list(row.map((p) => p.thing.name))}; ${c.fur.name === 'black' ? 'a black' : `a ${c.fur.name}`} cat is in mid-air between them, and so far everything is still standing.`;
}

// ---------- Scene: a window ----------

/**
 * The world outside, w by h with the corner at (0, 0). What sticks out a little is hidden by the frame. `side` -1 is the
 * view mirrored; `edge` tells how far in the side of the opening is at a height, for windows with a round top.
 */
const outside = {
  /** Open sea with a sailing boat and a lighthouse. */
  sea(s, c, r, w, h, sky, side, edge) {
    const [y, x] = [h * 0.56, (u) => (side > 0 ? w * u : w * (1 - u))];
    const dash = (u, py, l) => `M${n(x(u) - (side > 0 ? 0 : w * l))} ${n(py)}h${n(w * l)}`;
    sun(s, c, x(0.28), h * 0.27, 34, sky, [w, h]);
    if (!c.night) s.stroke(`M${n(x(side > 0 ? 0.56 : 0.64))} ${n(h * 0.2)}q8 -9 15 0q8 -9 15 0M${n(x(side > 0 ? 0.63 : 0.7))} ${n(h * 0.29)}q6 -7 11 0q6 -7 11 0`, c.base, 3.4);
    s.box(0, y, w, h - y, c.night ? c.dark : c.mid).box(0, h * 0.78, w, h * 0.22, c.night ? c.darker : c.base);
    s.stroke(dash(0.19, y + 14, 0.17) + dash(0.23, y + 28, 0.1) + dash(0.21, y + 42, 0.13), c.yellow, 5);
    s.stroke(dash(0.54, h * 0.72, 0.1) + dash(0.06, h * 0.74, 0.08) + dash(0.72, h * 0.86, 0.16) + dash(0.3, h * 0.9, 0.12), c.night ? c.mid : c.light, 4);
    s.group(at(x(0.635), h * 0.61, 0, 1.12), () => s.fill('M0 -62V-8H-28C-20 -26 -8 -46 0 -62Z', c.white).fill('M6 -56C18 -40 24 -24 24 -8H6Z', c.shade).stroke('M3 -64V-4', c.wood, 2.6).fill('M-34 -4H34L22 12H-24Z', c.wood).fill('M12 -4H34L22 12H8Z', c.woodDark));
    if (c.night) { // the lighthouse shines both ways, each time as far as the frame, and passes above the moon
      const [lx, ly] = [x(0.86), h * 0.58 - 102];
      const low = (ly - h * 0.27 + 41) / (w * 0.58 - 24);
      const ray = (way, up) => { let u = 0; const p = () => [lx + way * u, ly - way * -side * up * u]; for (; p()[1] > 0 && Math.min(p()[0], w - p()[0]) > edge(p()[1]); u += 3); return p(); };
      for (const way of [-side, side]) s.fill([[lx, ly], ...[0, 0.03, 0.06, 0.09, 0.12, 0.15].map((more) => ray(way, low + more))], c.glow);
    }
    s.group(at(x(0.86), h * 0.58), () => {
      s.fill(facing(side, 'M-52 22C-44 0 -22 -8 0 -8C24 -8 46 -2 56 6L56 22Z'), c.night ? c.darker : c.dark);
      s.fill('M-15 -6L-10 -88H10L15 -6Z', c.white).fill('M4 -6V-88H10L15 -6Z', c.shade).fill('M-13.300 -34L-12 -56H12L13.300 -34Z', c.night ? c.light : c.base);
      s.box(-14, -94, 28, 6, c.ink).box(-8, -110, 16, 16, c.yellow).fill('M-12 -110L0 -122L12 -110Z', c.ink);
    });
  },
  /** Very deep water, and somebody big in it. */
  deep(s, c, r, w, h, sky, side) {
    const m = (d) => facing(side, d);
    const [water, low, weed] = c.night ? [c.darker, mix(c.darker, '#000000', 0.35), c.dark] : [c.light, c.mid, c.base];
    s.box(0, 0, w, h, water).fill([[w * 0.1, 0], [w * 0.24, 0], [w * 0.12, h * 0.8], [0, h * 0.8], [0, h * 0.5]], mix(water, c.pale, c.night ? 0.09 : 0.3)).fill([[w * 0.42, 0], [w * 0.62, 0], [w * 0.58, h * 0.8], [w * 0.34, h * 0.8]], mix(water, c.pale, c.night ? 0.09 : 0.3));
    s.fill(joined([[0, h * 0.8], [w * 0.3, h * 0.74], [w * 0.64, h * 0.82], [w, h * 0.72]], [[w, h], [0, h]]), low);
    for (const [u, turn, l] of [[0.05, 8, 96], [0.1, -8, 70], [0.15, 14, 52], [0.88, -10, 88], [0.94, 6, 116]]) s.fill(leaf(w * u, h, turn, l, 20, turn > 0 ? -12 : 12).all, weed);
    s.group(at(w / 2, h * 0.27, -5 * side, 1.02), () => {
      const [body, shade, lit, belly] = c.night ? [c.base, c.dark, c.mid, c.pale] : [c.base, c.dark, c.mid, c.white];
      s.fill(m('M140 12C142 -38 92 -66 22 -62C-40 -58 -80 -30 -108 -16C-120 -10 -126 -24 -122 -44C-119 -60 -134 -64 -144 -50C-150 -62 -168 -58 -166 -42C-161 -14 -146 12 -116 24C-68 46 0 60 60 56C112 52 139 42 140 12Z'), body);
      s.fill(m('M140 14C100 30 40 36 -14 30C-54 25 -92 18 -122 20L-116 24C-68 46 0 60 60 56C112 52 139 44 140 14Z'), shade);
      s.fill(m('M139 18C108 32 66 38 24 36C36 48 48 56 62 56C112 52 138 42 139 18Z'), belly).stroke(m('M52 40C58 46 64 50 72 53M74 37C80 43 88 47 96 49M96 32C102 37 110 40 118 41'), shade, 2.6);
      s.stroke(m('M108 -36C84 -52 50 -55 18 -54'), lit, 5).fill(m('M24 30C14 52 -6 68 -32 70C-28 50 -14 34 0 26Z'), body);
      s.dot(98 * side, 2, 4.6, c.night ? c.white : c.pen).stroke(m('M140 12C128 18 118 18 108 14'), shade, 3);
    });
    s.fill([[0.9, 0.2, 7], [0.93, 0.12, 5], [0.89, 0.05, 6], [0.3, 0.62, 5], [0.33, 0.55, 3.6]].map(([u, v, q]) => oval(w * (side > 0 ? u : 1 - u), h * v, q)).join(''), c.pale);
  },
  /** Snow, and a snowman who has come closer. */
  snow(s, c, r, w, h, sky, side, edge) {
    const x = (u) => (side > 0 ? w * u : w * (1 - u));
    sun(s, c, x(0.29), h * 0.21, 28, sky, [w, h]);
    const [snow1, snow2] = c.night ? [mix(c.shade, c.darker, 0.35), c.cream] : [c.white, c.paper];
    s.fill(joined([[0, h * 0.62], [w * 0.3, h * 0.52], [w * 0.62, h * 0.62], [w, h * 0.5]], [[w, h], [0, h]]), snow1);
    for (const [u, v, k] of [[0.1, 0.62, 1.1], [0.22, 0.6, 0.8], [0.44, 0.66, 0.9]]) s.group(at(x(u), h * v, 0, k), () => s.box(-3, -8, 6, 14, c.woodDark).fill([[0, -72], [20, -6], [-20, -6]], c.base).fill([[0, -72], [20, -6], [4, -6]], c.dark).fill([[0, -72], [7, -48], [-7, -48]], c.white));
    s.fill(joined([[0, h * 0.8], [w * 0.4, h * 0.74], [w, h * 0.82]], [[w, h], [0, h]]), snow2);
    const [cx, cy] = [x(0.72), h * 0.62];
    s.stroke([[cx - 50, h * 0.86], [cx - 96, h * 0.7], [cx - 106, h * 0.6]], c.woodDark, 5).stroke([[cx - 96, h * 0.7], [cx - 114, h * 0.68]], c.woodDark, 5);
    s.fill(`M${n(cx - 62)} ${n(h)}C${n(cx - 84)} ${n(h - 50)} ${n(cx - 52)} ${n(h - 98)} ${n(cx)} ${n(h - 98)}C${n(cx + 52)} ${n(h - 98)} ${n(cx + 84)} ${n(h - 50)} ${n(cx + 62)} ${n(h)}Z`, c.white).fill(`M${n(cx + 24)} ${n(h - 92)}C${n(cx + 62)} ${n(h - 80)} ${n(cx + 78)} ${n(h - 40)} ${n(cx + 62)} ${n(h)}H${n(cx + 22)}C${n(cx + 44)} ${n(h - 30)} ${n(cx + 46)} ${n(h - 66)} ${n(cx + 24)} ${n(h - 92)}Z`, c.shade);
    s.dot(cx, cy, 44, c.white).fill(crescent(cx, cy, 44, 18), c.shade);
    s.dot(cx - 13, cy - 8, 4.6, c.pen).dot(cx + 13, cy - 8, 4.6, c.pen).stroke(`M${n(cx - 13)} ${n(cy + 16)}q12 10 25 1`, c.pen, 3.2).fill([[cx - 3, cy - 2], [cx - 3, cy + 8], [cx - 34, cy + 7]], c.amber);
    s.box(cx - 42, cy + 34, 84, 18, c.yellow, 9).fill(soft(cx + 14, cy + 34, 28, 18, [0, 9, 9, 0]), c.yellowDark).fill([[cx + 8, cy + 46], [cx + 28, cy + 46], [cx + 32, cy + 86], [cx + 12, cy + 86]], c.yellowDark);
    s.box(cx - 40, cy - 44, 80, 9, c.ink, 3).box(cx - 26, cy - 86, 52, 44, c.ink).box(cx + 10, cy - 86, 16, 44, c.inkDark).box(cx - 26, cy - 56, 52, 9, c.base);
    s.fill(Array.from({ length: 30 }, (_, i) => [12 + ((i * 73) % (w - 24)), 14 + ((i * 131) % (h * 0.72)), i % 3 ? 3 : 4.2]).filter(([a, b]) => Math.min(a, w - a) > edge(b) + 12 && Math.hypot(a - x(0.29), b - h * 0.21) > 40).map((q) => oval(...q)).join(''), c.white);
  },
  /** Hills with a small house. */
  hills(s, c, r, w, h, sky) {
    sun(s, c, w * r.pick([0.27, 0.72]), h * 0.24, 34, sky, [w, h]);
    cloud(s, c, w * 0.5, h * 0.2, 0.8);
    const tones = c.night ? [c.dark, c.darker, mix(c.darker, '#000000', 0.25)] : [c.light, c.mid, c.base];
    const hill = (pts, tone) => s.fill(joined(pts.map(([x, y]) => [w * x, h * y]), [[w, h], [0, h]]), tone);
    hill([[0, 0.56], [0.24, 0.44], [0.52, 0.56], [0.78, 0.42], [1, 0.5]], tones[0]);
    hill([[0, 0.66], [0.3, 0.62], [0.6, 0.7], [1, 0.56]], tones[1]);
    s.group(at(w * 0.77, h * 0.6, 0, 0.9), () => s.box(-24, -28, 48, 30, c.white).box(8, -28, 16, 30, c.shade).fill([[-30, -26], [-16, -48], [16, -48], [30, -26]], c.ink).box(8, -58, 8, 16, c.ink).box(-15, -20, 12, 12, c.yellow));
    hill([[0, 0.8], [0.36, 0.72], [0.7, 0.84], [1, 0.76]], tones[2]);
    for (const [x, y, k] of [[0.12, 0.66, 1], [0.2, 0.68, 0.8], [0.6, 0.74, 0.85]]) s.group(at(w * x, h * y, 0, k), () => s.box(-2.5, -8, 5, 14, c.woodDark).fill([[0, -62], [17, -6], [-17, -6]], c.base).fill([[0, -62], [17, -6], [3, -6]], c.night ? c.darker : c.dark));
  },
  /** Houses across the street; in one of the windows sits another cat. */
  city(s, c, r, w, h, sky) {
    sun(s, c, w * 0.74, h * 0.17, 26, sky, [w, h]);
    const far = c.night ? c.dark : c.light;
    s.fill([[0, 0.42], [0.1, 0.42], [0.1, 0.33], [0.24, 0.33], [0.24, 0.46], [0.42, 0.46], [0.42, 0.28], [0.56, 0.28], [0.56, 0.4], [0.8, 0.4], [0.8, 0.34], [1, 0.34], [1, 1], [0, 1]].map(([x, y]) => [w * x, h * y]), far);
    const house = (x, y, wide, tone, side, rows, cols, home) => {
      s.box(w * x, h * y, w * wide, h * (1 - y), tone).box(w * (x + wide) - 9, h * y, 9, h * (1 - y), side).box(w * x - 4, h * y - 8, w * wide + 8, 9, side);
      const [gx, gy] = [(w * wide - 9) / cols, 58];
      let [lit, dim] = ['', ''];
      for (let i = 0; i < rows * cols; i++) {
        const [px, py] = [w * x + gx * (i % cols) + gx / 2 - 13, h * y + 20 + gy * Math.floor(i / cols)];
        if (i === home) continue;
        if (r.yes(0.4)) lit += soft(px, py, 26, 34); else dim += soft(px, py, 26, 34);
      }
      s.fill(dim, c.night ? c.coat.deep[1] : c.pale).fill(lit, c.yellow);
      if (home >= 0) { // the neighbour
        const [px, py] = [w * x + gx * (home % cols) + gx / 2 - 21, h * y + 28];
        s.box(px, py, 42, 52, c.yellowLight).group(at(px + 21, py + 52, 0, 0.27), () => s.fill('M-13 -112C-30 -88 -46 -40 -46 -14L-34 0H34L46 -14C46 -40 30 -88 13 -112Z', c.pen).fill(HEAD_AT(0, -132), c.pen).fill(oval(-16, -132, 8) + oval(16, -132, 8), c.yellow)).box(px - 4, py + 51, 50, 6, c.white);
      }
    };
    house(-0.005, 0.5, 0.345, c.night ? c.darker : c.mid, c.night ? c.coat.deep[1] : c.base, 3, 3, -1);
    house(0.66, 0.46, 0.345, c.night ? c.darker : c.mid, c.night ? c.coat.deep[1] : c.base, 3, 3, -1);
    house(0.31, 0.36, 0.38, c.night ? c.mid : c.base, c.night ? c.base : c.dark, 4, 3, r.pick([0, 2]));
    s.stroke(`M${n(w * 0.4)} ${n(h * 0.34)}v-28m-9 8h18`, c.night ? c.mid : c.dark, 3.6);
  },
  /** A bird on a branch. */
  branch(s, c, r, w, h, sky, side, edge) {
    const m = (x) => (side > 0 ? w * x : w * (1 - x));
    const root = (y) => m(1.01 - edge(y) / w);
    sun(s, c, m(0.24), h * 0.22, 30, sky, [w, h]);
    const low = c.night ? [c.dark, c.darker] : [c.light, c.mid];
    s.fill(joined([[0, h * 0.8], [w * 0.2, h * 0.7], [w * 0.42, h * 0.76], [w * 0.66, h * 0.66], [w, h * 0.78]], [[w, h], [0, h]]), low[0]).fill(joined([[0, h * 0.88], [w * 0.5, h * 0.82], [w, h * 0.9]], [[w, h], [0, h]]), low[1]);
    s.fill(joined([[root(h * 0.3), h * 0.3], [m(0.82), h * 0.37], [m(0.58), h * 0.38], [m(0.42), h * 0.42]], [[m(0.42), h * 0.42], [m(0.42), h * 0.427]], [[m(0.42), h * 0.427], [m(0.6), h * 0.405], [m(0.84), h * 0.405], [root(h * 0.36), h * 0.36]]), c.woodDark);
    s.stroke(curve([[m(0.8), h * 0.37], [m(0.72), h * 0.26], [m(0.7), h * 0.17]]), c.woodDark, 5);
    for (const [x, y, a, l] of [[0.43, 0.42, -70, 46], [0.5, 0.41, 160, 40], [0.7, 0.17, -20, 44], [0.71, 0.22, 60, 40], [0.74, 0.28, -80, 40], [0.88, 0.34, -30, 44], [0.92, 0.38, 170, 44], [0.68, 0.4, 170, 38]]) {
      const f = leaf(m(x), h * y, a * side, l, l * 0.46);
      s.fill(f.lit, c.mid).fill(f.dark, c.base);
    }
    s.group(at(m(0.58), h * 0.385), () => bird(s, c, -side));
  },
  /** A balloon in the air. */
  balloon(s, c, r, w, h, sky, side) {
    sun(s, c, w * (side > 0 ? 0.28 : 0.72), h * 0.2, 25, sky, [w, h]);
    cloud(s, c, w * (side > 0 ? 0.3 : 0.7), h * 0.42, 0.9); cloud(s, c, w * (side > 0 ? 0.86 : 0.14), h * 0.5, 0.7);
    const low = c.night ? [c.dark, c.darker] : [c.light, c.mid];
    s.fill(joined([[0, h * 0.74], [w * 0.3, h * 0.64], [w * 0.62, h * 0.76], [w, h * 0.66]], [[w, h], [0, h]]), low[0]).fill(joined([[0, h * 0.86], [w * 0.5, h * 0.78], [w, h * 0.88]], [[w, h], [0, h]]), low[1]);
    s.group(at(w * (side > 0 ? 0.66 : 0.34), h * 0.3, 4 * side, 1.12), () => {
      const cloth = (a, b) => `M${40 * a} -34C${n(56 * a)} 0 ${n(24 * a)} 22 ${n(11 * a)} 38H${n(11 * b)}C${n(24 * b)} 22 ${n(56 * b)} 0 ${n(40 * b)} -34C${n(30 * b)} -66 ${n(30 * a)} -66 ${n(40 * a)} -34Z`;
      s.fill(cloth(-1, 1), c.yellow).fill(cloth(-0.62, -0.18), c.white).fill(cloth(0.24, 0.66), c.white).fill('M40 -34C56 0 24 22 11 38H4C20 14 40 -16 20 -54C30 -50 37 -44 40 -34Z', c.yellowDark);
      s.stroke('M-10 38L-8 54M10 38L8 54', c.night ? c.inkLight : c.pen, 2).box(-11, 54, 22, 16, c.wood, 2).box(4, 54, 7, 16, c.woodDark, 2);
    });
  },
  /** Rain, and nothing but rain. */
  rain(s, c, r, w, h) {
    const low = c.night ? [c.dark, c.darker] : [c.light, c.mid];
    s.fill(joined([[0, h * 0.7], [w * 0.28, h * 0.62], [w * 0.6, h * 0.72], [w, h * 0.6]], [[w, h], [0, h]]), low[0]).fill(joined([[0, h * 0.84], [w * 0.5, h * 0.78], [w, h * 0.86]], [[w, h], [0, h]]), low[1]);
    let drops = '';
    for (let i = 0; i < 34; i++) { const [x, y] = [(((i * 61) % 340) / 340) * (w - 30) + 22, 74 + ((i * 97) % 230)]; drops += `M${n(x)} ${n(y)}l-9 24`; }
    s.stroke(drops, c.night ? c.base : c.mid, 4);
    cloud(s, c, w * 0.24, h * 0.17, 1.35, true); cloud(s, c, w * 0.76, h * 0.13, 1.5, true); cloud(s, c, w * 0.55, h * 0.24, 1.1, true);
  },
};
/** The sun, or after dark the moon; `stars` gives the size of the sky they may stand in. */
function sun(s, c, x, y, q, sky, stars) {
  if (!c.night) { s.dot(x, y, q, c.yellow); return; }
  s.dot(x, y, q, c.yellowLight).dot(x + q * 0.42, y - q * 0.22, q * 0.86, sky);
  const [w, h] = stars;
  s.fill([[0.31, 0.12], [0.43, 0.24], [0.58, 0.08], [0.67, 0.3], [0.16, 0.36], [0.83, 0.33], [0.72, 0.16], [0.24, 0.27], [0.47, 0.35]].map(([a, b], i) => [w * a, h * b, i % 3 ? 2 : 2.9])
    .filter(([a, b]) => Math.hypot(a - x, b - y) > q * 1.4).map(([a, b, k]) => oval(a, b, k)).join(''), c.yellowLight);
}
/** A flat cloud. */
function cloud(s, c, x, y, size, heavy = false) {
  const [a, b] = c.night ? [c.base, c.dark] : heavy ? [c.white, c.cream] : [c.white, c.white];
  s.group(at(x, y, 0, size), () => {
    s.fill('M-46 14C-60 14 -60 -6 -44 -6C-42 -24 -16 -28 -8 -14C4 -28 30 -20 28 -4C46 -8 52 14 38 14Z', a);
    if (heavy) s.fill('M-54 9C-30 12 20 8 47 3C50 9 46 14 38 14H-46C-50 14 -53 12 -54 9Z', b);
  });
}
/** A small round bird, looking right (1) or left (-1), standing on (0, 0). */
function bird(s, c, looks = 1) {
  const m = (d) => facing(looks, d);
  const coat = c.night ? c.inkLight : c.pen;
  s.stroke(m('M-4 -8L-5 0M6 -8L7 0'), coat, 2.6);
  s.fill(m('M-34 -22L-52 -30L-46 -14Z'), coat);
  s.fill(m('M-40 -26C-30 -10 -14 -4 4 -6C24 -8 30 -26 24 -40C18 -52 0 -52 -6 -40C-10 -32 -24 -26 -40 -26Z'), coat);
  s.fill(m('M4 -6C24 -8 30 -26 24 -40C18 -30 6 -14 -10 -7C-6 -6 0 -6 4 -6Z'), c.white);
  s.fill(m('M-34 -26C-22 -14 -8 -14 2 -26C-8 -30 -22 -28 -34 -26Z'), c.night ? c.ink : c.inkLight);
  s.fill(m('M25 -42L38 -37L25 -34Z'), c.yellowDark).dot(15 * looks, -41, 2.8, c.yellow);
}

/** A curtain from y 30 to the floor, held back on its outer side x: the part between two folds, 0 (outside) to 1. */
function curtainShape(x, side, a = 0, b = 1) {
  const fold = (u) => { const [top, tie, low] = [118, 44, 86].map((w) => x - side * u * w); return [[top, 30], [top + (tie - top) * 0.22, 172], [tie, 314], [tie + (low - tie) * 0.8, 440], [low, 598]]; };
  return joined(fold(a), fold(b).reverse());
}
function curtain(s, c, [body, dark, lit], x, side) {
  const strip = (list_) => list_.map(([a, b]) => curtainShape(x, side, a, b)).join('');
  s.fill(curtainShape(x, side), body);
  s.fill(strip(side < 0 ? [[0.2, 0.3], [0.5, 0.62], [0.84, 1]] : [[0, 0.14], [0.36, 0.48], [0.7, 0.8]]), dark);
  s.fill(strip(side < 0 ? [[0, 0.05], [0.31, 0.37]] : [[0.95, 1], [0.5, 0.56]]), lit);
  const cuff = side < 0 ? x - 5 : x - 49;
  s.fill(soft(cuff, 305, 54, 18, [5, 5, 5, 5]), c.yellow).fill(soft(cuff + 42, 305, 12, 18, [0, 5, 5, 0]), c.yellowDark);
}

/** Cast iron ribs, warm, with something drying on them. */
function radiator(c, r, { ribs = 9 } = {}) {
  const coat = c.coat[r.pick(['cream', 'paper', 'light'])];
  const w = ribs * 32;
  const socks = r.pick([0, 2, 3]);
  const kinds = r.mix([c.coat.base, c.coat.ink, c.coat.yellow, c.coat.mid]);
  return {
    name: socks ? 'a radiator with drying socks' : 'a radiator', w, h: 112,
    cast: [soft(-w / 2, -112, w, 104, [12, 12, 12, 12])],
    draw(s) {
      s.stroke(`M${w / 2} -26h22v26`, coat[1], 8).box(w / 2 + 14, -46, 16, 16, c.wood, 4);
      s.box(-w / 2 + 6, -90, w - 12, 10, coat[1]).box(-w / 2 + 6, -30, w - 12, 10, coat[1]);
      for (const x of [-w / 2 + 6, w / 2 - 32]) s.box(x + 5, -12, 16, 12, coat[1]);
      for (let i = 0; i < ribs; i++) { const x = -w / 2 + i * 32 + 3; s.box(x, -112, 26, 104, coat[0], 11).fill(litEdge(x, -112, 104, 11, 4), coat[2]).fill(soft(x + 15, -112, 11, 104, [0, 11, 11, 0]), coat[1]); }
      for (let i = 0; i < socks; i++) {
        s.group(at(-w / 2 + 52 + i * 46, -115, [-3, 4, -2][i]), () => sock(s, kinds[i]));
      }
    },
  };
}

/** An umbrella that was left open on the floor to dry. */
function umbrella(c, r) {
  const side = r.pick([-1, 1]); // which way its top points
  const [a, b] = r.pick([['base', 'light'], ['light', 'ink'], ['base', 'cream']]).map((k) => c.coat[k]);
  const [rim, near] = [[-96, -68, 0, 68, 96], [0, -8, -12, -8, 0]];
  const hem = (i, y0, y1) => `Q${n((rim[i] + rim[i + 1]) / 2)} ${n((y0 + y1) / 2 - 9)} ${rim[i + 1]} ${y1}`;
  const panel = (i) => {
    const [[x0, y0], [x1, y1]] = [[rim[i], near[i]], [rim[i + 1], near[i + 1]]];
    return `M0 -76C${n(x0 * 0.46)} -76 ${n(x0 * 0.96)} -50 ${x0} ${y0}${hem(i, y0, y1)}C${n(x1 * 0.96)} -50 ${n(x1 * 0.46)} -76 0 -76Z`;
  };
  const shaft = `M0 -90V106A11 11 0 0 ${side < 0 ? 0 : 1} ${-side * 22} 106V98`;
  const open = {
    cast: [[0, 1, 2, 3].map(panel).join(''), [shaft, 7]],
    draw(s) {
      s.fill(`M-96 0${[0, 1, 2, 3].map((i) => hem(i, -near[i], -near[i + 1])).join('')}L64 -34L0 -40L-64 -34Z`, c.darker);
      s.stroke('M0 -90V-70M0 -8V96M0 40L-50 -4M0 40L50 -4', c.inkLight, 4).stroke(shaft.replace('-90', '84'), c.woodDark, 8.5);
      for (let i = 0; i < 4; i++) s.fill(panel(i), (i % 2 ? b : a)[(side < 0 ? i > 1 : i < 2) ? 0 : 1]);
    },
  };
  return together('an umbrella', 164, 136, [put(open, side * 2, -62, side * 49, 0.85)]);
}

/** A pair of rubber boots. */
function boots(c) {
  const [body, dark, lit] = c.coat[c.spark('ink')];
  const shape = 'M-24 -96H16L18 -46C20 -36 30 -33 44 -29C58 -25 62 -16 62 -4H-26C-28 -34 -21 -62 -24 -96Z';
  const boot = (front, side, edge) => ({
    cast: [shape],
    draw: (s) => s.fill(shape, front).fill('M6 -96H16L18 -46C19 -40 23 -36 29 -34C16 -33 9 -39 8 -48ZM44 -29C58 -25 62 -16 62 -4H50C54 -14 52 -23 44 -29Z', side)
      .fill('M-24 -88H-18C-16 -60 -21 -34 -20 -8H-26C-28 -34 -21 -62 -24 -88Z', edge).box(-26, -98, 44, 10, edge, 4).box(4, -98, 14, 10, front, 4)
      .fill('M-28 -9H63C64 -4 62 0 58 0H12L8 -4H0L-3 0H-26C-29 0 -29 -6 -28 -9Z', body === c.ink ? c.inkLight : c.ink),
  });
  return together('a pair of rubber boots', 128, 98, [put(boot(dark, dark, body), 18, -4), put(boot(body, dark, lit), -20, 0)]);
}

/** A wooden sledge with a folded blanket on it. */
function sledge(c, r) {
  const side = r.pick([-1, 1]); // which way it is going
  const m = (d) => facing(side, d);
  const cover = c.coat[c.wear('base', 'light', 'mid')];
  const runner = m('M-118 -5L64 -5C104 -5 122 -28 108 -47C102 -55 92 -56 80 -56');
  const posts = [-88, 0, 62].map((x) => `M${x * side} -8V-50`).join('');
  const [seat, fold] = [side > 0 ? -122 : -92, -54 - side * 12]; // where the seat and the blanket begin
  return {
    name: 'a sledge', w: 262, h: 98,
    cast: [[runner, 9], soft(seat, -68, 214, 16), soft(fold, -98, 108, 32, [9, 9, 9, 9])],
    draw(s) {
      s.stroke(m('M108 -40C132 -34 124 -6 146 -4C166 -3 166 -20 154 -19C144 -18 146 -6 160 -4'), c.yellowDark, 4);
      s.group(at(6, -7), () => s.stroke(runner, c.inkDark, 7).stroke(posts, c.woodDark, 7));
      s.stroke(posts, c.wood, 9).stroke(runner, c.ink, 9);
      s.fill([[seat + 10, -72], [seat + 212, -72], [seat + 214, -62], [seat, -62]], c.woodLight).box(seat, -63, 214, 12, c.wood, 3).box(seat, -55, 214, 4, c.woodDark, 2);
      block(s, fold, -98, 108, 32, cover, { r: 9, side: 14 });
      s.box(fold + 4, -83, 100, 3, cover[1]).box(fold + 32, -98, 9, 32, c.white).box(fold + 48, -98, 5, 32, c.white);
    },
  };
}

/** A striped swimming ring that leans against the wall. */
function swimRing(c) {
  const [colour, white] = [c.coat[c.wear('base', 'mid', 'light')], c.coat.paper];
  const p = (q, a) => `${n(q * Math.cos(a * DEG))} ${n(q * Math.sin(a * DEG) - 60)}`;
  const slice = (a, b, q0, q1) => `M${p(q1, a)}A${q1} ${q1} 0 0 1 ${p(q1, b)}L${p(q0, b)}A${q0} ${q0} 0 0 0 ${p(q0, a)}Z`;
  return {
    name: 'a swimming ring', w: 122, h: 120, cast: [[oval(0, -60, 43), 34]],
    draw(s) {
      for (let k = 0; k < 8; k++) {
        const [a, coat] = [k * 45 - 45, k % 2 ? white : colour];
        s.fill(slice(a, a + 45, 26, 60), coat[0]);
        if (k < 4) s.fill(slice(a, a + 45, 49, 60), coat[1]); else s.fill(slice(a, a + 45, 26, 32), coat[1]).fill(slice(a, a + 45, 48, 54), coat[2]);
      }
    },
  };
}

/** Flippers, for whoever goes out there. */
function flippers(c) {
  const [body, dark, lit] = c.coat[c.spark('light')];
  const fin = 'M-14 0C-24 -14 -22 -36 -17 -54L-36 -122C-38 -130 -32 -134 -25 -131L0 -117L25 -131C32 -134 38 -130 36 -122L17 -54C22 -36 24 -14 14 0Z';
  const one = {
    cast: [fin],
    draw: (s) => s.fill(fin, body).fill('M4 0C12 -16 8 -36 5 -54L10 -122L25 -131C32 -134 38 -130 36 -122L17 -54C22 -36 24 -14 14 0Z', dark)
      .stroke('M-11 -60L-25 -121M0 -60V-110', lit, 3.6).stroke('M11 -60L25 -121', body, 3.6).fill(oval(0, -17, 11, 12), c.inkDark).fill('M-19 -46Q0 -55 19 -46L20 -36Q0 -45 -20 -36Z', lit),
  };
  return together('flippers', 132, 134, [put(one, 28, 0, 7), put(one, -28, 0, -6)]);
}

/** What the cat of the house owns: a dish, a ball of wool and a mouse made of cloth. */
function catThings(c, r) {
  const [dish, wool] = [c.coat[c.wear('ink', 'cream', 'wood')], c.coat[c.wear('base', 'light', 'mid')]];
  const thread = 'M56 -5C78 1 92 -4 108 -5C128 -6 136 -22 122 -25C108 -27 106 -8 124 -5C136 -3 146 -5 158 -4';
  return {
    name: "a cat's dish and a ball of wool", w: 316, h: 66, cast: ['M-150 -30H-82L-70 0H-162Z', oval(34, -33, 33), [thread, 4]],
    draw(s) {
      s.fill('M-146 -28C-140 -45 -92 -45 -86 -28Z', c.woodDark).fill(oval(-128, -36, 4) + oval(-114, -40, 4) + oval(-102, -35, 4), c.wood);
      s.fill('M-150 -30H-82L-70 0H-162Z', dish[0]).fill('M-94 -30H-82L-70 0H-86Z', dish[1]).fill('M-150 -30H-143L-153 0H-162Z', dish[2]);
      s.fill('M-132 -14C-125 -22 -113 -22 -107 -15L-99 -21V-8L-107 -14C-113 -7 -125 -7 -132 -14Z', dish === c.coat.ink ? c.white : c.ink);
      s.stroke(thread, wool[0], 4).dot(34, -33, 33, wool[0]).fill(crescent(34, -33, 33, 14), wool[1]);
      s.stroke('M6 -46C22 -30 44 -24 64 -26M10 -54C26 -38 46 -32 66 -34M20 -62C32 -48 48 -42 64 -42M22 -4C18 -22 24 -44 38 -62M32 -1C28 -20 34 -42 48 -58', wool[2], 3.2);
      s.stroke('M-24 -5C-10 -2 -12 -16 0 -12', c.inkLight, 3).fill('M-20 0C-18 -14 -30 -22 -44 -18C-56 -15 -62 -7 -64 0Z', c.inkLight).dot(-42, -18, 6, c.pale).dot(-54, -7, 2, c.white);
    },
  };
}

/** A packed suitcase with a straw hat on it. */
function luggage(c, r) {
  const straw = c.coat[c.spark('cream')];
  const [brim, crown] = [oval(0, -4, 54, 7), 'M-29 -5C-30 -34 -18 -38 0 -38C18 -38 30 -34 29 -5Z'];
  const hat = {
    cast: [brim, crown],
    draw(s) {
      s.fill(brim, straw[0]).fill(crown, straw[0]).fill('M10 -37C22 -36 30 -32 29 -5H14C18 -18 18 -30 10 -37Z', straw[1]);
      s.fill('M-29.5 -16H29.5V-6H-29Z', c.ink).stroke('M-50 -1Q0 7 50 -1', straw[1], 3);
    },
  };
  const box = suitcase(c, r, { w: 178, h: 104 });
  return together('a suitcase with a hat on it', 200, 142, [put(box, 0, 0), put(hat, 44, -103, 3)]);
}

/** Between curtains there is less room for them. */
const forTheCat = (c, r) => (curtains) => [smaller(catThings(c, r), curtains ? 1.15 : 1.4)];

/** Each gives the view, who looks at it from the sill, and what stands on the floor below if it is not the radiator. */
const windowIdeas = {
  boat: (c) => ({ view: 'sea', stars: [paperBoat(c)], say: 'a paper boat on the sill looks out to sea, where a real one goes by', floor: () => [swimRing(c), flippers(c)] }),
  whale: (c, r, side) => ({ view: 'deep', flat: true, stars: [fishbowl(c, r, { looks: side })], say: 'a goldfish in its bowl on the sill looks out, and outside a whale swims by', floor: () => [flippers(c), swimRing(c)] }),
  snowman: (c, r) => ({ view: 'snow', stars: [mug({ ...c, steam: c.night ? c.shade : c.steam }, r, { steam: true })], say: 'outside it snows, and a snowman looks in at the steaming mug on the sill', floor: () => [sledge(c, r)] }),
  neighbour: (c, r) => ({ view: 'city', flat: true, stars: [catSitting(c, r, { back: true, tail: 'down' })], say: 'a cat on the sill looks out, and another one looks back from across the street', floor: forTheCat(c, r) }),
  bird: (c, r, side) => ({ view: 'branch', stars: [catWatching(c, r, { looks: side, nod: -16 })], say: 'a cat watches the bird on the branch outside', floor: forTheCat(c, r) }),
  telescope: (c, r, side) => ({ view: 'balloon', stars: [telescope(c, r, { aim: side, tilt: 33 })], say: 'the telescope on the sill follows a balloon', floor: () => [luggage(c, r)] }),
  rain: (c, r) => ({ view: 'rain', flat: true, stars: [mug(c, r, { steam: true }), pile(c, r, { count: 3, width: 138 })], say: 'outside it rains, inside there is something hot and enough to read', floor: () => [umbrella(c, r), boots(c)] }),
  nap: (c, r) => ({ view: 'hills', stars: [catAsleep(c, r, { tail: 'down' })], say: 'the cat on the sill has seen it all before', floor: forTheCat(c, r) }),
};

/** The window itself: the view, the frame over its edges, and the bars. */
function pane(s, c, r, { x0, x1, y0, y1, arched, view, side, frame: [body, dark, lit] }) {
  const [w, q] = [x1 - x0, (x1 - x0) / 2];
  const sky = c.night ? mix(mix(c.darker, '#000000', 0.42), c.cast, 0.3) : c.pale;
  const hole = arched ? `M${x0} ${y1}V${y0 + q}A${q} ${q} 0 0 1 ${x1} ${y0 + q}V${y1}Z` : poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
  const miter = { 'stroke-linecap': 'butt', 'stroke-linejoin': 'miter' };
  return {
    cast() { s.stroke(hole, c.cast, 20, miter); },
    draw() {
      s.fill(hole, sky);
      s.group(at(x0, y0), () => outside[view](s, c, r, w, y1 - y0, sky, side, (y) => (arched && y < q ? q - Math.sqrt(q * q - (q - y) ** 2) : 0)));
      s.stroke(hole, body, 20, miter);
      s.stroke(arched ? `M${x0 - 8} ${y1 + 10}V${y0 + q}A${q + 8} ${q + 8} 0 0 1 ${x0 + q} ${y0 - 8}` : `M${x0 - 8} ${y1 + 10}V${y0 - 8}H${x1 + 10}`, lit, 4, miter);
      s.stroke(arched ? `M${x0 + q} ${y0 - 7}A${q + 7} ${q + 7} 0 0 1 ${x1 + 7} ${y0 + q}V${y1 + 10}` : `M${x1 + 7} ${y1 + 10}V${y0 - 6}`, dark, 6, miter);
      const bar = y0 + (y1 - y0) * 0.4;
      s.box(x0 + q - 6, y0, 12, y1 - y0, body).box(x0 + q + 2, y0, 4, y1 - y0, dark).box(x0 + 8, bar, w - 16, 11, body).box(x0 + 8, bar + 8, w - 16, 3, dark);
    },
  };
}

function windowScene(s, c, r, wish) {
  const kind = wish ?? r.pick(Object.keys(windowIdeas));
  const side = r.pick([-1, 1]);
  const idea = windowIdeas[kind](c, r, side);
  const arched = r.yes(0.45) && !idea.flat;
  const y1 = 404;
  const coat = r.pick(['paper', 'paper', 'wood', 'base']);
  const cloth = r.yes(0.72) ? c.coat[c.wear('base', 'light', 'mid', 'cream')] : null;
  const half = cloth ? 192 : 240;
  const opening = pane(s, c, r, { x0: 450 - half, x1: 450 + half, y0: arched ? 44 : 62, y1, arched, side, view: idea.view, frame: c.coat[coat] });
  const sill = c.coat[coat === 'wood' ? 'wood' : 'paper'];
  // the star, and one or two smaller things beside it that do not hide the view
  const spare = ['mug', 'cactus', 'candle', 'jar', 'flowers', 'swords', 'notebook', 'clock'].filter((k) => k !== 'mug' || !['rain', 'snowman'].includes(kind));
  const beside = r.mix(spare).slice(0, 2).map((k) => smaller(THINGS[k](c, r), 0.84));
  const busy = { sea: side, snow: side, branch: side, hills: 1 }[idea.view] ?? 0;
  if (idea.stars.length < 2) beside.sort((a, b) => (b.h - a.h) * busy); // the lower one goes where there is more to see outside
  const [star, ...more] = idea.stars.map((t) => smaller(t, 0.95));
  const row = spread(more.length ? [star, ...more, beside[0]] : [beside[0], star, beside[1]], 450 - half - 40, 450 + half + 46, y1 + 10);
  const under = r.yes(0.45) ? [radiator(c, r, { ribs: cloth ? 9 : 11 })] : idea.floor(cloth);
  const wide = under.reduce((sum, t) => sum + t.w, (under.length - 1) * 26);
  const below = spread(under, 450 - wide / 2, 450 + wide / 2, 606);
  // shadows first
  s.group(at(20, 16), () => { opening.cast(); s.box(388 - half, y1 + 10, half * 2 + 124, 24, c.cast); });
  shadows(s, below, c.cast, 22, 10);
  if (cloth) s.group(at(20, 18), () => { s.box(136, 22, 628, 9, c.cast, 4.5); for (const side of [-1, 1]) s.fill(curtainShape(450 + side * 290, side), c.cast); });
  opening.draw();
  if (cloth) {
    s.box(136, 22, 628, 9, c.wood, 4.5).dot(136, 26, 10, c.yellow).dot(764, 26, 10, c.yellowDark);
    for (const side of [-1, 1]) curtain(s, c, cloth, 450 + side * 290, side);
  }
  s.box(388 - half, y1 + 10, half * 2 + 124, 24, sill[0]).box(388 - half, y1 + 10, half * 2 + 124, 6, sill[2]).box(388 - half, y1 + 28, half * 2 + 124, 6, sill[1]);
  for (const p of below) onFloor(s, c.cast, p.x, 606, p.thing.w * 0.9);
  drawAll(s, below); lights(s, row); drawAll(s, row);
  const said = beside.slice(0, more.length ? 1 : 2);
  return `A window with ${cloth ? 'curtains, ' : ''}${list(said.map((t) => t.name))} on the sill, and ${list(under.map((t) => t.name))} below it; ${idea.say}.`;
}

// ---------- Scene: a lamp on a table ----------

/** A line in a group of filled outlines. */
const ring = (d, width) => ({ d, width });
/** What small things would like to be: outlines for the shadow on the wall, from `left` to `right` and `h` high. */
const dreams = {
  queen: { left: -30, right: 30, h: 132, d: () => [lathe(...pieces.queen)(), 'M-15 -90L-23 -120L-11 -109L0 -124L11 -109L23 -120L15 -90Z', oval(0, -127, 4.6), oval(-23, -122, 3.8), oval(23, -122, 3.8)] },
  ship: {
    left: -96, right: 136, h: 212, d: () => {
      const sail = (x, y, w, h) => `M${x - w / 2} ${y}Q${x - w / 2 + 11} ${y + h / 2} ${x - w / 2} ${y + h}H${x + w / 2}Q${x + w / 2 + 11} ${y + h / 2} ${x + w / 2} ${y}Z`;
      return ['M-92 -52L-86 -24Q-82 0 -62 0H58Q78 0 84 -20L98 -58L66 -46H-56L-62 -58H-94Z', 'M-55 -176h3v132h-3ZM-3 -206h4v162h-4ZM47 -170h3v126h-3Z', 'M94 -57L136 -82L135 -86L92 -62Z',
        sail(-54, -168, 32, 26), sail(-54, -138, 42, 34), sail(-54, -100, 48, 38), sail(-2, -196, 36, 30), sail(-2, -162, 48, 40), sail(-2, -118, 56, 54), sail(48, -162, 30, 26), sail(48, -132, 40, 34), sail(48, -94, 46, 34),
        'M66 -146Q92 -112 128 -84L76 -68Q82 -108 66 -146Z', 'M0 -206Q12 -212 22 -204T40 -206V-196Q30 -194 20 -196T0 -198Z'];
    },
  },
  tree: {
    left: -99, right: 99, h: 212, d: () => ['M-20 0C-12 -10 -11 -40 -12 -66C-18 -84 -40 -96 -56 -104L-52 -110C-34 -104 -18 -96 -8 -88C-8 -104 -14 -120 -22 -134H22C12 -120 8 -106 9 -90C20 -98 36 -104 50 -108L54 -102C38 -94 16 -82 12 -62C12 -38 13 -10 22 0Z',
      ...[[-58, -118, 34], [58, -116, 33], [-40, -152, 38], [42, -152, 38], [0, -172, 40], [0, -134, 34], [-80, -100, 18], [80, -98, 18]].map(([x, y, q]) => oval(x, y, q)),
      'M46 -96h2.400v52h-2.400ZM66 -96h2.400v52h-2.400ZM40 -46h34v4.500h-34Z'],
  },
  swan: {
    left: -112, right: 106, h: 176, d: () => ['M-88 -32C-92 -60 -54 -78 -12 -74C14 -72 32 -62 46 -62C56 -82 34 -104 32 -132C30 -160 48 -176 65 -172C77 -169 80 -160 90 -154L106 -144C98 -139 86 -141 77 -146C69 -151 60 -158 54 -150C44 -134 78 -90 78 -50C78 -18 56 0 28 0H-42C-70 0 -86 -10 -88 -32Z',
      'M-22 -44C-36 -74 -64 -96 -104 -102C-97 -92 -96 -88 -95 -84C-104 -86 -108 -86 -112 -84C-102 -74 -99 -68 -96 -62C-102 -62 -106 -60 -108 -57C-88 -34 -52 -28 -22 -44Z'],
  },
  lion: {
    left: -104, right: 84, h: 198, d: () => ['M16 -124C40 -96 40 -62 35 -40L32 -12C44 -14 58 -9 58 -3L54 0H-34C-66 0 -72 -34 -57 -62C-44 -90 -36 -108 -22 -126Z',
      poly(Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * Math.PI * 2 + 0.1; const q = i % 2 ? 42 : 54; return [4 + Math.cos(a) * q, -142 + Math.sin(a) * q]; })),
      'M30 -178C46 -178 56 -168 66 -162C76 -160 84 -158 84 -151C84 -146 80 -145 77 -144C80 -138 78 -130 70 -128C60 -125 48 -122 36 -118Z',
      'M-40 -10C-84 0 -106 -34 -92 -66C-104 -72 -106 -86 -98 -96C-88 -90 -80 -80 -84 -66C-94 -40 -78 -14 -44 -20Z'],
  },
  trophy: { left: -64, right: 64, h: 176, d: () => [lathe([[44, -170], [42, -126], [28, -92], [7, -78]], [[7, -48], [26, -36], [32, -34]], [[32, 0], [32, 0]])(), 'M-49 -176h98v12h-98Z', ring('M-42 -154C-84 -160 -80 -104 -28 -98', 11), ring('M42 -154C84 -160 80 -104 28 -98', 11)] },
  castle: {
    left: -112, right: 112, h: 208, d: () => {
      const tower = (x, w, h) => `M${x - w / 2} 0V${-h}h${n(w / 5)}v9h${n(w / 5)}v-9h${n(w / 5)}v9h${n(w / 5)}v-9h${n(w / 5)}V0Z`;
      const roof = (x, w, y, h) => `M${x - w / 2 - 6} ${-y}L${x} ${-y - h}L${x + w / 2 + 6} ${-y}Z`;
      const flag = (x, y) => `M${x - 1.5} ${-y}v-24h3v2l18 7l-18 7v8Z`;
      return [tower(0, 60, 128), 'M-20 -116h40v-30h-40Z', roof(0, 40, 144, 44), flag(0, 186), tower(-86, 44, 104), roof(-86, 44, 100, 40), flag(-86, 138), tower(88, 40, 86), tower(-46, 50, 66), tower(48, 50, 62), 'M-112 -8h224v8h-224Z'];
    },
  },
  butterfly: {
    left: -96, right: 96, h: 176, d: () => ['M-4 -58C-34 -72 -92 -120 -96 -160C-98 -182 -62 -176 -42 -156C-22 -136 -8 -104 -2 -80ZM4 -58C34 -72 92 -120 96 -160C98 -182 62 -176 42 -156C22 -136 8 -104 2 -80Z', 'M-4 -66C-34 -74 -74 -70 -78 -46C-80 -26 -58 -18 -50 -2C-44 6 -30 0 -22 -14C-12 -30 -6 -48 -4 -66ZM4 -66C34 -74 74 -70 78 -46C80 -26 58 -18 50 -2C44 6 30 0 22 -14C12 -30 6 -48 4 -66Z', oval(0, -62, 6.5, 42), oval(0, -108, 8), ring('M-2 -112C-6 -132 -18 -142 -28 -144', 3), ring('M2 -112C6 -132 18 -142 28 -144', 3)],
  },
  cockerel: {
    left: -118, right: 70, h: 178, d: () => ['M-34 -62C-30 -34 -8 -22 14 -26C44 -32 56 -62 52 -98C50 -120 58 -140 48 -152C34 -166 12 -156 10 -138C8 -112 -8 -96 -34 -92Z', 'M48 -148L70 -139L49 -132Z', 'M44 -134C54 -130 58 -116 50 -110C42 -112 42 -124 44 -134Z',
      oval(20, -158, 9), oval(33, -164, 11), oval(46, -157, 8), oval(33, -152, 14), 'M2 -32h5v32h-5ZM22 -34h5v34h-5ZM-6 -4h20v4h-20ZM14 -4h22v4h-22Z',
      ...[[-104, 92, 30], [-78, 104, 32], [-54, 98, 28], [-30, 76, 24]].map(([a, l, w], i) => leaf(-26, -74, a, l, w, i * 5 - 24).all)],
  },
};

/** A shoot of two leaves in a small pot: a tree, one day. */
function sprout(c, r) {
  const [body, dark, lit] = c.coat[r.pick(['wood', 'cream', 'ink'])];
  const [a, b] = [leaf(1, -70, -52, 44, 26, -4), leaf(1, -72, 48, 50, 28, 4)];
  return {
    name: 'a seedling', w: 76, h: 108,
    cast: [],
    draw(s) {
      s.stroke('M0 -36C-3 -52 3 -60 1 -74', c.base, 5).fill(a.lit, c.mid).fill(a.dark, c.base).fill(b.lit, c.mid).fill(b.dark, c.base);
      s.fill([[-24, -34], [24, -34], [18, 0], [-18, 0]], body).fill([[9, -34], [24, -34], [18, 0], [7, 0]], dark);
      block(s, -28, -44, 56, 13, [body, dark, lit], { side: 15, edge: 4 });
    },
  };
}
/** An egg in its cup. */
function egg(c, r) {
  const coat = c.coat[r.pick(['base', 'light', 'ink'])];
  const cup = lathe([[27, -50], [24, -32], [6, -20], [6, -12], [20, 0]]);
  return {
    name: 'an egg in an eggcup', w: 56, h: 88, cast: [],
    draw(s) {
      s.fill('M0 -92C17 -92 25 -66 25 -50C25 -34 14 -26 0 -26C-14 -26 -25 -34 -25 -50C-25 -66 -17 -92 0 -92Z', c.white).fill('M0 -92C17 -92 25 -66 25 -50C25 -34 14 -26 0 -26C14 -46 14 -72 0 -92Z', c.cream);
      turned(s, cup, coat, { side: 0.4 }); s.box(-27, -50, 38, 5, coat[2]);
    },
  };
}

/** A few wooden bricks, already in the right order. */
function bricks(c, r) {
  const [a, b, d] = r.mix([c.coat.base, c.coat.light, c.coat.wood]);
  const top = c.coat[c.spark('pale')];
  return {
    name: 'some wooden bricks', w: 128, h: 100, cast: [],
    draw(s) {
      block(s, -60, -34, 36, 34, a, { side: 10 }); block(s, 24, -34, 36, 34, b, { side: 10 });
      s.fill('M-24 -34H24V0H14A14 14 0 0 0 -14 0H-24Z', d[0]).fill('M12 -34H24V0H14A14 14 0 0 0 9.500 -10.500Z', d[1]).box(-24, -34, 5, 34, d[2]);
      block(s, -54, -66, 30, 32, b, { side: 8 }); block(s, 26, -64, 28, 30, a, { side: 8 });
      s.fill([[-28, -34], [0, -68], [28, -34]], top[0]).fill([[0, -68], [28, -34], [10, -34]], top[1]);
      s.fill([[-58, -66], [-39, -90], [-20, -66]], a[0]).fill([[-39, -90], [-20, -66], [-32, -66]], a[1]);
    },
  };
}
/** A caterpillar that is on its way somewhere. */
function caterpillar(c, r) {
  const [one, two] = r.yes() ? [c.coat.light, c.coat.base] : [c.coat.mid, c.coat.pale];
  const beads = [[-56, -13, 12], [-38, -17, 14], [-19, -26, 15.5], [2, -27, 16], [22, -18, 16]];
  return {
    name: 'a caterpillar', w: 126, h: 62, cast: [],
    draw(s) {
      s.stroke('M-58 -4v3M-50 -4v3M-40 -5v4M-32 -5v4M20 -4v3M30 -4v3', c.night ? c.inkLight : c.pen, 4);
      beads.forEach(([x, y, q], i) => s.dot(x, y, q, (i % 2 ? two : one)[0]).fill(crescent(x, y, q, q * 0.6), (i % 2 ? two : one)[1]));
      s.stroke('M38 -46C36 -58 32 -62 27 -64M46 -47C48 -58 52 -62 58 -62', c.night ? c.inkLight : c.pen, 2.8).dot(27, -64, 3.4, c.yellowDark).dot(58, -62, 3.4, c.yellowDark);
      s.dot(42, -32, 18, one[0]).fill(crescent(42, -32, 18, 9), one[1]).dot(47, -35, 3, c.pen).dot(56, -34, 2.6, c.pen).stroke('M47 -25q5 4 9 0', c.pen, 2.4);
    },
  };
}

const lampIdeas = {
  queen: (c, r) => ({ hero: chess(c, r, { piece: 'pawn', suit: r.pick(['cream', 'ink', 'base']) }), size: 1.24, dream: 'queen', big: 340, say: 'a pawn that casts the shadow of a queen' }),
  ship: (c, r) => ({ hero: paperBoat(c, r), size: 0.92, dream: 'ship', big: 352, say: 'a paper boat that casts the shadow of a great ship' }),
  tree: (c, r) => ({ hero: sprout(c, r), size: 1, dream: 'tree', big: 356, say: 'a seedling that casts the shadow of a tree' }),
  swan: (c, r) => ({ hero: duck(c, r, { looks: 1 }), size: 1.16, near: -0.3, dream: 'swan', big: 322, say: 'a rubber duck that casts the shadow of a swan' }),
  lion: (c, r) => ({ hero: catWatching(c, r, { looks: 1 }), size: 0.72, near: 0.1, dream: 'lion', big: 346, say: 'a small cat that casts the shadow of a lion' }),
  trophy: (c, r) => ({ hero: mug(c, r, { steam: false }), uses: ['mug'], size: 1.1, dream: 'trophy', big: 336, say: 'a mug that casts the shadow of a trophy' }),
  castle: (c, r) => ({ hero: bricks(c, r), size: 1, dream: 'castle', big: 340, say: 'a few wooden bricks that cast the shadow of a castle' }),
  butterfly: (c, r) => ({ hero: caterpillar(c, r), size: 1, near: 0.2, dream: 'butterfly', big: 311, say: 'a caterpillar that casts the shadow of a butterfly' }),
  cockerel: (c, r) => ({ hero: egg(c, r), size: 1.12, near: 0, dream: 'cockerel', big: 342, say: 'an egg that casts the shadow of a cockerel' }),
};

/** A lamp on two arms; its light leaves from between the two points of its mouth. */
function deskLamp(s, c, r, x, y) {
  const name = c.wear('ink', 'base', 'deep');
  const [body, dark, lit] = c.coat[name];
  const [knee, neck] = [[x - 46, y - 146], [x + 62, y - 254]];
  const metal = c.night ? c.inkLight : name === 'ink' ? c.inkLight : c.ink;
  const head = (pts) => shift(spin(pts, 32), ...neck);
  s.stroke([[x, y - 12], knee], metal, 8).stroke([knee, neck], metal, 8);
  s.dot(...knee, 9, c.yellowDark);
  s.fill(`M${x - 46} ${y}C${x - 44} ${y - 20} ${x + 44} ${y - 20} ${x + 46} ${y}Z`, body).fill(`M${x + 12} ${y - 14.6}C${x + 34} ${y - 12} ${x + 45} ${y - 6} ${x + 46} ${y}H${x + 18}Z`, dark);
  s.fill(joined(head([[-20, -15], [-24, 0], [-20, 15]]), head([[12, 20], [74, 48]]), head([[74, 48], [74, -48]]), head([[12, -20], [-20, -15]])), body);
  s.fill(poly(head([[-20, 6], [12, 9], [74, 20], [74, 48], [12, 20], [-20, 15]])), dark).fill(poly(head([[-18, -14], [12, -19], [74, -47], [74, -38], [12, -12], [-18, -8]])), lit);
  s.fill(joined(head([[73, -47], [86, 0], [73, 47]])), c.white);
  s.dot(...neck, 8, c.yellowDark);
}

/** A waste-paper basket and what missed it. */
function basket(c, r) {
  const [body, dark, lit] = c.coat[r.pick(['ink', 'base', 'light'])];
  const ball = (x, y, q, turn) => {
    const pts = [[0, -1], [0.8, -0.72], [1, 0.1], [0.55, 0.86], [-0.3, 1], [-0.95, 0.5], [-0.9, -0.44]].map(([a, b]) => [a * q, b * q]);
    return (s) => s.group(at(x, y, turn), () => s.fill(pts, c.white).fill([pts[1], pts[2], pts[3], [0.1 * q, 0.2 * q]], c.shade).fill([pts[3], pts[4], [0.1 * q, 0.2 * q]], c.cream).fill([pts[0], pts[1], [0.1 * q, 0.2 * q], [-0.3 * q, -0.2 * q]], c.cream));
  };
  const balls = [ball(-14, -100, 17, 20), ball(14, -102, 16, 80), ball(0, -110, 15, 140)];
  const missed = [ball(-76, -14, 15, 40), ball(66, -13, 14, 200), ball(96, -12, 13, 100)];
  return {
    name: 'a full waste-paper basket', w: 90, h: 124, cast: [],
    draw(s) {
      balls.forEach((b) => b(s));
      s.fill([[-42, -94], [42, -94], [32, 0], [-32, 0]], body).fill([[22, -94], [42, -94], [32, 0], [17, 0]], dark).fill([[-42, -94], [-37, -94], [-28, 0], [-32, 0]], lit);
      s.stroke('M-24 -84L-19 -8M-8 -84L-6 -8M8 -84L6 -8', dark, 3).box(-45, -98, 90, 8, lit);
      missed.forEach((b) => b(s));
    },
  };
}

/** A table from x 84 to 816 with its top at y, and what stands under it. */
function table(s, c, r, y, under) {
  const wood = c.coat[r.pick(['wood', 'wood', 'base'])];
  const kind = r.pick(['drawer', 'chest', 'trestle']);
  const x = kind === 'chest' ? 300 : kind === 'trestle' ? 450 : r.pick([286, 610]);
  s.fill([[116, 594], [780, 594], [818, 614], [152, 614]], c.cast);
  onFloor(s, c.night ? c.cast : mix(c.cast, c.shade, 0.45), x, 602, under.w);
  drawAll(s, [put(under, x, 600)]);
  if (kind === 'trestle') for (const q of [214, 686]) {
    s.stroke([[q - 26, 536], [q + 26, 536]], wood[1], 9);
    s.fill([[q - 14, y + 20], [q + 2, y + 20], [q - 38, 604], [q - 52, 604]], wood[0]).fill([[q - 2, y + 20], [q + 14, y + 20], [q + 52, 604], [q + 38, 604]], wood[1]);
    s.box(q - 40, y + 22, 80, 13, wood[0]).box(q + 26, y + 22, 14, 13, wood[1]);
  } else {
    for (const [q, k] of [[126, 0], ...(kind === 'chest' ? [] : [[754, 1]])]) s.fill([[q - 13, y + 20], [q + 13, y + 20], [q + 6, 604], [q - 6, 604]], wood[k]);
    if (kind === 'chest') {
      block(s, 596, y + 18, 188, 142, wood, { side: 14 });
      for (let i = 0; i < 3; i++) s.box(610, y + 28 + i * 43, 150, 36, wood[1]).box(612, y + 30 + i * 43, 146, 32, wood[0]).box(672, y + 42 + i * 43, 26, 7, c.yellowDark, 3.5);
      s.box(604, 604, 16, 6, wood[1]).box(760, 604, 16, 6, wood[1]);
    } else { block(s, 330, y + 18, 240, 44, wood, { side: 12, edge: 4 }); s.box(342, y + 26, 210, 28, wood[1]).box(344, y + 28, 206, 24, wood[0]).box(434, y + 36, 28, 8, c.yellowDark, 4); }
  }
  s.box(84, y, 732, 24, wood[0]).box(84, y, 732, 7, wood[2]).box(84, y + 18, 732, 6, wood[1]).fill([[816, y], [826, y + 5], [826, y + 21], [816, y + 24]], wood[1]);
  return wood;
}

function lampScene(s, c, r, wish) {
  const idea = lampIdeas[wish ?? r.pick(Object.keys(lampIdeas))](c, r);
  const y = 446;
  const byCandle = r.yes(0.4);
  const dream = dreams[idea.dream];
  // the light on the wall comes from the lamp or the candle; in it, the shadow of what might be
  const [hx, tall, middle, end] = byCandle ? [396, idea.big * 0.79, 570, 790] : [418, idea.big, 664, 814];
  const clear = hx + idea.hero.w * idea.size * (idea.near ?? 0.5) + 12;
  const size = Math.min(tall / dream.h, (end - clear) / (dream.right - dream.left));
  const dx = Math.max(clear - dream.left * size, Math.min(middle - ((dream.left + dream.right) / 2) * size, end - dream.right * size));
  const tone = c.night ? c.cast : c.dark;
  s.fill(byCandle ? `M150 ${y}A333 333 0 0 1 816 ${y}Z` : [[386, 188], [606, 34], [828, 34], [828, y], [312, y], [337, 272]], c.glow);
  s.group(at(dx, y, 0, size), () => dream.d().forEach((d) => (d.width ? s.stroke(d.d, tone, d.width) : s.raw(`<path d="${d}"/>`))), { fill: tone });
  const wood = table(s, c, r, y, r.pick([basket, basket, catAsleep, suitcase])(c, r));
  // what stands on it
  const books_ = pile(c, r, { count: r.whole(2, 3), width: 128 });
  const extra = deal(r, { mug, clock, jar }, new Set(idea.uses))(c, r, { steam: false });
  const flameOn = candle(c, r, { tall: 72 });
  if (byCandle) drawAll(s, [put(extra, 134, y, 0, 0.86), put(books_, 254, y), put(flameOn, 254, y - books_.h, 0, 0.94)]);
  else { deskLamp(s, c, r, 238, y); drawAll(s, [put(books_, 150, y), put(extra, 128, y - books_.h, 0, 0.8)]); }
  s.box(hx, y, dx + Math.min(60, dream.right) * size - hx, 7, wood[1]);
  drawAll(s, [put(idea.hero, hx, y, 0, idea.size)]);
  return `A ${byCandle ? 'burning candle' : 'lamp'} on a table with ${books_.name}, ${extra.name} and, in the middle of the light, ${idea.say}.`;
}

// ---------- Scene: a corner to read in ----------

/** The big old armchair, seen from the side, facing left. `sitter` is drawn behind the near arm. */
function armchair(c, r, { sitter = null, blanket = r.yes(0.6), patch = r.yes(0.6) } = {}) {
  const [body, dark, lit] = c.coat[r.pick(['base', 'base', 'mid'])];
  const deep = body === c.base ? c.darker : c.dark;
  const pale = body === c.base ? c.light : c.pale;
  const scroll = curve(Array.from({ length: 12 }, (_, i) => [-80 + Math.cos(1.2 - i * 0.55) * (22 - 1.75 * i), 154 + Math.sin(1.2 - i * 0.55) * (22 - 1.75 * i)]));
  const throw_ = c.coat[r.pick(['paper', 'cream'])];
  const stripe = r.pick([c.light, c.yellow, c.mid]);
  return {
    name: 'an armchair', w: 300, h: 282, cast: [],
    draw: (s) => s.group(at(0, -272), () => {
      for (const [x, k] of [[-104, -1], [100, 1]]) s.fill([[x - 8, 230], [x + 14, 230], [x + 8 + k * 3, 272], [x - 3 + k * 3, 272]], c.night ? c.inkLight : c.pen);
      s.fill('M-128 146C-126 100 -84 92 -68 108L24 112V200H-116Z', deep);
      s.fill('M14 200L36 34C40 4 62 -10 94 -8C128 -6 142 14 138 46L126 180C128 206 124 226 120 240H0Z', body).fill('M94 -8C128 -6 142 14 138 46L126 180C128 206 124 226 120 240H84C96 180 106 90 108 40C109 14 104 -2 94 -8Z', dark).stroke('M40 36C44 10 62 -1 90 0', lit, 7);
      if (blanket) {
        s.fill('M54 -8C76 -16 112 -14 128 4C134 14 134 32 132 50L122 96L42 88L50 36C46 18 46 4 54 -8Z', throw_[0]).fill('M104 -12C132 -6 138 14 134 46L122 96L98 93C108 50 112 10 104 -12Z', throw_[1]);
        s.fill('M48 48L132 56L130 68L46 60ZM45 68L128 76L126 82L44 74Z', stripe).stroke('M46 90L44 104M58 91L56 105M70 92L68 106M82 94L80 107M94 95L92 108M106 96L104 109M118 97L115 110', throw_[0], 4);
      }
      s.fill('M-68 190H-124C-142 190 -148 200 -146 210C-145 222 -136 227 -122 227H-68C-60 216 -60 202 -68 190Z', lit).fill('M-68 190H-124C-142 190 -148 200 -146 210C-140 200 -132 199 -122 199H-63C-64 196 -66 193 -68 190Z', pale);
      if (sitter) s.group(at(sitter.x, sitter.y, 0, sitter.size), () => sitter.thing.draw(s));
      s.fill('M-104 148C-100 122 -62 118 -50 134L92 138C110 140 121 154 119 174L114 242H-108L-110 176Z', body).fill('M-60 226H115L114 242H-60Z', dark).stroke('M-44 137L88 141', lit, 7);
      s.fill('M-108 170H-64L-68 242H-108Z', lit).dot(-80, 154, 32, lit).stroke(scroll, dark, 5);
      if (patch) s.group(at(40, 192, -6), () => s.box(-22, -18, 46, 38, pale).stroke('M-16 -23V-13M-4 -23V-13M8 -23V-13M20 -23V-13M-16 15V25M-4 15V25M8 15V25M20 15V25M-27 -8H-17M-27 6H-17M19 -8H29M19 6H29', c.pen, 2.6));
    }),
  };
}

/** A round chair seen from the front, with somebody or something on the cushion. */
function clubChair(c, r, { sitter = null, coat = r.pick(['base', 'light', 'mid']) } = {}) {
  const [body, dark, lit] = c.coat[coat];
  const seat = coat === 'light' ? c.coat.pale : coat === 'mid' ? c.coat.light : c.coat.mid;
  return {
    name: 'an armchair', w: 272, h: 246, cast: [],
    draw(s) {
      for (const [x, k, tone] of [[-96, -10, c.wood], [96, 10, c.woodDark]]) s.fill([[x - 9, -34], [x + 9, -34], [x + 4 + k, 0], [x - 4 + k, 0]], tone);
      s.fill('M-98 -60V-176C-98 -224 -66 -246 0 -246C66 -246 98 -224 98 -176V-60Z', body).fill('M58 -60V-176C58 -216 40 -238 14 -246C72 -244 98 -222 98 -176V-60Z', dark);
      s.stroke('M-88 -168C-88 -212 -62 -234 -14 -236', lit, 6);
      for (const [x, y] of [[-48, -196], [0, -200], [44, -196], [-24, -164], [22, -164]]) s.dot(x, y, 4.5, dark);
      s.box(-90, -78, 180, 48, dark);
      block(s, -88, -112, 176, 40, seat, { r: 13, side: 22 });
      if (sitter) s.group(at(sitter.x ?? 0, -108, 0, sitter.size ?? 1), () => sitter.thing.draw(s));
      s.fill(soft(-136, -146, 54, 118, [26, 24, 8, 8]), body).fill(litEdge(-136, -146, 118, 20, 6), lit).fill(soft(-94, -146, 12, 118, [0, 12, 8, 0]), dark);
      s.fill(soft(82, -146, 54, 118, [24, 26, 8, 8]), body).fill(soft(112, -146, 24, 118, [0, 24, 8, 0]), dark);
    },
  };
}

/** A lamp that stands on the floor. `lean` is where an arc bends to; `x` is the middle of the shade, `top` and `low` its ends. */
function floorLamp(c, r, { tall = 440, kinds = ['pole', 'tripod', 'arc'], lean = -1 } = {}) {
  const kind = r.pick(kinds);
  const metal = c.night ? c.inkLight : c.ink;
  const [a, b, h] = [44, 78, 82];
  const x = kind === 'arc' ? 104 * lean : 0;
  const y = -tall;
  const hood = (p, q) => poly([[x + a * p, y], [x + a * q, y], [x + b * q, y + h], [x + b * p, y + h]]);
  return {
    name: 'a floor lamp', w: 160, h: tall, x, top: [a, y], low: [b, y + h], cast: [],
    draw(s) {
      if (kind === 'tripod') s.fill([[-6, y + h + 20], [2, y + h + 20], [-58, 0], [-67, 0]], c.wood).fill([[-2, y + h + 20], [6, y + h + 20], [67, 0], [58, 0]], c.woodDark).fill([[-4, y + h + 20], [4, y + h + 20], [10, -8], [2, -8]], c.woodDark).box(-9, y + h + 8, 18, 18, c.yellowDark, 3);
      if (kind === 'pole') s.stroke(`M0 -10V${y + h}`, metal, 7).fill('M-44 0C-40 -16 40 -16 44 0Z', metal).stroke(`M38 ${y + h}v42`, c.inkLight, 2.4).dot(38, y + h + 46, 5, c.yellowDark);
      if (kind === 'arc') s.stroke(facing(-lean, `M40 -10C52 ${n(y * 0.5)} 44 ${y - 26} -34 ${y - 30}C-74 ${y - 32} -104 ${y - 22} -104 ${y + 2}`), metal, 7).fill(`M${-40 * lean - 48} 0C${-40 * lean - 46} -17 ${-40 * lean + 46} -17 ${-40 * lean + 48} 0Z`, metal);
      s.fill(hood(-1, 1), c.yellow).fill(hood(0.5, 1), c.yellowDark).fill(hood(-1, -0.84), c.hot);
    },
  };
}

/** An open book, face down, where it was dropped. */
const dropped = (c, r) => {
  const [body, dark, lit] = c.coat[r.pick(['base', 'light', 'ink'])];
  return {
    name: 'an open book', w: 104, h: 34, cast: [],
    draw: (s) => s.fill('M-50 -4L0 -30L50 -4L46 0L0 -22L-46 0Z', c.white).fill([[-54, -6], [0, -34], [0, -26], [-52, 0]], body).fill([[0, -34], [54, -6], [52, 0], [0, -26]], dark).stroke('M-50 -8L-4 -32', lit, 3),
  };
};

/** A plant big enough to stand on the floor. */
function tree(c, r, { tall = 300 } = {}) {
  const p = pot(c, r, { wide: 96, suits: ['paper', 'cream', 'ink', 'wood', 'light'] });
  const stem = [[0, -p.h + 6], [-8, -p.h - tall * 0.3], [6, -p.h - tall * 0.56], [-2, -p.h - tall * 0.78]];
  const all = [[0.96, -8, 92], [0.8, 52, 92], [0.78, -58, 94], [0.62, 72, 98], [0.56, -76, 100], [0.4, 88, 92], [0.36, -92, 90]].map(([u, turn, l], i) => {
    const pts = along(stem, 8);
    const [x, y] = pts[Math.min(pts.length - 1, Math.round(u * (pts.length - 1)))];
    return { ...leaf(x, y, turn + r.from(-6, 6), l, 50, turn * 0.16), front: i % 2 };
  }).reverse();
  return {
    name: 'a tall plant', w: 180, h: p.h + tall, cast: [...all.map((l) => l.all), ...p.cast],
    draw(s) {
      s.stroke(curve(stem), c.woodDark, 7);
      all.forEach((l) => s.fill(l.lit, l.front ? c.mid : c.base).fill(l.dark, l.front ? c.base : c.dark));
      p.draw(s);
    },
  };
}

/** A tent made of a blanket and two broomsticks, with a lantern in it and somebody at home. */
function den(c, r) {
  const [cloth, clothDark, clothLit] = c.coat[r.pick(['base', 'light', 'mid'])];
  const mark = cloth === c.light ? [c.base, c.dark] : [c.light, c.mid];
  const who = catSitting(c, r, { look: r.pick([-1, 1]), tail: 'none' });
  // the front edge of a panel at height u (0 is the ground), and the outer one
  const edge = (side, u) => [[side * (70 - 66 * u ** 0.8), -300 * u], [side * (166 - 160 * u), -300 * u]];
  const band = (side, u, v) => { const [[a, b], [d, e]] = [edge(side, u), edge(side, v)]; return poly([a, b, e, d]); };
  const panel = (side) => joined([0, 0.25, 0.5, 0.75, 1].map((u) => edge(side, u)[0]), [[6 * side, -300], [166 * side, 0]]);
  return {
    name: 'a den made of a blanket', w: 332, h: 340, cast: [],
    draw(s) {
      s.stroke('M-14 -336L30 -240M16 -336L-30 -240', c.woodDark, 8);
      s.fill([[-90, 0], [0, -300], [90, 0]], c.yellow).fill(oval(0, -170, 36, 44), c.yellowLight);
      s.stroke('M0 -270V-192', c.woodDark, 3).box(-9, -193, 18, 6, c.woodDark, 2).box(-11, -188, 22, 26, c.white, 6).box(3, -188, 8, 26, c.cream, 4).box(-9, -163, 18, 5, c.woodDark, 2);
      s.fill(soft(-74, -20, 148, 20, [10, 10, 4, 4]), c.coat.cream[0]).fill(soft(30, -20, 44, 20, [0, 10, 4, 0]), c.coat.cream[1]);
      s.group(at(0, -16, 0, 0.7), () => who.draw(s));
      for (const side of [-1, 1]) {
        s.fill(panel(side), side < 0 ? cloth : clothDark);
        for (const [u, v] of [[0.08, 0.17], [0.36, 0.45], [0.64, 0.73]]) s.fill(band(side, u, v), mark[side < 0 ? 0 : 1]);
      }
      s.stroke([[-163, -4], [-9, -296]], clothLit, 5);
      s.stroke(line(Array.from({ length: 5 }, (_, i) => edge(-1, i / 4)[0])), clothLit, 4);
    },
  };
}

const cornerIdeas = {
  /** The cat got there first. */
  taken: (c, r) => ({
    chair: r.yes() ? armchair(c, r, { sitter: { thing: catSitting(c, r, { tail: 'none', look: -1 }), x: -12, y: 214, size: 0.92 } }) : clubChair(c, r, { sitter: { thing: catAsleep(c, r), x: 0, size: 0.96 } }),
    floor: [[dropped(c, r), 330]], say: 'a cat has taken the chair, and the book lies on the floor',
  }),
  /** The same again, for somebody smaller. */
  small(c, r) {
    const coat = r.pick(['base', 'light', 'mid']);
    const own = clubChair(c, r, { coat, sitter: { thing: catAsleep(c, r), size: 1.02 } });
    return { chair: clubChair(c, r, { coat }), chairX: 500, turns: true, floor: [[together('', 150, 136, [put(own, 0, 0, 0, 0.6)]), 742]], twice: true, say: 'next to the armchair stands a small one, with a small picture above it, and in it sleeps a cat' };
  },
  /** Who needs a chair? */
  den: (c, r) => ({ chair: den(c, r), chairX: 548, floor: [[dropped(c, r), 330]], stool: true, turns: true, say: `in the den sits a ${c.fur.name} cat with a lantern` }),
  /** Whoever it is, they look at home. */
  guest(c, r) {
    const guest = r.pick([() => cactus(c, r, { wide: 78, suits: ['paper', 'cream', 'ink'] }), () => robot(c, r), () => duck(c, r, { looks: -1 })])();
    return { chair: clubChair(c, r, { sitter: { thing: guest, size: 1.02 } }), turns: true, say: `${guest.name} has the armchair to itself` };
  },
  /** The pile that never gets smaller. */
  pile(c, r) {
    const high = pile(c, r, { count: 11, width: 124 });
    return { chair: armchair(c, r), lamps: ['pole', 'tripod'], beside: together('a very high pile of books', 124, high.h + 140, [put(high, 0, 0), put(catSitting(c, r, { look: 1, tail: 'down' }), -2, -high.h, 0, 0.8)]), say: 'the pile of books still to be read is higher than the armchair, and a cat sits on top of it' };
  },
};

function corner(s, c, r, wish) {
  const idea = cornerIdeas[wish ?? r.pick(Object.keys(cornerIdeas))](c, r);
  // chairs that look the same from both sides may stand on the left, with the lamp on the right
  const turned_ = r.yes() && Boolean(idea.turns);
  const X = (x) => (turned_ ? 900 - x : x);
  const mirror = (pts) => pts.map(([x, y]) => [X(x), y]);
  const wall = 500; // where the wall ends and the floor begins
  const light = floorLamp(c, r, { tall: 452, kinds: idea.lamps, lean: turned_ ? 1 : -1 });
  const standX = light.x ? 322 : 272;
  const [lx, ly] = [standX - Math.abs(light.x), 568];
  const [[a, top], [b, low]] = [[light.top[0], ly + light.top[1]], [light.low[0], ly + light.low[1]]];
  const [left, right] = [lx - b, lx + b];
  // the light: some of it goes up, most of it down, over the floor and as far as the chair
  s.fill([[lx - a + 4, top], [lx + a - 4, top], [lx + a + 34, 30], [lx - a - 34, 30]].map(([x, y]) => [X(x), y]), c.glow);
  s.fill(mirror([[left + 4, low], [right - 4, low], [right + 206, wall], [left - 66, wall]]), c.glow);
  s.fill(mirror([[left - 66, wall], [right + 206, wall], [right + 276, 610], [left - 92, 610]]), c.pool);
  // on the wall
  const chairX = idea.chairX ?? 540;
  const art = put(picture(c, r, { view: idea.twice ? 'cat' : undefined, wide: !idea.twice && r.yes(0.35) }), X(idea.twice ? 560 : 616), 226);
  const hung = idea.twice ? [art, put(art.thing, X(742), 372, 0, 0.6)] : [art];
  if (!idea.stool) { shadows(s, hung, c.cast, 18, 15); drawAll(s, hung); }
  // on the floor
  const side = idea.beside ?? sideTable(c, r);
  const green = idea.twice ? null : r.yes(0.7) ? tree(c, r, { tall: 250 }) : smaller(swords(c, r, { wide: 80 }), 1.35);
  const inLight = (x) => (x < right + 236 ? c.poolCast : c.cast);
  const stand = [...(green ? [[green, 770, 576, 78, 0.98]] : []), [light, standX, 568, light.x ? 96 : 118], [idea.chair, chairX, 584, idea.stool ? 300 : 236], [side, 130, 582, 116], ...(idea.floor ?? []).map(([thing, x]) => [thing, x, 600, thing.w * 0.86])];
  for (const [, x, y, w] of stand) onFloor(s, inLight(x), X(x + (light.x && x === standX ? 40 : 0)), y, w);
  drawAll(s, stand.map(([thing, x, y, , size]) => put(thing, X(x), y, 0, size)));
  return `A corner with ${list([idea.chair.name, 'a floor lamp', ...(idea.stool ? [] : [art.thing.name]), ...(green ? [green.name] : []), side.name])}; ${idea.say}.`;
}
/** A pile of books that is used as a small table. */
function sideTable(c, r, used = new Set()) {
  const [below, above] = [pile(c, r, { count: r.whole(3, 5), width: 124 }), deal(r, { mug, clock, radio }, used)(c, r)];
  return together(`${above.name} on a pile of books`, 124, below.h + above.h, [put(below, 0, 0), put(above, 0, -below.h, 0, above.w > 140 ? 0.76 : 0.9)]);
}

// ---------- Scene: two at a table ----------

/** A wooden chair from the side; whoever sits on it looks right (1) or left (-1). The seat is 122 high. */
function chair(c, r, looks, [body, dark, lit]) {
  const m = (pts) => pts.map(([x, y]) => [x * looks, y]);
  const [near, far] = looks > 0 ? [body, dark] : [dark, body];
  return {
    name: 'a chair', w: 150, h: 300, cast: [],
    draw(s) {
      s.fill(m([[-44, -112], [-34, -112], [-40, 0], [-50, 0]]), dark).fill(m([[30, -112], [40, -112], [46, 0], [37, 0]]), dark);
      s.fill(m([[-60, -118], [-47, -118], [-58, 0], [-70, 0]]), near).fill(m([[44, -118], [58, -118], [66, 0], [55, 0]]), far);
      s.stroke(m([[-60, -46], [58, -46]]), dark, 6);
      s.fill(m([[-60, -118], [-47, -118], [-66, -292], [-80, -290]]), near).fill(m([[-80, -290], [-66, -292], [-64, -270], [-78, -268]]), lit);
      s.box(-66, -134, 132, 16, body, 4).box(-62, -134, 122, 5, lit, 2.5).box(-60, -123, 122, 5, dark, 2);
    },
  };
}

/** A lamp that hangs from the ceiling over (0, 0); its mouth is at y. */
function hangingLamp(c, r, y) {
  const [body, dark, lit] = c.coat[c.wear('base', 'ink', 'light', 'yellow')];
  const dome = lathe([[13, y - 66], [34, y - 56], [62, y - 28], [72, y]]);
  return (s) => {
    s.fill([[-26, 14], [26, 14], [16, 25], [-16, 25]], c.night ? c.inkLight : c.ink).stroke(`M0 24V${y - 70}`, c.night ? c.inkLight : c.ink, 4);
    s.box(-10, y - 80, 20, 18, c.yellowDark, 3);
    turned(s, dome, [body, dark, lit], { side: 0.45, edge: 0.14 });
    s.fill(`M-28 ${y}A28 20 0 0 0 28 ${y}Z`, c.hot).box(-72, y - 6, 144, 7, dark);
  };
}

/** A house of cards, `floors` high, and one card too many. */
function cards(c, r, { floors = 3 } = {}) {
  const [step, high] = [46, 62];
  const back = c.coat[r.pick(['base', 'light'])];
  const tents = [];
  for (let f = 0; f < floors; f++) for (let i = 0; i < floors - f; i++) tents.push([(i - (floors - f - 1) / 2) * step, -f * (high + 5), f, i]);
  return {
    name: 'a house of cards', w: floors * step + 20, h: floors * (high + 5), cast: [],
    draw(s) {
      for (const [x, y, f, i] of tents) {
        const [face, edge] = (f + i) % 2 ? back : [c.white, c.shade];
        s.fill([[x, y - high], [x + 7, y - high], [x + 24, y], [x + 15, y]], (f + i) % 2 ? c.cream : back[1]);
        s.fill([[x - 6, y - high], [x + 3, y - high], [x - 12, y], [x - 23, y]], face).fill([[x - 1, y - high], [x + 3, y - high], [x - 12, y], [x - 17, y]], edge);
        if (i < floors - f - 1) s.box(x - 6, y - high - 5, step + 12, 5, c.white).box(x + step - 6, y - high - 5, 12, 5, c.cream);
      }
    },
  };
}

/** A birthday cake on a stand. */
function cake(c, r) {
  const [sponge, icing] = r.yes() ? [c.coat.base, c.coat.paper] : [c.coat.light, c.coat.base];
  const drip = [[-62, 15], [-46, 24], [-29, 13], [-12, 27], [6, 16], [24, 25], [42, 14]];
  return {
    name: 'a birthday cake', w: 150, h: 150, cast: [], light: c.night && ((s) => halo(s, c, 0, -146, 0.8)),
    draw(s) {
      const plate = lathe([[76, -34], [70, -26], [14, -20]], [[12, -8], [34, 0]]);
      turned(s, plate, c.coat.cream, { side: 0.5 }); s.box(-76, -34, 114, 5, c.white);
      block(s, -62, -92, 124, 58, sponge, { side: 28 });
      s.box(-62, -66, 96, 7, icing[2]).box(34, -66, 28, 7, icing[1]);
      s.box(-64, -98, 128, 14, icing[0], 5).box(34, -98, 30, 14, icing[1], 5);
      drip.forEach(([x, l], i) => s.box(x, -90, 15, l, i > 4 ? icing[1] : icing[0], 7.5));
      for (const x of [-44, 40]) s.dot(x, -106, 8.5, c.yellow).fill(crescent(x, -106, 8.5, 5), c.yellowDark);
      block(s, -5, -128, 10, 32, [c.white, c.shade, c.white], { side: 4, edge: 0 }); s.stroke('M-5 -120l10 -5M-5 -110l10 -5', c.light, 3);
      flame(s, c, 0, -128);
    },
  };
}

/** A paper hat with a pompom, for whoever stands under (0, 0). */
const partyHat = (s, c, [body, dark]) => s.fill([[-20, 4], [0, -46], [20, 4]], body).fill([[0, -46], [20, 4], [7, 4]], dark).stroke('M-14 -8L10 -18M-17 2L15 -8', c.white, 4).dot(0, -47, 7, c.yellow);

/** Who may sit opposite the cat. `top` is where a hat would go. */
const guests = {
  robot: (c, r) => ({ who: robot(c, r), top: [0, -134, 0], label: 'a tin robot' }),
  cactus(c, r) { const who = cactus(c, r, { wide: 78 }); return { who, top: [0, -who.h + 12, 0], label: who.name }; },
  duck(c, r) { const [below, above] = [pile(c, r, { count: 3, width: 112 }), duck(c, r, { looks: -1 })]; return { who: together('', 112, below.h + 76, [put(below, 0, 0), put(above, 0, -below.h, 0, 1.12)]), top: [-16, -below.h - 80, -8], label: 'a rubber duck on a pile of books' }; },
  cat: (c, r) => ({ who: catWatching(c.guest, r, { looks: -1 }), top: [-2, -160, -8], label: `a ${c.guest.fur.name} cat` }),
};

const tableIdeas = {
  /** Mate in three, or in four. */
  chess: (c, r) => ({
    say: 'play chess',
    on(s, y) {
      s.box(-84, y - 12, 168, 12, c.wood, 2).box(56, y - 12, 28, 12, c.woodDark, 2);
      for (let i = 0; i < 8; i++) s.box(-76 + i * 19, y - 12, 19, 4, i % 2 ? c.white : c.pen);
      const men = [['cream', 'pawn'], ['cream', 'king'], ['ink', 'pawn'], ['cream', 'knight'], ['ink', 'queen'], ['ink', 'rook']];
      drawAll(s, men.map(([suit, piece], i) => put(chess(c, r, { suit, piece }), -66 + i * 26.5, y - 12, 0, 0.5)));
      drawAll(s, [put(chess(c, r, { suit: 'ink', piece: 'pawn' }), -106, y, 0, 0.5), put(chess(c, r, { suit: 'cream', piece: 'bishop' }), 104, y, 0, 0.5)]);
    },
  }),
  /** Somebody has to pour. */
  tea: (c, r) => ({
    say: 'have tea together',
    on: (s, y) => drawAll(s, [put(teapot(c, r, { side: 1, steam: false }), -8, y, 0, 0.92), put(mug(c, r, { steam: true }), -106, y, 0, 0.62), put(mug(c, r, { steam: true }), 106, y, 0, 0.62)]),
  }),
  /** One more floor and it is a record. */
  cards: (c, r) => ({ say: 'have built a house of cards and hold their breath', on: (s, y) => drawAll(s, [put(cards(c, r, { floors: 3 }), 0, y)]) }),
  /** Many happy returns. */
  birthday: (c, r) => ({ say: 'celebrate a birthday, with paper hats and a cake', hats: true, on: (s, y) => { const p = [put(cake(c, r), 0, y)]; lights(s, p); drawAll(s, p); } }),
};

function pair(s, c, r, wish) {
  const guest = guests[r.pick(Object.keys(guests))](c, r);
  const idea = tableIdeas[wish ?? r.pick(Object.keys(tableIdeas))](c, r);
  const [top, wall, mouth] = [404, 528, 152]; // the table, the edge of the floor, the lamp
  const lamp_ = hangingLamp(c, r, mouth);
  const wide = (y) => 74 + (y - mouth) * 0.58;
  s.fill([[450 - 70, mouth], [450 + 70, mouth], [450 + wide(wall), wall], [450 - wide(wall), wall]], c.glow);
  s.fill([[450 - wide(wall), wall], [450 + wide(wall), wall], [450 + wide(616), 614], [450 - wide(616), 614]], c.pool);
  s.group(at(450, 0), () => lamp_(s));
  const suit = c.coat[r.pick(['wood', 'wood', 'base', 'ink'])];
  const [cx, floor] = [262, 600];
  for (const x of [cx, 900 - cx]) onFloor(s, c.poolCast, x, floor, 140);
  onFloor(s, c.poolCast, 450, floor, 150);
  const cat = catWatching(c, r, { looks: 1 });
  const seated = [[chair(c, r, 1, suit), cx, cat, [2, -160, 8]], [chair(c, r, -1, suit), 900 - cx, guest.who, guest.top]];
  const hats = r.mix([c.coat.base, c.coat.light]);
  seated.forEach(([seat, x, who, [hx, hy, turn]], i) => {
    drawAll(s, [put(seat, x, floor), put(who, x, floor - 134)]);
    if (idea.hats) s.group(at(x + hx, floor - 134 + hy, turn), () => partyHat(s, c, hats[i]));
  });
  // the table: a round one on one leg, sometimes with a cloth
  const wood = c.coat[r.pick(['wood', 'wood', 'light'])];
  const cloth = r.yes(0.45) ? c.coat[c.wear('paper', 'light', 'base')] : null;
  s.fill('M438 420H462L466 560C470 580 494 590 516 592V600H384V592C406 590 430 580 434 560Z', wood[0]).fill('M454 420H462L466 560C470 580 494 590 516 592V600H472C462 590 456 580 456 560Z', wood[1]);
  if (!cloth) s.box(318, top, 264, 17, wood[0], 6).box(322, top, 240, 6, wood[2], 3).box(322, top + 12, 256, 5, wood[1], 2.5);
  else {
    const hem = Array.from({ length: 9 }, (_, i) => [312 + i * 34.5, top + (i % 2 ? 78 : 66)]);
    s.fill(joined([[320, top - 1], [580, top - 1]], [...hem].reverse()), cloth[0]);
    for (const i of [1, 3, 5, 7]) s.fill([[320 + (260 * i) / 8 + 6, top + 8], [316 + i * 34.5 + 14, top + 71], [316 + i * 34.5 - 2, top + 76]], cloth[1]);
    s.box(320, top - 1, 260, 5, cloth[2]);
  }
  s.group(at(450, 0), () => idea.on(s, top));
  return `A ${c.fur.name} cat and ${guest.label} sit at a round table under a hanging lamp and ${idea.say}.`;
}

// ---------- Scene: a fireplace ----------

/** A sock, hanging down from (0, 0); its toe points right. */
const sock = (s, [body, dark, lit]) => s.fill('M-13 0H13V44C13 52 18 54 28 58C36 62 34 74 24 74H2C-10 74 -13 66 -13 56Z', body)
  .fill('M5 0H13V44C13 52 18 54 28 58C36 62 34 74 24 74H12C22 68 8 60 5 50Z', dark).box(-13, 0, 18, 9, lit).box(-13, 17, 26, 6, lit).box(-13, 29, 26, 6, lit);

/** Logs with flames, about 200 wide, standing on (0, 0). */
function fire(s, c) {
  const tongue = (k, lean) => `M${n(-70 * k)} 0C${n(-94 * k)} ${n(-52 * k)} ${n(-50 * k)} ${n(-72 * k)} ${n((-60 + lean) * k)} ${n(-116 * k)}C${n(-32 * k)} ${n(-100 * k)} ${n(-30 * k)} ${n(-76 * k)} ${n(-24 * k)} ${n(-64 * k)}C${n(-20 * k)} ${n(-104 * k)} ${n(2 * k)} ${n(-122 * k)} ${n((-6 + lean) * k)} ${n(-164 * k)}C${n(26 * k)} ${n(-138 * k)} ${n(24 * k)} ${n(-98 * k)} ${n(27 * k)} ${n(-74 * k)}C${n(36 * k)} ${n(-84 * k)} ${n(38 * k)} ${n(-98 * k)} ${n((35 + lean) * k)} ${n(-112 * k)}C${n(62 * k)} ${n(-88 * k)} ${n(88 * k)} ${n(-40 * k)} ${n(68 * k)} 0Z`;
  s.group(at(0, -16), () => s.fill(tongue(1, 0), c.amber).fill(tongue(0.76, 6), c.yellow).fill(tongue(0.44, -4), c.hot));
  const log = (x, y, w, turn) => s.group(at(x, y, turn), () => s.box(-w / 2, -13, w, 26, c.woodDark, 13).box(-w / 2 + 8, -13, w - 26, 9, c.wood, 4.5).dot(w / 2 - 12, 0, 13, c.woodLight).dot(w / 2 - 12, 0, 7, c.wood).dot(w / 2 - 12, 0, 3, c.woodLight));
  log(-22, -13, 168, 0); log(34, -15, 150, -9); log(4, -35, 146, 7);
}

/** A basket with logs in it. */
function logs(c, r) {
  const [body, dark, lit] = c.coat[r.pick(['wood', 'ink', 'light'])];
  const ends = [[-34, -84, 21], [8, -88, 23], [42, -80, 17], [-12, -118, 20], [24, -118, 16]];
  return {
    name: 'a basket of firewood', w: 124, h: 138, cast: [],
    draw(s) {
      for (const [x, y, q] of ends) s.dot(x, y, q, c.woodDark).dot(x - 1, y - 1, q - 4, c.woodLight).stroke(oval(x - 1, y - 1, q - 9) + oval(x - 1, y - 1, q - 14), c.wood, 2.4);
      s.fill([[-60, -80], [60, -80], [48, 0], [-48, 0]], body).fill([[34, -80], [60, -80], [48, 0], [28, 0]], dark);
      s.stroke('M-52 -56H34M-50 -38H32M-47 -20H30', dark, 4).stroke('M-36 -72V-6M-14 -72V-6M8 -72V-6', lit, 4).box(-63, -84, 96, 10, lit, 3).box(33, -84, 30, 10, body, 3);
    },
  };
}

const hearthIdeas = {
  /** Warm, fed and famous. */
  portrait: (c, r) => ({ view: 'cat', front: [[catAsleep(c, r), 450]], say: 'a cat sleeps in front of the fire, right under its own portrait' }),
  /** Wash day. */
  socks(c, r) {
    const pairs = r.mix(['base', 'ink', 'yellow', 'light', 'cream']);
    return { over: (s, y) => { s.stroke(curve(sag([252, y], [648, y], 9, 4)), c.inkLight, 3); pairs.forEach((k, i) => s.group(at(292 + i * 78, y + [5, 8, 9, 8, 5][i], r.from(-5, 5)), () => { sock(s, c.coat[k]); s.box(-3, -8, 6, 16, c.woodLight); })); }, front: [], say: 'five socks hang from the mantelpiece to dry, and not two of them match' };
  },
  /** Tea is at five. */
  toast(c, r) {
    const cook = robot(c, r);
    return {
      front: [[cook, 652]], say: 'a tin robot is toasting a slice of bread',
      after(s, y) {
        s.stroke(`M600 ${y - 62}L488 ${y - 88}`, c.inkLight, 5);
        s.group(at(474, y - 91, 13), () => s.fill('M-24 22V-10C-32 -14 -30 -27 -18 -27H14C26 -27 28 -14 20 -10V22Z', c.woodLight).fill('M-19 17V-13C-24 -16 -22 -22 -16 -22H11C18 -22 20 -16 15 -13V17Z', c.white).fill('M8 -22H11C18 -22 20 -16 15 -13V17H6Z', c.cream));
        s.stroke(`M620 ${y - 66}C612 ${y - 60} 606 ${y - 60} 600 ${y - 62}`, c.shade, 10);
      },
    };
  },
  /** It comes from the desert, after all. */
  scarf(c, r) {
    const p = pot(c, r, { wide: 84, suits: ['paper', 'light', 'cream', 'wood'] });
    const [yarn, yarnDark, yarnLit] = c.coat[c.spark('pale')];
    const y = -p.h + 8;
    const chilly = {
      name: 'a cactus in a scarf', w: 110, h: p.h + 140, cast: [],
      draw(s) {
        s.stroke(`M-14 ${y - 44}H-32Q-42 ${y - 44} -42 ${y - 54}v-20M14 ${y - 34}H32Q42 ${y - 34} 42 ${y - 44}v-16`, c.mid, 24);
        s.fill(soft(-25, y - 138, 50, 138, [25, 25, 0, 0]), c.mid).fill(soft(7, y - 136, 18, 136, [0, 18, 0, 0]), c.base);
        s.stroke(`M-12 ${y - 124}l5 5M-7 ${y - 124}l-5 5M2 ${y - 112}l5 5M7 ${y - 112}l-5 5M-14 ${y - 58}l5 5M-9 ${y - 58}l-5 5M0 ${y - 30}l5 5M5 ${y - 30}l-5 5`, c.pale, 2.4);
        s.box(-30, y - 98, 60, 24, yarn, 11).fill(soft(8, y - 98, 22, 24, [0, 11, 11, 0]), yarnDark);
        s.fill([[4, y - 82], [26, y - 80], [32, y - 24], [8, y - 24]], yarn).fill([[18, y - 81], [26, y - 80], [32, y - 24], [22, y - 24]], yarnDark).stroke(`M11 ${y - 24}v9M18 ${y - 24}v9M25 ${y - 24}v9`, yarn, 3.4);
        s.stroke(`M-16 ${y - 98}v24M-4 ${y - 98}v24M7 ${y - 60}h22M8 ${y - 44}h23`, yarnLit, 4);
        p.draw(s);
      },
    };
    return { front: [[chilly, 632]], say: 'a cactus with a scarf has moved up close to the fire' };
  },
};

function hearth(s, c, r, wish) {
  const idea = hearthIdeas[wish ?? r.pick(Object.keys(hearthIdeas))](c, r);
  const [y, floor] = [262, 592]; // the mantelpiece and the floor
  const [body, dark, lit] = c.coat[r.pick(['paper', 'paper', 'base', 'wood', 'light'])];
  const arched = r.yes();
  const [x0, x1] = [196, 704];
  // on the wall and on the mantelpiece
  const hung = [put(picture(c, r, { view: idea.view ?? r.pick(['hills', 'peak', 'boat', 'shapes', 'sprig']), wide: r.yes(0.4), big: 1.14 }), 450, y - 30)];
  const small = (k) => { const thing = THINGS[k](c, r); return smaller(thing, Math.min(0.92, 166 / thing.h)); };
  const [low, high] = [r.mix(['clock', 'mug', 'duck', 'snowGlobe', 'paperBoat', 'cassette']), r.mix(['candle', 'swords', 'flowers', 'globe', 'hourglass', 'trophy', 'cactus', 'jar'])];
  const [left, right] = [spread([small(high[0]), small(low[0])], x0 + 12, 372, y), spread([small(low[1]), small(high[1])], 530, x1 - 12, y)];
  const row = [...left, ...right];
  lights(s, row);
  shadows(s, [...hung, ...row], c.cast, 22, 18);
  s.group(at(26, 20), () => s.box(x0, y, x1 - x0, 24, c.cast).box(224, y + 20, 452, floor - y - 20, c.cast));
  drawAll(s, hung);
  // the fireplace
  const [a, b, top] = [292, 608, 352];
  s.box(224, y + 30, 452, floor - y - 30, body).box(224, y + 30, 6, floor - y - 30, lit).box(662, y + 30, 14, floor - y - 30, dark);
  const mouth = arched ? `M${a} ${floor}V${top + 62}Q450 ${top - 34} ${b} ${top + 62}V${floor}Z` : `M${a} ${floor}V${top}H${b}V${floor}Z`;
  s.stroke(mouth, dark, 18, { 'stroke-linejoin': 'miter', 'stroke-linecap': 'butt' }).fill(mouth, c.night ? c.poolCast : c.pen);
  const bricks_ = [0, 1, 2, 3, 4].map((i) => `M${a + 8} ${floor - 44 - i * 34}H${b - 8}`).join('') + [0, 1, 2, 3, 4].map((i) => [0, 1, 2, 3, 4].map((k) => `M${a + 30 + k * 62 + (i % 2) * 30} ${floor - 44 - i * 34}v${i ? 34 : 44}`).join('')).join('');
  s.stroke(bricks_, c.night ? mix(c.poolCast, c.cast, 0.35) : mix(c.pen, c.inkLight, 0.55), 3, { 'stroke-linecap': 'butt' });
  s.group(at(450, floor), () => fire(s, c));
  for (const x of [240, 624]) s.box(x, top + 26, 34, floor - top - 52, dark).box(x + 3, top + 29, 31, floor - top - 55, body);
  s.box(210, y + 22, 480, 12, dark).box(x0, y, x1 - x0, 24, body).box(x0, y, x1 - x0, 7, lit).box(x0, y + 18, x1 - x0, 6, dark);
  idea.over?.(s, y + 30);
  drawAll(s, row);
  // the floor in front of it, lit by the fire
  s.box(184, floor, 532, 14, c.coat.cream[0]).box(184, floor, 532, 5, c.coat.cream[2]).box(184, floor + 9, 532, 5, c.coat.cream[1]);
  s.fill([[276, floor + 14], [624, floor + 14], [672, floor + 38], [228, floor + 38]], c.pool);
  const beside = [[r.yes() ? sideTable(c, r, new Set([...low.slice(0, 2), ...high.slice(0, 2)])) : ((plant) => smaller(plant, Math.min(0.9, 184 / plant.w)))(r.pick([fern, leafy, coins])(c, r, { wide: 92 })), 126], [logs(c, r), 776]];
  for (const [thing, x] of beside) onFloor(s, c.cast, x, floor + 16, thing.w * 0.8);
  drawAll(s, beside.map(([thing, x]) => put(thing, x, floor + 16)));
  for (const [thing, x] of idea.front) s.fill([[x - thing.w * 0.4, floor + 29], [x + thing.w * 0.42, floor + 29], [x + thing.w * 0.42 + 18, floor + 40], [x - thing.w * 0.4 + 18, floor + 40]], c.poolCast);
  drawAll(s, idea.front.map(([thing, x]) => put(thing, x, floor + 32)));
  idea.after?.(s, floor + 32);
  return `A fireplace with ${list([...left, ...right].map((p) => p.thing.name))} on the mantelpiece and ${hung[0].thing.name} above it; ${idea.say}.`;
}

// ---------- Scene: moving day ----------

/** What is stamped on a cardboard box: this side up, fragile, keep dry, or a heart. */
const stamps = {
  up: 'M-20 20H20M-11 12V-14M-19 -6L-11 -15L-3 -6M11 12V-14M3 -6L11 -15L19 -6',
  glass: 'M-13 -20H13C13 -4 8 2 0 2C-8 2 -13 -4 -13 -20ZM0 2V18M-10 19H10',
  rain: 'M-20 2A20 18 0 0 1 20 2ZM0 2V14A5 5 0 0 0 10 14',
  heart: 'M0 16C-26 -2 -18 -20 -8 -18C-3 -17 0 -12 0 -9C0 -12 3 -17 8 -18C18 -20 26 -2 0 16Z',
};
/** A cardboard box w by h. With `inside` it is open: a list of [thing, x, how deep, turn, size]. */
function carton(c, r, { w, h, inside = null, stamp = null, over = null, hole = null }) {
  const [body, dark, lit] = c.coat.card;
  const x = -w / 2;
  return {
    name: 'a cardboard box', w, h, cast: [poly([[x, 0], [x, -h], [-x, -h], [-x, 0]])],
    draw(s) {
      if (inside) {
        s.fill([[x + 4, -h], [x + 18, -h - 22], [-x - 18, -h - 22], [-x - 4, -h]], c.woodDark);
        drawAll(s, inside.map(([thing, tx, deep, turn = 0, size = 1]) => put(thing, tx, -h + deep, turn, size)));
      }
      block(s, x, -h, w, h, [body, dark, lit], { side: Math.min(34, w * 0.18) });
      if (stamp) s.group(at(x + w * 0.4, -h * 0.4, over ? 180 : 0, h > 120 ? 1.15 : 0.9), () => s.stroke(stamps[stamp], c.woodDark, 5));
      if (hole) { const [hx, hy] = [-w * 0.06, -h * 0.62]; s.box(hx - 40, hy - 16, 80, 32, c.pen, 16); hole(s, hx, hy); }
      if (inside) { // the flaps
        s.box(x, -h + 26, w - 26, 5, dark).fill([[x, -h], [-x, -h], [-x + 6, -h + 27], [x - 6, -h + 27]], lit).fill([[-x - 26, -h], [-x, -h], [-x + 6, -h + 27], [-x - 24, -h + 27]], body);
        s.fill([[x, -h], [x - 32, -h - 20], [x - 38, -h - 12], [x, -h + 9]], body).fill([[-x, -h], [-x + 32, -h - 20], [-x + 38, -h - 12], [-x, -h + 9]], dark);
      } else s.box(-14, -h, 28, 34, c.paper).box(-14, -h, 28, 5, c.white);
    },
  };
}

/** A carpet, rolled up and standing on its end. */
function carpet(c, r) {
  const [body, dark, lit] = c.coat[c.wear('base', 'light', 'mid')];
  const h = r.whole(300, 330);
  const [mark, markDark] = c.coat[r.pick(['cream', 'pale'])];
  return {
    name: 'a rolled-up carpet', w: 66, h, cast: [soft(-31, -h, 62, h, [12, 12, 4, 4])],
    draw(s) {
      s.box(-31, -h + 6, 62, h - 6, body).box(-31, -h + 6, 6, h - 6, lit).box(9, -h + 6, 22, h - 6, dark);
      for (const y of [-h + 34, -h * 0.56, -58]) s.box(-31, y, 40, 9, mark).box(9, y, 22, 9, markDark).box(-31, y + 15, 40, 4, mark).box(9, y + 15, 22, 4, markDark);
      s.fill(oval(0, -h + 6, 31, 10), lit).stroke(`M20 ${-h + 7}C16 ${-h + 13} -18 ${-h + 13} -20 ${-h + 6}C-18 ${-h} 10 ${-h} 11 ${-h + 6}C8 ${-h + 9} -6 ${-h + 9} -7 ${-h + 6}`, dark, 3);
      s.fill(soft(-34, -h * 0.72, 68, 9, [3, 3, 3, 3]), c.wood);
    },
  };
}

const boxIdeas = {
  /** There is always one box too few. */
  cat(c, r) {
    return { small: carton(c, r, { w: 138, h: 74, inside: [[catSitting(c, r, { tail: 'none', look: -1 }), 0, 62]] }), say: 'and in the smallest box sits a cat' };
  },
  /** Somebody has packed somebody. */
  eyes(c, r) {
    return {
      small: together('a teapot', 150, 116, [put(teapot(c, r, { steam: false }), 0, 0, 0, 0.8)]), say: 'and out of the handle hole of one of them look two eyes',
      hole: (s, x, y) => s.fill(oval(x - 15, y, 10) + oval(x + 15, y, 10), c.yellow).fill(oval(x - 12, y, 3.4, 8) + oval(x + 18, y, 3.4, 8), c.pen),
    };
  },
  /** He wants to come too. */
  robot(c, r) {
    return { small: carton(c, r, { w: 146, h: 96, inside: [[robot(c, r), 0, 68]], stamp: 'glass' }), say: 'and in one of them stands a tin robot, ready to go' };
  },
};

function boxes(s, c, r, wish) {
  c.coat.card = [c.woodLight, c.wood, mix(c.woodLight, c.white, 0.4)];
  const idea = boxIdeas[wish ?? r.pick(Object.keys(boxIdeas))](c, r);
  const floor = 588;
  const used = new Set();
  const tall = [1, 2].map(() => deal(r, { leafy, gramophone, lamp, globe, swords, bonsai, trophy, coins }, used)(c, r, { on: false }));
  const [roll, art] = [carpet(c, r), picture(c, r, { wide: r.yes() })];
  const big = carton(c, r, { w: 262, h: 176, stamp: r.pick(['up', 'rain', 'heart']), inside: tall.map((thing, i) => [thing, i ? 54 : -52, 28, i ? 5 : -4, Math.min(1, 150 / thing.w, 184 / thing.h)]) });
  const [low, upper] = [carton(c, r, { w: 216, h: 148, stamp: idea.hole ? null : 'glass', hole: idea.hole }), carton(c, r, { w: 168, h: 104, stamp: 'up', over: true })];
  const top = deal(r, { telephone, cactus, clock, radio, trophy, headphones, television }, used)(c, r);
  // a pale patch on the wall where the picture used to hang; the picture stands on the floor
  const patch = [512 - art.w / 2, 58, art.w, art.h];
  s.box(...patch, c.night ? '#2a251d' : '#faf6ee').stroke(poly([[patch[0], 58], [patch[0] + art.w, 58], [patch[0] + art.w, 58 + art.h], [patch[0], 58 + art.h]]), c.night ? '#2f2a21' : '#e9e0d0', 4, { 'stroke-linejoin': 'miter' });
  s.stroke('M512 40v9', c.night ? c.inkLight : c.ink, 4).dot(512, 40, 4.5, c.night ? c.inkLight : c.ink);
  const row = [
    put(roll, 648, floor, 7), put(art, 372, floor - 4, -5, 1), put(big, 218, floor), put(low, 528, floor), put(upper, 540, floor - 148), put(top, 536, floor - 252, 0, Math.min(0.94, 150 / top.h)), put(idea.small, 722, floor + 6),
  ];
  s.fill([[80, floor - 3], [800, floor - 3], [846, floor + 18], [126, floor + 18]], c.cast);
  shadows(s, [row[0], ...row.slice(3, 6)], c.cast, 22, 18);
  drawAll(s, row);
  return `Moving day: cardboard boxes with ${list(tall.map((t_) => t_.name))}, ${top.name} on top of the pile, a pale patch on the wall where a picture hung, ${idea.say}.`;
}

const THINGS = { books, pile, mug, leafy, swords, coins, cactus, fern, teapot, clock, camera, candle, radio, globe, hourglass, cassette, trophy, picture, telephone, controller, headphones, fishbowl, paperBoat, chess, telescope, lamp, jar, notebook, flowers, bonsai, dolls, bottle, typewriter, duck, wateringCan, gramophone, snowGlobe, fruit, suitcase, robot, television, catAsleep, catSitting, catWatching, catLeaping };

const SCENES = { shelf, leap, window: windowScene, lamp: lampScene, corner, pair, hearth, boxes };
/** How many drawings in a hundred show each scene: the ones with more ideas come up more often. */
const OFTEN = { shelf: 22, leap: 4, window: 17, lamp: 15, corner: 13, pair: 12, hearth: 10, boxes: 7 };
const scene = (r) => { let ticket = r.whole(1, 100); return Object.keys(OFTEN).find((k) => (ticket -= OFTEN[k]) <= 0); };

export function still({ seed, color, night = false }) {
  const [c, r, s] = [inks(color, night), chance(seed), sheet(W, H)];
  wardrobe(c, r);
  const alt = SCENES[scene(r)](s, c, r);
  return { svg: s.svg(), w: W, h: H, alt };
}
