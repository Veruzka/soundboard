# Superpowers sounds

Drop the Superpowers sounds in this folder. Until it holds audio files, the board shows
silent placeholder pads laid out like the Jungle row.

Names that land in each column (same rules as the other worlds; see `src/library.js`):

| Column | Example file names |
|---|---|
| Step (main ●, key Z) | `step.wav`, which is also used by Step loop |
| Run | `superpowers_run_loop.wav` |
| Jump (main ■ X, ∿ B) | `jump.wav`, `take-off.wav` |
| Kick | `superpowers_kick_a.wav`, `_b`, `_c` |
| Feet up (main ▲ C) | `feet-up.wav`, `superpowers_feetup_build.wav`, `superpowers_feetup_payoff.wav`, `superpowers_feetup_swing_loop.wav` |
| Touch & pose (main ★ V) | `point-toes.wav`, `superpowers_pose_*.wav`, `superpowers_touch_*.wav` |
| Ambience | `superpowers_ambience_loop.wav` |

Main (big) pads come from the `MAIN` list in `src/library.js`; add a `4_superpowers` entry there when the sounds arrive.
Files ending in `_loop` become loop pads.
