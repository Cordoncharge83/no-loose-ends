/**
 * Share pictures: the 1200×630 images that show up when a link to the blog is pasted into WhatsApp, Discord, X…
 *
 * They're drawn during the build, in the blog's own fonts (Fraunces for titles, Instrument Sans for labels), so every
 * post gets one without any work. Text is turned into shapes with fontkit and the result is rasterised with sharp,
 * so nothing depends on the fonts installed on the machine doing the build (Cloudflare's, for instance).
 *
 * Used by src/pages/og/[...card].png.ts (posts without a cover picture, section pages, the rest of the site) and
 * src/pages/apple-touch-icon.png.ts.
 */
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import * as fontkit from 'fontkit';
import wawoff2 from 'wawoff2';
import sharp from 'sharp';

export const WIDTH = 1200;
export const HEIGHT = 630;

// Must match the paper and ink tokens in src/styles/global.css.
const PAPER = '#f3ede2';
const INK = '#17140f';
const ON_ACCENT = '#fffaf2';

// ---------- Fonts ----------

const resolve = createRequire(path.join(process.cwd(), 'package.json')).resolve;
const FILES = {
  display: ['fraunces-latin-full-normal', 'fraunces-latin-ext-full-normal'].map((f) => `@fontsource-variable/fraunces/files/${f}.woff2`),
  displayItalic: ['fraunces-latin-full-italic', 'fraunces-latin-ext-full-italic'].map((f) => `@fontsource-variable/fraunces/files/${f}.woff2`),
  ui: ['instrument-sans-latin-standard-normal', 'instrument-sans-latin-ext-standard-normal'].map((f) => `@fontsource-variable/instrument-sans/files/${f}.woff2`),
};

// wawoff2 hands back its result in memory that the next unpacking overwrites, so files are unpacked one at a time
// and each result is copied before the next one starts.
let queue = Promise.resolve();
function unpack(file) {
  const job = queue.then(async () => Buffer.from(await wawoff2.decompress(await readFile(resolve(file)))));
  queue = job.catch(() => {});
  return job;
}

const loaded = new Map();
/** The font files for a face (basic Latin first, then accented letters), unpacked from WOFF2. */
function fontsFor(face) {
  if (!loaded.has(face)) {
    loaded.set(face, Promise.all(FILES[face].map(async (file) => fontkit.create(await unpack(file)))));
  }
  return loaded.get(face);
}

const instances = new WeakMap();
/** The font at the given axis settings (weight, softness…), cached. */
function instance(font, axes) {
  const key = JSON.stringify(axes);
  let byKey = instances.get(font);
  if (!byKey) instances.set(font, (byKey = new Map()));
  if (!byKey.has(key)) {
    const usable = Object.fromEntries(Object.entries(axes).filter(([axis]) => axis in font.variationAxes));
    byKey.set(key, font.getVariation(usable));
  }
  return byKey.get(key);
}

/**
 * A piece of text set in a face: its glyph outlines as one SVG path, and its width.
 * Characters the basic file lacks (é, ł, ş…) come from the accented-letters file.
 */
async function shape(text, { face = 'display', size, axes = {}, tracking = 0 }) {
  const fonts = await fontsFor(face);
  const pick = (ch) => fonts.find((f) => f.hasGlyphForCodePoint(ch.codePointAt(0))) ?? fonts[0];
  const runs = [];
  for (const ch of text) {
    const font = pick(ch);
    if (runs.length && runs.at(-1).font === font) runs.at(-1).text += ch;
    else runs.push({ font, text: ch });
  }
  let x = 0;
  const parts = [];
  for (const run of runs) {
    const font = instance(run.font, axes);
    const scale = size / font.unitsPerEm;
    const laid = font.layout(run.text);
    laid.glyphs.forEach((glyph, i) => {
      const pos = laid.positions[i];
      const d = glyph.path.scale(scale, -scale).translate(x + pos.xOffset * scale, -pos.yOffset * scale).toSVG();
      if (d) parts.push(d);
      x += pos.xAdvance * scale + tracking * size;
    });
  }
  return { d: parts.join(''), width: Math.max(0, x - tracking * size) };
}

/** Text set on one line, as an SVG path with its left end of the baseline at (x, y). */
async function line(text, x, y, style, fill, anchor = 'start') {
  const { d, width } = await shape(text, style);
  const left = anchor === 'end' ? x - width : anchor === 'middle' ? x - width / 2 : x;
  return { svg: `<path transform="translate(${left.toFixed(1)} ${y.toFixed(1)})" fill="${fill}" d="${d}"/>`, width };
}

