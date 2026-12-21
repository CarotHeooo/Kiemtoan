import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import assert from 'node:assert/strict';

const dir = path.dirname(new URL(import.meta.url).pathname);
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(dir, 'sw.js'), 'utf8');

const results = [];
async function runTest(id, name, fn) {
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
const mainScript = scriptMatches.map((m) => m[1]).reduce((a, b) => (b.length > a.length ? b : a), '');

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

const isSignedDocSrc = extractFunction(mainScript, 'isSignedDoc');
const normVendorSrc = extractFunction(mainScript, '_normVendorName');
const crossCheckSrc = extractFunction(mainScript, 'computeCrossCheckAuditFacts');
const anomalySrc = extractFunction(mainScript, 'runAnomalyScan');
const deleteAuditSrc = extractFunction(mainScript, 'deleteCurrentAudit');
const migrateSrc = extractFunction(mainScript, 'migrateDataDefaults');
const saveHoursSrc = extractFunction(mainScript, 'saveAuditHours');
const runAiCrossCheckSrc = extractFunction(mainScript, 'runAiCrossCheck');

const fakeEl = { innerHTML: '' };
const sharedCtx = {
  Map, Set, Array, Object, String, Number, Math, JSON, RegExp, Date, console,
  APP: { documents: [], lastAnomalies: [], prefs: { splitThreshold: 20000000 } },
  document: { getElementById: () => fakeEl },
  fmtMoney: (n) => `${n}đ`,
  fmtDate: (d) => d,
  esc: (s) => String(s || ''),
};
vm.createContext(sharedCtx);
vm.runInContext(`${isSignedDocSrc}\n${normVendorSrc}\n${crossCheckSrc}\n${anomalySrc}`, sharedCtx);

await runTest('T1', 'Cú pháp JS trong index.html hợp lệ', () => {
  new vm.Script(mainScript, { filename: 'index.html' });
  return `main script ${mainScript.length} chars, 0 lỗi cú pháp`;
});

await runTest('T2', 'Không còn bất kỳ chỗ nào gán giả budget_hours = 40', () => {
  const bad = html
    .split('\n')
    .map((line, i) => ({ line: i + 1, text: line.trim() }))
    .filter((x) => /budget_hours/.test(x.text) && /\b40\b/.test(x.text));
  assert.equal(bad.length, 0, `Còn dòng gán 40: ${JSON.stringify(bad)}`);
  return '0 dòng chứa budget_hours và 40';
});

await runTest('T3', 'migrateDataDefaults() & saveAuditHours() để null khi chưa nhập', async () => {
  const audit = { id: 'A1', code: 'KT-01', locked: false, actual_hours: 0 };
  const ctx = {
    APP: { audits: [audit], findings: [], documents: [], reviews: [], samples: [], rcm: [], employees: [], cases: [], library: [], procedures: [], prefs: {} },
    Array, Object, String, Number, Math, Date,
    document: { getElementById: (id) => ({ value: id === 'detBudgetHrs' ? '' : '5' }) },
    dbPut: async () => {},
    addLog: async () => {},
    openAuditDetail: () => {},
    toast: () => {},
  };
  vm.createContext(ctx);
  vm.runInContext(`${migrateSrc}\n${saveHoursSrc}`, ctx);
  ctx.migrateDataDefaults();
  assert.equal(audit.budget_hours, null);
  await ctx.saveAuditHours('A1');
  assert.equal(audit.budget_hours, null);
  assert.equal(audit.actual_hours, 5);
  return 'migrate=null, lưu rỗng=null, actual_hours=5';
});

await runTest('T4', 'isSignedDoc() & runAiCrossCheck() không đọc ngược chữ ký', () => {
  assert.equal(sharedCtx.isSignedDoc({ has_signature: 'Không' }), false);
  assert.equal(sharedCtx.isSignedDoc({ has_signature: 'Không rõ' }), false);
  assert.equal(sharedCtx.isSignedDoc({ has_signature: 'Có' }), true);
  assert.match(runAiCrossCheckSrc, /Có_chữ_ký:\s*isSignedDoc\(d\)/);
  return 'PASS cả runtime & source';
});

await runTest('T5', 'computeCrossCheckAuditFacts() chuẩn hóa cả trùng số CT lẫn trùng NCC+ngày+tiền', () => {
  const facts = sharedCtx.computeCrossCheckAuditFacts([
    { doc_number: 'HD-1', vendor: 'Công ty TNHH Alpha', tax_code: '0101111111', doc_date: '2026-03-01', total: 100000, has_signature: 'Không', approver: 'A' },
    { doc_number: 'HD-1', vendor: 'Công ty CP Beta', tax_code: '0202222222', doc_date: '2026-03-02', total: 100000, has_signature: 'Có', approver: 'A' },
    { doc_number: 'HD-2', vendor: 'Công ty TNHH Sao Mai', tax_code: '', doc_date: '2026-03-05', total: 500000, has_signature: 'Có', approver: 'A' },
    { doc_number: 'HD-3', vendor: 'Cty CP Sao Mai', tax_code: '', doc_date: '2026-03-05', total: 500000, has_signature: 'Có', approver: 'A' },
  ]);
  assert.equal(facts.trung_so_ct.length, 0);
  assert.equal(facts.nghi_trung_ncc_ngay_tien.length, 1);
  assert.equal(facts.thieu_kiem_soat_duyet_ky[0].so_ct, 'HD-1');
  assert.equal(facts.thieu_kiem_soat_duyet_ky[0].thieu_chu_ky, true);
  return '0 trùng giả HD-1, bắt 1 trùng combo Sao Mai, bắt thiếu chữ ký HD-1';
});

await runTest('T6', 'runAnomalyScan() đồng bộ ngưỡng lệch (>1.000đ, phân tầng Nhẹ/Trọng yếu) & trùng NCC chuẩn hóa', () => {
  sharedCtx.APP.documents = [
    { doc_number: 'A1', vendor: 'Công ty TNHH ABC', doc_date: '2026-03-02', subtotal: 100000, vat: 10000, total: 110500, has_signature: 'Có' },
    { doc_number: 'A2', vendor: 'Cty CP XYZ', doc_date: '2026-03-02', subtotal: 1000000, vat: 100000, total: 1105000, has_signature: 'Có' },
    { doc_number: 'A3', vendor: 'Cty CP XYZ', doc_date: '2026-03-02', subtotal: 1000000, vat: 100000, total: 1115000, has_signature: 'Không' },
    { doc_number: 'D1', vendor: 'Công ty TNHH Gamma', doc_date: '2026-03-02', subtotal: 0, vat: 0, total: 50000, has_signature: 'Có' },
    { doc_number: 'D1', vendor: 'Cty CP Gamma', doc_date: '2026-03-02', subtotal: 0, vat: 0, total: 50000, has_signature: 'Có' },
    { doc_number: 'D2', vendor: 'Công ty A', tax_code: '0101111111', doc_date: '2026-03-02', subtotal: 0, vat: 0, total: 50000, has_signature: 'Có' },
    { doc_number: 'D2', vendor: 'Công ty B', tax_code: '0202222222', doc_date: '2026-03-02', subtotal: 0, vat: 0, total: 50000, has_signature: 'Có' },
  ];
  sharedCtx.runAnomalyScan();
  const res = sharedCtx.APP.lastAnomalies;
  const mathItems = res.filter((x) => x.type === 'Sai lệch số học');
  const dupItems = res.filter((x) => x.type === 'Trùng hóa đơn');
  const sigItems = res.filter((x) => x.type === 'Thiếu chữ ký duyệt');
  assert.equal(mathItems.length, 2, `Expected 2 math errors, got ${mathItems.length}`);
  assert.equal(mathItems[0].level, 'Trung bình');
  assert.equal(mathItems[1].level, 'Cao');
  assert.equal(dupItems.length, 1);
  assert.match(dupItems[0].desc, /D1/);
  assert.equal(sigItems.length, 1);
  assert.match(sigItems[0].desc, /A3/);
  return 'lệch 500đ bỏ qua, 5k=Trung bình, 15k=Cao, trùng D1 (bỏ qua D2), thiếu ký A3';
});

await runTest('T7', 'Kiểm tra MST 2 chiều & định dạng MST', () => {
  const facts = sharedCtx.computeCrossCheckAuditFacts([
    { doc_number: 'H1', vendor: 'NCC Một', tax_code: '0101234567' },
    { doc_number: 'H2', vendor: 'NCC Một', tax_code: '0109999999' },
    { doc_number: 'H3', vendor: 'NCC Hai', tax_code: '0301111111' },
    { doc_number: 'H4', vendor: 'NCC Ba', tax_code: '0301111111' },
    { doc_number: 'H5', vendor: 'NCC Bốn', tax_code: '12345-ABC' },
  ]);
  assert.equal(facts.ncc_nhieu_mst_khac_nhau.length, 1);
  assert.equal(facts.mst_nhieu_ncc_khac_nhau.length, 1);
  assert.equal(facts.mst_sai_dinh_dang.length, 1);
  return '1 NCC/2 MST, 1 MST/2 NCC, 1 MST sai định dạng';
});

await runTest('T8', 'deleteCurrentAudit() chặn hồ sơ locked=true & sw.js = v8.22', () => {
  let confirmCalled = false;
  let toastMsg = '';
  const delCtx = {
    APP: { audits: [{ id: 'A-LOCK', locked: true }], findings: [], documents: [], procedures: [], rcm: [], samples: [], reviews: [] },
    document: { getElementById: () => ({ value: 'A-LOCK' }) },
    toast: (m) => { toastMsg = m; },
    openConfirm: () => { confirmCalled = true; },
  };
  vm.createContext(delCtx);
  vm.runInContext(deleteAuditSrc, delCtx);
  delCtx.deleteCurrentAudit();
  assert.equal(confirmCalled, false);
  assert.match(toastMsg, /KHÓA/i);
  assert.match(sw, /auditpro-cache-v8\.22/);
  return 'chặn xóa locked=true, sw.js = auditpro-cache-v8.22';
});

const passed = results.filter((r) => r.ok).length;
console.log(`\nSUMMARY: ${passed}/${results.length} PASS`);
if (passed !== results.length) process.exit(1);
