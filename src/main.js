// One page, every category visible at once. This first version builds a plain
// board straight from sounds.json; the designed sections (repeat mode for
// step/run, the feet-up slider) are added once the real library is in.
import { load, play, stopAll, setMasterVolume, unlockOnFirstGesture } from './audio.js';

const board = document.getElementById('board');
const status = document.getElementById('status');

unlockOnFirstGesture();
document.getElementById('stop-all').addEventListener('pointerdown', stopAll);
document.getElementById('volume').addEventListener('input', (e) => setMasterVolume(+e.target.value));
window.addEventListener('keydown', (e) => e.key === 'Escape' && stopAll());

function flash(el) {
  el.classList.remove('hit');
  void el.offsetWidth; // restart the animation
  el.classList.add('hit');
}

function renderCategory(cat) {
  const section = document.createElement('section');
  section.className = 'category';
  section.dataset.category = cat.id;
  section.innerHTML = `<h2>${cat.name}</h2><div class="pads"></div>`;
  const pads = section.querySelector('.pads');

  for (const sound of cat.sounds) {
    const pad = document.createElement('button');
    pad.className = 'pad loading';
    pad.textContent = sound.name;
    // pointerdown fires earlier than click, which matters when matching a footstep.
    pad.addEventListener('pointerdown', () => { play(sound.id); flash(pad); });
    pads.append(pad);
    load(sound)
      .then(() => pad.classList.remove('loading'))
      .catch(() => { pad.classList.add('error'); pad.title = 'Could not load this file'; });
  }
  return section;
}

async function init() {
  const res = await fetch('sounds.json');
  if (!res.ok) { status.textContent = 'No sounds.json yet. Run npm run sounds.'; return; }
  const { categories } = await res.json();
  if (!categories.length) {
    status.textContent = 'No sounds yet. Add folders to public/sounds/ and reload.';
    return;
  }
  board.append(...categories.map(renderCategory));
  const total = categories.reduce((n, c) => n + c.sounds.length, 0);
  status.textContent = `${categories.length} categories · ${total} sounds`;
}

init();
