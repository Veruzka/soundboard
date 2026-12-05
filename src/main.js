// One page: worlds are rows, movements are columns, every sound is a pad.
import { load, play, stopVoice, stopSound, stopAll as stopAllAudio, setMasterVolume, getBuffer, unlockOnFirstGesture } from './audio.js';
import { Repeater, atAudioTime, createTapTempo } from './scheduler.js';
import { Scrubber } from './feetup.js';
import { buildBoard } from './library.js';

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
const COLUMN_WEIGHT = { step: 1.1, run: 1.1, jump: 0.8, kick: 0.85, feetup: 1.7, touch: 1.15, ambient: 0.95, other: 1 };
const CUT_LONGER_THAN = 1.2; // seconds: longer one-shots restart instead of stacking

unlockOnFirstGesture();

// ---------- state ----------
const entries = []; // every pad
const keyMap = new Map(); // key -> pad entry
const scrubbers = []; // feet-up sliders
const demoAudios = [];
let repeatMode = false;
let repeatSet = []; // pads cycling in repeat mode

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

function toggleLoop(entry) {
  if (entry.voice && !entry.voice.ended) {
    stopVoice(entry.voice, 0.15);
    entry.voice = null;
    entry.el.classList.remove('on');
    return;
  }
  entry.voice = play(entry.sounds[0].id, { loop: true, fadeIn: 0.02 });
  if (entry.voice) {
    entry.voice.onended = () => entry.el.classList.remove('on');
    entry.el.classList.add('on');
  }
}

function press(entry) {
  if (entry.loading) return;
  if (entry.kind === 'loop') return toggleLoop(entry);
  if (repeatMode) return toggleRepeat(entry);
  trigger(entry);
  flash(entry.el);
}

// ---------- repeat mode ----------
const repeater = new Repeater((when, step) => {
  if (!repeatSet.length) return;
  const entry = repeatSet[step % repeatSet.length];
  trigger(entry, when);
  atAudioTime(when, () => {
    flash(entry.el);
    flash($('#beat'));
  });
});

function toggleRepeat(entry) {
  if (repeatSet.includes(entry)) {
    repeatSet = repeatSet.filter((e) => e !== entry);
    entry.el.classList.remove('repeating');
  } else {
    repeatSet.push(entry);
    entry.el.classList.add('repeating');
  }
  if (repeatSet.length && !repeater.running) repeater.start();
  if (!repeatSet.length) repeater.stop();
  renderRepeatList();
}

function stopRepeat() {
  repeater.stop();
  repeatSet.forEach((e) => e.el.classList.remove('repeating'));
  repeatSet = [];
  renderRepeatList();
}

function renderRepeatList() {
  const list = $('#repeat-list');
  list.replaceChildren(
    ...(repeatSet.length
      ? repeatSet.map((e) => el('span', 'chip', `<i style="background:${e.color}"></i>${e.label}`))
      : [el('span', 'muted', repeatMode ? 'Click a pad to repeat it. Click more to alternate (left/right foot).' : 'Off')]),
  );
  $('#repeat-stop').hidden = !repeatSet.length;
}

function setRepeatMode(on) {
  repeatMode = on;
  document.body.classList.toggle('repeat-mode', on);
  $('#repeat-toggle').setAttribute('aria-pressed', on);
  if (!on) stopRepeat();
  renderRepeatList();
}

function setTempo(bpm) {
  bpm = Math.max(30, Math.min(220, Math.round(bpm)));
  repeater.setTempo(bpm);
  $('#tempo').value = bpm;
  $('#tempo-value').textContent = bpm;
}
const tap = createTapTempo(setTempo);

// ---------- stop everything ----------
function stopEverything() {
  stopRepeat();
  stopAllAudio();
  for (const e of entries) {
    e.voice = null;
    e.el.classList.remove('on');
  }
  scrubbers.forEach((s) => s.reset());
  demoAudios.forEach((d) => d.stop());
}

