// Packs a pack folder into a ZIP file that Tabletop Forge can install (Settings › Asset packs › Install pack).
// No dependencies. Usage (from the repository root):
//   node examples/packs/tools/zip-pack.mjs examples/packs/huettenstadt            → huettenstadt-1.0.0.zip
//   node examples/packs/tools/zip-pack.mjs <folder> <out.zip>
// pack.json ends up at the root of the archive; hidden files (".…") and *.zip are left out. Any other ZIP tool works
// as well, as long as pack.json is at the top (or inside exactly one folder).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const dir = path.resolve(process.argv[2] || '.');
const pj = JSON.parse(fs.readFileSync(path.join(dir, 'pack.json'), 'utf8'));
const target = path.resolve(process.argv[3] || `${pj.id}-${pj.version}.zip`);

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const files = [];
const walk = (rel) => {
  for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (e.name.startsWith('.') || e.name.endsWith('.zip')) continue;
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) walk(r);
    else if (e.isFile()) files.push(r);
  }
};
walk('');
const locals = [];
const centrals = [];
let off = 0;
for (const name of files) {
  const raw = fs.readFileSync(path.join(dir, ...name.split('/')));
  const body = zlib.deflateRawSync(raw, { level: 9 });
  const nm = Buffer.from(name, 'utf8');
  const crc = crc32(raw);
  const lh = Buffer.alloc(30);
  lh.writeUInt32LE(0x04034b50, 0);
  lh.writeUInt16LE(20, 4);
  lh.writeUInt16LE(0x800, 6); // UTF-8 names
  lh.writeUInt16LE(8, 8); // deflate
  lh.writeUInt32LE(crc, 14);
  lh.writeUInt32LE(body.length, 18);
  lh.writeUInt32LE(raw.length, 22);
  lh.writeUInt16LE(nm.length, 26);
  locals.push(lh, nm, body);
  const ch = Buffer.alloc(46);
  ch.writeUInt32LE(0x02014b50, 0);
  ch.writeUInt16LE((3 << 8) | 20, 4);
  ch.writeUInt16LE(20, 6);
  ch.writeUInt16LE(0x800, 8);
  ch.writeUInt16LE(8, 10);
  ch.writeUInt32LE(crc, 16);
  ch.writeUInt32LE(body.length, 20);
  ch.writeUInt32LE(raw.length, 24);
  ch.writeUInt16LE(nm.length, 28);
  ch.writeUInt32LE((0o100644 << 16) >>> 0, 38);
  ch.writeUInt32LE(off, 42);
  centrals.push(ch, nm);
  off += 30 + nm.length + body.length;
}
const cd = Buffer.concat(centrals);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0);
end.writeUInt16LE(files.length, 8);
end.writeUInt16LE(files.length, 10);
end.writeUInt32LE(cd.length, 12);
end.writeUInt32LE(off, 16);
fs.writeFileSync(target, Buffer.concat([...locals, cd, end]));
console.log(`${path.relative(process.cwd(), target)}: ${files.length} files (${files.join(', ')})`);
