  function syncBottomAccBar() {
    const doc = global.document;
    if (!doc) return;
    doc.querySelectorAll('#bottomBarAccounting .tab-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.accBottom === activeModule);
    });
  }

  function openModule(modId) {
    if (!MODULES.some((m) => m.id === modId)) return false;
    activeModule = modId;
    render();
    return true;
  }

  function render() {
    const root = global.document && global.document.getElementById('accountingProRoot');
    if (!root) return;
    if (!state) loadState();
    const regimeOpts = Object.values(REGIMES).map((r) => `<option value="${r.id}" ${state.regime === r.id ? 'selected' : ''}>${esc(r.label)}</option>`).join('');
    root.innerHTML = `
      <div class="ap-acc-root">
        <div class="ap-acc-hero">
          <div class="ap-acc-hero-top">
            <div class="ap-acc-hero-title-row">
              <h2>Kế Toán Tổng Hợp</h2>
              <span class="ap-acc-badge">Kỳ ${esc(state.periodLabel)}</span>
            </div>
            <div class="ap-acc-hero-actions">
              <div class="expert-slot expert-slot-acc" aria-label="Vị trí nút 8 AI Chuyên Gia"></div>
              <button type="button" class="ap-acc-hero-ledger-btn ${activeModule === 'ledgers' ? 'active' : ''}" data-acc-nav="ledgers">📚 Sổ kế toán</button>
            </div>
          </div>
          <div class="ap-acc-toolbar" style="margin-bottom:6px;">
            <select id="accWorkspaceSelect" aria-label="Chọn hồ sơ công ty">
              ${listWorkspaces().map((w) => `<option value="${esc(w.id)}" ${w.id === getActiveWorkspaceId() ? 'selected' : ''}>🏢 ${esc(w.name)}</option>`).join('')}
            </select>
            <button type="button" class="btn-secondary btn-sm" style="flex:0 0 auto;min-height:40px;" data-acc-act="ws-add">+ Công ty</button>
          </div>
          <div class="ap-acc-toolbar">
            <select id="accRegimeSelect" aria-label="Chế độ kế toán">${regimeOpts}</select>
            <input id="accSearchInput" type="search" value="${esc(searchQuery)}" placeholder="Tìm nghiệp vụ, tài khoản, chứng từ..." />
          </div>
          <button type="button" class="ap-acc-ai-hero" data-acc-nav="ai">🤖 AI Kế toán <span>Chẩn đoán số liệu • Hỏi đáp • Cầu nối AuditPro</span></button>
        </div>
        ${activeModule === 'smart_scan' ? '' : `<div class="ap-acc-nav-strip">
          ${MODULES.filter((m) => m.id !== 'ai' && m.id !== 'ledgers').map((m) => `<button type="button" class="ap-acc-pill ${activeModule === m.id ? 'active' : ''}" data-acc-nav="${m.id}">${m.ico} ${esc(m.title)}</button>`).join('')}
        </div>`}
        ${renderModuleContent()}
      </div>`;
    bindEvents(root);
    syncBottomAccBar();
    if (activeModule === 'smart_scan' && global.SmartScanAccounting) {
      const ssaHost = root.querySelector('#smartScanAccountingRoot');
      if (ssaHost) global.SmartScanAccounting.renderPanel(ssaHost);
    }
  }

  function bindEvents(root) {
    const regSel = root.querySelector('#accRegimeSelect');
    if (regSel) {
      regSel.onchange = function () {
        if (this.value === state.regime) return;
        const ok = typeof global.confirm === 'function' ? global.confirm('Đổi chế độ kế toán? TK mặc định của chế độ mới sẽ được BỔ SUNG; TK và số dư hiện có được giữ nguyên. Lưu ý: tên TK 6421/6422 khác nhau giữa TT99 và TT133 — hãy rà soát lại.') : true;
        if (!ok) { this.value = state.regime; return; }
        createAutoBackup('Trước khi đổi chế độ kế toán');
        state.regime = this.value;
        const haveCodes = new Set(state.accounts.map((a) => a.code));
        seedAccountsForRegime(this.value).forEach((a) => { if (!haveCodes.has(a.code)) state.accounts.push(a); });
        state.accounts.sort((a, b) => String(a.code).localeCompare(String(b.code)));
        addAccLog('Đổi chế độ kế toán', REGIMES[this.value].label);
        saveState();
        render();
      };
    }
    const sInp = root.querySelector('#accSearchInput');
    if (sInp) {
      sInp.oninput = function () {
        searchQuery = this.value;
        render();
        const nextInp = root.querySelector('#accSearchInput');
        if (nextInp) { nextInp.focus(); nextInp.setSelectionRange(searchQuery.length, searchQuery.length); }
      };
    }
    const aiInput = root.querySelector('#accAiChatInput');
    if (aiInput) {
      aiInput.onkeydown = function (ev) {
        if (ev.key === 'Enter' && !ev.shiftKey) {
          ev.preventDefault();
          const txt = this.value;
          if (txt.trim()) { this.value = ''; sendAccountingAiChat(txt); }
        }
      };
    }
    const aiMsgsBox = root.querySelector('#accAiChatMsgs');
    if (aiMsgsBox && aiChatHistory.length) aiMsgsBox.scrollTop = aiMsgsBox.scrollHeight;
    const wsSel = root.querySelector('#accWorkspaceSelect');
    if (wsSel) {
      wsSel.onchange = function () {
        const res = switchWorkspace(this.value);
        if (res.ok) notify(`Đã chuyển sang hồ sơ: ${res.workspace.name}`, 'success');
        else notify(res.error, 'error');
      };
    }
    const invSel = root.querySelector('#accInvMethod');
    if (invSel) {
      invSel.onchange = function () {
        state.invMethod = this.value;
        addAccLog('Đổi phương pháp tồn kho', this.value);
        saveState();
        render();
      };
    }

    root.querySelectorAll('[data-acc-nav]').forEach((btn) => {
      btn.onclick = function () { activeModule = this.getAttribute('data-acc-nav'); render(); };
    });
    root.querySelectorAll('[data-acc-toggle]').forEach((btn) => {
      btn.onclick = function () {
        const code = this.getAttribute('data-acc-toggle');
        const acc = findAccount(code);
        if (!acc) return;
        acc.active = acc.active === false ? true : false;
        addAccLog(acc.active ? 'Mở khóa TK' : 'Khóa TK', code);
        saveState();
        render();
      };
    });
    root.querySelectorAll('[data-acc-void-vc]').forEach((btn) => {
      btn.onclick = function () {
        const id = this.getAttribute('data-acc-void-vc');
        const v = state.vouchers.find((x) => x.id === id);
        if (!v) return;
        const linkedJe = (state.journalEntries || []).find((j) => j.voucherId === v.id && !j.voided && !j.reversedById);
        if (linkedJe) { notify(`Chứng từ ${v.docNo} đã ghi sổ (${linkedJe.code}). Hãy đảo bút toán đó trước, rồi mới hủy chứng từ.`, 'error'); return; }
        const ok = typeof global.confirm === 'function' ? global.confirm(`Hủy lưu vết chứng từ ${v.docNo}? (Không xóa vật lý)`) : true;
        if (!ok) return;
        v.voided = true;
        v.status = 'Đã hủy';
        v.history.push({ at: new Date().toISOString(), action: 'Hủy lưu vết', note: 'Theo xác nhận người dùng' });
        addAccLog('Hủy chứng từ', v.docNo);
        saveState();
        render();
      };
    });
    root.querySelectorAll('[data-acc-tpl]').forEach((btn) => {
      btn.onclick = function () {
        const t = this.getAttribute('data-acc-tpl');
        const map = {
          sale: ['131', '511', 'Doanh thu bán hàng'],
          buy: ['156', '331', 'Mua hàng nhập kho'],
          cash: ['1111', '131', 'Thu tiền mặt khách hàng'],
          salary: [state.regime === 'TT133_2016' ? '6422' : '6421', '334', 'Chi phí tiền lương phải trả']
        };
        const p = map[t];
        if (!p) return;
        const dEl = root.querySelector('#accJeDebitAcc');
        const cEl = root.querySelector('#accJeCreditAcc');
        const descEl = root.querySelector('#accJeDesc');
        if (dEl) dEl.value = p[0];
        if (cEl) cEl.value = p[1];
        if (descEl && !descEl.value) descEl.value = p[2];
      };
    });

    root.querySelectorAll('[data-acc-act]').forEach((btn) => {
      btn.onclick = function () { handleAction(this.getAttribute('data-acc-act'), root, this); };
    });
  }

  function handleAction(act, root, btn) {
    const val = (id) => { const el = root.querySelector('#' + id); return el ? el.value : ''; };
    if (act === 'auto-backup') {
      const r = createAutoBackup('Sao lưu thủ công từ Tổng quan');
      notify(r.ok ? 'Đã sao lưu tự động trong máy (' + r.count + '/3 bản).' : r.error, r.ok ? 'success' : 'error');
      if (r.ok) render();
      return;
    }
    if (act === 'restore-auto-backup') {
      const list = listAutoBackups();
      if (!list.length) return notify('Chưa có bản sao lưu tự động nào.', 'warn');
      const okRestore = typeof global.confirm === 'function' ? global.confirm('Khôi phục bản sao lưu tự động gần nhất (' + list[0].at + ')? Dữ liệu hiện tại sẽ được sao lưu trước.') : true;
      if (!okRestore) return;
      const r = restoreAutoBackup(0);
      notify(r.ok ? 'Đã khôi phục bản sao lưu ' + r.at : r.error, r.ok ? 'success' : 'error');
      if (r.ok) render();
      return;
    }
    if (act === 'mark-self-reviewed') {
      const r = markSelfReviewed('');
      notify(r.ok ? 'Đã đánh dấu Đã tự soát kỳ ' + state.periodLabel : r.error, r.ok ? 'success' : 'error');
      render();
      return;
    }
    if (act === 'open-guide') {
      if (typeof global.switchTab === 'function') global.switchTab('guide');
      else notify('Mở mục Khác → Hướng dẫn sử dụng.', 'info');
      return;
    }
    if (act === 'toggle-period-lock') {
      const ym = state.periodLabel;
      if (isPeriodLocked(ym)) {
        const reason = (typeof global.prompt === 'function') ? global.prompt(`Nhập lý do mở khóa kỳ ${ym}:`) : '';
        const res = unlockPeriod(ym, 'Người dùng', reason || '');
        if (!res.ok) notify(res.error, 'error');
        else { notify(`Đã mở khóa kỳ ${ym}`, 'success'); render(); }
      } else {
        const res = lockPeriod(ym, 'Người dùng');
        if (!res.ok) notify(res.error, 'error');
        else { notify(`Đã khóa kỳ ${ym}`, 'success'); render(); }
      }
      return;
    }
    if (act === 'reverse-je') {
      const jeId = btn && btn.dataset ? btn.dataset.jeId : '';
      const reason = (typeof global.prompt === 'function') ? global.prompt('Nhập lý do đảo bút toán (Storno):') : '';
      const res = reverseJournalEntry(jeId, reason || '', 'Người dùng', todayISO());
      if (!res.ok) notify(res.error, 'error');
      else { notify(`Đã tạo bút toán đảo ${res.reversal.code}`, 'success'); render(); }
      return;
    }
    if (act === 'r2-push') {
      notify('Đang đẩy dữ liệu kế toán lên Cloud…', 'info');
      syncAccountingToR2().then((r) => notify(r.ok ? 'Đã đẩy lên Cloud (' + r.bytes + ' bytes).' : r.error, r.ok ? 'success' : 'error'))
        .catch((e) => notify('Lỗi đẩy R2: ' + (e && e.message), 'error'));
      return;
    }
    if (act === 'r2-pull') {
      const okPull = typeof global.confirm === 'function' ? global.confirm('Kéo dữ liệu từ Cloud sẽ THAY THẾ dữ liệu kế toán hiện tại (bản hiện tại được sao lưu dự phòng trong máy). Tiếp tục?') : true;
      if (!okPull) return;
      notify('Đang kéo dữ liệu từ Cloud…', 'info');
      restoreAccountingFromR2().then((r) => { notify(r.ok ? 'Đã khôi phục từ Cloud: ' + r.accounts + ' TK, ' + r.vouchers + ' chứng từ.' : r.error, r.ok ? 'success' : 'error'); if (r.ok) render(); })
        .catch((e) => notify('Lỗi kéo R2: ' + (e && e.message), 'error'));
      return;
    }
    if (act === 'change-period') {
      const ym = val('accPeriodPicker');
      const r = setActivePeriod(ym);
      notify(r.ok ? `Đã chuyển sang kỳ ${r.period}` : r.error, r.ok ? 'success' : 'error');
      if (r.ok) render();
      return;
    }
    if (act === 'import-json-btn') {
      const inp = root.querySelector('#accImportJsonInput');
      if (inp) {
        inp.value = '';
        inp.onchange = function () {
          const f = inp.files && inp.files[0];
          if (!f) return;
          const reader = new FileReader();
          reader.onload = function () {
            const r = importJsonBackup(String(reader.result || ''));
            notify(r.ok ? `Đã khôi phục ${r.accounts} TK, ${r.journalEntries} bút toán` : r.error, r.ok ? 'success' : 'error');
            if (r.ok) render();
          };
          reader.readAsText(f, 'utf-8');
        };
        inp.click();
      }
      return;
    }
    if (act === 'tpl-sale-vat' || act === 'tpl-buy-vat') {
      const isSale = act === 'tpl-sale-vat';
      const amtStr = typeof global.prompt === 'function' ? global.prompt(isSale ? 'Tổng tiền BÁN (gồm VAT, VNĐ):' : 'Tổng tiền MUA (gồm VAT, VNĐ):', '11000000') : '';
      if (!amtStr) return;
      const vatStr = typeof global.prompt === 'function' ? global.prompt('Thuế suất GTGT (%):', '10') : '10';
      const discStr = typeof global.prompt === 'function' ? global.prompt('Chiết khấu / giảm giá trước VAT (VNĐ):', '0') : '0';
      const paidStr = typeof global.prompt === 'function' ? global.prompt(isSale ? 'Khách trả ngay (VNĐ):' : 'Trả ngay NCC (VNĐ):', '0') : '0';
      const opts = { amount: parseMoneyVN(amtStr) || 0, vatRate: Number(vatStr) || 0, discount: parseMoneyVN(discStr) || 0, paidNow: parseMoneyVN(paidStr) || 0, isGross: true };
      const built = isSale ? buildSaleJournalLines(opts) : buildPurchaseJournalLines(opts);
      const dt = val('accJeDate') || todayISO();
      const desc = val('accJeDesc').trim() || (isSale ? `Bán hàng tách VAT ${opts.vatRate}%` : `Mua hàng tách VAT ${opts.vatRate}%`);
      const res = postJournalEntry({ date: dt, desc, lines: built.lines });
      notify(res.ok ? `Đã ghi sổ ${res.entry.code} (${built.lines.length} dòng tách VAT)` : (res.errors || []).join(' | '), res.ok ? 'success' : 'error');
      if (res.ok) render();
      return;
    }
    if (act === 'inv-txn') {
      const r = recordInventoryTxn({ itemCode: val('accTxCode'), kind: val('accTxDir'), qty: Number(val('accTxQty')), unitCost: Number(val('accTxCost')), date: val('accTxDate') });
      notify(r.ok ? `Đã ghi ${r.txn.dir} ${r.txn.qty} ${r.txn.itemCode}` : r.error, r.ok ? 'success' : 'error');
      if (r.ok) render();
      return;
    }
    if (act === 'post-cost-transfer') {
      const r = postCostingTransfer({ date: state.periodEnd || lastDayOfMonth(state.periodLabel), finishedCost: Number(val('accCostTransferAmt')) || 0, targetAcc: val('accCostTransferTarget') || '155' });
      notify(r.ok ? `Đã kết chuyển: sang 154 (${fmt(r.transferredTo154)})` + (r.transferredOut154 > 0 ? ` • sang ${r.targetAcc} (${fmt(r.transferredOut154)})` : '') : r.error, r.ok ? 'success' : 'error');
      if (r.ok) render();
      return;
    }
    if (act === 'post-dep') {
      const r = postMonthlyDepreciation(state.periodEnd || lastDayOfMonth(state.periodLabel));
      notify(r.ok ? `Đã ghi khấu hao tháng (${r.entry.code})` : (r.error || (r.errors || []).join(' | ')), r.ok ? 'success' : 'error');
      if (r.ok) render();
      return;
    }
    if (act === 'post-payroll') {
      const gross = Number(val('accPrGross')) || 0;
      const dep = Number(val('accPrDep')) || 0;
      const bonus = Number(val('accPrBonus')) || 0;
      const allRows = state.payrollRows || [];
      const rows = allRows.filter((x) => x && !x.postedAt && (!x.periodLabel || x.periodLabel === state.periodLabel));
      const uiDed = Math.max(0, Number(val('accPrDeduction')) || 0);
      const uiAllow = Math.max(0, Number(val('accPrAllowance')) || 0);
      const uiInsAllow = Math.max(0, Number(val('accPrInsAllowance')) || 0);
      if (rows.length && (uiDed > 0 || bonus > 0 || uiAllow > 0 || uiInsAllow > 0)) return notify('Form đang có số thưởng/phụ cấp/khoản trừ chưa được thêm vào bảng lương. Hãy bấm "Tính & Thêm vào bảng lương" trước, hoặc xóa về 0 để ghi các dòng đã có.', 'warn');
      if (!rows.length && allRows.some((x) => x && !x.postedAt && x.periodLabel && x.periodLabel !== state.periodLabel)) return notify('Bảng lương có dòng thuộc kỳ khác chưa ghi. Hãy chuyển về đúng kỳ của dòng lương trước khi ghi sổ.', 'warn');
      const agg = rows.length ? rows.reduce((a, x) => {
        a.totalIncome += Number(x.totalIncome) || 0; a.orgIns += Number(x.orgIns) || 0; a.empIns += Number(x.empIns) || 0; a.pit += Number(x.pit) || 0;
        ['bhxh', 'bhyt', 'bhtn'].forEach((k) => { a.empInsBreakdown[k] += Number(x.empInsBreakdown && x.empInsBreakdown[k]) || 0; a.orgInsBreakdown[k] += Number(x.orgInsBreakdown && x.orgInsBreakdown[k]) || 0; });
        if ((Number(x.deduction) || 0) > 0) a.deductions.push({ account: String(x.deductionAcc || '3388'), amount: Number(x.deduction) });
        const expAcc = String(x.expenseAcc || (state.regime === 'TT133_2016' ? '6422' : '6421'));
        const expAmt = Math.round((Number(x.totalIncome) || 0) + (Number(x.orgIns) || 0));
        const found = a.expenseAllocations.find((e) => e.account === expAcc);
        if (found) found.amount += expAmt; else a.expenseAllocations.push({ account: expAcc, amount: expAmt });
        return a;
      }, { totalIncome: 0, deductions: [], orgIns: 0, empIns: 0, pit: 0, empInsBreakdown: { bhxh: 0, bhyt: 0, bhtn: 0 }, orgInsBreakdown: { bhxh: 0, bhyt: 0, bhtn: 0 }, expenseAllocations: [] }) : null;
      const hasBreakdown = rows.length && rows.every((x) => x.empInsBreakdown && x.orgInsBreakdown);
      if (agg && !hasBreakdown) { delete agg.empInsBreakdown; delete agg.orgInsBreakdown; }
      const totalDed = agg && agg.deductions ? agg.deductions.reduce((s, x) => s + (Number(x.amount) || 0), 0) : uiDed;
      const directAgg = { deductions: uiDed > 0 ? [{ account: val('accPrDeductionAcc') || '3388', amount: uiDed }] : [], expenseAcc: val('accPrExpenseAcc') || (state.regime === 'TT133_2016' ? '6422' : '6421') };
      const r = postPayrollEntry(state.periodEnd || lastDayOfMonth(state.periodLabel), gross, dep, bonus, totalDed, agg && agg.totalIncome > 0 ? agg : directAgg);
      if (r.ok && rows.length) {
        rows.forEach((x) => { x.periodLabel = state.periodLabel; x.postedAt = new Date().toISOString(); x.postedJournalId = r.entry && r.entry.id; });
        saveState();
      }
      notify(r.ok ? `Đã ghi bút toán lương & BH (${r.entry.code})` : (r.error || (r.errors || []).join(' | ')), r.ok ? 'success' : 'error');
      if (r.ok) render();
      return;
    }
    if (act === 'arap-pay') {
      const id = btn.getAttribute('data-id');
      const it = (state.arApItems || []).find((x) => x && x.id === id);
      if (!it) return;
      const remain = Math.max(0, (Number(it.amount) || 0) - (Number(it.paid) || 0));
      const paidStr = typeof global.prompt === 'function' ? global.prompt(`Tổng số tiền ĐÃ thanh toán cho ${it.party} (tối đa ${fmt(it.amount)}, còn lại ${fmt(remain)}):`, String(it.paid || 0)) : '';
      if (paidStr === null || paidStr === '') return;
      const accStr = typeof global.prompt === 'function' ? global.prompt('Thu/chi qua TK nào? Nhập 111 (tiền mặt) hoặc 112 (ngân hàng):', '112') : '112';
      if (accStr === null) return;
      const dateStr = typeof global.prompt === 'function' ? global.prompt('Ngày thanh toán (YYYY-MM-DD, để trống = hôm nay):', todayISO()) : todayISO();
      if (dateStr === null) return;
      const r = updateArApPayment(id, parseMoneyVN(paidStr), String(accStr).trim(), String(dateStr || '').trim() || undefined);
      notify(r.ok ? 'Đã cập nhật thanh toán công nợ' : r.error, r.ok ? 'success' : 'error');
      if (r.ok) render();
      return;
    }
    if (act === 'arap-del') {
      const id = btn.getAttribute('data-id');
      const r = deleteArApItem(id);
      notify(r.ok ? 'Đã xóa khoản công nợ' : r.error, r.ok ? 'success' : 'error');
      if (r.ok) render();
      return;
    }
    if (act === 'export-json') return exportJsonBackup();
    if (act === 'export-csv') return exportLedgerCsv();
    if (act === 'export-vat-in') return exportVatScheduleCsv('IN');
    if (act === 'export-vat-out') return exportVatScheduleCsv('OUT');
    if (act === 'add-acc') {
      const code = val('accNewCode').trim();
      const name = val('accNewName').trim();
      if (!/^\d{3,6}$/.test(code) || !name) return notify('Mã TK phải gồm 3–6 chữ số và có tên.', 'warn');
      if (findAccount(code)) return notify('Mã tài khoản đã tồn tại.', 'warn');
      const openD = Number(val('accNewOpenD')) || 0, openC = Number(val('accNewOpenC')) || 0;
      if (openD < 0 || openC < 0) return notify('Số dư đầu kỳ không được âm.', 'warn');
      if (openD > 0 && openC > 0) return notify('Một TK chỉ ghi số dư đầu kỳ một bên Nợ hoặc Có.', 'warn');
      const parentWithData = state.accounts.find((a) => a && code.startsWith(a.code) && a.code !== code && ((Number(a.openD) || 0) > 0 || (Number(a.openC) || 0) > 0));
      if (parentWithData) return notify(`TK tổng hợp ${parentWithData.code} đang có số dư đầu kỳ. Hãy chuyển số dư sang TK chi tiết trước để tránh cộng trùng.`, 'warn');
      state.accounts.push({ code, name, group: code[0], level: code.length >= 4 ? 2 : 1, nature: (code[0] === '1' || code[0] === '2' || code[0] === '6' || code[0] === '8') ? 'D' : 'C', active: true, openD, openC });
      state.accounts.sort((a, b) => a.code.localeCompare(b.code));
      addAccLog('Thêm TK', `${code} — ${name}`);
      saveState(); render(); notify('Đã thêm tài khoản ' + code, 'success');
    } else if (act === 'add-vc') {
      const res = addVoucher({
        type: val('accVcType'), docNo: val('accVcNo'), docDate: val('accVcDate'),
        party: val('accVcParty'), amount: val('accVcAmount'), vatRate: val('accVcVat'),
        debitAcc: val('accVcDebit'), creditAcc: val('accVcCredit'), desc: val('accVcDesc')
      });
      if (!res.ok) {
        const msg = root.querySelector('#accVcMsg');
        if (msg) msg.innerHTML = `<div class="ap-acc-note err">${res.errors.map(esc).join('<br/>')}</div>`;
        return;
      }
      render();
      if (res.warnings.length) notify('Đã lưu kèm cảnh báo: ' + res.warnings[0], 'warn');
      else notify('Đã lưu chứng từ ' + res.voucher.docNo, 'success');
    } else if (act === 'preview-je' || act === 'post-je') {
      const entry = {
        date: val('accJeDate'), desc: val('accJeDesc'),
        lines: [
          { account: val('accJeDebitAcc'), debit: Number(val('accJeDebitAmt')) || 0, credit: 0 },
          { account: val('accJeCreditAcc'), debit: 0, credit: Number(val('accJeCreditAmt')) || 0 }
        ]
      };
      const box = root.querySelector('#accJeMsg');
      if (act === 'preview-je') {
        const v = validateJournalEntry(entry);
        if (box) box.innerHTML = `<div class="ap-acc-note ${v.ok ? 'ok' : 'err'}">${v.ok ? `Hợp lệ: Tổng Nợ = Tổng Có = ${fmt(v.totalDebit)}.` : v.errors.map(esc).join('<br/>')}${v.warnings.length ? '<br/><em>' + v.warnings.map(esc).join(' | ') + '</em>' : ''}</div>`;
      } else {
        const res = postJournalEntry(entry);
        if (!res.ok) {
          if (box) box.innerHTML = `<div class="ap-acc-note err">${res.errors.map(esc).join('<br/>')}</div>`;
          return;
        }
        render();
        notify('Đã ghi sổ ' + res.entry.code, 'success');
      }
    } else if (act === 'recon-bank') {
      const lines = val('accBankPaste').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const rows = lines.map((l) => {
        const p = l.split('|').map((x) => x.trim());
        let d = p[0] || '';
        const dm = d.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
        if (dm) d = dm[3] + '-' + dm[2].padStart(2, '0') + '-' + dm[1].padStart(2, '0');
        return { date: d, amount: parseMoneyVN(p[1]), desc: p[2] || '' };
      });
      const res = reconcileBank(rows);
      const box = root.querySelector('#accBankResult');
      if (box) {
        box.innerHTML = `<div class="ap-acc-note info">Khớp hoàn toàn: <strong>${res.exact.length}</strong> • Khớp một phần (≤3 ngày): <strong>${res.partial.length}</strong> • NH chưa ghi sổ: <strong>${res.bankOnly.length}</strong> • Sổ chưa có sao kê: <strong>${res.ledgerOnly.length}</strong> • Nghi trùng: <strong>${res.dupBank.length}</strong> • Dòng sao kê không hợp lệ: <strong>${(res.invalidRows || []).length}</strong>.</div>`;
      }
    } else if (act === 'add-arap') {
      const party = val('accArParty').trim();
      const amount = Number(val('accArAmount')) || 0;
      const paid = Number(val('accArPaid')) || 0;
      if (!party || amount <= 0) return notify('Nhập đủ đối tượng và số tiền > 0.', 'warn');
      if (paid < 0 || paid > amount) return notify('Đã thanh toán phải từ 0 đến số tiền công nợ; trả thừa ghi riêng khoản trả trước.', 'warn');
      if (!isValidIsoDate(val('accArDue'))) return notify('Ngày đến hạn không hợp lệ.', 'warn');
      state.arApItems.unshift({ id: uid('ap'), kind: val('accArKind'), party, amount, paid, dueDate: val('accArDue'), docNo: val('accArDoc').trim() });
      addAccLog('Thêm công nợ', `${party}: ${fmt(amount)}`);
      saveState(); render();
    } else if (act === 'add-inv') {
      const code = val('accInvCode').trim(), name = val('accInvName').trim();
      if (!code || !name) return notify('Nhập mã và tên vật tư.', 'warn');
      if (state.inventoryItems.some((x) => String(x.code).toLowerCase() === code.toLowerCase())) return notify('Mã vật tư đã tồn tại.', 'warn');
      const openQty = Number(val('accInvQty')) || 0, openVal = Number(val('accInvVal')) || 0;
      if (openQty < 0 || openVal < 0) return notify('Số lượng/giá trị đầu kỳ không được âm.', 'warn');
      if (openQty === 0 && openVal !== 0) return notify('Có giá trị đầu kỳ nhưng số lượng = 0 — kiểm tra lại.', 'warn');
      state.inventoryItems.push({ id: uid('iv'), code, name, openQty, openVal });
      addAccLog('Thêm vật tư', `${code} — ${name}`);
      saveState(); render();
    } else if (act === 'add-fa') {
      const code = val('accFaCode').trim(), name = val('accFaName').trim(), cost = Number(val('accFaCost')) || 0;
      if (!code || !name || cost <= 0) return notify('Nhập mã, tên TSCĐ và nguyên giá > 0.', 'warn');
      if (state.fixedAssets.some((x) => String(x.code).toLowerCase() === code.toLowerCase())) return notify('Mã TSCĐ đã tồn tại.', 'warn');
      const lifeMonths = Number(val('accFaMonths'));
      if (!Number.isInteger(lifeMonths) || lifeMonths < 1) return notify('Số tháng sử dụng phải là số nguyên >= 1.', 'warn');
      state.fixedAssets.push({ id: uid('fa'), code, name, cost, lifeMonths, dept: val('accFaDept').trim(), startDate: todayISO() });
      addAccLog('Ghi tăng TSCĐ', `${code}: ${fmt(cost)}`);
      saveState(); render();
    } else if (act === 'add-pr') {
      const name = val('accPrName').trim(), gross = Number(val('accPrGross')) || 0;
      if (!name || gross <= 0) return notify('Nhập họ tên và lương Gross > 0.', 'warn');
      const ded = Number(val('accPrDeduction')) || 0;
      if (ded < 0) return notify('Khoản trừ lương không được âm.', 'warn');
      const calc = computePayroll(gross, val('accPrDep'), val('accPrBonus'), ded, state.periodEnd || lastDayOfMonth(state.periodLabel), { allowance: Number(val('accPrAllowance')) || 0, insurableAllowance: Number(val('accPrInsAllowance')) || 0 });
      if (calc.net < 0) return notify('Thực lĩnh âm — khoản trừ vượt thu nhập sau bảo hiểm và thuế.', 'warn');
      state.payrollRows.push(Object.assign({ id: uid('pr'), name, gross, periodLabel: state.periodLabel, expenseAcc: val('accPrExpenseAcc') || (state.regime === 'TT133_2016' ? '6422' : '6421'), deductionAcc: val('accPrDeductionAcc') || '3388', postedAt: '' }, calc));
      addAccLog('Tính lương', `${name}: thực lĩnh ${fmt(calc.net)}`);
      saveState(); render();
    } else if (act === 'calc-cost') {
      const res = computeCosting(val('accCost621'), val('accCost622'), val('accCost627'), val('accCostWipO'), val('accCostWipC'), val('accCostQty'), val('accCostMethod'), { wipCloseQty: Number(val('accCostWipQty')) || 0, equivPct: Number(val('accCostEquivPct')) || 0 });
      const box = root.querySelector('#accCostResult');
      if (box) box.innerHTML = `<div class="ap-acc-note ${res.ok ? 'ok' : 'err'}">${res.warnings && res.warnings.length ? esc(res.warnings.join(' ')) + '<br/>' : ''}Phương pháp: <strong>${esc(res.method)}</strong> • Tổng CP trong kỳ: <strong>${fmt(res.totalCost)}</strong> • Tổng giá thành Z = WIPđk + CP − WIPck = <strong>${fmt(res.totalZ)}</strong> • Giá thành đơn vị: <strong>${fmt(res.unitCost)}</strong>.</div>`;
    } else if (act === 'calc-bep') {
      const res = computeBreakEven(val('accBepFc'), val('accBepP'), val('accBepVc'));
      const box = root.querySelector('#accBepResult');
      if (box) box.innerHTML = res.ok
        ? `<div class="ap-acc-note ok">Lãi gộp đơn vị: <strong>${fmt(res.cm)}</strong> (${res.cmRatio}%) • Sản lượng hòa vốn: <strong>${fmtNum(res.bepQty)}</strong> SP • Doanh thu hòa vốn: <strong>${fmt(res.bepRevenue)}</strong>.</div>`
        : `<div class="ap-acc-note err">${esc(res.note)}</div>`;
    } else if (act === 'ai-send') {
      const inp = root.querySelector('#accAiChatInput');
      const txt = inp ? inp.value : '';
      if (!String(txt || '').trim()) return notify('Nhập câu hỏi trước khi gửi nhé.', 'info');
      if (inp) inp.value = '';
      sendAccountingAiChat(txt);
    } else if (act === 'ai-ex-filter') {
      aiExFilter = btn.getAttribute('data-ex-sev') || 'ALL';
      render();
    } else if (act === 'ai-export-exceptions') {
      exportExceptionsCsv();
    } else if (act === 'ai-template-invoices') {
      downloadCsvTemplate('invoices');
    } else if (act === 'ai-template-journal') {
      downloadCsvTemplate('journal');
    } else if (act === 'ai-template-bank') {
      downloadCsvTemplate('bank');
    } else if (act === 'wp-create') {
      const res = createWorkingPaper({ area: val('accWpArea'), title: val('accWpTitle'), preparer: val('accWpPreparer') });
      if (!res.ok) return notify(res.error, 'warn');
      render(); notify('Đã lập giấy tờ làm việc (Preparer đã ký).', 'success');
    } else if (act === 'wp-sign-reviewer' || act === 'wp-sign-partner') {
      const role = act === 'wp-sign-reviewer' ? 'reviewer' : 'partner';
      const res = signWorkingPaper(btn.getAttribute('data-id'), role, val('accWpSigner'));
      if (!res.ok) return notify(res.error, 'warn');
      render(); notify('Đã ký soát xét: ' + res.workingPaper.status, 'success');
    } else if (act === 'ai-explain-exceptions') {
      const p = runProactiveAuditPipeline();
      if (!p.exceptions.length) return notify('Không có sai lệch P0/P1 nào cần giải thích.', 'info');
      sendAccountingAiChat(`Hãy phân tích ngắn gọn nguyên nhân gốc, căn cứ pháp lý Việt Nam và thứ tự xử lý cho các sai lệch sau:\n${p.aiPromptCompact}`);
    } else if (act === 'ai-chip') {
      const q = btn.getAttribute('data-ai-q') || '';
      if (q) sendAccountingAiChat(q);
    } else if (act === 'ai-cancel') {
      aiChatReqSeq++;
      aiChatBusy = false;
      notify('Đã hủy yêu cầu AI đang chờ.', 'info');
      render();
    } else if (act === 'ai-clear') {
      aiChatReqSeq++;
      aiChatHistory = [];
      aiChatBusy = false;
      render();
    } else if (act === 'ai-toggle-mode') {
      aiChatReqSeq++;
      aiChatBusy = false;
      aiUseLocalOnly = !aiUseLocalOnly;
      render();
    } else if (act === 'ai-jump') {
      const mod = btn.getAttribute('data-jump-mod');
      if (mod) openModule(mod);
    } else if (act === 'ai-copy-msg') {
      const idx = Number(btn.getAttribute('data-msg-idx'));
      const m = aiChatHistory[idx];
      if (m && m.text) {
        if (global.navigator && global.navigator.clipboard && global.navigator.clipboard.writeText) {
          global.navigator.clipboard.writeText(m.text).then(() => notify('Đã sao chép trả lời AI', 'success')).catch(() => notify('Không sao chép được tự động', 'warn'));
        } else {
          notify('Trình duyệt không hỗ trợ copy tự động', 'info');
        }
      }
    } else if (act === 'ws-add') {
      const name = typeof global.prompt === 'function' ? global.prompt('Nhập tên công ty / hồ sơ kế toán mới:') : '';
      if (!name || !String(name).trim()) return;
      const res = createWorkspace(name);
      if (res.ok) notify(`Đã tạo & chuyển sang hồ sơ: ${res.workspace.name}`, 'success');
      else notify(res.error, 'error');
    } else if (act === 'closing-preview') {
      closingPreviewEntries = buildClosingEntries(state.periodEnd || lastDayOfMonth(state.periodLabel));
      render();
    } else if (act === 'closing-post') {
      const ok = typeof global.confirm === 'function' ? global.confirm('Xác nhận ghi sổ các bút toán kết chuyển cuối kỳ 911 → 421?') : true;
      if (!ok) return;
      const res = postClosingEntries(state.periodEnd || lastDayOfMonth(state.periodLabel));
      notify(res.ok ? `Đã kết chuyển ${res.posted} bút toán (LN ròng ${fmt(res.netProfit)}).` : (res.error || (res.errors || []).join('; ')), res.ok ? 'success' : 'error');
      render();
    } else if (act === 'calc-mat') {
      const fsNow = computeFinancialStatements();
      const bm = fsNow.revenue > 0 ? 'revenue' : (fsNow.assets > 0 ? 'assets' : 'profit');
      const m = computeMateriality(bm, bm === 'profit' ? 5 : 1, 75);
      const box = root.querySelector('#accMatOut');
      if (box) {
        box.innerHTML = `<div class="ap-acc-note ok"><strong>📐 Mức trọng yếu kiểm toán (từ BCTC thật):</strong><br/>• Cơ sở: ${esc(m.baseLabel)} = <strong>${fmt(m.base)}</strong> (${m.pct}%)<br/>• Trọng yếu tổng thể (OM): <strong>${fmt(m.overall)}</strong><br/>• Trọng yếu thực hiện (PM ${m.pmRatio}%): <strong>${fmt(m.performance)}</strong><br/>• Sai sót nhỏ không đáng kể (CTT 5%): <strong>${fmt(m.trivial)}</strong></div>`;
      }
    } else if (act === 'gen-ai-brief') {
      const fs = computeFinancialStatements();
      const diags = runDiagnostics();
      const brief = `Tóm tắt Accounting Pro (${state.periodLabel}, chế độ ${REGIMES[state.regime].label}):\n- Tiền & NH: ${fmt(fs.cashTotal)} | Phải thu: ${fmt(fs.ar131)} | Phải trả: ${fmt(fs.ap331)}\n- Doanh thu: ${fmt(fs.revenue)} | Chi phí: ${fmt(fs.expenses)} | LN kỳ: ${fmt(fs.netProfit)}\n- CĐPS cân bằng: ${fs.balancedTB ? 'Có' : 'KHÔNG'}\n- Cảnh báo:\n${diags.map((d) => '  + ' + d.msg).join('\n')}`;
      const box = root.querySelector('#accAiOut');
      if (box) box.innerHTML = `<div class="ap-acc-field"><label>Bản tóm tắt (chỉ gửi AI khi bạn chủ động sao chép/xác nhận)</label><textarea readonly style="min-height:130px;">${esc(brief)}</textarea></div>`;
    } else if (act === 'sync-from-audit') {
      const docs = (global.APP && Array.isArray(global.APP.documents)) ? global.APP.documents : [];
      if (!docs.length) return notify('Chưa có chứng từ nào bên AuditPro.', 'info');
      const ok = typeof global.confirm === 'function' ? global.confirm(`Đọc chỉ-đọc ${docs.length} chứng từ từ AuditPro sang kho chứng từ Kế toán? (Không sửa dữ liệu AuditPro)`) : true;
      if (!ok) return;
      let added = 0, skipped = 0, failed = 0;
      docs.forEach((d) => {
        if (!d || !d.doc_number) { skipped++; return; }
        const exists = state.vouchers.some((v) => v.docNo === d.doc_number && v.party === (d.vendor || ''));
        if (exists) { skipped++; return; }
        const dt = String(d.doc_type || '').toLowerCase();
        const vtype = dt.includes('thu') ? 'Phiếu thu' : dt.includes('chi') ? 'Phiếu chi' : (dt.includes('bán') || dt.includes('ban') || dt.includes('doanh thu')) ? 'Hóa đơn đầu ra' : 'Hóa đơn đầu vào';
        const res = addVoucher({
          type: vtype,
          docNo: d.doc_number, docDate: d.doc_date || todayISO(),
          party: d.vendor || 'Chưa rõ NCC', amount: Number(d.total) || 0,
          vatRate: Number(d.vat_rate != null ? d.vat_rate : (d.vatRate != null ? d.vatRate : 0)) || 0,
          desc: `Liên kết từ AuditPro (${d.id || ''})`, enteredBy: 'Bridge AuditPro'
        });
        if (res.ok) added++; else failed++;
      });
      render();
      notify(`Đã liên kết ${added} chứng từ mới; bỏ qua/trùng ${skipped}; lỗi không lưu được ${failed}.`, failed ? 'warn' : 'success');
    }
  }


