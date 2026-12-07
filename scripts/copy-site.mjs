// Copies the site from prototype/alley into public/site/ before `next build`, leaving out the lab
// and screenshots. next.config.ts serves it at / (public/site/ is gitignored; prototype/alley is the source).
import fs from 'node:fs';
import path from 'node:path';

const from = path.resolve('prototype/alley');
const to = path.resolve('public/site');
const SKIP = new Set(['lab', 'shots']);

fs.rmSync(to, { recursive: true, force: true });
fs.cpSync(from, to, {
  recursive: true,
  filter: (source) => !SKIP.has(path.relative(from, source).split(path.sep)[0]) && !source.endsWith('.DS_Store'),
});
console.log(`site copied to ${path.relative(process.cwd(), to)}`);
