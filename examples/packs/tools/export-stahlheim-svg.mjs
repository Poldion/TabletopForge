// Exports the five Stahlheim pieces of the built-in catalogue (public/js/gen/assets-stahlheim.js) as SVG files for
// the example pack "huettenstadt". Run from the repository root:  node examples/packs/tools/export-stahlheim-svg.mjs
// The built-in pieces stay in the catalogue (existing maps use them); the pack has its own ids (pack:huettenstadt/…).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const { CATALOG } = await import(pathToFileURL(path.join(root, 'public/js/mb-assets.js')).href);
const out = path.join(root, 'examples/packs/huettenstadt/images');
fs.mkdirSync(out, { recursive: true });
// file → [catalogue id, variant]
const FILES = {
  'blast-furnace.svg': ['blastFurnace', 0],
  'casting-bed-cold.svg': ['castingBed', 0],
  'casting-bed-hot.svg': ['castingBed', 1],
  'slag-heap.svg': ['slagHeap', 0],
  'toll-bar.svg': ['tollBar', 0],
  'wanted-posts.svg': ['wantedPost', 0],
};
for (const [file, [id, v]] of Object.entries(FILES)) {
  const svg = CATALOG[id].make(v);
  fs.writeFileSync(path.join(out, file), `${svg}\n`);
  console.log(`${file}  ${/width="([\d.]+)" height="([\d.]+)"/.exec(svg).slice(1).join(' × ')} px`);
}
