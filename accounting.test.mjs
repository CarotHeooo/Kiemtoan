// Test nghiệp vụ kế toán. SỐ LIỆU GIẢ LẬP, kết quả mong đợi tính tay. Không chạm dữ liệu thật.
// Chạy: node --test accounting.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const inputSource=readFileSync(new URL('./js-input-rules.js',import.meta.url),'utf8')+'\n';
const source = inputSource+readFileSync(new URL('./accounting-pro.js', import.meta.url), 'utf8');
function fresh(hook) {
  const mem = new Map();
  const window = { localStorage: { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k), key: (i) => [...mem.keys()][i] ?? null, get length() { return mem.size; } } };
  if(hook)hook(window.localStorage);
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

// 12.40 • kiểm thử hồi quy từng tình huống
const checkRow=(a,id)=>a.computeClosingChecklist().items.find(x=>x.id===id).status;
const area40=(a,id,o)=>a.computeAuditMatrix(o).areas.find(x=>x.id===id);
test('01 Kết chuyển không xóa tổng thể kiểm toán doanh thu',()=>{
 const a=scenario();ok(a.postClosingEntries('2026-12-31'));
 assert.equal(area40(a,'revenue').bookValue,100000000);
});
test('02 Ma trận không bỏ hàng gửi bán',()=>{
 const a=fresh();a.getState().accounts.push({code:'1579',openD:20000});
 assert.equal(area40(a,'inventory').bookValue,20000);
});
test('03 Không kết luận rủi ro thấp nếu thiếu PM',()=>{
 const a=fresh();ok(je(a,'Vốn','1121','411',10000000));
 assert.equal(area40(a,'cash').risk,'Chưa đánh giá');
});
test('04 MUS cảnh báo khi sai sót dự kiến vượt PM',()=>{
 const row=area40(scenario(),'cash',{performanceMateriality:1000,expectedMisstatement:900});
 assert.match(row.flags.join(' '),/MUS/);
});
test('05 Không dự phóng khi mẫu lớn hơn tổng thể',()=>assert.equal(fresh().projectMisstatement(10,200,100).ok,false));
test('06 Không biến sai sót nhập lỗi thành 0',()=>assert.equal(fresh().projectMisstatement('abc',200,500).ok,false));
test('07 Không tự ký bằng tên khác khoảng trắng',()=>{
 const a=fresh(),r=a.createWorkingPaper({title:'Kiểm tra kho',preparer:'Lê An'});ok(r);
 assert.equal(a.signWorkingPaper(r.workingPaper.id,'reviewer','LÊ   AN').ok,false);
});
test('08 Không ký giấy tháng 12 trong kỳ khác',()=>{
 const a=fresh(),r=a.createWorkingPaper({title:'Kho',preparer:'An'});ok(r);ok(a.setActivePeriod('2027-01'));
 assert.equal(a.signWorkingPaper(r.workingPaper.id,'reviewer','Bình').ok,false);
});
test('09 Chặn kết chuyển sớm lấy cả doanh thu tương lai',()=>{
 const a=scenario();assert.equal(a.postClosingEntries('2026-12-01').ok,false);
});
test('10 Không tự đổi ngày kết chuyển sai thành cuối kỳ',()=>assert.equal(scenario().postClosingEntries('2026-12-32').ok,false));
test('11 Sao lưu không thành công phải dừng kết chuyển',()=>{
 let ls;const a=fresh(x=>ls=x);ok(je(a,'Bán hàng','1121','511',1000000));
 const set=ls.setItem;ls.setItem=(k,v)=>{if(k.includes('auto_backups'))throw Error('quota');set(k,v)};
 assert.equal(a.postClosingEntries('2026-12-31').ok,false);assert.equal(a.getState().journalEntries.length,1);
});
test('12 Sai chỉ mục không được khôi phục bản 0',()=>{
 const a=fresh();ok(a.createAutoBackup());ok(je(a,'Vốn','1121','411',150000));
 assert.equal(a.restoreAutoBackup('sai').ok,false);assert.equal(a.getState().journalEntries.length,1);
});
test('13 Sao lưu tự động kiểm cân đối trước khôi phục',()=>{
 const a=fresh();ok(je(a,'Vốn','1121','411',150000));
 a.getState().journalEntries[0].lines[0].debit=1;
 const r=a.createAutoBackup();if(r.ok)assert.equal(a.restoreAutoBackup(0).ok,false);
});
test('14 Xác minh backup từ chối công ty khác',()=>{
 const a=fresh(),data=plain(a.getState());
 assert.equal(a.importJsonBackup({data,workspaceId:'other',checksum:a.checksumString(JSON.stringify(data))},{validateOnly:true,requireWorkspaceId:true}).ok,false);
});
test('15 Backup sai cấu trúc sao kê',()=>{
 const a=fresh(),data=plain(a.getState());data.bankStatements={};
 assert.equal(a.importJsonBackup({data,checksum:a.checksumString(JSON.stringify(data))},{validateOnly:true}).ok,false);
});
test('16 Checklist không chặn vì chứng từ kỳ sau',()=>{
 const a=fresh();a.getState().vouchers=[bill('A','TM',{docDate:'2027-01-01'})];
 assert.equal(checkRow(a,'voucher'),'pass');
});
test('17 Sửa sổ sau tự soát phải yêu cầu soát lại',()=>{
 const a=fresh();ok(a.markSelfReviewed('x'));ok(je(a,'Vốn','1121','411',150000));
 assert.equal(checkRow(a,'selfreview'),'warn');
});
test('18 Không báo đã tự soát khi hết chỗ lưu',()=>{
 let ls;const a=fresh(x=>ls=x);ls.setItem=()=>{throw Error('quota')};
 assert.equal(a.markSelfReviewed('x').ok,false);assert.equal(checkRow(a,'selfreview'),'warn');
});
test('19 Giá gồm VAT không tăng giảm do làm tròn hai lần',()=>{
 const a=fresh();
 for(const amount of [1000005,1000006,1000010,1000001,1000004,1000007]){
 const o={amount,vatRate:10};assert.equal(a.buildSaleJournalLines(o).totalReceivable,amount);assert.equal(a.buildPurchaseJournalLines(o).totalPayable,amount);}
});
test('20 Giá thành và dở dang phải bảo toàn chi phí',()=>{
 const r=fresh().computeCosting(10001,0,0,0,0,1,'avg',{wipCloseQty:1,equivPct:100});
 assert.equal(r.totalZ+r.wipCloseValue,10001);
});
test('21 Dở dang thiếu % hoàn thành không phải 0%',()=>assert.equal(fresh().computeCosting(10001,0,0,0,0,1,'avg',{wipCloseQty:1,equivPct:''}).ok,false));
test('22 Thiếu biến phí không được tính hòa vốn',()=>assert.equal(fresh().computeBreakEven('10000','500','').ok,false));
test('23 FCT sai tiền không được báo thuế bằng 0',()=>assert.equal(fresh().computeFct({amount:'abc'}).ok,false));
test('24 B03 tiền thu bán hàng gồm VAT',()=>{
 const a=fresh();ok(a.postJournalEntry({date:'2026-12-02',desc:'Thu bán hàng',lines:a.buildSaleJournalLines({amount:11000000,paidNow:11000000,vatRate:10}).lines}));
 assert.equal(a.computeCashFlowStatement().items.find(i=>i.code==='01').amount,11000000);
});
test('25 AI không coi lương net là gross',()=>assert.doesNotMatch(fresh().queryAiLocal('lương net 25 triệu').text,/Lương Gross: 25/));
test('26 AI không dùng biểu năm 2026 cho câu hỏi 2025',()=>assert.doesNotMatch(fresh().queryAiLocal('lương năm 2025 là 25 triệu').text,/Tính thuế TNCN năm 2026/));
test('Đối chứng dương sau các chốt kiểm tra 12.40',()=>{
 const a=scenario();
 assert.equal(a.computeBreakEven(10000,500,0).bepQty,20);
 assert.equal(a.computeFct({amount:100000000,priceMode:'gross',category:'service_saas'}).ok,true);
 assert.equal(a.projectMisstatement(-100,1000,5000).projected,500);
 assert.equal(area40(a,'cash').risk,'Cao');
 const w=a.createWorkingPaper({title:'Tiền',preparer:'An'});ok(w);
 ok(a.signWorkingPaper(w.workingPaper.id,'reviewer','Bình'));
 ok(a.signWorkingPaper(w.workingPaper.id,'partner','Chi'));
 ok(a.createAutoBackup());ok(a.restoreAutoBackup(0));
 assert.equal(a.getState().workingPapers[0].status,'partner_signed');
 const b=fresh();ok(b.markSelfReviewed('Đã rà soát'));assert.equal(checkRow(b,'selfreview'),'pass');
});

