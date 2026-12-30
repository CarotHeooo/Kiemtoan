// Test nghiệp vụ kế toán. SỐ LIỆU GIẢ LẬP, kết quả mong đợi tính tay. Không chạm dữ liệu thật.
// Chạy: node --test accounting.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const inputSource=readFileSync(new URL('./js-input-rules.js',import.meta.url),'utf8')+'\n';
const source = inputSource+readFileSync(new URL('./accounting-pro.js', import.meta.url), 'utf8');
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
import {createRequire} from 'node:module';
const {build}=createRequire(import.meta.url)('./director-review.js');
const today='2026-12-15';
const rules=r=>r.issues.map(i=>i.rule);
const scan={readCases:()=>({cases:[],copies:[],unmatched:[]}),scanIsCurrent:()=>true};
function run(A,day=today,s=scan){
 const before=JSON.stringify(A.getState());
 const result=build(A,s,day);
 assert.equal(before,JSON.stringify(A.getState()));
 return result;
}
const inv={id:'v1',type:'Hóa đơn đầu vào',docNo:'0012',party:'Nhà cung cấp A',docDate:today,amount:1100000,vatRate:10,series:'AA'};
const debt={id:'d1',kind:'AP',party:'A',amount:1000000,paid:100000,dueDate:'2026-12-14'};
test('empty and stale',()=>{
 const A=fresh(),r=run(A);assert.equal(r.cash,null);assert.ok(r.gaps.length>=3);A.ledgerIsCurrent=()=>false;assert.throws(()=>run(A));
});
test('overdue, missing due date, prepayment, void and 7 day boundaries',()=>{
 const A=fresh();A.getState().arApItems=[debt,{...debt,voided:true},{...debt,kind:'AR',dueDate:today},{...debt,paid:1200000},{...debt,dueDate:'2026-12-21'},{...debt,dueDate:'2026-12-22'},{...debt,docDate:'2025-01-01',dueDate:''},{...debt,amount:'abc'}];
 const r=run(A);assert.deepEqual(r.due,{AP:900000,AR:0});assert.deepEqual(r.week,{AP:900000,AR:900000});
 assert.deepEqual(rules(r).sort(),['DEBT_INPUT','DUE_UNKNOWN','OVERDUE_AP','OVERPAID']);
 const age=A.computeAging('AP',today);assert.equal(age.rows.filter(x=>x.daysOver>0&&x.remain>0).length,1);assert.equal(age.buckets.total,3600000);
});
test('cash today excludes future receipts, no cross-period prediction',()=>{
 const A=fresh();assert.ok(je(A,'Vốn','1121','411',400000).ok);assert.ok(je(A,'Vốn thêm','1121','411',900000,'2026-12-17').ok);
 A.getState().arApItems=[debt];const r=run(A);
 assert.equal(r.cash,1300000);assert.equal(r.cashToday,400000);assert.equal(r.issues.find(i=>i.rule==='LIQUIDITY').value,500000);
 assert.ok(!rules(run(A,'2027-01-01')).includes('LIQUIDITY'));
});
test('duplicate invoice normalization, separate series, supplier, void and date',()=>{
 const A=fresh();A.getState().vouchers=[inv,{...inv,id:'v2',docNo:'12'},{...inv,id:'v3',series:'BB'},{...inv,id:'v4',party:'B'},{...inv,id:'v5',voided:true},{...inv,id:'v6',docDate:'2026-11-10'}];
 const r=run(A);assert.equal(r.issues.filter(i=>i.rule==='DUP').length,1);assert.equal(r.issues.find(i=>i.rule==='DUP').entries.length,2);assert.equal(r.coverage.vouchers,4);
});
test('posting link amount difference, before VAT, multiple and reversed',()=>{
 const A=fresh(),s=A.getState();s.vouchers=[inv];assert.ok(je(A,'Mua','156','331',1000000).ok);
 const j=s.journalEntries[0];j.voucherId='v1';assert.equal(run(A).issues.find(i=>i.rule==='DOC_DIFF').value,100000);
 s.vouchers=[{...inv,amount:900000,vatIncluded:false,vatAmount:100000}];assert.ok(!rules(run(A)).includes('DOC_DIFF'));
 s.journalEntries.push({...j,id:'different'});assert.ok(rules(run(A)).includes('MULTI_LINK'));
 s.journalEntries.pop();j.reversedById='X';assert.ok(rules(run(A)).includes('NO_LINK'));
});
test('signed bank match, ambiguity and invalid source',()=>{
 const A=fresh(),s=A.getState();assert.ok(je(A,'Vốn','1121','411',100000).ok);
 const row={date:'2026-12-10',amount:100000,id:'bank1'};s.bankStatements=[row];
 assert.ok(rules(run(A)).includes('BANK_MATCH'));
 row.desc='Vốn';row.ref=s.journalEntries[0].code;
 assert.ok(!rules(run(A)).includes('BANK_MATCH'));s.bankStatements.push({...row,id:'bank2'},{...row,amount:-100000},{date:'bad'});
 assert.equal(rules(run(A)).filter(x=>x==='BANK_MATCH').length,2);assert.ok(rules(run(A)).includes('BANK_INPUT'));
});
test('no amounts on incomplete ledger; unbalanced and invalid journal',()=>{
 const A=fresh();assert.ok(je(A,'Vốn','1121','411',100000).ok);
 const j=A.getState().journalEntries[0];j.lines[0].debit=150000;
 const r=run(A);assert.equal(r.cash,null);assert.equal(r.issues.find(x=>x.rule==='JE_BALANCE').value,50000);
 j.lines[0].account='bad';assert.ok(rules(run(A)).includes('JE_INPUT'));
});
test('untrusted Smart Scan and valid mismatch evidence',()=>{
 const A=fresh();const s={...scan,readCases:()=>({cases:[{root:{id:'scan125'},issues:[{source:'PT001',actual:300,expected:200,impact:100,field:'Thanh toán'}]}],unmatched:[],copies:[]})};
 const r=run(A,today,s);assert.equal(r.issues[0].scanId,'scan125');assert.equal(r.issues[0].value,100);
 s.scanIsCurrent=()=>false;assert.equal(run(A,today,s).issues.length,0);
});
test('pagination and tax rate review',()=>{
 const A=fresh();A.getState().vouchers=Array.from({length:15},(_,i)=>({...inv,id:'v'+i,docNo:'AP'+i,vatRate:7}));
 const r=run(A);assert.equal(rules(r).filter(k=>k==='VAT_unusualRateVouchers').length,15);
});
test('duplicate debt not counted twice',()=>{
 const A=fresh();A.getState().arApItems=[{...debt,docNo:'AP125'},{...debt,id:'d2',docNo:'ap125'}];
 const r=run(A);assert.deepEqual(rules(r),['DEBT_DUP']);assert.equal(r.due.AP,0);assert.equal(r.coverage.incomplete,true);
});
test('audit remediation respects company, closed status and missing evidence',()=>{
 const A=fresh();const f={workspaceId:A.getActiveWorkspaceId(),owner:'B',due_date:'2026-12-10',status:'Mở'};
 globalThis.APP={findings:[f,{...f,workspaceId:'other'},{...f,status:'Đã đóng'},{...f,status:'Đã khắc phục'},{...f,due_date:''}]};
 try{assert.deepEqual(rules(run(A)),['AUDIT_LATE','VERIFY_FIX','AUDIT_MISSING']);}finally{delete globalThis.APP;}
});

