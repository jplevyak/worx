// ============================================================================
// A second blow for those most often met: each drawn back for in another way, and met in another way
// ============================================================================
import { TAU, clamp } from '../engine/math.js';

const ease = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
// wind: seconds drawn back; swing: seconds the whole picture of it takes from there; harm: times its usual; arc: how squarely it must face you to land (cosine); turn: times its usual turning as it draws back;
// reach: times its arm; near: closer than so much of its arm it goes over you; from, to: how far off it may begin, in arms; heavy: not to be parried, and half gets by a block; stands: it does not creep on meanwhile
// leaps: it goes through the air, rising at so many m/s, and gathers itself first; again: seconds to a second such blow; dash: m/s, for lasts seconds, straight ahead: it lands on whatever it runs into. odds: how often in place of the usual one
export const MOVES = {
  heavy_loader:  { wind: 0.85, swing: 0.6, harm: 0.95, arc: -0.4, reach: 1.05, odds: 0.45, cue: 'steam', says: 'swept its forks round' },               // step back: going round does not help
  goblin_brute:  { wind: 1.05, swing: 0.7, harm: 1.45, arc: 0.9, turn: 0.15, reach: 1.1, heavy: true, stands: true, odds: 0.4, cue: 'shout', says: 'smashed down on you' }, // step aside
  goblin_grunt:  { wind: 0.3, swing: 0.94, harm: 0.55, arc: 0.5, reach: 1.05, again: 0.3, odds: 0.4, says: 'jabbed you' },                              // keep your guard up after the first
  scrap_jack:    { wind: 0.7, swing: 0.75, harm: 0.95, arc: -1.1, reach: 1.1, odds: 0.4, cue: 'grind', says: 'spun its saw round' },                    // back off
  horned_scarab: { wind: 0.6, swing: 0.8, harm: 1.1, arc: 0.3, turn: 0.1, reach: 0.95, from: 1.1, to: 2.4, dash: 10.5, lasts: 0.55, stands: true, odds: 0.6, cue: 'chitter', says: 'ran you down' }, // sidestep
  // the pounces: they crouch, and spring at where you are as they leave the ground. Sidestep
  alpha_wolf:    { wind: 0.55, swing: 0.8, harm: 1.15, arc: 0.3, turn: 0.45, reach: 0.72, from: 1.25, to: 2.4, dash: 10.5, lasts: 0.55, leaps: 4.4, stands: true, odds: 0.6, cue: 'growl', says: 'sprang on you' },
  ash_hound:     { wind: 0.55, swing: 0.8, harm: 1.15, arc: 0.3, turn: 0.45, reach: 0.72, from: 1.25, to: 2.4, dash: 11, lasts: 0.55, leaps: 4.4, stands: true, odds: 0.6, cue: 'growl', says: 'sprang on you' },
  bramble_lynx:  { wind: 0.5, swing: 0.8, harm: 1.15, arc: 0.3, turn: 0.45, reach: 0.8, from: 1.3, to: 2.4, dash: 11.5, lasts: 0.55, leaps: 4.6, stands: true, odds: 0.7, cue: 'rustle', says: 'sprang on you' },
  rivet_hound:   { wind: 0.5, swing: 0.8, harm: 1.1, arc: 0.3, turn: 0.4, reach: 0.75, from: 1.25, to: 2.4, dash: 10.5, lasts: 0.5, leaps: 4, stands: true, odds: 0.5, cue: 'grind', says: 'sprang on you' },
  war_chimera:   { wind: 0.7, swing: 0.85, harm: 1.15, arc: 0.3, turn: 0.35, reach: 0.75, from: 1.2, to: 2.4, dash: 12, lasts: 0.6, leaps: 5, stands: true, odds: 0.55, cue: 'growl', says: 'sprang on you' },
  briar_brute:   { wind: 0.8, swing: 0.7, harm: 1, arc: 0.7, turn: 0.6, reach: 1.5, near: 0.5, from: 0.65, to: 1.4, stands: true, odds: 0.45, cue: 'rustle', says: 'lashed you' }, // close in, or well away
};
export const REST = [5, 8]; // seconds between two begun from further off than its arm reaches
// how much harm one does in all, for how long it rests after
export const weighs = (v) => v.harm * (v.again ? 2 : 1);
// Which blow it begins, d m off: null, the usual one. far: out of its arm's reach, where only some can begin at all. Never two of them running
export function choose(m, d, far = false, rnd = Math.random) {
  const v = MOVES[m.mobId], R = m.atkRange; m.move = null; if (!v || m.raised) return null;
  if (far && m.farT > 0) return null;
  const can = v.from ? d >= v.from * R && d <= v.to * R : !far; if (!can) { if (!far) m.last = null; return null; }
  if (far) m.farT = REST[0] + (REST[1] - REST[0]) * rnd();
  if ((!far && m.last) || rnd() >= v.odds) { m.last = null; return null; }
  return (m.move = m.last = v);
}
// does it land on one d m off, whom it faces so squarely
export const lands = (v, R, d, square) => d <= R * v.reach && square > v.arc && !(v.near && d < R * v.near);
// how its whole body goes with it, at p, 0 to 1 through the picture: [turn, pitch] in radians
export function sway(v, p) {
  if (v === MOVES.scrap_jack) return [-0.8 * ease(0, 0.3, p) + (TAU + 0.8) * ease(0.3, 0.8, p), 0];
  if (v === MOVES.heavy_loader) return [0.45 * ease(0, 0.3, p) - 1.05 * ease(0.3, 0.5, p) + 0.6 * ease(0.65, 1, p), 0];
  if (v === MOVES.horned_scarab) return [0, 0.14 * ease(0, 0.3, p) * (1 - ease(0.8, 1, p))];
  return [0, 0];
}
