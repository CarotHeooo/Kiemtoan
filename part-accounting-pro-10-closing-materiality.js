  /* ==================== v9.30: KẾT CHUYỂN CUỐI KỲ 911→421 & MỨC TRỌNG YẾU ==================== */
  let closingPreviewEntries = null;

  function pickLeafAccount(preferredCodes) {
    if (!state) loadState();
    for (const c of preferredCodes) {
      const a = findAccount(c);
      if (!a || a.active === false) continue;
      const hasChild = state.accounts.some((x) => x && x.code !== c && String(x.code).startsWith(c));
      if (!hasChild) return c;
    }
    return preferredCodes[preferredCodes.length - 1];
  }

  function buildClosingEntries(closingDate) {
    if (!state) loadState();
    const dt = isValidIsoDate(closingDate) ? closingDate : (state.periodEnd || lastDayOfMonth(state.periodLabel));
    const bal = computeAccountBalances();
    const leafBal = bal.filter((a) => {
      if (!a || (!a.closeD && !a.closeC)) return false;
      return !state.accounts.some((x) => x && x.code !== a.code && String(x.code).startsWith(a.code));
    });
    const acc911 = pickLeafAccount(['911']);
    const acc421 = pickLeafAccount(['4212', '421']);
    const revLines = [];
    const expLines = [];
    let totalRev = 0;
    let totalExp = 0;
    let existing911Credit = 0;

    leafBal.forEach((a) => {
      const code = String(a.code);
      if (code === acc911) {
        existing911Credit += Math.round((Number(a.closeC) || 0) - (Number(a.closeD) || 0));
      } else if (/^(511|512|515|531|532|711)/.test(code)) {
        if (a.closeC > 0) {
          revLines.push({ account: code, debit: Math.round(a.closeC), credit: 0 });
          totalRev += Math.round(a.closeC);
        } else if (a.closeD > 0) {
          expLines.push({ account: code, debit: 0, credit: Math.round(a.closeD) });
          totalExp += Math.round(a.closeD);
        }
      } else if (/^(521|632|635|641|642|811|821)/.test(code)) {
        if (a.closeD > 0) {
          expLines.push({ account: code, debit: 0, credit: Math.round(a.closeD) });
          totalExp += Math.round(a.closeD);
        } else if (a.closeC > 0) {
          revLines.push({ account: code, debit: Math.round(a.closeC), credit: 0 });
          totalRev += Math.round(a.closeC);
        }
      }
    });

    const entries = [];
    if (totalRev > 0) {
      entries.push({
        date: dt,
        isClosing: true,
        desc: `Kết chuyển doanh thu & thu nhập kỳ ${state.periodLabel} sang TK ${acc911}`,
        lines: [...revLines, { account: acc911, debit: 0, credit: totalRev }]
      });
    }
    if (totalExp > 0) {
      entries.push({
        date: dt,
        isClosing: true,
        desc: `Kết chuyển chi phí & thuế TNDN kỳ ${state.periodLabel} sang TK ${acc911}`,
        lines: [{ account: acc911, debit: totalExp, credit: 0 }, ...expLines]
      });
    }
    const net911 = totalRev - totalExp + existing911Credit;
    if (net911 > 0) {
      entries.push({
        date: dt,
        isClosing: true,
        desc: `Kết chuyển LÃI sau thuế kỳ ${state.periodLabel} từ TK ${acc911} sang TK ${acc421}`,
        lines: [{ account: acc911, debit: net911, credit: 0 }, { account: acc421, debit: 0, credit: net911 }]
      });
    } else if (net911 < 0) {
      const loss = Math.abs(net911);
      entries.push({
        date: dt,
        isClosing: true,
        desc: `Kết chuyển LỖ kỳ ${state.periodLabel} từ TK ${acc911} sang TK ${acc421}`,
        lines: [{ account: acc421, debit: loss, credit: 0 }, { account: acc911, debit: 0, credit: loss }]
      });
    }
    return { date: dt, period: state.periodLabel, totalRev, totalExp, existing911Credit, netProfit: net911, acc911, acc421, entries };
  }

  function postClosingEntries(closingDate) {
    if (!state) loadState();
    const preview = buildClosingEntries(closingDate);
    if (!preview.entries.length) return { ok: false, error: 'Không có số dư doanh thu/chi phí nào cần kết chuyển.' };
    if (isPeriodLocked(preview.date)) return { ok: false, error: `Kỳ ${preview.date.slice(0, 7)} ĐÃ KHÓA — không thể ghi bút toán kết chuyển.` };
    createAutoBackup(`Trước khi kết chuyển kỳ ${state.periodLabel}`);
    const prevJournalEntries = JSON.parse(JSON.stringify(state.journalEntries || []));
    const prevLogs = JSON.parse(JSON.stringify(state.logs || []));
    let posted = 0;
    const errors = [];
    for (const e of preview.entries) {
      let r;
      try {
        r = postJournalEntry(e);
      } catch (err) {
        r = { ok: false, error: (err && err.message) || 'Lỗi ngoại lệ khi ghi bút toán kết chuyển' };
      }
      if (r && r.ok) {
        posted++;
      } else {
        errors.push((r && r.errors && r.errors.join('; ')) || (r && r.error) || 'Lỗi ghi bút toán kết chuyển');
        break;
      }
    }
    if (errors.length > 0 || posted !== preview.entries.length) {
      state.journalEntries = prevJournalEntries;
      state.logs = prevLogs;
      saveState();
      closingPreviewEntries = null;
      return { ok: false, rolledBack: true, posted: 0, errors, netProfit: preview.netProfit };
    }
    closingPreviewEntries = null;
    return { ok: true, rolledBack: false, posted, errors: [], netProfit: preview.netProfit };
  }

  function computeMateriality(benchmarkType, overallPct, pmPct) {
    const fs = computeFinancialStatements();
    const bm = benchmarkType || 'revenue';
    let base = 0, baseLabel = 'Doanh thu kỳ', defaultPct = 1;
    let warning = '';
    if (bm === 'assets') { base = Math.abs(Number(fs.assets) || 0); baseLabel = 'Tổng Tài sản'; defaultPct = 1; }
    else if (bm === 'profit') {
      const _cit821 = (state.journalEntries || []).filter((e) => isPostedJE(e) && !(e.isClosing === true || (Array.isArray(e.lines) && e.lines.some((ln) => String(ln.account || '').startsWith('911')))) && (!state.periodStart || !e.date || (e.date >= state.periodStart && e.date <= state.periodEnd))).reduce((s, e) => s + (e.lines || []).filter((ln) => String(ln.account || '').startsWith('821')).reduce((a, ln) => a + (Number(ln.debit) || 0) - (Number(ln.credit) || 0), 0), 0);
      const pbt = Math.round((Number(fs.revenue) || 0) - ((Number(fs.expenses) || 0) - _cit821));
      base = Math.abs(pbt);
      baseLabel = 'Lợi nhuận trước thuế (LNTT)';
      defaultPct = 5;
      if (pbt < 0) warning = 'Doanh nghiệp đang lỗ (LNTT < 0) — cân nhắc chọn cơ sở Doanh thu hoặc Tổng tài sản.';
    }
    else { base = Math.abs(Number(fs.revenue) || 0); baseLabel = 'Doanh thu kỳ'; defaultPct = 1; }
    const pct = (Number(overallPct) > 0 && Number(overallPct) <= 20) ? Number(overallPct) : defaultPct;
    const pmRatio = (Number(pmPct) >= 30 && Number(pmPct) <= 90) ? Number(pmPct) : 75;
    const overall = Math.round(base * (pct / 100));
    const performance = Math.round(overall * (pmRatio / 100));
    const trivial = Math.round(overall * 0.05);
    return { benchmark: bm, baseLabel, base, pct, pmRatio, overall, performance, trivial, warning };
  }
  /* ==================== END KẾT CHUYỂN & TRỌNG YẾU ==================== */


  /* ==================== B03 (LCTT) / B09 (THUYẾT MINH) / FCT (TT 103/2014) ==================== */
  function computeCashFlowStatement() {
    if (!state) loadState();
    const bal = computeAccountBalances();
    const isCashAcc = (code) => {
      const c = String(code || '').trim();
      return c.startsWith('111') || c.startsWith('112');
    };
    let openingCash = 0, closingCash = 0;
    (Array.isArray(bal) ? bal : Object.values((bal && bal.map) || {})).forEach((r) => {
      if (isCashAcc(r.code)) {
        openingCash += (Number(r.openD) || 0) - (Number(r.openC) || 0);
        closingCash += (Number(r.closeD) || 0) - (Number(r.closeC) || 0);
      }
    });
    const buckets = {
      cfo_in_sales: { code: '01', group: 'CFO', label: 'Tiền thu từ bán hàng, cung cấp dịch vụ và DT khác', amount: 0 },
      cfo_out_supplier: { code: '02', group: 'CFO', label: 'Tiền chi trả cho người cung cấp hàng hóa và dịch vụ', amount: 0 },
      cfo_out_labor: { code: '03', group: 'CFO', label: 'Tiền chi trả cho người lao động & BHXH', amount: 0 },
      cfo_out_interest: { code: '04', group: 'CFO', label: 'Tiền lãi vay đã trả', amount: 0 },
      cfo_out_tax: { code: '05', group: 'CFO', label: 'Thuế TNDN và các khoản thuế đã nộp', amount: 0 },
      cfo_other_in: { code: '06', group: 'CFO', label: 'Tiền thu khác từ hoạt động kinh doanh', amount: 0 },
      cfo_other_out: { code: '07', group: 'CFO', label: 'Tiền chi khác cho hoạt động kinh doanh', amount: 0 },
      cfi_out_capex: { code: '21', group: 'CFI', label: 'Tiền chi mua sắm, xây dựng TSCĐ và TS dài hạn', amount: 0 },
      cfi_in_dispose: { code: '22', group: 'CFI', label: 'Tiền thu từ thanh lý, nhượng bán TSCĐ và đầu tư', amount: 0 },
      cfi_in_interest: { code: '27', group: 'CFI', label: 'Tiền thu lãi cho vay, cổ tức và lợi nhuận được chia', amount: 0 },
      cff_in_equity: { code: '31', group: 'CFF', label: 'Tiền thu từ phát hành cổ phiếu, nhận vốn góp CSH', amount: 0 },
      cff_in_loan: { code: '33', group: 'CFF', label: 'Tiền thu từ đi vay', amount: 0 },
      cff_out_loan: { code: '34', group: 'CFF', label: 'Tiền trả nợ gốc vay', amount: 0 },
      cff_out_div: { code: '36', group: 'CFF', label: 'Cổ tức, lợi nhuận đã trả cho chủ sở hữu', amount: 0 },
    };
    const posted = (state.journalEntries || []).filter((e) =>
      isPostedJE(e) && (!state.periodStart || !e.date || (e.date >= state.periodStart && e.date <= state.periodEnd))
    );
    const classifyContra = (acc, delta) => {
      const a = String(acc || '').trim();
      if (a.startsWith('411') || a.startsWith('412')) return delta >= 0 ? 'cff_in_equity' : 'cff_out_div';
      if (a.startsWith('421')) return 'cff_out_div';
      if (a.startsWith('341') || a.startsWith('343')) return delta >= 0 ? 'cff_in_loan' : 'cff_out_loan';
      if (a.startsWith('211') || a.startsWith('212') || a.startsWith('213') || a.startsWith('217') || a.startsWith('241') || a.startsWith('22') || a.startsWith('121') || a.startsWith('128')) {
        return delta >= 0 ? 'cfi_in_dispose' : 'cfi_out_capex';
      }
      if (a.startsWith('515')) return 'cfi_in_interest';
      if (a.startsWith('511') || a.startsWith('131')) return delta >= 0 ? 'cfo_in_sales' : 'cfo_other_out';
      if (a.startsWith('334') || a.startsWith('338')) return delta < 0 ? 'cfo_out_labor' : 'cfo_other_in';
      if (a.startsWith('635')) return delta < 0 ? 'cfo_out_interest' : 'cfo_other_in';
      if (a.startsWith('333') || a.startsWith('821')) return delta < 0 ? 'cfo_out_tax' : 'cfo_other_in';
      if (a.startsWith('331') || a.startsWith('632') || a.startsWith('641') || a.startsWith('642') || a.startsWith('62') || a.startsWith('15') || a.startsWith('133') || a.startsWith('242')) {
        return delta < 0 ? 'cfo_out_supplier' : 'cfo_other_in';
      }
      return delta >= 0 ? 'cfo_other_in' : 'cfo_other_out';
    };
    posted.forEach((je) => {
      const lines = Array.isArray(je.lines) ? je.lines : [];
      let cashDelta = 0;
      const nonCash = [];
      lines.forEach((ln) => {
        const d = Number(ln.debit) || 0;
        const c = Number(ln.credit) || 0;
        if (isCashAcc(ln.account)) cashDelta += (d - c);
        else if (d || c) nonCash.push({ account: ln.account, weight: Math.abs(d - c) || (d + c), sign: (c - d) });
      });
      if (Math.abs(cashDelta) < 0.01) return;
      if (!nonCash.length) {
        const bk = cashDelta >= 0 ? 'cfo_other_in' : 'cfo_other_out';
        buckets[bk].amount += Math.round(cashDelta);
        return;
      }
      const totalW = nonCash.reduce((s, x) => s + x.weight, 0) || 1;
      let allocated = 0;
      nonCash.forEach((x, idx) => {
        const part = (idx === nonCash.length - 1)
          ? (Math.round(cashDelta) - allocated)
          : Math.round(cashDelta * (x.weight / totalW));
        allocated += part;
        const bk = classifyContra(x.account, part);
        buckets[bk].amount += part;
      });
    });
    const items = Object.values(buckets);
    const cfo = items.filter((x) => x.group === 'CFO').reduce((s, x) => s + x.amount, 0);
    const cfi = items.filter((x) => x.group === 'CFI').reduce((s, x) => s + x.amount, 0);
    const cff = items.filter((x) => x.group === 'CFF').reduce((s, x) => s + x.amount, 0);
    const netCashFlow = cfo + cfi + cff;
    const expectedClosing = Math.round(openingCash + netCashFlow);
    const roundedClosing = Math.round(closingCash);
    const diff = roundedClosing - expectedClosing;
    return {
      method: 'direct',
      openingCash: Math.round(openingCash),
      closingCash: roundedClosing,
      expectedClosing,
      cfo, cfi, cff, netCashFlow,
      diff,
      reconciled: Math.abs(diff) <= 1,
      items
    };
  }

  function computeFinancialNotes() {
    if (!state) loadState();
    const fs = computeFinancialStatements();
    const tc = computeTaxCompliance();
    const cf = computeCashFlowStatement();
    const bal = computeAccountBalances();
    const sumPrefix = (prefix, mode) => (Array.isArray(bal) ? bal : Object.values((bal && bal.map) || {}))
      .filter((r) => String(r.code || '').startsWith(prefix))
      .reduce((s, r) => s + (mode === 'credit'
        ? ((Number(r.closeC) || 0) - (Number(r.closeD) || 0))
        : ((Number(r.closeD) || 0) - (Number(r.closeC) || 0))), 0);
    const cash111 = Math.round(sumPrefix('111', 'debit'));
    const bank112 = Math.round(sumPrefix('112', 'debit'));
    const ar131 = Math.round(sumPrefix('131', 'debit'));
    const ap331 = Math.round(sumPrefix('331', 'credit'));
    const invTotal = Math.round(sumPrefix('15', 'debit'));
    const faCost = Math.round(sumPrefix('211', 'debit') + sumPrefix('213', 'debit'));
    const faAccum = Math.round(sumPrefix('214', 'credit'));
    const faNbv = faCost - faAccum;
    const vatDed133 = Math.round(sumPrefix('133', 'debit'));
    const tax3331 = Math.round(sumPrefix('3331', 'credit'));
    const tax3334 = Math.round(sumPrefix('3334', 'credit'));
    const tax3335 = Math.round(sumPrefix('3335', 'credit'));
    const _cit821 = (state.journalEntries || [])
      .filter((e) => isPostedJE(e) && !(e.isClosing === true || (Array.isArray(e.lines) && e.lines.some((ln) => String(ln.account || '').startsWith('911')))) && (!state.periodStart || !e.date || (e.date >= state.periodStart && e.date <= state.periodEnd)))
      .reduce((s, e) => s + (e.lines || []).filter((ln) => String(ln.account || '').startsWith('821')).reduce((a, ln) => a + (Number(ln.debit) || 0) - (Number(ln.credit) || 0), 0), 0);
    const profitBeforeTax = Math.round((Number(fs.revenue) || 0) - ((Number(fs.expenses) || 0) - _cit821));
    const sections = [
      { id: 'I', title: 'Thông tin chung & chế độ kế toán', details: `Chế độ: ${state.regime || 'TT99_2025'} | Kỳ: ${state.periodStart || '—'} → ${state.periodEnd || '—'} | Bút toán ghi sổ: ${(state.journalEntries || []).filter(isPostedJE).length}` },
      { id: 'II', title: 'Tiền và tương đương tiền (TK 111, 112)', value: cash111 + bank112, details: `Tiền mặt (111): ${fmt(cash111)} | Tiền gửi NH (112): ${fmt(bank112)} | LCTT cuối kỳ: ${fmt(cf.closingCash)}` },
      { id: 'III', title: 'Công nợ phải thu (131) / phải trả (331)', value: ar131 - ap331, details: `Phải thu KH (131): ${fmt(ar131)} | Phải trả NCC (331): ${fmt(ap331)}` },
      { id: 'IV', title: 'Hàng tồn kho (TK 15x)', value: invTotal, details: `Số dư cuối kỳ nhóm 15x: ${fmt(invTotal)}` },
      { id: 'V', title: 'Tài sản cố định (TK 211/213/214)', value: faNbv, details: `Nguyên giá: ${fmt(faCost)} | Hao mòn lũy kế (214): ${fmt(faAccum)} | GTCL: ${fmt(faNbv)}` },
      { id: 'VI', title: 'Kết quả kinh doanh (DT / CP / LNTT / LNST)', value: profitBeforeTax, details: `DT: ${fmt(fs.revenue)} | CP (gồm 821): ${fmt(fs.expenses)} | LNTT: ${fmt(profitBeforeTax)} | LNST: ${fmt(fs.netProfit)}` },
      { id: 'VII', title: 'Thuế & các khoản phải nộp NN (TK 333 / 133)', value: tax3331 + tax3334 + tax3335, details: `GTGT khấu trừ (133): ${fmt(vatDed133)} | GTGT phải nộp (3331): ${fmt(tax3331)} | TNDN (3334): ${fmt(tax3334)} | TNCN (3335): ${fmt(tax3335)} | Bậc TNDN: ${tc.cit.citRatePct}%` },
    ];
    return { periodStart: state.periodStart || '', periodEnd: state.periodEnd || '', regime: state.regime || 'TT99_2025', sections, cash111, bank112, ar131, ap331, invTotal, faCost, faAccum, faNbv, vatDed133, tax3331, tax3334, tax3335, profitBeforeTax, netProfit: Math.round(Number(fs.netProfit) || 0) };
  }

  const FCT_RATES = {
    goods: { label: 'Thương mại / Phân phối hàng hóa', vatPct: 0, citPct: 1 },
    goods_service: { label: 'Cung cấp hàng hóa kèm dịch vụ', vatPct: 1, citPct: 1 },
    service_saas: { label: 'Dịch vụ chung / Phần mềm / SaaS', vatPct: 5, citPct: 5 },
    construction_no_mat: { label: 'Xây dựng, lắp đặt không bao thầu NVL', vatPct: 5, citPct: 2 },
    construction_mat: { label: 'Xây dựng, lắp đặt có bao thầu NVL', vatPct: 3, citPct: 2 },
    transport_lease: { label: 'Vận tải, cho thuê máy móc thiết bị', vatPct: 3, citPct: 2 },
    royalty: { label: 'Tiền bản quyền (Royalty)', vatPct: 0, citPct: 10 },
    interest: { label: 'Lãi tiền vay nước ngoài', vatPct: 0, citPct: 5 },
    securities: { label: 'Chuyển nhượng chứng khoán', vatPct: 0, citPct: 0.1 },
    mgmt_hospitality: { label: 'Quản lý nhà hàng, khách sạn, casino', vatPct: 5, citPct: 10 },
  };

  function computeFct(input) {
    const inp = input || {};
    const catKey = FCT_RATES[inp.category] ? inp.category : 'service_saas';
    const cat = FCT_RATES[catKey];
    const priceMode = String(inp.priceMode || 'net').toLowerCase() === 'gross' ? 'gross' : 'net';
    const amt = Math.max(0, Number(inp.amount) || 0);
    const vatPct = inp.vatPct !== undefined && inp.vatPct !== '' && Number.isFinite(Number(inp.vatPct)) ? Number(inp.vatPct) : cat.vatPct;
    const citPct = inp.citPct !== undefined && inp.citPct !== '' && Number.isFinite(Number(inp.citPct)) ? Number(inp.citPct) : cat.citPct;
    const vr = vatPct / 100;
    const cr = citPct / 100;
    let vatBase = 0, vatTax = 0, citBase = 0, citTax = 0, netToVendor = 0, grossCost = 0;
    if (priceMode === 'gross') {
      vatBase = amt;
      vatTax = Math.round(amt * vr);
      citBase = Math.max(0, amt - vatTax);
      citTax = Math.round(citBase * cr);
      netToVendor = Math.round(amt - vatTax - citTax);
      grossCost = Math.round(amt);
    } else {
      // Gross-up chuẩn TT 103/2014/TT-BTC Điều 12 & 13
      citBase = cr < 1 ? (amt / (1 - cr)) : amt;
      citTax = Math.round(citBase * cr);
      const afterCit = amt + citTax;
      vatBase = vr > 0 && vr < 1 ? (afterCit / (1 - vr)) : 0;
      vatTax = vr > 0 ? Math.round(vatBase * vr) : 0;
      vatBase = Math.round(vatBase);
      citBase = Math.round(citBase);
      netToVendor = Math.round(amt);
      grossCost = Math.round(amt + citTax + vatTax);
    }
    return {
      category: catKey,
      categoryLabel: cat.label,
      priceMode,
      contractAmount: Math.round(amt),
      vatPct, citPct,
      vatBase, vatTax,
      citBase, citTax,
      totalFct: vatTax + citTax,
      netToVendor,
      grossCost,
      basis: 'Thông tư 103/2014/TT-BTC (Điều 12 & 13) — kiểm tra hiệp định tránh đánh thuế hai lần (DTA) nếu có.'
    };
  }
