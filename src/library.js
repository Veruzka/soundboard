// Turns the file list from sounds.json into the board: worlds (rows) × movements (columns).
// Sorting is by file name, so new files land in the right column without code changes.

export const COLUMNS = [
  { id: 'step', name: 'Step', hint: 'step · tiptoe' },
  { id: 'run', name: 'Run', hint: 'run · rustle' },
  { id: 'jump', name: 'Jump', hint: 'jump · take-off · land' },
  { id: 'kick', name: 'Kick', hint: '' },
  { id: 'feetup', name: 'Feet up', hint: 'slider follows the feet' },
  { id: 'touch', name: 'Touch & pose', hint: 'touch · pose · together' },
  { id: 'ambient', name: 'Ambience', hint: 'background' },
  { id: 'other', name: 'Other', hint: '' },
];

const WORLD_META = {
  '1_ambiguous': { name: 'Ambiguous', board: 'Board 1', note: 'no name said', color: '#fff4c2' },
  '2_jungle': { name: 'Jungle', board: 'Board 2', note: '“These are jungle sounds.”', color: '#ffb547' },
  '3_music': { name: 'Music', board: 'Board 3', note: 'no name said', color: '#ff8fb8' },
};
const FALLBACK_COLORS = ['#9fe0ff', '#c6a2ff', '#a6f0a0'];

// The 5 sounds on each paper board (from the library README), in shape order.
export const SHAPES = ['circle', 'square', 'triangle', 'star', 'wave'];
const MAIN = {
  '1_ambiguous': { 'step.wav': 'circle', 'jump.wav': 'square', 'take-off.wav': 'triangle', 'feet-up.wav': 'star', 'kick.wav': 'wave' },
  '2_jungle': { 'step.wav': 'circle', 'jump.wav': 'square', 'feet-up.wav': 'triangle', 'point-toes.wav': 'star', 'take-off.wav': 'wave' },
  '3_music': { 'seq:step_kid-A': 'circle', 'jump.wav': 'square', 'seq:step_kid-B': 'triangle', 'touch-feet.wav': 'star', 'stand-together_start-beat.wav': 'wave' },
};
// Keyboard: one row of keys per world, one key per shape.
const KEY_ROWS = [['1', '2', '3', '4', '5'], ['q', 'w', 'e', 'r', 't'], ['a', 's', 'd', 'f', 'g']];

// Sounds the README says to loop even though the name has no "_loop".
const FORCE_LOOP = /stand-together/;

function columnFor(name) {
  if (/feet-?up|vine_swoosh/.test(name)) return 'feetup';
  if (/step|tiptoe/.test(name)) return 'step';
  if (/run/.test(name)) return 'run';
  if (/jump|take-off|land/.test(name)) return 'jump';
  if (/kick/.test(name)) return 'kick';
  if (/touch|pose|point-toes|stand-together/.test(name)) return 'touch';
  if (/ambience|rain|twinkles|drone|backtrack/.test(name)) return 'ambient';
  return 'other';
}

function labelFor(base, column) {
  let s = base.replace(/\.[a-z0-9]+$/i, '').replace(/_loop$/, '');
  s = s.replace(/^(tui|jungle|music)_/, '').replace(/^kid([AB])_/, 'kid $1 ');
  if (column === 'feetup') s = s.replace(/^feet-?up_?/, '').replace(/ feetup_?/, ' ') || 'feet up';
  if (column === 'ambient') s = s.replace(/^ambience$/, 'jungle ambience').replace(/^backtrack_/, '');
  s = s.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const DEMO_WORLD = { tui: 'Ambiguous', jungle: 'Jungle', music: 'Music' };
function demoLabel(file) {
  const [world, ...rest] = file.replace(/\.[a-z0-9]+$/i, '').replace(/_demo$/, '').split('_');
  const name = DEMO_WORLD[world] ?? world;
  return `${name.charAt(0).toUpperCase() + name.slice(1)} · ${rest.join(' ')}`;
}

export function buildBoard({ worlds, demos }) {
  const rows = worlds.map((w, wi) => {
    const meta = WORLD_META[w.dir] ?? {
      name: labelFor(w.dir.replace(/^\d+_/, ''), ''),
      board: `Board ${wi + 1}`,
      note: '',
      color: FALLBACK_COLORS[wi % FALLBACK_COLORS.length],
    };
    const main = MAIN[w.dir] ?? {};
    const cells = Object.fromEntries(COLUMNS.map((c) => [c.id, { pads: [], builds: [] }]));
    const sequences = new Map();

    for (const f of w.files) {
      const base = f.path.split('/').pop();
      const lower = base.toLowerCase();
      const sound = { id: `${w.dir}/${f.path}`, url: f.url };

      // step_kid-A_1..5: one pad that plays the next number on each press.
      const seq = lower.match(/^(.*)_(\d+)\.[a-z0-9]+$/);
      if (seq && /step_kid/.test(lower)) {
        const key = seq[1].replace(/kid-([a-z])/, (_, k) => `kid-${k.toUpperCase()}`);
        if (!sequences.has(key)) sequences.set(key, []);
        sequences.get(key).push({ ...sound, n: +seq[2] });
        continue;
      }

      const column = columnFor(lower);
      if (/feetup_build/.test(lower)) {
        cells.feetup.builds.push({ ...sound, label: labelFor(base, 'feetup').replace(/ ?build$/i, '') || 'Build' });
        continue;
      }
      const shape = main[base];
      cells[column].pads.push({
        kind: /_loop\./.test(lower) || FORCE_LOOP.test(lower) ? 'loop' : 'oneshot',
        sounds: [sound],
        label: labelFor(base, column),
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
    // Keyboard keys for the main sounds.
    for (const cell of Object.values(cells)) {
      for (const pad of cell.pads) {
        if (pad.shape) pad.key = KEY_ROWS[wi]?.[SHAPES.indexOf(pad.shape)];
      }
    }
    return { id: w.dir, ...meta, cells };
  });

  const usedColumns = COLUMNS.filter((c) => c.id !== 'other' || rows.some((r) => r.cells.other.pads.length));
  const demoList = demos.map((d) => ({
    url: d.url,
    label: demoLabel(d.path.split('/').pop()),
  }));
  return { columns: usedColumns, rows, demos: demoList };
}
