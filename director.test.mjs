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
