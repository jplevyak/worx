// ============================================================================
// what every shot looks like, by what it does to you: so you can tell what is coming, and what will help against it
// ============================================================================
// Only for show. Arrows, crossbow bolts, stones and mortar shells are solid (arrows.js); the rest glow or drip (shaders/shots.js). A shot that is gone
// since the last frame has struck something, or run out: where it was, it bursts, and an arrow stays in what it struck
import { hypot, max, min } from '../engine/math.js';

export const GLOWS = ['slug', 'fire', 'venom', 'electric', 'light', 'ice', 'dark', '', 'smoke']; // numbered as fsShot in shaders/shots.js knows them
const SOLID = new Set(['arrow', 'bolt', 'stone', 'shell']);
const BY_TYPE = { fire: 'fire', poison: 'venom', acid: 'venom', electric: 'electric', holy: 'light', ice: 'ice', dark: 'dark', arcane: 'dark', bleed: 'dark', blunt: 'stone', ballistic: 'slug', pierce: 'slug', slash: 'slug' };
const TINT = { fire: [2.6, 0.55, 0.12], poison: [0.30, 0.85, 0.12], acid: [0.80, 0.88, 0.08], electric: [0.55, 1.2, 2.6], holy: [2.5, 1.9, 0.75], ice: [0.55, 0.88, 1.15], dark: [0.85, 0.15, 1.9], arcane: [1.1, 0.5, 2.8], bleed: [2.0, 0.08, 0.16] };
const METAL = [4.6, 2.9, 1.1];
const BEAMS = new Set(['sentinel', 'heliarch', 'sentry', 'lancer', 'corona']); // their fire is light, gathered to a point
// how big the head is and how long the tail, in metres
const SIZE = { slug: [0.085, 1.7], fire: [0.27, 1.5], venom: [0.17, 0.8], electric: [0.2, 1.7], light: [0.13, 2.4], ice: [0.22, 1.1], dark: [0.24, 1.5], smoke: [0.16, 1.9] };
export const lookOf = (type, by) => (by?.mesh === 'mortar' && by.role === 'ranged' ? 'shell' : type === 'fire' && BEAMS.has(by?.mesh) ? 'light' : BY_TYPE[type] || 'slug');
export const tintOf = (type, look) => (look === 'slug' ? METAL : TINT[type] || METAL);

const BURST = 0.42, STUCK = 9, MOST_STUCK = 24, NEAR = 1.5;
// solid(x, y, z): whether there is ground or rock there
export function createShots(most, solid) {
  const data = new Float32Array(most * 12), known = new Map(), bursts = [], stuck = [];
  let n = 0;
  const put = (x, y, z, r, bx, by, bz, look, tint, seed) => { if (n < most) data.set([x, y, z, r, bx, by, bz, look, ...tint, seed], n++ * 12); };
  function struck(b, eye) {
    const l = hypot(b.vx, b.vy, b.vz) || 1, d = [b.vx / l, b.vy / l, b.vz / l], p = [b.x, b.y, b.z], back = min(1.6, l / 30);
    let into = !!b.wall; if (solid(...p)) { into = true; for (let k = 0; k < 16 && solid(...p); k++) for (let i = 0; i < 3; i++) p[i] -= d[i] * back / 16; } // out of the ground it went into
    if (into && (b.look === 'arrow' || b.look === 'bolt')) { const sunk = 0.12; stuck.push({ x: p[0] + d[0] * sunk, y: p[1] + d[1] * sunk, z: p[2] + d[2] * sunk, vx: b.vx, vy: b.vy, vz: b.vz, look: b.look, head: b.head, life: 1, t: 0, stuck: true }); if (stuck.length > MOST_STUCK) stuck.shift(); }
    if (hypot(p[0] - eye[0], p[1] - eye[1], p[2] - eye[2]) < NEAR) return; // not in your face
    if (bursts.length < 40) bursts.push({ x: p[0], y: p[1], z: p[2], t: 0, look: SOLID.has(b.look) ? 'smoke' : b.look, big: b.splash ? 3 : b.look === 'shell' ? 2.4 : b.look === 'arrow' || b.look === 'bolt' ? 0.5 : 1, tint: tintOf(b.dmgType, b.look), seed: b.seed });
  }
  // list: every shot in the air, yours and theirs. Returns those that are solid, for arrows.js
  function pack(list, eye, dt) {
    n = 0; const firm = [], now = new Set(list);
    for (const [b, last] of known) if (!now.has(b)) { known.delete(b); if (b.life > 0) struck({ ...last, x: b.x, y: b.y, z: b.z, vx: b.vx, vy: b.vy, vz: b.vz, wall: b.wall }, eye); }
    for (const b of list) {
      if (!known.has(b)) { b.look ||= lookOf(b.dmgType, b.by); known.set(b, { look: b.look, head: b.head, dmgType: b.dmgType, splash: b.splash, seed: (b.x * 7.3 + b.z * 3.1 + known.size * 1.7) % 10, from: [b.x, b.y, b.z] }); }
      const k = known.get(b), solidLook = SOLID.has(b.look), look = solidLook ? 'smoke' : b.look; if (solidLook) firm.push(b); if (solidLook && b.look !== 'shell') continue;
      const [r, long] = SIZE[look], l = hypot(b.vx, b.vy, b.vz) || 1, d = hypot(b.x - eye[0], b.y - eye[1], b.z - eye[2]), s = (b.splash ? 1.5 : 1) * max(1, min(2.2, d / 26)), tail = min(long * s, hypot(b.x - k.from[0], b.y - k.from[1], b.z - k.from[2])) / l;
      put(b.x, b.y, b.z, r * s, -b.vx * tail, -b.vy * tail, -b.vz * tail, GLOWS.indexOf(look), tintOf(b.dmgType, look), k.seed);
    }
    for (let i = bursts.length - 1; i >= 0; i--) { const u = bursts[i]; u.t += dt; if (u.t >= BURST) { bursts.splice(i, 1); continue; } put(u.x, u.y, u.z, 0.2 * u.big, u.t / BURST, 0, 0, 10 + GLOWS.indexOf(u.look), u.tint, u.seed); }
    for (let i = stuck.length - 1; i >= 0; i--) { const u = stuck[i]; u.t += dt; if (u.t >= STUCK) stuck.splice(i, 1); else firm.push(u); }
    return firm;
  }
  return { data, pack, bursts, stuck, get count() { return n; } };
}
