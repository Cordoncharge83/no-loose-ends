/**
 * A tactics board: the plan of a map that doesn't exist, with everybody's usual route and one player's other idea.
 *
 * There are a few ground plans. The seed picks one, may mirror it, and then moves walls, crates and people about, so
 * every post gets a map of its own. Units: a page 900 wide and 1200 high. The upper part stays calm for the title.
 */
import { chance, clockwise, line, mix, n, poly, rect, sheet, sweep, CREAM, INK, YELLOW } from './kit.js';

const W = 900;
const H = 1200;

// ---------- Pieces of a ground plan ----------

/** A room: a rectangle with its corners cut off. */
const room = (x, y, w, h, c = 40) => [[x + c, y], [x + w - c, y], [x + w, y + c], [x + w, y + h - c], [x + w - c, y + h], [x + c, y + h], [x, y + h - c], [x, y + c]];
const diamond = (x, y, r, c = 0.3) => {
  const k = r * c;
  return [[x - k, y - r + k], [x + k, y - r + k], [x + r - k, y - k], [x + r - k, y + k], [x + k, y + r - k], [x - k, y + r - k], [x - r + k, y + k], [x - r + k, y - k]];
};
const toward = ([x0, y0], [x1, y1]) => { const d = Math.hypot(x1 - x0, y1 - y0) || 1; return [(x1 - x0) / d, (y1 - y0) / d]; };

/** A corridor of one width along a bent line. */
function lane(pts, width) {
  const left = []; const right = [];
  pts.forEach((p, i) => {
    const before = i ? toward(pts[i - 1], p) : null;
    const after = i < pts.length - 1 ? toward(p, pts[i + 1]) : null;
    const [dx, dy] = before && after ? toward([0, 0], [before[0] + after[0], before[1] + after[1]]) : (before ?? after);
    const reach = before && after ? width / 2 / (dx * before[0] + dy * before[1]) : width / 2;
    left.push([p[0] - dy * reach, p[1] + dx * reach]);
    right.unshift([p[0] + dy * reach, p[1] - dx * reach]);
  });
  return [...left, ...right];
}

/** A doorstep across a corridor, a little way (0 to 1) along its piece `i`. */
function step(pts, width, i, part, depth = 14) {
  const [a, b] = [pts[i], pts[i + 1]]; const [dx, dy] = toward(a, b);
  const x = a[0] + (b[0] - a[0]) * part; const y = a[1] + (b[1] - a[1]) * part; const h = width / 2;
  return [[x - dy * h, y + dx * h], [x + dy * h, y - dx * h], [x + dy * h + dx * depth, y - dx * h + dy * depth], [x - dy * h + dx * depth, y + dx * h + dy * depth]];
}

// ---------- Ground plans ----------
// Every plan says where its rooms and corridors are, which places can be attacked, where the crates may stand, and
// which way the two routes go. The first route is the usual one, the second is the other idea.