test('forecast 7/30/90, overdue, partial, boundaries, stale and duplicates',()=>{
 const A=fresh(),s=A.getState();
 assert.ok(je(A,'Vốn','1121','411',1000000).ok);
 const row=(days,kind,amount)=>({...debt,id:kind+days,docNo:kind+days,dueDate:new Date(Date.parse(today)+86400000*days).toISOString().slice(0,10),paid:0,kind,amount});
 s.arApItems=[debt,row(-1,'AR',200000),row(0,'AR',300000),row(7,'AP',50000),row(30,'AR',400000),row(89,'AP',50000),row(90,'AP',1)];
 const r=run(A);
 assert.deepEqual(r.forecast.map(f=>[f.low,f.base,f.high]),[[100000,400000,600000],[50000,350000,550000],[0,700000,900000]]);
 assert.equal(r.schedule.length,6);
 assert.deepEqual(run(A,'2027-01-01').forecast,[]);
 for(const x of [debt,{...debt,paid:1200000},{...debt,dueDate:''},{...debt,amount:-1}]){
  s.arApItems.push(x);assert.deepEqual(run(A).forecast,[]);s.arApItems.pop();
 }
});
test('source-linked draft and cross-month duplicate suppression',()=>{
 const A=fresh(),s=A.getState();
 const v={...inv,debitAcc:'156',creditAcc:'331',amountExVat:1000000,vatAmount:100000};
 s.vouchers=[v];
 const draft=()=>run(A).issues.find(x=>x.rule==='NO_LINK').draft;
 assert.deepEqual(draft().lines.map(x=>[x.account,x.debit,x.credit]),[['156',1000000,0],['331',0,1100000],['1331',100000,0]]);
 assert.equal(s.journalEntries.length,0);
 s.vouchers.push({...v,id:'o',docDate:'2026-11-10'});
 assert.ok(rules(run(A)).includes('CROSS_DUP'));assert.equal(draft(),undefined);
 s.vouchers.pop();v.amountExVat=900000;assert.equal(draft(),undefined);
 v.amountExVat=1000000;s.lockedPeriods=[{period:'2026-12'}];assert.equal(draft(),undefined);
});
test('staff match and split heuristic use active, distinct invoices and reference threshold',()=>{
 const A=fresh(),s=A.getState();assert.ok(je(A,'Bán','1121','511',200000000).ok);
 s.vouchers=[inv,{...inv,id:'v2',docNo:'02'}];
 s.payrollRows=[{id:'staff1',name:inv.party,periodLabel:s.periodLabel}];
 const r=run(A);assert.equal(r.threshold,2000000);
 const item=r.issues.find(x=>x.rule==='SPLIT');assert.equal(item.value,2200000);assert.equal(item.material,true);
 assert.equal(rules(r).filter(x=>x==='STAFF_NAME').length,2);
 s.vouchers[1].voided=true;s.payrollRows[0].periodLabel='2025-01';
 assert.ok(!rules(run(A)).some(x=>['SPLIT','STAFF_NAME'].includes(x)));
});

