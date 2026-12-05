// Scans public/sounds/<category>/* and writes public/sounds.json.
// Folder names become board sections; audio files become buttons.
import { readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, extname, basename } from 'node:path';

const ROOT = new URL('../public/', import.meta.url).pathname;
const SOUNDS = join(ROOT, 'sounds');
const AUDIO = new Set(['.wav', '.mp3', '.ogg', '.m4a', '.aac', '.flac', '.webm']);

const label = (s) =>
  s.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/\b\w/g, (c) => c.toUpperCase());

function filesIn(dir, rel = '') {
  const out = [];
  for (const name of readdirSync(dir).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))) {
    if (name.startsWith('.')) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...filesIn(full, join(rel, name)));
    else if (AUDIO.has(extname(name).toLowerCase())) out.push(join(rel, name));
  }
  return out;
}

const categories = readdirSync(SOUNDS)
  .filter((n) => !n.startsWith('.') && statSync(join(SOUNDS, n)).isDirectory())
  .sort()
  .map((dir) => ({
    id: dir,
    name: label(dir),
    sounds: filesIn(join(SOUNDS, dir)).map((f) => ({
      id: `${dir}/${f}`,
      name: label(basename(f, extname(f))),
      url: `sounds/${dir}/${f}`.split('/').map(encodeURIComponent).join('/'),
    })),
  }));

writeFileSync(join(ROOT, 'sounds.json'), JSON.stringify({ categories }, null, 2) + '\n');
const total = categories.reduce((n, c) => n + c.sounds.length, 0);
console.log(`sounds.json: ${categories.length} categories, ${total} sounds`);
