/**
 * The drawings for opening pages, by style (see ../styles.js). Each is made from the post itself: its address decides
 * how it looks, its section gives the colours, and a blueprint is labelled with the post's own headings.
 */
import { seedOf } from './kit.js';
import { tactics } from './tactics.js';
import { still } from './still.js';
import { blueprint } from './blueprint.js';

/**
 * Every drawing has a number. This is the one a post gets by itself: it comes from the post's address, so every post
 * has its own and keeps it for as long as its address stays the same.
 */
export const numberOf = (id) => 1 + (seedOf(id) % 99999);

/**
 * @param {string} style 'tactics', 'still' or 'blueprint'
 * @param {object} o
 * @param {string} o.id the post's address ("tech/my-post"), so that every post gets its own drawing
 * @param {number} [o.variant] the drawing with this number instead (it stays the same when the address changes)
 * @param {{light: string, dark: string}} o.color the section's colours
 * @param {string} o.title
 * @param {string[]} [o.headings]
 * @param {number} [o.words]
 * @param {number} [o.minutes]
 * @param {string} [o.date] 2026-12-20
 * @param {string} [o.site] the blog's name
 * @returns {{svg: string, night?: string, small?: {svg: string, labels: object[]}, w: number, h: number, alt: string, labels: object[]}}
 */
export function draw(style, o) {
  const seed = seedOf('opener', o.variant ?? numberOf(o.id));
  if (style === 'tactics') return tactics({ seed, color: o.color });
  if (style === 'still') return { ...still({ seed, color: o.color }), night: still({ seed, color: o.color, night: true }).svg, labels: [] };
  const plan = { seed, color: o.color, title: o.title, headings: o.headings ?? [], words: o.words ?? 0, minutes: o.minutes ?? 1, date: o.date ?? '', site: o.site ?? '' };
  const small = blueprint({ ...plan, small: true });
  return { ...blueprint(plan), small: { svg: small.svg, labels: small.labels } };
}
