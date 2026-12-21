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
  'isSignedDoc', '_normVendorName', 'isAuditLocked', 'buildDocPartyKey',
  'calcMaterialityLevels', 'getAuditMateriality', 'projectMisstatement',
  'computeTraceabilityBlindSpots', 'evalMathMismatch', 'mulberry32',
  'runSamplingCalculation', 'computeCrossCheckAuditFacts', 'runAnomalyScan',
  'buildContradictionMatrix', 'saveFinding', 'saveSamplingToAudit',
].map((fn) => extractFunction(mainScript, fn)).join('\n');

const elements = new Map();
const getEl = (id) => {
  if (!elements.has(id)) elements.set(id, { value: '', innerHTML: '', textContent: '' });
  return elements.get(id);
};
let lastToast = '';
const APP = {
  audits: [], documents: [], findings: [], rcm: [], procedures: [], samples: [],
  lastAnomalies: [], lastSamplingResult: null, prefs: { splitThreshold: 20000000 },
};
const ctx = {
  APP, Map, Set, Array, Object, String, Number, Math, JSON, RegExp, Date, console,
  document: { getElementById: getEl },
  toast: (m, t) => { lastToast = `[${t}] ${m}`; },
  fmtMoney: (n) => `${Number(n || 0).toLocaleString('en-US')}đ`,
  fmtDate: (d) => d,
  esc: (s) => String(s || ''),
  uid: (p) => `${p}_x`,
  todayISO: () => '2026-03-25',
  dbPut: async (st, item) => { APP[st].push(item); },
  addLog: async () => {},
  closeModal: () => {},
  renderAll: () => {},
  openAuditDetail: () => {},
};
vm.createContext(ctx);
vm.runInContext(helpers, ctx);

await runTest('T1', 'Cú pháp JS hợp lệ & sw.js = auditpro-cache-v8.26', () => {
  new vm.Script(mainScript, { filename: 'index.html' });
  assert.match(sw, /auditpro-cache-v8\.26/);
  return `main script ${mainScript.length} chars, 0 lỗi cú pháp`;
});

await runTest('T2', 'Kịch bản 1 (Mua sắm & Thanh toán): đồng nhất muc_do, 7 ngày tách loại CT & không lặp tập con', () => {
  APP.audits = [{ id: 'A1', locked: false, materiality_om: 100000000, materiality_pm_pct: 0.75, materiality_ctt_pct: 0.05, checklist: [] }];
  APP.documents = [
    { id: 'D1', audit_id: 'A1', doc_type: 'Hóa đơn', doc_number: 'HD-011', doc_date: '2026-03-02', vendor: 'Công ty TNHH Vật tư Minh Anh', tax_code: '0301234567', subtotal: 10000000, vat: 1000000, total: 11000000, approver: 'B', has_signature: 'Có', payment_method: 'Chuyển khoản' },
    { id: 'D2', audit_id: 'A1', doc_type: 'Hóa đơn', doc_number: 'HD-012', doc_date: '2026-03-06', vendor: 'Cty CP Vật tư Minh Anh', tax_code: '0301234567', subtotal: 9545455, vat: 954545, total: 10500000, approver: 'B', has_signature: 'Có', payment_method: 'Chuyển khoản' },
    { id: 'D3', audit_id: 'A1', doc_type: 'Phiếu chi', doc_number: 'PC-005', doc_date: '2026-03-01', vendor: 'Công ty TNHH Vật tư Minh Anh', tax_code: '0301234567', subtotal: 0, vat: 0, total: 11000000, approver: 'B', has_signature: 'Có', payment_method: 'Chuyển khoản' },
    { id: 'D4', audit_id: 'A1', doc_type: 'Hóa đơn', doc_number: 'HD-020', doc_date: '2026-03-10', vendor: 'Công ty TNHH Đông Á', tax_code: '0104445555', subtotal: 20000000, vat: 2000000, total: 26200000, approver: 'B', has_signature: 'Không', payment_method: 'Chuyển khoản' },
    { id: 'D5', audit_id: 'A1', doc_type: 'Hóa đơn', doc_number: 'HD-021', doc_date: '2026-03-12', vendor: 'Công ty TNHH Đông Á', tax_code: '0104445555', subtotal: 5000000, vat: 500000, total: 5500000, approver: '', has_signature: 'Không rõ', payment_method: 'Chuyển khoản' },
  ];
  ctx.runAnomalyScan();
  const f1 = ctx.computeCrossCheckAuditFacts(APP.documents);
  const anomMath = APP.lastAnomalies.find((x) => x.type === 'Sai lệch số học');
  const factMath = f1.sai_lech_so_hoc[0];
  assert.equal(anomMath.level, 'Trung bình');
  assert.equal(factMath.muc_do, 'Nhẹ (> CTT)');

  const splits = APP.lastAnomalies.filter((x) => x.type.includes('chia nhỏ'));
  assert.equal(splits.length, 1);
  assert.equal(/PC-005/.test(splits[0].desc), false);
  assert.match(splits[0].desc, /HD-011, HD-012/);

  const c1 = ctx.buildContradictionMatrix(APP.documents);
  assert.equal(c1.filter((x) => /HD-021/.test(x.docs) && /HD-020/.test(x.docs)).length, 0);
  return 'đồng nhất Nhẹ (> CTT); 1 cụm chia nhỏ đúng (không trộn PC-005); 0 báo giả HD-020 vs HD-021';
});

