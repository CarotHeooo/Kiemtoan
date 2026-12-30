  // Source references are scoped to the active company. Missing data never becomes a zero difference.
  // Compare the approved distribution, not only balanced totals. Row ordering is immaterial.
  function checkScanAllocation(r,v,j){
    const issues=[];
    let exposure=0;
    const sale=r.docTypeId==='vat_out',invoice=sale||r.docTypeId==='vat_in';
    const lines=Array.isArray(j.lines)?j.lines:[];
    const s=r.suggestion;
    const fail=(label,a,b)=>{
      if(a===b)return;
      const valid=Number.isSafeInteger(a)&&Number.isSafeInteger(b);
      if(valid)exposure=Math.max(exposure,Math.abs(a-b));
      issues.push(label+(valid?' '+fmt(a)+' khác '+fmt(b):' chưa khớp'));
    };
    if(!lines.length||lines.some(l=>!l||!l.account||![l.debit??0,l.credit??0].every(n=>Number.isSafeInteger(n)&&n>=0)||!!l.debit===!!l.credit))
      return {issues:['Dòng nhật ký không hợp lệ'],exposure};
    if(invoice){
      const tax=caseMoney(r,'vatAmount'),base=caseMoney(r,'subtotal');
      const prefix=sale?'3331':'133';
      if(v.type!==(sale?'Hóa đơn đầu ra':'Hóa đơn đầu vào'))issues.push('Sai hướng hóa đơn');
      if(tax!==null)fail('Thuế trên phiếu',v.vatAmount,tax);
      if(base!==null)fail('Tiền hàng trên phiếu',v.amountExVat,base);
      if(!Number.isSafeInteger(v.vatAmount)||!Number.isSafeInteger(v.amountExVat)||v.amountExVat+v.vatAmount!==v.amount)
        issues.push('Thiếu hoặc sai cơ cấu tiền hàng và thuế');
      const taxes=lines.filter(l=>String(l.account).startsWith(prefix));
      for(const side of ['debit','credit']){
        const expected=(side==='credit')===sale?(tax??v.vatAmount):0;
        fail('TK '+prefix+(side==='debit'?' Nợ':' Có'),taxes.reduce((n,l)=>n+(l[side]??0),0),expected);
      }
      if(refKey(v.series)!==refKey(cf(r,'series'))||['sellerMst','buyerMst'].some(k=>taxKey(v[k])!==taxKey(cf(r,k))))
        issues.push('Ký hiệu hoặc MST khác nguồn');
    }
    if(!Array.isArray(s?.lines)||!s.lines.length)issues.push('Thiếu định khoản đối chiếu');
    else{
      const signature=rows=>JSON.stringify(rows.sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))));
      if(signature(s.lines.map(l=>[l?.account,l?.side,l?.amount]))!==
         signature(lines.map(l=>[l.account,l.debit?'Nợ':'Có',l.debit||l.credit]))||
         s.debitAccount!==v.debitAcc||s.creditAccount!==v.creditAcc)issues.push('Định khoản khác bản quét');
    }
    return {issues,exposure};
  }
  function ledgerEvidence(vouchers,entries,workspace){
    const linked=vouchers.filter(v=>!v.voided&&typeof v.sourceRef==='string'&&v.sourceRef.startsWith('smartscan:'));
    if(!linked.length)return [];
    if(!store)loadStore();
    const sources=new Map(),journal=new Map(),counts=new Map();
    if(scanIsCurrent()&&!store.recoveryNotice)for(const r of store.records){
      if(!r||r.deletedAt||r.replacedBy||r.profileId!==workspace)continue;
      sources.set(r.id,sources.has(r.id)?null:r);
    }
    for(const j of entries){
      if(!j?.voucherId||j.voided||j.reversedById||j.status&&j.status!=='posted')continue;
      journal.set(j.voucherId,journal.has(j.voucherId)?null:j);
    }
    for(const v of linked)counts.set(v.sourceRef,(counts.get(v.sourceRef)||0)+1);
    const result=[];
    for(const v of linked){
      const id=v.sourceRef.slice(10),r=sources.get(id),j=journal.get(v.id),issues=[];
      const total=r?caseMoney(r,'total'):null;
      if(!r||!total)issues.push('Thiếu bản quét duy nhất và số tiền hợp lệ');
      if(counts.get(v.sourceRef)>1)issues.push('Nhiều phiếu cùng bản quét');
      if(r&&(r.ocrUncertain||r.incomplete||uncertainFields(r).length||typeUnclear(r)))issues.push('Nguồn còn điểm chưa xác nhận');
      if(!j||!r||r.linkedVoucherId!==v.id||j.id!==r.linkedJournalId||r.status!=='posted')issues.push('Thiếu liên kết duy nhất từ bản quét tới phiếu và nhật ký');
      if(r&&(cf(r,'docNo')!==v.docNo||cf(r,'docDate')!==v.docDate))issues.push('Số hoặc ngày chứng từ không khớp');
      let exposure=0;
      function compare(label,n){
        if(!Number.isSafeInteger(n)||n<=0){issues.push('Thiếu số tiền hợp lệ · '+label);return;}
        if(total&&total!==n){
          const diff=Math.abs(total-n);
          exposure=Math.max(exposure,diff);
          issues.push(label+' '+fmt(n)+' so với bản quét '+fmt(total)+' · lệch '+fmt(diff));
        }
      }
      compare('Phiếu',v.amount);
      if(j){
        for(const side of ['debit','credit']){
          const lines=Array.isArray(j.lines)?j.lines:[];
          compare(side==='debit'?'Nợ':'Có',lines.reduce((sum,l)=>sum+(l?.[side]??0),0));
        }
        if(r){
          const allocation=checkScanAllocation(r,v,j);
          issues.push(...allocation.issues);
          exposure=Math.max(exposure,allocation.exposure);
        }
        if(j.date!==v.postDate)issues.push('Ngày nhật ký khác ngày hạch toán');
      }
      if(issues.length)result.push({code:'SCAN_LEDGER',sev:exposure?'P0':'P1',title:'Đối chiếu Smart Scan · '+v.docNo,
        amount:0,exposure,date:v.docDate,voucherId:v.id,journal:j?.code,party:v.party,
        refs:[j?.code,v.id,v.sourceRef].filter(Boolean),why:issues.join(' · '),action:'Đối chiếu bản quét '+id+' với phiếu '+v.id+' và từng dòng nhật ký. Không tự sửa sổ.'});
    }
    return result;
  }

  function reviewPdfPages(chunks){
    const labels=new Set(),seen=new Set(),pages=[];
    let repeated=false,missing=false,ambiguous=false;
    chunks.forEach((raw,i)=>{
      const text=normText(raw);
      const ids=[...new Set([...text.matchAll(/\b(?:so hoa don|hoa don so|invoice (?:no\.?|number))\s*[:#-]?\s*(\d{1,8})\b/g)].map(m=>m[1]))];
      const mark=text.match(/\b(?:trang|page)\s*(\d+)\s*(?:\/|tren|of)\s*(\d+)\b/);
      if(!text||mark&&(+mark[1]!==i+1||+mark[2]!==chunks.length))missing=true;
      if(text&&seen.has(text))repeated=true;
      if(ids.length>1)ambiguous=true;
      seen.add(text);ids.forEach(n=>labels.add(n));
      pages.push({page:i+1,label:ids.length?'Hóa đơn '+ids.join(', '):'Chưa xác định số hóa đơn'});
    });
    const warnings=[];
    if(missing)warnings.push('Thiếu nội dung hoặc số trang không liên tục');
    if(repeated)warnings.push('Có trang trùng nội dung');
    if(labels.size>1||ambiguous)warnings.push('Nhiều số hóa đơn, cần tách và xác nhận từng giao dịch');
    return {pages,stop:!!warnings.length,message:warnings.join(' · ')||'Đã kiểm tra số trang và tham chiếu đọc được. Đối chiếu bản gốc trước khi duyệt.'};
  }

  async function zoomOcrSource(button,r){
    const key=button.dataset.zoomSource,b=r.fields[key]?.bbox,owner=currentProfileId();
    const page=r.pages[b?.pageIndex];
    if(!page)return;
    try{
      if(!page.processedDataUrl)await hydrateRecordImages(r);
      const img=new Image();img.src=page.processedDataUrl;
      await img.decode();
      if(!button.isConnected||owner!==currentProfileId()||r.fields[key]?.bbox!==b)return;
      const x=Math.max(0,b.x0-75),y=Math.max(0,b.y0-38);
      const w=Math.min(img.width,b.x1+75)-x,h=Math.min(img.height,b.y1+38)-y;
      if(!(w>0&&h>0&&b.x1>b.x0&&b.y1>b.y0&&b.x1<=img.width&&b.y1<=img.height))throw Error();
      const dlg=document.createElement('dialog'),crop=document.createElement('canvas'),close=document.createElement('button');
      dlg.className='ssa-card';dlg.style.width='min(92vw,580px)';dlg.style.margin='auto';
      crop.width=w;crop.height=h;crop.style.width='100%';
      const ctx=crop.getContext('2d');ctx.drawImage(img,x,y,w,h,0,0,w,h);
      ctx.strokeStyle='#2877b1';ctx.lineWidth=2;ctx.strokeRect(b.x0-x-2,b.y0-y-2,b.x1-b.x0+4,b.y1-b.y0+4);
      dlg.textContent=fieldLabel(key)+' · Trang '+(b.pageIndex+1)+' · Ảnh đã xử lý · '+readScore(r.fields[key])+'%';
      close.type='button';close.textContent='Đóng';close.className='ssa-btn';close.onclick=()=>dlg.close();
      dlg.append(crop,close);dlg.onclose=()=>dlg.remove();document.body.appendChild(dlg);dlg.showModal();
    }catch(e){button.textContent='Không có vùng ảnh. Đối chiếu bản gốc.';}
  }

  function bankReview(c){
    if(!global.AuditEvidence)return null;
    const r=c.root,sale=['vat_out','sales_invoice'].includes(r.docTypeId);
    const banks=c.docs.filter(d=>caseRole(d)==='bank');
    if(!banks.length)return null;
    const legs=banks.map(d=>{
      const tx=d.bankTxs||[],n=caseMoney(d,'total'),line=tx[0];
      const wrong=tx.length>1||line&&(line.needsConfirmation||line.direction!==(sale?'credit':'debit')||line.amount!==n);
      return {id:d.id,ref:line?.txCode||cf(d,'docNo'),amount:n,unclear:!!wrong};
    });
    const result=global.AuditEvidence.settlements([{id:r.id,ref:invoiceNumber(r),amount:caseMoney(r,'total')}],legs);
    const party=taxKey(cf(r,sale?'buyerMst':'sellerMst'));
    const unverified=banks.some(d=>!party||taxKey(cf(d,'partnerTax')||cf(d,sale?'buyerMst':'sellerMst'))!==party||
      !d.bankTxs?.length||!refNo(d)||refNo(d)!==invoiceNumber(r)||pendingReview([d])||!d.fileHash||verifiedSources.get(d.id)!==d.fileHash);
    return {...result,summary:result.summary+' · '+(unverified?'Tạm tính từ tài liệu, chưa xác nhận thanh toán':'Chỉ đối chiếu số học')+' · '+banks.map(evidenceLabel).join(', ')};
  }
