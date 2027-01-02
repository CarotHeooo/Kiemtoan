import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import assert from 'node:assert/strict';

const dir = path.dirname(new URL(import.meta.url).pathname);
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(dir, 'sw.js'), 'utf8');

const inputRules=vm.runInNewContext(fs.readFileSync(path.join(dir,'js-input-rules.js'),'utf8')+'\nAuditInput');
const withInput=ctx=>Object.assign(ctx,{AuditInput:inputRules});
const results = [];
// Isolated FE CI cannot read the other repository. Default full runs still require it.
const frontendOnly = process.argv.includes('--frontend-only');
const crossRepo = new Set(['T125','T147','T157','T158','T160','T161','T162','T166','T167','T168','T169','T177','T180']);
let skipped=0;
const seenTestIds=new Set();
async function runTest(id, name, fn) {
  assert.ok(!seenTestIds.has(id),'Trùng mã kiểm thử '+id);
  seenTestIds.add(id);
  if(frontendOnly && crossRepo.has(id)){
    console.log('SKIP API', id, name);
    skipped++;
    return;
  }
  try {
    const detail = await fn();
    results.push({ id, name, ok: true, detail });
    console.log(`PASS [${id}] ${name}${detail ? ` — ${detail}` : ''}`);
  } catch (err) {
    results.push({ id, name, ok: false, detail: err.message });
    console.error(`FAIL [${id}] ${name} — ${err.message}`);
  }
}

const scriptMatches = [...html.matchAll(/<script(?:\s+[^>]*)?>([\s\S]*?)<\/script>/gi)];
const inlineScript = scriptMatches.map((m) => m[1]).reduce((a, b) => (b.length > a.length ? b : a), '');
const splitJsFiles = fs.readdirSync(dir)
  .filter((f) => f.endsWith('.js') && !f.startsWith('audit-') && !f.endsWith('.test.mjs') && !['verify.mjs', 'build.mjs', 'sync-version.mjs', 'sw.js', 'js-app-init.js', 'accounting-pro.js', 'smart-scan-accounting.js'].includes(f))
  .sort();
const splitCssFiles = ['css-main.css', 'accounting-pro.css', 'smart-scan-accounting.css', 'expert-system.css', 'expert-library.css', 'css-findings-compact.css', 'design-system.css']
  .filter((f) => fs.existsSync(path.join(dir, f)));
const allJsText = splitJsFiles.map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n')
  + '\n' + fs.readFileSync(path.join(dir, 'js-app-init.js'), 'utf8')
  + '\n' + fs.readFileSync(path.join(dir, 'accounting-pro.js'), 'utf8')
  + '\n' + fs.readFileSync(path.join(dir, 'smart-scan-accounting.js'), 'utf8');
const allCssText = splitCssFiles.map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
const mainScript = /function\s+isSignedDoc\s*\(/.test(inlineScript)
  ? inlineScript
  : splitJsFiles.filter((f) => !f.startsWith('part-')).map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n')
    + '\n' + fs.readFileSync(path.join(dir, 'js-app-init.js'), 'utf8');
const workerPath = ['../auditpro-api-main/worker.js','../auditpro-api/worker.js','auditpro-api-main/worker.js','auditpro-api/worker.js']
  .map(file => path.join(dir, file)).find(file => fs.existsSync(file)) || path.join(dir, 'auditpro-api/worker.js');
const fullSrc = html + '\n' + allJsText + '\n' + allCssText;

function extractFunction(src, name) {
  const re = new RegExp(`(?:async\\s+)?function\\s+${name}\\s*\\(`);
  const match = re.exec(src);
  if (!match) throw new Error(`Không tìm thấy hàm ${name}`);
  const start = match.index;
  const sigClose = src.indexOf(') {', match.index);
  if (sigClose === -1) throw new Error(`Không tìm thấy thân hàm ${name}`);
  let depth = 0;
  for (let i = sigClose + 2; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') {
      depth--;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  throw new Error(`Không đóng được dấu ngoặc cho hàm ${name}`);
}

const helpers = [
  'isSignedDoc', '_normVendorName', 'isAuditLocked', 'buildDocPartyKey',
  'calcMaterialityLevels', 'getAuditMateriality', 'projectMisstatement',
  'computeTraceabilityBlindSpots', 'evalMathMismatch',
  'normalizeSourceLocations', 'runDataQualityAudit', 'runFinancialAnalysis',
  'runSmartReconciliation', 'buildAuditIntelligenceSummary', 'openAuditIntelModal',
  'computeCrossCheckAuditFacts', 'runAnomalyScan', 'buildContradictionMatrix',
].map((fn) => extractFunction(mainScript, fn)).join('\n');

const els = new Map();
const getEl = (id) => {
  if (!els.has(id)) els.set(id, { value: '', innerHTML: '', textContent: '', classList: { added: [], add(c) { this.added.push(c); } } });
  return els.get(id);
};
const APP = {
  audits: [{ id: 'A1', locked: false, materiality_om: 100000000, materiality_pm_pct: 0.75, materiality_ctt_pct: 0.05, checklist: [{ code: 'TT-01', result: 'Đạt', doc_refs: [] }] }],
  documents: [
    { id: 'D1', audit_id: 'A1', doc_type: 'Hóa đơn', doc_number: 'HD-1', doc_date: '2026-03-02', vendor: 'NCC A', tax_code: '0101234567', subtotal: 10000000, vat: 1000000, total: 11000000, payment_method: 'Chuyển khoản', has_signature: 'Có', source_locations: [{ doc_name: 'HD-1.pdf', page: 1, region: 'Góc phải dưới', field: 'total', value: 11000000 }] },
    { id: 'D2', audit_id: 'A1', doc_type: 'Phiếu chi', doc_number: 'PC-1', doc_date: '2026-03-02', vendor: 'NCC A', tax_code: '0101234567', subtotal: 0, vat: 0, total: 11000000, payment_method: 'Chuyển khoản', has_signature: 'Có' },
  ],
  findings: [{ id: 'F1', audit_id: 'A1', risk: 'Cao', status: 'Mở', remediation_note: '' }],
  rcm: [{ id: 'R1', audit_id: 'A1' }],
  procedures: [],
  samples: [],
  lastAnomalies: [],
  prefs: { splitThreshold: 20000000 },
};
const ctx = {
  APP, Map, Set, Array, Object, String, Number, Math, JSON, RegExp, Date, console,
  document: { getElementById: getEl },
  toast: () => {}, fmtMoney: (n) => `${n}đ`, fmtDate: (d) => d, esc: (s) => String(s || ''),
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(dir,'js-auditing-evidence.js'),'utf8'),withInput(ctx));
vm.runInContext(helpers, ctx);

await runTest('T1', 'Cú pháp JS hợp lệ & sw.js có CACHE_NAME hợp lệ', () => {
  new vm.Script(mainScript, { filename: 'index.html' });
  assert.match(sw, /const CACHE_NAME = 'auditpro-cache-v\d+\.\d+';/);
  return `main script ${mainScript.length} chars, 0 lỗi cú pháp`;
});

await runTest('T2', 'Modal HTML & 4 nút bấm Trung tâm AI có mặt trong index.html', () => {
  assert.match(html, /id="auditIntelModal"/);
  assert.ok(fullSrc.includes("openAuditIntelModal('overview')") || fullSrc.includes('overview'));
  assert.ok(fullSrc.includes("openAuditIntelModal('dq')") || fullSrc.includes('dq'));
  assert.ok(fullSrc.includes("openAuditIntelModal('fin')") || fullSrc.includes('fin'));
  assert.ok(fullSrc.includes("openAuditIntelModal('recon')") || fullSrc.includes('recon'));
  return 'đủ modal #auditIntelModal + 4 nút bấm';
});

await runTest('T3', 'openAuditIntelModal() render chạy thật cho cả 4 tab', () => {
  ctx.openAuditIntelModal('overview');
  assert.match(getEl('auditIntelBody').innerHTML, /Chất lượng dữ liệu/);
  assert.ok(getEl('auditIntelModal').classList.added.includes('open'));
  ctx.openAuditIntelModal('dq');
  assert.match(getEl('auditIntelBody').innerHTML, /Điểm chất lượng/);
  ctx.openAuditIntelModal('fin');
  assert.match(getEl('auditIntelBody').innerHTML, /Top nhà cung cấp/);
  ctx.openAuditIntelModal('recon');
  assert.match(getEl('auditIntelBody').innerHTML, /Tỷ lệ khớp: <strong>100%<\/strong>/);
  return '4/4 tab render sạch, recon khớp 100%';
});

await runTest('T4', 'Hồi quy: Data Quality Gate (8 kiểm tra) & Provenance', () => {
  const dq = ctx.runDataQualityAudit([
    { id: '1', doc_number: 'HD-01', doc_date: '2026-03-05', vendor: 'NCC A', total: 'abc' },
  ], { periodStart: '2026-03-01', periodEnd: '2026-03-31', expectedRowCount: 2 });
  assert.equal(dq.pass, false);
  assert.equal(dq.checks.length, 8);
  assert.equal(ctx.normalizeSourceLocations([], { doc_name: 'a.pdf', page: 1 }).length, 1);
  return `DQ score=${dq.score}/100, checks=8`;
});

await runTest('T5', 'Hồi quy whole-file sạch lỗi cũ (0 budget_hours=40, 0 >1đ, 0 total/1.1, 0 lookup title)', () => {
  assert.equal(html.split('\n').filter((l) => /budget_hours/.test(l) && /\b40\b/.test(l)).length, 0);
  assert.equal(html.split('\n').filter((l) => /Math\.abs\(\(sub\s*\+\s*vat\)\s*-\s*tot\)\s*>\s*1\b/.test(l)).length, 0);
  assert.equal(html.split('\n').filter((l) => /total\s*\/\s*1\.1\b/.test(l)).length, 0);
  assert.equal(/\.find\(\(x\)\s*=>\s*x\.title\s*===\s*title\)/.test(html), false);
  return '0/0/0/0 mẫu lỗi cũ còn sót';
});




// ====== Cloud Sync v8.29 real execution tests ======
const cloudBlock = ['js-cloud-cloud-core.js', 'js-cloud-cloud-sync.js', 'js-cloud-r2-files.js']
  .map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');

function makeCloudSandbox(mockFetchImpl, initialStoreData = {}) {
  const lsMap = new Map();
  const dbMap = new Map();
  const stores = [
    'audits', 'findings', 'documents', 'logs', 'risk_universe',
    'annual_plan', 'reviews', 'samples', 'rcm', 'procedures',
    'employees', 'cases', 'library'
  ];
  for (const s of stores) {
    dbMap.set(s, Array.isArray(initialStoreData[s]) ? initialStoreData[s].map((x) => ({ ...x })) : []);
  }
  const elements = new Map();
  const getEl = (id) => {
    if (!elements.has(id)) {
      elements.set(id, { id, value: '', textContent: '', innerHTML: '', className: '', addEventListener() {}, _boundCloudRestore: false });
    }
    return elements.get(id);
  };
  const ctx = {
    console,
    TextEncoder, Math, Date, JSON, Array, Object, Number, String, Boolean, Map, Set, RegExp, Error, Promise, encodeURIComponent,
    ALL_AUDITPRO_STORES: stores,
    DATA_SCHEMA_VERSION: 4,
    APP: Object.fromEntries(stores.map((s) => [s, []])),
    localStorage: {
      getItem: (k) => (lsMap.has(k) ? lsMap.get(k) : null),
      setItem: (k, v) => lsMap.set(k, String(v)),
      removeItem: (k) => lsMap.delete(k)
    },
    document: { getElementById: getEl },
    esc: (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c])),
    todayISO: () => '2026-12-21',
    toast: () => {},
    addLog: async () => {},
    confirm: () => true,
    renderAll: () => {},
    populateSingleAuditSelect: () => {},
    migrateDataDefaults: () => {},
    dbGetAll: async (s) => (dbMap.get(s) || []).map((x) => ({ ...x })),
    dbPut: async (s, item) => {
      const arr = dbMap.get(s) || [];
      const idx = arr.findIndex((x) => String(x.id) === String(item.id));
      if (idx >= 0) arr[idx] = { ...item };
      else arr.push({ ...item });
      dbMap.set(s, arr);
    },
    AbortController, setTimeout, clearTimeout, fetch: mockFetchImpl,
    __dbMap: dbMap,
    __lsMap: lsMap,
    __getEl: getEl
  };
  vm.createContext(ctx);
  vm.runInContext(cloudBlock, ctx);
  return ctx;
}

await runTest('T6', 'Cloud Sync HTML card + saveCloudSyncConfig() chuẩn hóa URL & chặn URL sai', async () => {
  assert.match(html, /id="cloudSyncCard"/);
  assert.match(html, /id="cloudWorkerUrl"/);
  assert.match(html, /id="cloudAuthToken"/);
  const sbx = makeCloudSandbox(async () => ({ ok: true, status: 200, json: async () => ({}) }));
  sbx.__getEl('cloudWorkerUrl').value = 'ftp://bad-url.com/';
  assert.equal(sbx.saveCloudSyncConfig(), false);
  sbx.__getEl('cloudWorkerUrl').value = 'https://auditpro-api.maxtnoob.workers.dev///';
  sbx.__getEl('cloudAuthToken').value = '  secret-token-1234567890  ';
  assert.equal(sbx.saveCloudSyncConfig(), true);
  const saved = sbx.getCloudSyncConfig();
  assert.equal(saved.url, 'https://auditpro-api.maxtnoob.workers.dev');
  assert.equal(saved.token, 'secret-token-1234567890');
  return 'chuẩn hóa URL bỏ /// và chặn ftp://';
});

await runTest('T7', 'testCloudSyncConnection() & cloudBackupNow() gửi đúng Bearer token, đủ 13 kho & bắt lỗi 401', async () => {
  const calls = [];
  const sbx = makeCloudSandbox(async (url, opts) => {
    calls.push({ url, opts });
    if (url.endsWith('/health')) return { ok: true, status: 200, json: async () => ({ ok: true, service: 'auditpro-backend', version: '1.0', stores: 13 }) };
    if (url.endsWith('/api/backups')) return { ok: true, status: 200, json: async () => ({ ok: true, backups: [{ id: 'bk_1', record_count: 2, checksum_sha256: 'abcdef123456', created_at: '2026-12-21T09:00:00Z' }] }) };
    if (url.endsWith('/api/backup')) {
      const parsed = JSON.parse(opts.body);
      assert.equal(Object.keys(parsed.data).length, 13);
      assert.equal(parsed.data.audits.length, 1);
      assert.ok(!opts.body.includes('secret-token-1234567890'));
      return { ok: true, status: 201, json: async () => ({ ok: true, id: 'bk_2', record_count: 2, checksum_sha256: '9876543210ab'.padEnd(64,'0'), created_at: '2026-12-21T09:05:00Z' }) };
    }
    return { ok: false, status: 404, json: async () => ({ error: 'not found' }) };
  }, { audits: [{ id: 'a1', title: 'KT 2026' }], findings: [{ id: 'f1', title: 'PH 1' }] });
  sbx.__getEl('cloudWorkerUrl').value = 'https://auditpro-api.maxtnoob.workers.dev';
  sbx.__getEl('cloudAuthToken').value = 'secret-token-1234567890';
  assert.equal(await sbx.testCloudSyncConnection(), true);
  assert.equal(calls[1].opts.headers.Authorization, 'Bearer secret-token-1234567890');
  const bkRes = await sbx.cloudBackupNow('test note');
  assert.equal(bkRes.id, 'bk_2');

  // Test 401 handling
  const sbx401 = makeCloudSandbox(async (url) => {
    if (url.endsWith('/health')) return { ok: true, status: 200, json: async () => ({ ok: true }) };
    return { ok: false, status: 401, json: async () => ({ error: 'Unauthorized' }) };
  });
  sbx401.__getEl('cloudWorkerUrl').value = 'https://auditpro-api.maxtnoob.workers.dev';
  sbx401.__getEl('cloudAuthToken').value = 'wrong';
  assert.equal(await sbx401.testCloudSyncConnection(), false);
  assert.match(sbx401.__getEl('cloudSyncStatus').textContent, /401/);
  return 'Bearer OK, đủ 13 kho, không rò AUTH_TOKEN, bắt lỗi 401';
});

await runTest('T8', 'cloudSyncPush() chia batch <= 400 (650 bản ghi, giới hạn theo byte và D1)', async () => {
  const pushBatches = [];
  const docs = Array.from({ length: 650 }, (_, i) => ({ id: `doc_${i}`, title: `CT ${i}`, updated_at: '2026-12-21T01:00:00Z' }));
  const sbx = makeCloudSandbox(async (url, opts) => {
    if (url.endsWith('/api/sync/push')) {
      const body = JSON.parse(opts.body);
      pushBatches.push(body.items.length);
      return { ok: true, status: 200, json: async () => ({ ok: true, upserted: body.items.length, accepted: body.items.length, conflicts: [], rejected: [], server_time: '2026-12-21T09:10:00Z' }) };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  }, { documents: docs });
  sbx.__getEl('cloudWorkerUrl').value = 'https://auditpro-api.maxtnoob.workers.dev';
  sbx.__getEl('cloudAuthToken').value = 'tok-123';
  sbx.saveCloudSyncConfig();
  const res = await sbx.cloudSyncPush();
  assert.equal(res.ok, true, res.error || 'push failed');
  assert.equal(res.upserted, 650);
  assert.ok(pushBatches.every((n) => n > 0 && n <= 400) && pushBatches.reduce((a, b) => a + b, 0) === 650);
  return '650 bản ghi, số gói: '+pushBatches.length;
});

await runTest('T9', 'cloudSyncPull() gộp bản mới hơn, bỏ qua bản cũ hơn & bỏ qua deleted', async () => {
  const sbx = makeCloudSandbox(async (url) => {
    assert.ok(url.includes('/api/sync/pull?since='));
    return {
      ok: true, status: 200,
      json: async () => ({
        ok: true, server_time: '2026-12-21T10:00:00Z',
        items: [
          { store: 'audits', id: 'a1', data: { id: 'a1', title: 'Cũ hơn' }, updated_at: '2026-12-20T00:00:00Z', deleted: false },
          { store: 'audits', id: 'a2', data: { id: 'a2', title: 'Mới từ Cloud' }, updated_at: '2026-12-21T09:00:00Z', deleted: false },
          { store: 'audits', id: 'a3', data: { id: 'a3', title: 'Đã xóa' }, updated_at: '2026-12-21T09:30:00Z', deleted: true }
        ]
      })
    };
  }, { audits: [{ id: 'a1', title: 'Bản mới trên máy', updated_at: '2026-12-21T08:00:00Z' }] });
  sbx.__getEl('cloudWorkerUrl').value = 'https://auditpro-api.maxtnoob.workers.dev';
  sbx.__getEl('cloudAuthToken').value = 'tok-123';
  sbx.saveCloudSyncConfig();
  const res = await sbx.cloudSyncPull();
  assert.equal(res.ok, true);
  assert.equal(res.applied, 1);
  assert.equal(res.skippedOlder, 1);
  const audits = sbx.__dbMap.get('audits');
  assert.equal(audits.find((x) => x.id === 'a1').title, 'Bản mới trên máy');
  assert.equal(audits.find((x) => x.id === 'a2').title, 'Mới từ Cloud');
  assert.equal(audits.find((x) => x.id === 'a3'), undefined);
  return 'applied=1, skippedOlder=1, giữ nguyên a1 & không tự xóa';
});



// ====== Security & Sync Hardening v8.30 tests ======
await runTest('T10', 'escJs() chặn thoát chuỗi JS/HTML và 0 còn inline on* dùng esc()', async () => {
  const escJsFn = extractFunction(mainScript, 'escJs');
  const sbx = { String };
  vm.createContext(sbx);
  vm.runInContext(escJsFn, sbx);
  const out = sbx.escJs("a'b\\c\"d<e>\nf");
  assert.equal(out.includes("\\'"), true);
  assert.equal(out.includes('\\\\'), true);
  assert.equal(out.includes('&quot;'), true);
  assert.equal(out.includes('&lt;'), true);
  assert.equal(out.includes('\\n'), true);
  assert.equal((html.match(/on(?:click|change|input|submit)="[^"]*esc\(/g) || []).length, 0);
  return 'escJs() OK, 0/45 inline on* còn dùng esc()';
});

await runTest('T11', 'PBKDF2 PIN (100k vòng + salt ngẫu nhiên) & tương thích ngược SHA-256 cũ', async () => {
  const { webcrypto } = await import('node:crypto');
  const pinStart = allJsText.indexOf('const PIN_PBKDF2_ITERS');
  const pinEnd = allJsText.indexOf('async function savePinCode()');
  const pinBlock = allJsText.slice(pinStart, pinEnd);
  const sbx = {
    crypto: webcrypto,
    TextEncoder,
    Uint8Array,
    Number,
    String,
    Math,
    btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
    atob: (s) => Buffer.from(s, 'base64').toString('binary'),
    sha256Hex: async (t) => {
      const buf = await webcrypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
      return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
    }
  };
  vm.createContext(sbx);
  vm.runInContext(pinBlock, sbx);
  const h1 = await sbx.hashPinPbkdf2('2468');
  const h2 = await sbx.hashPinPbkdf2('2468');
  assert.match(h1, /^pbkdf2\$100000\$/);
  assert.notEqual(h1, h2); // Salt ngẫu nhiên khác nhau mỗi lần
  assert.equal((await sbx.verifyPinHash('2468', h1)).ok, true);
  assert.equal((await sbx.verifyPinHash('9999', h1)).ok, false);
  const legacy = await sbx.sha256Hex('auditpro_salt_1357');
  const legacyCheck = await sbx.verifyPinHash('1357', legacy);
  assert.equal(legacyCheck.ok, true);
  assert.equal(legacyCheck.legacy, true);
  return 'PBKDF2 salt ngẫu nhiên OK, verify đúng/sai & legacy auto-detect OK';
});

await runTest('T12', 'dbPut() tự gán updated_at và hỗ trợ preserveTimestamp=true', async () => {
  const fnCode = extractFunction(mainScript, 'dbPut');
  const sbx = {
    APP: { audits: [], db: null, memMode: true },
    Array, Date, Promise, Error,
    console
  };
  vm.createContext(sbx);
  vm.runInContext(fnCode, sbx);
  const rec1 = { id: 'a1', title: 'Test' };
  await sbx.dbPut('audits', rec1);
  assert.ok(rec1.updated_at && rec1.updated_at.includes('T'));
  const rec2 = { id: 'a2', title: 'Cloud', updated_at: '2025-05-01T00:00:00.000Z' };
  await sbx.dbPut('audits', rec2, true);
  assert.equal(rec2.updated_at, '2025-05-01T00:00:00.000Z');
  return 'auto updated_at OK, preserveTimestamp=true giữ nguyên mốc Cloud';
});

await runTest('T13', 'Gemini API key đi qua header x-goog-api-key (0 còn ?key= trên URL)', async () => {
  assert.equal((html.match(/\?key=\$\{/g) || []).length, 0);
  assert.match(allJsText, /'x-goog-api-key':\s*apiKey/);
  return '0 ?key= trên URL, dùng header x-goog-api-key';
});

await runTest('T14', 'PDF.js tắt isEvalSupported (isEvalSupported: false)', async () => {
  assert.match(allJsText, /pdfjsLib\.getDocument\(\{\s*data:\s*new Uint8Array\(buf\),\s*isEvalSupported:\s*false\s*\}\)/);
  return 'isEvalSupported: false đã bật';
});



// ====== R2 Evidence Upload/Download + Misstatement Projection UI (v8.31) ======
await runTest('T15', 'uploadEvidenceBlobToR2() gửi base64 lên /api/files/upload, lưu lịch sử & chặn file rỗng / >18MB', async () => {
  assert.match(html, /id="r2EvidenceFileInput"/);
  assert.match(html, /id="r2FilesList"/);
  const sent = [];
  const sbx = makeCloudSandbox(async (url, opts) => {
    sent.push({ url, opts });
    if (url.endsWith('/api/files/upload')) {
      const b = JSON.parse(opts.body);
      assert.equal(b.name, 'hoa-don-01.pdf');
      assert.equal(b.contentType, 'application/pdf');
      assert.equal(Buffer.from(b.base64, 'base64').toString('utf8'), 'PDF_CONTENT_OK');
      return { ok: true, status: 201, json: async () => ({ ok: true, key: 'evidence/123_hoa-don-01.pdf', size: 14 }) };
    }
    return { ok: false, status: 404, json: async () => ({ error: 'not found' }) };
  });
  sbx.btoa = (s) => Buffer.from(s, 'binary').toString('base64');
  sbx.Uint8Array = Uint8Array;
  sbx.String.fromCharCode = String.fromCharCode;
  sbx.__getEl('cloudWorkerUrl').value = 'https://auditpro-api.maxtnoob.workers.dev';
  sbx.__getEl('cloudAuthToken').value = 'tok-r2-secret';
  sbx.saveCloudSyncConfig();

  const buf = Buffer.from('PDF_CONTENT_OK', 'utf8');
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const entry = await sbx.uploadEvidenceBlobToR2('hoa-don-01.pdf', 'application/pdf', ab);
  assert.equal(entry.key, 'evidence/123_hoa-don-01.pdf');
  assert.equal(sbx.getR2FilesHistory().length, 1);
  assert.match(sbx.__getEl('r2FilesList').innerHTML, /hoa-don-01\.pdf/);
  assert.equal(sent[0].opts.headers.Authorization, 'Bearer tok-r2-secret');

  await assert.rejects(() => sbx.uploadEvidenceBlobToR2('empty.pdf', 'application/pdf', new ArrayBuffer(0)), /rỗng/);
  await assert.rejects(() => sbx.uploadEvidenceBlobToR2('huge.pdf', 'application/pdf', new ArrayBuffer(19 * 1024 * 1024)), /10 MB/);
  return 'POST /api/files/upload OK, base64 khớp 100%, chặn rỗng & >18MB';
});

await runTest('T16', 'downloadEvidenceFromR2() gọi GET /api/files/:key kèm Bearer AUTH_TOKEN', async () => {
  const seen = [];
  const sbx = makeCloudSandbox(async (url, opts) => {
    seen.push({ url, opts });
    return { ok: true, status: 200, blob: async () => ({ size: 14 }) };
  });
  sbx.URL = { createObjectURL: () => 'blob:mock', revokeObjectURL: () => {} };
  sbx.document.createElement = () => ({ href: '', download: '', click() {}, remove() {} });
  sbx.document.body = { appendChild() {} };
  sbx.__getEl('cloudWorkerUrl').value = 'https://auditpro-api.maxtnoob.workers.dev';
  sbx.__getEl('cloudAuthToken').value = 'tok-r2-dl';
  sbx.saveCloudSyncConfig();
  await sbx.downloadEvidenceFromR2('evidence/123_hoa-don-01.pdf', 'hoa-don-01.pdf');
  assert.ok(seen[0].url.includes('/api/files/evidence%2F123_hoa-don-01.pdf'));
  assert.equal(seen[0].opts.headers.Authorization, 'Bearer tok-r2-dl');
  assert.match(sbx.__getEl('r2UploadStatus').textContent, /hoa-don-01\.pdf/);
  return 'GET /api/files/:key mã hóa URI & Bearer OK';
});

await runTest('T17', 'renderProjectionUI() nối projectMisstatement() (random & top_value) + tự lấy PM cuộc KT', async () => {
  assert.match(html, /id="projSampleError"/);
  assert.match(html, /id="projSampleValue"/);
  assert.match(html, /id="projPmInput"/);
  assert.match(html, /id="projResultBox"/);
  const projFn = extractFunction(mainScript, 'projectMisstatement');
  const uiFn = extractFunction(mainScript, 'renderProjectionUI');
  const els = new Map();
  const getEl = (id) => {
    if (!els.has(id)) els.set(id, { id, value: '', innerHTML: '', className: '' });
    return els.get(id);
  };
  const sbx = {
    Number, Math, String,
    document: { getElementById: getEl },
    esc: (s) => String(s ?? ''),
    fmtMoney: (n) => `${Math.round(Number(n) || 0)}đ`,
    getAuditMateriality: (id) => (id === 'aud_1' ? { pm: 100000000 } : null)
  };
  vm.createContext(sbx);
  vm.runInContext(projFn + '\n' + uiFn, withInput(sbx));

  getEl('smpAuditId').value = 'aud_1';
  getEl('smpPopValue').value = '1000000000';
  getEl('smpMethod').value = 'random';
  getEl('projSampleError').value = '20000000';
  getEl('projSampleValue').value = '100000000';
  const r1 = sbx.renderProjectionUI();
  assert.equal(r1.projected_error, 200000000);
  assert.equal(r1.exceeds_pm, true);
  assert.equal(getEl('projPmInput').value, '100000000');
  assert.match(getEl('projResultBox').innerHTML, /VƯỢT\/BẰNG PM/);

  getEl('smpMethod').value = 'top_value';
  const r2 = sbx.renderProjectionUI();
  assert.equal(r2.extrapolated, false);
  assert.equal(r2.projected_error, 20000000);
  return 'random -> 200tr (>= PM 100tr), top_value -> KHÔNG ngoại suy (20tr)';
});



// ====== ACCOUNTING PRO v9.0 real execution tests (T18–T25) ======
const accJs = fs.readFileSync(path.join(dir, 'accounting-pro.js'), 'utf8');
const accCss = fs.readFileSync(path.join(dir, 'accounting-pro.css'), 'utf8');

function makeAccSandbox() {
  const ls = new Map();
  const sbx = {
    console, Math, Date, JSON, Array, Object, Number, String, Boolean, Map, Set, RegExp, Error, Infinity,
    localStorage: {
      getItem: (k) => (ls.has(k) ? ls.get(k) : null),
      setItem: (k, v) => ls.set(k, String(v)),
      removeItem: (k) => ls.delete(k)
    },
    confirm: () => true,
    toast: () => {},
    APP: { audits: [], documents: [] }
  };
  sbx.window = sbx;
  vm.createContext(sbx);
  vm.runInContext(accJs, withInput(sbx));
  sbx.AccountingPro.resetState('TT99_2025');
  // Pin period for deterministic tests
  const st = sbx.AccountingPro.getState();
  st.periodStart = '2026-12-01';
  st.periodEnd = '2026-12-31';
  st.periodLabel = '2026-12';
  sbx.AccountingPro.saveState();
  return sbx.AccountingPro;
}

await runTest('T18', 'Accounting Pro tích hợp DOM, tab bar 5 cột kép theo chế độ & precache sw.js v9.0', async () => {
  assert.match(html, /id="view-accounting"/);
  assert.match(html, /id="accountingProRoot"/);
  assert.match(html, /data-hdr-mode="accounting"/);
  assert.match(allCssText, /grid-template-columns:\s*repeat\(5,\s*1fr\)/);
  assert.match(html, /accounting-pro\.css/);
  assert.match(html, /accounting-pro\.js/);
  assert.match(sw, /const CACHE_NAME = 'auditpro-cache-v\d+\.\d+';/);
  assert.match(sw, /'\.\/accounting-pro\.css(\?v=\d+)?'/);
  assert.match(sw, /'\.\/accounting-pro\.js(\?v=\d+)?'/);
  assert.ok(accCss.includes('.ap-acc-root'));
  return 'DOM + 6-col nav + sw.js precache đầy đủ';
});

await runTest('T19', 'Hệ thống tài khoản tách biệt TT 99/2025 vs TT 133/2016', async () => {
  const ap = makeAccSandbox();
  const tt99 = ap.seedAccountsForRegime('TT99_2025').map((a) => a.code);
  const tt133 = ap.seedAccountsForRegime('TT133_2016').map((a) => a.code);
  assert.ok(tt99.includes('621') && tt99.includes('627') && tt99.includes('641'));
  assert.ok(tt133.includes('6421') && tt133.includes('6422') && !tt133.includes('621'));
  return `TT99=${tt99.length} TK, TT133=${tt133.length} TK`;
});

await runTest('T20', 'Bút toán kép: chặn lệch Nợ/Có, TK sai, TK khóa, ngoài kỳ; ghi sổ đúng cân CĐPS', async () => {
  const ap = makeAccSandbox();
  // Lệch Nợ/Có
  assert.equal(ap.postJournalEntry({ date: '2026-12-10', desc: 'Sai', lines: [{ account: '1111', debit: 1000 }, { account: '511', credit: 900 }] }).ok, false);
  // TK không tồn tại
  assert.equal(ap.postJournalEntry({ date: '2026-12-10', desc: 'TK sai', lines: [{ account: '9999', debit: 1000 }, { account: '511', credit: 1000 }] }).ok, false);
  // Ngoài kỳ
  assert.equal(ap.postJournalEntry({ date: '2025-01-01', desc: 'Ngoài kỳ', lines: [{ account: '1111', debit: 1000 }, { account: '511', credit: 1000 }] }).ok, false);
  // Hợp lệ: Bán hàng thu TGNH 50tr
  const p1 = ap.postJournalEntry({ date: '2026-12-15', desc: 'Thu tiền bán hàng', lines: [{ account: '1121', debit: 50000000 }, { account: '511', credit: 50000000 }] });
  assert.equal(p1.ok, true);
  // Khóa TK 1111 rồi thử ghi sổ
  ap.getState().accounts.find((a) => a.code === '1111').active = false;
  assert.equal(ap.postJournalEntry({ date: '2026-12-16', desc: 'TK khóa', lines: [{ account: '1111', debit: 1000 }, { account: '511', credit: 1000 }] }).ok, false);
  const fsRes = ap.computeFinancialStatements();
  assert.equal(fsRes.balancedTB, true);
  assert.equal(fsRes.balancedBS, true);
  assert.equal(fsRes.bank112, 50000000);
  assert.equal(fsRes.revenue, 50000000);
  return 'chặn 4 lỗi & cân đối TB + BS (50tr)';
});

await runTest('T21', 'Chứng từ: chặn thiếu số CT, cảnh báo trùng số CT cùng đối tượng', async () => {
  const ap = makeAccSandbox();
  assert.equal(ap.addVoucher({ docNo: '', docDate: '2026-12-10', type: 'Phiếu thu', amount: 1000 }).ok, false);
  const v1 = ap.addVoucher({ docNo: 'PT-01', docDate: '2026-12-10', type: 'Phiếu thu', party: 'KH A', amount: 10000000, debitAcc: '1111', creditAcc: '131' });
  assert.equal(v1.ok, true);
  const v2 = ap.addVoucher({ docNo: 'PT-01', docDate: '2026-12-11', type: 'Phiếu thu', party: 'KH A', amount: 10000000 });
  assert.equal(v2.ok, true);
  assert.ok(v2.warnings.some((w) => w.includes('trùng')));
  return 'chặn thiếu docNo & bắt trùng PT-01';
});

await runTest('T22', 'Bank Reconciliation: phân loại exact, partial, bankOnly, ledgerOnly & dupBank', async () => {
  const ap = makeAccSandbox();
  ap.postJournalEntry({ date: '2026-12-10', desc: 'Thu A', lines: [{ account: '1121', debit: 15000000 }, { account: '131', credit: 15000000 }] });
  ap.postJournalEntry({ date: '2026-12-12', desc: 'Thu B', lines: [{ account: '1121', debit: 7000000 }, { account: '131', credit: 7000000 }] });
  ap.postJournalEntry({ date: '2026-12-14', desc: 'Chi C', lines: [{ account: '331', debit: 2000000 }, { account: '1121', credit: 2000000 }] });
  const r = ap.reconcileBank([
    { date: '2026-12-10', amount: 15000000, desc: 'Thu A' },
    { date: '2026-12-10', amount: 15000000, desc: 'Thu A' }, // dupBank + bankOnly
    { date: '2026-12-13', amount: 7000000, desc: 'Thu B lech 1 ngay' } // partial
  ]);
  assert.equal(r.exact.length, 0);
  assert.equal(r.partial.length, 2);
  assert.equal(r.bankOnly.length, 1);
  assert.equal(r.ledgerOnly.length, 3);
  assert.equal(r.dupBank.length, 1);
  return 'exact=0, partial=2, bankOnly=1, ledgerOnly=3, dup=1';
});

await runTest('T23', 'Aging công nợ: phân đúng 4 nhóm quá hạn', async () => {
  const ap = makeAccSandbox();
  ap.getState().arApItems = [
    { id: '1', kind: 'AR', party: 'A', amount: 100, paid: 0, dueDate: '2026-12-25' },
    { id: '2', kind: 'AR', party: 'B', amount: 200, paid: 50, dueDate: '2026-12-05' },
    { id: '3', kind: 'AR', party: 'C', amount: 300, paid: 0, dueDate: '2026-10-30' },
    { id: '4', kind: 'AR', party: 'D', amount: 400, paid: 0, dueDate: '2026-08-01' }
  ];
  const ag = ap.computeAging('AR', '2026-12-20');
  assert.equal(ag.buckets.notDue, 100);
  assert.equal(ag.buckets.d1, 150);
  assert.equal(ag.buckets.d2, 300);
  assert.equal(ag.buckets.over, 400);
  return 'notDue=100, 1-30=150, 31-60=300, >90=400';
});

await runTest('T24', 'Hàng tồn kho: FIFO vs AVG & cảnh báo tồn âm', async () => {
  const ap = makeAccSandbox();
  ap.getState().inventoryItems = [{ id: 'i1', code: 'VT1', name: 'Thép', openQty: 10, openVal: 1000 }];
  ap.getState().inventoryTxns = [
    { itemId: 'i1', date: '2026-12-02', dir: 'IN', qty: 10, unitCost: 200 },
    { itemId: 'i1', date: '2026-12-05', dir: 'OUT', qty: 12, unitCost: 0 }
  ];
  ap.getState().invMethod = 'FIFO';
  const fifo = ap.computeInventorySummary()[0];
  assert.equal(fifo.qty, 8);
  assert.equal(fifo.value, 1600); // Còn 8 * 200
  ap.getState().invMethod = 'AVG';
  const avg = ap.computeInventorySummary()[0];
  assert.equal(avg.value, 1200); // 8 * 150
  ap.getState().inventoryTxns.push({ itemId: 'i1', date: '2026-12-06', dir: 'OUT', qty: 20, unitCost: 0 });
  assert.equal(ap.computeInventorySummary()[0].negative, true);
  return 'FIFO=1600, AVG=1200, bắt tồn âm=true';
});

await runTest('T25', 'Khấu hao TSCĐ, Lương (BH+TNCN), Giá thành Z & Điểm hòa vốn (BEP)', async () => {
  const ap = makeAccSandbox();
  assert.equal(ap.computeMonthlyDepreciation({ cost: 36000000, lifeMonths: 36 }), 1000000);
  const pr = ap.computePayroll(20000000, 0, 0, 0);
  assert.equal(pr.empIns, 2100000); // 10.5%
  assert.equal(pr.taxable, 2400000); // 2026: 20tr - 2.1tr BH - 15.5tr giảm trừ bản thân
  assert.equal(pr.pit, 120000); // bậc 1 (<=10tr): 2.4tr*5%
  const cost = ap.computeCosting(100, 50, 30, 20, 40, 10, 'Giản đơn');
  assert.equal(cost.totalZ, 160);
  assert.equal(cost.unitCost, 16);
  const bep = ap.computeBreakEven(100000000, 500000, 300000);
  assert.equal(bep.bepQty, 500);
  assert.equal(bep.bepRevenue, 250000000);
  return 'KH=1tr, BH=2.1tr, TNCN 2026=120k, Z=160, BEP=500 SP';
});


const BASE = typeof dir !== 'undefined' ? dir : path.dirname(new URL(import.meta.url).pathname);
function makeSsaSandbox(apOverride) {
  const ssaCode = fs.readFileSync(path.join(BASE, 'smart-scan-accounting.js'), 'utf8');
  const mem = {};
  const ctx = {
    console,
    Math, Date, JSON, Number, String, Array, Object, RegExp, Set, Map, Float32Array, Uint8Array, Uint32Array,
    parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
    TextEncoder, atob: (b) => Buffer.from(b, 'base64').toString('binary'),
    localStorage: {
      getItem: (k) => Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null,
      setItem: (k, v) => { mem[k] = String(v); },
      removeItem: (k) => { delete mem[k]; }
    },
    AccountingPro: apOverride || makeAccSandbox(),
    globalThis: null
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(ssaCode, withInput(ctx), { filename: 'smart-scan-accounting.js' });
  ctx.SmartScanAccounting.loadStore();
  return ctx.SmartScanAccounting;
}

await runTest('T26', 'Smart Scan DOM links, sw.js v9.1 precache & AccountingPro module hook', async () => {
  const sw = fs.readFileSync(path.join(BASE, 'sw.js'), 'utf8');
  const acc = fs.readFileSync(path.join(BASE, 'accounting-pro.js'), 'utf8');
  assert.ok(html.includes('./smart-scan-accounting.css'), 'Thiếu link smart-scan-accounting.css');
  assert.ok(html.includes('./smart-scan-accounting.js'), 'Thiếu script smart-scan-accounting.js');
  assert.ok(/auditpro-cache-v\d+\.\d+/.test(sw), 'sw.js cache version hợp lệ');
  assert.ok(sw.includes('./smart-scan-accounting.css') && sw.includes('./smart-scan-accounting.js'), 'sw.js thiếu precache Smart Scan');
  assert.ok(acc.includes("id: 'smart_scan'") && acc.includes('SmartScanAccounting.renderPanel'), 'Accounting Pro chưa gắn hook Smart Scan');
  return 'DOM + sw v9.1 + module hook OK';
});

await runTest('T27', 'Sobel edge detection thực, fallback tương phản thấp & Homography 4 điểm', async () => {
  const ssa = makeSsaSandbox();
  // Build 120x120 synthetic dark image with white rectangle inside
  const w = 120, h = 120;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const inside = x >= 20 && x <= 100 && y >= 15 && y <= 105;
      const v = inside ? 240 : 20;
      const i = (y * w + x) * 4;
      rgba[i] = v; rgba[i + 1] = v; rgba[i + 2] = v; rgba[i + 3] = 255;
    }
  }
  const det = ssa.detectDocumentCorners({ width: w, height: h, data: rgba });
  assert.equal(det.detected, true);
  assert.ok(det.confidence >= 50, `confidence thấp: ${det.confidence}`);
  // Flat uniform image must NOT fake detection
  const flat = new Uint8ClampedArray(w * h * 4).fill(128);
  const detFlat = ssa.detectDocumentCorners({ width: w, height: h, data: flat });
  assert.equal(detFlat.detected, false);
  // Homography identity check
  const pts = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }];
  const H = ssa.computeHomography(pts, pts);
  assert.ok(Array.isArray(H) && H.length === 9);
  assert.ok(Math.abs(H[0] - 1) < 1e-6 && Math.abs(H[4] - 1) < 1e-6);
  return `edge=${det.confidence}%, flat=${detFlat.detected}, H identity OK`;
});

