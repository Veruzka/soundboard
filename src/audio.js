// Low-latency playback: every sound is decoded once into an AudioBuffer,
// then each trigger is a cheap BufferSource started immediately.
export const ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
export const master = ctx.createGain();
master.connect(ctx.destination);

const buffers = new Map(); // id -> AudioBuffer
const voices = new Map(); // id -> Set of playing {src, gain}

// Browsers keep audio locked until a user gesture; resume on the first one.
export function unlockOnFirstGesture() {
  const resume = () => ctx.state !== 'running' && ctx.resume();
  ['pointerdown', 'keydown'].forEach((e) => window.addEventListener(e, resume, { capture: true }));
}

export async function load(sound) {
  const res = await fetch(sound.url);
  const buf = await ctx.decodeAudioData(await res.arrayBuffer());
  buffers.set(sound.id, buf);
  return buf;
}

export const getBuffer = (id) => buffers.get(id);

/**
 * Play a sound. `when` is an AudioContext time (for the scheduler); default now.
 * `retrigger`: 'overlap' lets copies stack (footsteps); 'cut' stops the previous copy.
 */
export function play(id, { when = 0, retrigger = 'overlap', volume = 1, rate = 1 } = {}) {
  const buf = buffers.get(id);
  if (!buf) return null;
  if (retrigger === 'cut') stop(id, when);

  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = rate;
  const gain = ctx.createGain();
  gain.gain.value = volume;
  src.connect(gain).connect(master);

  const voice = { src, gain };
  if (!voices.has(id)) voices.set(id, new Set());
  voices.get(id).add(voice);
  src.onended = () => voices.get(id)?.delete(voice);
  src.start(when || ctx.currentTime);
  return voice;
}

// Short fade instead of a hard stop, so there is no click.
export function stop(id, when = 0) {
  const t = Math.max(when, ctx.currentTime);
  for (const { src, gain } of voices.get(id) ?? []) {
    gain.gain.setTargetAtTime(0, t, 0.01);
    try { src.stop(t + 0.06); } catch {}
  }
}

export function stopAll() {
  for (const id of voices.keys()) stop(id);
}

export function setMasterVolume(v) {
  master.gain.setTargetAtTime(v, ctx.currentTime, 0.02);
}
