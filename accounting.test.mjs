// Test nghiệp vụ kế toán. SỐ LIỆU GIẢ LẬP, kết quả mong đợi tính tay. Không chạm dữ liệu thật.
// Chạy: node --test accounting.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('./accounting-pro.js', import.meta.url), 'utf8');
function fresh() {
  const mem = new Map();
  const window = { localStorage: { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), key: (i) => [...mem.keys()][i] ?? null, get length() { return mem.size; } } };
  const ctx = { window, localStorage: window.localStorage, console };
  vm.createContext(ctx); vm.runInContext(source, ctx);
  const A = window.AccountingPro; assert.equal(A.setActivePeriod('2026-12').ok, true);
  return A;
}
const plain = (x) => JSON.parse(JSON.stringify(x));
const byAccount = (lines) => Object.fromEntries(plain(lines).map((l) => [l.account, [l.debit, l.credit]]));
const je = (A, desc, dr, cr, amount, date = '2026-12-10') => A.postJournalEntry({ date, desc, lines: [{ account: dr, debit: amount, credit: 0 }, { account: cr, debit: 0, credit: amount }] });
const ok = (r) => assert.equal(r.ok, true, JSON.stringify(r.errors || r.error));
function scenario() {
  const A = fresh();
  ok(je(A, 'Góp vốn', '1121', '411', 500000000, '2026-12-01'));
  ok(A.postJournalEntry({ date: '2026-12-02', desc: 'Mua hàng', lines: A.buildPurchaseJournalLines({ amount: 54000000, vatRate: 8 }).lines }));
  ok(A.postJournalEntry({ date: '2026-12-05', desc: 'Bán hàng', lines: A.buildSaleJournalLines({ amount: 110000000, vatRate: 10 }).lines }));
  ok(je(A, 'Giá vốn', '632', '156', 30000000));
  ok(je(A, 'Chi phí quản lý', '6421', '1121', 5000000));
  return A;
}

