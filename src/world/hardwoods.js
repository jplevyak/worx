// ============================================================================
// hardwoods: the old wood of the east, oak and beech under one roof of leaves. Where they stand: groves.js; the trees themselves: hardwoodMesh.js
// ============================================================================
import { sstep } from '../engine/math.js';
import { LOG_PARTS, groves } from './groves.js';
import { northerly } from './redwoods.js';

export const LOG = 3, KINDS = LOG + LOG_PARTS; // meshes: 0 a broad oak, 1 a tall beech, 2 an ancient oak gone hollow, from 3 on the lengths of a trunk that lies, its root first
export const TALL = [32, 38, 26], GIRTH = [1.2, 1.0, 2.35]; // metres at full size: height, and radius a little above the roots
export const LOG_L = 15, LOG_R = [1.15, 0.7];
// how far east a place is, short of the giants of the north: the shader has the same (duffOf in wgsl.js)
export const easterly = (card) => (card.ring >= 1 ? sstep(0.45, 0.6, card.wE) * (1 - northerly(card)) : 0);

export const { groveAt: oldWoodAt, treesIn: hardwoodsIn, logsIn: oldLogsIn, amongBuilt: oldAmongBuilt, nearestGrove: nearestOldWood } = groves({
  tag: 'hw', seed: 2411, side: easterly, thick: [0.55, 0.62], low: [3.6, 5], high: [20.5, 17.5], cell: 12, loose: 7, logs: 3,
  kind: (a, s) => { const young = a < 0.26, v = a < 0.13 ? 0 : a < 0.26 ? 1 : a < 0.62 ? 0 : a < 0.95 ? 1 : 2; return { v, young, sc: young ? 0.26 + 0.24 * s : v === 2 ? 1 + 0.12 * s : 0.84 + 0.36 * s }; },
});
