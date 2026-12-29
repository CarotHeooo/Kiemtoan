  // ==================== AUTO BACKUP + CLOSING CHECKLIST (1 người dùng) ====================
  function listAutoBackups(wsId) {
    try {
      const ls = getStorage();
      const raw = ls && ls.getItem(autoBackupKeyForWorkspace(wsId));
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr.filter((x) => x && x.data && x.checksum) : [];
    } catch (e) { return []; }
  }

  function createAutoBackup(reason) {
    if (!state) loadState();
    if(bookPending||!ledgerIsCurrent()||state.recoveryNotice)return {ok:false,error:'Sổ đã thay đổi hoặc lỗi. Tải lại trước khi sao lưu.'};
    try {
      const wsId = getActiveWorkspaceId();
      const dataJson = bookHead(state,bookBase);
      if (dataJson.length > 3500000) return { ok: false, error: 'Dữ liệu quá lớn cho sao lưu tự động trong máy, hãy xuất Backup JSON hoặc đẩy R2.' };
      const snap = {
        at: new Date().toISOString(),
        workspaceId: wsId,
        reason: String(reason || 'Tự động'),
        checksum: checksumString(dataJson),
        data: JSON.parse(dataJson)
      };
      const key=autoBackupKeyForWorkspace(wsId);
      const ls = getStorage();
      if (!ls) return { ok: false, error: 'Trình duyệt không hỗ trợ lưu trữ cục bộ.' };
      const previous=ls.getItem(key);
      const old=previous===null?[]:JSON.parse(previous);
      if(!Array.isArray(old)||old.some(b=>!b?.data||!b.checksum||b.workspaceId&&b.workspaceId!==wsId||checksumString(JSON.stringify(b.data))!==b.checksum))
        return {ok:false,error:'Kho bản sao có dữ liệu lỗi. Giữ nguyên để phục hồi, hãy xuất JSON trước.'};
      const list=[snap,...old].slice(0,3);
      ls.setItem(key,JSON.stringify(list));
      const oldAt=state.lastAutoBackupAt;
      state.lastAutoBackupAt = snap.at;
      if(!saveState()){
        state.lastAutoBackupAt=oldAt;
        return {ok:false,error:'Đã ghi bản sao nhưng chưa lưu được sổ. Kiểm tra dung lượng trước khi tiếp tục.'};
      }
      retireExpiredBooks(wsId,old.slice(2));
      return { ok: true, at: snap.at, count: list.length, workspaceId: wsId };
    } catch (e) {
      return { ok: false, error: 'Không tạo được sao lưu tự động: ' + (e && e.message ? e.message : String(e)) };
    }
  }

  const evidenceMonth=value=>{
    const raw=String(value).trim();
    if(/^\d{4}-(0[1-9]|1[0-2])$/.test(raw))return raw;
    const vn=raw.match(/^(\d{1,2})([/-])(\d{1,2})\2(\d{4})$/);
    const date=vn?[vn[4],vn[3].padStart(2,'0'),vn[1].padStart(2,'0')].join('-'):raw.split('T')[0];
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||
       new Date(date).toISOString().slice(0,10)!==date)return null;
    return date.slice(0,7);
  };

