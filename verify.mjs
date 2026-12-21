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
  'computeTraceabilityBlindSpots', 'evalMathMismatch',
  'normalizeSourceLocations', 'runDataQualityAudit', 'runFinancialAnalysis',
  'runSmartReconciliation', 'buildAuditIntelligenceSummary',
  'computeCrossCheckAuditFacts', 'runAnomalyScan', 'buildContradictionMatrix',
].map((fn) => extractFunction(mainScript, fn)).join('\n');

const fakeEl = { value: '', innerHTML: '', textContent: '' };
const APP = {
  audits: [{ id: 'A1', locked: false, materiality_om: 100000000, materiality_pm_pct: 0.75, materiality_ctt_pct: 0.05, checklist: [{ code: 'TT-01', result: 'Đạt', doc_refs: [] }] }],
  documents: [], findings: [], rcm: [{ id: 'R1', audit_id: 'A1' }], procedures: [], samples: [], lastAnomalies: [],
  prefs: { splitThreshold: 20000000 },
};
const ctx = {
  APP, Map, Set, Array, Object, String, Number, Math, JSON, RegExp, Date, console,
  document: { getElementById: () => fakeEl },
  toast: () => {}, fmtMoney: (n) => `${n}đ`, fmtDate: (d) => d, esc: (s) => String(s || ''),
};
vm.createContext(ctx);
vm.runInContext(helpers, ctx);

await runTest('T1', 'Cú pháp JS hợp lệ & sw.js = auditpro-cache-v8.27', () => {
  new vm.Script(mainScript, { filename: 'index.html' });
  assert.match(sw, /auditpro-cache-v8\.27/);
  return `main script ${mainScript.length} chars, 0 lỗi cú pháp`;
});

await runTest('T2', 'Source-location provenance (normalizeSourceLocations) & prompt cấm bịa số liệu', () => {
  const locs = ctx.normalizeSourceLocations([
    { doc_name: 'HD-125.pdf', page: 2, region: 'Góc phải dưới', field: 'total', value: 125000000, extracted_text: 'Tổng cộng: 125.000.000 đ' },
  ]);
  assert.equal(locs.length, 1);
  assert.equal(locs[0].page, 2);
  assert.equal(locs[0].region, 'Góc phải dưới');
  assert.equal(locs[0].value, 125000000);
  const fb = ctx.normalizeSourceLocations([], { doc_name: 'HD-1.jpg', page: 1, field: 'total', value: 500000 });
  assert.match(fb[0].region, /Chưa xác định vùng/);
  assert.match(html, /TUYỆT ĐỐI KHÔNG tự tạo số liệu/);
  return 'lưu đúng trang/vùng/giá trị 125tr; fallback ghi rõ Chưa xác định vùng';
});

await runTest('T3', 'Data Quality Gate (8 kiểm tra độc lập)', () => {
  const rows = [
    { id: '1', doc_number: 'HD-01', doc_date: '2026-03-05', vendor: 'NCC A', tax_code: '0101234567', subtotal: 1000000, vat: 100000, total: 1100000 },
    { id: '2', doc_number: 'HD-01', doc_date: '2026-03-05', vendor: 'NCC A', tax_code: '0101234567', subtotal: 1000000, vat: 100000, total: 1100000 }, // trùng khóa
    { doc_number: '', doc_date: '2026-04-15', vendor: '', total: 'abc' }, // thiếu cột, ngoài kỳ, sai số tiền, thiếu truy ngược
  ];
  const dq = ctx.runDataQualityAudit(rows, { periodStart: '2026-03-01', periodEnd: '2026-03-31', expectedRowCount: 4, expectedTotal: 5000000 });
  assert.equal(dq.pass, false);
  assert.equal(dq.checks.length, 8);
  assert.ok(dq.issues.some((i) => i.check === 'Số dòng đầy đủ'));
  assert.ok(dq.issues.some((i) => i.check === 'Trùng khóa giao dịch'));
  assert.ok(dq.issues.some((i) => i.check === 'Đủ cột bắt buộc'));
  assert.ok(dq.issues.some((i) => i.check === 'Định dạng số tiền'));
  assert.ok(dq.issues.some((i) => i.check === 'Ngày ngoài kỳ'));
  assert.ok(dq.issues.some((i) => i.check === 'Tổng kiểm soát'));
  assert.ok(dq.issues.some((i) => i.check === 'Truy ngược nguồn gốc'));
  return `bắt đủ 7 loại lỗi thật (score=${dq.score}/100, issues=${dq.counts.total})`;
});