test('day 12 cash shortfall even when 30-day balance is positive',()=>{
 const A=fresh();assert.ok(je(A,'Vốn','1121','411',500000).ok);
 A.getState().arApItems=[{...debt,dueDate:'2026-12-26'},{...debt,id:'d2',kind:'AR',dueDate:'2026-12-27'}];
 const r=run(A);assert.equal(r.forecast[1].base,500000);
 const gap=r.issues.find(x=>x.rule==='CASH_GAP');
 assert.equal(gap.value,400000);assert.match(gap.title,/2026-12-26/);
 assert.ok(gap.entries.some(x=>x.includes('d1')));assert.ok(!gap.entries.some(x=>x.includes('d2')));
});

test('Legacy future payments affect cash and debt once, on the payment date',()=>{
 for(const kind of ['AP','AR']){
  const A=fresh(),s=A.getState(),ap=kind==='AP';
  assert.ok(je(A,'Vốn','1121','411',2000000).ok);
  assert.ok(je(A,'Mua bán',ap?'156':'131',ap?'331':'511',800000).ok);
  s.arApItems=[{id:'D',party:'An Phú',kind,amount:800000,paid:800000,dueDate:'2026-12-17'}];
  assert.ok(je(A,'Trả',ap?'331':'1121',ap?'1121':'131',800000,'2026-12-17').ok);
  const payment=s.journalEntries[0].payment={id:'D',before:0,after:800000};
  const r=run(A),amount=ap?1200000:2800000;
  assert.equal(r.cashToday,2000000);assert.equal(r.forecast[0].base,amount);
  assert.equal(A.computeAging(kind,today).buckets.total,800000);
  assert.equal(run(A,'2026-12-17').cashToday,amount);
  assert.equal(A.computeAging(kind,'2026-12-17').buckets.total,0);
  payment.id='unknown';assert.deepEqual(run(A).forecast,[]);
 }
});
test('An old match flag cannot clear a different payee, duplicate reference or missing description',()=>{
 const A=fresh(),s=A.getState();
 assert.ok(je(A,'An Phú','331','1121',800000).ok);
 const row={ref:s.journalEntries[0].code,amount:-800000,date:'2026-12-10',desc:'An Phú',matched:true};
 for(const d of [{desc:'Bình Minh'},{ref:''},{desc:''},{date:'2026-12-11'},{amount:800000}]){
  s.bankStatements=[{...row,...d}];assert.ok(rules(run(A)).includes('BANK_MATCH'));
 }
 s.bankStatements=[row,{...row,date:'2026-11-10'}];
 assert.ok(rules(run(A)).includes('BANK_MATCH'));
 s.bankStatements=[row];assert.ok(!rules(run(A)).includes('BANK_MATCH'));
});
test('Lock requires same month and full range',()=>{
 const A=fresh(),s=A.getState();
 assert.equal(A.lockPeriod('2026-11','A','test').ok,false);
 s.periodStart='2026-12-02';assert.equal(A.lockPeriod('2026-12','A','test').ok,false);
 assert.equal(s.lockedPeriods.length,0);
});

