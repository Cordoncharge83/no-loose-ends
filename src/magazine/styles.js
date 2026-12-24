/**
 * Opening pages: the page an article starts with in the magazine (/archive/). This file lists them and decides which
 * one a post gets. openers.js sets them.
 *
 * A post gets one by itself, chosen from its section and its ranking. To pick another, write this at the top of the
 * post (the studio has a picker for it):
 *
 *   opener: blueprint
 *
 * or, with a different drawing or a picture of your own:
 *
 *   opener: { style: still, variant: 3 }
 *   opener: { style: poster, image: ./images/my-post/opener.jpg, imageAlt: What is in it }
 */

/**
 * Every style, in the order the studio shows them. `needs`: only for posts that have it. `drawn`: made in ./art/.
 * The studio reads this list as text, without running it, so keep it plain.
 */
export const STYLES = {
  numbers: { name: 'Countdown', says: 'The places as huge numerals, counting down to the 1.', needs: 'countdown' },
  receipt: { name: 'Receipt', says: 'Your tiers rung up at the till.', needs: 'tiers' },
  tactics: { name: 'Tactics board', says: 'A map with everybody’s route, and one player with another idea.', drawn: true },
  blueprint: { name: 'Blueprint', says: 'The article taken apart: your headings are the labelled parts.', drawn: true },
  still: { name: 'Still life', says: 'A quiet page with a small drawing and your description.', drawn: true },
  letters: { name: 'Big title', says: 'Only the title, as large as the page allows.' },
  poster: { name: 'Your picture', says: 'A picture of your own with the title over it.', needs: 'picture' },
};

/** The style that suits a post. `look`: its section's look. `ranking`: 'countdown', 'tiers' or nothing. */
export function automaticStyle({ look, ranking }) {
  if (ranking === 'countdown') return 'numbers';
  if (ranking === 'tiers') return 'receipt';
  return { hud: 'tactics', grid: 'blueprint', quiet: 'still' }[look] ?? 'letters';
}

/** What a post would need for this style and hasn't got: 'countdown', 'tiers' or 'picture'. Nothing if it can have it. */
export function lacks(style, { ranking, tiers, picture }) {
  const needs = STYLES[style]?.needs;
  const has = { countdown: ranking === 'countdown', tiers: tiers || ranking === 'tiers', picture };
  return !needs || has[needs] ? undefined : needs;
}

/**
 * Which opening page a post gets. In this order: what the post asks for, a drawing made by hand for it
 * (drawings.json), or the style that suits it.
 *
 * @param {object} o
 * @param {string} o.look the look of the post's section
 * @param {string} [o.ranking] 'countdown', 'tiers' or nothing
 * @param {boolean} [o.tiers] whether it has a tier list, also next to a countdown
 * @param {boolean} [o.picture] whether there is a picture for the style `poster`
 * @param {string} [o.asked] the style the post asks for
 * @param {{style?: string, file?: string}} [o.own] what drawings.json says about the post
 * @returns {{style: string, byHand: boolean, missing?: string}} `missing`: the post asks for a style it can't have yet
 */
export function decide({ look, ranking, tiers, picture, asked, own }) {
  const missing = asked && lacks(asked, { ranking, tiers, picture });
  if (asked && !missing) return { style: asked, byHand: false };
  // A drawing made by hand belongs to the post until it asks for something else.
  return { style: own?.style ?? automaticStyle({ look, ranking }), byHand: Boolean(own?.file), missing };
}
