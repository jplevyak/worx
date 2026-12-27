// ============================================================================
// arrows and crossbow bolts in flight: a wooden shaft with feathers, and the head of whatever they were made with
// ============================================================================
// Other shots are balls of light or stone (meshSpellOrb). An arrow is drawn in two parts, as the shaft and the head are of different materials. The
// middle of it is at 0, 0, 0, and it points along +z
import { Mesh, PI, atan2, cos, hypot, min, qAxis, qMul, sin } from '../engine/math.js';
import { partCode } from '../world/carpentry.js';
import { turned } from '../world/shapes.js';

const LONG = { arrow: 0.43, bolt: 0.24 }; // half the length of the shaft
const POLE = partCode(1, 2), CORD = partCode(4, 2), VANE = partCode(7, 0), COCK = partCode(7, 1); // the wood runs along z; two pale feathers and a red one
// what each kind of head is made of: material, and aux within it
export const HEADS = { flint: [16, 0.95], copper: [18, 0.5], steel: [18, 0.3], glow: [17, 1], ember: [20, 1] };
const HEAD_OF = { flint_arrow: 'flint', copper_arrow: 'copper', vitriol_arrow: 'copper', copper_bolt: 'copper', steel_bolt: 'steel', uranium_bolt: 'steel' };
export const headOf = (ammo) => HEAD_OF[ammo.id] || (ammo.mat === 20 ? 'ember' : 'glow');

export function meshShaft(kind) {
  const m = new Mesh(), L = LONG[kind], r = kind === 'bolt' ? 0.014 : 0.0105, long = kind === 'bolt' ? 0.12 : 0.17, high = kind === 'bolt' ? 0.036 : 0.046;
  turned(m, [0, 0, -L], [[0, 0], [r * 1.25, 0], [r * 1.25, 0.025], [r, 0.035], [r, 2 * L], [0, 2 * L]], POLE, { sides: 7, dir: [0, 0, 1] });
  turned(m, [0, 0, L - 0.05], [[r * 1.3, 0], [r * 1.45, 0.02], [r * 1.2, 0.05]], CORD, { sides: 7, dir: [0, 0, 1] });
  for (let k = 0; k < 3; k++) { // each feather a thin blade, seen from both sides
    const a = PI / 2 + k * PI * 2 / 3, c = cos(a), s = sin(a), aux = k ? VANE : COCK, z = -L + 0.03;
    const P = [[r * 0.8, z], [high * 0.95, z - 0.012], [high, z + long * 0.3], [high * 0.45, z + long * 0.8], [r * 0.8, z + long]];
    for (const d of [1, -1]) { const v = P.map(([q, w]) => m.v(c * q - s * 0.0012 * d, s * q + c * 0.0012 * d, w, aux)); for (let i = 1; i < 4; i++) if (d > 0) m.tri(v[0], v[i], v[i + 1]); else m.tri(v[0], v[i + 1], v[i]); }
  }
  return m;
}
// a leaf-shaped point, flat and with a ridge along each face. The bolt's is short and square
export function meshHead(kind, head) {
  const m = new Mesh(), aux = HEADS[head][1], L = LONG[kind], [w, t, back, tip] = kind === 'bolt' ? [0.022, 0.02, -0.01, 0.075] : [0.034, 0.012, -0.02, 0.1];
  const ring = [[w, 0], [0, t], [-w, 0], [0, -t]];
  for (let k = 0; k < 4; k++) {
    const [x0, y0] = ring[k], [x1, y1] = ring[(k + 1) % 4], z = L + 0.018, v = (x, y, q) => m.v(x, y, q, aux);
    m.tri(v(x0, y0, z), v(x1, y1, z), v(0, 0, L + tip)); m.tri(v(x1, y1, z), v(x0, y0, z), v(0, 0, L + back));
  }
  return m;
}
export const LOOKS = ['arrow', 'bolt'];
// which way it is turned: its point along its path, slowly spinning as the feathers make it
export function alongPath(vx, vy, vz, spin = 0) {
  return qMul(qMul(qAxis(0, 1, 0, atan2(vx, vz)), qAxis(1, 0, 0, -atan2(vy, hypot(vx, vz)))), qAxis(0, 0, 1, spin));
}
// far off it is drawn a little larger, or nobody would see where it went
export const sizeAt = (d) => 1 + min(1.6, d / 28);

// everything to draw this frame, packed by mesh: draws holds [mesh, first, how many]. shots: those with a look, { x, y, z, vx, vy, vz, life, look, head }
export function createArrows(most) {
  const data = new Float32Array(most * 24), draws = [];
  const kinds = LOOKS.flatMap((look) => [[look, null], ...Object.keys(HEADS).map((h) => [look, h])]);
  let n = 0;
  function pack(shots, x, y, z) {
    draws.length = n = 0;
    kinds.forEach(([look, head], k) => {
      const first = n;
      for (const b of shots) {
        if (b.look !== look || (head && b.head !== head) || n >= most * 2) continue;
        data.set([b.x, b.y, b.z, sizeAt(hypot(b.x - x, b.y - y, b.z - z)), ...alongPath(b.vx, b.vy, b.vz, b.life * 14), head ? HEADS[head][0] : 15, 0.5, 1, 0], n++ * 12);
      }
      if (n > first) draws.push([k, first, n - first]);
    });
    return n;
  }
  return { data, draws, pack, get count() { return n; }, meshes: () => kinds.map(([look, head]) => (head ? meshHead(look, head) : meshShaft(look)).build()) };
}