// ---------- rendering ----------
function renderPad(pad, row) {
  const entry = { ...pad, color: row.color, label: pad.label, next: 0, voice: null, loading: true };
  const node = el('button', `pad ${pad.main ? 'main' : 'small'} ${pad.kind} loading`);
  node.type = 'button';
  node.style.setProperty('--world', row.color);
  const title = `${row.name} · ${pad.label}${pad.kind === 'loop' ? ' (loop: press to start/stop)' : ''}${pad.key ? ` · key ${pad.key.toUpperCase()}` : ''}`;
  node.title = title;
  node.setAttribute('aria-label', title);
  node.innerHTML = `
    <span class="disc">${pad.shape ? GLYPH[pad.shape] : ''}${pad.kind === 'loop' ? '<b class="loop-mark">∞</b>' : ''}${pad.key ? `<kbd>${pad.key.toUpperCase()}</kbd>` : ''}</span>
    <span class="label">${pad.label}${pad.sub ? `<small>${pad.sub}</small>` : ''}</span>`;
  entry.el = node;
  entry.subEl = node.querySelector('small');
  node.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    press(entry);
  });
  // Keyboard users (Tab + Enter/Space) still work via click without a pointer.
  node.addEventListener('click', (e) => e.detail === 0 && press(entry));
  entries.push(entry);
  if (pad.key) keyMap.set(pad.key, entry);
  return entry;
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
    const label = el('div', 'rowhead', `
      <span class="led" style="--world:${row.color}"></span>
      <div><h3>${row.name}</h3><span>${row.board}</span>${row.note ? `<em>${row.note}</em>` : ''}</div>`);
    grid.append(label);
    for (const c of board.columns) {
      const cell = row.cells[c.id];
      const node = el('div', `cell col-${c.id}`);
      if (c.id === 'feetup') renderFeetUp(cell, row, node);
      const pads = el('div', 'pads');
      cell.pads.forEach((p) => pads.append(renderPad(p, row).el));
      node.append(pads);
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

// ---------- loading ----------
async function loadAll() {
  const status = $('#status');
  const builds = boardData.rows.flatMap((r) => r.cells.feetup?.builds ?? []);
  const total = entries.reduce((n, e) => n + e.sounds.length, 0) + builds.length;
  let done = 0;
  let failed = 0;
  const tick = () => (status.textContent = `Loading sounds ${done}/${total}…`);
  tick();
  const one = (s) => load(s).catch((err) => { failed++; console.warn(err); }).finally(() => { done++; tick(); });

  await Promise.all([
    ...entries.map(async (e) => {
      await Promise.all(e.sounds.map(one));
      e.loading = false;
      e.el.classList.remove('loading');
      if (e.sounds.some((s) => !getBuffer(s.id))) e.el.classList.add('error');
    }),
    ...builds.map(one),
  ]);
  status.textContent = failed ? `${failed} sound(s) failed to load, see console` : `${entries.length} pads ready`;
  status.classList.toggle('ready', !failed);
}

// ---------- controls ----------
$('#stop-all').addEventListener('pointerdown', stopEverything);
$('#volume').addEventListener('input', (e) => setMasterVolume(+e.target.value));
$('#tempo').addEventListener('input', (e) => setTempo(+e.target.value));
$('#tap').addEventListener('pointerdown', tap);
$('#repeat-toggle').addEventListener('pointerdown', () => setRepeatMode(!repeatMode));
$('#repeat-stop').addEventListener('pointerdown', stopRepeat);

window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.target.matches?.('input')) return;
  const k = e.key.toLowerCase();
  if (k === 'escape') return stopEverything();
  if (e.repeat) return;
  if (k === ' ') { e.preventDefault(); return tap(); }
  if (k === 'l') return setRepeatMode(!repeatMode);
  if (k === '[' || k === '-') return setTempo(repeater.bpm - 4);
  if (k === ']' || k === '=') return setTempo(repeater.bpm + 4);
  const entry = keyMap.get(k);
  if (entry) { e.preventDefault(); press(entry); }
});

// ---------- start ----------
let boardData;
async function init() {
  const res = await fetch('sounds.json');
  if (!res.ok) { $('#status').textContent = 'No sounds.json. Run npm run sounds.'; return; }
  boardData = buildBoard(await res.json());
  renderBoard(boardData);
  renderDemos(boardData.demos);
  setTempo(100);
  renderRepeatList();
  loadAll();
}
init();
