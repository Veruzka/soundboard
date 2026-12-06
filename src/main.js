// One page: worlds are rows, movements are columns, every sound is a pad.
import { ctx, load, loudnessInfo, play, stopVoice, stopSound, stopAll as stopAllAudio, setMasterVolume, setRate, getBuffer, unlockOnFirstGesture } from './audio.js';
import { Repeater, atAudioTime, createTapTempo } from './scheduler.js';
import { Scrubber } from './feetup.js';
import { buildBoard } from './library.js';
import { SONG_ROWS, SONG_LOOP_SECONDS } from './song.js';

const $ = (sel) => document.querySelector(sel);
const el = (tag, cls, html) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html != null) n.innerHTML = html;
  return n;
};

const GLYPH = {
  circle: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/></svg>',
  square: '<svg viewBox="0 0 24 24"><rect x="4.5" y="4.5" width="15" height="15"/></svg>',
  triangle: '<svg viewBox="0 0 24 24"><path d="M12 3.5 21 19.5H3z"/></svg>',
  star: '<svg viewBox="0 0 24 24"><path d="m12 2.8 2.7 6 6.5.6-4.9 4.3 1.5 6.4L12 16.8l-5.8 3.3 1.5-6.4-4.9-4.3 6.5-.6z"/></svg>',
  wave: '<svg viewBox="0 0 24 24"><path d="M2 12c2.5-5 5-5 7.5 0s5 5 7.5 0 3.7-4 5-2" fill="none" stroke-width="2.6" stroke-linecap="round"/></svg>',
};
const COLUMN_WEIGHT = { step: 1.0, run: 0.7, jump: 1.0, kick: 0.8, feetup: 1.9, touch: 1.6, ambient: 0.8, other: 1 };
// Target level per sound on a small speaker (dB). Set loud for playing outdoors:
// action sounds loudest, loops and ambience just under them.
const TARGET_DB = { action: -10, loop: -12, ambient: -15 };
const targetFor = (entry) =>
  entry.column === 'ambient' ? TARGET_DB.ambient : entry.kind === 'loop' ? TARGET_DB.loop : TARGET_DB.action;
const CUT_LONGER_THAN = 1.2; // seconds: longer one-shots restart instead of stacking

unlockOnFirstGesture();

// ---------- state ----------
const entries = []; // every pad
const keyMap = new Map(); // key -> pad entry
const scrubbers = []; // feet-up sliders
const demoAudios = [];
const steploops = []; // step-loop pads (each has its own Repeater)
const songEntries = []; // Song mode pads
const songKeyMap = new Map();
let mode = 'field'; // 'field' | 'song'
let songClock = null; // when the synced song loops started (audio time)

// ---------- triggering ----------
function flash(node, color) {
  if (!node) return;
  node.classList.remove('hit');
  void node.offsetWidth;
  node.classList.add('hit');
  if (color) node.style.setProperty('--glow', color);
}

function trigger(entry, when = 0) {
  if (entry.kind === 'sequence') {
    const sound = entry.sounds[entry.next];
    play(sound.id, { when });
    const shown = entry.next + 1;
    atAudioTime(when, () => (entry.subEl.textContent = `${shown} / ${entry.sounds.length}`));
    entry.next = (entry.next + 1) % entry.sounds.length;
    return;
  }
  const id = entry.sounds[0].id;
  const dur = getBuffer(id)?.duration ?? 0;
  if (dur > CUT_LONGER_THAN) stopSound(id);
  play(id, { when });
}

const rateOf = (entry) => entry.speed?.rate ?? 1;
const isPlaying = (entry) => entry.voice && !entry.voice.ended;

function stopEntry(entry) {
  stopVoice(entry.introVoice, 0.15);
  entry.introVoice = null;
  stopVoice(entry.voice, 0.15);
  entry.voice = null;
  entry.el.classList.remove('on');
}

// Loops and start/stop sounds: press to start, press again to stop.
function toggleVoice(entry, loop) {
  if (isPlaying(entry)) return stopEntry(entry);
  const rate = rateOf(entry);
  let when = 0;
  if (entry.intro) {
    // Play the lead-in first and start the loop exactly when it ends.
    const introId = entry.sounds[1].id;
    entry.introVoice = play(introId, { rate });
    when = ctx.currentTime + (getBuffer(introId)?.duration ?? 0) / rate;
  }
  let offset = 0;
  if (entry.sync) {
    // Song loops share one clock: a loop started later joins at the same spot.
    if (!songEntries.some((e) => e.sync && isPlaying(e))) songClock = ctx.currentTime;
    offset = (ctx.currentTime - songClock) % SONG_LOOP_SECONDS;
  }
  const voice = play(entry.sounds[0].id, { loop, when, offset, fadeIn: entry.intro ? 0 : 0.02, rate });
  if (!voice) return;
  entry.voice = voice;
  voice.onended = () => {
    if (entry.voice === voice) entry.voice = null;
    entry.el.classList.remove('on');
  };
  entry.el.classList.add('on');
}

