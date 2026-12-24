/**
 * "The article, taken apart": the white technical drawing on the opening page of a Tech write-up.
 * Every heading of the article becomes one numbered part of an imaginary machine.
 */
import { chance, clockwise, curve, line, mix, n, poly, sheet, CREAM } from './kit.js';

const WIDE = 900;
const HIGH = 1200;
const EDGE = 36; // free space along the page's edge
const MOST = 7; // more headings than this are not drawn

// ---------- Colours ----------

/** The page's colour, lighter and darker tints of it, and white. */
function inksOf(base) {
  const up = (part) => mix(base, CREAM, part);
  const down = (part) => mix(base, '#000000', part);
  return { base, white: CREAM, t1: up(0.1), t2: up(0.2), t3: up(0.34), pale: up(0.54), milk: up(0.78), d1: down(0.14), d2: down(0.27), d3: down(0.4) };
}

// ---------- Words ----------

const GLYPH = 0.6; // the width of one character, as part of its size
const LEAD = 1.2; // from one line of text to the next

const safe = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** Words that say nothing at the end of a shortened heading. */
const WEAK = new Set(
  `a an the and or but not nor so as if of to in on at by for from with into over than that this these those which who
  is are was were be been it its my your our their do does did can could will would only very more while when where how
  what why around about without through between after before became become`.split(/\s+/),
);

/** The first words of a heading with "…" after them. */
function shortened(words) {
  const kept = [...words];
  while (kept.length > 1 && WEAK.has(kept[kept.length - 1].toLowerCase().replace(/[^a-z]/g, ''))) kept.pop();
  return `${kept.join(' ').replace(/[\s,;:.–—-]+$/, '')}…`;
}

/** The same text with every word that is longer than a line cut short. */
const fitted = (text, chars) => text.split(' ').map((w) => (w.length > chars ? `${w.slice(0, Math.max(1, chars - 1))}…` : w)).join(' ');

/** The same text, cut short at a word so that it takes no more than `most` lines of `chars` characters. */
function trimmed(text, chars, most) {
  const whole = fitted(text, chars);
  if (linesOf(whole, chars).length <= most) return whole;
  const words = whole.replace(/…$/, '').split(' ');
  do words.pop(); while (words.length > 1 && linesOf(shortened(words), chars).length > most);
  return fitted(shortened(words), chars);
}

/** A heading the way a drawing office writes it: capitals, no numbering, no closing colon, not too long. */
function wording(heading) {
  let text = String(heading ?? '').replace(/\s+/g, ' ').trim().replace(/^\(?\d{1,2}(?:[.):]|\s[–—-])\s+/, '').replace(/\s*:$/, '');
  text = fitted(text, 24);
  if (text.length > 50) {
    // about 42 is the rule; one more word may stay when it makes the heading complete
    const words = text.split(' ');
    while (words.length > 1 && words.join(' ').length > 42) words.pop();
    text = shortened(words);
  }
  return text.toUpperCase();
}

/** The lines a text falls into when a line holds `chars` characters. */
function linesOf(text, chars) {
  const lines = [''];
  for (const word of text.split(' ')) {
    const last = lines[lines.length - 1];
    if (last && last.length + 1 + word.length > chars) lines.push(word); else lines[lines.length - 1] = last ? `${last} ${word}` : word;
  }
  return lines;
}

/** The narrowest block that needs no more lines than a block of `chars` characters: { chars, lines }. */
function block(text, chars) {
  const longest = Math.max(...text.split(' ').map((w) => w.length));
  const lines = linesOf(text, Math.max(chars, longest)).length;
  let c = longest;
  while (linesOf(text, c).length > lines) c++;
  return { chars: c, lines };
}

// ---------- The pen ----------

const thin = 1.5;
const mid = 2;
const bold = 3;

/** Draws paths. Lines of the same kind that follow each other become one path, which keeps the drawing small. */
function penOf(ink) {
  const s = sheet(WIDE, HIGH);
  let held = null;
  const flush = () => { if (held) s.raw(`<path d="${held.d}"${held.look}/>`); held = null; };
  const text = (d, shape = poly) => (typeof d === 'string' ? d : !d.length ? '' : typeof d[0] === 'string' ? d.join('') : shape(d));
  const put = (d, look, joins) => {
    if (!d) return;
    if (joins && held?.look === look) { held.d += d; return; }
    flush();
    held = { d, look };
  };
  s.raw(`<g fill="none" stroke="${ink.white}" stroke-linecap="round" stroke-linejoin="round">`);
  return {
    /** A filled shape with an outline. */
    face: (d, fill, width = mid, colour) => put(text(d), ` fill="${fill}"${colour ? ` stroke="${colour}"` : ''} stroke-width="${width}"`),
    /** A filled shape without an outline. */
    flat: (d, fill) => put(text(d), ` fill="${fill}" stroke="none"`),
    /** A line, or many. */
    line: (d, width = thin, colour = ink.white, dash = '') =>
      put(text(d, line), `${colour === ink.white ? '' : ` stroke="${colour}"`} stroke-width="${width}"${dash ? ` stroke-dasharray="${dash}"` : ''}`, true),
    /** Anything else. */
    raw: (svg) => { flush(); s.raw(svg); },
    svg: () => {
      flush();
      s.raw('</g>');
      return s.svg();
    },
  };
}

// ---------- Space: seen from above, without perspective ----------

const rad = (degrees) => (degrees * Math.PI) / 180;
const n3 = (v) => String(Math.round(v * 1000) / 1000);
const cross = (a, b) => a[0] * b[1] - a[1] * b[0];

/**
 * The three ways a part can lie in space: flat on the ground, or upright and turned to the right or to the left.
 * Across the part run u and v, out of it comes w. `su` and `sv` say which of its side walls can be seen, `cast` where
 * shadows on it fall. At 30 degrees this is the usual isometric view; a smaller angle looks at things from lower down.
 */
function spaceOf(degrees = 30) {
  const [c, s] = [Math.cos(rad(degrees)), Math.sin(rad(degrees))];
  return {
    c,
    s,
    flat: { U: [c, s], V: [-c, s], N: [0, -1], su: 1, sv: 1, cast: [0.62, -0.18] },
    right: { U: [c, -s], V: [0, 1], N: [c, s], su: -1, sv: -1, cast: [-0.3, 0.55] },
    left: { U: [c, s], V: [0, 1], N: [-c, s], su: 1, sv: -1, cast: [0.3, 0.55] },
  };
}

/** The outline around a few points. */
function hull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => {
    const out = [];
    for (const q of list) {
      while (out.length > 1 && turn(out[out.length - 2], out[out.length - 1], q) <= 0) out.pop();
      out.push(q);
    }
    return out.slice(0, -1);
  };
  return [...half(p), ...half(p.reverse())];
}

const inside = ([x, y], shape) =>
  shape.reduce((odd, [x1, y1], i) => {
    const [x2, y2] = shape[(i + 1) % shape.length];
    return y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1 ? !odd : odd;
  }, false);
const meet = ([a, b], [c, d]) => {
  const side = (p, q, o) => (q[0] - p[0]) * (o[1] - p[1]) - (q[1] - p[1]) * (o[0] - p[0]);
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
};
const edgesOf = (shape) => shape.map((p, i) => [p, shape[(i + 1) % shape.length]]);
const cornersOf = ({ x, y, w, h }) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const boxesMeet = (a, b, gap = 0, aside = gap) => a.x < b.x + b.w + aside && b.x < a.x + a.w + aside && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;
/** Does a box touch a shape? */
const touches = (box, shape) => {
  const c = cornersOf(box);
  return (
    c.some((p) => inside(p, shape)) || shape.some(([x, y]) => x > box.x && x < box.x + box.w && y > box.y && y < box.y + box.h) ||
    edgesOf(c).some((e) => edgesOf(shape).some((g) => meet(e, g)))
  );
};

/** A place in space with its own u, v and w, and everything that can be drawn there. A solid's tones are [front, v side, u side]. */
function placeOf(pen, space, way, [ox, oy]) {
  const { U, V, N, su, sv, cast } = space[way];
  const at = (u, v, w = 0) => [ox + u * U[0] + v * V[0] + w * N[0], oy + u * U[1] + v * V[1] + w * N[1]];
  const p = (u, v, w) => at(u, v, w).map(n).join(' ');
  // a circle in this plane looks like an ellipse: how wide, how high, how much turned
  const [e, g, h, k] = [(U[0] + V[1]) / 2, (U[0] - V[1]) / 2, (U[1] + V[0]) / 2, (U[1] - V[0]) / 2];
  const [wide, high] = [Math.hypot(e, k) + Math.hypot(g, h), Math.abs(Math.hypot(e, k) - Math.hypot(g, h))];
  const tilt = n((Math.atan2(h, g) + Math.atan2(k, e)) * (90 / Math.PI));
  const ellipse = (r) => `${n(r * wide)} ${n(r * high)} ${tilt}`;
  const on = (u, v, r, w, t) => p(u + r * Math.cos(t), v + r * Math.sin(t), w);
  /** The rest of a circle's line: to angle t (in the plane), the short or the long way round. */
  const arc = (u, v, r, w, t, long = 0, sweep = 1) => `A${ellipse(r)} ${long} ${sweep} ${on(u, v, r, w, t)}`;
  const area = (pts, w = 0) => `M${pts.map(([u, v]) => p(u, v, w)).join('L')}Z`;
  // round walls end where their outline runs along w: at `edgeU` on the u side, at `edgeV` on the v side, around `front`
  const front = Math.atan2(sv, su);
  let edgeU = Math.atan2(cross(V, N), cross(U, N));
  if (Math.cos(edgeU) * su < 0) edgeU += Math.PI;
  while (edgeU - front > Math.PI) edgeU -= 2 * Math.PI;
  while (front - edgeU > Math.PI) edgeU += 2 * Math.PI;
  const edgeV = edgeU + (front > edgeU ? Math.PI : -Math.PI);
  const along = front > edgeU ? 1 : 0; // the sweep of an arc that goes from edgeU over the front to edgeV
  const f = {
    way,
    su,
    sv,
    at,
    area,
    front,
    near: (u, v) => su * u + sv * v,
    /** The same place, moved. */
    move: (u, v, w = 0) => placeOf(pen, space, way, at(u, v, w)),
    /** Another plane that starts at a point of this one. */
    turn: (to, u, v, w = 0) => placeOf(pen, space, to, at(u, v, w)),
    path: (pts, w = 0) => `M${pts.map(([u, v]) => p(u, v, w)).join('L')}`,
    /** A line whose corners are rounded. */
    bend(pts, r, w = 0) {
      let out = `M${p(pts[0][0], pts[0][1], w)}`;
      for (let i = 1; i < pts.length - 1; i++) {
        const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]];
        const cut = (q) => {
          const l = Math.hypot(q[0] - b[0], q[1] - b[1]) || 1;
          const k = Math.min(r, l / 2) / l;
          return p(b[0] + (q[0] - b[0]) * k, b[1] + (q[1] - b[1]) * k, w);
        };
        out += `L${cut(a)}Q${p(b[0], b[1], w)} ${cut(c)}`;
      }
      return `${out}L${p(pts[pts.length - 1][0], pts[pts.length - 1][1], w)}`;
    },
    disc: (u, v, r, w = 0) => `M${on(u, v, r, w, 0)}${arc(u, v, r, w, Math.PI)}${arc(u, v, r, w, 2 * Math.PI)}Z`,
    /** Part of a circle, from angle a to angle b. */
    arc: (u, v, r, a, b, w = 0) => `M${on(u, v, r, w, a)}${arc(u, v, r, w, b, Math.abs(b - a) > Math.PI ? 1 : 0, b > a ? 1 : 0)}`,
    /** A rectangle with round corners. */
    round: (u0, v0, u1, v1, r, w = 0) =>
      [
        `M${p(u0 + r, v0, w)}`,
        `L${p(u1 - r, v0, w)}${arc(u1 - r, v0 + r, r, w, 0)}`,
        `L${p(u1, v1 - r, w)}${arc(u1 - r, v1 - r, r, w, Math.PI / 2)}`,
        `L${p(u0 + r, v1, w)}${arc(u0 + r, v1 - r, r, w, Math.PI)}`,
        `L${p(u0, v0 + r, w)}${arc(u0 + r, v0 + r, r, w, Math.PI * 1.5)}Z`,
      ].join(''),
    /** A plate with round corners, from height w0 to w1. With r = A = B it is a round plate. */
    slab(A, B, r, w0, w1, [face, sideV, sideU], width = mid) {
      if (r === A && r === B) { f.can(0, 0, A, w0, w1, [face, sideV, sideU], width); return; }
      const [a, b] = [su * (A - r), sv * (B - r)];
      const wall = (centre1, t1, centre2, t2, middle) => {
        // from angle t1 round one corner, straight on, to angle t2 round the next
        const from = [...centre1, r, w1, t1];
        const to = [...centre2, r, w1, t2];
        return [
          `M${on(...from)}L${on(...centre1, r, w0, t1)}${arc(...centre1, r, w0, middle, 0, 1 - along)}`,
          `L${on(...centre2, r, w0, middle)}${arc(...centre2, r, w0, t2, 0, 1 - along)}L${on(...to)}Z`,
        ].join('');
      };
      const [downV, downU] = [Math.atan2(sv, 0), Math.atan2(0, su)]; // the directions in which the two walls look
      pen.face(wall([-a, b], edgeV, [a, b], front, downV), sideV, width);
      pen.face(wall([a, b], front, [a, -b], edgeU, downU), sideU, width);
      pen.face(f.round(-A, -B, A, B, r, w1), face, width);
    },
    /** Boxes that do not cover each other: [u0, v0, u1, v1, w0, w1]. */
    boxes(list, [face, sideV, sideU], width = mid) {
      const faces = ['', '', ''];
      for (const [u0, v0, u1, v1, w0, w1] of list) {
        const [u, v] = [su > 0 ? u1 : u0, sv > 0 ? v1 : v0];
        faces[1] += `M${p(u0, v, w0)}L${p(u1, v, w0)}L${p(u1, v, w1)}L${p(u0, v, w1)}Z`;
        faces[2] += `M${p(u, v0, w0)}L${p(u, v1, w0)}L${p(u, v1, w1)}L${p(u, v0, w1)}Z`;
        faces[0] += area([[u0, v0], [u1, v0], [u1, v1], [u0, v1]], w1);
      }
      pen.face(faces[1], sideV, width);
      pen.face(faces[2], sideU, width);
      pen.face(faces[0], face, width);
    },
    box: (u0, v0, u1, v1, w0, w1, tones, width) => f.boxes([[u0, v0, u1, v1, w0, w1]], tones, width),
    /** Any outline (points in clockwise order), pushed up from w0 to w1. */
    solid(pts, w0, w1, [face, sideV, sideU], width = mid) {
      const count = pts.length;
      const sides = pts.map(([u, v], i) => {
        // which wall of each edge we see: 0 the v side, 1 the u side, -1 none
        const [x, y] = pts[(i + 1) % count];
        const [nu, nv] = [su * (y - v), sv * (u - x)];
        return nu + nv <= 0.001 ? -1 : nu > nv ? 1 : 0;
      });
      const strips = [];
      let first = sides.findIndex((side, i) => side !== sides[(i + count - 1) % count]);
      if (first < 0) first = 0;
      for (let i = 0; i < count; ) {
        // edges of the same side that follow each other become one strip
        const side = sides[(first + i) % count];
        let to = i;
        while (to < count && sides[(first + to) % count] === side) to++;
        if (side >= 0) {
          const run = Array.from({ length: to - i + 1 }, (_, k) => pts[(first + i + k) % count]);
          strips.push({ side, depth: f.near(...run[run.length >> 1]), d: `${f.path(run, w0)}L${[...run].reverse().map(([u, v]) => p(u, v, w1)).join('L')}Z` });
        }
        i = to;
      }
      strips.sort((a, b) => a.depth - b.depth);
      for (const side of [0, 1]) pen.face(strips.filter((q) => q.side === side).map((q) => q.d).join(''), side ? sideU : sideV, width);
      pen.face(area(pts, w1), face, width);
    },
    /** A can: a round body from w0 to w1. */
    can(u, v, r, w0, w1, [face, sideV, sideU], width = mid) {
      const wall = (b) => `M${on(u, v, r, w1, edgeU)}L${on(u, v, r, w0, edgeU)}${arc(u, v, r, w0, b, 0, along)}L${on(u, v, r, w1, b)}`;
      pen.face(`${wall(edgeV)}Z`, sideV, width);
      if (sideU !== sideV) { pen.flat(`${wall(edgeU + (edgeV - edgeU) * 0.36)}Z`, sideU); pen.line(wall(edgeV), width); }
      pen.face(f.disc(u, v, r, w1), face, width);
    },
    /** Flat shadows on the plane, of a box or a can that is h high. */
    shadeBox: (u0, v0, u1, v1, h, w = 0) =>
      area(hull([[u0, v0], [u1, v0], [u1, v1], [u0, v1]].flatMap((q) => [q, [q[0] + cast[0] * h, q[1] + cast[1] * h]])), w),
    shadeCan(u, v, r, h, w = 0) {
      const t = Math.atan2(cast[1], cast[0]);
      const [x, y] = [u + cast[0] * h, v + cast[1] * h];
      const [left, right] = [t - Math.PI / 2, t + Math.PI / 2];
      return `M${on(u, v, r, w, left)}L${on(x, y, r, w, left)}${arc(x, y, r, w, right, 0, 1)}L${on(u, v, r, w, right)}${arc(u, v, r, w, left, 0, 1)}Z`;
    },
    shade: (pts, h, w = 0) => area(hull(pts.flatMap((q) => [q, [q[0] + cast[0] * h, q[1] + cast[1] * h]])), w),
    /** Half a ball on the plane. */
    dome: (u, v, r, w = 0) =>
      `M${on(u, v, r, w, edgeU)}A${n(r * wide)} ${n(r * wide)} 0 0 ${su * sv > 0 ? 0 : 1} ${on(u, v, r, w, edgeV)}${arc(u, v, r, w, edgeU, 0, 1 - along)}Z`,
    /** A spring around w: the turns behind and the turns in front. */
    coil(u, v, r, w0, w1, turns) {
      const step = (w1 - w0) / turns;
      let [behind, before] = ['', ''];
      for (let i = 0; i < turns; i++) {
        const w = w0 + i * step;
        before += `M${on(u, v, r, w, edgeU)}${arc(u, v, r, w + step / 2, edgeV, 0, along)}`;
        behind += `M${on(u, v, r, w + step / 2, edgeV)}${arc(u, v, r, w + step, edgeU, 0, along)}`;
      }
      return [behind, before];
    },
    /** Draws flat things straight in u and v; strokes and dots lie in the plane too. */
    flatly: (svg, w = 0) => pen.raw(`<g transform="matrix(${n3(U[0])} ${n3(U[1])} ${n3(V[0])} ${n3(V[1])} ${at(0, 0, w).map(n).join(' ')})">${svg}</g>`),
  };
  return f;
}

// ---------- Plates of an exploded machine ----------
// Each one gets a place f (w = 0 is the top of its plate), the drawing's tools, and half the room it has: A along u, B along v.

const turned = (pts, angle, u = 0, v = 0) => {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  return pts.map(([x, y]) => [u + x * c - y * s, v + x * s + y * c]);
};
const oblong = (a, b) => [[-a, -b], [a, -b], [a, b], [-a, b]];
const range = (count) => Array.from({ length: count }, (_, i) => i);
const around = (count, r, turn = 0, u = 0, v = 0) =>
  range(count).map((i) => { const t = turn + (i / count) * 2 * Math.PI; return [u + r * Math.cos(t), v + r * Math.sin(t)]; });

/** The outline of a cog wheel with pitch radius R. */
function cog(u, v, R, teeth, turn) {
  const h = (R * 2) / teeth;
  const step = (2 * Math.PI) / teeth;
  const tooth = [[-0.32, R - h * 1.05], [-0.15, R + h * 0.85], [0.15, R + h * 0.85], [0.32, R - h * 1.05]];
  return range(teeth).flatMap((i) => tooth.map(([k, r]) => { const t = turn + (i + k) * step; return [u + r * Math.cos(t), v + r * Math.sin(t)]; }));
}

/** A circuit board: one big chip, its wires, and a few small components in the corners. */
function chipBoard(f, { pen, ink, r }, A, B) {
  const k = Math.min(A, B);
  const c = k * r.from(0.36, 0.43);
  const [wires, ends] = [[], []];
  const lanes = 5;
  [A, B, A, B].forEach((room, side) => {
    const turn = (a, o) => [[a, o], [-o, a], [-a, -o], [o, -a]][side];
    for (let i = 0; i < lanes; i++) {
      const o = i - (lanes - 1) / 2;
      const [y, jog] = [o * c * 0.38, o * k * 0.1];
      const start = c + 9 + (2 - Math.abs(o)) * k * 0.07;
      const end = room * r.from(0.8, 0.94);
      wires.push(f.path([turn(c, y), turn(start, y), turn(start + Math.abs(jog), y + jog), turn(end, y + jog)]));
      ends.push(f.disc(...turn(end, y + jog), k * 0.035));
    }
  });
  pen.line(wires, thin, ink.pale);
  pen.face(ends, ink.base, thin, ink.pale);
  const spots = r.mix([[-1, -1], [1, -1], [1, 1], [-1, 1]]).slice(0, 3).sort((a, b) => f.near(...a) - f.near(...b));
  for (const [su, sv] of spots) {
    const [u, v] = [su * A * 0.78, sv * B * 0.78];
    if (r.yes(0.4)) {
      pen.flat(f.shadeCan(u, v, k * 0.09, 16), ink.d1);
      f.can(u, v, k * 0.09, 0, 16, [ink.milk, ink.pale, ink.t2], thin);
      continue;
    }
    const [a, b] = r.yes() ? [k * 0.15, k * 0.08] : [k * 0.08, k * 0.15];
    pen.flat(f.shadeBox(u - a, v - b, u + a, v + b, 9), ink.d1);
    f.box(u - a, v - b, u + a, v + b, 0, 9, [ink.pale, ink.t3, ink.t1], thin);
  }
  pen.flat(f.shadeBox(-c, -c, c, c, 13), ink.d1);
  const pins = range(7).map((i) => (i - 3) * c * 0.27);
  pen.line(pins.flatMap((o) => [f.path([[o, -c - 7], [o, c + 7]]), f.path([[-c - 7, o], [c + 7, o]])]), 3);
  f.box(-c, -c, c, c, 0, 13, [ink.d2, ink.d1, ink.d3]);
  pen.line(f.round(-c * 0.62, -c * 0.62, c * 0.62, c * 0.62, 4, 13), thin, ink.pale);
  pen.flat(f.disc(-c * 0.8, -c * 0.8, c * 0.07, 13), ink.white);
  if (r.yes()) pen.flat(f.round(-c * 0.34, -c * 0.34, c * 0.34, c * 0.34, 3, 13), ink.milk);
  else
    pen.line(range(4).map((i) => f.path([[-c * 0.34, (i - 1.5) * c * 0.22], [c * (i % 2 ? 0.1 : 0.34), (i - 1.5) * c * 0.22]], 13)), mid);
}

/** A keyboard; two or three keys are white. */
function keyboard(f, { pen, ink, r }, A, B) {
  const cols = 6;
  const rows = 5;
  const [cw, ch] = [(2 * A) / cols, (2 * B) / rows];
  const gap = Math.min(cw, ch) * 0.13;
  const keys = [];
  for (let row = 0; row < rows; row++) {
    const widths = row === rows - 1 ? [1, 4, 1] : row === 2 ? r.pick([[1.5, 1, 1, 1, 1.5], [2, 1, 1, 2]]) : [1, 1, 1, 1, 1, 1];
    let u = -A;
    for (const wide of widths) {
      keys.push([u + gap, -B + row * ch + gap, u + wide * cw - gap, -B + (row + 1) * ch - gap, 0, 9]);
      u += wide * cw;
    }
  }
  const white = new Set(r.mix(range(keys.length)).slice(0, 3));
  pen.flat(f.area(oblong(A, B)), ink.d2);
  for (const [list, tones] of [
    [keys.filter((_, i) => !white.has(i)), [ink.t3, ink.t1, ink.d1]],
    [keys.filter((_, i) => white.has(i)), [ink.white, ink.pale, ink.t3]],
  ])
    f.boxes(list, tones, thin);
  pen.line(keys.map(([a, b, c, d]) => f.round(a + gap, b + gap * 0.6, c - gap, d - gap * 1.6, gap, 9)), 1.2, ink.pale);
}

/** A window of a program: a title bar, and a graph, some code or a picture in it. */
function screen(f, { pen, ink, r }, A, B, H, show) {
  const bar = B * 0.27;
  pen.face(f.area(oblong(A, B)), ink.d2, mid);
  pen.face(f.area([[-A, -B], [A, -B], [A, -B + bar], [-A, -B + bar]]), ink.white, mid);
  pen.flat(range(3).map((i) => f.disc(-A + bar * (0.55 + i * 0.62), -B + bar / 2, bar * 0.2)), ink.base);
  pen.line(f.path([[A * 0.1, -B + bar / 2], [A * 0.86, -B + bar / 2]]), bar * 0.34, ink.t3);
  const [l, t, rr, b] = [-A * 0.84, -B + bar + B * 0.16, A * 0.84, B * 0.82];
  const kind = show ?? r.pick(['bars', 'graph', 'code', 'picture', 'graph']);
  if (kind === 'bars') {
    const count = 6;
    const w = (rr - l) / count;
    pen.line(range(4).map((i) => f.path([[l, b - (i * (b - t)) / 3], [rr, b - (i * (b - t)) / 3]])), 1.2, ink.t3);
    const bars = range(count).map((i) => {
      const h = (b - t) * (0.25 + 0.7 * Math.min(1, (i + r.from(0.2, 1.6)) / count));
      return [l + w * (i + 0.18), b - h, l + w * (i + 0.82), b, 0, 12];
    });
    const best = r.whole(2, count - 1);
    f.boxes(bars.filter((_, i) => i !== best), [ink.pale, ink.t2, ink.d1], thin);
    f.box(...bars[best], [ink.white, ink.milk, ink.t3], thin);
  } else if (kind === 'graph') {
    const pts = range(6).map((i) => [l + ((rr - l) * i) / 5, b - (b - t) * Math.min(0.96, Math.max(0.12, 0.2 + i * 0.13 + r.from(-0.16, 0.16)))]);
    pen.line(
      [
        ...range(4).map((i) => f.path([[l, b - (i * (b - t)) / 3], [rr, b - (i * (b - t)) / 3]])),
        ...range(5).map((i) => f.path([[l + ((rr - l) * (i + 1)) / 5, t], [l + ((rr - l) * (i + 1)) / 5, b]])),
      ],
      1.1,
      ink.t2,
    );
    pen.flat(f.area([...pts, [rr, b], [l, b]]), ink.t2);
    pen.line(f.path([[l, t], [l, b], [rr, b]]), mid);
    pen.line(f.path(pts), 3.4);
    pen.face(pts.slice(1).map(([u, v]) => f.disc(u, v, A * 0.045)), ink.base, mid);
  } else if (kind === 'code') {
    const rows = 6;
    let inset = 0;
    const [plain, loud] = [[], []];
    for (let i = 0; i < rows; i++) {
      const v = t + ((b - t) * (i + 0.5)) / rows;
      let u = l + inset * A * 0.2;
      const words = r.whole(1, 3);
      for (let j = 0; j < words; j++) {
        const w = A * r.from(0.16, 0.5);
        if (u + w > rr) break;
        (r.yes(0.3) ? loud : plain).push(f.path([[u, v], [u + w, v]]));
        u += w + A * 0.15;
      }
      inset = Math.max(0, Math.min(3, inset + r.pick([1, 1, 0, -1])));
    }
    pen.line(plain, B * 0.075, ink.t3);
    pen.line(loud, B * 0.075, ink.white);
  } else {
    pen.flat(f.area([[l, t], [rr, t], [rr, b], [l, b]]), ink.t1);
    pen.flat(f.disc(rr - A * 0.42, t + B * 0.34, A * 0.17), ink.white);
    pen.flat(f.area([[l, b], [l, t + (b - t) * 0.72], [l + A * 0.5, t + (b - t) * 0.3], [l + A * 1.05, b]]), ink.t3);
    pen.flat(f.area([[l + A * 0.62, b], [l + A * 1.12, t + (b - t) * 0.48], [rr, b - (b - t) * 0.14], [rr, b]]), ink.pale);
    pen.line(f.area([[l, t], [rr, t], [rr, b], [l, b]]), thin);
  }
  if (show) return;
  const [cu, cv, s] = [A * r.from(-0.1, 0.4), B * r.from(0, 0.35), Math.min(A, B) * 0.42]; // the mouse pointer
  const arrow = [[0, 0], [0.62, 0.62], [0.35, 0.64], [0.5, 0.98], [0.36, 1.04], [0.21, 0.7], [0, 0.88]].map(([x, y]) => [cu + x * s, cv + y * s]);
  pen.flat(f.shade(arrow, 12), ink.d3);
  f.solid(arrow, 6, 12, [ink.white, ink.pale, ink.t2], thin);
}

