  // Infer only dense, fixed-width series. Never manufacture missing journal rows.
  function journalSequenceGaps(entries) {
    const series=new Map(), gaps=[];
    for(const j of entries){
      const match=/^([A-Za-z][A-Za-z_-]{0,19})([0-9]{3,12})$/.exec(String(j.code||'').trim());
      if(!match)continue;
      const [,prefix,digits]=match, key=prefix+':'+digits.length;
      if(!series.has(key))series.set(key,{prefix,width:digits.length,values:new Set()});
      series.get(key).values.add(Number(digits));
    }
    for(const {prefix,width,values} of series.values()){
      const ids=[...values].sort((a,b)=>a-b);
      if(ids.length<5||ids.length<0.8*(ids.at(-1)-ids[0]+1))continue;
      const code=n=>prefix+String(n).padStart(width,'0');
      for(let i=1;i<ids.length;i++){
        const left=ids[i-1],right=ids[i];
        if(right-left<=1)continue;
        const missing=right-left===2?code(left+1):code(left+1)+' – '+code(right-1);
        gaps.push({before:code(left),after:code(right),missing,count:right-left-1});
      }
    }
    return gaps;
  }

  // Screening only. Exposure is never included in confirmed or projected misstatements.
  function screenJournal(entries,start,end,recipientGaps=[]) {
    const hits=[],cashRisks=new Set(),seen=new Map(),groups=new Map(),originals=new Map(),stocks=new Map();
    const payables=new Map(), openings=new Map(), conflicts=new Set();
    const invoiceRef=(vendor,series,number)=>JSON.stringify([vendor,series,AuditInput.invoiceKey(number)]);
    const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[đĐ]/g,'D').toUpperCase().replace(/\s+/g,' ').trim();
    const list=entries.filter(j=>isPostedJE(j)&&Array.isArray(j.lines)&&j.lines.every(Boolean)&&!isClosingEntry(j)&&!j.reversesId&&!j.reversedById&&
      isValidIsoDate(j.date)&&(!start||j.date>=start)&&(!end||j.date<=end)).map(j=>{
      const m={...j.glInfo},d=norm([j.desc,...(j.lines||[]).map(l=>l.note)].join(' '));
      const documentRef=(d.match(/\(((?:HD|MV|INV)[A-Z0-9_/-]*\d)\)$/)||[])[1];
      const inv=norm(m.invoice)||documentRef||(d.match(/\b(?:HOA DON|HD|INV(?:OICE)?)\s*(?:SO\s*)?[:#_-]?\s*([A-Z]{0,6}[-_]?\d+[A-Z0-9_/-]*)\b/)||[])[1]||'';
      const party=norm(m.party||m.mst)||(d.match(/\b(?:NCC|KHACH HANG|NHA CUNG CAP|KH|VENDOR)\b\s*[:#-]?\s*([A-Z0-9_-]+(?: [A-Z]+){0,3}?)(?=\s+(?:HD|HOA DON|DOT|LAN|SO|NGAY|PHAN)|[,.;|/]|$)/)||[])[1]||'';
      const sum=(re,k)=>fromMinor(j.lines.reduce((s,l)=>s+(re.test(String(l.account))?toMinor(l[k]||0):0),0));
      const dr=re=>sum(re,'debit'),cr=re=>sum(re,'credit');
      const deliveryHint=d.match(/\bBAN GIAO(?: THUC TE)?(?: NGAY)?\s*[:]?\s*(\d{4}-\d\d-\d\d|\d{1,2}\/\d{1,2}\/\d{4})\b/);
      if(!m.delivery&&deliveryHint){
        const date=_normalizeImportDate(deliveryHint[1]);
        if(isValidIsoDate(date))m.delivery=date;
      }
      const cash=cr(/^111/),paid=Math.min(dr(/^331/),cr(/^11[12]/)),total=dr(/./);
      const adj=!!m.original||/\b(DIEU CHINH|THAY THE|GIAM GIA|TRA LAI)\b/.test(d);
      const tax=String(m.mst||'').trim();
      const vendor=/^\d{10}(?:-?\d{3})?$/.test(tax)&&!/^0+$/.test(tax.replace('-',''))?'mst:'+tax.replace('-',''):party?'party:'+party:'';
      const series=norm(m.series),key=invoiceRef(vendor,series,inv);
      const x={j,m,d,inv,party,dr,cr,cash,paid,total,adj,vendor,series,key};
      if(inv&&!adj&&!paid&&!dr(/^632/)&&!cr(/^131/)){
        if(!originals.has(key)||originals.get(key)>j.date)originals.set(key,j.date);
        if(vendor&&cr(/^331/)){
          // Multiple credits are ambiguous. Never select one arbitrarily.
          payables.set(key,payables.has(key)?null:{source:j,due:toMinor(cr(/^331/)),paid:0,refs:[]});
        }
      }
      return x;
    }).sort((a,b)=>a.j.date.localeCompare(b.j.date)||String(a.j.code).localeCompare(String(b.j.code)));
    const add=(x,code,title,amount,why,action,related=[])=>{
      const {j,party,inv}=x;
      const refs=[j.code,...related].filter(Boolean);
      const missingProof=({
        CUTOFF_REV:!j.glInfo?.delivery&&'Ngày giao lấy từ diễn giải. Cần biên bản bàn giao và thời điểm chuyển quyền.',
        CUTOFF_EXP:!j.glInfo?.delivery&&'Cần biên bản nghiệm thu và thời gian cung cấp dịch vụ.',
        NEG_INV:(!x.m.sku||!x.m.outQty)&&'Cần mã hàng, tồn đầu và số lượng nhập xuất.',
        WRONG_COGS:x.m.expected===undefined&&'Cần thẻ kho, cách tính đơn giá và hóa đơn bán.',
        ADJ_INV:!x.m.original&&'Cần hóa đơn gốc và hồ sơ điều chỉnh.',
        DUP_INV:(!x.vendor||!x.series)&&'Đối chiếu mã số thuế bên bán, ký hiệu và số hóa đơn.',
        DOUBLE_PAY_NEG_AP:(!x.vendor||!x.series)&&'Đối chiếu nhà cung cấp, hóa đơn, chứng từ chi và các lần trả từng phần.',
        SPLIT_TX:!x.vendor&&'Xác minh bên nhận và các lần thanh toán trong ngày.'
      })[code]||'';
      hits.push({code,missingProof,incompleteIdentity:['DOUBLE_PAY_NEG_AP','DUP_INV'].includes(code)&&(!x.vendor||!x.series),sev:'P1',title,amount:0,exposure:amount,journal:j.code,date:j.date,invoiceDate:x.m.invoiceDate||j.date,party,refs,
        why:[j.code,j.date,party,x.series?'Ký hiệu '+x.series:'',inv?'HĐ '+inv:'',fmt(amount),why].filter(Boolean).join(' · '),action});
    };
    const sales=new Set(list.filter(x=>x.inv&&x.cr(/^511/)&&!x.adj).map(x=>x.key));
    for(const x of list){
      const {j,m,d,inv,party,dr,cr,cash,paid,total,adj}=x;
      const expense=dr(/^(15|21|24|6|8)/);
      // Signals from transaction facts only. No automatic adjustment, tax assessment or write-back.
      const review=(code,label,value,detail,action)=>{
        add(x,code,label,value,detail,action);
        const hit=hits[hits.length-1];
        hit.exposure=0;
        hit.reviewValue=value;
        hit.missingProof=action;
      };
      const saleText=/\b(BAN HANG|BAN HANG HOA|DOANH THU DICH VU|CUNG CAP DICH VU)\b/.test(d);
      const reversal=adj||/\b(DAO BUT TOAN|HOAN NHAP|HUY|KET CHUYEN|CHIET KHAU|GIAM TRU|DIEU CHINH)\b/.test(d);
      const revenueDirection=!reversal&&saleText&&dr(/^511/)&&!cr(/^(911|521)/);
      if(revenueDirection)
        review('REV_DIRECTION','Kiểm tra chiều doanh thu',dr(/^511/),'Nợ 511 · '+j.desc,'Kiểm tra bút toán đảo, giảm trừ, kết chuyển và giao dịch bán gốc.');
      if(!reversal&&cr(/^511/)&&/\b(CHUA (?:BAN GIAO|GIAO HANG|NGHIEM THU|CHUYEN QUYEN)|GHI NHAN TRUOC KHI GIAO)\b/.test(d)&&
         !(m.delivery&&j.date.slice(0,7)!==m.delivery.slice(0,7)))
        review('CUTOFF_REV','Doanh thu cần kiểm tra thời điểm',cr(/^511/),'Có 511 · '+j.desc,'Đối chiếu hợp đồng, giao nhận và thời điểm chuyển quyền. Chưa kết luận sai kỳ.');
      if(m.invoiceDate&&m.invoiceDate.slice(0,7)!==j.date.slice(0,7))
        review('INVOICE_PERIOD','Ngày hóa đơn khác tháng ghi sổ',total,'Hóa đơn '+m.invoiceDate+' · ghi sổ '+j.date,'Xác minh ngày nhận hóa đơn, dồn tích và thời điểm phát sinh.');
      if(m.rate!=null&&![0,5,8,10].includes(m.rate))
        review('VAT_RATE_REVIEW','Thuế suất cần kiểm tra',m.vat??total,'Thuế suất '+m.rate+'% ngoài nhóm sàng lọc 0/5/8/10%'+(m.vat==null?' · chưa có tiền thuế':' · VAT '+fmt(m.vat)),'Kiểm tra loại hàng, phương pháp thuế, thời điểm và hóa đơn gốc.');
      if(m.vat!=null){
        const postedTax=dr(/^133/)+cr(/^3331/);
        const calculated=m.base!=null&&m.rate!=null?Math.round(m.base*m.rate/100):null;
        const diffTax=Math.max(calculated==null?0:Math.abs(calculated-m.vat),postedTax>0?Math.abs(postedTax-m.vat):0);
        if(diffTax>1)
          review('VAT_RECON','Đối chiếu VAT',diffTax,'VAT tệp '+fmt(m.vat)+(calculated==null?'':' · '+fmt(m.base)+' × '+m.rate+'% = '+fmt(calculated))+(postedTax?' · TK 133/3331 '+fmt(postedTax):''),'So từng hóa đơn, mức thuế, phân bổ và làm tròn. Không suy ra tiền trước thuế từ tổng Nợ.');
      }
      if(expense&&/\b(KHONG CO|KHONG|THIEU|CHUA CO) HOA DON\b/.test(d)&&!inv)
        review('MISSING_INVOICE','Thiếu hóa đơn theo diễn giải',expense,j.desc,'Bổ sung chứng từ hoặc hồ sơ ngoại lệ, chưa kết luận loại chi phí.');
      if(j.lines.length===3){
        for(const side of ['debit','credit']){
          const pair=j.lines.filter(l=>l[side]>0);
          if(pair.length!==2||pair.some(l=>String(l.note||'').trim()))continue;
          const minor=pair[0][side]<pair[1][side]?pair[0]:pair[1];
          const small=minor[side],same=pair[0].account===pair[1].account;
          const residual=side==='credit'&&/^131/.test(minor.account)&&small<=total/10&&!reversal&&!/THU TIEN KHACH|BU TRU|THANH TOAN TUNG PHAN/.test(d);
          if(small>0&&(residual||same&&small<=total/100))
            review('SMALL_BALANCE_LINE','Kiểm tra dòng nhỏ trong bút toán cân',small,(side==='debit'?'Nợ ':'Có ')+pair.map(l=>l.account+' '+fmt(l[side])).join(' + ')+' · Nợ = Có = '+fmt(total),
              'Đối chiếu '+(residual?'khoản Có 131 ≤10% với sổ công nợ và chứng từ bù trừ':'phần tách ≤1% cùng tài khoản với chứng từ gốc')+'. Chưa kết luận sai, không tự xóa.');
        }
      }
      const cashLimit=AuditInput.vatCashLimit(m.invoiceDate||j.date);
      const _penRe=/^(642[278]|641|627|811)/;
      if(dr(_penRe)&&/\b(QDVP\w*|PHAT (?:VI PHAM|HANH CHINH|CHAM (?:NOP|KE KHAI))|TIEN CHAM NOP|CHAM NOP (?:THUE|BAO HIEM|BHXH|BHYT|BHTN)|XU PHAT)\b/.test(d)&&!/\b(DAO BUT TOAN|HOAN NHAP|(?:HOAN|GIAM|MIEN)(?: LAI)?(?: TIEN| KHOAN| MUC)? (?:PHAT|CHAM NOP|QDVP\w*))\b/.test(d))
        add(x,'NON_DEDUCT_EXP','Phạt ghi vào chi phí cần xác minh',dr(_penRe),'Nợ TK 6422/6427/6428/641/627/811','Kiểm tra quyết định xử phạt, phân biệt phạt hợp đồng và phạt hành chính.');
      else if(cashLimit!==null&&cash>=cashLimit&&inv&&(expense||paid)){
        cashRisks.add(j.code);
        add(x,'NON_DEDUCT_EXP','Thanh toán tiền mặt cần kiểm tra',cash,'Có 111 · ngưỡng sàng lọc '+fmt(cashLimit)+(m.invoiceDate?' theo ngày hóa đơn':' theo ngày ghi sổ, cần xác minh ngày hóa đơn'),'Xác minh hóa đơn, quy định tại ngày chi, ngoại lệ và chứng từ thanh toán. Chưa kết luận chi phí bị loại.');
      }
      if(cashLimit!==null&&cash>0&&cash<AuditInput.taxRules.legacyCashThreshold&&(party||inv||/CHIA NHO|CUNG NGAY/.test(d))&&!/\b(LUONG|NOP TIEN VAO|RUT TIEN)\b/.test(d)){
        // Vẫn soát chia nhỏ theo mốc lịch sử, tách khỏi số thuế thực tính.
        const band=cash<cashLimit?cashLimit:AuditInput.taxRules.legacyCashThreshold;
        const purpose=d.split(/\b(?:DOT|LAN|HOA DON|HD|INV)\b/)[0].replace(/[^A-Z0-9 ]/g,'').trim();
        // Do not infer a common payee from a shared expense description.
        const mst=String(m.mst||'').trim();
        const recipient=!/^0+$/.test(mst)&&/^\d{10}(?:-?\d{3})?$/.test(mst) ? 'mst:'+mst.replace('-','') :
          party && !/^(?:0+|NULL|UNKNOWN|NONE|NA|N\/A|KHONG RO|CHUA RO|KHACH LE|KHACH VANG LAI|-+)$/.test(party) ? 'party:'+party : '';
        const stage=(d.match(/\b(?:DOT|LAN)\s*(\d+)\b/)||[])[1];
        const key=JSON.stringify([j.date,band,recipient,recipient?'':purpose||j.code,recipient?'':!!stage]);
        if(!groups.has(key))groups.set(key,[]);
        groups.get(key).push({...x,stage});
      }
      const part=/\b(TRA GOP|TUNG PHAN|TRA DAN|DOT \d+|MOT PHAN)\b/.test(d);
      if(inv&&!adj&&!part&&(paid||(!dr(/^131/)&&!cr(/^131/)&&expense&&!dr(/^632/))||cr(/^511/))){
        const code=paid?'DOUBLE_PAY_NEG_AP':'DUP_INV',amount=paid||total;
        const key=JSON.stringify([code,x.key,toMinor(amount),!!cr(/^511/)]);
        const prev=seen.get(key);
        if(prev)add(x,code,paid?'Nghi thanh toán trùng TK 331':'Nghi trùng hóa đơn',amount,
          'Cùng số và tiền với '+prev.code+' ngày '+prev.date+(party?'':' · thiếu mã đối tác'),
          paid?'Kiểm tra lịch trả từng đợt, sao kê và dư chi tiết 331. Chưa xác định dư âm.':'Đối chiếu MST, ký hiệu, bản thay thế và hóa đơn gốc.',[prev.code]);
        else seen.set(key,j);
      }
      const ap=paid&&inv&&!adj&&payables.get(x.key);
      if(ap&&ap.source.date<=j.date){
        ap.paid+=toMinor(paid);
        ap.last=x;
        ap.refs.push(j.code);
      }
      const _expNatRe=/^(642[278]|641|627)/;
      const nature=[
        [/\b(?:TSCD|TAI SAN CO DINH)\b/,dr(_expNatRe),'TSCĐ · Nợ TK chi phí'],
        [/\b(?:GOC (?:KHOAN )?VAY|NO GOC|TRA GOC|HOAN GOC)\b/,dr(/^635/),'Gốc vay · Nợ 635'],
        [/\b(?:DAT COC|TIEN COC|NHAN COC|UNG TRUOC)\b/,cr(/^511/),'Đặt cọc · Có 511'],
        [/\bTAM UNG\b/,dr(_expNatRe),'Tạm ứng · Nợ TK chi phí']
      ];
      for(const [pattern,amt,label] of nature)if(amt&&pattern.test(d)&&!/(QUYET TOAN TAM UNG|HOAN UNG|KHAU HAO|SUA CHUA|THANH LY)/.test(d))
        add(x,'WRONG_NATURE','Nghi sai bản chất hạch toán',amt,label+' · '+j.desc,'Đối chiếu hợp đồng, biên bản, điều kiện ghi nhận và tài khoản đối ứng.');
      if(!revenueDirection&&dr(/^511/)>0&&!cr(/^911/)&&!j.reversesId&&!m.original&&!/\b(KET CHUYEN|GIAM GIA|TRA LAI|CHIET KHAU|HANG BAN BI TRA|DAO BUT TOAN|DIEU CHINH GIAM|GIAM TRU)\b/.test(d))
        add(x,'WRONG_NATURE','Nghi sai bản chất hạch toán',dr(/^511/),'Nợ 511 bất thường · '+j.desc,'Kiểm tra chứng từ giảm trừ doanh thu, hàng bán bị trả lại hoặc bút toán kết chuyển 911.');
      if(cr(/^642/)>0&&!dr(/^911/)&&!j.reversesId&&!m.original&&!/\b(KET CHUYEN|HOAN|DAO BUT TOAN|DIEU CHINH GIAM|PHAN BO|TRICH TRUOC)\b/.test(d))
        add(x,'WRONG_NATURE','Nghi sai bản chất hạch toán',cr(/^642/),'Có 642 bất thường · '+j.desc,'Kiểm tra chứng từ giảm chi phí, hoàn nhập hoặc bút toán kết chuyển 911.');
      if(m.delivery&&cr(/^511/)&&j.date.slice(0,7)!==m.delivery.slice(0,7))
        add(x,'CUTOFF_REV','Doanh thu và bàn giao khác kỳ',cr(/^511/),'Bàn giao '+m.delivery,'Kiểm tra thời điểm chuyển quyền và nghiệm thu.');
      if(m.delivery&&dr(/^(6[234]|8)/)&&j.date.slice(0,7)!==m.delivery.slice(0,7))
        add(x,"CUTOFF_EXP","Chi phí và bàn giao khác kỳ",dr(/^(6[234]|8)/),"Bàn giao "+m.delivery,"Đối chiếu nghiệm thu, thời gian sử dụng dịch vụ và khoản trích trước.");
      if(m.expected!==undefined&&dr(/^632/)!==m.expected)
        add(x,'WRONG_COGS','Giá vốn khác giá trị đối chiếu',fromMinor(Math.abs(toMinor(dr(/^632/))-toMinor(m.expected))),'Nợ 632 '+fmt(dr(/^632/))+' · tham chiếu '+fmt(m.expected),'Tính lại giá xuất theo chính sách kho.');
      if(adj&&(inv||m.original||/HOA DON|\bHD\b/.test(d))){
        const decrease=/DIEU CHINH GIAM|GIAM GIA HANG BAN/.test(d)&&cr(/^511/)>0;
        const original=m.original||(d.match(/\b(?:CHO|GOC)\s+((?:HD|MV)\d+)/)||[])[1];
        const originKey=invoiceRef(x.vendor,norm(m.originalSeries||x.series),norm(original));
        const issued=originals.get(originKey);
        if(decrease||!original||originKey===x.key||!issued||issued>j.date)
          add(x,'ADJ_INV','Kiểm tra hóa đơn điều chỉnh',total,
            (decrease?'Diễn giải giảm nhưng Có 511 '+fmt(cr(/^511/))+' · ':'')+(original?'Tham chiếu '+original+(issued&&issued>j.date?' ghi nhận sau ngày điều chỉnh':''):'Thiếu số HĐ gốc'),
            'Đối chiếu bản gốc, chiều điều chỉnh và thuế. Kiểm tra cả kỳ trước.');
      }
      if((!m.sku||!m.outQty)&&dr(/^632/)&&cr(/^15/)&&/CHUA CO PHIEU NHAP|CHUA NHAP KHO|XUAT TRUOC NHAP/.test(d))
        add(x,'NEG_INV','Cần kiểm tra thứ tự nhập xuất',dr(/^632/),j.desc,'Diễn giải gợi ý thiếu phiếu nhập. Chưa đủ số lượng và tồn đầu để kết luận âm kho.');
      if(m.expected===undefined&&dr(/^632/)&&cr(/^15/)&&/GIA VON/.test(d)&&inv&&!sales.has(x.key))
        add(x,'WRONG_COGS','Giá vốn chưa ghép được doanh thu',dr(/^632/),'Không thấy Có 511 khớp số hóa đơn, ký hiệu và đối tác trong phạm vi quét','Đối chiếu kỳ bán, thẻ kho và đơn giá. Chưa xác định số tiền sai.');
      if(m.sku&&(m.open!==undefined||m.inQty||m.outQty)){
        const k=JSON.stringify([m.sku,j.date]);
        if(!stocks.has(k))stocks.set(k,{sku:m.sku,delta:0});
        const row=stocks.get(k);
        row.delta+=(m.inQty||0)-(m.outQty||0);
        if(m.open!==undefined){
          if(openings.has(m.sku)&&openings.get(m.sku).qty!==m.open&&!conflicts.has(m.sku)){
            conflicts.add(m.sku);
            const prior=openings.get(m.sku);
            add(x,'STOCK_OPEN_CONFLICT','Tồn đầu kỳ không nhất quán',0,m.sku+' · '+prior.qty+' và '+m.open,
              'Kiểm tra tồn đầu trước khi tính tồn âm.',[prior.code]);
          }else if(!openings.has(m.sku))openings.set(m.sku,{qty:m.open,code:j.code});
        }
        if(m.outQty)row.source=x;
      }
    }
    // One finding per unique payable, including all subsequent instalments.
    for(const ap of payables.values()){
      if(!ap?.last||ap.paid<=ap.due)continue;
      if(!Number.isSafeInteger(ap.paid)){
        add(ap.last,'PAYMENT_LIMIT','Tổng tiền vượt giới hạn tính chính xác',0,'Không thể xác định số vượt.','Đối chiếu thủ công.',[ap.source.code,...ap.refs.slice(0,-1)]);
        continue;
      }
      add(ap.last,'AP_OVERPAY','Thanh toán lũy kế vượt khoản phải trả trên hóa đơn',fromMinor(ap.paid-ap.due),
        'Tổng trả '+fmt(fromMinor(ap.paid))+' − Có 331 '+fmt(fromMinor(ap.due))+' = '+fmt(fromMinor(ap.paid-ap.due))+' · '+ap.refs.length+' lần trả trong kỳ',
        'Kiểm tra ứng trước, bù trừ, các kỳ khác và sao kê. Chưa kết luận trả thừa.',[ap.source.code,...ap.refs.slice(0,-1)]);
    }
    for(const [gk,items] of groups.entries()){
      if(items.length<2)continue;
      const [,band,recipient]=JSON.parse(gk);
      const total=fromMinor(items.reduce((s,x)=>s+toMinor(x.cash),0));
      if(total<band)continue;
      const refs=items.map(x=>x.j.code);
      const numbered=new Set(items.map(x=>Number(x.stage)).filter(n=>n>0)).size>=2;
      if(!recipient&&!numbered){
        recipientGaps.push({date:items[0].j.date,refs,total,band});
        continue;
      }
      const basis=recipient ? (recipient.startsWith('mst:')?'cùng MST':'cùng đối tác theo dữ liệu') :
        'các đợt đánh số · chưa xác định cùng bên nhận';
      const threshold=fmt(band)+(band===AuditInput.taxRules.legacyCashThreshold&&items.every(x=>(x.m.invoiceDate||x.j.date)>=AuditInput.taxRules.nonCashVatStart)?' (mốc lịch sử)':'');
      for(const x of items)add(x,'SPLIT_TX','Cụm chi tiền mặt cần đối chiếu',x.cash,
        items.length+' khoản cùng ngày · '+basis+' · tổng '+fmt(total)+' · ngưỡng sàng lọc '+threshold+' · '+refs.slice(0,8).join(', '),
        'Đối chiếu người nhận, đơn hàng, hợp đồng và các lần chi. Chưa kết luận vi phạm.',refs.slice(0,8).filter(v=>v!==x.j.code));
    }
    const balances=new Map();
    for(const row of stocks.values()){
      if(conflicts.has(row.sku)||!openings.has(row.sku))continue;
      const bal=(balances.get(row.sku)??openings.get(row.sku).qty)+row.delta;
      balances.set(row.sku,bal);
      if(bal< -1e-8&&row.source)add(row.source,'NEG_INV','Tồn cuối ngày âm',row.source.total,row.sku+' · tồn '+bal,'Đối chiếu tồn đầu kỳ và toàn bộ nhập xuất của mã hàng.');
    }
    // Keep one review item for a cash instalment, including both reasons.
    const split=new Map(hits.filter(h=>h.code==='SPLIT_TX').map(h=>[h.journal,h]));
    hits.sort((a,b)=>(b.reviewValue??b.exposure)-(a.reviewValue??a.exposure));
    return hits.filter(h=>{
      if(h.code!=='NON_DEDUCT_EXP'||!split.has(h.journal)||!cashRisks.has(h.journal))return true;
      const item=split.get(h.journal);
      item.why+=' · chi tiền mặt đạt ngưỡng tại ngày đối chiếu';
      item.action+=' Kiểm tra điều kiện thanh toán và ngoại lệ.';
      return false;
    });
  }

  /* ==================== v9.61: QUÉT CHỦ ĐỘNG 6 BƯỚC (0 TOKEN + 5.000+ HĐ) ==================== */
  function findingBasis(e){
    const source=e.auditId?'Chứng từ kiểm toán '+e.auditId+' ↔ '+e.voucherId:e.evidenceRefs.length?'Nhật ký · '+e.evidenceRefs.join(', '):'Tổng hợp kỳ '+state.periodLabel+' · chưa có mã bút toán';
    const confidence=e.noDetail?'Chưa có số chi tiết để tính chênh lệch':e.rootCauseStatus==='verified'?'Đã đối chiếu số học':
      e.incompleteIdentity?'Chưa đủ thông tin đối tác hoặc ký hiệu hóa đơn để kết luận':
      e.code.startsWith('SUB_')?'Chênh lệch sổ, chưa rõ nguyên nhân':
      e.journal?'Dấu hiệu trên sổ, chưa xác minh bản gốc':'Giả thuyết cần xác minh';
    let law='Chưa đối chiếu căn cứ pháp lý cho giao dịch';
    if((e.code==='SPLIT_TX'||(e.code==='NON_DEDUCT_EXP'&&e.why.includes('Có 111')))&&(e.invoiceDate||e.date)>=AuditInput.taxRules.nonCashVatStart){
      const rule=global.AuditProLibrary?.LAW_LIBRARY?.find(l=>l.code==='181/2025/NĐ-CP');
      if(rule&&(!rule.expires||e.date<=rule.expires))law='Tham khảo GTGT · Điều 26 '+rule.code+' · thư viện cục bộ, cần kiểm tra hiệu lực và ngoại lệ. Không kết luận về TNDN.';
    }
    return {source,confidence:e.missingProof?confidence+'. '+e.missingProof:confidence,law};
  }

  function runProactiveAuditPipeline() {
    if (!state) loadState();
    const t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    const allVouchers = (state.vouchers || []).filter((v) => v && !v.voided);
    const postedJEs = (state.journalEntries || []).filter((j) => isPostedJE(j));

    // Bước 1: Đọc & phân loại chứng từ trong kỳ
    const inPeriod = [];
    const outOfPeriod = [];
    const invalidVouchers = [];
    const counts = { inInv: 0, outInv: 0, other: 0 };
    let totalInAmt = 0, totalOutAmt = 0;
    allVouchers.forEach((v) => {
      const amt = Number(v.amount);
      if (!Number.isFinite(amt) || amt <= 0 || !isValidIsoDate(v.docDate)) {
        invalidVouchers.push(v);
        return;
      }
      if (state.periodStart && state.periodEnd && (v.docDate < state.periodStart || v.docDate > state.periodEnd)) {
        outOfPeriod.push(v);
        return;
      }
      inPeriod.push(v);
      if (v.type === 'Hóa đơn đầu vào') { counts.inInv++; totalInAmt += amt; }
      else if (v.type === 'Hóa đơn đầu ra') { counts.outInv++; totalOutAmt += amt; }
      else counts.other++;
    });

    // Bước 2: Đối chiếu hóa đơn với sổ kế toán (bút toán đã ghi sổ)
    // A matching date or memo alone cannot establish a posting.
    const byVoucher = new Map();
    for (const j of postedJEs) {
      if (!j.voucherId || j.reversedById || j.reversesId || j.isClosing) continue;
      const id = String(j.voucherId);
      if (!byVoucher.has(id)) byVoucher.set(id, []);
      byVoucher.get(id).push(j);
    }
    const unpostedInvoices = inPeriod.filter(v => {
      if (!['Hóa đơn đầu vào','Hóa đơn đầu ra'].includes(v.type)) return false;
      const linked = byVoucher.get(String(v.id || '')) || [];
      if (linked.length !== 1) return true;
      const j = linked[0];
      const total = side => ledgerLines(j).reduce((n,l) => n + toMinor(l[side] || 0), 0);
      const _vGross = (v.vatIncluded === false || v.amountIncludesVat === false)
        ? (Number(v.amount) || 0) + (Number.isFinite(Number(v.vatAmount)) && v.vatAmount !== '' && v.vatAmount != null ? Number(v.vatAmount) : Math.round((Number(v.amount) || 0) * (Number(v.vatRate) || 0) / 100))
        : Number(v.amount);
      return j.date !== (v.postDate || v.docDate) || total('debit') !== toMinor(_vGross) || total('credit') !== toMinor(_vGross);
    });

    // Bước 3: Tìm hóa đơn trùng & giao dịch bất thường
    const byCode = new Map();
    const bySig = new Map();
    const dups = [];
    const seenDup = new Set();
    const flagCountById = new Map();
    const flagReasonsById = new Map();
    const voucherById = new Map();
    allVouchers.forEach((v) => { if (v && v.id != null) voucherById.set(String(v.id), v); });
    const flagSevRankById = new Map();
    const _sevRank = { P0: 0, P1: 1, P2: 2 };
    const addFlag = (id, reason, sev = 'P2') => {
      if (!id) return;
      const k = String(id);
      flagCountById.set(k, (flagCountById.get(k) || 0) + 1);
      if (reason) {
        if (!flagReasonsById.has(k)) flagReasonsById.set(k, []);
        const arr = flagReasonsById.get(k);
        if (arr.indexOf(reason) === -1) arr.push(reason);
      }
      const r = _sevRank[sev] ?? 2;
      const prev = flagSevRankById.has(k) ? flagSevRankById.get(k) : 2;
      flagSevRankById.set(k, Math.min(prev, r));
    };

    const invAmounts = inPeriod.filter((v) => v.type === 'Hóa đơn đầu vào' || v.type === 'Hóa đơn đầu ra').map((v) => Number(v.amount) || 0);
    const avgAmt = invAmounts.length ? invAmounts.reduce((a, b) => a + b, 0) / invAmounts.length : 0;
    const outliers = [];
    const weekendLarge = [];
    const cashRisk = [];

    // addVoucher/Smart Scan lưu docNo, party; dữ liệu cũ có thể dùng code, partner.
    const noOf = (v) => String(v.docNo || v.code || '').trim();
    const partyOf = (v) => String(v.party || v.partner || '').trim();
    const key = (s) => String(s || '').normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ');
    const noKey = (v) => key(noOf(v)).replace(/^0+(?=\d+$)/, '');
    const mstOf = (v) => String(v.sellerMst || v.taxCode || '').replace(/[\s.-]/g, '');
    const serialOf = (v) => key(v.series || v.docSerial).replace(/\s/g, '');
    const differ = (a, b) => !!a && !!b && a !== b;
    // Đầu vào: cùng người bán (MST, thiếu MST thì theo tên). Đầu ra: người bán là mình, không xét khách.
    const sameIssuer = (a, b) => {
      if (differ(serialOf(a), serialOf(b))) return false;
      if (a.type === 'Hóa đơn đầu ra') return true;
      if (mstOf(a) && mstOf(b)) return mstOf(a) === mstOf(b);
      return !!partyOf(a) && key(partyOf(a)) === key(partyOf(b));
    };

    inPeriod.forEach((v) => {
      const amt = Math.round(Number(v.amount) || 0);
      const isInv = (v.type === 'Hóa đơn đầu vào' || v.type === 'Hóa đơn đầu ra');
      if (isInv) {
        const cn = noKey(v);
        if (cn) {
          const ck = `${v.type}|c|${String(v.docDate || '').slice(0, 4)}|${cn}`;
          const list = byCode.get(ck) || [];
          const prev = list.find((x) => sameIssuer(x, v));
          if (prev) {
            if (!seenDup.has(String(prev.id))) {
              seenDup.add(String(prev.id));
              dups.push({ id: v.id, code: noOf(v) || v.id, amount: amt, reason: `Trùng số hóa đơn "${noOf(v)}" (${v.type})` });
            }
            addFlag(v.id, 'Trùng số hóa đơn', 'P0'); addFlag(prev.id, 'Trùng số hóa đơn', 'P0');
          } else byCode.set(ck, list.concat(v));
        }
        const pn = key(partyOf(v));
        if (pn) {
          const sk = `${v.type}|s|${v.docDate}|${amt}|${pn}`;
          if (bySig.has(sk)) {
            const prev = bySig.get(sk);
            if (noKey(prev) !== cn && !differ(mstOf(prev), mstOf(v)) && !seenDup.has(sk)) {
              seenDup.add(sk);
              dups.push({ id: v.id, code: noOf(v) || v.id, amount: amt, reason: `Nghi trùng nội dung (${partyOf(v)}, ${fmt(amt)}, ${v.docDate})` });
              addFlag(v.id, 'Nghi trùng nội dung', 'P0'); addFlag(prev.id, 'Nghi trùng nội dung', 'P0');
            }
          } else bySig.set(sk, v);
        }
        if (invAmounts.length >= 5 && avgAmt > 0 && amt >= avgAmt * 3) {
          outliers.push({ id: v.id, code: noOf(v) || v.id, amount: amt, docDate: v.docDate });
          addFlag(v.id, 'Giá trị cao bất thường (≥ 3× TB)');
        }
        const dow = new Date(v.docDate + 'T00:00:00Z').getUTCDay();
        if ((dow === 0 || dow === 6) && amt >= 5000000) {
          weekendLarge.push({ id: v.id, code: noOf(v) || v.id, amount: amt, docDate: v.docDate });
          addFlag(v.id, 'Hóa đơn lớn cuối tuần (T7/CN)');
        }
      }
    });

    // Một nguồn duy nhất với computeTaxCompliance(): VAT thực trên chứng từ, tiền gồm VAT,
    // cộng dồn tiền mặt cùng ngày/nhà cung cấp, bỏ bản trùng.
    const _tax = computeTaxSummary();
    [..._tax.nonDeductibleCashVouchers, ..._tax.pendingPaymentVouchers].filter((x) => x.vatAmt > 0).forEach((x) => {
      cashRisk.push({ id: x.id, code: x.code || x.id, amount: x.amount, vatAmt: x.vatAmt });
      addFlag(x.id, 'Kiểm tra chứng từ thanh toán không dùng tiền mặt', 'P1');
    });

    // Bước 4: Kiểm tra bản chất nghiệp vụ & căn cứ kế toán
    const fs = computeFinancialStatements();
    const xchk = (typeof crossCheckSubledgers === 'function') ? crossCheckSubledgers() : { ok: true, mismatches: [] };
    const citRe = /(vi pham hanh chinh|phat cham nop|tien phat|truy thu thue|khong co hoa don|khong hoa don|chi ca nhan|tiep khach|qua tang|bieu tang)/;
    const _normCitDesc = (s) => ((typeof AuditInput!=='undefined'&&AuditInput.normVi)?AuditInput.normVi(s):String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[đĐ]/g,'d')).replace(/\b(?:khong|chua)\s+(?:co|phat sinh|chi|ghi nhan)\s+(?:chi ca nhan|tien phat|phat cham nop|vi pham hanh chinh|truy thu thue|tiep khach|qua tang|bieu tang)\b/g, ' ');
    const sensitiveCit = inPeriod.filter((v) => v.type !== 'Hóa đơn đầu ra' && citRe.test(_normCitDesc(v.desc)));
    unpostedInvoices.forEach((v) => addFlag(v.id, 'Chưa khớp bút toán ghi sổ', 'P1'));
    sensitiveCit.forEach((v) => addFlag(v.id, 'Chi phí nhạy cảm TNDN', 'P1'));

    // Bước 5: Kiểm tra chéo & nâng mức ưu tiên ca dính nhiều cờ
    const multiFlagCount = Array.from(flagCountById.values()).filter((c) => c >= 2).length;

    // Bước 6: Tổng hợp danh sách sai lệch thực sự cần chú ý
    const sequenceGaps=journalSequenceGaps((state.journalEntries||[]).filter(j=>j&&j.date>=state.periodStart&&j.date<=state.periodEnd));
    const recipientGaps=[];
    const activeGl=postedJEs.filter(j=>j.date>=state.periodStart&&j.date<=state.periodEnd&&!j.reversesId&&!j.reversedById);
    const glFiles=[...new Set(activeGl.map(j=>j.glFile).filter(Boolean))];
    const unknownSource=activeGl.filter(j=>!j.glFile).length;
    const glScope=activeGl.length?'Toàn sổ kỳ '+state.periodLabel+' · '+activeGl.length+' bút toán đang xét. '+
      (glFiles.length?'Tệp GL: '+glFiles.slice(0,3).join(', ')+(glFiles.length>3?' và '+(glFiles.length-3)+' tệp khác':'')+'. ':'')+
      (unknownSource?unknownSource+' bút toán không có tên tệp (nhập tay, phiên bản cũ hoặc nguồn khác). ':'')+
      (unknownSource||glFiles.length>1?'Để kiểm tra riêng từng doanh nghiệp, chọn Quét GL trên tệp gốc.':''):'';
    const glHits=screenJournal(postedJEs,state.periodStart,state.periodEnd,recipientGaps);
    const exceptions = [...glHits,...auditChecks(inPeriod)];
    if(global.SmartScanAccounting?.ledgerEvidence)
      exceptions.push(...global.SmartScanAccounting.ledgerEvidence(inPeriod,state.journalEntries,getActiveWorkspaceId()));
    if(fs.integrity.length){
      exceptions.push({sev:'P0',code:'LEDGER_INTEGRITY',amount:0,title:'Dữ liệu sổ không đủ điều kiện đối chiếu',
        why:fs.integrity.slice(0,8).join(' · '),action:'Kiểm tra danh mục tài khoản, ngày và dòng bút toán trước khi khóa sổ.'});
    }
    if (!fs.balancedTB && (!fs.integrity.length || fs.unbalancedEntries.length || fs.totals.diff)) {
      exceptions.push({
        sev: 'P0', code: 'TB_UNBALANCED', amount: Math.abs((fs.totals.totalCloseD || 0) - (fs.totals.totalCloseC || 0)),
        title: 'Bảng cân đối phát sinh KHÔNG cân Nợ/Có',
        why: `Tổng cuối kỳ Nợ (${fmt(fs.totals.totalCloseD)}) lệch Có (${fmt(fs.totals.totalCloseC)}).`,
        action: 'Mở Sổ NKC kiểm tra bút toán lệch hoặc chưa ghi đủ 2 vế Nợ/Có trước khi lập BCTC.'
      });
    }
    if (dups.length) {
      exceptions.push({
        sev: 'P0', code: 'INV_DUPLICATE', amount: dups.reduce((s, d) => s + d.amount, 0),
        title: `${dups.length} dấu hiệu hóa đơn TRÙNG`,
        why: dups.slice(0, 3).map((d) => d.reason).join('; '),
        action: 'Đối chiếu hóa đơn gốc & hủy/loại bản nhập trùng khỏi bảng kê VAT.'
      });
    }
    if (xchk.mismatches && xchk.mismatches.length) {
      xchk.mismatches.forEach((m) => {
        if(m.noDetail){
          exceptions.push({sev:'P1',code:'SUB_'+m.key,noDetail:true,amount:0,title:'Thiếu sổ chi tiết · '+m.label,
            why:'Sổ cái '+fmt(m.gl)+' · chưa có dữ liệu chi tiết để tính chênh lệch.',
            action:'Bổ sung sổ chi tiết và số dư đầu kỳ cho '+m.label+'. Không điều chỉnh chỉ dựa trên cảnh báo này.'});
          return;
        }
        exceptions.push({
          sev: 'P0', code: `SUB_${m.key}`, amount: Math.abs(m.diff),
          title: `Lệch sổ chi tiết ↔ sổ cái: ${m.label}`,
          why: `Sổ chi tiết ${fmt(m.sub)} nhưng sổ cái ${fmt(m.gl)} (chênh ${fmt(m.diff)}).`,
          action: ({
            INV_15x:'Đối chiếu số dư đầu kỳ, thẻ kho và phiếu nhập xuất theo từng mã hàng.',
            AP_331:'Đối chiếu số dư đầu kỳ, hóa đơn mua và khoản đã trả theo nhà cung cấp.',
            AR_131:'Đối chiếu số dư đầu kỳ, hóa đơn bán và khoản đã thu theo khách hàng.',
            FA_214:'Đối chiếu thẻ tài sản, hao mòn đầu kỳ và bảng khấu hao.'
          })[m.key] || 'Đối chiếu số dư đầu kỳ và chứng từ gốc.'
        });
      });
    }
    if (invalidVouchers.length) {
      exceptions.push({
        sev: 'P1', code: 'VOUCHER_INVALID', amount: 0,
        title: `${invalidVouchers.length} chứng từ lỗi ngày hoặc số tiền`,
        why: 'Ngày không đúng định dạng YYYY-MM-DD hoặc số tiền <= 0.',
        action: 'Sửa lại ngày/số tiền hoặc hủy chứng từ lỗi.'
      });
    }
    if (cashRisk.length) {
      const vatRisk = cashRisk.reduce((s, x) => s + x.vatAmt, 0);
      exceptions.push({
        sev: 'P1', code: 'VAT_NON_CASH', amount: vatRisk,
        title: `${cashRisk.length} HĐ đầu vào cần kiểm tra thanh toán, kể cả gộp ngày`,
        why: `Có nguy cơ không được khấu trừ ${fmt(vatRisk)} thuế GTGT theo ngưỡng tại ngày hóa đơn.`,
        action: 'Bổ sung ủy nhiệm chi/sao kê ngân hàng hoặc điều chỉnh giảm VAT được khấu trừ.'
      });
    }
    if (unpostedInvoices.length) {
      const amtUn = unpostedInvoices.reduce((s, v) => s + (Number(v.amount) || 0), 0);
      exceptions.push({
        sev: 'P1', code: 'INV_UNPOSTED', amount: amtUn,
        title: `${unpostedInvoices.length} hóa đơn chưa khớp bút toán ghi sổ`,
        why: 'CẦN XÁC NHẬN · Chưa có đúng một bút toán liên kết còn hiệu lực khớp ngày và số tiền hai bên.',
        action: 'Kiểm tra lại xem hóa đơn đã định khoản vào NKC chưa để tránh bỏ sót doanh thu/chi phí.'
      });
    }
    if (sensitiveCit.length) {
      const amtSens = sensitiveCit.reduce((s, v) => s + (Number(v.amount) || 0), 0);
      exceptions.push({
        sev: 'P1', code: 'CIT_SENSITIVE', amount: amtSens,
        title: `${sensitiveCit.length} chứng từ chi phí nhạy cảm TNDN`,
        why: 'Diễn giải có từ khóa phạt, thiếu hóa đơn, chi cá nhân hoặc tiếp khách/quà tặng.',
        action: 'Kiểm tra hồ sơ chứng từ gốc; loại khỏi chi phí được trừ nếu không đủ điều kiện.'
      });
    }
    if (outliers.length) {
      exceptions.push({
        sev: 'P2', code: 'AMOUNT_OUTLIER', amount: outliers.reduce((s, x) => s + x.amount, 0),
        title: `${outliers.length} hóa đơn giá trị cao bất thường (≥ 3× trung bình)`,
        why: `Giá trị trung bình kỳ là ${fmt(avgAmt)}, nhưng có hóa đơn vượt xa mức thường ngày.`,
        action: 'Chọn mẫu kiểm tra hợp đồng, biên bản bàn giao/nghiệm thu và phê duyệt chi.'
      });
    }
    if (weekendLarge.length) {
      exceptions.push({
        sev: 'P2', code: 'WEEKEND_LARGE', amount: weekendLarge.reduce((s, x) => s + x.amount, 0),
        title: `${weekendLarge.length} hóa đơn ≥ 5.000.000đ lập vào cuối tuần (T7/CN)`,
        why: 'Giao dịch giá trị lớn ngoài ngày làm việc chuẩn cần xác minh tính có thật.',
        action: 'Đối chiếu thời điểm giao nhận hàng hóa/dịch vụ thực tế.'
      });
    }

    if (fs.unbalancedEntries && fs.unbalancedEntries.length) {
      exceptions.push({
        sev: 'P0', code: 'JE_UNBALANCED', amount: fs.unbalancedEntries.reduce((a, x) => a + Math.abs(x.diff), 0),
        title: `${fs.unbalancedEntries.length} bút toán lệch Nợ/Có (${fs.unbalancedEntries.map((x) => x.code).join(', ')})`,
        why: fs.unbalancedEntries.map((x) => `${x.code}: Nợ ${fmt(x.totalDebit)} ≠ Có ${fmt(x.totalCredit)}`).join('; '),
        action: 'Sửa bút toán lệch trước khi khóa sổ/lập BCTC; CĐPS đã báo LỆCH (BUG-FS-01).'
      });
    }
    const _rcP = revenueCostCheck();
    if (_rcP.revenue511 > 0 && _rcP.cogs632 <= 0) {
      exceptions.push({
        sev: 'P1', code: 'REV_NO_COGS', amount: _rcP.revenue511,
        title: 'Doanh thu 511 chưa có giá vốn 632 đi kèm',
        why: `TK 511 phát sinh ${fmt(_rcP.revenue511)} nhưng TK 632 bằng 0 — cần xác minh loại doanh thu và thời điểm ghi nhận giá vốn.`,
        action: 'Ghi nhận giá vốn (Nợ 632/Có 154,155,156) hoặc lập giải trình dịch vụ thuần túy; checklist khóa sổ sẽ chặn.'
      });
    }
    exceptions.forEach((e) => {
      e.misstatementType = /^(TB_UNBALANCED|JE_UNBALANCED)/.test(e.code) ? 'factual' : 'judgmental';
      e.misstatementLabel = e.noDetail?'Thiếu sổ chi tiết':e.code.startsWith('SUB_') ? 'Chênh lệch cần đối chiếu' : e.misstatementType === 'factual' ? 'Sai sót chắc chắn (factual)' : 'Nghi vấn cần xác minh (judgmental)';
      if (!Array.isArray(e.evidenceRefs)) {
        e.evidenceRefs = Array.isArray(e.refs) && e.refs.length ? e.refs.slice() : (e.journal ? [e.journal] : []);
      }
      e.rootCauseStatus = e.misstatementType === 'factual' ? 'verified' : 'hypothesis';
      e.basis=findingBasis(e);
    });
    const screeningThreshold=fs.balancedTB&&fs.balancedBS?Math.round(Math.abs(fs.revenue)*0.01):0;
    for(const e of exceptions){
      e.aboveThreshold=screeningThreshold>0&&Math.abs(e.exposure??e.amount??0)>=screeningThreshold;
      e.assessment=e.noDetail?'Thiếu sổ chi tiết':e.rootCauseStatus==='verified'?'Đã xác nhận lệch số học':
        e.incompleteIdentity||e.missingProof||/^(VOUCHER_INVALID|LEDGER_INTEGRITY|PAYMENT_LIMIT|AUDIT_SOURCE_GAP)/.test(e.code)?'Thiếu hoặc lỗi dữ liệu':
        e.code.startsWith('SUB_')?'Chênh lệch cần đối chiếu':'Nghi vấn cần xác minh';
    }
    const sevOrder = { P0: 0, P1: 1, P2: 2, P3: 3 };
    exceptions.sort((a, b) => ((sevOrder[a.sev] ?? 9) - (sevOrder[b.sev] ?? 9)) || ((b.reviewValue??b.exposure??b.amount) - (a.reviewValue??a.exposure??a.amount)));
    // Deduplicate exposure per unique evidence ref so overlapping warnings never inflate risk totals
    const maxExposure = new Map();
    let _uniqueExposureTotal = 0;
    let _subledgerGapTotal = 0;
    let _subledgerGapCount = 0;
    const _bySev = { P0: 0, P1: 0, P2: 0, P3: 0 };
    exceptions.forEach((e) => {
      if (_bySev[e.sev] !== undefined) _bySev[e.sev]++;
      const _val = Math.max(0, Number(e.exposure ?? e.amount) || 0);
      if (String(e.code || '').startsWith('SUB_')) {
        if(e.noDetail)return;
        _subledgerGapCount++;
        _subledgerGapTotal += _val;
        return;
      }
      // Related entries explain the finding. Only this entry carries its own exposure.
      const refKey = JSON.stringify(e.journal ? ['GL',e.journal] :
        e.evidenceRefs.length ? ['refs',...e.evidenceRefs.slice().sort()] : ['rule',e.code,e.title]);
      const previous=maxExposure.get(refKey)||0;
      if(_val>previous){
        maxExposure.set(refKey,_val);
        _uniqueExposureTotal+=_val-previous;
      }
    });
    const riskSummary = {
      bySeverity: _bySev,
      factualTotal: exceptions.filter((e) => e.misstatementType === 'factual').reduce((s, e) => s + (Number(e.amount) || 0), 0),
      uniqueExposureTotal: Math.round(_uniqueExposureTotal),
      subledgerGapCount: _subledgerGapCount,
      subledgerGapTotal: Math.round(_subledgerGapTotal),
      verifiedCount: exceptions.filter((e) => e.rootCauseStatus === 'verified').length,
      hypothesisCount: exceptions.filter((e) => e.rootCauseStatus === 'hypothesis').length
    };

    const t1 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    const durationMs = Math.max(0, Math.round(t1 - t0));

    const aiPromptCompact = [
      `Tổng hợp rủi ro (không cộng trùng theo mã bằng chứng): ${riskSummary.bySeverity.P0} P0 • ${riskSummary.bySeverity.P1} P1 • ${riskSummary.bySeverity.P2} P2 • ${riskSummary.bySeverity.P3} P3 | Sai sót chắc chắn: ${fmt(riskSummary.factualTotal)} | Giá trị cần đối chiếu (mỗi bút toán lấy mức lớn nhất, không gồm chênh lệch sổ chi tiết, không phải thiệt hại): ${fmt(riskSummary.uniqueExposureTotal)}` + (riskSummary.subledgerGapCount ? ` | Thiếu sổ chi tiết (${riskSummary.subledgerGapCount} mục, chưa kết luận sai): ${fmt(riskSummary.subledgerGapTotal)}` : ''),
      ...(recipientGaps.length ? [recipientGaps.length+' nhóm chi thiếu thông tin bên nhận. Chưa đủ căn cứ kết luận cùng nhà cung cấp hoặc chia nhỏ giao dịch.'] : []),
      ...exceptions.slice(0, 12).map((e, i) => {
        const tag = e.rootCauseStatus === 'verified' ? 'ĐÃ XÁC MINH' : 'GIẢ THUYẾT';
        const refTxt = e.evidenceRefs.length ? ` | Nguồn: ${e.evidenceRefs.slice(0, 5).join(', ')}` : ' | Nguồn: CHƯA ĐỦ DỮ LIỆU';
        return `${i + 1}. [${e.sev} · ${tag}] ${e.title} — ${e.why}${refTxt} | ${e.missingProof||e.action||'Đối chiếu bản gốc'}`;
      })
    ].join('\n');

    return {
      durationMs,screeningThreshold,glScope,
      stages: [
        { step: 1, name: 'AI 1 — Đọc & phân loại', status: 'DONE', summary: `${inPeriod.length} CT trong kỳ (${counts.inInv} mua vào, ${counts.outInv} bán ra, ${counts.other} khác), ${invalidVouchers.length} lỗi, ${outOfPeriod.length} ngoài kỳ.` },
        { step: 2, name: 'AI 2 — Đối chiếu chứng từ ↔ sổ', status: unpostedInvoices.length ? 'WARN' : 'DONE', summary: `${postedJEs.length} bút toán đã ghi sổ • ${unpostedInvoices.length} hóa đơn chưa khớp sổ.` },
        { step: 3, name: 'AI 3 — Trùng & bất thường', status: dups.length ? 'ERR' : (recipientGaps.length || glHits.length || cashRisk.length || outliers.length ? 'WARN' : 'DONE'), summary: `${glHits.length} cảnh báo GL${recipientGaps.length ? " • "+recipientGaps.length+" nhóm thiếu bên nhận (xem CSV, chưa tính rủi ro)" : ""} • ${dups.length} nghi trùng • ${cashRisk.length} HĐ cần kiểm tra thanh toán • ${outliers.length} giá trị đột biến • ${weekendLarge.length} cuối tuần.` },
        { step: 4, name: 'AI 4 — Bản chất & căn cứ KT', status: (!fs.balancedTB || (xchk.mismatches||[]).some(m=>!m.noDetail)) ? 'ERR' : (sensitiveCit.length||xchk.mismatches?.length ? 'WARN' : 'DONE'), summary: `CĐPS ${fs.balancedTB ? 'cân' : 'LỆCH'} • ${xchk.mismatches.filter(m=>!m.noDetail).length} lệch sổ • ${xchk.mismatches.filter(m=>m.noDetail).length} thiếu sổ chi tiết • ${sensitiveCit.length} CP nhạy cảm TNDN.` },
        { step: 5, name: 'AI 5 — Kiểm tra chéo', status: multiFlagCount ? 'WARN' : 'DONE', summary: `${multiFlagCount} chứng từ dính từ 2 cờ rủi ro trở lên (đã ưu tiên rà soát).` },
        { step: 6, name: 'AI 6 — Tổng hợp & kết luận', status: exceptions.some((e) => e.sev === 'P0') ? 'ERR' : (exceptions.length ? 'WARN' : 'DONE'), summary: `${exceptions.filter((e) => e.sev === 'P0').length} P0 • ${exceptions.filter((e) => e.sev === 'P1').length} P1 • ${exceptions.filter((e) => e.sev === 'P2').length} P2 (${durationMs}ms, 0 token).` }
      ],
      metrics: { totalVouchers: allVouchers.length, inPeriodCount: inPeriod.length, totalInAmt: Math.round(totalInAmt), totalOutAmt: Math.round(totalOutAmt), unpostedCount: unpostedInvoices.length, dupCount: dups.length, cashRiskCount: cashRisk.length, outlierCount: outliers.length, weekendLargeCount: weekendLarge.length, sensitiveCitCount: sensitiveCit.length, multiFlagCount },
      multiFlagItems: Array.from(flagCountById.entries())
        .filter((e) => e[1] >= 2)
        .map(([id, cnt]) => {
          const v = voucherById.get(id) || {};
          return { id, code: noOf(v) || id, docDate: v.docDate || '', partner: partyOf(v), amount: Math.round(Number(v.amount) || 0), flagCount: cnt, reasons: flagReasonsById.get(id) || [] };
        })
        .sort((a, b) => (b.flagCount - a.flagCount) || ((b.exposure??b.amount) - (a.exposure??a.amount)))
        .slice(0, 15),
      flaggedItems: Array.from(flagCountById.entries())
        .map(([id, cnt]) => {
          const v = voucherById.get(id) || {};
          const reasons = flagReasonsById.get(id) || [];
          const _baseRank = flagSevRankById.has(id) ? flagSevRankById.get(id) : 2;
          const sev = cnt >= 2 ? 'P0' : (['P0', 'P1', 'P2'][_baseRank] || 'P2');
          return { id, sev, code: noOf(v) || id, docDate: v.docDate || '', partner: partyOf(v), amount: Math.round(Number(v.amount) || 0), flagCount: cnt, reasons };
        })
        .sort((a, b) => ({ P0: 0, P1: 1, P2: 2 }[a.sev] - { P0: 0, P1: 1, P2: 2 }[b.sev]) || (b.flagCount - a.flagCount) || ((b.exposure??b.amount) - (a.exposure??a.amount))),
      sequenceGaps,
      recipientGaps,
      riskSummary,
      exceptions,
      aiPromptCompact
    };
  }

