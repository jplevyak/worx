// ============================================================================
// what the ground is made of, the bark of trees, and sawn wood and dressed stone: textures drawn once by the graphics card (shaders/ground.js), each with shapes of its own
// ============================================================================
// Two layers to each: colour as a share of its mean, and height; then slope, gloss, and how open to the sky.
// size: metres a tile; deep: metres from the lowest to the highest; turn: whether patches of it may lie any way round (see laid() in wgsl.js); long: how much taller than wide a tile of bark or wood is
import { LV } from '../engine/quality.js';

export const GROUND = [
  { id: 'rock', size: 2.8, deep: 0.17, turn: 0 },
  { id: 'sand', size: 1.7, deep: 0.022, turn: 0 },
  { id: 'leaves', size: 2, deep: 0.05, turn: 1 },
  { id: 'needles', size: 1.3, deep: 0.03, turn: 1 },
  { id: 'cords', size: 2.4, deep: 0.085, turn: 0, long: 2 },
  { id: 'plates', size: 1.9, deep: 0.05, turn: 0, long: 1.5 },
  { id: 'soil', size: 1.6, deep: 0.035, turn: 1 },
  { id: 'gravel', size: 1.5, deep: 0.045, turn: 1 },
  { id: 'mud', size: 2.3, deep: 0.035, turn: 1 },
  { id: 'wood', size: 1.1, deep: 0.006, turn: 0, long: 2.5 },
  { id: 'dressed', size: 1.3, deep: 0.016, turn: 1 },
];
export const GROUND_PX = LV > 1 ? 512 : 1024, GROUND_MIPS = Math.log2(GROUND_PX) + 1, GROUND_FAR = LV > 1 ? 45 : 80; // beyond this only the mean colour is seen
export const SLOPE = 2; // the steepest that is kept