/** Two or three cog wheels that really mesh. */
function cogs(f, { pen, ink, r }, A, B) {
  const sizes = r.pick([[15, 9, 7], [13, 10, 8], [16, 10], [12, 9, 9]]);
  const wheels = [{ u: 0, v: 0, z: sizes[0], turn: r.from(0, 1) }];
  let way = r.from(-0.9, -0.3) + r.pick([0, Math.PI]);
  sizes.slice(1).forEach((z, i) => {
    const a = i ? wheels[r.pick([0, i])] : wheels[0];
    if (i) way += r.pick([1, -1]) * (a === wheels[0] ? 2 : 1.35);
    const R = a.z + z;
    wheels.push({ u: a.u + R * Math.cos(way), v: a.v + R * Math.sin(way), z, turn: way + Math.PI + Math.PI / z + (((way - a.turn) * a.z) / z) * -1 });
  });
  // fit all of it into the room
  const box = (axis) => [Math.min(...wheels.map((w) => w[axis] - w.z - 1.2)), Math.max(...wheels.map((w) => w[axis] + w.z + 1.2))];
  const [[u0, u1], [v0, v1]] = [box('u'), box('v')];
  const k = Math.min((2 * A) / (u1 - u0), (2 * B) / (v1 - v0));
  const list = wheels.map((w) => ({ ...w, u: (w.u - (u0 + u1) / 2) * k, v: (w.v - (v0 + v1) / 2) * k, R: w.z * k }))
    .sort((a, b) => f.near(a.u, a.v) - f.near(b.u, b.v));
  const tones = r.mix([[ink.t3, ink.t1, ink.d1], [ink.pale, ink.t2, ink.d1], [ink.milk, ink.t3, ink.t1]]);
  pen.flat(list.map((w) => f.shadeCan(w.u, w.v, w.R, 15)), ink.d1);
  list.forEach((w, i) => {
    f.solid(clockwise(cog(w.u, w.v, w.R, w.z, w.turn)), 4, 16, tones[i], thin);
    pen.line(f.disc(w.u, w.v, w.R * 0.76, 16), 1.2, i === 2 ? ink.base : ink.white);
    if (w.z > 11) pen.face(around(5, w.R * 0.5, w.turn, w.u, w.v).map(([u, v]) => f.disc(u, v, w.R * 0.15, 16)), ink.d1, thin);
    f.can(w.u, w.v, w.R * 0.2, 16, 24, [ink.white, ink.pale, ink.t2], thin);
  });
}

/** A plate full of holes, like the front of a loudspeaker. */
function grille(f, { pen, ink, r }, A, B) {
  const R = Math.min(A, B) * 0.94;
  const round = r.yes(0.6);
  const count = r.pick([9, 11]);
  const step = (2 * R) / count;
  let rows = '';
  for (let i = 0; i < count; i++) {
    const v = (i - (count - 1) / 2) * step * (round ? 0.92 : B / R);
    const half = round ? Math.sqrt(Math.max(0, (R - step * 0.4) ** 2 - v * v)) : A * 0.94 - step * 0.4;
    const cells = Math.floor(half / step - (i % 2 && round ? 0.5 : 0)) + (i % 2 && round ? 0.5 : 0);
    if (cells >= 0) rows += `M${n(-cells * step)} ${n(v)}H${n(cells * step + 0.1)}`;
  }
  if (round) { pen.face(f.disc(0, 0, R), ink.t2); pen.line(f.disc(0, 0, R * 1.0, 0), 1.2); }
  const holes = `stroke-width="${n(step * 0.56)}" stroke-dasharray="0 ${n(step)}"/>`;
  f.flatly(`<path d="${rows}" transform="translate(1.6 1.6)" stroke="${ink.milk}" ${holes}<path d="${rows}" stroke="${ink.d3}" ${holes}`);
}

/** A pile of discs, the usual sign for a database. */
function discs(f, { pen, ink, r }, A, B, H) {
  const R = Math.min(A, B) * 0.74;
  const count = Math.max(2, Math.min(4, Math.floor(H / 17)));
  const lit = r.whole(0, count - 1);
  pen.flat(f.shadeCan(0, 0, R, count * 17), ink.d1);
  for (const i of range(count)) {
    const w = i * 18;
    const tones = i === lit ? [ink.white, ink.milk, ink.pale] : [ink.t3, ink.t2, ink.d1];
    f.can(0, 0, R, w, w + 13, tones, mid);
    const a = Math.atan2(f.sv, f.su);
    pen.line(range(3).map((j) => f.arc(0, 0, R, a + 0.1 + j * 0.13, a + 0.16 + j * 0.13, w + 6.5)), 3.4, i === lit ? ink.base : ink.white);
  }
  const top = (count - 1) * 18 + 13;
  const line = lit === count - 1 ? ink.t3 : ink.white;
  pen.line([f.disc(0, 0, R * 0.62, top), f.disc(0, 0, R * 0.16, top)], thin, line);
}

/** Four springs that carry whatever lies above. */
function springs(f, { pen, ink, r }, A, B, H) {
  const [a, b, R] = [A * 0.56, B * 0.56, Math.min(A, B) * 0.23];
  const h = Math.max(30, H * 0.86);
  const turns = r.whole(3, 4);
  pen.flat(f.round(-A * 0.98, -B * 0.98, A * 0.98, B * 0.98, 12), ink.d1);
  const feet = [[-a, -b], [a, -b], [-a, b], [a, b]].sort((x, y) => f.near(...x) - f.near(...y));
  pen.flat(feet.map(([u, v]) => f.shadeCan(u, v, R, h * 0.8)), ink.d2);
  for (const [u, v] of feet) {
    pen.face(f.disc(u, v, R * 1.22), ink.t2, thin);
    const [behind, before] = f.coil(u, v, R, 4, h, turns);
    pen.line(behind, 3, ink.t3);
    pen.line(before, 4.2);
    f.can(u, v, R * 1.12, h, h + 5, [ink.pale, ink.t3, ink.t1], thin);
    pen.flat(f.disc(u, v, R * 0.3, h + 5), ink.d2);
  }
}

/** A ventilator in a round opening. */
function fan(f, { pen, ink, r, round }, A, B) {
  const R = Math.min(A, B) * 0.94;
  const blades = r.pick([5, 6, 7]);
  const turn = r.from(0, 1);
  pen.face(f.disc(0, 0, R), ink.d3, mid);
  pen.line([f.disc(0, 0, R * 0.9)], thin, ink.t2);
  const blade = (t0) => {
    const at = (t, q) => [q * R * Math.cos(t0 + t), q * R * Math.sin(t0 + t)];
    return [
      ...range(5).map((i) => at(0.05 + i * i * 0.026, 0.2 + i * 0.165)),
      ...range(3).map((i) => at(0.46 + (i + 1) * 0.12, 0.86 - (i === 2 ? 0.03 : 0))),
      ...range(4).map((i) => at(0.8 - i * 0.06, 0.66 - i * 0.15)),
    ];
  };
  const step = (2 * Math.PI) / blades;
  range(blades).forEach((i) => pen.face(f.area(blade(turn + i * step), 6), i % 2 && blades % 2 === 0 ? ink.pale : ink.t3, thin));
  f.can(0, 0, R * 0.25, 4, 14, [ink.white, ink.milk, ink.t3], mid);
  pen.line([f.disc(0, 0, R * 0.13, 14)], thin, ink.base);
  if (!round) pen.face([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => f.disc(x * A * 0.94, y * B * 0.94, 5)), ink.d2, thin); // its four screws
}

/** A clock or a gauge: a ring, a scale, one or two hands. */
function dial(f, { pen, ink, r }, A, B) {
  const R = Math.min(A, B) * 0.92;
  const pale = r.yes(0.6);
  const ticks = r.pick([48, 60]);
  pen.flat(f.shadeCan(0, 0, R, 14), ink.d1);
  f.can(0, 0, R, 0, 12, [ink.t3, ink.t2, ink.d1], mid);
  pen.face(f.disc(0, 0, R * 0.86, 12), pale ? ink.milk : ink.d2, mid);
  const on = pale ? ink.base : ink.white;
  const tick = (i, from) => {
    const [a, b] = [around(ticks, R * from), around(ticks, R * 0.78)];
    return f.path([a[i], b[i]], 12);
  };
  pen.line(range(ticks).filter((i) => i % (ticks / 12)).map((i) => tick(i, 0.72)), 1.2, on);
  pen.line(range(12).map((i) => tick((i * ticks) / 12, 0.62)), 3, on);
  const [a, b] = [r.from(0, 6.28), r.from(0, 6.28)];
  const hand = (t, long, wide) => turned([[-R * 0.12, -wide], [long * 0.8, -wide], [long, 0], [long * 0.8, wide], [-R * 0.12, wide]], t);
  pen.flat([f.shade(hand(a, R * 0.62, R * 0.03), 8, 12), f.shade(hand(a + 1.4 + b * 0.5, R * 0.42, R * 0.045), 8, 12)], pale ? ink.pale : ink.d3);
  pen.flat([f.area(hand(a, R * 0.62, R * 0.03), 17), f.area(hand(a + 1.4 + b * 0.5, R * 0.42, R * 0.045), 17)], pale ? ink.d2 : ink.white);
  f.can(0, 0, R * 0.08, 14, 22, [ink.white, ink.milk, ink.t3], thin);
}

/** Sheets of paper with something written on them, and a pencil. */
function papers(f, { pen, ink, r }, A, B) {
  const [a, b] = [A * 0.66, B * 0.8];
  const lean = [r.from(0.1, 0.2), r.from(-0.16, -0.06), r.from(-0.04, 0.06)];
  pen.flat(f.shade(turned(oblong(a, b), lean[0]), 12), ink.d1);
  lean.forEach((t, i) => f.solid(turned(oblong(a, b), t), i * 5, i * 5 + 4, i === 2 ? [ink.white, ink.milk, ink.pale] : [ink.milk, ink.pale, ink.t2], thin));
  const on = (pts) => f.path(turned(pts, lean[2]), 14);
  pen.line(on([[-a * 0.76, -b * 0.74], [a * r.from(0.1, 0.5), -b * 0.74]]), b * 0.09, ink.base);
  const picture = r.yes();
  const rows = range(8).map((i) => [-b * 0.48 + i * b * 0.175, picture && i < 4 ? a * 0.02 : i === 7 || r.yes(0.25) ? a * 0.3 : a * 0.76]);
  pen.line(rows.map(([v, end]) => on([[-a * 0.76, v], [end, v]])), 2.4, ink.t3);
  if (picture) {
    pen.flat(f.area(turned([[a * 0.2, -b * 0.52], [a * 0.78, -b * 0.52], [a * 0.78, b * 0.08], [a * 0.2, b * 0.08]], lean[2]), 14), ink.pale);
    pen.flat(
      f.area(turned([[a * 0.2, b * 0.08], [a * 0.42, -b * 0.24], [a * 0.56, -b * 0.08], [a * 0.66, -b * 0.2], [a * 0.78, b * 0.08]], lean[2]), 14),
      ink.base,
    );
  }
  // the pencil
  const [l, w, t] = [A * 0.62, A * 0.055, r.from(-1.1, -0.7)];
  const [pu, pv] = [A * 0.5, B * 0.36];
  const piece = (x0, x1) => turned([[x0, -w], [x1, -w], [x1, w], [x0, w]], t, pu, pv);
  pen.flat(f.shade([...piece(-l, l)], 14, 14), ink.t3);
  f.solid(piece(-l, l), 14, 14 + w * 1.4, [ink.t3, ink.t1, ink.d2], thin);
  pen.face(f.area(piece(-l, -l * 0.86), 14 + w * 1.4), ink.white, thin);
  pen.face(f.area(turned([[l, -w], [l * 1.24, 0], [l, w]], t, pu, pv), 14 + w * 0.7), ink.white, thin);
  pen.flat(f.area(turned([[l * 1.16, -w * 0.34], [l * 1.24, 0], [l * 1.16, w * 0.34]], t, pu, pv), 14 + w * 0.7), ink.d3);
}

/** Knobs and sliders. */
function mixer(f, { pen, ink, r }, A, B) {
  const cols = r.pick([3, 4]);
  const w = (2 * A) / cols;
  const R = Math.min(w * 0.33, B * 0.24);
  const knobs = range(cols).map((i) => [-A + w * (i + 0.5), -B * 0.6]).sort((a, b) => f.near(...a) - f.near(...b));
  const bright = r.whole(0, cols - 1);
  pen.line(
    knobs.flatMap(([u, v]) => {
      const [a, b] = [around(12, R * 1.24, 0.26, u, v), around(12, R * 1.4, 0.26, u, v)];
      return range(12).filter((i) => i !== 2 && i !== 3).map((i) => f.path([a[i], b[i]]));
    }),
    thin,
    ink.white,
  );
  pen.flat(knobs.map(([u, v]) => f.shadeCan(u, v, R, 20)), ink.d1);
  knobs.forEach(([u, v], i) => {
    const [t, on] = [r.from(-3.6, 0.5), i === bright];
    f.can(u, v, R, 0, 18, on ? [ink.white, ink.milk, ink.pale] : [ink.t3, ink.t2, ink.d2], thin);
    pen.line(
      f.path([[u + R * 0.2 * Math.cos(t), v + R * 0.2 * Math.sin(t)], [u + R * 0.86 * Math.cos(t), v + R * 0.86 * Math.sin(t)]], 18),
      3.4,
      on ? ink.base : ink.white,
    );
  });
  const slots = range(cols).map((i) => [-A + w * (i + 0.5), B * r.from(0.05, 0.75)]);
  pen.line(slots.map(([u]) => f.path([[u, -B * 0.08], [u, B * 0.9]])), 6, ink.d3);
  pen.line(
    slots.flatMap(([u]) => range(6).map((j) => f.path([[u + w * 0.24, -B * 0.06 + j * B * 0.19], [u + w * 0.33, -B * 0.06 + j * B * 0.19]]))),
    1.3,
    ink.pale,
  );
  const grips = slots.map(([u, v]) => [u - w * 0.2, v - B * 0.075, u + w * 0.2, v + B * 0.075, 0, 13]);
  pen.flat(grips.map((g) => f.shadeBox(...g.slice(0, 4), 13)), ink.d1);
  f.boxes(grips, [ink.pale, ink.t3, ink.d1], thin);
  pen.line(slots.map(([u, v]) => f.path([[u - w * 0.2, v], [u + w * 0.2, v]], 13)), mid);
}

/** A little mountain in contour steps, with a flag on it. */
function terrain(f, { pen, ink, r }, A, B, H) {
  const steps = Math.max(3, Math.min(5, Math.round(H / 14)));
  const h = Math.min(13, H / steps);
  const [p1, p2, p3] = [r.from(0, 6), r.from(0, 6), r.from(0, 6)];
  const [mu, mv] = [r.from(-0.2, 0.2), r.from(-0.2, 0.2)];
  const tones = [ink.t1, ink.t2, ink.t3, ink.pale, ink.milk].slice(5 - steps);
  const lay = (q) =>
    range(30).map((i) => {
      const t = (i / 30) * 2 * Math.PI;
      const k = (1 - q * 0.86) * (0.84 + 0.1 * Math.sin(2 * t + p1) + 0.09 * Math.sin(3 * t + p2 + q) + 0.04 * Math.sin(5 * t + p3));
      return [A * (mu * q + k * Math.cos(t)), B * (mv * q + k * Math.sin(t))];
    });
  pen.flat(f.area(oblong(A, B)), ink.d1);
  pen.line([0.18, 0.09].map((q) => f.area(lay(q - 0.22).map(([u, v]) => [Math.max(-A, Math.min(A, u)), Math.max(-B, Math.min(B, v))]))), 1.2, ink.t2);
  range(steps).forEach((i) => f.solid(lay(i / steps), i * h, (i + 1) * h, [tones[i], ink.t1, ink.d2], thin));
  const [u, v, w] = [A * mu * 0.95, B * mv * 0.95, steps * h];
  if (f.way !== 'flat') return;
  pen.line(f.path([[u, v]], w) + 'v-34', 2.6);
  const [x, y] = f.at(u, v, w);
  pen.face([[x, y - 34], [x + 24, y - 27], [x, y - 19]], ink.white, thin);
}

/** A labyrinth and the ball that has to get through it. */
function maze(f, { pen, ink, r }, A, B) {
  const size = 7;
  const [a, b] = [(2 * A) / size, (2 * B) / size];
  const seen = new Set([0]);
  const open = new Set();
  const trail = [0];
  while (trail.length) {
    const here = trail[trail.length - 1];
    const [x, y] = [here % size, Math.floor(here / size)];
    const next = r.mix([[1, 0], [-1, 0], [0, 1], [0, -1]]).map(([dx, dy]) => [x + dx, y + dy])
      .filter(([i, j]) => i >= 0 && j >= 0 && i < size && j < size && !seen.has(j * size + i))[0];
    if (!next) { trail.pop(); continue; }
    const there = next[1] * size + next[0];
    seen.add(there);
    open.add(Math.min(here, there) * 2 + (Math.abs(here - there) === 1 ? 0 : 1));
    trail.push(there);
  }
  const walls = [[[-A + a, -B], [A, -B], [A, B - 0]], [[-A, -B], [-A, B], [A - a, B]]];
  for (let j = 0; j < size; j++) {
    let run = null;
    for (let i = 0; i <= size; i++) {
      const wall = i < size && j < size - 1 && !open.has((j * size + i) * 2 + 1);
      if (wall && run === null) run = i;
      if (!wall && run !== null) { walls.push([[-A + run * a, -B + (j + 1) * b], [-A + i * a, -B + (j + 1) * b]]); run = null; }
    }
    run = null;
  }
  for (let i = 0; i < size - 1; i++) {
    let run = null;
    for (let j = 0; j <= size; j++) {
      const wall = j < size && !open.has((j * size + i) * 2);
      if (wall && run === null) run = j;
      if (!wall && run !== null) { walls.push([[-A + (i + 1) * a, -B + run * b], [-A + (i + 1) * a, -B + j * b]]); run = null; }
    }
  }
  pen.flat(f.area(oblong(A + 5, B + 5)), ink.d1);
  pen.line(walls.map((w) => f.path(w)), 7, ink.d3);
  pen.line(walls.map((w) => f.path(w, 3)), 7, ink.t3);
  pen.line(walls.map((w) => f.path(w, 7)), 5);
  const [i, j] = [r.whole(1, 5), r.whole(3, 5)];
  const [u, v] = [-A + (i + 0.5) * a, -B + (j + 0.5) * b];
  const R = Math.min(a, b) * 0.3;
  const [x, y] = f.at(u, v, R);
  pen.flat(f.shadeCan(u, v, R, 10), ink.d3);
  pen.raw(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(R * 1.22)}" fill="${ink.white}" stroke="none"/>`);
}

