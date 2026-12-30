  /* ==================== v9.65: NHẬP HÀNG LOẠT CSV 5.000+ HĐ & XUẤT BÁO CÁO SAI LỆCH ==================== */
  let aiExFilter = 'ALL', glPage=0, glPageScope='';

  function _normalizeImportDate(raw) { return AuditInput.date(raw); }

  function parseBulkInvoicesCsv(text) {
    const raw = String(text || '').replace(/^\uFEFF/, '');
    const lines=_csvTable(raw,true);
    if(!lines?.length)return {vouchers:[],skipped:raw.trim()?1:0};
    const headers=lines[0];
    const findIdx = keys => headers.findIndex(h=>keys.some(k=>_normHeader(h)===_normHeader(k)));
    const idxCode = findIdx(['code', 'số hđ', 'so hd', 'số hóa đơn', 'so hoa don', 'mã ct', 'ma ct', 'invoice']);
    const idxDate = findIdx(['docdate', 'date', 'ngày', 'ngay']);
    const idxType = findIdx(['type', 'loại', 'loai']);
    const idxPartner = findIdx(['partner', 'đối tác', 'doi tac', 'ncc', 'khách hàng', 'khach hang', 'vendor', 'customer']);
    const idxAmt = findIdx(['amount', 'số tiền', 'so tien', 'tổng tiền', 'tong tien', 'thành tiền', 'thanh tien', 'total']);
    const idxVat = findIdx(['vatrate', 'vat', 'thuế suất', 'thue suat', 'gtgt']);
    const idxPay = findIdx(['paymentmethod', 'paymethod', 'thanh toán', 'thanh toan', 'pttt', 'payment']);
    const idxDesc = findIdx(['desc', 'diễn giải', 'dien giai', 'nội dung', 'noi dung', 'note']);

    const startRow = (idxCode >= 0 || idxDate >= 0 || idxAmt >= 0) ? 1 : 0;
    if(startRow){
      const names=headers.map(_normHeader).filter(Boolean);
      if(new Set(names).size!==names.length)return {vouchers:[],skipped:lines.length-1,warning:'Trùng tên cột. Kiểm tra lại tiêu đề CSV.'};
    }
    const vouchers = [];
    let skipped = 0, fractional = 0;
    const stamp = Date.now();
    const types = new Map([
        ['Hóa đơn đầu vào',['hoa don dau vao','dau vao','vao','in','input','mua','mua hang','purchase']],
        ['Hóa đơn đầu ra',['hoa don dau ra','dau ra','ra','out','output','ban','ban hang','sale']],
        ['Phiếu chi',['phieu chi','chi']],['Phiếu thu',['phieu thu','thu']]
      ]);
    for (let i = startRow; i < lines.length; i++) {
      const cols=lines[i];
      if(cols.length!==headers.length){skipped++;continue;}
      const get = (idx, fallback) => (idx >= 0 ? cols[idx] : startRow ? '' : cols[fallback]) || '';
      const code = String(get(idxCode, 0)).trim();
      const docDate = _normalizeImportDate(get(idxDate, 1));
      const rawType = String(get(idxType, 2)).trim().toLowerCase();
      const partner = String(get(idxPartner, 3)).trim();
      const amount = parseMoneyVN(get(idxAmt, 4));
      if (Number.isFinite(amount) && !Number.isInteger(amount)) { fractional++; skipped++; continue; }
      if (!code && !amount) { skipped++; continue; }
      const type = [...types].find(([,names])=>names.some(n=>_normHeader(n)===_normHeader(rawType)))?.[0];
      const vatRaw = String(get(idxVat,5)).trim().replace(/%$/, '').trim().replace(',', '.');
      const vatUpper = vatRaw.toUpperCase();
      const isExemptVat = vatUpper === 'KCT' || vatUpper === 'KKKNT';
      if (!isValidIsoDate(docDate)|| !type || !code || !Number.isSafeInteger(amount) || !isSafeMoneyAmount(amount) ||
          (type.startsWith('Hóa đơn') && (!partner || !vatRaw)) ||
          (vatRaw && !isExemptVat && (!/^\d+(\.\d{1,2})?$/.test(vatRaw) || Number(vatRaw)>100))) { skipped++; continue; }
      const vatRate = isExemptVat ? 0 : (vatRaw ? Number(vatRaw) : null);
      const vatCode = isExemptVat ? vatUpper : undefined;
      const paymentMethod = String(get(idxPay, 6)).trim(); // trống = chưa rõ, không tự coi là chuyển khoản
      const desc = String(get(idxDesc, 7)).trim() || `${type} ${code}`.trim();
      vouchers.push({
        id: `imp_${stamp}_${i}`,
        code: code || `HD-IMP-${i}`,
        docNo: code || `HD-IMP-${i}`,
        docDate,
        type,
        party: partner,
        partner,
        amount,
        vatRate,
        ...(vatCode ? { vatCode } : {}),
        paymentMethod,
        desc,
        voided: false
      });
    }
    return { vouchers, skipped, ...(fractional ? { warning: fractional+' dòng có phần lẻ đồng. Cột amount cần số nguyên VND, hệ thống không tự làm tròn.' } : {}) };
  }

  function isJournalHeader(headers){
    const has=keys=>keys.some(k=>headers.includes(k));
    return has(['mabt','sobt','tkno','tkco','taikhoanno','taikhoanco','debitaccount','creditaccount'])||
      (has(['tk','taikhoan','account'])&&has(['no','debit','psno'])&&has(['co','credit','psco']));
  }

  function inspectCsv(text){
    const {headers,rows}=_csvTable(text);
    if(!headers.length)return 'CSV trống hoặc tiêu đề, dấu ngoặc kép không hợp lệ.';
    if(!rows.length)return 'CSV chỉ có tiêu đề, chưa có giao dịch.';
    if(isJournalHeader(headers)){
      const parsed=parseBulkJournalCsv(text);
      if(parsed.skipped||!parsed.entries.length)return 'Tệp GL · '+parsed.skipped+' dòng lỗi. Kiểm tra MaBT, Ngay, DienGiai, TK, No, Co và dữ liệu bổ sung.';
      const invalid=parsed.entries.filter(j=>{
        const total=k=>j.lines.reduce((s,l)=>s+toMinor(l[k]),0);
        return !total('debit')||total('debit')!==total('credit')||j.lines.some(l=>l.debit<0||l.credit<0||l.debit&&l.credit);
      });
      if(invalid.length)return 'GL · '+invalid.length+' bút toán sai Nợ/Có. Kiểm tra '+invalid[0].code+'.';
      const series=journalSequenceGaps(parsed.entries);
      const sequenceNote=series.length?'Mã không thấy trong tệp: '+series.slice(0,3).map(g=>g.missing).join(', ')+(series.length>3?'…':'')+'. Kiểm tra quy tắc đánh số. ':'';
      const gaps=[];
      const hits=screenJournal(parsed.entries,undefined,undefined,gaps);
      const note=gaps.length ? gaps.length+' nhóm thiếu bên nhận, chưa tính vào cảnh báo. ' : '';
      return 'GL · '+parsed.entries.length+' bút toán · '+hits.length+' cảnh báo sơ bộ trong tệp. '+note+sequenceNote+hits.slice(0,3).map(e=>e.journal+' · '+e.title).join(' / ')+' Xem chi tiết tại Kế toán → Nhập GL.';
    }
    const parsed=parseBulkInvoicesCsv(text);
    if(parsed.warning)return parsed.warning;
    if(parsed.vouchers.length)return 'CSV chứng từ · '+parsed.vouchers.length+' dòng nhận dạng được · '+parsed.skipped+' dòng bỏ qua. Kiểm tra tại Kế toán → Nhập CSV hóa đơn.';
    const missing=[['code','sohd','sohoadon','mact','invoice'],['docdate','date','ngay'],['type','loai'],['amount','sotien','tongtien','thanhtien','total']].filter(keys=>!keys.some(k=>headers.includes(k))).map(keys=>keys[0]);
    if(missing.length)return 'CSV thiếu cột hoặc sai tên: '+missing.join(', ')+'. Mẫu hóa đơn: code, docDate, type, partner, amount, vatRate.';
    return rows.length+' dòng · Chưa nhận diện mẫu. Cột đầu tệp: '+headers.slice(0,6).join(', ')+'. Mẫu hóa đơn: code, docDate, type, partner, amount, vatRate. Kiểm tra ngày, loại và số tiền.';
  }

  function importBulkInvoicesCsv(text) {
    if (!state) loadState();
    const head=_csvTable(String(text).split(/[\r\n]/,1)[0]).headers;
    if(isJournalHeader(head)){
      notify('Đây là sổ GL. Chọn Nhập CSV bút toán (GL), không dùng Nhập hóa đơn.', 'warn');
      return {added:0, skipped:0, pipeline:null};
    }
    const parsed = parseBulkInvoicesCsv(text);
    if (!parsed.vouchers.length) {
      notify(inspectCsv(text), 'warn');
      return { added: 0, skipped: parsed.skipped, pipeline: null };
    }
    if (!Array.isArray(state.vouchers)) state.vouchers = [];
    const rejected = [];
    const accepted = [];
    const today = AuditInput.localDateISO();
    const key = v => /^Hóa đơn /.test(v.type) ? voucherIdentity(v) : JSON.stringify([voucherIdentity(v),v.docDate]);
    const seen = new Set(state.vouchers.filter(v=>!v.voided).map(key));
    parsed.vouchers.forEach((v) => {
      let why = '';
      if (!isValidIsoDate(v.docDate)) why = 'ngày không hợp lệ';
      else if (!(Number(v.amount) > 0)) why = 'số tiền không hợp lệ';
      else if (v.docDate > today) why = 'ngày chứng từ trong tương lai';
      else if (isPeriodLocked(v.docDate)) why = 'kỳ đã khóa';
      else if (seen.has(key(v))) why = 'trùng định danh chứng từ · CẦN XÁC NHẬN';
      if (!why) seen.add(key(v));
      if (why) rejected.push(`${v.code}: ${why}`); else accepted.push(v);
    });
    if (!accepted.length) {
      notify(`Không nhập được dòng nào. ${rejected.slice(0, 5).join('; ')}`, 'warn');
      return { added: 0, skipped: parsed.skipped + rejected.length, rejected, pipeline: null };
    }
    const previous = state.vouchers;
    state.vouchers = previous.concat(accepted);
    if (!saveState()) {
      state.vouchers = previous;
      return {added:0, skipped:parsed.skipped+parsed.vouchers.length, pipeline:null, error:'Chưa lưu'};
    }
    aiExFilter='ALL';
    const pipeline = runProactiveAuditPipeline();
    if (typeof render === 'function') render();
    notify(`Đã nhập ${accepted.length} chứng từ. Bỏ qua ${parsed.skipped} dòng thiếu hoặc sai dữ liệu. ${parsed.warning||""}${rejected.length ? `, TỪ CHỐI ${rejected.length}: ${rejected.slice(0, 5).join('; ')}` : ''}.`, rejected.length || parsed.skipped ? 'warn' : 'success');
    return { added: accepted.length, skipped: parsed.skipped + rejected.length, rejected, pipeline };
  }

  function readAccountingCsv(input, apply, label) {
    const file = input?.files?.[0];
    if (!file) return;
    const owner = () => { const u=global.getCloudSession?.()?.user; return JSON.stringify([getActiveWorkspaceId(),state?.periodLabel,u?.id,u?.username,u?.role]); };
    const before=owner(), ledger=state;
    const reader = new FileReader();
    reader.onload = async () => {
      if (state!==ledger || before!==owner() || !ledgerIsCurrent() || state.recoveryNotice ||
          ['viewer','readonly','read_only'].includes(String(global.getCloudSession?.()?.user?.role||'').trim().toLowerCase()))
        return notify('Chưa nhập. Kiểm tra quyền, công ty, kỳ và phiên bản sổ.', 'error');
      const text=String(reader.result||'');
      if (!text.trim() || text.includes('�')) return notify('Tệp trống hoặc sai mã UTF-8.', 'warn');
      const id=getActiveWorkspaceId();
      const company=listWorkspaces().find(w=>w.id===id)?.name || id;
      let summary='';
      if (apply===importBulkJournalCsv) {
        let parsed;
        try{parsed=await parseJournalFile(text);}catch(e){return notify(e.message,'error');}
        if(state!==ledger||before!==owner()||!ledgerIsCurrent()||bookPending)return notify('Phiên hoặc sổ đã đổi. Chưa ghi.','warn');
        if (!parsed.entries.length || parsed.skipped) return notify('Không ghi GL. Kiểm tra MaBT, Ngay, DienGiai, TK, No, Co, dòng trùng và cột bổ sung theo từng mã BT ('+parsed.skipped+').', 'warn');
        const total=side=>parsed.entries.reduce((n,e)=>n+e.lines.reduce((sum,l)=>sum+toMinor(l[side]),0),0);
        const dr=total('debit'),cr=total('credit');
        if (dr!==cr || !Number.isSafeInteger(dr)) return notify('Không ghi GL. Tổng Nợ/Có lệch hoặc vượt ngưỡng an toàn.', 'error');
        summary='\n'+parsed.entries.length+' bút toán · Nợ = Có = '+fromMinor(dr).toLocaleString('vi-VN')+' đ';
        if(global.confirm(label+' · '+file.name+' · '+company+' · '+state.periodLabel+summary+'?'))await apply(text,parsed,file.name);
        return;
      }
      if (global.confirm(label+' · '+file.name+' · '+company+' · '+state.periodLabel+summary+'?')) apply(text);
    };
    reader.onerror = () => notify('Không đọc được file đã chọn.', 'error');
    input.value='';
    reader.readAsText(file,'utf-8');
  }

  function importBulkInvoicesFile(input) { readAccountingCsv(input,importBulkInvoicesCsv,'Nhập chứng từ hợp lệ'); }

  // File review runs independently of storage quota and never posts entries.
  async function scanJournalFile(input){
    const file=input.files?.[0];
    if(!file||input.disabled)return;
    input.value='';
    input.disabled=true;
    try{
      const text=await file.text();
      if(!input.isConnected)return;
      if(!text.trim()||text.includes('�'))return notify('Tệp trống hoặc sai mã UTF-8.','warn');
      const {entries,skipped}=await parseJournalFile(text);
      if(!input.isConnected)return;
      if(skipped||!entries.length)return notify('Không quét. Kiểm tra cột GL, ngày, tiền và dòng trùng.','warn');
      const codes=new Set();
      let debit=0,credit=0;
      for(const j of entries){
        let d=0,c=0;
        for(const l of j.lines){
          d+=toMinor(l.debit); c+=toMinor(l.credit);
          if(l.debit<0||l.credit<0||!!l.debit===!!l.credit)return notify('Sai dòng Nợ/Có · '+j.code,'warn');
        }
        if(codes.has(j.code)||!d||d!==c||!Number.isSafeInteger(debit+d))return notify('Mã trùng, lệch Nợ/Có hoặc vượt giới hạn · '+j.code,'warn');
        codes.add(j.code);debit+=d;credit+=c;
      }
      const recipientGaps=[],exceptions=screenJournal(entries,undefined,undefined,recipientGaps);
      for(const e of exceptions){
        e.evidenceRefs=e.refs;e.misstatementLabel='Cần xác minh từ chứng từ gốc';
        e.basis=findingBasis(e);e.basis.source='Tệp GL · '+e.refs.join(', ');
      }
      const summary=entries.length+' bút toán · Nợ '+fmt(fromMinor(debit))+' · Có '+fmt(fromMinor(credit))+' · '+exceptions.length+' cảnh báo GL';
      if(global.confirm(file.name+'\n'+summary+'\nChỉ quét dữ liệu trong tệp, không đối chiếu với sổ. Xuất CSV?'))
        downloadFindings({entries,exceptions,recipientGaps,sequenceGaps:journalSequenceGaps(entries)},summary,file.name);
    }catch(err){
      console.warn('GL review',err.name);notify('Không thể đọc hoặc xuất kết quả quét GL. Sổ được giữ nguyên.','error');
    }finally{input.disabled=false;}
  }

  function exportExceptionsCsv() {
    if(!ledgerIsCurrent()||state.recoveryNotice)return notify('Tải lại đúng sổ trước khi xuất.','warn');
    return downloadFindings(runProactiveAuditPipeline());
  }

  function downloadFindings(p,summary,fileName) {
    const csvCell = (v) => {
      let t = String(v ?? '');
      if (/^[\s]*[=+\-@\t\r]/.test(t) && !/^-?\d+(\.\d+)?$/.test(t.trim())) t = "'" + t;
      return '"' + t.replace(/"/g, '""') + '"';
    };
    const header = ['MucDo', 'LoaiSaiSot', 'MaChungTu', 'Ngay', 'DoiTac', 'SoTien', 'SoCoRuiRo', 'LyDoViSaoCoLoi', 'HuongXuLy', 'TrangThai', 'MaLienQuan','NguonSo','MucXacMinh','CanCuThamKhao','CanBoSung','DinhKhoanGoc','TepNguon','MaQuyTac','DongCSV','SoChungTuGoc','HoSo','YNghiaSoTien','PhamVi'];
    const byCode=new Map();
    if(p.exceptions.some(e=>e.journal)||p.recipientGaps.length||p.sequenceGaps.length){
      for(const j of p.entries||state.journalEntries){
        if(j.code)byCode.set(j.code,byCode.has(j.code)?null:j);
      }
    }
    function journalText(code){
      if(!code||!byCode.has(code))return '';
      const j=byCode.get(code);
      if(!j)return 'Trùng mã bút toán, chưa xác định nguồn';
      return (j.lines||[]).map(l=>l.account+' Nợ '+(l.debit||0)+' Có '+(l.credit||0)).join(' | ');
    }
    const rows = [header];
    if(summary)rows.push(['INFO','GL_FILE','','','','',0,summary,'Chỉ quét dữ liệu trong tệp. Chưa đối chiếu với sổ.','Không ghi sổ','',fileName]);
    if (p.flaggedItems && p.flaggedItems.length) {
      p.flaggedItems.forEach((it) => {
        const action = it.sev === 'P0' ? 'Kiểm tra chứng từ gốc trước khi điều chỉnh' : (it.sev === 'P1' ? 'Bổ sung hồ sơ/ủy nhiệm chi/hạch toán đầy đủ' : 'Chọn mẫu xác minh thực tế giao dịch');
        rows.push([it.sev, 'CẦN XÁC NHẬN', it.code, it.docDate, it.partner, it.amount, it.flagCount, (it.reasons || []).join('; '), action,'Cần xác nhận','']);
      });
    }
    const meanings=new Map();
    p.exceptions.forEach((e) => {
      if(e.reviewValue!=null)meanings.set(rows.length,e.code==='VAT_RECON'?'Chênh lệch VAT tuyệt đối lớn nhất, chưa xác định thiệt hại':'Giá trị cần kiểm tra, chưa xác định thiệt hại');
      rows.push([e.sev, e.journal?e.code:e.misstatementLabel, e.journal||e.code,e.date||'',e.party||'', e.noDetail?'':e.reviewValue??e.exposure??e.amount??0,1,e.why,e.action,e.misstatementLabel,(e.refs||[]).slice(1).join(' / '),e.basis.source,e.basis.confidence,e.basis.law,e.missingProof||'',journalText(e.journal),fileName||'',e.code]);
    });
    for(const gap of p.sequenceGaps){
      rows.push(['INFO','SEQUENCE_GAP',gap.before,'','','',0,
        'Không thấy mã trong kỳ: '+gap.missing,'Kiểm tra dãy số, các kỳ khác và phạm vi nhập. Chưa kết luận thiếu giao dịch.',
        'Kiểm tra tính liên tục',gap.after]);
    }
    for(const gap of p.recipientGaps){
      rows.push(['INFO','MISSING_RECIPIENT',gap.refs[0],gap.date,'','',0,
        'Cùng ngày và diễn giải · tổng chi '+fmt(gap.total)+' · chưa xác định cùng bên nhận',
        'Bổ sung mã đối tác hoặc MST và kiểm tra chứng từ gốc.','Thiếu dữ liệu',gap.refs.slice(1).join(' / ')]);
    }
    const profile=summary?'Quét riêng tệp':listWorkspaces().find(w=>w.id===getActiveWorkspaceId())?.name||getActiveWorkspaceId();
    for(let i=1;i<rows.length;i++){
      const row=rows[i];
      const entry=byCode.get(row[2]);
      while(row.length<header.length)row.push('');
      row[16]=fileName||entry?.glFile||(entry?'Không có tên tệp':'');
      row[18]=entry?.glRows||'';
      row[19]=entry?.glInfo?.receipt||'';
      row[22]=summary?'Chỉ tệp GL':'Toàn sổ '+state.periodLabel;
      row[20]=profile;row[21]=meanings.get(i)||"";
    }
    const csv = '\uFEFF' + rows.map((r) => r.map(csvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = summary ? `Quet_GL_${todayISO()}.csv` : `BaoCao_SaiLech_AuditPro_${todayISO()}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
    notify(`Đã xuất báo cáo sai lệch (${rows.length - 1} dòng).`, 'success');
    return rows.length - 1;
  }

  function runFourLayerReview() {
    if (!state) loadState();
    const fs = computeFinancialStatements();
    const negInv = computeInventorySummary().filter((i) => i.negative);
    const ar = computeAging('AR');
    const tax = computeTaxSummary();
    const missingDesc = (state.vouchers || []).filter((v) => !v.voided && !String(v.desc || '').trim()).length;
    const lockedCount = Array.isArray(state.lockedPeriods) ? state.lockedPeriods.length : 0;

    const layer1Issues = [];
    if (!fs.balancedTB) layer1Issues.push({ prio: 'P0', msg: `CĐPS lệch Nợ/Có: ${fmt(fs.totals.totalPerD)} ≠ ${fmt(fs.totals.totalPerC)}.` });
    if (negInv.length) layer1Issues.push({ prio: 'P0', msg: `${negInv.length} mã vật tư tồn âm: ${negInv.map((x) => x.code).join(', ')}.` });
    if (ar.buckets.over > 0) layer1Issues.push({ prio: 'P1', msg: `Công nợ phải thu quá hạn > ${ar.limits[2]} ngày: ${fmt(ar.buckets.over)}.` });
    const layer1 = {
      name: 'Lớp 1 – AI nghiệp vụ',
      status: layer1Issues.some((x) => x.prio === 'P0') ? 'FAIL' : (layer1Issues.length ? 'WARN' : 'PASS'),
      summary: layer1Issues.length ? `${layer1Issues.length} vấn đề nghiệp vụ cần xử lý.` : `Định khoản và CĐPS cân đối theo ${state.regime}.`,
      issues: layer1Issues
    };

    const layer2Issues = [];
    if (missingDesc > 0) layer2Issues.push({ prio: 'P2', msg: `${missingDesc} chứng từ thiếu diễn giải gốc.` });
    if (tax.vatCredit > 0) layer2Issues.push({ prio: 'INFO', msg: `GTGT đầu vào > đầu ra (${fmt(tax.vatCredit)}), cần đối chiếu tờ khai.` });
    if (tax.invalidCount > 0) layer2Issues.push({ prio: 'P1', msg: `${tax.invalidCount} chứng từ thuế suất/số tiền không hợp lệ bị loại khỏi tổng thuế.` });
    if (tax.ignoredTypeCount > 0) layer2Issues.push({ prio: 'P2', msg: `${tax.ignoredTypeCount} chứng từ có thuế suất nhưng loại chứng từ không phải hóa đơn đầu vào/đầu ra — không tính vào tổng GTGT, kiểm tra phân loại.` });
    if (tax.outOfPeriodCount > 0) layer2Issues.push({ prio: 'INFO', msg: `${tax.outOfPeriodCount} hóa đơn ngoài kỳ kế toán hiện tại không tính vào tổng GTGT kỳ này.` });
    const unlinkedRev = (state.journalEntries || []).filter((j) => j.reversedById).length;
    const layer2 = {
      name: 'Lớp 2 – AI kiểm tra',
      status: layer2Issues.some((x) => x.prio === 'P0' || x.prio === 'P1') ? 'FAIL' : (layer2Issues.length ? 'WARN' : 'PASS'),
      summary: `Đã đối chiếu ${state.vouchers.length} chứng từ, ${state.journalEntries.length} bút toán (${unlinkedRev} đã đảo Storno), ${lockedCount} kỳ đã khóa.`,
      issues: layer2Issues
    };

    const challenges = [];
    challenges.push('Không kết luận gian lận chỉ dựa trên một dấu hiệu bất thường — cần kiểm tra chứng từ gốc, sổ cái và phỏng vấn.');
    if (!lockedCount) challenges.push('Chưa có kỳ kế toán nào được khóa: rủi ro sửa/ghi lùi kỳ trước.');
    if (state.taxPolicy && state.taxPolicy.effectiveDate) {
      challenges.push(`Thuế TNDN/GTGT đang dùng mốc hiệu lực ${state.taxPolicy.effectiveDate} (TNDN dự tính ${computeTaxCompliance().cit.citRatePct}%). Cần chuyên gia thuế xác nhận văn bản còn hiệu lực.`);
    }
    const layer3 = {
      name: 'Lớp 3 – AI phản biện',
      status: !lockedCount ? 'WARN' : 'PASS',
      summary: `${challenges.length} điểm phản biện/giả định cần người dùng rà soát.`,
      challenges
    };

    const p0Count = layer1Issues.filter((x) => x.prio === 'P0').length;
    const p1Count = layer1Issues.filter((x) => x.prio === 'P1').length;
    const confidence = p0Count ? 'LOW' : (p1Count || !lockedCount ? 'MEDIUM' : 'HIGH');
    const layer4 = {
      name: 'Lớp 4 – AI kiểm soát',
      status: p0Count ? 'BLOCKED' : 'REVIEW_REQUIRED',
      confidence,
      requiresHumanApproval: true,
      summary: p0Count
        ? `Chặn phê duyệt tự động do còn ${p0Count} lỗi nghiêm trọng P0.`
        : 'AI chỉ đề xuất — bắt buộc con người phê duyệt trước mọi bút toán hoặc điều chỉnh quan trọng.'
    };

    return { generatedAt: new Date().toISOString(), regime: state.regime, layers: [layer1, layer2, layer3, layer4], requiresHumanApproval: true };
  }