/** Two sites, a crossing in the middle, a long way round on both sides. */
function crossing(r) {
  const j = (a) => r.from(-a, a);
  const [ax, ay, bx, by] = [262 + j(12), 640 + j(14), 640 + j(12), 612 + j(14)];
  const mx = 465 + j(16); const my = 866 + j(10); const mw = r.pick([186, 200, 174]);
  const longA = [[340, 1146], [192, 1146], [100, 1054], [100, 900]];
  const longB = [[560, 1143], [738, 1143], [818, 1064], [818, 880]];
  const middle = [[465, 1130], [mx, 990], [mx, my]];
  const heaven = [[mx, my], [mx, 700]];
  const linkA = [[mx, my + 6], [190, 864]]; const linkB = [[mx, my + 24], [720, my - 66]];
  return {
    rooms: [room(330 + j(14), 570, 268, 156, 42), room(-60, ay, ax + 60, 308, 56), room(bx, by, 960 - bx, 310, 54), r.yes(0.6) ? room(mx - mw / 2, my - 86, mw, 172, 40) : diamond(mx, my, 118), room(330, 1080, 270, 190, 36)],
    lanes: [[longA, 80], [longB, 82], [middle, 76], [heaven, 76], [linkA, 62], [linkB, 66], [[[196, 712], [390, 630]], 56], [[[530, 628], [770, 700]], 62]],
    steps: [step(heaven, 76, 0, 0.56, 40), step(middle, 76, 0, 0.36), step(longA, 80, 2, 0.24), step(longB, 82, 2, 0.24)],
    sites: [
      { floor: room(-60, ay + 28, ax + 32, 252, 46), letter: [100, ay + 146], crates: [[-20, ay + 50, 68, 52], [ax - 92, ay + 50, 38, 38], [ax - 86, ay + 206, 34, 34], [30, ay + 232, 44, 30]] },
      { floor: room(bx + 28, by + 28, 960, 254, 42), letter: [806, by + 158], crates: [[bx + 62, by + 54, 64, 38], [862, by + 182, 98, 38], [bx + 70, by + 236, 38, 30], [800, by + 44, 34, 34]] },
    ],
    crates: [[436, 602, 76, 34], [mx - 82, my + 14, 38, 30]],
    smoke: [612, my - 28],
    names: [{ text: 'MID', x: mx, y: my - 34, size: 54 }],
    people: [[371, 1134], [434, 1134], [497, 1134], [560, 1134]],
    loner: { at: [258, 1140], turn: -90 },
    routes: [{ to: 1, by: [[mx, 1086], [mx, my + 24], [652, my - 42]] }, { to: 0, by: [[214, 1146], [192, 1146], [100, 1054], [100, 930]] }],
    notes: [{ x: 560, y: 984, w: 170 }, { x: 188, y: 984, w: 150 }],
  };
}

/** Three sites in a row. */
function threeSites(r) {
  const j = (a) => r.from(-a, a);
  const [ay, by, cy] = [650 + j(18), 598 + j(10), 642 + j(18)]; const court = 452 + j(18);
  const longA = [[350, 1146], [176, 1146], [84, 1054], [84, 820]];
  const longC = [[560, 1146], [738, 1146], [822, 1062], [822, 820]];
  const middle = [[court, 1130], [court, 926], [453, 846], [453, 700]];
  const links = [[[court, 926], [140, 822]], [[court, 926], [770, 814]]];
  return {
    rooms: [room(-60, ay, 268, 226, 48), room(322, by, 262, 190, 44), room(692, cy, 270, 228, 48), room(court - 88, 868, 176, 116, 34), room(318, 1080, 280, 190, 36)],
    lanes: [[longA, 78], [longC, 78], [middle, 74], [links[0], 58], [links[1], 58], [[[120, ay + 74], [400, by + 70]], 52], [[[506, by + 70], [780, cy + 74]], 52]],
    steps: [step(longA, 78, 2, 0.3), step(longC, 78, 2, 0.3), step(middle, 74, 0, 0.42), step(middle, 74, 1, 0.62, 18)],
    sites: [
      { floor: room(-60, ay + 26, 242, 174, 38), letter: [72, ay + 112], crates: [[136, ay + 38, 34, 34], [-20, ay + 40, 40, 40], [130, ay + 146, 36, 28]] },
      { floor: room(348, by + 26, 210, 138, 34), letter: [453, by + 95], crates: [[364, by + 40, 34, 34], [506, by + 108, 36, 32]] },
      { floor: room(718, cy + 26, 250, 176, 38), letter: [834, cy + 114], crates: [[734, cy + 42, 38, 30], [874, cy + 40, 70, 30], [732, cy + 148, 32, 32]] },
    ],
    crates: [[court - 74, 894, 32, 32], [court + 44, 938, 30, 26]],
    smoke: [300, 874],
    names: [],
    people: [[372, 1136], [435, 1136], [498, 1136], [561, 1136]].slice(0, r.pick([3, 4, 4])),
    loner: { at: [250, 1146], turn: -90 },
    routes: r.yes(0.5)
      ? [{ to: 2, by: [[court, 1088], [court, 926], [686, 849]] }, { to: 0, by: [[206, 1146], [176, 1146], [84, 1054], [84, ay + 250]] }]
      : [{ to: 1, by: [[court, 1088], [court, 926], [453, 846], [453, by + 208]] }, { to: 0, by: [[206, 1146], [176, 1146], [84, 1054], [84, ay + 250]] }],
    notes: [{ x: 572, y: 986, w: 170 }, { x: 156, y: 986, w: 150 }],
  };
}

