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
  'evalMathMismatch',
  'computeCrossCheckAuditFacts',
  'runAnomalyScan',
  'buildContradictionMatrix',
].map((fn) => extractFunction(mainScript, fn)).join('\n');

const fakeEl = { innerHTML: '' };
const ctx = {
  Map, Set, Array, Object, String, Number, Math, JSON, RegExp, Date, console,
  APP: {
    audits: [{ id: 'A-LOCK', locked: true }, { id: 'A-OPEN', locked: false }],
    documents: [],
    findings: [{ id: 'FN-LOCK', audit_id: 'A-LOCK', title: 'Locked finding' }],
    rcm: [{ id: 'RCM-LOCK', audit_id: 'A-LOCK', risk: 'r', control: 'c' }],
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

await runTest('T1', 'Cú pháp JS hợp lệ & sw.js = auditpro-cache-v8.23', () => {
  new vm.Script(mainScript, { filename: 'index.html' });
  assert.match(sw, /auditpro-cache-v8\.23/);
  return `main script ${mainScript.length} chars, 0 lỗi cú pháp`;
});

await runTest('T2', 'Whole-file scan: 0 dòng gán budget_hours=40, 0 dòng Math.abs((sub+vat)-tot)>1, 0 dòng total/1.1', () => {
  const b40 = html.split('\n').filter((l) => /budget_hours/.test(l) && /\b40\b/.test(l));
  const m1 = html.split('\n').filter((l) => /Math\.abs\(\(sub\s*\+\s*vat\)\s*-\s*tot\)\s*>\s*1\b/.test(l));
  const vat11 = html.split('\n').filter((l) => /total\s*\/\s*1\.1\b/.test(l));
  assert.equal(b40.length, 0, `budget_hours=40 còn: ${b40.length}`);
  assert.equal(m1.length, 0, `ngưỡng >1 còn: ${m1.length}`);
  assert.equal(vat11.length, 0, `total/1.1 còn: ${vat11.length}`);
  assert.match(html, /Gio_Du_Kien:\s*Number\(a\.budget_hours\)\s*>\s*0\s*\?\s*a\.budget_hours\s*:\s*''/);
  return '0/0/0 mẫu lỗi cũ còn sót; CSV xuất rỗng khi null';
});

await runTest('T3', 'evalMathMismatch() & đồng bộ tot === 0 giữa đối chiếu chéo và quét bất thường', () => {
  assert.equal(ctx.evalMathMismatch(100000, 10000, 110500), null); // lệch 500đ
  assert.equal(ctx.evalMathMismatch(1000000, 100000, 1105000).level, 'Trung bình'); // 5.000đ, 0.45%
  assert.equal(ctx.evalMathMismatch(1000000, 100000, 1115000).level, 'Cao'); // 15.000đ
  assert.equal(ctx.evalMathMismatch(1000000, 100000, 0).level, 'Cao'); // tot === 0 vẫn phải bắt!

  const docZero = { doc_number: 'Z1', vendor: 'NCC A', tax_code: '0101234567', doc_date: '2026-03-02', subtotal: 1000000, vat: 100000, total: 0, has_signature: 'Có', approver: 'A' };
  const facts = ctx.computeCrossCheckAuditFacts([docZero]);
  ctx.APP.documents = [docZero];
  ctx.runAnomalyScan();
  assert.equal(facts.sai_lech_so_hoc.length, 1);
  assert.equal(ctx.APP.lastAnomalies.filter((x) => x.type === 'Sai lệch số học').length, 1);
  return 'tot === 0 bị bắt đồng nhất ở cả 2 hàm';
});

await runTest('T4', "runAnomalyScan() tách riêng chữ ký 'Không' (Cao) vs 'Không rõ' (Trung bình)", () => {
  ctx.APP.documents = [
    { doc_number: 'S1', doc_type: 'Hóa đơn', vendor: 'A', doc_date: '2026-03-02', total: 100000, has_signature: 'Không' },
    { doc_number: 'S2', doc_type: 'Hóa đơn', vendor: 'B', doc_date: '2026-03-02', total: 100000, has_signature: 'Không rõ' },
    { doc_number: 'S3', doc_type: 'Hóa đơn', vendor: 'C', doc_date: '2026-03-02', total: 100000, has_signature: 'Có' },
  ];
  ctx.runAnomalyScan();
  const s1 = ctx.APP.lastAnomalies.find((x) => x.desc.includes('S1'));
  const s2 = ctx.APP.lastAnomalies.find((x) => x.desc.includes('S2'));
  const s3 = ctx.APP.lastAnomalies.find((x) => x.desc.includes('S3'));
  assert.equal(s1.level, 'Cao');
  assert.equal(s1.type, 'Thiếu chữ ký duyệt');
  assert.equal(s2.level, 'Trung bình');
  assert.equal(s2.type, 'Chưa xác minh chữ ký');
  assert.equal(s3, undefined);
  return "S1='Không'->Cao, S2='Không rõ'->Trung bình, S3='Có'->bỏ qua";
});

await runTest('T5', 'buildDocPartyKey() & trùng số CT dùng Map (không đụng prototype)', () => {
  assert.equal(ctx.buildDocPartyKey({ tax_code: '0101-ABC', vendor: 'X' }), '0101-abc');
  assert.equal(ctx.buildDocPartyKey({ tax_code: '', vendor: 'Công ty TNHH ABC' }), 'abc');
  ctx.APP.documents = [
    { doc_number: 'HD-1', vendor: 'Công ty TNHH Gamma', doc_date: '2026-03-02', total: 100000, has_signature: 'Có' },
    { doc_number: 'HD-1', vendor: 'Cty CP Gamma', doc_date: '2026-03-02', total: 100000, has_signature: 'Có' },
    { doc_number: 'constructor', vendor: 'NCC Khác', tax_code: '0109999999', doc_date: '2026-03-02', total: 100000, has_signature: 'Có' },
  ];
  ctx.runAnomalyScan();
  const dups = ctx.APP.lastAnomalies.filter((x) => x.type === 'Trùng hóa đơn');
  assert.equal(dups.length, 1);
  assert.match(dups[0].desc, /HD-1/);
  return 'trùng HD-1 đúng, không đụng prototype với doc_number=constructor';
});

await runTest('T6', 'buildContradictionMatrix() không ghép chéo 2 NCC khác nhau', () => {
  const c = ctx.buildContradictionMatrix([
    { id: 'P1', doc_type: 'Phiếu chi', doc_number: 'PC-1', vendor: 'NCC Alpha', tax_code: '0101111111', doc_date: '2026-03-01', total: 5000000 },
    { id: 'H1', doc_type: 'Hóa đơn', doc_number: 'HD-1', vendor: 'NCC Beta', tax_code: '0202222222', doc_date: '2026-03-10', total: 9000000 },
  ]);
  assert.equal(c.length, 0, `Không được báo mâu thuẫn giữa 2 NCC khác nhau, nhưng nhận: ${JSON.stringify(c)}`);

  const same = ctx.buildContradictionMatrix([
    { id: 'P2', doc_type: 'Phiếu chi', doc_number: 'PC-2', vendor: 'Công ty TNHH Alpha', tax_code: '0101111111', doc_date: '2026-03-01', total: 5000000 },
    { id: 'H2', doc_type: 'Hóa đơn', doc_number: 'HD-2', vendor: 'Cty CP Alpha', tax_code: '0101111111', doc_date: '2026-03-10', total: 5000000 },
  ]);
  assert.equal(same.length, 1);
  assert.equal(same[0].severity, 'Trung bình');
  assert.match(same[0].detail, /tạm ứng/i);
  return '0 cảnh báo giả khác NCC; cùng NCC chi trước HĐ ghi rõ kiểm tra tạm ứng (Trung bình)';
});

await runTest('T7', 'isAuditLocked() & khóa bản ghi con (saveFinding, deleteCurrentFinding, saveRcmItem, deleteCurrentRcm)', () => {
  assert.equal(ctx.isAuditLocked('A-LOCK'), true);
  assert.equal(ctx.isAuditLocked('A-OPEN'), false);
  assert.equal(ctx.isAuditLocked(''), false);
  for (const fnName of ['saveFinding', 'deleteCurrentFinding', 'saveRcmItem', 'deleteCurrentRcm', 'deleteCurrentAudit']) {
    const body = extractFunction(mainScript, fnName);
    assert.match(body, /isAuditLocked|locked === true/, `${fnName} thiếu kiểm tra khóa hồ sơ`);
  }
  return '5/5 hàm chính đều chặn khi hồ sơ cha locked=true';
});

await runTest('T8', 'MST 2 chiều & định dạng MST (hồi quy)', () => {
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
  return '1 NCC/2 MST, 1 MST/2 NCC, 1 MST sai định dạng';
});

const passed = results.filter((r) => r.ok).length;
console.log(`\nSUMMARY: ${passed}/${results.length} PASS`);
if (passed !== results.length) process.exit(1);
