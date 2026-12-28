// ============================================================================
// the one that lies in the black water of a swamp with only its eyes showing. It is after what wades: on dry land, or in a boat, you are safe from it
// ============================================================================
// Pure logic: it is told where the water is and where you are. What it does shows, and is heard, before it strikes: the eyes come nearer, the frogs fall silent, it rises and gapes
import { atan2, clamp, cos, hypot, max, min, sin } from '../engine/math.js';

// sees: m at which it takes notice of one who wades, or who stands still in the water; near: m from which it rises to strike; creep: m/s as it comes; gape, lunge: seconds of warning, and of the strike; far: m it can throw itself;
// bite: m from its middle ahead to its jaws; hold: m it goes from its place; spent: seconds it lies there after a strike, and can be got at; under: seconds it stays down; wait: seconds before it is hungry again; least: m of water it needs to be hidden
export const LURK = { sees: 16, still: 7, near: 4.6, creep: 1.9, gape: 0.8, lunge: 0.36, far: 5.6, bite: 1.1, reach: 1.35, hold: 34, spent: 1.5, under: 3.2, swim: 4.2, wait: 5, least: 0.45, tires: 14 };
const EYES = 0.4, SHOWN = 0.05; // for scale 1: how high its eyes are above its feet; how far out of the water they are left

// how high its feet are: on the bed, or lying in the water. m.up: 0 only the eyes showing, 1 its whole back out; m.down: 0..1 gone under. bed, level: of the ground and the water there (level: null on dry land)
export function restsAt(m, bed, level) {
  if (level === null) return bed;
  return max(bed, level - (EYES - 0.13 * (m.up || 0) + 0.45 * (m.down || 0)) * m.scale + SHOWN);
}
// whether nothing of it is to be seen
export const isUnder = (m, bed, level) => level !== null && (m.down || 0) > 0.6 && level - restsAt(m, bed, level) > (EYES + 0.04) * m.scale;

// e: { d, x, z: you, and how far off; vx, vz: how you go; wades: you are in its water, on foot; bold: whether you may be hunted; deep(x, z): m of water there; go(dx, dz): a step of that many m; rnd; loud: how far your steps carry }
// Returns 'comes', 'gapes', 'strikes', 'hit' or 'sinks' as each begins; m.lurk { state, t } is what it is at, m.quiet whether it lies still
export function stepLurker(m, dt, e) {
  const a = (m.lurk ||= { state: 'lie', t: 0 }), to = (state, t) => { a.state = state; a.t = t; }; m.post ||= [m.x, m.z];
  const hurt = a.hp !== undefined && m.hp < a.hp - 0.5; a.hp = m.hp; a.t -= dt; m.aggro = !(a.state === 'lie' || a.state === 'under'); m.quiet = a.state === 'lie' || a.state === 'under';
  const want = a.state === 'gape' || a.state === 'lunge' ? 1 : a.state === 'spent' ? 0.7 : 0, low = a.state === 'under' ? 1 : 0; m.up = (m.up || 0) + (want - (m.up || 0)) * min(1, dt * (want ? 6 : 2.5)); m.down = clamp((m.down || 0) + (low ? 1 : -1) * dt * 1.8, 0, 1);
  const face = (x, z, rate) => { const w = atan2(x - m.x, z - m.z), d = atan2(sin(w - m.yaw), cos(w - m.yaw)); m.yaw += clamp(d, -rate * dt, rate * dt); return Math.abs(d); };
  const swim = (x, z, v) => { const l = hypot(x - m.x, z - m.z) || 1, s = min(l, v * dt), gx = (x - m.x) / l, gz = (z - m.z) / l; if (e.deep(m.x + gx * 0.7, m.z + gz * 0.7) < 0.3 && e.deep(m.x, m.z) >= 0.3) return false; e.go(gx * s, gz * s); return true; };
  const dive = () => { let best = null, most = -1; for (let k = 0; k < 10; k++) { const w = e.rnd() * 6.283, r = 7 + e.rnd() * 9, x = m.x + cos(w) * r, z = m.z + sin(w) * r, v = min(e.deep(x, z), 1.2) + 0.05 * min(hypot(x - e.x, z - e.z), 16) - 0.04 * max(0, hypot(x - m.post[0], z - m.post[1]) - 12); if (e.deep(x, z) > LURK.least && v > most) { most = v; best = [x, z]; } } a.to = best || m.post; to('under', LURK.under); return 'sinks'; };
  const prey = e.bold && e.wades && hypot(e.x - m.post[0], e.z - m.post[1]) < LURK.hold, moving = hypot(e.vx, e.vz) > 0.7;
  const gape = () => { to('gape', LURK.gape); return 'gapes'; };
  switch (a.state) {
    case 'lie':
      if (hurt) return e.bold && e.d < LURK.near ? gape() : dive();
      if (e.bold && e.d < 2.4) return gape(); // trodden on
      if (a.t > 0 || !prey || e.d > (moving ? LURK.sees * e.loud : LURK.still)) return null;
      if (e.d < LURK.near) return gape(); to('come', LURK.tires); return 'comes';
    case 'come':
      if (hurt) return dive(); if (!prey) { a.lost = (a.lost || 0) + dt; if (a.lost > 2.5) { a.lost = 0; to('lie', 1.5); } return null; } a.lost = 0;
      if (a.t <= 0 || e.d > LURK.sees * 1.5) { to('lie', LURK.wait); return null; }
      face(e.x, e.z, 2.6); if (e.d < LURK.near) return gape(); if (!swim(e.x, e.z, LURK.creep) && e.d > LURK.far) a.t -= dt * 3; return null; // a bank in between
    case 'gape': {
      face(e.x, e.z, 3.4); if (a.t > 0) return null; if (!e.bold || e.d > LURK.far + LURK.bite + 1.5) return dive();
      const s = LURK.lunge * 0.8, gx = e.x + e.vx * s - m.x, gz = e.z + e.vz * s - m.z, l = hypot(gx, gz) || 1, far = clamp(l - LURK.bite * m.scale * 0.6, 0.5, LURK.far) / LURK.lunge; a.gx = gx / l * far; a.gz = gz / l * far; a.did = false; to('lunge', LURK.lunge); return 'strikes'; // at where you were going
    }
    case 'lunge': {
      const k = e.deep(m.x + a.gx * dt * 3, m.z + a.gz * dt * 3) < 0.05 ? 0.35 : 1; e.go(a.gx * dt * k, a.gz * dt * k); // no further than its length out of the water
      if (!a.did && e.bold && hypot(m.x + sin(m.yaw) * LURK.bite * m.scale * 0.7 - e.x, m.z + cos(m.yaw) * LURK.bite * m.scale * 0.7 - e.z) < LURK.reach) { a.did = true; if (a.t <= 0) to('spent', LURK.spent); return 'hit'; }
      if (a.t <= 0) to('spent', LURK.spent); return null;
    }
    case 'spent': if (a.t <= 0) return dive(); return null;
    default: // under
      if (a.to) { face(a.to[0], a.to[1], 4); if (hypot(a.to[0] - m.x, a.to[1] - m.z) > 0.6 && !swim(a.to[0], a.to[1], LURK.swim)) a.to = null; }
      if (a.t <= 0) to('lie', LURK.wait * (0.5 + 0.5 * e.rnd())); return null;
  }
}
