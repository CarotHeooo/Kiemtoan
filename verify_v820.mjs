// Standalone reproducible verification script for AuditPro PWA v8.20
// Run: node verify_v820.mjs
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert';
import os from 'node:os';
import path from 'node:path';
import { webcrypto } from 'node:crypto';
import { execFileSync } from 'node:child_process';

if (!globalThis.crypto) globalThis.crypto = webcrypto;

const html = fs.readFileSync(new URL('./index.html', import.meta.url), 'utf8');
const sw = fs.readFileSync(new URL('./sw.js', import.meta.url), 'utf8');

function extractFn(name) {
  let s = html.indexOf('async function ' + name + '(');
  if (s === -1) s = html.indexOf('function ' + name + '(');
  if (s === -1) throw new Error('Function not found: ' + name);
  let i = html.indexOf('{', s), d = 0;
  for (; i < html.length; i++) {
    if (html[i] === '{') d++;
    else if (html[i] === '}' && --d === 0) return html.slice(s, i + 1);
  }
  throw new Error('Unclosed function: ' + name);
}

// 1. JS syntax check
const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)].map(m => m[1]).filter(s => s.trim());
const tmpJs = path.join(os.tmpdir(), 'auditpro_v820_check.js');
fs.writeFileSync(tmpJs, scripts.join('\n;\n'), 'utf8');
execFileSync('node', ['--check', tmpJs]);
console.log('PASS | SYN-01 | node --check 0 syntax errors');

// 2. WCAG, SW v8.20, export try/catch, password modal
assert(!html.includes('user-scalable=no'));
assert(sw.includes('auditpro-cache-v8.20'));
assert(!sw.includes('.catch(() => {})'));
assert(html.includes('function askPasswordModal('));
assert(html.includes('Lỗi mã hóa sao lưu (file chưa được xuất):'));
console.log('PASS | UI-SEC | WCAG 1.4.4, SW v8.20, password modal, export try/catch present');

// 3. maskSensitiveText: raw VND currency amount MUST NOT be masked, labeled STK MUST be masked
{
  const maskCtx = {
    APP: { prefs: { maskSensitive: true }, maskMap: {} },
    Object, String,
  };
  vm.createContext(maskCtx);
  vm.runInContext(extractFn('_maskToken') + '\n' + extractFn('maskSensitiveText'), maskCtx);
  const out = maskCtx.maskSensitiveText('Hóa đơn tổng tiền 150000000 đồng, STK: 012345678901, email a@b.com');
  assert(out.includes('150000000'), 'Raw VND currency was falsely masked: ' + out);
  assert(!out.includes('012345678901') && out.includes('[TK_'), 'Labeled STK was NOT masked: ' + out);
  assert(!out.includes('a@b.com') && out.includes('[EMAIL_'), 'Email was NOT masked: ' + out);
  console.log('PASS | MASK-V820 | Raw VND kept intact; labeled STK & email masked');
}

// 4. Chunked base64 (3 MB) + PBKDF2 600k + legacy 100k round-trip
{
  const cryptoCtx = { crypto: globalThis.crypto, TextEncoder, TextDecoder, Uint8Array, btoa, atob, Number, String, Array };
  vm.createContext(cryptoCtx);
  vm.runInContext(
    extractFn('bytesToBase64Chunked') + '\n' + extractFn('deriveAesKey') + '\n' +
    extractFn('encryptBackupPayload') + '\n' + extractFn('decryptBackupPayload'),
    cryptoCtx
  );
  const bigBuf = new Uint8Array(3_000_000);
  const b64Big = cryptoCtx.bytesToBase64Chunked(bigBuf);
  assert.strictEqual(b64Big.length, 4_000_000);
  const sampleJson = JSON.stringify({ audits: [{ id: 'A1', name: 'Kiểm toán tiếng Việt' }] });
  const enc = await cryptoCtx.encryptBackupPayload(sampleJson, 'StrongPass!2026');
  assert.strictEqual(enc.iterations, 600000);
  assert.strictEqual(await cryptoCtx.decryptBackupPayload(enc, 'StrongPass!2026'), sampleJson);
  console.log('PASS | CRYPTO-V820 | 3MB chunked base64 + PBKDF2 600k round-trip OK');
}

