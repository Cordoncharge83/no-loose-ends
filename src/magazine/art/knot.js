/**
 * The cover's knot: one closed thread with a loop for every article, each loop in the colour of its section.
 *
 * It is a real knot (mathematicians call it a torus knot): every crossing goes over, under, over, under, and the two
 * ends are joined. No loose ends.
 */
import { mix, n } from './kit.js';

const SIZE = 1000; const C = SIZE / 2; const PI = Math.PI;
const gcd = (x, y) => (y ? gcd(y, x % y) : x);
const MOST = 14; // more loops than this and the thread gets too thin to look like yarn

/**
 * By number of loops: how far the ring is from the middle, how far the loops swing, how thick the thread is, how often
 * it goes round before it closes, and how much the inner bends are rounded off.
 */
const SHAPE = {
  3: [236, 174, 108, 2], 4: [236, 190, 84], 5: [252, 178, 80], 6: [300, 150, 56, 5, 0], 7: [272, 160, 74], 8: [280, 154, 66], 9: [288, 148, 58],
  10: [292, 146, 56], 11: [300, 142, 50], 12: [304, 138, 46, 5, 0], 13: [308, 136, 44], 14: [312, 134, 42],
};

/**
 * @param {string[]} colors one per article, the newest first: the section's colour for dark backgrounds
 * @param {string} [background] the colour it lies on (needed where the thread passes over itself)
 * @param {number[]} [shape] other numbers than the ones above, for trying things out
 * @returns {string} an SVG, 1000 × 1000
 */
