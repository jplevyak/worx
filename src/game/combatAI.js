// ============================================================================
// Dynamic Spawners, Solitary Roamers, Anti-Kite Mob Subtype AI & Enemy Bolts
// ============================================================================
import { abs, atan2, clamp, cos, floor, hypot, max, min, qAxis, qFromY, qStand, qMul, round, sin, TAU } from '../engine/math.js';
import { CREATURES, LIVE, creatureSeed } from '../world/creatures.js';
import { cardinalAt } from '../world/terrain.js';
import { footing as landH, groundH, waterAt } from '../world/water.js';
import { isUnder, restsAt, stepLurker } from './lurker.js';
import { roundRocks } from '../world/outcrops.js';
import { farFrom, outOfReach } from './carpet.js';
import { upCliff } from '../world/relief.js';
import { stepMoth } from './moth.js';
import { MAX_BODIES, layBody, stepBody } from './bodies.js';
import { lookOf } from './shots.js';
import { ITEMS } from './items.js';
import { SHIELD, shieldOf, turnTo, unveiled } from './conquest.js';
import { SIEGE, between, stopAt } from './siege.js';
import { cityAt, cityBars, cityStep } from '../world/cities.js';
import { mazeStep, mazeStruck, mazeWay } from '../world/dungeons.js';
import { outpostAt } from '../world/outposts.js';
import { quarry } from './pets.js';
import { target } from './raids.js';
import { allies, rivals } from './rivals.js';
import { PACK } from './packs.js';
import { STALKER, stepAmbush } from './ambush.js';
import { BURIED, LIE, skirt, stepBuried, stepTerritory } from './tactics.js';
import { WAR } from './earshot.js';
import { losesYou } from './hiding.js';
import { BLOW, drawn, lean, stepBlow } from './guard.js';
import { SWARM, SWARMS, comeOut, stepSwarm, swarmSize } from './swarm.js';
import { FOLLOWERS, GUARD, LESSER, stepGuard, stroll, styleOf } from './styles.js';
import { FACES, coast, coverOn, facing, gather, pace, roundStones, spinOf, stepCode, stepFeet, stonesBy } from './footwork.js';
import { flinches, kicks, react, starts } from './reactions.js';
import { bob, stepWay, tip, wayOf } from './ways.js';
import { FLIERS, SWOOP, bearing, dyingPose, flies, poseOf, stepFlight, stepSwoop } from './flight.js';
import { BEASTS, paced, poseBeast, stanceOf, stepBeast } from './beasts.js';
import { poseSnake, slides, stepSnake } from './snakes.js';
import { MOVES, choose, lands, sway } from './moves.js';
import { DMG_TYPE_META } from './damage.js';
import { has, paceOf } from './status.js';
import { SPAWNER_DEFS, MOB_DEFS, nestlings, rollStars, starStats } from './encounters.js';
import { BURST, CALL, RAM, RAY, WARDED, burstDmg, crashed, crown, drop, onRay, stepBrace, stepCall, stepPod, stepRam, stepRay } from './foes.js';

export const DYN_MOB_KEYS = ['moth', ...CREATURES];
const BIG = { ram: 1.0, colossus: 1.2, gatekeeper: 1.25, elder: 1.0, archon: 0.9, basilisk: 0.9, wyvern: 1.2, griffin: 1, chimera: 1.1, golem: 1.15, brute: 1.05, siege: 1.3, strider: 1.2, heliarch: 0.95, tombguard: 0.8, gatelord: 1.05, hollow: 1.1, strangler: 0.85, loader: 1.1, briar: 1.1, walker: 1.15, dragon: 1.15, stag: 1, hulk: 1.1, scorpion: 1, spider: 1.1, mortar: 1, choir: 0.8 }; // how far round them they block, at scale 1
const ON_FOUR = new Set(['wolf', 'hound', 'stag', 'lynx', 'rivet', 'hulk', 'chimera']); // these do not roll to the side with it
const UPRIGHT = new Set(['husk', 'reaver', 'lancer', 'caller']); // tall ones lean only a little with the slope
export const MAX_DYN_MOBS = 40; // of one body
const MOST = 28; // about at once, besides the swarms
const LOB = 14; // how fast a mortar's shell falls back, m/s²
const WING = 1.7; // how much wider those that shoot stand round you than those that bite

// a step of an enemy's: those on foot keep out of the sea, and go round cliffs and outcrops
export function walkTo(m, x, z) {
  if (m.hoverY > 0) { m.x = x; m.z = z; return; }
  if (landH(x, z) <= 0.2) return;
  const [cx, cz] = upCliff(m.x, m.z, x, z); [m.x, m.z] = roundRocks(m.x, m.z, cx, cz, m);
}