// 12.41 — kiểm tra độc lập trên sổ tháng 12/2026.
function asset41(extra={}){
 const a=fresh();a.getState().fixedAssets=[{id:'a',code:'TS1',name:'Máy',cost:37200000,lifeMonths:12,accumulated:0,startDate:'2026-01-01',...extra}];return a;
}
const dep41=a=>a.postMonthlyDepreciation('2026-12-31');
test('41.01 Không khấu hao ngày sử dụng không tồn tại',()=>assert.equal(dep41(asset41({startDate:'2026-02-30'})).ok,false));
test('41.02 Không ghi lùi sau khi đã khấu hao tháng sau',()=>assert.equal(dep41(asset41({lastDepMonth:'2027-01',accumulated:3100000})).ok,false));
test('41.03 Không dùng tài khoản doanh thu ghi chi phí khấu hao',()=>assert.equal(asset41().postMonthlyDepreciation('2026-12-31','511').ok,false));
test('41.04 Không ghi đè hao mòn âm thành 0',()=>assert.equal(dep41(asset41({accumulated:-1})).ok,false));
test('41.05 Điều chỉnh nguyên giá trước ngày sử dụng',()=>assert.equal(asset41({startDate:'2026-12-20'}).adjustFixedAssetCost('a',1000,'Tăng','2026-12-01').ok,false));
test('41.06 Điều chỉnh nguyên giá không làm giá trị còn lại thấp hơn giá trị thu hồi',()=>assert.equal(asset41({accumulated:30000000,salvage:7000000}).adjustFixedAssetCost('a',-1000000,'Giảm','2026-12-31').ok,false));
test('41.07 Không cho thanh lý thu VAT khi không thu tiền bán',()=>assert.equal(asset41().disposeFixedAsset('a',{date:'2026-12-31',proceeds:0,vatAmount:1000}).ok,false));
test('41.08 Không đổi tài khoản thu sai thành tiền mặt',()=>assert.equal(asset41().disposeFixedAsset('a',{date:'2026-12-31',proceeds:1000,cashAccount:'999'}).ok,false));
test('41.09 Thanh lý phải loại hao mòn khỏi sổ chi tiết đang hoạt động',()=>{
 const a=asset41({accumulated:3100000});ok(a.disposeFixedAsset('a',{date:'2026-12-31',proceeds:1000}));
 assert.equal(a.crossCheckSubledgers().checks.find(c=>c.key==='FA_214').sub,0);
});
test('41.10 AI không tính khấu hao tài sản chưa sử dụng',()=>assert.match(asset41({startDate:'2027-01-01'}).queryAiLocal('khấu hao').text,/ước tính: 0đ/));
test('41.11 Khấu hao dự tính phải khớp số ghi sổ tháng đầu',()=>{
 const a=asset41({startDate:'2026-12-16'}),msg=a.queryAiLocal('khấu hao').text;ok(dep41(a));
 assert.equal(a.getState().fixedAssets[0].accumulated,1600000);assert.match(msg,/1\.600\.000/);
});
test('41.12 Phân bổ 242 không tự đổi tháng 13 sang tháng 1',()=>assert.equal(fresh().allocatePrepaid242(1000,2,'2026-13').ok,false));
test('41.13 Không tự cắt số tháng phân bổ lẻ',()=>assert.equal(fresh().allocatePrepaid242(1000,2.9,'2026-12').ok,false));
test('41.14 Sao kê mâu thuẫn số tiền với Nợ Có',()=>assert.equal(fresh().parseBankStatementCsv('Ngay,No,Co,Amount\n2026-12-10,100,0,500').rows.length,0));
test('41.15 Sao kê trùng tiêu đề tiền',()=>assert.equal(fresh().parseBankStatementCsv('Ngay,Amount,Amount\n2026-12-10,100,500').rows.length,0));
test('41.16 Ngày hạch toán sai không được báo sửa thành công',()=>{
 const a=fresh();a.getState().vouchers=[bill('V','CK')];assert.equal(a.updateVoucher('V',{postDate:'2026-12-32'}).ok,false);
});
test('41.17 VAT lớn hơn tổng thanh toán không vào khấu trừ',()=>{
 const a=fresh();a.getState().vouchers=[bill('V','CK',{vatAmount:12000000})];assert.equal(a.computeTaxSummary().vatIn,0);
});
test('41.18 Thuyết minh B09 đếm đúng kỳ',()=>{
 const a=scenario();a.getState().journalEntries[0].date='2027-01-01';assert.match(a.computeFinancialNotes().sections[0].details,/ghi sổ: 4$/);
});
test('41.19 TSCĐ thuê tài chính TK 212 trong thuyết minh',()=>{
 const a=fresh();a.getState().accounts.push({code:'2129',openD:70000000});assert.equal(a.computeFinancialNotes().faCost,70000000);
});
for(const [name,change] of [
 ['20 Tài khoản dạng số làm mất phát sinh khi tra mã chuỗi',s=>{const code=s.journalEntries[0].lines[0].account;s.accounts.find(x=>x.code===code).code=+code;for(const j of s.journalEntries)for(const l of j.lines)if(l.account===code)l.account=+code}],
 ['21 Backup kỳ kết thúc trước ngày bắt đầu',s=>s.periodEnd='2026-11-30'],
 ['22 Backup trùng khóa mặt hàng làm đếm đôi tồn kho',s=>s.inventoryItems=[{id:'i',code:'A'},{id:'i',code:'B'}]],
 ['23 Dòng null làm lỗi đối chiếu khi khôi phục',s=>s.inventoryTxns=[null]],
 ['24 Số dư đầu kỳ không phải số',s=>s.accounts[0].openD='sai']
])test('41.'+name,()=>{
 const a=scenario(),data=plain(a.getState());change(data);
 assert.equal(a.importJsonBackup({data,checksum:a.checksumString(JSON.stringify(data))},{validateOnly:true}).ok,false);
});
test('41.25 AI không biến lương âm thành dương',()=>assert.doesNotMatch(fresh().queryAiLocal('lương -25 triệu').text,/Gross: 25/));
test('41.26 AI đọc người phụ thuộc trước số',()=>assert.match(fresh().queryAiLocal('Lương 25 triệu, người phụ thuộc: 2').text,/Người phụ thuộc: 2/));
test('41.27 AI không tự cắt 21 NPT thành 20',()=>assert.doesNotMatch(fresh().queryAiLocal('Lương 250 triệu, 21 NPT').text,/Người phụ thuộc: 20/));
test('41.28 AI không áp trần BH tháng 12 cho lương tháng 1',()=>{
 const a=fresh(),pr=a.computePayroll(80000000,0,0,0,'2026-01-31');
 assert.ok(a.queryAiLocal('lương tháng 1 năm 2026 là 80 triệu').text.includes(a.fmt(pr.empIns)));
});
test('41 Đối chứng hợp lệ từng đường ghi',()=>{
 const a=asset41();
 ok(a.adjustFixedAssetCost('a',1200000,'Nâng cấp','2026-12-01'));
 assert.equal(a.getState().fixedAssets[0].cost,38400000);
 ok(a.disposeFixedAsset('a',{date:'2026-12-31',proceeds:1000000,vatRate:10,cashAccount:'1121'}));
 assert.equal(a.getState().journalEntries[0].lines.find(l=>l.account==='1121').debit,1100000);
 const allocation=plain(a.allocatePrepaid242(1000,3,'2026-12'));
 assert.deepEqual(allocation.rows.map(r=>[r.ym,r.amount]),[['2026-12',333],['2027-01',333],['2027-02',334]]);
 assert.equal(a.parseBankStatementCsv('Ngay,No,Co,Amount\n2026-12-10,100,0,-100').rows[0].amount,-100);
 const b=fresh();b.getState().vouchers=[bill('V','CK')];
 ok(b.updateVoucher('V',{postDate:'2026-12-10'}));assert.equal(b.getState().vouchers[0].postDate,'2026-12-10');
 assert.equal(b.computeTaxSummary().vatIn,1000000);
 const data=plain(a.getState());ok(a.importJsonBackup({data,checksum:a.checksumString(JSON.stringify(data))},{validateOnly:true}));
});

