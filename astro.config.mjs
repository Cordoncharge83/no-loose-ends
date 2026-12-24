// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { satteri } from '@astrojs/markdown-satteri';
import { spoilersPlugin } from './src/lib/spoilers.mjs';
import { figuresPlugin } from './src/lib/figures.mjs';
import { tierListsPlugin } from './src/lib/tierlists.mjs';

// Change this to your real domain once you deploy (used for RSS, sitemap, canonical URLs).
const SITE_URL = 'https://no-loose-ends.moudka.com';

export default defineConfig({
  site: SITE_URL,
  trailingSlash: 'ignore',
  integrations: [mdx(), sitemap({ filter: (page) => !page.endsWith('/search/') })],
  // Pictures in posts come in these widths (and their own); src/lib/figures.mjs says how wide each one is shown.
  image: { breakpoints: [640, 960, 1280, 1920] },
  markdown: {
    // Pictures: sizes, wrapping and side-by-side rows (src/lib/figures.mjs); ||spoilers||: hidden until clicked
    // (src/lib/spoilers.mjs); [[tier list 1]]: the place of a tier list (src/lib/tierlists.mjs).
    processor: satteri({ hastPlugins: [figuresPlugin, spoilersPlugin, tierListsPlugin] }),
    shikiConfig: {
      themes: { light: 'github-light-high-contrast', dark: 'github-dark-dimmed' },
      defaultColor: false,
      wrap: false,
    },
  },
});
