// Feet-up slider: the slider position is how far the "build" sound has got.
// Raising the slider plays the build forward until it catches up with the slider,
// a little faster when far behind; stopping holds it quiet; lowering rewinds it.
import { ctx, play, stopVoice, getBuffer } from './audio.js';

const scrubbers = new Set();
let last = 0;

function frame(now) {
  const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
  last = now;
  for (const s of scrubbers) s.tick(dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

export class Scrubber {
  constructor(soundId, onProgress) {
    this.soundId = soundId;
    this.onProgress = onProgress; // (0..1) how far the sound has played
    this.target = 0; // 0..1 slider position
    this.playhead = 0; // seconds
    this.rate = 1;
    this.voice = null;
    scrubbers.add(this);
  }

  setSound(id) { this.reset(); this.soundId = id; }

  setTarget(v) { this.target = Math.max(0, Math.min(1, v)); }

  reset() {
    stopVoice(this.voice);
    this.voice = null;
    this.playhead = 0;
    this.target = 0;
    this.onProgress?.(0);
  }

  pause() {
    stopVoice(this.voice, 0.06);
    this.voice = null;
  }

  tick(dt) {
    const buf = getBuffer(this.soundId);
    if (!buf) return;
    const dur = buf.duration;
    if (this.voice?.ended) this.voice = null;

    const target = this.target * dur;
    const gap = target - this.playhead;

    if (gap > 0.03 && this.playhead < dur - 0.02) {
      // Behind the feet: catch up, faster the further behind (and slightly higher in pitch).
      const rate = 1 + Math.min(0.6, gap * 0.25);
      if (!this.voice) {
        this.voice = play(this.soundId, { offset: this.playhead, fadeIn: 0.03, rate });
      } else {
        this.voice.src.playbackRate.setTargetAtTime(rate, ctx.currentTime, 0.05);
      }
      this.rate = rate;
      this.playhead = Math.min(dur, this.playhead + dt * this.rate);
    } else {
      // Caught up (feet held still) or slider lowered.
      if (this.voice) this.pause();
      if (gap < -0.15) this.playhead = target;
    }
    this.onProgress?.(this.playhead / dur);
  }
}
