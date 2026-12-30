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
  const prefix=file===accounting?sharedInput+'\n':'';
  const src=names.map(n=>extract(file,n)).join('\n');
  return vm.runInNewContext(prefix+src+'\n({'+names.join(',')+'})',{}, {timeout:2000});
}
const accounting='accounting-pro.js';
const checks=[accounting];
if(full)checks.push(api+'/worker.js');
for(const file of checks){
  const {vatPaymentKind,evidenceMonth,protectedRows}=rules(file,'vatPaymentKind','evidenceMonth','protectedRows');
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
  const math=[accounting,'expert-library.js'].map(f=>rules(f,'beUnitsExact').beUnitsExact);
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
  if(full)checks.push(rules(api+'/worker.js','isIsoDateTg','vatCashLimitTg').vatCashLimitTg);
  for(const fn of checks)for(const [day,out] of [['2025-06-30',20000000],['2025-07-01',5000000],
    ['2026-12-31',5000000],['2025-02-29',null],['',null]])assert.equal(fn(day),out,day);
});