test('GL legacy screening uses the posting, not just invoice text',()=>{
 const A=fresh();
 const csv=['MaBT,Ngay,DienGiai,TKNo,TKCo,SoTien',
 'CAP,2026-12-01,Vốn,1111,411,100000000',
 'A,2026-12-03,Mua HĐ MV012,6427,1111,21000000',
 'B,2026-12-03,Mua HĐ MV012,6427,1111,21000000',
 'C,2026-12-04,Nộp phạt QDVP004,6427,1121,100000',
 'D,2026-12-05,Trả gốc vay,635,1121,250000',
 'E,2026-12-06,Trả HĐ MV013,331,1121,300000',
 'F,2026-12-07,Trả HĐ MV013 lần 2,331,1121,300000',
 'G,2026-12-08,Mua đợt 1 HĐ MV014,6427,1111,4800000',
 'H,2026-12-08,Mua đợt 2 HĐ MV015,6427,1111,4900000'].join('\n');
 assert.equal(A.importBulkJournalCsv(csv).added,9);
 const before=JSON.stringify(A.getState());
 const hits=A.runProactiveAuditPipeline().exceptions.filter(x=>x.journal);
 assert.deepEqual(plain(hits.map(x=>x.code).sort()),['DOUBLE_PAY_NEG_AP','DUP_INV','NON_DEDUCT_EXP','NON_DEDUCT_EXP','NON_DEDUCT_EXP','SPLIT_TX','SPLIT_TX','WRONG_NATURE']);
 assert(hits.every(x=>x.amount===0&&x.exposure>0&&x.why.includes(x.journal)));
 assert.equal(A.importBulkJournalCsv(csv).added,0);
 assert.equal(JSON.stringify(A.getState()),before);
});
test('GL false positives: different counterparties, agreed instalments, reversed and out-of-period',()=>{
 const A=fresh();
 const csv=['MaBT,Ngay,DienGiai,TKNo,TKCo,SoTien,MaDoiTuong,SoHD',
 'A,2026-12-01,Mua,6427,331,10000,X,001',
 'B,2026-12-01,Mua,6427,331,10000,Y,001',
 'C,2026-12-02,Trả góp,331,1121,5000,X,001',
 'D,2026-12-03,Trả góp,331,1121,5000,X,001'].join('\n');
 assert.equal(A.importBulkJournalCsv(csv).added,4);
 const rows=A.getState().journalEntries;
 rows.push({...rows[3],code:'R',reversedById:'S'},{...rows[3],code:'S',reversesId:'R'},{...rows[3],code:'T',date:'2026-11-30'});
 assert(!A.runProactiveAuditPipeline().exceptions.some(x=>x.journal));
});
test('GL supplemental fields: delivery, stock, expected cost, adjustments, invalid dates',()=>{
 const A=fresh(),header='MaBT,Ngay,DienGiai,TKNo,TKCo,SoTien,MaHang,MaDoiTuong,SoHD,SoHDGoc,NgayBanGiao,TonDau,SLNhap,SLXuat,GiaVonChuan';
 const csv=[header,'A,2026-12-31,Bán,131,511,9000,,C,H01,,01/01/2027,,,,',
 'B,2026-12-31,Xuất,632,156,6000,SP,C,H01,,,1,0,2,5000',
 'C,2026-12-31,Điều chỉnh giảm,131,511,500,,C,H02,H01,,,,,'].join('\n');
 assert.equal(A.importBulkJournalCsv(csv.replace('01/01/2027','31/02/2027')).added,0);
 assert.equal(A.importBulkJournalCsv(csv).added,3);
 assert.deepEqual(plain(A.runProactiveAuditPipeline().exceptions.filter(x=>x.journal).map(x=>x.code).sort()),['ADJ_INV','CUTOFF_REV','NEG_INV','WRONG_COGS']);
 assert.equal(A.getState().journalEntries.find(j=>j.code==='A').glInfo.delivery,'2027-01-01');
 assert.match(A.inspectCsv('code,date\nA,2026-01-01'),/thiếu cột/);
 assert.equal(A.importBulkInvoicesCsv(csv).added,0);
 assert.equal(A.getState().vouchers.length,0);
});