const AIMS = 0.45; // s: before one that has lost sight of you may shoot, once it sees you again
export function createCombatAI({ device, queue, BU, player, playSfx, onDamageFlash, buildings = () => [], onBatter = () => {}, onPet = () => {}, onKill = null, onBreak = () => {}, onWarn = () => {}, onSwarm = () => {}, onBrace = () => {}, onMeet = (n) => n, wilds = [], packs = null, gates = () => () => false, bones = null }) { // onPet(foe, damage, by, type): one of yours, or a rival, is hurt; onKill(m): collateral death routed to killDynMob; wilds: the beasts about, as foes; packs: packs.js; gates(city): which of its bars are up
  const dynMobs = [];
  const enemyBolts = [];
  const bodies = []; // of those killed a moment ago (bodies.js)
  let dynMobSeq = 1;
  let kept = false; // was the last blow kept off altogether
  // from: { x, z }, by: whoever struck, heavy: too much to parry. onMeet (guard.js) says how much of it gets by your guard
  const hit = (amount, type, what, from, { heavy = false, by = from } = {}) => { const n = onMeet(amount, from, by, heavy); kept = n <= 0; return !kept && player.takeDamage(n, (k) => `${what} (-${k} HP ${DMG_TYPE_META[type].icon})`, type); };
  const flash = (v) => { if (!kept) onDamageFlash(v); }, ouch = (k) => { if (!kept) playSfx(k); };
  const dynMobBufs = Object.fromEntries(DYN_MOB_KEYS.map((k) => [
    k,
    { n: 0, buf: device.createBuffer({ size: MAX_DYN_MOBS * 48, usage: BU.VERTEX | BU.COPY_DST }), data: new Float32Array(MAX_DYN_MOBS * 12) },
  ]));

  let stones = () => [], cover = () => null; // the boulders and trees by a place, and between two (footwork.js)
  // a step that walls and doors stand in the way of: m.stopped is what stopped it
  function go(m, x, z) {
    const ox = m.x, oz = m.z; if (m.still) return; walkTo(m, x, z); m.stopped = null;
    const by = stones(m.x, m.z, 2); if (m.run?.left > 0) m.by = 0; if (by.length || by.caps?.length || m.by) { [m.x, m.z] = roundStones(by, m, ox, oz, m.x, m.z); if (m.run?.left > 0 && m.by && m.bend > 0.6) { m.x = ox; m.z = oz; } } // one that charges does not turn aside
    const c = cityAt(ox, oz, 2) || outpostAt(ox, oz, 4); if (c) cityStep(c, m, ox, oz, min(0.75, m.r * 0.7), gates(c));
    [m.x, m.z] = mazeStep(ox, oz, m.x, m.z, min(0.75, m.r * 0.7));
    const list = buildings(); if (list.length) [m.x, m.z, m.stopped] = stopAt(list, ox, m.y, oz, m.x, m.z, min(0.8, m.r * 0.7));
  }
  // the same for one that walks with some weight to it: it gathers speed, and does not stop dead
  function tread(m, x, z, dt) {
    if (m.hoverY > 0) { go(m, x, z); return; }
    const ox = m.x, oz = m.z, [gx, gz] = gather(m, x, z, dt); m.trod = true; go(m, gx, gz);
    if (hypot(m.x - ox, m.z - oz) < 0.3 * hypot(gx - ox, gz - oz)) { m.go[0] *= 0.5; m.go[1] *= 0.5; } // it is up against something
  }
  const turn = (m, dx, dz, dt, k = 1) => { m.yaw = flies(m) ? turnTo(m.yaw, atan2(dx, dz), FLIERS[m.mesh].agile * max(k, 0.5) * dt) : m.hoverY > 0 ? atan2(dx, dz) : turnTo(m.yaw, atan2(dx, dz), spinOf(m) * k * dt); };
  // round by the passages of a dungeon, when its walls stand between it and there: true if it went
  function roundTo(m, x, y, z, dt) {
    if (mazeStruck(m.x, m.y + 1.2, m.z, x, y, z) === null) return false; const w = mazeWay(m.x, m.z, x, z); if (!w) return false;
    const ex = w[0] - m.x, ez = w[1] - m.z, d = hypot(ex, ez) || 1; turn(m, ex, ez, dt, 1.5); go(m, m.x + ex / d * m.speed * dt, m.z + ez / d * m.speed * dt); return true;
  }
  // the walls of a capital or a dungeon: nobody sees, strikes or shoots through them, nor beats them down
  const barred = (ax, ay, az, bx, by, bz) => { const c = cityAt(ax, az, 2) || cityAt(bx, bz, 2) || outpostAt(ax, az, 2) || outpostAt(bx, bz, 2); return (!!c && cityBars(c, ax, ay, az, bx, by, bz, gates(c))) || mazeStruck(ax, ay, az, bx, by, bz) !== null; };
  const bash = (m, b) => { if (m.special === 'bursts') { onBatter(b, m.dmg * SIEGE * 2, 'acid', m.name); m.fuse = 0; return; } onBatter(b, m.dmg * (m.role === 'brute' || m.special ? SIEGE : 1), m.atk, m.name); playSfx('build', 1.6, [m.x, m.y + 1, m.z]); m.atkT = m.cd; m.swingT = m.swingDur = 0.42; };
  const shelter = (m, px, py, pz) => { const list = buildings(); return list.length ? between(list, m.x, m.y + 1.2, m.z, px, py - 0.3, pz) : null; };

  // ---- the tricks of the third ring's own (foes.js). True: that is all it does this step
  const motes = [], puffs = [], thuds = []; // points of light to draw: { x, y, z, sz, mat }; bursts; heavy death impacts
  const lens = (m) => [m.x + sin(m.yaw) * 0.75 * m.scale, m.y + 1.62 * m.scale, m.z + cos(m.yaw) * 0.75 * m.scale];
  const line = (from, a, long, n, sz, run = 0) => { for (let k = 0; k < n; k++) { const s = (k + 1 - run) / n * long; motes.push({ x: from[0] + a.x * s, y: from[1] + a.y * s, z: from[2] + a.z * s, sz, mat: 20 }); } };
  function burst(m, px, py, pz, canAggro) {
    m.hp = 0; m.dead = true; m.gone = true; puffs.push({ x: m.x, y: m.y + 0.6, z: m.z, t: 0 }); playSfx('erupt', 1.5, [m.x, m.y + 0.5, m.z]);
    const d = burstDmg(m.dmg, hypot(px - m.x, py - 0.9 - m.y, pz - m.z)); if (d > 0 && canAggro && !shelter(m, px, py, pz) && cover(m.x, m.y + 0.8, m.z, px, py - 0.3, pz) === null && !barred(m.x, m.y + 0.8, m.z, px, py, pz)) { hit(round(d), m.atk, `${m.name} burst over you!`, m, { heavy: true }); flash(1); }
    for (const q of dynMobs) if (!q.dead && q !== m) { const e = burstDmg(m.dmg, hypot(q.x - m.x, q.y - m.y, q.z - m.z)) * BURST.friends; if (e <= 0) continue; if (q.special === 'bursts') q.fuse = min(q.fuse ?? 9, 0.2); else if ((q.hp -= e * (q.guard ?? 1)) <= 0) { if (q.part) q.hp = 1; else { q.hp = 0; if (onKill) onKill(q); else q.dead = true; } } }
  }
  // one of the great fliers coming down on you out of the sky (flight.js). True: that is all it does this step
  function swoops(m, dt, px, py, pz, vx, vz, canAggro) {
    const dx = px - m.x, dz = pz - m.z, d = hypot(dx, dz) || 1, at = [m.x, m.y + 1, m.z], may = canAggro && !m.raid && !m.apart && !(m.spawnerId && !/^(spw|sol):/.test(m.spawnerId)) && !shelter(m, px, py, pz) && !barred(m.x, m.y + 1.4, m.z, px, py, pz);
    const did = stepSwoop(m, dt, { d, dx, dz, vx, vz, y: py - 1.7 + 1.15 - 0.8 * m.scale, may }), s = m.swoop; if (!did) return false; if (did === 'done') { m.atkT = max(m.atkT, 0.8); return true; }
    if (did === 'cries') playSfx('shriek', 1.5, at); else if (did === 'dives') playSfx('swing', 1.4, at);
    if (s.st === 'rise') { turn(m, dx, dz, dt); const k = clamp((SWOOP.off - d) / 3, -0.6, 1) * m.speed * dt; go(m, m.x - dx / d * k, m.z - dz / d * k); return true; }
    m.yaw = turnTo(m.yaw, atan2(s.x, s.z), 9 * dt); const step = min(s.left, SWOOP.speed * dt), x = m.x, z = m.z; go(m, x + s.x * step, z + s.z * step); s.left -= step;
    if (!s.hit && d < SWOOP.wide + 0.55 * m.scale && abs(m.y + 0.8 * m.scale - (py - 0.7)) < 1.6 + 0.3 * m.scale && canAggro) { s.hit = true; hit(round(m.dmg * SWOOP.harm), 'slash', `${m.name} swooped down on you!`, m); flash(1); ouch('hit'); }
    if (m.stopped || (step > 0.05 && hypot(m.x - x, m.z - z) < step * 0.3)) s.left = min(s.left, 0); // it has met something
    return true;
  }
  let posed = 0; const poses = new Float32Array(LIVE.slots * LIVE.bones); // of those whose joints are worked out here, this frame, for the end of the shader's table
  const seat = () => (bones && posed < LIVE.slots ? posed++ : -1);
  function trick(m, dt, px, py, pz, canAggro, tNow) {
    const dx = px - m.x, dz = pz - m.z, d = hypot(dx, dz), at = [m.x, m.y + 1, m.z], sees = () => !barred(m.x, m.y + 1.4, m.z, px, py, pz), clear = () => cover(...lens(m), px, py - 0.3, pz) === null;
    if (m.special === 'charges') {
      const did = stepRam(m, dt, dx, dz, abs(py - 1.7 - m.y) < 4 && sees()); if (!did) return false;
      if (did === 'winds') { m.swingT = m.swingDur = RAM.wind; playSfx('steam', 1.2, at); } else if (did === 'runs') playSfx('grind', 1.4, at);
      if (m.run?.left > 0 && did === 'hold') {
        const step = RAM.speed * dt, x = m.x, z = m.z, r = m.run; go(m, x + r.x * step, z + r.z * step); const by = m.stopped;
        if (!r.hit && d < RAM.hits + m.r * 0.5 && abs(py - 1.7 - m.y) < 2.2 && canAggro) { r.hit = true; hit(round(m.dmg * RAM.hurt), m.atk, `${m.name} ran you down!`, m, { heavy: true }); flash(1); ouch('hurt'); }
        if (crashed(m, m.x - x, m.z - z, step)) { if (by) onBatter(by, m.dmg * SIEGE * 2, m.atk, m.name); playSfx('hammer', 1.6, at); }
      }
      return true;
    }
    if (m.special === 'ray') {
      const eye = [px, py - 0.3, pz], from = lens(m), did = stepRay(m, dt, from, eye, sees() && (!!m.aim || clear())); if (!did) return false;
      if (did === 'aims') playSfx('glint', 1.1, at);
      if (did === 'fires') {
        const a = m.shone, far = hypot(px - from[0], py - from[1], pz - from[2]), wall = buildings().length ? between(buildings(), ...from, from[0] + a.x * min(far, RAY.long), from[1] + a.y * min(far, RAY.long), from[2] + a.z * min(far, RAY.long)) : null; m.swingT = m.swingDur = 0.32; playSfx('bolt', 1.4, from);
        if (wall) onBatter(wall, m.dmg, m.atk, m.name); else if (canAggro && sees() && clear() && (onRay(from, a, eye) || onRay(from, a, [px, py - 1, pz]))) { hit(m.dmg, m.atk, `${m.name} burned you!`, m, { heavy: true }); flash(1); ouch('hurt'); }
      } else { const a = m.aim, still = a.t <= RAY.locks; line(from, a, min(d + 2, RAY.long), still ? 34 : 26, still ? 0.1 : 0.055, still ? 0 : (tNow * 1.5) % 1); }
      return true;
    }
    if (m.special === 'raises') {
      const did = stepCall(m, dt, bodies); if (!did) return false;
      if (did === 'calls') { m.swingT = m.swingDur = CALL.lasts; playSfx('whisper', 1.4, at); }
      else if (did === 'broken') { m.swingT = 0; playSfx('moan', 1, at); }
      else if (did === 'hold') { const b = m.call.b.m; for (let k = 0; k < 6; k++) { const a = k * 1.047 + tNow * 3, r = 0.9 - 0.12 * m.call.t; motes.push({ x: b.x + cos(a) * r, y: landY(b) + 0.2 + (1 - m.call.t / CALL.lasts) * 1.6, z: b.z + sin(a) * r, sz: 0.3, mat: 17 }); } }
      else {
        const b = did.m, n = spawnDynMob(b.mobId, b.x, b.z, 3, b.spawnerId, 0); playSfx('dirge', 1, [b.x, b.y + 1, b.z]);
        if (n) { if (b.base !== undefined) { n.base = b.base; n.y = b.base + n.hoverY; } Object.assign(n, { raised: true, maxHp: b.maxHp, hp: round(b.maxHp * CALL.hp), dmg: b.dmg, scale: b.scale, name: `Risen ${b.name.replace(/^\W+/, '')}`, drops: {}, aggro: true, yaw: b.yaw }); }
      }
      return true;
    }
    if (m.special === 'bursts') {
      const did = stepPod(m, dt, hypot(dx, py - 0.9 - m.y, dz)); if (!did) return false;
      if (did === 'swells') playSfx('hiss', 1.4, at); else if (did === 'bursts') burst(m, px, py, pz, canAggro); return true;
    }
    return false;
  }
  const landY = (m) => m.base ?? landH(m.x, m.z);

  // does a trunk or a boulder hide you from one that shoots? It looks a few times a second; and when it has you in sight again it must take aim
  function hidden(m, dt, px, py, pz) {
    if ((m.looks = (m.looks ?? 0) - dt) > 0) return m.blind; m.looks = 0.2; const was = m.blind;
    m.blind = cover(m.x, m.y + 1.25 * m.scale, m.z, px, py - 0.15, pz) !== null; if (was && !m.blind) { m.atkT = max(m.atkT, AIMS); m.rangedCd = max(m.rangedCd || 0, AIMS); }
    return m.blind;
  }

  // a shot at a rival, or at an animal of yours that bit it
  function shootAt(m, foe, d) {
    const y = m.y + 1.25 * m.scale, dy = (foe.y ?? landH(foe.x, foe.z)) + 0.7 - y, l = hypot(d, dy) || 1, k = 23 / l;
    enemyBolts.push({ x: m.x, y, z: m.z, vx: (foe.x - m.x) * k, vy: dy * k, vz: (foe.z - m.z) * k, dmg: max(4, round(m.dmg)), dmgType: m.bolt, life: 2.4, src: m.name, by: m });
    m.atkT = m.cd; m.swingT = m.swingDur = 0.32; kicks(m);
  }
  // one of another side in the way of a shot (checks along the frame's segment so fast bolts do not tunnel)
  const nearSeg = (x0, y0, z0, dx, dy, dz, l2, qx, qy, qz, r, h) => {
    const t = l2 > 1e-6 ? clamp(((qx - x0) * dx + (qy + h * 0.5 - y0) * dy + (qz - z0) * dz) / l2, 0, 1) : 1;
    const x = x0 + dx * t, y = y0 + dy * t, z = z0 + dz * t;
    return hypot(qx - x, qz - z) < r && y > qy - 0.4 && y < qy + h + 0.6;
  };
  const inWay = (eb, x0, y0, z0) => {
    const dx = eb.x - x0, dy = eb.y - y0, dz = eb.z - z0, l2 = dx * dx + dy * dy + dz * dz;
    return dynMobs.find((q) => q !== eb.by && !q.dead && q.hp > 0 && !q.hidden && nearSeg(x0, y0, z0, dx, dy, dz, l2, q.x, q.y, q.z, max(0.7, q.r * 0.9), q.h || 1.2) && rivals(eb.by, q))
      || wilds.find((w) => !w.dead && nearSeg(x0, y0, z0, dx, dy, dz, l2, w.x, w.y, w.z, 0.9, 1.2) && rivals(eb.by, w.wild));
  };

  // one that steals up behind you (ambush.js, which counts headings from x towards z)
  const FACE = [1, 0], SPEED = [0, 0];
  function stalk(m, dt, px, py, pz, d, bold) {
    m.post ||= [m.x, m.z]; const a = (m.amb ||= { state: 'stalk' }), wall = () => shelter(m, px, py, pz) || barred(m.x, m.y + 1.2, m.z, px, py - 0.3, pz);
    a.x = m.x; a.z = m.z; if (a.yaw === undefined) a.yaw = TAU / 4 - m.yaw;
    const step = (yaw, s) => { a.yaw = yaw; go(m, m.x + cos(yaw) * s, m.z + sin(yaw) * s); a.x = m.x; a.z = m.z; };
    const did = stepAmbush(m, a, { dt, x: px, z: pz, fx: FACE[0], fz: FACE[1], vx: SPEED[0], vz: SPEED[1], bold, level: abs(py - 1.7 - (m.y - m.hoverY)) < 3.5, home: hypot(m.x - m.post[0], m.z - m.post[1]), rnd: Math.random, shut: wall,
      steer: (x, z, s) => step(atan2((z ?? m.post[1]) - m.z, (x ?? m.post[0]) - m.x), min(s, m.speed * 1.15) * dt), leap: (s) => step(a.yaw, s) }, STALKER);
    m.yaw = TAU / 4 - a.yaw;
    if (did === 'growl') { playSfx(WAR[MOB_DEFS[m.mobId].fam] || 'growl', 1.3, [m.x, m.y + 1, m.z]); m.swingT = m.swingDur = STALKER.coil + STALKER.air; }
    else if (did === 'hit') { hit(round(m.dmg * STALKER.hurt), m.atk, `${m.name} sprang on you!`, m); flash(1); ouch('hit'); }
    else if (did === 'home') { m.amb = null; m.aggro = false; m.cowed = STALKER.shy; }
  }

  function spawnDynMob(mobId, x, z, ring = 1, spawnerId = null, forceStars = -1) {
    const def = MOB_DEFS[mobId];
    if (!def || crowd() >= MOST) return null;
    const stars = forceStars >= 0 ? forceStars : rollStars(Math.random(), ring);
    const st = starStats(def, stars, ring);
    const gy = landH(x, z);
    const drops = {};
    for (const [k, v] of Object.entries(def.drops)) drops[k] = v * st.dropMult;
    const m = {
      id: `dm:${dynMobSeq++}`,
      type: 'dynMob',
      mobId,
      kind: mobId,
      name: st.name,
      role: def.role,
      special: def.special || '',
      mesh: def.mesh,
      mat: def.mat,
      seed: def.seed,
      scale: st.scale,
      x, y: gy + (def.hoverY || 0), z,
      yaw: Math.random() * TAU,
      hp: st.maxHp, maxHp: st.maxHp,
      dmg: st.dmg,
      speed: def.speed,
      atkRange: def.atkRange,
      aggroR: def.aggroR,
      cd: def.cd,
      atkT: 0.6 + Math.random() * 0.6,
      atk: def.atk, bolt: def.bolt || def.atk,
      hoverY: def.hoverY || 0,
      r: (BIG[def.mesh] || 0.72) * st.scale,
      creature: CREATURES.includes(def.mesh), cseed: creatureSeed(def.mesh, Math.random()),
      h: (['golem', 'brute', 'briar', 'siege', 'strider', 'loader', 'dragon', 'wyvern', 'chimera', 'colossus', 'archon', 'gatekeeper', 'elder', 'husk', 'reaver', 'lancer', 'caller', 'heliarch', 'wraith', 'gatelord', 'hollow'].includes(def.mesh) ? 2.4 : 1.5) * st.scale,
      drops,
      stars,
      spawnerId,
      aggro: false,
      dead: false,
      strafeDir: Math.random() < 0.5 ? 1 : -1,
      strafeT: 1.8 + Math.random() * 2.5,
      sprintT: 0,
      sprintCd: 2.5 + Math.random() * 3.0,
      jumpY: 0,
      jumpVy: 0,
      jumpCd: 3.0 + Math.random() * 3.5,
      rangedCd: 3.5 + Math.random() * 2.5,
      swingT: 0,
    };
    dynMobs.push(m);
    return m;
  }

  // a whole swarm, in place of the one of that kind a nest would have sent. How many came
  const swarms = new Map(); let swarmSeq = 1;
  function spawnSwarm(from, x, z, ring = 1, spawnerId = null) {
    const S = SWARMS[from], n = swarmSize(ring); if (dynMobs.length - crowd() + n > SWARM.room) return 0;
    const id = swarmSeq++, all = [];
    for (const [sx, sz] of comeOut(n, x, z, Math.random)) {
      if (landH(sx, sz) <= 0.4) continue; const m = spawnDynMob(S.mob, sx, sz, ring, spawnerId, 0); if (!m) break; const first = Object.keys(m.drops)[0];
      m.maxHp = m.hp = max(6, round(m.hp * S.hp)); m.dmg = max(2, round(m.dmg * S.dmg)); m.scale *= S.scale; m.r *= S.scale; m.h = max(0.8, m.h * S.scale); m.hoverY *= 0.75;
      Object.assign(m, { name: S.name, role: 'melee', special: '', clutch: id, k: all.length, aggro: true, xp: SWARM.xp, swarmHp: m.hp, drops: all.length % 3 ? {} : { [first]: 1 } }); all.push(m);
    }
    if (all.length) { swarms.set(id, { kind: S, most: all.length, lost: [] }); playSfx(all[0].hoverY ? 'chitter' : 'skitter', 1.6, [x, landH(x, z) + 1, z]); onSwarm(S); }
    return all.length;
  }
  const crowd = () => { let n = 0; for (const m of dynMobs) if (!m.clutch) n++; return n; };

  function spawnDevSpawner(kind, px, pz, fx, fz) {
    const def = SPAWNER_DEFS[clamp(kind | 0, 0, SPAWNER_DEFS.length - 1)];
    const x = px + fx * 10, z = pz + fz * 10;
    const ring = max(1, cardinalAt(x, z).ring);
    spawnDynMob(def.subtypes[0], x + 2.5, z + 1.5, ring, null, 0);
    spawnDynMob(def.subtypes[def.subtypes.length - 1], x - 2.5, z - 1.5, ring, null, 1);
    return `${def.name} pack spawned near (${round(x)}, ${round(z)})`;
  }

  function alertSpawnerPack(spawnerId) {
    for (const dm of dynMobs) if (!dm.dead && dm.spawnerId === spawnerId) dm.aggro = true;
  }

  function tick({ shaded = () => false, dt: time, tNow, px, py, pz, vx, vz, canAggro, fx = 1, fz = 0, ciP, cjP, chunks, ckey, dark = true, lit = false, lures = [], loud = 1, wades = false, deep = false }) {
    stones = (x, z, r) => stonesBy(chunks, ckey, x, z, r); cover = (...way) => coverOn(chunks, ckey, ...way);
    // 1) Spawner wave ticks & Solitary Roamer activation in nearby chunks
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const ch = chunks.get(ckey(ciP + di, cjP + dj));
      if (!ch) continue;
      if (ch.solitarySpawns) {
        for (const ss of ch.solitarySpawns) {
          if (ss.spawned || (MOB_DEFS[ss.mobId]?.nocturnal && !dark)) continue;
          if (hypot(ss.x - px, ss.z - pz) < 68 && crowd() < MOST) {
            ss.spawned = true;
            const m = spawnDynMob(ss.mobId, ss.x, ss.z, ss.ring || 1, ss.id);
            if (m && ss.calls) crown(m, ss.calls);
            if (m && FOLLOWERS[ss.mobId]) { m.leader = true; for (let k = 0; k < LESSER.n; k++) { const q = spawnDynMob(ss.mobId, ss.x + 3 * (k ? 1 : -1), ss.z + 2, ss.ring || 1, ss.id, 0); if (q) { q.maxHp = q.hp = round(q.hp * LESSER.hp); q.dmg = round(q.dmg * LESSER.dmg); q.scale *= LESSER.scale; Object.assign(q, FOLLOWERS[ss.mobId], { drops: { ...FOLLOWERS[ss.mobId].drops } }); } } }
            if (m && (MOB_DEFS[ss.mobId].nocturnal || ss.part)) m.nest = ss; // goes at dawn, and is back the next night; or left behind, and there again when the player returns
            if (m && ss.part) { m.part = ss.part; m.drops[ss.part] = 1; m.name += ` · bears the ${ITEMS[ss.part].name}`; } // others of its kind roam about, without one
          }
        }
      }
      if (!ch.nodes) continue;
      for (const nd of ch.nodes) {
        if (nd.dead || nd.type !== 'spawner') continue;
        const dSp = hypot(nd.x - px, nd.z - pz);
        if (dSp > 48) continue;
        if (nd.ring >= WARDED.ring && !nd.fell) { // its warden stands before it; left behind, it is there again when you return
          const w = nd.warden; if (w?.dead && !w.left && w.hp <= 0) { nd.fell = true; nd.warden = null; }
          else if (!w || w.left) { const def = SPAWNER_DEFS[nd.spawnerKind], a = atan2(px - nd.x, pz - nd.z); nd.warden = spawnDynMob(def.subtypes[def.subtypes.length - 1], nd.x + sin(a) * 3.4, nd.z + cos(a) * 3.4, nd.ring, nd.id, WARDED.stars); if (nd.warden) { nd.warden.apart = true; nd.warden.name = `Nest-Warden · ${nd.warden.name}`; } }
          nd.guard = nd.warden ? WARDED.guard : 1;
        }
        nd.spawnTimer = (nd.spawnTimer ?? 4) - time; if (nd.swarmT > 0) nd.swarmT -= time;
        if (nd.spawnTimer <= 0) {
          const sdef = SPAWNER_DEFS[nd.spawnerKind] || SPAWNER_DEFS[0];
          let aliveCnt = 0;
          for (const m of dynMobs) if (!m.dead && !m.clutch && m.spawnerId === nd.id) aliveCnt++;
          if (aliveCnt < sdef.maxActive + (nd.ring >= WARDED.ring ? WARDED.more : 0) && crowd() < MOST) {
            const out = nestlings(sdef, nd.ring || 1), subId = out[floor(Math.random() * out.length)];
            if (SWARMS[subId] && !(nd.swarmT > 0) && Math.random() < SWARMS[subId].odds && spawnSwarm(subId, nd.x, nd.z, nd.ring || 1, nd.id)) { nd.swarmT = SWARM.rest; nd.spawnTimer = sdef.interval; continue; }
            const ang = Math.random() * TAU, rad = 3.2 + Math.random() * 3.0;
            const sx = nd.x + cos(ang) * rad, sz = nd.z + sin(ang) * rad;
            if (landH(sx, sz) > 0.4) {
              const spawned = spawnDynMob(subId, sx, sz, nd.ring || 1, nd.id);
              if (spawned && dSp < 28) spawned.aggro = true;
            }
          }
          nd.spawnTimer = sdef.interval * (0.85 + Math.random() * 0.3);
        }
      }
    }

    // those that hunt together: whose turn it is
    if (packs) {
      const by = new Map(), l = hypot(fx, fz) || 1;
      for (const m of dynMobs) if (!m.dead && m.hp > 0 && styleOf(m) === 'pack' && m.spawnerId) { const k = m.spawnerId + m.mobId; if (!by.has(k)) by.set(k, []); by.get(k).push({ m, x: m.x, z: m.z }); }
      for (const [k, all] of by) { const after = all.filter((q) => q.m.aggro && !(q.m.cowed > 0) && !(q.m.foe && q.m.foeT > 0)); if (after.length && packs.step(k, all, after, { x: px, z: pz, fx: fx / l, fz: fz / l }, time)) onBreak(all[0].m); }
    }

    FACE[0] = fx; FACE[1] = fz; SPEED[0] = vx; SPEED[1] = vz;
    if (swarms.size) {
      const byClutch = new Map();
      for (const m of dynMobs) if (m.clutch) { let a = byClutch.get(m.clutch); if (!a) byClutch.set(m.clutch, (a = [])); a.push(m); }
      for (const [id, g] of swarms) {
        const all = byClutch.get(id) || [], live = [], after = []; g.lost = [];
        for (const m of all) { if (m.dead) { if (m.hp <= 0) g.lost.push(m); } else if (m.hp > 0) { live.push(m); if (m.aggro && !(m.stun > 0) && !(m.foe && m.foeT > 0)) after.push(m); } }
        if (!live.length) { swarms.delete(id); continue; }
        if (canAggro && after.length) stepSwarm(g, after, time, { x: px, z: pz, lit, lures, rnd: Math.random, go, gone: (m) => { m.dead = true; m.left = true; },
          bite: (m) => { if (abs(py - 1.7 - (m.y - m.hoverY)) > 2.2 || shelter(m, px, py, pz) || barred(m.x, m.y + 0.5, m.z, px, py - 0.3, pz)) return false; hit(m.dmg, m.atk, `${m.name}s swarm over you!`, m); flash(0.6); playSfx('bite', 0.7, [m.x, m.y, m.z]); m.swingT = m.swingDur = 0.42; return true; } });
      }
    }

    // 2) Update all living dynamic mobs & pack GPU instance buffers
    for (const k of DYN_MOB_KEYS) dynMobBufs[k].n = 0; motes.length = 0; posed = 0;
    for (let i = dynMobs.length - 1; i >= 0; i--) {
      const m = dynMobs[i];
      if (m.dead) {
        if (m.call) drop(m); if (m.special === 'bursts' && m.hp <= 0 && !m.gone) burst(m, px, py, pz, canAggro); // killed: it goes off all the same
        dynMobs.splice(i, 1); if (m.hp <= 0 && !m.gone) { bodies.push(layBody(m, MOB_DEFS[m.mobId]?.fam)); if (bodies.length > MAX_BODIES) bodies.shift(); } // those with life left have only gone away
        continue;
      }
      if (m.reel > 0) m.reel = max(0, m.reel - time); if (m.wind > 0 && (m.stun > 0 || !m.aggro || !canAggro)) m.wind = 0; // put off its blow
      if (m.stun > 0 || !m.aggro || !canAggro) m.again = m.dash = null; if (m.farT > 0) m.farT -= time;
      if ((m.calls || m.braced > 0) && stepBrace(m, time)) { // the master of a complex, half beaten
        const calls = m.calls; m.calls = null; playSfx('klaxon', 1.2, [m.x, m.y + 2, m.z]); onBrace(m);
        calls.forEach((id, k) => { const s = k ? -2.6 : 2.6, x = m.x + cos(m.yaw) * s, z = m.z - sin(m.yaw) * s, clear = !barred(m.x, m.y - m.hoverY + 1.2, m.z, x, m.y - m.hoverY + 1.2, z), q = spawnDynMob(id, clear ? x : m.x, clear ? z : m.z, 3, m.spawnerId, 0); if (q) q.aggro = true; });
      }
      if (m.stun > 0) { m.stun = max(0, m.stun - time); m.atkT = max(m.atkT, 0.3); m.rangedCd = max(m.rangedCd || 0, 0.3); }
      const dt = m.stun > 0 ? 0 : time * paceOf(m); // for one chilled or shocked, time goes slowly
      const dxP = px - m.x, dzP = pz - m.z;
      const dP = hypot(dxP, dzP);
      if (dP > 125) { if (m.nest) m.nest.spawned = false; m.left = true; if (m.call) drop(m); dynMobs.splice(i, 1); continue; }
      flinches(m, m.hadHp ?? m.hp, dxP, dzP); m.hadHp = m.hp;
      const style = styleOf(m); if (m.cowed > 0) { m.cowed -= time; m.aggro = false; } if (style === 'guard') stepGuard(m, time, dP);
      if (style === 'territorial') {
        const did = stepTerritory(m, time, dP, canAggro && !barred(m.x, m.y + 1.4, m.z, px, py, pz));
        if (did === 'warns' || did === 'charges') { playSfx(WAR[MOB_DEFS[m.mobId].fam] || 'growl', did === 'warns' ? 0.9 : 1.4, [m.x, m.y + 1, m.z]); m.swingT = m.swingDur = 0.9; if (did === 'warns') onWarn(m); }
        if (m.warning) m.yaw = turnTo(m.yaw, atan2(dxP, dzP), 4 * dt);
      }
      if (canAggro && !m.aggro && style !== 'territorial' && style !== 'lurker' && !(style === 'buried' && m.lie) && !(m.cowed > 0) && !m.homing && farFrom(dP, py - 1.7, m.y) < (style === 'buried' ? 0 : m.aggroR * loud * (style === 'guard' ? GUARD.sees : 1)) && !barred(m.x, m.y + 1.4, m.z, px, py, pz)) { m.aggro = true; if (style !== 'stalker' && !m.raid && !m.clutch && m.role !== 'swoop' && !m.wince) starts(m, MOB_DEFS[m.mobId].fam, dP, tNow); } // one that steals up on you gives no sign
      if (!canAggro || (m.raid && dP > m.aggroR * 1.6)) m.aggro = false; // raiders go back to what they came for
      if (m.aggro && style !== 'stalker' && losesYou(m, time, dP, deep, m.aggroR * loud)) { m.aggro = false; if (style === 'guard') m.homing = true; } // it has lost you in the grass
      if (m.atkT > 0) m.atkT = max(0, m.atkT - dt);
      if (m.swingT > 0) m.swingT = max(0, m.swingT - dt); else if (!(m.wind > 0)) m.move = null;
      if (m.sprintT > 0) m.sprintT = max(0, m.sprintT - dt);
      if (m.sprintCd > 0) m.sprintCd = max(0, m.sprintCd - dt);
      if (m.jumpCd > 0) m.jumpCd = max(0, m.jumpCd - dt);
      if (m.rangedCd > 0) m.rangedCd = max(0, m.rangedCd - dt);
      m.strafeT = (m.strafeT ?? 2) - dt * (m.blind ? 0.25 : 1); // it keeps to one way round what hides you
      if (m.strafeT <= 0) {
        m.strafeDir = (m.strafeDir || 1) * -1;
        m.strafeT = 2.0 + Math.random() * 2.6;
      }
      if (m.jumpY > 0 || m.jumpVy > 0) {
        m.jumpY += m.jumpVy * dt;
        m.jumpVy -= 17.5 * dt;
        if (m.jumpY <= 0) { m.jumpY = 0; m.jumpVy = 0; }
      }
      const oxM = m.x, ozM = m.z, yawM = m.yaw; m.trod = false;
      if (m.role === 'swoop') {
        const did = stepMoth(m, { dt, px, py, pz, dark, lit, canAggro, landH, lures, sfx: playSfx });
        if (did === 'gone') { m.nest.spawned = false; dynMobs.splice(i, 1); continue; }
        if (did === 'hit' && !shelter(m, px, py, pz) && !barred(m.x, m.y, m.z, px, py, pz)) {
          hit(m.dmg, m.atk, `${m.name} swept down on you!`, m);
          flash(1.0); ouch('hurt');
        }
      } else if (quarry(m, m.x, m.z, dt, 7)) { m.wind = 0; // turned on the animal that bit it (pets.js)
        const ex = m.foe.x - m.x, ez = m.foe.z - m.z, d = hypot(ex, ez) || 1, about = roundTo(m, m.foe.x, m.y + 0.8, m.foe.z, dt); if (!about) turn(m, ex, ez, dt, 1.5);
        const shoots = m.role === 'ranged' && m.foeR && d > 4, wall = m.foeR && m.atkT <= 0 && (shelter(m, m.foe.x, (m.foe.y ?? m.y) + 1.2, m.foe.z) || (shoots && cover(m.x, m.y + 1.25 * m.scale, m.z, m.foe.x, (m.foe.y ?? landH(m.foe.x, m.foe.z)) + 0.7, m.foe.z) !== null));
        if (shoots && d < m.atkRange * 0.8 && !wall) { if (m.atkT <= 0 && !about && !wall) shootAt(m, m.foe, d); }
        else if (d > 1.6 && !about) go(m, m.x + ex / d * m.speed * dt, m.z + ez / d * m.speed * dt);
        if (m.atkT <= 0 && d < 2.8 + (m.foe.r > 0.8 ? m.foe.r - 0.8 : 0) && !about && !wall) { onPet(m.foe, m.dmg, m, m.atk); m.atkT = m.cd; m.swingT = m.swingDur = 0.42; }
      } else if (m.clutch) { if (m.aggro && m.turn) m.yaw = turnTo(m.yaw, atan2(m.turn[0], m.turn[1]), 9 * dt); // it has gone where the swarm goes
      } else if (m.start && m.aggro && !(m.stun > 0)) { turn(m, dxP, dzP, dt); // a moment to take it in
      } else if (style === 'buried' && !(m.stun > 0) && (() => { // under the ground, or on its way in or out
        const did = stepBuried(m, dt, { d: dP, x: px, z: pz, vx, vz, bold: canAggro && !barred(m.x, m.y + 1.2, m.z, px, py, pz), rnd: Math.random, go: (x, z) => go(m, m.x + x, m.z + z) }), at = [m.x, m.y + 0.5, m.z];
        if (did === 'rises') { playSfx(BURIED[m.mobId].bites ? 'hiss' : 'grind', 1.4, at); m.swingT = m.swingDur = LIE.rise + LIE.dart; } else if (did === 'digs') playSfx('rustle', 0.8, at);
        else if (did === 'hit' && abs(py - 1.7 - m.y) < 2.5 && !shelter(m, px, py, pz)) { hit(round(m.dmg * LIE.hurt), m.atk, `${m.name} struck from the ground!`, m); flash(1); ouch('hit'); }
        return did !== 'fight';
      })()) { // nothing else this step
      } else if (style === 'lurker' && !(m.stun > 0)) {
        const was = m.lurk?.state, did = stepLurker(m, dt, { d: dP, x: px, z: pz, vx, vz, wades, loud, bold: canAggro && farFrom(dP, py - 1.7, m.y) < 30 && !barred(m.x, m.y + 1, m.z, px, py, pz), rnd: Math.random, go: (x, z) => go(m, m.x + x, m.z + z), deep: (x, z) => { const w = waterAt(x, z); return w ? w.level - groundH(x, z) : 0; } }), at = [m.x, m.y + 0.6, m.z], st = m.lurk.state;
        if (did === 'comes') playSfx('bellow', 0.8, at); else if (did === 'gapes') playSfx('hiss', 1.5, at); else if (did === 'strikes') playSfx('lunge', 1.3, at); else if (did === 'sinks') playSfx('plop', 1.2, at);
        else if (did === 'hit' && abs(py - 1.7 - m.y) < 2.2 && !shelter(m, px, py, pz)) { hit(m.dmg, m.atk, `${m.name} took hold of you!`, m, { heavy: true }); flash(1); ouch('hit'); }
        if (st === 'gape' && was !== 'gape') m.swingT = m.swingDur = (m.lurk.t + 0.36) / 0.44; // its jaws are at their widest as it throws itself forward
      } else if (style === 'stalker' && m.aggro && !(m.stun > 0) && m.hp > m.maxHp * 0.5 && dP > 0.1) { stalk(m, dt, px, py, pz, dP, canAggro); // badly hurt, it fights as others do
      } else if (flies(m) && !(m.stun > 0) && !(m.cowed > 0) && swoops(m, dt, px, py, pz, vx, vz, canAggro)) { m.wind = 0; // on its way down
      } else if (m.special && !(m.stun > 0) && trick(m, dt, px, py, pz, canAggro, tNow)) { // busy with it
      } else if (m.aggro && dP > 0.1 && roundTo(m, px, py, pz, dt)) { // it comes round by the passages
      } else if (m.aggro && dP > 0.1) {
        const nx = dxP / dP, nz = dzP / dP;
        const tx = -nz * (m.strafeDir || 1), tz = nx * (m.strafeDir || 1);
        m.yaw = m.special === 'shield' || m.special === 'mirror' ? turnTo(m.yaw, atan2(nx, nz), SHIELD.turn * dt) : m.yaw; // one behind a shield turns slowly: go round it
        if (m.special !== 'shield' && m.special !== 'mirror') turn(m, nx, nz, dt, (m.dash ? 0 : m.wind > 0 ? FACES.wind * (m.move?.turn ?? 1) : 1) * (1 + min(1, (m.lost || 0) * FACES.spurs)));
        const square = facing(m, nx, nz); m.lost = square < FACES.starts ? (m.lost || 0) + dt : max(0, (m.lost || 0) - dt * 0.3);
        const aims = square > 0.5, W = wayOf(m, MOB_DEFS[m.mobId].fam, style), shoots = m.role === 'ranged' || m.role === 'healer', blind = (shoots || dP > 8) && dP < 45 && hidden(m, dt, px, py, pz); // blind: it comes round until it sees you
        const [wk, ws] = W ? stepWay(m, W, dt, { d: dP, square, seen: -(fx * nx + fz * nz) / (hypot(fx, fz) || 1), shoots }) : [1, 0];
        const fireBolt = (spd, dmgMul = 1.0, spread = 0) => {
          const bx = m.x, by = m.y + 1.25 * m.scale, bz = m.z;
          const tFlight = clamp(dP / spd, 0.18, 1.35);
          let aimX = px + vx * tFlight * 0.45 - bx;
          const aimY = (py - 0.15) - by;
          let aimZ = pz + vz * tFlight * 0.45 - bz;
          if (spread !== 0) {
            const cs = cos(spread), sn = sin(spread);
            const rx = aimX * cs - aimZ * sn, rz = aimX * sn + aimZ * cs;
            aimX = rx; aimZ = rz;
          }
          const len = max(0.1, hypot(aimX, aimY, aimZ)), lob = lookOf(m.bolt, m) === 'shell' ? LOB : 0;
          enemyBolts.push({
            x: bx, y: by, z: bz,
            vx: (aimX / len) * spd, vy: (aimY / len) * spd + lob * len / spd / 2, vz: (aimZ / len) * spd, grav: lob, // lobbed, it comes down where the straight shot would, and as soon
            dmg: max(4, round(m.dmg * dmgMul)), dmgType: m.bolt, life: 2.4, src: m.name,
            by: m,
          });
          if (m.role === 'ranged' || m.role === 'healer') { m.swingT = m.swingDur = 0.32; kicks(m); } else kicks(m, true); // a shot from one that strikes is not to be taken for a blow
        };
        if ((m.special === 'regen' || m.special === 'regen5') && m.hp < m.maxHp && !has(m, 'poison')) {
          m.hp = min(m.maxHp, m.hp + (m.special === 'regen5' ? 18 : 10) * dt);
        }
        if (m.role === 'healer') {
          let hurt = null, lowPct = 0.85;
          for (const ally of dynMobs) {
            if (ally.dead || ally === m || !allies(ally, m)) continue;
            if (ally.hp / ally.maxHp < lowPct && hypot(ally.x - m.x, ally.z - m.z) < 18) {
              lowPct = ally.hp / ally.maxHp; hurt = ally;
            }
          }
          const k = style === 'skirmisher' && !blind ? skirt(m, dt, dP) : null, radMove = k ? -k.away * k.pace : (dP > 15 ? 0.85 : dP < 8 ? -0.65 : 0.0) * wk, side = k ? k.side * k.pace : blind ? 1 : 0.65 * wk;
          tread(m, m.x + (nx * radMove + tx * side) * m.speed * dt, m.z + (nz * radMove + tz * side) * m.speed * dt, dt);
          if (hurt && m.atkT <= 0) {
            for (const a of m.special === 'aura' ? dynMobs.filter((q) => !q.dead && allies(q, m) && hypot(q.x - m.x, q.z - m.z) < 14) : [hurt]) a.hp = min(a.maxHp, a.hp + round(min(a.maxHp, 700) * (m.special === 'aura' ? 0.14 : 0.22)));
            m.atkT = m.cd;
          } else if (m.atkT <= 0 && dP <= m.atkRange && aims && !blind) {
            fireBolt(21, 0.9);
            m.atkT = m.cd;
          }
        } else if (m.role === 'ranged') {
          const k = style === 'skirmisher' && !blind ? skirt(m, dt, dP) : null, wing = !blind && style === 'pack' && m.order?.go === 'round'; // on the wing, waiting its turn to shoot
          const radMove = k ? -k.away * k.pace : (dP > m.atkRange * 0.85 ? 0.9 : dP < 7.5 ? -0.75 : 0.0) * wk, side = k ? k.side * k.pace : blind ? 1 : 0.72 * wk;
          if (wing) { const ex = px + (m.order.x - px) * WING - m.x, ez = pz + (m.order.z - pz) * WING - m.z, d = hypot(ex, ez) || 1, s = min(m.speed, 1 + d * 1.5) * dt; if (d > 0.6) tread(m, m.x + ex / d * s, m.z + ez / d * s, dt); }
          else tread(m, m.x + (nx * radMove + tx * side) * m.speed * dt, m.z + (nz * radMove + tz * side) * m.speed * dt, dt);
          if (!wing && !(k && !k.fires)) m.landed = m.atkT <= 0 && dP <= m.atkRange ? true : m.landed;
          if (!wing && !(k && !k.fires) && dP <= m.atkRange && m.atkT <= 0 && aims && !blind && m.special !== 'ray') {
            if (m.special === 'tribeam5') {
              for (const ang of [-0.22, -0.11, 0, 0.11, 0.22]) fireBolt(28, 0.72, ang);
            } else if (m.special === 'tribeam') {
              fireBolt(26, 0.72, -0.11); fireBolt(26, 0.85, 0); fireBolt(26, 0.72, 0.11);
            } else {
              fireBolt(23, 1.0);
            }
            m.atkT = m.cd;
          }
        } else if (style === 'pack' && m.order?.go === 'round' && !(m.wind > 0) && !m.dash) { // it is another's turn
          const ex = m.order.x - m.x, ez = m.order.z - m.z, d = hypot(ex, ez) || 1;
          if (d > 0.6) tread(m, m.x + ex / d * min(m.speed, 1.5 + d * 1.5) * dt, m.z + ez / d * min(m.speed, 1.5 + d * 1.5) * dt, dt);
        } else {
          if (!W && dP > 7.5 && dP < 24 && m.sprintCd <= 0) {
            m.sprintT = 1.45;
            m.sprintCd = 5.0 + Math.random() * 3.0;
          }
          if (m.hoverY === 0 && m.jumpY <= 0 && dP > 5.0 && dP < 13.5 && m.jumpCd <= 0 && !MOVES[m.mobId]?.leaps && !BEASTS[m.mesh]?.heavy) { // those that pounce do that; and the giants keep their feet on the ground
            m.jumpVy = m.role === 'melee' ? 7.0 : 5.8;
            m.jumpCd = 5.5 + Math.random() * 3.5;
          }
          if (dP >= 9.0 && dP <= 32.0 && m.rangedCd <= 0 && aims && !blind && m.special !== 'shield' && m.special !== 'rises' && m.special !== 'shade' && m.special !== 'burrows' && m.special !== 'charges' && m.special !== 'bursts' && m.mobId !== 'hollow_elder') {
            if (m.special === 'barrage5' || m.special === 'regen5') {
              for (const ang of [-0.24, -0.12, 0, 0.12, 0.24]) fireBolt(24, 0.65, ang);
              m.rangedCd = 3.8;
            } else if (m.special === 'barrage' || m.special === 'regen') {
              fireBolt(22, 0.65, -0.14); fireBolt(23, 0.75, 0); fireBolt(22, 0.65, 0.14);
              m.rangedCd = 4.2;
            } else {
              fireBolt(21, 0.75);
              m.rangedCd = 4.6 + Math.random() * 2.4;
            }
          }
          const near = () => !outOfReach(py - 1.7, m.y, m.scale) && !shelter(m, px, py, pz) && !barred(m.x, m.y + 1.2, m.z, px, py - 0.3, pz);
          const strikes = (v) => { m.landed = true; if (!lands(v, m.atkRange, dP, square) || !near()) return false; hit(round(m.dmg * v.harm), m.atk, `${m.name} ${v.says}!`, m, { heavy: !!v.heavy }); flash(1.0); ouch('hit'); return true; };
          const begins = (far) => { choose(m, dP, far); if (far && !m.move) return false; stepBlow(m, dt); if (m.move?.cue) playSfx(m.move.cue, 1, [m.x, m.y + 1, m.z]); return true; };
          if (m.again && (m.again.t -= dt) <= 0) { if (!strikes(m.again.v)) playSfx('swing', 0.8, [m.x, m.y + 1, m.z]); m.again = null; }
          if (m.dash) { const D = m.dash; D.t -= dt; tread(m, m.x + D.x * D.v.dash * dt, m.z + D.z * D.v.dash * dt, dt); if ((!D.v.leaps || D.t < D.v.lasts * 0.75) && strikes(D.v) || D.t <= 0 || m.stopped) { if (D.v.leaps) m.go = [m.go[0] * 0.3, m.go[1] * 0.3]; m.dash = null; m.atkT = max(m.atkT, 0.9); }
          } else if (m.wind > 0 && m.move) { const v = m.move;
            if (!v.stands && dP > m.atkRange * 0.6) tread(m, m.x + nx * m.speed * BLOW.creep * dt, m.z + nz * m.speed * BLOW.creep * dt, dt);
            if (stepBlow(m, dt) === 'lands') {
              if (v.dash) { m.dash = { v, t: v.lasts, x: sin(m.yaw), z: cos(m.yaw) }; if (v.leaps) { m.go = [m.dash.x * v.dash, m.dash.z * v.dash]; m.jumpY = 0.01; m.jumpVy = v.leaps; m.swingT = 0; playSfx('swing', 1, [m.x, m.y + 1, m.z]); } }
              else { if (v.again) m.again = { v, t: v.again }; if (square <= FACES.lands) m.lost += 1.2; if (!strikes(v)) playSfx('swing', 0.8, [m.x, m.y + 1, m.z]); }
            }
          } else if (m.wind > 0) { // it has drawn back, and the blow falls whether you are still there or not
            if (dP > m.atkRange * 0.6) tread(m, m.x + nx * m.speed * BLOW.creep * dt, m.z + nz * m.speed * BLOW.creep * dt, dt);
            if (stepBlow(m, dt) === 'lands') {
              m.landed = true; if (square <= FACES.lands) m.lost += 1.2; // you were round behind it: it will not be so slow the next time
              if (dP <= m.atkRange * BLOW.reach && square > FACES.lands && !outOfReach(py - 1.7, m.y, m.scale) && !shelter(m, px, py, pz) && !barred(m.x, m.y + 1.2, m.z, px, py - 0.3, pz)) {
                if (m.special === 'slam') hit(round(m.dmg * 1.25), m.atk, `💥 ${m.name} ground-slam!`, m, { heavy: true });
                else hit(m.dmg, m.atk, `${m.name} struck you!`, m);
                flash(1.0); ouch('hit');
              } else playSfx('swing', 0.8, [m.x, m.y + 1, m.z]);
            }
          } else if (dP > m.atkRange * 0.82 && dP < m.atkRange * 2.4 && m.atkT <= 0 && square > 0.9 && !(m.jumpY > 0) && !m.raid && near() && begins(true)) { // from further off than its arm
          } else if (m.again) { // a second is on its way
          } else if (dP > m.atkRange * 0.82) {
            const spdMul = (m.jumpY > 0 ? 1.75 : wk) * (m.sprintT > 0 ? 1.62 : 1.0) * (m.hoverY > 0 ? 1 : FACES.slow + (1 - FACES.slow) * max(0, square));
            const flankW = W ? ws : (dP > 3.2 && dP < 15.0 && m.jumpY <= 0) ? 0.48 : 0.10;
            const mx = nx + tx * flankW, mz = nz + tz * flankW;
            const mLen = max(0.01, hypot(mx, mz));
            const nxP = m.x + (mx / mLen) * m.speed * spdMul * dt;
            const nzP = m.z + (mz / mLen) * m.speed * spdMul * dt;
            tread(m, nxP, nzP, dt);
            if (m.stopped && m.atkT <= 0) bash(m, m.stopped);
          } else if (m.atkT <= 0 && !outOfReach(py - 1.7, m.y, m.scale)) {
            const wall = shelter(m, px, py, pz), shut = !wall && barred(m.x, m.y + 1.2, m.z, px, py - 0.3, pz);
            if (wall) bash(m, wall);
            else if (!shut) { if (square > FACES.starts) begins(false); }
            else { m.atkT = m.cd; m.landed = true; }
          }
        }
      }
      if (m.raid && !m.aggro && !(m.foeT > 0) && m.role !== 'swoop') { // raids.js: at the nearest of the walls
        if ((m.seekT = (m.seekT || 0) - dt) <= 0 || !buildings().includes(m.prey)) { m.seekT = 2; m.prey = target(buildings(), m.raid, m.x, m.z); }
        const b = m.prey, ex = b ? b.x - m.x : 0, ez = b ? b.z - m.z : 0, d = hypot(ex, ez) || 1;
        if (b && !roundTo(m, b.x, m.y + 1.2, b.z, dt)) {
          turn(m, ex, ez, dt); m.stopped = null;
          if (d > 1.3) tread(m, m.x + ex / d * m.speed * dt, m.z + ez / d * m.speed * dt, dt);
          if (m.atkT <= 0 && (m.stopped || d < 2.4)) bash(m, m.stopped || b);
        }
      }
      if (style && !m.aggro && !m.raid && !m.still && !m.part && !(m.foe && m.foeT > 0)) { // going about its own business
        const run = m.cowed > PACK.cowed - PACK.runs, w = run ? [m.x + (m.x - px), m.z + (m.z - pz), 1] : stroll(m, style, dt, (x, z) => landH(x, z) > 0.6);
        if (w) { const ex = w[0] - m.x, ez = w[1] - m.z, d = hypot(ex, ez) || 1; m.yaw = turnTo(m.yaw, atan2(ex, ez), min(3, spinOf(m)) * dt); tread(m, m.x + ex / d * m.speed * w[2] * dt, m.z + ez / d * m.speed * w[2] * dt, dt); }
      }
      if (m.sunk > 0) { if (style !== 'buried' || (m.foe && m.foeT > 0)) m.sunk = max(0, m.sunk - dt * 2.6); } // something else has turned it out
      if (!m.trod && m.go) { if (hypot(m.x - oxM, m.z - ozM) > 1e-4) m.go[0] = m.go[1] = 0; else { const on = coast(m, dt); if (on) go(m, on[0], on[1]); } } // it comes to a stand
      if (m.special === 'shield') m.guard = shieldOf(m.yaw, px - m.x, pz - m.z, m.swingT > 0);
      const moved = stepFeet(m, m.x - oxM, m.z - ozM, dt, !m.creature || m.hoverY > 0 || m.wind > 0 || m.swingT > 0 || m.special === 'shield' || m.special === 'mirror');
      if (m.creature) pace(m, hypot(m.x - oxM, m.z - ozM), turnTo(0, m.yaw - yawM, 9), time);
      const winged = flies(m); if (winged && (m.stun > 0 || !m.aggro)) m.swoop = null;
      const animDt = m.stun > 0 ? 0 : time, slow = paceOf(m);
      if (winged) { // it stands on its place until someone comes too near
        const K = FLIERS[m.mesh], foe = m.foe && m.foeT > 0 ? m.foe : null, perch = !!K.perches && style === 'territorial' && !m.aggro && !foe && !(m.cowed > 0) && !!m.post && hypot(m.x - m.post[0], m.z - m.post[1]) < 1.6;
        const ahead = m.base ?? max(landH(m.x, m.z), perch ? -99 : landH(m.x + (m.x - oxM) / max(time, 0.01) * 0.25, m.z + (m.z - ozM) / max(time, 0.01) * 0.25));
        stepFlight(m, { dt: animDt, slow, dx: m.x - oxM, dz: m.z - ozM, yawD: turnTo(0, m.yaw - yawM, 9), ground: ahead, hover: m.hoverY * (m.aggro && dP < 5 && m.role !== 'ranged' ? 0.7 : 1), look: foe ? [foe.x, m.y, foe.z] : m.aggro || m.warning ? [px, py, pz] : null, perch, warn: perch && !!m.warning });
      } else if (m.lurk) { const bed = groundH(m.x, m.z), w = waterAt(m.x, m.z); m.y = m.base = restsAt(m, bed, w ? w.level : null); m.under = isUnder(m, bed, w ? w.level : null);
      } else if (m.role !== 'swoop') m.y = (m.base ?? landH(m.x, m.z)) + m.hoverY + (m.jumpY || 0) + (m.hoverY > 0 ? bob(m, MOB_DEFS[m.mobId].fam, tNow) : 0) - (m.sunk > 0 ? m.sunk * BURIED[m.mobId].deep * m.scale : 0);
      const walks = paced(m), snake = !walks && slides(m);
      if (walks || snake) {
        const foe = m.foe && m.foeT > 0 ? m.foe : null, went = hypot(m.x - oxM, m.z - ozM), turned = turnTo(0, m.yaw - yawM, 9), look = foe ? [foe.x, (foe.y ?? m.y) + 0.6, foe.z] : m.aggro || m.warning ? [px, py, pz] : null, winds = m.wind > 0 ? drawn(m) : -1, leaps = !!m.move?.leaps && (m.wind > 0 || !!m.dash);
        const threat = !!m.warning && m.swingT > 0, stroke = threat || leaps ? -1 : winds >= 0 ? winds : (m.swingT || 0) > 0 ? min(0.98, 1 - m.swingT / (m.swingDur || 0.42)) : -1;
        if (walks) { const fell = stepBeast(m, { dt: animDt, slow, went, turned, look, blow: stroke, coil: leaps && m.wind > 0 ? min(1, (1 - m.wind / m.windDur) * 2.5) : 0, leaps: m.jumpY > 0, vy: m.jumpVy, high: m.jumpY, warn: !!m.warning, angry: threat, stalks: m.order?.go === 'round' && went < 5 * time });
          if (fell && BEASTS[m.mesh].heavy && dP < 45) playSfx('land', 1.5, [m.x, m.y, m.z]);
        } else { const shoots = m.role === 'ranged', rises = m.lie?.state === 'rise'; stepSnake(m, { dt: animDt, slow, went, turned, look, blow: shoots || rises || m.lie?.state === 'dart' ? (m.lie?.state === 'dart' ? 0.42 : -1) : stroke, spit: shoots ? stroke : m.kick ? m.kick.t / 0.24 : -1, roused: m.aggro || !!m.warning || !!foe, coil: rises ? 1 : 0 }); }
      }
      if (m.bare > 0 && (m.bare -= time) <= 0) m.guard = 1; // its firebox is shut again
      if (m.shone && (m.shone.t -= time) > 0) line(m.shone.from, m.shone, RAY.long, 60, 0.4 * m.shone.t / RAY.shows); else m.shone = null;
      if (m.exposed > 0) m.exposed = max(0, m.exposed - time);
      m.hidden = m.special === 'veil' ? !unveiled(m, tNow, time) : m.special === 'shade' ? shaded(m, tNow) : !!m.under;
      const bSlot = dynMobBufs[m.mesh];
      const felt = react(m, time);
      if (!m.hidden && bSlot && bSlot.n < MAX_DYN_MOBS) {
        const o = bSlot.n * 12;
        let q = qAxis(0, 1, 0, m.yaw + m.twist);
        let lift = 0; const up = winged ? bearing(m, m.fly.on > 0.02 ? [(landH(m.x + 0.8, m.z) - landH(m.x - 0.8, m.z)) / 1.6, (landH(m.x, m.z + 0.8) - landH(m.x, m.z - 0.8)) / 1.6] : null) : null;
        if (up) [q, lift] = up; else if (m.hoverY > 0 && m.role !== 'swoop') { const over = tip(m, MOB_DEFS[m.mobId].fam, m.x - oxM, m.z - ozM, time); if (over) q = qMul(over, q); }
        if (m.role === 'swoop') q = qMul(q, qMul(qAxis(0, 0, 1, m.bank), qAxis(1, 0, 0, m.tilt)));
        else if (m.creature && !m.hoverY && m.base === undefined) { const e = 0.8 * m.scale, k = UPRIGHT.has(m.mesh) ? 0.35 : 1, gx = (landH(m.x + e, m.z) - landH(m.x - e, m.z)) / (2 * e) * k, gz = (landH(m.x, m.z + e) - landH(m.x, m.z - e)) / (2 * e) * k, l = hypot(gx, 1, gz); q = ON_FOUR.has(m.mesh) ? qStand(m.yaw + m.twist, gx, gz) : qMul(qFromY(-gx / l, 1 / l, -gz / l), q); } // stands along the slope
        if (m.reel > 0) q = qMul(q, qAxis(1, 0, 0, -lean(m)));
        else if (m.jumpY > 0 && !walks) q = qMul(q, qAxis(1, 0, 0, clamp(m.jumpVy * -0.045, -0.35, 0.35) * (UPRIGHT.has(m.mesh) ? 0.4 : 1))); // up nose first, and down
        if (felt && !(m.reel > 0)) q = qMul(q, felt[0]);
        if (m.move) { const [over, down] = sway(m.move, m.wind > 0 ? drawn(m) : 1 - m.swingT / m.swingDur); q = qMul(q, qMul(qAxis(0, 1, 0, over), qAxis(1, 0, 0, down))); }
        const blow = m.wind > 0 ? drawn(m) : (m.swingT || 0) > 0 ? min(0.98, 1 - m.swingT / (m.swingDur || 0.42)) : -1, place = winged || walks || snake ? seat() : -1; let animCode = m.role === 'swoop' ? -2 - m.pose : m.creature ? stepCode(m, blow, !!m.move) : blow >= 0 ? -4 - blow : moved ? -3 : -2;
        if (winged) { const shoots = m.role === 'ranged', p = poseOf(m, shoots ? -1 : blow, shoots ? blow : m.kick ? m.kick.t / 0.24 : -1); if (place >= 0) { poses.set(p, place * LIVE.bones); animCode = -8 - place; } }
        let ahead = 0; // how far forward its body is of its feet
        if (place >= 0 && (walks || snake)) { poses.set(walks ? poseBeast(m) : poseSnake(m), place * LIVE.bones); animCode = -8 - place; if (walks) { const [set, up, on] = stanceOf(m); q = qMul(q, set); lift = up; ahead = on; } else { q = qMul(q, qAxis(0, 1, 0, m.limbs.off)); ahead = m.limbs.shift * m.scale; } }
        const head = m.yaw + (m.twist || 0); m.lastQ = q; bSlot.data[o] = m.x + sin(head) * ahead; bSlot.data[o + 1] = m.y + lift + (felt ? felt[1] : 0); bSlot.data[o + 2] = m.z + cos(head) * ahead; bSlot.data[o + 3] = m.scale * (m.swell || 1) * (felt ? felt[2] : 1);
        bSlot.data[o + 4] = q[0]; bSlot.data[o + 5] = q[1]; bSlot.data[o + 6] = q[2]; bSlot.data[o + 7] = q[3];
        bSlot.data[o + 8] = m.creature ? 28 : m.mat; bSlot.data[o + 9] = m.creature ? m.cseed : m.seed; bSlot.data[o + 10] = m.mat === 21 || m.creature ? m.scale : 1; bSlot.data[o + 11] = animCode;
        bSlot.n++;
      }
    }
    for (let i = bodies.length - 1; i >= 0; i--) {
      const b = bodies[i], { m } = b; if (b.gone) { bodies.splice(i, 1); continue; } if (b.held) b.t = min(b.t, b.dur + 0.3); // called: it does not sink
      const at = stepBody(b, time, m.base === undefined ? landH : () => m.base), slot = dynMobBufs[m.mesh];
      if (!at) { bodies.splice(i, 1); continue; }
      if (at.landed && (BEASTS[m.mesh]?.heavy || flies(m) || b.air || m.scale >= 1.35)) {
        playSfx('land', clamp(0.6 + 0.45 * m.scale, 0.7, 1.8), [at.x, at.y, at.z]);
        thuds.push({ x: at.x, y: (b.g ?? at.y) + 0.15, z: at.z, r: 0.9 + 0.9 * m.scale, t: 0 });
      }
      b.at = at; if (!slot || slot.n >= MAX_DYN_MOBS) continue;
      let code = at.code, q = at.q, x = at.x, y = at.y, z = at.z; const own = m.fly || m.limbs;
      if (own?.pose) {
        const place = seat(), u = min(1, b.t / b.dur), k = clamp(u / 0.8, 0, 1), ease = k * k * (3 - 2 * k), left = 1 - ease;
        if (place >= 0) {
          dyingPose(m, ease, poses.subarray(place * LIVE.bones, (place + 1) * LIVE.bones));
          code = -8 - place - 0.9 * u; // fractional part fades emissives out as it dies (wgsl.js)
          if (!b.q0) q = qMul(q, qMul(qAxis(0, 0, 1, (own.roll + (own.rock || 0)) * left), qAxis(1, 0, 0, own.nose * left)));
          if (own.lift) y += own.lift * m.scale * left;
          if (own.shift) { const head = b.yaw; x += sin(head) * own.shift * m.scale * left; z += cos(head) * own.shift * m.scale * left; }
        }
      }
      slot.data.set([x, y, z, m.scale, ...q, m.creature ? 28 : m.mat, m.creature ? m.cseed : m.seed, m.mat === 21 || m.creature ? m.scale : 1, code], slot.n++ * 12);
    }
    if (bones && posed) queue.writeBuffer(bones.buf, bones.at, poses.subarray(0, posed * LIVE.bones));
    for (const k of DYN_MOB_KEYS) {
      if (dynMobBufs[k].n > 0) queue.writeBuffer(dynMobBufs[k].buf, 0, dynMobBufs[k].data.subarray(0, dynMobBufs[k].n * 12));
    }

    for (let i = puffs.length - 1; i >= 0; i--) { const p = puffs[i]; p.t += time; if (p.t > 0.7) { puffs.splice(i, 1); continue; } const r = BURST.reach * (1 - (1 - p.t / 0.7) ** 3); for (let k = 0; k < 14; k++) { const a = k * 2.4, u = ((k * 0.37) % 1) * 0.8; motes.push({ x: p.x + cos(a) * r * (1 - u * 0.4), y: p.y + u * r * 0.6, z: p.z + sin(a) * r * (1 - u * 0.4), sz: 0.7 * (1 - p.t / 0.7), mat: 17 }); } }
    for (let i = thuds.length - 1; i >= 0; i--) { const p = thuds[i]; p.t += time; if (p.t > 0.45) { thuds.splice(i, 1); continue; } const u = p.t / 0.45, r = p.r * (0.3 + 0.7 * u); for (let k = 0; k < 7; k++) { const a = k * 0.9 + p.x; motes.push({ x: p.x + cos(a) * r, y: p.y + u * (1 - u) * 1.4, z: p.z + sin(a) * r, sz: 0.32 * (1 - u), mat: 15 }); } }

    // 3) Advance visible enemy projectiles
    for (let i = enemyBolts.length - 1; i >= 0; i--) {
      const eb = enemyBolts[i];
      const x0 = eb.x, y0 = eb.y, z0 = eb.z, list = buildings();
      eb.x += eb.vx * time; eb.y += eb.vy * time - (eb.grav || 0) * time * time / 2; eb.z += eb.vz * time; eb.life -= time; if (eb.grav) eb.vy -= eb.grav * time;
      const wall = list.length ? between(list, x0, y0, z0, eb.x, eb.y, eb.z) : null;
      if (wall) { onBatter(wall, eb.dmg, eb.dmgType, eb.src); enemyBolts.splice(i, 1); continue; }
      const met = cover(x0, y0, z0, eb.x, eb.y, eb.z), hits = met !== null; if (hits) { eb.x = x0 + (eb.x - x0) * met; eb.y = y0 + (eb.y - y0) * met; eb.z = z0 + (eb.z - z0) * met; }
      const other = eb.by && inWay(eb, x0, y0, z0); if (other) { onPet(other, eb.dmg, eb.by, eb.dmgType); enemyBolts.splice(i, 1); continue; }
      const bdx = eb.x - x0, bdy = eb.y - y0, bdz = eb.z - z0, bl2 = bdx * bdx + bdy * bdy + bdz * bdz;
      const bt = bl2 > 1e-6 ? clamp(((px - x0) * bdx + (py - y0) * bdy + (pz - z0) * bdz) / bl2, 0, 1) : 1;
      if (hypot(x0 + bdx * bt - px, z0 + bdz * bt - pz) < 1.15 && abs(y0 + bdy * bt - py) < 1.35) {
        if (canAggro) {
          hit(eb.dmg, eb.dmgType, `Hit by ${eb.src || 'enemy bolt'}!`, { x: px - eb.vx, z: pz - eb.vz }, { by: eb.by });
          flash(0.85);
          ouch('hit');
        }
        enemyBolts.splice(i, 1);
      } else if (hits) { eb.wall = true; eb.life = 1; playSfx('clack', 0.7, [eb.x, eb.y, eb.z]); enemyBolts.splice(i, 1); // into a trunk or a boulder
      } else if (eb.life <= 0 || eb.y < landH(eb.x, eb.z) || barred(x0, y0, z0, eb.x, eb.y, eb.z)) {
        enemyBolts.splice(i, 1);
      }
    }
  }

  return {
    dynMobs,
    enemyBolts,
    motes,
    bodies,
    dynMobBufs,
    spawnDynMob,
    spawnDevSpawner,
    spawnSwarm,
    alertSpawnerPack,
    tick,
  };
}
