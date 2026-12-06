# Soundboard

A one-page soundboard for a field study. Kids step, run, jump, kick or lift their feet,
and the researcher plays a sound for each movement as it happens.

## Run it

Online: **https://veruzka.github.io/soundboard/**. It is published to GitHub Pages automatically on every push to `main` (see `.github/workflows/pages.yml`).

```
npm install
npm run dev
```

Open the address it prints (http://localhost:5173). The first click or key press turns sound on.

## The board

- **Rows are sound worlds** (Ambiguous, Jungle, Music, Superpowers), each with its own colored light.
  **Columns are movements** (Step, Run, Jump, Kick, Feet up, Touch & pose, Ambience).
- **Big black-ringed pads** are the 5 sounds on each paper board, marked with their shape
  (circle, square, triangle, star, wave) and a key.
- **∞ pads loop**: press once to start, again to stop.

Ambiguous, Jungle and Superpowers rows (simplified):
- **Step**: *Step* plays one step. *Step loop* (↻) repeats the step until pressed again.
  Set its pace with the Tempo slider (40–200 steps/min) or by tapping **Tap** along with the child's steps.
- **Run**: one pad starts and stops the running loop. *Speed* makes it faster or slower (0.5×–2×, pitch follows).
- **Feet up**: every pad starts and stops on press. The vertical **Speed** slider changes all feet-up
  sounds in that row while they play. Double-click a speed slider to go back to 1×.

Music row (unchanged):
- **Kid A / Kid B steps** play the next note on every press (1→5, 1→6), then start again.
- **Feet-up slider**: drag it up as the feet rise and the rise sound plays forward with it.
  **↓ Down** resets it. The Kid A / Kid B switch picks the sound.

Superpowers row (extra theme, not on the paper-board test):
- Same layout as Jungle. Big pads use Jungle's shapes (step ●, jump ■, feet up ▲, point toes ★, take-off ∿).
- **Run** plays `run.wav` (speeding up into super speed) and then carries on with the run loop until pressed again.

**Stop all** (Esc) stops every sound, loop and demo.

## Song mode

The **Field sounds | Song** switch at the top swaps the whole board. Song mode hides every field sound and shows the demo song from our teammate's sampler, [Music Sampling Shoes](https://github.com/cassiusp-beep/tui-music-sampling-shoes), split into its parts. These pads are not tied to movements. Switching stops all sounds, and the board remembers the last mode.

| Row | Loop (key) | Single sounds |
|---|---|---|
| Drums | Drums (1) | Kick, Snare, Hi-hat |
| Bass | Bass (2) | A, F, C, G |
| Vocals | Vocals (3) | Notes A, B, C, D, E, G |
| Chords | Chords (4) | Am, F, C, G |

- The 4 loops are 8 s long (4 bars at 120 bpm) and stay in time. A loop started later joins at the same spot as the ones already playing.
- The files are in `public/song/`. They were recorded from the teammate's own synthesis code with `tools/render-song.html`: open it with `npm run dev` at `/tools/render-song.html` and press **Render all**.
- **Using a real song instead:** split it locally and for free with Demucs, `uvx demucs -n htdemucs song.mp3`. Then save `drums.wav`, `bass.wav`, `vocals.wav` and `other.wav` as `drums_loop.wav`, `bass_loop.wav`, `vocals_loop.wav` and `chords_loop.wav` in `public/song/`. Trim them to the same length first, so they stay in sync, and set `SONG_LOOP_SECONDS` in `src/song.js` to that length.

## Keys

| World | ● | ■ | ▲ | ★ | ∿ |
|---|---|---|---|---|---|
| Ambiguous | 1 | 2 | 3 | 4 | 5 |
| Jungle | Q | W | E | R | T |
| Music | A | S | D | F | G |
| Superpowers | Z | X | C | V | B |

Esc = stop all

## Loudness

Every sound is made loud enough for playing outdoors when it loads (`src/loudness.js`); the files are not changed.
- **Bass helper:** very bassy sounds (e.g. Ambiguous step, ~100% below 200 Hz) are almost silent on laptop
  speakers. Overtones of the same thump are added, so small speakers can play it.
- **Even levels:** each sound is measured as a small speaker would play it and brought to the same level
  (`TARGET_DB` in `src/main.js`: action sounds −10 dB, loops −12, ambience −15).
- A soft clip and a limiter keep loud peaks and overlapping sounds from crackling.
- Check the levels in the browser console with `__soundboard.loudness()`.

## Sounds

The library lives in `public/sounds-by-action/` (one folder per world, `demos/` for listening only).
`npm run dev` rebuilds `public/sounds.json` from the folders, and each sound goes in a column
according to its file name (see `src/library.js`). A new file appears on the board after a reload.
Sounds hidden from the simplified rows are listed in `HIDE` in `src/library.js`; they stay in the folders.