const ICONS = {
  heart: ['0110110', '1111111', '1111111', '1111111', '0111110', '0011100', '0001000'],
  play: ['0100000', '0111000', '0111110', '0111111', '0111110', '0111000', '0100000'],
  bolt: ['0001110', '0011100', '0111000', '1111110', '0011100', '0111000', '0110000'],
  smile: ['0000000', '0110110', '0110110', '0000000', '1000001', '1100011', '0111110'],
  tick: ['0000000', '0000001', '0000011', '1000110', '1101100', '0111000', '0010000'],
  code: ['0010100', '0100010', '0100010', '1000001', '0100010', '0100010', '0010100'],
  arrow: ['0001000', '0011100', '0111110', '1101011', '0001000', '0001000', '0001000'],
  house: ['0001000', '0011100', '0111110', '1111111', '0110110', '0110110', '0111110'],
};
/** A display of small lamps showing a picture. */
function lamps(f, { pen, ink, r }, A, B) {
  const picture = ICONS[r.pick(Object.keys(ICONS))];
  const size = 9;
  const [a, b] = [(2 * A) / size, (2 * B) / size];
  const [off, on] = [[], []];
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++)
      (picture[j - 1]?.[i - 1] === '1' ? on : off).push([-A + (i + 0.12) * a, -B + (j + 0.12) * b, -A + (i + 0.88) * a, -B + (j + 0.88) * b]);
  pen.flat(f.area(oblong(A, B)), ink.d3);
  const cell = ([u0, v0, u1, v1]) => f.area([[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
  pen.flat(off.map(cell), ink.d1);
  f.boxes(on.map((q) => [...q, 0, 6]), [ink.white, ink.pale, ink.t2], 1);
}

/** A pipe laid in loops, as in a floor heating or a cooler. */
function tubes(f, { pen, ink, r }, A, B) {
  const rows = r.pick([4, 5]);
  const step = (2 * B * 0.84) / (rows - 1);
  const [a, b] = [A * 0.8, B * 0.84];
  const pts = [[-A * 1.02, -b]];
  range(rows).forEach((i) => {
    const v = -b + i * step;
    const end = i % 2 ? -a : a;
    if (i) pts.push([-end, v]);
    pts.push([i === rows - 1 ? Math.sign(end) * A * 1.02 : end, v]);
  });
  const wide = Math.min(15, step * 0.42);
  pen.line(f.bend(pts.map(([u, v]) => [u + 6, v]), step / 2), wide + 3, ink.d2);
  pen.line(f.bend(pts, step / 2, 6), wide + 4);
  pen.line(f.bend(pts, step / 2, 6), wide, ink.t3);
  pen.line(f.bend(pts, step / 2, 6 + wide * 0.2), wide * 0.22, ink.milk);
  const bands = range(rows).filter((i) => i % 2 === 0).map((i) => [-A * 0.2 + r.from(-0.3, 0.3) * A, -b + i * step]);
  f.boxes(bands.map(([u, v]) => [u - 6, v - step * 0.36, u + 6, v + step * 0.36, 4, 15]), [ink.white, ink.milk, ink.t3], thin);
}

/** A music cassette, or any other machine with two reels. */
function reels(f, { pen, ink, r }, A, B) {
  const [a, b] = [A * 0.98, B * 0.72];
  pen.flat(f.shadeBox(-a, -b, a, b, 14), ink.d1);
  f.box(-a, -b, a, b, 0, 14, [ink.t1, ink.d1, ink.d2], mid);
  pen.face(f.round(-a * 0.88, -b * 0.82, a * 0.88, b * 0.44, 10, 14), ink.milk, thin);
  pen.line([-0.66, -0.52].map((v) => f.path([[-a * 0.76, b * v], [a * 0.76, b * v]], 14)), 2, ink.t3);
  pen.face(f.round(-a * 0.7, -b * 0.36, a * 0.7, b * 0.3, b * 0.32, 14), ink.d2, thin);
  const q = r.from(0.3, 0.7);
  for (const [s, wide] of [[-1, q], [1, 1 - q]]) {
    const u = s * a * 0.4;
    const t = r.from(0, 1);
    const R = b * 0.19;
    pen.flat(f.disc(u, -b * 0.03, b * (0.2 + wide * 0.1), 14), ink.t2);
    pen.face(f.area(cog(u, -b * 0.03, R, 6, t), 14), ink.white, thin);
    pen.flat(f.disc(u, -b * 0.03, R * 0.42, 14), ink.d2);
  }
  pen.face(f.area([[-a * 0.52, b * 0.98], [-a * 0.42, b * 0.6], [a * 0.42, b * 0.6], [a * 0.52, b * 0.98]], 14), ink.t2, thin);
  pen.flat([-0.28, 0, 0.28].map((u) => f.disc(a * u, b * 0.8, b * 0.06, 14)), ink.d3);
}

/** The shutter of a camera. */
function iris(f, { pen, ink, r }, A, B) {
  const R = Math.min(A, B) * 0.94;
  const count = r.pick([6, 7, 8]);
  const open = R * r.from(0.26, 0.42);
  const turn = r.from(0, 1);
  f.can(0, 0, R, 0, 9, [ink.t1, ink.t2, ink.d1], mid);
  const inner = around(count, open, turn);
  const step = (2 * Math.PI) / count;
  const rim = (t) => [R * 0.86 * Math.cos(t), R * 0.86 * Math.sin(t)];
  range(count).forEach((i) => {
    const [p, q] = [inner[i], inner[(i + 1) % count]];
    const t = turn + i * step;
    const far = range(5).map((j) => rim(t + 1.02 + (j / 4) * step));
    pen.face(f.area([p, q, ...far.reverse()], 9), [ink.t3, ink.t2][i % 2], thin);
  });
  pen.face(f.area(inner, 9), ink.d3, mid);
  pen.flat(f.disc(open * 0.3, -open * 0.3, open * 0.2, 9), ink.white);
  pen.line([f.disc(0, 0, R * 0.86, 9)], mid);
  pen.line(around(24, R * 0.93, 0).map(([u, v], i) => (i % 2 ? '' : f.disc(u, v, 1.6, 9))), 1.6);
}

/** Batteries, standing side by side. */
function cells(f, { pen, ink, r }, A, B, H) {
  const [cols, rows] = [3, 2];
  const R = Math.min(A / cols, B / rows) * 0.82;
  const h = Math.min(46, H * 0.7);
  const list = range(cols * rows).map((i) => [-A + ((i % cols) + 0.5) * ((2 * A) / cols), (Math.floor(i / cols) - 0.5) * Math.min(B, R * 2.5)])
    .sort((x, y) => f.near(...x) - f.near(...y));
  const full = r.whole(1, list.length - 1);
  pen.flat(f.round(-A, -Math.min(B, R * 2.5), A, Math.min(B, R * 2.5), 14), ink.d1);
  pen.flat(list.map(([u, v]) => f.shadeCan(u, v, R, h)), ink.d3);
  list.forEach(([u, v], i) => {
    const white = i === full;
    f.can(u, v, R, 0, h, white ? [ink.white, ink.milk, ink.pale] : [ink.t3, ink.t2, ink.d1], thin);
    const other = Math.atan2(f.sv, f.su);
    pen.line(f.arc(u, v, R, other - Math.PI / 2, other + Math.PI / 2, h * 0.72), thin, white ? ink.t3 : ink.white);
    f.can(u, v, R * 0.36, h, h + 6, white ? [ink.t3, ink.t2, ink.t1] : [ink.white, ink.milk, ink.t3], thin);
  });
}

/** Rings that rise like the lens of a camera. */
function lens(f, { pen, ink, r }, A, B, H) {
  const R = Math.min(A, B) * 0.94;
  const step = Math.min(14, H / 4.4);
  pen.flat(f.shadeCan(0, 0, R, step * 2), ink.d1);
  f.can(0, 0, R, 0, step, [ink.t2, ink.t1, ink.d1], mid);
  const teeth = around(40, R, 0);
  pen.line(
    teeth.filter(([u, v]) => f.near(u, v) > R * 0.12).map(([u, v]) => f.path([[u, v]], step * 0.2) + f.path([[u, v]], step * 0.8).replace('M', 'L')),
    1.3,
  );
  f.can(0, 0, R * 0.8, step, step * 2.2, [ink.t3, ink.t2, ink.d1], mid);
  f.can(0, 0, R * 0.62, step * 2.2, step * 3, [ink.d1, ink.t1, ink.d2], mid);
  const w = step * 3;
  pen.face(f.disc(0, 0, R * 0.5, w), ink.d3, thin);
  pen.face(f.disc(0, 0, R * 0.36, w), ink.d2, 1.2, ink.t3);
  const t = Math.atan2(f.sv, f.su) + Math.PI + r.from(-0.4, 0.4);
  pen.line(f.arc(0, 0, R * 0.42, t - 0.55, t + 0.5, w), 5);
  pen.line(f.arc(0, 0, R * 0.42, t + 0.75, t + 0.95, w), 5);
  pen.flat(f.disc(R * 0.1, R * 0.1, R * 0.07, w), ink.t3);
}

/** Six-sided columns of different heights. */
function comb(f, { pen, ink, r }, A, B, H) {
  const s = Math.min(A, B) * 0.235;
  const [du, dv] = [s * Math.sqrt(3), s * 1.5];
  const list = [];
  for (let j = -2; j <= 2; j++)
    for (let i = -2; i <= 2; i++) {
      const [u, v] = [(i + (j % 2 ? 0.5 : 0)) * du, j * dv];
      if (Math.abs(u) + s * 0.9 <= A * 1.02 && Math.abs(v) + s <= B * 1.02) list.push([u, v]);
    }
  list.sort((a, b) => f.near(...a) - f.near(...b));
  const bright = new Set(r.mix(range(list.length)).slice(0, 3));
  pen.flat(f.area(oblong(A, B)), ink.d1);
  list.forEach(([u, v], i) => {
    const h = r.pick([5, 5, 12, 20, Math.min(H * 0.5, 30)]);
    f.solid(
      around(6, s * 0.95, Math.PI / 6, u, v),
      0,
      h,
      bright.has(i) ? [ink.white, ink.pale, ink.t3] : [h > 12 ? ink.pale : h > 5 ? ink.t3 : ink.t2, ink.t1, ink.d2],
      thin,
    );
  });
}

/** A flat coil of wire, as in a wireless charger. */
function spiral(f, { pen, ink, r, round }, A, B) {
  const R = Math.min(A, B) * 0.92;
  const turns = r.pick([6, 7]);
  const gap = (R * 0.72) / turns;
  pen.face(f.disc(0, 0, R), ink.d2, mid);
  let d = f.path([[R * 0.93, round ? 0 : -B * 0.98], [R * 0.93, 0]]); // on a square plate the wire comes in from the edge
  range(turns).forEach((i) => {
    // two half circles per turn; the second one is smaller and a little to the side
    const q = R * 0.93 - i * gap;
    d += f.arc(0, 0, q, 0, Math.PI).replace(/^M[^A]+/, '') + f.arc(-gap / 2, 0, q - gap / 2, Math.PI, 2 * Math.PI).replace(/^M[^A]+/, '');
  });
  pen.line(d, n(gap * 0.6), ink.pale);
  pen.flat(f.shadeCan(0, 0, R * 0.17, 12), ink.d3);
  f.can(0, 0, R * 0.17, 0, 12, [ink.white, ink.milk, ink.t3], mid);
}

/** A board with squares and a pair of dice. */
function dice(f, { pen, ink, r }, A, B, H) {
  const size = 6;
  const [a, b] = [(2 * A) / size, (2 * B) / size];
  const dark = range(size * size).filter((i) => (i + Math.floor(i / size)) % 2).map((i) => {
      const [u, v] = [-A + (i % size) * a, -B + Math.floor(i / size) * b];
      return f.area([[u, v], [u + a, v], [u + a, v + b], [u, v + b]]);
    });
  pen.flat(f.area(oblong(A, B)), ink.t3);
  pen.flat(dark, ink.d1);
  pen.line(f.area(oblong(A, B)), mid);
  const s = Math.min(Math.min(A, B) * 0.27, H * 0.5); // half of a die
  const PIPS = {
    1: [[0, 0]],
    2: [[-1, -1], [1, 1]],
    3: [[-1, -1], [0, 0], [1, 1]],
    4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
    5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
    6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
  };
  const spots = [[-A * 0.34, -B * 0.2], [A * 0.4, B * 0.3]].sort((x, y) => f.near(...x) - f.near(...y));
  for (const [u, v] of spots) {
    const faces = r.pick([[6, 2, 3], [5, 3, 1], [4, 1, 5], [3, 6, 2]]);
    pen.flat(f.shadeBox(u - s, v - s, u + s, v + s, s * 1.6), ink.d3);
    f.box(u - s, v - s, u + s, v + s, 0, 2 * s, [ink.white, ink.milk, ink.pale], thin);
    const q = s * 0.5;
    pen.flat(PIPS[faces[0]].map(([x, y]) => f.disc(u + x * q, v + y * q, s * 0.17, 2 * s)), ink.base);
    // pips on the two walls lie in other planes
    const [wall1, wall2] = f.way === 'flat' ? ['left', 'right'] : f.way === 'right' ? ['flat', 'left'] : ['flat', 'right'];
    const [m1, m2] = [f.turn(wall1, u, v + f.sv * s, s), f.turn(wall2, u + f.su * s, v, s)];
    pen.flat(
      [...PIPS[faces[1]].map(([x, y]) => m1.disc(x * q, y * q, s * 0.17)), ...PIPS[faces[2]].map(([x, y]) => m2.disc(x * q, y * q, s * 0.17))],
      ink.base,
    );
  }
}

/** Little lamps under glass domes. */
function bulbs(f, { pen, ink, r }, A, B) {
  const size = 3;
  const [a, b] = [(2 * A) / size, (2 * B) / size];
  const R = Math.min(a, b) * 0.3;
  const list = range(size * size).map((i) => [-A + ((i % size) + 0.5) * a, -B + (Math.floor(i / size) + 0.5) * b]).sort((x, y) => f.near(...x) - f.near(...y));
  const lit = new Set(r.mix(range(9)).slice(0, r.whole(2, 4)));
  pen.line(
    [...range(size).map((i) => f.path([[-A * 0.66, -B + (i + 0.5) * b], [A * 0.66, -B + (i + 0.5) * b]])), f.path([[0, -B * 0.66], [0, B * 0.66]])],
    thin,
    ink.pale,
  );
  pen.flat(list.map(([u, v]) => f.shadeCan(u, v, R * 1.2, 14)), ink.d1);
  list.forEach(([u, v], i) => {
    f.can(u, v, R * 1.24, 0, 6, [ink.t1, ink.t1, ink.d2], thin);
    pen.face(f.dome(u, v, R, 6), lit.has(i) ? ink.white : ink.t3, thin);
    const [x, y] = f.at(u, v, 6 + R * 0.6);
    pen.line(`M${n(x - R * 0.7)} ${n(y - R * 0.05)}q${n(R * 0.05)} ${n(-R * 0.45)} ${n(R * 0.5)} ${n(-R * 0.62)}`, 2, lit.has(i) ? ink.pale : ink.white);
  });
}

/**
 * All plates: how each is drawn, the tone of the plate under it, and its name for the description.
 * `round` ones fill a circle, `flat` ones only make sense lying down.
 */
const PLATES = {
  chipBoard: { draw: chipBoard, tone: 'mid', name: 'a circuit board' },
  keyboard: { draw: keyboard, tone: 'mid', name: 'a keyboard' },
  screen: { draw: screen, tone: 'light', name: 'a program window' },
  cogs: { draw: cogs, tone: 'mid', name: 'a set of cog wheels' },
  grille: { draw: grille, tone: 'light', name: 'a perforated plate' },
  discs: { draw: discs, tone: 'mid', name: 'a pile of discs', round: true },
  springs: { draw: springs, tone: 'light', name: 'four springs' },
  fan: { draw: fan, tone: 'mid', name: 'a fan', round: true },
  dial: { draw: dial, tone: 'dark', name: 'a clock face', round: true },
  papers: { draw: papers, tone: 'dark', name: 'sheets of paper and a pencil' },
  mixer: { draw: mixer, tone: 'mid', name: 'a panel of knobs and sliders' },
  terrain: { draw: terrain, tone: 'light', name: 'a small mountain with a flag', flat: true },
  maze: { draw: maze, tone: 'mid', name: 'a labyrinth with a ball' },
  lamps: { draw: lamps, tone: 'light', name: 'a display of small lamps' },
  tubes: { draw: tubes, tone: 'dark', name: 'a pipe laid in loops' },
  reels: { draw: reels, tone: 'light', name: 'a cassette' },
  iris: { draw: iris, tone: 'dark', name: 'a camera shutter', round: true },
  cells: { draw: cells, tone: 'light', name: 'a set of batteries' },
  lens: { draw: lens, tone: 'dark', name: 'a lens', round: true },
  comb: { draw: comb, tone: 'mid', name: 'six-sided columns' },
  spiral: { draw: spiral, tone: 'light', name: 'a coil of wire', round: true },
  dice: { draw: dice, tone: 'mid', name: 'a board with two dice', flat: true },
  bulbs: { draw: bulbs, tone: 'dark', name: 'nine small lamps' },
};
const tonesOf = (ink, way) =>
  way === 'flat'
    ? { light: [ink.t3, ink.t2, ink.d1], mid: [ink.t2, ink.t1, ink.d2], dark: [ink.d1, ink.d2, ink.d3] }
    : { light: [ink.t3, ink.pale, ink.d1], mid: [ink.t2, ink.t3, ink.d2], dark: [ink.d1, ink.t2, ink.d3] };

// ---------- Callouts, dimensions, title block ----------

/** Puts text on the page. Returns the box it takes. */
function write(d, text, x, y, { chars = text.length, size = 18, align = 'left', weight = 600, tone = '#fff' } = {}) {
  const fit = block(text, chars);
  const [w, h] = [fit.chars * GLYPH * size + 5, fit.lines * LEAD * size];
  const left = align === 'left' ? x : align === 'right' ? x - w : x - w / 2;
  d.labels.push({ x: +n(left), y: +n(y), w: +n(w), text: safe(text), size, align, weight, tone });
  return { x: left, y, w, h };
}

/** The room a label takes on the page. */
const boxOf = (l) => ({ x: l.x, y: l.y, w: l.w, h: block(l.text, Math.floor((l.w + 0.5) / (GLYPH * l.size))).lines * LEAD * l.size });

/** A white disc with a number in it. */
function badge(d, number, x, y) {
  const [r, size] = d.small ? [25, 34] : [15, 19];
  d.pen.raw(`<circle cx="${n(x)}" cy="${n(y)}" r="${r}" fill="${d.ink.white}" stroke="none"/>`);
  d.labels.push({ x: +n(x - r), y: +n(y - size * 0.6), w: 2 * r, text: String(number), size, align: 'center', weight: 800, tone: d.ink.number });
}

/** A thin line from a callout to its part, with a dot on the part. */
function leader(d, pts) {
  d.leaders.push(pts);
  d.pen.line(line(pts), thin);
  const [x, y] = pts[pts.length - 1];
  d.pen.raw(`<circle cx="${n(x)}" cy="${n(y)}" r="${d.small ? 6 : 4.5}" fill="${d.ink.white}" stroke="none"/>`);
}

const arrow = ([x, y], [dx, dy], s = 13) =>
  poly([[x, y], [x - dx * s - dy * s * 0.28, y - dy * s + dx * s * 0.28], [x - dx * s + dy * s * 0.28, y - dy * s - dx * s * 0.28]]);

/**
 * How long the article is, as a dimension line from a to b with the words in its middle. `ends` are the thin lines
 * that lead from the drawing to the ends of the dimension; `chars` is the longest line of the words, `middle` where on
 * the line they stand, `dx` and `dy` how far beside it.
 */
function dimension(d, a, b, ends, { chars = 99, dx = 0, dy = 0, middle = 0.5 } = {}) {
  if (d.small) return;
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  const at = (q) => [a[0] + t[0] * q, a[1] + t[1] * q];
  const fit = block(d.facts.minutes, chars);
  const [w, h] = [fit.chars * GLYPH * 18, fit.lines * LEAD * 18];
  const gap = dx || dy ? 0 : Math.min(Math.abs((w + 24) / (t[0] || 0.001)), Math.abs((h + 14) / (t[1] || 0.001)));
  d.pen.line((gap ? line([a, at(l * middle - gap / 2)]) + line([at(l * middle + gap / 2), b]) : line([a, b])) + ends.map((q) => line(q)).join(''), thin);
  d.pen.flat(arrow(a, [-t[0], -t[1]]) + arrow(b, t), d.ink.white);
  const [x, y] = at(l * middle);
  write(d, d.facts.minutes, x + dx, y + dy - h / 2, { chars, align: 'center', weight: 700 });
}

const rectangle = (x, y, w, h) => `M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}Z`;

/**
 * The box in the corner that every technical drawing has: whose it is, which figure, the date, the size.
 * `form` is a strip over the full width, a narrow column or a card. Returns its size; draws it when it gets a place.
 */
function titleBlock(d, form, x, y) {
  const { pen, ink, facts } = d;
  const width = (words, size, extra) => words.length * GLYPH * size + extra;
  const place = x !== undefined;
  const cell = (words, dx, dy, size = 18, weight = 600) => { if (place) write(d, words, x + dx, y + dy, { size, weight }); };
  const frame = (w, h, lines) => {
    if (place) { pen.face(rectangle(x, y, w, h), ink.base, 2.6); pen.line(lines, thin); }
    return { w, h };
  };
  const X = place ? x : 0;
  const Y = place ? y : 0;
  if (d.small) {
    const box = frame(width(facts.site, 30, 36), 56, '');
    cell(facts.site, 16, 10, 30, 700);
    return box;
  }
  if (form === 'strip') {
    // one line over the full width; what does not fit is left out
    let words = [...new Set([facts.site, facts.view, facts.date, facts.words, 'SHEET 1/1'])];
    const total = () => words.reduce((sum, t) => sum + t.length * GLYPH * 18, 0);
    while (total() + words.length * 20 > WIDE - 2 * EDGE && words.length > 2) words = words.slice(0, -1);
    const spare = (WIDE - 2 * EDGE - total()) / words.length;
    let at = 0;
    let lines = '';
    words.forEach((t, i) => { if (i) lines += `M${n(X + at)} ${n(Y)}v42`; at += t.length * GLYPH * 18 + spare; });
    const box = frame(WIDE - 2 * EDGE, 42, lines);
    at = 0;
    words.forEach((t, i) => { cell(t, at + spare / 2, 10, 18, i ? 600 : 800); at += t.length * GLYPH * 18 + spare; });
    return box;
  }
  if (form === 'column') {
    const view = facts.view.split(', ');
    const w = Math.max(width(facts.site, 20, 32), width(view[1], 18, 32), width(facts.words, 18, 32));
    const box = frame(w, 166, `M${n(X)} ${n(Y + 86)}h${n(w)}M${n(X)} ${n(Y + 126)}h${n(w)}`);
    cell(facts.site, 14, 10, 20, 700);
    view.forEach((words, i) => cell(words, 14, 36 + i * 22));
    cell(facts.date, 14, 95);
    cell(facts.words, 14, 135);
    return box;
  }
  const sign = 72;
  const [b1, b2] = [width(facts.date, 18, 28), width(facts.words, 18, 28)];
  const w = Math.max(width(facts.site, 24, 30) + sign, width(facts.view, 18, 30) + sign, b1 + b2);
  const box = frame(w, 100, `M${n(X)} ${n(Y + 67)}h${n(w)}M${n(X + b1)} ${n(Y + 67)}v33M${n(X + w - sign)} ${n(Y)}v67`);
  cell(facts.site, 14, 7, 24, 700);
  cell(facts.view, 14, 38);
  cell(facts.date, 14, 73);
  cell(facts.words, b1 + 14, 73);
  if (place) projection(d, x + w - sign / 2, y + 33);
  return box;
}

/** The small sign that tells how to read a drawing: the three directions in space. */
function projection({ pen, ink }, x, y) {
  const [a, b, o] = [19, 11, y + 5];
  pen.line(`M${n(x)} ${n(o)}v-22M${n(x)} ${n(o)}l${a} ${b}M${n(x)} ${n(o)}l${-a} ${b}`, mid);
  pen.flat(arrow([x, o - 31], [0, -1], 11) + arrow([x + a + 7, o + b + 4], [0.866, 0.5], 11) + arrow([x - a - 7, o + b + 4], [-0.866, 0.5], 11), ink.white);
}

/**
 * A round picture of a small part, enlarged, where the page is free: as large as possible and as near as possible to
 * the point `wish`. `small` is the middle of the small part, which gets a ring. `paint(x, y, R)` draws the large one.
 */
function detail(d, [wx, wy], shapes, boxes, small, paint) {
  if (d.small) return;
  for (const R of [88, 80, 72, 64]) {
    let best = null;
    for (let x = EDGE + R; x <= WIDE - EDGE - R; x += 12)
      for (let y = 524 + R; y <= HIGH - EDGE - R; y += 12) {
        const far = Math.hypot(x - wx, y - wy);
        if (far > 170 || (best && far >= best.far)) continue;
        const box = { x: x - R, y: y - R - 28, w: 2 * R, h: 2 * R + 28 };
        if (boxes.some((b) => boxesMeet(box, b, 16)) || shapes.some((q) => touches({ x: box.x - 14, y: box.y - 6, w: box.w + 28, h: box.h + 14 }, q))) continue;
        best = { x, y, far };
      }
    if (!best) continue;
    d.pen.face(disc(best.x, best.y, R), d.ink.d1, bold);
    paint(best.x, best.y, R);
    write(d, 'DETAIL A', best.x, best.y - R - 28, { align: 'center', weight: 700 });
    d.pen.line(disc(...small, 34), thin);
    write(d, 'A', small[0], small[1] - 58, { align: 'center', weight: 700 });
    return;
  }
}

// ---------- Drawing 1: the machine as a stack of layers ----------

/** Which plates to use: no two of the same tone on top of each other, and a good one on top. */
function pickPlates(r, count, way) {
  const names = r.mix(Object.keys(PLATES).filter((k) => way === 'flat' || !PLATES[k].flat));
  const out = [];
  while (out.length < count) {
    const last = out[out.length - 1];
    const k = names.findIndex(
      (q) =>
        !last || (PLATES[q].tone !== PLATES[last].tone && PLATES[q].round !== PLATES[last].round) || (PLATES[q].tone !== PLATES[last].tone && !PLATES[q].round),
    );
    out.push(names.splice(Math.max(0, k), 1)[0]);
  }
  return out;
}

/** A screw above its hole; `size` 1 is the small one on the drawing. */
function screw(f, { ink, pen }, u, v, w, size = 1) {
  const width = size > 1 ? mid : 1.3;
  const turns = size > 1 ? 7 : 3;
  f.can(u, v, 3.4 * size, w, w + 20 * size, [ink.pale, size > 1 ? ink.milk : ink.pale, size > 1 ? ink.t3 : ink.t2], width);
  pen.line(
    range(turns).map((i) => f.arc(u, v, 3.4 * size, f.front - Math.PI / 2, f.front + Math.PI / 2, w + size * (3 + (i * 15) / turns))),
    size > 1 ? 2 : 1.1,
    size > 1 ? ink.base : ink.d1,
  );
  f.can(u, v, 8 * size, w + 20 * size, w + 26 * size, [ink.white, ink.milk, ink.t3], width);
  pen.line(f.path([[u - 4 * size, v], [u + 4 * size, v]], w + 26 * size), 1.8 * Math.min(4, size), ink.base);
}

/** Layers above each other, one per heading, with the screws that hold them together. */
function stack(d) {
  const { pen, ink, r, heads, small } = d;
  const count = Math.max(3, heads.length);
  const words = heads.some(Boolean) && !small;
  const flip = r.yes() ? 1 : -1; // 1: the title block is on the left
  const twoSides = r.yes(0.6);
  const round = r.yes(0.3);
  d.round = round;
  const angle = [30, 28, 26.5, 25, 24][count - 3];
  const space = spaceOf(angle);
  const sideOf = (i) => (i % 2 ? flip : -flip);
  // how many characters fit beside a drawing in the middle at cx and `half` wide to each side
  const charsAt = (side, cx, half, gap, size) => Math.floor((Math.abs(cx + side * (half + gap) - (side < 0 ? 0 : WIDE)) - EDGE - 28) / (GLYPH * size));
  const slim = [262, 248, 230, 216, 206][count - 3];
  // labels on both sides when all of them fit there, otherwise all on one side
  const both =
    words && !round && twoSides &&
    heads.every((t, i) => {
      const c = charsAt(sideOf(i), 450 + flip * 14, slim * space.c, 48, 18);
      return fitted(t, c) === t && block(t, c).lines <= 3;
    });
  const total =
    (round ? 1.2 : 1) * (both ? slim : (small ? [330, 316, 300, 288, 276] : !words ? [316, 300, 280, 262, 250] : [272, 262, 254, 244, 234])[count - 3]);
  const lean = round ? 0.5 : r.pick([0.5, 0.5, 0.54, 0.46]);
  const [A, B] = [total * lean, total * (1 - lean)];
  const corner = round ? A : r.pick([0.12, 0.2, 0.32]) * total * 0.5;
  const thick = count > 5 ? 11 : 14;
  const screws = !round && count < 6;
  const reach = total - 0.586 * corner; // a round corner ends a little earlier than a sharp one
  const [half, deep] = [reach * space.c, 2 * reach * space.s]; // half the width and the full depth of a plate on the page
  const top = screws ? 560 : 512;
  const bottom = (small ? 1126 : 1168) - thick; // small: a little higher, for the large title block
  const step = (bottom - top - deep) / (count - 1);
  const cx = small ? 450 + flip * 40 : !words ? 450 + flip * 64 : both ? 450 + flip * 14 : flip > 0 ? WIDE - 88 - half : 88 + half;
  const names = pickPlates(r, count, 'flat');
  const places = range(count).map((i) => placeOf(pen, space, 'flat', [cx, top + deep / 2 + i * step]));
  const rim = corner * 0.293; // how far a round corner stays behind a sharp one

  // the shadow on the floor and the feet, then the layers from the lowest to the highest
  const floor = places[count - 1].move(0, 0, -thick - 9);
  pen.flat(floor.move(16, -16).round(-A - 4, -B - 4, A + 4, B + 4, corner), ink.d1);
  if (!round) for (const [u, v] of [[-A, B], [A, -B], [A, B]]) floor.can(u * 0.86, v * 0.86, 13, 0, 12, [ink.t1, ink.t1, ink.d2], mid);
  for (let i = count - 1; i >= 0; i--) {
    const f = places[i];
    const { draw, tone, round: disc } = PLATES[names[i]];
    if (i < count - 1)
      for (const [u, v] of [[-A + rim, B - rim], [A - rim, -B + rim]])
        pen.line(`${f.path([[u, v]], -thick)}V${n(places[i + 1].at(u, v)[1])}`, thin, ink.milk, '9 6');
    f.slab(A, B, corner, -thick, 0, tonesOf(ink, 'flat')[tone], bold);
    const room = round ? (disc ? 0.95 : 0.7) : 0.9;
    draw(f, d, A * room, B * room, Math.min(70, Math.max(24, step - thick - 10)));
  }
  if (screws) {
    const [a, b] = [A - Math.max(13, corner * 0.6), B - Math.max(13, corner * 0.6)];
    for (const [u, v] of [[-a, -b], [a, -b], [-a, b]]) {
      pen.line(`${places[0].path([[u, v]])}v-22`, thin, ink.milk, '5 4');
      screw(places[0], d, u, v, 26);
    }
  }

  // the title block, and the size of the article
  const form = both || !words ? 'column' : 'card';
  const plate = titleBlock(d, form);
  const [tx, ty] = [flip > 0 ? EDGE : WIDE - EDGE - plate.w, HIGH - EDGE - plate.h];
  titleBlock(d, form, tx, ty);
  if (both) {
    // along the front edge of the lowest layer
    const f = places[count - 1].move(0, 0, -thick);
    const at = (q, along) => (flip > 0 ? f.at(A + q, along) : f.at(along, B + q));
    const long = flip > 0 ? B : A;
    dimension(d, at(30, long), at(30, -long), [[at(8, long), at(38, long)], [at(8, -long), at(38, -long)]], { chars: 6, dx: flip * 46, dy: 22, middle: 0.66 });
  } else {
    // from the top of the first layer to the foot of the last
    const x = flip > 0 ? WIDE - 46 : 46;
    dimension(d, [x, top], [x, bottom + thick], [top, bottom + thick].map((y) => [[cx + flip * 26, y], [x + flip * 10, y]]), { chars: 6 });
  }

  // the callouts
  const anchor = (i, side) => places[i].at(side < 0 ? -A + rim + 9 : A - rim - 9, side < 0 ? B - rim - 9 : -B + rim + 9);
  for (const side of [-1, 1]) {
    const edge = cx + side * half; // where the layers end on this side
    const gap = small ? 46 : both || !words ? 48 : 62;
    const bx = edge + side * gap;
    const size = both || count > 5 ? 18 : 20;
    const chars = charsAt(side, cx, half, gap, size);
    const items = heads.map((text) => fitted(text, chars))
      .map((text, i) => ({ text, i, y: anchor(i, side)[1], h: words ? Math.max(34, block(text, chars).lines * LEAD * size) : small ? 56 : 34 }))
      .filter(({ i }) => (both || !words ? sideOf(i) : -flip) === side);
    settle(items, 498, side === -flip ? ty - 20 : 1150);
    for (const { text, i, y } of items) {
      const to = anchor(i, side);
      leader(d, Math.abs(to[1] - y) < 1.5 ? [[bx, to[1]], to] : [[bx, y], [edge + side * 14, y], to]);
      badge(d, i + 1, bx, y);
      if (words && text)
        write(d, text, bx + side * 25, y - (block(text, chars).lines * LEAD * size) / 2, { chars, size, align: side < 0 ? 'right' : 'left', weight: 700 });
    }
  }
  if (screws) {
    // the screw, enlarged, in the free corner beside the top layer
    const shape = hull([[-A, B], [A, -B], [-A, -B], [A, B]].flatMap(([u, v]) => [places[0].at(u, v, 60), places[count - 1].at(u, v, -thick - 12)]));
    const lines = d.leaders.map((pts) => {
      const [xs, ys] = [pts.map((q) => q[0]), pts.map((q) => q[1])];
      return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    });
    const side = both ? flip : -flip;
    const v = side > 0 ? [A - Math.max(13, corner * 0.6), -B + Math.max(13, corner * 0.6)] : [-A + Math.max(13, corner * 0.6), B - Math.max(13, corner * 0.6)];
    detail(d, [450 + side * 330, 620], [shape], [...d.labels.map(boxOf), ...lines], places[0].at(...v, 40), (x, y, R) =>
      screw(placeOf(pen, space, 'flat', [x, y + R * 0.62]), d, 0, 0, 0, R / 21),
    );
  }
  return `an imaginary machine taken apart into layers: ${list(names.map((k) => PLATES[k].name))}`;
}

// ---------- Drawing 2: the machine pulled apart along its axle ----------

/** A six-sided nut on the axle. */
function nut(f, { pen, ink }, w, R) {
  f.solid(around(6, R, 0.3), w, w + R * 0.8, [ink.white, ink.milk, ink.t3], mid);
  pen.face(f.disc(0, 0, R * 0.52, w + R * 0.8), ink.d2, thin);
}

/** The bolt that holds everything together; it points along w. */
function bolt(f, { pen, ink }, w, R) {
  f.solid(around(6, R, 0.3), w, w + R * 0.7, [ink.t3, ink.milk, ink.t2], R > 15 ? mid : thin);
  f.can(0, 0, R * 0.5, w + R * 0.7, w + R * 3.4, [ink.pale, ink.milk, ink.t3], R > 15 ? mid : thin);
  const half = [f.front - Math.PI / 2, f.front + Math.PI / 2];
  pen.line(range(R > 15 ? 8 : 4).map((i, _, all) => f.arc(0, 0, R * 0.5, ...half, w + R * (1.3 + (i * 1.95) / all.length))), R > 15 ? 1.8 : 1.2, ink.base);
}

/** Upright plates on one axle, one per heading, between a bolt and a nut. */
function row(d) {
  const { pen, ink, r, heads, small } = d;
  const count = Math.max(3, heads.length);
  const words = heads.some(Boolean) && !small;
  const way = r.pick(['right', 'left']);
  const side = way === 'right' ? 1 : -1; // where the nearest plate is
  const space = spaceOf(30);
  const [between, wide, high] = [[212, 252, 226], [172, 222, 206], [140, 196, 194], [118, 176, 184], [102, 162, 176]][count - 3];
  const round = r.yes(0.35);
  d.round = round;
  const [A, B] = round ? [(wide + high) * 0.27, (wide + high) * 0.27] : [wide / 2, high / 2];
  const corner = round ? A : r.pick([0.14, 0.24]) * A;
  const thick = count > 5 ? 10 : 13;
  const length = between * (count - 1);
  const ends = [A + 52, length + Math.max(A * 1.5, 130) + 20]; // how far the axle reaches: behind the farthest plate, before the nearest
  const x0 = 450 - side * ((ends[1] - ends[0]) / 2) * space.c;
  const tall = round ? A * Math.hypot(1, space.s) : A * space.s + B; // from the middle of a plate to its highest point
  const y0 = 516 + (564 - 2 * tall - length * space.s) / 2 + tall;
  const far = placeOf(pen, space, way, [x0, y0]);
  const names = pickPlates(r, count, way);
  const at = (i) => far.move(0, 0, i * between);

  // from the farthest plate to the nearest, with the axle between them
  const axle = (a, b) => pen.line(line([far.at(0, 0, a), far.at(0, 0, b)]), mid, ink.milk, '12 5 3 5');
  axle(-A - 30, -thick);
  bolt(far, d, -A - 52, 11);
  range(count).forEach((i) => {
    const f = at(i);
    const { draw, tone, round: disc } = PLATES[names[i]];
    f.slab(A, round ? A : B, corner, -thick, 0, tonesOf(ink, way)[tone], bold);
    const room = round ? (disc ? 0.95 : 0.7) : 0.9;
    draw(f, d, A * room, (round ? A : B) * room, Math.min(46, between * 0.34));
    if (i < count - 1) axle(i * between + 14, (i + 1) * between - thick);
  });
  axle(length + 14, ends[1] + 16);
  nut(far, d, ends[1] - 20, 24);

  // title block and size
  titleBlock(d, 'strip', EDGE, HIGH - EDGE - 42);
  const [xa, xb] = [x0 - side * A * space.c, x0 + side * (A + length) * space.c].sort((a, b) => a - b);
  dimension(d, [xa, 1102], [xb, 1102], [xa, xb].map((x) => [[x, 1090], [x, 1112]]), { middle: side > 0 ? 0.8 : 0.2 });

  // callouts: the far plates have theirs beside the upper corner, the near ones beside the lower corner
  const rim = round ? 0.707 : 1 - (0.293 * corner) / A;
  const spot = (i, upper) => at(i).at((upper ? side : -side) * A * rim, (upper ? -1 : 1) * (round ? A * rim : B - 0.293 * corner));
  const split = Math.ceil(heads.length / 2);
  for (const upper of [true, false]) {
    const out = upper ? side : -side; // which way the words go
    const items = heads.map((text, i) => ({ text, i })).filter(({ i }) => i < split === upper).map(({ text, i }) => {
        const [x, y] = spot(i, upper);
        const bx = x + out * 44;
        const chars = Math.min(25, Math.floor(((out > 0 ? WIDE - EDGE - bx : bx - EDGE) - 26) / (GLYPH * 18)));
        const label = words ? trimmed(text, chars, count > 4 ? 2 : 3) : '';
        return { label, chars, i, x, bx, y: y + (upper ? 8 : -8), h: label ? Math.max(30, block(label, chars).lines * LEAD * 18) : 30 };
      });
    settle(items, 492, 1084, 5);
    for (const { label, chars, i, x, bx, y } of items) {
      leader(d, [[bx, y], [x - out * 6, y]]);
      badge(d, i + 1, bx, y);
      if (label) write(d, label, bx + out * 25, y - (block(label, chars).lines * LEAD * 18) / 2, { chars, align: out < 0 ? 'right' : 'left', weight: 700 });
    }
  }

  // the free corner shows the bolt, enlarged
  const shapes = range(count).map((i) => {
    const f = at(i);
    const q = round ? A : B;
    return hull([[-A, -q], [A, -q], [A, q], [-A, q]].flatMap(([u, v]) => [f.at(u, v), f.at(u, v, -thick)]));
  });
  detail(d, [450 - side * 330, 990], shapes, [...d.labels.map(boxOf), { x: xa, y: 1090, w: xb - xa, h: 22 }], far.at(0, 0, -A - 34), (x, y, R) =>
    bolt(placeOf(pen, space, way, [x - side * R * 0.62, y - R * 0.36]), d, 0, R * 0.36),
  );
  return `an imaginary machine pulled apart along its axle: ${list(names.map((k) => PLATES[k].name))}`;
}

// ---------- Houses and machines of a plant ----------
// Each one stands on a flat place f (its middle, on the ground) and has half a footprint: a along u, b along v, and a
// height h it should not pass by much. It returns the point its callout leads to.

/** The two walls of a box that we see: on both, x runs to the right and y runs down from the top edge. */
const wallsOf = (f, a, b, h, w = 0) => ({ L: f.turn('left', -a, b, w + h), R: f.turn('right', a, b, w + h), wide: 2 * a, deep: 2 * b });
const boxShape = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const stone = (ink) => [ink.t3, ink.t1, ink.d2];

/** The two walls of a ground floor: a gate where the conveyor passes, windows elsewhere. `gates` is set by the drawing. */
function groundFloor(f, { pen, ink, gates = {} }, a, b, h, w = 0) {
  const { L, R, wide, deep } = wallsOf(f, a, b, h, w);
  const [panes, holes] = [[], []];
  for (const [wall, long, gate] of [[L, wide, gates.L], [R, deep, gates.R]]) {
    if (gate) {
      holes.push(wall.area(boxShape(long / 2 - 19, Math.max(h * 0.14, h - 34), 38, Math.min(h * 0.86, 34))));
      continue;
    }
    const count = 4;
    const step = (long * 0.84) / count;
    panes.push(...range(count).map((i) => wall.area(boxShape(long * 0.08 + step * (i + 0.2), h * 0.24, step * 0.6, Math.min(h * 0.4, step * 0.8)))));
  }
  pen.flat(panes, ink.white);
  pen.face(holes, ink.d3, thin);
}

/** A cone that stands on the page's point (x, y), its foot `w` wide to each side. */
function cone({ pen }, x, y, w, high, [light, dark]) {
  const e = w * 0.577;
  const t = Math.asin(Math.min(0.98, e / high));
  const [tx, ty] = [w * Math.cos(t), -e * Math.sin(t)];
  pen.face(`M${n(x - tx)} ${n(y + ty)}A${n(w)} ${n(e)} 0 1 0 ${n(x + tx)} ${n(y + ty)}L${n(x)} ${n(y - high)}Z`, light, mid);
  pen.flat(`M${n(x + w * 0.4)} ${n(y + e * 0.9)}A${n(w)} ${n(e)} 0 0 0 ${n(x + tx - 1)} ${n(y + ty + 1)}L${n(x + 0.5)} ${n(y - high + 3)}Z`, dark);
}

/** Puffs of smoke or steam that drift to the right. */
function smoke({ pen, ink, r }, x, y, size = 1) {
  const puffs = [[0, 0, 5], [6, -13, 8], [18, -24, 11], [36, -32, 14]].map(([px, py, q]) => [x + px * size + r.from(-2, 2), y + py * size, q * size]);
  const ring = (q) =>
    puffs.map(
        ([px, py, R]) => `M${n(px - R - q)} ${n(py)}a${n(R + q)} ${n(R + q)} 0 1 1 ${n(2 * R + 2 * q)} 0a${n(R + q)} ${n(R + q)} 0 1 1 ${n(-2 * R - 2 * q)} 0Z`,
      )
      .join('');
  pen.flat(ring(1.2), ink.white);
  pen.flat(ring(-0.6), ink.t3);
}

/** A factory hall with a saw-tooth roof. */
function hall(f, d, a, b, h) {
  const { pen, ink } = d;
  const low = h * 0.58;
  const teeth = 3;
  const step = (2 * a) / teeth;
  const t = step * 0.6;
  f.box(-a, -b, a, b, 0, low, [ink.t2, ink.t1, ink.d2]);
  range(teeth).forEach((i) => {
    const [u0, u1] = [-a + i * step, -a + (i + 1) * step];
    const q = (u, v, w) => f.at(u, v, w);
    pen.face(poly([q(u0, -b, low), q(u1, -b, low + t), q(u1, b, low + t), q(u0, b, low)]), ink.t3);
    pen.face(poly([q(u1, -b, low), q(u1, -b, low + t), q(u1, b, low + t), q(u1, b, low)]), ink.milk);
    pen.line(range(5).map((j) => { const v = -b + ((j + 1) * 2 * b) / 6; return line([q(u1, v, low), q(u1, v, low + t)]); }), 1.2, ink.t2);
    pen.face(poly([q(u0, b, low), q(u1, b, low + t), q(u1, b, low)]), ink.t1);
  });
  groundFloor(f, d, a, b, low);
  return f.at(a * 0.1, -b * 0.3, low + t * 0.5);
}

/** Four round tanks of different heights. */
function tanks(f, { pen, ink, r }, a, b, h) {
  f.box(-a, -b, a, b, 0, 12, [ink.t1, ink.d1, ink.d2]);
  const R = Math.min(a, b) * 0.44;
  const g = f.move(0, 0, 12);
  const list = [[-0.48, -0.48, 1], [0.5, -0.5, 0.8], [-0.5, 0.5, 0.68], [0.5, 0.5, r.from(0.4, 0.56)]].map(([u, v, k]) => [u * a, v * b, (h - 12) * k * 0.86])
    .sort((x, y) => f.near(...x) - f.near(...y));
  const white = r.whole(1, 3);
  pen.flat(list.map(([u, v]) => g.shadeCan(u, v, R, 8)), ink.d2);
  list.forEach(([u, v, w], i) => {
    const pale = i === white;
    g.can(u, v, R, 0, w, pale ? [ink.white, ink.milk, ink.t3] : [ink.t3, ink.t2, ink.d1]);
    pen.face(g.dome(u, v, R * 0.98, w), pale ? ink.white : ink.t3);
    pen.line([0.3, 0.62].map((k) => g.arc(u, v, R, g.front - Math.PI * 0.75 + Math.PI / 4, g.front + Math.PI / 2, w * k)), thin, pale ? ink.t3 : ink.white);
  });
  const [u, v, w] = list[0];
  return g.at(u, v, w + R * 0.7);
}

/** A mast of steel bars with a dish on it. */
function mast(f, d, a, b, h) {
  const { pen, ink } = d;
  const low = h * 0.2;
  f.box(-a * 0.9, -b * 0.9, a * 0.9, b * 0.9, 0, low, stone(ink));
  groundFloor(f, d, a * 0.9, b * 0.9, low);
  const q = (k) => 0.5 * (1 - k * 0.78);
  const top = h * 0.92;
  const levels = 6;
  const corner = (i, k) => f.at([-1, 1, 1, -1][i] * a * q(k), [-1, -1, 1, 1][i] * b * q(k), low + (top - low) * k);
  const at = range(levels + 1).map((i) => 1 - (1 - i / levels) ** 1.25);
  const legs = (list) => list.map((i) => line([corner(i, 0), corner(i, 1)])).join('');
  const lattice = (i, j) =>
    range(levels).map(
        (l) =>
          line([corner(i, at[l]), corner(j, at[l + 1])]) + line([corner(j, at[l]), corner(i, at[l + 1])]) + line([corner(i, at[l + 1]), corner(j, at[l + 1])]),
      )
      .join('');
  pen.line(legs([0]) + lattice(0, 1) + lattice(3, 0), 1.2, ink.pale);
  pen.line(lattice(3, 2) + lattice(1, 2), 1.4);
  pen.line(legs([1, 2, 3]), 2.4);
  const [x, y] = f.at(0, 0, top);
  pen.line(`M${n(x)} ${n(y)}v-26`, 2.4);
  pen.raw(`<circle cx="${n(x)}" cy="${n(y - 28)}" r="4.5" fill="${ink.white}" stroke="none"/>`);
  const wave = (q, k) => `M${n(x + k * q * 0.72)} ${n(y - 28 - q * 0.72)}a${q} ${q} 0 0 ${k > 0 ? 1 : 0} 0 ${n(q * 1.44)}`; // k: 1 right, -1 left
  pen.line([12, 21, 30].flatMap((q) => [wave(q, 1), wave(q, -1)]), 2);
  return corner(2, 0.36);
}

/** A workshop with two chimneys that smoke. */
function chimneys(f, d, a, b, h) {
  const { pen, ink } = d;
  const low = h * 0.46;
  const stacks = [[-a * 0.5, -b * 0.5, h * 0.98], [a * 0.12, -b * 0.5, h * 0.84]];
  f.box(-a, -b, a, b, 0, low, stone(ink));
  pen.flat(stacks.map(([u, v]) => f.shadeCan(u, v, 13, 30, low)), ink.t1);
  stacks.forEach(([u, v, w], i) => {
    const [x, y] = f.at(u, v, w);
    smoke(d, x + 3, y - 8, i ? 0.8 : 1);
    f.can(u, v, 12, low, w, [ink.d3, ink.milk, ink.t3]);
    pen.line([0.72, 0.86].map((k) => f.arc(u, v, 12, f.front - Math.PI / 2, f.front + Math.PI / 2, low + (w - low) * k)), 3.4, ink.base);
  });
  groundFloor(f, d, a, b, low);
  return f.at(a * 0.55, b * 0.2, low);
}

/** Cabinets full of computers. */
function servers(f, { pen, ink, r }, a, b, h) {
  const count = 3;
  const w = (2 * a) / count;
  const top = h * 0.82;
  f.box(-a, -b, a, b, 0, 8, [ink.t1, ink.d1, ink.d2]);
  pen.flat(f.shadeBox(-a + 4, -b * 0.7, a - 7, b * 0.7, 8, 8), ink.d2);
  range(count).forEach((i) => {
    const [u0, u1, v0, v1] = [-a + i * w + 3, -a + (i + 1) * w - 3, -b * 0.72, b * 0.72];
    f.box(u0, v0, u1, v1, 8, top, [ink.t3, ink.d1, ink.d3]);
    const L = f.turn('left', u0, v1, top);
    const [x, y] = [u1 - u0, top - 8];
    const rows = Math.max(4, Math.round(y / 13));
    pen.line(range(rows).map((j) => L.path([[x * 0.14, ((j + 0.6) * y) / (rows + 0.2)], [x * 0.62, ((j + 0.6) * y) / (rows + 0.2)]])), 2.4, ink.t3);
    pen.line(
      range(rows).filter(() => r.yes(0.75)).map((j) => L.path([[x * 0.8, ((j + 0.6) * y) / (rows + 0.2)], [x * 0.8 + 0.1, ((j + 0.6) * y) / (rows + 0.2)]])),
      4,
    );
  });
  return f.at(0, 0, top);
}

/** An observatory: a drum with a dome that is a little open. */
function observatory(f, { pen, ink }, a, b, h) {
  const R = Math.min(a, b) * 0.92;
  const low = h * 0.42;
  pen.flat(f.shadeCan(0, 0, R, low), ink.d1);
  f.can(0, 0, R, 0, low, [ink.t2, ink.t1, ink.d2]);
  pen.line(
    range(9).map((i) => {
      const t = f.front - Math.PI / 2 + ((i + 0.5) / 9) * Math.PI;
      return `${f.path([[R * Math.cos(t), R * Math.sin(t)]], low * 0.3)}V${n(f.at(R * Math.cos(t), R * Math.sin(t), low * 0.72)[1])}`;
    }),
    6.5,
    ink.milk,
  );
  f.can(0, 0, R * 1.05, low, low + 7, [ink.t3, ink.t2, ink.d1]);
  const g = f.move(0, 0, low + 7);
  const q = R * 0.94;
  const [x, y] = g.at(0, 0);
  const k = q * 1.2247;
  pen.face(g.dome(0, 0, q), ink.milk);
  // the opening runs from the top down the front, a telescope looks out of it
  pen.face(stamp('M-.05 -.98Q.62 -.9 .72 -.02L.42 .14Q.36 -.7 -.25 -.92Z', x, y, k), ink.d3);
  const telescope = stamp('M.36 -.42L1.02 -1.02', x, y, k);
  pen.line(telescope, 15);
  pen.line(telescope, 11, ink.t3);
  pen.line(stamp('M-.5 -.86Q-.62 -.3 -.52 .3', x, y, k), thin, ink.t3);
  return g.at(-R * 0.35, R * 0.35, k * 0.45);
}

/** A tower with a clock on both sides. */
function clockTower(f, d, a, b, h) {
  const { pen, ink, r } = d;
  const [low, top, q] = [h * 0.3, h * 0.78, Math.min(a, b) * 0.52];
  f.box(-a, -b, a, b, 0, low, stone(ink));
  groundFloor(f, d, a, b, low);
  pen.flat(f.shadeBox(-q, -q, q, q, 30, low), ink.t1);
  f.box(-q, -q, q, q, low, top, stone(ink));
  f.box(-q - 4, -q - 4, q + 4, q + 4, top, top + 6, [ink.t3, ink.t2, ink.d1]);
  const tip = f.at(0, 0, h * 1.02);
  const [p0, p1, p2] = [f.at(-q - 2, q + 2, top + 6), f.at(q + 2, q + 2, top + 6), f.at(q + 2, -q - 2, top + 6)];
  pen.face([p0, p1, tip], ink.t2);
  pen.face([p1, p2, tip], ink.d2);
  const { L, R } = wallsOf(f, q, q, top - low, low);
  const t = r.from(0, 6);
  for (const wall of [L, R]) {
    const [cx, cy, R0] = [q, q * 1.02, q * 0.72];
    pen.face(wall.disc(cx, cy, R0), ink.white, mid);
    pen.line(
      wall.path([[cx + R0 * 0.62 * Math.cos(t), cy + R0 * 0.62 * Math.sin(t)], [cx, cy], [cx + R0 * 0.4 * Math.cos(t + 2), cy + R0 * 0.4 * Math.sin(t + 2)]]),
      2.6,
      ink.base,
    );
  }
  return f.at(q * 0.2, q * 0.6, top + (h - top) * 0.4);
}

/** A hoarding with a graph on it. */
function hoarding(f, d, a, b, h) {
  const { pen, ink } = d;
  const low = h * 0.24;
  f.box(-a, -b, a, b, 0, low, stone(ink));
  groundFloor(f, d, a, b, low);
  pen.line([-0.6, 0.6].map((u) => f.path([[a * u, 0]], low) + `V${n(f.at(a * u, 0, low + 22)[1])}`), 4);
  const [A, B] = [a * 1.12, (h - low - 14) / 2];
  const g = f.turn('left', 0, 0, low + 14 + B);
  g.slab(A + 3, B + 3, 5, -7, 0, [ink.t1, ink.t3, ink.d2]);
  screen(g, d, A, B, 0, 'graph');
  return g.at(-A * 0.7, B * 0.6);
}

/** A tower crane with a crate on its hook. */
function crane(f, { pen, ink, r }, a, b, h) {
  const q = 8;
  const top = h * 0.86;
  const out = a * 2.1;
  f.box(-a * 0.8, -b * 0.8, a * 0.8, b * 0.8, 0, 14, stone(ink));
  const levels = Math.round(top / 18);
  const bar = (pts) => pts.map((p) => line(p)).join('');
  const zig = (e1, e2, count, at) => range(count).flatMap((i) => [[at(e1, i), at(e2, i + 1)], [at(e2, i + 1), at(e2, i)]]);
  const post = ([u, v], i) => f.at(u, v, 14 + ((top - 14) * i) / levels);
  pen.line(bar([...zig([-q, q], [q, q], levels, post), ...zig([q, q], [q, -q], levels, post)]), 1.3);
  pen.line(bar([[-q, q], [q, q], [q, -q]].map((c) => [post(c, 0), post(c, levels)])), 2.2);
  // the arm runs to the back right, a counterweight sits behind
  const arm = (v, w) => f.at(q, -v, top + w);
  const span = 9;
  const arms = range(span + 1).map((i) => -24 + (i * (out + 24)) / span);
  pen.line(bar(arms.slice(1).flatMap((v, i) => [[arm(arms[i], 0), arm((arms[i] + v) / 2, 12)], [arm((arms[i] + v) / 2, 12), arm(v, 0)]])), 1.3);
  pen.line(
    bar([[arm(-24, 0), arm(out, 0)], [arm(-24, 12), arm(out - 8, 12)], [arm(0, 12), arm(0, 34)], [arm(0, 34), arm(out * 0.7, 12)], [arm(0, 34), arm(-24, 12)]]),
    2,
  );
  f.box(0, 14, 16, 30, top - 16, top + 2, [ink.white, ink.milk, ink.t3]);
  const hook = arm(out * r.from(0.62, 0.8), 0);
  const long = h * r.from(0.2, 0.32);
  pen.line(`M${n(hook[0])} ${n(hook[1])}v${n(long)}`, 1.6);
  const g = placeOf(pen, spaceOf(30), 'flat', [hook[0], hook[1] + long + 26]);
  g.box(-13, -13, 13, 13, 0, 22, [ink.white, ink.milk, ink.t3]);
  pen.line(line([g.at(-13, 13, 22), hook.map((v, i) => (i ? v + long : v)), g.at(13, -13, 22)]), thin);
  return g.at(4, -4, 22);
}

/** A machine hall with its cog wheels on the outside. */
function mill(f, d, a, b, h) {
  const { pen, ink, r, gates = {} } = d;
  const top = h * 0.74;
  f.box(-a, -b, a, b, 0, top, stone(ink));
  f.box(-a * 0.62, -b * 0.62, a * 0.1, b * 0.1, top, top + h * 0.2, stone(ink));
  const L = f.turn('left', 0, b, gates.L ? top * 0.62 : top * 0.5);
  const k = Math.min(a, top * 0.62);
  const wheels = [{ u: -a * 0.3, v: 0, R: k * 0.5, z: 12, t: r.from(0, 0.5) }];
  const way = r.from(-0.7, -0.3);
  const small = k * 0.292;
  wheels.push({
    u: wheels[0].u + (wheels[0].R + small) * Math.cos(way),
    v: (wheels[0].R + small) * Math.sin(way),
    R: small,
    z: 7,
    t: way + Math.PI + Math.PI / 7 - ((way - wheels[0].t) * 12) / 7,
  });
  wheels.forEach((w, i) => {
    L.solid(clockwise(cog(w.u, w.v, w.R, w.z, w.t)), 2, 9, i ? [ink.white, ink.milk, ink.t3] : [ink.pale, ink.t3, ink.d1], thin);
    pen.face(L.disc(w.u, w.v, w.R * 0.3, 9), i ? ink.t3 : ink.d1, thin);
  });
  if (gates.L || gates.R) groundFloor(f, { ...d, gates: { L: gates.L, R: gates.R || !gates.R } }, a, b, 40);
  if (!gates.R) fan(f.turn('right', a, 0, top * 0.55), d, b * 0.7, top * 0.36);
  return f.at(a * 0.55, -b * 0.3, top);
}

/** A wind turbine beside its hut. */
function turbine(f, { pen, ink, r }, a, b, h) {
  f.box(-a * 0.9, -b * 0.9, a * 0.9, b * 0.9, 0, 12, stone(ink));
  f.box(a * 0.1, -b * 0.6, a * 0.7, b * 0.6, 12, 40, stone(ink));
  const [x, y] = f.at(-a * 0.35, 0, 12);
  const top = h * 0.72;
  pen.face(`M${n(x - 7)} ${n(y)}L${n(x - 3)} ${n(y - top)}h7L${n(x + 7)} ${n(y)}Z`, ink.milk);
  const g = f.turn('left', -a * 0.35, 10, 12 + top);
  const t = -Math.PI / 2 + r.from(-0.4, 0.4);
  const long = h * 0.4;
  for (const i of range(3)) pen.face(g.area(turned([[0, -3], [long * 0.22, -7], [long, -1], [long, 1], [0, 3]], t + (i * 2 * Math.PI) / 3)), ink.white, thin);
  g.can(0, 0, 5, -10, 5, [ink.white, ink.milk, ink.t3], thin);
  return f.at(-a * 0.35, 0, top * 0.5);
}

/** A house of glass with plants in it. */
function glasshouse(f, { pen, ink, r }, a, b, h) {
  const low = h * 0.42;
  const top = Math.min(h * 0.92, low + b * 0.9);
  f.box(-a, -b, a, b, 0, 6, [ink.t1, ink.d1, ink.d2]);
  pen.flat(
    poly([f.at(-a, b, 6), f.at(a, b, 6), f.at(a, b, low), f.at(-a, b, low)]) +
      poly([f.at(a, b, 6), f.at(a, -b, 6), f.at(a, -b, low), f.at(a, 0, top), f.at(a, b, low)]),
    ink.d2,
  );
  const green = range(5).map((i) => {
    const [x, y] = f.at(a * (i * 0.37 - 0.84), b * 0.7, 8);
    const R = r.from(7, 12);
    return `M${n(x - R)} ${n(y)}v${n(-R)}a${n(R)} ${n(R)} 0 0 1 ${n(2 * R)} 0v${n(R)}Z`;
  });
  pen.face(green, ink.t3, 1.2);
  const roof = poly([f.at(-a, b, low), f.at(a, b, low), f.at(a, 0, top), f.at(-a, 0, top)]);
  pen.face(roof, ink.pale);
  const bars = range(7).map((i) => -a + (i * 2 * a) / 6);
  pen.line(
    bars.map((u) => line([f.at(u, b, 6), f.at(u, b, low), f.at(u, 0, top)])).join('') + line([f.at(-a, b, 6), f.at(a, b, 6)]) +
      line([f.at(-a, b * 0.5, (low + top) / 2), f.at(a, b * 0.5, (low + top) / 2)]),
    thin,
  );
  pen.line(
    [
      poly([f.at(a, b, 6), f.at(a, -b, 6), f.at(a, -b, low), f.at(a, 0, top), f.at(a, b, low)]),
      line([f.at(a, b, low), f.at(a, -b, low)]),
      ...[-0.5, 0, 0.5].map((v) => line([f.at(a, b * v, 6), f.at(a, b * v, low + (top - low) * (1 - Math.abs(v)))])),
    ],
    thin,
  );
  return f.at(-a * 0.2, b * 0.4, (low + top) / 2 + 4);
}

/** A lighthouse, lit. */
function lighthouse(f, { pen, ink }, a, b, h) {
  f.box(-a * 0.9, -b * 0.9, a * 0.9, b * 0.9, 0, 12, stone(ink));
  const [x, y] = f.at(0, 0, 12);
  const top = h * 0.7;
  const [r0, r1] = [a * 0.44, a * 0.3];
  const wide = (k) => (r0 + (r1 - r0) * k) * 1.2247;
  const e = 0.577;
  const on = (k, side) => `${n(x + side * wide(k))} ${n(y - top * k)}`; // on the left (-1) or right (1) edge, k of the way up
  const ring = (k) => `A${n(wide(k))} ${n(wide(k) * e)} 0 0`;
  const part = (k0, k1) => `M${on(k1, -1)}L${on(k0, -1)}${ring(k0)} 0 ${on(k0, 1)}L${on(k1, 1)}${ring(k1)} 1 ${on(k1, -1)}Z`;
  pen.flat(
    poly([[x, y - top - 16], [x + 96, y - top - 44], [x + 96, y - top + 2]]) + poly([[x, y - top - 16], [x - 96, y - top - 44], [x - 96, y - top + 2]]),
    ink.t1,
  );
  range(5).forEach((i) => pen.face(part(i / 5, (i + 1) / 5), i % 2 ? ink.d1 : ink.white, mid));
  const g = f.move(0, 0, 12 + top);
  g.can(0, 0, r1 * 1.3, 0, 5, [ink.t3, ink.t2, ink.d1]);
  g.can(0, 0, r1 * 0.72, 5, 26, [ink.white, ink.white, ink.milk]);
  pen.face(g.dome(0, 0, r1 * 0.95, 26), ink.d1);
  return [x, y - top * 0.5];
}

/** A light bulb as big as a house. */
function lightbulb(f, d, a, b, h) {
  const { pen, ink } = d;
  const low = h * 0.26;
  f.box(-a, -b, a, b, 0, low, stone(ink));
  groundFloor(f, d, a, b, low);
  const q = Math.min(a, b) * 0.36;
  const g = f.move(0, 0, low);
  pen.flat(g.shadeCan(0, 0, q * 1.3, 20), ink.t1);
  range(3).forEach((i) => g.can(0, 0, q, i * 7, i * 7 + 5, [ink.pale, ink.t3, ink.t1], thin));
  const [x, y] = g.at(0, 0, 21);
  const R = Math.min(a * 0.8, (h - low - 21) * 0.42);
  const k = q * 1.12;
  pen.face(
    [
      `M${n(x - k)} ${n(y)}C${n(x - k)} ${n(y - R * 0.6)} ${n(x - R)} ${n(y - R * 0.7)} ${n(x - R)} ${n(y - R * 1.35)}`,
      `A${n(R)} ${n(R)} 0 0 1 ${n(x + R)} ${n(y - R * 1.35)}`,
      `C${n(x + R)} ${n(y - R * 0.7)} ${n(x + k)} ${n(y - R * 0.6)} ${n(x + k)} ${n(y)}A${n(k)} ${n(k * 0.577)} 0 0 1 ${n(x - k)} ${n(y)}Z`,
    ],
    ink.milk,
    2.4,
  );
  pen.line(`M${n(x - 5)} ${n(y + 2)}L${n(x - 10)} ${n(y - R * 1.15)}l5 -8 5 8 5 -8 5 8L${n(x + 5)} ${n(y + 2)}`, 2, ink.base);
  const rays = range(9).map((i) => {
    const t = Math.PI * (1.02 + (i / 8) * 0.96);
    const [cx, cy] = [x, y - R * 1.35];
    return `M${n(cx + (R + 9) * Math.cos(t))} ${n(cy + (R + 9) * Math.sin(t))}L${n(cx + (R + 21) * Math.cos(t))} ${n(cy + (R + 21) * Math.sin(t))}`;
  });
  pen.line(rays, 2.4);
  return [x + R * 0.45, y - R * 0.9];
}

/** A press that comes down between four columns. */
function press(f, d, a, b, h) {
  const { pen, ink } = d;
  const [low, gap, top] = [h * 0.26, h * 0.68, h * 0.9];
  const [p, q] = [a * 0.78, b * 0.78];
  f.box(-a, -b, a, b, 0, low, stone(ink));
  groundFloor(f, d, a, b, low);
  const post = ([u, v]) => f.can(u * p, v * q, 6, low, gap + 4, [ink.white, ink.white, ink.pale], thin);
  post([-1, -1]);
  f.box(-a * 0.55, -b * 0.55, a * 0.55, b * 0.55, low, low + 7, [ink.white, ink.milk, ink.t3], thin);
  f.box(-a * 0.5, -b * 0.5, a * 0.5, b * 0.5, low + 17, low + 33, [ink.t3, ink.t2, ink.d1], thin);
  f.can(0, 0, a * 0.16, low + 33, gap + 4, [ink.pale, ink.milk, ink.t3], thin);
  [[1, -1], [-1, 1], [1, 1]].forEach(post);
  f.box(-a, -b, a, b, gap, top, stone(ink));
  const { L, R } = wallsOf(f, a, b, top - gap, gap);
  const H = top - gap;
  for (const [wall, w] of [[L, 2 * a], [R, 2 * b]])
    pen.line(range(8).map((i) => wall.path([[w * (0.08 + i * 0.11), H * 0.86], [w * (0.15 + i * 0.11), H * 0.5]])), 4);
  f.can(-a * 0.1, -b * 0.1, a * 0.36, top, top + h * 0.14, [ink.t3, ink.t2, ink.d1]);
  return f.at(a * 0.5, -b * 0.2, top);
}

/** Books, piled up like a house, with a door in the lowest one. */
function books(f, { pen, ink, r }, a, b, h) {
  const count = h > 90 ? 4 : 3;
  const t = (h * 0.86) / count;
  const tones = r.mix([[ink.t3, ink.d1], [ink.t2, ink.base], [ink.pale, ink.t2], [ink.t1, ink.d2]]);
  let end;
  range(count).forEach((i) => {
    const [du, dv] = i ? [r.from(-0.1, 0.06) * a, r.from(-0.1, 0.06) * b] : [0, 0];
    const k = 1 - i * 0.05;
    const [u0, v0, u1, v1, w] = [-a * k + du, -b * k + dv, a * k + du, b * k + dv, i * t];
    const [cover, spine] = tones[i];
    f.box(u0, v0, u1, v1, w, w + 3, [cover, spine, ink.d2], thin);
    f.box(u0 + 4, v0 + 4, u1 - 5, v1, w + 3, w + t - 3, [ink.white, spine, ink.white], thin); // the spine looks to the left, the pages to the right
    const R = f.turn('right', u1 - 5, v1, w + t - 3);
    pen.line(range(3).map((j) => R.path([[2, ((j + 1) * (t - 6)) / 4], [v1 - v0 - 6, ((j + 1) * (t - 6)) / 4]])), 1.1, ink.t3);
    const L = f.turn('left', u0, v1, w + t - 3);
    pen.line([0.12, 0.2, 0.86].map((q) => L.path([[(u1 - u0) * q, 1], [(u1 - u0) * q, t - 7]])), thin, ink.milk);
    f.box(u0, v0, u1, v1, w + t - 3, w + t, [cover, spine, ink.d2], thin);
    end = f.at((u0 + u1) / 2 + a * 0.3, (v0 + v1) / 2 - b * 0.3, w + t);
  });
  return end;
}

/** A cup of coffee: the power station. */
function coffee(f, d, a, b, h) {
  const { pen, ink } = d;
  const R = Math.min(a, b) * 0.62;
  const top = h * 0.72;
  pen.flat(f.shadeCan(0, 0, R * 1.5, 8), ink.d1);
  f.can(0, 0, R * 1.5, 0, 7, [ink.t3, ink.t2, ink.d1]);
  const [x, y] = f.at(R * 0.72, -R * 0.72, top * 0.58);
  const s = R * 0.62;
  for (const [w, c] of [[13, ink.white], [8.6, ink.t3]])
    pen.line(`M${n(x)} ${n(y - s)}c${n(s * 1.5)} ${n(-s * 0.3)} ${n(s * 1.5)} ${n(s * 1.9)} ${n(-s * 0.1)} ${n(s * 1.7)}`, w, c);
  f.can(0, 0, R, 7, top, [ink.white, ink.milk, ink.t3], 2.4);
  pen.face(f.disc(0, 0, R * 0.86, top), ink.d2, thin);
  pen.line(f.arc(0, 0, R * 0.66, 2.6, 4.4, top), 2, ink.t3);
  const [cx, cy] = f.at(0, 0, top);
  const up = h * 0.32;
  pen.line(
    [-0.4, 0, 0.4].map((k, i) => {
      const px = cx + R * k * 1.4;
      const q = up * [0.8, 1, 0.75][i];
      return `M${n(px)} ${n(cy - 4)}c-10 ${n(-q * 0.3)} 10 ${n(-q * 0.5)} 0 ${n(-q)}`;
    }),
    2.6,
  );
  return f.at(-R * 0.2, R * 0.9, top * 0.5);
}

/** A water tank on four legs. */
function waterTower(f, { pen, ink }, a, b, h) {
  const [p, low, top] = [Math.min(a, b) * 0.62, h * 0.46, h * 0.8];
  const R = Math.min(a, b) * 0.8;
  f.box(-a * 0.9, -b * 0.9, a * 0.9, b * 0.9, 0, 10, stone(ink));
  const foot = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const at = (i, k) => f.at(foot[i][0] * p * (1.15 - 0.25 * k), foot[i][1] * p * (1.15 - 0.25 * k), 10 + (low - 10) * k);
  const brace = (i, j) => line([at(i, 0), at(j, 1)]) + line([at(j, 0), at(i, 1)]);
  pen.line(brace(0, 1) + brace(3, 0) + line([at(0, 0), at(0, 1)]), thin, ink.pale);
  f.can(0, 0, 6, 10, low, [ink.t3, ink.t2, ink.d1], thin);
  pen.line(brace(3, 2) + brace(1, 2), thin);
  pen.line([1, 2, 3].map((i) => line([at(i, 0), at(i, 1)])).join(''), 3.4);
  f.can(0, 0, R, low, top, [ink.t3, ink.t2, ink.d1]);
  pen.line([0.25, 0.75].map((k) => f.arc(0, 0, R, f.front - Math.PI / 2, f.front + Math.PI / 2, low + (top - low) * k)), thin);
  cone({ pen, ink }, ...f.at(0, 0, top), R * 1.2247 * 1.06, h * 0.2, [ink.white, ink.pale]);
  return f.at(-R * 0.3, R * 0.8, (low + top) / 2);
}

/** Pencils in a pot, as tall as chimneys. */
function pencils(f, { pen, ink }, a, b, h) {
  const R = Math.min(a, b) * 0.74;
  const low = h * 0.44;
  pen.flat(f.shadeCan(0, 0, R, 30), ink.d1);
  f.can(0, 0, R, 0, low, [ink.d3, ink.t2, ink.d1]);
  const list = [[-0.42, -0.4, 1], [0.42, -0.42, 0.82], [0, 0.1, 0.94], [-0.4, 0.42, 0.72]].map(([u, v, k]) => [u * R, v * R, h * k]);
  const [x0, y0] = f.at(0, 0, low);
  const w = R * 1.2247;
  list.forEach(([u, v, top], i) => {
    const [x, y] = f.at(u, v, 0);
    const s = 9;
    const tip = 22;
    const tone = [[ink.t3, ink.t1], [ink.white, ink.pale], [ink.pale, ink.t2], [ink.t2, ink.d1]][i];
    pen.flat(poly([[x - s, y - low * 0.9], [x - s, y - top + tip], [x + s * 0.2, y - top + tip + 4], [x + s * 0.2, y - low * 0.9]]), tone[0]);
    pen.flat(poly([[x + s * 0.2, y - low * 0.9], [x + s * 0.2, y - top + tip + 4], [x + s, y - top + tip], [x + s, y - low * 0.9]]), tone[1]);
    pen.face(poly([[x - s, y - top + tip], [x, y - top], [x + s, y - top + tip], [x + s * 0.2, y - top + tip + 4]]), ink.white, thin);
    pen.flat(poly([[x - 3, y - top + 7], [x, y - top], [x + 3, y - top + 7]]), ink.d3);
    pen.line(`M${n(x - s)} ${n(y - low * 0.9)}V${n(y - top + tip)}M${n(x + s)} ${n(y - low * 0.9)}V${n(y - top + tip)}`, thin);
  });
  // the front of the pot covers their feet
  const skirt = (dx, dy) =>
    [
      `M${n(x0 + dx)} ${n(y0 + dy)}A${n(w)} ${n(w * 0.577)} 0 0 0 ${n(x0 + w - 1)} ${n(y0)}V${n(y0 + low * 0.7)}`,
      `A${n(w)} ${n(w * 0.577)} 0 0 1 ${n(x0 + dx)} ${n(y0 + low * 0.7 + dy)}Z`,
    ].join('');
  pen.flat(skirt(1 - w, 0), ink.t2);
  pen.flat(skirt(w * 0.36, w * 0.54), ink.d1);
  pen.line(
    [
      `M${n(x0 - w)} ${n(y0)}A${n(w)} ${n(w * 0.577)} 0 0 0 ${n(x0 + w)} ${n(y0)}`,
      f.arc(0, 0, R, f.front - Math.PI / 2, f.front + Math.PI / 2, low * 0.72),
      f.arc(0, 0, R, f.front - Math.PI / 2, f.front + Math.PI / 2, low * 0.3),
    ],
    mid,
  );
  return f.at(-R * 0.2, R * 0.9, low * 0.5);
}

/** A rocket on its pad. */
function rocket(f, { pen, ink }, a, b, h) {
  f.box(-a, -b, a, b, 0, 12, stone(ink));
  pen.line(f.disc(0, 0, Math.min(a, b) * 0.74, 12), mid);
  const [x, y] = f.at(0, 0, 22);
  const w = a * 0.34;
  const top = h * 0.98;
  const body = top * 0.62;
  const fin = (k) => poly([[x + k * w, y - body * 0.34], [x + k * w * 2.1, y - 2], [x + k * w * 2.1, y + 14], [x + k * w, y - 2]]);
  pen.face(fin(-1), ink.t2);
  pen.face(fin(1), ink.d2);
  pen.face(
    [
      `M${n(x - w)} ${n(y)}V${n(y - body)}C${n(x - w)} ${n(y - top * 0.82)} ${n(x - w * 0.4)} ${n(y - top * 0.95)} ${n(x)} ${n(y - top)}`,
      `C${n(x + w * 0.4)} ${n(y - top * 0.95)} ${n(x + w)} ${n(y - top * 0.82)} ${n(x + w)} ${n(y - body)}V${n(y)}`,
      `A${n(w)} ${n(w * 0.577)} 0 0 1 ${n(x - w)} ${n(y)}Z`,
    ],
    ink.white,
    mid,
  );
  pen.flat(
    [
      `M${n(x + w * 0.35)} ${n(y + w * 0.53)}V${n(y - body)}`,
      `C${n(x + w * 0.35)} ${n(y - top * 0.85)} ${n(x + w * 0.2)} ${n(y - top * 0.95)} ${n(x)} ${n(y - top)}`,
      `C${n(x + w * 0.4)} ${n(y - top * 0.95)} ${n(x + w)} ${n(y - top * 0.82)} ${n(x + w)} ${n(y - body)}V${n(y)}Z`,
    ],
    ink.pale,
  );
  pen.face(poly([[x - 4, y - body * 0.4], [x + 3, y - body * 0.4], [x + 3, y + 16], [x - 4, y + 16]]), ink.d1, thin);
  pen.raw(`<circle cx="${n(x - w * 0.12)}" cy="${n(y - body * 0.86)}" r="${n(w * 0.46)}" fill="${ink.d2}" stroke="${ink.t3}" stroke-width="2.4"/>`);
  return [x - w * 0.3, y - body * 0.5];
}

/** Crates, ready to go. */
function crates(f, { pen, ink, r }, a, b, h) {
  const s = Math.min(a, b) * 0.46;
  const t = Math.min(s * 1.7, h * 0.48);
  f.box(-a, -b, a, b, 0, 6, [ink.t1, ink.d1, ink.d2]);
  const list = [[-0.5, -0.5, 0], [0.5, -0.5, 0], [-0.5, 0.5, 0], [0.5, 0.5, 0], [-0.5, -0.5, 1], [0.42, -0.5, 1]].slice(0, h > 60 ? 6 : 5);
  const white = r.whole(1, list.length - 1);
  list.forEach(([u, v, floor], i) => {
    const [cu, cv, w] = [u * a, v * b, 6 + floor * t];
    const pale = i === white;
    f.box(cu - s, cv - s, cu + s, cv + s, w, w + t, pale ? [ink.white, ink.milk, ink.t3] : [ink.t3, ink.t1, ink.d1]);
    const L = f.turn('left', cu - s, cv + s, w + t);
    const R = f.turn('right', cu + s, cv + s, w + t);
    const on = pale ? ink.base : ink.white;
    pen.line([L.path([[s, 0], [s, t * 0.34]]), R.path([[s, 0], [s, t * 0.34]]), f.path([[cu, cv - s], [cu, cv + s]], w + t)], 3, pale ? ink.t3 : ink.pale);
    pen.line(L.path([[s * 1.4, t * 0.78], [s * 1.8, t * 0.78]]), 2, on);
  });
  return f.at(a * 0.42, -b * 0.5, 6 + 2 * t);
}

/** A control desk with a screen, buttons and levers. */
function controlDesk(f, d, a, b, h) {
  const { pen, ink } = d;
  const [low, top] = [h * 0.34, h * 0.86];
  f.box(-a, -b, a, b, 0, 6, [ink.t1, ink.d1, ink.d2]);
  f.box(-a * 0.9, -b * 0.8, a * 0.9, -b * 0.4, 6, top, stone(ink));
  const q = f.at;
  const [u0, u1, v0, v1] = [-a * 0.9, a * 0.9, -b * 0.4, b * 0.8];
  pen.face(poly([q(u0, v1, 6), q(u1, v1, 6), q(u1, v1, low), q(u0, v1, low)]), ink.t1);
  pen.face(poly([q(u1, v1, 6), q(u1, v0, 6), q(u1, v0, low * 1.7), q(u1, v1, low)]), ink.d2);
  pen.face(poly([q(u0, v1, low), q(u1, v1, low), q(u1, v0, low * 1.7), q(u0, v0, low * 1.7)]), ink.t3);
  const on = (x, y) => {
    const k = (y + 1) / 2;
    return q(u0 + ((x + 1) / 2) * (u1 - u0), v0 + k * (v1 - v0), low * 1.7 - k * low * 0.7);
  };
  pen.flat(
    [-0.7, -0.4, -0.1].flatMap((x) =>
      [-0.5, 0, 0.5].map((y) => poly([on(x - 0.09, y - 0.15), on(x + 0.09, y - 0.15), on(x + 0.09, y + 0.15), on(x - 0.09, y + 0.15)])),
    ),
    ink.d1,
  );
  pen.flat(
    [
      [-0.7, -0.5],
      [-0.1, 0],
      [-0.4, 0.5],
    ].map(([x, y]) => poly([on(x - 0.09, y - 0.15), on(x + 0.09, y - 0.15), on(x + 0.09, y + 0.15), on(x - 0.09, y + 0.15)])),
    ink.white,
  );
  for (const x of [0.3, 0.56, 0.82]) {
    const [px, py] = on(x, 0.2);
    pen.line(`M${n(px)} ${n(py)}l4 -15`, 2.4);
    pen.raw(`<circle cx="${n(px + 4)}" cy="${n(py - 17)}" r="4" fill="${ink.white}" stroke="none"/>`);
  }
  const L = f.turn('left', u0, -b * 0.4, top);
  const [w, y] = [u1 - u0, top - low * 1.7];
  pen.flat(L.area(boxShape(w * 0.07, y * 0.16, w * 0.86, y * 0.66)), ink.milk);
  pen.line(L.path(range(9).map((i) => [w * (0.12 + i * 0.095), y * (0.5 + [0, 0, -0.18, 0.22, -0.26, 0.12, 0, -0.08, 0][i])])), 2.2, ink.base);
  return f.at(a * 0.5, -b * 0.6, top);
}

/** A row of solar panels. */
function solar(f, { pen, ink }, a, b, h) {
  const rise = Math.min(h * 0.6, 34);
  f.box(-a, -b, a, b, 0, 6, [ink.t1, ink.d1, ink.d2]);
  for (const k of [-0.62, 0.06, 0.74]) {
    const [v0, v1] = [b * (k - 0.32), b * (k + 0.24)];
    const at = (x, y) => f.at(-a * 0.9 + 1.8 * a * x, v0 + (v1 - v0) * y, 10 + rise * (1 - y));
    pen.flat(poly([f.at(-a * 0.9, v1, 6), f.at(a * 0.95, v1, 6), f.at(a * 0.98, v0 - 6, 6), f.at(-a * 0.9, v0, 6)]), ink.d2);
    pen.line([0.15, 0.85].map((x) => line([at(x, 0), f.at(-a * 0.9 + 1.8 * a * x, v0, 6)])).join(''), mid);
    pen.face(poly([at(0, 0), at(1, 0), at(1, 1), at(0, 1)]), ink.d1);
    pen.line([1, 2, 3, 4, 5].map((i) => line([at(i / 6, 0), at(i / 6, 1)])).join('') + line([at(0, 0.5), at(1, 0.5)]), 1.2, ink.pale);
    pen.flat(poly([at(0.68, 0), at(0.8, 0), at(0.62, 1), at(0.5, 1)]), ink.t3);
  }
  return f.at(a * 0.3, -b * 0.62, 10 + rise * 0.6);
}

/**
 * All houses: how each is drawn, where it suits (high ones stand at the back, low ones in front) and its name for the
 * description. The rest keeps words away from it: `walls` is how much of h the walls take, `crown` is what sticks out
 * above them, as boxes: from x to x beside the middle, and how high, as a part of h plus a few units.
 */
const HOUSES = {
  hall: { draw: hall, size: 'low mid', name: 'a factory hall' },
  tanks: { draw: tanks, size: 'mid', crown: [[-28, 28, 0.86, 54], [-69, 69, 0.69, 34]], name: 'four tanks' },
  mast: { draw: mast, size: 'high', crown: [[-36, 36, 0.92, 64]], name: 'a radio mast' },
  chimneys: { draw: chimneys, size: 'mid high', walls: 0.48, crown: [[-18, 80, 0.98, 80]], name: 'a workshop with chimneys' },
  servers: { draw: servers, size: 'low mid', name: 'a row of server cabinets' },
  observatory: { draw: observatory, size: 'mid', crown: [[-56, 90, 0.42, 66]], name: 'an observatory' },
  clockTower: { draw: clockTower, size: 'high', crown: [[-34, 34, 1.02, 4], [-51, 51, 0.78, 18]], name: 'a clock tower' },
  hoarding: { draw: hoarding, size: 'high mid', crown: [[-56, 56, 1, 34]], name: 'a hoarding with a graph' },
  crane: { draw: crane, size: 'high', crown: [[-24, 116, 0.86, 94]], name: 'a crane' },
  mill: { draw: mill, size: 'mid', name: 'a mill with cog wheels' },
  turbine: { draw: turbine, size: 'high', crown: [[-86, 56, 1.12, 24]], name: 'a wind turbine' },
  glasshouse: { draw: glasshouse, size: 'low', name: 'a glasshouse' },
  lighthouse: { draw: lighthouse, size: 'high', crown: [[-96, 96, 0.7, 74]], name: 'a lighthouse' },
  lightbulb: { draw: lightbulb, size: 'high', crown: [[-62, 62, 1, 14]], name: 'a giant light bulb' },
  press: { draw: press, size: 'mid', name: 'a press' },
  books: { draw: books, size: 'low mid', name: 'a pile of giant books' },
  coffee: { draw: coffee, size: 'mid', crown: [[-46, 66, 1.04, 12]], name: 'a giant cup of coffee' },
  waterTower: { draw: waterTower, size: 'high', crown: [[-52, 52, 1, 6]], name: 'a water tower' },
  pencils: { draw: pencils, size: 'high mid', crown: [[-44, 44, 1, 14]], name: 'a pot of giant pencils' },
  rocket: { draw: rocket, size: 'high', crown: [[-36, 36, 0.98, 26]], name: 'a rocket' },
  crates: { draw: crates, size: 'low', walls: 1.07, name: 'a pile of crates' },
  controlDesk: { draw: controlDesk, size: 'low', name: 'a control desk' },
  solar: { draw: solar, size: 'low', name: 'solar panels' },
};

// ---------- Finding a free place for the callouts ----------

/** Does a line from a to b run through a box? */
function passes([[x1, y1], [x2, y2]], { x, y, w, h }) {
  let [from, to] = [0, 1];
  for (const [p, d, lo, hi] of [[x1, x2 - x1, x, x + w], [y1, y2 - y1, y, y + h]]) {
    if (!d) { if (p < lo || p > hi) return false; continue; }
    const [t1, t2] = [(lo - p) / d, (hi - p) / d];
    from = Math.max(from, Math.min(t1, t2));
    to = Math.min(to, Math.max(t1, t2));
  }
  return from <= to;
}

/** The page as a grid of small cells that know which shapes lie on them. */
function mapOf(shapes, cell = 9) {
  const [cols, rows] = [Math.ceil(WIDE / cell), Math.ceil(HIGH / cell)];
  const on = range(cols * rows).map(() => []);
  const cellOf = (v, most) => Math.max(0, Math.min(most - 1, Math.floor(v / cell)));
  for (const shape of shapes) {
    const [xs, ys] = [shape.map((p) => p[0]), shape.map((p) => p[1])];
    for (let j = cellOf(Math.min(...ys), rows); j <= cellOf(Math.max(...ys), rows); j++) {
      for (let i = cellOf(Math.min(...xs), cols); i <= cellOf(Math.max(...xs), cols); i++)
        if (inside([(i + 0.5) * cell, (j + 0.5) * cell], shape)) on[j * cols + i].push(shape);
    }
  }
  // how many cells are taken above and to the left of each corner: tells at once whether a box is free
  const sum = new Int32Array((cols + 1) * (rows + 1));
  const at = (i, j) => j * (cols + 1) + i;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) sum[at(i + 1, j + 1)] = sum[at(i + 1, j)] + sum[at(i, j + 1)] - sum[at(i, j)] + (on[j * cols + i].length ? 1 : 0);
  const edge = (v, most) => Math.max(0, Math.min(most, Math.round(v / cell)));
  return {
    free({ x, y, w, h }) {
      const [i0, i1, j0, j1] = [edge(x, cols), edge(x + w, cols), edge(y, rows), edge(y + h, rows)];
      return sum[at(i1, j1)] - sum[at(i1, j0)] - sum[at(i0, j1)] + sum[at(i0, j0)] === 0;
    },
    /** A function that measures how far a line runs over shapes other than `own`. */
    over(own) {
      const foreign = on.map((list) => list.some((q) => !own.includes(q)));
      return ([[x1, y1], [x2, y2]]) => {
        const steps = Math.ceil(Math.hypot(x2 - x1, y2 - y1) / cell);
        let hit = 0;
        for (let i = 0; i <= steps; i++)
          if (foreign[cellOf(y1 + ((y2 - y1) * i) / (steps || 1), rows) * cols + cellOf(x1 + ((x2 - x1) * i) / (steps || 1), cols)]) hit++;
        return hit * cell;
      };
    },
  };
}

/** The same words as blocks of different widths: whole, and shortened for places where that is too much. */
function formsOf(text) {
  const forms = [];
  for (const c of [12, 14, 16, 18, 21, 24])
    for (const words of new Set([text, trimmed(text, c, 3), trimmed(text, c, 2)])) {
      const { chars, lines } = block(words, c);
      const lost = text.length - words.length;
      if (lines < 5 && words.length > text.length * 0.45) forms.push({ words, chars, lines, extra: lost ? 30 + lost * 8 : 0 });
    }
  // a block that is neither smaller nor says more than another one is of no use
  return forms.filter(
    (p, i) =>
      !forms.some(
        (q, j) => q.chars <= p.chars && q.lines <= p.lines && q.extra <= p.extra && (j < i || q.chars < p.chars || q.lines < p.lines || q.extra < p.extra),
      ),
  );
}

/**
 * Looks for the best place for every callout. `parts` have a text, the point to lead to, and their own outlines; no text
 * may lie on `shapes` (outlines) or `boxes`. A leader goes straight up or down from the number and then along one of
 * the two directions of the ground. `price` makes a place less welcome. Returns [{ x, y, side, words, chars, box, path }],
 * or nothing when there is no good way.
 */
function findPlaces(d, parts, shapes, boxes, price) {
  const R = d.small ? 25 : 15;
  const [top, bottom] = [490, HIGH - 32];
  const map = mapOf(shapes);
  const choices = parts.map(({ text, at: [ax, ay], own }) => {
    const best = new Map(); // the cheapest place in every neighbourhood
    const forms = text && !d.small ? formsOf(text) : [{ words: '', chars: 0, lines: 0, extra: 0 }];
    const over = map.over(own);
    for (let x = EDGE + R; x <= WIDE - EDGE - R; x += 12)
      for (let y = top + R; y <= bottom - R; y += 12) {
        const up = y < ay ? 1 : -1;
        const bend = ay - up * Math.abs(ax - x) * 0.577; // 1: the number stands above its part
        if ((bend - y) * up < R + 6) continue;
        const path = Math.abs(ax - x) < 3 ? [[[x, y + up * R], [x, ay]]] : [[[x, y + up * R], [x, bend]], [[x, bend], [ax, ay]]];
        const across = path.reduce((sum, e) => sum + over(e), 0);
        const way = Math.abs(bend - y) + Math.abs(ax - x) * 1.6 + (up < 0 ? 20 : 0) + price(x, y) + 20 * across;
        forms.forEach(({ words, chars, lines, extra }, k) => {
          const [w, h] = [chars ? chars * GLYPH * 18 + 14 : 0, Math.max(2 * R, lines * LEAD * 18)];
          const cost = way + lines * 26 + extra;
          for (const side of chars ? [1, -1] : [1]) {
            // the words stand to the right or to the left
            const box = { x: side > 0 ? x - R : x - R - w, y: y - h / 2, w: 2 * R + w, h };
            if (box.x < EDGE - 1 || box.x + box.w > WIDE - EDGE + 1 || box.y < top || box.y + h > bottom) continue;
            const key = ((k * 2 + (side > 0 ? 1 : 0)) * 100 + Math.round(x / 48)) * 100 + Math.round(y / 36);
            if (
              cost >= (best.get(key)?.cost ?? 1e9) || !map.free({ x: box.x - 12, y: box.y - 7, w: box.w + 24, h: box.h + 14 }) ||
              boxes.some((b) => boxesMeet(box, b, 14))
            )
              continue;
            best.set(key, { x, y, side, words, chars, box, path, cost, over: across });
          }
        });
      }
    return [...best.values()].sort((p, q) => p.cost - q.cost);
  });
  if (choices.some((q) => !q.length)) return null;
  // every callout takes its best place in turn; being in each other's way costs more in every round, until nobody is
  const wide = (b) => ({ x: b.x - 8, y: b.y - 4, w: b.w + 16, h: b.h + 8 });
  // words that face each other without a number between them need more air, or they would read as one sentence
  const facing = (p, q) => (p.x < q.x ? p.side > q.side : q.side > p.side);
  const clash = (p, q) =>
    boxesMeet(p.box, q.box, 13, facing(p, q) ? 36 : 13) || p.path.some((e) => passes(e, wide(q.box)) || q.path.some((g) => meet(e, g))) ||
    q.path.some((e) => passes(e, wide(p.box)));
  const count = parts.length;
  const all = range(count);
  const total = (picks) => picks.reduce((sum, p, i) => sum + p.cost + picks.reduce((more, q, j) => more + (j < i && clash(p, q) ? 1e5 : 0), 0), 0);
  let picks = null;
  let least = Infinity;
  for (const start of all) {
    const now = [];
    for (let round = 0, trouble = true; trouble && round < 14; round++) {
      const fine = 90 * 1.6 ** round;
      trouble = false;
      for (const i of all.map((k) => (k + start) % count)) {
        let [pick, low] = [null, Infinity];
        for (const c of choices[i]) {
          if (c.cost >= low) break;
          let cost = c.cost;
          for (let j = 0; j < count && cost < low; j++) if (j !== i && now[j] && clash(c, now[j])) cost += fine;
          if (cost < low) [pick, low] = [c, cost];
        }
        if (pick !== now[i] || low > pick.cost) trouble = true;
        now[i] = pick;
      }
    }
    const sum = total(now);
    if (sum < least) [picks, least] = [now, sum];
  }
  // then two at a time look for places that are better for both
  for (let again = true; again; ) {
    again = false;
    for (const i of all)
      for (const j of all.slice(i + 1)) {
        const others = picks.filter((_, k) => k !== i && k !== j);
        let low = total(picks) - total(others) - 1;
        const [first, second] = [i, j].map((k, m) => choices[k].filter((c) => c.cost + choices[m ? i : j][0].cost < low && !others.some((q) => clash(c, q))));
        for (const p of first) {
          const q = second.find((c) => p.cost + c.cost >= low || !clash(p, c));
          if (q && p.cost + q.cost < low) {
            [picks[i], picks[j]] = [p, q];
            low = p.cost + q.cost;
            again = true;
          }
        }
      }
  }
  return total(picks) < 1e5 && picks.every((p) => p.over <= 54) ? picks : null;
}

// ---------- Drawing 3: a plant, one house or machine per heading ----------

/** What joins the houses. Each piece runs on the ground f from one point to another, along u or along v. */
const LINKS = {
  belt: { name: 'a conveyor belt', gate: true, draw: conveyor },
  rail: { name: 'a railway', gate: true, draw: railway },
  pipe: { name: 'pipes', gate: false, draw: pipeline },
};
/** A strip on the ground: its box, `at(k, o)` for the point at part k of its length and o beside its middle, its length. */
function strip([u0, v0], [u1, v1], half) {
  const alongU = Math.abs(u1 - u0) > Math.abs(v1 - v0);
  const [from, to] = alongU ? [Math.min(u0, u1), Math.max(u0, u1)] : [Math.min(v0, v1), Math.max(v0, v1)];
  const long = to - from;
  return {
    alongU,
    long,
    box: alongU ? [from, v0 - half, to, v0 + half] : [u0 - half, from, u0 + half, to],
    at: (k, o) => (alongU ? [from + long * k, v0 + o] : [u0 + o, from + long * k]),
  };
}

/** A conveyor belt with parcels on it. */
function conveyor(f, { pen, ink, r }, from, to) {
  const { box, long, at } = strip(from, to, 14);
  const w = 15;
  pen.flat(f.shadeBox(...box, w), ink.d1);
  f.box(...box, 0, w, [ink.pale, ink.t2, ink.d1], mid);
  const count = Math.max(2, Math.round(long / 9));
  pen.line(range(count - 1).map((i) => f.path([at((i + 1) / count, -14), at((i + 1) / count, 14)], w)), 1.1, ink.t3);
  const parcels = Math.floor(long / 38);
  const s = 7.5;
  const list = range(parcels).map((i) => at((i + 0.5 + r.from(-0.12, 0.12)) / parcels, 0));
  f.boxes(list.map(([u, v]) => [u - s, v - s, u + s, v + s, w, w + 11]), [ink.white, ink.milk, ink.t3], thin);
}

/** A railway line, with a train where there is room for one. */
function railway(f, { pen, ink, r }, from, to) {
  const { alongU, box, long, at } = strip(from, to, 17);
  const count = Math.max(3, Math.round(long / 11));
  pen.flat(f.area([[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]]), ink.d2);
  pen.line(range(count).map((i) => f.path([at((i + 0.5) / count, -13), at((i + 0.5) / count, 13)])), 3.4, ink.t3);
  pen.line([-8, 8].map((o) => f.path([at(0, o), at(1, o)], 3)), 2.6);
  const cars = Math.min(3, Math.floor((long - 16) / 32));
  if (cars < 1 || (cars < 2 && r.yes())) return;
  const start = (long - cars * 32) / 2;
  range(cars).forEach((i) => {
    const [a, b] = [start + i * 32 + 2, start + (i + 1) * 32 - 2].map((q) => q / long);
    const engine = i === cars - 1;
    const [p, q] = [at(a, -10), at(b, 10)];
    const [u0, u1] = [Math.min(p[0], q[0]), Math.max(p[0], q[0])];
    const [v0, v1] = [Math.min(p[1], q[1]), Math.max(p[1], q[1])];
    pen.flat(f.shadeBox(u0, v0, u1, v1, 18), ink.d3);
    f.box(u0, v0, u1, v1, 5, engine ? 17 : 24, engine ? [ink.white, ink.milk, ink.t3] : [ink.t3, ink.t1, ink.d2], thin);
    if (engine) {
      const m = alongU ? [u0, v0, u0 + 13, v1] : [u0, v0, u1, v0 + 13];
      f.box(...m, 17, 30, [ink.white, ink.milk, ink.t3], thin);
      const [cu, cv] = alongU ? [u1 - 7, (v0 + v1) / 2] : [(u0 + u1) / 2, v1 - 7];
      f.can(cu, cv, 3.6, 17, 27, [ink.d3, ink.white, ink.pale], thin);
    }
  });
}

/** Two pipes on supports; on a long way sometimes with a valve, whose outline it returns. */
function pipeline(f, { pen, ink, r }, from, to) {
  const { long, at, box } = strip(from, to, 15);
  const w = 17;
  pen.flat(f.shadeBox(...box, 12), ink.d1);
  const posts = Math.max(2, Math.round(long / 46));
  for (const i of range(posts)) {
    const k = (i + 0.5) / posts;
    const [p, q] = [at(k, -15), at(k, 15)];
    pen.line(`${f.path([p])}V${n(f.at(...p, w)[1])}${f.path([q])}V${n(f.at(...q, w)[1])}`, 3, ink.pale);
    pen.line(f.path([p, q], w - 5), 3, ink.pale);
  }
  for (const o of [-7, 8].sort((x, y) => f.near(...at(0.5, x)) - f.near(...at(0.5, y)))) {
    const d = f.path([at(0, o), at(1, o)], w);
    pen.line(d, 13);
    pen.line(d, 9, ink.t2);
    pen.line(f.path([at(0, o), at(1, o)], w + 3), 2.4, ink.milk);
    const rings = Math.floor(long / 40);
    pen.line(range(rings).map((i) => { const [x, y] = f.at(...at((i + 0.7) / rings, o), w); return `M${n(x)} ${n(y - 6.5)}v13`; }), 3.4);
  }
  if (long <= 60 || !r.yes(0.7)) return null;
  const [x, y] = f.at(...at(0.42, -7), w);
  pen.line(`M${n(x)} ${n(y - 6)}v-13`, 3);
  pen.raw(`<ellipse cx="${n(x)}" cy="${n(y - 20)}" rx="10" ry="4.6" fill="none" stroke-width="3.2"/>`);
  return boxShape(x - 12, y - 27, 24, 27);
}

/** A tree in two tones. */
function tree(f, { pen, ink }, u, v, size) {
  const [x, y] = f.at(u, v);
  pen.flat(f.shadeCan(u, v, 7 * size, 24 * size), ink.d1);
  pen.line(`M${n(x)} ${n(y)}v-9`, 3, ink.pale);
  for (const [k, up] of [[1, 7], [0.78, 17], [0.54, 27]]) {
    const [b, t, w] = [y - up * size, y - (up + 17) * size, 9 * size * k];
    pen.face(poly([[x - w, b], [x, t], [x + w, b], [x, b + 4 * size * k]]), ink.t3, 1.3);
    pen.flat(poly([[x, t + 2], [x + w - 1.5, b], [x, b + 4 * size * k - 1]]), ink.d1);
  }
}

/** Someone who keeps the scale. */
function person({ pen, ink }, x, y) {
  pen.flat(`M${n(x)} ${n(y)}l26 -7 3 3 -24 9Z`, ink.d1);
  pen.face(`M${n(x - 7)} ${n(y)}v-19a7 7 0 0 1 14 0v19Z`, ink.white, 1);
  pen.flat(`M${n(x + 1)} ${n(y - 0.5)}v-25a6.5 6.5 0 0 1 5.5 6v19Z`, ink.pale);
  pen.raw(`<circle cx="${n(x)}" cy="${n(y - 32)}" r="6" fill="${ink.white}" stroke="${ink.base}"/>`);
}

/** A pond with a paper boat. */
function pond(f, { pen, ink, r }, u, v) {
  const shore = range(22).map((i) => {
    const t = (i / 22) * 2 * Math.PI;
    const k = 1 + 0.12 * Math.sin(2 * t + 1) + 0.07 * Math.sin(3 * t);
    return f.at(u + 58 * k * Math.cos(t), v + 40 * k * Math.sin(t));
  });
  pen.face(curve(shore, { closed: true }), ink.d2, mid);
  const [x, y] = f.at(u, v);
  pen.line([[-46, 4, 26], [16, 12, 30], [-14, 18, 20], [4, -16, 24]].map(([a, b, l]) => `M${n(x + a)} ${n(y + b)}h${l}`), thin, ink.t3);
  const s = r.pick([-1, 1]);
  const [bx, by] = [x - 4, y - 2];
  pen.face(poly([[bx - 20, by - 5], [bx + 20, by - 5], [bx + 12, by + 5], [bx - 12, by + 5]]), ink.white, 1);
  pen.face(poly([[bx, by - 6], [bx, by - 30], [bx + s * 13, by - 6]]), ink.white, 1);
  pen.flat(poly([[bx - s * 2, by - 6], [bx - s * 2, by - 24], [bx - s * 10, by - 6]]), ink.t3);
}

/** A playing field with two goals and a ball. */
function pitch(f, { pen, ink, r }, u, v) {
  const [a, b] = [62, 42];
  pen.face(f.area(oblong(a, b).map(([x, y]) => [u + x, v + y])), ink.d1, mid);
  const box = (k) => f.path([[u + k * a, v - 18], [u + k * (a - 18), v - 18], [u + k * (a - 18), v + 18], [u + k * a, v + 18]]);
  pen.line([f.path([[u, v - b], [u, v + b]]), f.disc(u, v, 14), box(-1), box(1)], 1.3);
  const [x, y] = f.at(u + r.pick([-1, 1]) * r.from(22, 34), v + r.from(-10, 10), 4);
  pen.flat(disc(x + 5, y + 2, 4), ink.d3);
  pen.face(disc(x, y, 4.5), ink.white, 1);
  for (const k of [-1, 1]) pen.line([[-11, 0], [-11, 14], [11, 14], [11, 0]].map(([q, w]) => f.at(u + k * a, v + q, w)), 2.4);
}

/** A round basin with water that leaps out of its middle. */
function fountain(f, { pen, ink, r }, u, v) {
  pen.flat(f.shadeCan(u, v, 40, 12), ink.d1);
  f.can(u, v, 40, 0, 11, [ink.pale, ink.t3, ink.t1], mid);
  pen.face(f.disc(u, v, 33, 11), ink.d2, thin);
  pen.line(f.disc(u, v, 21, 11), thin, ink.t3);
  f.can(u, v, 7, 11, 32, [ink.white, ink.milk, ink.t3], thin);
  const from = r.from(0, 1);
  const jets = around(8, 24, from, u, v).map(([x, y]) => {
    const [a, b, c] = [f.at(u, v, 32), f.at(u + (x - u) * 0.62, v + (y - v) * 0.62, 66), f.at(x, y, 12)];
    return `M${a.map(n).join(' ')}Q${b.map(n).join(' ')} ${c.map(n).join(' ')}`;
  });
  pen.line(jets, mid);
}

/** Where the houses stand: on the left edge, the back and the right edge of the ground, along the line. */
const SPOTS = { 4: [0, 2, 4, 6], 5: [0, 2, 3, 4, 6], 6: [0, 1, 2, 3, 4, 6], 7: [0, 1, 2, 3, 4, 5, 6] };
const HEIGHTS = [['mid', 104], ['mid', 120], ['high', 168], ['mid', 128], ['mid', 112], ['low', 66], ['low', 60]];

/** Houses on a square of ground, one per heading, joined by a belt, a railway or pipes. */
function plant(d) {
  const { pen, ink, r, heads, small } = d;
  const count = Math.max(4, heads.length);
  const full = heads.length > 5; // many callouts need every free place
  const a = (full ? 26 : r.whole(26, 28)) * 20;
  const b = 960 - a; // the ground: a along u, b along v
  const thick = 20;
  const space = spaceOf(30);
  const f = placeOf(pen, space, 'flat', [450 + ((b - a) / 2) * space.c + (full ? 4 : 10), 1130 - (a + b) / 2]);
  const [near, far] = [76, 78]; // how far the row of houses stands from the edges
  const all = [[near, b - 74], [near, b / 2 + 2], [near, far], [a / 2, far], [a - near, far], [a - near, b / 2 + 4], [a - near, b - 72]];
  const [s1, s2] = [48, 47]; // half the footprint of a house

  // which house goes where: high at the back, low in front
  const names = r.mix(Object.keys(HOUSES));
  const used = [];
  const spots = SPOTS[count].map((i) => {
    const [size, h] = HEIGHTS[i];
    const name = names.find((k) => !used.includes(k) && HOUSES[k].size.includes(size));
    used.push(name);
    return { i, u: all[i][0], v: all[i][1], h: h * r.from(0.94, 1.04), name, ...HOUSES[name] };
  });

  // the ground
  const middle = f.move(a / 2, b / 2);
  pen.flat(middle.move(18, -18, -thick - 6).round(-a / 2, -b / 2, a / 2, b / 2, 14), ink.d1);
  middle.slab(a / 2, b / 2, 14, -thick, 0, [ink.t1, ink.base, ink.d2], bold);
  pen.line(
    [
      ...range(a / 40 - 1).map((i) => f.path([[(i + 1) * 40, 8], [(i + 1) * 40, b - 8]])),
      ...range(b / 40 - 1).map((i) => f.path([[8, (i + 1) * 40], [a - 8, (i + 1) * 40]])),
    ],
    1,
    ink.t2,
  );
  // the shadows of the houses, short enough to stay on the ground
  pen.flat(spots.map(({ u, v, h }) => f.shadeBox(u - s1, v - s2, u + s1, v + s2, Math.min(h, u > a / 2 + 1 ? 40 : 74))), ink.d1);

  // the line from house to house, open at both ends; everything is drawn from the back to the front
  const link = LINKS[r.pick(Object.keys(LINKS))];
  const things = spots.map((q) => ({
    key: q.u + q.v,
    draw: () => {
      q.at = q.draw(f.move(q.u, q.v), { ...d, gates: { L: link.gate && q.i !== 3, R: link.gate && (q.i === 2 || q.i === 3) } }, s1, s2, q.h);
    },
  }));
  const joints = [];
  const valves = [];
  const join = (p, q) => {
    if (Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) > 6) {
      joints.push([p, q]);
      things.push({ key: (p[0] + p[1] + q[0] + q[1]) / 2, draw: () => { const valve = link.draw(f, d, p, q); if (valve) valves.push(valve); } });
    }
  };
  join([near, spots[0].v + s2], [near, b + 6]);
  spots.slice(1).forEach((q, i) => {
    const p = spots[i];
    if (p.u === q.u) join([p.u, Math.min(p.v, q.v) + s2], [p.u, Math.max(p.v, q.v) - s2]); else join([p.u + s1, p.v], [q.u - s1, q.v]);
  });
  join([a - near, spots[count - 1].v + s2], [a - near, b + 6]);

  // trees, something to do in the yard, and somebody to look at it all; its own chance, so that the houses do not depend on it
  const luck = chance(r.whole(1, 1e6));
  const roomy = !full || small; // the words of many callouts need the yard
  const yard = (ku, kv) => [near + 86 + (a - 2 * near - 156) * ku, far + 80 + (b - far - 120) * kv];
  const centre = roomy ? luck.pick([pond, pitch, fountain]) : null; // what the yard is there for
  const [cu, cv] = full ? yard(0.2, 0.42) : yard(0.42, 0.3); // the middle of it
  if (centre) things.push({ key: cu + cv, draw: () => centre(f, { ...d, r: luck }, cu, cv) });
  const inYard = !roomy
    ? [[0, 0, 1.15], [0.17, -0.06, 0.95], [-0.04, 0.2, 0.9]]
    : [[0, 0, 1.15], [0.13, -0.05, 0.9], [-0.05, 0.16, 0.95], [-0.02, 0.5, 1.05], [0.03, 0.66, 0.85], [0.66, -0.06, 1], [0.8, -0.04, 0.85], [0.93, 0.03, 1.1]];
  const wood = luck.mix(inYard).slice(0, roomy ? luck.whole(5, 8) : 3).map(([ku, kv, size]) => [...yard(ku, kv), size])
    .filter(([u, v]) => !centre || Math.abs(u - cu) > 74 || Math.abs(v - cv) > 54); // none in the water
  if (roomy) {
    // a loose row between the houses and each of the two edges at the back (on the right `from` is larger than `to`: no trees)
    const behind = (at, alongU) => {
      const off = luck.from(18, 30);
      return [...(alongU ? [at, off] : [off, at]), luck.from(0.8, 1.2)];
    };
    spots.slice(1).forEach((q, i) => {
      const p = spots[i];
      const alongU = p.v === q.v;
      const [from, to] = alongU ? [p.u + 70, q.u - 58] : [q.v + 70, p.v - 58];
      for (let at = from; at < to; at += luck.from(24, 46)) wood.push(behind(at, alongU));
    });
  }
  for (const [u, v, size] of wood) things.push({ key: u + v, draw: () => tree(f, d, u, v, size) });
  const someone = full ? [16, b - 20] : yard(luck.from(0.3, 0.42), luck.from(0.52, 0.6));
  things.push({ key: someone[0] + someone[1], draw: () => person(d, ...f.at(...someone)) });
  things.sort((p, q) => p.key - q.key).forEach((t) => t.draw());

  // how long it takes to walk along it
  const [e1, e2] = [near + 24, a - near - 24].map((u) => [u, b - 16]);
  dimension(
    d,
    f.at(...e1),
    f.at(...e2),
    [e1, e2].map(([u, v]) => [f.at(u, v - 10), f.at(u, v + 10)]),
    full ? { middle: 0.44, dx: 72, dy: -8 } : { middle: 0.24, dx: 62, dy: -16 },
  );
  // no heading comes close to the reading time, or the two would read as one sentence
  const taken = d.labels.map(boxOf).map((q) => ({ x: q.x - 32, y: q.y - 20, w: q.w + 64, h: q.h + 40 }));

  // title block and callouts; words may stand in the yard, but better not
  const plate = titleBlock(d, 'card');
  const corner = { x: EDGE, y: HIGH - EDGE - plate.h, ...plate };
  titleBlock(d, 'card', corner.x, corner.y);
  const block3 = (u0, v0, u1, v1, w0, w1) =>
    hull(oblong((u1 - u0) / 2, (v1 - v0) / 2).flatMap(([u, v]) => [w0, w1].map((w) => f.at((u0 + u1) / 2 + u, (v0 + v1) / 2 + v, w))));
  for (const q of spots) {
    const { crown = [], walls = crown.length ? 0.4 : 0.96, h } = q;
    const [x, y] = f.at(q.u, q.v);
    q.own = [block3(q.u - s1, q.v - s2, q.u + s1, q.v + s2, 0, h * walls)];
    for (const [x0, x1, k, more] of crown) q.own.push(boxShape(x + x0, y - h * k - more, x1 - x0, h * k + more));
  }
  const ground = block3(0, 0, a, b, -thick, 0);
  const rims = [[0, 0, a, 8], [0, 0, 8, b], [a - 26, 0, a, b], [0, b - 26, a, b]].map((q) => block3(...q, -thick - 8, 0));
  const treetops = wood.map(([u, v]) => { const [x, y] = f.at(u, v); return boxShape(x - 12, y - 54, 30, 58); });
  const shapes = [
    ...rims,
    ...joints.map(([p, q]) => block3(...strip(p, q, 14).box, 0, 26)),
    ...valves,
    ...spots.flatMap((q) => q.own),
    ...(small ? [] : treetops), // the large numbers on a phone may cover a tree
  ];
  if (centre) shapes.push(block3(cu - 66, cv - 46, cu + 66, cv + 46, 0, 10));
  const [px, py] = f.at(...someone);
  const places = findPlaces(
    d,
    heads.map((text, i) => ({ text, at: spots[i].at, own: [...spots[i].own, ...rims, ...treetops] })), // a leader may pass in front of trees
    shapes,
    [corner, ...taken, { x: px - 12, y: py - 42, w: 44, h: 46 }],
    (x, y) => (inside([x, y], ground) ? 90 : 0),
  );
  places?.forEach((q, i) => {
    leader(d, [q.path[0][0], ...q.path.map((e) => e[1])]);
    badge(d, i + 1, q.x, q.y);
    if (q.words)
      write(d, q.words, q.x + q.side * 24, q.y - (block(q.words, q.chars).lines * LEAD * 18) / 2, {
        chars: q.chars,
        align: q.side < 0 ? 'right' : 'left',
        weight: 700,
      });
  });
  if (!places) return null;
  return `an imaginary plant on a square of ground, joined by ${link.name}: ${list(used.map((k) => HOUSES[k].name))}`;
}

