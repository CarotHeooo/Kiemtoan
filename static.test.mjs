// Chạy: node --test static.test.mjs  (trong thư mục frontend)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const root = new URL('./', import.meta.url);
const read = (f) => readFileSync(new URL(f, root), 'utf8');
const refs = [...read('index.html').matchAll(/(?:src|href)="(\.\/(?:js|css)\/[^"]+|\.\/[a-z-]+\.(?:js|css)\?[^"]+)"/g)].map((m) => m[1]);
test('mọi JS/CSS trong index.html đều tồn tại', () => { assert.ok(refs.length > 40); for (const r of refs) assert.ok(existsSync(new URL(r.split('?')[0], root)), r); });
test('service worker precache đúng URL mà index.html tải', () => { const sw = read('sw.js'); for (const r of refs) assert.ok(sw.includes(`'${r}'`), r); });
test('JS không lỗi cú pháp', () => { for (const r of refs) if (r.includes('.js')) execFileSync(process.execPath, ['--check', new URL(r.split('?')[0], root).pathname]); });
test('file phát hành khớp nguồn src/', () => { execFileSync(process.execPath, [new URL('build.mjs', root).pathname, '--check']); });
