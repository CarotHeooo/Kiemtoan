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
  'evalMathMismatch',
  'computeCrossCheckAuditFacts',
  'runAnomalyScan',
  'buildContradictionMatrix',
].map((fn) => extractFunction(mainScript, fn)).join('\n');

const fakeEl = { innerHTML: '' };
const ctx = {
  Map, Set, Array, Object, String, Number, Math, JSON, RegExp, Date, console,
  APP: {
    audits: [
      { id: 'A-LOCK', locked: true },
      { id: 'A-MAT', locked: false, materiality_om: 100000000, materiality_pm_pct: 0.75, materiality_ctt_pct: 0.05 },
      { id: 'A-OPEN', locked: false },
    ],
    documents: [],
    findings: [],
    rcm: [],
    lastAnomalies: [],
    prefs: { splitThreshold: 20000000 },
  },
  document: { getElementById: () => fakeEl },
  fmtMoney: (n) => `${n}đ`,
  fmtDate: (d) => d,
  esc: (s) => String(s || ''),
};
vm.createContext(ctx);
vm.runInContext(helpers, ctx);

await runTest('T1', 'Cú pháp JS hợp lệ & sw.js = auditpro-cache-v8.24', () => {
  new vm.Script(mainScript, { filename: 'index.html' });
  assert.match(sw, /auditpro-cache-v8\.24/);
  return `main script ${mainScript.length} chars, 0 lỗi cú pháp`;
});

await runTest('T2', 'Trọng yếu OM / PM / CTT tính đúng và áp dụng vào evalMathMismatch()', () => {
  const m = ctx.calcMaterialityLevels(100000000, 0.75, 0.05);
  assert.equal(m.om, 100000000);
  assert.equal(m.pm, 75000000);
  assert.equal(m.ctt, 3750000);
  assert.equal(ctx.evalMathMismatch(10000000, 1000000, 12000000, m), null); // lệch 1tr <= CTT 3.75tr
  assert.equal(ctx.evalMathMismatch(10000000, 1000000, 20000000, m).level, 'Trung bình'); // lệch 9tr > CTT, < PM
  assert.equal(ctx.evalMathMismatch(100000000, 0, 180000000, m).level, 'Cao'); // lệch 80tr >= PM
  assert.equal(ctx.evalMathMismatch(1000000, 100000, 1115000, null).basis, 'Mặc định');
  return 'OM=100tr, PM=75tr, CTT=3.75tr; phân loại đúng theo PM/CTT & fallback mặc định';
});

await runTest('T3', 'Thuế GTGT NĐ 181/2025: bắt Tiền mặt >= 5tr (gồm VAT), bỏ qua Chuyển khoản', () => {
  ctx.APP.documents = [
    { doc_number: 'C1', doc_type: 'Hóa đơn', vendor: 'NCC A', doc_date: '2026-03-02', total: 5000000, payment_method: 'Tiền mặt', has_signature: 'Có' },
    { doc_number: 'C2', doc_type: 'Hóa đơn', vendor: 'NCC B', doc_date: '2026-03-02', total: 4999000, payment_method: 'Tiền mặt', has_signature: 'Có' },
    { doc_number: 'C3', doc_type: 'Hóa đơn', vendor: 'NCC C', doc_date: '2026-03-02', total: 15000000, payment_method: 'Chuyển khoản', has_signature: 'Có' },
  ];
  ctx.runAnomalyScan();
  const vatHits = ctx.APP.lastAnomalies.filter((x) => x.type === 'Rủi ro khấu trừ thuế GTGT');
  assert.equal(vatHits.length, 1);
  assert.match(vatHits[0].desc, /C1/);
  return 'chỉ bắt C1 (Tiền mặt 5tr), bỏ qua C2 (4.999k) và C3 (CK 15tr)';
});

await runTest('T4', 'Chia nhỏ giao dịch cửa sổ trượt 7 ngày (không chỉ cùng 1 ngày)', () => {
  ctx.APP.documents = [
    { doc_number: 'SP1', doc_type: 'Hóa đơn', vendor: 'Công ty TNHH Sao Mai', doc_date: '2026-03-01', total: 11000000, has_signature: 'Có' },
    { doc_number: 'SP2', doc_type: 'Hóa đơn', vendor: 'Cty CP Sao Mai', doc_date: '2026-03-05', total: 10000000, has_signature: 'Có' },
    { doc_number: 'SP3', doc_type: 'Hóa đơn', vendor: 'Cty CP Sao Mai', doc_date: '2026-03-20', total: 12000000, has_signature: 'Có' },
  ];
  ctx.runAnomalyScan();
  const splits = ctx.APP.lastAnomalies.filter((x) => x.type === 'Nghi chia nhỏ né hạn mức (7 ngày)');
  assert.equal(splits.length, 1);
  assert.match(splits[0].desc, /SP1, SP2/);
  return 'bắt đúng SP1 (01/03) + SP2 (05/03) = 21tr; không gom SP3 (20/03)';
});

