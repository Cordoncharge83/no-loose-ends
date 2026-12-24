/**
 * /magazine/no-2.webp: the picture on an issue's cover. One thread, with a loop for every article in the colour of
 * its section (src/magazine/art/knot.js).
 */
import type { APIRoute, GetStaticPaths } from 'astro';
import sharp from 'sharp';
import { SECTIONS } from '../../site.config';
import { getIssues, type Issue } from '../../lib/issues';
import { sectionOf } from '../../lib/posts';
import { knot } from '../../magazine/art/knot.js';

export const getStaticPaths = (async () => {
  return (await getIssues()).map((issue) => ({ params: { no: String(issue.no) }, props: { issue } }));
}) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props }) => {
  const { issue } = props as { issue: Issue };
  const svg = knot(issue.posts.map((p) => SECTIONS[sectionOf(p)].color.dark));
  const image = await sharp(Buffer.from(svg), { density: 86.4 }).resize(1200, 1200).webp({ quality: 84 }).toBuffer();
  return new Response(new Uint8Array(image), { headers: { 'Content-Type': 'image/webp' } });
};
