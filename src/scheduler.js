// Repeat mode: plays a sequence of sounds at a steady tempo.
// Uses the look-ahead pattern: a JS timer wakes often and books notes slightly
// ahead on the audio clock, so timing stays steady even if the page is busy.
import { ctx, play } from './audio.js';

const LOOKAHEAD_MS = 25;
const SCHEDULE_AHEAD_S = 0.1;

export class Repeater {
  constructor({ onBeat } = {}) {
    this.bpm = 100; // steps per minute
    this.ids = []; // sounds to cycle through (e.g. left foot, right foot)
    this.onBeat = onBeat;
    this.timer = null;
  }

  get running() { return this.timer !== null; }

  setTempo(bpm) { this.bpm = Math.max(20, Math.min(300, bpm)); }
  setSounds(ids) { this.ids = ids.filter(Boolean); }

  start() {
    if (this.running || !this.ids.length) return;
    this.step = 0;
    this.nextTime = ctx.currentTime + 0.03;
    this.timer = setInterval(() => this.tick(), LOOKAHEAD_MS);
    this.tick();
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
  }

  tick() {
    while (this.nextTime < ctx.currentTime + SCHEDULE_AHEAD_S) {
      const id = this.ids[this.step % this.ids.length];
      play(id, { when: this.nextTime });
      if (this.onBeat) {
        const delay = (this.nextTime - ctx.currentTime) * 1000;
        const step = this.step;
        setTimeout(() => this.onBeat(id, step), Math.max(0, delay));
      }
      this.nextTime += 60 / this.bpm;
      this.step++;
    }
  }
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
    const avg = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    onTempo(Math.round(60000 / avg));
  };
}