// 12.42 • independent regression cases from review of 12.40
const lib42={};vm.runInNewContext(inputSource+readFileSync(new URL('./expert-library.js',import.meta.url),'utf8'),lib42);
const lib=lib42.AuditProLibrary;
for(const [key,params] of [
 ['calcPit2026',['abc',0,0]],['calcPit2026',[30000000,'abc',0]],['calcBreakEven',['abc',100,10]],
 ['calcFifo',[[[2,5]],'abc']],['calcFifo',[[['abc',5]],0]],['calcMateriality',[-1e9,1,1]],['calcMateriality',['abc',0,1]],
 ['calcDepreciation',[1e7,'abc',5]],['calcLatePayment',['abc',3]],['calcLatePayment',[1000,'abc']]
])test('42 '+key+' '+JSON.stringify(params),()=>assert.ok(lib[key](...params).error));
test('42 Chuỗi tiền Việt',()=>{const a=fresh();assert.equal(a.parseMoneyVN('1.000.000 VNĐ'),1e6);assert.equal(a.parseMoneyVN('- 1.000.000'),-1e6)});
test('42 Không dùng tiền mặt',()=>{const a=fresh();a.getState().vouchers=[bill('A','Không dùng tiền mặt')];assert.equal(a.computeTaxSummary().vatIn,1e6)});
test('42 TK 131 có số dư trực tiếp',()=>{const a=fresh(),s=a.getState();s.accounts.find(x=>x.code==='131').openD=5e7;s.accounts.push({code:'1311'});assert.equal(a.crossCheckSubledgers().checks[0].gl,5e7)});
test('42 TK tổng hợp còn dư cần xử lý trước kết chuyển',()=>{const a=fresh(),s=a.getState();s.accounts=s.accounts.filter(x=>x.code!=='621');s.accounts.push({code:'621',openD:5e7},{code:'6211'});assert.match(a.postCostingTransfer({}).error,/tổng hợp/);assert.equal(s.journalEntries.length,0)});
test('42 CSV nhiều dòng',()=>{const r=fresh().parseBulkInvoicesCsv('code,date,type,partner,amount,vat,payment,desc\nA,2026-12-03,mua,ABC,1100000,10,CK,"Dòng 1\nDòng 2"');assert.equal(r.vouchers.length,1);assert.match(r.vouchers[0].desc,/1\nDòng 2/)});
test('42 Bảo toàn định khoản trùng dòng',()=>{const r=fresh().parseBulkJournalCsv('MaBT,Ngay,DienGiai,TK,No,Co\nA,2026-12-03,Mua,6421,500000,0\nA,2026-12-03,Mua,6421,500000,0\nA,2026-12-03,Mua,331,0,1000000');assert.equal(r.entries[0].lines.length,3)});
test('42 Hoàn mua trùng thuộc đầu vào',()=>{const a=fresh();a.getState().vouchers=[1,2].map(id=>bill('A','CK',{type:'Hàng mua trả lại',id}));assert.equal(a.computeTaxSummary().duplicateVatIn,1e6)});
test('42 Sao kê lặp vẫn khớp dòng đầu',()=>{const a=fresh();ok(je(a,'Vốn','1121','411',1e6));const b={ref:a.getState().journalEntries[0].code,desc:'Vốn',amount:1e6,date:'2026-12-10'};const r=a.reconcileBank([b,{...b}]);assert.deepEqual([r.exact.length,r.dupBank.length],[1,1])});
test('42 Xuất lô đích danh bằng 0 có đơn giá khai báo',()=>{const a=fresh(),s=a.getState();s.inventoryItems=[{id:'a',openQty:10,openVal:0}];s.inventoryTxns=[{itemId:'a',dir:'OUT',qty:2,date:'2026-12-01',unitCost:0}];assert.equal(a.computeInventorySummary('SPECIFIC')[0].qty,8)});
test('42 Tiền đã trả âm cần kiểm tra, giữ nguyên giá trị khoản nợ',()=>{
 const a=fresh();a.getState().arApItems=[{id:'1',kind:'AR',dueDate:'2026-12-10',amount:10000000,paid:-1000}];
 const {rows,buckets}=a.computeAging('AR','2026-12-31');
 assert.equal(rows[0].invalid,true);
 assert.equal(rows[0].remain,10000000);
 assert.equal(buckets.invalid,10000000);
 assert.equal(buckets.total,10000000);
});
test('42 CSV phần lẻ có cảnh báo, không làm tròn, không nối chữ số qua ký hiệu tiền',()=>{
 const r=fresh().parseBulkInvoicesCsv('code,date,type,partner,amount,vat,payment,desc\nA,2026-12-03,mua,ABC,1100000.50,10,CK,a\nB,2026-12-03,mua,ABC,1₫5,10,CK,b');
 assert.equal(r.skipped,2);assert.equal(r.vouchers.length,0);assert.match(r.warning,/phần lẻ đồng/);
});
const cloudSource=readFileSync(new URL('./js-cloud-cloud-sync.js',import.meta.url),'utf8');
for(const [name,raw,remote,quota] of [
 ['JSON lỗi','{',[],false],['sai cấu trúc','{}',[],false],
 ['trùng mã','{"records":[]}',[{id:'x'},{id:'x'}],false],
 ['hết bộ nhớ','{"records":[]}',[{id:'x'}],true],
 ['danh sách công ty lỗi','{',null,false]
])test('42 Đồng bộ giữ bản gốc khi '+name,()=>{
 const key=remote?'auditpro_smart_scan_v1':'auditpro_acc_workspaces_v1';
 const data=remote?{queue:{records:remote}}:{workspaces:[{id:'default'}]};
 const writes=[];
 const ctx={window:{},localStorage:{getItem:k=>k===key?raw:null,setItem(k){if(quota&&k==='auditpro_smart_scan_backup_prev')throw Error('Quota');writes.push(k)}}};
 vm.runInNewContext(cloudSource,ctx);
 assert.throws(()=>ctx.applyAppStateItemFromCloud({store:'app_state',id:remote?'smart_scan_queue_v1':'accounting_state_v1',data},false),/Smart Scan|danh sách công ty/);
 assert.deepEqual(writes,[]);
});
for (const [label,patch,vat,invalid=0,pending=0] of [
 ['Tiền mặt có cả TK ngân hàng',{paymentMethod:'1111/CK'},0,0,1000000],
 ['Phủ định chuyển khoản',{paymentMethod:'Chuyển khoản chưa thành công'},0,0,1000000],
 ['Chuyển khoản thất bại',{paymentMethod:'Chuyển khoản thất bại'},0,0,1000000],
 ['Dự kiến chuyển khoản',{paymentMethod:'Dự kiến chuyển khoản'},0,0,1000000],
 ['Khoảng trắng',{paymentMethod:'Không  dùng   tiền mặt'},1000000],
 ['TK đi kèm tên',{paymentMethod:'TK 1121 - Chuyển khoản'},1000000],
 ['Cờ VAT xung đột',{vatIncluded:false,amountIncludesVat:true},0,1],
 ['Cờ sai kiểu',{vatIncluded:'false'},0,1],
 ['VAT dạng mảng',{vatAmount:[1000000]},0,1],
 ['VAT dạng boolean',{vatAmount:true},0,1],
 ['VAT lẻ đồng',{vatAmount:1000000.5},0,1],
 ['Số tiền lẻ đồng',{amount:11000000.5},0,1],
 ['Tiền hàng vượt tổng',{amountExVat:12000000},0,1],
 ['Tiền hàng và thuế lệch tổng',{amountExVat:9000000,vatAmount:900000},0,1],
 ['Giá chưa thuế',{amount:10000000,amountExVat:10000000,vatIncluded:false},1000000],
 ['Không ép chuỗi mũ',{amount:'11e6'},0,1],
 ['Chuỗi số cũ',{amount:'11000000',vatRate:'10'},1000000],
 ['VAT vượt ngưỡng lưu trữ',{amount:1e14},0,1],
 ['Đúng ngưỡng',{amount:5000000,paymentMethod:''},0,0,454545],
 ['Sát dưới ngưỡng',{amount:4999999,paymentMethod:''},454545],
 ['Không dùng thuế suất mảng',{vatRate:[10]},0,1],
 ['Không biến VAT trống dạng khoảng trắng thành 0',{vatAmount:' '},0,1]
])
test('46 VAT '+label,()=>{
 const a=fresh();a.getState().vouchers=[bill('A','CK',patch)];
 const t=a.computeTaxSummary();
 assert.deepEqual([t.vatIn,t.invalidCount,t.pendingPaymentVatIn],[vat,invalid,pending]);
 if(!invalid)assert.equal(a.buildVatScheduleRows('IN')[1][12],vat);
});
for(const patch of [{amount:true},{vatAmount:[1000000]},{amountExVat:12000000},{vatRate:[10]},{vatIncluded:'false'}]){
 test('46 Chặn nhập '+JSON.stringify(patch),()=>{
  const a=fresh();assert.equal(a.addVoucher(bill('A','CK',patch)).ok,false);assert.equal(a.getState().vouchers.length,0);
 });
 test('46 Chặn sửa '+JSON.stringify(patch),()=>{
  const a=fresh();a.getState().vouchers=[bill('A','CK')];const old=JSON.stringify(a.getState().vouchers);
  assert.equal(a.updateVoucher('A',patch).ok,false);assert.equal(JSON.stringify(a.getState().vouchers),old);
 });
}
test('46 Bản lỗi không che bản đủ điều kiện cùng số',()=>{
 const a=fresh();a.getState().vouchers=[bill('A','CK',{vatRate:12}),bill('A','CK',{id:'B'})];assert.equal(a.computeTaxSummary().vatIn,1000000);
});
test('46 Bằng chứng mã chứng từ bị loại chỉ trong kỳ',()=>{
 const a=fresh();a.getState().vouchers=[bill('NOW','CK',{amount:true}),bill('PAST','CK',{amount:true,docDate:'2026-11-04'})];
 const t=a.computeTaxCompliance();assert.equal(t.tax.invalidCount,1);assert.match(t.risks.find(r=>r.code==='VAT_INVALID').msg,/NOW/);
});
test('46 Tổng tiền gồm VAT ở cảnh báo và bảng kê',()=>{
 const a=fresh();a.getState().vouchers=[bill('A','TM',{vatIncluded:false,amount:4800000})];
 assert.equal(a.computeTaxCompliance().cashRiskVouchers[0].amount,5280000);
 assert.equal(a.buildVatScheduleRows('IN')[1][9],5280000);
});
test('46 Nhập tay chặn trùng và cho phép khác ký hiệu',()=>{
 const a=fresh(),v=bill('001','CK',{series:'C26TAA',rejectDuplicate:true});
 assert.ok(a.addVoucher(v).ok);
 assert.equal(a.addVoucher({...v,docNo:'1'}).ok,false);
 assert.ok(a.addVoucher({...v,series:'C26TBB'}).ok);
 assert.equal(a.getState().vouchers.length,2);
 assert.equal(a.computeTaxSummary().vatIn,2000000);
});
function envelope47(a,data){return {data,workspaceId:'default',checksum:a.checksumString(JSON.stringify(data))}}
for(const [name,edit] of [
 ['Số dư đầu kỳ',b=>b.accounts[0].openD=2000000],
 ['VAT chuyển kỳ',b=>b.openingVatCredit=100],
 ['Tồn đầu kỳ',b=>b.inventoryItems.push({id:'MAT',openQty:2,openVal:100})],
 ['Ngày Việt Nam',b=>b.bankStatements.push({id:'bank',date:'31-12-2026',amount:100})]
])test('47 Không đổi kỳ khóa qua khôi phục '+name,()=>{
 const a=fresh();ok(a.lockPeriod('2026-12','KTT','Đã kiểm tra dữ liệu'));
 const before=plain(a.getState()), data=plain(before);edit(data);
 assert.equal(a.importJsonBackup(envelope47(a,data)).ok,false);
 assert.deepEqual(plain(a.getState()),before);
});
for(const [name,edit] of [
 ['Khóa null',b=>b.lockedPeriods=[null]],
 ['Khóa trùng',b=>b.lockedPeriods=['2026-12',{period:'2026-12'}]],
 ['Sai tháng',b=>b.lockedPeriods=['2026-13']],
 ['Thiếu chứng từ liên kết',b=>b.journalEntries[0].voucherId='gone'],
 ['Tiền boolean',b=>{b.journalEntries[0].lines[0].debit=true;b.journalEntries[0].lines[1].credit=true}],
 ['Mã bút toán lẫn số và chữ',b=>b.journalEntries.push({...b.journalEntries[0],id:1})],
 ['Số dư dạng chuỗi rỗng',b=>b.accounts[0].openD=' '],
 ['Sai cấu trúc ngân hàng',b=>b.bankAccounts={}],
 ['Sai nhóm logs',b=>b.logs=[null]],
 ['Mã số thuế khác',b=>b.taxCode='0310000002']
])test('47 Từ chối bản sao '+name,()=>{
 const a=fresh();a.getState().taxCode='0310000001';assert.equal(a.saveState(),true);
 const before=plain(a.getState()),b=plain(before);
 b.journalEntries=[{id:'1',date:'2026-12-10',lines:[{account:b.accounts[0].code,debit:1},{account:b.accounts[1].code,credit:1}]}];
 ok(a.importJsonBackup(envelope47(a,b),{validateOnly:true}));edit(b);assert.equal(a.importJsonBackup(envelope47(a,b)).ok,false);assert.deepEqual(plain(a.getState()),before);
});
test('47 Xóa công ty không được vượt khóa kỳ',()=>{
 const a=fresh();ok(a.createWorkspace('CT A'));ok(a.setActivePeriod('2026-12'));ok(a.lockPeriod('2026-12','KTT','Kiểm tra'));
 const id=a.getActiveWorkspaceId();assert.equal(a.deleteWorkspace(id).ok,false);assert.equal(a.getActiveWorkspaceId(),id);
});
test('47 Không mất công ty nếu không lưu được dấu xóa',()=>{
 let ls;const a=fresh(x=>ls=x);ok(a.createWorkspace('CT B'));const id=a.getActiveWorkspaceId();ok(a.switchWorkspace('default'));
 const original=ls.setItem;ls.setItem=(k,v)=>{if(k.includes('ws_tombstones'))throw Error('Quota');original(k,v)};
 assert.equal(a.deleteWorkspace(id).ok,false);assert.ok(a.listWorkspaces().some(w=>w.id===id));
});
test('47 Không ghi đè kho bản sao lỗi',()=>{
 let ls;const a=fresh(x=>ls=x);const k='auditpro_accounting_auto_backups_v1';ls.setItem(k,'{');
 assert.equal(a.createAutoBackup().ok,false);assert.equal(ls.getItem(k),'{');
});
test('47 Lịch sử sửa chứng từ giữ giá trị trước và sau',()=>{
 const a=fresh();a.getState().vouchers=[bill('X','CK')];ok(a.updateVoucher('X',{amount:22000000}));
 const change=a.getState().vouchers[0].history.at(-1);assert.equal(change.changes.amount.before,11000000);assert.equal(change.changes.amount.after,22000000);
});
test('47 Hết dung lượng khi chuyển hồ sơ không tạo công ty rỗng',()=>{
 let ls;const a=fresh(x=>ls=x);const original=ls.setItem;
 ls.setItem=(k,v)=>{if(k==='auditpro_acc_active_ws_v1')throw Error('Quota');original(k,v)};
 assert.equal(a.createWorkspace('CT B').ok,false);assert.equal(a.listWorkspaces().length,1);assert.equal(a.getActiveWorkspaceId(),'default');
});