// ---------- Mechanisms seen from the front ----------
// Each one fills the box x, y, w, h; y + h is the floor it stands on.

/**
 * A small drawing written as a path around 0 0, moved to x, y and enlarged s times.
 * As in every path, capital letters are places and small ones are steps. No arcs.
 */
const stamp = (path, x, y, s) =>
  path.replace(/([a-z])([^a-z]*)/gi, (_, letter, numbers) => {
    const from = letter === letter.toUpperCase() ? [x, y] : [0, 0];
    return letter + (numbers.match(/-?[\d.]+/g) ?? []).map((q, i) => n(from[/h/i.test(letter) ? 0 : /v/i.test(letter) ? 1 : i % 2] + q * s)).join(' ');
  });

const disc = (x, y, r) => `M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 1 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 1 ${n(-2 * r)} 0Z`;
const roundRect = (x, y, w, h, r) =>
  [
    `M${n(x + r)} ${n(y)}h${n(w - 2 * r)}a${n(r)} ${n(r)} 0 0 1 ${n(r)} ${n(r)}v${n(h - 2 * r)}a${n(r)} ${n(r)} 0 0 1 ${n(-r)} ${n(r)}`,
    `h${n(2 * r - w)}a${n(r)} ${n(r)} 0 0 1 ${n(-r)} ${n(-r)}v${n(2 * r - h)}a${n(r)} ${n(r)} 0 0 1 ${n(r)} ${n(-r)}Z`,
  ].join('');