// Step loop: repeats the single step sound at the tempo of its slider.
function toggleStepLoop(entry) {
  if (entry.repeater.running) {
    entry.repeater.stop();
    entry.el.classList.remove('on');
    return;
  }
  entry.repeater.start();
  entry.el.classList.add('on');
}

function press(entry) {
  if (entry.loading) return;
  if (entry.placeholder) return flash(entry.el); // no sound yet
  if (entry.kind === 'loop') return toggleVoice(entry, true);
  if (entry.kind === 'toggle') return toggleVoice(entry, false);
  if (entry.kind === 'steploop') return toggleStepLoop(entry);
  trigger(entry);
  flash(entry.el);
}

// ---------- stop everything ----------
function stopEverything() {
  steploops.forEach((e) => e.repeater.stop());
  stopAllAudio();
  for (const e of [...entries, ...songEntries]) {
    e.voice = null;
    e.el.classList.remove('on');
  }
  scrubbers.forEach((s) => s.reset());
  demoAudios.forEach((d) => d.stop());
}

// ---------- rendering ----------
function renderPad(pad, row, list = entries, keys = keyMap) {
  const entry = { ...pad, color: row.color, label: pad.label, next: 0, voice: null, loading: true };
  const node = el('button', `pad ${pad.main ? 'main' : 'small'} ${pad.kind} loading${pad.placeholder ? ' placeholder' : ''}`);
  node.type = 'button';
  node.style.setProperty('--world', row.color);
  const title = `${row.name} · ${pad.label}${['loop', 'toggle', 'steploop'].includes(pad.kind) ? ' (press to start / stop)' : ''}${pad.key ? ` · key ${pad.key.toUpperCase()}` : ''}${pad.placeholder ? ' · no sound yet' : ''}`;
  node.title = title;
  node.setAttribute('aria-label', title);
  node.innerHTML = `
    <span class="disc">${pad.shape ? GLYPH[pad.shape] : ''}${pad.text ? `<b class="note">${pad.text}</b>` : ''}${pad.kind === 'loop' ? '<b class="loop-mark">∞</b>' : ''}${pad.kind === 'steploop' ? '<b class="loop-mark">↻</b>' : ''}${pad.key ? `<kbd>${pad.key.toUpperCase()}</kbd>` : ''}</span>
    <span class="label">${pad.label}${pad.sub ? `<small>${pad.sub}</small>` : ''}</span>`;
  entry.el = node;
  entry.subEl = node.querySelector('small');
  node.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    press(entry);
  });
  // Keyboard users (Tab + Enter/Space) still work via click without a pointer.
  node.addEventListener('click', (e) => e.detail === 0 && press(entry));
  if (pad.kind === 'steploop') {
    entry.repeater = new Repeater((when) => {
      play(entry.sounds[0].id, { when });
      atAudioTime(when, () => flash(entry.el));
    });
    steploops.push(entry);
  }
  list.push(entry);
  if (pad.key) keys.set(pad.key, entry);
  return entry;
}

// Speed shared by the pads of one cell; moving it changes sounds already playing.
function makeSpeedGroup(entries) {
  const group = { rate: 1, entries };
  entries.forEach((e) => (e.speed = group));
  group.set = (rate) => {
    group.rate = rate;
    entries.forEach((e) => { setRate(e.voice, rate); setRate(e.introVoice, rate); });
  };
  return group;
}
// Slider position -1..1 maps to 0.5×..2× (the middle is normal speed).
const posToRate = (x) => 2 ** x;
const fmtRate = (r) => `${r.toFixed(2).replace(/0$/, '')}×`;

function speedControl(group) {
  const wrap = el('label', 'ctl', `<span>Speed</span>
    <input class="hfader mini" type="range" min="-1" max="1" step="0.01" value="0" />
    <output>1.0×</output>`);
  const input = wrap.querySelector('input');
  const out = wrap.querySelector('output');
  input.addEventListener('input', () => {
    const r = posToRate(+input.value);
    group.set(r);
    out.textContent = fmtRate(r);
  });
  input.addEventListener('dblclick', () => { input.value = 0; input.dispatchEvent(new Event('input')); });
  input.title = 'Faster / slower (double-click for normal speed)';
  return wrap;
}

