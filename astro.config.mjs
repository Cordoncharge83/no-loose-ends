// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { satteri } from '@astrojs/markdown-satteri';
import { spoilersPlugin } from './src/lib/spoilers.mjs';
import { figuresPlugin } from './src/lib/figures.mjs';

// Change this to your real domain once you deploy (used for RSS, sitemap, canonical URLs).
const SITE_URL = 'https://no-loose-ends.moudka.com';

export default defineConfig({
  site: SITE_URL,
  trailingSlash: 'ignore',
  integrations: [mdx(), sitemap({ filter: (page) => !page.endsWith('/search/') })],
  markdown: {
    // Pictures: sizes, wrapping and side-by-side rows (src/lib/figures.mjs); ||spoilers||: hidden until clicked
    // (src/lib/spoilers.mjs).
    processor: satteri({ hastPlugins: [figuresPlugin, spoilersPlugin] }),
    shikiConfig: {
      themes: { light: 'github-light-high-contrast', dark: 'github-dark-dimmed' },
      defaultColor: false,
      wrap: false,
    },
  },
});