function screenCashPayments(payments) {
 const A=fresh();
 const csv=['MaBT,Ngay,DienGiai,TKNo,TKCo,SoTien,MaDoiTuong,MST','OPEN,2026-12-01,Vốn,1111,411,100000000,,',...payments.map(
   ([amount,party='',mst='',memo='Bảo trì'],i)=>`P${i},2026-12-02,${memo} HĐ MV${100+i},6427,1111,${amount},${party},${mst}`
 )].join('\n');
 assert.equal(A.importBulkJournalCsv(csv).added,payments.length+1);
 return A.runProactiveAuditPipeline();
}
test('GL: cùng diễn giải thiếu bên nhận chỉ là yêu cầu bổ sung dữ liệu',()=>{
 const p=screenCashPayments([[1611360],[3553200]]);
 assert.equal(p.exceptions.filter(e=>e.code==='SPLIT_TX').length,0);
 assert.equal(p.riskSummary.uniqueExposureTotal,0);
 assert.deepEqual(plain(p.recipientGaps[0].refs),['P0','P1']);
 assert.equal(p.recipientGaps[0].total,5164560);
});
test('GL: đạt đúng ngưỡng cùng nhà cung cấp, cộng mỗi bút toán một lần',()=>{
 const p=screenCashPayments([[2000000,'A'],[3000000,'A']]);
 assert.equal(p.exceptions.filter(e=>e.code==='SPLIT_TX').length,2);
 assert.equal(p.riskSummary.uniqueExposureTotal,5000000);
 assert.equal(p.riskSummary.factualTotal,0);
});
test('GL: khác MST không gom theo tên trùng, cùng MST nhận ra hai bí danh',()=>{
 const pairs=(a,b)=>screenCashPayments([a,b]).exceptions.filter(e=>e.code==='SPLIT_TX').length;
 assert.equal(pairs([3000000,'A','0101234567'],[3000000,'A','0101234568']),0);
 assert.equal(pairs([3000000,'A','0101234567'],[3000000,'B','0101234567']),2);
 assert.equal(pairs([2500000,'A'],[2499999,'A']),0);
});
test('GL: phân biệt đợt đánh số với chi cùng mô tả, không kết luận thiệt hại',()=>{
 const p=screenCashPayments([[4800000,'','','Mua đợt 1'],[4900000,'','','Mua đợt 2'],[2500000,'','','Mua']]);
 const rows=p.exceptions.filter(e=>e.code==='SPLIT_TX');
 assert.equal(rows.length,2);
 assert(rows.every(e=>e.rootCauseStatus==='hypothesis'&&e.why.includes('chưa xác định')&&e.amount===0));
 assert.equal(p.riskSummary.uniqueExposureTotal,9700000);
});