await runTest('T4', 'Bộ máy phân tích tài chính (runFinancialAnalysis)', () => {
  const fin = ctx.runFinancialAnalysis([
    { doc_date: '2026-03-01', vendor: 'NCC A', subtotal: 10000000, vat: 1000000, total: 11000000, payment_method: 'Chuyển khoản' },
    { doc_date: '2026-03-02', vendor: 'NCC B', subtotal: 5000000, vat: 400000, total: 5400000, payment_method: 'Tiền mặt' },
    { doc_date: '2026-02-20', vendor: 'NCC A', subtotal: 10000000, vat: 0, total: 10000000, payment_method: 'Chuyển khoản' },
  ]);
  assert.equal(fin.total_spend, 26400000);
  assert.equal(fin.cash_total, 5400000);
  assert.equal(fin.vat_rate_buckets['10%'], 1);
  assert.equal(fin.vat_rate_buckets['8%'], 1);
  assert.equal(fin.vat_rate_buckets['0%'], 1);
  assert.equal(fin.top_vendors[0].vendor, 'NCC A');
  assert.equal(fin.monthly_trend.length, 2);
  return `tổng=${fin.total_spend}, tiền mặt=${fin.cash_ratio_pct}%, VAT buckets 0/8/10%=1/1/1`;
});

await runTest('T5', 'Bộ máy đối chiếu thông minh (runSmartReconciliation)', () => {
  const rec = ctx.runSmartReconciliation(
    [
      { id: 'L1', doc_number: 'HD-1', vendor: 'Công ty TNHH A', tax_code: '0101111111', doc_date: '2026-03-01', total: 10000000 },
      { id: 'L2', doc_number: 'HD-2', vendor: 'Công ty CP B', tax_code: '0202222222', doc_date: '2026-03-05', total: 5000000 },
      { id: 'L3', doc_number: 'HD-3', vendor: 'NCC C', tax_code: '0303333333', doc_date: '2026-03-10', total: 8000000 },
    ],
    [
      { id: 'B1', doc_number: 'UNC-1', vendor: 'Cty A', tax_code: '0101111111', doc_date: '2026-03-01', total: 10000000 },
      { id: 'B2', doc_number: 'UNC-2', vendor: 'Cty B', tax_code: '0202222222', doc_date: '2026-03-07', total: 5000500 },
      { id: 'B3', doc_number: 'UNC-9', vendor: 'NCC Lạ', tax_code: '0909999999', doc_date: '2026-03-12', total: 3000000 },
    ],
  );
  assert.equal(rec.exact_matches.length, 1);
  assert.equal(rec.tolerance_matches.length, 1);
  assert.equal(rec.unmatched_ledger.length, 1);
  assert.equal(rec.unmatched_bank.length, 1);
  assert.equal(rec.match_rate_pct, 66.7);
  return 'khớp tuyệt đối=1, khớp dung sai=1, lệch sổ=1, lệch ngân hàng=1 (66.7%)';
});

await runTest('T6', 'Audit Intelligence Center (buildAuditIntelligenceSummary)', () => {
  APP.documents = [
    { id: 'D1', audit_id: 'A1', doc_number: 'HD-1', doc_date: '2026-03-02', vendor: 'NCC A', subtotal: 1000000, vat: 100000, total: 1100000, has_signature: 'Có', source_locations: [{ doc_name: 'HD-1.pdf', page: 1, region: 'Đáy phải', field: 'total', value: 1100000 }] },
  ];
  APP.findings = [
    { id: 'F1', audit_id: 'A1', risk: 'Cao', status: 'Mở', remediation_note: '' },
    { id: 'F2', audit_id: 'A1', risk: 'Trung bình', status: 'Đã đóng', remediation_note: 'Đã bổ sung hóa đơn' },
  ];
  const s = ctx.buildAuditIntelligenceSummary('A1');
  assert.equal(s.evidence_provenance.coverage_pct, 100);
  assert.equal(s.data_quality.pass, true);
  assert.equal(s.remediation_progress.closed_with_evidence, 1);
  assert.equal(s.remediation_progress.open_high, 1);
  assert.ok(s.suggested_priorities.length >= 2);
  return `provenance=100%, DQ=${s.data_quality.score}/100, closure=50%, priorities=${s.suggested_priorities.length}`;
});

await runTest('T7', 'Hồi quy whole-file sạch lỗi cũ (0 budget_hours=40, 0 >1đ, 0 total/1.1, 0 lookup title)', () => {
  assert.equal(html.split('\n').filter((l) => /budget_hours/.test(l) && /\b40\b/.test(l)).length, 0);
  assert.equal(html.split('\n').filter((l) => /Math\.abs\(\(sub\s*\+\s*vat\)\s*-\s*tot\)\s*>\s*1\b/.test(l)).length, 0);
  assert.equal(html.split('\n').filter((l) => /total\s*\/\s*1\.1\b/.test(l)).length, 0);
  assert.equal(/\.find\(\(x\)\s*=>\s*x\.title\s*===\s*title\)/.test(html), false);
  return '0/0/0/0 mẫu lỗi cũ còn sót';
});

const passed = results.filter((r) => r.ok).length;
console.log(`\nSUMMARY: ${passed}/${results.length} PASS`);
if (passed !== results.length) process.exit(1);
