/**
 * Turns the section colours in site.config.ts into CSS, and checks they're readable.
 */
import { SECTIONS, SECTION_SLUGS, type SectionSlug } from '../site.config';

// Must match the paper tokens in src/styles/global.css.
const LIGHT = { paper: ['#f3ede2', '#ebe3d4'], onAccent: '#fffaf2' };
const DARK = { paper: ['#15130f', '#1e1b16', '#2a261f'], onAccent: '#15130f' };
const MIN = 4.5; // WCAG AA for normal-size text

function luminance(hex: string): number {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h;
  const ch = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255);
  const [r, g, b] = ch.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** Problems with a section's colours, in plain English. Empty when everything is readable. */
export function colourProblems(slug: SectionSlug): string[] {
  const { title, color } = SECTIONS[slug];
  const problems: string[] = [];
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
  for (const mode of ['light', 'dark'] as const) {
    if (!hex.test(color[mode])) {
      problems.push(`${title}: color.${mode} "${color[mode]}" isn't a hex colour like #1a2b3c.`);
    }
  }
  const valid = (mode: 'light' | 'dark') => hex.test(color[mode]);

  const worstOnPaper = (c: string, papers: string[]) => Math.min(...papers.map((p) => contrast(c, p)));
  const checks = [
    { mode: 'light', papers: LIGHT.paper, onAccent: LIGHT.onAccent, fix: 'darker' },
    { mode: 'dark', papers: DARK.paper, onAccent: DARK.onAccent, fix: 'brighter' },
  ].map((c) => {
    const ok = valid(c.mode as 'light' | 'dark');
    const value = color[c.mode as 'light' | 'dark'];
    return { ...c, on: ok ? worstOnPaper(value, c.papers) : 0, under: ok ? contrast(value, c.onAccent) : 0 };
  });
  for (const c of checks.filter((c) => valid(c.mode as 'light' | 'dark'))) {
    const worst = Math.min(c.on, c.under);
    if (worst < MIN) {
      problems.push(
        `${title}: color.${c.mode} "${color[c.mode as 'light' | 'dark']}" is hard to read ` +
          `(${worst.toFixed(2)}:1, needs ${MIN}:1). Try a ${c.fix} shade.`,
      );
    }
  }
  return problems;
}

let checked = false;
/** Warn in dev, fail the production build, so an unreadable colour never ships. */
export function checkSectionColours() {
  if (checked) return;
  checked = true;
  const problems = SECTION_SLUGS.flatMap(colourProblems);
  if (!problems.length) return;
  const message = `Section colours in src/site.config.ts:\n  - ${problems.join('\n  - ')}`;
  if (import.meta.env.PROD) throw new Error(message);
  console.warn(`\n⚠ ${message}\n`);
}

/** CSS custom properties for every section, in both themes. */
export function sectionCss(): string {
  const vars = (mode: 'light' | 'dark') =>
    SECTION_SLUGS.map((s) => `--${s}: ${SECTIONS[s].color[mode]};`).join(' ') +
    ` --on-accent: ${mode === 'light' ? LIGHT.onAccent : DARK.onAccent};`;
  const perSection = SECTION_SLUGS.map(
    (s) =>
      // :root[...] as well, so it outranks the default accent in global.css (which loads after this)
      `:root[data-section='${s}'], [data-section='${s}'] { --accent: var(--${s}); --accent-ink: var(--on-accent); ` +
      `--accent-wash: color-mix(in oklab, var(--${s}) 20%, var(--paper)); ` +
      // the night colour, for things that are always dark (like the HUD cover) in either theme
      `--accent-dark: ${SECTIONS[s].color.dark}; }`,
  ).join('\n');
  return [
    `:root { ${vars('light')} }`,
    `@media (prefers-color-scheme: dark) { :root:not([data-theme='light']) { ${vars('dark')} } }`,
    `:root[data-theme='dark'] { ${vars('dark')} }`,
    perSection,
  ].join('\n');
}