function chatHarness(cloud=false){
 const mem=new Map();
 const ctx={console,setTimeout,clearTimeout,localStorage:{getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v),removeItem:k=>mem.delete(k)},
   getAiPool:()=>[{provider:'openai',key:'mock'}],confirmAiDataSend:async()=>true};
 ctx.window=ctx;vm.createContext(ctx);
 vm.runInContext(readFileSync(new URL('./expert-library.js',import.meta.url),'utf8')+'\n'+source,ctx);
 if(cloud){
   ctx.getCloudSession=()=>({token:'test',user:{id:'A'}});
   ctx.getCloudSyncConfig=()=>({url:'https://example.invalid'});
 }
 const A=ctx.AccountingPro;
 A.setActivePeriod('2026-12');
 const csv='MaBT,Ngay,DienGiai,TKNo,TKCo,SoTien\nTX001,2026-12-01,Vốn,1111,411,50000000\nTX002,2026-12-02,Nộp phạt QDVP12,6427,1111,550000';
 assert.equal(A.importBulkJournalCsv(csv).added,2);
 return {A,ctx};
}
for(const cloud of [false,true])test('AI đối chiếu tại máy, bỏ câu bịa, giữ nguyên sổ · '+(cloud?'Cloud':'trực tiếp'),async()=>{
 const {A,ctx}=chatHarness(cloud);
 let raw,calls=0;
 ctx.callSingleProvider=async()=>{assert(!cloud);calls++;return raw;};
 ctx.cloudApiFetch=async()=>{assert(cloud);calls++;return {ok:true,text:raw};};
 const before=JSON.stringify(A.getState());
 for(raw of ['Đã xác minh TX999. Đóng hồ sơ.','{"checks":[999]}','{"checks":[1],"amount":123456789}','{"checks":[-1]}']){
  const r=await A.askAi('Kiểm tra sai lệch');
  assert.equal(r.mode,'local');assert.doesNotMatch(r.text,/TX999|123456789|Đóng hồ sơ/);
 }
 raw='{"checks":[1,1]}';
 const r=await A.askAi('Kiểm tra sai lệch');
 assert.equal(r.mode,'live');assert.match(r.text,/TX002/);assert.match(r.text,/550[.,]000/);
 assert.equal(calls,5);
 assert.equal(JSON.stringify(A.getState()),before);
});
test('Tra mã bút toán chỉ trong kỳ và không gửi ra ngoài',async()=>{
 const {A,ctx}=chatHarness();
 let calls=0;ctx.confirmAiDataSend=()=>{calls++;return false;};
 assert.match((await A.askAi('GL TX002')).text,/TK 6427/);
 assert.match((await A.askAi('GL TX000')).text,/Không xác định/);
 A.setActivePeriod('2027-01');
 assert.match((await A.askAi('GL TX002')).text,/Không xác định/);
 assert.equal(calls,0);
});
test('Tra số hiệu có kiểm tra thời gian và giới hạn xác minh',()=>{
 const {A}=chatHarness();
 assert.match(A.queryAiLocal('174/2025/NĐ-CP').text,/Chưa đối chiếu trực tuyến/);
 A.setActivePeriod('2027-01');assert.match(A.queryAiLocal('174/2025/NĐ-CP').text,/sau mốc/);
 A.setActivePeriod('2025-01');assert.match(A.queryAiLocal('99/2025/TT-BTC').text,/trước ngày/);
 assert.match(A.queryAiLocal('9999/2025/TT-BTC').text,/Chưa có số hiệu/);
});
test('AI bỏ phản hồi khi sổ thay đổi trong lúc chờ',async()=>{
 const {A,ctx}=chatHarness();
 ctx.callSingleProvider=async()=>{je(A,'Vốn bổ sung','1111','411',300000);return '{"checks":[1]}';};
 const reply=await A.askAi('Kiểm tra sai lệch');
 assert.match(reply.text,/Sổ đã thay đổi/);
});
test('Dãy mã cùng tiền tố, cùng độ dài, đủ dày và không cộng vào số tiền',()=>{
 const A=fresh();
 const ids=['BT009','BT002','BT001','BT007','BT005','BT003','BT004','BT008','BT06','KH006','BT9999'];
 const csv=['MaBT,Ngay,DienGiai,TKNo,TKCo,SoTien',...ids.map((code,i)=>code+',2026-12-01,Vốn '+i+',1111,411,'+(10000+i))].join('\n');
 assert.equal(A.importBulkJournalCsv(csv).added,ids.length);
 const p=A.runProactiveAuditPipeline();
 assert.deepEqual(plain(p.sequenceGaps),[{before:'BT005',after:'BT007',missing:'BT006',count:1}]);
 assert.equal(p.riskSummary.uniqueExposureTotal,0);
 A.setActivePeriod('2027-01');
 assert.equal(A.runProactiveAuditPipeline().sequenceGaps.length,0);
});