// A valid sync revision cannot change entries that remain in a locked month.
// Sort JSON object keys so re-serializing a book does not look like an edit.
function protectedRows(book,months) {
  const result=[];
  if(!months.size)return result;
  // Opening balances feed every locked month. New zero-balance accounts remain allowed.
  function opening(group,id,...values){
    const amounts=values.map(v=>v==null||v===''?0:Number(v));
    if(!amounts.every(Number.isFinite))throw Error('Invalid opening balance');
    if(amounts.some(x=>x!==0))result.push(JSON.stringify([group,id,...amounts]));
  }
  opening('VAT','',book.openingVatCredit);
  // Annual CIT inputs affect each month in the same financial year.
  for(const year of new Set([...months].map(m=>m.slice(0,4)))){
    const tax=book.taxPolicy||{};
    const p=tax.byYear?.[year]??tax;
    if([p.prevRevenueYear,p.prevYearRevenue,p.citRateOverride,p.citRatePct].every(v=>v==null))continue;
    result.push(JSON.stringify(['CIT',year,p.prevRevenueYear,p.prevYearRevenue,p.citRateOverride,p.citRatePct]));
  }
  for(const a of book.accounts??[])opening('account',a.code,a.openD,a.openC);
  for(const i of book.inventoryItems??[])opening('inventory',i.id??i.code,i.openQty,i.openVal);
  for(const group of ['journalEntries','vouchers','inventoryTxns','bankStatements','payrollRows']){
    const rows=book[group]??[];
    if(!Array.isArray(rows))throw Error('Invalid book');
    for(const row of rows) {
      const dates=[row.date,row.docDate,row.postingDate,row.postDate,row.period,row.periodLabel,row.month]
        .filter(Boolean).map(evidenceMonth);
      if(!dates.some(m=>months.has(m)))continue;
      result.push(group+':'+JSON.stringify(row,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)
        ?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x));
    }
  }
  return result.sort();
}

  function validateRestoreLocks(incoming,local=state) {
    const locked=local.lockedPeriods||[];
    if(!Array.isArray(locked))return {ok:false,error:'Danh sách kỳ khóa trên máy bị lỗi.'};
    if(!locked.length)return {ok:true};
    const error='Bản sao sẽ thay đổi dữ liệu hoặc biên bản kỳ đã khóa. Hãy đối chiếu và mở khóa có lý do trước khi khôi phục.';
    const months=new Set();
    for(const lock of locked){
      const period=typeof lock==='string'?lock:lock.period;
      const matches=(incoming.lockedPeriods||[]).filter(l=>(typeof l==='string'?l:l.period)===period);
      if(matches.length!==1||JSON.stringify(lock)!==JSON.stringify(matches[0]))return {ok:false,error};
      months.add(period);
    }
    let a,b;
    try { a=protectedRows(local,months);b=protectedRows(incoming,months); }
    catch { return {ok:false,error}; }
    if(a.length!==b.length || a.some((line,i)=>line!==b[i]))return {ok:false,error};
    return {ok:true};
  }

  function restoreAutoBackup(index) {
    const wsId = getActiveWorkspaceId();
    const list = listAutoBackups(wsId);
    if(index===undefined)index=0;
    if(!/^(0|[1-9]\d*)$/.test(String(index)))return {ok:false,error:'Vị trí bản sao không hợp lệ.'};
    const snap = list[Number(index)];
    if (!snap) return { ok: false, error: 'Chưa có bản sao lưu tự động nào cho hồ sơ này.' };
    if (snap.workspaceId && snap.workspaceId !== wsId) {
      return { ok: false, error: `Bản sao lưu thuộc hồ sơ "${snap.workspaceId}", không khớp hồ sơ đang mở "${wsId}".` };
    }
    const dataJson = JSON.stringify(snap.data);
    if (checksumString(dataJson) !== snap.checksum) return { ok: false, error: 'Bản sao lưu tự động đã hỏng (checksum không khớp), không khôi phục.' };
    if(snap.data.bookV2){
      const current=state,head=ledgerSnapshot,owner=bookOwner();
      return readStoredBook(dataJson,wsId).then(({data})=>{
        if(current!==state||head!==ledgerSnapshot||bookOwner()!==owner||!ledgerIsCurrent())throw Error('Sổ đã thay đổi.');
        return importJsonBackup({workspaceId:wsId,data,checksum:checksumString(JSON.stringify(data))},{requireWorkspaceId:true,largeRestore:true});
      }).then(r=>({...r,at:snap.at})).catch(e=>({ok:false,error:e.message}));
    }
    const validation=importJsonBackup(snap,{validateOnly:true,requireWorkspaceId:true});
    if(!validation.ok)return validation;
    if(bookBase)return Promise.resolve(importJsonBackup(snap,{requireWorkspaceId:true,largeRestore:true})).then(r=>({...r,at:snap.at}));
    const check=validateRestoreLocks(snap.data);
    if(!check.ok)return check;
    const before = createAutoBackup('Trước khi khôi phục sao lưu tự động');
    if (!before.ok) return before;
    const prevState = state;
    state = migrateState(Object.assign(defaultState(), JSON.parse(dataJson)));
    addAccLog('Khôi phục sao lưu tự động', `Bản ${snap.at} • ${snap.reason || ''}`);
    if (!saveState()) {
      state = prevState;
      return { ok: false, error: 'Không lưu được dữ liệu sau khôi phục (bộ nhớ đầy) — đã hoàn tác về trạng thái trước.' };
    }
    return { ok: true, at: snap.at, workspaceId: wsId };
  }

  function reviewFingerprint(){
    // Exclude logs, volatile UI and backup timestamps. Any change in evidence requires review.
    const keys=['periodStart','periodEnd','regime','accounts','journalEntries','vouchers','bankStatements',
      'inventoryItems','inventoryTxns','invMethod','arApItems','fixedAssets','employees','payrollPolicy',
      'taxPolicy','openingVatCredit','agingBuckets'];
    return checksumString(JSON.stringify(keys.map(k=>state[k])));
  }
  function computeClosingChecklist(period) {
    if (!state) loadState();
    const ym = String(period || state.periodLabel || '').slice(0, 7);
    const fs = computeFinancialStatements();
    const diags = runDiagnostics();
    const errCount = diags.filter((d) => d.sev === 'err').length;
    const warnCount = diags.filter((d) => d.sev === 'warn').length;
    const relevant=date=>!isValidIsoDate(date)||date.slice(0,7)===ym;
    const draftJe = (state.journalEntries || []).filter((j) => j && !j.voided && relevant(j.date) && !isPostedJE(j)).length;
    const vouchers = (state.vouchers || []).filter((v) => v && !v.voided && relevant(v.docDate));
    const jeRefs = new Set();
    for(const j of state.journalEntries||[])if(isPostedJE(j)&&!j.reversesId&&!j.reversedById){
      if(j.voucherId)jeRefs.add('id:'+j.voucherId);
      if(j.sourceRef)jeRefs.add('ref:'+j.sourceRef);
    }
    const unlinkedVc=vouchers.filter(v=>!(v.id&&jeRefs.has('id:'+v.id))&&!(v.sourceRef&&jeRefs.has('ref:'+v.sourceRef))).length;
    const missingDesc = vouchers.filter((v) => !String(v.desc || '').trim()).length;
    const inv = computeInventorySummary();
    const negInv = inv.filter((i) => i.negative).length;
    const badInv = inv.filter((i) => i.invalidOpening || i.invalidTxns > 0).length;
    const ar = computeAging('AR',state.periodEnd); const ap = computeAging('AP',state.periodEnd);
    const tax = computeTaxSummary();
    const badFa = (state.fixedAssets || []).filter((a) => {
      const cost = Number(a && a.cost) || 0;
      const accum = Number(a && (a.accumulated !== undefined ? a.accumulated : a.accumDep)) || 0;
      const life = Number(a && a.lifeMonths);
      return cost < 0 || accum < 0 || accum > cost || !Number.isFinite(life) || life <= 0;
    }).length;
    const bankLines = Array.isArray(state.bankStatements) ? state.bankStatements : [];
    const periodBank=bankLines.filter(x=>!x||!isValidIsoDate(x.date)||x.date.slice(0,7)===ym);
    const unreconciledBank=periodBank.length-reconcileBank(bankLines,{preview:true}).exact.filter(x=>x.bank.date.slice(0,7)===ym).length;
    const savedReview=state.selfReview?.[ym];
    const review=savedReview?.fingerprint && savedReview.fingerprint===reviewFingerprint()?savedReview:null;
    const item = (id, label, status, detail, module) => ({ id, label, status, detail, module });
    const items = [
      item('tb', 'Bảng cân đối phát sinh cân', fs.balancedTB ? 'pass' : 'fail', fs.balancedTB ? 'Tổng Nợ bằng tổng Có.' : ('Đầu kỳ/phát sinh/cuối kỳ đang lệch' + ((fs.unbalancedEntries || []).length ? `; ${fs.unbalancedEntries.length} bút toán lệch Nợ/Có: ${fs.unbalancedEntries.map((x) => x.code).join(', ')}` : '') + '.'), 'reports'),
      (() => { const rc = revenueCostCheck(); return item('revcost', 'Doanh thu 511 có giá vốn 632 đi kèm', (rc.revenue511 > 0 && rc.cogs632 <= 0) ? 'fail' : 'pass', (rc.revenue511 > 0 && rc.cogs632 <= 0) ? `TK 511 = ${fmt(rc.revenue511)} nhưng TK 632 = 0 — ghi giá vốn hoặc giải trình trước khi khóa.` : `TK 511 = ${fmt(rc.revenue511)}, TK 632 = ${fmt(rc.cogs632)}.`, 'journal'); })(),
      item('diag', 'Chẩn đoán ngoại lệ', errCount ? 'fail' : (warnCount ? 'warn' : 'pass'), errCount ? `${errCount} lỗi nặng, ${warnCount} cảnh báo.` : (warnCount ? `${warnCount} cảnh báo cần xem lại.` : 'Không có ngoại lệ.'), 'ai'),
      item('je', 'Bút toán đã ghi sổ', draftJe ? 'warn' : 'pass', draftJe ? `${draftJe} bút toán chưa ở trạng thái posted, chưa vào sổ.` : 'Không còn bút toán treo.', 'journal'),
      item('voucher', 'Chứng từ đủ diễn giải và liên kết', missingDesc ? 'fail' : (unlinkedVc ? 'warn' : 'pass'), missingDesc ? `${missingDesc} chứng từ thiếu diễn giải.` : (unlinkedVc ? `${unlinkedVc} chứng từ chưa thấy liên kết bút toán.` : 'Chứng từ đã đủ thông tin cơ bản.'), 'vouchers'),
      item('bank', 'Đối chiếu ngân hàng', unreconciledBank ? 'warn' : 'pass', unreconciledBank ? `${unreconciledBank} dòng sao kê chưa đánh dấu khớp.` : 'Không còn dòng sao kê treo.', 'cashbank'),
      item('arap', 'Công nợ phải thu/phải trả', (ar.buckets.invalid > 0 || ap.buckets.invalid > 0) ? 'fail' : ((ar.buckets.over > 0 || ap.buckets.over > 0) ? 'warn' : 'pass'), `Quá hạn phải thu ${fmt(ar.buckets.over)}, phải trả ${fmt(ap.buckets.over)}; dòng không hợp lệ ${fmt(ar.buckets.invalid + ap.buckets.invalid)}.`, 'arap'),
      item('inv', 'Tồn kho không âm, không sai dữ liệu', (negInv || badInv) ? 'fail' : 'pass', negInv || badInv ? `${negInv} mã tồn âm, ${badInv} mã dữ liệu không hợp lệ.` : 'Tồn kho ổn.', 'inventory'),
      (() => {
        const bm = computeAccountBalances();
        const bmList = Array.isArray(bm) ? bm : Object.keys(bm || {}).map((k) => ({ code: k, ...(bm[k] || {}) }));
        let cashBal = 0;
        bmList.forEach((r) => { if (String(r && r.code || '').startsWith('111')) cashBal += (Number(r.closeD || 0) - Number(r.closeC || 0)); });
        return item('cash', 'Quỹ tiền mặt (TK 111) không âm', cashBal < -0.5 ? 'fail' : 'pass', cashBal < -0.5 ? `Quỹ tiền mặt đang ÂM ${fmt(cashBal)} — kiểm tra phiếu thu/chi hoặc số dư đầu kỳ TK 111.` : `Quỹ tiền mặt hiện tại ${fmt(cashBal)}.`, 'cashbank');
      })(),
      item('fa', 'Tài sản cố định và khấu hao', badFa ? 'fail' : 'pass', badFa ? `${badFa} tài sản có nguyên giá/khấu hao/thời gian sử dụng bất thường.` : 'Không thấy khấu hao vượt nguyên giá.', 'assets'),
      item('tax', 'Thuế GTGT/TNDN/TNCN', tax.invalidCount ? 'fail' : (tax.duplicateCount ? 'warn' : 'pass'), tax.invalidCount ? `${tax.invalidCount} chứng từ thuế không hợp lệ đã bị loại khỏi tổng.` : (tax.duplicateCount ? `${tax.duplicateCount} HĐ nghi trùng đã tạm loại ${fmt(tax.duplicateVatIn + tax.duplicateVatOut)} VAT — xác minh trước khi kê khai. GTGT phải nộp ${fmt(tax.vatPayable)}.` : `GTGT tạm tính phải nộp ${fmt(tax.vatPayable)}.`), 'tax'),
      item('backup', 'Sao lưu tự động gần nhất', state.lastAutoBackupAt ? 'pass' : 'warn', state.lastAutoBackupAt ? `Lần cuối: ${state.lastAutoBackupAt}.` : 'Chưa có sao lưu tự động, bấm Sao lưu ngay trước khi khóa kỳ.', 'overview'),
      item('selfreview', 'Tự soát kỳ', review && review.status === 'Đã tự soát' ? 'pass' : 'warn', review && review.status === 'Đã tự soát' ? `Đã tự soát lúc ${review.at}.` : 'Chưa đánh dấu đã tự soát kỳ này.', 'overview')
    ];
    const gaps=ledgerGaps(fs,tax);
    if(gaps.length)items.push(item('detail','Đối chiếu sổ chi tiết và thuế','fail',gaps.join(' · '),'reports'));
    return {
      period: ym,
      items,
      failCount: items.filter((x) => x.status === 'fail').length,
      warnCount: items.filter((x) => x.status === 'warn').length,
      passCount: items.filter((x) => x.status === 'pass').length,
      readyToLock: !items.some((x) => x.status === 'fail'),
      selfReview: review
    };
  }

  function markSelfReviewed(note) {
    if (!state) loadState();
    const check = computeClosingChecklist(state.periodLabel);
    if (check.failCount) return { ok: false, error: `Còn ${check.failCount} mục lỗi nặng trong checklist, chưa thể đánh dấu Đã tự soát.`, checklist: check };
    if (!state.selfReview || typeof state.selfReview !== 'object') state.selfReview = {};
    const prior={...state.selfReview}, logs=state.logs.slice();
    state.selfReview[state.periodLabel] = {
      fingerprint:reviewFingerprint(),
      status: 'Đã tự soát',
      at: new Date().toISOString(),
      note: String(note || ''),
      passCount: check.passCount,
      warnCount: check.warnCount
    };
    addAccLog('Tự soát kỳ kế toán', `Kỳ ${state.periodLabel} • Đạt ${check.passCount} • Cảnh báo ${check.warnCount}`);
    if (!saveState()) {
      state.selfReview=prior;state.logs=logs;
      return { ok: false, error: 'Không lưu được trạng thái tự soát (bộ nhớ đầy).' };
    }
    return { ok: true, review: state.selfReview[state.periodLabel], checklist: check };
  }

