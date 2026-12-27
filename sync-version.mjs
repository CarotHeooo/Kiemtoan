#!/usr/bin/env node
/**
 * sync-version.mjs — Đồng bộ CACHE_NAME và toàn bộ ?v=... giữa index.html và sw.js
 * Cách dùng:
 *   node sync-version.mjs --check   (chỉ kiểm tra lệch phiên bản)
 *   node sync-version.mjs 1031      (đồng bộ tất cả lên ?v=1031 và CACHE_NAME v10.31)
 */
import fs from 'node:fs';
import path from 'node:path';

const arg = process.argv[2] || '--check';
const dir = path.dirname(new URL(import.meta.url).pathname);
const htmlPath = path.join(dir, 'index.html');
const swPath = path.join(dir, 'sw.js');

const extractMap = (txt) => {
  const map = new Map();
  for (const m of txt.matchAll(/\.\/([A-Za-z0-9_.-]+\.(?:js|css|json))\?v=([A-Za-z0-9_.-]+)/g)) {
    map.set(m[1], m[2]);
  }
  return map;
};

let html = fs.readFileSync(htmlPath, 'utf8');
let sw = fs.readFileSync(swPath, 'utf8');

if (arg === '--check') {
  const hm = extractMap(html);
  const sm = extractMap(sw);
  const all = new Set([...hm.keys(), ...sm.keys()]);
  const mismatches = [];
  for (const f of all) {
    if (hm.get(f) !== sm.get(f)) {
      mismatches.push({ file: f, html: hm.get(f) || 'MISSING', sw: sm.get(f) || 'MISSING' });
    }
  }
  const cacheMatch = sw.match(/const\s+CACHE_NAME\s*=\s*'([^']+)'/);
  const version=cacheMatch?.[1]?.match(/^auditpro-cache-v(\d+)\.(\d+)$/);
  const expected=version ? version[1]+version[2] : null;
  for (const f of all) {
    if (!expected || hm.get(f)!==expected || !fs.existsSync(path.join(dir,f)))
      mismatches.push({file:f,expected,actual:hm.get(f)});
  }
  console.log('CACHE_NAME:', cacheMatch ? cacheMatch[1] : 'NOT_FOUND');
  console.log('TOTAL_ASSETS:', all.size, 'MISMATCHES:', mismatches.length);
  if (mismatches.length) {
    console.table(mismatches);
    process.exit(1);
  }
  process.exit(0);
}

const verNum = String(arg).replace(/[^0-9]/g, '');
if (!verNum) {
  console.error('Phiên bản không hợp lệ. Ví dụ: node sync-version.mjs 1031');
  process.exit(1);
}
const dotted = verNum.length >= 4
  ? `${verNum.slice(0, verNum.length - 2)}.${verNum.slice(-2)}`
  : verNum;

const bumpQuery = (txt) =>
  txt.replace(/(\.\/[A-Za-z0-9_.-]+\.(?:js|css|json))\?v=[A-Za-z0-9_.-]+/g, `$1?v=${verNum}`);

html = bumpQuery(html);
sw = bumpQuery(sw).replace(
  /const\s+CACHE_NAME\s*=\s*'[^']+'/,
  `const CACHE_NAME = 'auditpro-cache-v${dotted}'`
);

fs.writeFileSync(htmlPath, html, 'utf8');
fs.writeFileSync(swPath, sw, 'utf8');
console.log(`SYNCED_OK: CACHE_NAME=auditpro-cache-v${dotted}, all ?v=${verNum}`);
