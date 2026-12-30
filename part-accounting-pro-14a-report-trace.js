  function ledgerIntegrity(tb) {
    const accounts=new Set(tb.map(a=>a.code)), issues=[], keys=new Set();
    const valid=x=>x==null||x===''||(['number','string'].includes(typeof x)&&/^\d+(?:\.\d{1,2})?$/.test(String(x).trim())&&Number.isSafeInteger(toMinor(x)));
    if(accounts.size!==state.accounts.length)issues.push('Mã tài khoản trùng');
    for(const a of state.accounts){
      if(!valid(a.openD)||!valid(a.openC)||(Number(a.openC)>0&&Number(a.openD)>0))issues.push(a.code+' · số dư đầu kỳ không hợp lệ');
    }
    for(const j of state.journalEntries){
      if(!isPostedJE(j))continue;
      const ref=j.code||j.id||'Không mã';
      if(!isValidIsoDate(j.date)){issues.push(ref+' · sai ngày');continue;}
      if(j.date>state.periodEnd)continue;
      if(j.code&&keys.has(j.code))issues.push(ref+' · trùng mã');
      keys.add(j.code);
      if(!Array.isArray(j.lines)||j.lines.length<2){issues.push(ref+' · thiếu dòng');continue;}
      for(const l of j.lines){
        if(!l||!accounts.has(String(l.account||'').trim())){
          issues.push(ref+' · thiếu TK '+l?.account);break;
        }
        if(!valid(l.debit)||!valid(l.credit)||(Number(l.debit)>0)===(Number(l.credit)>0)){
          issues.push(ref+' · sai số tiền hoặc chiều Nợ/Có');break;
        }
      }
    }
    return issues;
  }

  // For stock measures, configured opening and earlier entries are separate sources.
  // For flows, use only entries in the selected period before closing.
  function traceMetrics(fs) {
    const sides=new Map(fs.tb.map(r=>[r.code,balanceSide(r,fs.wipCost)]));
    return {
      assets:['Tài sản','Nhóm 1, 2 trừ 131 dư Có, cộng 331 dư Nợ và chi phí dở dang dư Nợ',a=>sides.get(a.code)==='assets',1],
      liabilities:['Nợ phải trả','Nhóm 3 trừ 331 dư Nợ, cộng 131 dư Có và chi phí dở dang dư Có',a=>sides.get(a.code)==='liabilities',-1],
      equity:['Vốn chủ sở hữu','Có − Nợ nhóm 4',a=>/^4/.test(a.code),-1],
      unclosedProfit:['Lợi nhuận chưa kết chuyển','Có − Nợ nhóm 5–9, trừ 621, 622, 623, 627',a=>/^[5-9]/.test(a.code)&&!isWipCostAcc(a.code),-1],
      revenue:['Doanh thu và thu nhập','Có − Nợ nhóm 5, 7',a=>/^[57]/.test(a.code),-1,true],
      expenses:['Chi phí','Nợ − Có nhóm 6, 8, trừ 621, 622, 623, 627',a=>/^[68]/.test(a.code)&&!isWipCostAcc(a.code),1,true],
      netProfit:['Lợi nhuận kỳ','Doanh thu và thu nhập − chi phí',a=>/^[5678]/.test(a.code)&&!isWipCostAcc(a.code),-1,true],
      cashTotal:['Tiền và ngân hàng','Nợ − Có TK 111, 112',a=>/^11[12]/.test(a.code),1],
      cash111:['Tiền mặt','Nợ − Có TK 111',a=>/^111/.test(a.code),1],
      bank112:['Ngân hàng','Nợ − Có TK 112',a=>/^112/.test(a.code),1],
      ar131:['Phải thu thuần','Nợ − Có TK 131',a=>/^131/.test(a.code),1],
      ap331:['Phải trả thuần','Có − Nợ TK 331',a=>/^331/.test(a.code),-1]
    };
  }

  function reportTrace(metric) {
    const fs=computeFinancialStatements(), options=traceMetrics(fs);
    if(!Object.hasOwn(options,metric))return {ok:false,error:'Chỉ tiêu không hợp lệ.'};
    if(!ledgerIsCurrent()||state.recoveryNotice)return {ok:false,error:'Sổ đã thay đổi. Tải lại trước khi đối chiếu.'};
    if(fs.integrity.length||fs.unbalancedEntries.length)return {ok:false,error:'Kiểm tra dữ liệu trước khi đối chiếu. '+fs.integrity.slice(0,3).join(' · ')};
    const [label,formula,match,sign,flow]=options[metric];
    const accounts=new Set(state.accounts.filter(match).map(a=>a.code)), rows=[];
    const vouchers=new Map();
    for(const v of state.vouchers)if(v&&!v.voided&&v.id)vouchers.set(v.id,vouchers.has(v.id)?null:v);
    let sum=0;
    function add(account,d,c,source,j){
      const debit=Number(d||0),credit=Number(c||0);
      if(!debit&&!credit)return;
      const delta=sign*(toMinor(debit)-toMinor(credit));
      sum+=delta;
      const v=vouchers.get(j?.voucherId);
      rows.push({account,debit,credit,source,delta:fromMinor(delta),date:j?.date||'',code:j?.code||j?.id||'',
        voucherId:j?.voucherId||'',docDate:v?.docDate||'',
        desc:j?.desc||'',document:v?.docNo||j?.glInfo?.invoice||'',party:v?.party||j?.glInfo?.party||'',
        link:!j?'Số dư khai báo':v?'Đã liên kết':j.voucherId?'Liên kết lỗi':j.glInfo?.invoice?'Số HĐ khai báo':'Chưa liên kết'});
    }
    if(!flow)for(const a of state.accounts)if(accounts.has(a.code))add(a.code,a.openD,a.openC,'Đầu sổ');
    for(const j of state.journalEntries){
      if(!isPostedJE(j)||j.date>state.periodEnd)continue;
      const prior=j.date<state.periodStart;
      if(flow&&(prior||isClosingEntry(j)))continue;
      for(const l of j.lines){
        const account=String(l.account).trim();
        if(accounts.has(account))add(account,l.debit,l.credit,prior?'Trước kỳ':isClosingEntry(j)?'Kết chuyển':'Trong kỳ',j);
      }
    }
    rows.sort((a,b)=>a.date.localeCompare(b.date)||String(a.code).localeCompare(String(b.code)));
    const total=fromMinor(sum), expected=fs[metric];
    if(!Number.isSafeInteger(sum))return {ok:false,error:'Tổng vượt giới hạn tính chính xác.'};
    return {ok:true,metric,label,formula:formula+(flow?' · chỉ phát sinh trong kỳ, loại kết chuyển':' · gồm đầu sổ và phát sinh đến cuối kỳ'),
      period:state.periodLabel,total,expected,diff:ledgerMoney(total-expected),rows};
  }

  // Only pair records with reliable keys. Unknown coverage must remain visible.
  function reportControls() {
    const rows=[];
    const add=(area,subject,value,ref='',status='Kiểm tra')=>rows.push({area,subject,value,ref,status});
    const inPeriod=d=>isValidIsoDate(d)&&d>=state.periodStart&&d<=state.periodEnd;
    const bank=state.bankStatements||[];
    const matches=reconcileBank(bank,{preview:true});
    const exact=matches.exact.filter(x=>inPeriod(x.bank.date));
    const bankByJournal=new Map(exact.map(x=>[x.ledger.id,x.bank]));
    const bankRows=bank.filter(x=>inPeriod(x?.date));
    const bankMissing=matches.ledgerOnly.filter(x=>inPeriod(x.date));
    add('Ngân hàng','Khớp đủ ngày, tiền, mã, nội dung',exact.length+' / '+bankRows.length,
      bankMissing.length+' dòng TK 112 chưa khớp',!bankRows.length?'Thiếu sao kê':bankMissing.length||bankRows.length!==exact.length?'Kiểm tra':'Khớp');
    for(const x of matches.invalidRows)add('Ngân hàng','Sao kê sai ngày hoặc số tiền','',x?.ref||'','Thiếu dữ liệu');
    for(const x of matches.bankOnly)if(inPeriod(x.date))add('Ngân hàng','Chưa xác định bút toán',x.amount,x.ref||x.date);
    for(const {bank:b,ledger:l,reason} of matches.partial)if(inPeriod(b.date))add('Ngân hàng',reason,b.amount,(b.ref||b.date)+' ↔ '+l.code);
    const docs=new Map(state.vouchers.filter(v=>v&&!v.voided).map(v=>[v.id,v]));
    const parties=new Map(),missing=new Set(),paymentGroups=new Map();
    const norm=s=>String(s||'').normalize('NFC').trim().toUpperCase().replace(/\s+/g,' ');
    const getParty=(kind,name)=>{
      const k=JSON.stringify([kind,norm(name)]);
      if(!parties.has(k))parties.set(k,{kind,name,items:[],codes:[],sub:0,gl:0});
      return parties.get(k);
    };
    for(const kind of ['AR','AP']){
      const code=kind==='AR'?'131':'331';
      if(state.accounts.some(a=>a.code.startsWith(code)&&(a.openD||a.openC)))missing.add(code);
      for(const x of computeAging(kind,state.periodEnd).rows){
        if(!norm(x.party)||x.invalid||x.overpaid){missing.add(code);continue;}
        const p=getParty(code,x.party);
        p.sub+=x.remain;p.items.push(x.docNo||x.id);
      }
    }
    const payments=new Map(state.arApItems.filter(x=>x&&!x.voided).map(x=>[x.id,x.party]));
    let unlinked=0;
    for(const j of state.journalEntries){
      if(!isPostedJE(j)||!isValidIsoDate(j.date)||j.date>state.periodEnd)continue;
      const doc=docs.get(j.voucherId);
      const party=doc?.party||j.glInfo?.party||j.glInfo?.mst||(j.payment?.id&&payments.get(j.payment.id));
      let bankOut=0,isExpense=false;
      for(const l of j.lines){
        const kind=String(l.account).trim().slice(0,3);
        const net=Number(l.debit||0)-Number(l.credit||0);
        if(kind==='112'&&net<0)bankOut-=net;
        if(net>0&&/^(331|15|21|24|6|8)/.test(l.account))isExpense=true;
        if(!['131','331'].includes(kind))continue;
        if(!norm(party)){missing.add(kind);continue;}
        const p=getParty(kind,party);
        p.gl+=net*(kind==='131'?1:-1);
        p.codes.push(j.code);
      }
      if(!inPeriod(j.date)||isClosingEntry(j))continue;
      if(j.voucherId&&!doc)add('Chứng từ','Không tìm thấy chứng từ còn hiệu lực','',j.code);
      if(!doc)unlinked++;
      if(!bankOut||!isExpense||j.reversedById||j.reversesId)continue;
      const invoice=norm(doc?.docNo||j.glInfo?.invoice);
      const vendor=norm(doc?.sellerMst||j.glInfo?.mst||party);
      const bankRow=bankByJournal.get(j.id);
      if(bankRow&&doc)add('Thanh toán',doc.docNo+' · '+(doc.party||''),bankOut,j.code+' ↔ '+bankRow.ref,'Khớp sao kê');
      if(!vendor||!invoice)continue;
      const key=JSON.stringify([vendor,norm(doc?.series||j.glInfo?.series||''),AuditInput.invoiceKey(invoice),toMinor(bankOut)]);
      if(!paymentGroups.has(key))paymentGroups.set(key,[]);
      paymentGroups.get(key).push({j,invoice,vendor,bankOut,verified:!!bankRow});
    }
    if(unlinked)add('Chứng từ','Bút toán chưa liên kết bản gốc',unlinked+' bút toán','Xem từng dòng trong truy nguyên','Thiếu liên kết');
    for(const code of missing)add('Công nợ','TK '+code+' thiếu đối tượng, có số đầu sổ chưa phân bổ hoặc chi tiết không hợp lệ','','Chưa thể xác nhận theo đối tác','Thiếu dữ liệu');
    for(const p of parties.values()){
      const gap=p.sub-p.gl, incomplete=missing.has(p.kind)||!p.items.length||!p.codes.length;
      add('TK '+p.kind,p.name+' · chi tiết '+fmt(p.sub)+' − sổ '+fmt(p.gl),gap,
        [...p.items,...p.codes].join(' / '),incomplete?'Thiếu dữ liệu':gap?'Lệch':'Khớp');
    }
    for(const group of paymentGroups.values())if(group.length>1){
      const x=group[0];
      add('Chi lặp',x.vendor+' · HĐ '+x.invoice+' · '+group.length+' lần cùng tiền, '+group.filter(y=>y.verified).length+' khớp sao kê. Kiểm tra trả từng đợt.',x.bankOut,group.map(y=>y.j.code).sort().join(' / '),'Nghi vấn');
    }
    for(const x of crossCheckSubledgers().checks){
      const covered=x.key==='INV_15x'?state.inventoryItems.length:x.key==='FA_214'?state.fixedAssets.length:
        state.arApItems.some(i=>!i.voided&&i.kind===x.key.slice(0,2));
      if(x.noDetail){add('Sổ chi tiết',x.label+' · sổ cái '+fmt(x.gl),null,'','Thiếu chi tiết');continue;}
      add('Sổ chi tiết',x.label+' · '+fmt(x.sub)+' − '+fmt(x.gl),x.diff,'',!covered?'Thiếu chi tiết':x.diff?'Lệch':'Khớp tổng');
    }
    for(const x of computeInventorySummary())if(x.invalidOpening||x.invalidTxns||x.negative||x.negativeValue)
      add('Kho',x.name+' · tồn '+x.qty,x.value,x.code,x.invalidOpening||x.invalidTxns?'Dữ liệu lỗi':'Tồn âm');
    const tc=computeTaxCompliance();
    const vatLines=computeAccountBalances().filter(a=>/^(133|3331)/.test(a.code));
    const input=vatLines.filter(a=>a.code.startsWith('133')).reduce((n,a)=>n+a.perD,0);
    const output=vatLines.filter(a=>a.code.startsWith('3331')).reduce((n,a)=>n+a.perC,0);
    for(const [account,gl,vat] of [['Nợ 133',input,tc.tax.vatIn],['Có 3331',output,tc.tax.vatOut]]){
      if(gl||vat)add('VAT · '+account,fmt(gl)+' phát sinh − '+fmt(vat)+' theo bảng kê',gl-vat,
        'Đối chiếu hóa đơn trả lại, điều chỉnh và điều kiện khấu trừ.','So sánh sơ bộ');
    }
    for(const v of tc.cashRiskVouchers)add('VAT đầu vào',v.payLabel,v.vatAmt,v.code,'Cần chứng từ');
    add('Thuế GTGT','VAT đầu vào cần kiểm tra thanh toán',tc.vatAtRisk,'Chưa kết luận bị loại',tc.cashRiskVouchers.length?'Kiểm tra':'Tham khảo');
    add('Thuế TNDN','Ước tính trước điều chỉnh chi phí',tc.cit.estimatedCit,'Đối chiếu hồ sơ điều chỉnh và điều kiện ưu đãi','Tạm tính');
    return rows;
  }

  function renderReportTrace(fs) {
    return `<details id="apTrace" class="ap-acc-drawer">
      <summary>Truy nguyên số liệu và đối chiếu</summary>
      <div style="display:grid;gap:10px;min-width:0">
        <select id="apTraceMetric" style="width:100%;min-height:44px" aria-label="Chọn chỉ tiêu">
          ${Object.entries(traceMetrics(fs)).map(([key,[title]])=>`<option value="${key}">${esc(title)}</option>`).join('')}
          <option value="checks">Đối chiếu chứng từ và sổ chi tiết</option>
        </select>
        <input type="search" id="apTraceQuery" aria-label="Tìm trong kết quả" placeholder="Mã bút toán, tài khoản, đối tác…" style="width:100%;min-height:44px">
        <div id="apTraceStatus" role="status"></div>
        <button id="apTraceExport" type="button" class="btn-secondary">Xuất kết quả lọc CSV</button>
        <div id="apTraceRows" style="overflow-wrap:anywhere"></div>
        <div class="ap-acc-actions-2col">
          <button type="button" id="apTracePrev" class="btn-secondary">Trang trước</button>
          <button type="button" id="apTraceNext" class="btn-secondary">Trang sau</button>
        </div>
      </div>
    </details>`;
  }

  function bindReportTrace(root){
    const panel=root.querySelector('#apTrace');
    if(!panel)return;
    const get=id=>panel.querySelector('#apTrace'+id);
    const metric=get('Metric'),query=get('Query'),output=get('Rows'),status=get('Status');
    const prev=get('Prev'),next=get('Next'),download=get('Export');
    const snapshot=ledgerSnapshot, size=15;
    let trace, rows=[],selected=[],page=0,checks=false,ready=false;
    function current(){
      if(snapshot===ledgerSnapshot&&ledgerIsCurrent()&&!state.recoveryNotice)return true;
      status.textContent='Sổ đã thay đổi. Tải lại trước khi truy nguyên.';
      output.textContent='';download.disabled=prev.disabled=next.disabled=true;
      return false;
    }
    function draw(){
      if(!current())return;
      const pages=Math.max(1,Math.ceil(selected.length/size));
      page=Math.max(0,Math.min(page,pages-1));
      prev.disabled=page===0;next.disabled=page+1>=pages;download.disabled=!selected.length;
      const text=checks?'Các mục cần đối chiếu có thể trùng giao dịch. Không cộng thành thiệt hại.':
        trace.label+' · '+trace.formula+' · tính lại '+fmt(trace.total)+' · báo cáo '+fmt(trace.expected)+' · lệch '+fmt(trace.diff)+
        (query.value?' · phần lọc '+fmt(selected.reduce((n,x)=>n+x.delta,0)):'');
      status.textContent=text+' · '+selected.length+' dòng · trang '+(page+1)+'/'+pages;
      output.innerHTML=selected.slice(page*size,page*size+size).map(x=>{
        const label=checks?x.area+' · '+x.status+' · '+(typeof x.value==='number'?fmt(x.value):x.value):
          (x.code||x.source)+' · TK '+x.account+' · '+fmt(x.delta);
        const lines=checks?[x.subject,x.ref]:[x.date+' · '+x.source,x.desc,'Nợ '+fmt(x.debit)+' · Có '+fmt(x.credit),[x.link,x.document,x.docDate,x.party,x.voucherId].filter(Boolean).join(' · ')];
        return '<details><summary style="cursor:pointer;padding:12px 0">'+esc(label)+'</summary>'+lines.filter(Boolean).map(esc).join('<br>')+'</details>';
      }).join('')||'Không có dòng phù hợp.';
    }
    function filter(){
      if(!ready)return;
      const needle=AuditInput.normVi(query.value);
      selected=needle?rows.filter(x=>AuditInput.normVi(Object.values(x).join(' ')).includes(needle)):rows;
      page=0;draw();
    }
    function load(){
      if(!current())return;
      checks=metric.value==='checks';
      trace=reportTrace(checks?'assets':metric.value);
      ready=trace.ok;
      if(!ready){status.textContent=trace.error;output.textContent='';download.disabled=prev.disabled=next.disabled=true;return;}
      rows=checks?reportControls():trace.rows;
      query.value='';filter();
    }
    panel.ontoggle=()=>{if(panel.open)load();};
    metric.onchange=load;query.oninput=filter;
    prev.onclick=()=>{page--;draw();};next.onclick=()=>{page++;draw();};
    download.onclick=()=>{
      if(!current()||!ready||!selected.length||download.disabled)return;
      const cell=v=>{
        let s=String(v??'');
        if(typeof v!=='number'&&/^\s*[=+@-]/.test(s))s="'"+s;
        return '"'+s.replace(/"/g,'""')+'"';
      };
      const header=checks?['Nhom','DoiTuong','GiaTri','ThamChieu','TrangThai']:
        ['TK','No','Co','Nguon','DongGop','Ngay','MaBT','DienGiai','SoCT','DoiTac','LienKet','MaPhieu','NgayChungTu'];
      const data=selected.map(x=>[trace.period,metric.value,...(checks?[x.area,x.subject,x.value,x.ref,x.status]:
        [x.account,x.debit,x.credit,x.source,x.delta,x.date,x.code,x.desc,x.document,x.party,x.link,x.voucherId,x.docDate])]);
      const csv=[['Ky','ChiTieu',...header],...data].map(r=>r.map(cell).join(',')).join('\r\n');
      const url=URL.createObjectURL(new Blob(['\uFEFF',csv],{type:'text/csv;charset=utf-8'}));
      const a=document.createElement('a');a.href=url;a.download='AuditPro_'+metric.value+'_'+trace.period+'.csv';
      download.disabled=true;
      document.body.appendChild(a);a.click();a.remove();
      setTimeout(()=>{URL.revokeObjectURL(url);if(panel.isConnected&&current())download.disabled=!selected.length;},1200);
    };
  }