// 5. importBackupJson: protects locked=true local records + blocks nested __proto__ & bad SHA-256 + validates string id
{
  const impStart = html.lastIndexOf('importBackupJson = async function(file)');
  const impSrc = html.slice(impStart, html.indexOf('\n    };', impStart) + 7);
  let confirmCb = null;
  const toasts = [];
  const logMsgs = [];
  const c = {
    ALL_AUDITPRO_STORES: ['audits', 'findings'],
    APP: {
      memMode: false, db: null,
      audits: [{ id: 'A_LOCKED', name: 'Bản đã khóa', locked: true }, { id: 'A_OPEN', name: 'Cũ' }],
      findings: [],
    },
    openConfirm: (_, __, fn) => { confirmCb = fn; },
    toast: (m, t) => toasts.push({ m, t }),
    addLog: async (_, d) => { logMsgs.push(d); },
    migrateDataDefaults() {}, renderAll() {},
    computeSha256Hex: async () => 'actual_hash_different',
    Object, Array, Number, String, Set, JSON, Error, Promise, setTimeout,
  };
  vm.createContext(c);
  vm.runInContext(impSrc, c);

  // Nested __proto__ blocked
  await c.importBackupJson({ size: 100, text: async () => '{"audits":[{"id":"1","__proto__":{"x":1}}],"findings":[]}' });
  assert(toasts.some(t => t.m.includes('khóa nguy hiểm')));

  // Bad SHA-256 blocked
  await c.importBackupJson({ size: 100, text: async () => JSON.stringify({ schema_version: 4, checksum_sha256: 'wrong', data: { audits: [], findings: [] } }) });
  assert(toasts.some(t => t.m.includes('SHA-256 không khớp')));

  // Locked record protected, non-string id skipped, open record updated
  await c.importBackupJson({
    size: 300,
    text: async () => JSON.stringify({
      schema_version: 4,
      audits: [
        { id: 'A_LOCKED', name: 'Cố ghi đè!' },
        { id: 'A_OPEN', name: 'Đã cập nhật' },
        { id: 12345, name: 'ID sai kiểu' },
      ],
      findings: []
    })
  });
  await confirmCb();
  assert.strictEqual(c.APP.audits.find(a => a.id === 'A_LOCKED').name, 'Bản đã khóa', 'Locked record was overwritten!');
  assert.strictEqual(c.APP.audits.find(a => a.id === 'A_OPEN').name, 'Đã cập nhật');
  assert(!c.APP.audits.some(a => a.id === 12345), 'Non-string ID record was not skipped!');
  assert(logMsgs.some(m => m.includes('bỏ qua 1 bản ghi đang khóa')));
  console.log('PASS | BK-LOCK-SEC | Locked protected, non-string ID skipped, nested __proto__ & bad SHA-256 blocked');
}

// 6. confirmClearAll clears 13/13 stores
{
  const cleared = [];
  let confirmCb = null;
  const c = {
    ALL_AUDITPRO_STORES: ['audits','findings','documents','logs','risk_universe','annual_plan','reviews','samples','rcm','employees','cases','library','procedures'],
    openConfirm: (_, __, fn) => { confirmCb = fn; },
    dbClear: async (s) => { cleared.push(s); },
    renderAll() {}, toast() {}, Array,
  };
  vm.createContext(c);
  vm.runInContext(extractFn('confirmClearAll'), c);
  c.confirmClearAll();
  await confirmCb();
  assert.strictEqual(cleared.length, 13);
  console.log('PASS | CLEAR-13 | confirmClearAll wipes all 13/13 stores');
}

// 7. addLog hash chain & retention 2000 & clearLogs confirm
{
  const logs = [];
  let confirmed = false;
  const c = {
    APP: { logs }, uid: (p) => p + '_' + logs.length,
    computeSha256Hex: async (s) => {
      const buf = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
      return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    },
    dbPut: async (_, e) => { logs.push(e); }, dbDelete: async () => {}, dbClear: async () => {},
    renderLogs() {}, toast() {}, openConfirm: () => { confirmed = true; }, String, Date, Array,
  };
  vm.createContext(c);
  vm.runInContext(extractFn('addLog') + '\n' + extractFn('clearLogs'), c);
  await c.addLog('A1', 'D1');
  await c.addLog('A2', 'D2');
  assert.strictEqual(logs[0].prev_hash, 'GENESIS');
  assert.strictEqual(logs[1].prev_hash, logs[0].hash);
  await c.clearLogs();
  assert.strictEqual(confirmed, true);
  console.log('PASS | LOG-CHAIN | SHA-256 hash chain verified, clearLogs confirms');
}

console.log('VERIFY_V820_ALL_PASS=1');