await runTest('T5', 'Remediation Gate chặn Đóng phát hiện khi thiếu bằng chứng & bỏ find theo title', () => {
  const saveFnSrc = extractFunction(mainScript, 'saveFinding');
  assert.match(saveFnSrc, /statusVal === 'Đã đóng' && !remVal/);
  assert.match(saveFnSrc, /remediation_note:\s*remVal/);
  assert.equal(/\.find\(\(x\)\s*=>\s*x\.title\s*===\s*title\)/.test(html), false, 'Vẫn còn tìm theo title!');
  return 'saveFinding() bắt buộc remediation_note & đã xóa lookup theo title';
});

await runTest('T6', 'Khóa hồ sơ cha áp dụng cho cả documents, findings, rcm và audits', () => {
  for (const fnName of ['saveScannedDocument', 'saveFinding', 'deleteCurrentFinding', 'saveRcmItem', 'deleteCurrentRcm', 'deleteCurrentAudit']) {
    const body = extractFunction(mainScript, fnName);
    assert.match(body, /isAuditLocked|locked === true/, `${fnName} thiếu kiểm tra khóa`);
  }
  const openDocSrc = extractFunction(mainScript, 'openDocDetail');
  assert.match(openDocSrc, /isAuditLocked\(d\.audit_id\)/);
  return '7/7 điểm ghi/xóa chính đều kiểm khóa hồ sơ cha';
});

await runTest('T7', 'Hồi quy: whole-file sạch budget_hours=40, >1đ, total/1.1 và chữ ký Không rõ', () => {
  assert.equal(html.split('\n').filter((l) => /budget_hours/.test(l) && /\b40\b/.test(l)).length, 0);
  assert.equal(html.split('\n').filter((l) => /Math\.abs\(\(sub\s*\+\s*vat\)\s*-\s*tot\)\s*>\s*1\b/.test(l)).length, 0);
  assert.equal(html.split('\n').filter((l) => /total\s*\/\s*1\.1\b/.test(l)).length, 0);
  ctx.APP.documents = [
    { doc_number: 'S1', doc_type: 'Hóa đơn', vendor: 'A', doc_date: '2026-03-02', total: 100000, has_signature: 'Không' },
    { doc_number: 'S2', doc_type: 'Hóa đơn', vendor: 'B', doc_date: '2026-03-02', total: 100000, has_signature: 'Không rõ' },
  ];
  ctx.runAnomalyScan();
  assert.equal(ctx.APP.lastAnomalies.find((x) => x.desc.includes('S1')).level, 'Cao');
  assert.equal(ctx.APP.lastAnomalies.find((x) => x.desc.includes('S2')).level, 'Trung bình');
  return '0 mẫu lỗi cũ; tách đúng Không (Cao) vs Không rõ (Trung bình)';
});

await runTest('T8', 'Hồi quy: buildContradictionMatrix() & MST 2 chiều không báo giả', () => {
  const c = ctx.buildContradictionMatrix([
    { id: 'P1', doc_type: 'Phiếu chi', doc_number: 'PC-1', vendor: 'NCC Alpha', tax_code: '0101111111', doc_date: '2026-03-01', total: 5000000 },
    { id: 'H1', doc_type: 'Hóa đơn', doc_number: 'HD-1', vendor: 'NCC Beta', tax_code: '0202222222', doc_date: '2026-03-10', total: 9000000 },
  ]);
  assert.equal(c.length, 0);
  const facts = ctx.computeCrossCheckAuditFacts([
    { doc_number: 'H1', vendor: 'NCC Một', tax_code: '0101234567' },
    { doc_number: 'H2', vendor: 'NCC Một', tax_code: '0109999999' },
    { doc_number: 'H3', vendor: 'NCC Hai', tax_code: '0301111111' },
    { doc_number: 'H4', vendor: 'NCC Ba', tax_code: '0301111111' },
    { doc_number: 'H5', vendor: 'NCC Bốn', tax_code: '12345-ABC' },
  ]);
  assert.equal(facts.ncc_nhieu_mst_khac_nhau.length, 1);
  assert.equal(facts.mst_nhieu_ncc_khac_nhau.length, 1);
  assert.equal(facts.mst_sai_dinh_dang.length, 1);
  return '0 cảnh báo giả khác NCC; bắt đủ MST 2 chiều & sai định dạng';
});

const passed = results.filter((r) => r.ok).length;
console.log(`\nSUMMARY: ${passed}/${results.length} PASS`);
if (passed !== results.length) process.exit(1);
