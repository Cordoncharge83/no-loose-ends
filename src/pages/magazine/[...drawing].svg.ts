/**
 * The drawings on the magazine's opening pages (src/magazine/art/), one file each:
 *   /magazine/tech/my-post.svg          the drawing
 *   /magazine/tech/my-post.night.svg    for the dark theme (still lifes)
 *   /magazine/tech/my-post.small.svg    for small pages (blueprints)
 */
import type { APIRoute, GetStaticPaths } from 'astro';
import { getPosts, sectionOf, slugOf, type Post } from '../../lib/posts';
import { choose, drawingOf } from '../../lib/openings';

type Kind = '' | '.night' | '.small'; // with a dot, because no post's address has one

export const getStaticPaths = (async () => {
  const paths: { params: { drawing: string }; props: { post: Post; kind: Kind } }[] = [];
  for (const post of await getPosts()) {
    if (choose(post).byHand) continue;
    const drawing = drawingOf(post);
    if (!drawing) continue;
    const kinds: Kind[] = ['', ...(drawing.night ? (['.night'] as const) : []), ...(drawing.small ? (['.small'] as const) : [])];
    paths.push(...kinds.map((kind) => ({ params: { drawing: `${sectionOf(post)}/${slugOf(post)}${kind}` }, props: { post, kind } })));
  }
  return paths;
}) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) => {
  const { post, kind } = props as { post: Post; kind: Kind };
  const drawing = drawingOf(post)!;
  const svg = kind === '.night' ? drawing.night! : kind === '.small' ? drawing.small!.svg : drawing.svg;
  return new Response(svg, { headers: { 'Content-Type': 'image/svg+xml; charset=utf-8' } });
};
