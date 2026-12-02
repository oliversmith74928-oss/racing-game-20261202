// main.ts — hands the Ember Ridge Grand Prix entry to make.fun.
//
// It copies the playable game and its screenshots into the output directory
// and writes the dossier that describes them. It uses only the Node standard
// library, reads nothing but the repository it runs from, and writes the same
// bytes on every run: the copy walks directories in sorted order and the
// dossier is built from the copied files alone, so no clock or random value
// can leak into the output.

import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

// The repository root is the directory holding this file.
const repoRoot = dirname(fileURLToPath(import.meta.url));

// The grader gives us /output; outside it MAKEFUN_OUTPUT_DIR stands in.
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const gameDir = join(repoRoot, 'game');
const screenshotsDir = join(repoRoot, 'screenshots');

// The entry is not complete without a playable page and its screenshots.
if (!existsSync(join(gameDir, 'index.html'))) {
  throw new Error('game/index.html is missing; nothing to hand in');
}
if (!existsSync(screenshotsDir)) {
  throw new Error('screenshots/ is missing; the entry needs its renders');
}

// Copy a tree entry by entry, in sorted order, so the run is reproducible.
function copyTree(sourceDir: string, targetDir: string): void {
  mkdirSync(targetDir, { recursive: true });
  for (const entry of readdirSync(sourceDir).sort()) {
    const source = join(sourceDir, entry);
    const target = join(targetDir, entry);
    if (statSync(source).isDirectory()) {
      copyTree(source, target);
    } else {
      copyFileSync(source, target);
    }
  }
}

mkdirSync(outputDir, { recursive: true });
copyTree(gameDir, join(outputDir, 'game'));
copyTree(screenshotsDir, join(outputDir, 'screenshots'));

const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(outputDir, 'dossier.json'), dossier);
