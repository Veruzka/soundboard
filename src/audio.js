// Low-latency playback: every sound is decoded once into an AudioBuffer,
// then each trigger is a cheap BufferSource started immediately.
export const ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
export const master = ctx.createGain();
master.connect(ctx.destination);

const buffers = new Map(); // id -> AudioBuffer
const voices = new Set(); // every playing voice

// Browsers keep audio locked until a user gesture; resume on the first one.
export function unlockOnFirstGesture() {
  const resume = () => ctx.state !== 'running' && ctx.resume();
  ['pointerdown', 'keydown'].forEach((e) => window.addEventListener(e, resume, { capture: true }));
}

export async function load(sound) {
  if (buffers.has(sound.id)) return buffers.get(sound.id);
  const res = await fetch(sound.url);
  if (!res.ok) throw new Error(`${res.status} ${sound.url}`);
  const buf = await ctx.decodeAudioData(await res.arrayBuffer());
  buffers.set(sound.id, buf);
  return buf;
}

export const getBuffer = (id) => buffers.get(id);

/**
 * Start a sound and return its voice (pass it to stopVoice).
 * when: AudioContext time (default now) · offset: seconds into the file
 * loop: repeat seamlessly · fadeIn: seconds · rate: playback speed
 */
export function play(id, { when = 0, offset = 0, loop = false, fadeIn = 0, rate = 1, volume = 1 } = {}) {
  const buf = buffers.get(id);
  if (!buf) return null;
  const t = Math.max(when, ctx.currentTime);

  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.loop = loop;
  src.playbackRate.value = rate;
  const gain = ctx.createGain();
  if (fadeIn > 0) {
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + fadeIn);
  } else {
    gain.gain.value = volume;
  }
  src.connect(gain).connect(master);

  const voice = { id, src, gain, ended: false };
  voices.add(voice);
  src.onended = () => {
    voice.ended = true;
    voices.delete(voice);
    voice.onended?.();
  };
  src.start(t, Math.min(offset, buf.duration - 0.001));
  return voice;
}

// Short fade instead of a hard stop, so there is no click.
export function stopVoice(voice, fade = 0.04) {
  if (!voice || voice.ended) return;
  const t = ctx.currentTime;
  voice.gain.gain.cancelScheduledValues(t);
  voice.gain.gain.setValueAtTime(voice.gain.gain.value, t);
  voice.gain.gain.linearRampToValueAtTime(0, t + fade);
  try { voice.src.stop(t + fade + 0.01); } catch {}
}

// Change the speed (and pitch) of a playing voice, smoothly.
export function setRate(voice, rate) {
  if (!voice || voice.ended) return;
  voice.src.playbackRate.setTargetAtTime(rate, ctx.currentTime, 0.03);
}

export function stopSound(id) {
  for (const v of voices) if (v.id === id) stopVoice(v);
}

export function stopAll() {
  for (const v of voices) stopVoice(v, 0.08);
}

export function setMasterVolume(v) {
  master.gain.setTargetAtTime(v, ctx.currentTime, 0.02);
}
