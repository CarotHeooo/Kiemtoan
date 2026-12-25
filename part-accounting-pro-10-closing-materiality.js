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

