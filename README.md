# Soundboard

A one-page soundboard for a field study. Kids step, run, jump, kick or lift their feet,
and the researcher plays a sound for each movement as it happens.

## Run it

```
npm install
npm run dev
```

Open the address it prints (http://localhost:5173). The first click or key press turns sound on.

## The board

- **Rows are sound worlds** (Ambiguous, Jungle, Music), each with its own colored light.
  **Columns are movements** (Step, Run, Jump, Kick, Feet up, Touch & pose, Ambience).
- **Big black-ringed pads** are the 5 sounds on each paper board, marked with their shape
  (circle, square, triangle, star, wave) and a key. Small pads are the extra sounds from `more_sounds/`.
- **∞ pads loop**: press once to start, again to stop.
- **Kid A / Kid B steps** play the next note on every press (1→5, 1→6), then start again.
- **Feet-up slider**: drag it up as the feet rise. The rise sound plays forward with it, holds when you stop,
  and rewinds when you lower it. **↓ Down** resets it. Music has a Kid A / Kid B switch.
- **Repeat** (L): turn it on, then click a pad to repeat it at the tempo. Click a second pad to alternate
  (left/right foot). Set the tempo with the slider, `[` `]`, or by tapping **Tap** / Space along with the steps.
- **Stop all** (Esc) stops every sound, loop, repeat and demo.

## Keys

| World | ● | ■ | ▲ | ★ | ∿ |
|---|---|---|---|---|---|
| Ambiguous | 1 | 2 | 3 | 4 | 5 |
| Jungle | Q | W | E | R | T |
| Music | A | S | D | F | G |

Space = tap tempo · L = repeat mode · [ ] = tempo · Esc = stop all

## Sounds

The library lives in `public/sounds-by-action/` (one folder per world, `demos/` for listening only).
`npm run dev` rebuilds `public/sounds.json` from the folders, and each sound goes in a column
according to its file name (see `src/library.js`). A new file appears on the board after a reload.
