// Turns the file list from sounds.json into the board: worlds (rows) × movements (columns).
// Sorting is by file name, so new files land in the right column without code changes.

export const COLUMNS = [
  { id: 'step', name: 'Step', hint: 'single step · step loop' },
  { id: 'run', name: 'Run', hint: 'press to start / stop' },
  { id: 'jump', name: 'Jump', hint: 'jump · take-off' },
  { id: 'kick', name: 'Kick', hint: '' },
  { id: 'feetup', name: 'Feet up', hint: 'press to start / stop · speed' },
  { id: 'touch', name: 'Touch & pose', hint: 'touch · pose · together' },
  { id: 'ambient', name: 'Ambience', hint: 'background' },
  { id: 'other', name: 'Other', hint: '' },
];

const WORLD_META = {
  '1_ambiguous': { name: 'Ambiguous', board: 'Board 1', note: 'no name said', color: '#fff4c2' },
  '2_jungle': { name: 'Jungle', board: 'Board 2', note: '“These are jungle sounds.”', color: '#ffb547' },
  '3_music': { name: 'Music', board: 'Board 3', note: 'no name said', color: '#ff8fb8' },
  '4_superpowers': { name: 'Superpowers', board: 'Board 4', note: 'extra theme option', color: '#8fd3ff' },
};

// Rows that exist before their sounds do: shown as silent placeholder pads
// copied from another row's layout. Once the folder has audio files, the real sounds take over.
const PLACEHOLDER_WORLDS = [{ dir: '4_superpowers', template: '2_jungle' }];
const GENERIC_LABEL = { 'Vine swoosh': 'Swoosh', 'Jungle ambience': 'Ambient 1', 'Rain heavy': 'Ambient 2', 'Rain light': 'Ambient 3' };
const FALLBACK_COLORS = ['#9fe0ff', '#c6a2ff', '#a6f0a0'];

// The 5 sounds on each paper board (from the library README), in shape order.
export const SHAPES = ['circle', 'square', 'triangle', 'star', 'wave'];
const MAIN = {
  '1_ambiguous': { 'step.wav': 'circle', 'jump.wav': 'square', 'take-off.wav': 'triangle', 'feet-up.wav': 'star', 'kick.wav': 'wave' },
  '2_jungle': { 'step.wav': 'circle', 'jump.wav': 'square', 'feet-up.wav': 'triangle', 'point-toes.wav': 'star', 'take-off.wav': 'wave' },
  // Superpowers wasn't on the paper-board test; same shapes as Jungle so the row reads the same.
  '4_superpowers': { 'step.wav': 'circle', 'jump.wav': 'square', 'feet-up.wav': 'triangle', 'point-toes.wav': 'star', 'take-off.wav': 'wave' },
  '3_music': { 'seq:step_kid-A': 'circle', 'jump.wav': 'square', 'seq:step_kid-B': 'triangle', 'touch-feet.wav': 'star', 'stand-together_start-beat.wav': 'wave' },
};
// Keyboard: one row of keys per world, one key per shape.
const KEY_ROWS = [['1', '2', '3', '4', '5'], ['q', 'w', 'e', 'r', 't'], ['a', 's', 'd', 'f', 'g'], ['z', 'x', 'c', 'v', 'b']];

// Simplified rows: sounds kept in the folders but not shown on the board.
const HIDE = {
  '1_ambiguous': ['tui_tiptoe_a', 'tui_tiptoe_b', 'tui_tiptoe_c', 'tui_run_start', 'tui_run_stop', 'tui_land_medium', 'tui_kick_b'],
  '2_jungle': [
    'jungle_step_b', 'jungle_step_c', 'jungle_tiptoe_a', 'jungle_tiptoe_b', 'jungle_tiptoe_c',
    'jungle_run_rustle_a', 'jungle_run_rustle_b', 'jungle_run_rustle_c', 'jungle_run_start', 'jungle_run_stop',
    'jungle_land_medium', 'jungle_feetup_stop',
  ],
  '4_superpowers': [
    'tiptoe', 'power_step_b', 'power_step_c', 'power_tiptoe_b', 'power_tiptoe_c',
    'power_run_stop', 'power_run_spark_a', 'power_run_spark_b', 'power_run_spark_c', 'power_feetup_stop',
  ],
};
// How each row behaves. Rows not listed (Music) keep the original board.
//   stepLoop: add a "Step loop" pad + tempo slider · runSpeed: speed slider for Run
//   feetupSpeed: feet-up pads start/stop and share a speed slider (no rise slider)
const MODE = {
  '1_ambiguous': { stepLoop: true, runSpeed: true, feetupSpeed: true },
  '2_jungle': { stepLoop: true, runSpeed: true, feetupSpeed: true },
  '4_superpowers': { stepLoop: true, runSpeed: true, feetupSpeed: true },
};