/** A pipe: a white line with a thinner one in it. */
const pipe = ({ pen, ink }, d, wide, inner = ink.t3) => { pen.line(d, wide); pen.line(d, wide - 4, inner); };
const SPARE = 14; // from a machine to the walls of its room
/** Where a pipe goes into the wall: on the left (side -1) or on the right (side 1) of a machine that ends at x. */
const flange = ({ pen, ink }, x, y, side) => pen.face(rectangle(x + side * (SPARE - 3) - 3, y - 11, 6, 22), ink.pale, mid);
/** A sheet with some lines on it. */
const sheetOf = ({ pen, ink }, x, y, w, h, printed = true) => {
  pen.face(rectangle(x, y, w, h), ink.white, 1);
  if (printed) {
    pen.line(`M${n(x + w * 0.18)} ${n(y + h * 0.2)}h${n(w * 0.4)}`, 3, ink.base);
    pen.line(range(3).map((i) => `M${n(x + w * 0.18)} ${n(y + h * (0.42 + i * 0.18))}h${n(w * (i === 2 ? 0.4 : 0.64))}`), 1.4, ink.t3);
  }
};

/** Cog wheels in a row, each driving the next. */
function gearTrain({ pen, ink, r }, x, y, w, h) {
  const pitch = Math.min(h * 0.42, w * 0.24) / 17; // the radius a single tooth stands for
  const size = (z) => z * pitch;
  const tips = (z) => (z + 1.8) * pitch + 1; // to the middle of the teeth, and to their tips
  const first = r.whole(14, 17);
  const wheels = [{ x: 0, y: r.from(tips(first), h - tips(first)), z: first, t: r.from(0, 0.4) }];
  for (;;) {
    const last = wheels[wheels.length - 1];
    const z = last.z > 12 ? r.whole(8, 11) : r.whole(12, 17);
    const R = size(last.z + z);
    const [lo, hi] = [Math.max(tips(z), last.y - R * 0.7), Math.min(h - tips(z), last.y + R * 0.7)];
    const v = r.yes() ? r.from(lo, (lo + hi) / 2) : r.from((lo + hi) / 2, hi);
    const u = last.x + Math.sqrt(R * R - (v - last.y) ** 2);
    if (u + size(z) - (wheels[0].x - size(first)) > w - 8) break;
    const way = Math.atan2(v - last.y, u - last.x);
    wheels.push({ x: u, y: v, z, t: way + Math.PI + Math.PI / z - ((way - last.t) * last.z) / z });
  }
  const last = wheels[wheels.length - 1];
  const dx = x + (w - (last.x + size(last.z)) + size(first)) / 2;
  const place = wheels.map((q) => ({ ...q, x: q.x + dx, y: q.y + y, R: size(q.z) }));
  pen.line(place.map((q) => `M${n(q.x)} ${n(q.y)}V${n(y + h)}`), 8, ink.d2);
  const [tones, pale] = [r.mix([ink.t3, ink.pale, ink.t2]), r.whole(0, place.length - 1)];
  pen.flat(place.map((q) => disc(q.x + 5, q.y + 6, q.R * 1.04)), ink.d2);
  place.forEach((q, i) => {
    const on = i === pale;
    pen.face(poly(cog(q.x, q.y, q.R, q.z, q.t)), on ? ink.white : tones[i % 3], thin);
    if (q.z > 11) {
      pen.line(disc(q.x, q.y, q.R * 0.8), 1.2, on ? ink.t3 : ink.white);
      pen.face(around(5, q.R * 0.5, q.t, q.x, q.y).map(([u, v]) => disc(u, v, q.R * 0.16)), ink.d1, 1.2);
    }
    pen.face(disc(q.x, q.y, q.R * (q.z > 11 ? 0.18 : 0.32)), on ? ink.t3 : ink.white, thin);
  });
}