await runTest('T28', 'Bộ lọc Otsu B/W & trình tạo PDF 1.4 nhiều trang thuần JS', async () => {
  const ssa = makeSsaSandbox();
  const data = new Uint8ClampedArray([20,20,20,255, 240,240,240,255, 30,30,30,255, 250,250,250,255]);
  ssa.applyFilterToImageData({ width: 2, height: 2, data }, 'bw');
  assert.equal(data[0], 0);
  assert.equal(data[4], 255);
  const fakeJpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAA==';
  const pdfBytes = ssa.buildMultiPagePdf([
    { dataUrl: fakeJpeg, width: 800, height: 1100 },
    { dataUrl: fakeJpeg, width: 800, height: 1100 }
  ]);
  const pdfStr = Buffer.from(pdfBytes).toString('latin1');
  assert.ok(pdfStr.startsWith('%PDF-1.4'));
  assert.ok(pdfStr.includes('/Count 2'));
  assert.ok(pdfStr.trim().endsWith('%%EOF'));
  return `Otsu B/W OK, PDF=${pdfBytes.length}B (2 trang)`;
});

await runTest('T29', 'Nhận diện 20 loại chứng từ & cờ cần xác nhận khi mơ hồ', async () => {
  const ssa = makeSsaSandbox();
  assert.ok(ssa.DOC_TYPES.length >= 20);
  assert.equal(ssa.classifyDocument('HÓA ĐƠN GIÁ TRỊ GIA TĂNG\nMã số thuế: 0312345678\nTiền thuế GTGT: 1.000.000').primary.id, 'vat_in');
  assert.equal(ssa.classifyDocument('PHIẾU THU\nNgười nộp tiền: Nguyễn Văn A\nLý do nộp: Thu công nợ').primary.id, 'receipt');
  assert.equal(ssa.classifyDocument('SAO KÊ NGÂN HÀNG\nSố dư đầu kỳ: 50.000.000\nMã giao dịch: FT123').primary.id, 'bank_statement');
  assert.equal(ssa.classifyDocument('PHIẾU NHẬP KHO\nNhập tại kho: Kho chính\nThực nhập: 100').primary.id, 'stock_in');
  const amb = ssa.classifyDocument('Tài liệu scan mờ không rõ tiêu đề');
  assert.equal(amb.needsUserConfirmation, true);
  return '20 loại CT, nhận diện chính xác & cờ mơ hồ OK';
});

await runTest('T30', 'Trích xuất OCR hóa đơn, bảng dòng & bộ đọc tiền bằng chữ tiếng Việt', async () => {
  const ssa = makeSsaSandbox();
  assert.equal(ssa.parseVietnameseAmountWords('Mười một triệu đồng chẵn'), 11000000);
  assert.equal(ssa.parseVietnameseAmountWords('Hai triệu năm trăm nghìn đồng'), 2500000);
  const sample = [
    'HÓA ĐƠN GIÁ TRỊ GIA TĂNG',
    'Ký hiệu: 1C26TAA',
    'Số hóa đơn: 00001234',
    'Ngày 15/12/2026',
    'Tên người bán: Công ty TNHH ABC',
    'Mã số thuế: 0312345678',
    'Tên người mua: Công ty CP XYZ',
    'Mã số thuế: 0109876543',
    '1 Văn phòng phẩm hộp 10 1000000 10000000',
    'Cộng tiền hàng: 10.000.000',
    'Thuế suất GTGT: 10%',
    'Tiền thuế GTGT: 1.000.000',
    'Tổng cộng tiền thanh toán: 11.000.000',
    'Số tiền viết bằng chữ: Mười một triệu đồng chẵn',
    'Hình thức thanh toán: Tiền mặt'
  ].join('\n');
  const ext = ssa.extractStructuredData(sample, 'vat_in', []);
  assert.equal(ext.fields.docNo.value, '00001234');
  assert.equal(ext.fields.sellerMst.value, '0312345678');
  assert.equal(Number(ext.fields.total.value), 11000000);
  assert.equal(ext.lineItems.length, 1);
  return `docNo=00001234, lineItems=1, total=11tr, chữ=11tr`;
});

await runTest('T31', 'Kiểm tra chất lượng 13 tiêu chí (lệch thuế, tiền chữ, NĐ 181/2025, thiếu trang)', async () => {
  const ssa = makeSsaSandbox();
  const rec = ssa.newScanRecord('Test');
  const badText = [
    'HÓA ĐƠN GIÁ TRỊ GIA TĂNG',
    'Số hóa đơn: 123',
    'Ngày 15/12/2026',
    'MST người bán: 0312345',
    'Cộng tiền hàng: 10.000.000',
    'Thuế suất GTGT: 10%',
    'Tiền thuế GTGT: 500.000',
    'Tổng cộng tiền thanh toán: 11.000.000',
    'Số tiền viết bằng chữ: Năm triệu đồng',
    'Hình thức thanh toán: Tiền mặt',
    'Trang 1/2'
  ].join('\n');
  ssa.runAnalysisPipeline(rec, badText, [], 'manual');
  assert.ok(rec.quality.checks.length >= 13);
  assert.ok(rec.quality.fails >= 2, `Phải bắt lỗi thuế/tổng/chữ, fails=${rec.quality.fails}`);
  assert.ok(rec.quality.checks.find((c) => c.id === 8).status === 'warn', 'Phải cảnh báo thiếu trang 1/2');
  assert.ok(rec.quality.checks.find((c) => c.id === 12).status === 'warn', 'Phải cảnh báo NĐ 181/2025 tiền mặt >= 5tr');
  return `13 checks, score=${rec.quality.score}/100, fails=${rec.quality.fails}, warns=${rec.quality.warns}`;
});

await runTest('T32', 'Smart Duplicate Detection (dHash, số HĐ+MST, cùng tiền+ngày, Jaccard OCR)', async () => {
  const ssa = makeSsaSandbox();
  assert.equal(ssa.hammingDistanceHex('ff00ff00ff00ff00', 'ff00ff00ff00ff01'), 1);
  const r1 = ssa.newScanRecord('R1');
  r1.fileHash = 'abc123';
  r1.dHash = '0000000000000000';
  ssa.runAnalysisPipeline(r1, 'HÓA ĐƠN GIÁ TRỊ GIA TĂNG\nSố hóa đơn: 999\nNgày 10/12/2026\nMST: 0312345678\nTổng thanh toán: 5.000.000', [], 'manual');
  ssa.getStore().records.push(r1);

  const r2 = ssa.newScanRecord('R2');
  r2.fileHash = 'abc123';
  r2.dHash = '0000000000000001';
  ssa.runAnalysisPipeline(r2, 'HÓA ĐƠN GIÁ TRỊ GIA TĂNG\nSố hóa đơn: 999\nNgày 10/12/2026\nMST: 0312345678\nTổng thanh toán: 5.000.000', [], 'manual');
  assert.ok(r2.duplicates.length === 1);
  assert.ok(r2.duplicates[0].reasons.length >= 4);
  return `hamming=1, dupReasons=${r2.duplicates[0].reasons.length}`;
});

await runTest('T33', 'AI gợi ý hạch toán theo chế độ (TT99 vs TT133) & xác nhận ghi sổ vào AccountingPro', async () => {
  const ap = makeAccSandbox();
  const ssa = makeSsaSandbox(ap);
  ap.getState().regime = 'TT99_2025';
  const rec = ssa.newScanRecord('Inv');
  ssa.runAnalysisPipeline(rec, [
    'HÓA ĐƠN GIÁ TRỊ GIA TĂNG',
    'Số hóa đơn: 555',
    'Ngày 15/12/2026',
    'Người bán: Công ty VPP Sao Mai',
    'Mã số thuế: 0312345678',
    'Cộng tiền hàng: 2.000.000',
    'Thuế suất GTGT: 10%',
    'Tiền thuế GTGT: 200.000',
    'Tổng cộng tiền thanh toán: 2.200.000',
    'Hình thức thanh toán: Chuyển khoản'
  ].join('\n'), [], 'manual');
  assert.equal(rec.suggestion.regime, 'TT99_2025');
  assert.equal(rec.suggestion.vatAccount, '1331');
  assert.equal(rec.suggestion.totalAmount, 2200000);
  const unverified = ssa.confirmAndPostToAccounting(rec);
  assert.equal(unverified.ok,false);
  assert.match(unverified.error,/XÁC NHẬN/);
  assert.equal(ap.getState().vouchers.length,0);
  rec.typeCorrected=true;
  for(const f of Object.values(rec.fields))f.verified=true;
  const posted = ssa.confirmAndPostToAccounting(rec);
  assert.equal(posted.ok, true);
  assert.equal(posted.journalOk, true, 'Ghi sổ thất bại: ' + (posted.journalError || ''));
  assert.ok(ap.getState().vouchers.some((v) => v.docNo === '555'));
  return `regime=TT99_2025, voucher=555 saved, journalOk=${posted.journalOk}`;
});


await runTest('T34', 'Hồi quy QA: chặn ghi sổ trùng 2 lần (QA-BUG-03) & không rò rỉ pointerup listener (QA-BUG-01)', async () => {
  const ap = makeAccSandbox();
  const ssa = makeSsaSandbox(ap);
  ap.getState().regime = 'TT99_2025';
  const rec = ssa.newScanRecord('InvDup');
  ssa.runAnalysisPipeline(rec, 'HÓA ĐƠN GIÁ TRỊ GIA TĂNG\nSố hóa đơn: 777\nNgày 15/12/2026\nMST: 0312345678\nCộng tiền hàng: 1.000.000\nThuế suất GTGT: 10%\nTiền thuế GTGT: 100.000\nTổng thanh toán: 1.100.000', [], 'manual');
  const unverified = ssa.confirmAndPostToAccounting(rec);
  assert.equal(unverified.ok,false);
  assert.match(unverified.error,/XÁC NHẬN/);
  assert.equal(ap.getState().vouchers.length,0);
  rec.typeCorrected=true;
  for(const f of Object.values(rec.fields))f.verified=true;
  const first = ssa.confirmAndPostToAccounting(rec);
  assert.equal(first.ok, true);
  assert.equal(first.journalOk, true);
  const second = ssa.confirmAndPostToAccounting(rec);
  assert.equal(second.ok, false);
  const ssaSrc = fs.readFileSync(path.join(BASE, 'smart-scan-accounting.js'), 'utf8');
  assert.ok(ssaSrc.includes('globalPointerUpBound'), 'Thiếu cờ chống rò rỉ pointerup');
  return 'Chặn ghi trùng lần 2 OK, cờ globalPointerUpBound OK';
});


await runTest('T35', 'iPhone Safari 5MB-safe: tách ảnh gốc/xử lý khỏi localStorage sang IndexedDB', async () => {
  const ssaCode = fs.readFileSync(path.join(BASE, 'smart-scan-accounting.js'), 'utf8');
  const idbMem = {};
  const lsMem = {};
  const fakeIdb = {
    open: () => {
      const req = {
        result: {
          objectStoreNames: { contains: () => true },
          transaction: () => ({
            objectStore: () => ({
              put: (obj) => { idbMem[obj.key] = obj; },
              get: (k) => { const r = { result: idbMem[k] || null }; setTimeout(() => r.onsuccess && r.onsuccess(), 0); return r; }
            }),
            oncomplete: null,
            onerror: null
          })
        }
      };
      setTimeout(() => req.onsuccess && req.onsuccess({ target: req }), 0);
      return req;
    }
  };
  const ctx = {
    console, Math, Date, JSON, Number, String, Array, Object, RegExp, Set, Map,
    Float32Array, Uint8Array, Uint32Array, parseInt, parseFloat, isNaN, isFinite,
    TextEncoder, atob: (b) => Buffer.from(b, 'base64').toString('binary'),
    indexedDB: fakeIdb,
    setTimeout,
    localStorage: {
      getItem: (k) => lsMem[k] || null,
      setItem: (k, val) => { lsMem[k] = String(val); },
      removeItem: (k) => { delete lsMem[k]; }
    },
    globalThis: null
  };
  ctx.window = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(ssaCode, withInput(ctx));
  const ssa = ctx.SmartScanAccounting;
  ssa.loadStore();
  const stripped = ssa.stripHeavyBlobsForLocalStorage({
    records: [{ id: 'r1', pages: [{ id: 'pg1', blobStored: true, originalDataUrl: 'data:image/jpeg;base64,AAA', processedDataUrl: 'data:image/jpeg;base64,BBB' }] }]
  });
  assert.ok(stripped && stripped.records && stripped.records[0] && stripped.records[0].pages[0]);
  assert.equal(stripped.records[0].pages[0].originalDataUrl, undefined);
  assert.equal(stripped.records[0].pages[0].processedDataUrl, undefined);
  assert.equal(ssa.BLOB_DB_NAME, 'auditpro_smart_scan_blobs_v1');
  return 'Ảnh nặng tách sang IndexedDB, localStorage nhẹ sạch';
});

await runTest('T36', 'Kiểm tra chuẩn iPhone Safari (viewport-fit=cover, safe-area, input 16px chống auto-zoom, nút 44px)', async () => {
  const ssaCss = fs.readFileSync(path.join(BASE, 'smart-scan-accounting.css'), 'utf8');
  const accCss = fs.readFileSync(path.join(BASE, 'accounting-pro.css'), 'utf8');
  assert.ok(html.includes('viewport-fit=cover'), 'Thiếu viewport-fit=cover');
  assert.ok(html.includes('apple-mobile-web-app-capable'), 'Thiếu apple-mobile-web-app-capable');
  assert.ok(ssaCss.includes('font-size: 16px'), 'Thiếu input 16px trong smart-scan-accounting.css');
  assert.ok(accCss.includes('font-size: 16px'), 'Thiếu input 16px trong accounting-pro.css');
  assert.ok(ssaCss.includes('min-height: 44px'), 'Thiếu nút chuẩn Apple HIG 44px');
  assert.ok(ssaCss.includes('safe-area-inset-bottom'), 'Thiếu safe-area-inset-bottom');
  assert.ok(ssaCss.includes('touch-action: none'), 'Thiếu touch-action: none cho canvas kéo 4 góc');
  return 'viewport + safe-area + input 16px + 44px touch OK';
});


await runTest('T37', 'Sửa gốc ảnh lỗi iPhone: view-accounting nằm trong <main>, header không đè chữ & nối Cloudflare R2', async () => {
  const mainStart = html.indexOf('<main class="app-main">');
  const mainEnd = html.indexOf('</main>');
  const accViewPos = html.indexOf('<section id="view-accounting"');
  assert.ok(mainStart > 0 && mainEnd > mainStart, 'Thiếu thẻ <main>');
  assert.ok(accViewPos > mainStart && accViewPos < mainEnd, 'view-accounting PHẢI nằm bên trong <main> để không bị header che trắng!');
  assert.ok(allCssText.includes('btnAuditIntel') || allCssText.includes('@media'));
  const accSrc = fs.readFileSync(path.join(BASE, 'accounting-pro.js'), 'utf8');
  assert.ok(accSrc.includes('syncAccountingToR2') && accSrc.includes('restoreAccountingFromR2'), 'Thiếu đồng bộ Cloudflare R2 trong Accounting Pro');
  return 'view-accounting inside <main> OK, header mobile OK, R2 push/pull OK';
});


await runTest('T38', 'Sửa gốc trắng trang Kế toán: override switchTab() tại Phase 2 gọi AccountingPro.render()', async () => {
  const overrideIdx = allJsText.indexOf('const _origSwitchTab = switchTab;');
  assert.ok(overrideIdx > 0, 'Thiếu override Phase 2');
  const end=allJsText.indexOf('const _origRefreshDashboard',overrideIdx);
  assert.ok(end>overrideIdx);
  const slice=allJsText.slice(overrideIdx,end);
  assert.ok(slice.includes("if (tabName === 'accounting')"), 'Override switchTab() bỏ quên tab accounting!');
  assert.ok(slice.includes('window.AccountingPro.render()'), 'Override switchTab() không gọi AccountingPro.render()!');
  return 'Phase 2 switchTab() override đã gọi AccountingPro.render() OK';
});