/**
 * Wraps text to a width, shrinking it until it fits in `maxLines` lines. If even the smallest size doesn't fit,
 * the last line ends in an ellipsis.
 */
async function wrap(text, { maxWidth, maxLines, maxHeight = Infinity, sizes, style }) {
  const words = text.trim().split(/\s+/);
  for (const [i, size] of sizes.entries()) {
    const s = { ...style, size };
    const space = (await shape(' ', s)).width;
    const widths = await Promise.all(words.map(async (w) => (await shape(w, s)).width));
    const lines = [];
    let current = [];
    let width = 0;
    words.forEach((word, j) => {
      const next = current.length ? width + space + widths[j] : widths[j];
      if (current.length && next > maxWidth) {
        lines.push(current.join(' '));
        current = [word];
        width = widths[j];
      } else {
        current.push(word);
        width = next;
      }
    });
    if (current.length) lines.push(current.join(' '));
    const fits = lines.length <= maxLines && lines.length * size * 1.02 <= maxHeight && widths.every((w) => w <= maxWidth);
    if (fits) return { lines, size };
    if (i === sizes.length - 1) {
      const kept = lines.slice(0, maxLines);
      let last = kept.at(-1);
      // Drop whole words until the ellipsis fits (a single huge word is cut letter by letter instead).
      while (last && (await shape(`${last}…`, s)).width > maxWidth) {
        last = last.includes(' ') ? last.slice(0, last.lastIndexOf(' ')) : last.slice(0, -1);
      }
      last = last.replace(/[\s,;:–—-]+$/, '');
      kept[kept.length - 1] = `${last}…`;
      return { lines: kept, size };
    }
  }
}

const TITLE = { face: 'display', axes: { wght: 800, opsz: 144, SOFT: 100, WONK: 1 }, tracking: -0.02 };
const LABEL = { face: 'ui', axes: { wght: 650 }, tracking: 0.12 };
const BODY = { face: 'ui', axes: { wght: 500 } };

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const svgDoc = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;

async function png(svg) {
  return sharp(Buffer.from(svg)).png({ compressionLevel: 9, palette: false }).toBuffer();
}

// ---------- Backgrounds for each section look ----------

function backdrop(look, color) {
  const fill = look === 'quiet' ? PAPER : color;
  let extra = '';
  if (look === 'grid') {
    // Graph paper, as on Tech covers.
    extra = `<defs><pattern id="g" width="30" height="30" patternUnits="userSpaceOnUse"><path d="M30 0H0V30" fill="none" stroke="${ON_ACCENT}" stroke-opacity="0.16" stroke-width="1.5"/></pattern></defs><rect width="${WIDTH}" height="${HEIGHT}" fill="url(#g)"/>`;
  } else if (look === 'hud') {
    // Hazard stripes along the top and an angled cut in the corner, as on VCT pages.
    extra = `<defs><pattern id="h" width="28" height="28" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="14" height="28" fill="${ON_ACCENT}"/></pattern></defs><rect width="${WIDTH}" height="18" fill="url(#h)"/><path d="M${WIDTH - 120} ${HEIGHT}L${WIDTH} ${HEIGHT - 120}V${HEIGHT}Z" fill="${INK}" fill-opacity="0.35"/>`;
  } else if (look === 'quiet') {
    extra = `<rect width="${WIDTH}" height="14" fill="${color}"/>`;
  }
  return `<rect width="${WIDTH}" height="${HEIGHT}" fill="${fill}"/>${extra}`;
}

/** The bottom line every card shares: a rule, the blog's name, its address. */
async function footer(fg, host) {
  const y = HEIGHT - 72;
  const name = await line('No Loose Ends', 80, y, { ...TITLE, size: 38 }, fg);
  const addr = await line(host, WIDTH - 80, y - 4, { ...BODY, size: 24 }, fg, 'end');
  return `<rect x="80" y="${y - 62}" width="${WIDTH - 160}" height="3" fill="${fg}"/>${name.svg}<g opacity="0.85">${addr.svg}</g>`;
}

// ---------- The cards ----------

/**
 * A post's card: section and kind on top, the title big, the blog's name at the bottom.
 * @param {{ title: string, label: string, look: string, color: string, host: string }} o
 */