/** Shelves full of books, and a ladder. */
function library({ pen, ink, r }, x, y, w, h) {
  const levels = h > 150 ? 2 : 1;
  const high = h / levels;
  const tones = [ink.t3, ink.pale, ink.t2, ink.white, ink.t1, ink.milk];
  for (let l = 0; l < levels; l++) {
    const floor = y + (l + 1) * high - 5;
    let at = x + 6;
    const end = x + w - 8;
    let before = 0; // the height of the book before
    const backs = new Map(tones.map((t) => [t, []]));
    const marks = [];
    while (at < end - 20) {
      const kind = r.next();
      if (kind < 0.09 && at < end - 70) {
        // a few lying flat
        range(3).forEach((i) => {
          const q = r.from(38, 52);
          backs.get(tones[(i * 2 + l) % 6]).push(rectangle(at + r.from(0, 6), floor - 9 * (i + 1), q, 9));
        });
        at += 64;
        before = 0;
        continue;
      }
      if (kind < 0.2 && before && at < end - 50) {
        // one that leans on the book before it
        const t = before * r.from(0.8, 0.95);
        const lean = t * 0.34;
        before = 0;
        backs.get(r.pick(tones)).push(poly([[at, floor - t], [at + 10, floor - t - 3], [at + lean + 10, floor - 3], [at + lean, floor]]));
        at += lean + 14;
        continue;
      }
      const q = r.from(8, 17);
      const t = high * r.from(0.5, 0.8);
      const tone = r.pick(tones);
      before = t;
      backs.get(tone).push(rectangle(at, floor - t, q, t));
      if (q > 11) marks.push(`M${n(at + 3)} ${n(floor - t * 0.78)}h${n(q - 6)}M${n(at + 3)} ${n(floor - t * 0.68)}h${n(q - 6)}`);
      at += q + 1;
    }
    for (const [tone, d] of backs) if (d.length) pen.face(d, tone, thin);
    pen.line(marks, 1.6, ink.d1);
    pen.face(rectangle(x, floor, w, 6), ink.t1, thin);
  }
  const lean = h * 0.2;
  const [lx, top] = [Math.min(x + w * r.from(0.55, 0.78), x + w - lean - 22), y + h * 0.1];
  pen.line(
    `M${n(lx)} ${n(top)}l${n(lean)} ${n(y + h - top)}M${n(lx + 20)} ${n(top)}l${n(lean)} ${n(y + h - top)}${range(Math.floor(h / 22)).map((i) => {
        const k = (i + 0.7) / (h / 22 + 0.4);
        return `M${n(lx + lean * k)} ${n(top + (y + h - top) * k)}h20`;
      })
      .join('')}`,
    3,
  );
}

/** A press that prints whatever comes along on the belt. */
function stampLine(d, x, y, w, h) {
  const { pen, ink } = d;
  const belt = y + h - 26;
  const cx = x + w * 0.5;
  const s = Math.min(h * 0.34, w * 0.2, 46);
  const step = Math.max(s * 1.3, w / 5.2);
  pen.line(`M${n(x + 14)} ${n(belt + 13)}V${n(y + h)}M${n(x + w - 14)} ${n(belt + 13)}V${n(y + h)}`, 5);
  pen.face(roundRect(x, belt, w, 18, 9), ink.t2);
  pen.line(`M${n(x + 9)} ${n(belt + 9)}H${n(x + w - 9)}`, 1.2, ink.milk, '8 6');
  pen.face(range(Math.round(w / 34)).map((i) => disc(x + 9 + (i * (w - 18)) / (Math.round(w / 34) - 1), belt + 9, 5)), ink.d1, thin);
  range(5).forEach((i) => {
    const px = cx + (i - 2) * step - s / 2;
    if (px > x && px + s < x + w) sheetOf(d, px, belt - s * 1.05 - 1.5, s, s * 1.05, i > 2);
  });
  const top = belt - s * 1.05 - 8;
  const wide = s * 1.5;
  pen.face(rectangle(cx - 9, y, 18, top - y - 14), ink.pale);
  pen.face(rectangle(cx - s * 0.62, y, s * 1.24, Math.min(20, h * 0.14)), ink.t3);
  pen.face(roundRect(cx - wide / 2, top - 22, wide, 18, 4), ink.t3);
  pen.face(rectangle(cx - wide * 0.4, top - 4, wide * 0.8, 7), ink.d2, thin);
  pen.line([-1, 1].flatMap((k) => [0, 1].map((i) => `M${n(cx + k * (wide / 2 + 8))} ${n(top - 4 + i * 10)}l${n(k * 12)} ${n(-5 + i * 8)}`)), mid);
}

/** A big clock with a pendulum, between two smaller ones. */
function clockwork({ pen, ink, r }, x, y, w, h) {
  const R = Math.min(h * 0.27, w * 0.17);
  const [cx, cy] = [x + w / 2, y + R + 5];
  const swing = r.pick([-1, 1]) * 0.3;
  const long = h - R * 1.42;
  const [px, py] = [cx + long * Math.sin(swing), cy + long * Math.cos(swing)];
  const [sx, sy] = [long * Math.sin(0.42), long * Math.cos(0.42)]; // the way the weight swings
  pen.line(`M${n(cx - sx)} ${n(cy + sy)}A${n(long)} ${n(long)} 0 0 0 ${n(cx + sx)} ${n(cy + sy)}`, thin, ink.milk, '6 5');
  pen.line(`M${n(cx)} ${n(cy)}L${n(cx - (swing / Math.abs(swing)) * long * 0.29)} ${n(cy + long * 0.95)}`, thin, ink.t3, '6 5');
  pen.line(`M${n(cx)} ${n(cy)}L${n(px)} ${n(py)}`, 4.5);
  pen.face(disc(px, py, R * 0.3), ink.white);
  pen.line(disc(px, py, R * 0.17), 1.4, ink.t3);
  const face = (fx, fy, q, tone, t) => {
    const on = tone === ink.d2 ? ink.white : ink.base;
    const [a, b] = [around(12, q * 0.86, 0, fx, fy), around(12, q * 0.7, 0, fx, fy)];
    pen.face(disc(fx, fy, q), tone, q === R ? 3.4 : mid);
    pen.line(a.map((p, i) => line([p, b[i]])).join(''), q === R ? 2 : 1.4, on);
    pen.line(
      line([[fx + q * 0.62 * Math.cos(t), fy + q * 0.62 * Math.sin(t)], [fx, fy], [fx + q * 0.42 * Math.cos(t + 1.9), fy + q * 0.42 * Math.sin(t + 1.9)]]),
      q === R ? 3.4 : 2.4,
      on,
    );
  };
  face(cx, cy, R, ink.white, r.from(0, 6));
  if (w > R * 5.4) for (const k of [-1, 1]) face(cx + k * Math.min(w * 0.33, R * 2.5), cy + h * 0.1, R * 0.66, ink.d2, r.from(0, 6));
}

/** Flasks, a burner and a cooling coil. */
function laboratory({ pen, ink, r }, x, y, w, h) {
  const table = y + h - 20;
  const cx = x + w * 0.3;
  const s = Math.min((h - 52) / 1.24, w * 0.28);
  pen.face(rectangle(x, table, w, 7), ink.t3);
  pen.line(`M${n(x + 12)} ${n(table + 7)}v13M${n(x + w - 12)} ${n(table + 7)}v13`, 5);
  const burner = s * 0.24;
  const foot = table - burner - 7;
  const neck = s * 0.13;
  pen.face(poly([[cx - 13, table], [cx - 7, table - burner * 0.7], [cx + 7, table - burner * 0.7], [cx + 13, table]]), ink.pale, thin);
  pen.face(`M${n(cx - 6)} ${n(foot + 4)}q6 ${n(-burner * 0.9)} 6 ${n(-burner * 0.9)}q0 0 6 ${n(burner * 0.9)}Z`, ink.white, 1);
  pen.line(`M${n(cx - s * 0.42)} ${n(foot)}h${n(s * 0.84)}M${n(cx - s * 0.36)} ${n(foot)}V${n(table)}M${n(cx + s * 0.36)} ${n(foot)}V${n(table)}`, 2.6);
  const bottle = (q) =>
    [
      `M${n(cx - neck * q)} ${n(foot - s)}V${n(foot - s * 0.62)}L${n(cx - s * 0.42 * q)} ${n(foot - 9)}`,
      `q-5 9 6 9h${n(s * 0.84 * q - 12)}q11 0 6 -9L${n(cx + neck * q)} ${n(foot - s * 0.62)}V${n(foot - s)}`,
    ].join('');
  pen.flat(`${bottle(1)}Z`, ink.d1);
  const level = s * 0.36;
  const half = neck + (s * 0.42 - neck) * (1 - level / (s * 0.62));
  pen.flat(
    [
      `M${n(cx - half)} ${n(foot - level)}q${n(half / 2)} -5 ${n(half)} 0t${n(half)} 0`,
      `L${n(cx + s * 0.42)} ${n(foot - 9)}q5 8 -6 8h${n(12 - s * 0.84)}q-11 0 -6 -8Z`,
    ],
    ink.pale,
  );
  pen.line(bottle(1), 2.6);
  pen.face([[-0.1, 0.22, 4], [0.12, 0.3, 3], [0.02, 0.5, 4.5], [0.06, 0.74, 3]].map(([u, v, q]) => disc(cx + s * u, foot - s * v, q)), ink.white, 1);
  // over the top, down the coil, into the second flask
  const bx = x + w * 0.68;
  const top = foot - s;
  const R = Math.min(s * 0.3, 28);
  const by = table - R;
  const coil = by - R - 14;
  const y0 = top + 4;
  const turns = Math.max(1, Math.min(4, Math.floor((coil - y0 - 8) / 13)));
  const step = (coil - y0 - 8) / turns;
  const loop = (i) => {
    const at = (k) => n(y0 + (i + k) * step);
    return `C${n(bx + 26)} ${at(0)} ${n(bx + 26)} ${at(0.6)} ${n(bx)} ${at(0.55)}S${n(bx - 26)} ${at(1.1)} ${n(bx)} ${at(1)}`;
  };
  pipe({ pen, ink }, `M${n(cx)} ${n(top + 6)}v-10q0 -8 8 -8H${n(bx - 8)}q8 0 8 8${range(turns).map(loop).join('')}V${n(coil + 6)}`, 7.5, ink.t2);
  pen.face(disc(bx, by, R), ink.d1, 2.6);
  pen.flat(`M${n(bx - R * 0.95)} ${n(by + R * 0.2)}A${n(R * 0.96)} ${n(R * 0.96)} 0 0 0 ${n(bx + R * 0.95)} ${n(by + R * 0.2)}Z`, ink.white);
  pen.face(rectangle(bx - 8, by - R - 9, 16, 12), ink.d1, mid);
  if (w > 270) {
    // test tubes
    const tx = x + w - 54;
    const t = Math.min(40, h * 0.4);
    range(3).forEach((i) => {
      const u = tx + i * 17;
      pen.face(`M${n(u)} ${n(table - t - 6)}v${n(t - 6)}a6 6 0 0 0 12 0v${n(6 - t)}Z`, ink.d1, thin);
      pen.flat(
        `M${n(u + 1)} ${n(table - t * r.from(0.4, 0.8) - 6)}V${n(table - 12)}a5 5 0 0 0 10 0V${n(table - t * 0.6 - 6)}Z`,
        [ink.white, ink.pale, ink.t3][i],
      );
    });
    pen.line(`M${n(tx - 6)} ${n(table - t * 0.7)}h58M${n(tx - 4)} ${n(table - t * 0.7)}V${n(table)}M${n(tx + 50)} ${n(table - t * 0.7)}V${n(table)}`, mid);
  }
}

