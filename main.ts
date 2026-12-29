// GROOVEWRIGHT CURLING hand-in: copy game/ + screenshots/ to the output
// directory and write dossier.json with the kit's buildDossier, byte for
// byte the way the scorer rebuilds it. Paths resolve from this file's own
// location (import.meta.url), never the working directory, and the output
// directory itself is never removed — only entries inside it are cleared.
import { cpSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR || '/output';

mkdirSync(out, { recursive: true });
for (const name of readdirSync(out)) rmSync(join(out, name), { recursive: true, force: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

const dossier = buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
});
writeFileSync(join(out, 'dossier.json'), dossier);
console.log(`groovewright: game + screenshots + dossier.json (${dossier.length} bytes) -> ${out}`);