await runTest('T3', 'Kịch bản 2 (Xây dựng & biên): tot===0, MST 2 chiều, NĐ 181/2025 5tr, mốc đúng 20tr', () => {
  APP.audits = [{ id: 'A2', locked: false, checklist: [] }];
  APP.documents = [
    { id: 'X1', audit_id: 'A2', doc_type: 'Hóa đơn', doc_number: 'XD-1', doc_date: '2026-03-01', vendor: 'NCC Xây dựng A', tax_code: '0101234567', subtotal: 5000000, vat: 500000, total: 0, has_signature: 'Có' },
    { id: 'X2', audit_id: 'A2', doc_type: 'Hóa đơn', doc_number: 'XD-2', doc_date: '2026-03-02', vendor: 'NCC Xây dựng A', tax_code: '0109999999', subtotal: 0, vat: 0, total: 20000000, has_signature: 'Có' },
    { id: 'X3', audit_id: 'A2', doc_type: 'Hóa đơn', doc_number: 'XD-3', doc_date: '2026-03-03', vendor: 'NCC Xây dựng B', tax_code: '0109999999', subtotal: 0, vat: 0, total: 5000000, payment_method: 'Tiền mặt', has_signature: 'Có' },
    { id: 'X4', audit_id: 'A2', doc_type: 'Hóa đơn', doc_number: 'XD-4', doc_date: '2026-03-04', vendor: 'NCC Lỗi MST', tax_code: '1234-BAD', subtotal: 0, vat: 0, total: 1000000, has_signature: 'Có' },
  ];
  ctx.runAnomalyScan();
  const f2 = ctx.computeCrossCheckAuditFacts(APP.documents);
  assert.equal(f2.sai_lech_so_hoc.length, 1);
  assert.equal(f2.ncc_nhieu_mst_khac_nhau.length, 1);
  assert.equal(f2.mst_nhieu_ncc_khac_nhau.length, 1);
  assert.equal(f2.mst_sai_dinh_dang.length, 1);
  assert.equal(APP.lastAnomalies.filter((x) => x.type === 'Rủi ro khấu trừ thuế GTGT').length, 1);
  assert.equal(APP.lastAnomalies.filter((x) => x.type.includes('chia nhỏ')).length, 0);
  return 'tot===0, MST 2 chiều+định dạng, Tiền mặt 5tr, mốc đúng 20tr đều đạt';
});

await runTest('T4', 'Kịch bản 3 (Biên dữ liệu): rỗng reset lastAnomalies, chuẩn hóa TM & DV, prototype-safe', () => {
  APP.documents = [];
  ctx.runAnomalyScan();
  assert.equal(APP.lastAnomalies.length, 0);
  assert.equal(ctx.computeCrossCheckAuditFacts([]).so_chung_tu, 0);
  assert.equal(ctx._normVendorName('CÔNG TY TNHH TM & DV SAO MAI'), ctx._normVendorName('cty cp sao mai'));
  assert.equal(ctx.projectMisstatement(0, 0, 10000000, 'random', 5000000).extrapolated, false);
  return 'reset rỗng=0, chuẩn hóa TM&DV đúng, không chia 0';
});

