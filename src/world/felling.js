// ============================================================================
// trees that have been cut through: they fall the way they lean, or away from whoever felled them, lie a moment, and sink into the ground
// ============================================================================
// Only for show. The wood is in the bag and the trunk out of the way from the first moment; nothing is struck by it.
// An instance is the tree's twelve numbers as they are drawn: place, size, rotation (quaternion), material, seed, fruit, burn
import { PI, atan2, cos, hypot, max, min, qAxis, qMul, sin } from '../engine/math.js';

export const FALL_FAR = 130, MAX_FALLING = 8; // beyond this they are simply gone
const CREAK = 0.45, LIE = 1.5, SINK = 1.6, LEAN = 0.06, PULL = 15, PUSH = 0.07; // PUSH: a tree that leans less than this, to the metre, goes where whoever cut it wants
const TURNS = [0, 0.5, -0.5, 1, -1, 1.4, -1.4];

// which way it goes: the way it leans, if it does, even towards you; else away from (px, pz). Or near enough to that, where nothing is built
export function fallWay(nd, px, pz, blocked, lean = [0, 0]) {
  const d = hypot(nd.x - px, nd.z - pz) || 1, a = atan2((nd.z - pz) / d * PUSH + lean[1], (nd.x - px) / d * PUSH + lean[0]), way = (t) => [cos(a + t), sin(a + t)];
  for (const t of TURNS) { const [x, z] = way(t); if (![0.3, 0.6, 0.95].some((s) => blocked(nd.x + x * nd.h * s, nd.y + nd.h * 0.12, nd.z + z * nd.h * s))) return [x, z]; }
  return way(0);
}
// how far over it comes to rest, by the lie of the land: less than a quarter turn uphill, more downhill, and less by as much as it leant that way already
export function restAngle(nd, dx, dz, ground, lean = [0, 0]) {
  let up = -1e9;
  for (const s of [0.4, 0.7, 1]) { const d = nd.h * s; up = max(up, atan2(ground(nd.x + dx * d, nd.z + dz * d) - nd.y, d)); }
  return min(2, max(0.5, PI / 2 - up - 0.05 - atan2(lean[0] * dx + lean[1] * dz, 1))); // held off the ground a little by its branches
}
// the instance of a tree leaning by angle a towards (dx, dz), and sunk by k, 0 to 1. One as thick as r > 1 lies on its side, not half in the ground
export function leaning(inst, dx, dz, a, k, h, out, r = 0) {
  const q = qMul(qAxis(dz, 0, -dx, a), inst.slice(4, 8));
  out.set(inst); out[1] += max(0.22 * inst[3], r > 1 ? r * 0.7 : 0) * sin(a) - k * k * min(h * 0.42, 12); out.set(q, 4);
  return out;
}

// ground(x, z); blocked(x, y, z): something is built there; show(chunk, nd, inst); gone(chunk, nd); landed(nd, x, z); loaded(chunk)
export function createFelling({ ground, blocked, show, gone, landed = () => {}, loaded = () => true }) {
  const live = [], out = new Float32Array(12);
  const end = (i) => { const [b] = live.splice(i, 1); if (loaded(b.chunk)) gone(b.chunk, b.nd); };
  return {
    live,
    fell(chunk, nd, inst, px, pz, lean = [0, 0]) {
      if (live.length >= MAX_FALLING) end(0);
      const [dx, dz] = fallWay(nd, px, pz, blocked, lean);
      live.push({ chunk, nd, inst: Float32Array.from(inst), dx, dz, a: 0, w: 0, t: 0, down: 0, over: max(0, atan2(lean[0] * dx + lean[1] * dz, 1)), rest: restAngle(nd, dx, dz, ground, lean) });
    },
    update(dt) {
      for (let i = live.length - 1; i >= 0; i--) {
        const b = live[i], lie = b.nd.h > 30 ? LIE + 2.5 : LIE; b.t += dt;
        if (!loaded(b.chunk)) { live.splice(i, 1); continue; }
        if (b.down) {
          if ((b.down += dt) > lie + SINK) { end(i); continue; }
          if (b.w) { b.w -= PULL / b.nd.h * dt; b.a = min(b.rest, b.a - b.w * dt); if (b.w < 0 && b.a >= b.rest) b.w = 0; } // it bounces, once
        } else if (b.t < CREAK) { const u = b.t / CREAK; b.a = LEAN * u * u; b.w = 2 * LEAN / CREAK; }
        else for (let left = dt; left > 0 && !b.down; left -= 0.02) { // the taller, the slower
          const s = min(left, 0.02); b.w += PULL / b.nd.h * sin(min(b.a + b.over, PI / 2)) * s; b.a += b.w * s;
          if (b.a >= b.rest) { b.a = b.rest; b.down = 1e-6; landed(b.nd, b.nd.x + b.dx * b.nd.h * 0.6, b.nd.z + b.dz * b.nd.h * 0.6); b.w = min(0.5, b.w * 0.16); }
        }
        show(b.chunk, b.nd, leaning(b.inst, b.dx, b.dz, b.a, max(0, b.down - lie) / SINK, b.nd.h, out, b.nd.r));
      }
    },
  };
}
// how wide a circle about its foot it covers, for its shadow
export const reachOf = (nd) => hypot(nd.h, nd.h * 0.4) + 1;
