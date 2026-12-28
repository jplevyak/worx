// ============================================================================
// hiding: going low, and into tall grass. What grows about you is worked out from the very clumps that are drawn (coverIn in grass.js)
// ============================================================================
import { clamp, exp, max, mix } from '../engine/math.js';

// low: m the eye sinks; pace: of a walk; bare, deep: how far off you are noticed, of the usual, low on open ground and in the thick of tall grass; still: and if you keep still.
// deepAt: cover from which one that hunts you can lose you; lose: s until it does; near: m within which it never does
export const HIDE = { low: 0.65, pace: 0.45, bare: 0.75, deep: 0.35, still: 0.85, deepAt: 0.6, lose: 4, near: 7 };

export function createHiding() {
  let on = false, sunk = 0, cover = 0, k = 1;
  return {
    get on() { return on; }, get cover() { return on ? cover : 0; }, get k() { return k; }, get sunk() { return sunk * HIDE.low; },
    get deep() { return on && cover >= HIDE.deepAt; }, // may a hunter lose you
    toggle(may) { on = !on && may; return on; },
    // may: on your feet and free to; fast: running, jumping or dodging, which brings you up; grows: how well the grass here covers you, 0..1; v: m/s
    step(dt, may, fast, grows, v) {
      if (!may || fast) on = false;
      cover += (grows - cover) * (1 - exp(-dt * 6)); sunk = clamp(sunk + (on ? dt : -dt) / 0.18, 0, 1);
      k = on ? mix(HIDE.bare, HIDE.deep, cover) * (v < 0.3 ? HIDE.still : 1) : 1;
    },
  };
}

// One that is after you, d m off, while you lie low in deep cover: true once it has lost you. sight: m from which it would notice you now
export function losesYou(m, dt, d, deep, sight) {
  m.lostT = deep && d > max(HIDE.near, sight) ? (m.lostT || 0) + dt : 0; if (m.lostT < HIDE.lose) return false;
  m.lostT = 0; return true;
}