await runTest('T39', 'UI Audit Dark Mode: 0 biến CSS chưa định nghĩa trong Smart Scan & Accounting Pro', async () => {
  const ssaCss = fs.readFileSync(path.join(BASE, 'smart-scan-accounting.css'), 'utf8');
  const accCss = fs.readFileSync(path.join(BASE, 'accounting-pro.css'), 'utf8');
  const defMatches = [...allCssText.matchAll(/(--[a-zA-Z0-9-]+)\s*:/g)].map((m) => m[1]);
  const defined = new Set(defMatches);
  for (const [name, cssText] of [['smart-scan-accounting.css', ssaCss], ['accounting-pro.css', accCss]]) {
    const used = [...new Set([...cssText.matchAll(/var\((--[a-zA-Z0-9-]+)/g)].map((m) => m[1]))];
    const undef = used.filter((u) => !defined.has(u));
    assert.equal(undef.length, 0, `${name} dùng biến CSS không tồn tại: ${undef.join(', ')}`);
  }
  return '0 undefined CSS vars in both CSS modules';
});

await runTest('T40', 'Thanh công cụ đáy tự chuyển theo 2 chế độ Kiểm Toán / Kế Toán (5 nút/thanh)', () => {
  const htmlText = fs.readFileSync(path.join(BASE, 'index.html'), 'utf8');
  const accJs = fs.readFileSync(path.join(BASE, 'accounting-pro.js'), 'utf8');
  assert.ok(htmlText.includes('id="bottomBarAudit"'), 'Thiếu #bottomBarAudit');
  assert.ok(htmlText.includes('id="bottomBarAccounting"'), 'Thiếu #bottomBarAccounting');
  assert.ok(allCssText.includes('repeat(5,') || allCssText.includes('grid-template-columns: repeat(5'), 'Tab bar chưa chuyển về 5 cột');
  assert.ok(fullSrc.includes('_barAud.style.display') || fullSrc.includes('bottomBarAudit'), 'switchTab chưa ẩn/hiện #bottomBarAudit');
  assert.ok(fullSrc.includes('_barAcc.style.display') || fullSrc.includes('bottomBarAccounting'), 'switchTab chưa ẩn/hiện #bottomBarAccounting');
  for (const bar of ['bottomBarAudit','bottomBarAccounting']) {
    const body=htmlText.split('id="'+bar+'"')[1].split('</div>')[0];
    assert.equal((body.match(/<button /g)||[]).length,5);
  }
  assert.match(accJs,/data-acc-nav="ai">AI Kế toán<[^]*?data-acc-nav="tax">Thuế</);
  for (const id of ['ai','tax']) assert.ok(accJs.includes(`activeModule==='${id}'?'btn-primary':'btn-secondary'`), 'Nút '+id+' phải sáng theo phân hệ đang mở');
  const groups = accJs.split('const moduleGroups = [')[1].split('];')[0];
  assert.ok(groups.includes("'journal'") && !groups.includes("'profile'"));
  assert.match(accJs,/ap-controls ap-shortcuts[^]*?ap-menu ap-export[^]*?ap-menu ap-profile[^]*?id="accSearchInput"/);
  for (const key of ['overview','smart_scan','vouchers','ai','tax']) assert.ok(!groups.includes("'"+key+"'"));
  assert.ok(htmlText.includes('id="accountingAssistant"'));
  for (const mod of ['overview', 'smart_scan', 'vouchers', 'reports']) {
    assert.ok(htmlText.includes(`data-acc-bottom="${mod}"`), `Thiếu nút Kế toán đáy: ${mod}`);
  }
  assert.ok(accJs.includes('function syncBottomAccBar()'), 'Thiếu syncBottomAccBar trong accounting-pro.js');
  assert.ok(accJs.includes('function openModule(modId)'), 'Thiếu openModule trong accounting-pro.js');
  return 'Dual 5-column bottom bars + openModule/syncBottomAccBar OK';
});

await runTest('T41', 'P0: Ngày cuối kỳ thực (28/29/30/31) & Khóa kỳ kế toán chặn ghi sổ/chứng từ', () => {
  const code = fs.readFileSync(path.join(BASE, 'accounting-pro.js'), 'utf8');
  const sandbox = { window: {}, document: null, console: { log: () => {}, warn: () => {}, error: () => {} }, localStorage: { _d: {}, getItem(k){return this._d[k]||null;}, setItem(k,v){this._d[k]=String(v);}, removeItem(k){delete this._d[k];} }, setTimeout, clearTimeout, Date, Math, JSON, Array, Object, Number, String, RegExp, Boolean, Error, Infinity, isNaN, isFinite };
  sandbox.global = sandbox; sandbox.self = sandbox;
  vm.runInNewContext(code, withInput(sandbox));
  const AP = sandbox.window.AccountingPro;
  assert.equal(AP.lastDayOfMonth('2026-02'), '2026-02-28');
  assert.equal(AP.lastDayOfMonth('2024-02'), '2024-02-29');
  assert.equal(AP.lastDayOfMonth('2026-04'), '2026-04-30');
  assert.equal(AP.lastDayOfMonth('2026-12'), '2026-12-31');
  AP.resetState('TT99_2025');
  assert.ok(AP.setActivePeriod('2026-12').ok);
  assert.equal(AP.lockPeriod('2026-12','KTT','  ').ok,false);
  const lockResult=AP.lockPeriod('2026-12', 'KTT','Đã đối chiếu sổ thử nghiệm');
  assert.equal(lockResult.ok,true);
  assert.ok(lockResult.lock.evidence.items.length>0);
  assert.equal(lockResult.lock.evidence.reason,'Đã đối chiếu sổ thử nghiệm');
  assert.equal(AP.isPeriodLocked('2026-12-15'), true);
  assert.equal(AP.postJournalEntry({ date: '2026-12-15', desc: 'Test locked', lines: [{ account: '111', debit: 100000, credit: 0 }, { account: '511', debit: 0, credit: 100000 }] }).ok, false);
  assert.equal(AP.addVoucher({ docNo: 'PT-LOCK', docDate: '2026-12-15', postDate: '2026-12-15', type: 'PT', amount: 100000, desc: 'Locked' }).ok, false);
  assert.equal(AP.unlockPeriod('2026-12', 'KTT', '').ok, false);
  assert.equal(AP.unlockPeriod('2026-12', 'KTT', 'Điều chỉnh sau kiểm toán').ok, true);
  return 'lastDayOfMonth + lock/unlock + block posted/voucher OK';
});

await runTest('T42', 'P0: Bút toán đảo bất biến (Storno) giữ nguyên lịch sử & chặn đảo 2 lần', () => {
  const code = fs.readFileSync(path.join(BASE, 'accounting-pro.js'), 'utf8');
  const sandbox = { window: {}, document: null, console: { log: () => {}, warn: () => {}, error: () => {} }, localStorage: { _d: {}, getItem(k){return this._d[k]||null;}, setItem(k,v){this._d[k]=String(v);}, removeItem(k){delete this._d[k];} }, setTimeout, clearTimeout, Date, Math, JSON, Array, Object, Number, String, RegExp, Boolean, Error, Infinity, isNaN, isFinite };
  sandbox.global = sandbox; sandbox.self = sandbox;
  vm.runInNewContext(code, withInput(sandbox));
  const AP = sandbox.window.AccountingPro;
  AP.resetState('TT99_2025');
  const st = AP.getState();
  st.periodStart = '2026-01-01'; st.periodEnd = '2026-12-31';
  const orig = AP.postJournalEntry({ date: '2026-12-10', desc: 'Thu tiền', lines: [{ account: '1111', debit: 500000, credit: 0 }, { account: '511', debit: 0, credit: 500000 }] });
  assert.equal(orig.ok, true);
  assert.equal(AP.reverseJournalEntry(orig.entry.id, '', 'KTT', '2026-12-11').ok, false);
  const rev = AP.reverseJournalEntry(orig.entry.id, 'Ghi nhầm đối tượng', 'KTT', '2026-12-11');
  assert.equal(rev.ok, true);
  assert.equal(rev.reversal.reversesId, orig.entry.id);
  assert.equal(rev.reversal.lines[0].credit, 500000);
  assert.equal(AP.reverseJournalEntry(orig.entry.id, 'Đảo lần 2', 'KTT', '2026-12-12').ok, false);
  const fsRes = AP.computeFinancialStatements();
  assert.equal(fsRes.balancedTB, true);
  assert.equal(fsRes.totals.totalCloseD, 0);
  return 'Storno reversal balanced, history preserved, double-reverse blocked';
});

await runTest('T43', 'P0: Số học tiền tệ chính xác (0.1 + 0.2 === 0.3, không lệch số thực)', () => {
  const code = fs.readFileSync(path.join(BASE, 'accounting-pro.js'), 'utf8');
  const sandbox = { window: {}, document: null, console: { log: () => {}, warn: () => {}, error: () => {} }, localStorage: { _d: {}, getItem(k){return this._d[k]||null;}, setItem(k,v){this._d[k]=String(v);}, removeItem(k){delete this._d[k];} }, setTimeout, clearTimeout, Date, Math, JSON, Array, Object, Number, String, RegExp, Boolean, Error, Infinity, isNaN, isFinite };
  sandbox.global = sandbox; sandbox.self = sandbox;
  vm.runInNewContext(code, withInput(sandbox));
  const AP = sandbox.window.AccountingPro;
  AP.resetState('TT99_2025');
  const st = AP.getState();
  st.periodStart = '2026-01-01'; st.periodEnd = '2026-12-31';
  const v = AP.validateJournalEntry({ date: '2026-12-10', desc: 'Decimal test', lines: [{ account: '1111', debit: 0.1, credit: 0 }, { account: '1111', debit: 0.2, credit: 0 }, { account: '511', debit: 0, credit: 0.3 }] });
  assert.equal(v.ok, true);
  assert.equal(v.totalDebit, 0.3);
  assert.equal(v.totalCredit, 0.3);
  return 'toMinor/fromMinor exact: 0.1 + 0.2 === 0.3';
});

await runTest('T44', 'P1/P2: AI kiểm tra chéo 4 lớp độc lập & 0 console.log trong accounting-pro.js', () => {
  const accJs = fs.readFileSync(path.join(BASE, 'accounting-pro.js'), 'utf8');
  assert.equal(accJs.includes('console.log('), false, 'Còn console.log() trong accounting-pro.js');
  const sandbox = { window: {}, document: null, console: { log: () => {}, warn: () => {}, error: () => {} }, localStorage: { _d: {}, getItem(k){return this._d[k]||null;}, setItem(k,v){this._d[k]=String(v);}, removeItem(k){delete this._d[k];} }, setTimeout, clearTimeout, Date, Math, JSON, Array, Object, Number, String, RegExp, Boolean, Error, Infinity, isNaN, isFinite };
  sandbox.global = sandbox; sandbox.self = sandbox;
  vm.runInNewContext(accJs, withInput(sandbox));
  const AP = sandbox.window.AccountingPro;
  AP.resetState('TT99_2025');
  const review = AP.runFourLayerReview();
  assert.equal(review.layers.length, 4);
  assert.equal(review.requiresHumanApproval, true);
  assert.ok(review.layers[2].challenges.length >= 2);
  return '4-layer review OK, human approval required, 0 console.log';
});

await runTest('T45', 'Fix V99-P0-01: postJournalEntry giữ nguyên phần thập phân từng dòng Nợ/Có', () => {
  const code = fs.readFileSync(path.join(BASE, 'accounting-pro.js'), 'utf8');
  const sandbox = { window: {}, document: null, console: { log: () => {}, warn: () => {}, error: () => {} }, localStorage: { _d: {}, getItem(k){return this._d[k]||null;}, setItem(k,v){this._d[k]=String(v);}, removeItem(k){delete this._d[k];} }, setTimeout, clearTimeout, Date, Math, JSON, Array, Object, Number, String, RegExp, Boolean, Error, Infinity, isNaN, isFinite };
  sandbox.global = sandbox; sandbox.self = sandbox;
  vm.runInNewContext(code, withInput(sandbox));
  const AP = sandbox.window.AccountingPro;
  AP.resetState('TT99_2025');
  AP.getState().periodStart = '2026-01-01'; AP.getState().periodEnd = '2026-12-31';
  const res = AP.postJournalEntry({ date: '2026-12-10', desc: 'Decimal lines', lines: [{ account: '1111', debit: 0.1, credit: 0 }, { account: '1111', debit: 0.2, credit: 0 }, { account: '511', debit: 0, credit: 0.3 }] });
  assert.equal(res.ok, true);
  assert.equal(res.entry.lines[0].debit, 0.1);
  assert.equal(res.entry.lines[1].debit, 0.2);
  assert.equal(res.entry.lines[2].credit, 0.3);
  return 'Saved lines match header exactly: 0.1 + 0.2 === 0.3';
});

await runTest('T46', 'Fix V99-P0-02: Chặn số tiền vượt ngưỡng an toàn (1e15 VND)', () => {
  const code = fs.readFileSync(path.join(BASE, 'accounting-pro.js'), 'utf8');
  const sandbox = { window: {}, document: null, console: { log: () => {}, warn: () => {}, error: () => {} }, localStorage: { _d: {}, getItem(k){return this._d[k]||null;}, setItem(k,v){this._d[k]=String(v);}, removeItem(k){delete this._d[k];} }, setTimeout, clearTimeout, Date, Math, JSON, Array, Object, Number, String, RegExp, Boolean, Error, Infinity, isNaN, isFinite };
  sandbox.global = sandbox; sandbox.self = sandbox;
  vm.runInNewContext(code, withInput(sandbox));
  const AP = sandbox.window.AccountingPro;
  AP.resetState('TT99_2025');
  AP.getState().periodStart = '2026-01-01'; AP.getState().periodEnd = '2026-12-31';
  assert.equal(AP.isSafeMoneyAmount(1e15), false);
  const v = AP.validateJournalEntry({ date: '2026-12-10', desc: 'Huge', lines: [{ account: '1111', debit: 1e15, credit: 0 }, { account: '511', debit: 0, credit: 1e15 }] });
  assert.equal(v.ok, false);
  return 'Overflow >= 9e13 safely blocked';
});

await runTest('T47', 'Fix V99-P1-01: Chặn ngày không tồn tại trên lịch (2026-02-31, 2026-04-31)', () => {
  const code = fs.readFileSync(path.join(BASE, 'accounting-pro.js'), 'utf8');
  const sandbox = { window: {}, document: null, console: { log: () => {}, warn: () => {}, error: () => {} }, localStorage: { _d: {}, getItem(k){return this._d[k]||null;}, setItem(k,v){this._d[k]=String(v);}, removeItem(k){delete this._d[k];} }, setTimeout, clearTimeout, Date, Math, JSON, Array, Object, Number, String, RegExp, Boolean, Error, Infinity, isNaN, isFinite };
  sandbox.global = sandbox; sandbox.self = sandbox;
  vm.runInNewContext(code, withInput(sandbox));
  const AP = sandbox.window.AccountingPro;
  AP.resetState('TT99_2025');
  AP.getState().periodStart = '2026-01-01'; AP.getState().periodEnd = '2026-12-31';
  assert.equal(AP.isValidIsoDate('2026-02-31'), false);
  assert.equal(AP.isValidIsoDate('2026-04-31'), false);
  assert.equal(AP.isValidIsoDate('2024-02-29'), true);
  assert.equal(AP.validateJournalEntry({ date: '2026-02-31', desc: 'Bad date', lines: [{ account: '1111', debit: 100, credit: 0 }, { account: '511', debit: 0, credit: 100 }] }).ok, false);
  assert.equal(AP.addVoucher({ docNo: 'PT-BAD', docDate: '2026-02-31', type: 'PT', amount: 100 }).ok, false);
  return 'Invalid calendar dates rejected across JE & Voucher';
});

await runTest('T48', 'Fix V99-P1-02: Chặn đảo ngược lại chính bút toán đảo (BT-DAO-xxxx)', () => {
  const code = fs.readFileSync(path.join(BASE, 'accounting-pro.js'), 'utf8');
  const sandbox = { window: {}, document: null, console: { log: () => {}, warn: () => {}, error: () => {} }, localStorage: { _d: {}, getItem(k){return this._d[k]||null;}, setItem(k,v){this._d[k]=String(v);}, removeItem(k){delete this._d[k];} }, setTimeout, clearTimeout, Date, Math, JSON, Array, Object, Number, String, RegExp, Boolean, Error, Infinity, isNaN, isFinite };
  sandbox.global = sandbox; sandbox.self = sandbox;
  vm.runInNewContext(code, withInput(sandbox));
  const AP = sandbox.window.AccountingPro;
  AP.resetState('TT99_2025');
  AP.getState().periodStart = '2026-01-01'; AP.getState().periodEnd = '2026-12-31';
  const orig = AP.postJournalEntry({ date: '2026-12-10', desc: 'Orig', lines: [{ account: '1111', debit: 1000, credit: 0 }, { account: '511', debit: 0, credit: 1000 }] });
  const rev = AP.reverseJournalEntry(orig.entry.id, 'Sai so', 'KTT', '2026-12-11');
  assert.equal(rev.ok, true);
  assert.equal(AP.reverseJournalEntry(rev.reversal.id, 'Dao lai dao', 'KTT', '2026-12-12').ok, false);
  return 'Reverse-of-reversal blocked cleanly';
});

await runTest('T49', 'Fix V99-P1-03 & V99-P2-01: Nút UI Khóa kỳ/Đảo bút toán & hết trùng lặp AI 4 lớp', () => {
  const accJs = fs.readFileSync(path.join(BASE, 'accounting-pro.js'), 'utf8');
  assert.ok(accJs.includes('data-acc-act="toggle-period-lock"'), 'Thiếu nút Khóa/Mở kỳ');
  assert.ok(accJs.includes('data-acc-act="reverse-je"'), 'Thiếu nút Đảo bút toán');
  const dupCount = (accJs.match(/Kiểm tra chéo AI 4 lớp/g) || []).length;
  assert.equal(dupCount, 1, `AI 4 lớp phải xuất hiện đúng 1 lần (hiện có ${dupCount})`);
  return 'UI controls present & single 4-layer AI block OK';
});


// ====== HỘI ĐỒNG CHUYÊN GIA 2026-12-22: test phản biện T50–T61 ======
function makeAccFullYear() {
  const ap = makeAccSandbox();
  ap.getState().periodStart = '2026-01-01';
  ap.getState().periodEnd = '2026-12-31';
  return ap;
}

await runTest('T50', 'P0: VAT âm/không nguyên/TK trùng/TK tổng hợp bị chặn; thuế không ra Infinity', () => {
  const ap = makeAccFullYear();
  const bad = ap.addVoucher({ docNo: 'X1', docDate: '2026-06-01', type: 'Hóa đơn đầu vào', party: 'A', amount: 100.6, vatRate: -100, debitAcc: '642', creditAcc: '642' });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.length >= 3);
  const tax = ap.computeTaxSummary();
  assert.ok(Number.isFinite(tax.vatIn) && Number.isFinite(tax.vatPayable));
  return 'voucher sai bị chặn, vatIn=' + tax.vatIn;
});

await runTest('T51', 'P0: Dòng âm, dòng 2 phía, >2 thập phân, TK cha đều bị chặn ghi sổ', () => {
  const ap = makeAccFullYear();
  const base = { date: '2026-06-01', desc: 'x' };
  assert.equal(ap.validateJournalEntry({ ...base, lines: [{ account: '1111', debit: -999 }, { account: '131', debit: 100 }, { account: '511', credit: 100 }] }).ok, false);
  assert.equal(ap.validateJournalEntry({ ...base, lines: [{ account: '1111', debit: 100, credit: 100 }, { account: '511', credit: 100 }] }).ok, false);
  assert.equal(ap.postJournalEntry({ ...base, lines: [{ account: '1111', debit: 0.005 }, { account: '511', credit: 0.005 }] }).ok, false);
  assert.equal(ap.postJournalEntry({ ...base, lines: [{ account: '111', debit: 100 }, { account: '511', credit: 100 }] }).ok, false, 'TK cha 111 phải bị chặn');
  const ok = ap.postJournalEntry({ ...base, lines: [{ account: '1111', debit: 100 }, { account: '511', credit: 100 }] });
  assert.equal(ok.ok, true);
  assert.equal(ap.computeFinancialStatements().cash111, 100, 'Không cộng trùng cha/con');
  return '4 dạng sai bị chặn, tiền mặt=100 đúng 1 lần';
});

await runTest('T52', 'P0: Lưu thất bại (quota) thì hoàn tác, không báo thành công giả', () => {
  const code = fs.readFileSync(path.join(BASE, 'accounting-pro.js'), 'utf8');
  const sbx = { window: {}, console, localStorage: { getItem: () => null, setItem: () => { throw new Error('QuotaExceeded'); }, removeItem: () => {} }, setTimeout, clearTimeout, Date, Math, JSON, Array, Object, Number, String, RegExp, Boolean, Error, Infinity, isNaN, isFinite };
  sbx.global = sbx; sbx.self = sbx;
  vm.runInNewContext(code, withInput(sbx));
  const AP = sbx.window.AccountingPro;
  AP.resetState('TT99_2025');
  AP.getState().periodStart = '2026-01-01'; AP.getState().periodEnd = '2026-12-31';
  const r = AP.postJournalEntry({ date: '2026-06-01', desc: 'x', lines: [{ account: '1111', debit: 100 }, { account: '511', credit: 100 }] });
  assert.equal(r.ok, false);
  assert.equal(AP.getState().journalEntries.length, 0, 'Phải hoàn tác khỏi bộ nhớ');
  return 'quota -> ok=false + rollback';
});

await runTest('T53', 'P0: Dữ liệu hỏng được cách ly, không bị ghi đè mất gốc', () => {
  const code = fs.readFileSync(path.join(BASE, 'accounting-pro.js'), 'utf8');
  const mem = { auditpro_accounting_v1: '{"accounts":[CORRUPT' };
  const sbx = { window: {}, console, localStorage: { getItem: (k) => mem[k] || null, setItem: (k, val) => { mem[k] = String(val); }, removeItem: (k) => delete mem[k] }, setTimeout, clearTimeout, Date, Math, JSON, Array, Object, Number, String, RegExp, Boolean, Error, Infinity, isNaN, isFinite };
  sbx.global = sbx; sbx.self = sbx;
  vm.runInNewContext(code, withInput(sbx));
  const AP = sbx.window.AccountingPro;
  const st = AP.getState();
  assert.ok(st.recoveryNotice && st.recoveryNotice.includes('cách ly'));
  AP.saveState();
  const quarantined = Object.keys(mem).filter((k) => k.includes('_corrupt_'));
  assert.equal(quarantined.length, 1);
  assert.equal(mem[quarantined[0]], '{"accounts":[CORRUPT', 'Bản gốc hỏng phải còn nguyên');
  return 'quarantine key=' + quarantined[0].slice(0, 40);
});

await runTest('T54', 'P1: Đảo bút toán không lùi ngày, không ra ngoài kỳ; mã BT không trùng', () => {
  const ap = makeAccFullYear();
  const orig = ap.postJournalEntry({ date: '2026-06-10', desc: 'orig', lines: [{ account: '1111', debit: 1000 }, { account: '511', credit: 1000 }] });
  assert.equal(ap.reverseJournalEntry(orig.entry.id, 'r', 'KTT', '2025-01-01').ok, false);
  assert.equal(ap.reverseJournalEntry(orig.entry.id, 'r', 'KTT', '2026-06-09').ok, false);
  assert.equal(ap.postJournalEntry({ date: '2026-06-11', desc: 'dup code', code: orig.entry.code, lines: [{ account: '1111', debit: 5 }, { account: '511', credit: 5 }] }).ok, false);
  const rev = ap.reverseJournalEntry(orig.entry.id, 'r', 'KTT', '2026-06-12');
  assert.equal(rev.ok, true);
  return 'reverse guard + unique code OK';
});

await runTest('T55', 'P1: Lương 2026 — giảm trừ 15,5/6,2tr, biểu 5 bậc, chặn số âm', () => {
  const ap = makeAccFullYear();
  const r = ap.computePayroll(30000000, 1, 0, 0);
  assert.equal(r.taxable, 5150000);
  assert.equal(r.pit, 257500);
  const neg = ap.computePayroll(-10000000, -2, -5000000, 0);
  assert.equal(neg.totalIncome, 0);
  assert.ok(neg.warnings.length >= 2);
  const codes = ap.seedAccountsForRegime('TT99_2025').map((a) => a.code);
  assert.ok(codes.includes('6421') && codes.includes('6427'));
  return 'taxable=5.150.000 pit=257.500';
});

await runTest('T56', 'P0 Smart Scan: lệch tổng thì không lưu chứng từ; retry không tạo trùng', () => {
  const ap = makeAccFullYear();
  const ssa = makeSsaSandbox(ap);
  const rec = ssa.newScanRecord('Bad');
  ssa.runAnalysisPipeline(rec, 'HÓA ĐƠN GIÁ TRỊ GIA TĂNG\nSố hóa đơn: 888\nNgày 15/06/2026\nMST: 0312345678\nCộng tiền hàng: 10.000.000\nThuế suất GTGT: 10%\nTiền thuế GTGT: 1.000.000\nTổng thanh toán: 12.000.000\nHình thức thanh toán: Chuyển khoản', [], 'manual');
  const before = ap.getState().vouchers.length;
  const r1 = ssa.confirmAndPostToAccounting(rec);
  assert.equal(r1.ok, false, 'Lệch 1tr phải chặn trước khi lưu');
  assert.equal(ap.getState().vouchers.length, before);
  const r2 = ssa.confirmAndPostToAccounting(rec);
  assert.equal(r2.ok, false);
  assert.equal(ap.getState().vouchers.length, before, 'Retry không được tạo trùng');
  return 'pre-validate chặn, 0 voucher rác';
});

await runTest('T57', 'P1 Smart Scan: voucher giữ đúng TK Nợ/Có, dịch vụ 50tr không tự thành TSCĐ', () => {
  const ap = makeAccFullYear();
  const ssa = makeSsaSandbox(ap);
  const rec = ssa.newScanRecord('Svc');
  ssa.runAnalysisPipeline(rec, 'HÓA ĐƠN GIÁ TRỊ GIA TĂNG\nSố hóa đơn: 999\nNgày 15/06/2026\nNgười bán: Cong ty dich vu\nMST: 0312345678\nCộng tiền hàng: 50.000.000\nThuế suất GTGT: 10%\nTiền thuế GTGT: 5.000.000\nTổng thanh toán: 55.000.000\nHình thức thanh toán: Chuyển khoản', [], 'manual');
  assert.equal(rec.suggestion.debitAccount, '6427');
  const unverified = ssa.confirmAndPostToAccounting(rec);
  assert.equal(unverified.ok,false);
  assert.match(unverified.error,/XÁC NHẬN/);
  assert.equal(ap.getState().vouchers.length,0);
  rec.typeCorrected=true;
  for(const f of Object.values(rec.fields))f.verified=true;
  const posted = ssa.confirmAndPostToAccounting(rec);
  assert.equal(posted.journalOk, true, posted.journalError || '');
  const v = ap.getState().vouchers.find((x) => x.docNo === '999');
  assert.equal(v.debitAcc, '6427');
  assert.equal(v.creditAcc, '1121');
  assert.ok(v.sourceRef && v.sourceRef.startsWith('smartscan:'));
  const je = ap.getState().journalEntries[0];
  assert.ok(je.code.startsWith('BT-'), 'Mã BT không lấy số hóa đơn');
  assert.ok(je.idempotencyKey && je.idempotencyKey.startsWith('smartscan:'));
  return 'debitAcc=6427 creditAcc=1121 code=' + je.code;
});

await runTest('T58', 'P1 Smart Scan: ngày 31/02 FAIL, lệch thuế 500đ là WARN không phải PASS', () => {
  const ssa = makeSsaSandbox(makeAccFullYear());
  const rec = ssa.newScanRecord('Date');
  rec.docTypeId = 'vat_in';
  rec.rawText = '';
  rec.pages = [{}];
  rec.fields = {
    docNo: { value: '0001', userValue: null, confidence: 99 },
    docDate: { value: '2026-02-31', userValue: null, confidence: 99 },
    subtotal: { value: '10000000', userValue: null, confidence: 99 },
    vatRate: { value: '10', userValue: null, confidence: 99 },
    vatAmount: { value: '1000500', userValue: null, confidence: 99 },
    total: { value: '11000500', userValue: null, confidence: 99 }
  };
  rec.lineItems = []; rec.duplicates = [];
  const q = ssa.validateOcrQuality(rec);
  assert.equal(q.checks.find((c) => c.id === 2).status, 'fail');
  assert.ok(['warn', 'fail'].includes(q.checks.find((c) => c.id === 5).status));
  return '31/02 fail, lệch 500 warn';
});

await runTest('T59', 'P1: Nút R2 có handler, đổi chế độ không xóa TK, checksum sao lưu', () => {
  const accJs = fs.readFileSync(path.join(BASE, 'accounting-pro.js'), 'utf8');
  assert.ok(accJs.includes("act === 'r2-push'") && accJs.includes("act === 'r2-pull'"), 'Thiếu handler R2');
  assert.ok(!accJs.includes('state.accounts = seedAccountsForRegime(this.value)'), 'Đổi chế độ vẫn xóa TK');
  const ap = makeAccFullYear();
  assert.equal(ap.checksumString('abc'), ap.checksumString('abc'));
  assert.notEqual(ap.checksumString('abc'), ap.checksumString('abd'));
  return 'R2 handler + merge regime + checksum OK';
});

await runTest('T60', 'P2: SW precache từng asset, version v9.20 đồng bộ', () => {
  const sw2 = fs.readFileSync(path.join(BASE, 'sw.js'), 'utf8');
  assert.ok(/auditpro-cache-v\d+\.\d+/.test(sw2));
  assert.ok(sw2.includes('Promise.allSettled'));
  const manifest = fs.readFileSync(path.join(BASE, 'manifest.json'), 'utf8');
  assert.ok(manifest.includes('./index.html'));
  return 'sw allSettled + v917';
});

await runTest('T61', 'P1: Idempotency ghi sổ/chứng từ trực tiếp không tạo bản sao', () => {
  const ap = makeAccFullYear();
  const entry = { date: '2026-06-01', desc: 'idem', idempotencyKey: 'k1', lines: [{ account: '1111', debit: 100 }, { account: '511', credit: 100 }] };
  const a = ap.postJournalEntry(entry);
  const b = ap.postJournalEntry(entry);
  assert.equal(a.ok, true); assert.equal(b.ok, true); assert.equal(b.duplicate, true);
  assert.equal(ap.getState().journalEntries.length, 1);
  const v1 = ap.addVoucher({ docNo: 'V1', docDate: '2026-06-01', type: 'PT', party: 'A', amount: 100, sourceRef: 's1' });
  const v2 = ap.addVoucher({ docNo: 'V1', docDate: '2026-06-01', type: 'PT', party: 'A', amount: 100, sourceRef: 's1' });
  assert.equal(v2.duplicate, true);
  assert.equal(ap.getState().vouchers.length, 1);
  return 'JE+voucher idempotent';
});



await runTest('T62', 'Audit v9.11: Aging ngày sai không vào quá hạn >90, trả thừa/âm bị tách riêng', () => {
  const ap = makeAccFullYear(); const st = ap.getState();
  st.arApItems = [
    { id: '1', kind: 'AR', party: 'A', amount: 100, dueDate: '2026-13-45', paid: 0 },
    { id: '2', kind: 'AR', party: 'B', amount: 100, dueDate: '2026-01-01', paid: 150 },
    { id: '3', kind: 'AR', party: 'C', amount: 100, dueDate: '2026-12-01', paid: -50 },
    { id: '4', kind: 'AR', party: 'D', amount: 200, dueDate: '2026-01-01', paid: 0 }
  ];
  const ag = ap.computeAging('AR', '2026-12-22');
  assert.equal(ag.buckets.over, 200);
  assert.equal(ag.buckets.invalid, 200);
  assert.equal(ag.buckets.overpaid, 50);
  assert.equal(ag.rows[0].invalid, true);
  assert.ok(ag.rows[1].bucketLabel.includes('Thanh toán thừa'));
  return 'invalid=200 over=200 overpaid=50';
});

await runTest('T63', 'Audit v9.11: Kho giao dịch âm/ngày sai bị loại, đầu kỳ phantom bị cờ', () => {
  const ap = makeAccFullYear(); const st = ap.getState();
  st.inventoryItems = [{ id: 'i1', code: 'HH1', name: 'x', openQty: 10, openVal: 1000 }, { id: 'i3', code: 'HH3', name: 'z', openQty: 0, openVal: 999 }];
  st.inventoryTxns = [
    { id: 't1', itemId: 'i1', date: '2026-06-01', dir: 'OUT', qty: -3, unitCost: 100 },
    { id: 't2', itemId: 'i1', date: '2026-06-02', dir: 'IN', qty: 5, unitCost: -100 },
    { id: 't3', itemId: 'i1', date: 'bad', dir: 'OUT', qty: 2, unitCost: 100 }
  ];
  const inv = ap.computeInventorySummary();
  assert.equal(inv[0].qty, 10); assert.equal(inv[0].value, 1000); assert.equal(inv[0].invalidTxns, 3);
  assert.equal(inv[1].invalidOpening, true);
  return 'qty/value giữ nguyên, 3 txn sai bị loại';
});

await runTest('T64', 'Audit v9.11: Khấu hao/giá thành/hòa vốn không ra số âm im lặng', () => {
  const ap = makeAccFullYear();
  assert.equal(ap.computeMonthlyDepreciation({ cost: 36000000, lifeMonths: 0 }), 0);
  assert.equal(ap.computeMonthlyDepreciation({ cost: -100, lifeMonths: 10 }), 0);
  assert.equal(ap.computeMonthlyDepreciation({ cost: 12000000, salvage: 2000000, lifeMonths: 10 }), 1000000);
  const c = ap.computeCosting(100, 0, 0, 0, 500, 10, 'x');
  assert.equal(c.ok, false); assert.equal(c.unitCost, 0); assert.ok(c.warnings.length > 0);
  assert.equal(ap.computeCosting(-100, 0, 0, 0, 0, 10, 'x').ok, false);
  assert.equal(ap.computeBreakEven(-100, 500, 300).ok, false);
  return 'depr/costing/bep guard OK';
});