/** A hoist lifts a crate from a pile. */
function hoist({ pen, ink, r }, x, y, w, h) {
  const s = Math.min(h * 0.3, 44);
  const floor = y + h;
  const beam = y + 6;
  const cx = x + w * r.from(0.42, 0.58);
  const load = beam + h * r.from(0.3, 0.4);
  const crate = (cx0, cy0, pale) => {
    pen.face(rectangle(cx0, cy0, s, s), pale ? ink.white : ink.t3, mid);
    pen.line(
      `M${n(cx0 + 6)} ${n(cy0 + 6)}h${n(s - 12)}v${n(s - 12)}h${n(12 - s)}ZM${n(cx0 + 6)} ${n(cy0 + s - 6)}l${n(s - 12)} ${n(12 - s)}`,
      thin,
      pale ? ink.t3 : ink.white,
    );
  };
  pen.face(rectangle(x, beam - 5, w, 10), ink.t2);
  pen.line(range(Math.floor(w / 16)).map((i) => `M${n(x + 6 + i * 16)} ${n(beam + 5)}l8 -10`), 1.2);
  pen.face(roundRect(cx - 22, beam + 3, 44, 15, 5), ink.pale);
  pen.face([disc(cx - 12, beam + 1, 5), disc(cx + 12, beam + 1, 5)], ink.white, thin);
  pen.line(`M${n(cx - 5)} ${n(beam + 18)}V${n(load - 16)}M${n(cx + 5)} ${n(beam + 18)}V${n(load - 16)}`, thin);
  pen.face(disc(cx, load - 14, 9), ink.t3);
  pen.line(`M${n(cx)} ${n(load - 5)}L${n(cx - s * 0.4)} ${n(load + 8)}M${n(cx)} ${n(load - 5)}L${n(cx + s * 0.4)} ${n(load + 8)}`, mid);
  crate(cx - s / 2, load + 8, true);
  if (load + s + 24 < floor - s) {
    pen.line(rectangle(cx - s / 2, floor - s, s, s), thin, ink.milk, '6 5');
    pen.line(`M${n(cx)} ${n(load + s + 14)}V${n(floor - s - 6)}`, thin, ink.milk, '6 5');
  }
  const pile = (from, to, cols) => {
    for (let i = 0; i < cols; i++)
      for (let j = 0; j <= (i === 0 ? 1 : 0); j++) {
        const px = from + (to - from > 0 ? 1 : -1) * i * (s + 3);
        if ((j + 1) * s < h - 30) crate(to > from ? px : px - s, floor - (j + 1) * s, false);
      }
  };
  const room = Math.floor((w / 2 - s) / (s + 3));
  if (room > 0) { pile(x + 4, x + w, Math.min(3, room)); pile(x + w - 4, x, Math.min(2, room)); }
}

/** Paper runs over rollers and comes out printed. */
function rollers(d, x, y, w, h) {
  const { pen, ink } = d;
  const R = Math.min(h * 0.17, w * 0.075);
  const count = Math.max(3, Math.round((w * 0.62) / (R * 2.9)));
  const x0 = x + w * 0.2;
  const gap = (w * 0.62) / (count - 1);
  const [hi, lo] = [y + R + 4, y + h - R - 22];
  const spots = range(count).map((i) => [x0 + i * gap, i % 2 ? lo : hi]);
  const R0 = Math.min(R * 1.55, w * 0.1);
  const roll = [x + R0 + 2, y + h - R0 - 12];
  pen.line(`M${n(roll[0])} ${n(roll[1])}V${n(y + h)}${spots.map(([u, v]) => `M${n(u)} ${n(v)}V${n(y + h)}`).join('')}`, 5, ink.d2);
  const way = [[roll[0], roll[1] - R0], ...spots.map(([u, v], i) => [u, v + (i % 2 ? R + 2 : -R - 2)]), [x + w - 26, y + h - 30]];
  let path = `M${n(way[0][0])} ${n(way[0][1])}`;
  for (let i = 1; i < way.length; i++) {
    const [p, q] = [way[i - 1], way[i]];
    const m = (p[0] + q[0]) / 2;
    path += `C${n(m)} ${n(p[1])} ${n(m)} ${n(q[1])} ${n(q[0])} ${n(q[1])}`;
  }
  pen.line(path, 7.5);
  pen.line(path, 3.4, ink.t3, '9 5');
  spots.forEach(([u, v], i) => {
    pen.face(disc(u, v, R), i % 2 ? ink.t3 : ink.pale);
    pen.line(disc(u, v, R * 0.62), 1.3, i % 2 ? ink.white : ink.base);
    pen.flat(disc(u, v, R * 0.2), i % 2 ? ink.white : ink.base);
  });
  pen.face(disc(...roll, R0), ink.white);
  pen.line([0.78, 0.56, 0.34].map((k) => disc(...roll, R0 * k)), 1.4, ink.t3);
  pen.flat(disc(...roll, R0 * 0.14), ink.base);
  range(4).forEach((i) => pen.face(rectangle(x + w - 48 + (i % 2) * 3, y + h - 7 * (i + 1), 44, 7), ink.white, 1.2, ink.t3));
}

/** A projector throws a picture on a screen. */
function projector({ pen, ink, r }, x, y, w, h) {
  const [sw, sh] = [Math.min(w * 0.4, h * 0.95), Math.min(h * 0.74, w * 0.3)];
  const sx = x + w - sw - 4;
  const sy = y + 6;
  const cy = y + h * 0.54;
  const px = x + 8;
  pen.flat(poly([[px + 72, cy], [sx, sy + 3], [sx, sy + sh - 3]]), ink.t2);
  pen.line(
    `M${n(px + 24)} ${n(cy + 14)}L${n(px + 10)} ${n(y + h)}M${n(px + 30)} ${n(cy + 14)}L${n(px + 44)} ${n(y + h)}M${n(px + 27)} ${n(cy + 14)}V${n(y + h)}`,
    3.4,
  );
  pen.face(roundRect(px, cy - 17, 54, 32, 5), ink.t3);
  pen.face(poly([[px + 54, cy - 8], [px + 68, cy - 12], [px + 68, cy + 12], [px + 54, cy + 8]]), ink.white);
  for (const [u, v] of [[px + 12, cy - 31], [px + 41, cy - 31]]) {
    pen.face(disc(u, v, 14), ink.pale);
    pen.line([disc(u, v, 8)], 1.4, ink.base);
    pen.flat(disc(u, v, 3), ink.base);
  }
  pen.line(`M${n(sx + sw / 2)} ${n(sy + sh)}V${n(y + h)}M${n(sx + sw * 0.3)} ${n(y + h)}h${n(sw * 0.4)}`, 3.4);
  pen.face(rectangle(sx, sy, sw, sh), ink.white, 3);
  const q = Math.min(sw, sh) * 0.24;
  const [cx, my] = [sx + sw / 2, sy + sh / 2];
  if (r.yes())
    pen.flat(poly([[cx - q * 0.7, my - q], [cx + q, my], [cx - q * 0.7, my + q]]), ink.base);
  else {
    pen.flat(
      poly([
        [sx + 6, sy + sh - 6],
        [sx + sw * 0.34, sy + sh * 0.36],
        [sx + sw * 0.56, sy + sh * 0.7],
        [sx + sw * 0.7, sy + sh * 0.52],
        [sx + sw - 6, sy + sh - 6],
      ]),
      ink.base,
    );
    pen.flat(disc(sx + sw * 0.72, sy + sh * 0.26, sh * 0.11), ink.t3);
  }
}

/** A board where cables join one socket to another. */
function switchboard({ pen, ink, r }, x, y, w, h) {
  const cols = Math.max(5, Math.round(w / 38));
  const rows = h > 130 ? 3 : 2;
  const [bx, by, bw, bh] = [x + 4, y + 2, w - 8, h * 0.62];
  pen.face(roundRect(bx, by, bw, bh, 8), ink.d2, 2.6);
  pen.line(`M${n(bx + 26)} ${n(by + bh)}V${n(y + h)}M${n(bx + bw - 26)} ${n(by + bh)}V${n(y + h)}`, 5);
  const at = (i, j) => [bx + ((i + 0.5) * bw) / cols, by + 24 + ((j + 0.5) * (bh - 32)) / rows];
  const spots = range(cols * rows).map((i) => at(i % cols, Math.floor(i / cols)));
  pen.flat(range(cols).filter(() => r.yes(0.6)).map((i) => disc(at(i, 0)[0], by + 13, 3.6)), ink.white);
  pen.face(spots.map(([u, v]) => disc(u, v, 6.5)), ink.d3, thin, ink.t3);
  const free = r.mix(range(spots.length));
  const cables = Math.min(4, Math.floor(cols / 1.8));
  const tones = [ink.white, ink.pale, ink.t3, ink.milk];
  for (let i = 0; i < cables; i++) {
    const [p, q] = [spots[free[i * 2]], spots[free[i * 2 + 1]]].sort((a, b) => a[0] - b[0]);
    const drop = Math.min(y + h - 8 - Math.max(p[1], q[1]), 24 + (q[0] - p[0]) * 0.4);
    const d = `M${n(p[0])} ${n(p[1])}C${n(p[0] + 4)} ${n(p[1] + drop)} ${n(q[0] - 4)} ${n(q[1] + drop)} ${n(q[0])} ${n(q[1])}`;
    pen.line(d, 6.5, ink.d2);
    pen.line(d, 3.6, tones[i]);
    pen.face([disc(...p, 5), disc(...q, 5)], tones[i], 1, ink.d2);
  }
}

/** A tank, half full, and a duck on the water. */
function duckTank(d, x, y, w, h) {
  const { pen, ink, r } = d;
  const [tx, tw] = [x + w * 0.1, w * 0.74];
  const top = y + h * 0.16;
  const level = y + h * r.from(0.48, 0.58);
  const floor = y + h - 8;
  const step = tw / Math.round(tw / 26);
  const tap = Math.max(x + 14, tx + tw * 0.12);
  const mouth = Math.max(top + 6, y + 22);
  pen.flat(rectangle(tx, top, tw, floor - top), ink.d1);
  pipe(d, `M${n(x - 8)} ${n(y + 8)}H${n(tap - 8)}q8 0 8 8V${n(mouth)}`, 13);
  flange(d, x, y + 8, -1);
  pipe(d, `M${n(tx + tw)} ${n(floor - 16)}h12`, 13); // the drain, and its valve
  pen.face(rectangle(tx + tw + 12, floor - 26, 6, 20), ink.pale, mid);
  pen.line(`M${n(tx + tw + 8)} ${n(floor - 24)}v-9m-7 0h14`, 3);
  pen.flat(`M${n(tx)} ${n(level)}${range(Math.round(tw / step)).map(() => `q${n(step / 2)} -9 ${n(step)} 0`).join('')}V${n(floor)}H${n(tx)}Z`, ink.t3);
  pen.line(`M${n(tap)} ${n(mouth + 11)}V${n(level)}`, 5, ink.t3);
  pen.line([0.35, 0.6, 0.82].map((k, i) => `M${n(tx + tw * (0.2 + i * 0.2))} ${n(level + (floor - level) * k)}h${n(tw * 0.2)}`), mid, ink.pale);
  pen.line(`M${n(tx)} ${n(top)}V${n(floor - 8)}q0 8 8 8H${n(tx + tw - 8)}q8 0 8 -8V${n(top)}`, 3.4);
  pen.line(range(6).map((i) => `M${n(tx + tw)} ${n(top + 10 + (i * (floor - top - 24)) / 5)}h${i % 2 ? -8 : -14}`), 1.6);
  const [cx, s] = [tx + tw * r.from(0.5, 0.66), Math.min(h * 0.3, 46)];
  const cy = level - 1; // the duck
  const body = 'M-.95 -.42q.16 .2 .5 .1q.2 -.06 .24 -.24q-.26 -.62 .3 -.68q.5 0 .42 .56q.36 .24 .2 .56q-.1 .3 -.5 .3h-.66q-.5 0 -.5 -.6Z';
  pen.face(stamp(body, cx, cy, s), ink.white, 1);
  pen.flat(stamp('M.44 -.98l.34 .08l-.32 .18Z', cx, cy, s), ink.t3);
  pen.flat(disc(cx + s * 0.2, cy - s * 1.02, s * 0.06), ink.d3);
  pen.line(stamp('M-.34 -.2q.3 .24 .56 -.06', cx, cy, s), 2, ink.t3);
}

/** Marbles roll down a zigzag into their cups. */
function marbles({ pen, ink, r }, x, y, w, h) {
  const cups = y + h - 30;
  const ramps = h > 130 ? 3 : 2;
  const drop = (cups - y - 20) / ramps;
  const slope = Math.min(drop * 0.5, 26);
  pen.line([x + 10, x + w - 10].map((u) => `M${n(u)} ${n(y + 4)}V${n(y + h)}`), 3, ink.t3);
  const balls = [];
  range(ramps).forEach((i) => {
    const right = i % 2 === 0;
    const [xa, xb] = [x + (right ? 12 : w * 0.2), x + (right ? w * 0.8 : w - 12)];
    const ya = y + 21 + i * drop;
    const [p, q] = right ? [[xa, ya], [xb, ya + slope]] : [[xb, ya], [xa, ya + slope]];
    pen.line(line([p, q]), 6.5);
    pen.line(line([p, q]), 2.6, ink.t2);
    pen.line(line([q, [q[0] + (right ? 7 : -7), q[1] - 9]]), 3.4);
    for (const k of [r.from(0.14, 0.3), r.from(0.42, 0.58), r.from(0.7, 0.86)]) balls.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k - 11]);
  });
  const white = r.whole(0, balls.length - 1);
  pen.face(balls.map((b) => disc(...b, 8)), ink.t3, thin);
  pen.flat(disc(...balls[white], 8.4), ink.white);
  const count = Math.max(3, Math.round(w / 74));
  const cw = (w - 24) / count;
  range(count).forEach((i) => {
    const u = x + 12 + i * cw;
    const full = r.whole(1, 3);
    pen.face(range(full).map((j) => disc(u + 15 + j * 15, cups + 17, 7)).filter((_, j) => 15 + j * 15 < cw - 12), i % 2 ? ink.pale : ink.t3, 1.2);
    pen.line(`M${n(u + 3)} ${n(cups + 4)}l3 24h${n(cw - 12)}l3 -24`, 2.4);
  });
}

/** A mouse in a wheel makes the light. */
function mouseWheel(d, x, y, w, h) {
  const { pen, ink } = d;
  const R = Math.min(h * 0.45, w * 0.26);
  const [cx, cy] = [x + R + 14, y + h - R - 7];
  const s = R * 0.42;
  const [mx, my] = [cx, cy + R * 0.8];
  pen.line(`M${n(cx)} ${n(cy)}L${n(cx - R * 0.6)} ${n(y + h)}M${n(cx)} ${n(cy)}L${n(cx + R * 0.6)} ${n(y + h)}`, 4.5, ink.t3);
  pen.face(disc(cx, cy, R), ink.d2, 4);
  pen.line([disc(cx, cy, R - 7)], thin, ink.t3);
  const [a, b] = [around(24, R - 7, 0, cx, cy), around(24, R - 1, 0, cx, cy)];
  pen.line(a.map((p, i) => line([p, b[i]])).join(''), 2);
  pen.line(around(6, R - 8, 0.4, cx, cy).map((p) => line([[cx, cy], p])).join(''), 1.4, ink.t2);
  // the mouse
  pen.face(stamp('M-.95 -.12q0 -.72 .92 -.72q.62 0 1.12 .56q.04 .16 -.22 .18Z', mx, my, s), ink.white, 1);
  pen.face(disc(mx + s * 0.42, my - s * 0.72, s * 0.24), ink.milk, 1.4);
  pen.flat(disc(mx + s * 0.72, my - s * 0.4, 2.6), ink.d3);
  const legs = `M${n(mx - s * 0.5)} ${n(my - 1)}l${n(-s * 0.22)} 6M${n(mx + s * 0.5)} ${n(my - 1)}l${n(s * 0.2)} 6`;
  pen.line(stamp('M-.95 -.14q-.5 .04 -.56 -.5', mx, my, s) + legs, 3);
  // a belt to the dynamo, a wire to the lamp
  const q = Math.min(R * 0.42, 24);
  const gx = x + w * 0.66;
  const gy = y + h - q - 12;
  pen.line(`M${n(cx + 4)} ${n(cy - 9)}L${n(gx)} ${n(gy - q * 0.5)}M${n(cx + 4)} ${n(cy + 9)}L${n(gx)} ${n(gy + q * 0.5)}`, mid);
  pen.face(disc(cx, cy, 9), ink.white, thin);
  pen.face(roundRect(gx - q * 1.2, y + h - 12, q * 2.4, 12, 3), ink.t1, thin);
  pen.face(disc(gx, gy, q), ink.t3);
  pen.face(disc(gx, gy, q * 0.5), ink.white, thin);
  const lx = x + w - 34;
  const ly = y + h * 0.3;
  const L = Math.min(20, h * 0.15);
  pen.line(`M${n(gx + q)} ${n(gy)}C${n(gx + q + 24)} ${n(gy)} ${n(lx)} ${n(gy + 10)} ${n(lx)} ${n(ly + L * 1.7)}`, 2.6);
  pen.face(roundRect(lx - 7, ly + L * 0.8, 14, L * 0.9, 3), ink.t3, thin);
  pen.face(disc(lx, ly, L), ink.white);
  pen.line(
    range(7).map((i) => {
      const t = Math.PI * (1 + (i - 0.0) / 6);
      return `M${n(lx + (L + 6) * Math.cos(t))} ${n(ly + (L + 6) * Math.sin(t))}L${n(lx + (L + 14) * Math.cos(t))} ${n(ly + (L + 14) * Math.sin(t))}`;
    }),
    2.2,
  );
}

/** Where it gets written: a desk, a lamp, a screen, a cup, and a cat. */
function writersRoom({ pen, ink }, x, y, w, h) {
  const s = Math.min(1.25, h / 118, w / 250);
  const floor = y + h;
  const top = floor - 54 * s;
  const cx = x + w * 0.42;
  const wide = Math.min(w * 0.62, 190 * s);
  const pictures = [rectangle(x + w * 0.72, y + 6, 40 * s, 30 * s), rectangle(x + w * 0.72 + 48 * s, y + 14, 24 * s, 30 * s)];
  pen.face(pictures.slice(0, w > 260 ? 2 : 1), ink.t1, thin);
  pen.flat(poly([[cx - wide * 0.34, top - 50 * s], [cx - wide * 0.5, top], [cx - wide * 0.02, top]]), ink.t2); // light
  pen.line(`M${n(cx - wide * 0.46)} ${n(top)}V${n(top - 30 * s)}L${n(cx - wide * 0.36)} ${n(top - 56 * s)}`, 3);
  pen.face(
    poly([[cx - wide * 0.4, top - 58 * s], [cx - wide * 0.28, top - 54 * s], [cx - wide * 0.22, top - 40 * s], [cx - wide * 0.44, top - 46 * s]]),
    ink.white,
    thin,
  );
  const [lx, lw] = [cx - 6 * s, 58 * s];
  pen.face(poly([[lx, top - 3], [lx + 10 * s, top - 42 * s], [lx + 10 * s + lw, top - 42 * s], [lx + lw, top - 3]]), ink.milk);
  pen.line(range(3).map((i) => `M${n(lx + (20 - i * 2) * s)} ${n(top - (32 - i * 9) * s)}h${n([26, 34, 18][i] * s)}`), 2.4, ink.t2);
  pen.line(`M${n(lx - 30 * s)} ${n(top - 2.5)}H${n(lx + lw)}`, 5);
  const mx = cx + wide * 0.42;
  pen.face(rectangle(mx - 8 * s, top - 15 * s, 14 * s, 15 * s), ink.white, thin);
  pen.line(
    `M${n(mx + 6 * s)} ${n(top - 12 * s)}q7 4 0 8M${n(mx - 4 * s)} ${n(top - 20 * s)}q-4 -5 0 -9t0 -9M${n(mx + 2 * s)} ${n(top - 20 * s)}q-4 -5 0 -9`,
    1.8,
  );
  pen.face(rectangle(cx - wide / 2, top, wide, 7), ink.t3);
  pen.line(`M${n(cx - wide / 2 + 10)} ${n(top + 7)}V${n(floor)}M${n(cx + wide / 2 - 10)} ${n(top + 7)}V${n(floor)}`, 5);
  pen.face(rectangle(cx + wide / 2 - 52 * s, top + 7, 36 * s, 26 * s), ink.t1, thin);
  pen.line(`M${n(cx + wide / 2 - 38 * s)} ${n(top + 20 * s)}h${n(8 * s)}`, 2.4);
  const kx = x + w - 48 * s; // the cat, asleep on its cushion
  pen.face(roundRect(kx - 40 * s, floor - 10 * s, 80 * s, 10 * s, 5 * s), ink.t3, thin);
  const cat = 'M-32 -9c-6 -30 34 -36 50 -18l3 -9l6 7h4l6 -7l2 12q2 12 -10 15Z';
  pen.face(stamp(cat, kx, floor, s), ink.white, 3, ink.d1);
  pen.line(
    `M${n(kx + 22 * s)} ${n(floor - 20 * s)}q2 2 4 0m3 0q2 2 4 0M${n(kx - 30 * s)} ${n(floor - 12 * s)}q${n(16 * s)} ${n(6 * s)} ${n(34 * s)} 0`,
    1.8,
    ink.base,
  );
}

/** Pistons on a crankshaft. */
function pistons({ pen, ink, r }, x, y, w, h) {
  const count = Math.max(2, Math.min(5, Math.round(w / 78)));
  const step = w / count;
  const cw = Math.min(step * 0.58, h * 0.4);
  const axis = y + h - Math.min(28, h * 0.2);
  const crank = Math.min(18, h * 0.12);
  const [top, end] = [y + 9, y + h * 0.58];
  const t0 = r.from(0, 6);
  pen.line(`M${n(x)} ${n(axis)}H${n(x + w)}`, 9);
  pen.line(`M${n(x)} ${n(axis)}H${n(x + w)}`, 5, ink.t3);
  range(count).forEach((i) => {
    const cx = x + (i + 0.5) * step;
    const t = t0 + (i * 2 * Math.PI) / count;
    const [px, py] = [cx + crank * Math.cos(t), axis + crank * Math.sin(t)];
    const head = top + 14 + (end - top) * 0.3 * (1 + Math.sin(t));
    const ph = (end - top) * 0.34;
    pen.flat(rectangle(cx - cw / 2, top, cw, end - top), ink.d2);
    pen.flat(rectangle(cx - cw / 2, top, cw, head - top), ink.t1);
    pen.line(`M${n(cx - cw / 2)} ${n(end)}V${n(top)}H${n(cx + cw / 2)}V${n(end)}`, 4.5);
    pen.line(line([[cx, head + ph * 0.6], [px, py]]), 10);
    pen.line(line([[cx, head + ph * 0.6], [px, py]]), 6, ink.t2);
    pen.face(rectangle(cx - cw / 2 + 3, head, cw - 6, ph), ink.pale);
    pen.line(`M${n(cx - cw / 2 + 4)} ${n(head + 5)}h${n(cw - 8)}M${n(cx - cw / 2 + 4)} ${n(head + 10)}h${n(cw - 8)}`, 1.6, ink.base);
    pen.face(disc(cx, axis, crank + 8), ink.t2);
    pen.face([disc(px, py, 6.5), disc(cx, head + ph * 0.6, 4.5)], ink.white, thin);
    pen.face(rectangle(cx - 5, top - 8, 10, 8), ink.white, 1.2);
  });
}

/** A boiler over a fire, with a gauge and a safety valve. */
function boiler(d, x, y, w, h) {
  const { pen, ink, r } = d;
  const bw = Math.min(w * 0.74, h * 2.1);
  const bx = x + (w - bw) / 2;
  const steam = h > 140;
  const bh = h * (steam ? 0.38 : 0.44);
  const by = y + h * (steam ? 0.36 : 0.24);
  const floor = y + h;
  const cy = by + bh / 2;
  pipe(d, `M${n(bx + bw * 0.76)} ${n(by + 4)}V${n(y + 8)}q0 -8 8 -8H${n(x + w + 8)}`, 12);
  flange(d, x + w, y, 1);
  pen.face(rectangle(bx + bw * 0.1, by + bh * 0.8, bw * 0.8, floor - by - bh * 0.8), ink.d2);
  pen.line(
    range(3).map((i) => `M${n(bx + bw * 0.1)} ${n(by + bh + 6 + i * 10)}h${n(bw * 0.08)}M${n(bx + bw * 0.9)} ${n(by + bh + 6 + i * 10)}h${n(-bw * 0.08)}`),
    thin,
    ink.t3,
  );
  const flames = Math.round(bw / 34);
  const fh = floor - by - bh - 6;
  pen.face(
    range(flames).map((i) => {
      const fx = bx + bw * 0.2 + ((i + 0.5) * bw * 0.6) / flames;
      const q = fh * r.from(0.7, 1);
      return `M${n(fx - 9)} ${n(floor - 5)}c-3 ${n(-q * 0.4)} 8 ${n(-q * 0.5)} 7 ${n(-q)}c8 ${n(q * 0.3)} 14 ${n(q * 0.6)} 11 ${n(q)}Z`;
    }),
    ink.white,
    1,
  );
  pen.line(`M${n(bx + bw * 0.16)} ${n(floor - 3)}h${n(bw * 0.68)}`, 5, ink.t3);
  pen.face(roundRect(bx, by, bw, bh, Math.min(bh * 0.46, 40)), ink.t2, 3);
  pen.line([0.24, 0.62].map((k) => `M${n(bx + bw * k)} ${n(by)}v${n(bh)}`), mid);
  pen.line([0.24, 0.62].map((k) => `M${n(bx + bw * k - 6)} ${n(by + 8)}v${n(bh - 16)}`), 2.6, ink.milk, '0 9');
  const q = bh * 0.32;
  const t = r.from(-2.6, -0.6);
  pen.face(disc(bx + bw * 0.43, cy, q), ink.white);
  pen.line(around(9, q * 0.8, Math.PI * 0.86, bx + bw * 0.43, cy).filter((_, i) => i < 7).map(([u, v]) => `M${n(u)} ${n(v)}l0 .1`), 3, ink.base);
  pen.line(line([[bx + bw * 0.43, cy], [bx + bw * 0.43 + q * 0.66 * Math.cos(t), cy + q * 0.66 * Math.sin(t)]]), 3, ink.base);
  pen.face(rectangle(bx + bw * 0.28, by - 13, 14, 13), ink.pale);
  pen.line(`M${n(bx + bw * 0.28 - 12)} ${n(by - 17)}h38`, 5);
  if (steam) smoke(d, bx + bw * 0.28 + 9, by - 28, Math.min(0.7, (h * 0.36 - 32) / 46));
}

/** A robot arm that builds a tower of blocks. */
function robot({ pen, ink }, x, y, w, h) {
  const floor = y + h;
  const s = Math.min(26, h * 0.19);
  const [ax, ay] = [x + w * 0.24, floor - h * 0.24];
  const [ex, ey] = [ax + w * 0.12, y + Math.max(18, h * 0.14)];
  const [tx, ty] = [x + w * 0.66, y + Math.max(40, h * 0.34)];
  const block = (bx, by, tone) => pen.face(rectangle(bx - s / 2, by - s, s, s), tone, mid);
  const count = Math.max(1, Math.floor((floor - ty - s - 14) / s));
  range(count).forEach((i) => block(tx + (i % 2 ? 2 : -1), floor - i * s, [ink.t3, ink.pale, ink.t2][i % 3]));
  const heap = Math.floor((x + w - tx - s) / (s + 4));
  range(Math.min(3, heap)).forEach((i) => block(tx + (i + 1) * (s + 6), floor, [ink.t2, ink.white, ink.t3][i]));
  const limb = (p, q, wide) => { pen.line(line([p, q]), wide); pen.line(line([p, q]), wide - 5, ink.t3); };
  pen.face(poly([[ax - 34, floor], [ax - 20, ay + 6], [ax + 20, ay + 6], [ax + 34, floor]]), ink.t2, 2.6);
  limb([ax, ay], [ex, ey], 22);
  limb([ex, ey], [tx, ty - 26], 17);
  pen.face([disc(ax, ay, 16), disc(ex, ey, 13)], ink.pale, 2.6);
  pen.flat([disc(ax, ay, 5), disc(ex, ey, 4)], ink.base);
  pen.face(disc(tx, ty - 26, 9), ink.pale);
  block(tx, ty + s + 4, ink.white);
  pen.line(`M${n(tx)} ${n(ty - 17)}V${n(ty - 8)}M${n(tx - s / 2 - 4)} ${n(ty + 14)}V${n(ty - 8)}H${n(tx + s / 2 + 4)}V${n(ty + 14)}`, 4);
  pen.line(`M${n(tx + s * 0.9)} ${n(ty + s * 0.5)}v${n(s * 0.7)}m-5 -6l5 6 5 -6`, mid);
}

/** Plants in pots, watered from a pipe. */
function garden(d, x, y, w, h) {
  const { pen, ink, r } = d;
  const count = Math.max(3, Math.round(w / 72));
  const step = w / count;
  const table = y + h - 6;
  const pot = Math.min(26, h * 0.2);
  pipe(d, `M${n(x - 8)} ${n(y + 6)}H${n(x + w + 8)}`, 11);
  flange(d, x, y + 6, -1);
  flange(d, x + w, y + 6, 1);
  pen.face(
    range(count).map((i) =>
      poly([[x + (i + 0.5) * step - 5, y + 11], [x + (i + 0.5) * step + 5, y + 11], [x + (i + 0.5) * step + 10, y + 20], [x + (i + 0.5) * step - 10, y + 20]]),
    ),
    ink.white,
    1.2,
  );
  pen.line(
    range(count).filter((i) => i % 2 === 0).map((i) => [-7, 0, 7].map((u) => `M${n(x + (i + 0.5) * step + u)} ${n(y + 25)}v${n(h * 0.16)}`).join('')),
    1.8,
    ink.milk,
    '4 5',
  );
  range(count).forEach((i) => {
    const cx = x + (i + 0.5) * step;
    const up = table - pot;
    const high = (h - pot - 48) * r.from(0.5, 0.95);
    const kind = (i + r.whole(0, 1)) % 3;
    const tone = [ink.t3, ink.pale, ink.t2][i % 3];
    if (kind === 0) {
      pen.line(`M${n(cx)} ${n(up)}v${n(-high)}`, 2.6);
      const leaves = Math.max(2, Math.round(high / 18));
      pen.face(
        range(leaves).flatMap((j) =>
          [-1, 1].map((k) => {
            const ly = up - (j + 0.7) * (high / leaves);
            return `M${n(cx)} ${n(ly)}q${n(k * 5)} -13 ${n(k * 20)} -12q${n(-k * 3)} 13 ${n(-k * 20)} 12Z`;
          }),
        ),
        tone,
        thin,
      );
    } else if (kind === 1)
      pen.face(
        around(5, 1, -Math.PI / 2).map((_, j) => {
          const t = -Math.PI / 2 + (j - 2) * 0.42;
          const q = Math.min(high, step) * (1 - Math.abs(j - 2) * 0.14);
          const [u, v] = [Math.cos(t), Math.sin(t)];
          const [mx, my, tip] = [cx + u * q * 0.5, up + v * q * 0.5, `${n(cx + u * q)} ${n(up + v * q)}`]; // the middle of the leaf
          return `M${n(cx - 4)} ${n(up)}Q${n(mx - v * 9)} ${n(my + u * 9)} ${tip}Q${n(mx + v * 9)} ${n(my - u * 9)} ${n(cx + 4)} ${n(up)}Z`;
        }),
        tone,
        thin,
      );
    else {
      const R = Math.min(step * 0.3, high * 0.42, 24);
      pen.line(`M${n(cx)} ${n(up)}v${n(-high + R)}`, 3);
      pen.face(disc(cx, up - high + R, R), tone);
      pen.line(`M${n(cx - R * 0.5)} ${n(up - high + R * 0.9)}q2 ${n(-R * 0.5)} ${n(R * 0.5)} ${n(-R * 0.55)}`, 2, ink.white);
    }
    pen.face(poly([[cx - pot * 0.62, up], [cx + pot * 0.62, up], [cx + pot * 0.44, table], [cx - pot * 0.44, table]]), i % 2 ? ink.white : ink.milk, mid);
  });
  pen.face(rectangle(x, table, w, 6), ink.t1, thin);
}