/** Attackers in one corner, defenders in the other, the sites in between. */
function corners(r) {
  const j = (a) => r.from(-a, a);
  const mx = 446 + j(16); const my = 866 + j(12); const ax = 270 + j(14); const by = 918 + j(12);
  const up = [[84, 1100], [84, 800]]; const across = [[120, 1118], [700, 1118]];
  const cut = [[130, 1082], [mx - 40, my + 60], [mx, my]]; const out = [[mx, my], [mx + 66, my - 76], [720, 700]];
  const roof = [[200, 676], [760, 676]]; const side = [[838, 690], [838, 980]];
  return {
    rooms: [room(-60, 1010, 270, 260, 46), room(664, 596, 300, 150, 44), room(-60, 612, ax + 60, 238, 52), room(622, by, 340, 236, 54), r.yes(0.6) ? diamond(mx, my, 126) : room(mx - 98, my - 80, 196, 160, 46)],
    lanes: [[up, 78], [across, 78], [cut, 68], [out, 64], [roof, 60], [side, 74], [[[mx + 40, my + 20], [690, by + 62]], 58]],
    steps: [step(up, 78, 0, 0.42), step(across, 78, 0, 0.44), step(roof, 60, 0, 0.44), step(side, 74, 0, 0.52)],
    sites: [
      { floor: room(-60, 640, ax + 34, 182, 42), letter: [92, 744], crates: [[ax - 94, 656, 36, 36], [-10, 654, 44, 36], [ax - 104, 772, 40, 30]] },
      { floor: room(650, by + 28, 320, 182, 42), letter: [782, by + 122], crates: [[668, by + 44, 40, 34], [852, by + 142, 74, 36], [846, by + 46, 36, 34]] },
    ],
    crates: [[mx - 70, my - 12, 36, 36]],
    smoke: [610, 742],
    names: [{ text: 'MID', x: mx + 18, y: my + 2, size: 50 }],
    people: [[24, 1064], [24, 1130], [92, 1150], [150, 1150]].slice(0, r.pick([3, 4, 4])),
    loner: { at: [84, 1024], turn: 0 },
    routes: [{ to: 1, by: [[214, 1118], [600, 1118]] }, { to: 0, by: [[84, 978], [84, 862]] }],
    notes: [{ x: 366, y: 1022, w: 220 }, { x: 146, y: 902, w: 130 }],
  };
}