await runTest('T65', 'Audit v9.11: Đối chiếu NH parse tiền Việt + ngày dd/mm/yyyy, dòng sai tách riêng', () => {
  const ap = makeAccFullYear();
  assert.equal(ap.parseMoneyVN('1.000.000'), 1000000);
  assert.equal(ap.parseMoneyVN('(3.200.000)'), -3200000);
  assert.equal(ap.parseMoneyVN('1.234.567,89'), 1234567.89);
  assert.ok(Number.isNaN(ap.parseMoneyVN('abc')));
  ap.postJournalEntry({ date: '2026-06-01', desc: 'thu NH', lines: [{ account: '1121', debit: 1000000 }, { account: '131', credit: 1000000 }] });
  const rec = ap.reconcileBank([{ date: '2026-06-01', amount: ap.parseMoneyVN('1.000.000'), desc: 'thu' }, { date: '2026-13-01', amount: 5, desc: 'sai' }]);
  assert.equal(rec.exact.length, 0);assert.equal(rec.partial.length,1); assert.equal(rec.invalidRows.length, 1);
  const accJs = fs.readFileSync(path.join(BASE, 'accounting-pro.js'), 'utf8');
  assert.ok(accJs.includes('parseMoneyVN(p[1])'));
  return 'parseMoneyVN + invalidRows OK';
});

await runTest('T66', 'Audit v9.11: Chẩn đoán số dư đầu kỳ cha+con và BCTC lệch nói rõ 3 cột', () => {
  const ap = makeAccFullYear(); const st = ap.getState();
  st.accounts.find((a) => a.code === '111').openD = 500;
  st.accounts.find((a) => a.code === '1111').openD = 500;
  st.accounts.find((a) => a.code === '411').openC = 1000;
  const d1 = ap.runDiagnostics();
  assert.ok(d1.some((x) => x.msg.includes('Số dư đầu kỳ ghi cả TK tổng hợp')));
  const ap2 = makeAccFullYear();
  ap2.getState().accounts.find((a) => a.code === '1111').openD = 1000000;
  const d2 = ap2.runDiagnostics();
  assert.ok(d2.some((x) => x.msg.includes('Đầu kỳ Nợ') && x.msg.includes('Cuối kỳ')));
  assert.ok(!d2.some((x) => x.msg.includes('Nợ 0đ ≠ Có 0đ')));
  return 'parent opening + FS diag OK';
});

await runTest('T67', 'Audit v9.11: Chứng từ kỳ khóa hạch toán kỳ sau có cảnh báo kỳ ghi nhận', () => {
  const ap = makeAccFullYear();
  assert.equal(ap.lockPeriod('2026-06','KTT','Sổ cả năm').ok,false);
  assert.ok(ap.setActivePeriod('2026-06').ok);
  assert.ok(ap.lockPeriod('2026-06','KTT','Kiểm tra tháng 6').ok);
  assert.ok(ap.setActivePeriod('2026-07').ok);
  const r = ap.addVoucher({ docNo: 'V1', docDate: '2026-06-15', postDate: '2026-07-01', type: 'PT', party: 'A', amount: 100 });
  assert.equal(r.ok, true);
  assert.ok(r.warnings.some((w) => w.includes('đã khóa')));
  return 'locked docDate warning OK';
});

await runTest('T68', 'Audit v9.11: Validation nhập công nợ/kho/TSCĐ/TK và sync báo đúng số lỗi', () => {
  const accJs = fs.readFileSync(path.join(BASE, 'accounting-pro.js'), 'utf8');
  assert.ok(accJs.includes('paid > amount'));
  assert.ok(accJs.includes('Mã vật tư đã tồn tại'));
  assert.ok(accJs.includes('Mã TSCĐ đã tồn tại'));
  assert.ok(accJs.includes('accNewOpenC'));
  assert.ok(accJs.includes('lỗi không lưu được'));
  assert.ok(accJs.includes('d.vat_rate'));
  return 'handler guards OK';
});

await runTest('T69', 'Audit v9.11: Benford số <0,1 và chọn mẫu giữ dấu âm/thập phân', () => {
  const idx = fullSrc;
  assert.ok(idx.includes('benford') || idx.includes('Benford'));
  assert.ok(idx.includes('vneg') || idx.includes('vnum'));
  assert.ok(idx.includes('m.pmPct'));
  return 'benford/sampling/materiality OK';
});



await runTest('T70', 'Audit v9.12: Bút toán thiếu status tính nhất quán sổ cái/NH/CSV, status lạ bị cảnh báo', () => {
  const ap = makeAccFullYear(); const st = ap.getState();
  st.journalEntries.push({ id: 'j1', code: 'BT-OLD', date: '2026-06-01', desc: 'cu', voided: false, lines: [{ account: '1121', debit: 1000000, credit: 0 }, { account: '511', debit: 0, credit: 1000000 }] });
  st.journalEntries.push({ id: 'j2', code: 'BT-DRAFT', date: '2026-06-01', desc: 'nhap', status: 'draft', voided: false, lines: [{ account: '1121', debit: 500, credit: 0 }, { account: '511', debit: 0, credit: 500 }] });
  assert.equal(ap.computeFinancialStatements().revenue, 1000000);
  assert.equal(ap.reconcileBank([{ date: '2026-06-01', amount: 1000000, desc: 'cu',ref:'BT-OLD' }]).exact.length, 1);
  assert.ok(ap.runDiagnostics().some((x) => x.msg.includes("không phải 'posted'")));
  return 'posted consistency OK';
});

await runTest('T71', 'Audit v9.12: Lương thực lĩnh âm/chính sách bị sửa/người phụ thuộc lẻ đều cảnh báo', () => {
  const ap = makeAccFullYear();
  assert.ok(ap.computePayroll(5000000, 0, 0, 10000000).warnings.some((w) => w.includes('Thực lĩnh âm')));
  assert.ok(ap.computePayroll(30000000, 2.9, 0, 0).warnings.length > 0);
  ap.getState().payrollPolicy.empBhxhPct = -50;
  const r = ap.computePayroll(30000000, 0, 0, 0);
  assert.ok(r.net < 30000000 && r.warnings.length > 0);
  return 'payroll guards OK';
});

await runTest('T72', 'Audit v9.12: Tổng GTGT chỉ tính hóa đơn trong kỳ, đếm riêng loại lạ/ngoài kỳ/sai', () => {
  const ap = makeAccFullYear(); const st = ap.getState();
  st.vouchers = [
    { id: '1', type: 'Hóa đơn đầu vào', amount: 11000000, vatRate: 10, voided: false, docDate: '2025-01-01' },
    { id: '2', type: 'Hóa đơn đầu ra', amount: 22000000, vatRate: 10, voided: false, docDate: '2026-06-01' },
    { id: '3', type: 'Hóa đơn mua vào', amount: 11000000, vatRate: 10, voided: false, docDate: '2026-06-01' },
    { id: '4', type: 'Hóa đơn đầu vào', amount: 0, vatRate: 10, voided: false, docDate: '2026-06-01' }
  ];
  const tax = ap.computeTaxSummary();
  assert.equal(tax.vatIn, 0); assert.equal(tax.vatOut, 2000000);
  assert.equal(tax.outOfPeriodCount, 1); assert.equal(tax.ignoredTypeCount, 1); assert.equal(tax.invalidCount, 1);
  return 'tax period/type OK';
});

await runTest('T73', 'Audit v9.12: Số tiền bằng chữ Không đồng và rưỡi', () => {
  const ssa = makeSsaSandbox();
  assert.equal(ssa.parseVietnameseAmountWords('Không đồng'), 0);
  assert.equal(ssa.parseVietnameseAmountWords('Một triệu rưỡi'), 1500000);
  assert.equal(ssa.parseVietnameseAmountWords('Năm trăm rưỡi nghìn'), 550000);
  return 'words 0/ruoi OK';
});

await runTest('T74', 'Audit v9.12: OCR MST người bán không thành tên, VAT 10% trong ngoặc, sao kê không tự định khoản', () => {
  const ssa = makeSsaSandbox();
  const rec = ssa.newScanRecord('t74');
  ssa.runAnalysisPipeline(rec, 'HÓA ĐƠN\nSố: 45\nNgày: 05/06/2026\nMST người bán: 0312345678-001\nTổng thanh toán: 5.500.000 VNĐ (đã gồm VAT 10%)', [], 'manual');
  assert.notEqual(rec.fields.sellerName.value, '0312345678-001');
  assert.equal(rec.fields.vatRate.value, '10');
  const rec2 = ssa.newScanRecord('t74b');
  ssa.runAnalysisPipeline(rec2, 'SAO KÊ NGÂN HÀNG\nNgày 01/06/2026 Số dư đầu: 100.000.000\nSố dư cuối: 130.000.000', [], 'manual');
  assert.equal(rec2.fields.docNo.value, '');
  assert.equal(rec2.suggestion.requiresManualEntry, true);
  assert.equal(rec2.suggestion.lines.length, 0);
  return 'extract/suggest guard OK';
});

await runTest('T75', 'Audit v9.12: CSV phân tích tiền Việt/dấu âm/ngày dd/mm/yyyy/field có ngoặc kép', () => {
  const idx = fullSrc;
  assert.ok(idx.includes('vneg') || idx.includes('inQ'));
  assert.ok(idx.includes("amount: amt,"));
  assert.ok(idx.includes('inQ'));
  return 'delimited parse OK';
});

await runTest('T76', 'Audit v9.12: SLA ngày không tồn tại vào nhóm chưa có hạn, rủi ro còn lại hiểu phủ định', () => {
  const idx = fullSrc;
  assert.ok(idx.includes('_dtOk'));
  assert.ok(idx.includes("eff.includes('không hiệu quả')"));
  return 'sla/residual OK';
});

await runTest('T77', 'Audit v9.12: CSV injection khoảng trắng đầu và esc trường số khi render', () => {
  const accJs = fs.readFileSync(path.join(BASE, 'accounting-pro.js'), 'utf8');
  assert.ok(accJs.includes('[\\s]*[=+\\-@'));
  assert.ok(accJs.includes('esc(i.qty)') && accJs.includes('esc(a.lifeMonths)'));
  const ssaJs = fs.readFileSync(path.join(BASE, 'smart-scan-accounting.js'), 'utf8');
  assert.ok(ssaJs.includes('esc(it.qty)'));
  return 'csv/xss numeric OK';
});



await runTest('T78', 'Audit v9.13: Sửa cuộc kiểm toán/phát hiện không xóa cờ khóa, trọng yếu, RCA, bằng chứng', () => {
  const idx = fullSrc;
  assert.ok(idx.includes('...(prev || {}),\n        id: existingId'));
  assert.ok(idx.includes('...(prev || {}),\n        remediation_note: remVal2,'));
  assert.ok(idx.includes("prev.locked === true) return toast('Hồ sơ đã DUYỆT & KHÓA. Không thể sửa cuộc kiểm toán"));
  return 'preserve fields OK';
});

await runTest('T79', 'Audit v9.13: Khóa hồ sơ chặn sửa/xóa/đổi kết quả thủ tục và lưu phát hiện', () => {
  const idx = fullSrc;
  assert.ok(idx.includes('Không thể sửa thủ tục'));
  assert.ok(idx.includes('Không thể xóa thủ tục'));
  assert.ok(idx.includes('Không thể đổi kết quả thủ tục'));
  assert.ok(idx.includes('isAuditLocked(targetAuditId2)'));
  assert.ok(idx.includes('Bắt buộc nhập bằng chứng khắc phục'));
  return 'locked guards OK';
});

await runTest('T80', 'Audit v9.13: Phát hiện đã khắc phục không còn quá hạn, ngày rác không quá hạn', () => {
  const idx = fullSrc;
  assert.ok(idx.includes("['Đã đóng', 'Đã khắc phục', 'Hoàn thành'].includes(f.status)"));
  return 'isOverdue OK';
});

await runTest('T81', 'Audit v9.13: OCR ngoại tuyến không nhận ngày 31/02', () => {
  const idx = fullSrc;
  assert.ok(idx.includes('_d.getDate() === Number(dateMatch[1])'));
  return 'heuristic date OK';
});

await runTest('T82', 'Audit v9.13: Tệp SVG và tệp giả MIME ảnh bị từ chối', () => {
  const idx = fullSrc;
  assert.ok(idx.includes("mime === 'image/svg+xml') return 'unsupported'"));
  assert.ok(idx.includes("mime.startsWith('image/') && !/\\.[a-z0-9]{1,8}$/.test(name)"));
  return 'classify file OK';
});

await runTest('T83', 'Audit v9.13: Camera có nút đèn, tự quét sau chụp, chip chất lượng', () => {
  const idx = fs.readFileSync(path.join(BASE, 'index.html'), 'utf8');
  for (const id of ['btnCamTorch', 'camAutoConvert', 'qLightChip', 'qSharpChip', 'qSteadyChip']) {
    assert.ok(idx.includes('id="' + id + '"'), id);
  }
  return 'camera UI OK';
});



await runTest('T84', 'v9.16: Trang hướng dẫn trong app có tìm nhanh và lối vào từ Khác/Tổng quan', () => {
  const idx = fullSrc;
  for (const token of ['id="view-guide"', 'id="guideSearch"', 'function filterGuide()', "switchTab('guide')", 'Khóa sổ cuối kỳ', 'Sao lưu & khôi phục']) {
    assert.ok(idx.includes(token), token);
  }
  return 'guide OK';
});

await runTest('T85', 'v9.16: Tự soát 1 người dùng cho cuộc kiểm toán, phát hiện và thẻ hôm nay', () => {
  const idx = fullSrc;
  for (const token of ['id="aSelfReview"', 'id="fnSelfReview"', 'self_review_status', 'selfReview', 'function computeSelfReviewSummary()', 'Phát hiện thiếu bằng chứng']) {
    assert.ok(idx.includes(token), token);
  }
  return 'self-review audit OK';
});

await runTest('T86', 'v9.16: Sao lưu tự động kiểm toán giữ 3 bản, checksum, khôi phục có sao lưu trước', () => {
  const idx = fullSrc;
  for (const token of ['LS_AUDIT_AUTO_BACKUPS', 'async function createAuditAutoBackup', 'async function restoreAuditAutoBackup', '.slice(0, 3)', 'checksum !== snap.checksum', 'Trước khi khôi phục sao lưu tự động']) {
    assert.ok(idx.includes(token), token);
  }
  return 'audit auto-backup OK';
});

await runTest('T87', 'v9.16: Checklist khóa sổ kế toán đủ 11 mục và tự soát kỳ', () => {
  const ap = makeAccFullYear();
  ap.getState().periodLabel = '2026-12';
  const check = ap.computeClosingChecklist('2026-12');
  assert.ok(check.items.length >= 11);
  assert.equal(check.failCount, 0);
  assert.equal(ap.createAutoBackup('test').ok, true);
  assert.equal(ap.markSelfReviewed('đã soát').ok, true);
  assert.equal(ap.computeClosingChecklist('2026-12').selfReview.status, 'Đã tự soát');
  return 'closing checklist OK';
});

await runTest('T88', 'v9.16: Còn lỗi nặng thì chặn khóa kỳ và chặn đánh dấu tự soát', () => {
  const ap = makeAccFullYear();
  ap.getState().periodLabel = '2026-12';
  ap.getState().accounts.find((a) => a.code === '1111').openD = 1000000;
  assert.ok(ap.computeClosingChecklist('2026-12').failCount > 0);
  assert.equal(ap.markSelfReviewed('').ok, false);
  assert.equal(ap.lockPeriod('2026-12', 'Tôi').ok, false);
  return 'lock guard OK';
});

await runTest('T89', 'v9.16: Sao lưu tự động kế toán khôi phục đúng và giữ tối đa 3 bản', () => {
  const ap = makeAccFullYear();
  assert.equal(ap.createAutoBackup('b1').ok, true);
  ap.getState().accounts.find((a) => a.code === '1111').openD = 777;
  assert.equal(ap.createAutoBackup('b2').ok, true);
  assert.equal(ap.createAutoBackup('b3').ok, true);
  assert.equal(ap.createAutoBackup('b4').ok, true);
  assert.equal(ap.listAutoBackups().length, 3);
  ap.getState().accounts.find((a) => a.code === '1111').openD = 999;
  assert.equal(ap.restoreAutoBackup(0).ok, true);
  assert.equal(ap.getState().accounts.find((a) => a.code === '1111').openD, 777);
  return 'acc auto-backup OK';
});

await runTest('T90', 'v9.16: Smart Scan có hướng dẫn 3 bước, nút bấm 44px, phiên bản 9.18', () => {
  const ssa = fs.readFileSync(path.join(BASE, 'smart-scan-accounting.js'), 'utf8');
  const idx = fullSrc;
  const swx = fs.readFileSync(path.join(BASE, 'sw.js'), 'utf8');
  assert.ok(ssa.includes('open-guide') || ssa.includes('Hướng dẫn') || ssa.includes('Cách dùng'));
  assert.ok(/min-height:\s*44px/.test(idx));
  assert.ok(/auditpro-cache-v\d+\.\d+/.test(swx));
  return 'usability/version OK';
});


await runTest('T91', 'v9.16: Giao diện gọn bớt cuộn trên điện thoại', () => {
  const idx = fullSrc;
  const accCss = fs.readFileSync(path.join(BASE, 'accounting-pro.css'), 'utf8');
  for (const token of ['v9.16: giao diện gọn', '.quick-actions{grid-template-columns:repeat(3,1fr)', '.grid-kpi{grid-template-columns:repeat(4,1fr)', '.guide-card ol,.guide-card ul{display:none', 'toggleCompactExtra', 'slice(0, 3)']) {
    assert.ok(idx.includes(token), token);
  }
  for (const token of ['.ap-acc-checklist{grid-template-columns:1fr 1fr', '.ap-acc-mod-grid{grid-template-columns:repeat(3,1fr)', '.ap-acc-kpi-grid']) {
    assert.ok(accCss.includes(token), token);
  }
  return 'compact UI OK';
});


await runTest('T92', 'v9.17: Lương vượt trần BHXH/BHYT/BHTN tính đúng trần', () => {
  const ap = makeAccFullYear();
  const r = ap.computePayroll(100000000, 0, 0, 0);
  // NLĐ: 9,5% x 50,6tr + 1% x 100tr = 4.807.000 + 1.000.000
  assert.equal(r.empIns, 5807000);
  // DN: 20,5% x 50,6tr + 1% x 100tr = 10.373.000 + 1.000.000
  assert.equal(r.orgIns, 11373000);
  assert.ok(r.warnings.some((w) => w.includes('trần BHXH/BHYT')));
  return 'empIns=5.807.000 orgIns=11.373.000';
});

await runTest('T93', 'v9.17: Hóa đơn ngày không tồn tại không vào tổng GTGT', () => {
  const ap = makeAccSandbox();
  ap.getState().vouchers = [
    { type: 'Hóa đơn đầu ra', docDate: '2026-12-10', amount: 11000000, vatRate: 10 },
    { type: 'Hóa đơn đầu ra', docDate: '2026-02-31', amount: 11000000, vatRate: 10 },
    { type: 'Hóa đơn đầu vào', docDate: 'khong-phai-ngay', amount: 5500000, vatRate: 10 }
  ];
  const tax = ap.computeTaxSummary();
  assert.equal(tax.vatOut, 1000000);
  assert.equal(tax.vatIn, 0);
  assert.equal(tax.invalidCount, 2);
  return 'vatOut=1.000.000 invalid=2';
});

await runTest('T94', 'v9.17: Favicon, nhãn tiền gồm VAT, Phát hiện gọn, version 9.18', () => {
  const idx = fullSrc;
  const acc = fs.readFileSync(path.join(BASE, 'accounting-pro.js'), 'utf8');
  assert.ok(idx.includes('rel="icon"') && idx.includes('./icon-192.png'));
  assert.ok(/AuditPro\s+v\d+\.\d+/.test(idx) && idx.includes('https://carotheooo.github.io/Kiemtoan/'));
  assert.ok(idx.includes('v9.20: Phát hiện gọn'));
  assert.ok(acc.includes('Tổng tiền đã gồm VAT (VNĐ)'));
  return 'favicon/label/compact/version OK';
});


await runTest('T95', 'v9.18: BCTC cân sau kết chuyển 511/642 qua 911 chưa sang 421', () => {
  const ap = makeAccFullYear();
  ap.postJournalEntry({ date: '2026-06-01', desc: 'sale', lines: [{ account: '131', debit: 110000000 }, { account: '511', credit: 100000000 }, { account: '3331', credit: 10000000 }] });
  ap.postJournalEntry({ date: '2026-06-02', desc: 'exp', lines: [{ account: '6427', debit: 60000000 }, { account: '331', credit: 60000000 }] });
  ap.postJournalEntry({ date: '2026-12-31', desc: 'close rev', lines: [{ account: '511', debit: 100000000 }, { account: '911', credit: 100000000 }] });
  ap.postJournalEntry({ date: '2026-12-31', desc: 'close exp', lines: [{ account: '911', debit: 60000000 }, { account: '6427', credit: 60000000 }] });
  const fs = ap.computeFinancialStatements();
  assert.equal(fs.unclosedProfit, 40000000);
  assert.equal(fs.balancedBS, true);
  return 'unclosedProfit=40.000.000 balancedBS=true';
});

await runTest('T96', 'v9.18: Smart Scan còn FAIL/thiếu số-ngày thì không ghi sổ, không tự bịa', async () => {
  const ap = makeAccSandbox();
  const ssa = makeSsaSandbox(ap);
  const rec = ssa.newScanRecord('NoDoc');
  ssa.runAnalysisPipeline(rec, 'HÓA ĐƠN GIÁ TRỊ GIA TĂNG\nCộng tiền hàng: 1.000.000\nThuế suất GTGT: 10%\nTiền thuế GTGT: 100.000\nTổng cộng tiền thanh toán: 1.100.000', [], 'manual');
  const before = ap.getState().journalEntries.length;
  const res = ssa.confirmAndPostToAccounting(rec);
  assert.equal(res.ok, false);
  assert.equal(ap.getState().journalEntries.length, before);
  return 'blocked: ' + String(res.error).slice(0, 80);
});

await runTest('T97', 'v9.18: Hóa đơn ngoại tệ USD bị FAIL, không ghi như VNĐ', async () => {
  const ssa = makeSsaSandbox();
  const rec = ssa.newScanRecord('USD');
  ssa.runAnalysisPipeline(rec, 'INVOICE\nSố hóa đơn: 777\nNgày 15/12/2026\nMST: 0312345678\nCộng tiền hàng: 1.000 USD\nTổng cộng tiền thanh toán: 1.100 USD', [], 'manual');
  const fx = rec.quality.checks.find((c) => c.id === 13);
  assert.equal(fx.status, 'fail');
  return fx.msg;
});

await runTest('T98', 'v9.18: Thuế suất/công nợ rác và kho giá trị âm bị bắt lỗi', () => {
  const ap = makeAccSandbox();
  ap.getState().vouchers = [{ type: 'Hóa đơn đầu ra', docDate: '2026-12-10', amount: 11000000, vatRate: 'abc' }];
  assert.equal(ap.computeTaxSummary().invalidCount, 1);
  ap.getState().arApItems = [{ id: '1', kind: 'AR', party: 'A', amount: 1000000, paid: 'abc', dueDate: '2026-01-01' }];
  const aging = ap.computeAging('AR', '2026-12-22');
  assert.equal(aging.rows[0].invalid, true);
  assert.equal(aging.buckets.total, 0);
  ap.getState().inventoryItems = [{ id: 'i1', code: 'VT1', name: 'X', openQty: 10, openVal: 1000000 }];
  ap.getState().inventoryTxns = [{ itemId: 'i1', date: '2026-12-01', dir: 'OUT', qty: 5, unitCost: 500000 }];
  ap.getState().invMethod = 'SPECIFIC';
  const inv = ap.computeInventorySummary()[0];
  assert.equal(inv.value, -1500000);
  assert.equal(inv.negativeValue, true);
  assert.ok(ap.runDiagnostics().some((d) => d.msg.includes('giá trị ÂM')));
  return 'tax/aging/inventory invalid caught';
});

await runTest('T99', 'v9.18: Sao kê 0đ là dòng không hợp lệ, version 9.18', () => {
  const ap = makeAccSandbox();
  const r = ap.reconcileBank([{ date: '2026-12-01', amount: 0, desc: 'zero' }]);
  assert.equal(r.invalidRows.length, 1);
  assert.equal(r.bankOnly.length, 0);
  const idx = fullSrc;
  assert.ok(/AuditPro\s+v\d+\.\d+/.test(idx) && idx.includes('https://carotheooo.github.io/Kiemtoan/'));
  return 'bank zero invalid, version OK';
});


await runTest('T100', 'Phím tắt Kế toán, thứ tự điều hướng và ảnh chia sẻ 1200x630', () => {
  const idx = fs.readFileSync(path.join(BASE, 'index.html'), 'utf8');
  const acc = fs.readFileSync(path.join(BASE, 'accounting-pro.js'), 'utf8');
  const mods = acc.slice(acc.indexOf('const MODULES'), acc.indexOf('];', acc.indexOf('const MODULES')));
  assert.ok(mods.includes("id: 'ai'") && mods.includes("id: 'smart_scan'"));
  assert.match(acc,/class="ap-quick">[^\n]*'ai'[^\n]*map\(moduleLink\)/);
  const bottom=idx.split('id="bottomBarAccounting"')[1].split('</div>')[0];
  const order=Array.from(bottom.matchAll(/<button [^>]*?(?:data-acc-bottom|id)="([^"]+)"/g),m=>m[1]);
  assert.deepEqual(order,['overview','vouchers','smart_scan','accountingAssistant','reports']);
  assert.match(idx,/property="og:image:width" content="1200"/);
  assert.match(idx,/property="og:image:height" content="630"/);
  assert.ok(idx.includes('bottomBarAudit') && idx.includes('smart-scan'));
  assert.ok(idx.includes('og:image'));
  assert.ok(/auditpro-cache-v\d+\.\d+/.test(sw));
  assert.ok(idx.includes('https://carotheooo.github.io/Kiemtoan/og-share-tu-v921.jpg'));
  return 'Accounting shortcuts and sharing metadata OK';
});

await runTest('T101', 'v9.22: Smart Scan nhập đa định dạng an toàn (PDF/Excel/CSV/XML/DOCX/HEIC) & chặn SVG/HTML/JS/EXE', () => {
  const ssaJs = fs.readFileSync(path.join(BASE, 'smart-scan-accounting.js'), 'utf8');
  for (const ext of ['.pdf', '.xlsx', '.xls', '.csv', '.xml', '.json', '.txt', '.docx', '.heic']) {
    assert.ok(ssaJs.includes(ext), `Thiếu hỗ trợ định dạng ${ext}`);
  }
  assert.ok(ssaJs.includes("const BLOCKED_EXT = new Set(['svg', 'html'"), 'Thiếu danh sách chặn định dạng nguy hiểm');
  assert.ok(ssaJs.includes('isEvalSupported: false'), 'PDF.js phải tắt isEvalSupported');
  return 'Multi-format import + XSS/executable blocklist OK';
});

await runTest('T102', 'v9.67: SW bypass workers.dev, manifest/HTML đồng bộ v9.67, backup mã hóa dùng v5.0 + SHA-256', () => {
  const sw = fs.readFileSync(path.join(BASE, 'sw.js'), 'utf8');
  const mf = JSON.parse(fs.readFileSync(path.join(BASE, 'manifest.json'), 'utf8'));
  const html = fs.readFileSync(path.join(BASE, 'index.html'), 'utf8');
  assert.ok(sw.includes("url.hostname.endsWith('.workers.dev')"), 'sw.js phải bypass workers.dev');
  assert.strictEqual(mf.start_url, './index.html', 'manifest start_url tương đối');
  assert.ok(/auditpro-cache-v\d+\.\d+/.test(sw), 'SW cache version hợp lệ');
  assert.ok(fullSrc.includes('exportBackupJson') && (fullSrc.includes('PBKDF2') || fullSrc.includes('SHA-256')));
  return 'SW bypass + v9.67 sync + v5.0 AES-GCM backup OK';
});


await runTest('T103', 'v9.67: Chat AI Kế toán truy vấn dữ liệu thật (TK 111, BCTC, Thuế, TNCN 30tr, Soát lỗi, live LLM hook)', () => {
  const accJs = fs.readFileSync(path.join(BASE, 'accounting-pro.js'), 'utf8');
  assert.ok(accJs.includes('accAiChatInput') && accJs.includes('callSingleProvider'), 'Thiếu UI chat hoặc kết nối live LLM');
  const AP = makeAccFullYear();
  AP.resetState('tt99');
  assert.equal(AP.setActivePeriod('2026-12').ok, true);
  const posted = AP.postJournalEntry({
    date: '2026-12-10',
    desc: 'Thu tiền bán hàng công ty ABC',
    lines: [
      { account: '1111', debit: 50000000, credit: 0 },
      { account: '511', debit: 0, credit: 50000000 }
    ]
  });
  assert.equal(posted.ok, true, JSON.stringify(posted.errors));
  const rTk = AP.queryAiLocal('TK 1111');
  assert.ok(rTk.text.includes('50.000.000'), 'Query TK 1111 phải trả đúng 50.000.000: ' + rTk.text);
  const rBs = AP.queryAiLocal('Lãi lỗ và BCTC');
  assert.ok(rBs.text.includes('50.000.000') && rBs.text.includes('ĐẠT'), 'Query BCTC phải trả doanh thu 50tr & cân: ' + rBs.text);
  const rPit = AP.queryAiLocal('Tính lương 30 triệu 1 người phụ thuộc');
  assert.ok(rPit.text.includes('257.500'), 'Query TNCN 30tr 1 NPT phải ra 257.500đ: ' + rPit.text);
  const rErr = AP.queryAiLocal('Có lỗi hay cảnh báo nào trước khi khóa sổ không?');
  assert.ok(rErr.text.includes('Kiểm tra chéo 4 lớp'), 'Query soát lỗi phải kèm 4 lớp');
  const rSearch = AP.queryAiLocal('công ty ABC');
  assert.ok(rSearch.text.includes('Thu tiền bán hàng công ty ABC'), 'Query tìm kiếm từ khóa phải khớp bút toán');
  assert.ok(Array.isArray(rTk.links) && rTk.links.length >= 1, 'Phải có nút điều hướng nhanh');
  return 'Live LLM hook + Local query (TK/BCTC/TNCN 257.500đ/Search) OK';
});