export async function postCard({ title, label, look, color, host }) {
  const fg = look === 'quiet' ? INK : ON_ACCENT;
  const accent = look === 'quiet' ? color : fg;
  const titleStyle = look === 'quiet' ? { ...TITLE, face: 'displayItalic', axes: { wght: 600, opsz: 144, SOFT: 50 } } : TITLE;
  const kicker = await line(label.toUpperCase(), 80, 124, { ...LABEL, size: 26 }, accent);
  const { lines, size } = await wrap(title, { maxWidth: WIDTH - 160, maxLines: 3, maxHeight: 290, sizes: [104, 96, 88, 80, 72, 64, 58], style: titleStyle });
  const leading = size * 1.02;
  const bottom = HEIGHT - 72 - 62 - 48; // just above the footer rule
  const paths = await Promise.all(lines.map((l, i) => line(l, 80, bottom - (lines.length - 1 - i) * leading, { ...titleStyle, size }, fg)));
  return png(svgDoc(WIDTH, HEIGHT, `<title>${esc(title)}</title>${backdrop(look, color)}${kicker.svg}${paths.map((p) => p.svg).join('')}${await footer(fg, host)}`));
}

/**
 * A section's card: its kicker, its name huge, its blurb.
 * @param {{ title: string, kicker: string, blurb: string, look: string, color: string, host: string }} o
 */
export async function sectionCard({ title, kicker, blurb, look, color, host }) {
  const fg = look === 'quiet' ? INK : ON_ACCENT;
  const accent = look === 'quiet' ? color : fg;
  const k = await line(kicker.toUpperCase(), 80, 124, { ...LABEL, size: 26 }, accent);
  const name = await line(title, 80, 300, { ...TITLE, axes: { ...TITLE.axes, wght: 900 }, size: 170 }, look === 'quiet' ? color : fg);
  const { lines, size } = await wrap(blurb, { maxWidth: WIDTH - 260, maxLines: 2, sizes: [34, 30, 27], style: BODY });
  const text = await Promise.all(lines.map((l, i) => line(l, 80, 384 + i * size * 1.3, { ...BODY, size }, fg)));
  return png(svgDoc(WIDTH, HEIGHT, `${backdrop(look, color)}${k.svg}${name.svg}${text.map((t) => t.svg).join('')}${await footer(fg, host)}`));
}

/**
 * The blog's own card, for the front page and everything that isn't a post or a section: the masthead.
 * @param {{ tagline: string, sections: { title: string, color: string }[], host: string }} o
 */
export async function siteCard({ tagline, sections, host }) {
  const rule = (y, h) => `<rect x="80" y="${y}" width="${WIDTH - 160}" height="${h}" fill="${INK}"/>`;
  const name = await line('No Loose Ends', WIDTH / 2, 318, { ...TITLE, axes: { ...TITLE.axes, wght: 900 }, size: 150 }, INK, 'middle');
  const tag = await line(tagline, WIDTH / 2, 392, { face: 'displayItalic', axes: { wght: 400, opsz: 36 }, size: 36 }, INK, 'middle');
  // The sections, each with its coloured dot, centred as one row.
  const style = { ...LABEL, size: 22 };
  const labels = await Promise.all(sections.map((s) => shape(s.title.toUpperCase(), style)));
  const gap = 56;
  const dot = 26;
  const total = labels.reduce((sum, l) => sum + dot + l.width, 0) + gap * (sections.length - 1);
  let x = (WIDTH - total) / 2;
  let row = '';
  sections.forEach((s, i) => {
    row += `<circle cx="${(x + 8).toFixed(1)}" cy="${HEIGHT - 128}" r="8" fill="${s.color}"/><path transform="translate(${(x + dot).toFixed(1)} ${HEIGHT - 120})" fill="${INK}" d="${labels[i].d}"/>`;
    x += dot + labels[i].width + gap;
  });
  const addr = await line(host, WIDTH / 2, HEIGHT - 52, { ...BODY, size: 22 }, INK, 'middle');
  const body = `<rect width="${WIDTH}" height="${HEIGHT}" fill="${PAPER}"/>${rule(110, 3)}${rule(122, 1.5)}${name.svg}${tag.svg}${rule(448, 1.5)}${rule(456, 3)}${row}<g opacity="0.7">${addr.svg}</g>`;
  return png(svgDoc(WIDTH, HEIGHT, body));
}

/** The icon an iPhone shows for the blog on its home screen: the favicon's "L" and red dot (public/favicon.svg). */
export async function touchIcon() {
  const size = 180;
  const letter = await shape('L', { face: 'display', axes: { wght: 700, opsz: 72 }, size: 120 });
  const left = (size - letter.width) / 2 - 6;
  const body = `<rect width="${size}" height="${size}" fill="${INK}"/><path transform="translate(${left.toFixed(1)} 133)" fill="${PAPER}" d="${letter.d}"/><circle cx="138" cy="124" r="14" fill="#c02e17"/>`;
  return png(svgDoc(size, size, body));
}
