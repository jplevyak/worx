// ============================================================================
// How often a picture is drawn: the frame limit, and a word to whoever plays on the wrong graphics chip
// ============================================================================
import { LV, keep, mob } from '../engine/quality.js';

export const LIMITS = [30, 60, 90, 120, 0]; // 0: as often as the screen can show
export const PAUSED = 30; // behind the menu, once there is nothing left to load
export const limitOf = (v, touch = mob) => (v != null && v !== '' && LIMITS.includes(+v) ? +v : touch ? 0 : 120);

// Every how many-th refresh of the screen to draw at. Only whole numbers of them are even to the eye, so it is the nearest rate that is:
// a little over the limit (up to a quarter) only where the next one down would fall well short
export function everyOf(hz, limit) {
  if (!limit || !(hz > limit * 1.03)) return 1;
  const n = Math.floor(hz / limit), over = hz / n;
  return over <= limit * 1.03 || (over <= limit * 1.26 && hz / (n + 1) < limit * 0.82) ? n : n + 1;
}

// due(now, limit) is asked at every refresh, whether or not anything is drawn, and so learns how often they come
export function createPace() {
  const seen = []; let last = 0, drawn = -1e9, tick = 0;
  const every = (limit) => (tick ? everyOf(1000 / tick, limit) : 1);
  return {
    due(now, limit) {
      const d = now - last; last = now;
      if (d > 1 && d < 100 && seen.push(d) >= 60) { // while frames are slow the refreshes seem to be too: then what was learnt before stands
        const m = seen.sort((a, b) => a - b).slice(15, 45).reduce((a, b) => a + b) / 30; seen.length = 0; // the middle half
        if (!tick || m < tick * 0.8) tick = m; else if (m < tick * 1.2) tick += (m - tick) * 0.3;
      }
      const n = every(limit); if (n > 1 && now - drawn < (n - 0.5) * tick) return false;
      drawn = now; return true;
    },
    // what frames take when nothing is slow, in ms, for a limit
    gap: (limit) => tick * every(limit),
    hz: () => (tick ? 1000 / tick : 0),
  };
}

// buttons: one for each of LIMITS. Gives a function that tells the limit
export function initLimit(buttons) {
  let v; try { v = localStorage.vorxFps; } catch {}
  v = limitOf(v);
  const show = () => buttons.forEach((b, i) => { b.className = LIMITS[i] === v ? 'on' : ''; });
  buttons.forEach((b, i) => { b.onclick = () => { v = LIMITS[i]; keep('vorxFps', v); show(); }; });
  show();
  return () => v;
}

// ---------------------------------------------------------------- the wrong graphics chip
// 'soft': drawn by the processor; 'intel': most likely the small chip beside a faster card. A page can ask for the fast one, but on Windows the browser does not listen
export function chipOf(info = {}) {
  const s = `${info.vendor || ''} ${info.architecture || ''} ${info.device || ''} ${info.description || ''}`.toLowerCase();
  if (info.isFallbackAdapter || /swiftshader|basic render|llvmpipe|\bwarp\b/.test(s)) return 'soft';
  return /\bintel\b/.test(s) ? 'intel' : '';
}

export const SLOW = 40, SLOW_FOR = 10; // ms a frame on average, over so many seconds of play
export function createSlow() {
  let t = 0, n = 0;
  return (ms) => { // true once they have been slow all that while
    if (ms > 2000) return false; // the page was hidden
    t += ms; n++; if (t < SLOW_FOR * 1000) return false;
    const slow = t / n > SLOW; t = n = 0; return slow;
  };
}

export function adviceFor(chip, windows) {
  if (chip === 'soft') return ['The game is being drawn without your graphics card', 'In your browser’s settings, under System, turn on graphics acceleration. Then close the browser completely and open it again.'];
  if (!windows) return ['The game is running on Intel graphics', 'If this computer has a faster graphics card as well, set your browser to use it. If not, Low detail should run better.'];
  return ['The game is running on Intel graphics', 'If this computer has a faster graphics card as well: in Windows, open Settings → System → Display → Graphics, and set your browser to High performance. Then close the browser completely, in the background too, and open it again. If not, Low detail should run better.'];
}

// box: the note in the menu, with a heading, a text and two buttons (Low detail, Got it). Once it has been slow the note is there from the start,
// until it is put away or the game runs on something else. tell(ms) for each frame in play; said() when it first has something to say
export function initSlow(box, info, said, windows = /Windows/.test(typeof navigator === 'undefined' ? '' : navigator.userAgent)) {
  const chip = chipOf(info), [head, text] = box.querySelectorAll('b, span'), [low, ok] = box.querySelectorAll('button'), slow = createSlow();
  let was = ''; try { was = localStorage.vorxSlow || ''; } catch {}
  if (was && was !== chip && was !== `${chip}:ok`) { was = ''; keep('vorxSlow', ''); }
  const show = () => { [head.textContent, text.textContent] = adviceFor(chip, windows); low.hidden = LV > 1; box.hidden = false; };
  box.hidden = true; if (chip && was === chip) show();
  low.onclick = () => { keep('vorx', 2); location.reload(); };
  ok.onclick = () => { was = `${chip}:ok`; keep('vorxSlow', was); box.hidden = true; };
  return (ms) => { if (!chip || was || !slow(ms)) return; was = chip; keep('vorxSlow', chip); show(); said(); };
}
