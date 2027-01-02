// ============================================================================
// mangroves: thickets standing in the shallows of the east and south, with channels a canoe can go by. Where they stand: groves.js; the trees themselves: mangroveMesh.js
// ============================================================================
import { abs, max, sstep } from '../engine/math.js';
import { groves } from './groves.js';
import { easterly } from './hardwoods.js';
import { northerly } from './redwoods.js';
import { fbm2 } from './terrain.js';
import { isWet } from './water.js';

export const KINDS = 3; // meshes: 0 a tall one, 1 a broad one, 2 a bush
export const TALL = [9.5, 7.5, 3.6], CAGE = [1.05, 1.15, 0.6]; // metres at full size: height, and how far out the thick of its roots stands
export const shoreward = (card) => (card.ring >= 1 ? max(easterly(card), sstep(0.45, 0.6, card.wS) * (1 - northerly(card))) : 0);
// 0 in a channel, 1 among the trees
export const offChannel = (x, z) => sstep(0.02, 0.034, abs(fbm2(x * 0.016, z * 0.016, 2, 2539) - 0.5));

export const { groveAt: mangroveAt, wholeAt: mudAt, treesIn: mangrovesIn, amongBuilt: mangrovesAmongBuilt, nearestGrove: nearestMangrove } = groves({
  tag: 'mg', seed: 2511, side: shoreward, thick: [0.49, 0.54], low: [-1.6, -1.1], high: [0.95, 0.55], cell: 6, loose: 4.2, logs: 0, level: 0, open: offChannel, fit: (x, z) => !isWet(x, z, 1), // the bed of a lake may lie as low as the shallows, but none grow in fresh water
  kind: (a, s) => { const v = a < 0.42 ? 0 : a < 0.74 ? 1 : 2; return { v, young: v === 2, sc: 0.78 + 0.44 * s }; },
});
