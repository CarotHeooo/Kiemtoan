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

const helpers = [
  'isSignedDoc',
  '_normVendorName',
  'isAuditLocked',
  'buildDocPartyKey',
  'calcMaterialityLevels',
  'getAuditMateriality',
  'projectMisstatement',
  'computeTraceabilityBlindSpots',
  'evalMathMismatch',
  'mulberry32',
  'runSamplingCalculation',
  'computeCrossCheckAuditFacts',
  'runAnomalyScan',
  'buildContradictionMatrix',
].map((fn) => extractFunction(mainScript, fn)).join('\n');

const elements = new Map();
const fakeEl = (id) => {
  if (!elements.has(id)) elements.set(id, { value: '', innerHTML: '' });
  return elements.get(id);
};

const ctx = {
  Map, Set, Array, Object, String, Number, Math, JSON, RegExp, Date, console,
  APP: {
    audits: [
      { id: 'A-LOCK', locked: true, checklist: [] },
      { id: 'A-OPEN', locked: false, materiality_om: 100000000, materiality_pm_pct: 0.75, materiality_ctt_pct: 0.05, checklist: [
        { code: 'TT-01', result: 'Đạt', doc_refs: [] },
        { code: 'TT-02', result: 'Đạt', doc_refs: ['doc_1'] },
      ] },
    ],
    documents: [],
    findings: [
      { id: 'F1', audit_id: 'A-OPEN', risk: 'Cao', status: 'Mở', remediation_note: '' },
    ],
    rcm: [
      { id: 'R1', audit_id: 'A-OPEN' },
      { id: 'R2', audit_id: 'A-OPEN' },
    ],
    procedures: [
      { id: 'P1', audit_id: 'A-OPEN', control_ids: ['R1'] },
    ],
    lastAnomalies: [],
    lastSamplingResult: null,
    prefs: { splitThreshold: 20000000 },
  },
  document: { getElementById: fakeEl },
  toast: () => {},
  fmtMoney: (n) => `${n}đ`,
  fmtDate: (d) => d,
  esc: (s) => String(s || ''),
};
vm.createContext(ctx);
vm.runInContext(helpers, ctx);

await runTest('T1', 'Cú pháp JS hợp lệ & sw.js = auditpro-cache-v8.25', () => {
  new vm.Script(mainScript, { filename: 'index.html' });
  assert.match(sw, /auditpro-cache-v8\.25/);
  return `main script ${mainScript.length} chars, 0 lỗi cú pháp`;
});

await runTest('T2', 'projectMisstatement() phân biệt mẫu đại diện vs phần tử then chốt', () => {
  const rep = ctx.projectMisstatement(2000000, 10000000, 500000000, 'random', 75000000);
  assert.equal(rep.extrapolated, true);
  assert.equal(rep.projected_error, 100000000);
  assert.equal(rep.exceeds_pm, true);
  const key = ctx.projectMisstatement(2000000, 10000000, 500000000, 'top_value', 75000000);
  assert.equal(key.extrapolated, false);
  assert.equal(key.projected_error, 2000000);
  return 'random ngoại suy 100tr >= PM; top_value giữ nguyên 2tr';
});

await runTest('T3', 'systematic sampling không bị trả thiếu do trùng chỉ số', () => {
  fakeEl('smpItemsText').value = Array.from({ length: 7 }, (_, i) => `HD-${i + 1} | NCC | 100000`).join('\n');
  fakeEl('smpMethod').value = 'systematic';
  fakeEl('smpSize').value = '6';
  fakeEl('smpSeed').value = '202612';
  fakeEl('smpPopCount').value = '999';
  fakeEl('smpPopValue').value = '999999999';
  ctx.runSamplingCalculation();
  const r = ctx.APP.lastSamplingResult;
  assert.equal(r.sample_size, 6);
  assert.equal(new Set(r.items.map((x) => x.code)).size, 6);
  assert.equal(r.pop_count, 7); // dùng tổng thể thật từ danh sách nạp
  assert.equal(r.selection_kind, 'representative');
  return 'systematic 6/7 duy nhất; pop_count dùng số thật 7 thay vì 999';
});

