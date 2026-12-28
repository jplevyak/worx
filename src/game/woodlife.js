// ============================================================================
// the small animals of the great woods: squirrels, which run up the far side of a trunk and scold you from there, and woodpeckers, heard before they are seen
// ============================================================================
// Pure logic, as part of critters.js, which hands over its own ways of adding, turning and stepping
import { PI, TAU, abs, atan2, clamp, cos, floor, hypot, max, min, mix, sin } from '../engine/math.js';

export const WOOD_ODDS = { squirrel: { day: 0.8, dim: 0.6, night: 0 }, woodpecker: { day: 0.55, dim: 0.35, night: 0 } }; // the chance of each in a cell with great trees
export const DRUM = 0.8, BEAT = 0.048; // seconds a woodpecker drums, and between one blow and the next

const wrap = (a) => (((a + PI) % TAU) + TAU) % TAU - PI, unit = (v) => { const l = hypot(...v) || 1; return v.map((c) => c / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// the rotation that takes y to `up` and z to `ahead`, at right angles to it
export function facing(up, ahead) {
  const [a, b, c] = cross(up, ahead), [d, e, f] = up, [g, h, i] = ahead, t = a + e + i; let q;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = [(f - h) / s, (g - c) / s, (b - d) / s, s / 4]; }
  else if (a > e && a > i) { const s = Math.sqrt(1 + a - e - i) * 2; q = [s / 4, (d + b) / s, (g + c) / s, (f - h) / s]; }
  else if (e > i) { const s = Math.sqrt(1 + e - a - i) * 2; q = [(d + b) / s, s / 4, (h + f) / s, (g - c) / s]; }
  else { const s = Math.sqrt(1 + i - a - e) * 2; q = [(g + c) / s, (h + f) / s, s / 4, (b - d) / s]; }
  return q;
}

// trunks(x, z, r): great trees that stand within r: [{ id, x, y, z, r, top, at }]. r: how thick, top: how far up is bare trunk, at(h, a): [x, y, z] of the bark h above its foot on the side a
// (x = cos a, z = sin a from its middle), gone(): it has been felled
export function woodlife({ add, spot, face, step, wander, say, rr, rnd, trunks, drop }) {
  const pick = (l) => l[floor(rnd() * l.length)], at = (q) => [q.x, q.y + 0.05, q.z], sideOf = (t, e) => atan2(e[2] - t.z, e[0] - t.x);
  const nearest = (l, x, z) => l.reduce((b, t) => (!b || hypot(t.x - x, t.z - z) < hypot(b.x - x, b.z - z) ? t : b), null);

  function settle(X, Z, cell, chance, once) {
    const lives = (kind, n, fn) => { if (chance(n) < 1) once(kind, X, Z, (key) => { const l = trunks(X, Z, cell * 0.6); if (l.length) fn(key, l); }); };
    lives('squirrel', 1, (key, l) => { for (let k = 0, n = 1 + floor(rnd() * 2.6); k < n; k++) squirrels(key, pick(l), 1); });
    lives('woodpecker', 2, (key, l) => peckers(key, pick(l)));
  }
  function squirrels(key, t, many, more) { let n = 0; for (let k = 0; k < many; k++) { const p = spot({}, t.x, t.z, t.r + 6, t.r + 1, 8); if (p && add('squirrel', key, ...p, { tree: t, hx: t.x, hz: t.z, ...more })) n++; } return n; }
  function peckers(key, t, more) { const q = add('woodpecker', key, t.x, t.y, t.z, { t: rr(0.5, 5), ...more }); if (q) cling(q, t, rr(0.45, 0.9) * t.top, rnd() * TAU); return q ? 1 : 0; }

  // on the bark, h up it on the side a, with its head towards `way`: 0 up the trunk, PI down it
  function cling(q, t, h, a, way = 0, dt = 0) {
    const p = t.at(h, a), u = t.at(h + 0.12, a), d = t.at(max(0, h - 0.12), a), s0 = t.at(h, a - 0.45), s1 = t.at(h, a + 0.45), up = unit(u.map((v, i) => v - d[i])), side = unit(s1.map((v, i) => v - s0[i]));
    let n = unit(cross(side, up)); if (n[0] * cos(a) + n[2] * sin(a) < 0) n = n.map((v) => -v);
    const along = cross(n, up), ahead = up.map((v, i) => v * cos(way) + along[i] * sin(way)), r = facing(n, unit(ahead)), k = dt ? min(1, dt * 14) : 1, was = q.rot && k < 1 ? q.rot : r, sgn = was[0] * r[0] + was[1] * r[1] + was[2] * r[2] + was[3] * r[3] < 0 ? -1 : 1;
    q.on = t; q.h = h; q.a = a; q.out = n; [q.x, q.y, q.z] = p; q.rot = unit(r.map((v, i) => mix(was[i], v * sgn, k)));
  }

  const TOP = (t) => t.top * 0.95;
  function squirrel(q, dt, e) {
    const d = hypot(q.x - e.eye[0], q.y + 1 - e.eye[1], q.z - e.eye[2]), fear = (e.threat && d < q.w.near * e.loud) || q.startled;
    if (q.on) {
      const t = q.on; if (t.gone()) { q.on = null; q.rot = null; const y = drop(q.x, q.z); q.y = y ?? q.y; q.state = 'flee'; q.tree = null; q.startled = false; return; }
      const far = wrap(sideOf(t, e.eye) + PI - q.a), near = hypot(t.x - e.eye[0], t.z - e.eye[2]); q.clock = (q.clock || 0) + dt; q.startled = false;
      // up, winding round to the side you are not on; there it stops, looks, and keeps the trunk between you
      const home = (e.night && !q.kept), high = home ? TOP(t) : q.goalH, dh = high - q.h, turn = e.threat && near < 26 ? clamp(far, -1, 1) : 0;
      if (q.state === 'up') {
        const va = turn * 1.5 / max(0.5, t.r), go = q.w.run * 0.62 * dt; if (abs(dh) < 0.05 && abs(far) < 0.35) { q.state = 'hold'; q.t = rr(1, 3); q.calm = 0; q.going = 0; return; }
        const a = q.a + va * dt, h = q.h + clamp(dh, -go, go); q.going = 1; cling(q, t, h, a, atan2(va * t.r, max(0.001, abs(dh) < 0.05 ? 0.001 : clamp(dh, -1, 1) * 3.4)), dt); if (home && h >= TOP(t) - 0.1) q.gone = true; return;
      }
      if (q.state === 'hold') {
        q.going = 0; q.calm = near > q.w.near * 1.7 || !e.threat ? (q.calm || 0) + dt : 0; if (home) { q.state = 'up'; return; }
        if ((q.t -= dt) <= 0) { q.t = rr(2.5, 8); if (near < 18 && rnd() < 0.55) say('scold', 1, at(q)); }
        if (abs(far) > 0.9 && near < 22 && e.threat) { q.goalH = clamp(q.h + rr(-0.6, 0.6), 1.6, TOP(t)); q.state = 'up'; return; }
        if (q.calm > 7) { q.state = 'down'; } return;
      }
      q.going = 1; if (fear && q.h > 0.6) { q.goalH = rr(0.5, 0.95) * TOP(t); q.state = 'up'; return; } // head first
      const h = q.h - q.w.run * 0.4 * dt; if (h > 0.12) { cling(q, t, h, q.a, PI, dt); return; }
      const p = t.at(0, q.a), x = p[0] + cos(q.a) * 0.45, z = p[2] + sin(q.a) * 0.45, y = drop(x, z); q.on = null; q.rot = null; q.x = x; q.z = z; q.y = y ?? q.y; q.yaw = atan2(cos(q.a), sin(q.a)); q.state = 'idle'; q.goal = null; q.t = rr(0.5, 2); return;
    }
    if (q.state !== 'flee' && (fear || (e.night && !q.kept) || (q.whim = (q.whim ?? rr(12, 50)) - dt) < 0)) { q.state = 'flee'; q.clock = 0; q.whim = rr(15, 60); q.sit = 0; if (fear && rnd() < 0.5) say('scold', 0.7, at(q)); }
    q.startled = false;
    if (q.state === 'flee') {
      if (!q.tree || q.tree.gone()) { q.tree = nearest(trunks(q.x, q.z, 40), q.x, q.z); q.clock = 0; if (!q.tree) { q.going = 1; face(q, atan2(q.x - e.eye[0], q.z - e.eye[2]), 9, dt); step(q, q.w.run, dt); if (d > 32) q.gone = true; return; } }
      const t = q.tree, dx = t.x - q.x, dz = t.z - q.z, l = hypot(dx, dz), a = atan2(-dz, -dx); q.clock += dt; q.going = 1; face(q, atan2(dx, dz), 12, dt);
      const p = t.at(0.15, a), reach = hypot(p[0] - t.x, p[2] - t.z) + 0.55; if (l < reach || (q.clock > 4 && l < reach + 1.2)) { q.goalH = rr(0.45, 0.95) * TOP(t); q.state = 'up'; q.clock = 0; q.rot = null; cling(q, t, 0.15, a); return; }
      if (!step(q, q.w.run, dt) && q.clock > 6) { q.tree = null; q.state = 'idle'; q.t = 1; } return;
    }
    if (q.sit > 0) { q.sit -= dt; q.going = 0; return; } // upright, eating
    const had = q.goal; wander(q, dt, 6.5, [0.4, 2.2], 10); if (had && !q.goal && rnd() < 0.55) q.sit = rr(2, 6);
  }

  // ---- it goes up a trunk in little hops, drums, and is off to the next. When you come near it goes with a laugh
  function fly(q, t, out) {
    const a = t && atan2(q.z - t.z, q.x - t.x) + rr(-0.9, 0.9), h = t && rr(0.4, 0.85) * t.top, to = t ? t.at(h, a) : out, d = hypot(to[0] - q.x, to[2] - q.z);
    q.air = { from: [q.x + (q.out?.[0] || 0) * 0.1, q.y, q.z + (q.out?.[2] || 0) * 0.1], to, d, t: 0, T: max(0.9, d / q.w.run), out: !t, tree: t, h, a }; q.on = null; q.rot = null; q.drum = 0;
  }
  function leave(q, eye) { const a = atan2(q.x - eye[0], q.z - eye[2]) + rr(-0.5, 0.5); say('yaffle', 1, at(q)); fly(q, null, [q.x + sin(a) * 110, q.y + 14, q.z + cos(a) * 110]); }
  const other = (q, eye, r0, r1, clear) => { const l = trunks(q.x, q.z, r1).filter((t) => t !== q.on && hypot(t.x - q.x, t.z - q.z) > r0 && hypot(t.x - eye[0], t.z - eye[2]) > clear); return l.length ? pick(l) : null; };
  function woodpecker(q, dt, e) {
    const A = q.air;
    if (A) { // a few beats and a bound, again and again
      A.t += dt; const u = min(1, A.t / A.T), n = max(1, Math.round(A.d / 7)), p = (v) => [mix(A.from[0], A.to[0], v), mix(A.from[1], A.to[1], v) + 0.32 * abs(sin(PI * n * v)) * (A.d > 4 ? 1 : 0.4), mix(A.from[2], A.to[2], v)], f = p(min(1, u + 0.02)), b = p(max(0, u - 0.02));
      [q.x, q.y, q.z] = p(u); face(q, atan2(f[0] - b[0], f[2] - b[2]), 14, dt); q.tilt = clamp(atan2(f[1] - b[1], hypot(f[0] - b[0], f[2] - b[2]) || 0.05), -0.6, 0.6) + 0.9 * max(0, (u - 0.93) / 0.07) * +!A.out; q.flap = q.tilt > -0.05 ? 1 : 0; q.fold = q.flap ? 0 : 0.8;
      if (u >= 1) { q.air = null; q.fold = 0; q.tilt = 0; if (A.out || A.tree.gone()) q.gone = true; else { cling(q, A.tree, A.h, A.a); q.t = rr(1, 4); q.stay = rr(18, 55); } }
      return;
    }
    const t = q.on, d = hypot(q.x - e.eye[0], q.y - e.eye[1], q.z - e.eye[2]);
    if (!t || t.gone() || (e.night && !q.kept)) { leave(q, e.eye); return; }
    if ((e.threat && d < q.w.near * e.loud) || q.startled) { q.startled = false; const n = other(q, e.eye, 8, 50, 16); if (n) { say('yaffle', 1, at(q)); fly(q, n); } else leave(q, e.eye); return; }
    if (q.drum > 0) { q.drum = max(0, q.drum - dt); return; }
    if (q.hop > 0) { const s = min(q.hop, dt * 0.9); q.hop -= s; cling(q, t, min(TOP(t), q.h + s), q.a + (q.veer || 0) * s, 0, dt); return; }
    if ((q.stay = (q.stay ?? rr(10, 45)) - dt) < 0) { q.stay = 20; const n = other(q, e.eye, 5, 45, 12); if (n) { fly(q, n); return; } }
    if ((q.t -= dt) > 0) return;
    if (rnd() < 0.4) { q.drum = DRUM; q.t = rr(2.5, 7); say('drumming', 1, at(q)); } else { q.t = rr(0.5, 2); if (q.h < TOP(t) - 0.3) { q.hop = rr(0.1, 0.24); q.veer = rr(-0.8, 0.8); } else q.stay = min(q.stay, 3); }
  }
  // for the console, at the nearest of them
  function call(kind, key, x, z) { const t = nearest(trunks(x, z, 45), x, z); return t ? (kind === 'squirrel' ? squirrels(key, t, 3, { kept: true }) : peckers(key, t, { kept: true })) : 0; }
  return { settle, call, leave, live: { squirrel, woodpecker } };
}
