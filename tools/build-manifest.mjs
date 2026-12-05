// Scans public/sounds-by-action/ and writes public/sounds.json.
// Each top folder is a sound world (a row on the board); "demos" is listening-only.
// Which column a sound goes in is decided in the browser (src/library.js) from its name.
import { readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, extname } from 'node:path';

const PUBLIC = new URL('../public/', import.meta.url).pathname;
const LIBRARY = 'sounds-by-action';
const AUDIO = new Set(['.wav', '.mp3', '.ogg', '.m4a', '.aac', '.flac', '.webm']);

const byName = (a, b) => a.localeCompare(b, undefined, { numeric: true });
const isDir = (p) => statSync(p).isDirectory();
const url = (...parts) => parts.join('/').split('/').map(encodeURIComponent).join('/');

function audioFiles(dir, rel = '') {
  const out = [];
  for (const name of readdirSync(dir).sort(byName)) {
    if (name.startsWith('.')) continue;
    const full = join(dir, name);
    const relPath = rel ? `${rel}/${name}` : name;
    if (isDir(full)) out.push(...audioFiles(full, relPath));
    else if (AUDIO.has(extname(name).toLowerCase())) out.push(relPath);
  }
  return out;
}

const root = join(PUBLIC, LIBRARY);
const dirs = readdirSync(root).filter((n) => !n.startsWith('.') && isDir(join(root, n))).sort(byName);

const worlds = dirs
  .filter((d) => d !== 'demos')
  .map((dir) => ({
    dir,
    files: audioFiles(join(root, dir)).map((path) => ({ path, url: url(LIBRARY, dir, path) })),
  }));

const demos = dirs.includes('demos')
  ? audioFiles(join(root, 'demos')).map((path) => ({ path, url: url(LIBRARY, 'demos', path) }))
  : [];

writeFileSync(join(PUBLIC, 'sounds.json'), JSON.stringify({ worlds, demos }, null, 2) + '\n');
const total = worlds.reduce((n, w) => n + w.files.length, 0);
console.log(`sounds.json: ${worlds.length} worlds, ${total} sounds, ${demos.length} demos`);
