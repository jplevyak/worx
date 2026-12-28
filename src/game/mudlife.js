// ============================================================================
// the small animals of the mangroves: mudskippers on the wet mud, fiddler crabs about their holes, and kingfishers on the dead boughs over the channels
// ============================================================================
// Pure logic, as part of critters.js, which hands over its own ways of adding, turning and stepping. The mangroves stand in the sea: its level, without the swell, is 0
import { TAU, abs, atan2, clamp, cos, floor, hypot, max, min, mix, sin, sstep } from '../engine/math.js';
import { hash2u } from '../world/terrain.js';

export const SHORE_ODDS = { skipper: { day: 0.8, dim: 0.6, night: 0 }, fiddler: { day: 0.85, dim: 0.5, night: 0 }, kingfisher: { day: 0.6, dim: 0.6, night: 0 } }; // the chance of each in a cell with mud, or a bough
export const MUD = { skipper: [0.14, 0.46], fiddler: [0.42, 0.76] }; // how high above the sea each keeps: the swell runs up the mud a little way
export const FISH = { deep: 0.4, near: 2.5, far: 9, under: 0.45, luck: 0.6 }; // the water a kingfisher dives into: how deep, how far from its bough; seconds it is under; how often it has something

// level(x, z): of the sea now, swell and all. mud(x, z): height of open mud there, or null. deep(x, z): m of open water there, or 0. boughs(x, z, r): [[x, y, z]] where one may sit
export function mudlife({ add, spot, face, wander, say, rr, rnd, mud, deep, boughs, level }) {
  const pick = (l) => l[floor(rnd() * l.length)], at = (q) => [q.x, q.y + 0.05, q.z];

  // who is at home in cell (i, j), about X, Z; once: as in critters.js
  function settle(i, j, X, Z, cell, phase, salt, once) {
    const find = ([lo, hi], k0) => { for (let k = 0; k < 30; k++) { const x = X + (hash2u(i + 13, j, salt + k0 + k) - 0.5) * cell, z = Z + (hash2u(i, j + 13, salt + k0 + k) - 0.5) * cell, y = mud(x, z); if (y !== null && y > lo && y < hi) return [x, y, z]; } return null; };
    const lives = (kind, n, fn) => { if (hash2u(i + 17 * n, j, salt + 2) < SHORE_ODDS[kind][phase]) once(kind, X, Z, fn); };
    lives('skipper', 1, (key) => { const p = find(MUD.skipper, 40); if (p) colony('skipper', key, p, 3 + floor(rnd() * 4), 2.6); });
    lives('fiddler', 2, (key) => { const p = find(MUD.fiddler, 90); if (p) colony('fiddler', key, p, 6 + floor(rnd() * 6), 2.4); });
    lives('kingfisher', 3, (key) => { const l = boughs(X, Z, cell * 0.6); if (l.length) add('kingfisher', key, ...pick(l), { t: rr(3, 12) }); });
  }
  function colony(kind, key, p, many, r, more) {
    const holes = []; let n = 0;
    for (let k = 0; k < many * 5 && n < many; k++) {
      const s = spot({ mud: true }, p[0], p[2], r, 0, 3); if (!s || s[1] < MUD[kind][0] || s[1] > MUD[kind][1] || holes.some((h) => hypot(h[0] - s[0], h[2] - s[2]) < (kind === 'fiddler' ? 0.6 : 0.35))) continue;
      holes.push(s); if (add(kind, key, ...s, { mud: true, hx: kind === 'fiddler' ? s[0] : p[0], hz: kind === 'fiddler' ? s[2] : p[2], hole: kind === 'fiddler' ? s : null, shy: rr(0.8, 1.2), ...more })) n++;
    }
    return n;
  }

  const y0Of = (q) => mud(q.x, q.z);
  // it skips on its fins; frightened, down the mud and away over the top of the water
  function skipper(q, dt, e) {
    if (q.leap) {
      const L = q.leap; L.t += dt / L.T; const u = min(1, L.t); q.x = mix(L.from[0], L.to[0], u); q.z = mix(L.from[2], L.to[2], u); q.y = mix(L.from[1], L.to[1], u) + L.high * 4 * u * (1 - u);
      if (u >= 1) { q.leap = null; q.t = q.state === 'flee' ? 0.05 : rnd() < 0.4 ? rr(0.1, 0.3) : rr(1.2, 7); if (L.wet) { say('plop', 0.35, at(q)); if (--q.skips <= 0) q.gone = true; } }
      return;
    }
    const d = hypot(q.x - e.eye[0], q.y + 1.2 - e.eye[1], q.z - e.eye[2]);
    if (q.state !== 'flee' && ((e.threat && d < q.w.near * e.loud * q.shy) || q.startled || (e.night && !q.kept))) { q.state = 'flee'; q.t = rr(0, 0.3); q.skips = 3 + floor(rnd() * 4); q.show = 0; q.startled = false; }
    q.y = max(y0Of(q) ?? q.y, level(q.x, q.z)); // a wave lifts it
    if (q.show > 0) q.show -= dt; // its fin up, at a neighbour
    if ((q.t -= dt) > 0) return;
    const flee = q.state === 'flee', h = 0.5, low = (x, z) => mud(x, z) ?? (deep(x, z) > 0 ? -0.3 : 1);
    if (!flee && rnd() < 0.18) { q.show = 1.1; q.t = 1.4; return; }
    if (flee && d > q.w.near * 3 && y0Of(q) !== null) { q.state = 'idle'; q.t = rr(1, 3); q.hx = q.x; q.hz = q.z; return; } // it got away along the mud
    // away from you, and down to the water
    const away = atan2(q.x - e.eye[0], q.z - e.eye[2]), gx = low(q.x - h, q.z) - low(q.x + h, q.z), gz = low(q.x, q.z - h) - low(q.x, q.z + h), wet0 = q.skips < q.first, gl = hypot(gx, gz) || 1;
    const a = !flee ? (hypot(q.x - q.hx, q.z - q.hz) > 2.6 ? atan2(q.hx - q.x, q.hz - q.z) : q.yaw) + rr(-1.2, 1.2) : atan2(sin(away) * 0.5 + (wet0 ? 0 : gx / gl), cos(away) * 0.5 + (wet0 ? 0 : gz / gl)) + rr(-0.35, 0.35) + (q.tries || 0) * 0.5, len = flee ? rr(0.45, 0.8) : rr(0.12, 0.3);
    const x = q.x + sin(a) * len, z = q.z + cos(a) * len, y0 = mud(x, z), wet = y0 === null && deep(x, z) > 0;
    if ((y0 === null && !wet) || (!flee && (wet || y0 > MUD.skipper[1] + 0.1))) { q.t = flee ? 0.03 : 0.6; if (flee && (q.tries = (q.tries || 0) + 1) > 40) { q.state = 'idle'; q.tries = 0; q.t = 1; } return; }
    q.tries = 0; q.first ??= q.skips; q.yaw = a; q.leap = { from: [q.x, q.y, q.z], to: [x, wet ? level(x, z) + 0.01 : max(y0, level(x, z)), z], t: 0, T: 0.13 + len * 0.22, high: 0.03 + len * 0.16, wet };
  }

  // never more than a step or two from its own hole. It waves its one great claw, goes under when you come, or a wave does, and is out again when you have been still a while
  function fiddler(q, dt, e) {
    const d = hypot(q.x - e.eye[0], q.y + 1.2 - e.eye[1], q.z - e.eye[2]), wet = level(q.hole[0], q.hole[2]) > q.hole[1] + 0.03, fear = (e.threat && d < q.w.near * (e.loud < 0.7 ? 0.32 : e.loud) * q.shy) || wet || q.startled || (e.night && !q.kept), [hx, hy, hz] = q.hole;
    q.wave = max(0, (q.wave || 0) - dt);
    if (q.state === 'idle') {
      if (fear) { q.state = 'home'; q.clock = 0; q.goal = null; q.wave = 0; return; }
      if (!q.goal && !q.wave && rnd() < dt * 0.35) q.wave = 1.1 * (2 + floor(rnd() * 4)); // a few times over
      if (q.wave > 0) { q.going = 0; return; } wander(q, dt, 0.7, [0.4, 4], 7); return;
    }
    if (q.state === 'home') {
      q.startled = false; q.clock += dt; const l = hypot(hx - q.x, hz - q.z); q.going = 1; if (l > 0.03 && q.clock < 3) { const go = min(l, q.w.run * dt); q.yaw = atan2(hx - q.x, hz - q.z); q.x += (hx - q.x) / l * go; q.z += (hz - q.z) / l * go; q.y = mud(q.x, q.z) ?? q.y; return; }
      q.x = hx; q.z = hz; q.state = 'under'; q.sunk = 0; q.t = wet ? rr(0.8, 2) : rr(5, 12); q.going = 0; return;
    }
    if (q.state === 'under') {
      q.sunk = min(1, q.sunk + dt * 5); q.y = hy - 0.09 * q.sunk; q.hidden = q.sunk >= 1; if (e.night && !q.kept && q.hidden && d > 25) { q.gone = true; return; } if ((q.t -= dt) > 0) return; if (fear) { q.t = wet ? rr(0.4, 1.2) : rr(1.5, 4); return; } q.state = 'out'; q.hidden = false; return;
    }
    q.sunk = max(0, (q.sunk ?? 0) - dt * 0.9); q.y = hy - 0.09 * q.sunk; if (fear && q.sunk < 0.7) { q.state = 'under'; q.t = rr(4, 9); } else if (q.sunk <= 0) { q.state = 'idle'; q.t = rr(0.5, 2); } // it looks about first
  }

  // from its bough into the water, headlong, and back with what it has caught
  function off(q, to, kind) { const d = hypot(to[0] - q.x, to[2] - q.z); q.air = { from: [q.x, q.y, q.z], to, d, t: 0, kind, out: kind === 'out', T: kind === 'dive' ? 0.42 + d * 0.05 : max(1, d / q.w.run) }; }
  function leave(q, eye) { const a = atan2(q.x - eye[0], q.z - eye[2]) + rr(-0.5, 0.5); say('rattle', 1, at(q)); off(q, [q.x + sin(a) * 110, q.y + 9, q.z + cos(a) * 110], 'out'); }
  function kingfisher(q, dt, e) {
    if (q.sub > 0) { if ((q.sub -= dt) <= 0) { q.hidden = false; q.fish = rnd() < FISH.luck; say('plop', 0.6, at(q)); off(q, q.perch, 'back'); } return; }
    const A = q.air;
    if (A) {
      A.t += dt; const u = min(1, A.t / A.T), dive = A.kind === 'dive', s = dive ? u : A.kind === 'out' ? u : u * u * (3 - 2 * u);
      const y = (v) => (dive ? mix(A.from[1], A.to[1] - 0.12, v * v) + 0.25 * sin(min(1, v * 2.5) * Math.PI) : mix(A.from[1], A.to[1], A.kind === 'back' ? v ** 0.75 : v) - (A.kind === 'hop' ? min(1.3, A.d * 0.08) * sin(Math.PI * v) : 0)), n = min(1, s + 0.03), b = max(0, s - 0.03), dy = y(n) - y(b);
      q.x = mix(A.from[0], A.to[0], s); q.z = mix(A.from[2], A.to[2], s); q.y = dive ? y(s) : max(y(s), A.kind === 'hop' ? level(q.x, q.z) + 0.3 : -1); if (A.d > 0.05) face(q, atan2(A.to[0] - A.from[0], A.to[2] - A.from[2]), 14, dt);
      q.tilt = clamp(atan2(dy, max(0.02, A.d * (n - b))), dive ? -1.35 : -0.5, 0.9); q.flap = 1; q.fold = dive ? sstep(0.15, 0.5, u) : 0;
      if (u >= 1) { q.air = null; q.tilt = 0; q.fold = 0; if (dive) { q.hidden = true; q.sub = FISH.under; say('plop', 1.3, [q.x, 0.1, q.z]); } else if (A.kind === 'out') q.gone = true; else { q.t = rr(7, 24); q.yaw = rnd() * TAU; q.meal = q.fish ? 2.4 : 0; q.fish = false; } }
      return;
    }
    const d = hypot(q.x - e.eye[0], q.y - e.eye[1], q.z - e.eye[2]), other = (r0, r1, clear) => { const l = boughs(q.x, q.z, r1).filter((p) => hypot(p[0] - q.x, p[2] - q.z) > r0 && hypot(p[0] - e.eye[0], p[2] - e.eye[2]) > clear); return l.length ? pick(l) : null; };
    if (e.night && !q.kept) { leave(q, e.eye); return; }
    if ((e.threat && d < q.w.near * e.loud) || q.startled) { q.startled = false; const p = other(9, 45, 14); if (p) { say('rattle', 1, at(q)); off(q, p, 'hop'); } else leave(q, e.eye); return; }
    if (q.meal > 0) { q.meal -= dt; q.bow = 0.25 + 0.25 * abs(sin(q.meal * 9)); return; } // it beats the fish on the bough
    if ((q.t -= dt) > 0) { if (q.t < 1.2 && q.aim) face(q, atan2(q.aim[0] - q.x, q.aim[2] - q.z), 6, dt); else if (!q.aim && q.t < 1.3) { for (let k = 0; k < 12 && !q.aim; k++) { const a = rnd() * TAU, r = rr(FISH.near, FISH.far), x = q.x + sin(a) * r, z = q.z + cos(a) * r; if (deep(x, z) > FISH.deep) q.aim = [x, level(x, z), z]; } q.aim ||= [q.x, 0, q.z, 0]; } return; }
    const aim = q.aim; q.aim = null; if (aim && aim.length < 4) { q.perch = [q.x, q.y, q.z]; off(q, aim, 'dive'); return; }
    const p = other(4, 40, 9); if (p) { if (rnd() < 0.6) say('rattle', 0.8, at(q)); off(q, p, 'hop'); } else q.t = 10;
  }
  return { settle, colony, leave, live: { skipper, fiddler, kingfisher } };
}
