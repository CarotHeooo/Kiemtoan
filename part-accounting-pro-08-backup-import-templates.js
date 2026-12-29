  // ==================== v9.42: NHẬP BACKUP JSON, MẪU MUA/BÁN TÁCH VAT & NGHIỆP VỤ KHÉP KÍN ====================
  function importJsonBackup(input, opts) {
    if (!state) loadState();
    const o = (opts && typeof opts === 'object') ? opts : {};
    let payload = input;
    if (typeof input === 'string') {
      try { payload = JSON.parse(input); }
      catch (_) { return { ok: false, error: 'File JSON bị hỏng hoặc không đúng định dạng.' }; }
    }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return { ok: false, error: 'Cấu trúc file backup không hợp lệ.' };
    }
    const rawData = (payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data)) ? payload.data : payload;
    if (!Array.isArray(rawData.accounts) || !Array.isArray(rawData.journalEntries)) {
      return { ok: false, error: 'Thiếu dữ liệu accounts hoặc journalEntries hợp lệ của Accounting Pro.' };
    }
    const optionalArrays = ['vouchers', 'inventoryItems', 'inventoryTxns', 'arApItems', 'fixedAssets', 'employees', 'lockedPeriods', 'logs', 'bankStatements', 'workingPapers','bankAccounts','payrollRows','costingRuns','mgmtEntries','auditLinks'];
    for (const k of optionalArrays) {
      if (rawData[k] !== undefined && !Array.isArray(rawData[k])) {
        return { ok: false, error: `Trường dữ liệu "${k}" trong file backup không đúng định dạng mảng.` };
      }
    }
    const workspace=o.validateOnly&&o.cloudWorkspace?o.cloudWorkspace:getActiveWorkspaceId();
    const local=o.validateOnly&&o.cloudWorkspace?o.localBook:state;
    if(local?.taxCode && String(local.taxCode).trim()!==String(rawData.taxCode??'').trim())
      return {ok:false,error:'Mã số thuế không khớp hồ sơ đang mở.'};
    const periods=new Set();
    for(const lock of rawData.lockedPeriods||[]){
      const period=typeof lock==='string'?lock:lock?.period;
      if(typeof period!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)||periods.has(period)
         ||lock.evidence?.workspace!=null&&lock.evidence.workspace!==workspace)
        return {ok:false,error:'Kỳ khóa trùng, sai định dạng hoặc sai hồ sơ.'};
      periods.add(period);
    }
    if (!payload.checksum) {
      if (!o.allowMissingChecksum) {
        return { ok: false, error: 'File backup thiếu mã kiểm tra checksum — đã chặn nhập để bảo vệ sổ sách. Dùng allowMissingChecksum nếu là file cũ đã kiểm tra.' };
      }
    } else {
      const actual = checksumString(JSON.stringify(rawData));
      if (actual !== payload.checksum) {
        return { ok: false, error: 'Mã kiểm tra checksum không khớp — file backup đã bị sửa đổi hoặc hỏng.' };
      }
    }
    if((rawData.periodStart&&!isValidIsoDate(rawData.periodStart))||(rawData.periodEnd&&!isValidIsoDate(rawData.periodEnd))||
       rawData.periodStart>rawData.periodEnd)return {ok:false,error:'Khoảng ngày báo cáo không hợp lệ.'};
    for(const k of ['inventoryItems','inventoryTxns','fixedAssets','arApItems','bankStatements','workingPapers','payrollRows','bankAccounts','employees','costingRuns','mgmtEntries','auditLinks','logs']){
      const rows=rawData[k]??[];
      if(!Array.isArray(rows)||rows.some(x=>!x||typeof x!=='object'||Array.isArray(x)))
        return {ok:false,error:'Dòng dữ liệu không hợp lệ trong '+k};
      const keys=rows.filter(x=>x.id!=null&&x.id!=='').map(x=>String(x.id).trim());
      if(new Set(keys).size!==keys.length)return {ok:false,error:'Trùng định danh trong '+k};
    }
    const validNumber=v=>typeof v==='number'?Number.isFinite(v):typeof v==='string'&&/^\d+(?:\.\d+)?$/.test(v.trim());
    for(const a of rawData.accounts){
      if(typeof a?.code!=='string'||!a.code.trim()||a.code!==a.code.trim())
        return {ok:false,error:'Mã tài khoản cần là chuỗi không có khoảng trắng thừa.'};
      if([a.openD,a.openC].some(v=>v!=null&&(!validNumber(v)||!isSafeMoneyAmount(v)||Number(v)<0)))
        return {ok:false,error:'Số dư đầu kỳ không hợp lệ ở TK '+a.code};
    }
    const codes=new Set(rawData.accounts.map(a=>a?.code));
    if(!codes.size||codes.size!==rawData.accounts.length||[...codes].some(c=>!c))return {ok:false,error:'Thiếu hoặc trùng mã tài khoản.'};
    const voucherIds=new Set();
    for(const v of rawData.vouchers||[]){
      if(!v || typeof v!=='object'||Array.isArray(v))return {ok:false,error:'Chứng từ sai cấu trúc.'};
      if(v.id==null || v.id==='')continue; // legacy backups
      const id=String(v.id).trim();
      if(!id || voucherIds.has(id))return {ok:false,error:'Trùng hoặc sai mã chứng từ '+id};
      voucherIds.add(id);
    }
    const ids=new Set();
    for (let i = 0; i < rawData.journalEntries.length; i++) {
      const je = rawData.journalEntries[i];
      if (!je || typeof je !== 'object') return { ok: false, error: `Bút toán thứ ${i + 1} trong backup không hợp lệ.` };
      if(!je.id||!['number','string'].includes(typeof je.id)||!String(je.id).trim()||ids.has(String(je.id).trim()))return {ok:false,error:'Thiếu hoặc trùng mã bút toán.'};
      ids.add(String(je.id).trim());
      if(isPostedJE(je)&&je.voucherId!=null&&je.voucherId!==''&&!voucherIds.has(String(je.voucherId)))
        return {ok:false,error:'Bút toán '+je.id+' thiếu chứng từ liên kết '+je.voucherId};
      if(je.status!=null && !['','posted','draft','void'].includes(je.status))
        return {ok:false,error:'Trạng thái bút toán không hợp lệ '+je.id};
      if(isPostedJE(je)&&!isValidIsoDate(je.date))
        return {ok:false,error:'Ngày ghi sổ không hợp lệ '+je.id};
      if (!je.voided && String(je.status || 'posted') !== 'void') {
        if (!Array.isArray(je.lines) || je.lines.length < 2) {
          return { ok: false, error: `Bút toán "${je.code || je.id || i + 1}" trong backup phải có ít nhất 2 dòng Nợ/Có.` };
        }
        for(const line of je.lines){
          const d=Number(line?.debit??0),c=Number(line?.credit??0);
          if(![line?.debit,line?.credit].every(x=>x==null||validNumber(x))||!codes.has(line?.account)||![d,c].every(x=>Number.isFinite(x)&&isSafeMoneyAmount(x)&&Math.abs(x*100-toMinor(x))<=1e-6)||d<0||c<0||d&&c)
            return {ok:false,error:'Dòng bút toán sai tài khoản hoặc số tiền '+je.id};
        }
        const dSum = je.lines.reduce((s,l)=>s+toMinor(l.debit),0);
        const cSum = je.lines.reduce((s,l)=>s+toMinor(l.credit),0);
        if(je.totalDebit!=null&&toMinor(je.totalDebit)!==dSum||je.totalCredit!=null&&toMinor(je.totalCredit)!==cSum)
          return {ok:false,error:'Tổng phát sinh khác chi tiết '+je.id};
        if (!Number.isSafeInteger(dSum) || dSum<=0 || dSum!==cSum) {
          return { ok: false, error: `Bút toán "${je.code || je.id || i + 1}" trong backup không cân Nợ/Có (Nợ ${fromMinor(dSum)} ≠ Có ${fromMinor(cSum)}).` };
        }
      }
    }
    const activeWs = workspace;
    if (o.requireWorkspaceId && !payload.workspaceId) {
      return { ok: false, error: 'File backup thiếu workspaceId — không xác định được hồ sơ công ty.' };
    }
    if (payload.workspaceId && payload.workspaceId !== activeWs) {
      return { ok: false, error: `File backup thuộc hồ sơ "${payload.workspaceId}", không khớp hồ sơ đang mở "${activeWs}". Hãy chuyển đúng hồ sơ trước khi khôi phục.` };
    }
    const lockCheck=local?validateRestoreLocks(rawData,local):{ok:true};
    if(o.validateOnly===true)return lockCheck;
    if(!lockCheck.ok)return lockCheck;
    if(global.indexedDB&&(o.largeRestore||bookBase||rawData.journalEntries.length>=batchSizeGl)){
      const restored=migrateState(Object.assign(defaultState(),JSON.parse(JSON.stringify(rawData))));
      return publishBook(restored,'Trước khi khôi phục sổ');
    }
    const prevState = state;
    const before = createAutoBackup('Trước khi nhập Backup JSON');
    if (!before.ok) return before;
    try {
      const next = migrateState(Object.assign(defaultState(), JSON.parse(JSON.stringify(rawData))));
      state = next;
      addAccLog('Nhập Backup JSON', `Khôi phục ${state.accounts.length} TK, ${state.journalEntries.length} bút toán, ${state.vouchers.length} chứng từ.`);
      if (!saveState()) {
        state = prevState;
        return { ok: false, error: 'Không lưu được dữ liệu sau khôi phục — đã giữ nguyên dữ liệu cũ.' };
      }
      return { ok: true, accounts: state.accounts.length, journalEntries: state.journalEntries.length, vouchers: state.vouchers.length };
    } catch (err) {
      state = prevState;
      return { ok: false, error: 'Lỗi khôi phục dữ liệu: ' + (err && err.message ? err.message : String(err)) };
    }
  }

  function buildSaleJournalLines(opts) {
    const o = opts || {};
    const grossOrNet = Math.max(0, Number(o.amount) || 0);
    const vatRate = Math.max(0, Number(o.vatRate) || 0);
    const rawDiscount = Math.max(0, Number(o.discount) || 0);
    const isGross = o.isGross !== false;
    const netBeforeDisc = (isGross && vatRate > 0) ? Math.round((grossOrNet * 100) / (100 + vatRate)) : Math.round(grossOrNet);
    const discount = Math.min(netBeforeDisc, rawDiscount);
    const discountCapped = rawDiscount > netBeforeDisc;
    const netAfterDisc = Math.max(0, netBeforeDisc - discount);
    const vatAmt = isGross && !discount ? Math.round(grossOrNet)-netBeforeDisc
      : Math.round((netAfterDisc * vatRate) / 100);
    const totalReceivable = netAfterDisc + vatAmt;
    const paidNow = Math.max(0, Math.min(totalReceivable, Number(o.paidNow) || 0));
    const creditLeft = totalReceivable - paidNow;

    const revAcc = o.revenueAcc || pickLeafAccount(['5111', '511']);
    const vatOutAcc = o.vatOutAcc || pickLeafAccount(['33311', '3331']);
    const discAcc = o.discountAcc || pickLeafAccount(['5211', '521']);
    const payAcc = o.paymentAcc || pickLeafAccount(['1121', '1111']);
    const arAcc = o.receivableAcc || pickLeafAccount(['131']);

    const lines = [];
    if (paidNow > 0) lines.push({ account: payAcc, debit: paidNow, credit: 0, note: 'Thu ngay' });
    if (creditLeft > 0) lines.push({ account: arAcc, debit: creditLeft, credit: 0, note: 'Phải thu khách hàng' });
    if (discount > 0) lines.push({ account: discAcc, debit: discount, credit: 0, note: 'Chiết khấu/giảm giá bán' });
    if (netBeforeDisc > 0) lines.push({ account: revAcc, debit: 0, credit: netBeforeDisc, note: 'Doanh thu bán hàng' });
    if (vatAmt > 0) lines.push({ account: vatOutAcc, debit: 0, credit: vatAmt, note: `Thuế GTGT đầu ra ${vatRate}%` });
    return { lines, netBeforeDisc, discount, discountCapped, netAfterDisc, vatAmt, totalReceivable, paidNow, creditLeft };
  }

  function buildPurchaseJournalLines(opts) {
    const o = opts || {};
    const grossOrNet = Math.max(0, Number(o.amount) || 0);
    const vatRate = Math.max(0, Number(o.vatRate) || 0);
    const rawDiscount = Math.max(0, Number(o.discount) || 0);
    const isGross = o.isGross !== false;
    const netBeforeDisc = (isGross && vatRate > 0) ? Math.round((grossOrNet * 100) / (100 + vatRate)) : Math.round(grossOrNet);
    const discount = Math.min(netBeforeDisc, rawDiscount);
    const discountCapped = rawDiscount > netBeforeDisc;
    const netAfterDisc = Math.max(0, netBeforeDisc - discount);
    const vatAmt = isGross && !discount ? Math.round(grossOrNet)-netBeforeDisc
      : Math.round((netAfterDisc * vatRate) / 100);
    const totalPayable = netAfterDisc + vatAmt;
    const paidNow = Math.max(0, Math.min(totalPayable, Number(o.paidNow) || 0));
    const creditLeft = totalPayable - paidNow;

    const assetAcc = o.assetAcc || pickLeafAccount(['1561', '156', '6421']);
    const vatInAcc = o.vatInAcc || pickLeafAccount(['1331', '133']);
    const payAcc = o.paymentAcc || pickLeafAccount(['1121', '1111']);
    const apAcc = o.payableAcc || pickLeafAccount(['331']);

    const lines = [];
    if (netAfterDisc > 0) lines.push({ account: assetAcc, debit: netAfterDisc, credit: 0, note: discount > 0 ? 'Giá gốc (đã trừ giảm giá)' : 'Hàng hóa/chi phí mua' });
    if (vatAmt > 0) lines.push({ account: vatInAcc, debit: vatAmt, credit: 0, note: `Thuế GTGT đầu vào ${vatRate}%` });
    if (paidNow > 0) lines.push({ account: payAcc, debit: 0, credit: paidNow, note: 'Trả ngay' });
    if (creditLeft > 0) lines.push({ account: apAcc, debit: 0, credit: creditLeft, note: 'Phải trả nhà cung cấp' });
    return { lines, netBeforeDisc, discount, discountCapped, netAfterDisc, vatAmt, totalPayable, paidNow, creditLeft };
  }

  // One invoice, several distinct SKUs. Prepare all movements before the single durable write.
  function prepareStockBatch(id,account){
    const link=pendingStockLinks().find(x=>x.v.id===id);
    if(!link||!ledgerIsCurrent()||state.recoveryNotice||isPeriodLocked(link.j.date))
      throw Error('Kiểm tra kỳ, sổ và liên kết hóa đơn.');
    const {v,j,kind}=link,inbound=kind==='IN';
    const source=v.stockLines;
    if(!Array.isArray(source)||source.length<2)throw Error('Thiếu chi tiết nhiều mặt hàng.');
    const norm=s=>String(s||'').normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();
    const used=new Set(),rows=[];
    let sum=0,base=0;
    for(const [i,l] of source.entries()){
      const candidates=state.inventoryItems.filter(x=>norm(l.name)&&[norm(x.code),norm(x.name)].includes(norm(l.name)));
      const item=candidates[0],qty=Number(l.qty);
      if(candidates.length!==1||!item.id||used.has(item.id)||!Number.isFinite(qty)||qty<=0||
        item.unit&&norm(item.unit)!==norm(l.unit)||!Number.isSafeInteger(l.amount)||l.amount<=0||
        !Number.isSafeInteger(l.unitPrice)||l.unitPrice<=0||l.amount!==Math.round(qty*l.unitPrice))
        throw Error('Dòng '+(i+1)+' · '+l.name+' · Kiểm tra mã duy nhất, đơn vị, SL và giá gốc.');
      used.add(item.id);base+=l.amount;
      const history=state.inventoryTxns.filter(x=>x.itemId===item.id&&!x.reversedById);
      const invAcc=(inbound?v.debitAcc:(item.account||account))||'';
      if(!/^15[2356]/.test(invAcc)||!findAccount(invAcc)||item.account&&item.account!==invAcc||
        history.some(x=>x.account&&x.account!==invAcc||x.date>j.date||inbound&&x.date===j.date&&x.dir==='OUT'))
        throw Error(item.code+' · Kiểm tra TK kho và giao dịch phát sinh sau.');
      if(!inbound&&state.invMethod==='SPECIFIC')throw Error('Giá đích danh cần đối chiếu từng lô.');
      const row={id:uid('itx'),itemCode:item.code,itemId:item.id,dir:kind,kind,qty,date:j.date,
        unitCost:inbound?l.unitPrice:0,scanVoucherId:id,account:invAcc,stockIndex:i,note:'HĐ '+v.docNo+' · '+j.code};
      const res=valueInventory(item,history.concat(row),state.invMethod,(x,q,val,delta)=>{
        if(x===row)row.amount=inbound?delta:-delta;
        if(q<0||val< -0.5)throw Error(item.code+' · Tồn âm.');
      });
      if(res.invalidOpening||res.invalidTxns||!isSafeMoneyAmount(row.amount)||!(row.amount>0)||inbound&&row.amount!==l.amount)
        throw Error(item.code+' · Kiểm tra giá trị nhập, xuất.');
      if(inbound)row.journalId=j.id;else row.unitCost=Math.round(row.amount/qty);
      sum+=row.amount;rows.push(row);
    }
    if(!isSafeMoneyAmount(sum)||base!==v.amountExVat||inbound&&!j.lines.some(l=>l.account===v.debitAcc&&l.debit===base))
      throw Error('Tổng chi tiết không khớp hóa đơn '+v.docNo);
    return {v,rows,sum,kind};
  }
  function stockBatchMatches(rows,v,j){
    if(!j||!v||rows.length<2||rows.length!==v.stockLines?.length||new Set(rows.map(x=>x.itemId)).size!==rows.length||
      new Set(rows.map(x=>x.stockIndex)).size!==rows.length)return false;
    const byAcc=new Map(),buy=v.type==='Hóa đơn đầu vào';
    let value=0,net=0;
    for(const x of rows){
      const src=v.stockLines[x.stockIndex],item=state.inventoryItems.find(i=>i.id===x.itemId);
      const norm=s=>String(s||'').trim().normalize('NFC').replace(/\s+/g,' ').toLowerCase();
      if(!src||!item||item.code!==x.itemCode||!isPostedJE(j)||j.reversedById||
        !Number.isSafeInteger(src.amount)||!(src.qty>0)||!(src.unitPrice>0)||Math.round(src.qty*src.unitPrice)!==src.amount||
        item.unit&&norm(item.unit)!==norm(src.unit)||item.account&&item.account!==x.account||!norm(src.name)||![norm(item.code),norm(item.name)].includes(norm(src.name))||
        x.scanVoucherId!==v.id||x.journalId!==j.id||x.reversedById||x.date!==j.date||x.date!==v.docDate||x.qty!==src.qty||
        x.dir!==(buy?'IN':'OUT')||!(x.amount>0)||buy&&x.amount!==src.amount)return false;
      byAcc.set(x.account,(byAcc.get(x.account)||0)+x.amount);value+=x.amount;net+=src.amount;
    }
    if(net!==v.amountExVat||buy&&j.voucherId!==v.id||!buy&&!j.lines.some(l=>l.account==='632'&&l.debit===value))return false;
    for(const [account,n] of byAcc)if(!j.lines.some(l=>l.account===account&&(buy?l.debit:l.credit)===n))return false;
    return true;
  }
  function recordStockBatch(id,account,confirm){
    if(!state)loadState();
    try{
      const original=state,{v,rows,sum,kind}=prepareStockBatch(id,account);
      const text=rows.map(x=>x.itemCode+' × '+x.qty+' · TK '+x.account+' · '+fmt(x.amount)).join('\n');
      if(!confirm?.('HĐ '+v.docNo+' · '+v.docDate+'\n'+text+'\n'+(kind==='IN'?'Nhập kho, giữ bút toán mua':'Xuất kho, ghi Nợ 632')+' · '+fmt(sum)+'?'))
        return {ok:false,error:'Chưa xác nhận.'};
      if(original!==state||!ledgerIsCurrent()||isPeriodLocked(v.docDate))throw Error('Sổ đã thay đổi.');
      const old=state.inventoryTxns,logs=state.logs.slice();
      state.inventoryTxns=old.concat(rows);
      try{
        addAccLog('Kho liên kết',v.docNo+' · '+text);
        if(kind==='IN'){
          if(!saveState())throw Error('Không lưu được phiếu kho.');
        }else{
          const credits=new Map();
          for(const x of rows)credits.set(x.account,(credits.get(x.account)||0)+x.amount);
          const lines=[{account:'632',debit:sum,credit:0},...[...credits].map(([account,credit])=>({account,credit,debit:0}))];
          const result=postLinkedEntry({date:v.docDate,desc:'Giá vốn HĐ '+v.docNo,lines,idempotencyKey:'inv:'+rows[0].id},null,{stockRows:rows});
          if(!result.ok)throw Error(result.errors?.join(' ')||'Không ghi được giá vốn.');
        }
      }catch(e){state.inventoryTxns=old;state.logs=logs;throw e;}
      return {ok:true,count:rows.length,sum};
    }catch(e){return {ok:false,error:e.message};}
  }

  function pendingStockLinks(){
    const taken=new Set(state.inventoryTxns.filter(x=>!x.reversedById).map(x=>x.scanVoucherId||''));
    const journals=new Map();
    for(const j of state.journalEntries)if(j.voucherId&&isPostedJE(j)&&!j.reversedById&&!j.reversesId){
      journals.set(j.voucherId,journals.has(j.voucherId)?null:j);
    }
    const candidates=[];
    for(const v of state.vouchers){
      if(v.voided||!v.sourceRef?.startsWith('smartscan:')||taken.has(v.id))continue;
      const j=journals.get(v.id);
      if(!j||j.date!==v.docDate||j.date<state.periodStart||j.date>state.periodEnd)continue;
      const buy=v.type==='Hóa đơn đầu vào'&&j.lines.some(l=>/^15[236]/.test(l.account)&&l.debit===v.amountExVat);
      const sale=v.type==='Hóa đơn đầu ra'&&j.lines.some(l=>/^511/.test(l.account)&&l.credit===v.amountExVat);
      if(buy||sale)candidates.push({v,j,kind:buy?'IN':'OUT'});
    }
    return candidates;
  }

  function recordInventoryTxn(txn) {
    if (!state) loadState();
    const t = txn || {};
    const code = String(t.itemCode || t.code || '').trim();
    const _kindRaw = String(t.kind || t.type || '').trim().toUpperCase();
    if (_kindRaw !== 'IN' && _kindRaw !== 'OUT') return { ok: false, error: 'Loại nhập/xuất kho phải là IN hoặc OUT.' };
    const kind = _kindRaw;
    const qty = Number(t.qty);
    const unitCost = Number(t.unitCost ?? 0);
    if (t.date && !isValidIsoDate(t.date)) return { ok: false, error: 'Ngày nhập/xuất kho không hợp lệ.' };
    const dt = isValidIsoDate(t.date) ? t.date : todayISO();
    if (!code || !Number.isFinite(qty) || qty <= 0) return { ok: false, error: 'Cần nhập mã vật tư và số lượng > 0.' };
    if(!Number.isFinite(unitCost)||unitCost<0)return {ok:false,error:'Đơn giá kho không hợp lệ.'};
    if (kind === 'IN' && !(unitCost > 0)) return { ok: false, error: 'Đơn giá nhập phải > 0 (không nhập kho giá 0).' };
    const item = (state.inventoryItems || []).find((x) => String(x.code).toLowerCase() === code.toLowerCase());
    if (!item) return { ok: false, error: 'Không tìm thấy mã vật tư: ' + code };
    if (isPeriodLocked(dt)) return { ok: false, error: `Kỳ ${dt.slice(0, 7)} ĐÃ KHÓA.` };
    const specific = state.invMethod === 'SPECIFIC';
    let effUnit = Math.round(unitCost);
    if (!Number.isFinite(qty) || !Number.isFinite(unitCost) || unitCost < 0 ||
        ((kind === 'IN' || specific) && !(effUnit > 0))) {
      return { ok: false, error: 'Số lượng hoặc đơn giá không hợp lệ. Giá đích danh phải lớn hơn 0.' };
    }
    const history = (state.inventoryTxns || []).filter(x => x && !x.reversedById && !x.voided && x.itemId === item.id);
    const candidate = { date: dt, dir: kind, qty, unitCost: effUnit };
    const priorAmounts = new Map();
    if (history.some(x => x.date > dt || (kind === 'IN' && x.dir === 'OUT' && x.date === dt))) {
      valueInventory(item, history, state.invMethod, (x, q, v, delta) => {
        priorAmounts.set(x, delta);
      });
    }
    let amount, shortage, changed;
    const result = valueInventory(item, history.concat(candidate), state.invMethod, (x, q, v, delta) => {
      if (x === candidate) amount = kind === 'IN' ? delta : -delta;
      if (x.date >= dt && (q < 0 || v < -0.5) && !shortage) shortage = x.date;
      if (priorAmounts.has(x) && priorAmounts.get(x) !== delta) changed = x.date;
    });
    if (result.residualDate) return {ok:false,error:'Hết số lượng nhưng còn giá trị kho ngày '+result.residualDate+'. Kiểm tra đơn giá xuất và lô hàng trước khi ghi.'};
    if (shortage && !t.allowNegative) return { ok: false, error: 'Không đủ tồn kho hoặc giá trị kho tại ngày ' + shortage };
    if (changed) return { ok: false, error: 'Phiếu làm thay đổi giá trị đã ghi ngày ' + changed + '. Hãy xử lý phiếu liên quan trước.' };
    if (result.invalidOpening || result.invalidTxns || !Number.isSafeInteger(amount) || amount < 0 ||
        !Number.isSafeInteger(result.value) || !Number.isFinite(result.qty)) {
      return { ok: false, error: 'Dữ liệu kho hoặc số tiền không hợp lệ.' };
    }
    if (kind === 'OUT' && !specific) effUnit = Math.round(amount / qty);
    if (!Array.isArray(state.inventoryTxns)) state.inventoryTxns = [];
    const _invNote = String(t.note || '').trim();
    const _invKey = t.idempotencyKey ? String(t.idempotencyKey) : '';
    if (_invKey && state.inventoryTxns.some((x) => x && x.idempotencyKey === _invKey)) {
      return { ok: false, duplicate: true, error: 'Giao dịch kho đã ghi trước đó (chặn trùng idempotencyKey).' };
    }
    if (!t.allowDuplicate && state.inventoryTxns.some((x) => x && !x.reversedById && x.itemId === item.id && x.dir === kind && x.date === dt && Number(x.qty) === qty && Math.round(Number(x.unitCost) || 0) === effUnit && String(x.note || '').trim() === _invNote)) {
      return { ok: false, duplicate: true, error: `Phát hiện giao dịch kho trùng khớp (${item.code}, ${kind}, SL ${qty}, ngày ${dt}) — chặn ghi trùng do bấm lưu nhiều lần. Dùng allowDuplicate: true nếu cố ý ghi 2 lần giống nhau.` };
    }
    const row = { id: uid('itx'), idempotencyKey: _invKey, date: dt, itemId: item.id, itemCode: item.code, dir: kind, kind, qty, unitCost: effUnit, note: _invNote, lot: String(t.lot || '').trim() };
    let linkedPurchase=null;
    if(t.scanVoucherId){
      const match=pendingStockLinks().find(x=>x.v.id===t.scanVoucherId);
      if(!match||match.kind!==kind||match.j.date!==dt||!(amount>0))
        return {ok:false,error:'Kiểm tra hóa đơn, ngày, chiều kho và giá trị. Không liên kết trùng.'};
      const {v,j}=match;
      if(v.stockLines?.length){
        const norm=x=>String(x||'').trim().toLowerCase().replace(/\s+/g,' ');
        const line=v.stockLines[0];
        if(v.stockLines.length!==1||line.qty!==qty||![norm(item.code),norm(item.name)].includes(norm(line.name)))
          return {ok:false,error:'Chỉ liên kết một dòng khớp tên hoặc mã hàng và số lượng. CẦN XÁC NHẬN.'};
      }
      if(kind==='IN'){
        const line=j.lines.find(l=>/^15[236]/.test(l.account)&&l.debit===amount);
        if(amount!==v.amountExVat||!line||(item.account&&item.account!==line.account))
          return {ok:false,error:'Giá trị phiếu nhập hoặc tài khoản không khớp hóa đơn đã ghi.'};
        linkedPurchase=j;
        row.journalId=j.id;
        row.account=line.account;
      }else{
        if(t.postJournal===false||!/^15[236]/.test(item.account||t.account||'')||t.counterAccount&&t.counterAccount!=='632')
          return {ok:false,error:'Cần tài khoản kho và bút toán giá vốn 632.'};
        const codes=new Set(history.filter(x=>x.dir==='IN'&&x.account).map(x=>x.account));
        if(codes.size&&(!codes.has(item.account||t.account)||codes.size>1))
          return {ok:false,error:'Tài khoản xuất không khớp tài khoản nhập của mã hàng.'};
      }
      row.scanVoucherId=v.id;
      row.note='HĐ '+v.docNo+' · '+j.code;
    }
    const previousLogs = state.logs.slice();
    // Keep an explicitly identified lot price for the SPECIFIC comparison report.
    if (kind === 'OUT' && row.lot && unitCost > 0) row.lotUnitCost = Math.round(unitCost);
    row.amount = amount;
    state.inventoryTxns.push(row);
    addAccLog(kind === 'IN' ? 'Nhập kho' : 'Xuất kho', `${item.code}: ${qty} • ${fmt(amount)} (${dt})`);
    // Tu ghi so cai de so chi tiet kho va so cai khong lech (tat bang postJournal:false)
    let journal = null;

    if (!linkedPurchase && t.postJournal !== false && amount > 0) {
      const invAcc = pickLeafAccount([String(t.account || item.account || '152'), '152']);
      if(t.scanVoucherId&&invAcc!==(item.account||t.account)){
        state.inventoryTxns.pop();state.logs=previousLogs;
        return {ok:false,error:'Tài khoản kho không khả dụng.'};
      }
      row.account=invAcc;
      const lines = kind === 'IN'
        ? [{ account: invAcc, debit: amount, credit: 0 }, { account: pickLeafAccount([String(t.counterAccount || '331'), '331']), debit: 0, credit: amount }]
        : [{ account: pickLeafAccount([String(t.counterAccount || '632'), '632']), debit: amount, credit: 0 }, { account: invAcc, debit: 0, credit: amount }];
      const jr = postLinkedEntry({ date: dt, desc: `${kind === 'IN' ? 'Nhập kho' : 'Xuất kho'} ${item.code} ${qty} • ${fmt(amount)}`, lines, idempotencyKey: 'inv:' + row.id }, row);
      if (!jr.ok) { state.inventoryTxns.pop(); state.logs = previousLogs; return { ok: false, error: 'Chưa ghi kho vì bút toán lỗi: ' + (jr.errors || []).join(' ') }; }
      journal = jr.entry;
    }
    // Linked journals already persisted both records together.
    if (!journal && !saveState()) {
      state.inventoryTxns.pop();
      state.logs = previousLogs;
      return { ok: false, error: 'Không lưu được giao dịch kho.' };
    }
    return { ok: true, txn: row, journal:journal||linkedPurchase };
  }

  function postMonthlyDepreciation(dateStr, expenseAccCode) {
    if (!state) loadState();
    if(dateStr&&!isValidIsoDate(dateStr))return {ok:false,error:'Ngày hạch toán không hợp lệ.'};
    const dt = isValidIsoDate(dateStr) ? dateStr : (state.periodEnd || lastDayOfMonth(state.periodLabel));
    const ym = dt.slice(0, 7);
    if (isPeriodLocked(dt)) return { ok: false, error: `Kỳ ${ym} ĐÃ KHÓA — không thể ghi khấu hao.` };
    const tag = `Khấu hao TSCĐ kỳ ${ym}`;
    const depKey = `dep:${ym}`;
    if ((state.journalEntries || []).some((j) => isPostedJE(j) && !j.reversedById && !j.reversesId && (j.idempotencyKey === depKey || String(j.desc || '').includes(tag)))) {
      return { ok: false, error: `Kỳ ${ym} đã ghi bút toán khấu hao TSCĐ trước đó.` };
    }
    if(expenseAccCode&&!/^(?:6|154|241)/.test(String(expenseAccCode)))
      return {ok:false,error:'Chọn tài khoản chi phí hoặc chi phí sản xuất, đầu tư phù hợp.'};
    for(const a of state.fixedAssets||[]){
      if(!a||disposedAsset(a)||String(a.status).toLowerCase()==='inactive')continue;
      const problem=depreciationProblem(a);
      if(problem)return {ok:false,error:(a.code||a.id)+' · '+problem};
      if(a.lastDepMonth>=ym)return {ok:false,error:'Tài sản đã ghi khấu hao kỳ này hoặc kỳ sau. Đối chiếu trước khi ghi.'};
    }
    const depPlan = [];
    const total = (state.fixedAssets || []).reduce((s, a) => {
      if (!a) return s;
      const charge=periodDepreciation(a,dt);
      if (charge <= 0) return s;
      depPlan.push({ asset: a, charge });
      return s + charge;
    }, 0);
    if (total <= 0) return { ok: false, error: 'Không có số khấu hao phát sinh trong kỳ (tài sản đã khấu hao hết hoặc chưa đến ngày sử dụng).' };
    // L07: Cảnh báo nếu bỏ sót tháng khấu hao trước đó
    const depWarnings = [];
    const postedMonths = (state.journalEntries || [])
      .filter((j) => isPostedJE(j) && /^dep:\d{4}-\d{2}$/.test(String(j.idempotencyKey || '')))
      .map((j) => String(j.idempotencyKey).slice(4))
      .sort();
    const prevMonth = postedMonths.filter((m) => m < ym).pop();
    if (prevMonth) {
      const y1 = Number(prevMonth.slice(0, 4)), m1 = Number(prevMonth.slice(5, 7));
      const y2 = Number(ym.slice(0, 4)), m2 = Number(ym.slice(5, 7));
      const gap = (y2 - y1) * 12 + (m2 - m1) - 1;
      if (gap > 0) {
        const missing = [];
        for (let i = 1; i <= Math.min(gap, 12); i++) {
          const dtGap = new Date(y1, m1 - 1 + i, 1);
          missing.push(`${dtGap.getFullYear()}-${String(dtGap.getMonth() + 1).padStart(2, '0')}`);
        }
        depWarnings.push(`Cảnh báo: thiếu khấu hao ${gap} tháng trước kỳ ${ym} (${missing.join(', ')}${gap > 12 ? ', ...' : ''}).`);
      }
    }
    const expAcc = expenseAccCode || pickLeafAccount(state.regime === 'TT133_2016' ? ['6422','6421','642'] : ['6424','6421','642']);
    const acc214 = pickLeafAccount(['2141', '214']);
    const prevAssets = depPlan.map(({ asset }) => ({
      asset,
      hasAccum: Object.prototype.hasOwnProperty.call(asset, 'accumulated'),
      accumulated: asset.accumulated,
      hasAccumDep: Object.prototype.hasOwnProperty.call(asset, 'accumDep'),
      accumDep: asset.accumDep,
      hasLastDepMonth: Object.prototype.hasOwnProperty.call(asset, 'lastDepMonth'),
      lastDepMonth: asset.lastDepMonth
    }));
    depPlan.forEach(({ asset, charge }) => {
      const nextAccum = Math.round((Math.max(0, Number(asset.accumulated !== undefined ? asset.accumulated : asset.accumDep) || 0)) + charge);
      asset.accumulated = nextAccum;
      asset.accumDep = nextAccum;
      asset.lastDepMonth = ym;
    });
    const jRes = postJournalEntry({
      date: dt,
      desc: tag,
      idempotencyKey: depKey,
      depPlan: prevAssets.map((sn, i) => ({ id: sn.asset.id, charge: depPlan[i].charge, prevLastDepMonth: sn.lastDepMonth || '' })),
      lines: [
        { account: expAcc, debit: Math.round(total), credit: 0, note: 'Chi phí khấu hao tháng' },
        { account: acc214, debit: 0, credit: Math.round(total), note: 'Hao mòn lũy kế TSCĐ' }
      ]
    });
    if (!jRes || !jRes.ok || jRes.duplicate) {
      prevAssets.forEach((snap) => {
        if (snap.hasAccum) snap.asset.accumulated = snap.accumulated; else delete snap.asset.accumulated;
        if (snap.hasAccumDep) snap.asset.accumDep = snap.accumDep; else delete snap.asset.accumDep;
        if (snap.hasLastDepMonth) snap.asset.lastDepMonth = snap.lastDepMonth; else delete snap.asset.lastDepMonth;
      });
    }
    if (jRes && jRes.ok && depWarnings.length) jRes.warnings = depWarnings;
    return jRes;
  }

  function postPayrollEntry(dateStr, gross, dependents, bonus, deduction, agg, payrollRows) {
    if (!state) loadState();
    if(dateStr&&!isValidIsoDate(dateStr))return {ok:false,error:'Ngày hạch toán không hợp lệ.'};
    const dt = isValidIsoDate(dateStr) ? dateStr : (state.periodEnd || lastDayOfMonth(state.periodLabel));
    const ym = dt.slice(0, 7);
    if (isPeriodLocked(dt)) return { ok: false, error: `Kỳ ${ym} ĐÃ KHÓA — không thể ghi lương.` };
    const tag = `Ghi nhận lương & bảo hiểm kỳ ${ym}`;
    const payrollKey = `payroll:${ym}`;
    if ((state.journalEntries || []).some((j) => isPostedJE(j) && !j.reversedById && !j.reversesId && (j.idempotencyKey === payrollKey || String(j.desc || '').includes(tag)))) {
      return { ok: false, error: `Kỳ ${ym} đã ghi bút toán lương & bảo hiểm trước đó.` };
    }
    if (!Number.isFinite(Number(deduction)) || Number(deduction) < 0) return { ok: false, error: 'Khoản trừ lương phải là số >= 0.' };
    const safeDed = Math.round(Number(deduction) || 0);
    if (!agg?.totalIncome && (![gross, bonus ?? 0, agg?.allowance ?? 0, agg?.insurableAllowance ?? 0, deduction, dependents ?? 0]
      .every(v => Number.isSafeInteger(Number(v)) && Number(v) >= 0 && isSafeMoneyAmount(v)) || !Number(gross)))
      return {ok:false,error:'Kiểm tra lương cơ bản, thưởng, phụ cấp, khoản trừ và người phụ thuộc.'};
    const p = agg && agg.totalIncome > 0 ? agg : computePayroll(gross, dependents, bonus, safeDed, dt, agg);
    if (!p || p.totalIncome <= 0) return { ok: false, error: 'Tổng thu nhập lương phải > 0.' };
    if ([p.totalIncome, p.orgIns, p.empIns, p.pit].some((x) => !Number.isFinite(Number(x)) || Number(x) < 0)) return { ok: false, error: 'Số liệu lương/bảo hiểm/thuế không hợp lệ.' };
    const acc334 = pickLeafAccount(['3341', '334']);
    const acc3335 = pickLeafAccount(['3335', '333']);
    const totalExp = Math.round(p.totalIncome + p.orgIns);
    const total338 = Math.round(p.orgIns + p.empIns);
    const validPay=x=>[x.totalIncome,x.empIns,x.pit,x.deduction??0].every(v=>Number.isSafeInteger(Number(v))&&Number(v)>=0)
      && Number(x.totalIncome)>=Number(x.empIns)+Number(x.pit)+Number(x.deduction??0);
    if(!validPay({...p,deduction:safeDed})||payrollRows?.some(x=>!validPay(x)||x.postedAt))
      return {ok:false,error:'Kiểm tra từng dòng lương, khoản khấu trừ vượt thu nhập hoặc dòng đã ghi.'};
    const dedForEntry = safeDed;
    const credit334 = Math.max(0, p.totalIncome - p.empIns - p.pit - dedForEntry);
    const lines = [];
    const allocations = agg && Array.isArray(agg.expenseAllocations) && agg.expenseAllocations.length
      ? agg.expenseAllocations
      : [{ account: (agg && agg.expenseAcc) || pickLeafAccount(state.regime === 'TT133_2016' ? ['6422', '642'] : ['6421', '642']), amount: totalExp }];
    let allocSum = 0;
    for (const al of allocations) {
      const aAmt = Math.round(Number(al && al.amount) || 0);
      const aAcc = String((al && al.account) || '').trim();
      if (!(aAmt > 0)) continue;
      if (!['622', '627', '641', '6421', '6422', '642'].includes(aAcc)) return { ok: false, error: 'TK chi phí lương "' + aAcc + '" không hợp lệ — chỉ dùng 622, 627, 641, 6421, 6422.' };
      if (pickLeafAccount([aAcc]) !== aAcc || !findAccount(aAcc)) return { ok: false, error: 'TK chi phí lương ' + aAcc + ' không tồn tại hoặc là TK tổng hợp.' };
      allocSum += aAmt;
      lines.push({ account: aAcc, debit: aAmt, credit: 0, note: 'CP lương & BH phần DN' });
    }
    if (Math.abs(allocSum - totalExp) > 1) return { ok: false, error: `Phân bổ chi phí lương (${fmt(allocSum)}) không bằng tổng lương + BH DN (${fmt(totalExp)}).` };
    if(credit334>0)lines.push({ account: acc334, debit: 0, credit: credit334, note: 'Phải trả NLĐ' });
    const empBd = p.empInsBreakdown || (agg && agg.empInsBreakdown);
    const orgBd = p.orgInsBreakdown || (agg && agg.orgInsBreakdown);
    if (empBd || orgBd) {
      const insLines = [
        ['3383', Math.round(Number(empBd && empBd.bhxh) || 0) + Math.round(Number(orgBd && orgBd.bhxh) || 0), 'BHXH phải nộp'],
        ['3384', Math.round(Number(empBd && empBd.bhyt) || 0) + Math.round(Number(orgBd && orgBd.bhyt) || 0), 'BHYT phải nộp'],
        ['3386', Math.round(Number(empBd && empBd.bhtn) || 0) + Math.round(Number(orgBd && orgBd.bhtn) || 0), 'BHTN phải nộp']
      ];
      const insSum = insLines.reduce((s, x) => s + x[1], 0);
      if (Math.abs(insSum - total338) > 2) return { ok: false, error: `Chi tiết BHXH/BHYT/BHTN (${fmt(insSum)}) không khớp tổng bảo hiểm (${fmt(total338)}).` };
      insLines.forEach(([acc, amt, note]) => { if (amt > 0) lines.push({ account: acc, debit: 0, credit: amt, note }); });
    } else if (total338 > 0) {
      lines.push({ account: pickLeafAccount(['3383', '338']), debit: 0, credit: total338, note: 'BHXH/BHYT/BHTN phải nộp (dữ liệu cũ chưa tách)' });
    }
    if (p.pit > 0) lines.push({ account: acc3335, debit: 0, credit: p.pit, note: 'Thuế TNCN khấu trừ' });
    const dedList = (agg && Array.isArray(agg.deductions) && agg.deductions.length) ? agg.deductions : (dedForEntry > 0 ? [{ account: '3388', amount: dedForEntry }] : []);
    const dedListSum = dedList.reduce((s, dd) => s + Math.round(Number(dd && dd.amount) || 0), 0);
    if (dedList.some((dd) => !Number.isFinite(Number(dd && dd.amount)) || Number(dd && dd.amount) < 0)) return { ok: false, error: 'Khoản trừ lương chi tiết không được âm/không hợp lệ.' };
    if (Math.abs(dedListSum - dedForEntry) > 1) return { ok: false, error: `Tổng khoản trừ chi tiết (${fmt(dedListSum)}) không bằng khoản trừ dùng tính thực lĩnh (${fmt(dedForEntry)}) — không ghi sổ.` };
    for (const dd of dedList) {
      const dAmt = Math.round(Number(dd && dd.amount) || 0); if (!(dAmt > 0)) continue;
      const dAcc = String((dd && dd.account) || '3388').trim();
      if (!['141','3382','3388'].includes(dAcc)) return { ok: false, error: 'TK khoản trừ lương "' + dAcc + '" không hợp lệ — chỉ dùng 141 (thu hồi tạm ứng), 3382 (đoàn phí), 3388 (phải trả khác).' };
      const leaf = pickLeafAccount([dAcc]);
      if (leaf !== dAcc || !findAccount(dAcc)) return { ok: false, error: 'TK khoản trừ lương ' + dAcc + ' không tồn tại hoặc là TK tổng hợp — bổ sung TK chi tiết trước khi ghi lương.' };
      lines.push({ account: dAcc, debit: 0, credit: dAmt, note: dAcc === '141' ? 'Thu hồi tạm ứng lương' : (dAcc === '3382' ? 'Đoàn phí khấu trừ' : 'Khoản trừ lương phải trả khác') });
    }
    if (safeDed > dedForEntry) return { ok: false, error: 'Khoản trừ lương vượt số phải trả NLĐ sau bảo hiểm và thuế TNCN — không ghi sổ.' };
    return postLinkedEntry({ date: dt, desc: tag, idempotencyKey: payrollKey, lines },null,{payroll:payrollRows});
  }

  function paymentToday(){return new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Ho_Chi_Minh'});}
  function updateArApPayment(id, paidAmount, payAccCode, payDate) {
    if (!state) loadState();
    const today=paymentToday(),_payDt = payDate ? String(payDate).trim() : today;
    if (!isValidIsoDate(_payDt)) return { ok: false, error: `Ngày thanh toán (${_payDt}) không hợp lệ.` };
    if (_payDt>today)
      return {ok:false,error:'Ngày thanh toán ở tương lai. Giữ khoản này trong lịch công nợ đến khi thực thu hoặc thực chi.'};
    const cashCode=String(payAccCode??'111').trim();
    if(!/^11[12]\d*$/.test(cashCode))return {ok:false,error:'Chỉ chọn 111 hoặc 112.'};
    if (isPeriodLocked(_payDt)) return { ok: false, error: `Kỳ ${_payDt.slice(0, 7)} ĐÃ KHÓA — không thể ghi thanh toán.` };
    const item = (state.arApItems || []).find((x) => x && x.id === id);
    if (!item) return { ok: false, error: 'Không tìm thấy khoản công nợ.' };
    const snapshot=debtsAt(today);
    if(snapshot.pending.some(x=>x.item===id)||snapshot.errors.length)return {ok:false,error:'Có thanh toán tương lai hoặc thiếu liên kết. Đối chiếu nhật ký trước khi cập nhật.'};
    const nextPaid = Number(paidAmount);
    if(!['AR','AP'].includes(item.kind)||!Number.isSafeInteger(Number(item.amount))||Number(item.amount)<=0||
       !Number.isSafeInteger(Number(item.paid??0))||Number(item.paid)<0||Number(item.paid)>Number(item.amount)||
       paidAmount==null||String(paidAmount).trim()===''||(item.docDate&&_payDt<item.docDate))
      return {ok:false,error:'Kiểm tra loại, ngày và số tiền công nợ.'};
    if (!Number.isSafeInteger(nextPaid) || nextPaid < 0 || nextPaid > Number(item.amount || 0)) {
      return { ok: false, error: `Số tiền thanh toán phải từ 0 đến ${fmt(item.amount)}.` };
    }
    const prev = Number(item.paid) || 0;
    const nextRounded = Math.round(nextPaid);
    const prevLogs = Array.isArray(state.logs) ? state.logs.slice() : [];
    const delta = nextRounded - prev;
    if(!delta)return {ok:true,item,journal:null,unchanged:true};
    item.paid = nextRounded;
    addAccLog('Cập nhật thanh toán công nợ', `${item.party}: ${fmt(prev)} → ${fmt(item.paid)}`);
    // Tự ghi sổ tiền thu/chi theo chênh lệch đã thanh toán (nguyên tử cùng state.logs & item.paid)
    let journal = null;
    if (delta !== 0) {
      const isAR = String(item.kind || '').toUpperCase() !== 'AP';
      const cashAcc = cashCode.length>3?cashCode:pickLeafAccount([cashCode+'1',cashCode]);
      const debtAcc = pickLeafAccount([isAR ? '131' : '331']);
      const amt = Math.abs(delta);
      const thu = (isAR && delta > 0) || (!isAR && delta < 0);
      const lines = thu
        ? [{ account: cashAcc, debit: amt, credit: 0 }, { account: debtAcc, debit: 0, credit: amt }]
        : [{ account: debtAcc, debit: amt, credit: 0 }, { account: cashAcc, debit: 0, credit: amt }];
      const jr = postLinkedEntry({ date:_payDt,desc:`${thu?'Thu':'Chi'} công nợ ${item.party}`,lines,
        idempotencyKey:'arap:'+item.id+':'+uid('pay')},null,{payment:{id:item.id,before:prev,after:nextRounded}});
      if (!jr.ok) {
        item.paid = prev;
        state.logs = prevLogs;
        return { ok: false, error: 'Chưa cập nhật công nợ vì bút toán lỗi: ' + (jr.errors || []).join(' ') };
      }
      journal = jr.entry;
      return { ok: true, item, journal };
    }
    if (!saveState()) {
      item.paid = prev;
      state.logs = prevLogs;
      return { ok: false, error: 'Không lưu được cập nhật công nợ.' };
    }
    return { ok: true, item, journal };
  }

  function deleteArApItem(id) {
    if (!state) loadState();
    const idx = (state.arApItems || []).findIndex((x) => x && x.id === id);
    if (idx < 0) return { ok: false, error: 'Không tìm thấy khoản công nợ.' };
    const _it = state.arApItems[idx];
    const _itDt = _it.docDate || _it.date || '';
    if (_itDt && isValidIsoDate(_itDt) && isPeriodLocked(_itDt)) return { ok: false, error: `Kỳ ${_itDt.slice(0, 7)} ĐÃ KHÓA — không thể xóa khoản công nợ.` };
    if ((Number(_it.paid) || 0) > 0) return { ok: false, error: 'Khoản công nợ đã có thanh toán/bút toán — không xóa, hãy đảo bút toán trước.' };
    const _hasArapJe = (state.journalEntries || []).some((j) => j && String(j.idempotencyKey || '').startsWith('arap:' + _it.id + ':'));
    if (_hasArapJe) return { ok: false, error: 'Khoản công nợ đã phát sinh bút toán thanh toán lịch sử trên Sổ cái — không xóa để bảo toàn dấu vết kiểm toán.' };
    const removed = state.arApItems.splice(idx, 1)[0];
    addAccLog('Xóa công nợ', `${removed.party}: ${fmt(removed.amount)}`);
    if (!saveState()) { state.arApItems.splice(idx, 0, removed); return { ok: false, error: 'Không lưu được sau khi xóa công nợ.' }; }
    return { ok: true, removed };
  }