test('6A • cùng khóa chỉ được phát lại đúng nội dung',()=>{
 const a=fresh(),x={date:'2026-12-01',desc:'Vốn',idempotencyKey:'retry',lines:[{account:'1111',debit:90},{account:'411',credit:90}]};
 ok(a.postJournalEntry(x));
 assert.equal(a.postJournalEntry(x).duplicate,true);
 for(const changes of [{date:'2026-12-02'},{lines:[{account:'1111',debit:91},{account:'411',credit:91}]},{voucherId:'other'}])
   assert.equal(a.postJournalEntry({...x,...changes}).ok,false);
 assert.equal(a.getState().journalEntries.length,1);
});
test('6A • cùng nguồn chứng từ đổi số tiền không được báo đã lưu',()=>{
 const a=fresh(),v={docNo:'HD1',party:'A',docDate:'2026-12-01',type:'PT',amount:100,sourceRef:'doc:01'};
 ok(a.addVoucher(v));assert(a.addVoucher(v).duplicate);
 assert.equal(a.addVoucher({...v,amount:200}).ok,false);
 assert.equal(a.getState().vouchers[0].amount,100);
});
test('6A • hai TK không tồn tại không được báo cân hoặc khóa kỳ',()=>{
 const a=fresh();ok(je(a,'Vốn','1121','411',500));
 a.getState().journalEntries[0].lines.forEach((l,i)=>l.account='88888'+i);
 const fs=a.computeFinancialStatements();
 assert.equal(fs.balancedTB,false);assert.equal(fs.balancedBS,false);
 assert.equal(a.lockPeriod('2026-12','A','Đã soát').ok,false);
});
test('6A • ngày không tồn tại không được tính là sổ hợp lệ',()=>{
 const a=fresh();ok(je(a,'Vốn','1121','411',500));
 a.getState().journalEntries[0].date='2026-02-31';
 assert.equal(a.computeFinancialStatements().balancedTB,false);
});

const traceFixture={assets:629000000,liabilities:64000000,equity:500000000,unclosedProfit:65000000,revenue:100000000,expenses:35000000,netProfit:65000000,cashTotal:495000000,cash111:0,bank112:495000000,ar131:110000000,ap331:54000000};
for(const [metric,expected] of Object.entries(traceFixture))test('6A • truy nguyên trước và sau kết chuyển '+metric,()=>{
 const a=scenario();
 for(const closed of [false,true]){
  if(closed)ok(a.postClosingEntries('2026-12-31'));
  const t=a.reportTrace(metric);
  ok(t);assert.equal(t.diff,0);
  const total=closed&&metric==='equity'?565000000:closed&&metric==='unclosedProfit'?0:expected;
  assert.equal(t.total,total);assert.equal(t.rows.reduce((n,r)=>n+r.delta,0),total);
 }
});
test('6A • đầu sổ, kỳ trước và kỳ hiện tại không cộng trùng',()=>{
 const a=scenario();a.setActivePeriod('2027-01');
 ok(je(a,'Thu', '1121','511',12345,'2027-01-02'));
 assert.equal(a.reportTrace('revenue').total,12345);
 const t=a.reportTrace('bank112');
 assert.equal(t.total,495012345);assert(t.rows.some(x=>x.source==='Trước kỳ'));
 assert.equal(a.reportTrace('__proto__').ok,false);
});
test('6B • tổng công nợ cân nhưng hai khách bị lệch ngược chiều',()=>{
 const a=fresh(),s=a.getState();
 for(const [party,amount] of [['Công ty A',80],['Công ty B',120]]){
  ok(a.postJournalEntry({date:'2026-12-02',desc:party,glInfo:{party},lines:[{account:'131',debit:amount},{account:'511',credit:amount}]}));
  s.arApItems.push({id:party,kind:'AR',party,amount:100,paid:0,dueDate:'2026-12-31'});
 }
 const r=a.reportControls().filter(x=>x.area==='TK 131');
 assert.deepEqual(plain(r.map(x=>x.value)),[20,-20]);assert(r.every(x=>x.status==='Lệch'));
});
test('6B • chi phí khác tháng bàn giao chỉ là giả thuyết',()=>{
 const a=fresh();ok(je(a,'Vốn','1121','411',50000));
 ok(a.postJournalEntry({desc:'Dịch vụ',glInfo:{delivery:'2027-01-01'},date:'2026-12-10',lines:[{account:'6427',debit:1000},{account:'1121',credit:1000}]}));
 const hit=a.runProactiveAuditPipeline().exceptions.find(x=>x.code==='CUTOFF_EXP');
 assert.equal(hit.exposure,1000);assert.equal(hit.rootCauseStatus,'hypothesis');
});
test('6C • liên kết ngân hàng và hóa đơn, loại kỳ khác, tách nhà cung cấp',()=>{
 const a=fresh(),s=a.getState();ok(je(a,'Vốn','1121','411',50000));
 for(const [i,party] of ['A','B','A'].entries()){
  const code='PAY'+i;
  ok(a.postJournalEntry({code,date:'2026-12-05',desc:'Trả '+i,glInfo:{party,invoice:'HD100'},lines:[{account:'331',debit:800},{account:'1121',credit:800}]}));
  s.bankStatements.push({date:'2026-12-05',amount:-800,ref:code,desc:'Trả '+i});
 }
 s.bankStatements.push({date:'2027-01-01',amount:100,ref:'Khác kỳ'});
 const before=JSON.stringify(s),r=a.reportControls();
 assert.equal(r[0].value,'3 / 3');
 const hits=r.filter(x=>x.area==='Chi lặp');
 assert.equal(hits.length,1);assert.equal(hits[0].ref,'PAY0 / PAY2');assert.match(hits[0].subject,/2 khớp/);
 assert.equal(JSON.stringify(s),before);
});
test('6D • sao lưu, thay đổi, khôi phục và truy lại 12 chỉ tiêu',()=>{
 const a=scenario();ok(a.createAutoBackup('Phục hồi'));ok(je(a,'Bổ sung','1121','411',5000));
 ok(a.restoreAutoBackup(0));
 for(const [metric,total] of Object.entries(traceFixture))assert.equal(a.reportTrace(metric).total,total);
});

function checkGl7(items){
 const a=fresh();
 for(const [i,[debit,credit,amount,glInfo,desc]] of items.entries()){
  ok(a.postJournalEntry({code:'GL'+i,date:'2026-12-'+String(i+1).padStart(2,'0'),desc:desc||'Nghiệp vụ '+i,glInfo,
   lines:[{account:debit,debit:amount},{account:credit,credit:amount}]}));
 }
 return a.runProactiveAuditPipeline().exceptions.filter(x=>x.journal);
}
const ref7={invoice:'000007',party:'A',mst:'1234567890',series:'K1'};
const buy7=(m=ref7,n=100)=>['6427','331',n,m];
const pay7=(n,m=ref7)=>['331','1121',n,m];
test('7B • cùng tên khác MST không ghép',()=>assert.equal(checkGl7([buy7(),buy7({...ref7,mst:'2345678901'})]).length,0));
test('7B • khác ký hiệu không ghép',()=>assert.equal(checkGl7([buy7(),buy7({...ref7,series:'K2'})]).length,0));
test('7B • một MST đổi tên, số có số 0 đầu',()=>assert.equal(checkGl7([buy7(),buy7({...ref7,party:'B',invoice:'7'})])[0]?.code,'DUP_INV'));
test('7B • hai khoản trả khác nhau vượt hóa đơn, dừng tại phần vượt',()=>{
 const h=checkGl7([buy7(),pay7(60),pay7(55)]).find(e=>e.code==='AP_OVERPAY');
 assert.equal(h?.exposure,15);assert.deepEqual(plain(h.evidenceRefs),['GL2','GL0','GL1']);
});
test('7B • trả đủ hoặc thiếu căn cứ không báo vượt',()=>{
 for(const a of [[buy7(),pay7(60),pay7(40)],[pay7(60),pay7(55)],[buy7(),pay7(60),pay7(55,{...ref7,series:'K2'})]])
  assert(!checkGl7(a).some(e=>e.code==='AP_OVERPAY'));
});
test('7C • doanh thu đối tác khác không che mất giá vốn chưa ghép',()=>{
 const hits=checkGl7([['131','511',150,ref7],['632','156',100,{...ref7,mst:'2345678901'},'Giá vốn']]);
 assert.equal(hits[0]?.code,'WRONG_COGS');
});
test('7C • không ghép điều chỉnh với hóa đơn phát hành sau',()=>{
 const h=checkGl7([['331','6427',10,{...ref7,invoice:'9',original:'000007'},'Điều chỉnh'],buy7()]);
 assert.equal(h[0]?.code,'ADJ_INV');
});
test('7C • tồn đầu mâu thuẫn phải báo thiếu tin cậy',()=>{
 const h=checkGl7([['156','331',10,{sku:'X',open:20,inQty:1}],['632','156',10,{sku:'X',open:30,outQty:25}]]);
 assert.deepEqual(plain(h.map(x=>x.code)),['STOCK_OPEN_CONFLICT']);
});
test('7C • tồn đầu bằng 0 và không có tồn đầu là hai trạng thái khác nhau',()=>{
 for(const [m,count] of [[{open:0},1],[{},0]])assert.equal(checkGl7([['632','156',10,{sku:'X',...m,outQty:1}]]).length,count);
});

