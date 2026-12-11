// @ts-check
import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import { satteri } from '@astrojs/markdown-satteri';
import { spoilersPlugin } from './src/lib/spoilers.mjs';

// Change this to your real domain once you deploy (used for RSS, sitemap, canonical URLs).
const SITE_URL = 'https://example.com';

export default defineConfig({
  site: SITE_URL,
  trailingSlash: 'ignore',
  integrations: [mdx(), sitemap({ filter: (page) => !page.endsWith('/search/') })],
  markdown: {
    // ||spoilers||: hidden until clicked (see src/lib/spoilers.mjs).
    processor: satteri({ hastPlugins: [spoilersPlugin] }),
    shikiConfig: {
      themes: { light: 'github-light-high-contrast', dark: 'github-dark-dimmed' },
      defaultColor: false,
      wrap: false,
    },
  },
});
