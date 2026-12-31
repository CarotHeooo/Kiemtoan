import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {parse} from 'acorn';

const root=new URL('../',import.meta.url);
const full=process.env.AUDIT_FULL==='1';
const api=['../auditpro-api-main','../auditpro-api'].find(n=>fs.existsSync(new URL(n+'/worker.js',root)));
if(full&&!api)throw Error('Missing API');
const sources=new Map();
const sharedInput=fs.readFileSync(new URL('js-input-rules.js',root),'utf8');
function extract(file,name) {
  // Select a declaration from the real bundle, never a copy of a formula in a test.
  if(!sources.has(file)){
    const src=fs.readFileSync(new URL(file,root),'utf8');
    const declarations=new Map();
    function walk(node){
      if(!node?.type)return;
      if(node.type==='FunctionDeclaration'||node.type==='VariableDeclarator'){
        const key=node.id?.name;
        if(!declarations.has(key))declarations.set(key,[]);
        declarations.get(key).push((node.type==='VariableDeclarator'?'const ':'')+src.slice(node.start,node.end)+';');
      }
      for(const value of Object.values(node)){
        if(Array.isArray(value))value.forEach(walk);
        else if(value?.type)walk(value);
      }
    }
    walk(parse(src,{sourceType:file.endsWith('worker.js')?'module':'script',ecmaVersion:'latest'}));
    sources.set(file,declarations);
  }
  const list=sources.get(file).get(name);
  assert.equal(list?.length,1,file+' / '+name);
  return list[0];
}
function rules(file,...names){
  const prefix=file.endsWith('worker.js')?'':sharedInput+'\n';
  const src=names.map(n=>extract(file,n)).join('\n');
  return vm.runInNewContext(prefix+src+'\n({'+names.join(',')+'})',{}, {timeout:2000});
}
const accounting='accounting-pro.js';
const checks=[accounting];
if(full)checks.push(api+'/worker.js');
for(const file of checks){
  const {evidenceMonth,protectedRows}=rules(file,'evidenceMonth','protectedRows');
  const vatPaymentKind=file===accounting?vm.runInNewContext(sharedInput+'\nAuditInput.paymentKind'):rules(file,'AuditInput').AuditInput.paymentKind;
  test(file+' • phương thức thanh toán',()=>{
    for(const [raw,out] of [['CK','bank'],['TK 1121','bank'],['Tiền mặt','cash'],['TM','cash'],['TK 1111','cash'],['Không dùng tiền mặt','noncash'],['TM/CK','pending'],['Chưa chuyển khoản','pending'],['','pending']])
      assert.equal(vatPaymentKind(raw),out,raw);
  });
  test(file+' • ngày Việt Nam, năm nhuận, ngày sai',()=>{
    for(const [raw,out] of [['29/02/2024','2024-02'],['29/02/2025',null],['2026-12-31T23:59:59Z','2026-12'],['2026-13',null],['2026-02-31',null],['1/2/2026','2026-02']])
      assert.equal(evidenceMonth(raw),out,raw);
  });
  test(file+' • bảo vệ 5 nhóm dữ liệu, tháng liền kề và thứ tự JSON',()=>{
    const locked=new Set(['2026-12']);
    for(const [group,key] of [['journalEntries','date'],['vouchers','docDate'],['inventoryTxns','postingDate'],['bankStatements','postDate'],['payrollRows','periodLabel']]){
      const fingerprint=row=>JSON.stringify(protectedRows({[group]:[row]},locked));
      const date=key==='periodLabel'?'2026-12':'01/12/2026';
      const first=fingerprint({[key]:date,amount:100});
      assert.notEqual(first,'[]');
      assert.equal(first,fingerprint({amount:100,[key]:date}));
      assert.notEqual(first,fingerprint({amount:101,[key]:date}));
      assert.equal(fingerprint({[key]:'2027-01-01',amount:100}),'[]');
      assert.throws(()=>protectedRows({[group]:{}},locked));
    }
  });
}
test('Kiểm tra hòa vốn ở cả hai mô-đun',()=>{
  const ledger=rules(accounting,'computeBreakEven').computeBreakEven;
  const library=rules('expert-library.js','calcBreakEven').calcBreakEven;
  const math=[(...args)=>ledger(...args).bepQty,(...args)=>library(...args).units];
  assert.equal(ledger(.9,.3,.2).bepRevenue,3);
  assert.equal(library(.9,.3,.2).revenue,3);
  assert.equal(library(.9,.3,.2).marginPerUnit,.1);
  assert.equal(ledger(10,1,1).ok,false);
  assert.ok(library(10,1,1).error);
  for(const [cost,price,v,expected] of [[.9,.3,.2,9],[100,10,4,17],[0,2000,1,0],[3000000,5000,2000,1000]])
    for(const calculate of math)assert.equal(calculate(cost,price,v),expected);
});
test('Mã hóa văn bản ở Kế toán và Smart Scan',()=>{
  for(const f of [accounting,'smart-scan-accounting.js']){
    const {esc}=rules(f,'esc');
    assert.equal(esc(null),'');assert.equal(esc('<a&"\'>'),'&lt;a&amp;&quot;&#39;&gt;');
  }
});