/** All mechanisms: how each is drawn, which rooms suit it (width divided by height, from and to), and its name for the description. */
const ROOMS = {
  gearTrain: { draw: gearTrain, fits: [1.2, 9], name: 'cog wheels' },
  library: { draw: library, fits: [0.9, 9], name: 'a library' },
  stampLine: { draw: stampLine, fits: [1.1, 4], name: 'a printing press' },
  clockwork: { draw: clockwork, fits: [0.8, 2.4], name: 'a clock with a pendulum' },
  laboratory: { draw: laboratory, fits: [1.2, 3], name: 'a laboratory' },
  hoist: { draw: hoist, fits: [1, 4], name: 'a hoist with crates' },
  rollers: { draw: rollers, fits: [1.3, 4.5], name: 'paper rollers' },
  projector: { draw: projector, fits: [1.7, 3.6], name: 'a projector' },
  switchboard: { draw: switchboard, fits: [1, 5], name: 'a switchboard' },
  duckTank: { draw: duckTank, fits: [0.9, 3], name: 'a water tank with a duck' },
  marbles: { draw: marbles, fits: [1.1, 4], name: 'a marble run' },
  mouseWheel: { draw: mouseWheel, fits: [1.5, 3.2], name: 'a mouse in a wheel' },
  writersRoom: { draw: writersRoom, fits: [1.7, 3.6], name: 'a desk and a sleeping cat' },
  pistons: { draw: pistons, fits: [1, 5], name: 'pistons' },
  boiler: { draw: boiler, fits: [1.2, 3], name: 'a boiler' },
  robot: { draw: robot, fits: [1.2, 3], name: 'a robot arm' },
  garden: { draw: garden, fits: [1, 6], name: 'potted plants' },
};

// ---------- Drawing 4: a cross-section with one room per heading ----------

/** Diagonal lines inside any outline: the way a technical drawing marks what has been cut through. */
function hatch(shape, step = 11) {
  const at = shape.map(([x, y]) => x + y);
  let out = '';
  for (let k = Math.ceil(Math.min(...at) / step) * step; k < Math.max(...at); k += step) {
    const cuts = [];
    edgesOf(shape).forEach(([p, q]) => {
      const [a, b] = [p[0] + p[1] - k, q[0] + q[1] - k];
      if (a < 0 !== b < 0) cuts.push([p[0] + ((q[0] - p[0]) * a) / (a - b), p[1] + ((q[1] - p[1]) * a) / (a - b)]);
    });
    cuts.sort((p, q) => p[0] - q[0]);
    for (let i = 0; i + 1 < cuts.length; i += 2) out += line([cuts[i], cuts[i + 1]]);
  }
  return out;
}
/** A wall, a roof or a hull that has been cut through. */
function cut({ pen, ink }, shape, width = bold) {
  pen.flat(poly(shape), ink.t1);
  pen.line(hatch(shape), 1.2, ink.t3);
  pen.line(poly(shape), width);
}
/** The points of a box with round corners. */
const softShape = (x, y, w, h, R, steps = 7) =>
  [[x + w - R, y + R, -0.5], [x + w - R, y + h - R, 0], [x + R, y + h - R, 0.5], [x + R, y + R, 1]].flatMap(([cx, cy, from]) =>
    range(steps + 1).map((i) => {
      const t = (from + (i / steps) * 0.5) * Math.PI;
      return [cx + R * Math.cos(t), cy + R * Math.sin(t)];
    }),
  );

/** A tree from the front. */
function sideTree({ pen, ink }, x, y, size) {
  pen.line(`M${n(x)} ${n(y)}v${n(-20 * size)}`, 4, ink.pale);
  for (const [k, up] of [[1, 16], [0.8, 38], [0.58, 60]]) {
    const [b, t, w] = [y - up * size, y - (up + 36) * size, 22 * size * k];
    pen.face(poly([[x - w, b], [x, t], [x + w, b]]), ink.t2, thin);
    pen.flat(poly([[x + 1, t + 4], [x + w - 3, b - 1], [x + 1, b - 1]]), ink.d1);
  }
}

/** A house: a roof with a chimney, and a cellar below the ground. */
function house(d, { x, y, w, h, floors }) {
  const { pen, ink, r } = d;
  const wall = 12;
  const peak = x + w * r.pick([0.3, 0.5, 0.5, 0.68]);
  const top = y - 98;
  const cellar = floors.length > 2 || (floors.length === 2 && floors[1].y > y + h * 0.4 && r.yes(0.5));
  const ground = cellar ? floors[floors.length - 1].y - wall / 2 : y + h + wall;
  pen.flat(`M-20 ${n(ground)}H${WIDE + 20}V${HIGH + 20}H-20Z`, ink.d1);
  pen.line(
    hatch([[-20, ground], [x - wall, ground], [x - wall, HIGH], [-20, HIGH]], 34) +
      hatch([[x + w + wall, ground], [WIDE + 20, ground], [WIDE + 20, HIGH], [x + w + wall, HIGH]], 34) +
      hatch([[x - wall, y + h + wall], [x + w + wall, y + h + wall], [x + w + wall, HIGH], [x - wall, HIGH]], 34),
    1.2,
    ink.t2,
  );
  pen.line(`M-10 ${n(ground)}H${WIDE + 10}`, bold);
  const cx = peak > x + w / 2 ? x + w * 0.2 : x + w * 0.8; // the chimney stands on the long side of the roof
  smoke(d, cx + 4, top + 2, 0.72);
  pen.face(rectangle(cx - 15, top + 14, 30, 86), ink.t2, bold);
  pen.line(range(5).map((i) => `M${n(cx - 15)} ${n(top + 28 + i * 12)}h30M${n(cx + (i % 2 ? 5 : -5))} ${n(top + 28 + i * 12)}v12`), 1.2);
  pen.face(rectangle(cx - 20, top + 8, 40, 9), ink.white, thin);
  const [L, R, base] = [x - wall - 26, x + w + wall + 26, y - wall + 6];
  cut(d, [[L, base], [peak, top], [R, base]]);
  // the attic is the same triangle, a roof's thickness inside
  const [m1, m2] = [(base - top) / (peak - L), (base - top) / (R - peak)];
  const [q1, q2] = [m1, m2].map((m) => 11 * Math.hypot(1, m));
  const [a1, a2] = [L + (q1 + 7) / m1, R - (q2 + 7) / m2];
  const ax = (m1 * L + m2 * R + q1 - q2) / (m1 + m2);
  const attic = [[a1, base - 7], [ax, base - m1 * (ax - L) + q1], [a2, base - 7]];
  pen.face(poly(attic), ink.d2, mid);
  const floor = attic[0][1]; // some old things under the roof
  const spots = [peak - 62, peak + 58, peak + (peak > x + w / 2 ? -150 : 150)];
  const put = [...r.mix(['trunk', 'crates', 'cat']).slice(0, 2), r.pick(['trunk', 'crates'])].slice(0, r.whole(2, 3));
  put.forEach((what, i) => {
    const q = spots[i];
    if (what === 'trunk') {
      pen.face(`M${n(q - 24)} ${n(floor)}v-16q0 -10 10 -10h28q10 0 10 10v16Z`, ink.t3);
      pen.line(`M${n(q - 24)} ${n(floor - 14)}h48M${n(q - 12)} ${n(floor)}v-26M${n(q + 12)} ${n(floor)}v-26`, thin);
    }
    if (what === 'crates') {
      pen.face(rectangle(q - 22, floor - 18, 22, 18), ink.t2);
      pen.face(rectangle(q + 2, floor - 18, 22, 18), ink.t3);
      if (i < 2) pen.face(rectangle(q - 10, floor - 34, 20, 16), ink.white);
    }
    if (what === 'cat') {
      pen.flat(`M${n(q - 16)} ${n(floor)}c-4 -16 2 -26 12 -28l0 -12 6 5h6l6 -5v13c0 6 -4 9 -8 10c6 5 7 11 6 17Z`, ink.white);
      pen.line(`M${n(q - 14)} ${n(floor - 2)}c-14 2 -18 -8 -12 -16`, 4);
    }
  });
  pen.line(`M${n(peak)} ${n(attic[1][1])}v18`, thin);
  pen.face(disc(peak, attic[1][1] + 22, 5), ink.white, 1);
  cut(d, boxShape(x - wall, y - wall, w + 2 * wall, h + 2 * wall));
  // somebody at the door, and trees
  sideTree(d, 36, ground, 0.94);
  person(d, x - wall - 14, ground - 1);
  dimension(d, [854, top], [854, y + h + wall], [[[peak + 8, top], [864, top]], [[x + w + wall + 6, y + h + wall], [864, y + h + wall]]], { chars: 4 });
}

/** A cabinet on feet, with a funnel for what goes in and a slot where it comes out. */
function cabinet(d, { x, y, w, h, floors }) {
  const { pen, ink, r } = d;
  const wall = 12;
  const [l, t, rr, b] = [x - wall, y - wall, x + w + wall, y + h + wall];
  pen.line(`M-10 ${n(b + 22)}H${WIDE + 10}`, bold);
  pen.line(range(38).map((i) => `M${n(i * 25 - 6)} ${n(b + 30)}l-10 10`), 1.2, ink.t3);
  pen.flat(poly([[l + 20, b + 22], [rr + 30, b + 22], [rr + 60, b + 32], [l + 60, b + 32]]), ink.d1);
  for (const q of [l + 60, rr - 60]) {
    pen.face(poly([[q - 26, b - 4], [q + 26, b - 4], [q + 16, b + 14], [q - 16, b + 14]]), ink.t3);
    pen.face(roundRect(q - 24, b + 12, 48, 10, 5), ink.white, thin);
  }
  // what goes in
  const fx = l + 78;
  pen.face(poly([[fx - 44, t - 40], [fx + 44, t - 40], [fx + 16, t - 10], [fx + 16, t + 4], [fx - 16, t + 4], [fx - 16, t - 10]]), ink.t3);
  pen.face(roundRect(fx - 50, t - 48, 100, 10, 5), ink.white, thin);
  for (const [u, v, t0] of [[fx - 20, t - 64, -0.3], [fx + 16, t - 74, 0.35]]) {
    const q = turned(oblong(9, 12), t0, u, v);
    pen.face(poly(q), ink.white, 1);
    pen.line(range(3).map((i) => line(turned([[-5, -6 + i * 5], [i === 2 ? 1 : 5, -6 + i * 5]], t0, u, v))), 1.5, ink.t3);
  }
  // on the roof: an exhaust, a gauge, an aerial, a lamp, in any order
  const roof = r.mix(['pipe', 'gauge', 'aerial', 'lamp', 'horn']).slice(0, 3);
  const from = fx + 110;
  const step = (rr - 50 - from) / 2;
  roof.forEach((what, i) => {
    const q = from + step * i;
    if (what === 'pipe') {
      pen.face(rectangle(q - 11, t - 44, 22, 48), ink.t2);
      pen.face(rectangle(q - 16, t - 50, 32, 9), ink.t3);
      smoke(d, q + 6, t - 58, 0.5);
    }
    if (what === 'gauge') {
      pen.face(rectangle(q - 5, t - 14, 10, 18), ink.t2);
      pen.face(disc(q, t - 32, 23), ink.white);
      pen.line(around(8, 17, 0, q, t - 32).map(([u, v]) => `M${n(u)} ${n(v)}l0 .1`), 3, ink.base);
      pen.line(`M${n(q)} ${n(t - 32)}l${n(r.from(-11, 11))} -11`, 3, ink.base);
    }
    if (what === 'aerial') {
      pen.line(`M${n(q)} ${n(t)}v-46M${n(q - 14)} ${n(t - 34)}h28M${n(q - 9)} ${n(t - 24)}h18`, 2.6);
      pen.face(disc(q, t - 48, 4.5), ink.white, 1);
    }
    if (what === 'lamp') {
      pen.face(rectangle(q - 20, t - 9, 40, 12), ink.t2);
      pen.face(`M${n(q - 14)} ${n(t - 9)}v-14a14 14 0 0 1 28 0v14Z`, ink.white);
      pen.line(
        range(5).map((j) => {
          const a = Math.PI * (1.12 + j * 0.19);
          return `M${n(q + 21 * Math.cos(a))} ${n(t - 23 + 21 * Math.sin(a))}L${n(q + 30 * Math.cos(a))} ${n(t - 23 + 30 * Math.sin(a))}`;
        }),
        2.2,
      );
    }
    if (what === 'horn') {
      pen.line(`M${n(q - 16)} ${n(t)}v-22h14`, 5);
      pen.face(poly([[q - 4, t - 28], [q + 8, t - 28], [q + 30, t - 44], [q + 30, t - 4], [q + 8, t - 18], [q - 4, t - 18]]), ink.t3);
    }
  });
  // a crank or a plug at the side
  const cy = floors[0].y + floors[0].h * 0.6;
  pen.face(rectangle(rr - 2, cy - 7, 20, 14), ink.white, thin);
  pen.line(`M${n(rr + 18)} ${n(cy)}v44`, 9);
  pen.line(`M${n(rr + 18)} ${n(cy)}v44`, 4, ink.t3);
  pen.face(roundRect(rr + 12, cy + 38, 26, 14, 6), ink.white, thin);
  dimension(d, [58, t], [58, b], [[[l - 6, t], [48, t]], [[l - 6, b], [48, b]]], { chars: 4 });
  cut(d, softShape(l, t, rr - l, b - t, 18));
  pen.face([[l + 9, t + 9], [rr - 9, t + 9], [rr - 9, b - 9], [l + 9, b - 9]].map(([u, v]) => disc(u, v, 4)), ink.d2, 1.2);
}

/** A submarine on its way over the sea floor. */
function submarine(d, { x, y, w, h }) {
  const { pen, ink, r } = d;
  const sea = 548;
  const wall = 12;
  const [l, t, rr, b] = [x - wall, y - wall, x + w + wall, y + h + wall];
  const cy = (t + b) / 2;
  const waves = 'q7.5 -8 15 0t15 0'.repeat(33);
  pen.flat(`M-20 ${sea}${waves}V${HIGH + 20}H-20Z`, ink.d1);
  pen.line(`M-20 ${sea}${waves}`, bold);
  pen.line([[600, 34, 6], [430, 52, 3], [36, 40, 3]].map(([u, v, q]) => `M${u} ${sea + v}${'q7.5 -6 15 0t15 0'.repeat(q)}`), thin, ink.t2);
  const ground = [[-20, 1113], [110, 1103], [240, 1112], [380, 1104], [520, 1113], [650, 1105], [780, 1112], [WIDE + 20, 1101]];
  pen.flat(`${curve(ground)}L${WIDE + 20} ${HIGH + 20}L-20 ${HIGH + 20}Z`, ink.d2);
  pen.line(curve(ground), mid);
  // the tower with its periscope looking over the water
  const tx = x + w * r.from(0.48, 0.62);
  const eye = r.pick([1, -1]);
  pen.line(`M${n(tx + 20)} ${n(t - 40)}V526h${eye * 16}`, 11);
  pen.line(`M${n(tx + 20)} ${n(t - 40)}V526h${eye * 16}`, 6, ink.t3);
  pen.face(rectangle(tx + 20 + eye * 17 - 4, 518, 8, 16), ink.white, thin);
  pen.face(poly([[tx - 78, t + 14], [tx - 62, t - 40], [tx + 62, t - 40], [tx + 92, t + 14]]), ink.t2, bold);
  pen.face([-32, 4, 40].map((q) => disc(tx + q, t - 16, 9)), ink.white, thin);
  // the tail with the propeller, and the bubbles behind it
  const tail = l - 58;
  for (const k of [-1, 1])
    pen.face(
      poly([[l - 6, cy + k * (cy - t - 22)], [tail - 8, cy + k * (cy - t - 6)], [tail - 8, cy + k * 74], [l - 20, cy + k * 50]]),
      k < 0 ? ink.t2 : ink.d2,
    );
  pen.face(rectangle(tail - 12, cy - 9, 24, 18), ink.t3, thin);
  for (const k of [-1, 1]) pen.face(`M${n(tail - 13)} ${n(cy)}q-15 ${k * 26} -3 ${k * 56}q17 ${-k * 22} 11 ${-k * 56}Z`, ink.white, thin);
  pen.face(disc(tail - 12, cy, 7), ink.white, thin);
  pen.line([[20, cy - 74, 5], [32, cy - 98, 8], [16, cy - 124, 6], [30, cy - 150, 4], [18, cy + 70, 4]].map((q) => disc(...q)), thin);
  // the hull: straight around the rooms, a blunt nose, a narrow tail
  const half = cy - t;
  const curved = (from, tip) => {
    // from the top edge at `from` round to the tip, half way down
    const c = [[from, -half], [from + (tip - from) * 0.8, -half], [tip, -half * 0.62], [tip, 0]];
    return range(13).map((i) => {
      const q = i / 12;
      const m = [(1 - q) ** 3, 3 * q * (1 - q) ** 2, 3 * q * q * (1 - q), q ** 3];
      const [u, v] = [0, 1].map((e) => c.reduce((sum, p, j) => sum + p[e] * m[j], 0));
      return [u, cy + v];
    });
  };
  const [nose, back] = [curved(rr, rr + 46), curved(l, tail)];
  const mirror = (pts) => pts.map(([u, v]) => [u, 2 * cy - v]).reverse();
  cut(d, [...nose, ...mirror(nose).slice(1), ...back.map(([u, v]) => [u, 2 * cy - v]), ...[...back].reverse().slice(1)]);
  pen.face(disc(rr + 24, cy - half * 0.34, 9), ink.white, thin);
  pen.face(roundRect(rr + 6, cy + 12, 32, 20, 6), ink.d2, mid);
  dimension(d, [l + 92, sea + 8], [l + 92, t], [[[l + 76, t], [l + 108, t]]], { chars: 11, dx: 74, dy: 2 });
  // fish and weeds
  for (const [u, v, q] of [[826, 606, 1], [792, 588, 0.7]]) {
    pen.face(
      `M${u} ${v}q${n(14 * q)} ${n(-13 * q)} ${n(30 * q)} 0q${n(-16 * q)} ${n(13 * q)} ${n(-30 * q)} 0l${n(-10 * q)} ${n(-8 * q)}v${n(16 * q)}Z`,
      ink.t3,
      thin,
    );
    pen.flat(disc(u + 21 * q, v - 1, 1.8), ink.white);
  }
  for (const [u, v] of [[24, 1112], [46, 1110], [854, 1108], [876, 1106]]) pen.line(`M${u} ${v}q-10 -16 0 -30t0 -${r.whole(18, 34)}`, 4, ink.t3);
}

/** What the rooms can be in. `above`, `left`, `right` and `bottom` keep room for the building itself, `plans` is how many floors fit. */
const HULLS = {
  house: { draw: house, above: 118, left: 62, right: 62, bottom: 1100, plans: [1, 2, 3], name: 'a house' },
  cabinet: { draw: cabinet, above: 70, left: 62, right: 52, bottom: 1066, plans: [2, 3], name: 'a cabinet full of machinery' },
  submarine: { draw: submarine, above: 146, left: 100, right: 58, bottom: 1092, plans: [2], name: 'a submarine' },
};

/** Ways to divide a building into floors: the number of rooms on each. */
const FLOORS = {
  4: [[2, 2], [1, 2, 1], [1, 3], [3, 1]],
  5: [[2, 3], [3, 2], [2, 1, 2], [1, 2, 2], [2, 2, 1]],
  6: [[3, 3], [2, 2, 2], [1, 3, 2], [2, 3, 1]],
  7: [[2, 3, 2], [3, 2, 2], [2, 2, 3], [3, 4], [4, 3]],
};

/**
 * Divides a box into rooms. `shares` says how wide each room would like to be. All machines get the same height, so a
 * floor with longer headings is higher. The way through the building goes to and fro, and so do the numbers.
 */
function floorPlan(heads, plan, shares, { x, y, w, h }, small) {
  const wall = 12;
  let next = 0;
  const floors = plan.map((count) => {
    const ids = range(count).map(() => next++);
    const sum = ids.reduce((all, i) => all + shares[i], 0);
    const rooms = ids.map((i) => {
      const wide = ((w - wall * (count - 1)) * shares[i]) / sum;
      const whole = small ? '' : (heads[i] ?? '');
      const chars = Math.floor((wide - 62) / (GLYPH * 18));
      const text = trimmed(whole, chars, heads.length > 4 ? 2 : 3);
      return { i, w: wide, text, chars, lost: whole.length - text.length + (fitted(whole, chars) === whole ? 0 : 90) }; // a word cut in two is worst
    });
    const label = (q) => (q.text ? Math.max(46, block(q.text, q.chars).lines * LEAD * 18 + 22) : q.i < heads.length ? 46 : 14);
    return { rooms, label: small ? 22 : Math.max(...rooms.map(label)) };
  });
  const free = (h - wall * (plan.length - 1) - floors.reduce((sum, q) => sum + q.label, 0)) / plan.length;
  let at = y;
  floors.forEach((q, level) => {
    Object.assign(q, { y: at, h: q.label + free });
    let u = x;
    for (const room of level % 2 ? [...q.rooms].reverse() : q.rooms) {
      Object.assign(room, { x: u, y: q.y, h: q.h, machine: { x: u + 14, y: q.y + q.label, w: room.w - 28, h: free - 1 } });
      u += room.w + wall;
    }
    at += q.h + wall;
  });
  const rooms = floors.flatMap((q) => q.rooms);
  // good are high machines, no narrow rooms, and headings that need not be cut
  const score = Math.min(free, 150) * Math.min(1.4, Math.min(...rooms.map((q) => q.w)) / 200) - rooms.reduce((sum, q) => sum + q.lost, 0) * 0.5;
  return { floors, rooms, score };
}

/** A building cut open, one room per heading, with a way that leads through all of them. */
function section(d) {
  const { pen, ink, r, heads, small } = d;
  const wall = 12;
  const count = Math.max(4, heads.length);
  // any building, and any way to divide it, that leaves enough room for the machines and the words
  const shares = range(count).map((i) => Math.max(18, Math.min(40, heads[i]?.length ?? 0)) + r.from(14, 30));
  const buildings = r.mix(Object.keys(HULLS)).map((name) => {
    const { above, left, right, bottom, plans } = HULLS[name];
    const box = { x: EDGE + left, y: 500 + above, w: WIDE - 2 * EDGE - left - right, h: bottom - wall - 500 - above };
    const ways = r.mix(FLOORS[count]).filter((plan) => plans.includes(plan.length)).map((plan) => ({ plan, ...floorPlan(heads, plan, shares, box) }));
    return { name, box, ways, score: Math.max(...ways.map((q) => q.score)) };
  });
  const most = Math.max(...buildings.map((q) => q.score));
  const nearly = (best, part) => best - Math.abs(best) * part; // scores can be below zero
  const { name, box, ways, score } = buildings.find((q) => q.score >= nearly(most, 0.16));
  const large = ways.find((q) => q.score >= nearly(score, 0.08));

  // a machine for every room, chosen by the room's shape
  const names = r.mix(Object.keys(ROOMS));
  const used = [];
  for (const { machine: { w, h } } of large.rooms) {
    const misfit = (k) => (used.includes(k) ? 99 : 0) + Math.max(0, ROOMS[k].fits[0] - w / h) + Math.max(0, w / h - ROOMS[k].fits[1]);
    used.push(names.find((k) => misfit(k) === 0) ?? [...names].sort((a, b) => misfit(a) - misfit(b))[0]);
  }

  const { floors, rooms } = small ? floorPlan(heads, large.plan, shares, box, true) : large; // the same rooms without the words
  HULLS[name].draw(d, { ...box, floors });
  const tones = r.mix([ink.d1, ink.d2, ink.base]);
  rooms.forEach((q, i) => {
    pen.face(rectangle(q.x, q.y, q.w, q.h), tones[i % 3 === 2 ? 0 : i % 3], mid);
    pen.flat(`M${n(q.x + 1)} ${n(q.y + 1)}h${n(q.w - 2)}v7h${n(9 - q.w)}v${n(q.h - 9)}h-7Z`, ink.d3); // the shadow of ceiling and wall
    ROOMS[used[i]].draw(d, q.machine.x, q.machine.y, q.machine.w, q.machine.h);
    if (i >= heads.length) return;
    if (small) { badge(d, i + 1, q.x + 20, q.y + 20); return; }
    badge(d, i + 1, q.x + 27, q.y + 25);
    if (q.text) write(d, q.text, q.x + 51, q.y + 14, { chars: q.chars, weight: 700 });
  });

  // the way through the building: from room to room, and from floor to floor
  const gate = (x, y, w, h, tip, way) => {
    pen.flat(rectangle(x, y, w, h), ink.d3);
    pen.line(way[0] ? `M${n(x)} ${n(y)}h${n(w)}M${n(x)} ${n(y + h)}h${n(w)}` : `M${n(x)} ${n(y)}v${n(h)}M${n(x + w)} ${n(y)}v${n(h)}`, mid);
    pen.line(line([[tip[0] - way[0] * 24, tip[1] - way[1] * 24], [tip[0] - way[0] * 8, tip[1] - way[1] * 8]]), 3.4);
    pen.flat(arrow(tip, way, 15), ink.white);
  };
  floors.forEach((q, level) => {
    const way = level % 2 ? -1 : 1;
    const at = q.y + q.h - 24;
    q.rooms.slice(1).forEach((room, i) => {
      const from = q.rooms[i];
      const x = way > 0 ? from.x + from.w : room.x + room.w;
      gate(x - 1, at - 14, wall + 2, 28, [x + wall / 2 + way * 14, at], [way, 0]);
    });
    if (level + 1 < floors.length) {
      const x = way > 0 ? box.x + box.w - 34 : box.x + 34;
      gate(x - 15, q.y + q.h - 1, 30, wall + 2, [x, q.y + q.h + wall + 7], [0, 1]);
    }
  });

  titleBlock(d, 'strip', EDGE, small ? HIGH - 82 : HIGH - EDGE - 42);
  return `${HULLS[name].name}, cut open to show ${list(used.map((k) => ROOMS[k].name))}`;
}

/** Moves things on a column apart so that none touches its neighbour, and keeps them between two heights. */
function settle(items, from, to, gap = 16) {
  items.sort((a, b) => a.y - b.y);
  let last = from;
  for (const q of items) { q.y = Math.max(q.y, last + q.h / 2); last = q.y + q.h / 2 + gap; }
  last = to;
  for (const q of [...items].reverse()) { q.y = Math.min(q.y, last - q.h / 2); last = q.y - q.h / 2 - gap; }
}
const list = (words) => (words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}` : (words[0] ?? ''));

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'];

/** The four kinds of drawing. `seed` keeps their random choices apart. */
const KINDS = {
  stack: { draw: stack, view: 'EXPLODED VIEW', seed: 101 },
  row: { draw: row, view: 'EXPLODED VIEW', seed: 202 },
  plant: { draw: plant, view: 'SITE PLAN', seed: 303 },
  section: { draw: section, view: 'SECTION A-A', seed: 404 },
};

/**
 * The drawing for one article.
 * @param {{
 *   seed: number, color: { light: string, dark: string }, headings: string[], minutes: number, words: number,
 *   date: string, title: string, site: string, small?: boolean, kind?: 'stack' | 'row' | 'plant' | 'section',
 * }} o `kind` is only for trying one out; without it the seed decides
 */
export function blueprint(o) {
  const ink = inksOf(o.color.light);
  const [red, green, blue] = [1, 3, 5].map((i) => parseInt(ink.base.slice(i, i + 2), 16));
  ink.number = `rgba(${red},${green},${blue},1)`; // the numbers in the white discs have the page's colour
  const headings = (o.headings ?? []).map(wording).slice(0, MOST);
  const [year, month, day] = String(o.date ?? '').slice(0, 10).split('-');
  const facts = {
    site: String(o.site || 'Blueprint').toUpperCase(),
    date: day ? `${day}.${month}.${year}` : 'SHEET 1/1',
    words: `${Math.round(o.words || 0).toLocaleString('en-US')} WORDS`,
    minutes: `${Math.max(1, Math.round(o.minutes || 1))} MIN READ`,
  };
  const attempt = ({ draw, view, seed }, small) => {
    const d = {
      ink,
      r: chance(o.seed + seed),
      pen: penOf(ink),
      labels: [],
      leaders: [],
      small,
      heads: headings.length ? headings : range(5).map(() => ''),
      facts: { ...facts, view: `FIG. 1, ${view}` },
    };
    const what = draw(d);
    return (
      what && {
        svg: d.pen.svg(),
        w: WIDE,
        h: HIGH,
        alt: `A blueprint of ${what}, with ${NUMBERS[d.heads.length]} numbered part${d.heads.length > 1 ? 's' : ''}.`,
        labels: d.labels,
      }
    );
  };
  // the first kind that finds a place for all the words; the small drawing follows the large one
  for (const kind of o.kind ? [KINDS[o.kind]] : chance(o.seed).mix(Object.values(KINDS))) {
    const large = attempt(kind, false);
    const found = large && o.small ? attempt(kind, true) : large;
    if (found) return found;
  }
  return null;
}