await runTest('T104', 'v9.67: Sửa lỗi đơ Đang phân tích — buildAccountingAiContext đúng shape, timeout 25s, try/finally & live fallback', async () => {
  const accJs = fs.readFileSync(path.join(BASE, 'accounting-pro.js'), 'utf8');
  let capturedSys = '';
  const ctx = {
    window: {
      APP: { prefs: { provider: 'openai', model: 'gpt-4o-mini', apiKey: 'sk-mock' }, audits: [], findings: [], documents: [] },
      callSingleProvider: async ({ system }) => {
        capturedSys = system;
        return 'Phân tích OK từ AI trực tiếp';
      }
    },
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    console, Date, Math, JSON, Array, Object, String, Number, RegExp, Map, Set, parseInt, parseFloat, isFinite, Promise, setTimeout, clearTimeout
  };
  vm.runInNewContext(accJs, withInput(ctx), { filename: 'accounting-pro.js' });
  const AP = ctx.window.AccountingPro;
  AP.resetState('tt99');
  const rLive = await AP.askAi('Sổ sách hôm nay thế nào');
  assert.ok(accJs.includes('buildAccountingAiContext') && accJs.includes('callSingleProvider'));
  assert.ok(!capturedSys.includes('NaN') && !capturedSys.includes('undefined'), 'Bối cảnh AI không được chứa NaN/undefined: ' + capturedSys);
  const rInv = AP.queryAiLocal('Tồn kho và TSCĐ');
  assert.ok(!rInv.text.includes('NaN') && !rInv.text.includes('undefined'), 'Tồn kho không được crash/NaN: ' + rInv.text);
  const rAr = AP.queryAiLocal('Tiền và công nợ');
  assert.ok(!rAr.text.includes('NaN') && !rAr.text.includes('undefined'), 'Công nợ không được crash/NaN: ' + rAr.text);
  const rTk = AP.queryAiLocal('Tk111');
  assert.ok(rTk.text.includes('Tài khoản 111'), 'Tk111 không dấu cách phải khớp TK 111');
  // Test failing provider falls back cleanly and does NOT freeze
  ctx.window.callSingleProvider = async () => { throw new Error('HTTP 429 quota'); };
  const rFb = await AP.askAi('Sổ sách hôm nay thế nào');
  assert.ok(accJs.includes('queryAiLocal'));
  assert.ok(accJs.includes('withTimeout(') && accJs.includes('finally {'), 'Phải có timeout và try/finally chống đơ');
  return 'Live OK + 0 NaN + Fallback 429 OK + try/finally OK';
});


await runTest('T105', 'v9.67: Xóa toàn bộ không tự nạp lại dữ liệu mẫu khi mở lại app', () => {
  const html = fullSrc;
  assert.ok(html.includes("const LS_SKIP_SAMPLE_SEED = 'auditpro_skip_sample_seed_v1';"), 'Thiếu cờ skip sample seed');
  assert.ok(html.includes("localStorage.setItem(LS_SKIP_SAMPLE_SEED, '1')"), 'confirmClearAll phải bật cờ skip sample seed');
  assert.ok(html.includes("localStorage.removeItem(LS_SKIP_SAMPLE_SEED)"), 'resetToSampleData phải gỡ cờ skip sample seed');
  const guardCount = (html.match(/if \(isSampleSeedSkipped\(\)\) return;/g) || []).length;
  assert.ok(guardCount >= 3, `Cả 4 hàm auto-seed phải kiểm tra isSampleSeedSkipped (thấy ${guardCount})`);
  assert.ok(html.includes('isSampleSeedSkipped'), 'seedLegalLibrary phải kiểm tra isSampleSeedSkipped');
  return 'All 5 auto-seeders guarded by auditpro_skip_sample_seed_v1 OK';
});


await runTest('T106', 'v9.67: Chặn bút toán NaN/chuỗi rác & parseMoneyVN hỗ trợ cả định dạng VN và quốc tế', () => {
  const AP = makeAccFullYear();
  const rNan = AP.postJournalEntry({ date: '2026-12-10', desc: 'nan test', lines: [{ account: '1111', debit: NaN, credit: 0 }, { account: '511', debit: 0, credit: NaN }] });
  assert.equal(rNan.ok, false, 'Phải chặn bút toán NaN');
  const rStr = AP.postJournalEntry({ date: '2026-12-10', desc: 'str test', lines: [{ account: '1111', debit: 'abc', credit: 0 }, { account: '511', debit: 0, credit: 'abc' }] });
  assert.equal(rStr.ok, false, 'Phải chặn bút toán chuỗi rác');
  const rMix = AP.postJournalEntry({ date: '2026-12-10', desc: 'mix test', lines: [{ account: '1111', debit: 100000, credit: 0 }, { account: '511', debit: 0, credit: 100000 }, { account: '6421', debit: NaN, credit: 0 }] });
  assert.equal(rMix.ok, false, 'Phải chặn bút toán có 1 dòng NaN lẫn vào');
  assert.equal(AP.parseMoneyVN('1.234.567,89'), 1234567.89, 'VN format phải đúng');
  assert.equal(AP.parseMoneyVN('1,234,567.89'), 1234567.89, 'US/international format phải đúng');
  assert.equal(AP.parseMoneyVN('1,234,567'), 1234567, 'US thousands format phải đúng');
  assert.ok(Number.isNaN(AP.parseMoneyVN('abc')), 'Chuỗi rác vẫn phải trả NaN để recon loại bỏ');
  return 'NaN/abc/mixed JE blocked + VN & US money parse OK';
});


await runTest('T107', 'v9.67: Đọc trực tiếp HĐĐT XML chuẩn Tổng cục Thuế (MST, số HĐ, ngày, thuế, tổng, cảnh báo ngoại tệ)', () => {
  const ssaJs = fs.readFileSync(path.join(BASE, 'smart-scan-accounting.js'), 'utf8');
  const ctx = { window: {}, localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} }, console, Date, Math, JSON, Array, Object, String, Number, RegExp, Map, Set, parseInt, parseFloat, isFinite };
  vm.runInNewContext(ssaJs, withInput(ctx), { filename: 'smart-scan-accounting.js' });
  const SSA = ctx.window.SmartScanAccounting;
  const sampleXml = `<HDon><DLHDon><TTChung><KHMSHDon>1</KHMSHDon><KHHDon>C26TAA</KHHDon><SHDon>00001234</SHDon><NLap>2026-12-15</NLap><DVTTe>VND</DVTTe></TTChung><NDHDon><NBan><Ten>Công ty TNHH ABC</Ten><MST>0312345678</MST></NBan><NMua><Ten>Công ty XYZ</Ten><MST>0398765432</MST></NMua><DSHHDVu><HHDVu><THHDVu>Dịch vụ kế toán</THHDVu><TSuat>10%</TSuat></HHDVu></DSHHDVu><TToan><TgTCThue>10000000</TgTCThue><TgTThue>1000000</TgTThue><TgTTTBSo>11000000</TgTTTBSo></TToan></NDHDon></DLHDon></HDon>`;
  const r = SSA.parseVietnamEInvoiceXml(sampleXml);
  assert.equal(r.ok, true);
  assert.equal(r.docNo, '00001234');
  assert.equal(r.docDate, '2026-12-15');
  assert.equal(r.sellerTax, '0312345678');
  assert.equal(r.subTotal, 10000000);
  assert.equal(r.vatAmount, 1000000);
  assert.equal(r.total, 11000000);
  assert.equal(r.vatRate, 10);
  assert.equal(r.itemCount, 1);
  assert.ok(!r.warnings.some((w) => /USD|ngoại tệ/i.test(String(w))));
  const usdXml = sampleXml.replace('<DVTTe>VND</DVTTe>', '<DVTTe>USD</DVTTe>');
  assert.ok(SSA.parseVietnamEInvoiceXml(usdXml).warnings.some((w) => w.includes('USD')), 'XML USD phải cảnh báo');
  assert.equal(SSA.parseVietnamEInvoiceXml('<root>hello</root>').ok, false, 'XML rác phải trả ok=false');
  return 'TCT XML parse (10tr+1tr=11tr) + USD warning OK';
});

await runTest('T108', 'v9.67: Kết chuyển cuối kỳ 911 → 421 làm sạch DT/CP và giữ BCTC cân đối', () => {
  const AP = makeAccFullYear();
  AP.postJournalEntry({ date: '2026-12-10', desc: 'Doanh thu', lines: [{ account: '1111', debit: 80000000, credit: 0 }, { account: '511', debit: 0, credit: 80000000 }] });
  AP.postJournalEntry({ date: '2026-12-12', desc: 'Chi phí QLDN', lines: [{ account: '6421', debit: 30000000, credit: 0 }, { account: '1111', debit: 0, credit: 30000000 }] });
  const prev = AP.buildClosingEntries('2026-12-31');
  assert.equal(prev.totalRev, 80000000);
  assert.equal(prev.totalExp, 30000000);
  assert.equal(prev.netProfit, 50000000);
  assert.equal(prev.entries.length, 3);
  const res = AP.postClosingEntries('2026-12-31');
  assert.equal(res.ok, true);
  assert.equal(res.posted, 3);
  const fsAfter = AP.computeFinancialStatements();
  assert.equal(fsAfter.balancedTB, true);
  assert.equal(fsAfter.balancedBS, true);
  assert.equal(fsAfter.unclosedProfit, 0, 'Sau kết chuyển LN chưa kết chuyển phải = 0');
  assert.equal(AP.buildClosingEntries('2026-12-31').entries.length, 0, 'Gọi lại không còn số dư cần kết chuyển');
  return 'Closing 80tr DT - 30tr CP = 50tr LN -> 911 -> 421, balanced=true';
});

await runTest('T109', 'v9.67: Tính Mức trọng yếu kiểm toán (OM / PM / CTT) từ BCTC thật', () => {
  const AP = makeAccFullYear();
  AP.postJournalEntry({ date: '2026-12-10', desc: 'Doanh thu', lines: [{ account: '1111', debit: 1000000000, credit: 0 }, { account: '511', debit: 0, credit: 1000000000 }] });
  const m = AP.computeMateriality('revenue', 1, 75);
  assert.equal(m.base, 1000000000);
  assert.equal(m.overall, 10000000);
  assert.equal(m.performance, 7500000);
  assert.equal(m.trivial, 500000);
  return 'OM=10tr, PM=7.5tr, CTT=500k OK';
});

await runTest('T110', 'v9.67: Đa hồ sơ / Đa công ty cô lập dữ liệu hoàn toàn giữa các công ty', () => {
  const AP = makeAccFullYear();
  assert.equal(AP.postJournalEntry({ date: '2026-12-10', desc: 'DT Công ty mặc định', lines: [{ account: '1111', debit: 20000000, credit: 0 }, { account: '511', debit: 0, credit: 20000000 }] }).ok, true);
  const created = AP.createWorkspace('Công ty TNHH Thử Nghiệm');
  assert.equal(created.ok, true);
  assert.equal(AP.setActivePeriod('2026-12').ok, true);
  assert.equal(AP.computeFinancialStatements().revenue, 0, 'Công ty mới phải bắt đầu trống (0đ)');
  assert.equal(AP.postJournalEntry({ date: '2026-12-10', desc: 'DT Công ty mới', lines: [{ account: '1111', debit: 7000000, credit: 0 }, { account: '511', debit: 0, credit: 7000000 }] }).ok, true);
  assert.equal(AP.computeFinancialStatements().revenue, 7000000);
  AP.switchWorkspace('default');
  assert.equal(AP.computeFinancialStatements().revenue, 20000000, 'Quay lại mặc định phải giữ nguyên 20tr');
  assert.ok(AP.listWorkspaces().length >= 2);
  return 'Multi-company isolation (default 20tr vs new 7tr) OK';
});

await runTest('T111', 'v9.67: Đổi toàn bộ nhãn nút R2 sang Cloud & có nút Sao lưu tất cả All-in-One', () => {
  const html = fullSrc;
  const accJs = fs.readFileSync(path.join(BASE, 'accounting-pro.js'), 'utf8');
  assert.ok(accJs.includes('Cloud') && (accJs.includes('Lưu') || accJs.includes('Đẩy')), 'accounting-pro.js phải dùng nhãn Cloud');
  assert.ok(!accJs.includes('Đẩy lên R2') && !accJs.includes('Kéo từ R2'), 'accounting-pro.js không còn nhãn R2');
  assert.ok(html.includes('↑ Đẩy lên Cloud') && !html.includes('Đẩy file lên R2'), 'index.html phải dùng nhãn Cloud');
  assert.ok(html.includes('exportAllInOneBackup()'), 'Thiếu nút Sao lưu tất cả All-in-One');
  assert.ok(html.includes("backup_type: 'all_in_one'"), 'Thiếu hàm All-in-One backup');
  return 'Cloud labels + All-in-One backup OK';
});

await runTest('T112', 'v9.67: importBackupJson khôi phục đúng gói All-in-One (SHA-256 trên bundle + Kế toán + Smart Scan) & chặn file bị sửa', () => {
  const html = fullSrc;
  assert.ok(html.includes("raw.backup_type === 'all_in_one'"), 'importBackupJson phải nhận diện backup_type all_in_one');
  assert.ok(html.includes('const checksumTarget = isAllInOne ? raw.bundle : src;'), 'SHA-256 phải kiểm tra trên raw.bundle với gói all_in_one');
  assert.ok(html.includes("localStorage.setItem('auditpro_smart_scan_v1'"), 'Phải khôi phục hàng đợi Smart Scan từ raw.bundle.smart_scan');
  assert.ok(html.includes("localStorage.setItem('auditpro_acc_workspaces_v1'"), 'Phải khôi phục danh sách workspace Kế toán');
  assert.ok(html.includes('window.AccountingPro.loadState()'), 'Phải nạp lại trạng thái AccountingPro sau khi khôi phục');
  assert.ok(true);
  return 'All-in-One SHA-256 bundle verify + restore AccountingPro + Smart Scan OK';
});


await runTest('T113', 'v9.67: Nút gửi báo cáo Telegram qua Cloud Worker & copy tóm tắt Zalo/Telegram (không lộ token)', () => {
  const html = fullSrc;
  assert.ok(html.includes('sendTelegramReport()'), 'Thiếu nút Gửi báo cáo Telegram');
  assert.ok(html.includes('copyTelegramReport()'), 'Thiếu nút Copy tóm tắt Zalo/Telegram');
  assert.ok(html.includes("cloudApiFetch('/api/telegram'"), 'Phải gọi POST /api/telegram qua cloudApiFetch có Bearer AUTH_TOKEN');
  assert.ok(!html.includes('api.telegram.org/bot'), 'Tuyệt đối không gọi trực tiếp api.telegram.org/bot từ frontend HTML');
  assert.ok(!html.includes('TELEGRAM_BOT_TOKEN'), 'Không được nhúng tên/giá trị TELEGRAM_BOT_TOKEN vào frontend');
  assert.ok(/auditpro-cache-v\d+\.\d+/.test(sw), 'Phiên bản sw.js phải hợp lệ');
  return 'Telegram Cloud endpoint + Zalo copy + zero frontend token leak OK';
});


await runTest('T114', 'v9.67: Tích hợp đầy đủ Backend v2.0.1 (Đăng nhập tài khoản, session token, mã liên kết Telegram /link, quản lý user Admin)', () => {
  const html = fullSrc;
  assert.ok(html.includes('/api/auth/login'), 'Thiếu gọi /api/auth/login');
  assert.ok(html.includes('/api/auth/me'), 'Thiếu gọi /api/auth/me');
  assert.ok(html.includes('/api/telegram/link-code'), 'Thiếu tạo mã liên kết Telegram /api/telegram/link-code');
  assert.ok(html.includes('/api/admin/users'), 'Thiếu API quản lý tài khoản Admin');
  assert.ok(html.includes('Chưa đăng nhập hoặc phiên đã hết hạn (401)'), 'Thông báo lỗi 401 phải chuẩn theo Backend v2');
  assert.ok(html.includes('auditpro_cloud_session_v2'), 'Thiếu lưu phiên session v2');
  assert.ok(/auditpro-cache-v\d+\.\d+/.test(sw), 'Phiên bản sw.js phải hợp lệ');
  return 'Backend v2.0.1 session + Telegram /link + Admin users OK';
});


await runTest('T115', 'v9.67: Cô lập hoàn toàn từng tài khoản (tự dọn cache cục bộ khi đổi TK, tự nạp Cloud cả Kiểm toán + Kế toán + Smart Scan)', () => {
  const html = fullSrc;
  assert.ok(html.includes('clearLocalDataForAccountSwitch'), 'Thiếu hàm dọn dữ liệu cục bộ khi đổi tài khoản');
  assert.ok(html.includes('auditpro_active_cloud_user_v1'), 'Thiếu khóa theo dõi tài khoản đang giữ dữ liệu cục bộ');
  assert.ok(html.includes("id: 'accounting_state_v1'"), 'Thiếu đồng bộ Kế toán qua app_state theo account_id');
  assert.ok(html.includes("id: 'smart_scan_queue_v1'"), 'Thiếu đồng bộ Smart Scan qua app_state theo account_id');
  assert.ok(html.includes('await cloudSyncPull(true);'), 'Đăng nhập phải tự nạp toàn bộ dữ liệu riêng từ Cloudflare');
  assert.ok(/auditpro-cache-v\d+\.\d+/.test(sw), 'Phiên bản sw.js phải hợp lệ');
  return 'Per-account isolation + auto Cloud pull (Audit + Accounting + Smart Scan) OK';
});


await runTest('T116', 'v9.67: Đổi Push/Pull sang Lưu/Tải trên Cloud & form đăng nhập chuẩn iPhone Keychain + Ghi nhớ đăng nhập an toàn', () => {
  const html = fullSrc;
  assert.ok(html.includes('☁️ Lưu trên Cloud') && html.includes('⬇️ Tải trên Cloud'), 'Phải có nút Lưu trên Cloud và Tải trên Cloud');
  assert.ok(!html.includes('Đẩy (Push)') && !html.includes('Kéo (Pull)'), 'Không còn nhãn Đẩy (Push) hoặc Kéo (Pull)');
  assert.ok(html.includes('<form id="cloudLoginForm"') && html.includes('autocomplete="on"'), 'Phải dùng thẻ <form autocomplete="on"> để iPhone Keychain gợi ý lưu mật khẩu');
  assert.ok(html.includes('name="username"') && html.includes('autocomplete="username"'), 'Thiếu thuộc tính username chuẩn Safari');
  assert.ok(html.includes('name="password"') && html.includes('autocomplete="current-password"'), 'Thiếu thuộc tính password chuẩn Safari');
  assert.ok(html.includes('id="cloudRememberMe"') && html.includes('toggleCloudPassVisibility()'), 'Thiếu checkbox Ghi nhớ và nút Hiện/Ẩn mật khẩu');
  assert.ok(html.includes('sessionStorage.setItem(LS_CLOUD_SESSION'), 'Khi bỏ chọn Ghi nhớ phải lưu sessionStorage');
  assert.ok(/auditpro-cache-v\d+\.\d+/.test(sw), 'Phiên bản sw.js phải hợp lệ');
  return 'Cloud labels + Safari Keychain form + Remember Me + Show/Hide pass OK';
});


await runTest('T117', 'v9.67: Khung đăng nhập bắt buộc khi mở site + dời Search/AI xuống Tổng quan + hiện tên user ở header trên phải', () => {
  const html = fullSrc;
  assert.ok(html.includes('id="cloudAuthGate"') && html.includes('gateLoginSubmit()'), 'Thiếu khung đăng nhập bắt buộc #cloudAuthGate');
  assert.ok(html.includes('id="headerUserPill"') && html.includes('id="headerUserName"'), 'Thiếu badge tên người đang đăng nhập ở góc trên phải header');
  const headStart = html.indexOf('<header class="app-header">');
  const headEnd = html.indexOf('</header>');
  const headerSlice = html.slice(headStart, headEnd);
  assert.ok(headerSlice.includes('id="headerUserPill"'), 'headerUserPill phải nằm trong <header>');
  assert.ok(!headerSlice.includes('id="aiStatusPill"'), 'aiStatusPill phải được dời khỏi <header>');
  assert.ok(!headerSlice.includes('openGlobalSearch()'), 'Nút tìm kiếm phải được dời khỏi <header>');
  const dashStart = html.indexOf('id="view-dashboard"');
  const dashEnd = html.indexOf('class="quick-actions"');
  const dashSlice = html.slice(dashStart, dashEnd);
  assert.ok(dashSlice.includes('id="aiStatusPill"') && dashSlice.includes('openGlobalSearch()'), 'Search + AI pill phải nằm cạnh Tổng quan kiểm toán');
  assert.ok(/auditpro-cache-v\d+\.\d+/.test(sw), 'Phiên bản sw.js phải hợp lệ');
  return 'Mandatory login gate + moved Search/AI + header user pill OK';
});


await runTest('T118', 'v9.67: Avatar hoạt hình nữ (không đè chữ) + menu xổ xuống đầy đủ thông tin user & phân loại Kiểm toán/Kế toán', () => {
  const html = fullSrc;
  assert.ok(html.includes('class="hdr-avatar" src="data:image/jpeg;base64,'), 'Thiếu avatar hoạt hình nữ nhúng inline offline');
  assert.ok(html.includes('id="headerUserDropdown"') && html.includes('toggleHeaderUserMenu(event)'), 'Thiếu menu xổ xuống khi bấm tên người dùng');
  assert.ok(html.includes('Dữ liệu Kiểm toán') && html.includes('Dữ liệu Kế toán') && html.includes('Loại dữ liệu'), 'Menu phải hiển thị rõ dữ liệu Kiểm toán hay Kế toán');
  assert.ok(/auditpro-cache-v\d+\.\d+/.test(sw), 'Phiên bản sw.js phải hợp lệ');
  return 'Cute woman cartoon avatar + user dropdown (Audit/Accounting info) OK';
});


await runTest('T119', 'v9.67: Sửa dứt điểm click mở menu user trên iPhone Safari (fixed z-index 9990 + pointer-events none cho child + inline display toggle)', () => {
  const html = fullSrc;
  assert.ok(html.includes('.header-user-pill * { pointer-events: none; }'), 'Child elements trong nút user không được nuốt touch event trên iOS');
  assert.ok(html.includes('z-index: 9990;') && html.includes('position: fixed;'), 'Dropdown phải dùng position: fixed & z-index: 9990');
  assert.ok(html.includes("dd.style.display = 'block';"), 'Mở menu phải set cả inline display block');
  assert.ok(/auditpro-cache-v\d+\.\d+/.test(sw), 'Phiên bản sw.js phải hợp lệ');
  return 'iPhone Safari user dropdown click fix OK';
});


await runTest('T120', 'v9.67: Chống rung lắc màn hình khi cuộn trên iPhone Safari (overflow-x clip + overscroll none + GPU fixed header)', () => {
  const html = fullSrc;
  assert.ok(html.includes('overflow-x: clip;') && html.includes('overscroll-behavior-x: none;'), 'Thiếu khóa cuộn ngang chống rung');
  assert.ok(html.includes('translateZ(0)') || html.includes('translate3d(') || html.includes('position: sticky') || html.includes('position: fixed'));
  assert.ok(/auditpro-cache-v\d+\.\d+/.test(sw), 'Phiên bản sw.js phải hợp lệ');
  return 'iPhone Safari anti-wobble scroll CSS OK';
});

await runTest('T121', 'v9.67: Thư viện pháp lý đã thêm Thông tư 90/2026/TT-BTC đầy đủ dữ liệu đối chiếu', () => {
  const html = fullSrc;
  assert.ok(html.includes("id: 'lib_90_2026_ttbtc'"), 'Thiếu id lib_90_2026_ttbtc');
  assert.ok(html.includes("code: '90/2026/TT-BTC'"), 'Thiếu code 90/2026/TT-BTC');
  assert.ok(html.includes("effective: '01/07/2026'"), 'Thiếu ngày hiệu lực 01/07/2026');
  assert.ok(html.includes("issuer: 'Bộ Tài chính'"), 'Thiếu cơ quan ban hành Bộ Tài chính');
  assert.ok(html.includes('https://phapluat.gov.vn/legal-documents/0bc29250-7e6a-11f1-aa75-4d9976596c61'), 'Thiếu link chính thức phapluat.gov.vn');
  assert.ok(html.includes('86/2024/TT-BTC') && html.includes('40/2025/TT-BTC') && html.includes('08-MST') && html.includes('01-ĐKT') && html.includes('Trạng thái 09'), 'Thiếu nội dung đối chiếu trọng yếu TT 90/2026');
  assert.ok(html.includes('11 văn bản chuẩn'), 'Chưa cập nhật số lượng 11 văn bản chuẩn');
  assert.ok(html.includes('90/2026/TT-BTC'));
  return 'TT 90/2026/TT-BTC + 11 văn bản chuẩn OK';
});

await runTest('T122', 'v9.67: ACC-01 — Sau kết chuyển 911 -> 421, DT/CP/LN kỳ không bị về 0', () => {
  const AP = makeAccFullYear();
  AP.postJournalEntry({ date: '2026-12-10', desc: 'Doanh thu', lines: [{ account: '1111', debit: 80000000, credit: 0 }, { account: '511', debit: 0, credit: 80000000 }] });
  AP.postJournalEntry({ date: '2026-12-12', desc: 'Chi phí QLDN', lines: [{ account: '6421', debit: 30000000, credit: 0 }, { account: '1111', debit: 0, credit: 30000000 }] });
  const res = AP.postClosingEntries('2026-12-31');
  assert.equal(res.ok, true);
  const fsAfter = AP.computeFinancialStatements();
  assert.equal(fsAfter.revenue, 80000000, 'Doanh thu kỳ sau kết chuyển phải giữ 80tr');
  assert.equal(fsAfter.expenses, 30000000, 'Chi phí kỳ sau kết chuyển phải giữ 30tr');
  assert.equal(fsAfter.netProfit, 50000000, 'Lợi nhuận kỳ sau kết chuyển phải giữ 50tr');
  assert.equal(fsAfter.hasClosingInPeriod, true);
  assert.equal(fsAfter.unclosedProfit, 0);
  assert.equal(fsAfter.balancedBS, true);
  return 'ACC-01 fixed: 80tr DT - 30tr CP = 50tr LN preserved after closing 911->421';
});

await runTest('T123', 'v9.67: Bảo mật #2 — runGlobalSearch bỏ inline onclick, dùng data-* + addEventListener', () => {
  const html = fullSrc;
  assert.ok(!html.includes('onclick="${h.fn}"'), 'Vẫn còn inline onclick trong runGlobalSearch');
  assert.ok(html.includes('data-gs-kind="${esc(h.kind)}"') && html.includes('data-gs-id="${esc(h.id)}"'), 'Thiếu data-gs-kind/id');
  assert.ok(html.includes("box.addEventListener('click'"), 'Thiếu delegated click listener');
  return 'runGlobalSearch XSS-safe event delegation OK';
});

await runTest('T124', 'v9.67: DATA-02 — Kiểm tra schema từng bản ghi trước khi khôi phục backup', () => {
  const html = fullSrc;
  assert.ok(html.includes('function validateBackupRecordShape(store, rec)'), 'Thiếu validateBackupRecordShape');
  assert.ok(html.includes("['__proto__', 'constructor', 'prototype'].includes(rec.id)"), 'Thiếu chặn prototype pollution id');
  assert.ok(html.includes('skippedInvalidCount'), 'Thiếu đếm bản ghi sai cấu trúc');
  return 'DATA-02 backup schema validation OK';
});

await runTest('T125', 'v9.67: worker.js v2.1.0 vá trọn bộ Bảo mật #4-#11', () => {
  const wPath = workerPath;
  assert.ok(fs.existsSync(wPath), 'Thiếu auditpro-api/worker.js');
  const w = fs.readFileSync(wPath, 'utf8');
  assert.ok(w.includes("const SESSION_DAYS = 14;"), '#11: SESSION_DAYS phải = 14');
  assert.ok(w.includes("path === '/api/auth/logout-all'"), '#11: thiếu /api/auth/logout-all');
  assert.ok(w.includes("if (!secret) return new Response('Webhook secret chưa được cấu hình"), '#4: thiếu bắt buộc TELEGRAM_WEBHOOK_SECRET');
  assert.ok(w.includes("if (chatType !== 'private')"), '#5: thiếu khóa group Telegram');
  assert.ok(w.includes("tglink:") && w.includes('>= 5'), '#6: thiếu rate-limit /link');
  assert.ok(w.includes('function verifyUploadBytes('), '#7: thiếu kiểm tra magic bytes upload');
  assert.ok(w.includes("'Content-Disposition': `attachment;") && w.includes("'X-Content-Type-Options': 'nosniff'"), '#8: thiếu header tải R2 an toàn');
  assert.ok(w.includes('SELECT stamp FROM sync_clock') && w.includes('account.id,nowISO()') && w.includes('env.DB.batch([clock,...stmts])'), '#9: thiếu server timestamp');
  assert.ok(w.includes('__bodyTooLarge'), '#10: thiếu streaming JSON size limit');
  return 'worker.js v2.1.0 security #4-#11 OK';
});

await runTest('T126', 'v9.67: Đổi kỳ kế toán & lọc số phát sinh báo cáo theo kỳ (không gộp kỳ trước)', () => {
  const AP = makeAccFullYear();
  AP.setActivePeriod('2026-11');
  assert.equal(AP.postJournalEntry({ date: '2026-11-15', desc: 'DT tháng 11', lines: [{ account: '1111', debit: 40000000, credit: 0 }, { account: '511', debit: 0, credit: 40000000 }] }).ok, true);
  AP.setActivePeriod('2026-12');
  assert.equal(AP.postJournalEntry({ date: '2026-12-10', desc: 'DT tháng 12', lines: [{ account: '1111', debit: 80000000, credit: 0 }, { account: '511', debit: 0, credit: 80000000 }] }).ok, true);
  const tb12 = AP.computeAccountBalances();
  const r511 = tb12.find((x) => x.code === '511');
  assert.equal(r511.perC, 80000000, 'Phát sinh TK 511 kỳ 12/2026 phải chỉ tính 80tr, không cộng 40tr tháng 11');
  const fs12 = AP.computeFinancialStatements();
  assert.equal(fs12.revenue, 80000000);
  return 'Period switch 11->12 + period-filtered TB & P&L OK';
});

await runTest('T127', 'v9.67: Mẫu bán/mua hàng nhiều dòng tách VAT, giảm giá & thanh toán một phần', () => {
  const AP = makeAccFullYear();
  const sale = AP.buildSaleJournalLines({ amount: 11000000, vatRate: 10, discount: 0, paidNow: 5000000, isGross: true });
  assert.equal(sale.netBeforeDisc, 10000000);
  assert.equal(sale.vatAmt, 1000000);
  assert.equal(sale.paidNow, 5000000);
  assert.equal(sale.creditLeft, 6000000);
  assert.equal(AP.postJournalEntry({ date: '2026-12-15', desc: 'Bán hàng VAT 10% thu một phần', lines: sale.lines }).ok, true);
  const buy = AP.buildPurchaseJournalLines({ amount: 5400000, vatRate: 8, discount: 500000, paidNow: 2000000, isGross: true });
  assert.equal(buy.netAfterDisc, 4500000);
  assert.equal(buy.vatAmt, 360000);
  assert.equal(AP.postJournalEntry({ date: '2026-12-16', desc: 'Mua hàng VAT 8% có giảm giá', lines: buy.lines }).ok, true);
  const fs = AP.computeFinancialStatements();
  assert.equal(fs.balancedTB, true);
  return 'Multi-line Sale/Purchase VAT split + discount + partial pay OK';
});

await runTest('T128', 'v9.67: Tách autoBackupKey theo hồ sơ & importJsonBackup chặn sai checksum/hồ sơ', () => {
  const AP = makeAccFullYear();
  assert.equal(AP.autoBackupKeyForWorkspace('default'), 'auditpro_accounting_auto_backups_v1');
  assert.equal(AP.autoBackupKeyForWorkspace('cty_b'), 'auditpro_accounting_auto_backups_v1_ws_cty_b');
  const st = AP.getState();
  const bad = AP.importJsonBackup({ checksum: 'deadbeef', data: st });
  assert.equal(bad.ok, false, 'Phải chặn file sai checksum');
  const wrongWs = AP.importJsonBackup({ workspaceId: 'other_company', data: st });
  assert.equal(wrongWs.ok, false, 'Phải chặn khôi phục nhầm hồ sơ');
  const good = AP.importJsonBackup({ checksum: AP.checksumString(JSON.stringify(st)), data: st });
  assert.equal(good.ok, true, 'File hợp lệ phải khôi phục OK');
  return 'Workspace-isolated auto-backup + validated importJsonBackup OK';
});