/** A ring round a closed block, a site on either side. */
function ring(r) {
  const j = (a) => r.from(-a, a);
  const cx = 450 + j(10); const top = 706 + j(8); const low = 1010; const [lx, rx] = [246 + j(10), 654 + j(10)];
  const loop = [[cx, top], [rx - 56, top], [rx, top + 56], [rx, low - 56], [rx - 56, low], [lx + 56, low], [lx, low - 56], [lx, top + 56], [lx + 56, top], [cx, top]];
  const south = [[cx, 1140], [cx, low]]; const north = [[cx, top], [cx, 610]];
  const west = [[340, 1150], [128, 1150], [78, 1100], [78, 900]];
  return {
    rooms: [room(-60, 744 + j(12), 250, 216, 50), room(712, 744 + j(12), 250, 216, 50), room(cx - 126, 566, 252, 108, 36), room(320, 1084, 262, 190, 36)],
    lanes: [[loop, 72], [south, 74], [north, 70], [west, 70], [[[120, 852], [lx, 852]], 62], [[[rx, 852], [780, 852]], 62]],
    steps: [step(south, 74, 0, 0.42), step(west, 70, 2, 0.3), step([[lx, top + 56], [lx, low - 56]], 72, 0, 0.78), step([[rx, top + 56], [rx, low - 56]], 72, 0, 0.16)],
    sites: [
      { floor: room(-60, 770, 224, 164, 40), letter: [66, 853], crates: [[118, 786, 32, 32], [-20, 784, 36, 36], [112, 892, 36, 28]] },
      { floor: room(738, 770, 230, 164, 40), letter: [842, 853], crates: [[754, 784, 36, 32], [880, 888, 60, 30], [752, 892, 32, 28]] },
    ],
    block: room(lx + 66, top + 66, rx - lx - 132, low - top - 132, 36),
    crates: [[cx - 74, 590, 40, 32], [cx + 40, 598, 34, 30], [lx - 18, 952, 30, 30]],
    smoke: [cx + 4, top],
    names: [{ text: 'MID', x: cx, y: (top + low) / 2, size: 64, onBlock: true }],
    people: [[372, 1140], [435, 1140], [498, 1140], [561, 1140]].slice(0, r.pick([3, 4, 4])),
    loner: { at: [250, 1150], turn: -90 },
    routes: [{ to: 1, by: [[cx, 1092], [cx, low], [rx - 56, low], [rx, low - 56], [rx, 880], [rx + 26, 854], [698, 854]] }, { to: 0, by: [[206, 1150], [128, 1150], [78, 1100], [78, 966]] }],
    notes: [{ x: 700, y: 1010, w: 170 }, { x: 128, y: 1040, w: 130 }],
  };
}

const PLANS = [crossing, threeSites, corners, ring];

// ---------- Drawing ----------

/** The other way round: everything left goes right. */
function mirrored(plan) {
  const p = ([x, y]) => [W - x, y]; const box = ([x, y, w, h]) => [W - x - w, y, w, h];
  return {
    ...plan,
    rooms: plan.rooms.map((q) => q.map(p)), steps: plan.steps.map((q) => q.map(p)), block: plan.block?.map(p),
    lanes: plan.lanes.map(([pts, w]) => [pts.map(p), w]), crates: plan.crates.map(box),
    sites: plan.sites.map((s) => ({ floor: s.floor.map(p), letter: p(s.letter), crates: s.crates.map(box) })),
    names: plan.names.map((t) => ({ ...t, x: W - t.x })), people: plan.people.map(p),
    loner: { at: p(plan.loner.at), turn: -plan.loner.turn }, smoke: p(plan.smoke), routes: plan.routes.map((q) => ({ ...q, by: q.by.map(p) })),
    notes: plan.notes.map((t) => ({ ...t, x: W - t.x - t.w, align: 'right' })),
  };
}

/**
 * @param {{seed: number, color: {light: string, dark: string}, small?: boolean}} o `color`: the section's colours
 * @returns the drawing as SVG text, its size, a description, and the words that stand on it (as in blueprint.js)
 */
