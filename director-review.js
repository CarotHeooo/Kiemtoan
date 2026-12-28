// Read-only evidence ledger. Never call posting, deletion or remote AI from this module.
(function(g){
'use strict';
const money=x=>Number.isSafeInteger(x)?x.toLocaleString('vi-VN')+' đ':'Chưa rõ';
const day=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'});
const ref=x=>[x.docNo||x.code||x.title,x.id,x.docDate||x.date,x.party||x.partner].filter(Boolean).join(' · ')||'Thiếu mã nguồn';
const present=x=>x!==null&&x!==undefined&&String(x).trim()!=='';
const amount=x=>present(x)&&(typeof x!=='string'||/^\d+(?:\.0+)?$/.test(x.trim()))&&['string','number'].includes(typeof x)&&Number.isSafeInteger(Number(x))&&Number(x)>=0;
const label={urgent:'Ưu tiên',check:'Đối chiếu',missing:'Thiếu căn cứ'};
// Each horizon includes today. Overdue payables are reserved immediately.
// Receipts are scenarios only, not probabilities or new journal entries.
function project(cash,rows,blocked){
 if(blocked||!Number.isSafeInteger(cash))return [];
 const out=[];
 for(const days of [7,30,90]){
   let pay=0,collect=0,late=0;
   for(const x of rows){
     if(x.days>=days)continue;
     if(x.kind==='AP')pay+=x.remaining;
     else if(x.days<0)late+=x.remaining;
     else collect+=x.remaining;
   }
   const low=cash-pay,base=low+collect,high=base+late;
   if(![pay,collect,late,low,base,high].every(Number.isSafeInteger))return [];
   out.push({days,pay,collect,late,low,base,high});
 }
 return out;
}
const assumptions='Tính từ hôm nay, trừ toàn bộ nợ phải trả quá hạn và đến hạn. Thận trọng chưa thu tiền. Đúng hạn thu đủ khoản đến hạn. Thu hồi thêm cả nợ cũ ở kịch bản cuối. Độ tin cậy hạn chế vì chỉ dùng lịch nợ, chưa tính giao dịch mới, tiền phong tỏa hay khả năng thu thực tế.';
function scenarios(r){
 return r.forecast.map(f=>f.days+' ngày · trả '+money(f.pay)+' · thu đúng hạn '+money(f.collect)+' · nợ cũ có thể thu '+money(f.late)+'\nThận trọng '+money(f.low)+' · Đúng hạn '+money(f.base)+' · Thu cả nợ cũ '+money(f.high));
}
function reviewPatterns(a,st,vouchers,live,links,inside,add,validBooks){
 const norm=x=>String(x||'').normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();
 const party=v=>norm(v.sellerMst||v.taxCode||v.party);
 const groups=new Map(),people=new Map(),history=new Map();
 const index=(map,key,row)=>{if(!map.has(key))map.set(key,[]);map.get(key).push(row);};
 const mat=validBooks?a.computeMateriality('revenue',1,75):null;
 const threshold=Number.isSafeInteger(mat?.overall)&&mat.overall>0?mat.overall:null;
 for(const p of st.payrollRows||[])if(p&&!p.voided&&norm(p.name)&&(!p.periodLabel||p.periodLabel===st.periodLabel))index(people,norm(p.name),p);
 const key=v=>JSON.stringify([party(v),norm(v.series||v.docSerial),norm(v.docNo).replace(/^0+(?=\d+$)/,''),v.docDate.slice(0,4),v.type]);
 for(const v of vouchers)if(v.docNo&&party(v)&&a.isValidIsoDate(v.docDate)&&!inside(v.docDate))index(history,key(v),v);
 for(const v of live){
   if(!/^Hóa đơn đầu (vào|ra)$/.test(v.type)||!party(v))continue;
   const past=v.docNo&&history.get(key(v));
   if(past){
    const item=add('CROSS_DUP','check','vouchers','Trùng thông tin hóa đơn ở kỳ khác',ref(v),'Cùng số, ký hiệu, đối tác, loại và năm.','Kiểm tra XML, hồ sơ thay thế và kỳ đã kê khai trước khi điều chỉnh.');

    item.entries=[v,...past].flatMap(x=>[ref(x)+' · Tổng nhập '+money(Number(x.amount))+' · VAT '+(amount(x.vatAmount)?money(+x.vatAmount):'chưa rõ'),...(links.get(String(x.id))||[]).map(j=>ref(j)+' · '+j.lines.map(l=>'TK '+l.account+' '+(l.debit?'Nợ '+money(+l.debit):'Có '+money(+l.credit))).join(', '))]);
   }
   if(v.type!=='Hóa đơn đầu vào')continue;
   const staff=people.get(norm(v.party));
   if(staff){
    const staffIssue=add('STAFF_NAME','check','vouchers','Tên đối tác trùng tên trên bảng lương',ref(v),'Trùng tên với '+staff.length+' dòng lương. Chưa xác định cùng người.','So mã nhân viên, MST, chủ tài khoản và người duyệt.');
    staffIssue.entries=staff.map(p=>ref(p)+' · '+(p.periodLabel||'chưa rõ kỳ'));
   }
   if(!amount(v.amount)||!+v.amount||!v.docNo)continue;
   const net=v.vatIncluded===false||v.amountIncludesVat===false;
   if(net&&!amount(v.vatAmount))continue;
   const total=+v.amount+(net?+v.vatAmount:0);
   if(!Number.isSafeInteger(total))continue;
   index(groups,JSON.stringify([party(v),v.docDate]),{v,total});
 }
 for(const rows of groups.values()){
   if(rows.length<2)continue;
   const total=rows.reduce((s,x)=>s+x.total,0);
   const distinct=new Set(rows.map(x=>norm(x.v.docNo).replace(/^0+(?=\d+$)/,'')));
   if(distinct.size!==rows.length||!Number.isSafeInteger(total))continue;
   const across=threshold&&total>=threshold&&rows.every(x=>x.total<threshold);
   if(!across&&rows.length<3)continue;
   const split=add('SPLIT','check','vouchers','Nhiều hóa đơn cùng ngày, cùng bên bán',ref(rows[0].v),rows.length+' số khác nhau, tổng '+money(total)+(across?' vượt hoặc bằng ngưỡng tham khảo '+money(threshold)+' dù từng hóa đơn thấp hơn.':'.'),'So đơn đặt hàng, hợp đồng và hạn mức duyệt thực tế. Có thể là các lần giao riêng. Chưa kết luận chia nhỏ.',total);
   split.entries=rows.map(x=>ref(x.v)+' · '+money(x.total));
 }
 return threshold;
}
function journalDraft(a,v){
 const buy=v.type==='Hóa đơn đầu vào',d=v.debitAcc,c=v.creditAcc;
 if(!d||!c||d===c||!v.id||!v.docNo||!v.party||!amount(v.vatRate)||![0,5,8,10].includes(+v.vatRate))return null;
 const date=v.postDate||v.docDate;
 const _vat8Ok=(typeof AuditInput!=='undefined'&&AuditInput.isVat8Active)?AuditInput.isVat8Active(v.docDate):(v.docDate>='2025-07-01'&&v.docDate<='2026-12-31');
 if(+v.vatRate===8&&!_vat8Ok)return null;
 const estimate=!present(v.vatAmount)&&!present(v.amountExVat)&&v.vatIncluded===true;
 if(!estimate&&(!amount(v.vatAmount)||!amount(v.amountExVat)))return null;
 const vat=estimate?Math.round(+v.amount*Number(v.vatRate)/(100+Number(v.vatRate))):+v.vatAmount;
 const net=estimate?+v.amount-vat:+v.amountExVat,gross=net+vat;
 if(Math.abs(vat-Math.round(net*Number(v.vatRate)/100))>1)return null;
 if(!net||!Number.isSafeInteger(gross)||+v.amount!==((v.vatIncluded===false||v.amountIncludesVat===false)?net:gross)||a.isPeriodLocked(date)||a.isPeriodLocked(v.docDate))return null;
 const tax=buy?'1331':'33311';
 if(vat&&[d,c].includes(tax))return null;
 const lines=[{account:d,debit:buy?net:gross,credit:0},{account:c,credit:buy?gross:net,debit:0}];
 if(vat)lines.push({account:tax,debit:buy?vat:0,credit:buy?0:vat});
 const draft={date,desc:v.desc||v.docNo,voucherId:v.id,lines};
 const result=a.validateJournalEntry(draft);
 return result.ok?{...draft,warnings:[...(estimate?['Tạm tách VAT theo tổng gồm thuế và thuế suất nhập. Phải kiểm tra số VAT trên hóa đơn.']:[]),...(result.warnings||[])]}:null;
}

function build(a,scanner,today=day()){
 const st=a.getState(),workspace=a.getActiveWorkspaceId();
 const valid=x=>typeof x==='string'&&x===x.trim()&&a.isValidIsoDate(x);
 if(!a.ledgerIsCurrent()||st.recoveryNotice)throw Error('Sổ đã thay đổi hoặc đang phục hồi. Hãy tải lại đúng hồ sơ.');
 const start=st.periodStart,end=st.periodEnd;
 if(!valid(start)||!valid(end)||start>end||!valid(today))throw Error('Cần kiểm tra ngày và kỳ kế toán.');
 const inside=d=>valid(d)&&d>=start&&d<=end;
 const issues=[],gaps=[];
 const add=(rule,level,module,title,source,proof,action,value=null,scanId=null)=>{
   const item={rule,level,module,title,source,proof,action,value,scanId};issues.push(item);return item;
 };
 const entries=st.journalEntries.filter(j=>j&&!j.voided&&(!j.status||j.status==='posted'));
 const vouchers=st.vouchers.filter(v=>v&&!v.voided);
 const active=entries.filter(j=>inside(j.date));
 const accounts=new Set(st.accounts.map(r=>String(r.code)));
 const links=new Map(),byCash=new Map(),bank=new Map(),invoices=new Map();
 let validBooks=true,futureCash=0;
 for(const row of st.accounts){
   if([row.openD,row.openC].some(v=>present(v)&&!amount(v))){
     validBooks=false;
     add('OPENING','missing','ledgers','Số dư đầu kỳ không hợp lệ','TK '+row.code,'Nợ '+row.openD+' · Có '+row.openC,'Kiểm tra số dư chuyển kỳ.');
   }
 }
 for(const j of entries){
   if(!valid(j.date)){
     validBooks=false;add('JE_DATE','missing','journal','Ngày ghi sổ không hợp lệ',ref(j),String(j.date||'Thiếu ngày'),'Kiểm tra kỳ trên chứng từ gốc.');continue;
   }
   if(j.voucherId&&!j.reversedById&&!j.reversesId&&!j.isClosing){
     const k=String(j.voucherId);if(!links.has(k))links.set(k,[]);links.get(k).push(j);
   }
   if(j.date>end)continue;
   let debit=0,credit=0,bad=false;
   for(const l of j.lines||[]){
     const d=l.debit??0,c=l.credit??0,code=String(l.account);
     if(!accounts.has(code)||!amount(d)||!amount(c)||(+d>0&&+c>0)){bad=true;continue;}
     debit+=+d;credit+=+c;
     if(!inside(j.date))continue;
     if(/^11[12]/.test(code)){
       if(j.date>today)futureCash+=+d- +c;
       if(!byCash.has(code))byCash.set(code,[]);
       byCash.get(code).push(ref(j)+' · '+money(+d- +c));
     }
     if(code.startsWith('112')){
       const k=j.date+'|'+(+d- +c);
       if(!bank.has(k))bank.set(k,[]);
       bank.get(k).push(ref(j)+' · '+(j.desc||''));
     }
   }
   if(bad||!Number.isSafeInteger(debit)||!Number.isSafeInteger(credit)||!debit&&!credit){
     validBooks=false;
     add('JE_INPUT','missing','journal','Chưa thể kiểm tra bút toán',ref(j),'Thiếu tài khoản hoặc dòng tiền không hợp lệ.','Mở nhật ký và so lại từng dòng.');continue;
   }
   if(debit!==credit){
     validBooks=false;
     add('JE_BALANCE','urgent','journal','Bút toán lệch Nợ và Có',ref(j),'Nợ '+money(debit)+' − Có '+money(credit)+' = '+money(debit-credit),'Kiểm tra tài khoản đối ứng trước khi khóa sổ.',Math.abs(debit-credit));
   }
 }
 const tb=a.computeAccountBalances();
 const funded=tb.some(t=>t.openD||t.openC||t.perD||t.perC);
 if(!funded)gaps.push('Chưa có số dư hoặc phát sinh trong sổ.');
 const cashRows=tb.filter(t=>/^11[12]/.test(t.code));
 const cash=cashRows.reduce((s,t)=>s+t.closeD-t.closeC,0);
 const balanced=a.computeFinancialStatements().balancedTB;
 const trusted=validBooks&&funded&&Number.isSafeInteger(cash);
 if(funded&&!balanced)gaps.push('Bảng cân đối phát sinh chưa cân. Không dự báo.');
 if(!validBooks)gaps.push('Chưa đủ căn cứ dùng số dư tiền do lỗi nhật ký.');
 if(trusted)for(const t of cashRows){
   const net=t.closeD-t.closeC;
   if(net<0)add('CASH_NEG','urgent','cashbank','Số dư âm TK '+t.code,'Sổ cái '+t.code+' · '+end,
    'Đầu kỳ '+money(t.openD-t.openC)+' + Nợ '+money(t.perD)+' − Có '+money(t.perC)+' = '+money(net),
    'Đối chiếu quỹ hoặc sao kê. Kiểm tra ứng trước, thấu chi và thời điểm hạch toán.',-net);
   if(net<0)issues.at(-1).entries=byCash.get(t.code)||[];
 }
 const snapshot=a.debtsAt(today),debts=snapshot.rows;
 if(snapshot.pending.length){
   const i=add('FUTURE_PAYMENT','check','journal','Thanh toán có ngày tương lai','Nhật ký thu chi',snapshot.pending.length+' dòng chưa đến ngày. Đã tính lại công nợ tại '+today+' và dùng hạn gốc để dự báo.','Kiểm tra bản gốc và ngày hạch toán trước khi khóa sổ.');
   i.entries=snapshot.pending.map(x=>x.id+' · '+x.date+' · '+money(x.amount)+' · '+x.item);
 }
 if(snapshot.errors.length)add('PAYMENT_LINK','urgent','journal','Chưa xác định được khoản thanh toán',snapshot.errors.join(', '),'Ngày hoặc liên kết công nợ không khớp. Đã dừng dự báo.','Đối chiếu sổ tiền và thanh toán gốc.');
 // Identical instalments can be legitimate. Never silently deduplicate or forecast on an ambiguous balance.
 const debtGroups=new Map(),uncertain=new Set();
 for(const x of debts){
   if(!valid(x.dueDate)||!amount(x.amount)||+x.amount<=0||present(x.paid)&&(!amount(x.paid)||+x.paid>=+x.amount))continue;
   const key=JSON.stringify([x.kind,String(x.party||'').trim().toLowerCase(),String(x.docNo||'').trim().toLowerCase(),x.dueDate,+x.amount]);
   if(!debtGroups.has(key))debtGroups.set(key,[]);
   debtGroups.get(key).push(x);
 }
 for(const group of debtGroups.values())if(group.length>1){
   for(const x of group)uncertain.add(x);
   add('DEBT_DUP','check','arap','Công nợ có dòng giống nhau',ref(group[0]),group.length+' dòng giống nhau theo trường đã nhập, hạn '+group[0].dueDate+' và số tiền '+money(+group[0].amount),
     'Xác minh lịch trả từng đợt. Tạm loại cả nhóm khỏi lịch thu chi cho đến khi đối chiếu.');
   issues.at(-1).entries=group.map(x=>ref(x)+' · Đã thanh toán '+money(Number(x.paid||0)));
 }
 const due={AR:0,AP:0},week={AR:0,AP:0},dueRefs=[],schedule=[];
 let incomplete=snapshot.errors.length>0;
 for(const x of debts){
   if(uncertain.has(x)){incomplete=true;continue;}
   const paid=present(x.paid)?x.paid:0,kind=x.kind;
   if(!['AR','AP'].includes(kind)||!amount(x.amount)||+x.amount===0||!amount(paid)){
     incomplete=true;add('DEBT_INPUT','missing','arap','Công nợ thiếu dữ liệu hợp lệ',ref(x),'Số tiền '+String(x.amount)+' · Đã thanh toán '+String(paid),'Kiểm tra số tiền, chiều thu trả và chứng từ thanh toán.');continue;
   }
   const rest=+x.amount- +paid,side=kind==='AR'?'Phải thu':'Phải trả';
   const proof=money(+x.amount)+' − đã thanh toán '+money(+paid)+' = '+money(rest);
   if(rest<0){add('OVERPAID','check','arap',side+' · thanh toán vượt số ghi nhận',ref(x),proof,'Kiểm tra khoản ứng trước và phân bổ thanh toán.',-rest);continue;}
   if(!rest)continue;
   if(!valid(x.dueDate)){
     incomplete=true;add('DUE_UNKNOWN','missing','arap',side+' · chưa rõ hạn',ref(x),proof+' · Không suy hạn từ ngày hóa đơn.','Đối chiếu điều khoản hợp đồng.',rest);continue;
   }
   const days=(Date.parse(x.dueDate)-Date.parse(today))/86400000;
   if(days<0){
     due[kind]+=rest;
     add('OVERDUE_'+kind,kind==='AP'?'urgent':'check','arap',side+' quá hạn '+(-days)+' ngày',ref(x),
       proof+' · Hạn '+x.dueDate+' so với '+today,kind==='AR'?'Đề nghị xác nhận công nợ và lịch thu.':'Kiểm tra ủy nhiệm chi và trình duyệt lịch trả.',rest);
   }
   if(days>=0&&days<7)week[kind]+=rest;
   if(days<90)schedule.push({id:x.id,docNo:x.docNo,party:x.party,kind,dueDate:x.dueDate,amount:+x.amount,paid:+paid,remaining:rest,days});
   if(days<7)dueRefs.push([side,ref(x),x.dueDate,money(rest)].join(' · '));
 }
 if(!debts.length)gaps.push('Chưa có danh sách công nợ.');
 if(incomplete)gaps.push('Tổng theo hạn chỉ gồm khoản hợp lệ, không tính nhóm nghi trùng.');
 const payable=due.AP+week.AP;
 // No extrapolation from a past or future closing balance.
 const comparable=trusted&&inside(today)&&Number.isSafeInteger(cash-futureCash);
 const cashToday=comparable?cash-futureCash:null;
 const cashProof=cashRows.filter(t=>t.openD||t.openC||t.perD||t.perC).map(t=>'TK '+t.code+' · Đầu kỳ '+money(t.openD-t.openC)+' + Nợ '+money(t.perD)+' − Có '+money(t.perC)+' = '+money(t.closeD-t.closeC));
 if(comparable&&payable>0&&payable>cashToday&&Number.isSafeInteger(payable)&&Number.isSafeInteger(payable-cashToday)){
   add('LIQUIDITY','urgent','arap','Tiền theo sổ thấp hơn nhu cầu trả đã biết','TK 111 + 112 và danh sách phải trả · '+today,
     'Quá hạn '+money(due.AP)+' + 7 ngày kể từ hôm nay '+money(week.AP)+' − tiền theo sổ '+money(cashToday)+' = '+money(payable-cashToday),
     'Xác nhận số dư khả dụng và lập lịch chi. Kịch bản chỉ xét khoản phải trả đã biết, chưa tính thu mới, hạn mức hoặc tiền bị phong tỏa.',payable-cashToday);
   issues.at(-1).entries=[...cashProof,'Loại phát sinh sau '+today+' · '+money(futureCash),...dueRefs.filter(r=>r.startsWith('Phải trả'))];
 }
 if(!comparable&&payable)gaps.push('Chưa so tiền cuối kỳ với lịch trả hôm nay do khác mốc hoặc thiếu số dư.');
 const forecast=project(cashToday,schedule,!balanced||!debts.length||incomplete||issues.some(x=>x.rule==='OVERPAID'));
 // A positive ending balance can conceal a cash shortfall before collection.
 if(forecast.length&&cashToday>=0&&cashToday>=payable){
   const timeline=Array(90).fill(0);
   for(const row of schedule){
     if(row.kind==='AP')timeline[Math.max(row.days,0)]-=row.remaining;
     else if(row.days>=0)timeline[row.days]+=row.remaining;
   }
   let balance=cashToday;
   for(let d=0;d<timeline.length;d++){
     balance+=timeline[d];
     if(balance>=0)continue;
     const date=new Date(Date.parse(today)+d*86400000).toISOString().slice(0,10);
     const rows=schedule.filter(x=>x.days<=d&&(x.kind==='AP'||x.days>=0));
     const total=kind=>rows.reduce((s,x)=>s+(x.kind===kind?x.remaining:0),0);
     const warning=add('CASH_GAP','urgent','arap','Có thể thiếu tiền ngày '+date,'Sổ tiền và các khoản đến hạn đến '+date,
       money(cashToday)+' + thu đúng hạn '+money(total('AR'))+' − phải trả '+money(total('AP'))+' = '+money(balance),
       'Xác nhận ngày thu và thương lượng lịch chi trước ngày thiếu. Giả định trả cả nợ quá hạn, chưa thu nợ cũ.',-balance);
     warning.entries=[...cashProof,'Loại phát sinh tương lai '+money(futureCash),...rows.map(x=>ref(x)+' · '+x.dueDate+' · '+(x.kind==='AR'?'Thu ':'Trả ')+money(x.remaining))];
     break;
   }
 }
 const live=vouchers.filter(v=>inside(v.docDate));
 if(!live.length)gaps.push('Chưa có chứng từ trong kỳ.');
 for(const v of vouchers){
   if(!valid(v.docDate)){add('DOC_DATE','missing','vouchers','Không xác định được kỳ chứng từ',ref(v),'Ngày không hợp lệ.','Đối chiếu bản gốc.');continue;}
   if(!inside(v.docDate)||!['Hóa đơn đầu vào','Hóa đơn đầu ra'].includes(v.type))continue;
   if(!amount(v.amount)||!Number(v.amount)){
     add('DOC_INPUT','missing','vouchers','Tổng tiền hóa đơn không hợp lệ',ref(v),'Giá trị nhập '+String(v.amount),'Kiểm tra dữ liệu hóa đơn.');continue;
   }
   const norm=s=>String(s||'').trim().toLowerCase().replace(/\s+/g,'');
   const no=norm(v.docNo||v.code).replace(/^0+(?=\d+$)/,'');
   const party=norm(v.sellerMst||v.taxCode||v.party||v.partner);
   const serial=norm(v.series||v.docSerial);
   if(no&&party){
     const k=JSON.stringify([v.type,party,serial,no,v.docDate.slice(0,4)]);
     if(!invoices.has(k))invoices.set(k,[]);
     invoices.get(k).push(v);
   }else add('IDENTITY','missing','vouchers','Thiếu thông tin đối chiếu trùng',ref(v),'Cần số hóa đơn và người bán hoặc đối tác.','Kiểm tra MST và ký hiệu trên bản gốc.');
   const matches=links.get(String(v.id||''))||[];
   if(!matches.length){
     add('NO_LINK','check','vouchers','Hóa đơn chưa có liên kết ghi sổ',ref(v),'Có 0 bút toán hiệu lực theo mã chứng từ. Tổng nhập '+(amount(v.amount)?money(+v.amount):'chưa rõ'),
     'Tìm bút toán nhập tay trước khi đề nghị ghi sổ. Thiếu liên kết chưa chứng minh bỏ sót.'); 
   }else if(matches.length>1){
     add('MULTI_LINK','check','journal','Một hóa đơn liên kết nhiều bút toán',ref(v),matches.length+' liên kết · '+matches.map(ref).join(' / '),'Đối chiếu phân bổ trước khi kết luận trùng.');
   }else{
     const j=matches[0];
     const total=(j.lines||[]).reduce((n,l)=>n+Number(l.debit??0),0);
     const base=v.vatIncluded===false||v.amountIncludesVat===false;
     const gross=amount(v.amount)&&(!base||amount(v.vatAmount))?Number(v.amount)+(base?Number(v.vatAmount):0):NaN;
     if(!Number.isSafeInteger(gross)||!Number.isSafeInteger(total))add('TOTAL_UNKNOWN','missing','vouchers','Chưa xác định tổng gồm thuế',ref(v),'Thiếu số tiền hợp lệ để so với '+ref(j),'Xác minh thuế và tiền trước thuế.');
     else if(total!==gross)add('DOC_DIFF','urgent','journal','Tổng Nợ khác tổng hóa đơn',ref(v)+' / '+ref(j),
       money(total)+' − '+money(gross)+' = '+money(total-gross),'Kiểm tra thuế, phí và phân bổ. Chênh lệch chưa phải thiệt hại.',Math.abs(total-gross));
   }
 }
 for(const group of invoices.values())if(group.length>1){
   add('DUP','check','vouchers','Nghi trùng hóa đơn',ref(group[0]),group.length+' dòng cùng loại, năm, đối tác, ký hiệu và số chuẩn hóa.',
   'So XML, MST, ký hiệu và hồ sơ thay thế. Không cộng các dòng thành tổn thất.');
   issues.at(-1).entries=group.map(v=>ref(v)+' · '+(v.series||v.docSerial||'thiếu ký hiệu')+' · '+(v.sellerMst||v.taxCode||v.party)+' · '+money(+v.amount));
 }
 const threshold=reviewPatterns(a,st,vouchers,live,links,inside,add,validBooks&&balanced);
 const tax=a.computeTaxSummary();
 for(const [name,title] of [['pendingPaymentVouchers','Thiếu bằng chứng thanh toán'],['nonDeductibleCashVouchers','Cần kiểm tra thanh toán tiền mặt'],['unusualRateVouchers','Thuế suất cần kiểm chứng'],['expired8PctVouchers','Thuế suất 8% ngoài mốc cấu hình']]){
   for(const v of tax[name]||[])add('VAT_'+name,'check','tax',title,ref(v),
    'Theo bảng kê nội bộ · '+(present(v.vatAmt)?'GTGT '+money(+v.vatAmt):'Thuế suất '+(v.vatRate??8)+'%'),
    'Đối chiếu chứng từ và văn bản hiệu lực tại ngày giao dịch trước khi duyệt. Chưa kết luận truy thu.');
 }
 const statements=[];
 for(const r of st.bankStatements){
   if(!r)continue;
   if(valid(r.date)&&!inside(r.date))continue;
   if(!valid(r.date)||!Number.isSafeInteger(Number(r.amount))||!Number(r.amount)){
     add('BANK_INPUT','missing','cashbank','Sao kê thiếu ngày hoặc số tiền hợp lệ',ref(r),'Số tiền '+String(r.amount),'Kiểm tra tệp sao kê và định dạng ngày.');continue;
   }
   statements.push(r);
 }
 if(!statements.length)gaps.push('Chưa có sao kê trong kỳ để xác nhận tiền ngân hàng.');
 const groups=new Map();
 for(const r of statements){
   const k=r.date+'|'+Number(r.amount);
   if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r);
 }
 const confirmed=new Set(a.reconcileBank(st.bankStatements,{preview:true}).exact.map(x=>x.bank));
 for(const [k,rows] of groups){
   const candidates=bank.get(k)||[];
   if(rows.every(row=>confirmed.has(row)))continue;
   add('BANK_MATCH','check','cashbank',candidates.length?'Cần xác minh ghép sao kê':'Chưa thấy dòng TK 112 cùng ngày và số tiền',
     rows.filter(r=>!confirmed.has(r)).map(r=>ref(r)+' '+(r.ref||'')+' '+(r.desc||'')).join(' / '),rows.length+' dòng sao kê · '+money(Number(rows[0].amount))+' mỗi dòng · '+candidates.length+' dòng sổ cùng dấu',
     'So mã giao dịch, tài khoản, phí và ngày giá trị. Có thể lệch ngày hoặc ghi gộp.');
   issues.at(-1).entries=candidates;
 }
 for(const t of a.computeInventorySummary())if(t.negative||t.negativeValue||t.invalidOpening||t.invalidTxns)
   add('STOCK','check','inventory','Kiểm tra tồn kho hiện tại',ref(t),'Số lượng '+t.qty+' · Giá trị '+money(t.value),'So phiếu xuất nhập và kiểm kê trước khi quy trách nhiệm.');
 let scan;
 try{scan=scanner?.readCases();if(!scanner?.scanIsCurrent())scan=null;}catch{scan=null;}
 if(!scan)gaps.push('Không đọc được Smart Scan hiện hành. Tải lại trước khi kết luận.');
 else{
   if(!scan.cases.length&&!scan.unmatched.length)gaps.push('Chưa có bộ hồ sơ Smart Scan ghép được để kiểm tra.');
   for(const c of scan.cases)if(!c.closed)for(const i of c.issues){
     add('SCAN',i.impact>0?'urgent':'check','smart_scan',i.field,ref(c.root)+' · '+i.source,
       'Ghi nhận '+i.actual+' · Đối chiếu '+i.expected+(i.impact>0?' · Chênh '+money(i.impact):''),i.action||'Xem lại bản gốc.',i.impact>0?i.impact:null,c.root.id);
   }
   for(const [r,other] of scan.copies||[])add('FILE_COPY','check','smart_scan','Hai tệp có cùng mã băm',ref(r)+' / '+ref(other),r.fileHash,'Kiểm tra bản sao trước khi xử lý.',null,r.id);
   if(scan.unmatched.length)gaps.push(scan.unmatched.length+' chứng từ chưa ghép. Xem danh sách việc cần làm.');
 }
 // Account-wide audit records without a workspace stay in the audit task list.
 const findings=(g.APP?.findings||[]).filter(f=>f&&!f._deleted&&(f.workspaceId||f.profileId)===workspace&&!['Đã đóng','Hoàn thành'].includes(f.status));
 for(const f of findings){
   const source=[f.title,f.id,f.audit_id,f.owner||'Chưa có người phụ trách'].filter(Boolean).join(' · ');
   if(f.status==='Đã khắc phục'){
     add('VERIFY_FIX','check','findings','Chờ kiểm chứng khắc phục',source,'Trạng thái '+f.status,'Đối chiếu bằng chứng sau khắc phục trước khi đóng.');
   }else if(valid(f.due_date)&&f.due_date<today){
     const late=(Date.parse(today)-Date.parse(f.due_date))/86400000;
     add('AUDIT_LATE','urgent','findings','Khắc phục quá hạn '+late+' ngày',source,'Hạn '+f.due_date+' so với '+today+' · '+(f.status||'Chưa rõ trạng thái'),'Yêu cầu người phụ trách nộp bằng chứng và lịch khắc phục.');
   }else if(!valid(f.due_date)||!f.owner){
     add('AUDIT_MISSING','missing','findings','Cần bổ sung kế hoạch khắc phục',source,valid(f.due_date)?'Thiếu người phụ trách.':'Chưa rõ hạn.','Xác nhận người phụ trách và hạn xử lý.');
   }
 }
 const disputed=new Set(issues.filter(i=>i.rule==='CROSS_DUP').map(i=>i.source));
 const dupIds=new Set([...invoices.values()].filter(rows=>rows.length>1).flat().map(v=>v.id));
 const existingRefs=new Set(entries.filter(j=>!j.reversedById&&!j.reversesId&&j.sourceRef).map(j=>j.sourceRef));
 const eligible=new Map(live.filter(v=>!(v.sourceRef&&existingRefs.has(v.sourceRef))&&!dupIds.has(v.id)&&!disputed.has(ref(v))).map(v=>[ref(v),v]));
 for(const item of issues){
   if(item.rule==='NO_LINK'&&eligible.has(item.source)&&validBooks&&balanced){
     const v=eligible.get(item.source);
     const draft=journalDraft(a,v);
     if(draft)item.draft=draft;
   }
   if(threshold&&Number.isSafeInteger(item.value)&&item.value>=threshold)item.material=true;
 }
 const order={urgent:0,check:1,missing:2};
 issues.sort((x,y)=>order[x.level]-order[y.level]||(y.value||0)-(x.value||0));
 return {workspace,company:a.listWorkspaces().find(w=>w.id===workspace)?.name||workspace,start,end,today,
  coverage:{openFindings:findings.length,vouchers:live.length,posted:active.length,bank:statements.length,debts:debts.length,incomplete,scan:scan?.cases.length??null},
  threshold,forecast,assumptions,cash:trusted?cash:null,cashToday,cashProof,futureCash,due,week,dueRefs,schedule,issues,gaps};
}
if(typeof module!=='undefined')module.exports={build};
if(!g.document)return;
const doc=g.document, esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const routes={ledgers:'Sổ cái',findings:'Phát hiện',cashbank:'Tiền và ngân hàng',journal:'Ghi sổ',vouchers:'Chứng từ',arap:'Công nợ',inventory:'Kho',tax:'Thuế',smart_scan:'Smart Scan'};
let current,stamp='',timer,exportTime=-Infinity;
const user=()=>g.getCloudSession?.()?.user?.id||g.getCloudSession?.()?.user?.username||'local';
function card(i,n){
 return '<details class="dr-item"><summary><span class="dr-level '+i.level+'">'+label[i.level]+'</span><b>'+esc(i.title)+(i.material?' · Đạt ngưỡng tham khảo':'')+'</b></summary>'+
  '<div class="dr-proof"><b>Nguồn</b><p>'+esc(i.source)+'</p><b>Đối chiếu</b><p>'+esc(i.proof)+'</p>'+
  (i.entries?.length?'<details><summary>'+i.entries.length+' dòng liên quan</summary>'+i.entries.slice(0,30).map(e=>'<p>'+esc(e)+'</p>').join('')+(i.entries.length>30?'Xem đủ trong tệp bằng chứng.':'')+'</details>':'')+
  (i.draft?'<details class="dr-draft"><summary>Bút toán nháp · chờ duyệt</summary><p>'+esc(i.draft.date)+' · '+esc(i.draft.desc)+'</p>'+i.draft.lines.map(l=>'<p>'+esc((l.debit?'Nợ ':'Có ')+l.account+' · '+money(l.debit||l.credit))+'</p>').join('')+i.draft.warnings.map(w=>'<p>'+esc(w)+'</p>').join('')+'<small>Chưa ghi sổ. So bản gốc, điều kiện thuế và bút toán nhập tay trước khi duyệt.</small></details>':'')+
  '<b>Đề xuất để duyệt</b><p>'+esc(i.action)+'</p><button type="button" data-dr-open="'+n+'">Mở '+routes[i.module]+' →</button></div></details>';
}
function paint(el,r,when){
 const main=el.closest('#view-dashboard')||g.AccountingPro.getActiveModule()==='overview';
 const limit=10,issues=r.issues,top=issues[0],urgent=issues.filter(x=>x.level==='urgent').length;
 const open=el.querySelector('.dr-main')?.open||false;
 const c=r.coverage;
 const count=issues.length?issues.length+' cần xem':r.gaps.length?'Thiếu dữ liệu':'Chưa có cảnh báo';
 const preview=top?top.title+(top.value>0?' · '+money(top.value):''):r.gaps[0]||'Chưa thấy bất thường trong các phép kiểm tra đã chạy.';
 el.innerHTML='<details class="dr-main" '+(open?'open':'')+'><summary><span class="dr-heading"><strong>Góc điều hành</strong><span class="dr-count '+(urgent?'urgent':'')+'">'+count+'</span></span>'+
 (main||urgent?'<span class="dr-preview">'+esc(preview)+'</span>':'')+'</summary>'+
 '<div class="dr-inner"><small>'+esc(r.company)+' · '+esc(r.start)+' – '+esc(r.end)+'<br>Kiểm tra lúc '+esc(when)+' · Giờ Việt Nam</small>'+
 '<div class="dr-metrics">'+[['Tiền cuối kỳ',r.cash],['Thu quá hạn',r.due.AR],['Trả quá hạn',r.due.AP],['Trả 7 ngày tới',r.week.AP]].map(([t,v],i)=>'<div><small>'+t+'</small><b>'+(i&&!c.debts?'Chưa rõ':i&&c.incomplete?'Tạm tính '+money(v):money(v))+'</b></div>').join('')+'</div>'+
 '<div class="dr-tools"><button type="button" data-dr-ask="Cần ưu tiên việc gì hôm nay?">Hỏi Trợ lý AI</button><button type="button" data-dr-ask="Tại sao có lãi nhưng không có tiền?">Lãi và tiền</button></div>'+
 '<details class="dr-coverage dr-forecast"><summary>Dòng tiền 7 · 30 · 90 ngày</summary>'+
 (r.forecast.length?'<p>Tiền đến '+esc(r.today)+' · '+money(r.cashToday)+'</p>'+scenarios(r).map(line=>'<p>'+esc(line)+'</p>').join('')+'<small>'+esc(assumptions)+'</small>':'<p>Chưa đủ căn cứ. Cần số dư cân đối trong kỳ hiện tại và lịch nợ hợp lệ. Kiểm tra khoản trùng, quá trả hoặc thiếu ngày.</p>')+'</details>'+
 '<details class="dr-coverage"><summary>Nguồn và giới hạn</summary><p>Trong kỳ có '+c.vouchers+' chứng từ, '+c.posted+' bút toán đã ghi và '+c.bank+' dòng sao kê.</p>'+
 (r.threshold?'<p>Ngưỡng sàng lọc tham khảo bằng 1% trị tuyệt đối doanh thu kỳ · '+money(r.threshold)+'. Không phải hạn mức phê duyệt hay kết luận trọng yếu.</p>':'<p>Chưa xác định ngưỡng theo doanh thu.</p>')+
 '<p>Tiền theo sổ cuối kỳ là tổng số dư Nợ trừ Có TK 111 và 112. Công nợ theo danh sách hiện tại ('+c.debts+' dòng) tại '+r.today+'. Lịch 7 ngày gồm hôm nay, không gồm nợ quá hạn. Kho và Smart Scan theo hồ sơ hiện tại ('+(c.scan??'chưa rõ')+' bộ đã phân nhóm). Kiểm toán chỉ xét phát hiện chưa đóng gắn đúng hồ sơ ('+c.openFindings+').</p>'+
 (r.cashToday!==null?'<p>Tiền đến hôm nay '+money(r.cashToday)+' sau khi loại phát sinh tương lai '+money(r.futureCash)+'.</p>':'')+
 r.cashProof.map(x=>'<p>'+esc(x)+'</p>').join('')+
 r.dueRefs.slice(0,20).map(x=>'<p>'+esc(x)+'</p>').join('')+(r.dueRefs.length>20?'<p>Xem đủ trong tệp bằng chứng.</p>':'')+
 r.gaps.map(x=>'<p>• '+esc(x)+'</p>').join('')+'</details>'+
 '<p class="dr-note">'+urgent+' ưu tiên · Các dấu hiệu có thể cùng thuộc một giao dịch. Không cộng thành thiệt hại.</p>'+
 '<div class="dr-list"></div><div class="dr-tools"><button type="button" data-dr-export>Xuất bằng chứng</button><button type="button" data-dr-refresh>Kiểm tra lại</button></div><small role="status"></small></div></details>';
 let offset=0;
 const page=()=>{
  const list=el.querySelector('.dr-list');
  list.querySelector('[data-dr-more]')?.remove();
  list.insertAdjacentHTML('beforeend',issues.slice(offset,offset+limit).map((x,i)=>card(x,i+offset)).join(''));
  offset+=limit;
  if(offset<issues.length)list.insertAdjacentHTML('beforeend','<button type="button" data-dr-more>Xem thêm ('+(issues.length-offset)+')</button>');
 };
 page();
 el.onclick=e=>{
  const btn=e.target.closest('button');if(!btn||!btn.isConnected)return;
  if(btn.hasAttribute('data-dr-more'))return page();
  const refresh=btn.hasAttribute('data-dr-refresh');
  const id=btn.dataset.drOpen;
  if(!scan(refresh)||refresh)return;
  if(current!==r){
    el.querySelector('[role=status]').textContent='Dữ liệu đã thay đổi. Hãy kiểm tra lại trước khi tiếp tục.';
    return;
  }
  if(btn.dataset.drAsk){
    const trigger=doc.getElementById(el.closest('#view-dashboard')?'homeAssistant':'accountingAssistant');
    trigger?.click();
    const q=doc.getElementById('expertQuestion');
    if(q){if(!q.value.trim())q.value=btn.dataset.drAsk;q.focus();}
    return;
  }
  if(id!==undefined){
    const item=issues[+id];if(!item)return;
    el.querySelector('.dr-main').open=false;
    if(item.module==='findings'){g.switchTab('findings');return;}
    g.switchTab('accounting');g.AccountingPro.openModule(item.module);
    if(item.scanId&&!g.SmartScanAccounting.openTask(item.scanId))g.toast?.('Hồ sơ đã thay đổi. Hãy kiểm tra lại.','warn');
    else if(!item.scanId)g.scrollTo({top:0,behavior:'instant'});
  }else if(btn.hasAttribute('data-dr-export')){
    if(performance.now()-exportTime<800)return;
    exportTime=performance.now();
    const file={version:1,checkedAt:new Date().toISOString(),currency:'VND',note:'Dấu hiệu cần kiểm tra, không phải kết luận gian lận. Danh sách công nợ và Smart Scan theo hiện tại.',...r};
    const url=URL.createObjectURL(new Blob([JSON.stringify(file,null,2)],{type:'application/json'}));
    const link=doc.createElement('a');link.href=url;link.download='AuditPro-doi-chieu-'+r.today+'.json';link.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
    el.querySelector('[role=status]').textContent='Đã tạo tệp JSON. Chỉ chia sẻ với người được phép.';
  }
 };
}
function scan(force=false){
 clearTimeout(timer);
 const hosts=doc.querySelectorAll('[data-director]');
 try{
   const r=build(g.AccountingPro,g.SmartScanAccounting),key=JSON.stringify([user(),r]);
   const changed=stamp!==key;
   if(changed){stamp=key;current=r;}
   const when=new Date().toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'});
   for(const el of hosts){
     if(changed||force||!el.firstChild)paint(el,current,when);
     else el.querySelector('.dr-inner>small').lastChild.textContent='Kiểm tra lúc '+when+' · Giờ Việt Nam';
     if(force)el.querySelector('[role=status]').textContent='Đã kiểm tra lại.';
   }
   return true;
 }catch(e){
   stamp='';current=null;
   for(const el of hosts){
    el.onclick=null;
    el.textContent='Góc điều hành · Chưa thể đối chiếu. Tải lại đúng hồ sơ và kiểm tra dữ liệu nguồn.';
   }
   return false;
 }
}
function schedule(){
 // Remove old references immediately on a company or period switch.
 const st=g.AccountingPro?.getState?.();
 if(current&&st&&(current.workspace!==g.AccountingPro.getActiveWorkspaceId()||current.start!==st.periodStart||current.end!==st.periodEnd)){
   for(const el of doc.querySelectorAll('[data-director]')){el.replaceChildren();el.onclick=null;}
   current=null;stamp='';
 }
 clearTimeout(timer);timer=setTimeout(()=>scan(),180);
}
g.DirectorReview={schedule,closing(){
 const r=build(g.AccountingPro,g.SmartScanAccounting);
 const stop=new Set(['PAYMENT_LINK','JE_INPUT','JE_BALANCE','JE_DATE','OPENING','DOC_INPUT','DOC_DATE']);
 const inform=new Set(['FUTURE_PAYMENT','SPLIT','STAFF_NAME','CROSS_DUP','MULTI_LINK','DOC_DIFF','DUP','BANK_MATCH','TOTAL_UNKNOWN','VAT_expired8PctVouchers']);
 return r.issues.filter(i=>stop.has(i.rule)||inform.has(i.rule)).map(i=>({
  id:i.rule,status:stop.has(i.rule)?'fail':'warn',label:i.title,detail:i.source+' · '+i.proof,module:i.module
 }));
},brief(){
 const r=build(g.AccountingPro,g.SmartScanAccounting);
 return {top:r.issues.slice(0,5),gaps:r.gaps,forecast:scenarios(r),assumptions,cash:r.cashToday,today:r.today};
}};
g.addEventListener('storage',schedule);
doc.addEventListener('visibilitychange',()=>{if(!doc.hidden)schedule();});
setInterval(()=>{if(!doc.hidden)scan();},60000);
schedule();
})(typeof window==='undefined'?globalThis:window);