function centBook(){
 const a=fresh();
 ok(je(a,'Bán','1121','511',100.49));ok(je(a,'Chi','6427','1121',30.51));
 ok(je(a,'Thuế','821','3334',4.25));
 return a;
}
test('56 Sổ và truy nguyên không mất phần lẻ',()=>{
 const a=centBook(),f=a.computeFinancialStatements();
 assert.deepEqual([f.revenue,f.expenses,f.netProfit,f.bank112,f.profitBeforeTax],[100.49,34.76,65.73,69.98,69.98]);
 for(const m of ['bank112','netProfit','expenses','revenue','assets','liabilities'])assert.equal(a.reportTrace(m).diff,0,m);
 assert.equal(a.computeTaxCompliance().cit.profitBeforeTax,69.98);
});
test('56 Kết chuyển đúng số lẻ, không làm biến động lãi kỳ',()=>{
 const a=centBook(),r=a.postClosingEntries('2026-12-31');ok(r);assert.equal(r.netProfit,65.73);
 const f=a.computeFinancialStatements();assert.deepEqual([f.equity,f.unclosedProfit,f.netProfit,f.balancedBS],[65.73,0,65.73,true]);
});
test('56 Bảo toàn tiền lẻ qua hai kỳ',()=>{
 const a=fresh();for(const i of [1,2,3])ok(je(a,'Bán '+i,'1121','511',0.49));
 ok(a.setActivePeriod('2027-01'));
 assert.equal(a.computeCashFlowStatement().openingCash,1.47);
});
test('56 Lưu chuyển giữ phần lẻ và khớp tuyệt đối',()=>{
 const c=centBook().computeCashFlowStatement();assert.deepEqual([c.cfo,c.netCashFlow,c.closingCash,c.diff,c.reconciled],[69.98,69.98,69.98,0,true]);
});
test('56 Không báo cân giả khi lệch đầu kỳ 0,01',()=>{
 const a=fresh();a.getState().accounts.find(x=>x.code==='1121').openD=0.01;
 const f=a.computeFinancialStatements();assert.equal(f.balancedTB,false);assert.equal(f.balancedBS,false);
});
test('56 TK 623 khai báo bổ sung không được tính chi phí hai lần',()=>{
 const a=fresh();a.getState().accounts.push({code:'623',group:'6',active:true});
 ok(je(a,'Máy thi công','623','331',300.25));
 assert.equal(a.computeFinancialStatements().expenses,0);ok(a.postCostingTransfer({}));
 assert.equal(a.computeAccountBalances().find(x=>x.code==='154').closeD,300.25);
});
test('56 Chặn bút toán số dương nhỏ hơn đơn vị lưu',()=>assert.equal(je(fresh(),'Sai','1121','511',1e-10).ok,false));
test('56 Không báo cân nếu số dư đầu kỳ hỏng',()=>{
 const a=fresh();a.getState().accounts[0].openD='abc';assert.equal(a.computeFinancialStatements().balancedTB,false);
});
test('56 Không bỏ qua số dư trực tiếp ở TK doanh thu cha',()=>{
 const a=fresh();ok(je(a,'Bán','1121','511',800));ok(je(a,'Chi','6427','1121',50));
 a.getState().accounts.push({code:'5111',group:'5',active:true});
 assert.equal(a.postClosingEntries('2026-12-31').ok,false);assert.equal(a.getState().journalEntries.length,2);
});
test('56 Dữ liệu dòng hỏng phải trả cảnh báo thay vì văng lỗi',()=>{
 const a=fresh();a.getState().journalEntries.push({code:'XX',date:'2026-12-01',lines:{}});
 assert.equal(a.computeFinancialStatements().balancedTB,false);
});
test('56 Giá thành đi thẳng từ 154 sang 632 phải vào KQKD',()=>{
 const a=fresh();ok(je(a,'Sản xuất','154','331',150));ok(a.postCostingTransfer({targetAcc:'632',finishedCost:150}));
 assert.equal(a.computeFinancialStatements().expenses,150);assert.equal(a.reportTrace('netProfit').total,-150);
});
test('56 Đảo bút toán chuyển 154 sang 632 không làm tăng lãi',()=>{
 const a=fresh();ok(je(a,'Sản xuất','154','331',150));ok(a.postCostingTransfer({targetAcc:'632',finishedCost:150}));
 ok(a.reverseJournalEntry(a.getState().journalEntries[0].id,'Đảo giá thành','KT','2026-12-31'));
 assert.equal(a.computeFinancialStatements().expenses,0);
});
test('56 Không bỏ chênh lệch 0,01 giữa phải thu và GL',()=>{
 const a=fresh();ok(je(a,'Thiếu chi tiết','131','511',0.01));assert.equal(a.crossCheckSubledgers().mismatches[0]?.diff,-0.01);
});
test('56 Báo cáo ký và soát xét giữ số tiền gốc',()=>{
 const a=centBook(),r=a.buildLiveSignableReportData();assert.equal(r.summary.netProfit,65.73);assert.equal(r.summary.totalPerD,135.25);
 assert.equal(a.auditTrialBalance().issues.length,0);assert.equal(a.computeFinancialNotes().profitBeforeTax,69.98);
});
test('56 Thuế GTGT khi mua máy đi cùng tiền chi đầu tư',()=>{
 const a=fresh();ok(a.postJournalEntry({date:'2026-12-10',desc:'Mua máy',lines:[{account:'211',debit:100},{account:'1331',debit:10},{account:'1121',credit:110}]}));
 const c=a.computeCashFlowStatement();assert.deepEqual([c.cfo,c.cfi,c.cff],[0,-110,0]);
});
test('56 Cấm kết chuyển khi thiếu đối ứng số dư đầu kỳ',()=>{
 const a=fresh();a.getState().accounts.find(x=>x.code==='511').openC=500;assert.equal(a.postClosingEntries().ok,false);
});
test('56 Kết chuyển 911 không để lại lần ghi trung gian',()=>{
 let ls;const a=fresh(x=>ls=x);ok(je(a,'Bán','1121','511',100));ok(je(a,'Chi','6427','1121',30));
 const counts=[],set=ls.setItem;
 ls.setItem=(k,v)=>{if(k==='auditpro_accounting_v1')counts.push(JSON.parse(v).journalEntries.length);set(k,v)};
 ok(a.postClosingEntries());assert.deepEqual(counts,[2,5]);
});
test('56 Kết chuyển 154 hết dung lượng không ghi dở dang',()=>{
 let ls;const a=fresh(x=>ls=x);ok(je(a,'Sản xuất','621','331',150));const set=ls.setItem;
 ls.setItem=(k,v)=>{if(k==='auditpro_accounting_v1'&&JSON.parse(v).journalEntries.length>=3)throw Error('quota');set(k,v)};
 assert.equal(a.postCostingTransfer({finishedCost:150,targetAcc:'632'}).ok,false);
 assert.equal(a.getState().journalEntries.length,1);assert.equal(JSON.parse(ls.getItem('auditpro_accounting_v1')).journalEntries.length,1);
});
test('56 Chỉ chuyển chi phí đến đúng ngày đã chọn',()=>{
 const a=fresh();ok(je(a,'Trước','621','331',150));ok(je(a,'Sau','621','331',300,'2026-12-24'));
 const r=a.postCostingTransfer({date:'2026-12-15'});ok(r);assert.equal(r.transferredTo154,150);
});
test('56 Trợ lý phải thấy lỗi dòng hỏng',()=>{
 const a=fresh();a.getState().journalEntries.push({code:'L1',date:'2026-12-10',lines:{}});
 assert(a.runProactiveAuditPipeline().exceptions.some(e=>e.code==='LEDGER_INTEGRITY'));
});

test('GĐ10 • số vượt cập nhật đến lần trả cuối, đủ chứng cứ',()=>{
 const cases=checkGl7([buy7(),pay7(60),pay7(55),pay7(20)]).filter(x=>x.code==='AP_OVERPAY');
 assert.equal(cases.length,1);
 assert.equal(cases[0].exposure,35);
 assert.deepEqual(plain(cases[0].evidenceRefs),['GL3','GL0','GL1','GL2']);
});
test('GĐ10 • không làm mất nguồn khi trả trên tám lần',()=>{
 const h=checkGl7([buy7(),...Array.from({length:11},()=>pay7(10))]).find(x=>x.code==='AP_OVERPAY');
 assert.equal(h.evidenceRefs.length,12);
});
test('GĐ10 • cùng số nhưng khác nhà cung cấp và đợt thanh toán hợp lệ',()=>{
 const x=checkGl7([buy7(),[...pay7(50),'Trả đợt 1'],[...pay7(50),'Trả đợt 2'],buy7({...ref7,mst:'1234567099'})]);
 assert.equal(x.filter(e=>['DOUBLE_PAY_NEG_AP','DUP_INV','AP_OVERPAY'].includes(e.code)).length,0);
});
test('GĐ10 • nguồn kiểm toán vắng mặt không phải bằng chứng sai tiền',()=>{
 const a=fresh();
 const v=a.addVoucher({docNo:'HD012',type:'Hóa đơn đầu vào',amount:1100000,party:'A',docDate:'2026-12-01',vatRate:10,sourceRef:'audit:doc12'});
 ok(v);
 const h=a.runProactiveAuditPipeline().exceptions.find(e=>e.code==='AUDIT_SOURCE_GAP');
 assert.equal(h.exposure,0);
 assert.equal(h.assessment,'Thiếu hoặc lỗi dữ liệu');
 assert.equal(h.voucherId,v.voucher.id);
});
test('GĐ10 • cùng số và số tiền nhưng thiếu ký hiệu phải xác minh',()=>{
 const m={invoice:'H05',party:'A'};
 const h=checkGl7([buy7(m),buy7(m)]).find(e=>e.code==='DUP_INV');
 assert.equal(h.incompleteIdentity,true);
 assert.equal(h.rootCauseStatus,'hypothesis');
});