test('định khoản bán hàng giá gồm VAT 10%', () => {
  const r = fresh().buildSaleJournalLines({ amount: 110000000, vatRate: 10 });
  assert.deepEqual(byAccount(r.lines), { 131: [110000000, 0], 511: [0, 100000000], 3331: [0, 10000000] });
});
test('định khoản mua hàng giá gồm VAT 8%', () => {
  const r = fresh().buildPurchaseJournalLines({ amount: 54000000, vatRate: 8 });
  assert.deepEqual(byAccount(r.lines), { 156: [50000000, 0], 1331: [4000000, 0], 331: [0, 54000000] });
});
test('chiết khấu làm giảm VAT đầu ra', () => {
  const r = fresh().buildSaleJournalLines({ amount: 1000000, isGross: false, vatRate: 10, discount: 100000 });
  assert.equal(r.vatAmt, 90000); assert.equal(r.totalReceivable, 990000);
});
test('từ chối bút toán lệch, số âm, ngoài kỳ, quỹ âm, đúng lý do', () => {
  const A = fresh(); const L = (d, c) => [{ account: '1121', debit: d, credit: 0 }, { account: '411', debit: 0, credit: c }];
  ok(je(A, 'đối chứng hợp lệ', '1121', '411', 100));
  const no = (r, re) => { assert.equal(r.ok, false); assert.match(r.errors.join(' '), re); };
  no(A.postJournalEntry({ date: '2026-12-10', desc: 'lệch', lines: L(100, 90) }), /KHÔNG BẰNG/);
  no(A.postJournalEntry({ date: '2026-12-10', desc: 'âm', lines: L(-100, -100) }), /không được âm/);
  no(je(A, 'ngoài kỳ', '1121', '411', 100, '2026-11-30'), /ngoài kỳ/);
  no(je(A, 'chi quá quỹ', '6421', '1111', 100), /không đủ để chi/);
});
test('báo cáo tài chính cân đối', () => {
  const f = scenario().computeFinancialStatements();
  assert.deepEqual([f.revenue, f.expenses, f.netProfit], [100000000, 35000000, 65000000]);
  assert.deepEqual([f.assets, f.liabilities, f.equity], [629000000, 64000000, 500000000]);
  assert.equal(f.balancedTB, true); assert.equal(f.balancedBS, true);
});
test('kết chuyển cuối kỳ 911 → 421', () => {
  const A = scenario(); const r = A.postClosingEntries('2026-12-31'); ok(r); assert.equal(r.netProfit, 65000000);
  const f = A.computeFinancialStatements();
  assert.deepEqual([f.equity, f.netProfit, f.unclosedProfit, f.balancedBS], [565000000, 65000000, 0, true]);
  assert.equal(A.postClosingEntries('2026-12-31').ok, false, 'không được kết chuyển hai lần');
});
test('đảo bút toán bắt buộc lý do và trả số dư về 0', () => {
  const A = fresh(); const r = je(A, 'Góp vốn', '1121', '411', 1000000); ok(r);
  assert.equal(A.reverseJournalEntry(r.entry.id, '', 'u', '2026-12-11').ok, false);
  ok(A.reverseJournalEntry(r.entry.id, 'ghi nhầm', 'u', '2026-12-11'));
  assert.equal(A.computeFinancialStatements().assets, 0);
});
test('thuế GTGT: khấu trừ và loại hóa đơn trùng', () => {
  const A = fresh(); const v = (type, docNo, amount, vatRate) => ok(A.addVoucher({ type, docNo, docDate: '2026-12-10', amount, vatRate, party: 'Đối tác thử', paymentMethod: 'Chuyển khoản' }));
  v('Hóa đơn đầu ra', 'R1', 110000000, 10); v('Hóa đơn đầu vào', 'V1', 54000000, 8);
  let t = A.computeTaxSummary(); assert.deepEqual([t.vatOut, t.vatIn, t.vatPayable], [10000000, 4000000, 6000000]);
  A.addVoucher({ type: 'Hóa đơn đầu vào', docNo: 'V1', docDate: '2026-12-10', amount: 54000000, vatRate: 8, party: 'Đối tác thử', paymentMethod: 'Chuyển khoản' });
  t = A.computeTaxSummary(); assert.equal(t.vatIn, 4000000);
});
test('lương 30 triệu, không người phụ thuộc (biểu 5 bậc 2026)', () => {
  // BH 10,5% = 3.150.000; thu nhập tính thuế 11.350.000; thuế = 500.000 + 135.000
  const p = fresh().computePayroll(30000000, 0, 0, 0, '2026-12-31');
  const flat = JSON.stringify(p);
  for (const n of [3150000, 635000, 26215000]) assert.ok(flat.includes(String(n)), n + ' không có trong ' + flat);
});
test('khấu hao đường thẳng', () => assert.equal(fresh().computeMonthlyDepreciation({ cost: 120000000, salvage: 12000000, lifeMonths: 36 }), 3000000));
test('số tiền thập phân cộng chính xác', () => { const A = fresh(); assert.equal(A.toMinor(0.1) + A.toMinor(0.2), A.toMinor(0.3)); });
test('Không ép kiểu sai thành tiền hoặc ghi trùng mã', () => {
  const A = fresh();
  for (const amount of [true, [500], '0x20', '1e4', -5, '', 'abc', undefined])
    assert.equal(je(A,'Sai','1121','411',amount).ok,false);
  assert.equal(A.getState().journalEntries.length,0);
  const entry = {code:'BT01',date:'2026-12-12',desc:'Góp vốn',lines:[{account:'1121',debit:500},{account:'411',credit:500}]};
  ok(A.postJournalEntry(entry));
  assert.equal(A.postJournalEntry(entry).ok,false);
  assert.equal(A.getState().journalEntries.length,1);
});

