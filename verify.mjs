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
vm.runInContext(helpers, ctx);

await runTest('T1', 'Cú pháp JS hợp lệ & sw.js = auditpro-cache-v8.28', () => {
  new vm.Script(mainScript, { filename: 'index.html' });
  assert.match(sw, /auditpro-cache-v8\.28/);
  return `main script ${mainScript.length} chars, 0 lỗi cú pháp`;
});

await runTest('T2', 'Modal HTML & 4 nút bấm Trung tâm AI có mặt trong index.html', () => {
  assert.match(html, /id="auditIntelModal"/);
  assert.match(html, /openAuditIntelModal\('overview'\)/);
  assert.match(html, /openAuditIntelModal\('dq'\)/);
  assert.match(html, /openAuditIntelModal\('fin'\)/);
  assert.match(html, /openAuditIntelModal\('recon'\)/);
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

const passed = results.filter((r) => r.ok).length;
console.log(`\nSUMMARY: ${passed}/${results.length} PASS`);
if (passed !== results.length) process.exit(1);