test('G12 ứng trước không làm âm tài sản hoặc nợ, truy vết đủ',()=>{
 const a=fresh();
 ok(je(a,'Khách chuyển trước','1121','131',12500000));
 ok(je(a,'Ứng trước người bán','331','1121',3000000));
 const f=a.computeFinancialStatements();
 assert.deepEqual([f.assets,f.liabilities,f.balancedBS],[12500000,12500000,true]);
 assert.deepEqual([f.customerAdvances,f.supplierAdvances],[12500000,3000000]);
 const n=a.computeFinancialNotes();
 assert.deepEqual([n.ar131,n.ap331,n.customerAdvances,n.supplierAdvances],[0,0,12500000,3000000]);
 assert.match(n.sections[2].details,/Khách trả trước/);
 for(const k of ['assets','liabilities'])assert.equal(a.reportTrace(k).diff,0);
});
test('G12 dư đầu sổ, khấu hao lũy kế và trả bớt ứng trước',()=>{
 const a=fresh(),s=a.getState(),set=(code,d,c)=>Object.assign(s.accounts.find(x=>x.code===code),{openD:d,openC:c});
 set('1121',120,0);set('131',0,100);set('214',0,20);
 ok(je(a,'Bán','131','511',75));
 const f=a.computeFinancialStatements();
 assert.deepEqual([f.assets,f.liabilities,f.unclosedProfit],[100,25,75]);
 for(const k of ['assets','liabilities'])assert.equal(a.reportTrace(k).diff,0);
});
for(const x of [' ',true,[],[0],1.5,'1e6']){
 test('G12 doanh thu năm trước không hợp lệ '+JSON.stringify(x),()=>{
  const a=fresh();a.getState().taxPolicy.prevYearRevenue=x;
  const t=a.computeTaxCompliance();
  assert.equal(t.cit.hasPrevYearRevenue,false);
  assert.equal(t.cit.citRatePct,20);
  assert.ok(t.risks.some(r=>r.code==='CIT_INVALID_POLICY'));
 });
}
test('G12 TNDN 50 × 29% làm tròn 15, nhãn ghi rõ cấu hình',()=>{
 const a=fresh();ok(je(a,'Bán','1121','511',50));
 a.getState().taxPolicy={citRateOverride:true,citRatePct:29};
 const t=a.computeTaxCompliance().cit;
 assert.equal(t.citBeforeReduction,15);
 assert.match(t.citTierLabel,/cấu hình/);
});
test('G12 bỏ mức ép tay cũ đã tắt và doanh thu sai năm',()=>{
 const a=fresh();a.getState().taxPolicy={citRateOverride:false,citRatePct:15,prevYearRevenue:0,prevRevenueYear:2024};
 assert.equal(a.computeTaxCompliance().cit.citRatePct,20);
});
test('G12 GTGT giữ mã KCT, KKKNT và phân biệt 0%',()=>{
 const a=fresh();a.getState().vouchers=[bill('A','TM',{vatCode:'KCT',vatRate:0}),bill('B','TM',{vatRate:'KKKNT'}),bill('C','TM',{vatRate:0})];
 const t=a.computeTaxSummary();
 assert.deepEqual([t.invalidCount,t.nonDeductibleCashCount,t.vatIn],[0,0,0]);
 assert.deepEqual(plain(a.buildVatScheduleRows('IN').slice(1).map(x=>x[10])),['KCT','KKKNT',0]);
});
test('G12 không khấu trừ VAT ghi dương trên chứng từ 0% hoặc KCT',()=>{
 const a=fresh();a.getState().vouchers=[bill('A','CK',{vatCode:'KCT',vatAmount:100}),bill('B','CK',{vatRate:0,vatAmount:500})];
 const t=a.computeTaxSummary();
 assert.deepEqual([t.invalidCount,t.vatIn],[2,0]);
});
test('G12 cấu hình riêng từng năm và bảo vệ chính sách trong bản sao',()=>{
 const a=fresh(),s=a.getState();
 s.taxPolicy.byYear={2026:{prevRevenueYear:2025,prevYearRevenue:3000000000},2027:{prevRevenueYear:2026,prevYearRevenue:3000000001}};
 assert.equal(a.computeTaxCompliance().cit.citRatePct,15);
 ok(a.setActivePeriod('2027-01'));
 assert.equal(a.computeTaxCompliance().cit.citRatePct,17);
 a.getState().lockedPeriods=['2026-12'];
 const data=plain(a.getState());
 data.taxPolicy.byYear[2026].prevYearRevenue=0;
 const result=a.importJsonBackup({data},{validateOnly:true,allowMissingChecksum:true});
 assert.equal(result.ok,false);assert.match(result.error,/khóa/);
});

test('12.63 Xuất hết đích danh không để treo giá trị hoặc ghi nhầm giá vốn',()=>{
 const a=fresh(),s=a.getState();
 s.invMethod='SPECIFIC';
 s.inventoryItems=[{id:'item',code:'SP',openQty:0,openVal:0}];
 const input={itemCode:'SP',qty:10,date:'2026-12-01',unitCost:100000};
 ok(a.recordInventoryTxn({...input,kind:'IN'}));
 for(const unitCost of [90000,110000]){
   const result=a.recordInventoryTxn({...input,kind:'OUT',unitCost});
   assert.equal(result.ok,false);
   assert.equal(s.journalEntries.length,1);
   assert.equal(s.inventoryTxns.length,1);
   assert.equal(a.computeInventorySummary()[0].value,1000000);
 }
 ok(a.recordInventoryTxn({...input,kind:'OUT'}));
 assert.equal(a.computeInventorySummary()[0].value,0);
 assert.equal(s.journalEntries.length,2);
});
test('12.63 Dữ liệu cũ còn tiền khi hết lượng, nhập sai giá và phiếu hủy',()=>{
 const a=fresh(),s=a.getState();
 s.inventoryItems=[{id:'x',code:'X',openQty:10,openVal:1000000}];
 const row={itemId:'x',qty:10,dir:'OUT',date:'2026-12-03',unitCost:90000};
 s.invMethod='SPECIFIC';s.inventoryTxns=[row];
 assert.equal(a.computeInventorySummary()[0].invalidTxns,1);
 assert.match(a.queryAiLocal('tồn kho').text,/kiểm tra dữ liệu: 1/);
 s.inventoryTxns=[{...row,dir:'IN',unitCost:'sai'}];
 assert.equal(a.computeInventorySummary()[0].invalidTxns,1);
 s.inventoryTxns=[{...row,voided:true}];
 ok(a.recordInventoryTxn({itemCode:'X',kind:'OUT',qty:10,date:'2026-12-05',unitCost:100000}));
});
test('12.63 Giữ lượng lẻ qua ba phương pháp',()=>{
 for(const method of ['AVG','FIFO','SPECIFIC']){
  const a=fresh(),s=a.getState();s.invMethod=method;
  s.inventoryItems=[{id:'item',code:'SP',openQty:0,openVal:0}];
  const input={itemCode:'SP',qty:0.001,date:'2026-12-01',unitCost:1000000};
  ok(a.recordInventoryTxn({...input,kind:'IN'}));
  assert.equal(a.computeInventorySummary()[0].qty,0.001);
  ok(a.recordInventoryTxn({...input,kind:'OUT'}));
  assert.equal(a.computeInventorySummary()[0].qty,0);
 }
});