test('GTGT · cùng ngưỡng cho sổ, Smart Scan và Telegram khi chạy đủ hai kho',()=>{
  const limit=vm.runInNewContext(sharedInput+'\nAuditInput.vatCashLimit');
  const scan=vm.runInNewContext(sharedInput+'\n'+extract('smart-scan-accounting.js','scanCashLimit')+'\nscanCashLimit');
  const checks=[limit,scan];
  if(full)checks.push(rules(api+'/worker.js','AuditInput').AuditInput.vatCashLimit);
  for(const fn of checks)for(const [day,out] of [['2025-06-30',20000000],['2025-07-01',5000000],
    ['2026-12-31',5000000],['2025-02-29',null],['',null]])assert.equal(fn(day),out,day);
});

test('GTGT · phép tính VND dùng chung và đối chiếu với Telegram',()=>{
  const input=vm.runInNewContext(sharedInput+'\nAuditInput');
  const functions=[input.vatVnd];
  if(full)functions.push(rules(api+'/worker.js','AuditInput').AuditInput.vatVnd);
  // Synthetic decimal and tie cases exercise arithmetic only, not eligibility.
  for(const vat of functions){
    for(const [amount,rate,gross,want] of [[1100000,10,true,100000],[1080000,8,true,80000],
      [1004,60,true,377],[5500,.7,false,39],[1005,10,false,101],[0,0,false,0],
      [90000000000000,10,false,9000000000000]])assert.equal(vat(amount,rate,gross),want);
    for(const value of [null,NaN,Infinity,'',-1,Number.MAX_SAFE_INTEGER+1])
      assert.ok(Number.isNaN(vat(value,10)));
  }
  assert.equal(input.inferVatRate(10000,0),null);
  assert.equal(input.inferVatRate(10,1),null);
  assert.equal(input.inferVatRate(10000,800),8);
  assert.equal(input.inferVatRate(10000,801),null);
});

test('Trọng yếu và ngoại suy · giữ hồ sơ cũ, tính theo OM cho hồ sơ mới',()=>{
  const file='js-auditing-data-quality.js';
  const APP={audits:[{id:'old',materiality_om:100000000,materiality_ctt:3750000,locked:true},
    {id:'new',materiality_om:100000000,materiality_ctt_basis:'OM'}]};
  const f=vm.runInNewContext(sharedInput+'\n'+['getAuditMateriality','calcMaterialityLevels','projectMisstatement'].map(k=>extract(file,k)).join('\n')+'\n({getAuditMateriality,calcMaterialityLevels,projectMisstatement})',{APP});
  assert.equal(f.getAuditMateriality('old').ctt,3750000);
  assert.equal(f.getAuditMateriality('new').ctt,5000000);
  assert.equal(f.calcMaterialityLevels(100000000,.6).pm,60000000);
  assert.equal(f.calcMaterialityLevels(100000000,.6).ctt,5000000);
  assert.equal(f.calcMaterialityLevels(100000000,0),null);
  assert.equal(f.projectMisstatement(-7,10,45,'random',32).projected_error,-32);
  assert.equal(f.projectMisstatement(-7,10,45,'random',32).exceeds_pm,true);
  assert.equal(f.projectMisstatement(7,10,45,'top_value').extrapolated,false);
  assert.equal(f.projectMisstatement(1e12,1,1e12).projected_error,null);
});

