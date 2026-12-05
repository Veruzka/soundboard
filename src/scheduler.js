// Repeat mode: fires a callback at a steady tempo.
// Look-ahead pattern: a JS timer wakes often and books each beat slightly ahead
// on the audio clock, so timing stays steady even if the page is busy.
import { ctx } from './audio.js';

const LOOKAHEAD_MS = 25;
const SCHEDULE_AHEAD_S = 0.1;

export class Repeater {
  /** onBeat(when, step): schedule the sound for this beat at audio time `when`. */
  constructor(onBeat) {
    this.bpm = 100;
    this.onBeat = onBeat;
    this.timer = null;
  }

  get running() { return this.timer !== null; }

  setTempo(bpm) { this.bpm = Math.max(20, Math.min(300, bpm)); }

  start() {
    if (this.running) return;
    this.step = 0;
    this.nextTime = ctx.currentTime + 0.02;
    this.timer = setInterval(() => this.tick(), LOOKAHEAD_MS);
    this.tick();
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
  }

  tick() {
    while (this.nextTime < ctx.currentTime + SCHEDULE_AHEAD_S) {
      this.onBeat(this.nextTime, this.step);
      this.nextTime += 60 / this.bpm;
      this.step++;
    }
  }
}

/** Calls `when` code at audio time `t` (for lighting a pad in sync with the sound). */
export function atAudioTime(t, fn) {
  setTimeout(fn, Math.max(0, (t - ctx.currentTime) * 1000));
}

// Tap tempo: average the gaps between recent taps.
export function createTapTempo(onTempo) {
  let taps = [];
  return function tap() {
    const now = performance.now();
    if (taps.length && now - taps[taps.length - 1] > 2000) taps = [];
    taps.push(now);
    taps = taps.slice(-6);
    if (taps.length < 2) return;
    const gaps = taps.slice(1).map((t, i) => t - taps[i]);
    onTempo(Math.round(60000 / (gaps.reduce((a, b) => a + b, 0) / gaps.length)));
  };
}