function tempoControl(entry) {
  const wrap = el('div', 'ctl tempo-ctl', `<label><span>Tempo</span>
    <input class="hfader mini" type="range" min="40" max="200" step="1" value="100" /></label>
    <output><b>100</b>/min</output>
    <button type="button" class="tap-mini" title="Tap along with the steps to set the tempo">Tap</button>`);
  const input = wrap.querySelector('input');
  const out = wrap.querySelector('b');
  const set = (bpm) => {
    bpm = Math.max(40, Math.min(200, Math.round(bpm)));
    entry.repeater.setTempo(bpm);
    input.value = bpm;
    out.textContent = bpm;
  };
  set(100);
  input.addEventListener('input', () => set(+input.value));
  const tap = createTapTempo(set);
  wrap.querySelector('.tap-mini').addEventListener('pointerdown', (e) => {
    tap();
    flash(e.currentTarget);
  });
  return wrap;
}

// Vertical speed fader for Feet up (same look as the old rise slider).
function vSpeedControl(group, row) {
  const wrap = el('div', 'feetup');
  wrap.style.setProperty('--world', row.color);
  const fader = el('div', 'vfader speed', '<div class="slot"><div class="fill"></div><div class="mid"></div></div><div class="cap"></div>');
  fader.tabIndex = 0;
  fader.setAttribute('role', 'slider');
  fader.setAttribute('aria-label', `${row.name} feet-up speed`);
  fader.title = 'Faster / slower (double-click for normal speed)';
  const fill = fader.querySelector('.fill');
  const cap = fader.querySelector('.cap');
  const out = el('output', 'vspeed-out', '1.0×');
  let pos = 0.5; // 0..1, 0.5 = normal speed
  const setPos = (v) => {
    pos = Math.max(0, Math.min(1, v));
    const r = posToRate(pos * 2 - 1);
    group.set(r);
    cap.style.bottom = `calc(${pos} * (100% - var(--cap-h)))`;
    fill.style.height = `${pos * 100}%`;
    out.textContent = fmtRate(r);
    fader.setAttribute('aria-valuetext', out.textContent);
  };
  setPos(0.5);
  const fromPointer = (e) => {
    const r = fader.getBoundingClientRect();
    setPos(1 - (e.clientY - r.top) / r.height);
  };
  fader.addEventListener('pointerdown', (e) => { fader.setPointerCapture(e.pointerId); fromPointer(e); });
  fader.addEventListener('pointermove', (e) => fader.hasPointerCapture(e.pointerId) && fromPointer(e));
  fader.addEventListener('dblclick', () => setPos(0.5));
  fader.addEventListener('keydown', (e) => {
    const step = { ArrowUp: 0.05, ArrowDown: -0.05 }[e.key];
    if (step == null) return;
    e.preventDefault();
    setPos(pos + step);
  });
  wrap.append(el('div', 'fader-caption plain', 'Speed'), fader, out);
  return wrap;
}