test('Chi lùi ngày không được làm âm quỹ giữa kỳ dù cuối kỳ dương',()=>{
 const A=fresh();
 ok(je(A,'Vốn','1111','411',100000,'2026-12-01'));
 ok(je(A,'Chi','6421','1111',90000,'2026-12-10'));
 ok(je(A,'Thu','1111','411',200000,'2026-12-20'));
 const r=je(A,'Chi lùi','6421','1111',50000,'2026-12-05');
 assert.equal(r.ok,false);
 assert.match(r.errors.join(' '),/2026-12-10/);
 assert.equal(A.getState().journalEntries.length,3);
 ok(je(A,'Chi vừa đủ','6421','1111',10000,'2026-12-05'));
});
test('Chuẩn hóa ngày, mã, tài khoản trước khi kiểm tra quỹ và trùng mã',()=>{
 const A=fresh();
 const e={code:' CT01 ',date:' 2026-12-01 ',desc:'Thu',lines:[{account:'1111',debit:100},{account:'411',credit:100}]};
 const r=A.postJournalEntry(e);ok(r);
 assert.equal(r.entry.date,'2026-12-01');
 assert.equal(r.entry.code,'CT01');
 assert.equal(A.postJournalEntry({...e,code:'CT01'}).ok,false);
 assert.equal(je(A,'Chi','6421',' 1111 ',110).ok,false);
});
test('Tiền có phân nhóm sai hoặc đơn vị chen giữa phải bị từ chối',()=>{
 const A=fresh();
 for(const x of ['1,2.34','12.34,56','1đ2','1 2','1VND2','+-5','-+5']) assert.ok(Number.isNaN(A.parseMoneyVN(x)),x);
 for(const x of ['1.234,56','1,234.56','1 234,56 đ']) assert.equal(A.parseMoneyVN(x),1234.56);
});
const glHeader='Ma_BT,Ngay,Dien_giai,Tai_khoan,No,Co,Ghi_chu\n';
test('GL giữ ghi chú, dấu nháy và diễn giải nhiều dòng khi nhập lại',()=>{
 const A=fresh();
 const desc='"Vốn, ""đợt 1""\nHà Nội"';
 const text=glHeader+'G1,2026-12-01,'+desc+',1121,500000,0,"TK, 1"\nG1,2026-12-01,'+desc+',411,0,500000,';
 assert.equal(A.importBulkJournalCsv(text).added,1);
 const e=A.getState().journalEntries[0];
 assert.equal(e.desc,'Vốn, "đợt 1"\nHà Nội');
 assert.equal(e.lines[0].note,'TK, 1');
 assert.equal(A.importBulkJournalCsv(text).added,0);
 assert.equal(A.getState().journalEntries.length,1);
});
test('GL từ chối cột trùng, ngày sai, dấu nháy sai và hoàn tác cả lô lệch',()=>{
 const A=fresh();
 const h='code,date,tkno,tkco,amount';
 for(const s of [h+',amount\nX,2026-12-01,1121,411,50,500',h+'\nX,2026-12-01,1121,411,5""0',h+'\nX,2026-02-30,1121,411,50',glHeader+'A,2026-12-01,A,1121,10,0,\nA,2026-12-01,A,411,0,10,\nB,2026-12-01,B,411,0,40,']){
  assert.equal(A.importBulkJournalCsv(s).added,0);
  assert.equal(A.getState().journalEntries.length,0);
 }
});
test('Ghi trực tiếp phải cộng đúng cả hai loại phụ cấp',()=>{
 const A=fresh(), dt='2026-12-31';
 const opts={allowance:1000000,insurableAllowance:2000000,expenseAcc:'6421'};
 const calc=A.computePayroll(20000000,0,0,0,dt,opts);
 const r=A.postPayrollEntry(dt,20000000,0,0,0,opts,[]);
 ok(r);
 assert.equal(r.entry.totalDebit,23000000+calc.orgIns);
 assert.equal(r.entry.lines.find(x=>x.account.startsWith('334')).credit,calc.net);
 assert.equal(A.postPayrollEntry(dt,20000000,0,0,0,opts,[]).ok,false);
});
test('Sao kê giữ dấu thu chi, từ chối sai số và trùng mã tham chiếu khác hoa thường',()=>{
 const A=fresh();
 const t='Ngay;No;Co;Dien_giai;Ref\n01/12/2026;0;500.000;"Thu; tiền";X01\n02/12/2026;30.000;0;Chi;X02\n03/12/2026;1,2.34;0;Sai;X03';
 const p=A.parseBankStatementCsv(t);
 assert.deepEqual(plain(p.rows.map(x=>x.amount)),[500000,-30000]);
 assert.equal(p.skipped,1);
 assert.equal(A.importBankStatementCsv(t).added,2);
 assert.equal(A.importBankStatementCsv(t.replace('X01','x01')).added,0);
});
test('Không đảo khoản thu nếu đã chi và tiền mặt không đủ',()=>{
 const A=fresh();
 const receipt=je(A,'Góp vốn','1111','411',500000,'2026-12-01');ok(receipt);
 ok(je(A,'Chi','6421','1111',300000,'2026-12-02'));
 const r=A.reverseJournalEntry(receipt.entry.id,'Sai nguồn vốn','KT','2026-12-03');
 assert.equal(r.ok,false);
 assert.match(r.error,/không đủ để chi/);
 assert.equal(A.getState().journalEntries.length,2);
 assert.ok(!receipt.entry.reversedById);
 ok(je(A,'Nộp quỹ','1111','1121',300000,'2026-12-04'));
 ok(A.reverseJournalEntry(receipt.entry.id,'Sai nguồn vốn','KT','2026-12-04'));
});
test('Auto backup and JSON import must not silently remove a local period lock',()=>{
 const A=fresh();
 const pre=plain(A.getState());
 ok(A.lockPeriod('2026-12','KTT','Đã đối chiếu sổ thử nghiệm'));
 const backup=data=>({data,workspaceId:'default',checksum:A.checksumString(JSON.stringify(data))});
 const result=A.restoreAutoBackup(0);
 assert.equal(result.ok,false,'Pre-lock auto backup cannot remove period lock');
 assert.equal(A.importJsonBackup(backup(pre)).ok,false);
 const changed=plain(A.getState());
 changed.vouchers.push({id:'new',docDate:'2026-12-06',amount:10000});
 assert.equal(A.importJsonBackup(backup(changed)).ok,false);
 assert.equal(A.isPeriodLocked('2026-12'),true);
 ok(A.unlockPeriod('2026-12','KTT','Khôi phục số liệu sau đối chiếu'));
 ok(A.importJsonBackup(backup(pre)));
});

