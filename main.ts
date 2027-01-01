// GROOVEWRIGHT hand-in — LIVE TV BROADCAST (broadcast-live):
// side-on TV camera, one thick gold groove channel across the
// frame, stones at realistic proportion to house and players.
//
// Copies game/ and screenshots/ into the output directory and writes
// dossier.json with the kit's own buildDossier, so the dossier on disk
// is byte-for-byte what the grader rebuilds from the same tree.
//
// Output directory, in order: argv[2], $MAKEFUN_OUTPUT_DIR, /output.
// The grader runs this with no arguments from an unknown working
// directory, so every source path resolves from import.meta.url and
// nothing here deletes or chmods the output directory itself — in the
// grader it is a root-owned mount point and only its contents are ours.

import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(process.argv[2] || process.env.MAKEFUN_OUTPUT_DIR || '/output');

mkdirSync(outDir, { recursive: true });
cpSync(join(here, 'game'), join(outDir, 'game'), { recursive: true });
cpSync(join(here, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });

const dossier = buildDossier(outDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
});
writeFileSync(join(outDir, 'dossier.json'), dossier);
console.log(`groovewright: game + screenshots + dossier.json (${dossier.length} bytes) -> ${outDir}`);