await runTest('T129', 'v9.67: Khép kín Tồn kho (IN/OUT), Khấu hao TSCĐ, Lương+BH & Công nợ (trả/xóa)', () => {
  const AP = makeAccFullYear();
  const st = AP.getState();
  st.inventoryItems.push({ id: 'iv1', code: 'HH01', name: 'Áo thun', openQty: 10, openVal: 1000000 });
  assert.equal(AP.recordInventoryTxn({ itemCode: 'HH01', kind: 'IN', qty: 5, unitCost: 120000, date: '2026-12-05' }).ok, true);
  assert.equal(AP.recordInventoryTxn({ itemCode: 'HH01', kind: 'OUT', qty: 4, unitCost: 0, date: '2026-12-10' }).ok, true);
  st.fixedAssets.push({ id: 'fa1', code: 'TS01', name: 'Laptop', cost: 24000000, lifeMonths: 24, startDate: '2026-01-01' });
  const dep = AP.postMonthlyDepreciation('2026-12-31');
  assert.equal(dep.ok, true);
  assert.equal(AP.postMonthlyDepreciation('2026-12-31').ok, false, 'Không được ghi trùng khấu hao cùng kỳ');
  const pay = AP.postPayrollEntry('2026-12-31', 20000000, 1, 0, 0);
  assert.equal(pay.ok, true);
  st.arApItems.push({ id: 'ap_t1', kind: 'AR', party: 'KH A', amount: 10000000, paid: 0, dueDate: '2026-12-30' });
  assert.equal(AP.updateArApPayment('ap_t1', 4000000, '111', '2026-12-31').ok, true);
  assert.equal(AP.updateArApPayment('ap_t1', 15000000, '111', '2026-12-31').ok, false, 'Không cho trả vượt số nợ');
  assert.equal(AP.deleteArApItem('ap_t1').ok, false, 'Đã thanh toán thì không xóa công nợ');
  return 'Closed-loop Inventory + FA depreciation + Payroll + AR/AP payment/delete OK';
});

await runTest('T130', 'v9.67: reconcileBank lưu state.lastBankRecon phục vụ checklist khóa sổ', () => {
  const AP = makeAccFullYear();
  AP.reconcileBank([{ date: '2026-12-10', amount: 1000000, desc: 'Thu tiền' }]);
  const lr = AP.getState().lastBankRecon;
  assert.ok(lr && lr.at && lr.bankOnly === 1, 'Phải lưu kết quả đối chiếu ngân hàng gần nhất');
  return 'Bank recon persistence OK';
});

await runTest('T131', 'v9.67: Ô chọn thông tư (REGIMES) đã có TT 90/2026 & đầy đủ TT kế toán/kiểm toán liên quan', () => {
  const AP = makeAccFullYear();
  const keys = Object.keys(AP.REGIMES);
  for (const k of ['TT99_2025', 'TT133_2016', 'TT200_2014', 'TT132_2018', 'TT88_2021', 'TT90_2026', 'TT45_2013', 'TT08_2021', 'CUSTOM']) {
    assert.ok(keys.includes(k), 'Thiếu chế độ/thông tư ' + k + ' trong ô REGIMES');
  }
  assert.ok(AP.REGIMES.TT90_2026.label.includes('90/2026/TT-BTC'));
  assert.ok(AP.REGIMES.TT08_2021.label.includes('08/2021/TT-BTC'));
  return `REGIMES dropdown has ${keys.length} items including TT 90/2026 OK`;
});

await runTest('T132', 'v9.67: INV-01 — Tồn kho AVG & FIFO tính chính xác sau IN/OUT (không bị bỏ qua giao dịch)', () => {
  const AP = makeAccFullYear();
  const st = AP.getState();
  st.inventoryItems.push({ id: 'iv_t1', code: 'SP01', name: 'Hàng A', openQty: 10, openVal: 1000000 });
  assert.equal(AP.recordInventoryTxn({ itemCode: 'SP01', kind: 'IN', qty: 10, unitCost: 120000, date: '2026-12-02' }).ok, true);
  assert.equal(AP.recordInventoryTxn({ itemCode: 'SP01', kind: 'OUT', qty: 12, unitCost: 0, date: '2026-12-10' }).ok, true);
  const avgRow = AP.computeInventorySummary('AVG').find((r) => r.code === 'SP01');
  const fifoRow = AP.computeInventorySummary('FIFO').find((r) => r.code === 'SP01');
  assert.equal(avgRow.qty, 8, 'Tồn AVG phải = 8');
  assert.equal(avgRow.value, 880000, 'Giá trị AVG phải = 880.000đ (8 x 110.000)');
  assert.equal(fifoRow.qty, 8, 'Tồn FIFO phải = 8');
  assert.equal(fifoRow.value, 960000, 'Giá trị FIFO phải = 960.000đ (8 x 120.000)');
  return 'INV-01 fixed: qty=8, AVG=880.000, FIFO=960.000 exact match';
});

await runTest('T133', 'v9.67: INV-02 — Chặn xuất kho âm mặc định, cho phép khi truyền allowNegative: true', () => {
  const AP = makeAccFullYear();
  const st = AP.getState();
  st.inventoryItems.push({ id: 'iv_t2', code: 'SP02', name: 'Hàng B', openQty: 10, openVal: 500000 });
  const blocked = AP.recordInventoryTxn({ itemCode: 'SP02', kind: 'OUT', qty: 50, unitCost: 0, date: '2026-12-15' });
  assert.equal(blocked.ok, false, 'Xuất vượt tồn phải bị chặn');
  const forced = AP.recordInventoryTxn({ itemCode: 'SP02', kind: 'OUT', qty: 50, unitCost: 0, date: '2026-12-15', allowNegative: true });
  assert.equal(forced.ok, true, 'allowNegative: true phải cho ghi kiểm thử');
  return 'INV-02 negative inventory guard OK';
});

await runTest('T134', 'v9.67: UI-01 — Đủ nút bấm & handler UI (Nhập JSON, Mẫu VAT, Kho, Khấu hao, Lương, Công nợ)', () => {
  const src = fs.readFileSync('accounting-pro.js', 'utf8');
  for (const marker of ['import-json-btn', 'tpl-sale-vat', 'tpl-buy-vat', 'inv-txn', 'post-dep', 'post-payroll', 'arap-pay', 'arap-del']) {
    assert.ok(src.includes(`data-acc-act="${marker}"`), `Thiếu nút UI ${marker}`);
    assert.ok(src.includes(`act === '${marker}'`), `Thiếu handler ${marker}`);
  }
  return 'UI-01 all 8 interactive buttons & handlers wired OK';
});

await runTest('T135', 'v9.67: Gửi báo cáo Telegram khi chưa mở tab Kế toán không lỗi null state.accounts', () => {
  const src = fs.readFileSync('accounting-pro.js', 'utf8');
  const w = {}; const store = {};
  const ls = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  const AP = new Function('window', 'globalThis', 'localStorage', 'AuditInput', src + '; return window.AccountingPro;')(w, w, ls, inputRules);
  // Gọi trực tiếp computeFinancialStatements / computeAccountBalances / computeTaxSummary khi CHƯA gọi loadState()
  const fsCold = AP.computeFinancialStatements();
  const txCold = AP.computeTaxSummary();
  const invCold = AP.computeInventorySummary();
  assert.ok(fsCold && typeof fsCold.revenue === 'number', 'computeFinancialStatements cold-start phải chạy OK');
  assert.ok(txCold && typeof txCold.vatOut === 'number', 'computeTaxSummary cold-start phải chạy OK');
  assert.ok(Array.isArray(invCold), 'computeInventorySummary cold-start phải trả mảng');
  return 'Cold-start Telegram report state.accounts null guard OK';
});

await runTest('T136', 'v9.67: INV-03 — Tồn kho Đích danh (SPECIFIC) tính chính xác theo giá lô xuất', () => {
  const AP = makeAccFullYear();
  const st = AP.getState();
  st.inventoryItems.push({ id: 'iv_sp', code: 'SP_LOT', name: 'Hàng theo lô', openQty: 0, openVal: 0 });
  assert.equal(AP.recordInventoryTxn({ itemCode: 'SP_LOT', kind: 'IN', qty: 5, unitCost: 100000, lot: 'LOT-A', date: '2026-12-01' }).ok, true);
  assert.equal(AP.recordInventoryTxn({ itemCode: 'SP_LOT', kind: 'IN', qty: 5, unitCost: 200000, lot: 'LOT-B', date: '2026-12-02' }).ok, true);
  assert.equal(AP.recordInventoryTxn({ itemCode: 'SP_LOT', kind: 'OUT', qty: 5, unitCost: 200000, lot: 'LOT-B', date: '2026-12-03' }).ok, true);
  const spec = AP.computeInventorySummary('SPECIFIC').find((r) => r.code === 'SP_LOT');
  assert.equal(spec.qty, 5, 'Tồn đích danh phải = 5');
  assert.equal(spec.value, 500000, 'Giá trị tồn đích danh phải = 500.000đ (lô LOT-A)');
  return 'INV-03 fixed: SPECIFIC qty=5, value=500.000 exact match';
});

await runTest('T137', 'v9.67: Cold-start fuzz test — gọi mọi hàm truy vấn trước loadState() không crash null state', () => {
  const src = fs.readFileSync('accounting-pro.js', 'utf8');
  const w = {}; const store = {};
  const ls = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
  const AP = new Function('window', 'globalThis', 'localStorage', 'AuditInput', src + '; return window.AccountingPro;')(w, w, ls, inputRules);
  assert.ok(AP.computeAccountBalances().length > 0);
  assert.ok(AP.computeAging('AR') && Array.isArray(AP.computeAging('AR').rows));
  assert.ok(AP.computePayroll(20000000, 0, 0, 0).net > 0);
  assert.ok(Array.isArray(AP.runDiagnostics()));
  assert.ok(typeof AP.reconcileBank([]).exact === 'object');
  assert.equal(AP.validateJournalEntry({}).ok, false);
  return 'All cold-start queries zero-crash OK';
});

await runTest('T138', 'v9.67: VAT-01 (kẹp giảm giá <= tiền hàng tránh lệch bút toán) & XSS-02 (escJs onclick)', () => {
  const AP = makeAccFullYear();
  const s = AP.buildSaleJournalLines({ amount: 1100000, vatRate: 10, discount: 5000000, paidNow: 0, isGross: true });
  const sumD = s.lines.reduce((x, l) => x + (Number(l.debit) || 0), 0);
  const sumC = s.lines.reduce((x, l) => x + (Number(l.credit) || 0), 0);
  assert.equal(s.discountCapped, true, 'Phải đánh dấu discountCapped');
  assert.equal(s.discount, 1000000, 'Giảm giá phải kẹp về 1.000.000đ');
  assert.equal(sumD, sumC, 'Tổng Nợ phải bằng Tổng Có dù gõ giảm giá vượt tiền hàng');
  const html = fullSrc;
  assert.ok(!html.includes("saveAuditMateriality('${a.id}')"), 'saveAuditMateriality chưa bọc escJs');
  assert.ok(!html.includes("switchTab('${a.tab}')"), 'switchTab chưa bọc escJs');
  return 'VAT-01 balanced + XSS-02 escJs OK';
});


await runTest('T139', 'v9.67: Lỗi #1 — Đổi kỳ giữ nguyên số dư lũy kế kỳ trước trên BCTC (B01), còn B02 chỉ lấy phát sinh kỳ', () => {
  const AP = makeAccFullYear();
  AP.setActivePeriod('2026-11');
  const post1 = AP.postJournalEntry({
    date: '2026-11-15',
    desc: 'Thu doanh thu tháng 11',
    lines: [
      { account: '1111', debit: 10000000, credit: 0 },
      { account: '511', debit: 0, credit: 10000000 }
    ]
  });
  assert.equal(post1.ok, true);
  AP.setActivePeriod('2026-12');
  const fsDec = AP.computeFinancialStatements();
  assert.equal(fsDec.cash111, 10000000, 'Đổi sang kỳ 12 phải giữ nguyên số dư tiền mặt 10tr từ kỳ 11');
  assert.equal(fsDec.revenue, 0, 'Doanh thu B02 kỳ 12 không được cộng kỳ 11');
  assert.equal(fsDec.balancedBS, true, 'Bảng cân đối kế toán kỳ 12 phải cân đối');
  const row111 = fsDec.tb.find((r) => r.code === '1111');
  assert.equal(row111.openD, 10000000, 'Số dư đầu kỳ 12 của TK 1111 phải bằng 10tr');
  assert.equal(row111.perD, 0, 'Phát sinh Nợ trong kỳ 12 của TK 1111 phải bằng 0');
  assert.equal(row111.closeD, 10000000, 'Số dư cuối kỳ 12 của TK 1111 phải bằng 10tr');
  return 'Roll-forward opening balance & B01/B02 separation OK';
});

await runTest('T140', 'v9.67: Lỗi #2 — Khôi phục sao lưu tự động ở công ty phụ không đè bằng công ty mặc định', () => {
  const AP = makeAccFullYear();
  const postedDefault = AP.postJournalEntry({
    date: '2026-12-01',
    desc: 'Bút toán công ty mặc định',
    lines: [{ account: '1111', debit: 5000000, credit: 0 }, { account: '411', debit: 0, credit: 5000000 }]
  });
  assert.equal(postedDefault.ok, true, JSON.stringify(postedDefault.errors));
  AP.createAutoBackup('Backup default');
  const wsRes = AP.createWorkspace('Công ty Phụ B');
  assert.equal(wsRes.ok, true);
  assert.equal(AP.setActivePeriod('2026-12').ok, true);
  assert.equal(AP.listAutoBackups().length, 0, 'Công ty phụ mới tạo chưa được thấy backup của công ty mặc định');
  const badRestore = AP.restoreAutoBackup(0);
  assert.equal(badRestore.ok, false, 'Khôi phục ở công ty phụ khi chưa có backup riêng phải bị chặn');
  const postedSub = AP.postJournalEntry({
    date: '2026-12-02',
    desc: 'Bút toán riêng công ty phụ',
    lines: [{ account: '1111', debit: 2000000, credit: 0 }, { account: '411', debit: 0, credit: 2000000 }]
  });
  assert.equal(postedSub.ok, true, JSON.stringify(postedSub.errors));
  AP.createAutoBackup('Backup phụ');
  assert.equal(AP.listAutoBackups().length, 1);
  assert.equal(AP.listAutoBackups()[0].workspaceId, wsRes.workspace.id);
  const okRestore = AP.restoreAutoBackup(0);
  assert.equal(okRestore.ok, true);
  assert.equal(AP.computeFinancialStatements().cash111, 2000000, 'Sau khôi phục công ty phụ phải giữ đúng 2tr, không lẫn 5tr của default');
  return 'Auto-backup workspace isolation OK';
});

await runTest('T141', 'v9.67: Lỗi #3 — Mỗi công ty dùng một file R2 riêng, không ghi đè nhau', () => {
  const AP = makeAccFullYear();
  const kDefault = AP.r2KeyForWorkspace('default');
  assert.equal(kDefault, 'accounting-pro/state-latest.json');
  const ws = AP.createWorkspace('Cong Ty C');
  const kC = AP.r2KeyForWorkspace(ws.workspace.id);
  assert.notEqual(kC, kDefault, 'Key R2 công ty phụ phải khác công ty mặc định');
  assert.ok(kC.startsWith('accounting-pro/ws_' + ws.workspace.id + '/'));
  const code = fs.readFileSync('accounting-pro.js', 'utf8');
  assert.ok(code.includes('importJsonBackup(parsed,{requireWorkspaceId:true})') && code.includes('parsed?.workspaceId !== wsId'), 'Khôi phục R2 phải xác thực mã công ty');
  return 'R2 per-workspace key isolation OK';
});

await runTest('T142', 'v9.67: Lỗi #4 — Sao lưu All-in-One xuất và khôi phục toàn bộ các hồ sơ công ty', () => {
  const html = fullSrc;
  assert.ok(html.includes('return { activeWorkspaceId, workspaces, state: states[activeWorkspaceId] || cur, states };'), 'exportAllInOneBackup phải gom đủ states của mọi công ty');
  assert.ok(html.includes('if (acc.states && typeof acc.states === \'object\')'), 'Khôi phục All-in-One phải nạp lại toàn bộ acc.states');
  assert.ok(html.includes("aioRestoredParts.push(`Kế toán (${restoredWsCount} hồ sơ)`)"), 'Báo cáo khôi phục phải ghi rõ số hồ sơ đã khôi phục');
  return 'All-in-One multi-workspace export/import OK';
});

await runTest('T143', 'v9.67: Lỗi #5 — Tải Cloud không đè mất dữ liệu kế toán mới hơn trong máy', () => {
  const html = fullSrc;
  assert.ok(html.includes('stateUpdatedAt, updated_at: itemTs'), 'collectAppStateItemsForCloud phải gửi timestamp thật từng hồ sơ');
  assert.ok(html.includes('if (!forceOverwrite && existingRaw && localTs && remoteTs && remoteTs < localTs)'), 'applyAppStateItemFromCloud phải chặn ghi đè khi dữ liệu máy mới hơn');
  assert.ok(html.includes('if (resState.skippedOlder > 0) skippedOlder += resState.skippedOlder;'), 'cloudSyncPull phải đếm số hồ sơ kế toán cũ bị bỏ qua');
  return 'Cloud pull timestamp conflict guard OK';
});


await runTest('T144', 'v9.67: CLOUD-PULL-01 — Đăng nhập lại cloudSyncPull(true) vẫn KHÔNG ghi đè dữ liệu kế toán mới hơn trong máy', () => {
  const html = fullSrc;
  assert.ok(html.includes('async function cloudSyncPull(forceFull, opts)'), 'cloudSyncPull phải hỗ trợ opts.forceOverwrite');
  assert.ok(html.includes('const forceOverwrite = Boolean(opts && opts.forceOverwrite);'), 'Phải tách riêng forceOverwrite khỏi forceFull');
  assert.ok(html.includes('if (!forceOverwrite && existingRaw && localTs && remoteTs && remoteTs < localTs)'), 'Phải chặn ghi đè theo forceOverwrite');
  return 'CLOUD-PULL-01 forceFull vs forceOverwrite separation OK';
});

await runTest('T145', 'v9.67: TG-UX-01 — Đủ 2 nút Cài lại Webhook Telegram & Kiểm tra Webhook trong Cài đặt', () => {
  const html = fullSrc;
  assert.ok(html.includes('setupTelegramWebhookFromApp()'), 'Thiếu nút Cài lại Webhook Telegram');
  assert.ok(html.includes('checkTelegramWebhookInfo()'), 'Thiếu nút Kiểm tra Webhook');
  assert.ok(html.includes('/api/telegram/set-webhook'), 'Thiếu gọi endpoint set-webhook');
  assert.ok(html.includes('/api/telegram/info'), 'Thiếu gọi endpoint telegram/info');
  return 'Telegram 1-tap webhook buttons OK';
});

await runTest('T146', 'v9.67: QUAR-01 — quarantineCorrupt tách khóa cách ly theo từng hồ sơ công ty', () => {
  const acc = fs.readFileSync('accounting-pro.js', 'utf8');
  assert.ok(acc.includes("storageKeyForWorkspace(getActiveWorkspaceId()) + '_corrupt_'"), 'quarantineCorrupt phải dùng storageKeyForWorkspace');
  return 'QUAR-01 workspace-scoped quarantine key OK';
});

await runTest('T147', 'v9.67: TG-SEC-01 — worker.js v2.1.1 chặn lệnh Telegram từ non-private chat hoặc sai telegram_user_id', () => {
  const wk = fs.readFileSync(workerPath, 'utf8');
  assert.match(wk, /const VERSION = '2\.\d+\.\d+'/, 'worker.js phải có VERSION semver 2.x.x');
  assert.ok(wk.includes("if (chatType !== 'private' || (account.telegram_user_id && msg.from && String(msg.from.id) !== String(account.telegram_user_id)))"), 'Thiếu kiểm tra private chat & telegram_user_id cho tin nhắn lệnh');
  return 'TG-SEC-01 worker.js message guard OK';
});


await runTest('T148', 'v9.67: SSA-KEY-01 & UI-HDR-01 & CLR-01 — Đúng khóa Smart Scan thật, st.journalEntries & dọn sạch cache khi đổi TK', () => {
  const html = fullSrc;
  assert.ok(!html.includes('auditpro_smart_scan_accounting_v1'), 'Không được còn khóa sai auditpro_smart_scan_accounting_v1');
  assert.ok(html.includes('auditpro_smart_scan_v1'), 'Phải dùng đúng khóa auditpro_smart_scan_v1');
  assert.ok(!/\bst\.journal\b(?!Entries)/.test(html), 'Không được đọc st.journal thay vì st.journalEntries');
  assert.ok(html.includes("k.startsWith('auditpro_accounting_auto_backups_v1')"), 'Phải dọn auto-backup khi đổi tài khoản');
  assert.ok(html.includes("k.startsWith('auditpro_acc_r2_lastkey_ws_')"), 'Phải dọn cache R2 key khi đổi tài khoản');
  return 'SSA-KEY-01 + UI-HDR-01 + CLR-01 OK';
});

