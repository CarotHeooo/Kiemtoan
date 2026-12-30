// Shared by Smart Scan and Kiểm toán. All amounts are integer VND.
// A matching total is not proof of allocation, payment, authenticity or tax eligibility.
(function(global){
  'use strict';
  const text=x=>String(x??'').trim();
  const norm=x=>text(x).normalize('NFC').toLowerCase().replace(/\s+/g,' ');
  const tax=x=>text(x).replace(/[. -]/g,'');
  const money=x=>Number.isSafeInteger(x)?x.toLocaleString('vi-VN')+'đ':'Chưa rõ';
  function amount(raw){
    if(raw==null||!text(raw))return null;
    const n=AuditInput.vnd(raw);
    return Number.isSafeInteger(n)&&n>0?n:null;
  }
  function settlements(bills,legs){
    const seen=new Set(),ids=new Set(),reasons=[];
    const sum=(list,side)=>{
      if(!list.length){reasons.push('Thiếu '+side);return null;}
      let total=0;
      for(const x of list){
        const n=amount(x.amount),ref=text(x.ref).toUpperCase();
        if(!ref||!x.id||n===null||x.unclear){reasons.push('Chưa rõ '+side+' · '+(ref||x.id||'thiếu mã'));return null;}
        const key=JSON.stringify([side,ref]);
        if(ids.has(x.id)||seen.has(key)){reasons.push('Trùng tham chiếu '+ref);return null;}
        seen.add(key);ids.add(x.id);total+=n;
        if(!Number.isSafeInteger(total)){reasons.push('Tổng vượt giới hạn tính chính xác');return null;}
      }
      return total;
    };
    const expected=sum(bills,'hóa đơn'),paid=sum(legs,'giao dịch');
    const delta=reasons.length?null:paid-expected;
    return {expected,paid,delta,reasons,summary:reasons.length?reasons.join(' · '):
      'Hóa đơn '+money(expected)+' · Giao dịch '+money(paid)+' · '+(delta===0?'Khớp tổng, cần kiểm tra phân bổ':(delta<0?'Còn thiếu ':'Vượt ')+money(Math.abs(delta)))};
  }
  function inspect(rows){
    const issues=[],codes=new Set();
    const add=s=>{if(!codes.has(s)){codes.add(s);issues.push(s);}};
    const invoice=[],cash=[],bank=[],parties=new Set(),taxes=new Set(),scopes=new Set();
    for(const d of rows){
      const id=text(d.doc_number)||d.id;
      const kind=norm(d.doc_type),n=amount(d.total);
      if(!d.audit_id)add('Thiếu cuộc kiểm toán · '+id);else scopes.add(d.audit_id);
      if(!text(d.doc_number)||!AuditInput.isISO(d.doc_date))add('Thiếu số hoặc ngày hợp lệ · '+id);
      if(!norm(d.vendor))add('Thiếu đối tác · '+id);else parties.add(norm(d.vendor));
      if(!/^\d{10}(?:\d{3})?$/.test(tax(d.tax_code)))add('Thiếu MST hợp lệ · '+id);else taxes.add(tax(d.tax_code));
      if(n===null)add('Thiếu số tiền dương hợp lệ · '+id);
      const row={id:d.id,ref:d.doc_number,amount:n,date:d.doc_date};
      if(/^hóa đơn|^hoá đơn/.test(kind))invoice.push(row);
      else if(/^phiếu chi|^phiếu thu|^ủy nhiệm chi/.test(kind))cash.push({...row,kind});
      else if(/^sao kê|^giấy báo (nợ|có)/.test(kind))bank.push({...row,kind});
    }
    if(scopes.size>1)add('Chứng từ thuộc nhiều cuộc kiểm toán. Không ghép chéo.');
    if(parties.size>1)add('Tên đối tác không đồng nhất. Xác minh tên pháp lý.');
    if(taxes.size>1)add('Khác mã số thuế. Kiểm tra đúng đối tác.');
    const directions=new Set();
    for(const {kind} of [...cash,...bank]){
      if(/^(phiếu thu|giấy báo có)/.test(kind))directions.add('thu');
      if(/^(phiếu chi|ủy nhiệm chi|giấy báo nợ)/.test(kind))directions.add('chi');
    }
    if(directions.size>1)add('Có cả thu và chi. Tách theo chiều tiền trước khi kết luận.');
    const results=[];
    if(!issues.length&&invoice.length&&(cash.length||bank.length)){
      for(const [label,legs] of [['Phiếu',cash],['Ngân hàng',bank]]){
        if(!legs.length)continue;
        const result=settlements(invoice,legs);
        results.push(label+' · '+result.summary+' · '+legs.map(x=>x.ref).join(', '));
        if(result.delta!==0)add(label+' · '+result.summary);
        if(legs.some(x=>invoice.every(h=>x.date<h.date)))add('Giao dịch trước ngày lập hóa đơn. Kiểm tra hợp đồng và ứng trước.');
      }
    }else if(!issues.length&&new Set(rows.map(d=>amount(d.total))).size>1)add('Số tiền khác nhau. Kiểm tra từng loại chứng từ và căn cứ so sánh.');
    return {issues,results};
  }
  function indexDocs(rows){
    const ids=new Map(),numbers=new Map();
    for(const d of rows||[]){
      if(!d?.id||d.deletedAt||d.deleted||d._deleted)continue;
      ids.set(d.id,ids.has(d.id)?null:d);
      const key=identity(d);
      if(key){const list=numbers.get(key)||[];list.push(d);numbers.set(key,list);}
    }
    return {ids,numbers};
  }
  function identity(d){
    if(!/^hóa đơn|^hoá đơn/.test(norm(d.doc_type))||!d.audit_id||!text(d.doc_number)||!tax(d.tax_code)||!AuditInput.isISO(d.doc_date))return '';
    return JSON.stringify([d.audit_id,tax(d.tax_code),d.doc_date.slice(0,4),norm(d.series||d.invoice_series),norm(d.doc_number)]);
  }
  function recheck(f,idx){
    const rows=[],issues=[],refs=Array.isArray(f.doc_refs)?[...new Set(f.doc_refs)].sort():[];
    if(!refs.length)issues.push('Chưa có bằng chứng');
    for(const id of refs){
      const d=idx.ids.get(id);
      if(!d||!f.audit_id||d.audit_id!==f.audit_id||['draft','pending','rejected','voided','cancelled','nháp','chờ duyệt','từ chối','đã hủy'].includes(norm(d.status))){
        issues.push('Tài liệu thiếu, trùng mã, chưa duyệt hoặc sai cuộc kiểm toán · '+id);continue;
      }
      rows.push(d);
      if(!text(d.doc_number)&&!d.image_data&&!d.file_key&&!d.file_hash)issues.push('Thiếu định danh nguồn · '+id);
      if((idx.numbers.get(identity(d))||[]).length>1)issues.push('Nghi trùng hóa đơn · '+d.doc_number);
    }
    const stamp=JSON.stringify(rows.map(d=>[d.id,d.audit_id,d.updated_at,d.doc_type,d.doc_number,d.doc_date,d.vendor,d.tax_code,d.series,d.invoice_series,d.total,d.status,d.file_hash,d.file_key,d.image_data?.length,
      ...[d.subtotal,d.vat,d.payment_method,d.has_signature,d.currency,d.vat_rate,d.file_sha256]
        .map((value,key)=>[key,value]).filter(([,value])=>value!=null&&value!=='')]));
    const changed=f.evidenceSnapshot&&stamp!==f.evidenceSnapshot;
    if(f.status==='Đã đóng'&&(!f.evidenceSnapshot||changed))issues.push(changed?'Bằng chứng đã thay đổi':'Chưa có mốc đối chiếu');
    return {rows,issues,stamp,reopen:f.status==='Đã đóng'&&issues.length>0};
  }
  function plan(id,docs,findings){
    const rows=docs.filter(d=>d&&d.audit_id===id&&!d.deletedAt&&!d.deleted&&!d._deleted);
    const idx=indexDocs(rows),tasks=[];
    for(const group of idx.numbers.values())if(group.length>1)
      tasks.push({rank:0,title:'Nghi trùng số hóa đơn',refs:group.map(d=>d.id),action:'So ký hiệu, bản XML và giao dịch thanh toán. Chưa cộng thành thiệt hại.'});
    for(const f of findings.filter(x=>x?.audit_id===id)){
      const check=recheck(f,idx);
      if(check.issues.length)tasks.push({rank:check.reopen?0:1,title:(check.reopen?'Cần mở lại · ':'Cần bổ sung · ')+f.title,refs:[f.id,...(Array.isArray(f.doc_refs)?f.doc_refs:[])],action:check.issues.join(' · ')});
    }
    const series=new Map();
    for(const d of rows){
      if(!identity(d)||!amount(d.total))continue;
      const key=JSON.stringify([tax(d.tax_code),norm(d.doc_type)]);
      const arr=series.get(key)||[];arr.push(d);series.set(key,arr);
    }
    for(const arr of series.values()){
      arr.sort((a,b)=>a.doc_date.localeCompare(b.doc_date));
      let history=[],sameDay=[];
      for(const d of arr){
        if(sameDay.length&&sameDay[0].doc_date!==d.doc_date){
          history=history.concat(sameDay).slice(-20);
          sameDay=[];
        }
        const prior=history;
        if(prior.length>=5){
          const a=prior.map(x=>amount(x.total)).sort((x,y)=>x-y);
          const med=(a[Math.floor((a.length-1)/2)]+a[Math.floor(a.length/2)])/2;
          if(amount(d.total)>=3*med)tasks.push({rank:1,title:'Giá trị hóa đơn bất thường · '+d.doc_number,
            refs:[d.id,...prior.map(x=>x.id)],action:money(amount(d.total))+' so với trung vị '+med.toLocaleString('vi-VN')+'đ của '+prior.length+' hóa đơn trước. Ngưỡng sàng lọc 3 lần. So khối lượng, đơn giá và hợp đồng.'});
        }
        sameDay.push(d);if(sameDay.length>20)sameDay.shift();
      }
    }
    if(!rows.length)tasks.push({rank:0,title:'Chưa có tài liệu',refs:[id],action:'Bổ sung phạm vi và dữ liệu gốc trước khi đánh giá.'});
    return tasks.sort((a,b)=>a.rank-b.rank);
  }
  // Legacy codes are usable only when there is one unambiguous owner. An ID always wins.
  function scopedFindings(audit,audits,rows){
    const code=text(audit.code);
    const unique=code&&audits.filter(a=>a&&text(a.code)===code).length===1;
    const result=[];
    for(const f of rows){
      if(!f)continue;
      if(text(f.audit_id)){if(f.audit_id===audit.id)result.push(f);continue;}
      if(!code||text(f.audit_code)!==code)continue;
      if(!unique)return null;
      result.push(f);
    }
    return result;
  }
  // Derived status only. Preserve original status, history and signed-off notes in backups.
  function current(rows,docs){
    const idx=indexDocs(docs);
    return rows.filter(Boolean).map(f=>f.status==='Đã đóng'&&recheck(f,idx).reopen?
      {...f,status:'Mở',needsEvidenceReview:true}:f);
  }
  global.AuditEvidence=Object.freeze({scopedFindings,current,settlements,inspect,indexDocs,recheck,plan});
})(globalThis);
