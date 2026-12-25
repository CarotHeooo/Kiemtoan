  /* ==================== v9.65: NHẬP HÀNG LOẠT CSV 5.000+ HĐ & XUẤT BÁO CÁO SAI LỆCH ==================== */
  let aiExFilter = 'ALL';

  function _normalizeImportDate(raw) {
    const s = String(raw || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    return s;
  }

  function _parseVnMoney(raw) {
    let s = String(raw || '').trim().replace(/[đ₫\s]/gi, '');
    if (!s) return 0;
    if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');
    const n = Number(s);
    return Number.isFinite(n) ? Math.round(n) : 0;
  }

  function _splitDelimitedLine(line, delim) {
    const out = [];
    let cur = '', inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
        else inQ = !inQ;
      } else if (ch === delim && !inQ) {
        out.push(cur.trim()); cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  }

  function parseBulkInvoicesCsv(text) {
    const raw = String(text || '').replace(/^\uFEFF/, '');
    const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (!lines.length) return { vouchers: [], skipped: 0 };
    const headLine = lines[0];
    const delim = headLine.includes('\t') ? '\t' : ((headLine.split(';').length > headLine.split(',').length) ? ';' : ',');
    const headers = _splitDelimitedLine(headLine, delim).map((h) => h.toLowerCase().trim());
    const findIdx = (keys) => headers.findIndex((h) => keys.some((k) => h === k || h.includes(k)));
    const idxCode = findIdx(['code', 'số hđ', 'so hd', 'số hóa đơn', 'so hoa don', 'mã ct', 'ma ct', 'invoice']);
    const idxDate = findIdx(['docdate', 'date', 'ngày', 'ngay']);
    const idxType = findIdx(['type', 'loại', 'loai']);
    const idxPartner = findIdx(['partner', 'đối tác', 'doi tac', 'ncc', 'khách hàng', 'khach hang', 'vendor', 'customer']);
    const idxAmt = findIdx(['amount', 'số tiền', 'so tien', 'tổng tiền', 'tong tien', 'thành tiền', 'thanh tien', 'total']);
    const idxVat = findIdx(['vatrate', 'vat', 'thuế suất', 'thue suat', 'gtgt']);
    const idxPay = findIdx(['paymentmethod', 'paymethod', 'thanh toán', 'thanh toan', 'pttt', 'payment']);
    const idxDesc = findIdx(['desc', 'diễn giải', 'dien giai', 'nội dung', 'noi dung', 'note']);

    const startRow = (idxCode >= 0 || idxDate >= 0 || idxAmt >= 0) ? 1 : 0;
    const vouchers = [];
    let skipped = 0;
    const stamp = Date.now();
    for (let i = startRow; i < lines.length; i++) {
      const cols = _splitDelimitedLine(lines[i], delim);
      const get = (idx, fallback) => (idx >= 0 ? cols[idx] : cols[fallback]) || '';
      const code = String(get(idxCode, 0)).trim();
      const docDate = _normalizeImportDate(get(idxDate, 1));
      const rawType = String(get(idxType, 2)).trim().toLowerCase();
      const partner = String(get(idxPartner, 3)).trim();
      const amount = _parseVnMoney(get(idxAmt, 4));
      if (!code && !amount) { skipped++; continue; }
      let type = 'Hóa đơn đầu vào';
      if (rawType.includes('ra') || rawType.includes('out') || rawType.includes('bán') || rawType.includes('ban')) type = 'Hóa đơn đầu ra';
      else if (rawType.includes('chi')) type = 'Phiếu chi';
      else if (rawType.includes('thu')) type = 'Phiếu thu';
      const vatRaw = String(get(idxVat, 5)).replace('%', '').trim();
      const vatRate = vatRaw === '' ? 10 : (Number.isFinite(Number(vatRaw)) ? Number(vatRaw) : 10);
      const paymentMethod = String(get(idxPay, 6)).trim(); // trống = chưa rõ, không tự coi là chuyển khoản
      const desc = String(get(idxDesc, 7)).trim() || `${type} ${code}`.trim();
      vouchers.push({
        id: `imp_${stamp}_${i}`,
        code: code || `HD-IMP-${i}`,
        docNo: code || `HD-IMP-${i}`,
        docDate,
        type,
        partner,
        amount,
        vatRate,
        paymentMethod,
        desc,
        voided: false
      });
    }
    return { vouchers, skipped };
  }

  function importBulkInvoicesCsv(text) {
    if (!state) loadState();
    const parsed = parseBulkInvoicesCsv(text);
    if (!parsed.vouchers.length) {
      notify('Không đọc được dòng hóa đơn hợp lệ nào từ file CSV.', 'warn');
      return { added: 0, skipped: parsed.skipped, pipeline: null };
    }
    if (!Array.isArray(state.vouchers)) state.vouchers = [];
    const rejected = [];
    const accepted = [];
    parsed.vouchers.forEach((v) => {
      let why = '';
      if (!isValidIsoDate(v.docDate)) why = 'ngày không hợp lệ';
      else if (!(Number(v.amount) > 0)) why = 'số tiền không hợp lệ';
      else if (isPeriodLocked(v.docDate)) why = 'kỳ đã khóa';
      if (why) rejected.push(`${v.code}: ${why}`); else accepted.push(v);
    });
    if (!accepted.length) {
      notify(`Không nhập được dòng nào. ${rejected.slice(0, 5).join('; ')}`, 'warn');
      return { added: 0, skipped: parsed.skipped + rejected.length, rejected, pipeline: null };
    }
    accepted.forEach((v) => state.vouchers.push(v));
    if (typeof saveState === 'function') saveState();
    const pipeline = runProactiveAuditPipeline();
    if (typeof render === 'function') render();
    notify(`Đã nhập ${accepted.length} chứng từ${rejected.length ? `, TỪ CHỐI ${rejected.length}: ${rejected.slice(0, 5).join('; ')}` : ''}.`, rejected.length ? 'warn' : 'success');
    return { added: accepted.length, skipped: parsed.skipped + rejected.length, rejected, pipeline };
  }

  function importBulkInvoicesFile(inputEl) {
    const file = inputEl && inputEl.files && inputEl.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try { importBulkInvoicesCsv(String(reader.result || '')); }
      finally { inputEl.value = ''; }
    };
    reader.onerror = () => { notify('Không đọc được file đã chọn.', 'error'); inputEl.value = ''; };
    reader.readAsText(file, 'utf-8');
  }

  function exportExceptionsCsv() {
    const p = runProactiveAuditPipeline();
    const csvCell = (v) => {
      let t = String(v ?? '');
      if (/^[\s]*[=+\-@\t\r]/.test(t) && !/^-?\d+(\.\d+)?$/.test(t.trim())) t = "'" + t;
      return '"' + t.replace(/"/g, '""') + '"';
    };
    const header = ['MucDo', 'LoaiSaiSot', 'MaChungTu', 'Ngay', 'DoiTac', 'SoTien', 'SoCoRuiRo', 'LyDoViSaoCoLoi', 'HuongXuLy'];
    const rows = [header];
    if (p.flaggedItems && p.flaggedItems.length) {
      p.flaggedItems.forEach((it) => {
        const action = it.sev === 'P0' ? 'Kiểm tra chứng từ gốc & loại trùng/sai lệch ngay' : (it.sev === 'P1' ? 'Bổ sung hồ sơ/ủy nhiệm chi/hạch toán đầy đủ' : 'Chọn mẫu xác minh thực tế giao dịch');
        const _factual = (it.reasons || []).some((r) => /Trùng|trùng|lệch/i.test(r));
        rows.push([it.sev, _factual ? 'Sai sot chac chan (factual)' : 'Nghi van can xac minh (judgmental)', it.code, it.docDate, it.partner, it.amount, it.flagCount, (it.reasons || []).join('; '), action]);
      });
    } else {
      p.exceptions.forEach((e) => {
        rows.push([e.sev, e.misstatementLabel || 'Nghi van can xac minh (judgmental)', e.code, '', '', e.amount || 0, 1, e.why, e.action]);
      });
    }
    const csv = '\uFEFF' + rows.map((r) => r.map(csvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `BaoCao_SaiLech_AuditPro_${todayISO()}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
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
      challenges.push(`Thuế TNDN/GTGT đang dùng mốc hiệu lực ${state.taxPolicy.effectiveDate} (${state.taxPolicy.citRatePct}%). Cần chuyên gia thuế xác nhận văn bản còn hiệu lực.`);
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