export function tactics({ seed, color }) {
  const r = chance(seed); const s = sheet(W, H);
  const page = color.light; const bright = color.dark;
  const deep = mix(page, '#000000', 0.26); const deeper = mix(page, '#000000', 0.38);
  const pale = mix(CREAM, bright, 0.24); const tread = mix(CREAM, bright, 0.42); const floorShade = mix(CREAM, page, 0.24);

  let plan = r.pick(PLANS)(r);
  if (r.yes()) plan = mirrored(plan);
  // Reading from the left the sites are A, B (and C), whichever way round the plan is.
  const order = plan.sites.map((_, i) => i).sort((a, b) => plan.sites[a].letter[0] - plan.sites[b].letter[0]);
  const nameOf = (i) => 'ABC'[order.indexOf(i)];
  const [usual, other] = plan.routes;

  // Survey marks over the calm part of the page.
  let marks = '';
  for (let y = 60; y < 560; y += 120) for (let x = 90; x < 900; x += 120) marks += `M${x - 7} ${y}H${x + 7}M${x} ${y - 7}V${y + 7}`;
  s.stroke(marks, bright, 2, { 'stroke-opacity': 0.28, 'stroke-linecap': 'butt' });

  // The floor and the shadow it throws.
  const floor = [...plan.rooms, ...plan.lanes.map(([pts, w]) => lane(pts, w))];
  s.fill(floor.map((q) => sweep(q, 30, 30)).join(''), deep);
  s.fill(floor.map((q) => poly(clockwise(q))).join(''), CREAM);
  if (plan.block) { s.fill(plan.block, page); }
  for (const q of plan.steps) s.fill(q, tread);
  plan.sites.forEach((site, i) => s.fill(site.floor, i === other.to ? YELLOW : pale));

  /** A crate, seen from above and a little from the side. */
  const crate = ([x, y, w, h], shade) => {
    const top = r.yes(0.3) ? [[x + 10, y], [x + w, y], [x + w, y + h - 10], [x + w - 10, y + h], [x, y + h], [x, y + 10]] : rect(x, y, w, h);
    s.fill(sweep(top, 20, 20), shade).fill(sweep(top, 7, 7), deeper).fill(top, page);
  };
  const shadeOf = (i) => (i === other.to ? mix(YELLOW, '#8a5a00', 0.3) : mix(pale, page, 0.26));
  const standing = []; // crates on the board, so that nobody stands on one
  const put = (c, shade) => { crate(c, shade); standing.push([c[0] + c[2] / 2, c[1] + c[3] / 2, Math.max(c[2], c[3]) / 2 + 30]); };
  plan.sites.forEach((site, i) => { for (const c of r.mix(site.crates).slice(0, r.whole(2, site.crates.length))) put(c, shadeOf(i)); });
  for (const c of plan.crates) if (r.yes(0.8)) put(c, floorShade);

  // Smoke in the way, sometimes.
  if (r.yes(0.6)) {
    const [x, y] = plan.smoke; const size = r.from(46, 56);
    s.raw(`<circle cx="${n(x)}" cy="${n(y)}" r="${n(size)}" fill="${bright}" fill-opacity="0.82"/><circle cx="${n(x)}" cy="${n(y)}" r="${n(size - 11)}" fill="none" stroke="${CREAM}" stroke-width="4" stroke-dasharray="12 9"/>`);
  }

  /** A route: dashes that fill it exactly, and an arrow head. */
  const route = (pts, colour) => {
    let length = 1; for (let i = 1; i < pts.length; i++) length += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const count = Math.max(1, Math.round((length + 15) / 51)); const k = length / (count * 36 + (count - 1) * 15);
    s.stroke(line(pts), colour, 20, { 'stroke-dasharray': `${(36 * k).toFixed(2)} ${(15 * k).toFixed(2)}`, 'stroke-linecap': 'butt', 'stroke-linejoin': 'miter' });
    const [x, y] = pts.at(-1); const [dx, dy] = toward(pts.at(-2), pts.at(-1));
    s.fill([[x + dx * 46, y + dy * 46], [x - dy * 30, y + dx * 30], [x + dy * 30, y - dx * 30]], colour);
  };
  route(usual.by, INK);
  route(other.by, page);

  /** Somebody on the board: a cut shield that points where they are going. */
  const person = ([x, y], outer, inner, size, turn = 0) => {
    const a = (turn * Math.PI) / 180;
    const shape = (k) => [[0, -1.25], [0.95, -0.3], [0.95, 0.35], [0.35, 0.95], [-0.35, 0.95], [-0.95, 0.35], [-0.95, -0.3]].map(([u, v]) => [x + size * k * (u * Math.cos(a) - v * Math.sin(a)), y + size * k * (u * Math.sin(a) + v * Math.cos(a))]);
    s.fill(sweep(shape(1), 10, 10), mix(CREAM, INK, 0.24)).fill(shape(1), outer).fill(shape(0.5), inner);
  };
  for (const at of plan.people) person(at, INK, bright, 29);
  person(plan.loner.at, INK, YELLOW, 32, plan.loner.turn);

  // Everybody waits where everybody always comes: on the usual site, clear of its letter, the crates and each other.
  const site = plan.sites[usual.to]; const letterSize = plan.sites.length < 3 ? 176 : 140;
  const xs = site.floor.map((q) => q[0]); const ys = site.floor.map((q) => q[1]);
  const [left, right] = [Math.max(16, Math.min(...xs)), Math.min(W - 16, Math.max(...xs))]; const [top, foot] = [Math.min(...ys), Math.max(...ys)];
  const goal = usual.by.at(-1); const crosses = [];
  /** How free a spot is: 1 or more is clear of everything, less than 1 is closer to something than it should be. */
  const free = (x, y) => Math.min(
    (Math.min(x - left, right - x) + Math.min(y - top, foot - y)) / 84, // the corners are cut off
    Math.max(Math.abs(x - site.letter[0]) / (letterSize * 0.21 + 27), Math.abs(y - site.letter[1]) / (letterSize * 0.36 + 25)),
    Math.hypot(x - goal[0], y - goal[1]) / 74,
    ...standing.map(([u, v, d]) => Math.hypot(x - u, y - v) / d), ...crosses.map(([u, v]) => Math.hypot(x - u, y - v) / 68),
  );
  for (let tries = 0; tries < 400 && crosses.length < 4; tries++) { const x = r.from(left + 26, right - 26); const y = r.from(top + 28, foot - 28); if (free(x, y) >= 1) crosses.push([x, y]); }
  let arm = 21; // half the size of an X
  while (crosses.length < 2) { // a crowded site: the freest spot there is
    let best = [0, 0]; let most = -1;
    for (let x = left + 26; x <= right - 26; x += 7) for (let y = top + 28; y <= foot - 28; y += 7) { const f = free(x, y); if (f > most) { most = f; best = [x, y]; } }
    crosses.push(best); if (most < 0.85) arm = 16;
  }
  for (const [x, y] of crosses) s.stroke(`M${n(x - arm)} ${n(y - arm)}L${n(x + arm)} ${n(y + arm)}M${n(x + arm)} ${n(y - arm)}L${n(x - arm)} ${n(y + arm)}`, INK, arm > 16 ? 12 : 10, { 'stroke-linecap': 'butt' });

  // Warning tape along the foot of the page.
  s.box(0, 1172, W, 28, INK);
  let tape = ''; for (let x = -40; x < W; x += 60) tape += `M${x} 1200L${x + 28} 1172H${x + 58}L${x + 30} 1200Z`;
  s.fill(tape, bright);

  const label = (text, x, y, size, tone, o = {}) => ({ x, y: y - size * 0.6, w: 200, text, size, tone, align: 'center', weight: 700, face: 'narrow', ...o });
  const centred = (text, x, y, size, tone) => label(text, x - 100, y, size, tone);
  const labels = [
    ...plan.sites.map((site, i) => centred(nameOf(i), site.letter[0], site.letter[1], i === other.to ? 176 : letterSize, i === other.to ? INK : page)),
    ...plan.names.map((t) => centred(t.text, t.x, t.y, t.size, t.onBlock ? CREAM : page)),
    ...['PLAN A', 'PLAN B'].map((text, i) => label(text, plan.notes[i].x, plan.notes[i].y + 20, 35, i ? YELLOW : CREAM, { w: plan.notes[i].w, align: plan.notes[i].align ?? 'left' })),
  ];
  const count = ['no', 'one', 'two', 'three', 'four'][plan.people.length];
  return {
    svg: s.svg(), w: W, h: H, labels,
    alt: `A tactics board: ${count} identical markers follow the usual route to site ${nameOf(usual.to)}, where everybody is waiting, while one yellow marker takes the empty way to site ${nameOf(other.to)}.`,
  };
}
