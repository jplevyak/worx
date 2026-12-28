// ============================================================================
// redwoods: the giants of the north. Where they stand: groves.js; the trees themselves: redwoodMesh.js
// ============================================================================
import { sstep } from '../engine/math.js';
import { LOG_PARTS, groves } from './groves.js';

export { HOLLOW } from './groves.js';
export const LOG = 3, KINDS = LOG + LOG_PARTS; // meshes: 0 a tree in its prime, 1 an old one with a broken top, 2 one hollowed by fire, from 3 on the lengths of a trunk that lies, its root first
export const TALL = [50, 54, 47], GIRTH = [1.65, 2.05, 2.5]; // metres at full size: height, and radius a little above the roots
export const LOG_L = 24, LOG_R = [1.35, 0.5]; // a fallen one: length, and radius at its root and at its top
// how far north a place is: the shader has the same (duffOf in wgsl.js)
export const northerly = (card) => (card.ring >= 1 ? sstep(0.3, 0.45, card.wN) : 0);

export const { groveAt, treesIn: redwoodsIn, logsIn, amongBuilt, nearestGrove } = groves({
  tag: 'rw', seed: 2311, side: northerly, thick: [0.555, 0.63], low: [3.6, 5.4], high: [23.5, 20], cell: 11, loose: 7, logs: 4,
  kind: (a, s) => { const v = a < 0.62 ? 0 : a < 0.95 ? 1 : 2, young = a < 0.3; return { v, young, sc: young ? 0.24 + 0.24 * s : v === 2 ? 1 + 0.12 * s : 0.8 + 0.42 * s }; },
});