test('12.66 · hóa đơn thiếu, tương lai, trùng cùng năm không vào sổ',()=>{
 const a=fresh(),v={docNo:'001',type:'Hóa đơn đầu vào',party:'An',amount:1100000,docDate:'2024-03-01',vatRate:10};
 for(const change of [{party:' '},{docDate:'2099-01-01'},{postDate:'2099-01-01'}])
   assert.equal(a.addVoucher({...v,...change}).ok,false);
 assert.equal(a.getState().vouchers.length,0);
 ok(a.addVoucher(v));
 assert.equal(a.addVoucher({...v,docNo:'1',docDate:'2024-03-02'}).ok,false);
 ok(a.addVoucher({...v,series:'C24TAA'}));
 assert.equal(a.getState().vouchers.length,2);
});
test('12.66 · trần tháng BHXH, BHYT và BHTN vùng I theo kỳ',()=>{
 const a=fresh();
 for(const [date,bb,tn] of [['2023-06-30',29800000,93600000],['2023-07-01',36000000,93600000],['2024-06-30',36000000,93600000],['2024-07-01',46800000,99200000],['2026-06-30',46800000,106200000],['2026-07-01',50600000,106200000]]){
   const r=a.computePayroll(120000000,0,0,0,date);
   assert.deepEqual([r.baseBB,r.baseTN,r.empIns],[bb,tn,bb*95/1000+tn/100]);
 }
});
test('12.66 · trọng yếu thiếu cơ sở hoặc sai tỷ lệ không dùng số mặc định',()=>{
 const a=fresh();
 const m=a.computeMateriality('revenue',-5,75);
 assert.equal(m.overall,null);assert.match(m.warning,/cơ sở/);assert.match(m.warning,/20%/);
 assert.equal(a.computeMateriality('profit',5,99).performance,null);
});
test('12.74 · nhập GL chặn khác MSTCongTy ngay cả khi sổ rỗng',()=>{
 const a=fresh();
 const s=a.getState();
 s.taxCode='0309999999';
 const csv=[
   'MaBT,Ngay,DienGiai,TKNo,TKCo,SoTien,MSTCongTy',
   'BT001,2026-12-01,Test khac MST,1111,5111,1000000,0101234567'
 ].join('\n');
 const r=a.importBulkJournalCsv(csv);
 assert.equal(r.added,0);
 assert.match(r.errors[0].errors.join(' '),/Khác MST/);
 assert.equal(s.journalEntries.length,0);
});
test('12.74 · nhập GL chặn quyền VIEWER/READONLY không phân biệt hoa thường',()=>{
 const mem=new Map();
 const window={
   localStorage:{getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,String(v)),removeItem:k=>mem.delete(k),key:i=>[...mem.keys()][i]??null,get length(){return mem.size;}},
   getCloudSession:()=>({user:{role:'VIEWER'}})
 };
 const ctx={window,localStorage:window.localStorage,console};
 vm.createContext(ctx);vm.runInContext(source,ctx);
 const a=window.AccountingPro;
 assert.equal(a.setActivePeriod('2026-12').ok,true);
 a.getState().taxCode='0309999999';
 const csv=[
   'MaBT,Ngay,DienGiai,TKNo,TKCo,SoTien,MSTCongTy',
   'BT002,2026-12-01,Test readonly,1111,511,1000000,0309999999'
 ].join('\n');
 const r=a.importBulkJournalCsv(csv);
 assert.equal(r.added,0);
 assert.match(r.errors[0].errors.join(' '),/chỉ đọc/i);
});
test('12.75 · NON_DEDUCT_EXP bắt phạt chậm nộp thuế/BHXH/chậm kê khai và loại trừ hoàn phạt',()=>{
 const mem=new Map();
 const window={localStorage:{getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,String(v)),removeItem:k=>mem.delete(k),key:i=>[...mem.keys()][i]??null,get length(){return mem.size;}}};
 const ctx={window,localStorage:window.localStorage,console};
 vm.createContext(ctx);vm.runInContext(source,ctx);
 const a=window.AccountingPro;
 assert.equal(a.setActivePeriod('2026-12').ok,true);
 for(const [code,date,desc,amt] of [
   ['P1','2026-12-01','Tiền phạt chậm nộp thuế GTGT',1500000],
   ['P2','2026-12-02','Tiền chậm nộp bảo hiểm xã hội',2000000],
   ['P3','2026-12-03','Phạt chậm kê khai thuế TNDN',3000000],
   ['OK1','2026-12-04','Hoàn tiền chậm nộp thuế GTGT',1000000]
 ]) assert.equal(a.postJournalEntry({code,date,desc,lines:[{account:'6428',debit:amt,credit:0},{account:'1121',debit:0,credit:amt}]}).ok,true);
 const hits=a.runProactiveAuditPipeline().exceptions.filter(h=>h.code==='NON_DEDUCT_EXP').map(h=>h.journal).sort();
 assert.equal(JSON.stringify(hits),JSON.stringify(['P1','P2','P3']));
});
test('12.75 · WRONG_NATURE bắt Nợ 511 và Có 642 bất thường nhưng bỏ qua kết chuyển 911',()=>{
 const mem=new Map();
 const window={localStorage:{getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,String(v)),removeItem:k=>mem.delete(k),key:i=>[...mem.keys()][i]??null,get length(){return mem.size;}}};
 const ctx={window,localStorage:window.localStorage,console};
 vm.createContext(ctx);vm.runInContext(source,ctx);
 const a=window.AccountingPro;
 assert.equal(a.setActivePeriod('2026-12').ok,true);
 assert.equal(a.postJournalEntry({code:'WN1',date:'2026-12-05',desc:'Hạch toán điều chỉnh doanh thu kỳ này',lines:[{account:'511',debit:5000000,credit:0},{account:'131',debit:0,credit:5000000}]}).ok,true);
 assert.equal(a.postJournalEntry({code:'WN2',date:'2026-12-06',desc:'Bút toán ghi giảm chi phí quản lý',lines:[{account:'1121',debit:4000000,credit:0},{account:'6427',debit:0,credit:4000000}]}).ok,true);
 assert.equal(a.postJournalEntry({code:'KC1',date:'2026-12-31',desc:'Kết chuyển doanh thu cuối kỳ',lines:[{account:'511',debit:50000000,credit:0},{account:'911',debit:0,credit:50000000}]}).ok,true);
 assert.equal(a.postJournalEntry({code:'KC2',date:'2026-12-31',desc:'Kết chuyển chi phí quản lý',lines:[{account:'911',debit:12000000,credit:0},{account:'6427',debit:0,credit:12000000}]}).ok,true);
 const hits=a.runProactiveAuditPipeline().exceptions.filter(h=>h.code==='WRONG_NATURE').map(h=>h.journal).sort();
 assert.equal(JSON.stringify(hits),JSON.stringify(['WN1','WN2']));
});

// Smart Scan · hồi quy 30/12/2026: chiều mua/bán, trích xuất trường, định khoản không nhầm từ bỏ dấu.
{
  const mem={},ctx={console,localStorage:{getItem:k=>mem[k]??null,setItem:(k,v)=>{mem[k]=String(v);},removeItem:k=>{delete mem[k];}},setTimeout,clearTimeout,crypto:globalThis.crypto};
  ctx.window=ctx;vm.createContext(ctx);
  vm.runInContext(inputSource+readFileSync(new URL('./smart-scan-accounting.js',import.meta.url),'utf8'),ctx);
  const S=ctx.SmartScanAccounting;
  const inv=['HÓA ĐƠN GIÁ TRỊ GIA TĂNG','Mẫu số: 1','Ký hiệu: 1C26TAA','Đơn vị bán hàng (Seller): CÔNG TY ABC','Mã số thuế (Tax code): 0100109106','Số (No.): 123',
    'Ngày (Date) 15 tháng (month) 12 năm (year) 2026','Tên đơn vị: CÔNG TY XYZ','Mã số thuế: 0300588569','Tổng tiền hàng: 1.000.000','Thuế suất GTGT: 8%','Tiền thuế GTGT: 80.000',
    'Tổng cộng tiền thanh toán (Total payment): 1.080.000'].join('\n');
  test('Smart Scan · chưa khai MST công ty thì không tự coi là hóa đơn đầu ra',()=>{
    const c=S.classifyDocument(inv);assert.equal(c.primary.id,'vat_in');assert.equal(c.needsUserConfirmation,true);
  });
  test('Smart Scan · MST công ty quyết định mua/bán',()=>{
    for(const [mst,id] of [['0300588569','vat_in'],['0100109106','vat_out']]){
      S.getStore().settings.companyMst=mst;
      const c=S.classifyDocument(inv);assert.equal(c.primary.id,id);assert.equal(c.needsUserConfirmation,false);
    }
    S.getStore().settings.companyMst='';
  });
  test('Smart Scan · không đảo bên bán, không cắt số, không xác nhận hai nguồn trống',()=>{
    const text=inv.replace('Đơn vị bán hàng (Seller):','Người bán\nTên đơn vị:').replace('Tên đơn vị: CÔNG TY XYZ','Người mua: CÔNG TY XYZ');
    const fields=S.extractStructuredData(text,'vat_in',[]).fields;
    assert.deepEqual([fields.sellerMst.value,fields.buyerMst.value],['0100109106','0300588569']);
    const long=inv.replace('Số (No.): 123','Số hóa đơn: 123456789012345678901');
    assert.equal(S.extractStructuredData(long,'vat_in',[]).fields.docNo.value,'');
    const rec=S.newScanRecord('test');
    rec.localOcrText='?';rec.aiOcrText='?';
    S.runAnalysisPipeline(rec,'?',[],'manual');
    assert.equal(rec.hybridConsensus,false);
    assert.ok(!S.validateOcrQuality(rec).checks.some(c=>c.id===16&&c.status==='pass'));
  });
  test('Smart Scan · đọc mẫu song ngữ, không lấy Mẫu số làm số hóa đơn',()=>{
    const f=S.extractStructuredData(inv,'vat_in',[]).fields;
    assert.deepEqual(['docNo','docDate','buyerName','buyerMst','total'].map(k=>f[k].value),['123','2026-12-15','CÔNG TY XYZ','0300588569','1080000']);
  });
  test('Smart Scan · thuế ≠ thuê, số lượng ≠ lương, chi phí ≠ phí ngân hàng',()=>{
    const v=x=>({value:String(x),confidence:99});
    const debit=(docTypeId,rawText)=>S.suggestAccountingEntry({docTypeId,rawText,fields:{total:v(1080000),...(docTypeId==='vat_in'?{subtotal:v(1000000),vatAmount:v(80000),vatRate:v(8)}:{})}}).debitAccount;
    assert.equal(debit('vat_in','Hàng hóa nhập kho. Mã số thuế. Thuế suất'),'156');
    assert.equal(debit('payment','Mua vật tư, số lượng 10'),'331');
    assert.equal(debit('payment','Trả lương tháng 12'),'334');
    assert.equal(debit('payment_order','Thanh toán chi phí vận chuyển'),'331');
    assert.equal(debit('payment_order','Phí chuyển tiền'),'6427');
  });
}

test('GTGT · ngưỡng theo ngày, gộp sau khử trùng, chuyển kỳ và bảng kê',()=>{
  const a=fresh();
  const input=(day,id,amount)=>bill(id,'TM',{docDate:day,amount});
  const rows=[input('2025-06-30','1',11000000),input('2025-07-01','2',3300000),
    input('2025-07-01','3',3300000),input('2025-07-01','03',3300000)];
  a.getState().vouchers=rows;
  ok(a.setActivePeriod('2025-06'));
  const june=a.computeTaxSummary();
  assert.deepEqual([june.vatIn,june.nonDeductibleCashVatIn,june.vatCredit],[1000000,0,1000000]);
  assert.equal(a.computeTaxCompliance().nonCashThreshold,20000000);
  assert.equal(a.buildVatScheduleRows('IN')[1][12],1000000);
  ok(a.setActivePeriod('2025-07'));
  const july=a.computeTaxSummary();
  assert.deepEqual([july.vatIn,july.nonDeductibleCashVatIn,july.openingVatCredit,july.vatCredit],[0,600000,1000000,1000000]);
  assert.equal(a.computeTaxCompliance().nonCashThreshold,5000000);
  assert.equal(a.buildVatScheduleRows('IN').slice(1).reduce((n,row)=>n+row[12],0),0);
  assert.equal(a.computeTaxCompliance().vatAtRisk,600000);
});