await runTest('T4', 'top_value gắn nhãn key_items & saveSamplingToAudit() chặn hồ sơ khóa', () => {
  fakeEl('smpMethod').value = 'top_value';
  fakeEl('smpSize').value = '2';
  ctx.runSamplingCalculation();
  assert.equal(ctx.APP.lastSamplingResult.selection_kind, 'key_items');
  const saveSmpSrc = extractFunction(mainScript, 'saveSamplingToAudit');
  assert.match(saveSmpSrc, /isAuditLocked\(aid\)/);
  return 'top_value=key_items, saveSamplingToAudit() kiểm khóa hồ sơ cha';
});

await runTest('T5', 'computeTraceabilityBlindSpots() bắt đủ 3 loại điểm mù truy vết', () => {
  const b = ctx.computeTraceabilityBlindSpots('A-OPEN');
  assert.equal(b.controls_without_proc, 1); // R2 chưa gắn thủ tục
  assert.equal(b.procs_without_evidence, 1); // TT-01 Đạt nhưng thiếu doc_refs
  assert.equal(b.open_high_no_rem, 1); // F1 Cao mở thiếu remediation_note
  assert.equal(b.total_blind_spots, 3);
  return 'RCM=1, thủ tục thiếu bằng chứng=1, phát hiện Cao thiếu khắc phục=1';
});

await runTest('T6', 'Hồi quy Đợt 1: trọng yếu OM/PM/CTT, NĐ 181/2025 5tr, 7 ngày & Remediation Gate', () => {
  const m = ctx.calcMaterialityLevels(100000000, 0.75, 0.05);
  assert.equal(ctx.evalMathMismatch(10000000, 1000000, 12000000, m), null);
  ctx.APP.documents = [
    { doc_number: 'C1', doc_type: 'Hóa đơn', vendor: 'NCC A', doc_date: '2026-03-02', total: 5000000, payment_method: 'Tiền mặt', has_signature: 'Có' },
    { doc_number: 'SP1', doc_type: 'Hóa đơn', vendor: 'Công ty TNHH Sao Mai', doc_date: '2026-03-01', total: 11000000, has_signature: 'Có' },
    { doc_number: 'SP2', doc_type: 'Hóa đơn', vendor: 'Cty CP Sao Mai', doc_date: '2026-03-05', total: 10000000, has_signature: 'Có' },
  ];
  ctx.runAnomalyScan();
  assert.equal(ctx.APP.lastAnomalies.filter((x) => x.type === 'Rủi ro khấu trừ thuế GTGT').length, 1);
  assert.equal(ctx.APP.lastAnomalies.filter((x) => x.type === 'Nghi chia nhỏ né hạn mức (7 ngày)').length, 1);
  const saveFnSrc = extractFunction(mainScript, 'saveFinding');
  assert.match(saveFnSrc, /statusVal === 'Đã đóng' && !remVal/);
  return 'PASS đủ 4 trụ cột Đợt 1';
});

await runTest('T7', 'Hồi quy: 0 dòng budget_hours=40, >1đ, total/1.1, lookup theo title', () => {
  assert.equal(html.split('\n').filter((l) => /budget_hours/.test(l) && /\b40\b/.test(l)).length, 0);
  assert.equal(html.split('\n').filter((l) => /Math\.abs\(\(sub\s*\+\s*vat\)\s*-\s*tot\)\s*>\s*1\b/.test(l)).length, 0);
  assert.equal(html.split('\n').filter((l) => /total\s*\/\s*1\.1\b/.test(l)).length, 0);
  assert.equal(/\.find\(\(x\)\s*=>\s*x\.title\s*===\s*title\)/.test(html), false);
  return '0/0/0/0 mẫu lỗi cũ còn sót';
});

const passed = results.filter((r) => r.ok).length;
console.log(`\nSUMMARY: ${passed}/${results.length} PASS`);
if (passed !== results.length) process.exit(1);
