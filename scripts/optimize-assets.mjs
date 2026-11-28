// Creates web-friendly WebP copies of the supplied brand PNGs (resize/encode only — no recolor, crop or redraw).
// Originals stay untouched in public/brand/*.png and _reference/.
import sharp from 'sharp';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

const dir = join(process.cwd(), 'public', 'brand');
for (const file of readdirSync(dir).filter((f) => f.endsWith('.png'))) {
  const src = join(dir, file);
  const out = join(dir, file.replace(/\.png$/, '.webp'));
  const meta = await sharp(src).metadata();
  const width = Math.min(meta.width ?? 1600, 1600);
  await sharp(src).resize({ width, withoutEnlargement: true }).webp({ quality: 84, alphaQuality: 100 }).toFile(out);
  console.log(file, '->', out.split(/[\/]/).pop(), width);
}