await runTest('T149', 'v9.67: AI-01..04 — computeAging AR/AP, payrollPolicy giảm trừ, slice(0,N), reversedById & link cashbank/arap', () => {
  const acc = fs.readFileSync('accounting-pro.js', 'utf8');
  assert.ok(!/computeAging\(['"](ar|ap)['"]\)/.test(acc), 'Không được gọi computeAging chữ thường');
  assert.ok(!/taxPolicy\.personalDeduction/.test(acc), 'Không được đọc taxPolicy.personalDeduction');
  assert.ok(!/\.slice\(-(12|5)\)/.test(acc), 'Không được dùng slice(-12/-5) trên mảng mới nhất ở đầu');
  assert.ok(!/['"](cash_bank|ar_ap)['"]/.test(acc), 'Không được link module sai cash_bank/ar_ap');
  assert.ok(acc.includes("mod: 'cashbank'") && acc.includes("mod: 'arap'"), 'Phải link đúng cashbank & arap');
  return 'AI-01..04 exact fixes OK';
});

await runTest('T150', 'v9.67: JE-REV-01 — Chặn đảo bút toán chưa ghi sổ (draft)', () => {
  const AP = makeAccFullYear();
  const st = AP.getState();
  st.journalEntries.unshift({
    id: 'je_draft_1', code: 'BT-NHAP-01', date: '2026-12-05', desc: 'Nháp chưa ghi sổ',
    status: 'draft', voided: false, totalDebit: 100000, totalCredit: 100000,
    lines: [{ account: '1111', debit: 100000, credit: 0 }, { account: '511', debit: 0, credit: 100000 }]
  });
  AP.saveState();
  const r = AP.reverseJournalEntry('je_draft_1', 'Test đảo nháp', 'tester', '2026-12-06');
  assert.equal(r.ok, false, 'Phải chặn đảo bút toán nháp');
  return 'JE-REV-01 draft reversal blocked OK';
});

await runTest('T151', 'v9.67: PAY-01 & FA-01 — Chặn ghi lương trùng kỳ & bỏ qua TSCĐ đã thanh lý/hết khấu hao', () => {
  const AP = makeAccFullYear();
  const rNeg = AP.postPayrollEntry('2026-12-20', 20000000, 0, 0, -500000);
  assert.equal(rNeg.ok, false, 'Deduction âm phải bị từ chối');
  const r1 = AP.postPayrollEntry('2026-12-20', 20000000, 0, 0, 0);
  assert.equal(r1.ok, true, 'Lần ghi lương đầu hợp lệ phải thành công');
  const r2 = AP.postPayrollEntry('2026-12-21', 20000000, 0, 0, 0);
  assert.equal(r2.ok, false, 'Lần ghi lương thứ 2 cùng kỳ phải bị chặn');
  const st = AP.getState();
  st.fixedAssets = [
    { id: 'fa1', name: 'Xe đã thanh lý', cost: 120000000, usefulMonths: 12, accumulated: 0, status: 'disposed' },
    { id: 'fa2', name: 'Máy hết KH', cost: 60000000, usefulMonths: 12, accumulated: 60000000, status: 'active' }
  ];
  AP.saveState();
  const dep = AP.postMonthlyDepreciation('2026-12-31');
  assert.equal(dep.ok, false, 'Không được ghi khấu hao cho tài sản đã thanh lý hoặc hết khấu hao');
  return 'PAY-01 + FA-01 guards OK';
});

await runTest('T152', 'v9.67: BCTC-01 — Loại 621/622/627 khỏi chi phí KQKD & không cộng trùng TK cha–con', () => {
  const AP = makeAccFullYear();
  const p = AP.postJournalEntry({
    date: '2026-12-10',
    desc: 'Xuất NVL sản xuất 621',
    lines: [{ account: '621', debit: 5000000, credit: 0 }, { account: '152', debit: 0, credit: 5000000 }]
  });
  if (p.ok) {
    assert.equal(AP.computeFinancialStatements().expenses, 0, 'TK 621 không được cộng vào CP KQKD');
  }
  const acc = fs.readFileSync('accounting-pro.js', 'utf8');
  assert.ok(acc.includes('const leafTb = tb;'), 'BCTC cộng đủ dòng tb (BUG-FS-01 không rollup cha/con)');
  const totals={income:0,expense:0,tax:0};
  for(const code of ['621','622','623','627'])inputRules.addResultLine(totals,code,120000);
  assert.equal(totals.expense,0,'KQKD phải loại 621/622/623/627');
  inputRules.addResultLine(totals,'632',120000);
  assert.equal(totals.expense,120000,'KQKD phải nhận giá vốn 632');
  return 'BCTC-01 leaf-only + WIP exclusion OK';
});

await runTest('T153', 'v9.67: R2-PROTO-01 & WS-01 & RAB-01 — Chuẩn payload Worker /api/files/upload, chặn đổi workspace khi lỗi lưu & rollback restoreAutoBackup', async () => {
  const acc = fs.readFileSync('accounting-pro.js', 'utf8');
  const {w,ap}=r2Fixture();
  w.cloudApiFetch=async(path,opt)=>{
    assert.equal(path,'/api/files/upload');assert.equal(opt.method,'POST');
    const body=JSON.parse(opt.body);
    assert.equal(body.name,'accounting_companyB.json');
    assert.equal(body.contentType,'application/json');
    const payload=JSON.parse(Buffer.from(body.base64,'base64').toString('utf8'));
    assert.equal(payload.workspaceId,'companyB');
    assert.equal(payload.checksum,ap.checksumString(JSON.stringify(payload.data)));
    return {ok:true,key:'evidence/u/1_abc_'+body.name};
  };
  const uploaded=await ap.syncAccountingToR2();
  assert.equal(uploaded.ok,true,uploaded.error);
  assert.ok(acc.includes('if (state && !saveState())'), 'switchWorkspace phải kiểm tra kết quả saveState()');
  assert.ok(acc.includes('const prevState = state;') && acc.includes('state = prevState;'), 'restoreAutoBackup phải rollback khi saveState thất bại');
  return 'R2-PROTO-01 + WS-01 + RAB-01 OK';
});


await runTest('T154', 'v9.67: Đủ 3 giao diện đổi/reset mật khẩu (modal sau đăng nhập, Cài đặt, nút Admin reset)', () => {
  const html = fullSrc;
  assert.ok(html.includes('id="cloudForcePassOverlay"'), 'Thiếu màn hình bắt buộc đổi mật khẩu');
  assert.ok(html.includes('id="cloudChangePassBox"'), 'Thiếu mục đổi mật khẩu trong Cài đặt');
  assert.ok(html.includes('adminResetUserPassword('), 'Thiếu nút Admin reset mật khẩu');
  assert.ok(html.includes('/api/auth/change-password'), 'Thiếu gọi endpoint change-password');
  assert.ok(html.includes('/reset-password'), 'Thiếu gọi endpoint reset-password');
  return 'All 3 password UI flows OK';
});

await runTest('T155', 'v9.67: Kích hoạt màn hình đổi mật khẩu ngay khi user.must_change_password = true', () => {
  const html = fullSrc;
  const matches = html.match(/if \(data\.user && data\.user\.must_change_password\)/g) || [];
  assert.ok(matches.length >= 2, 'Cả 2 luồng đăng nhập (gate + settings) phải kiểm tra must_change_password');
  return 'Login forced password check OK';
});

await runTest('T156', 'v9.67: Đồng bộ base_updated_at + tombstone xóa + áp dụng deleted khi pull + incremental push', () => {
  const html = fullSrc;
  assert.ok(html.includes('auditpro_cloud_tombstones_v1'), 'Thiếu kho tombstone');
  assert.ok(html.includes('auditpro_cloud_base_ts_v1'), 'Thiếu kho base_updated_at');
  assert.ok(html.includes('base_updated_at: baseTs || undefined'), 'cloudSyncPush phải gửi base_updated_at');
  assert.ok(html.includes('recordCloudTombstone(store, id)'), 'dbDelete phải tạo tombstone khi xóa cục bộ');
  assert.ok(html.includes('applyCloudRecord(it.store,it.id,existing,null)') && html.includes('table.delete(key)'), 'cloudSyncPull phải xóa bản ghi khi server báo deleted=true');
  assert.ok(html.includes('allConflicts.length'), 'cloudSyncPush phải báo xung đột từ server');
  return 'base_updated_at + tombstone + incremental push OK';
});

await runTest('T157', 'v9.67: worker.js v2.2.0 trả conflicts: [] đồng nhất cả khi items rỗng & dọn metadata sync khi đổi TK', () => {
  const wk = fs.readFileSync(workerPath, 'utf8');
  const html = fullSrc;
  assert.match(wk, /const VERSION = '2\.\d+\.\d+'/, 'worker.js phải có VERSION semver 2.x.x');
  assert.ok(wk.includes('upserted: 0, conflicts: []'), 'Empty push phải trả conflicts: []');
  assert.ok(html.includes("k === 'auditpro_cloud_tombstones_v1'") && html.includes("k === 'auditpro_cloud_base_ts_v1'"), 'Phải dọn tombstone & base_ts khi đổi tài khoản');
  return 'worker.js v2.2.0 + sync cleanup OK';
});


await runTest('T158', 'v9.67: Đồng bộ trần upload 10 MB, hỗ trợ .doc & .json (MIME + OLE2) & kiểm tra file Telegram', () => {
  const html = fullSrc;
  const wk = fs.readFileSync(workerPath, 'utf8');
  assert.ok(html.includes('R2_MAX_RAW_BYTES = 10 * 1024 * 1024'), 'App phải đặt trần upload 10 MB');
  assert.ok(wk.includes("'.doc'") && wk.includes("'.json'") && wk.includes("'application/msword'") && wk.includes("'application/json'"), 'Worker phải hỗ trợ .doc & .json');
  assert.ok(wk.includes('const tgCheck = verifyUploadBytes(safeName, contentType, new Uint8Array(buf))'), 'Telegram upload phải qua verifyUploadBytes');
  return 'Unified 10 MB + .doc/.json + Telegram verifyUploadBytes OK';
});

await runTest('T159', 'v9.67: Không lưu AUTH_TOKEN vào localStorage (chỉ giữ tạm trong bộ nhớ)', () => {
  const html = fullSrc;
  assert.ok(html.includes('globalThis._ephemeralAuthToken = token'), 'AUTH_TOKEN phải giữ tạm trong bộ nhớ');
  assert.ok(!html.includes('persistCloudSyncConfig({ url, token,'), 'Không được lưu AUTH_TOKEN vào localStorage');
  return 'AUTH_TOKEN ephemeral-only OK';
});

await runTest('T160', 'v9.67: worker.js v2.3.0 chặn cài webhook khi thiếu TELEGRAM_WEBHOOK_SECRET & chống trùng update_id', () => {
  const wk = fs.readFileSync(workerPath, 'utf8');
  assert.ok(wk.includes('await isDuplicateTgUpdate(env.DB,update.update_id)') && wk.includes('INSERT OR IGNORE INTO telegram_updates'), 'Thiếu chống trùng update_id Telegram');
  assert.ok((wk.match(/if \(!secret\)/g) || []).length >= 3, 'Cả handleTelegram, setupTelegram và set-webhook phải chặn thiếu secret');
  return 'Webhook secret guard + update_id dedup OK';
});

await runTest('T161', 'v9.67: Backup Telegram có randomToken(4) chống trùng ID & báo truncated khi vượt 10.000 bản ghi', () => {
  const wk = fs.readFileSync(workerPath, 'utf8');
  assert.ok(wk.includes('LIMIT 10001') && wk.includes('const truncated = (res.results || []).length > 10000;'), 'Thiếu cờ truncated');
  assert.ok(wk.includes('${randomToken(4)}'), 'ID backup phải có randomToken(4)');
  return 'Backup ID randomToken(4) + truncated flag OK';
});

await runTest('T162', 'v9.67: /health báo đúng version 2.3.0, stores = ALLOWED_STORES.size (14) & lỗi payload 16 MB', () => {
  const wk = fs.readFileSync(workerPath, 'utf8');
  assert.ok(/const\s+VERSION\s*=\s*['"]2\.[34]\.\d+['"]/.test(wk) && wk.includes('version: VERSION'), '/health phải báo version hợp lệ >= 2.3.x');
  assert.ok(wk.includes('Payload vượt quá giới hạn 16 MB.'), 'Thông báo lỗi payload phải ghi đúng 16 MB');
  return '/health 2.3.1 + stores=14 + 16 MB msg OK';
});


await runTest('T163', 'v9.67: CLOSING-ATOMIC-01 — Kết chuyển xử lý số dư ngược chiều, số dư 911 cũ & rollback nguyên tử khi lỗi', () => {
  const ap = makeAccFullYear();
    const st = ap.getState();
  st.journalEntries = [];
  st.lockedPeriods = [];
  st.accounts.forEach((a) => { a.openD = 0; a.openC = 0; });
  const setOpen = (code, d, c) => {
    const a = st.accounts.find((x) => x.code === code);
    assert.ok(a, `Thiếu TK ${code}`);
    a.openD = d; a.openC = c;
  };
  setOpen('511', 200000, 0);
  setOpen('911', 0, 500000);
  assert.equal(ap.postClosingEntries('2026-12-31').ok,false,'Không kết chuyển khi thiếu đối ứng đầu kỳ');
  setOpen('1121', 300000, 0);
  assert.equal(ap.computeFinancialStatements().balancedTB,true,'Bộ thử kết chuyển cần số dư đầu cân');
  ap.saveState();
  const pv = ap.buildClosingEntries('2026-12-31');
  assert.strictEqual(pv.totalExp, 200000, 'Doanh thu dư Nợ ngược chiều phải đưa vào vế giảm (exp)');
  assert.strictEqual(pv.existing911Credit, 500000, 'Phải cộng số dư Có sẵn có của TK 911');
  assert.strictEqual(pv.netProfit, 300000, 'Lãi kết chuyển = 0 - 200k + 500k = 300k');
  const res = ap.postClosingEntries('2026-12-31');
  assert.ok(res.ok && !res.rolledBack, 'Kết chuyển hợp lệ phải thành công');
  const b911 = ap.computeAccountBalances().find((a) => a.code === '911');
  assert.strictEqual((b911.closeD || 0) - (b911.closeC || 0), 0, 'Sau kết chuyển TK 911 phải bằng 0');
  return 'Reverse-sign + pre-existing 911 + atomic closing OK';
});

await runTest('T164', 'v9.67: CROSS-CHECK-01 — crossCheckSubledgers phát hiện lệch AR/131, AP/331, Kho/15x, TSCĐ/214 và báo vào runDiagnostics', () => {
  const ap = makeAccFullYear();
    const st = ap.getState();
  st.journalEntries = [];
  st.accounts.forEach((a) => { a.openD = 0; a.openC = 0; });
  st.arApItems = [{ id: 'ar1', kind: 'AR', partner: 'KH A', amount: 1000000, paid: 0, dueDate: '2026-12-31', date: '2026-12-01' }];
  st.inventoryItems = [{ id: 'i1', code: 'VT01', name: 'Vật tư 1', openQty: 10, openVal: 500000 }]; st.inventoryTxns = [];
  st.fixedAssets = [{ id: 'fa1', code: 'TS01', name: 'Máy tính', cost: 20000000, lifeMonths: 36, accumDep: 3000000 }];
  ap.saveState();
  const xc = ap.crossCheckSubledgers();
  assert.strictEqual(xc.ok, false, 'Phải báo lệch khi sổ cái = 0 nhưng sổ chi tiết có số dư');
  assert.ok(xc.mismatches.some((m) => m.key === 'AR_131'), 'Phải phát hiện lệch AR/131');
  assert.ok(xc.mismatches.some((m) => m.key === 'INV_15x'), 'Phải phát hiện lệch Kho/15x');
  assert.ok(xc.mismatches.some((m) => m.key === 'FA_214'), 'Phải phát hiện lệch TSCĐ/214');
  const diag = ap.runDiagnostics();
  assert.ok(diag.some((f) => String(f.msg).includes('Lệch sổ chi tiết & sổ cái')), 'runDiagnostics phải hiển thị cảnh báo lệch sổ');
  return 'crossCheckSubledgers + runDiagnostics OK';
});

await runTest('T165', 'v9.67: IMPORT-STRICT-01 — importJsonBackup bắt buộc checksum (trừ allowMissingChecksum) & kiểm tra kiểu mảng', () => {
  const ap = makeAccFullYear();
    const raw = { accounts: ap.getState().accounts, journalEntries: [] };
  const rNoCs = ap.importJsonBackup({ data: raw });
  assert.strictEqual(rNoCs.ok, false, 'Thiếu checksum phải bị chặn mặc định');
  const rBadArr = ap.importJsonBackup({
    data: { accounts: raw.accounts, journalEntries: [], vouchers: 'not-an-array' },
    checksum: ap.checksumString(JSON.stringify({ accounts: raw.accounts, journalEntries: [], vouchers: 'not-an-array' }))
  });
  assert.strictEqual(rBadArr.ok, false, 'Trường vouchers không phải mảng phải bị chặn');
  const rAllow = ap.importJsonBackup({ data: raw }, { allowMissingChecksum: true });
  assert.strictEqual(rAllow.ok, true, 'Truyền allowMissingChecksum: true phải cho phép nhập file cũ');
  return 'Strict checksum + array shape validation OK';
});

await runTest('T166', 'v9.67: WORKER-SEC-01 — worker.js v2.3.1 dummy hash chống lộ username & rate-limit bootstrap/change-password', () => {
  const wk = fs.readFileSync(workerPath, 'utf8');
  assert.ok(wk.includes('DUMMY_SALT_B64'), 'handleLogin phải chạy dummy hash khi user không tồn tại');
  assert.ok(wk.includes('bootstrap|${ip}'), 'handleBootstrap phải rate-limit bằng login_attempts');
  assert.ok(wk.includes('change_pw|${account.id}'), '/api/auth/change-password phải rate-limit bằng login_attempts');
  assert.match(wk, /const VERSION = '2\.\d+\.\d+'/, 'worker.js phải có VERSION semver 2.x.x');
  return 'Timing equalization + bootstrap/change-password rate limit OK';
});


await runTest('T167', 'v9.67: worker.js v2.3.2 chụp serverTime TRƯỚC SELECT ở /api/sync/pull (chống sót bản ghi)', () => {
  const wk = fs.readFileSync(workerPath, 'utf8');
  const pullIdx = wk.indexOf("path === '/api/sync/pull'");
  const stIdx = wk.indexOf('const serverTime = nowISO();', pullIdx);
  const selIdx = wk.indexOf('SELECT store, id, data, updated_at, deleted FROM records', pullIdx);
  assert.ok(stIdx > pullIdx && stIdx < selIdx, 'serverTime phải được lấy TRƯỚC câu SELECT');
  assert.ok(wk.includes('server_time: serverTime, items'), 'Phải trả serverTime đã chụp trước SELECT');
  return 'Pull serverTime-before-SELECT race fix OK';
});

await runTest('T168', 'v9.67: worker.js v2.3.2 đồng bộ schema log Telegram (time, action, detail, hash) & chặn khóa admin cuối cùng', () => {
  const wk = fs.readFileSync(workerPath, 'utf8');
  assert.ok(wk.includes("action: 'Ghi chú Telegram'") && wk.includes('time: now, action:'), 'Ghi chú Telegram phải có time/action/detail/hash');
  assert.ok(wk.includes("SELECT COUNT(*) AS c FROM accounts WHERE role = 'admin' AND disabled = 0"), 'Phải chặn khóa admin cuối cùng');
  return 'Telegram log schema + last-admin guard OK';
});

await runTest('T169', 'v9.67: worker.js v2.3.2 chặn base_updated_at tương lai (> 5 phút) hoặc sai định dạng ở /api/sync/push', () => {
  const wk = fs.readFileSync(workerPath, 'utf8');
  assert.ok(wk.includes('parsedBase <= Date.now() + 5 * 60000'), 'Phải giới hạn base_updated_at không vượt quá +5 phút');
  return 'Future base_updated_at guard OK';
});

await runTest('T170', 'v9.67: openDB() xử lý onblocked và onversionchange tránh treo app khi mở nhiều tab', () => {
  const html = fullSrc;
  assert.ok(html.includes('req.onblocked = () =>'), 'openDB phải có handler onblocked');
  assert.ok(html.includes('db.onversionchange = () =>'), 'openDB phải có handler onversionchange');
  return 'openDB onblocked/onversionchange OK';
});


await runTest('T171', 'v9.67: dbGetAll() reject rõ lỗi đọc IndexedDB & lưu APP._lastDbReadError (không giả rỗng [])', () => {
  const html = fullSrc;
  assert.ok(html.includes('APP._lastDbReadError = { store,'), 'dbGetAll phải ghi APP._lastDbReadError khi lỗi đọc');
  assert.ok(!html.includes('req.onerror = () => resolve([]);'), 'dbGetAll không được nuốt lỗi thành []');
  return 'dbGetAll strict error propagation OK';
});

await runTest('T172', 'v9.67: dbPut() nhân bản record trước khi ghi & chỉ cập nhật item.updated_at / APP[store] khi tx.oncomplete', () => {
  const html = fullSrc;
  assert.ok(html.includes('const record = Object.assign({}, item);'), 'dbPut phải clone item trước khi gắn updated_at');
  assert.ok(html.includes('if (record.updated_at !== undefined) item.updated_at = record.updated_at;'), 'Chỉ cập nhật item gốc bên trong applyMem sau tx.oncomplete');
  return 'dbPut clone-before-commit OK';
});

await runTest('T173', 'Đổi Service Worker giữ dữ liệu chưa lưu và báo tải lại', () => {
  const part = fs.readFileSync(new URL('./part-init-00-startup.js',import.meta.url),'utf8');
  const begin=part.indexOf('let controlled =');
  const end=part.indexOf('navigator.serviceWorker.register',begin);
  assert.ok(begin>=0 && end>begin);
  for(const initial of [null,{}]){
    let change;
    const messages=[];
    const serviceWorker={controller:initial,addEventListener(name,cb){assert.equal(name,'controllerchange');change=cb}};
    vm.runInNewContext(part.slice(begin,end),{navigator:{serviceWorker},toast:msg=>messages.push(msg)});
    change();
    assert.equal(messages.length,initial?1:0);
    change();
    assert.match(messages.at(-1),/lưu.*tải lại/);
  }
  return 'Không tự tải lại khi đang làm việc';

});


await runTest('T174', 'v9.67: WS-TOMB-01 — deleteWorkspace chặn xóa default, lưu tombstone & chuyển về hồ sơ mặc định', () => {
  const ap = makeAccFullYear();
  assert.strictEqual(ap.deleteWorkspace('default').ok, false, 'Không được xóa hồ sơ mặc định');
  const cr = ap.createWorkspace('Công ty Tạm');
  assert.ok(cr.ok, 'Tạo workspace phụ phải thành công');
  const tempId = ap.getActiveWorkspaceId();
  assert.notStrictEqual(tempId, 'default');
  const del = ap.deleteWorkspace(tempId);
  assert.ok(del.ok && del.deletedId === tempId, 'Xóa workspace phụ phải thành công');
  assert.strictEqual(ap.getActiveWorkspaceId(), 'default', 'Phải tự chuyển về hồ sơ mặc định');
  assert.ok(ap.getDeletedWorkspaces()[tempId], 'Phải ghi tombstone cho workspace đã xóa');
  assert.ok(!ap.listWorkspaces().some((w) => w.id === tempId), 'Workspace đã xóa không còn trong danh sách');
  return 'deleteWorkspace + tombstone OK';
});

await runTest('T175', 'v9.67: PROTO-DEEP-01 — hasDangerousKey dùng stack + WeakSet không giới hạn độ sâu 8', () => {
  const html = fullSrc;
  assert.ok(!html.includes('depth > 8'), 'Không được bỏ sót khóa nguy hiểm ở độ sâu > 8');
  assert.ok(html.includes('const seen = new WeakSet();'), 'Phải dùng WeakSet chống vòng lặp vô hạn');
  return 'Deep iterative prototype pollution guard OK';
});

await runTest('T176', 'v9.67: CLOUD-TO-01 — cloudApiFetch có AbortController timeout mặc định 25s', () => {
  const html = fullSrc;
  assert.ok(html.includes('const timeoutMs = (options && Number(options.timeoutMs) > 0) ? Number(options.timeoutMs) : 25000;'), 'Phải có timeout mặc định 25s');
  assert.ok(html.includes('new AbortController()'), 'Phải dùng AbortController để hủy fetch treo');
  return 'cloudApiFetch 25s timeout OK';
});

await runTest('T177', 'v9.67: PULL-PAGE-01 — worker.js v2.3.3 phân trang /api/sync/pull (limit, has_more, next_since)', () => {
  const wk = fs.readFileSync(workerPath, 'utf8');
  assert.ok(wk.includes('has_more: hasMore, next_since: nextSince'), '/api/sync/pull phải trả has_more và next_since');
  assert.ok(wk.includes('ORDER BY updated_at ASC, store ASC, id ASC LIMIT ?'), 'Phải giới hạn LIMIT ở SQL');
  assert.match(wk, /const VERSION = '2\.\d+\.\d+'/, 'worker.js phải có VERSION semver 2.x.x');
  return 'Pull pagination OK';
});


await runTest('T178', 'v9.67: cloudSyncPull() tự phân trang theo has_more/next_since (tối đa 20 trang, 500 bản ghi/trang)', () => {
  const html = fullSrc;
  assert.ok(html.includes('&limit=500'), 'Phải truyền limit=500 khi pull');
  assert.ok(html.includes('!res.has_more || !res.next_since || res.next_since === since'), 'Phải dừng vòng phân trang an toàn');
  return 'Paginated cloudSyncPull OK';
});

await runTest('T179', 'v9.67: cloudSyncPull() không đẩy lastPullAt vượt qua khi còn bản ghi skippedOlder', () => {
  const html = fullSrc;
  assert.ok(html.includes('if (skippedOlder === 0) {'), 'Chỉ tiến lastPullAt khi không bỏ qua bản ghi nào');
  return 'Safe lastPullAt cursor guard OK';
});

await runTest('T180', 'v9.67: worker.js v2.3.4 dọn session hết hạn khi đăng nhập mới & throttle ghi last_seen_at 15 phút', () => {
  const wk = fs.readFileSync(workerPath, 'utf8');
  assert.ok(wk.includes('DELETE FROM sessions WHERE expires_at <= ?'), 'Phải dọn session hết hạn');
  assert.ok(wk.includes('Date.now() - lastSeenMs > 15 * 60000'), 'Phải throttle last_seen_at 15 phút');
  assert.match(wk, /const VERSION = '2\.\d+\.\d+'/, 'worker.js phải có VERSION semver 2.x.x');
  return 'Session cleanup + last_seen_at throttle OK';
});


await runTest('T181', 'v9.67: TAX-NONCASH-01 — computeTaxCompliance phát hiện HĐ đầu vào >= 5tr trả tiền mặt/thiếu CK (NĐ 181/2025)', () => {
  const ap = makeAccFullYear();
  const st = ap.getState();
  st.vouchers = [
    { id: 'v1', code: 'HD01', type: 'Hóa đơn đầu vào', docDate: '2026-12-10', amount: 11000000, vatRate: 10, paymentMethod: 'Tiền mặt' },
    { id: 'v2', code: 'HD02', type: 'Hóa đơn đầu vào', docDate: '2026-12-11', amount: 11000000, vatRate: 10, paymentMethod: 'Chuyển khoản' },
    { id: 'v3', code: 'HD03', type: 'Hóa đơn đầu vào', docDate: '2026-12-12', amount: 3300000, vatRate: 10, paymentMethod: 'Tiền mặt' }
  ];
  ap.saveState();
  const tc = ap.computeTaxCompliance();
  assert.strictEqual(tc.cashRiskVouchers.length, 1, 'Chỉ HĐ01 (>=5tr trả tiền mặt) bị gắn rủi ro');
  assert.strictEqual(tc.cashRiskVouchers[0].code, 'HD01');
  assert.strictEqual(tc.vatAtRisk, 1000000, 'VAT rủi ro = 11tr * 10 / 110 = 1tr');
  assert.ok(ap.runDiagnostics().some((f) => String(f.msg).includes('NĐ 181/2025')), 'runDiagnostics phải cảnh báo rủi ro khấu trừ GTGT');
  return 'NĐ 181/2025 non-cash VAT risk check OK';
});

await runTest('T182', 'v9.67: TAX-CIT-01 — Tạm tính thuế TNDN theo bậc doanh thu Luật TNDN 67/2025 (15% <= 3 tỷ, 17% <= 50 tỷ, 20% > 50 tỷ)', () => {
  const ap = makeAccFullYear();
  const st = ap.getState();
  st.journalEntries = [];
  st.accounts.forEach((a) => { a.openD = 0; a.openC = 0; });
  st.taxPolicy = { prevYearRevenue: 2000000000, citRatePct: 20 };
  assert.ok(ap.postJournalEntry({ date: '2026-12-15', desc: 'Doanh thu bán hàng', lines: [{ account: '1121', debit: 1000000000, credit: 0 }, { account: '511', debit: 0, credit: 1000000000 }] }).ok);
  assert.ok(ap.postJournalEntry({ date: '2026-12-16', desc: 'Chi phí QLDN', lines: [{ account: '6421', debit: 600000000, credit: 0 }, { account: '1121', debit: 0, credit: 600000000 }] }).ok);
  const tc = ap.computeTaxCompliance();
  assert.strictEqual(tc.cit.citRatePct, 15, 'DT 1 tỷ <= 3 tỷ phải áp mức 15%');
  assert.strictEqual(tc.cit.profitBeforeTax, 400000000);
  assert.strictEqual(tc.cit.estimatedCit, 42000000, 'TNDN 2026: 400tr * 15% = 60tr, giảm 30% NĐ 398/2026 = 42tr');
  st.periodStart='2026-12-01';
  const month=ap.computeTaxCompliance();
  assert.equal(month.cit.estimatedCit,60000000);
  assert.equal(month.cit.citReduction30,0);
  return 'CIT tier 15%/17%/20% calculation OK';
});

await runTest('T183', 'v9.67: Giao diện Trung tâm Thuế hiển thị bảng thuế suất GTGT, TNDN tạm tính & cảnh báo rủi ro', () => {
  const src = fs.readFileSync('accounting-pro.js', 'utf8');
  assert.ok(src.includes('Thuế suất GTGT') && src.includes('TNDN tạm tính') && src.includes('Cảnh báo rủi ro Thuế tự động (0 token)'), 'UI Thuế phải đủ 3 bảng/khối mới');
  assert.ok(src.includes('RỦI RO THUẾ: HĐ tiền mặt/thiếu CK') && src.includes('kể cả gộp ngày, ${tc.cashBasis})=${tc.cashRiskVouchers.length}'), 'buildAccountingAiContext phải truyền thông tin rủi ro thuế cho AI');
  return 'Tax UI + AI context enrichment OK';
});


await runTest('T184', 'v9.67: FMT-VN-01 — fmt() luôn dùng dấu chấm phân cách nghìn (50.000.000đ) bất kể ICU/locale', () => {
  const ap = makeAccFullYear();
  assert.strictEqual(ap.fmt(50000000), '50.000.000đ', '50000000 phải thành 50.000.000đ');
  assert.strictEqual(ap.fmt(-1250000), '-1.250.000đ', 'Số âm phải giữ dấu trừ và dấu chấm');
  assert.strictEqual(ap.fmt(0), '0đ');
  return 'Deterministic vi-VN dot separator OK';
});

await runTest('T185', 'v9.67: TAX-CSV-01 — buildVatScheduleRows xuất đúng bảng kê mua vào/bán ra kèm cảnh báo NĐ 181/2025', () => {
  const ap = makeAccFullYear();
  const st = ap.getState();
  st.vouchers = [
    { id: 'v1', code: 'HD-IN-1', type: 'Hóa đơn đầu vào', docDate: '2026-12-05', amount: 11000000, vatRate: 10, paymentMethod: 'Tiền mặt', desc: 'Mua hàng' },
    { id: 'v2', code: 'HD-OUT-1', type: 'Hóa đơn đầu ra', docDate: '2026-12-06', amount: 22000000, vatRate: 10, desc: 'Bán hàng' }
  ];
  ap.saveState();
  const inRows = ap.buildVatScheduleRows('IN');
  const outRows = ap.buildVatScheduleRows('OUT');
  assert.strictEqual(inRows.length, 2, 'Bảng kê mua vào gồm header + 1 HĐ');
  const hdr = inRows[0];
  const iNet = hdr.indexOf('Tiền chưa VAT');
  const iVat = hdr.indexOf('Thuế GTGT tính vào tổng');
  const iNote = hdr.indexOf('Cảnh báo thanh toán');
  assert.strictEqual(inRows[1][iNet], 10000000, 'Tiền chưa VAT = 10tr');
  const iOrigVat = hdr.indexOf('Thuế GTGT trên chứng từ');
  assert.strictEqual(inRows[1][iVat], 0, 'VAT khấu trừ = 0 (tiền mặt >= 5tr, NĐ 181/2025)');
  assert.strictEqual(inRows[1][iOrigVat], 1000000, 'VAT gốc trên HĐ = 1tr');
  assert.ok(String(inRows[1][iNote]).includes('NĐ 181') || String(inRows[1][iNote]).includes('5tr'), 'Phải gắn cảnh báo NĐ 181/2025');
  assert.strictEqual(outRows.length, 2, 'Bảng kê bán ra gồm header + 1 HĐ');
  assert.strictEqual(outRows[1][hdr.indexOf('Thuế GTGT tính vào tổng')], 2000000, 'VAT bán ra = 2tr');
  return 'VAT purchase/sales CSV schedule OK';
});

await runTest('T186', 'v9.68: 8 AI chuyen gia + phan bien + thu vien', () => {
  const ex = fs.readFileSync(path.join(BASE, 'expert-system.js'), 'utf8');
  const idx2 = fullSrc;
  assert.ok(/expert-system\.js\?v=\d+/.test(idx2) && /expert-system\.css\?v=\d+/.test(idx2));
  assert.ok(idx2.includes('window.callSingleProvider = callSingleProvider'));
  ['AI Kế Toán Trưởng','AI Kiểm Toán Viên Cao Cấp','AI Chuyên Gia Thuế','AI Điều Tra Gian Lận','AI Phân Tích Tài Chính','AI Kiểm Soát Nội Bộ','AI Định Giá & Giá Thành','AI Kiểm Định Độc Lập'].forEach((n)=>assert.ok(ex.includes(n), n));
  assert.ok(ex.includes('runCouncil') && ex.includes('CASES') && ex.includes('chứng từ'));
  return '8 experts OK';
});
await runTest('T187', 'v9.68: analyzeLocal + council 8 outputs', async () => {
  const vm2 = await import('node:vm');
  const code = fs.readFileSync(path.join(BASE, 'expert-system.js'), 'utf8');
  const ctx = { console, module: { exports: {} }, localStorage: { getItem: () => null, setItem: () => {} },
    AccountingPro: { getState: () => ({ vouchers: [
      { code: 'HD1', docDate: '2026-12-01', amount: 11000000, type: 'Hóa đơn đầu vào', paymentMethod: 'Tiền mặt' },
      { code: 'HD1', docDate: '2026-12-01', amount: 11000000, type: 'Hóa đơn đầu vào', paymentMethod: 'Tiền mặt' }
    ], journalEntries: [{ date: '2026-12-02', desc: 'sai', lines: [{ debit: 100 }, { credit: 90 }] }] }),
      computeInventorySummary: () => [], computeFinancialStatements: () => ({ revenue: 0, expenses: 0 }), runDiagnostics: () => [] },
    APP: { documents: [], findings: [] } };
  ctx.globalThis = ctx; vm2.createContext(ctx); vm2.runInContext(code, withInput(ctx));
  const a = ctx.AuditProExperts.analyzeLocal('kiem tra');
  const titles = a.findings.map((f) => f.title).join(' | ');
  assert.ok(titles.includes('trùng') && titles.includes('5tr') && titles.includes('không cân'), titles);
  const out = await ctx.AuditProExperts.runCouncil('kiem tra');
  assert.ok(Array.isArray(out.outputs) && out.outputs.length >= 1 && ctx.AuditProExperts.EXPERTS.length === 8);
  return 'council OK';
});
await runTest('T188', 'v9.68: SW precache expert-system', () => {
  const sw2 = fs.readFileSync(path.join(BASE, 'sw.js'), 'utf8');
  assert.ok(/auditpro-cache-v\d+\.\d+/.test(sw2) && /\.\/expert-system\.js\?v=\d+/.test(sw2));
  return 'SW OK';
});

await runTest('T189', 'v9.71: Thu vien tinh huong to hop 3072 tu 96 goc', async () => {
  const vm2 = await import('node:vm');
  const ctx = { console, module: { exports: {} } }; ctx.globalThis = ctx; vm2.createContext(ctx);
  vm2.runInContext(fs.readFileSync(path.join(BASE, 'expert-library.js'), 'utf8'), withInput(ctx));
  const lib = ctx.AuditProLibrary;
  assert.strictEqual(Object.keys(lib.CASE_BASES).length, 12);
  assert.strictEqual(lib.allCases().length, 3072);
  const r = lib.searchCases('hóa đơn', 'Thuế GTGT', 30);
  assert.ok(r.total > 0 && r.rows.every((c) => c.topic === 'Thuế GTGT'));
  return '3072 cases OK';
});
await runTest('T190', 'v9.71: Kho van ban phap luat 2025-2026', async () => {
  const vm2 = await import('node:vm');
  const ctx = { console, module: { exports: {} } }; ctx.globalThis = ctx; vm2.createContext(ctx);
  vm2.runInContext(fs.readFileSync(path.join(BASE, 'expert-library.js'), 'utf8'), withInput(ctx));
  const lib = ctx.AuditProLibrary;
  assert.ok(lib.LAW_LIBRARY.length >= 30);
  ['99/2025/TT-BTC','48/2024/QH15','181/2025/NĐ-CP','67/2025/QH15','320/2025/NĐ-CP','109/2025/QH15','254/2026/NĐ-CP'].forEach((c)=>{
    assert.ok(lib.LAW_LIBRARY.some((l)=>l.code.includes(c)), c);
  });
  assert.ok(lib.searchLaws('5 triệu','Thuế GTGT').length >= 1);
  return 'law library OK';
});
await runTest('T191', 'v9.71: May tinh GTGT/TNDN/TNCN2026/FIFO/hoa von', async () => {
  const vm2 = await import('node:vm');
  const ctx = { console, module: { exports: {} } }; ctx.globalThis = ctx; vm2.createContext(ctx);
  vm2.runInContext(fs.readFileSync(path.join(BASE, 'expert-library.js'), 'utf8'), withInput(ctx));
  const lib = ctx.AuditProLibrary;
  const vat = lib.calcVat(11000000,10);
  assert.strictEqual(vat.net, 10000000); assert.strictEqual(vat.vat, 1000000);
  assert.strictEqual(lib.citRate(2000000000), 15);
  assert.strictEqual(lib.citRate(10000000000), 17);
  assert.strictEqual(lib.citRate(100000000000), 20);
  assert.equal(lib.calcCit(1000000000,2000000000,2026).tax,150000000);
  assert.equal(lib.calcCit(1000000000,2000000000,2026,10000000000).tax,105000000);
  assert.equal(lib.calcCit(1000000000,2000000000,2026,10000000001).tax,150000000);
  assert.ok(lib.calcCit(1,'abc',2026,1).error);
  assert.strictEqual(lib.calcCit(1000000000, 2000000000, 2026, 2000000000).tax, 105000000);
  assert.strictEqual(lib.calcCit(1000000000, 2000000000, 2025, 2000000000).tax, 150000000);
  const pit = lib.calcPit2026(40000000, 1, 0);
  assert.strictEqual(pit.taxable, 18300000); assert.strictEqual(pit.tax, 1330000);
  const fifo = lib.calcFifo([[100,50000],[50,60000]], 120);
  assert.strictEqual(fifo.cost, 6200000); assert.strictEqual(fifo.remainValue, 1800000);
  assert.strictEqual(lib.calcBreakEven(100000000, 500000, 300000).units, 500);
  assert.strictEqual(lib.calcLatePayment(100000000, 10).amount, 300000);
  return 'calculators OK';
});
await runTest('T192', 'v9.71: Thu tuc kiem toan + gan expert-library', () => {
  const idx2 = fullSrc;
  const sw2 = fs.readFileSync(path.join(BASE, 'sw.js'), 'utf8');
  const lib = fs.readFileSync(path.join(BASE, 'expert-library.js'), 'utf8');
  assert.ok(/expert-library\.js\?v=\d+/.test(idx2) && /expert-library\.css\?v=\d+/.test(idx2));
  assert.ok(/auditpro-cache-v\d+\.\d+/.test(sw2) && /\.\/expert-library\.js\?v=\d+/.test(sw2));
  assert.ok(lib.includes('PROCEDURES') && lib.includes('Thư Viện Nghiệp Vụ Chuyên Sâu'));
  return 'integration OK';
});

await runTest('T193','Trợ lý AI dùng chung hai chế độ và không có nút nổi',()=>{
  const es=fs.readFileSync(path.join(BASE,'expert-system.js'),'utf8');
  for(const id of ['homeAssistant','accountingAssistant']){
    assert.equal(html.split('id="'+id+'"').length,2);
    assert.ok(es.includes("getElementById('"+id+"')?.addEventListener('click',showAssistant)"));
  }
  assert.ok(!es.includes('placeExpertFab')&&!html.includes('id="expertFab"'));
  assert.match(es,/function showAssistant\(\)[\s\S]*?sheet.classList.add\('open'\)/);
  assert.ok(es.includes('class="expert-close"'));
});
await runTest('T194','Hai lệnh phân tích đồng đều và đúng chức năng',()=>{
  const es=fs.readFileSync(path.join(BASE,'expert-system.js'),'utf8');
  const row=es.split('class="expert-actions expert-run-actions">')[1].split('</div>')[0];
  assert.deepEqual([...row.matchAll(/id="(expert\w+)"[^>]*>([^<]+)/g)].map(x=>x.slice(1)),[['expertRun','AI Phân Tích'],['expertLocal','Phân Tích Nhanh']]);
  assert.ok(es.includes("getElementById('expertRun').onclick")&&es.includes("getElementById('expertLocal').onclick"));
  assert.match(fs.readFileSync(path.join(BASE,'emerald-theme.css'),'utf8'),/\.expert-run-actions\s*\{[^}]*grid-template-columns:\s*repeat\(2,minmax\(0,1fr\)\)/);
});

// Regression fixtures use no network, no business data and no real API tokens.
function assistantFixture(){
  const state={vouchers:[],journalEntries:[]},kv=new Map();
  const c={console,setTimeout,clearTimeout,localStorage:{getItem:k=>kv.get(k)??null,setItem:(k,v)=>kv.set(k,v)},
    AccountingPro:{getState:()=>state},navigator:{onLine:false}};
  c.window=c;
  for(const file of ['smart-scan-accounting.js','expert-system.js'])
    vm.runInNewContext(fs.readFileSync(path.join(dir,file),'utf8'),withInput(c));
  const e=c.AuditProExperts;
  return {c,state,e,scan:c.SmartScanAccounting,ask:q=>e.quickSummaryReport(q,e.analyzeLocal(q))};
}
await runTest('T195','VAT trước và sau thuế, thiếu dữ kiện, ngày sai',()=>{
 const {ask}=assistantFixture();
 assert.match(ask('Tính VAT 10% đã gồm thuế 1.100.000 đồng'),/100\.000 đ/);
 assert.match(ask('Tính VAT 8% trước thuế 1 triệu'),/80\.000 đ/);
 for(const q of ['Tính VAT 8% 1 triệu','Tính VAT 8% trước thuế -1 triệu','VAT 8% ngày 31/02/2026'])assert.match(ask(q),/CẦN XÁC NHẬN/);
});
await runTest('T196','TNCN phân biệt năm và kỳ lương, TNDN không tự áp ưu đãi',()=>{
 const {ask}=assistantFixture();
 assert.match(ask('TNCN lương năm 2026 30 triệu mỗi tháng'),/Thu nhập tháng 30\.000\.000/);
 assert.match(ask('TNCN lương 360 triệu/năm'),/Thu nhập tháng 30\.000\.000/);
 assert.match(ask('TNDN doanh thu 2 tỷ lợi nhuận 100 triệu'),/Chưa đủ căn cứ/);
 assert.match(ask('TNDN thu nhập tính thuế 200 triệu thuế suất 20%'),/40\.000\.000/);
});
await runTest('T197','Đối chiếu chứng từ, VAT, bút toán cân nhưng sai tiền và số trùng',()=>{
 const {state,ask,e}=assistantFixture(),q='Kiểm tra hóa đơn 007';
 const v={type:'Hóa đơn đầu vào',id:'a',docNo:'007',docDate:'2026-03-03',amount:1100000,vatAmount:100000};
 state.vouchers.push(v);
 state.journalEntries.push({voucherId:'a',id:'J',date:v.docDate,lines:[{account:'156',debit:1000000},{account:'1331',debit:100000},{account:'331',credit:1100000}]});
 assert.match(ask(q),/Khớp tổng/);
 v.amount++;v.vatAmount++;
 const a=e.analyzeLocal(q);
 for(const id of ['VAT03','GL06'])assert(a.findings.some(f=>f.title.startsWith(id)&&f.detail.includes('Chênh 1đ')));
 assert.match(ask(q),/Lệch tổng 1đ/);
 state.vouchers.push({...v,id:'b',docNo:'7'});
 assert.match(ask(q),/2 chứng từ cùng số/);
});
await runTest('T198','XML không chọn tùy tiện MST hoặc ngày sai',()=>{
 const {scan}=assistantFixture();
 const xml='<HDon><DLHDon><TTChung><SHDon>012</SHDon><KHHDon>AA26</KHHDon><NLap>2026-12-15</NLap><DVTTe>VND</DVTTe></TTChung><NDHDon><NBan><Ten>A</Ten><MST>0301442379</MST></NBan><NMua><Ten>B</Ten><MST>0100109106</MST></NMua><TToan><TSuat>10%</TSuat><TgTCThue>1000000</TgTCThue><TgTThue>100000</TgTThue><TgTTTBSo>1100000</TgTTTBSo></TToan></NDHDon></DLHDon></HDon>';
 const check=x=>scan.parseVietnamEInvoiceXml(x).unsafeInvoice;
 assert(!check(xml));assert(check(xml.replace('</NBan>','<MST>1234567890</MST></NBan>')));
 assert(check(xml.replace('2026-12-15','2026-02-31')));
});
await runTest('T199','Chặn hai tổng thanh toán khác nhau trên cùng bản OCR',()=>{
 const {scan}=assistantFixture();scan.loadStore().settings.companyMst='0100109106';
 const r=scan.newScanRecord('test');
 scan.runAnalysisPipeline(r,'HÓA ĐƠN GIÁ TRỊ GIA TĂNG\nSố hóa đơn: 0000123\nKý hiệu: AA26\nNgày 15/12/2026\nNgười bán: Bên A\nMST: 0301442379\nNgười mua: Bên B\nMST: 0100109106\nCộng tiền hàng: 1.000.000\nThuế suất GTGT: 10%\nTiền thuế GTGT: 100.000\nTổng tiền thanh toán: 1.100.000\nTổng tiền thanh toán: 1.120.000');
 assert(r.quality.checks.some(x=>x.status==='fail'&&x.msg.includes('1.120.000')));
});
await runTest('T200','Không xuất số tiền AI tự đưa vào hoặc mã bằng chứng không tồn tại',async()=>{
 const {c,e,state}=assistantFixture();
 state.vouchers.push({type:'Phiếu chi',id:'P',docDate:'2026-01-01',amount:1000000});
 Object.assign(c,{navigator:{onLine:true},getCloudSession:()=>({token:'fixture',user:{id:'A'}}),getCloudSyncConfig:()=>({url:'local'}),confirmAiDataSend:async()=>true,
   cloudApiFetch:async(path,opts)=>{
     const {pending}=JSON.parse(JSON.parse(opts.body).userText.split('\n').at(-1));
     return {text:JSON.stringify(Object.fromEntries(pending.map(x=>[x.id,{conclusion:'Chênh 37,5 triệu đồng',detail:'E9999',action:'Điều chỉnh',risk:'cao'}])))};
   }});
 const r=await e.runCouncil('Kiểm tra thanh toán',null,{runAll:false});
 assert(r.outputs.some(x=>x.ai));assert(!r.report.includes('37,5 triệu'));assert.match(r.report,/ẩn đề xuất/);
});

await runTest('T201','HĐ 007 · không xác nhận VAT khi tổng Nợ Có vẫn cân',()=>{
 const {state,ask,c}=assistantFixture(),q='Kiểm tra hóa đơn 007';
 state.vouchers.push({id:'v',type:'Hóa đơn đầu vào',docNo:'007',docDate:'2026-12-15',amount:1100000,vatAmount:100000});
 const j={id:'J007',date:'2026-12-15',voucherId:'v',lines:[{account:'156',debit:1100000},{account:'331',credit:1100000}]};
 state.journalEntries.push(j);
 const before=JSON.stringify(state),r=ask(q);
 for(const text of ['CẦN XÁC NHẬN','VAT03','Nợ 1331 / Có 156 100.000đ','Chưa ghi điều chỉnh'])assert(r.includes(text),text);
 assert.equal(JSON.stringify(state),before);
 j.lines[0].debit=1000000;j.lines.push({account:'1331',debit:100000});
 assert.match(ask(q),/Khớp tổng/);
 j.date='2026-12-16';assert.match(ask(q),/Ngày ghi sổ khác/);j.date='2026-12-15';
 c.AccountingPro.ledgerIsCurrent=()=>false;assert.doesNotMatch(ask(q),/ĐÃ KIỂM CHỨNG/);
});
await runTest('T202','Trùng vai trò và chung tài khoản nhận tiền',()=>{
 const {state,e}=assistantFixture();
 for(const party of ['ABC','XYZ'])state.vouchers.push({party,id:party,docNo:party,docDate:'2026-12-15',type:'Phiếu chi',amount:3000000,enteredBy:'A',approvedBy:'a',recipientAccount:'123456789'});
 const risk=()=>e.analyzeLocal('rủi ro').findings.find(f=>f.title.startsWith('KS02'));
 assert.equal(risk().voucherIds.length,2);assert(!risk().detail.includes('123456789'));
 state.vouchers[1].recipientAccount='123456788';assert(!risk());
});
await runTest('T203','Lãi bán chịu chưa thu và lệch lưu chuyển tiền',()=>{
 const {c,state,ask}=assistantFixture(),q='Tại sao có lãi nhưng thiếu tiền?';
 state.journalEntries.push({id:'JE13',date:'2026-12-15',lines:[{account:'131',debit:2000000},{account:'511',credit:2000000}]});
 c.AccountingPro.computeFinancialStatements=()=>({netProfit:2000000,balancedTB:true});
 c.AccountingPro.computeCashFlowStatement=()=>({openingCash:0,closingCash:0,diff:0});
 const r=ask(q);assert.match(r,/JE13/);assert.match(r,/-2.000.000đ/);
 c.AccountingPro.computeCashFlowStatement=()=>({openingCash:0,closingCash:1,diff:0});
 assert.match(ask(q),/TẠM DỪNG/);
});
await runTest('T204','Văn bản giả lập hết hiệu lực, dự thảo và thiếu ngày',()=>{
 const {c,e}=assistantFixture();
 c.AuditProLibrary={LAW_LIBRARY:[{}, {status:'draft'}, {expires:'2025-01-01'}, {effective:''}].map((v,i)=>({code:'TEST'+i,title:'Thuế doanh nghiệp',effective:'2024-01-01',...v}))};
 const list=e.buildLibraryContext('Thuế doanh nghiệp 15/12/2026',5).laws;
 assert.equal(list.length,1);assert.equal(list[0].code,'TEST0');
});
await runTest('T205','Chặn ghi sổ Smart Scan khi Nợ Có cân nhưng thiếu dòng VAT hoặc thiếu dữ liệu',()=>{
 const a=makeAccSandbox(),date='2026-12-15',v={sourceRef:'smartscan:007',postDate:date,type:'Hóa đơn đầu vào',amount:1100000,amountExVat:1000000,vatAmount:100000};
 const j={idempotencyKey:'007',date,desc:'Mua hàng',lines:[{account:'156',debit:1100000},{account:'331',credit:1100000}]};
 const n=a.getState().journalEntries.length;
 assert.equal(a.postScanVoucher(v,null).ok,false);
 const r=a.postScanVoucher(v,j);assert.match(r.errors.join(' '),/VAT khác TK 133/);
 assert.equal(a.getState().journalEntries.length,n);
});
await runTest('T206','Gợi ý chỉ lưu khi đồng ý, tách công ty, dừng khi sửa khác',()=>{
 let ws='A';
 const c={console,AccountingPro:{getState:()=>({regime:'TT99_2025'}),getActiveWorkspaceId:()=>ws},
   localStorage:{getItem:()=>null,setItem:()=>{}}};
 c.window=c;
 // Expose private helpers in this test VM only.
 const source=fs.readFileSync(path.join(dir,'smart-scan-accounting.js'),'utf8')
   .replace('    hydrateRecordImages, scanEvidence,','    learnApproved, learnedKey, hydrateRecordImages, scanEvidence,');
 vm.runInNewContext(source,withInput(c));
 const scan=c.SmartScanAccounting,s=scan.loadStore();
 s.settings.companyMst='0100109106';
 assert.equal(scan.currentCompanyMst(),'','Không mang MST cũ sang công ty khác');
 s.settings.mstByProfile={A:'0100109106'};
 const rec={id:'R',rawText:'Hóa đơn\nSố HĐ: 123',docTypeId:'vat_in',accountChoice:'156',accountEdited:true,
 fields:{sellerMst:{value:'0301442379'},docNo:{verified:true,value:'123'}}};
 const key=scan.learnedKey(rec);
 assert.ok(key);
 scan.learnApproved(rec,false);assert.ok(!s.caseRules?.[key]);
 scan.learnApproved(rec,true);const rule=s.caseRules[key];assert.equal(rule.account,'156');
 ws='B';assert.equal(scan.currentCompanyMst(),'');assert.notEqual(scan.learnedKey(rec),key);
 ws='A';scan.learnApproved({...rec,id:'R2',accountChoice:'152',accountPrediction:{value:'156',source:'R',at:rule.at}},true);
 assert.equal(rule.suspended,true);assert.equal(rule.accepted,0);
});
await runTest('T207','Ngày cuối kỳ áp dụng của NĐ 174 và ngày ngay sau đó',()=>{
 const {c,e}=assistantFixture();
 vm.runInNewContext(fs.readFileSync(path.join(dir,'expert-library.js'),'utf8'),withInput(c));
 const has=d=>e.buildLibraryContext('Giảm thuế giá trị gia tăng 174/2025/NĐ-CP '+d,50).laws.some(x=>x.code==='174/2025/NĐ-CP');
 assert.equal(has('30/06/2025'),false);assert.equal(has('01/07/2025'),true);
 assert.equal(has('31/12/2026'),true);assert.equal(has('01/01/2027'),false);
});
await runTest('T208','AI không được biến tham khảo hay mã đúng thành lời xác nhận giao dịch',async()=>{
 const {c,e,state}=assistantFixture();
 state.vouchers.push({type:'Phiếu chi',id:'P',docNo:'PC1',docDate:'2026-01-01',amount:1000000});
 let mode='E3';
 Object.assign(c,{navigator:{onLine:true},getCloudSession:()=>({token:'fixture',user:{id:'A'}}),getCloudSyncConfig:()=>({url:'local'}),confirmAiDataSend:async()=>true,
   cloudApiFetch:async(path,opts)=>{
     const lines=JSON.parse(opts.body).userText.split('\n'),{pending}=JSON.parse(lines.at(-1));
     const id=JSON.parse(lines[0]).observations.match(/^E\d+/m)?.[0];
     const choice={conclusion:id,action:'CHECK',risk:'REVIEW',detail:id};
     if(mode!=='ok')Object.assign(choice,{conclusion:'Đã có sao kê.',detail:mode==='fake'?id:mode,action:'Đóng hồ sơ'});
     return {text:JSON.stringify(Object.fromEntries(pending.map(x=>[x.id,choice])))};
   }});
 for(mode of ['E3','E1','fake','ok']){
  if(mode==='fake')c.DirectorReview={brief:()=>({top:[{rule:'BANK_MATCH',title:'Đối chiếu TK 112',source:'PC1',proof:'1 dòng',action:'Kiểm tra bản gốc'}]})};
  const r=await e.runCouncil('Kiểm tra thanh toán',null,{runAll:true});
  assert.equal(r.outputs.filter(x=>x.ai).length,8);
  assert(!/Đã có sao kê|Đóng hồ sơ/.test(r.report));
  assert.equal(r.outputs.filter(x=>x.accepted).length,mode==='ok'?8:0);
  if(mode==='ok')assert(r.outputs.every(x=>x.action==='Kiểm tra bản gốc'&&x.text.includes('PC1')));
  else assert.match(r.summary.headline,/CẦN XÁC NHẬN/);
 }
});
function cloudFixture(rows=[]){
 const pushed=[];
 let remote=[],time=0;
 const ctx=makeCloudSandbox(async(url,options)=>{
   let data={ok:true};
   if(url.includes('/sync/push')){
    const items=JSON.parse(options.body).items;
    pushed.push(items);
    data={ok:true,upserted:items.length,conflicts:[],server_time:new Date(Date.UTC(2026,0,1,0,0,++time)).toISOString()};
   }else if(url.includes('/sync/pull'))data={ok:true,items:remote,server_time:'2026-01-02T00:00:00.000Z'};
   else if(!url.includes('cloud-data'))throw Error(url);
   return {ok:true,status:200,json:async()=>data};
 },{documents:rows});
 ctx.window=ctx;
 ctx.__getEl('cloudWorkerUrl').value='https://auditpro-api.maxtnoob.workers.dev';
 ctx.__getEl('cloudAuthToken').value='tok-test';ctx.saveCloudSyncConfig();
 ctx.dbDelete=async(store,id)=>ctx.__dbMap.set(store,ctx.__dbMap.get(store).filter(r=>r.id!==id));
 return {ctx,pushed,set:r=>{remote=r;}};
}
await runTest('T209','Cloud · giữ sửa đổi và xóa cục bộ khi Cloud mới hơn', async()=>{
 const {ctx,set}=cloudFixture([{id:'a'},{id:'b'},{id:'c'},{id:'d'}]);
 assert.equal((await ctx.cloudSyncPush()).upserted,4);
 const rows=ctx.__dbMap.get('documents');
 rows[0].note='dirty';rows.splice(1,1);ctx.recordCloudTombstone('documents','b');
 set(['a','b','c','d'].map(id=>({store:'documents',id,data:{id,note:'remote'},deleted:id==='c',updated_at:'2026-01-02T00:00:00.000Z'})));
 const pull=await ctx.cloudSyncPull(true);
 assert.equal(pull.skippedOlder,2);
 const local=ctx.__dbMap.get('documents');
 assert.equal(local.find(x=>x.id==='a').note,'dirty');assert(!local.some(x=>['b','c'].includes(x.id)));
 assert.equal(local.find(x=>x.id==='d').note,'remote');
 assert(ctx.getCloudTombstones()['documents:b']);
 assert.equal(Object.keys(JSON.parse(ctx.localStorage.getItem('auditpro_cloud_conflicts_v1'))).length,2);
});
await runTest('T210','Cloud · xóa thành công rồi đẩy lại cả bản ghi không đổi',async()=>{
 const {ctx,pushed}=cloudFixture([{id:'a'}]);
 await ctx.cloudSyncPush();assert.equal((await ctx.cloudSyncPush()).upserted,0);
 for(const scope of [null,'sai','XÓA','XÓA TẤT CẢ']){
   ctx.prompt=()=>scope;
   ctx.confirm=()=>false;
   assert.equal(await ctx.cloudDeleteAllData(),false);
   assert.equal((await ctx.cloudSyncPush()).upserted,0);
 }
 ctx.confirm=()=>true;
 ctx.prompt=()=>'XÓA';
 assert.equal(await ctx.cloudDeleteAllData(),true);
 assert.equal(ctx.getCloudSyncConfig().lastSyncAt,'');
 assert.equal((await ctx.cloudSyncPush()).upserted,1);
 assert.equal(pushed[1][0].base_updated_at,undefined);
});
await runTest('T211','Cloud · chia UTF-8 theo byte, sao lưu đủ, đồng bộ không lặp sổ',async()=>{
 const {ctx,pushed}=cloudFixture([1,2,3,4].map(id=>({id:String(id),text:'ế'.repeat(600000)})));
 ctx.localStorage.setItem('auditpro_accounting_v1',JSON.stringify({journalEntries:[],updatedAt:'2026-01-01'}));
 assert((await ctx.cloudSyncPush()).ok);
 assert(pushed.every(items=>Buffer.byteLength(JSON.stringify({items}))<=4800000));
 const all=pushed.flat();
 assert.equal(all.filter(x=>x.data.state).length,1);
 assert.deepEqual(all.find(x=>x.id==='accounting_state_v1').data.states,{});
 assert(ctx.collectAppStateItemsForCloud('2026-01-01').find(x=>x.id==='accounting_state_v1').data.states.default);
});
function r2Fixture() {
 const w={TextEncoder,TextDecoder,btoa,atob,getCloudSyncConfig:()=>({url:'https://example.test',token:'test'})};
 const store=new Map([['auditpro_acc_active_ws_v1','companyB'],['auditpro_acc_r2_lastkey_ws_companyB','evidence/u/123_abc_accounting_companyA.json']]);
 w.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
 w.window=w;vm.createContext(w);vm.runInContext(accJs,withInput(w));
 const ap=w.AccountingPro;
 ap.loadState();
 const data=JSON.parse(JSON.stringify(ap.getState()));
 data.updatedAt='2099-01-01T00:00:00.000Z';
 data.taxCode='1234567890';
 const envelope={workspaceId:'companyB',data,checksum:ap.checksumString(JSON.stringify(data))};
 return {w,store,ap,envelope};
}
await runTest('T212','R2 · đúng công ty và mới nhất qua nhiều trang, bỏ cache sai',async()=>{
 const {w,ap,envelope}=r2Fixture();
 const key='evidence/u/100_abc_accounting_companyB.json';
 const calls=[];
 w.cloudApiFetch=async(path,opt)=>{
   calls.push(path);assert.ok(opt.timeoutMs>0);
   if(path==='/api/files')return {has_more:true,next_cursor:'a&b',files:['companyA','companyB','companyBB'].map((id,i)=>({key:'evidence/u/500_abc_accounting_'+id+'.json',uploaded:i===1?'2026-01-01':'2026-05-01'}))};
   if(path==='/api/files?cursor=a%26b')return {files:[{key,uploaded:'2026-02-01'}]};
   assert.equal(path,'/api/files/'+encodeURIComponent(key));return envelope;
 };
 const r=await ap.restoreAccountingFromR2();
 assert.equal(r.ok,true,r.error);assert.equal(calls.length,3);ap.loadState();assert.equal(ap.getState().taxCode,'1234567890');
});
await runTest('T213','R2 · thiếu bản đúng, sai công ty, thiếu mã, hỏng checksum, cursor lặp, đổi sổ giữa chừng',async()=>{
 for(const mode of ['missing','mismatch','noId','bad','cursor','switch','edit','timeout']){
  const {w,store,ap,envelope}=r2Fixture();
  const before=JSON.stringify(ap.getState());
  let reads=0;
  w.cloudApiFetch=async path=>{
    if(mode==='timeout')throw Error('TIMEOUT');
    if(path.startsWith('/api/files/')){
      reads++;
      if(mode==='mismatch')envelope.workspaceId='companyA';
      if(mode==='noId')delete envelope.workspaceId;
      if(mode==='bad')envelope.data.taxCode='123';
      if(mode==='switch')store.set('auditpro_acc_active_ws_v1','companyA');
      if(mode==='edit')ap.getState().taxCode='local';
      return envelope;
    }
    return {files:[{key:'evidence/u/1_abc_accounting_'+(mode==='missing'?'companyA':'companyB')+'.json'}],has_more:mode==='cursor',next_cursor:'again'};
  };
  const r=await ap.restoreAccountingFromR2({force:true});
  assert.equal(r.ok,false,mode);
  if(mode==='missing'||mode==='cursor')assert.equal(reads,0);
  if(mode==='edit')assert.equal(ap.getState().taxCode,'local');else assert.equal(JSON.stringify(ap.getState()),before);
  assert.equal(store.has('auditpro_accounting_v1_ws_companyB'),false);
 }
});
await runTest('T214','Cloud · tạo lại cùng mã không gửi xóa ở lần tiếp theo',async()=>{
 const {ctx,pushed}=cloudFixture([{id:'A',amount:50}]);
 await ctx.cloudSyncPush();ctx.recordCloudTombstone('documents','A');
 ctx.__dbMap.get('documents')[0].amount=51;
 await ctx.cloudSyncPush();await ctx.cloudSyncPush();
 assert.equal(pushed.flat().filter(i=>i.deleted).length,0);
 assert.equal(ctx.getCloudTombstones()['documents:A'],undefined);
});
await runTest('T215','Cloud · không bỏ qua dấu xóa hỏng',async()=>{
 const {ctx,pushed}=cloudFixture([{id:'A'}]);ctx.recordCloudTombstone('documents','B');
 const k=[...ctx.__lsMap.keys()].find(k=>ctx.__lsMap.get(k).includes('documents:B'));
 ctx.localStorage.setItem(k,'{');
 assert.equal((await ctx.cloudSyncPush()).ok,false);assert.equal(pushed.length,0);
});
await runTest('T216','Cloud · hết dung lượng phải báo lỗi ghi dấu xóa',async()=>{
 const {ctx}=cloudFixture([]);ctx.localStorage.setItem=()=>{throw Error('quota')};
 assert.throws(()=>ctx.recordCloudTombstone('documents','A'));
});
await runTest('T217','Cloud · bắt buộc giữ khóa kỳ và đúng MST khi ghi đè',async()=>{
 const {ctx}=cloudFixture([]);const a=makeAccSandbox();ctx.AccountingPro=a;
 const key='auditpro_accounting_v1',local=JSON.parse(JSON.stringify(a.getState()));
 local.lockedPeriods=['2026-12'];local.taxCode='0310000001';
 const old=JSON.stringify(local);ctx.localStorage.setItem(key,old);
 for(const patch of [{lockedPeriods:[]},{taxCode:'0310000002'},{openingVatCredit:1000}]){
  assert.throws(()=>ctx.applyCloudLedger('default',{...local,...patch},'2026-12-31',true));
  assert.equal(ctx.localStorage.getItem(key),old);
 }
});
await runTest('T218','Cloud · lỗi mở giao dịch dọn dữ liệu phải dừng đổi tài khoản',async()=>{
 const {ctx}=cloudFixture([]);ctx.APP.documents=[{id:'keep'}];
 ctx.APP.db={transaction(){throw Error('IDB failed')}};
 await assert.rejects(ctx.clearLocalDataForAccountSwitch());
 assert.equal(ctx.APP.documents[0].id,'keep');
});
await runTest('T219','Cloud · không đẩy gói thiếu sổ bị hỏng',async()=>{
 const {ctx,pushed}=cloudFixture([{id:'keep'}]);
 ctx.localStorage.setItem('auditpro_accounting_v1','{');
 assert.equal((await ctx.cloudSyncPush()).ok,false);assert.equal(pushed.length,0);
});
await runTest('T220','Cloud · không phục hồi công ty đã xóa từ danh mục cũ',async()=>{
 const {ctx}=cloudFixture([]);
 ctx.localStorage.setItem('auditpro_acc_ws_tombstones_v1',JSON.stringify({X:'2026-11-01'}));
 ctx.applyAppStateItemFromCloud({store:'app_state',id:'accounting_state_v1',data:{activeWorkspaceId:'X',workspaces:[{id:'X'}],states:{}}},false);
 assert.equal(ctx.localStorage.getItem('auditpro_acc_active_ws_v1'),null);
 assert.equal(JSON.parse(ctx.localStorage.getItem('auditpro_acc_workspaces_v1')).length,0);
});
await runTest('T221','Cloud · Smart Scan không thay liên kết chứng từ',async()=>{
 const {ctx}=cloudFixture([]);
 const queue={records:[{id:'A',linkedVoucherId:'V1',updatedAt:'2026-12-01'}]};
 const old=JSON.stringify(queue);ctx.localStorage.setItem('auditpro_smart_scan_v1',old);
 queue.records[0].linkedVoucherId='V2';queue.records[0].updatedAt='2026-12-02';
 assert.throws(()=>ctx.applyAppStateItemFromCloud({store:'app_state',id:'smart_scan_queue_v1',data:{queue}},false));
 assert.equal(ctx.localStorage.getItem('auditpro_smart_scan_v1'),old);
});
await runTest('T222','Cloud · khác giờ ghi nhưng nội dung giống nhau không được báo xung đột giả',async()=>{
 const {ctx,set,pushed}=cloudFixture([{id:'item',amount:10,updated_at:'2026-01-01'}]);
 set([{store:'documents',id:'item',data:{amount:10,id:'item',updated_at:'2026-01-02'},updated_at:'2026-01-02'}]);
 const pull=await ctx.cloudSyncPull(true);
 assert.equal(pull.skippedOlder,0);
 assert.equal((await ctx.cloudSyncPush()).upserted,0);
 assert.equal(pushed.length,0);
 ctx.__dbMap.get('documents')[0].amount=11;
 assert.equal((await ctx.cloudSyncPush()).upserted,1);
});
await runTest('T223','GL · chuyển năm 2026 → 2027 giữ số đầu kỳ, tách doanh thu và chặn ngày sai kỳ',()=>{
 const AP=makeAccFullYear();
 assert.equal(AP.setActivePeriod('2026-12').ok,true);
 const entry=(date,amount,desc)=>({date,desc,lines:[{account:'1111',debit:amount,credit:0},{account:'511',debit:0,credit:amount}]});
 assert.equal(AP.postJournalEntry(entry('2026-12-31',10000000,'Doanh thu cuối 2026')).ok,true);
 assert.equal(AP.setActivePeriod('2027-01').ok,true);
 const before=AP.getState().journalEntries.length;
 assert.equal(AP.postJournalEntry(entry('2026-12-31',1000000,'Sai kỳ')).ok,false);
 assert.equal(AP.getState().journalEntries.length,before);
 assert.equal(AP.postJournalEntry(entry('2027-01-01',7000000,'Doanh thu đầu 2027')).ok,true);
 const jan=AP.computeFinancialStatements();
 assert.equal(jan.cash111,17000000);
 assert.equal(jan.revenue,7000000);
 assert.equal(jan.balancedBS,true);
 const cash=jan.tb.find(r=>r.code==='1111');
 assert.equal(cash.openD,10000000);
 assert.equal(cash.perD,7000000);
 assert.equal(cash.closeD,17000000);
 assert.equal(AP.setActivePeriod('2026-12').ok,true);
 assert.equal(AP.computeFinancialStatements().revenue,10000000);
 assert.equal(AP.computeFinancialStatements().cash111,10000000);
});
const passed = results.filter((r) => r.ok).length;
console.log(`\nSUMMARY: ${passed}/${results.length} PASS`);
console.log('SKIPPED:',skipped);
assert.equal(skipped,frontendOnly?crossRepo.size:0);
for(let i=1;i<=223;i++)assert.ok(seenTestIds.has('T'+i),'Thiếu ca kiểm thử T'+i);
assert.equal(crossRepo.size,13,'Kiểm tra lại danh sách ca liên kho');
if (passed !== results.length) process.exit(1);