function bill(docNo, paymentMethod, props={}) {
  return {id:docNo,docNo,party:'ABC',docDate:'2026-12-05',type:'Hóa đơn đầu vào',amount:11000000,vatRate:10,paymentMethod,...props};
}
for(const [name,rows,field,expected] of [
  ['TK 1121',[bill('A','1121')],'vatIn',1000000],
  ['Cộng ngày TK 1111',['A','B'].map(x=>bill(x,'1111',{amount:3300000})),'nonDeductibleCashVatIn',600000],
  ['Phủ định CK',[bill('A','chua chuyen khoan')],'pendingPaymentVatIn',1000000],
  ['Loại bản trùng trước khi cộng ngày',['A','A'].map((x,i)=>bill(x,'TM',{id:i+1,amount:3300000})),'vatAtRisk',0],
  ['Ngưỡng gồm thuế',[bill('A','TM',{amount:4800000,vatIncluded:false})],'vatAtRisk',480000]
])test(name,()=>{
  const a=fresh();a.getState().vouchers=rows;
  assert.equal((field==='vatAtRisk'?a.computeTaxCompliance():a.computeTaxSummary())[field],expected);
});
test('Kho tại ngày cuối kỳ',()=>{
 const a=fresh(),s=a.getState();s.inventoryItems=[{id:'i',openVal:50,openQty:1}];
 s.inventoryTxns=['2026-11-01','2027-01-01'].map(date=>({date,dir:'IN',itemId:'i',qty:10,unitCost:100}));
 assert.equal(a.computeInventorySummary()[0].value,1050);
});
test('Trả thừa dù ngày hạn sai',()=>{
 const a=fresh();a.getState().arApItems=[{id:'1',kind:'AR',dueDate:'2026-02-30',amount:100,paid:150}];
 assert.equal(a.computeAging('AR','2026-12-31').buckets.overpaid,50);
});
for(const [label,mutate] of [
 ['Ngày bút toán sai',s=>s.journalEntries[0].date='2026-02-30'],
 ['Trùng ID chứng từ',s=>s.vouchers=[bill('A','TM'),bill('A','TM')]],
 ['Sai trạng thái',s=>s.journalEntries[0].status='postedx']
])test('Khôi phục '+label,()=>{
 const a=scenario(),before=plain(a.getState()),data=plain(before);mutate(data);
 assert.equal(a.importJsonBackup({data,checksum:a.checksumString(JSON.stringify(data))}).ok,false);
 assert.deepEqual(plain(a.getState()),before);
});
for(const [label,opts] of [['Rủi ro sai',{riskLevel:'hgh'}],['Khoảng chọn mẫu bằng 0',{populationValue:100,tolerableMisstatement:1,riskLevel:'high'}],['Tổng thể vô hạn',{populationValue:Infinity}]])
 test('Chọn mẫu '+label,()=>{
 const s=fresh().computeVsa530SampleSize({populationValue:10000,tolerableMisstatement:200,...opts});
 assert.equal(s.ok,false);
});
test('AI tra TK tổng hợp',()=>assert.match(scenario().queryAiLocal('TK 112').text,/495.000.000/));
test('AI bỏ bút toán hủy và ngoài kỳ',()=>{
 const a=scenario(),j=a.getState().journalEntries;
 j.unshift({...j[0],voided:true,desc:'HUY_BT'},{...j[0],date:'2027-01-01',desc:'SAU_KY'});
 assert.doesNotMatch(a.queryAiLocal('bút toán').text,/HUY_BT|SAU_KY/);
});
for(const [q,re] of [['2 người phụ thuộc lương 25 triệu',/25.000.000/],['lương 25.000.000 đồng',/25.000.000/],['trọng yếu theo doanh thu',/Chọn mẫu/],['tiền thuế GTGT',/GTGT đầu vào/]])
 test('AI '+q,()=>assert.match(fresh().queryAiLocal(q).text,re));
