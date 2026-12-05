# Soundboard

A one-page soundboard for a field study. Kids step, run, jump, kick or lift their feet,
and the researcher plays a sound for each movement as it happens.

- Every movement category is shown at the same time, with a button for every sound in it
- Sounds are preloaded, so a button plays the moment it's pressed
- Repeat mode with a tempo slider and tap tempo for walking and running
- A slider for feet-up sounds that plays the sound forward as the feet rise

## Run it

```
npm install
npm run dev
```

## Add sounds

Put audio files in `public/sounds/<category>/` (see `public/sounds/README.md`).
`npm run dev` rebuilds `public/sounds.json` from the folders.