test('GL: nguồn, thuế, khác tháng, không dùng nhãn mẫu và không cộng thành thiệt hại',()=>{
 const A=fresh();
 const csv='MaBT,Ngay,DienGiai,TKNo,TKCo,SoTien,NgayHoaDon,TienTruocThue,TienVAT,ThueSuatVAT,LoaiSaiPham\r\n\r\n'+
   'A,2026-12-01,"Ghi nhận doanh thu\r\nchưa giao hàng",131,511,110000,2026-11-30,100000,9000,10%,\r\n'+
   'B,2026-12-12,Bán hàng hóa,511,131,200000,2026-12-12,200000,14000,7,\r\n'+
   'C,2026-12-11,Bán hàng hóa,131,511,300000,2026-12-11,300000,30000,10,LECH_NO_CO';
 const entries=A.parseBulkJournalCsv(csv).entries;
 assert.equal(entries[0].glRows,'3');assert.equal(entries[1].glRows,'5');
 assert.equal(A.importBulkJournalCsv(csv).added,3);
 const hits=A.runProactiveAuditPipeline().exceptions.filter(e=>e.journal);
 assert.deepEqual(plain(hits.map(h=>h.code).sort()),['CUTOFF_REV','INVOICE_PERIOD','REV_DIRECTION','VAT_RATE_REVIEW','VAT_RECON']);
 assert.equal(hits.find(h=>h.code==='VAT_RECON').reviewValue,1000);
 assert.ok(hits.every(h=>h.journal!=='C'&&h.exposure===0));
});
test('GL: chặn lô khác MST, lô chưa xác nhận và dữ liệu hỏng, giữ sổ nguyên vẹn',()=>{
 const A=fresh(),head='MaBT,Ngay,DienGiai,TKNo,TKCo,SoTien,MSTCongTy,NgayHoaDon,TienVAT\n';
 const row=(id,mst)=>id+',2026-12-01,Thu,1111,131,2000,'+mst+',2026-12-01,0';
 const a=row('A','0101234567'),b=row('B','0312345678');
 for(const x of [a+'\n'+b,a.replace(',2026-12-01,0',',2026-02-30,0'),a.replace(/0$/,'abc')])
   assert.equal(A.importBulkJournalCsv(head+x).added,0);
 assert.equal(A.importBulkJournalCsv(head+a).added,1);
 for(const x of [b,a,a.replace('A,','C,')])assert.equal(A.importBulkJournalCsv(head+x).added,0);
 assert.equal(A.getState().journalEntries.length,1);
 const gap=A.runProactiveAuditPipeline().exceptions.find(e=>e.code==='SUB_AR_131');
 assert.equal(gap.noDetail,true);assert.equal(gap.amount,0);
});

test('GL · ưu tiên ngày hóa đơn khi ghi sổ sau ngày chuyển ngưỡng',()=>{
 const a=fresh();
 assert.equal(a.setActivePeriod('2025-07').ok,true);
 const csv=['MaBT,Ngay,DienGiai,TKNo,TKCo,SoTien,NgayHoaDon',
   'V,2025-07-01,Vốn,1111,411,50000000,',
   'A,2025-07-02,Mua HĐ MV101,6427,1111,11000000,2025-06-30',
   'B,2025-07-02,Mua HĐ MV102,6427,1111,11000000,2025-07-01'].join('\n');
 assert.equal(a.importBulkJournalCsv(csv).added,3);
 const hits=a.runProactiveAuditPipeline().exceptions;
 assert.deepEqual(plain(hits.filter(h=>h.code==='NON_DEDUCT_EXP').map(h=>h.journal)),['B']);
 assert.ok(hits.some(h=>h.journal==='A'&&h.code==='INVOICE_PERIOD'));
});
