// Ember Archipelago hand-in program (Node 22, standard library only).
// The game is this directory's game/ folder: plain static files a desktop
// browser loads offline (game/index.html plus its ES modules, no library,
// no network request). This program copies game/ and screenshots/ from
// beside itself to /output and writes /output/dossier.json with the
// vendored make.fun library's buildDossier, which is the summary the
// judge reads. Outside the grader, MAKEFUN_OUTPUT_DIR stands in for
// /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play it locally with `node serve.ts`, then open http://localhost:8080.

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  // Screenshots are stored in the repo as single-line base64 (*.jpg.b64) so the
  // whole entry is UTF-8 text; decode them back to JPEGs for the dossier.
  // Plain .jpg files (local renders) are copied when no .b64 twin exists.
  const names = readdirSync(join(here, 'screenshots')).sort();
  for (const name of names) {
    if (name.endsWith('.jpg.b64')) {
      const b64 = readFileSync(join(here, 'screenshots', name), 'utf8').trim();
      writeFileSync(join(out, 'screenshots', name.slice(0, -4)), Buffer.from(b64, 'base64'));
    } else if (name.endsWith('.jpg') && !names.includes(`${name}.b64`)) {
      cpSync(join(here, 'screenshots', name), join(out, 'screenshots', name));
    }
  }
}

// The competition's caps: 160 KiB of dossier text, at most 4 screenshots of
// at most 256 KiB each, and game/ within 993 entries / 48 MiB / 1000-byte
// paths, leaving room in /output for screenshots/ and dossier.json.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`dossier.json written (${dossier.length} bytes) to ${out}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}