await runTest('T5', 'Kịch bản 4: chọn mẫu systematic không trùng, ngoại suy sai sót, điểm mù truy vết', () => {
  getEl('smpItemsText').value = Array.from({ length: 7 }, (_, i) => `HD-${i + 1} | NCC | 100000`).join('\n');
  getEl('smpMethod').value = 'systematic';
  getEl('smpSize').value = '6';
  getEl('smpSeed').value = '202612';
  ctx.runSamplingCalculation();
  assert.equal(APP.lastSamplingResult.sample_size, 6);
  assert.equal(new Set(APP.lastSamplingResult.items.map((x) => x.code)).size, 6);
  const proj = ctx.projectMisstatement(2000000, 10000000, 500000000, 'random', 75000000);
  assert.equal(proj.projected_error, 100000000);
  assert.equal(proj.exceeds_pm, true);
  assert.equal(ctx.projectMisstatement(2000000, 10000000, 500000000, 'top_value', 75000000).extrapolated, false);

  APP.audits = [{ id: 'A-OPEN', locked: false, checklist: [{ code: 'TT-01', result: 'Đạt', doc_refs: [] }] }];
  APP.rcm = [{ id: 'R1', audit_id: 'A-OPEN' }];
  APP.procedures = [];
  APP.findings = [{ id: 'F1', audit_id: 'A-OPEN', risk: 'Cao', status: 'Mở', remediation_note: '' }];
  assert.equal(ctx.computeTraceabilityBlindSpots('A-OPEN').total_blind_spots, 3);
  return 'systematic 6/7 duy nhất; ngoại suy 100tr>=PM; 3/3 điểm mù truy vết';
});

await runTest('T6', 'Kịch bản 5: Remediation Gate & khóa hồ sơ cha cho cả 5 store', async () => {
  APP.audits = [{ id: 'A-OPEN', locked: false }, { id: 'A-LOCK', locked: true }];
  getEl('fnId').value = 'F1';
  getEl('fnAuditId').value = 'A-OPEN';
  getEl('fnTitle').value = 'Test';
  getEl('fnRisk').value = 'Cao';
  getEl('fnStatus').value = 'Đã đóng';
  getEl('fnRemediation').value = '';
  lastToast = '';
  await ctx.saveFinding();
  assert.match(lastToast, /Bắt buộc nhập bằng chứng khắc phục/);

  getEl('smpAuditId').value = 'A-LOCK';
  APP.lastSamplingResult = { method: 'random', items: [] };
  lastToast = '';
  await ctx.saveSamplingToAudit();
  assert.match(lastToast, /DUYỆT & KHÓA/);

  for (const fn of ['saveScannedDocument', 'saveFinding', 'deleteCurrentFinding', 'saveRcmItem', 'deleteCurrentRcm', 'saveSamplingToAudit', 'deleteCurrentAudit']) {
    assert.match(extractFunction(mainScript, fn), /isAuditLocked|locked === true/, `${fn} thiếu kiểm tra khóa`);
  }
  return 'chặn Đóng thiếu bằng chứng; 7/7 hàm ghi/xóa đều chặn locked=true';
});

await runTest('T7', 'Whole-file scan sạch lỗi cũ (0 budget_hours=40, 0 >1đ, 0 total/1.1, 0 lookup title)', () => {
  assert.equal(html.split('\n').filter((l) => /budget_hours/.test(l) && /\b40\b/.test(l)).length, 0);
  assert.equal(html.split('\n').filter((l) => /Math\.abs\(\(sub\s*\+\s*vat\)\s*-\s*tot\)\s*>\s*1\b/.test(l)).length, 0);
  assert.equal(html.split('\n').filter((l) => /total\s*\/\s*1\.1\b/.test(l)).length, 0);
  assert.equal(/\.find\(\(x\)\s*=>\s*x\.title\s*===\s*title\)/.test(html), false);
  return '0/0/0/0 mẫu lỗi cũ còn sót';
});

const passed = results.filter((r) => r.ok).length;
console.log(`\nSUMMARY: ${passed}/${results.length} PASS`);
if (passed !== results.length) process.exit(1);
