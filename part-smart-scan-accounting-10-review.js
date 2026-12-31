  // A score is a review hint, not a calibrated probability of correctness.
  const fieldNames={docNo:'Số chứng từ',docDate:'Ngày lập',series:'Ký hiệu',lookupCode:'Mã tra cứu',
    sellerName:'Người bán',buyerName:'Người mua',sellerMst:'MST bên bán',buyerMst:'MST bên mua',
    subtotal:'Tiền hàng',vatAmount:'Thuế GTGT',vatRate:'Thuế suất',total:'Tổng tiền',
    amountInWords:'Tiền bằng chữ',paymentMethod:'Thanh toán',address:'Địa chỉ',bankAccountNo:'Số tài khoản',
    signText:'Dòng chữ về người ký',stampText:'Dòng chữ về con dấu',contractRef:'Số hợp đồng',
    invoiceRef:'Hóa đơn tham chiếu',partnerTax:'MST đối tác',bankName:'Ngân hàng',bankOwner:'Chủ tài khoản',
    person:'Người nộp hoặc nhận',reason:'Nội dung',preparer:'Người lập',approver:'Người duyệt',
    warehouse:'Kho',receiver:'Người nhận',deliverer:'Người giao'};
  function fieldLabel(k){return Object.hasOwn(fieldNames,k)?fieldNames[k]:'Thông tin bổ sung';}
  function readScore(f){
    const valid=n=>Number.isFinite(n)&&n>=0&&n<=100?Math.floor(n):0;
    return Math.min(valid(f?.confidence),f?.bbox?.confidence==null?100:valid(f.bbox.confidence));
  }
  function fieldNeedsReview(r,k){
    const f=r.fields?.[k];
    return !!f&&!f.verified&&((!!cf(r,k)&&readScore(f)<95)||r.hybridDiff?.some(d=>d.key===k)||
      (f.userValue!=null&&String(f.userValue)!==String(f.value??'')));
  }
  function typeUnclear(r){
    return !r.typeCorrected&&!!(r.needsUserConfirmation||r.classification?.needsUserConfirmation);
  }
  function pendingReview(records){
    return records.find(d=>uncertainFields(d).length||d.ocrUncertain||d.incomplete||typeUnclear(d));
  }
  const disciplines=['Kế toán','Thuế GTGT','Thuế TNDN','Thuế TNCN','Kiểm toán','Ngân hàng','Kho và tài sản','Pháp lý'];
  const checksByRole=[
    ['Kiểm tra bên Nợ, Có và kỳ ghi sổ','Đối chiếu công nợ với bên mua hoặc bán'],
    ['Tra cứu hóa đơn và tình trạng bên bán trên nguồn chính thức','Đối chiếu điều kiện thanh toán và ngoại lệ'],
    ['Kiểm tra mục đích kinh doanh và chứng từ chi','Tách khoản phạt, chi cá nhân và chi không có hồ sơ'],
    ['Xác định người nhận là cá nhân hay tổ chức','Kiểm tra hợp đồng, thu nhập và chứng từ khấu trừ'],
    ['So sánh các khoản chi cùng ngày và cùng đối tác','Đối chiếu đơn giá, bên liên quan và phê duyệt'],
    ['Ghép từng lần trả với dòng sao kê','Kiểm tra chiều tiền và ngày giá trị'],
    ['Kiểm tra phiếu kho, số lượng và đơn giá','So sánh khấu hao lũy kế với nguyên giá và ngày sử dụng'],
    ['Đối chiếu thẩm quyền ký và chữ ký gốc','Kiểm tra hợp đồng, giao nhận và điều kiện đóng dấu']
  ];
  const supplement={request:'Đề nghị mua',quote:'Báo giá',acceptance:'Biên bản nghiệm thu',handover:'Biên bản giao hàng'};
  function gapList(c){
    const sale=['vat_out','sales_invoice'].includes(c.root.docTypeId);
    const roles=sale?['quote','contract','stock','handover','bank']:['request','quote','contract','stock','acceptance','payment','bank'];
    return roles.filter(k=>!c.docs.some(d=>caseRole(d)===k)).map(k=>supplement[k]||roleNames[k]);
  }
  function quickReview(r,c){
    const q=validateOcrQuality(r),amount=caseMoney(r,'total'),date=cf(r,'docDate');
    const cash=r.docTypeId==='vat_in'&&AuditInput.paymentKind(cf(r,'paymentMethod'))==='cash';
    const same=taxKey(cf(r,'sellerMst'));
    const cohort=(c?caseGroups().groups.map(g=>g.root):[r]).filter(x=>!x.replacedBy&&caseRole(x)==='invoice'&&same&&taxKey(cf(x,'sellerMst'))===same&&
      x.docTypeId===r.docTypeId&&cf(x,'docDate')===date&&AuditInput.paymentKind(cf(x,'paymentMethod'))==='cash');
    const threshold=scanCashLimit(date);
    const split=cash&&threshold!=null&&amount>0&&amount<threshold&&cohort.length>1&&cashCohort(cohort)>=threshold;
    const risk=detectDuplicates(r).length?'Có dấu hiệu trùng, đối chiếu bản gốc':split?'Có thể chia nhỏ chi tiền mặt, kiểm tra từng hóa đơn':
      cash&&threshold!==null&&amount>=threshold?'Tiền mặt từ '+fmt(threshold)+', kiểm tra điều kiện và ngoại lệ':'Chưa kết luận về trùng lặp hoặc bên liên quan';
    const problems=q.checks.filter(x=>x.status==='fail');
    const match=c&&bankReview(c);
    const sign=cf(r,'signText')||cf(r,'stampText');
    return [
      problems.length?problems.map(x=>x.msg).join(' '):uncertainFields(r).length?'Chờ đối chiếu bản gốc':r.linkedJournalId?'Có liên kết sổ, cần soát lại':'Chưa ghi sổ',
      problems.find(x=>x.id===5||x.id===6)?.msg||'Chưa xác minh điều kiện khấu trừ hoặc tình trạng bên bán',
      /phat vi pham|xu phat/.test(normText(r.rawText))?'Có từ khóa xử phạt, cần kiểm tra bản chất khoản chi':'Chưa đủ căn cứ kết luận chi phí được trừ',
      r.docTypeId==='payroll'||/thu lao|tien cong/.test(normText(r.rawText))?'Có dấu hiệu chi cho cá nhân':'Chưa xác định nghĩa vụ khấu trừ',
      risk,match?.summary||'Chưa đủ sao kê để tính chênh lệch',
      c?.docs.some(d=>caseRole(d)==='stock')?'Có phiếu kho, kiểm tra giá và ngày giao':'Chưa đối chiếu kho hoặc sổ tài sản',
      (sign?'Có dòng chữ về ký hoặc đóng dấu. ':'')+'Chưa xác thực chữ ký và con dấu'
    ];
  }
  function reviewPanel(r){
    if(!r.rawText&&!Object.keys(r.fields||{}).length)return '';
    const c=r.batchSource?caseGroups().groups.find(g=>g.root===r):null;
    const alerts=quickReview(r,c);
    return '<details class="ssa-card ssa-review"><summary>Phân tích nhanh · 8 góc kiểm tra</summary><p>'+esc(evidenceLabel(r))+' · '+esc(caseMoney(r,'total')===null?'Chưa rõ số tiền':fmt(caseMoney(r,'total')))+'</p>'+
      alerts.map((a,i)=>'<p><b>'+disciplines[i]+'</b> · '+esc(a)+'<br>'+checksByRole[i][0]+'.</p>').join('')+
      '<button type="button" class="ssa-btn" id="ssaConsult">Hỏi 8 chuyên gia AI miễn phí</button><div role="status" id="ssaAnswer"></div></details>';
  }

  // Only send fixed categorical signals. Model output may select a checklist item, never set ledger values.
  async function consult(r,out){
    const pool=global.getAiPool?.();
    const candidates=(Array.isArray(pool)?pool:[]).filter(x=>x?.provider==='openrouter'&&x.key&&/^[\w./-]+:free$/.test(x.model)).slice(0,3);
    if(!candidates.length||!global.callSingleProvider){out.textContent='Chưa cấu hình mô hình OpenRouter miễn phí. Đang dùng phân tích tại máy.';return;}
    if(!global.confirm('Gửi loại hồ sơ, số trường chưa rõ và trạng thái kiểm tra tới OpenRouter miễn phí? Không gửi ảnh, tên, mã số hoặc số tiền.'))return;
    const before=r.updatedAt,owner=currentProfileId();
    const context={hoaDon:caseRole(r)==='invoice',choXacNhan:uncertainFields(r).length,
      kiemTra:validateOcrQuality(r).checks.map(x=>x.status),coDongHang:!!r.lineItems?.length,
      tienMat:AuditInput.paymentKind(cf(r,'paymentMethod'))==='cash'};
    out.textContent='Đang đánh giá mức ưu tiên…';
    const answers=await Promise.all(disciplines.map(async(role,i)=>{
      for(const item of candidates){
        if(!out.isConnected||owner!==currentProfileId())break;
        try{
          const choice=String(await global.callSingleProvider({provider:item.provider,apiKey:item.key,model:item.model,timeoutMs:12000,
            system:'Chuyên gia '+role+'. Chọn việc cần làm trước theo dữ liệu, chỉ trả 1 hoặc 2. Nếu chưa đủ dữ kiện trả 0.',
            userText:JSON.stringify(context)+' 1. '+checksByRole[i][0]+' 2. '+checksByRole[i][1]})).trim();
          if(choice==='0')return null;
          if(/^[12]$/.test(choice))return checksByRole[i][Number(choice)-1];
        }catch(e){if(e.name==='AbortError')break;}
      }
      return null;
    }));
    if(out.isConnected&&owner===currentProfileId()&&before===r.updatedAt)
      out.innerHTML=answers.map((a,i)=>'<p>'+disciplines[i]+' · '+(a?'AI đề xuất: '+a:'Tại máy: '+checksByRole[i][0])+'</p>').join('');
  }
  const reportTypes=['Kiểm toán Smart Scan','Chứng từ thiếu hoặc sai','Phiếu hạch toán','Nhật ký Smart Scan','Bảng kê mua vào','Bảng kê bán ra'];
  function reviewRecords(){
    return (store?.records||[]).filter(r=>!r.replacedBy&&!r.deletedAt&&r.profileId===currentProfileId()&&(r.batchSource||r.rawText||r.linkedJournalId));
  }
  // Acknowledgement applies only to the visible snapshot of this record, never to a batch.
  function reviewSnapshot(r){
    if(!r||r.linkedJournalId||r.ocrUncertain||r.incomplete||r.deletedAt||r.replacedBy)return null;
    const conflicts=new Set((r.hybridDiff||[]).map(d=>d.key));
    const keys=uncertainFields(r).filter(k=>!conflicts.has(k)&&cf(r,k)&&fieldNames[k]&&
      r.fields[k].userValue==null&&r.fields[k].source!=='learned-label');
    if(!keys.length)return null;
    return {id:r.id,profile:r.profileId,stamp:r.updatedAt,hash:r.fileHash,type:r.docTypeId,
      fields:keys.map(k=>[k,getFieldVal(r,k),readScore(r.fields[k])])};
  }
  function confirmationTable(r){
    const snap=reviewSnapshot(r);
    if(!snap)return '';
    return '<details class="ssa-check-list"><summary>Soát chung '+snap.fields.length+' trường · '+esc(r.title||r.id)+'</summary>'+
      '<p>So với bản gốc. Nếu có giá trị sai, mở chứng từ để sửa từng trường. Không xác nhận thay cho loại chứng từ hoặc trường mâu thuẫn.</p>'+
      '<dl>'+snap.fields.map(([k,v,n])=>'<dt>'+esc(fieldLabel(k))+' · '+n+'%</dt><dd>'+esc(v)+'</dd>').join('')+
      '</dl><button type="button" class="ssa-btn" data-check-list="'+esc(r.id)+'">Đã đối chiếu các giá trị trên với bản gốc</button></details>';
  }
  function reportMenu(){
    const rows=reviewRecords();
    if(!rows.length)return '';
    const copies=new Set(caseGroups().copies.map(([r])=>r.id));
    const pending=rows.filter(r=>!copies.has(r.id)&&pendingReview([r]));
    return '<div class="ssa-card ssa-review"><b>Hồ sơ Smart Scan · '+rows.length+'</b>'+
      (pending.length?'<details open><summary>Cần xác nhận · '+pending.length+'</summary>'+pending.map(r=>
        '<button type="button" class="ssa-btn" data-ssa-open="'+esc(r.id)+'">'+esc(r.title||r.id)+' · '+esc(uncertainFields(r).map(fieldLabel).join(', ')||'Kiểm tra bản gốc và loại chứng từ')+'</button>'+confirmationTable(r)).join('')+'</details>':'')+
      '<div class="ssa-toolbar"><select aria-label="Loại báo cáo" id="ssaReportKind">'+reportTypes.map((t,i)=>'<option value="'+i+'">'+t+'</option>').join('')+
      '</select>'+['CSV','Excel','PDF'].map(t=>'<button type="button" class="ssa-btn" data-review-export="'+t+'">'+t+'</button>').join('')+'</div>'+
      '<small>Kiểm toán theo hồ sơ của công ty. Số liệu kế toán chỉ lấy bút toán Smart Scan đã ghi trong kỳ.</small><div id="ssaReportMsg" role="status"></div></div>';
  }
  function auditRows(set,rows,kind){
    const out=[['Nguồn','Vấn đề','Chênh lệch đã tính (đ)','Bằng chứng','Nguyên nhân','Cách xử lý và ảnh hưởng','Kết quả kiểm tra']];
    for(const c of set.cases){
      for(const i of c.issues)out.push([i.source,i.field,i.impact??'Chưa rõ',i.actual+' → '+i.expected,
        'Chưa xác minh',i.action+' Kiểm tra trước khi chốt.',c.decision]);
      for(const name of gapList(c))if(!c.issues.some(i=>i.field===name))
        out.push([evidenceLabel(c.root),'Thiếu trong bộ quét: '+name,'Chưa rõ','Chưa ghép được','Chưa rõ có áp dụng','Kiểm tra yêu cầu theo hợp đồng trước khi kết luận','Cần đối chiếu']);
      if(!kind&&c.closed)out.push([evidenceLabel(c.root),'Đối chiếu sổ',0,c.je,'Không phát hiện lệch trong phạm vi đã soát','Giữ bản gốc','Khớp sổ']);
    }
    for(const r of set.unmatched)out.push([evidenceLabel(r),'Chưa ghép','Chưa rõ',set.reasons.get(r.id),'Chưa xác minh',set.allocations.get(r.id)||set.options.get(r.id)?.join(' / ')||'Kiểm tra đối tác và số hóa đơn','Chưa xác nhận']);
    for(const [r,a] of set.copies)out.push([evidenceLabel(r),'Trùng tệp','Không cộng',evidenceLabel(a),'Cùng mã băm','Giữ một bản khi tính','Đã loại bản sao']);
    for(const r of rows){
      if(!r.batchSource)for(const x of validateOcrQuality(r).checks.filter(x=>['warn','fail'].includes(x.status)))
        out.push([evidenceLabel(r),x.name,'Chưa rõ',x.msg,'Chưa xác minh','Kiểm tra bản gốc trước khi chốt','Cần đối chiếu']);
      if(!kind&&caseRole(r)==='invoice'){
        const c=set.cases.find(x=>x.root===r);
        if(r.batchSource&&!c)continue;
        quickReview(r,c).forEach((note,i)=>out.push([evidenceLabel(r),disciplines[i],'Chưa lượng hóa',note,'Chưa xác minh',checksByRole[i][0]+'. Kiểm tra trước khi chốt.','Rà soát sơ bộ']));
      }
    }
    return out;
  }
  function postedRows(set,records,kind){
    const a=global.AccountingPro.getState();
    const table=kind>=4;
    const inScope=v=>!v.voided&&v.postDate>=a.periodStart&&v.postDate<=a.periodEnd&&
      (!table||v.type===(kind===4?'Hóa đơn đầu vào':'Hóa đơn đầu ra'));
    const active=new Set(a.journalEntries.filter(j=>!j.voided&&!j.reversedById&&(!j.status||j.status==='posted')).map(j=>j.voucherId));
    const candidates=a.vouchers.filter(v=>inScope(v)&&active.has(v.id));
    const mismatch=ledgerEvidence(candidates,a.journalEntries,currentProfileId())[0];
    if(mismatch)throw Error('Chặn xuất · '+mismatch.title+' · '+mismatch.why);
    const out=[['Nguồn','Mã phiếu','Số chứng từ','Ngày lập','Ngày ghi sổ','Mã bút toán',
      ...(table?['Đối tác','Tiền hàng','Thuế GTGT','Tổng tiền']:['Tài khoản','Nợ','Có','Diễn giải'])]];
    const seen=new Set();
    for(const r of records){
      if(!r.linkedJournalId){
        if(r.status==='posted')throw Error('Thiếu liên kết nhật ký '+r.id);
        continue;
      }
      const v=a.vouchers.find(x=>x.id===r.linkedVoucherId&&x.sourceRef==='smartscan:'+r.id&&!x.voided);
      const j=a.journalEntries.find(x=>x.id===r.linkedJournalId&&x.voucherId===v?.id);
      if(!v||!j||seen.has(j.id))throw Error('Kiểm tra liên kết hoặc trùng phiếu '+r.id);
      seen.add(j.id);
      if(j.voided||j.reversedById||j.status&&j.status!=='posted'||j.date<a.periodStart||j.date>a.periodEnd)continue;
      if(table&&v.type!==(kind===4?'Hóa đơn đầu vào':'Hóa đơn đầu ra'))continue;
      if(j.date!==v.postDate||r.status!=='posted')throw Error('Ngày hoặc trạng thái ghi sổ không khớp '+r.id);
      const total=caseMoney(r,'total');
      const sum=k=>j.lines.reduce((n,l)=>n+Number(l[k]??0),0);
      if(validateOcrQuality(r).fails||!total||v.amount!==total||sum('debit')!==total||sum('credit')!==total||
        v.docNo!==cf(r,'docNo')||v.docDate!==cf(r,'docDate')||
        (r.batchSource&&!set.cases.some(c=>c.root===r&&c.closed)))
        throw Error('Chưa đối chiếu được phiếu '+r.id+'. Kiểm tra hồ sơ và sổ.');
      const base=[evidenceLabel(r),v.id,v.docNo,v.docDate,j.date,j.code];
      if(table){
        if(!Number.isSafeInteger(v.amountExVat)||!Number.isSafeInteger(v.vatAmount)||v.amountExVat+v.vatAmount!==total||
          v.amountExVat!==caseMoney(r,'subtotal')||v.vatAmount!==caseMoney(r,'vatAmount'))throw Error('Thiếu hoặc lệch tiền hàng và thuế '+r.id);
        out.push([...base,v.party,v.amountExVat,v.vatAmount,total]);
      }else for(const l of j.lines)out.push([...base,l.account,l.debit||0,l.credit||0,kind===2?v.desc:j.desc]);
    }
    return out;
  }
  function reviewPdf(rows,title){
    const canvas=document.createElement('canvas'),pages=[];
    canvas.width=1240;canvas.height=1754;
    const ctx=canvas.getContext('2d');
    let y=0;
    function finish(){
      if(pages.length>=80)throw Error('Báo cáo dài. Hãy xuất Excel hoặc CSV.');
      pages.push({dataUrl:canvas.toDataURL('image/jpeg',0.91),width:canvas.width,height:canvas.height});
    }
    function start(){
      ctx.fillStyle='#f5f8fa';ctx.fillRect(0,0,1240,1754);
      ctx.fillStyle='#193853';ctx.font='bold 32px sans-serif';
      ctx.fillText('AuditPro · '+title+' · '+(pages.length+1),54,68);y=130;
    }
    start();
    for(const [i,row] of rows.slice(1).entries()){
      for(const [k,v] of row.entries()){
        ctx.font=k?'24px sans-serif':'bold 24px sans-serif';
        let line='';
        for(const ch of ((k?'':(i+1)+'. ')+rows[0][k]+': '+String(v??'')+'\n')){
          if(ch==='\n'||ctx.measureText(line+ch).width>1120){
            if(y>1680){finish();start();ctx.font='24px sans-serif';}
            ctx.fillText(line,54,y);y+=34;line='';
          }
          if(ch!=='\n')line+=ch;
        }
      }
      y+=26;
    }
    finish();return new Blob([buildMultiPagePdf(pages)],{type:'application/pdf'});
  }
  function reportFile(rows,format,title){
    if(format==='PDF')return ['pdf',reviewPdf(rows,title)];
    if(format==='Excel'){
      const lib=global.XLSX;
      if(lib?.utils?.aoa_to_sheet){
        const book=lib.utils.book_new();
        lib.utils.book_append_sheet(book,lib.utils.aoa_to_sheet(rows),'Smart Scan');
        return ['xlsx',new Blob([lib.write(book,{type:'array',bookType:'xlsx'})],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})];
      }
      // SpreadsheetML for offline Excel. Values are typed, never formulas.
      const xml='<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Smart Scan"><Table>'+
        rows.map(row=>'<Row>'+row.map(v=>'<Cell><Data ss:Type="'+(Number.isFinite(v)?'Number':'String')+'">'+esc(v)+'</Data></Cell>').join('')+'</Row>').join('')+'</Table></Worksheet></Workbook>';
      return ['xml',new Blob([xml],{type:'application/xml'})];
    }
    const cell=v=>{
      let s=String(v??'');
      if(typeof v==='string'&&/^\s*[=+@\-]/.test(s))s="'"+s;
      return '"'+s.replace(/"/g,'""')+'"';
    };
    return ['csv',new Blob(['\uFEFF'+rows.map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'})];
  }
  function bindReviewTools(){
    for(const b of hostEl.querySelectorAll('[data-zoom-source]'))b.onclick=()=>zoomOcrSource(b,ensureActiveRecord());
    const byId=new Map(reviewRecords().map(r=>[r.id,r]));
    for(const btn of hostEl.querySelectorAll('[data-check-list]')){
      const rec=byId.get(btn.dataset.checkList),snapshot=reviewSnapshot(rec);
      btn.onclick=()=>{
        const user=global.getCloudSession?.()?.user;
        if(!snapshot||!btn.isConnected||!btn.closest('details')?.open||!scanIsCurrent()||deferScanSave||
           ['viewer','readonly','read_only'].includes(user?.role)||currentProfileId()!==snapshot.profile||
           !store.records.includes(rec)||JSON.stringify(reviewSnapshot(rec))!==JSON.stringify(snapshot)){
          statusMessage='Không thể xác nhận. Kiểm tra phiên, quyền và dữ liệu mới nhất.';render();return;
        }
        const ts=new Date().toISOString();
        for(const [key,value] of snapshot.fields){
          const f=rec.fields[key];
          f.verified=true;
          (f.history??=[]).push({ts,from:value,to:value,actor:user?.username||'Cục bộ'});
        }
        rec.updatedAt=ts;
        rec.quality=validateOcrQuality(rec);
        rec.suggestion=caseSuggestion(rec,suggestAccountingEntry(rec));
        if(!logAudit('review_fields',rec.id,snapshot.fields.map(([k])=>k).join(', '))){
          loadStore();statusMessage='Chưa lưu được xác nhận. Kiểm tra dung lượng.';
        }else statusMessage='Đã xác nhận '+snapshot.fields.length+' trường. Chưa ghi sổ.';
        render();
      };
    }
    const type=hostEl.querySelector('#checkScanType');
    if(type)type.onclick=()=>hostEl.querySelector('#ssaDocTypeSelect')?.dispatchEvent(new Event('change'));
    const ai=hostEl.querySelector('#ssaConsult');
    if(ai)ai.onclick=async()=>{
      ai.disabled=true;
      const out=hostEl.querySelector('#ssaAnswer');
      try{await consult(ensureActiveRecord(),out);}catch(e){out.textContent='AI chưa sẵn sàng. Dùng phân tích tại máy.';}
      finally{ai.disabled=false;}
    };
    const buttons=hostEl.querySelectorAll('[data-review-export]');
    for(const b of buttons)b.onclick=async()=>{
      const msg=hostEl.querySelector('#ssaReportMsg'),kind=Number(hostEl.querySelector('#ssaReportKind').value);
      buttons.forEach(x=>x.disabled=true);
      try{
        const set=await reviewBatch(false);
        const copies=new Set(set.copies.map(([r])=>r.id));
        const rows=reviewRecords().filter(r=>!copies.has(r.id)||r.linkedJournalId);
        const pending=pendingReview(kind<2?rows:rows.filter(r=>r.linkedJournalId));
        if(!b.isConnected)return;
        if(pending)throw Error('Cần xác nhận '+evidenceLabel(pending)+' trước khi xuất.');
        const data=kind<2?auditRows(set,rows,kind):postedRows(set,rows,kind);
        if(data.length<2)throw Error('Không có dòng phù hợp để xuất. Kiểm tra trạng thái ghi sổ và kỳ.');
        const [ext,blob]=reportFile(data,b.dataset.reviewExport,reportTypes[kind]);
        const a=document.createElement('a');a.href=URL.createObjectURL(blob);
        a.download='SmartScan-'+(kind+1)+'-'+todayISO()+'.'+ext;
        document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
        msg.textContent='Đã tạo '+(data.length-1)+' dòng · '+a.download;
      }catch(e){msg.textContent=e.message;}
      finally{buttons.forEach(x=>x.disabled=false);}
    };
  }