function renderFeetUp(cell, row, container) {
  if (!cell.builds.length) return;
  const wrap = el('div', 'feetup');
  wrap.style.setProperty('--world', row.color);
  const fader = el('div', 'vfader', '<div class="slot"><div class="fill"></div></div><div class="cap"></div>');
  fader.tabIndex = 0;
  fader.setAttribute('role', 'slider');
  fader.setAttribute('aria-label', `${row.name} feet-up slider`);
  const fill = fader.querySelector('.fill');
  const cap = fader.querySelector('.cap');

  const scrub = new Scrubber(cell.builds[0].id, (p) => (fill.style.height = `${p * 100}%`));
  scrubbers.push(scrub);
  const origReset = scrub.reset.bind(scrub);
  const setValue = (v) => {
    v = Math.max(0, Math.min(1, v));
    scrub.setTarget(v);
    cap.style.bottom = `calc(${v} * (100% - var(--cap-h)))`;
    fader.setAttribute('aria-valuenow', Math.round(v * 100));
  };
  scrub.reset = () => { origReset(); setValue(0); };

  const fromPointer = (e) => {
    const r = fader.getBoundingClientRect();
    setValue(1 - (e.clientY - r.top) / r.height);
  };
  fader.addEventListener('pointerdown', (e) => {
    fader.setPointerCapture(e.pointerId);
    fader.classList.add('dragging');
    fromPointer(e);
  });
  fader.addEventListener('pointermove', (e) => fader.hasPointerCapture(e.pointerId) && fromPointer(e));
  fader.addEventListener('pointerup', () => fader.classList.remove('dragging'));
  fader.addEventListener('keydown', (e) => {
    const step = { ArrowUp: 0.05, ArrowDown: -0.05, PageUp: 0.2, PageDown: -0.2 }[e.key];
    if (step == null) return;
    e.preventDefault();
    e.stopPropagation();
    setValue(scrub.target + step);
  });

  const side = el('div', 'feetup-side');
  if (cell.builds.length > 1) {
    const pick = el('div', 'seg');
    cell.builds.forEach((b, i) => {
      const btn = el('button', i === 0 ? 'active' : '', b.label);
      btn.type = 'button';
      btn.addEventListener('pointerdown', () => {
        scrub.setSound(b.id);
        setValue(0);
        pick.querySelectorAll('button').forEach((x) => x.classList.toggle('active', x === btn));
      });
      pick.append(btn);
    });
    side.append(pick);
  } else {
    side.append(el('div', 'fader-caption', 'Rise'));
  }
  const down = el('button', 'feet-down', '↓ down');
  down.type = 'button';
  down.title = 'Feet down: rewind the slider sound to the start';
  down.addEventListener('pointerdown', () => scrub.reset());
  side.append(down);

  wrap.append(fader, side);
  container.append(wrap);
}

function renderBoard(board) {
  const grid = $('#board');
  grid.style.gridTemplateColumns = `var(--label-w) ${board.columns.map((c) => `minmax(0, ${COLUMN_WEIGHT[c.id] ?? 1}fr)`).join(' ')}`;

  grid.append(el('div', 'colhead corner'));
  for (const c of board.columns) {
    grid.append(el('div', `colhead col-${c.id}`, `<h2>${c.name}</h2>${c.hint ? `<span>${c.hint}</span>` : ''}`));
  }

  for (const row of board.rows) {
    const label = el('div', `rowhead${row.placeholder ? ' placeholder' : ''}`, `
      <span class="led" style="--world:${row.color}"></span>
      <div><h3>${row.name}</h3><span>${row.board}</span>${row.note ? `<em>${row.note}</em>` : ''}</div>`);
    grid.append(label);
    for (const c of board.columns) {
      const cell = row.cells[c.id];
      const node = el('div', `cell col-${c.id}`);
      if (c.id === 'feetup' && cell.control !== 'vspeed') renderFeetUp(cell, row, node);
      const pads = el('div', 'pads');
      const cellEntries = cell.pads.map((p) => renderPad(p, row));
      cellEntries.forEach((e) => (e.column = c.id));
      cellEntries.forEach((e) => pads.append(e.el));
      if (cell.control === 'vspeed') node.append(vSpeedControl(makeSpeedGroup(cellEntries), row));
      node.append(pads);
      if (cell.control === 'speed') node.append(speedControl(makeSpeedGroup(cellEntries)));
      if (cell.control === 'tempo') {
        const loop = cellEntries.find((e) => e.kind === 'steploop');
        if (loop) node.append(tempoControl(loop));
      }
      grid.append(node);
    }
  }
}

function renderDemos(demos) {
  const strip = $('#demos');
  if (!demos.length) return strip.remove();
  for (const d of demos) {
    const audio = new Audio(d.url);
    audio.preload = 'none';
    const btn = el('button', 'demo', `<span class="tri"></span><span>${d.label}</span><span class="bar"><i></i></span>`);
    btn.type = 'button';
    const bar = btn.querySelector('.bar i');
    const stop = () => { audio.pause(); audio.currentTime = 0; btn.classList.remove('on'); bar.style.width = '0'; };
    audio.addEventListener('timeupdate', () => (bar.style.width = `${(audio.currentTime / audio.duration) * 100 || 0}%`));
    audio.addEventListener('ended', stop);
    btn.addEventListener('pointerdown', () => {
      if (!audio.paused) return stop();
      demoAudios.forEach((x) => x.stop());
      audio.volume = Math.min(1, +$('#volume').value);
      audio.play();
      btn.classList.add('on');
    });
    demoAudios.push({ stop, audio });
    strip.append(btn);
  }
}

// ---------- Song mode ----------
function renderSongBoard() {
  const grid = $('#song-board');
  for (const row of SONG_ROWS) {
    grid.append(el('div', 'rowhead', `
      <span class="led" style="--world:${row.color}"></span>
      <div><h3>${row.name}</h3><span>${row.board}</span></div>`));
    const cell = el('div', 'cell song-cell');
    const pads = el('div', 'pads');
    row.pads.forEach((p) => pads.append(renderPad(p, row, songEntries, songKeyMap).el));
    cell.append(pads);
    grid.append(cell);
  }
}