export function knot(colors, background = '#17140f', shape = undefined) {
  // Three loops are the least that hold. With one or two articles the colours come round again.
  let kinds = colors.slice(0, MOST);
  while (kinds.length < 3) kinds = [...kinds, ...colors].slice(0, 3);
  const p = kinds.length;
  const [R, a, width, q = [3, 4, 2, 5].find((k) => gcd(p, k) === 1), SOFT = 0.17] = shape ?? SHAPE[p];
  const inks = kinds.map((base) => ({ base, dark: mix(base, '#000000', 0.34), light: mix(base, '#ffffff', 0.48) }));

  // u runs along the thread: one loop is 2π, the whole thread p loops.
  const at = (u) => { const th = (u * q) / p - PI / 2; const r = R + a * Math.cos(u) + a * SOFT * Math.cos(2 * u); return [C + r * Math.cos(th), C + r * Math.sin(th)]; };
  const dir = (u) => { const [x0, y0] = at(u - 1e-3); const [x1, y1] = at(u + 1e-3); const l = Math.hypot(x1 - x0, y1 - y0); return [(x1 - x0) / l, (y1 - y0) / l]; };
  /** The thread's middle line from u0 to u1, or a line beside it. */
  const run = (u0, u1, off = 0) => {
    const steps = Math.max(8, Math.ceil((u1 - u0) * 14)); let d = '';
    for (let i = 0; i <= steps; i++) { const u = u0 + ((u1 - u0) * i) / steps; const [x, y] = at(u); const [tx, ty] = dir(u); d += `${i ? 'L' : 'M'}${n(x - ty * off)} ${n(y + tx * off)}`; }
    return d;
  };

  // Where the thread meets itself, within one loop: two passes whose loops are shifted by s meet where cos(u) = cos(u + s).
  const meets = [];
  for (let j = 1; j < q; j++) {
    const s = ((2 * PI * p * j) / q) % (2 * PI);
    for (let m = 0; m < 4; m++) { const u = (((-s / 2 + m * PI) % (2 * PI)) + 2 * PI) % (2 * PI); if (!meets.some((v) => Math.abs(v - u) < 1e-6)) meets.push(u); }
  }
  meets.sort((x, y) => x - y);
  const cuts = meets.map((u, i) => (u + (i ? meets[i - 1] : meets.at(-1) - 2 * PI)) / 2);

  // Loop m sits at place (q·m mod p) around the ring. The colour changes under a crossing, where nobody sees the join:
  // the one on the inner side where the two threads cross most steeply.
  const steep = (u) => Math.abs(Math.sin(u) + 2 * SOFT * Math.sin(2 * u)) / (R / a + Math.cos(u) + SOFT * Math.cos(2 * u));
  const joint = meets.filter((u, i) => i % 2 === 1 && u > PI / 2 && u < PI * 1.6).sort((x, y) => steep(y) - steep(x) || x - y)[0];
  const inkAt = (u) => { const m = Math.floor((u - joint) / (2 * PI)) + 1; return inks[(((q * m) % p) + p) % p]; };

  // The twist of the yarn: slanted strokes across the thread, evenly spaced along it.
  const yarn = [];
  { let way = 0; let last = at(0); const step = width * 0.36; const N = 3000 * p;
    for (let i = 1; i <= N; i++) { const u = (2 * PI * p * i) / N; const pt = at(u); way += Math.hypot(pt[0] - last[0], pt[1] - last[1]); last = pt; if (way >= step) { way -= step; yarn.push(u); } } }
  const twist = (u0, u1) => yarn.filter((u) => u >= u0 && u < u1).map((u) => {
    const [x, y] = at(u); const [tx, ty] = dir(u); const h = width * 0.44; const s = width * 0.3;
    return `M${n(x - ty * h - tx * s)} ${n(y + tx * h - ty * s)}C${n(x - ty * h * 0.35 - tx * s * 0.75)} ${n(y + tx * h * 0.35 - ty * s * 0.75)} ${n(x + ty * h * 0.35 + tx * s * 0.75)} ${n(y - tx * h * 0.35 + ty * s * 0.75)} ${n(x + ty * h + tx * s)} ${n(y - tx * h + ty * s)}`;
  }).join('');

  /** A length of thread, lit from the upper left. */
  const piece = (u0, u1, ink) => {
    const e = 0.012; const parts = 5; let edge = '';
    for (let i = 0; i < parts; i++) {
      const v0 = u0 + ((u1 - u0) * i) / parts; const v1 = u0 + ((u1 - u0) * (i + 1)) / parts; const [tx, ty] = dir((v0 + v1) / 2);
      const facing = ty * 0.55 - tx * 0.83; const side = facing > 0 ? 1 : -1; const k = n(Math.min(1, Math.abs(facing) + 0.25));
      edge += `<path d="${run(v0 - 0.01, v1 + 0.01, -side * width * 0.385)}" stroke="${ink.dark}" stroke-width="${n(width * 0.23)}" stroke-opacity="${k}"/><path d="${run(v0 - 0.01, v1 + 0.01, side * width * 0.36)}" stroke="${ink.light}" stroke-width="${n(width * 0.1)}" stroke-opacity="${k}"/>`;
    }
    return `<path d="${run(u0 - e, u1 + e)}" stroke="${ink.base}" stroke-width="${width}"/>${edge}<path d="${twist(u0, u1)}" stroke="${ink.dark}" stroke-width="${n(width * 0.055)}" stroke-linecap="round"/>`;
  };

  const under = []; const gaps = []; const over = [];
  for (let m = 0; m < p; m++) meets.forEach((u, i) => {
    const u0 = 2 * PI * m + cuts[i]; const u1 = 2 * PI * m + (i < cuts.length - 1 ? cuts[i + 1] : cuts[0] + 2 * PI);
    if (i % 2 === 0) { gaps.push(`<path d="${run(u0 + 0.02, u1 - 0.02)}" stroke="${background}" stroke-width="${n(width * 1.3)}"/>`); over.push(piece(u0, u1, inkAt((u0 + u1) / 2))); }
    else { const middle = 2 * PI * m + u; under.push(piece(u0, middle, inkAt(middle - 0.02)), piece(middle, u1, inkAt(middle + 0.02))); }
  });

  // The whole knot in the middle of the picture, as large as it goes.
  let [x0, y0, x1, y1] = [SIZE, SIZE, 0, 0];
  for (let i = 0; i < 200 * p; i++) { const [x, y] = at((2 * PI * i) / 200); [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)]; }
  const k = (SIZE - 24) / (Math.max(x1 - x0, y1 - y0) + width);
  const place = `translate(${n(C)} ${n(C)}) scale(${k.toFixed(4)}) translate(${n(-(x0 + x1) / 2)} ${n(-(y0 + y1) / 2)})`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}" width="${SIZE}" height="${SIZE}"><g fill="none" stroke-linejoin="round" transform="${place}"><path d="${run(0, 2 * PI * p)}Z" stroke="${background}" stroke-width="${n(width * 1.3)}"/>${under.join('')}${gaps.join('')}${over.join('')}</g></svg>`;
}
