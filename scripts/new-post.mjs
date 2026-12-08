#!/usr/bin/env node
// Usage: npm run new -- <section> "Post title" [--ranking countdown|tiers] [--slug custom-url]
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const rIdx = args.indexOf('--ranking');
const rankingKind = rIdx >= 0 ? args.splice(rIdx, 2)[1] : undefined;
const sIdx = args.indexOf('--slug');
const slugArg = sIdx >= 0 ? args.splice(sIdx, 2)[1] : undefined;
const [section, ...titleParts] = args;
const title = titleParts.join(' ').trim();

const base = join(process.cwd(), 'src/content/posts');
// Sections come from src/site.config.ts (the source of truth), not from whichever folders exist.
const config = readFileSync(join(process.cwd(), 'src/site.config.ts'), 'utf8');
const block = config.slice(config.indexOf('export const SECTIONS'));
const sections = [...block.slice(0, block.indexOf('} as const')).matchAll(/^  ([\w-]+): \{/gm)].map((m) => m[1]);

if (!section || !title) {
  console.error(`Usage: npm run new -- <section> "Post title" [--ranking countdown|tiers] [--slug custom-url]\nSections: ${sections.join(', ')}`);
  process.exit(1);
}
if (!sections.includes(section)) {
  console.error(`Unknown section "${section}". Sections: ${sections.join(', ')} (add new ones in src/site.config.ts)`);
  process.exit(1);
}
if (rankingKind && !['countdown', 'tiers'].includes(rankingKind)) {
  console.error('--ranking must be "countdown" or "tiers"');
  process.exit(1);
}

const slug = slugArg ?? title.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
if (!/^[a-z0-9][a-z0-9-]*$/.test(slug) || slug === 'index') {
  console.error(`Can't make a URL from "${title}" (got "${slug || '(empty)'}"). Pass one explicitly: --slug my-post`);
  process.exit(1);
}
const dir = join(base, section);
const file = join(dir, `${slug}.mdx`);
// A .md and an .mdx with the same name would fight over one URL, so refuse either.
const clash = ['md', 'mdx'].map((ext) => join(dir, `${slug}.${ext}`)).find((f) => existsSync(f));
if (clash) {
  console.error(`Already exists: ${clash.replace(process.cwd() + '/', '')}. Pick another title or pass --slug.`);
  process.exit(1);
}

// Today's date in your local time zone (not UTC), as YYYY-MM-DD.
const d = new Date();
const today = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
const kind = rankingKind ?? (section === 'rankings' ? 'countdown' : undefined);
const ranking =
  kind === 'countdown'
    ? `ranking:
  format: countdown
  items:            # best first
    - title: Number one
      verdict: Why it wins.
    - title: Number two
      verdict: Why it's close.
`
    : kind === 'tiers'
      ? `ranking:
  format: tiers
  tiers:
    - tier: S
      label: The best
      items: [First thing, Second thing]
    - tier: A
      items: [Third thing]
`
      : '';

const body = `---
title: ${JSON.stringify(title)}
description: One or two sentences that sell the post.
date: ${today}
tags: []
draft: true
${ranking}---

Start writing here.
`;

mkdirSync(dir, { recursive: true });
writeFileSync(file, body);
console.log(`Created ${file.replace(process.cwd() + '/', '')} (draft: set draft: false to publish)`);
