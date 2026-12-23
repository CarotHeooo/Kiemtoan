  /* ==================== v9.61: QUÉT CHỦ ĐỘNG 6 BƯỚC (0 TOKEN + 5.000+ HĐ) ==================== */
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
    const jeByVoucherId = new Set();
    const jeByCode = new Set();
    const jeByDateAmt = new Set();
    postedJEs.forEach((j) => {
      if (j.voucherId) jeByVoucherId.add(String(j.voucherId));
      const d = String(j.desc || '').toLowerCase();
      if (j.code) jeByCode.add(String(j.code).trim().toLowerCase());
      const totD = (j.lines || []).reduce((s, l) => s + Math.round(Number(l.debit) || 0), 0);
      if (isValidIsoDate(j.date) && totD > 0) jeByDateAmt.add(`${j.date}|${totD}`);
      const m = d.match(/(hd|hđ|pt|pc|ct)[-_\s]?[a-z0-9]+/g);
      if (m) m.forEach((tok) => jeByCode.add(tok.replace(/\s+/g, '')));
    });
    const unpostedInvoices = inPeriod.filter((v) => {
      if (v.type !== 'Hóa đơn đầu vào' && v.type !== 'Hóa đơn đầu ra') return false;
      const vid = String(v.id || '');
      const vc = String(v.code || '').trim().toLowerCase();
      const amt = Math.round(Number(v.amount) || 0);
      if (jeByVoucherId.has(vid)) return false;
      if (vc && jeByCode.has(vc)) return false;
      if (jeByDateAmt.has(`${v.docDate}|${amt}`)) return false;
      return true;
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
    const addFlag = (id, reason) => {
      if (!id) return;
      const k = String(id);
      flagCountById.set(k, (flagCountById.get(k) || 0) + 1);
      if (reason) {
        if (!flagReasonsById.has(k)) flagReasonsById.set(k, []);
        const arr = flagReasonsById.get(k);
        if (arr.indexOf(reason) === -1) arr.push(reason);
      }
    };

    const invAmounts = inPeriod.filter((v) => v.type === 'Hóa đơn đầu vào' || v.type === 'Hóa đơn đầu ra').map((v) => Number(v.amount) || 0);
    const avgAmt = invAmounts.length ? invAmounts.reduce((a, b) => a + b, 0) / invAmounts.length : 0;
    const outliers = [];
    const weekendLarge = [];
    const cashRisk = [];

    inPeriod.forEach((v) => {
      const amt = Math.round(Number(v.amount) || 0);
      const isInv = (v.type === 'Hóa đơn đầu vào' || v.type === 'Hóa đơn đầu ra');
      if (isInv) {
        const cn = String(v.code || '').trim().toLowerCase();
        if (cn) {
          const ck = `${v.type}|c|${cn}`;
          if (byCode.has(ck)) {
            if (!seenDup.has(ck)) {
              seenDup.add(ck);
              dups.push({ id: v.id, code: v.code || v.id, amount: amt, reason: `Trùng số hóa đơn "${v.code}" (${v.type})` });
            }
            addFlag(v.id, 'Trùng số hóa đơn'); addFlag(byCode.get(ck).id, 'Trùng số hóa đơn');
          } else byCode.set(ck, v);
        }
        const pn = String(v.partner || '').trim().toLowerCase();
        if (pn) {
          const sk = `${v.type}|s|${v.docDate}|${amt}|${pn}`;
          if (bySig.has(sk)) {
            const prev = bySig.get(sk);
            if (String(prev.code || '').trim().toLowerCase() !== cn && !seenDup.has(sk)) {
              seenDup.add(sk);
              dups.push({ id: v.id, code: v.code || v.id, amount: amt, reason: `Nghi trùng nội dung (${v.partner}, ${fmt(amt)}, ${v.docDate})` });
              addFlag(v.id, 'Nghi trùng nội dung'); addFlag(prev.id, 'Nghi trùng nội dung');
            }
          } else bySig.set(sk, v);
        }
        if (invAmounts.length >= 5 && avgAmt > 0 && amt >= avgAmt * 3) {
          outliers.push({ id: v.id, code: v.code || v.id, amount: amt, docDate: v.docDate });
          addFlag(v.id, 'Giá trị cao bất thường (≥ 3× TB)');
        }
        const dow = new Date(v.docDate + 'T00:00:00').getDay();
        if ((dow === 0 || dow === 6) && amt >= 5000000) {
          weekendLarge.push({ id: v.id, code: v.code || v.id, amount: amt, docDate: v.docDate });
          addFlag(v.id, 'Hóa đơn lớn cuối tuần (T7/CN)');
        }
        if (v.type === 'Hóa đơn đầu vào') {
          const r = (v.vatRate === '' || v.vatRate == null) ? 0 : Number(v.vatRate);
          const pay = String(v.paymentMethod || v.payMethod || v.paymentType || '').trim().toLowerCase();
          const isBank = pay === '112' || pay.includes('chuyển khoản') || pay.includes('chuyen khoan') || pay.includes('bank') || pay.includes('ck');
          if (amt >= 5000000 && r > 0 && !isBank) {
            cashRisk.push({ id: v.id, code: v.code || v.id, amount: amt, vatAmt: Math.round((amt * r) / (100 + r)) });
            addFlag(v.id, 'Thiếu chứng từ chuyển khoản (≥ 5tr)');
          }
        }
      }
    });

    // Bước 4: Kiểm tra bản chất nghiệp vụ & căn cứ kế toán
    const fs = computeFinancialStatements();
    const xchk = (typeof crossCheckSubledgers === 'function') ? crossCheckSubledgers() : { ok: true, mismatches: [] };
    const citRe = /(vi phạm hành chính|phạt chậm nộp|tiền phạt|truy thu thuế|không có hóa đơn|không hóa đơn|chi cá nhân|tiếp khách|quà tặng|biếu tặng)/i;
    const sensitiveCit = inPeriod.filter((v) => v.type !== 'Hóa đơn đầu ra' && citRe.test(String(v.desc || '')));
    unpostedInvoices.forEach((v) => addFlag(v.id, 'Chưa khớp bút toán ghi sổ'));
    sensitiveCit.forEach((v) => addFlag(v.id, 'Chi phí nhạy cảm TNDN'));

    // Bước 5: Kiểm tra chéo & nâng mức ưu tiên ca dính nhiều cờ
    const multiFlagCount = Array.from(flagCountById.values()).filter((c) => c >= 2).length;

    // Bước 6: Tổng hợp danh sách sai lệch thực sự cần chú ý
    const exceptions = [];
    if (!fs.balancedTB) {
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
        exceptions.push({
          sev: 'P0', code: `SUB_${m.key}`, amount: Math.abs(m.diff),
          title: `Lệch sổ chi tiết ↔ sổ cái: ${m.label}`,
          why: `Sổ chi tiết ${fmt(m.sub)} nhưng sổ cái ${fmt(m.gl)} (chênh ${fmt(m.diff)}).`,
          action: 'Rà soát chứng từ nhập/xuất, số dư đầu kỳ và các bút toán ghi thẳng vào TK tổng hợp.'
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
        title: `${cashRisk.length} HĐ đầu vào ≥ 5.000.000đ thiếu chứng từ chuyển khoản`,
        why: `Có nguy cơ không được khấu trừ ${fmt(vatRisk)} thuế GTGT theo NĐ 181/2025.`,
        action: 'Bổ sung ủy nhiệm chi/sao kê ngân hàng hoặc điều chỉnh giảm VAT được khấu trừ.'
      });
    }
    if (unpostedInvoices.length) {
      const amtUn = unpostedInvoices.reduce((s, v) => s + (Number(v.amount) || 0), 0);
      exceptions.push({
        sev: 'P1', code: 'INV_UNPOSTED', amount: amtUn,
        title: `${unpostedInvoices.length} hóa đơn chưa khớp bút toán ghi sổ`,
        why: 'Không tìm thấy bút toán đã ghi sổ trùng mã chứng từ hoặc ngày + số tiền.',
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
        why: `TK 511 phát sinh ${fmt(_rcP.revenue511)} nhưng TK 632 bằng 0 — lãi gộp đang bị thổi phồng.`,
        action: 'Ghi nhận giá vốn (Nợ 632/Có 154,155,156) hoặc lập giải trình dịch vụ thuần túy; checklist khóa sổ sẽ chặn.'
      });
    }
    exceptions.forEach((e) => {
      e.misstatementType = /^(TB_UNBALANCED|JE_UNBALANCED|INV_DUPLICATE|SUB_)/.test(e.code) ? 'factual' : 'judgmental';
      e.misstatementLabel = e.misstatementType === 'factual' ? 'Sai sót chắc chắn (factual)' : 'Nghi vấn cần xác minh (judgmental)';
    });
    const sevOrder = { P0: 0, P1: 1, P2: 2 };
    exceptions.sort((a, b) => (sevOrder[a.sev] - sevOrder[b.sev]) || (b.amount - a.amount));

    const t1 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    const durationMs = Math.max(0, Math.round(t1 - t0));

    const aiPromptCompact = exceptions.slice(0, 12).map((e, i) =>
      `${i + 1}. [${e.sev}] ${e.title} — ${e.why}`
    ).join('\n');

    return {
      durationMs,
      stages: [
        { step: 1, name: 'AI 1 — Đọc & phân loại', status: 'DONE', summary: `${inPeriod.length} CT trong kỳ (${counts.inInv} mua vào, ${counts.outInv} bán ra, ${counts.other} khác), ${invalidVouchers.length} lỗi, ${outOfPeriod.length} ngoài kỳ.` },
        { step: 2, name: 'AI 2 — Đối chiếu chứng từ ↔ sổ', status: unpostedInvoices.length ? 'WARN' : 'DONE', summary: `${postedJEs.length} bút toán đã ghi sổ • ${unpostedInvoices.length} hóa đơn chưa khớp sổ.` },
        { step: 3, name: 'AI 3 — Trùng & bất thường', status: dups.length ? 'ERR' : (cashRisk.length || outliers.length ? 'WARN' : 'DONE'), summary: `${dups.length} nghi trùng • ${cashRisk.length} HĐ ≥5tr tiền mặt • ${outliers.length} giá trị đột biến • ${weekendLarge.length} cuối tuần.` },
        { step: 4, name: 'AI 4 — Bản chất & căn cứ KT', status: (!fs.balancedTB || (xchk.mismatches && xchk.mismatches.length)) ? 'ERR' : (sensitiveCit.length ? 'WARN' : 'DONE'), summary: `CĐPS ${fs.balancedTB ? 'cân' : 'LỆCH'} • ${(xchk.mismatches || []).length} lệch sổ chi tiết ↔ sổ cái • ${sensitiveCit.length} CP nhạy cảm TNDN.` },
        { step: 5, name: 'AI 5 — Kiểm tra chéo', status: multiFlagCount ? 'WARN' : 'DONE', summary: `${multiFlagCount} chứng từ dính từ 2 cờ rủi ro trở lên (đã ưu tiên rà soát).` },
        { step: 6, name: 'AI 6 — Tổng hợp & kết luận', status: exceptions.some((e) => e.sev === 'P0') ? 'ERR' : (exceptions.length ? 'WARN' : 'DONE'), summary: `${exceptions.filter((e) => e.sev === 'P0').length} P0 • ${exceptions.filter((e) => e.sev === 'P1').length} P1 • ${exceptions.filter((e) => e.sev === 'P2').length} P2 (${durationMs}ms, 0 token).` }
      ],
      metrics: { totalVouchers: allVouchers.length, inPeriodCount: inPeriod.length, totalInAmt: Math.round(totalInAmt), totalOutAmt: Math.round(totalOutAmt), unpostedCount: unpostedInvoices.length, dupCount: dups.length, cashRiskCount: cashRisk.length, outlierCount: outliers.length, weekendLargeCount: weekendLarge.length, sensitiveCitCount: sensitiveCit.length, multiFlagCount },
      multiFlagItems: Array.from(flagCountById.entries())
        .filter((e) => e[1] >= 2)
        .map(([id, cnt]) => {
          const v = voucherById.get(id) || {};
          return { id, code: v.code || id, docDate: v.docDate || '', partner: v.partner || '', amount: Math.round(Number(v.amount) || 0), flagCount: cnt, reasons: flagReasonsById.get(id) || [] };
        })
        .sort((a, b) => (b.flagCount - a.flagCount) || (b.amount - a.amount))
        .slice(0, 15),
      flaggedItems: Array.from(flagCountById.entries())
        .map(([id, cnt]) => {
          const v = voucherById.get(id) || {};
          const reasons = flagReasonsById.get(id) || [];
          const sev = (cnt >= 2 || reasons.some((r) => r.includes('Trùng'))) ? 'P0' : (reasons.some((r) => r.includes('chuyển khoản') || r.includes('Chưa khớp') || r.includes('TNDN')) ? 'P1' : 'P2');
          return { id, sev, code: v.code || id, docDate: v.docDate || '', partner: v.partner || '', amount: Math.round(Number(v.amount) || 0), flagCount: cnt, reasons };
        })
        .sort((a, b) => ({ P0: 0, P1: 1, P2: 2 }[a.sev] - { P0: 0, P1: 1, P2: 2 }[b.sev]) || (b.flagCount - a.flagCount) || (b.amount - a.amount)),
      exceptions,
      aiPromptCompact
    };
  }

