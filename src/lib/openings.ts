/**
 * Which opening page every post gets in the magazine (/archive/), and what that page needs.
 *
 * In this order: what the post asks for (`opener:` at the top of the post), a drawing made by hand for it
 * (src/magazine/drawings.json), or the style that suits its section and its ranking.
 */
import type { ImageMetadata } from 'astro';
import { getImage } from 'astro:assets';
import { SECTIONS, SITE } from '../site.config';
import { isoDate } from './format';
import { rankingFormat, readingTime, sectionOf, slugOf, tierListsOf, wordCount, type Post } from './posts';
import { STYLES, decide } from '../magazine/styles.js';
import { headingsOf, receiptRows } from '../magazine/openers.js';
import { draw } from '../magazine/art/index.js';
import handmadeList from '../magazine/drawings.json';

export type OpenerStyle = keyof typeof STYLES;

interface Handmade {
  style?: string;
  file?: string;
  w?: number;
  h?: number;
  alt?: string;
  total?: string;
  quote?: string;
  pulls?: { text: string; before: string }[];
}
const handmade = handmadeList as unknown as Record<string, Handmade | undefined>;
const files = import.meta.glob<{ default: ImageMetadata }>('../magazine/art/*.webp', { eager: true });

export interface Picture {
  src: string;
  srcset?: string;
  w: number;
  h: number;
  alt: string;
}
interface Label {
  x: number;
  y: number;
  w: number;
  text: string;
  size: number;
}
/** What openingHtml() in src/magazine/openers.js takes, except the words that every post has. */
export interface Opening {
  style: OpenerStyle;
  art?: Picture & { night?: string; small?: { src: string; labels: Label[] }; labels?: Label[] };
  picture?: Picture;
  count?: number;
  tiers?: { name: string; count: number }[];
  total?: string;
}

const list = Object.keys(STYLES).join(', ');
const warned = new Set<string>();
/** Says it once per post, in the terminal. The post still gets an opening page. */
function complain(post: Post, message: string) {
  const text = `Opening page of "${post.id}": ${message}`;
  if (!warned.has(text)) console.warn(`\n⚠ ${text}\n`);
  warned.add(text);
}

const WANTED = { countdown: 'a countdown ranking', tiers: 'a tier list', picture: 'a picture (`image` with `imageAlt`, or the post’s `cover`)' };

/** The style, and where its picture comes from. */
export function choose(post: Post) {
  const asked = post.data.opener;
  const own = handmade[post.id];
  const picture = asked?.image
    ? { image: asked.image, alt: asked.imageAlt ?? '' }
    : post.data.cover && { image: post.data.cover, alt: post.data.coverAlt ?? '' };
  const { style, byHand, missing } = decide({
    look: SECTIONS[sectionOf(post)].look,
    ranking: rankingFormat(post),
    tiers: tierListsOf(post).length > 0,
    picture: Boolean(picture),
    asked: asked?.style,
    own,
  });
  if (missing) complain(post, `"${asked!.style}" needs ${WANTED[missing as keyof typeof WANTED]}, so it gets the automatic one. The styles are: ${list}.`);
  return { style: style as OpenerStyle, byHand: byHand ? own : undefined, own, picture, variant: asked?.variant };
}

/** The drawing the blog makes for a post, or nothing when its opening page has none (or one made by hand). */
export function drawingOf(post: Post) {
  const { style, byHand, variant } = choose(post);
  if (byHand || !('drawn' in STYLES[style])) return undefined;
  const section = sectionOf(post);
  return draw(style, {
    id: post.id,
    variant,
    color: SECTIONS[section].color,
    title: post.data.title,
    headings: headingsOf(post.body ?? ''),
    words: wordCount(post),
    minutes: readingTime(post),
    date: isoDate(post.data.date),
    site: SITE.name,
  });
}

/** Where a post's drawing is served. The files are made by src/pages/magazine/[...drawing].svg.ts. */
export const drawingUrl = (post: Post, kind: '' | '.night' | '.small' = '') => `/magazine/${sectionOf(post)}/${slugOf(post)}${kind}.svg`;

/** A picture in several sizes, so that a phone doesn't fetch the one for a big screen. An SVG is sharp at every size as it is. */
export async function sized(image: ImageMetadata, alt: string): Promise<Picture> {
  if (image.format === 'svg') return { src: image.src, w: image.width, h: image.height, alt };
  const widths = [640, 960, 1280, 1920].filter((w) => w < image.width);
  const made = await getImage({ src: image, format: 'webp', widths: [...widths, Math.min(image.width, 2400)] });
  return { src: made.src, srcset: made.srcSet.attribute, w: image.width, h: image.height, alt };
}

export async function openingOf(post: Post): Promise<Opening> {
  const { style, byHand, own, picture } = choose(post);
  const opening: Opening = { style };
  if (byHand) {
    const image = files[`../magazine/art/${byHand.file}`]?.default;
    if (!image) throw new Error(`src/magazine/drawings.json: there is no picture "${byHand.file}" in src/magazine/art/ (for "${post.id}").`);
    opening.art = { ...(await sized(image, byHand.alt ?? '')), w: byHand.w ?? image.width, h: byHand.h ?? image.height };
  } else if ('drawn' in STYLES[style]) {
    const d = drawingOf(post)!;
    opening.art = { src: drawingUrl(post), w: d.w, h: d.h, alt: d.alt, labels: d.labels as Label[] };
    if (d.night) opening.art.night = drawingUrl(post, '.night');
    if (d.small) opening.art.small = { src: drawingUrl(post, '.small'), labels: d.small.labels as Label[] };
  }
  if (style === 'poster') opening.picture = await sized(picture!.image, picture!.alt);
  const r = post.data.ranking;
  if (style === 'numbers' && r?.format === 'countdown') opening.count = r.items.length;
  if (style === 'receipt') {
    opening.tiers = receiptRows(...tierListsOf(post).map((list) => list.tiers));
    opening.total = own?.total;
  }
  return opening;
}

/** A line from the post for the magazine's quote pages, and lines to set large between its paragraphs. */
export function quotesOf(post: Post) {
  const own = handmade[post.id];
  return { quote: post.data.pullquote ?? own?.quote, pulls: own?.pulls ?? [] };
}
