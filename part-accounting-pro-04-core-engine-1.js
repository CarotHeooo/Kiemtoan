  // ==================== CORE ACCOUNTING ENGINE ====================
  function findAccount(code) {
    if (!state) loadState();
    const c = String(code || '').trim();
    return state.accounts.find((a) => a.code === c) || null;
  }

  function isPostedJE(je) {
    return !!je && !je.voided && (je.status === 'posted' || je.status === undefined || je.status === null || je.status === '');
  }

  // Ledger contract: integer hundredths internally. Conversion only at public boundaries.
  const ledgerMoney = value => fromMinor(toMinor(value)) || 0;
  const ledgerLines = entry => Array.isArray(entry?.lines)?entry.lines.filter(Boolean):[];
  const isWipCostAcc = code => /^(621|622|623|627)/.test(code);
  function isClosingEntry(j){
    const lines=ledgerLines(j);
    if(lines.some(l=>String(l.account).trim().startsWith('911')))return true;
    // Older builds marked 154 → 632 as closing. This is a cost of sale.
    return j.isClosing===true && !(lines.some(l=>/^154/.test(l.account))&&lines.some(l=>/^632/.test(l.account)));
  }
  function periodResult(){
    let income=0,expense=0,tax=0,hasClosingInPeriod=false;
    for(const j of state.journalEntries){
      if(!isPostedJE(j)||!isValidIsoDate(j.date)||j.date<state.periodStart||j.date>state.periodEnd)continue;
      if(isClosingEntry(j)){hasClosingInPeriod=true;continue;}
      for(const l of ledgerLines(j)){
        const code=String(l.account).trim(),net=toMinor(l.debit)-toMinor(l.credit);
        if(/^[57]/.test(code))income-=net;
        if(/^[68]/.test(code)&&!isWipCostAcc(code))expense+=net;
        if(/^821/.test(code))tax+=net;
      }
    }
    return {revenue:fromMinor(income),expenses:fromMinor(expense),netProfit:fromMinor(income-expense),
      profitBeforeTax:fromMinor(income-expense+tax),incomeTaxExpense:fromMinor(tax),hasClosingInPeriod};
  }

  function computeAccountBalances(opts) {
    if (!state) loadState();
    const includeAll = !!(opts && opts.includeAllDates);
    const end=opts?.asOf||state.periodEnd;
    const map = new Map();
    state.accounts.forEach((a) => {
      map.set(a.code, {
        code: a.code, name: a.name, group: a.group, level: a.level,
        nature: a.nature, active: a.active !== false,
        openD: toMinor(a.openD), openC: toMinor(a.openC),
        _priorD: 0, _priorC: 0,
        perD: 0, perC: 0, closeD: 0, closeC: 0
      });
    });
    state.journalEntries.forEach((je) => {
      if (!isPostedJE(je)) return;
      const dt = String(je.date || '').trim();
      const isPrior = !includeAll && state.periodStart && dt && dt < state.periodStart;
      const isFuture = !includeAll && end && dt && dt > end;
      if (isFuture || !isValidIsoDate(dt)) return;
      ledgerLines(je).forEach((ln) => {
        const row = map.get(String(ln.account || '').trim());
        if (!row) return;
        const d = toMinor(ln.debit);
        const c = toMinor(ln.credit);
        if (isPrior) {
          row._priorD += d;
          row._priorC += c;
        } else {
          row.perD += d;
          row.perC += c;
        }
      });
    });
    map.forEach((row) => {
      const openNet = (row.openD - row.openC) + (row._priorD - row._priorC);
      const net = openNet + row.perD - row.perC;
      row.openD=fromMinor(Math.max(0,openNet));row.openC=fromMinor(Math.max(0,-openNet));
      row.closeD=fromMinor(Math.max(0,net));row.closeC=fromMinor(Math.max(0,-net));
      row.perD=fromMinor(row.perD);row.perC=fromMinor(row.perC);
      delete row._priorD; delete row._priorC;
    });
    return Array.from(map.values()).sort((a, b) => a.code.localeCompare(b.code));
  }

  // Batch indexes are private to a synchronous import. The same validations apply.
  const journalSignature=j=>[j.date,toMinor(j.totalDebit||0),String(j.desc||'').trim().toLowerCase()].join('|');
  function validateJournalEntry(entry, batch) {
    if (!state) loadState();
    const errors = [];
    const warnings = [];
    if (!entry || typeof entry !== 'object') return { ok: false, errors: ['Bút toán rỗng.'], warnings };
    const dt = String(entry.date || '').trim();
    if (!isValidIsoDate(dt)) {
      errors.push(`Ngày hạch toán (${dt || 'trống'}) không hợp lệ hoặc không tồn tại trên lịch.`);
    } else {
      if (isPeriodLocked(dt)) {
        errors.push(`Kỳ kế toán ${dt.slice(0, 7)} ĐÃ KHÓA — không thể ghi sổ mới hoặc sửa đổi.`);
      }
      if (state.periodStart && state.periodEnd && (dt < state.periodStart || dt > state.periodEnd)) {
        errors.push(`Ngày hạch toán (${dt}) nằm ngoài kỳ kế toán (${state.periodStart} → ${state.periodEnd}).`);
      }
    }
    if (!String(entry.desc || '').trim()) {
      errors.push('Thiếu diễn giải bút toán.');
    }
    const validAmount = v => v == null || v === '' || typeof v === 'number' ||
      (typeof v === 'string' && /^-?\d+(?:\.\d+)?$/.test(v.trim()));
    if (Array.isArray(entry.lines) && entry.lines.some(l => !l || !validAmount(l.debit) || !validAmount(l.credit)))
      return { ok: false, errors: ['Dữ liệu dòng Nợ/Có không hợp lệ.'], warnings };
    const lines = Array.isArray(entry.lines) ? entry.lines.filter((l) => l && (Number(l.debit ?? 0) !== 0 || Number(l.credit ?? 0) !== 0)) : [];
    if (lines.length < 2) {
      errors.push('Bút toán kép phải có ít nhất 2 dòng Nợ/Có có giá trị > 0.');
    }
    let sumDMinor = 0, sumCMinor = 0;
    lines.forEach((ln, idx) => {
      const code = String(ln.account || '').trim();
      const acc = findAccount(code);
      if (!acc) errors.push(`Dòng ${idx + 1}: tài khoản "${code}" không tồn tại trong hệ thống tài khoản.`);
      else if (acc.active === false) errors.push(`Dòng ${idx + 1}: tài khoản "${code}" đang bị khóa/ngừng sử dụng.`);
      else if (state.accounts.some((a) => a && a.code !== code && String(a.code).startsWith(code))) {
        errors.push(`Dòng ${idx + 1}: TK "${code}" là tài khoản tổng hợp (có TK chi tiết) — chỉ ghi sổ vào TK chi tiết để tránh cộng trùng cha/con.`);
      }
      const rawD = ln.debit === '' || ln.debit === null || ln.debit === undefined ? 0 : Number(ln.debit);
      const rawC = ln.credit === '' || ln.credit === null || ln.credit === undefined ? 0 : Number(ln.credit);
      if (!Number.isFinite(rawD) || !Number.isFinite(rawC)) {
        errors.push(`Dòng ${idx + 1}: số tiền Nợ/Có không hợp lệ (${String(ln.debit)} / ${String(ln.credit)}).`);
        return;
      }
      const d = rawD;
      const c = rawC;
      if (d < 0 || c < 0) errors.push(`Dòng ${idx + 1}: số tiền Nợ/Có không được âm.`);
      if (!isSafeMoneyAmount(d) || !isSafeMoneyAmount(c)) {
        errors.push(`Dòng ${idx + 1}: số tiền vượt ngưỡng an toàn (tối đa 90 nghìn tỷ VNĐ / dòng) — cần tách hoặc xác nhận lại.`);
      }
      if (d > 0 && c > 0) errors.push(`Dòng ${idx + 1}: vừa có Nợ vừa có Có trên cùng dòng — tách thành 2 dòng riêng.`);
      if (!Number.isFinite(d) || !Number.isFinite(c)) errors.push(`Dòng ${idx + 1}: số tiền không phải số hữu hạn.`);
      else if (ledgerMoney(d)!==d || ledgerMoney(c)!==c) {
        errors.push(`Dòng ${idx + 1}: số tiền có hơn 2 chữ số thập phân — không tự làm tròn khi ghi sổ.`);
      }
      sumDMinor += toMinor(d);
      sumCMinor += toMinor(c);
    });
    if (!Number.isSafeInteger(sumDMinor) || !Number.isSafeInteger(sumCMinor)) {
      errors.push('Tổng phát sinh vượt giới hạn số nguyên an toàn của JavaScript — không thể ghi sổ.');
    }
    const sumD = fromMinor(sumDMinor);
    const sumC = fromMinor(sumCMinor);
    if (sumDMinor !== sumCMinor) {
      errors.push(`Tổng phát sinh Nợ (${fmt(sumD)}) KHÔNG BẰNG tổng phát sinh Có (${fmt(sumC)}), chênh ${fmt(fromMinor(Math.abs(sumDMinor - sumCMinor)))}.`);
    }
    // Check duplicate journal entry
    const sig = `${dt}|${sumDMinor}|${String(entry.desc || '').trim().toLowerCase()}`;
    const dup = batch?.signatures instanceof Map ? batch.signatures.get(sig) : state.journalEntries.find(j=>!j.voided&&journalSignature(j)===sig);
    if (dup) warnings.push(`Cảnh báo: có thể trùng bút toán ${dup.code || dup.id} (cùng ngày, số tiền và diễn giải).`);
    // Check negative cash fund (TK 111*)
    let cashCreditMinor = 0, cashDebitMinor = 0;
    lines.forEach((ln) => {
      if (String(ln.account || '').trim().startsWith('111')) {
        cashDebitMinor += toMinor(ln.debit || 0);
        cashCreditMinor += toMinor(ln.credit || 0);
      }
    });
    if (cashCreditMinor > cashDebitMinor && !entry.allowNegativeCash) {
      const balRows = computeAccountBalances();
      const balList = Array.isArray(balRows) ? balRows : Object.keys(balRows || {}).map((k) => ({ code: k, ...(balRows[k] || {}) }));
      let curCashMinor = 0;
      balList.forEach((b) => {
        if (String(b && b.code || '').startsWith('111')) {
          curCashMinor += toMinor(Number(b.closeD || 0) - Number(b.closeC || 0));
        }
      });
      // C4 (v10.37): Kiểm tra quỹ tiền mặt lũy kế theo ngày chứng từ (chặn ghi lùi ngày làm âm quỹ)
      let openCashMinor = 0;
      (state.accounts || []).forEach((ac) => {
        if (ac && String(ac.code || '').startsWith('111')) {
          openCashMinor += toMinor((Number(ac.openD) || 0) - (Number(ac.openC) || 0));
        }
      });
      let cashAsOfMinor = openCashMinor;
      const laterCash = new Map();
      (state.journalEntries || []).forEach((je) => {
        if (!isPostedJE(je)) return;
        const jDate = String(je.date || '').trim();
        if (state.periodEnd && jDate > state.periodEnd) return;
        let net = 0;
        for (const ln of je.lines || []) {
          if (String(ln.account || '').trim().startsWith('111'))
            net += toMinor(ln.debit || 0) - toMinor(ln.credit || 0);
        }
        if (jDate <= dt) cashAsOfMinor += net;
        else if (net) laterCash.set(jDate, (laterCash.get(jDate) || 0) + net);
      });
      // Posted rows staged in this import have not reached state yet.
      for(const [day,net] of batch?.cashByDay||[]){
        if(state.periodEnd&&day>state.periodEnd)continue;
        curCashMinor+=net;
        if(day<=dt)cashAsOfMinor+=net;
        else laterCash.set(day,(laterCash.get(day)||0)+net);
      }
      const projectedMinor = curCashMinor + cashDebitMinor - cashCreditMinor;
      const projectedAsOfMinor = cashAsOfMinor + cashDebitMinor - cashCreditMinor;
      if (projectedAsOfMinor < 0) {
        errors.push(`Quỹ tiền mặt (TK 111) tại ngày ${dt} không đủ để chi: tồn đến ngày ${dt} là ${fmt(fromMinor(cashAsOfMinor))}, chi ròng ${fmt(fromMinor(cashCreditMinor - cashDebitMinor))}, sẽ âm ${fmt(fromMinor(-projectedAsOfMinor))}.`);
      } else {
        let running = projectedAsOfMinor;
        for (const day of [...laterCash.keys()].sort()) {
          running += laterCash.get(day);
          if (running < 0) {
            errors.push('Quỹ tiền mặt (TK 111) không đủ để chi: ghi lùi ngày sẽ làm âm ' + fmt(fromMinor(-running)) + ' vào cuối ngày ' + day + '.');
            break;
          }
        }
      }
      if (projectedMinor < 0 && !errors.length) {
        errors.push(`Quỹ tiền mặt (TK 111) không đủ để chi: tồn hiện tại ${fmt(fromMinor(curCashMinor))}, chi ròng ${fmt(fromMinor(cashCreditMinor - cashDebitMinor))}, sẽ âm ${fmt(fromMinor(-projectedMinor))}.`);
      }
    }
    return { ok: errors.length === 0, errors, warnings, totalDebit: sumD, totalCredit: sumC, cleanLines: lines };
  }

  function nextJeCode(prefix) {
    if (!state) loadState();
    let n = state.journalEntries.length + 1;
    let code = prefix + String(n).padStart(4, '0');
    while (state.journalEntries.some((j) => j.code === code)) { n += 1; code = prefix + String(n).padStart(4, '0'); }
    return code;
  }

  function postJournalEntry(entry) {
    return postLinkedEntry(entry, null);
  }

  function sameJournalRequest(saved,entry){
    const shape=x=>JSON.stringify([x.date,String(x.desc||'').trim(),x.voucherId||'',!!x.isClosing,
      (x.lines||[]).filter(l=>Number(l.debit)||Number(l.credit)).map(l=>[String(l.account).trim(),Number(l.debit||0),Number(l.credit||0),String(l.note||'').trim()]),
      Object.entries(x.glInfo||{}).sort()]);
    const valid=v=>v==null||v===''||(['string','number'].includes(typeof v)&&/^\d+(?:\.\d+)?$/.test(String(v).trim())&&Number.isFinite(Number(v)));
    return isPostedJE(saved)&&!saved.reversedById&&(!entry.code||entry.code===saved.code)&&
      Array.isArray(entry.lines)&&entry.lines.every(l=>l&&valid(l.debit)&&valid(l.credit))&&shape(saved)===shape(entry);
  }

  function postLinkedEntry(entry, inventoryRow, link, batch) {
    if (!state) loadState();
    if (entry && typeof entry === 'object') {
      entry = { ...entry, date: String(entry.date || '').trim(), code: String(entry.code || '').trim() };
    }
    if (entry && entry.idempotencyKey) {
      const existing = state.journalEntries.find((j) => j.idempotencyKey === entry.idempotencyKey && !j.voided && (!j.reversedById || !/^(payroll|dep):/.test(entry.idempotencyKey)));
      if(existing&&!sameJournalRequest(existing,entry))
        return {ok:false,errors:['Khóa ghi sổ đã dùng cho nội dung khác hoặc bút toán đã đảo. Kiểm tra bản gốc.'],warnings:[]};
      if (existing) return { ok: true, entry: existing, duplicate: true, warnings: ['Bút toán đã ghi trước đó (chặn ghi trùng).'] };
    }
    if (entry && entry.code && (batch ? batch.codes.has(entry.code) : state.journalEntries.some((j) => String(j.code || '').trim() === entry.code && !j.voided))) {
      return { ok: false, errors: [`Mã bút toán "${entry.code}" đã tồn tại — không ghi trùng mã.`], warnings: [] };
    }
    const v = validateJournalEntry(entry,batch);
    if (!v.ok) return { ok: false, errors: v.errors, warnings: v.warnings };
    const je = {
      id: uid('je'),
      ...(batch&&entry.glRows?{glRows:entry.glRows,glFile:entry.glFile||''}:{}),
      ...(entry.glInfo?{glInfo:{...entry.glInfo}}:{}),
      code: entry.code || nextJeCode('BT-'),
      idempotencyKey: entry.idempotencyKey || '',
      depPlan: Array.isArray(entry.depPlan) ? entry.depPlan : undefined,
      date: entry.date,
      voucherId: entry.voucherId || '',
      desc: String(entry.desc).trim(),
      lines: v.cleanLines.map((l) => ({
        account: String(l.account).trim(),
        debit: fromMinor(toMinor(l.debit)),
        credit: fromMinor(toMinor(l.credit)),
        note: String(l.note || '').trim()
      })),
      totalDebit: v.totalDebit,
      totalCredit: v.totalCredit,
      status: 'posted',
      voided: false,
      isClosing: Boolean(entry.isClosing),
      createdAt: new Date().toISOString()
    };
    const prevLogs = Array.isArray(state.logs) ? state.logs.slice() : [];
    // Link subledgers before the one durable write. Roll back metadata on failure.
    const revert=[];
    if(link?.payroll){
      for(const row of link.payroll){
        const before={...row};
        revert.push(()=>{delete row.periodLabel;delete row.postedAt;delete row.postedJournalId;Object.assign(row,before);});
        Object.assign(row,{periodLabel:state.periodLabel,postedAt:je.createdAt,postedJournalId:je.id});
      }
    }
    if(link?.payment)je.payment=link.payment;
    if(link?.asset){
      const a=link.asset;
      je.disposalRef={id:a.id||a.code,status:a.status};
      const before={...a};
      revert.push(()=>{delete a.status;delete a.disposedAt;delete a.disposal;Object.assign(a,before);});
      Object.assign(a,{status:'disposed',disposedAt:je.createdAt,disposal:{...link.disposal,journalId:je.id}});
      addAccLog('Thanh lý TSCĐ',je.desc+' · '+je.code);
    }
    for(const row of link?.stockRows||[])row.journalId=je.id;
    if (inventoryRow) inventoryRow.journalId = je.id;
    if(batch?.pending){
      batch.pending.push(je);
      if(isPostedJE(je)){
        const cash=batch.cashByDay??=new Map();
        for(const line of je.lines)if(String(line.account).startsWith('111'))
          cash.set(je.date,(cash.get(je.date)||0)+toMinor(line.debit||0)-toMinor(line.credit||0));
      }
    }else state.journalEntries.unshift(je);
    addAccLog('Ghi sổ bút toán', `${je.code}: ${je.desc} (${fmt(je.totalDebit)})`);
    if (!saveState()) {
      revert.forEach(undo=>undo());
      state.journalEntries = state.journalEntries.filter((j) => j.id !== je.id);
      state.logs = prevLogs;
      return { ok: false, errors: ['Không lưu được vào bộ nhớ (đầy). Bút toán đã hoàn tác, chưa ghi sổ.'], warnings: v.warnings };
    }
    return { ok: true, entry: je, warnings: v.warnings };
  }

  function reverseJournalEntry(jeId, reason, actor, revDate) {
    if (!state) loadState();
    const orig = (state.journalEntries || []).find((j) => j.id === jeId || j.code === jeId);
    if (!orig) return { ok: false, error: 'Không tìm thấy bút toán gốc cần đảo.' };
    if (!isPostedJE(orig)) return { ok: false, error: `Chỉ đảo được bút toán đã ghi sổ. Bút toán ${orig.code} đang ở trạng thái "${orig.status || 'nháp'}".` };
    if (orig.reversesId) return { ok: false, error: `Không thể đảo ngược lại chính bút toán đảo (${orig.code}) — hãy lập bút toán điều chỉnh mới nếu cần.` };
    if (orig.voided || orig.reversedById) return { ok: false, error: `Bút toán ${orig.code} đã được đảo/hủy trước đó (${orig.reversedById || 'voided'}).` };
    const cleanReason = String(reason || '').trim();
    if (!cleanReason) return { ok: false, error: 'Bắt buộc nhập lý do đảo bút toán để lưu vết kiểm toán.' };
    const dt = String(revDate || todayISO()).trim();
    if (!isValidIsoDate(dt)) return { ok: false, error: `Ngày đảo bút toán (${dt}) không hợp lệ hoặc không tồn tại trên lịch.` };
    if (isPeriodLocked(dt)) return { ok: false, error: `Kỳ kế toán ${dt.slice(0, 7)} ĐÃ KHÓA — không thể ghi bút toán đảo.` };
    if (dt < orig.date) return { ok: false, error: `Ngày đảo (${dt}) không được trước ngày bút toán gốc (${orig.date}).` };
    if (state.periodStart && state.periodEnd && (dt < state.periodStart || dt > state.periodEnd)) {
      return { ok: false, error: `Ngày đảo (${dt}) nằm ngoài kỳ kế toán (${state.periodStart} → ${state.periodEnd}).` };
    }
    const origD = (orig.lines || []).reduce((a, l) => a + toMinor(l.debit || 0), 0);
    const origC = (orig.lines || []).reduce((a, l) => a + toMinor(l.credit || 0), 0);
    if (!orig.lines || orig.lines.length < 2 || origD !== origC || origD <= 0) {
      return { ok: false, error: `Bút toán gốc ${orig.code} không cân Nợ/Có — không đảo tự động, cần kiểm tra thủ công.` };
    }
    const revLines = (orig.lines || []).map((l) => ({
      account: l.account,
      debit: Number(l.credit) || 0,
      credit: Number(l.debit) || 0,
      note: `Đảo bút toán ${orig.code}: ${cleanReason}`
    }));
    const rev = {
      id: uid('je'),
      code: nextJeCode('BT-DAO-'),
      date: dt,
      voucherId: orig.voucherId || '',
      desc: `[ĐẢO ${orig.code}] ${cleanReason}`,
      lines: revLines,
      totalDebit: orig.totalCredit,
      totalCredit: orig.totalDebit,
      status: 'posted',
      voided: false,
      reversesId: orig.id,
      reason: cleanReason,
      actor: String(actor || 'Người dùng').trim(),
      createdAt: new Date().toISOString()
    };
    const reversalCheck = validateJournalEntry(rev);
    if (!reversalCheck.ok) return {ok:false, error:reversalCheck.errors.join(" ")};
    // Reverse only a uniquely linked, unchanged subledger item. Later movements
    // can change FIFO/average cost or payment balances and require separate review.
    const stock=state.inventoryTxns.filter(x=>x.journalId===orig.id&&!x.reversedById);
    const pay=orig.payment;
    const payItem=pay&&state.arApItems.find(x=>x.id===pay.id);
    const asset=orig.disposalRef&&state.fixedAssets.find(x=>(x.id||x.code)===orig.disposalRef.id);
    const payroll=state.payrollRows.filter(x=>x.postedJournalId===orig.id);
    const linkedError=error=>({ok:false,error:'CẦN XÁC NHẬN · '+error});
    if((stock.length||orig.disposalRef||orig.depPlan?.length||payroll.length||pay)&&
       (isPeriodLocked(orig.date)||dt.slice(0,7)!==orig.date.slice(0,7)))
      return linkedError('Bút toán có sổ chi tiết khác kỳ hoặc kỳ đã khóa. Lập điều chỉnh riêng.');
    const multi=stock.length>1&&stockBatchMatches(stock,state.vouchers.find(v=>v.id===stock[0].scanVoucherId),orig);
    if(stock.length>1&&!multi||(!stock.length&&orig.idempotencyKey?.startsWith('inv:')))
      return linkedError('Không xác định được duy nhất giao dịch kho.');
    if(orig.voucherId&&state.inventoryTxns.some(x=>!x.reversedById&&x.scanVoucherId===orig.voucherId&&x.journalId!==orig.id))
      return linkedError('Đảo giao dịch giá vốn liên quan trước khi đảo doanh thu.');
    for(const movement of stock){
      const active=state.inventoryTxns.filter(x=>x.itemId===movement.itemId&&!x.reversedById);
      if(active.at(-1)!==movement||active.some(x=>x.date>movement.date)||!multi&&!orig.lines.some(l=>/^15[236]/.test(l.account)&&(movement.dir==='IN'?l.debit:l.credit)===movement.amount))
        return linkedError('Kiểm tra các giao dịch kho phát sinh sau và giá vốn trước khi đảo.');
    }
    if(pay){
      const latest=state.journalEntries.find(j=>isPostedJE(j)&&!j.reversedById&&j.payment?.id===pay.id);
      if(!payItem||latest!==orig||Number(payItem.paid)!==pay.after||Math.abs(pay.after-pay.before)!==orig.totalDebit)
        return linkedError('Công nợ đã thay đổi hoặc có lần thanh toán sau.');
    }else if(orig.idempotencyKey?.startsWith('arap:'))return linkedError('Bút toán cũ thiếu dữ liệu đối ứng công nợ.');
    if(orig.disposalRef&&(!asset||asset.disposal?.journalId!==orig.id||asset.status!=='disposed'))
      return linkedError('Hồ sơ tài sản không còn khớp giao dịch thanh lý.');
    if(!orig.disposalRef&&/^Thanh lý TSCĐ /.test(orig.desc))return linkedError('Thiếu liên kết thanh lý tài sản cũ.');
    if(orig.depPlan?.some(dp=>{
      const a=state.fixedAssets.find(x=>x.id===dp.id);
      return !a||a.lastDepMonth!==orig.date.slice(0,7)||a.status==='disposed'||Number(a.accumulated??a.accumDep)<dp.charge;
    }))return linkedError('Kiểm tra kỳ khấu hao mới nhất và tình trạng tài sản.');
    const restore=[];
    for(const movement of stock){movement.reversedById=rev.id;restore.push(()=>{delete movement.reversedById;});}
    if(payItem){payItem.paid=pay.before;restore.push(()=>{payItem.paid=pay.after;});}
    if(asset){
      const before={...asset};
      restore.push(()=>Object.assign(asset,before));
      rev.reversedDisposal=asset.disposal;
      delete asset.disposedAt;delete asset.disposal;
      if(orig.disposalRef.status===undefined)delete asset.status;else asset.status=orig.disposalRef.status;
    }
    for(const row of payroll){
      const before={...row};restore.push(()=>Object.assign(row,before));
      delete row.postedAt;delete row.postedJournalId;
    }
    const _faSnaps = [];
    if (Array.isArray(orig.depPlan) && orig.depPlan.length && Array.isArray(state.fixedAssets)) {
      orig.depPlan.forEach((dp) => {
        const a = state.fixedAssets.find((x) => x && x.id === dp.id);
        if (!a) return;
        _faSnaps.push({ a, accumulated: a.accumulated, accumDep: a.accumDep, lastDepMonth: a.lastDepMonth });
        const nextAcc = Math.max(0, Math.round((Number(a.accumulated !== undefined ? a.accumulated : a.accumDep) || 0) - (Number(dp.charge) || 0)));
        a.accumulated = nextAcc;
        a.accumDep = nextAcc;
        a.lastDepMonth = dp.prevLastDepMonth || '';
      });
    }
    orig.reversedById = rev.id;
    orig.reversalReason = cleanReason;
    const prevLogs = Array.isArray(state.logs) ? state.logs.slice() : [];
    state.journalEntries.unshift(rev);
    addAccLog('Đảo bút toán (Storno)', `${rev.code} đảo ${orig.code} bởi ${rev.actor} • Lý do: ${cleanReason}`);
    if (!saveState()) {
      state.journalEntries = state.journalEntries.filter((j) => j.id !== rev.id);
      restore.forEach(undo=>undo());
      delete orig.reversedById; delete orig.reversalReason;
      _faSnaps.forEach((sn) => { sn.a.accumulated = sn.accumulated; sn.a.accumDep = sn.accumDep; sn.a.lastDepMonth = sn.lastDepMonth; });
      state.logs = prevLogs;
      return { ok: false, error: 'Không lưu được vào bộ nhớ (đầy). Đảo bút toán đã hoàn tác.' };
    }
    return { ok: true, reversal: rev, original: orig };
  }

  // Stage only the collections touched by voucher + journal. No async callbacks during staging.
  function postScanVoucher(input, entry) {
    if(!state)loadState();
    const fail=msg=>({ok:false,errors:[msg]});
    if(!ledgerIsCurrent()||state.recoveryNotice)return fail('Sổ đã thay đổi hoặc lỗi. Tải lại đúng công ty.');
    if(!input||!Array.isArray(entry?.lines)||entry.lines.some(x=>!x))return fail('Thiếu dữ liệu hoặc dòng định khoản.');
    if(!/^smartscan:.+/.test(input.sourceRef)||!entry.idempotencyKey||entry.date!==input.postDate)
      return fail('Thiếu tham chiếu hoặc sai ngày ghi sổ.');
    const prior=state;
    const old=prior.vouchers.filter(x=>!x.voided&&x.sourceRef===input.sourceRef);
    if(old.length>1)return fail('Nhiều chứng từ cùng nguồn. CẦN XÁC NHẬN.');
    const v=old[0];
    const linked=v?prior.journalEntries.filter(j=>j.voucherId===v.id&&!j.voided):[];
    const clash=prior.journalEntries.find(j=>!j.voided&&j.idempotencyKey===entry.idempotencyKey);
    if(clash||linked.length){
      const j=linked[0];
      const signature=lines=>JSON.stringify(lines.map(l=>[l.account,l.debit,l.credit]).sort());
      const keys=['docNo','docDate','postDate','type','amount','vatRate','sellerMst','buyerMst','series','party','paymentMethod','debitAcc','creditAcc','amountExVat','vatAmount'];
      if(linked.length!==1||clash!==j||!isPostedJE(j)||j.reversedById||j.date!==entry.date||
        signature(j.lines)!==signature(entry.lines)||keys.some(k=>String(v[k]??'')!==String(input[k]??'')))
        return fail('Đã có bút toán khác dữ liệu hoặc khác nguồn. Giữ nguyên chứng từ, kiểm tra trước khi điều chỉnh.');
      return {ok:true,duplicate:true,voucher:v,entry:j};
    }
    const check=validateJournalEntry(entry);
    if(!check.ok)return check;
    if(check.totalDebit!==input.amount)return fail('Tổng Nợ khác tổng chứng từ. Kiểm tra lại định khoản.');
    if(input.amountExVat!=null&&input.vatAmount!=null&&input.amountExVat+input.vatAmount!==input.amount)
      return fail('Tiền hàng cộng VAT khác tổng thanh toán.');
    const vatSide=input.type==='Hóa đơn đầu vào'?'133':input.type==='Hóa đơn đầu ra'?'3331':'';
    if(vatSide&&input.vatAmount!=null){
      const vatPosted=entry.lines.filter(l=>String(l.account).startsWith(vatSide)).reduce((n,l)=>n+Math.round(100*((l.debit||0)-(l.credit||0))),0);
      if(vatPosted!==(vatSide==='133'?1:-1)*Math.round(input.vatAmount*100))
        return fail('VAT khác TK '+vatSide+'. Xác nhận điều kiện khấu trừ và xử lý riêng trước khi ghi sổ.');
    }
    const draft={...prior,logs:prior.logs.slice(),journalEntries:prior.journalEntries.slice(),
      vouchers:prior.vouchers.map(x=>x===v?{...x,history:(x.history||[]).slice()}:x)};
    let vr,jr;
    state=draft;
    stagingScan=true;
    try {
      vr=v?updateVoucher(v.id,input,{action:'Cập nhật từ Smart Scan'}):addVoucher(input);
      if(!vr.ok)return vr;
      jr=postJournalEntry({...entry,voucherId:vr.voucher.id});
      if(!jr.ok)return jr;
    } finally {
      stagingScan=false;
      state=prior;
    }
    const previous={vouchers:prior.vouchers,journalEntries:prior.journalEntries,logs:prior.logs};
    Object.assign(prior,{vouchers:draft.vouchers,journalEntries:draft.journalEntries,logs:draft.logs});
    if(!saveState()){
      Object.assign(prior,previous);
      return fail('Chưa lưu chứng từ và bút toán. Kiểm tra dung lượng và tải lại sổ.');
    }
    return {...jr,voucher:vr.voucher};
  }

  function voucherParty(v) {
    return String(v.sellerMst || v.taxCode || v.party || v.partner || '').normalize('NFC').toLowerCase().replace(/[\s.\-]/g,'');
  }
  function voucherIdentity(v) {
    const party = voucherParty(v);
    const series = String(v.series || v.docSerial || '').toLowerCase().replace(/[\s-]/g,'').replace(/^[12](?=[a-z]\d{2}[a-z])/,'');
    return JSON.stringify([v.type,party,series,AuditInput.invoiceKey(v.docNo || v.code),String(v.docDate).slice(0,4)]);
  }
  function addVoucher(v) {
    if (!state) loadState();
    v = v || {};
    // Chuẩn hóa alias từ Smart Scan / module khác
    if (!v.debitAcc && v.debitAccount) v = Object.assign({}, v, { debitAcc: v.debitAccount });
    if (!v.creditAcc && v.creditAccount) v = Object.assign({}, v, { creditAcc: v.creditAccount });
    if (!v.postDate && v.postingDate) v = Object.assign({}, v, { postDate: v.postingDate });
    if (v.sourceRef) {
      const existing = state.vouchers.find((x) => x.sourceRef === v.sourceRef && !x.voided);
      if(existing){
        const shape=x=>JSON.stringify([String(x.docNo||'').trim(),x.docDate,x.postDate||x.docDate,x.type,
          String(x.party||'').trim(),Number(x.amount),Number(x.vatRate||0),String(x.series||x.docSerial||'').trim(),
          String(x.debitAcc||'').trim(),String(x.creditAcc||'').trim(),String(x.paymentMethod||x.payMethod||x.paymentType||'').trim()]);
        if(shape(existing)!==shape(v)||['sellerMst','buyerMst','vatAmount','amountExVat','amountIncludesVat','vatIncluded'].some(k=>v[k]!=null&&String(v[k]).trim()!==String(existing[k])))
          return {ok:false,errors:['Cùng nguồn chứng từ nhưng dữ liệu khác. Kiểm tra bản đã lưu.'],warnings:[]};
      }
      if (existing) return { ok: true, voucher: existing, duplicate: true, warnings: ['Chứng từ đã lưu trước đó (chặn trùng).'] };
    }
    const warnings = [];
    const errors = [];
    if (!String(v.docNo || '').trim()) errors.push('Thiếu mã/số chứng từ.');
    if (!isValidIsoDate(v.docDate)) errors.push(`Ngày chứng từ (${v.docDate || 'trống'}) không hợp lệ hoặc không tồn tại trên lịch.`);
    const pDate = String(v.postDate || v.docDate || '');
    if (pDate && !isValidIsoDate(pDate)) errors.push(`Ngày hạch toán chứng từ (${pDate}) không hợp lệ hoặc không tồn tại trên lịch.`);
    const today = AuditInput.localDateISO();
    if (isValidIsoDate(v.docDate) && v.docDate > today) errors.push('Ngày chứng từ vượt ngày hiện tại tại Việt Nam.');
    if (isValidIsoDate(pDate) && pDate > today) errors.push('Ngày hạch toán vượt ngày hiện tại tại Việt Nam.');
    if (pDate && isPeriodLocked(pDate)) errors.push(`Kỳ kế toán ${pDate.slice(0, 7)} ĐÃ KHÓA — không thể thêm chứng từ vào kỳ này.`);
    if (isValidIsoDate(v.docDate) && isPeriodLocked(v.docDate) && pDate && !isPeriodLocked(pDate)) {
      warnings.push(`Chứng từ thuộc kỳ ${String(v.docDate).slice(0, 7)} đã khóa nhưng hạch toán ngày ${pDate} — kiểm tra kỳ ghi nhận chi phí/doanh thu và kê khai thuế.`);
    }
    if (!String(v.type || '').trim()) errors.push('Chưa chọn loại chứng từ.');
    const invalidVat = vatDataError(v);
    const amt = Number(v.amount) || 0;
    if (!Number.isFinite(amt) || amt <= 0) errors.push('Số tiền chứng từ phải là số hữu hạn > 0.');
    else if (!isSafeMoneyAmount(amt)) errors.push('Số tiền chứng từ vượt ngưỡng an toàn (tối đa 90 nghìn tỷ VNĐ).');
    else if (!Number.isInteger(amt)) errors.push('Số tiền chứng từ (VNĐ) phải là số nguyên đồng — không tự làm tròn.');
    const vatR = (vatCategory(v)||v.vatRate === '' || v.vatRate === null || v.vatRate === undefined) ? 0 : Number(v.vatRate);
    if (!Number.isFinite(vatR) || vatR < 0 || vatR > 100) errors.push(`Thuế suất GTGT (${v.vatRate}) không hợp lệ — phải từ 0% đến 100%.`);
    else if (![0, 5, 8, 10].includes(vatR)) warnings.push(`Thuế suất GTGT ${vatR}% không thuộc mức phổ thông (0%, 5%, 8%, 10%) — sẽ không được tự động khấu trừ, cần kiểm tra hóa đơn gốc.`);
    // Outside the configured period, the rate needs documentary verification.
    const _isAdj2026 = Boolean(
      v.isAdjustmentFor2026 ||
      Number(v.adjustForYear) === 2026 ||
      (v.originalDate && isValidIsoDate(v.originalDate) && String(v.originalDate) <= ((typeof AuditInput!=='undefined'&&AuditInput.taxRules)?AuditInput.taxRules.vat8End:'2026-12-31'))
    );
    if (vatR === 8 && isValidIsoDate(v.docDate) && ((typeof AuditInput!=='undefined'&&AuditInput.isVat8Transition)?AuditInput.isVat8Transition(v.docDate):(String(v.docDate) >= '2026-12-25' && String(v.docDate) <= '2026-12-31'))) {
      warnings.push('CẢNH BÁO GIAO THỜI · Thuế suất GTGT 8% · NQ 204/2025/QH15 và Điều 1, khoản 1 Điều 2 NĐ 174/2025/NĐ-CP giảm 2% đến hết 31/12/2026; từ 01/01/2027 các nhóm này quay lại 10% theo Luật Thuế GTGT 2024. Kiểm tra ngày giao dịch, điều chỉnh và văn bản mới trước khi xác định thuế suất.');
    }
    if (vatR === 8 && isValidIsoDate(v.docDate) && String(v.docDate) >= '2027-01-01') {
      if (_isAdj2026) {
        warnings.push('Hóa đơn ngày từ 01/01/2027 áp dụng 8% theo diện điều chỉnh/thay thế cho giao dịch năm 2026 — lưu hồ sơ gốc kèm theo.');
      } else if (v.confirmExpired8Pct === true) {
        warnings.push('CẢNH BÁO GIAO THỜI · Thuế suất GTGT 8% · NQ 204/2025/QH15 và Điều 1, khoản 1 Điều 2 NĐ 174/2025/NĐ-CP giảm 2% đến hết 31/12/2026; từ 01/01/2027 các nhóm này quay lại 10% theo Luật Thuế GTGT 2024. Kiểm tra ngày giao dịch, điều chỉnh và văn bản mới trước khi xác định thuế suất.');
      } else {
        errors.push('CẦN XÁC NHẬN · Thuế suất GTGT 8% · NQ 204/2025/QH15 và Điều 1, khoản 1 Điều 2 NĐ 174/2025/NĐ-CP giảm 2% đến hết 31/12/2026; từ 01/01/2027 các nhóm này quay lại 10% theo Luật Thuế GTGT 2024. Kiểm tra ngày giao dịch, điều chỉnh và văn bản mới trước khi xác định thuế suất.');
      }
    }
    if (!String(v.party || '').trim() && String(v.type).trim()==='Hóa đơn đầu vào') errors.push('Hóa đơn đầu vào phải có tên người bán.');
    else if (!String(v.party || '').trim()) warnings.push('Thiếu đối tượng liên quan (khách hàng/NCC).');
    const _normMst = (x) => String(x || '').replace(/[\s.]/g, '').trim();
    const _sellerMst = _normMst(v.sellerMst || v.taxCode || '');
    const _buyerMst = _normMst(v.buyerMst || '');
    const _mstChecksumOk = (m) => { const s = String(m || '').replace(/\D/g, '').slice(0, 10); if (!/^\d{10}$/.test(s)) return false; const w = [31,29,23,19,17,13,7,5,3]; let sum = 0; for (let i = 0; i < 9; i++) sum += Number(s[i]) * w[i]; return (10 - (sum % 11)) % 10 === Number(s[9]); };
    if (_sellerMst && !/^\d{10}(-\d{3})?$/.test(_sellerMst)) errors.push(`MST người bán (${v.sellerMst || v.taxCode}) sai định dạng — phải gồm 10 số, hoặc 10 số-3 số chi nhánh.`);
    else if (_sellerMst && !_mstChecksumOk(_sellerMst)) warnings.push(`MST người bán ${_sellerMst} không khớp số kiểm tra — đối chiếu lại hóa đơn gốc.`);
    if (_buyerMst && !/^\d{10}(-\d{3})?$/.test(_buyerMst)) errors.push(`MST người mua (${v.buyerMst}) sai định dạng — phải gồm 10 số, hoặc 10 số-3 số chi nhánh.`);
    else if (_buyerMst && !_mstChecksumOk(_buyerMst)) warnings.push(`MST người mua ${_buyerMst} không khớp số kiểm tra — đối chiếu lại hóa đơn gốc.`);
    if (_sellerMst && _buyerMst && _sellerMst === _buyerMst) warnings.push('MST người bán trùng MST người mua — kiểm tra lại hướng hóa đơn.');
    const _moneyField = (x, label) => {
      if (x === undefined || x === null || x === '') return undefined;
      const n = Number(x);
      if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n) || !isSafeMoneyAmount(n)) { errors.push(`${label} phải là số nguyên VNĐ >= 0.`); return undefined; }
      return n;
    };
    const _amountExVat = _moneyField(v.amountExVat, 'Tiền chưa VAT');
    const _vatAmount = _moneyField(v.vatAmount, 'Tiền thuế GTGT');
    if(_vatAmount>amt)errors.push('Thuế GTGT vượt số tiền chứng từ.');
    const _vatReason = String(v.vatMismatchReason || '').trim();
    if (_amountExVat !== undefined && _vatAmount !== undefined && (_amountExVat + (v.vatIncluded===false||v.amountIncludesVat===false?0:_vatAmount)) !== amt) {
      const msg = `Tiền chưa VAT + tiền VAT lệch tổng chứng từ ${fmt(Math.abs((_amountExVat + (v.vatIncluded===false||v.amountIncludesVat===false?0:_vatAmount)) - amt))} — kiểm tra chiết khấu/phí/OCR.`;
      if (_vatReason) warnings.push(msg + ` (Lý do ngoại lệ: ${_vatReason})`);
      else errors.push(msg + ' (AP-23: nhập vatMismatchReason nếu có chiết khấu/phí hợp lệ.)');
    }
    if (_amountExVat !== undefined && _vatAmount !== undefined && vatR >= 0 && Math.abs(Math.round((_amountExVat * vatR) / 100) - _vatAmount) > 0) {
      const msg2 = 'Tiền VAT không khớp tiền chưa VAT × thuế suất — kiểm tra thuế suất/giá trị chịu thuế.';
      if (_vatReason) warnings.push(msg2 + ` (Lý do ngoại lệ: ${_vatReason})`);
      else errors.push(msg2 + ' (AP-23: nhập vatMismatchReason nếu có ngoại lệ.)');
    }
    const dAcc = String(v.debitAcc || '').trim();
    const cAcc = String(v.creditAcc || '').trim();
    if (dAcc && cAcc && dAcc === cAcc) errors.push(`TK Nợ và TK Có trùng nhau (${dAcc}) — định khoản không hợp lệ.`);
    [['Nợ', dAcc], ['Có', cAcc]].forEach(([side, code]) => {
      if (!code) return;
      const acc = findAccount(code);
      if (!acc) errors.push(`TK ${side} "${code}" không tồn tại trong hệ thống tài khoản.`);
      else if (acc.active === false) errors.push(`TK ${side} "${code}" đang bị khóa/ngừng sử dụng.`);
      else if (state.accounts.some((a) => a && a.code !== code && String(a.code).startsWith(code))) {
        errors.push(`TK ${side} "${code}" là TK tổng hợp — chọn TK chi tiết.`);
      }
    });
    const identity=voucherIdentity({...v,sellerMst:_sellerMst});
    const dup=state.vouchers.find(x=>!x.voided && voucherIdentity(x)===identity);
    if (invalidVat && !errors.length) errors.push(invalidVat);
    if (dup && (v.rejectDuplicate === true || /^Hóa đơn /.test(v.type))) errors.push('Trùng số chứng từ cùng đối tác, ký hiệu và năm. Kiểm tra bản đã lưu trước khi nhập lại.');
    if (dup) warnings.push(`Cảnh báo trùng số chứng từ với ${dup.docNo} (${dup.docDate}).`);
    if (errors.length) return { ok: false, errors, warnings };
    const rec = {
      id: uid('vc'),
      docNo: String(v.docNo).trim(),
      docDate: String(v.docDate),
      postDate: String(v.postDate || v.docDate),
      type: String(v.type),
      issuer: String(v.issuer || '').trim(),
      party: String(v.party || '').trim(),
      amount: amt,
      vatRate: vatR,
      ...(vatCategory(v)?{vatCode:vatCategory(v)}:{}),
      ...(typeof v.vatIncluded === 'boolean' ? { vatIncluded: v.vatIncluded } : {}),
      ...(typeof v.amountIncludesVat === 'boolean' ? { amountIncludesVat: v.amountIncludesVat } : {}),
      sourceRef: String(v.sourceRef || ''),
      ...(v.stockRequired?{stockRequired:true,stockLines:v.stockLines||[]}:{}),
      debitAcc: String(v.debitAcc || '').trim(),
      creditAcc: String(v.creditAcc || '').trim(),
      desc: String(v.desc || '').trim(),
      attachment: String(v.attachment || '').trim(),
      sellerMst: _sellerMst,
      buyerMst: _buyerMst,
      series: String(v.series || v.docSerial || '').trim(),
      paymentMethod: String(v.paymentMethod || v.payMethod || v.paymentType || '').trim(),
      ...(_vatReason?{vatMismatchReason:_vatReason}:{}),
      amountExVat: _amountExVat,
      vatAmount: _vatAmount,
      enteredBy: String(v.enteredBy || 'Kế toán viên'),
      status: v.status || 'Chờ kiểm tra',
      voided: false,
      createdAt: new Date().toISOString(),
      history: [{ at: new Date().toISOString(), action: 'Tạo mới', note: warnings.length ? warnings.join(' | ') : 'Đầy đủ cơ bản' }]
    };
    state.vouchers.unshift(rec);
    addAccLog('Thêm chứng từ', `${rec.docNo} (${rec.type}) • ${fmt(rec.amount)}`);
    if (!saveState()) {
      state.vouchers = state.vouchers.filter((x) => x.id !== rec.id);
      return { ok: false, errors: ['Không lưu được vào bộ nhớ (đầy). Chứng từ chưa được lưu.'], warnings };
    }
    return { ok: true, voucher: rec, warnings };
  }

  function updateVoucher(id, patch, opts) {
    if (!state) loadState();
    const o = opts && typeof opts === 'object' ? opts : {};
    const v = (state.vouchers || []).find((x) => x && x.id === id);
    if (!v) return { ok: false, errors: ['Không tìm thấy chứng từ cần cập nhật.'] };
    if (v.voided) return { ok: false, errors: ['Chứng từ đã hủy — không thể chỉnh sửa.'] };
    const p = patch && typeof patch === 'object' ? patch : {};
    const _linkedPosted = (state.journalEntries || []).find((j) => isPostedJE(j) && !j.reversedById && j.voucherId === v.id);
    if (_linkedPosted && ['party','sellerMst','buyerMst','series','paymentMethod','amountExVat','vatAmount','docNo','amount', 'docDate', 'postDate', 'debitAcc', 'creditAcc', 'vatRate', 'type'].some((k) => p[k] !== undefined && String(p[k])!==String(v[k]??''))) {
      return { ok: false, errors: [`Chứng từ đã ghi sổ (${_linkedPosted.code || _linkedPosted.id}) — hãy đảo bút toán trước khi sửa số tiền, ngày, thuế suất hoặc tài khoản.`] };
    }
    const _curEffDate = String(v.postDate || v.docDate || '').trim();
    if (_curEffDate && isPeriodLocked(_curEffDate)) {
      return { ok: false, errors: [`Kỳ kế toán ${_curEffDate.slice(0, 7)} ĐÃ KHÓA — không thể sửa chứng từ.`] };
    }
    const errors = [];
    const warnings = [];
    const _normMst = (x) => String(x || '').replace(/[\s.]/g, '').trim();
    const _mstChecksumOk = (m) => { const s = String(m || '').replace(/\D/g, '').slice(0, 10); if (!/^\d{10}$/.test(s)) return false; const w = [31,29,23,19,17,13,7,5,3]; let sum = 0; for (let i = 0; i < 9; i++) sum += Number(s[i]) * w[i]; return (10 - (sum % 11)) % 10 === Number(s[9]); };
    if (['amount','vatRate','amountExVat','vatAmount','vatIncluded','amountIncludesVat'].some(k=>p[k]!==undefined)) {
      const check = {...v};
      for(const k of ['amount','vatRate','amountExVat','vatAmount']) if(p[k]!==undefined)check[k]=p[k];
      for(const k of ['vatIncluded','amountIncludesVat']) if(p[k]!==undefined&&p[k]!==v[k])
        errors.push('Không thể đổi cách tính giá gồm VAT khi sửa chứng từ. Đối chiếu lại chứng từ gốc.');
      if (p.amount!==undefined&&Number(p.amount)!==Number(v.amount)||p.vatRate!==undefined&&Number(p.vatRate)!==Number(v.vatRate)) {
        for(const k of ['amountExVat','vatAmount']) if(p[k]===undefined)delete check[k];
      }
      check.vatMismatchReason=p.vatMismatchReason;
      if(p.vatRate!==undefined&&(Number(p.vatRate)!==0||vatCategory(p)))delete check.vatCode;
      const invalidVat=vatDataError(check);
      if(invalidVat)errors.push(invalidVat);
    }
    const next = Object.assign({}, v);
    if (p.sellerMst !== undefined) {
      const m = _normMst(p.sellerMst);
      if (m && !/^\d{10}(-\d{3})?$/.test(m)) errors.push(`MST người bán (${p.sellerMst}) sai định dạng — phải gồm 10 số, hoặc 10 số-3 số chi nhánh.`);
      else if (m && !_mstChecksumOk(m)) warnings.push(`MST người bán ${m} không khớp số kiểm tra.`);
      next.sellerMst = m;
    }
    if (p.buyerMst !== undefined) {
      const m = _normMst(p.buyerMst);
      if (m && !/^\d{10}(-\d{3})?$/.test(m)) errors.push(`MST người mua (${p.buyerMst}) sai định dạng — phải gồm 10 số, hoặc 10 số-3 số chi nhánh.`);
      else if (m && !_mstChecksumOk(m)) warnings.push(`MST người mua ${m} không khớp số kiểm tra.`);
      next.buyerMst = m;
    }
    const _chkMoney = (val, label) => {
      if (val === undefined || val === null || val === '') return undefined;
      const n = Number(val);
      if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n) || !isSafeMoneyAmount(n)) { errors.push(`${label} phải là số nguyên VNĐ >= 0.`); return undefined; }
      return n;
    };
    if (p.amountExVat !== undefined) next.amountExVat = _chkMoney(p.amountExVat, 'Tiền chưa VAT');
    if (p.vatAmount !== undefined) next.vatAmount = _chkMoney(p.vatAmount, 'Tiền thuế GTGT');
    // BUG-VAT-STALE (v10.34): khi sửa amount hoặc vatRate mà không truyền vatAmount/amountExVat mới,
    // phải xóa giá trị cũ đã cache để computeTaxSummary() tính lại đúng theo số tiền/thuế suất mới.
    const changedMoney = !o.metaOnly && (p.amount !== undefined && Number(p.amount)!==Number(v.amount) || p.vatRate !== undefined && Number(p.vatRate)!==Number(v.vatRate));
    if (changedMoney) {
      if (p.vatAmount === undefined) delete next.vatAmount;
      if (p.amountExVat === undefined) delete next.amountExVat;
    }
    ['party', 'desc', 'series', 'paymentMethod'].forEach((k) => {
      if (p[k] !== undefined) next[k] = String(p[k] || '').trim();
    });
    if (!o.metaOnly) {
      if (p.amount !== undefined) {
        const a = Number(p.amount);
        if (!Number.isFinite(a) || a <= 0 || !Number.isInteger(a) || !isSafeMoneyAmount(a)) errors.push('Số tiền chứng từ phải là số nguyên VNĐ > 0.');
        else next.amount = a;
      }
      if (p.docDate !== undefined) {
        if (!isValidIsoDate(p.docDate)) errors.push(`Ngày chứng từ (${p.docDate}) không hợp lệ.`);
        else next.docDate = p.docDate;
      }
      if(p.postDate!==undefined){
        if(!isValidIsoDate(p.postDate))errors.push('Ngày hạch toán không hợp lệ.');
        else next.postDate=p.postDate;
      }
      if (p.docNo !== undefined) {
        const dn = String(p.docNo || '').trim();
        if (!dn) errors.push('Thiếu mã/số chứng từ.');
        else next.docNo = dn;
      }
      if (p.type !== undefined) next.type = String(p.type || next.type);
      if (p.vatRate !== undefined) {
        const r = vatCategory(p)?0:Number(p.vatRate);
        if(vatCategory(p))next.vatCode=vatCategory(p);
        else if(r!==0)delete next.vatCode;
        if (!Number.isFinite(r) || r < 0 || r > 100) errors.push('Thuế suất GTGT không hợp lệ (0–100%).');
        else next.vatRate = r;
      }
      if (p.debitAcc !== undefined) next.debitAcc = String(p.debitAcc || '').trim();
      if (p.creditAcc !== undefined) next.creditAcc = String(p.creditAcc || '').trim();
      const _nextEffDate = String(next.postDate || next.docDate || '').trim();
      if (_nextEffDate && isPeriodLocked(_nextEffDate)) {
        errors.push(`Kỳ kế toán ${_nextEffDate.slice(0, 7)} ĐÃ KHÓA — không thể chuyển chứng từ vào kỳ này.`);
      }
      if (next.debitAcc && next.creditAcc && next.debitAcc === next.creditAcc) {
        errors.push(`TK Nợ và TK Có trùng nhau (${next.debitAcc}) — định khoản không hợp lệ.`);
      }
      [['Nợ', next.debitAcc], ['Có', next.creditAcc]].forEach(([side, code]) => {
        if (!code) return;
        const acc = findAccount(code);
        if (!acc) errors.push(`TK ${side} "${code}" không tồn tại trong hệ thống tài khoản.`);
        else if (acc.active === false) errors.push(`TK ${side} "${code}" đang bị khóa/ngừng sử dụng.`);
        else if (state.accounts.some((a) => a && a.code !== code && String(a.code).startsWith(code))) {
          errors.push(`TK ${side} "${code}" là TK tổng hợp — chọn TK chi tiết.`);
        }
      });
    }
    if(o.metaOnly && ['vatAmount','amountExVat'].some(k=>p[k]!==undefined&&String(p[k])!==String(v[k]??'')))
      errors.push('Không thay đổi số tiền bằng cập nhật thông tin phụ.');
    if(!o.metaOnly&&next.vatRate===8&&next.docDate>='2027-01-01'&&(next.docDate!==v.docDate||next.vatRate!==v.vatRate)&&p.confirmExpired8Pct!==true)
      errors.push('CẦN XÁC NHẬN · Thuế suất GTGT 8% · NQ 204/2025/QH15 và Điều 1, khoản 1 Điều 2 NĐ 174/2025/NĐ-CP giảm 2% đến hết 31/12/2026; từ 01/01/2027 các nhóm này quay lại 10% theo Luật Thuế GTGT 2024. Kiểm tra ngày giao dịch, điều chỉnh và văn bản mới trước khi xác định thuế suất.');
    if(!o.metaOnly&&next.amountExVat!=null&&next.vatAmount!=null&&next.vatRate!=null&&
      Math.round(next.amountExVat*next.vatRate/100)!==next.vatAmount&&!String(p.vatMismatchReason||'').trim())
      errors.push('Tiền thuế không khớp. Đối chiếu từng dòng và căn cứ điều chỉnh.');
    if (!o.metaOnly && next.vatAmount !== undefined && next.amount !== undefined && next.vatAmount > next.amount) {
      errors.push('Tiền thuế GTGT không được lớn hơn tổng số tiền chứng từ.');
    }
    if (!o.metaOnly && next.amountExVat !== undefined && next.vatAmount !== undefined && next.amount !== undefined) {
      if (next.amountExVat + (next.vatIncluded===false||next.amountIncludesVat===false?0:next.vatAmount)!==next.amount) {
        errors.push(`Tiền chưa VAT (${fmt(next.amountExVat)}) + thuế GTGT (${fmt(next.vatAmount)}) không khớp tổng tiền (${fmt(next.amount)}).`);
      }
    }
    if (errors.length) return { ok: false, errors, warnings };
    const _normDocNoU = (s) => { const c = String(s || '').trim().toLowerCase().replace(/\s+/g, ''); return /^\d+$/.test(c) ? c.replace(/^0+(?=\d)/, '') : c; };
    const _normSerU = (s) => String(s || '').trim().toLowerCase().replace(/[\s-]/g, '').replace(/^[12](?=[a-z]\d{2}[a-z])/i, '');
    const _normPtyU = (s) => String(s || '').trim().toLowerCase().replace(/[\s.\-]/g, '');
    const _dkU = (x) => [String(x.type || ''), _normPtyU(x.sellerMst || x.taxCode || x.party || ''), _normSerU(x.series || x.docSerial || ''), _normDocNoU(x.docNo || x.code || ''), String(x.docDate || '').slice(0, 4)].join('|');
    const _dupOther = (state.vouchers || []).find((x) => x && !x.voided && x.id !== v.id && _dkU(x) === _dkU(next));
    if (_dupOther) warnings.push(`Cảnh báo trùng số chứng từ với ${_dupOther.docNo || _dupOther.code} (${_dupOther.docDate}).`);
    if(!o.metaOnly&&p.vatMismatchReason!==undefined)next.vatMismatchReason=String(p.vatMismatchReason).trim();
    const snap = Object.assign({}, v);
    Object.assign(v, next, { id: snap.id, createdAt: snap.createdAt, updatedAt: new Date().toISOString() });
    if (changedMoney) {
      if (p.vatAmount === undefined) delete v.vatAmount;
      if (p.amountExVat === undefined) delete v.amountExVat;
    }
    v.history=Array.isArray(snap.history)?snap.history.slice():[];
    const changes={};
    for(const key of ['docNo','docDate','postDate','type','party','series','amount','amountExVat','vatAmount','vatRate','paymentMethod','debitAcc','creditAcc','sellerMst','buyerMst','desc','vatMismatchReason']){
      if(snap[key]!==v[key])changes[key]={before:snap[key]??null,after:v[key]??null};
    }
    const actor=global.getCloudSession?.()?.user;
    v.history.push({ changes, actor:actor?.username||actor?.id||'Cục bộ', at: new Date().toISOString(), action: o.action || 'Cập nhật chứng từ', note: o.note || (warnings.length ? warnings.join(' | ') : 'Đã kiểm tra hợp lệ') });
    if (!saveState()) {
      for(const key of Object.keys(v))if(!Object.hasOwn(snap,key))delete v[key];
      Object.assign(v, snap);
      return { ok: false, errors: ['Không lưu được thay đổi chứng từ vào bộ nhớ.'], warnings };
    }
    return { ok: true, voucher: v, warnings };
  }

  // Date and signed amount only identify candidates. A reference must be
  // unique on both sides and the normalized descriptions must agree.
  function reconcileBank(statementRows, options={}) {
    if (!state) loadState();
    const ledger = state.journalEntries.filter(isPostedJE)
      .flatMap(j=>(j.lines||[]).filter(l=>String(l.account).startsWith('112')).map(l=>({
        id:j.id,code:j.code,date:j.date,desc:j.desc,reversed:!!(j.reversedById||j.reversesId),
        amount:Number(l.debit||0)-Number(l.credit||0)
      })));
    const norm=x=>String(x??'').normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase();
    const valid=x=>x && isValidIsoDate(x.date) && ['string','number'].includes(typeof x.amount) &&
      /^-?\d+(?:\.\d{1,2})?$/.test(String(x.amount)) && Number.isSafeInteger(toMinor(x.amount)) && toMinor(x.amount)!==0;
    const key=(date,amount)=>date+'|'+toMinor(amount);
    const count=(map,k)=>map.set(k,(map.get(k)||0)+1);
    const codes=new Map(),refs=new Map(),index=new Map(),direct=new Set();
    for(const l of ledger){
      count(codes,norm(l.code));
      if(!valid(l))continue;
      const k=key(l.date,l.amount);
      if(!index.has(k))index.set(k,[]);
      index.get(k).push(l);
    }
    const exact=[],partial=[],ambiguous=[],bankOnly=[],dupBank=[],invalidRows=[];
    const used=new Set(),seen=new Set(),sameDay=[],other=[];
    for(const r of statementRows||[]){
      if(!valid(r)){invalidRows.push(r);continue;}
      const k=key(r.date,r.amount);
      const signature=JSON.stringify([k,norm(r.ref),norm(r.desc)]);
      if(seen.has(signature)){dupBank.push(r);bankOnly.push(r);continue;}
      seen.add(signature);
      count(refs,norm(r.ref));
      if(index.has(k)){direct.add(k);sameDay.push(r);}else other.push(r);
    }
    for(const r of [...sameDay,...other]){
      const k=key(r.date,r.amount),ref=norm(r.ref),desc=norm(r.desc);

      const candidates=index.get(k)||[];
      const hits=ref&&desc&&refs.get(ref)===1&&codes.get(ref)===1?
        candidates.filter(l=>!l.reversed&&norm(l.code)===ref&&norm(l.desc)===desc):[];
      if(hits.length===1){
        exact.push({bank:r,ledger:hits[0]});used.add(hits[0]);continue;
      }
      const possible=[...candidates];
      if(!candidates.length){
        for(const delta of [-3,-2,-1,1,2,3]){
          const date=new Date(Date.parse(r.date)+delta*86400000).toISOString().slice(0,10);
          const nearby=key(date,r.amount);
          if(!direct.has(nearby))possible.push(...(index.get(nearby)||[]));
        }
      }
      if(possible.length===1){
        partial.push({bank:r,ledger:possible[0],reason:candidates.length?'Thiếu hoặc lệch mã, nội dung, hay có dòng trùng/đảo':'Khác ngày'});
      }else{
        if(possible.length)ambiguous.push({bank:r,candidates:possible});
        bankOnly.push(r);
      }
    }
    // A pending match never clears the ledger line.
    const ledgerOnly=ledger.filter(l=>!used.has(l));
    if(!options.preview)state.lastBankRecon={at:new Date().toISOString(),exact:exact.length,partial:partial.length,
      ambiguous:ambiguous.length,bankOnly:bankOnly.length,ledgerOnly:ledgerOnly.length,dupBank:dupBank.length,invalidRows:invalidRows.length};
    return {exact,partial,ambiguous,bankOnly,ledgerOnly,dupBank,invalidRows};
  }

  function parseMoneyVN(raw) { return AuditInput.decimal(raw); }

  // Older versions could record an actual settlement with a future date.
  // Reconstruct the paid amount at cutoff, without modifying the source records.
  function debtsAt(cutoff){
    const rows=state.arApItems.filter(x=>x&&!x.voided);
    const index=new Map(),duplicates=new Set(),delta=new Map(),errors=[],pending=[];
    for(const x of rows){
      if(index.has(x.id))duplicates.add(x.id);
      index.set(x.id,x);
    }
    const journals=state.journalEntries.filter(isPostedJE);
    const byId=new Map(journals.map(j=>[j.id,j]));
    for(const j of journals){
      const original=j.reversesId?byId.get(j.reversesId):j;
      const payment=original?.payment;
      if(!payment&&!original?.idempotencyKey?.startsWith('arap:'))continue;
      if(isValidIsoDate(j.date)&&j.date<=cutoff)continue;
      const item=index.get(payment?.id),id=j.code||j.id;
      const movement=(j.lines||[]).reduce((sum,l)=>sum+(/^11[12]/.test(l.account)?Number(l.debit||0)-Number(l.credit||0):0),0);
      const diff=payment&&(payment.after-payment.before)*(j.reversesId?-1:1);
      if(!item||!payment.id||duplicates.has(payment.id)||!isValidIsoDate(j.date)||
         ![payment.before,payment.after].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=Number(item.amount))||
         !diff||movement!==(item.kind==='AP'?-diff:diff)){
        errors.push(id);continue;
      }
      delta.set(item,(delta.get(item)||0)+diff);
      pending.push({id,date:j.date,amount:diff,item:item.id});
    }
    const adjusted=rows.map(x=>{
      if(!delta.has(x))return x;
      const paid=Number(x.paid)-delta.get(x);
      if(!Number.isSafeInteger(paid)||paid<0||paid>Number(x.amount)){errors.push(x.id);return {...x,paid:NaN};}
      return {...x,paid};
    });
    return {rows:adjusted,errors,pending};
  }

  function computeAging(kind, refDate) {
    if (!state) loadState();
    const refStr = (refDate === undefined || refDate === null || refDate === '') ? todayISO() : String(refDate).trim();
    if (!isValidIsoDate(refStr)) {
      return { kind, refDate: refStr, refDateValid: false, buckets: { notDue: 0, d1: 0, d2: 0, d3: 0, over: 0, total: 0, invalid: 0, overpaid: 0 }, rows: [], error: `Ngày mốc tuổi nợ "${refStr}" không hợp lệ (ví dụ: không tồn tại trên lịch).` };
    }
    const bRaw = Array.isArray(state.agingBuckets) ? state.agingBuckets.map(Number).filter((x) => Number.isFinite(x) && x > 0) : [];
    const b = bRaw.length === 3 && new Set(bRaw).size === 3 ? bRaw.slice().sort((x, y) => x - y) : [30, 60, 90];
    const buckets = { notDue: 0, d1: 0, d2: 0, d3: 0, over: 0, total: 0, invalid: 0, overpaid: 0 };
    const rows = debtsAt(refStr).rows.filter(x=>x.kind===kind).map((x) => {
      const dueStr = String(x.dueDate || '');
      const amt = Number(x.amount);
      const paid = (x.paid === '' || x.paid == null) ? 0 : Number(x.paid);
      if (!Number.isFinite(amt) || amt <= 0 || !Number.isFinite(paid) || paid < 0) {
        const unresolved=Number.isFinite(amt)&&amt>0?amt:0;
        buckets.invalid+=unresolved;
        // Preserve the face value for review. A negative payment is not an increase in debt.
        if(Number.isFinite(paid)&&paid<0)buckets.total+=unresolved;
        return Object.assign({}, x, { remain: Number.isFinite(paid)&&paid<0?unresolved:0, overpaid: 0, daysOver: null, invalid: true, bucketLabel: 'Dữ liệu công nợ không hợp lệ (số tiền/đã trả)' });
      }
      if (!isValidIsoDate(dueStr)) {
        const remain0 = Math.max(0, amt - paid);
        buckets.invalid += remain0;
        buckets.overpaid += Math.max(0, paid - amt);
        buckets.total += remain0;
        return Object.assign({}, x, { remain: remain0, overpaid: Math.max(0, paid - amt), daysOver: null, invalid: true, bucketLabel: 'Ngày đến hạn không hợp lệ' });
      }
      const daysOver = (Date.parse(refStr) - Date.parse(dueStr)) / 86400000;
      const remain = Math.max(0, amt - paid);
      const overpaid = Math.max(0, paid - amt);
      if (overpaid > 0) buckets.overpaid += overpaid;
      let label = 'Chưa đến hạn';
      if (remain > 0) {
        buckets.total += remain;
        if (daysOver <= 0) buckets.notDue += remain;
        else if (daysOver <= b[0]) { buckets.d1 += remain; label = `Quá hạn 1–${b[0]} ngày`; }
        else if (daysOver <= b[1]) { buckets.d2 += remain; label = `Quá hạn ${b[0] + 1}–${b[1]} ngày`; }
        else if (daysOver <= b[2]) { buckets.d3 += remain; label = `Quá hạn ${b[1] + 1}–${b[2]} ngày`; }
        else { buckets.over += remain; label = `Quá hạn > ${b[2]} ngày`; }
      } else {
        label = overpaid > 0 ? 'Thanh toán thừa ' + fmt(overpaid) : 'Đã tất toán';
      }
      return Object.assign({}, x, { remain, overpaid, daysOver, invalid: false, bucketLabel: label });
    });
    return { rows, buckets, limits: b };
  }

  function computeInventorySummary(methodOverride) {
    if (!state) loadState();
    const activeMethod = methodOverride || state.invMethod;
    return state.inventoryItems.map((it) =>
      valueInventory(it, state.inventoryTxns.filter((t) => t.itemId === it.id && !t.reversedById && !t.voided &&
        (!state.periodEnd || !isValidIsoDate(t.date) || t.date <= state.periodEnd)), activeMethod));
  }

  // The ledger and stock report must consume the same ordered stock layers.
  function valueInventory(it, txns, activeMethod, onMovement) {
      txns.sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')) || ((a.dir === 'IN' ? 0 : 1) - (b.dir === 'IN' ? 0 : 1)));
      let qty = Number(it.openQty) || 0;
      let val = Number(it.openVal) || 0;
      const invalidOpening = ![it.openQty??0,it.openVal??0].every(x=>Number.isFinite(Number(x))) || qty < 0 || val < 0 || (qty === 0 && val !== 0);
      let invalidTxns = 0, residualDate = '';
      let firstLayer = 0;
      const fifoLayers = qty > 0 ? [{ qty, unit: qty > 0 ? val / qty : 0 }] : [];
      txns.forEach((t) => {
        const before = Math.round(val);
        const tq = Number(t.qty) || 0;
        const price=activeMethod==='SPECIFIC'&&t.dir==='OUT' ? (t.lotUnitCost??t.unitCost) : t.unitCost;
        const tu=Number(price)||0;
        if (!(tq > 0) || !Number.isFinite(tq) ||
            (t.dir==='IN' && (price==null || !String(price).trim() || !Number.isFinite(Number(price)))) || tu < 0 || !isValidIsoDate(t.date) || (t.dir !== 'IN' && t.dir !== 'OUT')) { invalidTxns++; return; }
        if (t.dir === 'IN') {
          qty += tq;
          val += tq * tu;
          fifoLayers.push({ qty: tq, unit: tu });
        } else if (t.dir === 'OUT') {
          if (activeMethod === 'FIFO') {
            let need = tq, costOut = 0;
            while (need > 0 && firstLayer < fifoLayers.length) {
              const layer = fifoLayers[firstLayer];
              const take = Math.min(layer.qty, need);
              layer.qty -= take;
              if (!layer.qty) firstLayer++;
              need -= take;
              costOut += take * layer.unit;
            }
            if (need > 0) costOut += need * (qty > 0 ? val / qty : 0);
            qty -= tq;
            val -= costOut;
          } else if (activeMethod === 'SPECIFIC') {
            if(price==null||!String(price).trim()||!Number.isFinite(Number(price))){invalidTxns++;return;}
            qty -= tq;
            val -= tq * tu;
          } else {
            const avg = qty > 0 ? val / qty : 0;
            qty -= tq;
            val -= tq * avg;
          }
        }
        // Only cancel floating point dust from subtraction, never a small receipt.
        if (t.dir==='OUT' && Math.abs(qty) <= 8*Number.EPSILON*tq) qty = 0;
        if (qty===0 && Math.round(val)!==0) {
          invalidTxns++;
          residualDate ||= t.date;
        }
        if (Math.abs(val) < 1e-8) val = 0;
        if (onMovement) onMovement(t, qty, val, Math.round(val) - before);
      });
      return {
        id: it.id, code: it.code, name: it.name, warehouse: it.warehouse || 'Kho chính',
        qty: Number(qty.toFixed(10)) || qty, residualDate, value: Math.round(val),
        unitAvg: qty > 0 ? Math.round(val / qty) : 0,
        negative: qty < 0,
        negativeValue: val < -0.5,
        invalidOpening,
        invalidTxns
      };
  }

