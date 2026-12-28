// Ghép các phần nguồn trong các file part-* theo build.json. "--check": chỉ kiểm tra file phát hành có khớp nguồn.
import { readFileSync, writeFileSync } from 'node:fs';
const root = new URL('./', import.meta.url);
const read = (f) => readFileSync(new URL(f, root), 'utf8');
for (const [target, parts] of Object.entries(JSON.parse(read('build.json')))) {
  const out = parts.map(read).join('');
  if (!process.argv.includes('--check')) writeFileSync(new URL(target, root), out);
  else if (out !== read(target)) { console.error(target + ' không khớp các phần nguồn trong build.json. Chạy: node build.mjs'); process.exitCode = 1; }
}