test('Một nguồn công thức · chuyển kỳ, trùng, trả lại và tiền mặt cùng ngày',async()=>{
  const book={periodStart:'2026-12-01',periodEnd:'2026-12-31',vouchers:[]};
  const row=(docNo,attrs={})=>({docNo,docDate:'2026-12-10',party:'A',amount:2750000,vatRate:10,
    type:'Hóa đơn đầu vào',paymentMethod:'1111',...attrs});
  book.vouchers=[row('A',{docDate:'2026-11-30',amount:1100000}),row('001'),row('1'),row('2'),
    row('B',{type:'Hóa đơn đầu ra',amount:3300000}),row('C',{type:'Hàng bán bị trả lại',amount:1100000}),
    row('D',{amount:5500000,paymentMethod:'TM/CK'}),row('E',{voided:true})];
  const state=book;
  const calc=vm.runInNewContext(sharedInput+'\n'+extract(accounting,'computeTaxSummary')+'\ncomputeTaxSummary',{state});
  const t=calc();
  assert.deepEqual([t.openingVatCredit,t.vatIn,t.vatOut,t.vatPayable,t.duplicateCount,t.duplicateVatIn,
    t.nonDeductibleCashVatIn,t.pendingPaymentVatIn],[100000,0,200000,100000,1,250000,500000,500000]);
  if(full){
    const file=api+'/worker.js';
    const generated=fs.readFileSync(new URL(api+'/src/69-shared-formulas.js',root),'utf8').replace(/\r\n/g,'\n');
    assert.equal(generated.slice(generated.indexOf('\n')+1)===sharedInput.replace(/\r\n/g,'\n'),true,
      'Khác công thức FE và API. Chạy npm run build -- --sync-formulas tại API.');
    const {loadAccountingSnapshot}=rules(file,'AuditInput','fmtVndTg','isIsoDateTg','loadAccountingSnapshot');
    const DB={prepare:()=>({bind:(...args)=>({first:async()=>args.length===1?{data:{states:{default:book}}}:null})})};
    const snapshot=await loadAccountingSnapshot({DB},{id:'local'});
    assert.deepEqual([snapshot.vatIn,snapshot.vatOut,snapshot.vatPayable,snapshot.dupCount,snapshot.dupVat,
      snapshot.vatAtRisk,snapshot.pendingPayVat],[0,200000,100000,1,250000,500000,500000]);
  }
});

test('12.83 · kết quả kinh doanh giữa sổ và Telegram',async()=>{
  const book={periodStart:'2026-12-01',periodEnd:'2026-12-31',journalEntries:[]};
  for(const [debit,credit,amount,isClosing] of [['1121','511',100.55],['621','152',50],['632','154',30,true],['821','3334',10],['511','911',100.55]]){
    book.journalEntries.push({date:'2026-12-10',isClosing,lines:[{account:debit,debit:amount},{account:credit,credit:amount}]});
  }
  const ctx={window:{},localStorage:{getItem:()=>null,setItem:()=>{}}};
  vm.runInNewContext(sharedInput+'\n'+fs.readFileSync(new URL(accounting,root),'utf8'),ctx);
  const a=ctx.window.AccountingPro;
  a.setActivePeriod('2026-12');Object.assign(a.getState(),book);
  const result=a.computeFinancialStatements();
  assert.deepEqual([result.revenue,result.expenses,result.netProfit,result.profitBeforeTax],[100.55,40,60.55,70.55]);
  if(full){
    const {loadAccountingSnapshot}=rules(api+'/worker.js','AuditInput','fmtVndTg','isIsoDateTg','loadAccountingSnapshot');
    const DB={prepare:()=>({bind:(...args)=>({first:async()=>args.length===1?{data:{states:{default:book}}}:null})})};
    const tg=await loadAccountingSnapshot({DB},{id:'local'});
    assert.deepEqual([tg.revenue,tg.expenses,tg.profit],[100.55,40,60.55]);
  }
});