// Sounds the README says to loop even though the name has no "_loop".
const FORCE_LOOP = /stand-together/;

function columnFor(name) {
  if (/feet-?up|vine_swoosh|swing-feet|hover/.test(name)) return 'feetup';
  if (/step|tiptoe/.test(name)) return 'step';
  if (/run/.test(name)) return 'run';
  if (/jump|take-off|land|hop/.test(name)) return 'jump';
  if (/kick/.test(name)) return 'kick';
  if (/touch|pose|point-toes|stand-together/.test(name)) return 'touch';
  if (/ambience|rain|twinkles|drone|backtrack/.test(name)) return 'ambient';
  return 'other';
}

function labelFor(base, column) {
  let s = base.replace(/\.[a-z0-9]+$/i, '').replace(/_loop$/, '');
  s = s.replace(/^(tui|jungle|music|power)_/, '').replace(/^kid([AB])_/, 'kid $1 ');
  if (column === 'feetup') s = s.replace(/^feet-?up_?/, '').replace(/ feetup_?/, ' ') || 'feet up';
  if (column === 'ambient') s = s.replace(/^backtrack_/, '');
  s = s.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const DEMO_WORLD = { tui: 'Ambiguous', jungle: 'Jungle', music: 'Music', power: 'Superpowers' };
function demoLabel(file) {
  const [world, ...rest] = file.replace(/\.[a-z0-9]+$/i, '').replace(/_demo$/, '').split('_');
  const name = DEMO_WORLD[world] ?? world;
  return `${name.charAt(0).toUpperCase() + name.slice(1)} · ${rest.join(' ')}`;
}

// A silent copy of a row: same pads, controls and shapes, no sounds.
function placeholderRow(template, dir, wi) {
  const cells = {};
  for (const [id, cell] of Object.entries(template.cells)) {
    cells[id] = {
      ...cell,
      builds: [],
      pads: cell.pads.map((p) => ({
        ...p,
        sounds: [],
        placeholder: true,
        label: GENERIC_LABEL[p.label] ?? p.label,
        key: p.shape ? KEY_ROWS[wi]?.[SHAPES.indexOf(p.shape)] : undefined,
      })),
    };
  }
  return { id: dir, ...WORLD_META[dir], mode: MODE[dir] ?? {}, cells, placeholder: true };
}

export function buildBoard({ worlds, demos }) {
  // Add placeholder worlds that have no sounds yet (missing or empty folder).
  worlds = worlds.filter((w) => w.files.length || !PLACEHOLDER_WORLDS.some((p) => p.dir === w.dir));
  const pending = PLACEHOLDER_WORLDS.filter((p) => !worlds.some((w) => w.dir === p.dir));
  const rows = worlds.map((w, wi) => {
    const meta = WORLD_META[w.dir] ?? {
      name: labelFor(w.dir.replace(/^\d+_/, ''), ''),
      board: `Board ${wi + 1}`,
      note: '',
      color: FALLBACK_COLORS[wi % FALLBACK_COLORS.length],
    };
    const main = MAIN[w.dir] ?? {};
    const mode = MODE[w.dir] ?? {};
    const hide = new Set(HIDE[w.dir] ?? []);
    const cells = Object.fromEntries(COLUMNS.map((c) => [c.id, { pads: [], builds: [] }]));
    const sequences = new Map();
    let runIntro = null; // run.wav: speeds up into the run loop

    for (const f of w.files) {
      const base = f.path.split('/').pop();
      const lower = base.toLowerCase();
      if (hide.has(lower.replace(/\.[a-z0-9]+$/, ''))) continue;
      const sound = { id: `${w.dir}/${f.path}`, url: f.url };
      if (lower === 'run.wav' && mode.runSpeed) { runIntro = sound; continue; }

      // step_kid-A_1..5: one pad that plays the next number on each press.
      const seq = lower.match(/^(.*)_(\d+)\.[a-z0-9]+$/);
      if (seq && /step_kid/.test(lower)) {
        const key = seq[1].replace(/kid-([a-z])/, (_, k) => `kid-${k.toUpperCase()}`);
        if (!sequences.has(key)) sequences.set(key, []);
        sequences.get(key).push({ ...sound, n: +seq[2] });
        continue;
      }

      const column = columnFor(lower);
      if (/feetup_build/.test(lower) && !mode.feetupSpeed) {
        cells.feetup.builds.push({ ...sound, label: labelFor(base, 'feetup').replace(/ ?build$/i, '') || 'Build' });
        continue;
      }
      const shape = main[base];
      const isLoop = /_loop\./.test(lower) || FORCE_LOOP.test(lower);
      let label = labelFor(base, column);
      if (/feetup_build/.test(lower)) label = 'Rise';
      cells[column].pads.push({
        // In speed rows every feet-up sound starts/stops on press.
        kind: isLoop ? 'loop' : column === 'feetup' && mode.feetupSpeed ? 'toggle' : 'oneshot',
        sounds: [sound],
        label,
        shape,
        main: Boolean(shape),
      });
    }

    for (const [key, list] of sequences) {
      list.sort((a, b) => a.n - b.n);
      const shape = main[`seq:${key}`];
      const who = key.match(/kid-([A-Z])/)?.[1];
      cells[columnFor(key.toLowerCase())].pads.push({
        kind: 'sequence',
        sounds: list,
        label: who ? `Kid ${who} steps` : labelFor(key, ''),
        sub: `1→${list.length}`,
        shape,
        main: Boolean(shape),
      });
    }

    // Main (paper-board) sounds first, then the rest in name order.
    for (const cell of Object.values(cells)) cell.pads.sort((a, b) => b.main - a.main);

    if (mode.stepLoop) {
      const step = cells.step.pads.find((p) => p.main) ?? cells.step.pads[0];
      if (step) {
        cells.step.pads.push({ kind: 'steploop', sounds: step.sounds, label: 'Step loop', main: false });
        cells.step.control = 'tempo';
      }
    }
    if (mode.runSpeed) cells.run.control = 'speed';
    if (runIntro) {
      const loop = cells.run.pads.find((p) => p.kind === 'loop');
      // One button: the speed-up plays first, then the loop carries on.
      if (loop) Object.assign(loop, { sounds: [loop.sounds[0], runIntro], intro: true, label: 'Run', sub: 'builds up' });
      else cells.run.pads.push({ kind: 'toggle', sounds: [runIntro], label: 'Run', main: false });
    }
    if (mode.feetupSpeed) cells.feetup.control = 'vspeed';
    // Keyboard keys for the main sounds.
    for (const cell of Object.values(cells)) {
      for (const pad of cell.pads) {
        if (pad.shape) pad.key = KEY_ROWS[wi]?.[SHAPES.indexOf(pad.shape)];
      }
    }
    return { id: w.dir, ...meta, mode, cells };
  });

  for (const p of pending) {
    const template = rows.find((r) => r.id === p.template);
    if (template) rows.push(placeholderRow(template, p.dir, rows.length));
  }

  const usedColumns = COLUMNS.filter((c) => c.id !== 'other' || rows.some((r) => r.cells.other.pads.length));
  const demoList = demos.map((d) => ({
    url: d.url,
    label: demoLabel(d.path.split('/').pop()),
  }));
  return { columns: usedColumns, rows, demos: demoList };
}