test('Smart Scan · ghép theo số chuẩn, giữ nguyên bản gốc và giải thích khi chưa ghép',()=>{
  const mem=new Map(),ctx={console,localStorage:{getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v),removeItem:k=>mem.delete(k)},setTimeout,clearTimeout,crypto:globalThis.crypto};
  ctx.window=ctx;vm.createContext(ctx);
  vm.runInContext(source+'\n'+readFileSync(new URL('./smart-scan-accounting.js',import.meta.url),'utf8'),ctx);
  const S=ctx.SmartScanAccounting,A=ctx.AccountingPro;
  A.setActivePeriod('2026-12');
  const store=S.getStore(),seller='0100109106',buyer='0300588569';
  store.settings.mstByProfile.default=buyer;
  const make=(id,docTypeId,data,rawText='')=>({...S.newScanRecord(id),id,docTypeId,batchSource:true,rawText,
    fields:Object.fromEntries(Object.entries({docDate:'2026-12-05',total:'1100000',...data}).map(([k,value])=>[k,{value,confidence:99}]))});
  const bill=(id,no,series='C26TAA')=>make(id,'vat_in',{docNo:no,sellerMst:seller,buyerMst:buyer,series});
  const pay=(data,body)=>make('P','payment_order',{docNo:'UNC1',partnerTax:seller,...data},body);
  const read=(...items)=>{store.records=items;return S.readCases()};
  const root=bill('A','0000123'),payment=pay({invoiceRef:'123'});
  let set=read(root,payment);
  assert.equal(set.groups[0].docs.length,2);
  assert.equal(root.fields.docNo.value,'0000123');
  assert.equal(payment.fields.invoiceRef.value,'123');
  assert.ok(set.groups[0].docs.includes(payment));
  assert.equal(root.linkedJournalId||'', '');
  set=read(root,bill('B','123','C26TBB'),payment);
  assert.equal(set.unmatched.length,1);
  assert.match(set.reasons.get('P'),/nhiều hóa đơn/i);
  set=read(root,pay({invoiceRef:'0000123',partnerTax:'0101234567'}));
  assert.equal(set.unmatched.length,1);assert.match(set.reasons.get('P'),/MST/);
  set=read(root,pay({}));
  assert.equal(set.unmatched.length,1);assert.equal(set.options.get('P').length,1);
  assert.match(set.options.get('P')[0],/MST.*tiền/i);
  set=read(root,bill('B','124'),pay({invoiceRef:'123',total:'2200000'},'Thanh toán HĐ số 123 và 000124'));
  assert.equal(set.unmatched.length,1);
  assert.match(set.allocations.get('P'),/Khớp tổng/);
  set=read(root,pay({invoiceRef:'123',total:'2200000'},'Thanh toán HĐ số 123 và 000124'));
  assert.match(set.allocations.get('P'),/124/);
  set=read(root,bill('C','123'));
  assert.ok(set.cases.every(c=>c.issues.some(i=>i.field==='Nghi trùng hóa đơn')));
  const other=bill('D','123','C26TBB');
  assert.equal(S.detectDuplicates(root,[other])[0].severity,'soft');
  assert.equal(S.detectDuplicates(root,[bill('C','123','1C26TAA')])[0].severity,'hard');
  const second=bill('B','124');
  const multi=pay({invoiceRef:'123',total:'2200000'},'Hoá đơn số 123, 124');
  const single={...payment,id:'Q'};
  for(const batch of [[root,second,single,multi],[multi,single,second,root]]){
    set=read(...batch);
    assert.match(set.allocations.get('P'),/đã có giao dịch/);
    assert.doesNotMatch(set.allocations.get('P'),/Dự kiến/);
  }
  set=read(root,pay({invoiceRef:'000000123'}));
  assert.equal(set.unmatched.length,1);
  assert.equal(set.options.size,0);
  set=read(root,pay({invoiceRef:'123'},'Số hóa đơn: 124'));
  assert.match(set.reasons.get('P'),/khác nội dung/);
  set=read(root,pay({docDate:'2026-11-01'}));
  assert.equal(set.options.size,0);
  const cash=(id,no)=>{const r=bill(id,no);r.fields.paymentMethod={value:'Tiền mặt'};r.fields.total={value:'3000000'};return r};
  const warned=items=>read(...items).cases.some(c=>c.issues.some(i=>i.field==='Rủi ro thanh toán tiền mặt'));
  assert.equal(warned([cash('A','123'),cash('B','000123')]),false);
  assert.equal(warned([cash('A','123'),cash('B','124')]),true);
  const legs=['P1','P2','B1','B2'].map(id=>make(id,id[0]==='P'?'payment_order':'bank_statement',
    {docNo:id,invoiceRef:'123',partnerTax:seller,total:'550000'}));
  const checkLegs=()=>read(root,...legs).cases[0].issues.map(i=>i.field);
  let fields=checkLegs();
  assert.ok(fields.includes('Trùng số tiền từng phần'));
  assert.ok(!fields.includes('Sao kê không khớp lần thanh toán'));
  legs[3].fields.total.value='450000';
  fields=checkLegs();
  assert.ok(fields.includes('Sao kê không khớp lần thanh toán'));
  assert.ok(fields.includes('Thiếu dòng sao kê'));
  assert.equal(A.getState().journalEntries.length,0);
});

test('12.81 · sổ, mua bán, máy tính, lương và dự phóng dùng cùng phép tính',()=>{
  const a=fresh(),ctx={};
  vm.runInNewContext(inputSource+readFileSync(new URL('./expert-library.js',import.meta.url),'utf8'),ctx);
  const lib=ctx.AuditProLibrary;
  for(const [amount,vatRate,isGross,tax] of [[1100000,10,true,100000],[5500,.7,false,39],[1004,60,true,377]]){
    const opts={amount,vatRate,isGross};
    for(const j of [a.buildSaleJournalLines(opts),a.buildPurchaseJournalLines(opts)]){
      assert.equal(j.vatAmt,tax);
      assert.equal(j.lines.reduce((s,l)=>s+l.debit-l.credit,0),0);
    }
    if(isGross)assert.equal(lib.calcVat(amount,vatRate).vat,tax);
    a.getState().vouchers=[{type:'Hóa đơn đầu ra',amount,vatRate,vatIncluded:isGross,docDate:'2026-12-15'}];
    assert.equal(a.computeTaxSummary().vatOut,tax);
  }
  assert.throws(()=>a.buildPurchaseJournalLines({amount:500,vatRate:''}));
  for(const [income,tax] of [[15500000,0],[25500000,500000],[45500000,2500000],
    [75500000,8500000],[115500000,20500000],[116500000,20850000]]){
    const p=a.computePayroll(0,0,income,0,'2026-12-01');
    assert.equal(p.pit,tax);
    assert.equal(lib.calcPit2026(income,0,0).tax,tax);
  }
  assert.equal(a.computePayroll(0,0,16000000,0,'2025-12-01').pit,250000);
  assert.equal(a.projectMisstatement(-7,10,45).signedProjected,-32);
  assert.equal(a.projectMisstatement(1e12,1,1e12).ok,false);
});

test('12.83 · cùng chính sách TNDN và cùng kết quả theo kỳ',()=>{
  const a=fresh(),ctx={};
  vm.runInNewContext(inputSource+readFileSync(new URL('./expert-library.js',import.meta.url),'utf8'),ctx);
  for(const [year,rev,expected] of [[2024,2e9,20],[2025,2e9,15],[2026,1e9,0],[2026,1e9+1,15],[2026,3e9+1,17],[2026,5e10+1,20]]){
    ok(a.setActivePeriod(year+'-12'));
    a.getState().taxPolicy={prevYearRevenue:rev};
    assert.equal(a.computeTaxCompliance().cit.citRatePct,expected);
    assert.equal(ctx.AuditProLibrary.citRate(rev,year),expected);
  }
  const input=vm.runInNewContext(inputSource+'\nAuditInput');
  for(const whole of [true,false])assert.equal(input.corporateTax(1e9,1e10,2026,{prevYearRevenue:2e9},whole).estimatedCit,whole?105000000:150000000);
});

test('12.83 · khấu hao và TK 242 không mất phần dư',()=>{
  const a=fresh(),ctx={};
  vm.runInNewContext(inputSource+readFileSync(new URL('./expert-library.js',import.meta.url),'utf8'),ctx);
  const asset={cost:1050000,salvage:50000,lifeMonths:36,accumulated:0};
  const quote=ctx.AuditProLibrary.calcDepreciation(asset.cost,asset.salvage,3);
  const plan=a.allocatePrepaid242(1000000,36,'2026-12');
  assert.equal(quote.monthly,27777);assert.equal(quote.last,27805);
  for(const row of plan.rows){
    const charge=a.computeMonthlyDepreciation(asset);
    assert.equal(charge,row.amount);
    asset.accumulated+=charge;
  }
  assert.equal(asset.accumulated,1000000);
  assert.equal(a.computeMonthlyDepreciation(asset),0);
  assert.equal(plan.rows.at(-1).remain,0);
  for(const x of [100.5,'',true,'1e3'])assert.equal(a.allocatePrepaid242(x,3,'2026-12').ok,false);
});

test('12.83 · giá vốn mô phỏng khớp nhập xuất thực tế',()=>{
  const input=vm.runInNewContext(inputSource+'\nAuditInput');
  for(const [method,cost] of [['FIFO',1240000],['AVG',1320000]]){
    const a=fresh(),s=a.getState();s.invMethod=method;
    s.inventoryItems=[{id:'I',code:'I',openQty:0,openVal:0}];
    const layers=[[10,100000],[10,120000]];
    for(const [qty,unitCost] of layers)ok(a.recordInventoryTxn({date:'2026-12-01',itemCode:'I',kind:'IN',qty,unitCost}));
    const q=input.stockQuote(layers,12,method);
    assert.equal(q.cost,cost);
    ok(a.recordInventoryTxn({date:'2026-12-02',itemCode:'I',kind:'OUT',qty:12}));
    const r=a.computeInventorySummary()[0];
    assert.equal(r.qty,8);assert.equal(r.value,q.remainValue);assert.equal(r.value+cost,2200000);
    assert.ok(input.stockQuote(layers,21,method).error);
    assert.equal(input.stockQuote([[.1,10],[.2,10]],.3,method).remainLayers.length,0);
  }
});