let songLoaded = null;
function loadSong() {
  songLoaded ??= (async () => {
    $('#status').textContent = 'Loading song…';
    let failed = 0;
    await Promise.all(songEntries.map(async (e) => {
      await load(e.sounds[0], e.kind === 'loop' ? TARGET_DB.loop : TARGET_DB.action).catch((err) => { failed++; console.warn(err); });
      e.loading = false;
      e.el.classList.remove('loading');
      if (!getBuffer(e.sounds[0].id)) e.el.classList.add('error');
    }));
    return failed ? `${failed} song sound(s) failed to load, see console` : `${songEntries.length} song pads ready`;
  })();
  return songLoaded;
}

let fieldStatus = 'Loading…';
async function setMode(next) {
  if (next === mode && document.body.dataset.mode) return;
  if (document.body.dataset.mode) stopEverything();
  mode = next;
  document.body.dataset.mode = mode;
  localStorage.setItem('soundboard-mode', mode);
  $('#board').hidden = mode !== 'field';
  if ($('#demos')) $('#demos').hidden = mode !== 'field';
  $('#song-board').hidden = mode !== 'song';
  document.querySelectorAll('.mode-switch button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === mode));
  const status = $('#status');
  if (mode === 'song') {
    const text = await loadSong();
    if (mode === 'song') { status.textContent = text; status.classList.toggle('ready', !/failed/.test(text)); }
  } else {
    status.textContent = fieldStatus;
    status.classList.toggle('ready', !/failed|Loading/.test(fieldStatus));
  }
}

// ---------- loading ----------
async function loadAll() {
  const status = $('#status');
  const builds = boardData.rows.flatMap((r) => r.cells.feetup?.builds ?? []);
  const total = entries.reduce((n, e) => n + e.sounds.length, 0) + builds.length;
  let done = 0;
  let failed = 0;
  const show = (text) => { fieldStatus = text; if (mode === 'field') status.textContent = text; };
  const tick = () => show(`Loading sounds ${done}/${total}…`);
  tick();
  const one = (s, target) => load(s, target).catch((err) => { failed++; console.warn(err); }).finally(() => { done++; tick(); });

  await Promise.all([
    ...entries.map(async (e) => {
      await Promise.all(e.sounds.map((s) => one(s, targetFor(e))));
      e.loading = false;
      e.el.classList.remove('loading');
      if (e.sounds.some((s) => !getBuffer(s.id))) e.el.classList.add('error');
    }),
    ...builds.map((s) => one(s, TARGET_DB.action)),
  ]);
  const empty = entries.filter((e) => e.placeholder).length;
  show(failed
    ? `${failed} sound(s) failed to load, see console`
    : `${entries.length - empty} pads ready${empty ? ` · ${empty} waiting for sounds` : ''}`);
  if (mode === 'field') status.classList.toggle('ready', !failed);
}

// ---------- controls ----------
$('#stop-all').addEventListener('pointerdown', stopEverything);
$('#volume').addEventListener('input', (e) => setMasterVolume(+e.target.value));
document.querySelectorAll('.mode-switch button').forEach((b) => b.addEventListener('pointerdown', () => setMode(b.dataset.mode)));
document.querySelectorAll('.mode-switch button').forEach((b) => b.addEventListener('click', (e) => e.detail === 0 && setMode(b.dataset.mode)));

window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.target.matches?.('input')) return;
  const k = e.key.toLowerCase();
  if (k === 'escape') return stopEverything();
  if (e.repeat) return;
  const entry = (mode === 'song' ? songKeyMap : keyMap).get(k);
  if (entry) { e.preventDefault(); press(entry); }
});

// For checking levels in the browser console: __soundboard.loudness()
window.__soundboard = { loudness: () => Object.fromEntries(loudnessInfo) };

// ---------- start ----------
let boardData;
async function init() {
  const res = await fetch('sounds.json');
  if (!res.ok) { $('#status').textContent = 'No sounds.json. Run npm run sounds.'; return; }
  boardData = buildBoard(await res.json());
  renderBoard(boardData);
  renderDemos(boardData.demos);
  renderSongBoard();
  setMode(localStorage.getItem('soundboard-mode') === 'song' ? 'song' : 'field');
  loadAll();
}
init();
