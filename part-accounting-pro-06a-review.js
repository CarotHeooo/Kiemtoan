  // A device-local review trail is separate from the ledger and never posts entries.
  let findingReview=null,scanTimer=null,scanStamp=null,scanSummary='';
  function scheduleFindingScan(){
    try{scheduleCurrentFindings();}catch(err){console.warn('Không lên lịch soát sổ',err.message);}
  }
  function scheduleCurrentFindings(){
    if(!global.document?.querySelector||typeof global.setTimeout!=='function')return;
    const summary=()=>global.document.querySelector('[data-review-summary]');
    const stamp=ledgerSnapshot,book=state,owner=bookOwner(),docs=auditStamp();
    if(findingReview&&findingReview.book!==book)findingReview=null;
    if(scanStamp&&scanStamp.docs===docs&&scanStamp.book===book&&scanStamp.stamp===stamp&&scanStamp.owner===owner&&ledgerIsCurrent()){
      if(summary())summary().textContent=scanSummary;
      return;
    }
    global.clearTimeout(scanTimer);
    scanTimer=global.setTimeout(()=>{
      if(book!==state||stamp!==ledgerSnapshot||bookPending||owner!==bookOwner())return;
      try{
        if(!ledgerIsCurrent()||state.recoveryNotice)throw Error('Sổ đã đổi');
        const p=runProactiveAuditPipeline();
        const n=p.exceptions.length,missing=p.sequenceGaps.length+p.recipientGaps.length;
        scanSummary='Soát sổ · '+n+' cảnh báo · '+missing+' mục cần bổ sung'+(n?' · '+p.exceptions[0].title:' · Xem chi tiết');
        scanStamp={book,stamp,owner,docs};
        if(summary())summary().textContent=scanSummary;
      }catch(err){
        if(summary())summary().textContent='Chưa kiểm tra được sổ · Tải lại để đối chiếu';
        console.warn('Soát sổ',err.message);
      }
    },350);
  }

  function reviewScope(){
    const user=global.getCloudSession?.()?.user;
    return 'ap_review_v1:'+JSON.stringify([user?.id||user?.username||'local',getActiveWorkspaceId(),state.periodStart,state.periodEnd]);
  }
  function reviewHistory(key){
    const raw=getStorage().getItem(key);
    const list=JSON.parse(raw??'[]');
    if(!Array.isArray(list)||list.some(x=>!x?.key||!x.version||!x.by||!x.at||!x.note))throw Error('Lịch sử lỗi, giữ nguyên dữ liệu.');
    return {list,raw};
  }
  function reviewLabel(row){
    const last=row.history.at(-1);
    if(!last)return row.repeated?'Lặp lại dấu hiệu đã soát · Cần kiểm tra':'Chưa soát';
    return last.version===row.version?last.status:'Bằng chứng thay đổi · Soát lại';
  }
  function prepareReview(p){
    const key=reviewScope(),book=state;
    let records;
    try{records=reviewHistory(key);}catch(err){findingReview=null;return '<p>Không đọc được lịch sử. Chưa thể xác nhận.</p>';}
    const journal=new Map(),vouchers=new Map(),events=new Map();
    for(const j of aiJournals())journal.set(j.code,journal.has(j.code)?null:j);
    for(const v of aiVouchers())vouchers.set(v.id,vouchers.has(v.id)?null:v);
    for(const log of records.list){
      if(!events.has(log.key))events.set(log.key,[]);
      events.get(log.key).push(log);
    }
    const closed=new Map();
    for(const group of events.values()){
      const last=group.at(-1);
      if(last.pattern&&last.status==='Đã xử lý')closed.set(last.pattern,last.key);
    }
    const balances=computeAccountBalances(),index=new Map();
    const rows=p.exceptions.map((e,i)=>{
      const refs=[...new Set(e.evidenceRefs)];
      const entries=refs.map(code=>journal.get(code)).filter(Boolean);
      const docs=[...new Set(entries.map(j=>j.voucherId).filter(Boolean))].map(id=>vouchers.get(id)).filter(Boolean);
      if(e.voucherId&&vouchers.has(e.voucherId))docs.push(vouchers.get(e.voucherId));
      const id=checksumString(JSON.stringify([e.code,e.voucherId,e.journal||'',e.title.replace(/^\d+ /,''),e.journal?null:refs]));
      const version=checksumString(JSON.stringify([e.why,e.exposure??e.amount,refs,entries,docs,e.journal||e.voucherId?null:balances]));
      const m=entries.find(j=>j.code===e.journal)?.glInfo;
      const pattern=m?.invoice&&(m.mst||m.party)?checksumString(JSON.stringify([e.code,m.mst||m.party,m.series||'',AuditInput.invoiceKey(m.invoice)])):null;
      const repeated=!!pattern&&closed.has(pattern)&&closed.get(pattern)!==id;
      const row={i,key:id,version,e,entries,docs,pattern,repeated,history:events.get(id)||[]};
      index.set(e,row);return row;
    });
    findingReview={key,book,docs:auditStamp(),owner:bookOwner(),stamp:ledgerSnapshot,records,rows,index,balances,p};
    const above=rows.filter(r=>r.e.aboveThreshold).length;
    return '<div style="margin-bottom:12px;overflow-wrap:anywhere"><b>Hồ sơ đối chiếu · '+esc(state.periodLabel)+'</b><p>'+
      (p.screeningThreshold?above+' mục đạt ngưỡng tham khảo '+fmt(p.screeningThreshold)+' (1% trị tuyệt đối doanh thu kỳ).':'Chưa có cơ sở đặt ngưỡng doanh thu.')+
      ' Không cộng các cảnh báo thành thiệt hại.</p><button type="button" class="btn-secondary btn-sm" data-acc-act="review-export">Xuất hồ sơ JSON</button>'+
      '<details><summary style="padding:10px 0">Nhật ký soát xét trên máy ('+records.list.length+')</summary>'+
      records.list.slice().reverse().map(x=>'<p>'+esc([x.at,x.by,x.rule,x.ref,x.status,x.note].join(' · '))+'</p>').join('')+'</details></div>';
  }
  function reviewControl(e){
    const row=findingReview?.index.get(e);
    if(!row)return '';
    return '<details data-review="'+row.i+'" style="margin:6px 0;padding:8px;border:1px solid currentColor;border-radius:10px"><summary style="cursor:pointer;padding:6px 0">Soát xét · '+esc(reviewLabel(row))+'</summary>'+
      '<button type="button" class="btn-secondary btn-sm" data-acc-act="review-open">Xem nguồn và xử lý</button><div data-review-form></div></details>';
  }
  function reversalScenario(r,row){
    const e=row.e,j=row.entries.find(x=>x.code===e.journal);
    if(!['DUP_INV','DOUBLE_PAY_NEG_AP'].includes(e.code)||!j||row.entries.length!==2||j.reversedById||j.reversesId)return null;
    const deltas=new Map();
    for(const l of j.lines)deltas.set(l.account,(deltas.get(l.account)||0)+toMinor(l.credit||0)-toMinor(l.debit||0));
    if([...deltas.values()].reduce((s,x)=>s+x,0)!==0)return null;
    const lines=[];
    for(const [account,delta] of deltas){
      const b=r.balances.find(b=>b.code===account);
      if(!b)return null;
      const before=toMinor(b.closeD)-toMinor(b.closeC);
      if(!Number.isSafeInteger(before+delta))return null;
      lines.push({account,debit:fromMinor(Math.max(0,delta)),credit:fromMinor(Math.max(0,-delta)),before:fromMinor(before),after:fromMinor(before+delta)});
    }
    return {code:j.code,lines,condition:'Chỉ khi chứng minh ghi sổ hai lần cho một giao dịch thực. Nếu đã chi hai lần, đối chiếu thu hồi tiền, không đảo khoản chi có thật.'};
  }
  function showReviewForm(el,r,row){
    const proposal=reversalScenario(r,row);
    const source=row.docs.map(v=>'Chứng từ '+(v.docNo||v.code||v.id)+' · '+v.docDate+' · '+(v.party||v.partner||'')+' · '+fmt(v.amount)+' · '+(v.sourceRef||'chưa có mã nguồn')).join('\n');
    const text=[source||'Chưa xác minh chứng từ gốc trong kỳ.',...row.history.map(x=>[x.at,x.by,x.status,x.note].join(' · '))];
    if(proposal)text.push('Mô phỏng đảo '+proposal.code+' · không ghi sổ',proposal.condition,'Số dư Nợ trừ Có trước → sau',
      ...proposal.lines.map(l=>'TK '+l.account+' · '+(l.debit?'Nợ '+fmt(l.debit):'Có '+fmt(l.credit))+' · '+fmt(l.before)+' → '+fmt(l.after)));
    el.innerHTML='<p style="white-space:pre-wrap">'+esc(text.join('\n'))+'</p><label>Kết quả đối chiếu<select class="ap-acc-input" style="width:100%"><option>Đang kiểm tra</option><option>Thiếu bằng chứng</option><option>Đã xử lý</option><option>Hợp lệ sau đối chiếu</option><option>Mở lại</option></select></label>'+
      '<label>Ghi chú và mã bằng chứng<textarea class="ap-acc-input" style="width:100%" maxlength="600" rows="3"></textarea></label>'+
      '<button type="button" class="btn-primary btn-sm">Lưu nhận xét</button><p role="status"></p>';
    const save=el.querySelector('button');
    save.onclick=async()=>{
      if(save.disabled)return;
      save.disabled=true;
      const msg=el.querySelector('[role=status]');
      try{
        const note=el.querySelector('textarea').value.trim(),status=el.querySelector('select').value;
        if(!note)throw Error('Cần ghi căn cứ đối chiếu.');
        if(!global.navigator?.locks?.request)throw Error('Trình duyệt chưa hỗ trợ khóa ghi an toàn.');
        await global.navigator.locks.request(r.key,()=>{
          assertReview(r);
          const user=global.getCloudSession?.()?.user;
          if(['readonly','read_only','viewer'].includes(String(user?.role||'').trim().toLowerCase()))throw Error('Tài khoản chỉ đọc.');
          if(isPeriodLocked(state.periodLabel))throw Error('Kỳ đã khóa.');
          const history=reviewHistory(r.key);
          if(history.raw!==r.records.raw)throw Error('Lịch sử đã đổi. Mở lại Trợ lý AI.');
          const by=user?.username||user?.id||'Cục bộ · chưa xác thực';
          const last=row.history.at(-1);
          if(last?.version===row.version&&last.status===status&&last.note===note&&last.by===by)throw Error('Nhận xét đã lưu.');
          const log={key:row.key,pattern:row.pattern,version:row.version,rule:row.e.code,ref:row.e.journal||row.e.title,at:new Date().toISOString(),by,status,note};
          const raw=JSON.stringify([...history.list,log]);
          getStorage().setItem(r.key,raw);
          r.records.raw=raw;r.records.list.push(log);row.history.push(log);
          el.closest('details').querySelector('summary').textContent='Soát xét · '+status;
          msg.textContent='Đã lưu trên máy. Cảnh báo vẫn được kiểm tra.';
        });
      }catch(err){msg.textContent=err.message;}finally{save.disabled=false;}
    };
  }
  function assertReview(r){
    if(!r||r!==findingReview||bookPending||state!==r.book||state.recoveryNotice||r.owner!==bookOwner()||r.docs!==auditStamp()||
       r.stamp!==ledgerSnapshot||!ledgerIsCurrent()||reviewScope()!==r.key)throw Error('Sổ hoặc tài khoản đã đổi. Mở lại Trợ lý AI.');
  }
  function handleReview(act,btn,root){
    const r=findingReview;
    try{
      assertReview(r);
      if(act==='review-open'){
        const detail=btn.closest('[data-review]');
        showReviewForm(detail.querySelector('[data-review-form]'),r,r.rows[Number(detail.dataset.review)]);
        btn.hidden=true;return;
      }
      if(act!=='review-export')return;
      if(reviewHistory(r.key).raw!==r.records.raw)throw Error('Lịch sử vừa đổi. Mở lại Trợ lý AI.');
      if(root.reviewExported&&Date.now()-root.reviewExported<800)return;
      root.reviewExported=Date.now();
      const items=r.rows.map(row=>({id:row.key,version:row.version,finding:row.e,status:reviewLabel(row),
        journals:row.entries.map(j=>j.id),vouchers:row.docs.map(v=>v.id),simulation:reversalScenario(r,row)}));
      const report={workspace:getActiveWorkspaceId(),start:state.periodStart,end:state.periodEnd,exportedAt:new Date().toISOString(),
        threshold:r.p.screeningThreshold,thresholdBasis:'1% trị tuyệt đối doanh thu kỳ, 0 nếu chưa có cơ sở',items,history:r.records.list,sequenceGaps:r.p.sequenceGaps,recipientGaps:r.p.recipientGaps,
        balances:r.balances,journals:[...new Set(r.rows.flatMap(row=>row.entries))],vouchers:[...new Set(r.rows.flatMap(row=>row.docs))]};
      const url=URL.createObjectURL(new Blob([JSON.stringify(report)],{type:'application/json'}));
      const link=global.document.createElement('a');
      link.href=url;link.download='AuditPro-doi-chieu-'+state.periodLabel+'.json';link.click();
      global.setTimeout(()=>URL.revokeObjectURL(url),30000);
    }catch(err){notify(err.message,'warn');}
  }

  // Never join audit and accounting records by invoice number alone.
  function auditDocuments(){
    const ws=getActiveWorkspaceId();
    return (Array.isArray(global.APP?.documents)?global.APP.documents:[]).filter(d=>d?.id&&!d.deletedAt&&!d.deleted&&!d._deleted&&
      [d.workspaceId,d.profileId].every(v=>!v||String(v)===ws));
  }
  function linkedAuditId(v){
    if(typeof v.sourceRef==='string'&&v.sourceRef.startsWith('audit:'))return v.sourceRef.slice(6);
    if(v.enteredBy==='Bridge AuditPro')return /^Liên kết từ AuditPro \(([^)]+)\)$/.exec(v.desc)?.[1];
  }
  function auditChecks(vouchers){
    const index=new Map(),result=[];
    for(const d of auditDocuments())index.set(String(d.id),index.has(String(d.id))?null:d);
    for(const v of vouchers){
      const id=linkedAuditId(v);
      if(!id)continue;
      const d=index.get(id),issues=[];
      let diff=0,missing=false;
      if(!d){issues.push('Không tìm được duy nhất chứng từ gốc trong phạm vi hồ sơ.');missing=true;}
      else{
        const total=String(d.total??'').trim();
        if(!/^\d+$/.test(total)||!Number.isSafeInteger(Number(total))||Number(total)<=0||v.vatIncluded===false||v.amountIncludesVat===false){
          issues.push('Chưa đối chiếu được tổng gồm thuế.');missing=true;
        }else if(Number(total)!==Number(v.amount)){
          diff=Math.abs(Number(total)-Number(v.amount));
          issues.push('Tổng kiểm toán '+fmt(Number(total))+' · kế toán '+fmt(v.amount)+' · lệch '+fmt(diff));
        }
        for(const [label,a,b] of [['Ngày',d.doc_date,v.docDate],['Số',d.doc_number,v.docNo],['Đối tác',d.vendor,v.party]]){
          if(!a||!b){issues.push('Thiếu '+label.toLowerCase());missing=true;}
          else if(String(a).trim()!==String(b).trim())issues.push(label+' kiểm toán '+a+' · kế toán '+b);
        }
      }
      if(issues.length)result.push({code:missing?'AUDIT_SOURCE_GAP':'AUDIT_SOURCE_DIFF',sev:'P1',amount:0,exposure:diff,
        title:'Đối chiếu nguồn kiểm toán · '+v.docNo,why:'Mã nguồn '+id+' · '+issues.join(' · '),auditId:id,voucherId:v.id,
        date:v.docDate,party:v.party,action:'Kiểm tra bản gốc và phạm vi hồ sơ trước khi sửa.'});
    }
    return result;
  }
  function readAuditVouchers(){
    if(bookPending||!ledgerIsCurrent()||state.recoveryNotice||['readonly','viewer','read_only'].includes(String(global.getCloudSession?.()?.user?.role||'').trim().toLowerCase()))
      return notify('Chưa thể ghi vào hồ sơ hiện tại.','warn');
    const docs=auditDocuments(),groups=[...new Set(docs.map(d=>String(d.audit_id||'')))];
    if(!groups.length)return notify('Chưa có chứng từ phù hợp với hồ sơ.','info');
    const labels=groups.map(id=>global.APP.audits?.find(a=>a.id===id)?.name||id||'Chưa gắn cuộc kiểm toán');
    const choice=groups.length===1?'1':global.prompt('Chọn cuộc kiểm toán theo số thứ tự\n'+labels.map((x,i)=>(i+1)+'. '+x).join('\n'));
    if(choice===null)return;
    const n=Number(choice)-1;
    if(!Number.isInteger(n)||n<0||n>=groups.length)return notify('Chưa chọn đúng cuộc kiểm toán.','warn');
    const selected=docs.filter(d=>String(d.audit_id||'')===groups[n]);
    const company=listWorkspaces().find(x=>x.id===getActiveWorkspaceId())?.name||getActiveWorkspaceId();
    if(!global.confirm('Đối chiếu '+labels[n]+' với '+company+' · '+state.periodLabel+'? Chỉ thêm chứng từ trong kỳ, không tự ghi sổ. Hãy xác nhận các tệp cùng công ty.'))return;
    const ids=new Map();
    for(const d of docs)ids.set(String(d.id),(ids.get(String(d.id))||0)+1);
    let added=0,skipped=0,invalid=0,failed=0;
    for(const d of selected){
      const id=String(d.id);
      if(!d.doc_number||!d.vendor||!isValidIsoDate(d.doc_date)||ids.get(id)!==1){invalid++;continue;}
      if(!aiInPeriod(d.doc_date)||state.vouchers.some(v=>!v.voided&&linkedAuditId(v)===id)){skipped++;continue;}
      const dt=String(d.doc_type||'').trim().toLowerCase();
      let type=/^phiếu thu/.test(dt)?'Phiếu thu':/^phiếu chi/.test(dt)?'Phiếu chi':
        /bán|doanh thu|đầu ra/.test(dt)?'Hóa đơn đầu ra':/hóa đơn đầu vào|mua hàng|hoá đơn đầu vào/.test(dt)?'Hóa đơn đầu vào':'';
      if(/^(hóa đơn|hoá đơn)$/.test(dt)){
        const direction=global.prompt('Hóa đơn '+d.doc_number+' · '+d.vendor+'\n1. Mua vào\n2. Bán ra\nHủy để bỏ qua');
        if(direction==='1'||direction==='2')type=direction==='1'?'Hóa đơn đầu vào':'Hóa đơn đầu ra';
      }
      if(!type||!/^\d+$/.test(String(d.total))){invalid++;continue;}
      const invoice=type.startsWith('Hóa đơn');
      let rate=d.vat_rate??d.vatRate;
      if(invoice&&rate==null&&/^\d+$/.test(String(d.vat))&&Number(d.subtotal)>0)
        rate=[0,5,8,10].find(k=>Math.round(Number(d.subtotal)*k/100)===Number(d.vat));
      if(invoice&&(!/^\d+(\.\d+)?$/.test(String(rate))||d.vat!=null&&d.subtotal!=null&&Math.round(Number(d.subtotal)*Number(rate)/100)!==Number(d.vat))){invalid++;continue;}
      const res=addVoucher({type,docNo:d.doc_number,docDate:d.doc_date,party:d.vendor,amount:Number(d.total),
        vatRate:invoice?Number(rate):0,vatIncluded:true,vatAmount:invoice?d.vat:undefined,amountExVat:invoice?d.subtotal:undefined,
        series:d.series||'',sourceRef:'audit:'+id,rejectDuplicate:true,desc:'Liên kết từ AuditPro ('+id+')',enteredBy:'Bridge AuditPro'});
      if(res.ok)added++;
      else if(res.errors?.some(msg=>/không lưu|bộ nhớ|không thể lưu/i.test(msg)))failed++;
      else invalid++;
    }
    render();
    notify('Đã liên kết '+added+' · trùng hoặc ngoài kỳ '+skipped+' · cần kiểm tra '+invalid+' (mã, ngày, loại, chiều mua/bán, thuế hoặc số tiền) · lỗi không lưu được '+failed+'.',invalid||failed?'warn':'success');
  }

  function auditStamp(){
    return checksumString(JSON.stringify(auditDocuments().map(d=>[d.id,d.doc_number,d.doc_date,d.total,d.vendor])));
  }
