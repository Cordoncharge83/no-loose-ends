/** The icon an iPhone or iPad shows when someone adds the blog to their home screen. */
import type { APIRoute } from 'astro';
import { touchIcon } from '../lib/share-card.mjs';

export const GET: APIRoute = async () =>
  new Response(new Uint8Array(await touchIcon()), { headers: { 'Content-Type': 'image/png' } });
