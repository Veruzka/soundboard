// Song mode: the demo song from our teammate's sampler (Music Sampling Shoes,
// github.com/cassiusp-beep/tui-music-sampling-shoes), split into its parts and single sounds.
// Files are in public/song/ (made with tools/render-song.html). Not tied to movements.

export const SONG_LOOP_SECONDS = 8; // 4 bars at 120 bpm; every loop file is exactly this long

const file = (name) => ({ id: `song/${name}`, url: `song/${name}.wav` });
const loop = (name, label, key) => ({ kind: 'loop', sounds: [file(name)], label, sub: 'loop', key, sync: true, main: true });
const one = (name, label, text) => ({ kind: 'oneshot', sounds: [file(name)], label, text, main: true });

export const SONG_ROWS = [
  {
    id: 'drums', name: 'Drums', board: 'Beat', color: '#ffb547',
    pads: [loop('drums_loop', 'Drums', '1'), one('kick', 'Kick', 'K'), one('snare', 'Snare', 'S'), one('hihat', 'Hi-hat', 'H')],
  },
  {
    id: 'bass', name: 'Bass', board: 'Low notes', color: '#ff8fb8',
    pads: [loop('bass_loop', 'Bass', '2'), ...['A', 'F', 'C', 'G'].map((n) => one(`bass_${n}`, `Bass ${n}`, n))],
  },
  {
    id: 'vocals', name: 'Vocals', board: 'Melody', color: '#8fd3ff',
    pads: [loop('vocals_loop', 'Vocals', '3'), ...['A', 'B', 'C', 'D', 'E', 'G'].map((n) => one(`lead_${n}`, `Note ${n}`, n))],
  },
  {
    id: 'chords', name: 'Chords', board: 'Am · F · C · G', color: '#a6f0a0',
    pads: [loop('chords_loop', 'Chords', '4'), ...['Am', 'F', 'C', 'G'].map((n) => one(`chord_${n}`, `Chord ${n}`, n))],
  },
];
