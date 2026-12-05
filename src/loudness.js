// Makes every sound clearly audible on laptop speakers, once, when it loads.
// The files on disk are not changed.
//
// 1. Bass helper: laptop speakers play almost nothing below ~200 Hz, so a deep thump
//    (e.g. Ambiguous step, ~100% sub-bass) is nearly silent. For bass-heavy sounds we add
//    overtones of that thump; the ear hears them as the same low note ("missing fundamental").
// 2. Even levels: measure what a small speaker would actually play (cut below 150 Hz,
//    loudest 0.4 s) and move each sound toward a common level.

const BASSY = 0.6; // share of energy below 200 Hz that counts as "bass-heavy"
const HARMONIC_MIX = 0.6; // overtone level relative to the bass it comes from
const MAX_BOOST_DB = 24;
const MAX_CUT_DB = -9;
const PEAK_HEADROOM_DB = 10; // peaks may go up to +10 dBFS before the soft clip rounds them off

const KNEE = 0.6; // soft clipping starts here (about -4.4 dBFS)
const CEILING = 0.95; // and never goes past this (about -0.4 dBFS)
export function softClip(x) {
  const a = Math.abs(x);
  if (a <= KNEE) return x;
  const room = CEILING - KNEE;
  return Math.sign(x) * (KNEE + room * Math.tanh((a - KNEE) / room));
}

// 2nd-order filters (RBJ cookbook), run in place on a Float32Array.
function biquad(x, type, f, sr) {
  const w = (2 * Math.PI * f) / sr;
  const al = Math.sin(w) / (2 * Math.SQRT1_2);
  const c = Math.cos(w);
  const a0 = 1 + al;
  const b = type === 'lp' ? [(1 - c) / 2, 1 - c, (1 - c) / 2] : [(1 + c) / 2, -(1 + c), (1 + c) / 2];
  const [b0, b1, b2, a1, a2] = [b[0] / a0, b[1] / a0, b[2] / a0, (-2 * c) / a0, (1 - al) / a0];
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  const y = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) {
    const o = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = o; y[i] = o;
  }
  return y;
}
const filter4 = (x, type, f, sr) => biquad(biquad(x, type, f, sr), type, f, sr);
const energy = (x) => { let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i]; return s; };

function mixdown(buf) {
  const out = new Float32Array(buf.length);
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < d.length; i++) out[i] += d[i] / buf.numberOfChannels;
  }
  return out;
}

// Level of the loudest 0.4 s, as heard on a small speaker (dB re full scale).
function speakerLevelDb(mono, sr) {
  const heard = filter4(mono, 'hp', 150, sr);
  const win = Math.max(1, Math.floor(sr * 0.4));
  const hop = Math.max(1, win >> 2);
  let best = 0, sum = 0;
  for (let i = 0; i < heard.length; i++) {
    sum += heard[i] * heard[i];
    if (i >= win) sum -= heard[i - win] * heard[i - win];
    if (i % hop === 0 || i === heard.length - 1) best = Math.max(best, sum / Math.min(i + 1, win));
  }
  return 10 * Math.log10(best || 1e-12);
}

function peakDb(buf) {
  let p = 0;
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < d.length; i++) p = Math.max(p, Math.abs(d[i]));
  }
  return 20 * Math.log10(p || 1e-12);
}

/** Returns a new AudioBuffer, plus what was done (for the console / testing). */
export function prepare(ctx, buf, targetDb) {
  const sr = buf.sampleRate;
  const out = ctx.createBuffer(buf.numberOfChannels, buf.length, sr);
  for (let c = 0; c < buf.numberOfChannels; c++) out.copyToChannel(buf.getChannelData(c), c);

  let mono = mixdown(buf);
  const total = energy(mono);
  const low = filter4(mono, 'lp', 200, sr);
  const bassShare = total ? energy(low) / total : 0;

  let helper = false;
  if (bassShare > BASSY) {
    // Overtones of the bass: soft-clip (odd) + rectify (even), keep only what speakers can play.
    const lowPeak = low.reduce((m, v) => Math.max(m, Math.abs(v)), 0) || 1;
    const shaped = new Float32Array(low.length);
    for (let i = 0; i < low.length; i++) {
      const v = (low[i] / lowPeak) * 4;
      shaped[i] = Math.tanh(v) + 0.6 * Math.abs(Math.tanh(v));
    }
    const harm = filter4(shaped, 'hp', 180, sr);
    const scale = HARMONIC_MIX * Math.sqrt(energy(low) / (energy(harm) || 1));
    for (let c = 0; c < out.numberOfChannels; c++) {
      const d = out.getChannelData(c);
      for (let i = 0; i < d.length; i++) d[i] += harm[i] * scale;
    }
    mono = mixdown(out);
    helper = true;
  }

  const levelDb = speakerLevelDb(mono, sr);
  const peak = peakDb(out);
  let gainDb = Math.min(MAX_BOOST_DB, Math.max(MAX_CUT_DB, targetDb - levelDb));
  gainDb = Math.min(gainDb, PEAK_HEADROOM_DB - peak);
  const g = 10 ** (gainDb / 20);
  // Gain, then a soft clip: peaks are rounded off smoothly below full scale
  // instead of hard-clipping (crackle) on a loud speaker.
  for (let c = 0; c < out.numberOfChannels; c++) {
    const d = out.getChannelData(c);
    for (let i = 0; i < d.length; i++) d[i] = softClip(d[i] * g);
  }
  return { buffer: out, info: { bassShare: +bassShare.toFixed(2), helper, levelDb: +levelDb.toFixed(1), gainDb: +gainDb.toFixed(1) } };
}
