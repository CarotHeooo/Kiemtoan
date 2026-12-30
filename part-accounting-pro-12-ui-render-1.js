
  function renderModuleContent() {
    const fs = activeModule === 'ledgers' ? null : computeFinancialStatements();
    if (activeModule === 'smart_scan') {
      return `<div id="smartScanAccountingRoot"></div>`;
    }
    if (activeModule === 'overview') {
      const diags = runDiagnostics();
      const closing = closingEvidence(state.periodLabel);
      return `
        <button type="button" class="btn-secondary btn-sm" style="width:100%;margin-bottom:8px;white-space:normal" data-acc-nav="ai" data-review-summary>Đang đối chiếu sổ…</button>
        <div class="ap-acc-kpi-grid">
          <div class="ap-acc-kpi"><div class="ap-acc-kpi-label">Tiền mặt & NH</div><div class="ap-acc-kpi-val">${fmt(fs.cashTotal)}</div></div>
          <div class="ap-acc-kpi"><div class="ap-acc-kpi-label">Phải thu (131)</div><div class="ap-acc-kpi-val">${fmt(fs.tradeReceivables)}</div></div>
          <div class="ap-acc-kpi"><div class="ap-acc-kpi-label">Phải trả (331)</div><div class="ap-acc-kpi-val">${fmt(fs.tradePayables)}</div></div>
          <div class="ap-acc-kpi"><div class="ap-acc-kpi-label">Lợi nhuận kỳ</div><div class="ap-acc-kpi-val ${fs.netProfit >= 0 ? 'pos' : 'neg'}">${fmt(fs.netProfit)}</div></div>
        </div>
        <div class="ap-acc-section ap-acc-compact-card">
          <div class="ap-acc-period-row">
            <input type="month" id="accPeriodPicker" class="ap-acc-input" style="flex:1;min-width:0;padding:6px 10px;font-size:14px;" value="${esc(state.periodLabel)}" aria-label="Chọn kỳ kế toán" />
            <button type="button" class="btn-secondary btn-sm" style="flex:0 0 auto;min-height:42px;padding:0 14px;" data-acc-act="change-period">Đổi kỳ</button>
          </div>
          ${diags.map((d) => `<div class="ap-acc-note ${d.sev}">${esc(d.msg)}</div>`).join('')}
          <div class="ap-acc-note" data-journal-status role="status">${esc(global.journalStatus?.()||'Chưa xác nhận đồng bộ')}</div>
          <div class="ap-acc-drawer-grid">
            <details class="ap-acc-drawer" name="acc-data"><summary>Sao lưu & dữ liệu</summary><div class="ap-acc-actions-2col">
              <button type="button" class="btn-secondary btn-sm" data-acc-act="auto-backup">Sao lưu ngay</button>
              <button type="button" class="btn-secondary btn-sm" data-acc-act="restore-auto-backup">Khôi phục bản gần nhất</button>
              <button type="button" class="btn-secondary btn-sm" data-acc-act="export-json">Xuất JSON</button>
              <button type="button" class="btn-secondary btn-sm" data-acc-act="import-json-btn">Nhập JSON</button>
              <button type="button" class="btn-primary btn-sm" data-acc-act="r2-push">Sao lưu R2</button>
              <button type="button" class="btn-secondary btn-sm" data-acc-act="r2-pull">Khôi phục R2</button>
              <button type="button" class="btn-secondary btn-sm" data-acc-act="sync-journal">Đồng bộ Cloud</button>
              <button type="button" class="btn-secondary btn-sm" data-acc-act="auto-journal">${global.journalAutoEnabled?.()?'Tắt tự đồng bộ':'Bật tự đồng bộ'}</button>
              <button type="button" class="btn-secondary btn-sm" data-acc-act="cleanup-backups">Dọn bản sao lưu</button></div></details>
          </div>
          <input type="file" id="accImportJsonInput" accept="application/json,.json" hidden />
        </div>
        <details class="ap-acc-section ap-acc-collapse">
          <summary class="ap-acc-collapse-sum">
            <span class="ap-acc-section-title">Kiểm tra & khóa sổ ${esc(state.periodLabel)}</span>
            <span class="ap-acc-tag ${closing.failCount ? 'err' : (closing.warnCount ? 'warn' : 'ok')}">Đạt ${closing.passCount} · CB ${closing.warnCount} · Lỗi ${closing.failCount}</span>
          </summary>
          <div class="ap-acc-collapse-body">
            <div class="ap-acc-note">Quy trình: <strong>1 Quét/nhập → 2 Hạch toán → 3 Xem cảnh báo → 4 Tự soát → 5 Khóa kỳ</strong>.</div>
            ${(()=>{const l=state.lockedPeriods?.find(x=>(typeof x==='string'?x:x?.period)===state.periodLabel);
              if(!l)return '';
              const e=l.evidence;
              if(!e||e.workspace!==getActiveWorkspaceId()||e.start!==l.period+'-01'||e.end!==lastDayOfMonth(l.period)||
                 !Array.isArray(e.items)||!e.items.length||e.items.some(x=>!x?.id||!['pass','warn'].includes(x.status)))
                return '<div class="ap-acc-note warn">Kỳ vẫn khóa. Biên bản thiếu hoặc không khớp công ty, tháng hay kết quả kiểm tra. Cần đối chiếu bản gốc.</div>';
              return l.evidence?`<details class="ap-acc-note"><summary>Biên bản khóa kỳ · ${esc(l.lockedBy)}</summary><p>${esc(l.lockedAt)} · ${esc(l.evidence.reason||'Không có ngoại lệ')}</p>${l.evidence.items.map(x=>`<p>${esc(x.label)} · ${esc(x.detail)}</p>`).join('')}</details>`:'';})()}
            <div class="ap-acc-checklist">
              ${closing.items.map((x) => `<button type="button" class="ap-acc-check ${x.status}" data-acc-nav="${esc(x.module)}"><span>${x.status === 'pass' ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#93c5fd" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-3px;flex-shrink:0;" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" fill="rgba(147,197,253,0.14)" stroke="#93c5fd"/><path d="m8.5 12.2 2.4 2.4 4.8-5"/></svg>' : (x.status === 'warn' ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#90b4d4" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-3px;flex-shrink:0;" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="rgba(144,180,212,0.14)" stroke="#90b4d4"/><path d="M12 8v4m0 4h.01"/></svg>' : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#9fa8da" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-3px;flex-shrink:0;" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="rgba(159,168,218,0.16)" stroke="#9fa8da"/><path d="m9 9 6 6m0-6-6 6"/></svg>')}</span><span><strong>${esc(x.label)}</strong><small>${esc(x.detail)}</small></span></button>`).join('')}
            </div>
            <div class="ap-acc-actions-2col">
              <button type="button" class="btn-primary btn-sm ap-span-2" data-acc-act="mark-self-reviewed">Đánh dấu đã tự soát</button>
              <button type="button" class="btn-secondary btn-sm ap-span-2" data-acc-act="toggle-period-lock">${isPeriodLocked(state.periodLabel) ? 'Mở kỳ ' + esc(state.periodLabel) : 'Khóa kỳ ' + esc(state.periodLabel)}</button>
            </div>
          </div>
        </details>
        <div class="ap-acc-section">
          <h3 class="ap-acc-section-title">Truy cập nhanh</h3>
          <div class="ap-quick">${['vouchers','journal','cashbank','ledgers','reports','ai'].map(moduleLink).join('')}</div>
        </div>`;
    }

    if (activeModule === 'coa') {
      const rows = fs.tb.filter((r) => !searchQuery || r.code.includes(searchQuery) || r.name.toLowerCase().includes(searchQuery.toLowerCase()));
      return `
        <div class="ap-acc-section">
          <div class="ap-acc-section-head">
            <h3 class="ap-acc-section-title">Hệ thống tài khoản (${esc(REGIMES[state.regime].label)})</h3>
            <span class="ap-acc-tag info">${rows.length} tài khoản</span>
          </div>
          <div class="ap-acc-note">${esc(REGIMES[state.regime].note)}</div>
          <div class="ap-acc-form-grid cols-3">
            <div class="ap-acc-field"><label>Mã TK mới</label><input id="accNewCode" placeholder="VD: 1122" /></div>
            <div class="ap-acc-field"><label>Tên tài khoản</label><input id="accNewName" placeholder="VD: Tiền gửi USD" /></div>
            <div class="ap-acc-field"><label>Số dư đầu kỳ Nợ (VNĐ)</label><input id="accNewOpenD" type="number" value="0" /></div>
            <div class="ap-acc-field"><label>Số dư đầu kỳ Có (VNĐ)</label><input id="accNewOpenC" type="number" value="0" /></div>
          </div>
          <div class="ap-acc-actions"><button type="button" class="btn-primary btn-sm" data-acc-act="add-acc">+ Thêm tài khoản</button></div>
          <div class="ap-acc-table-wrap">
            <table class="ap-acc-table">
              <thead><tr><th>Mã</th><th>Tên tài khoản</th><th class="num">PS Nợ</th><th class="num">PS Có</th><th class="num">CK Nợ</th><th class="num">CK Có</th><th>TT</th></tr></thead>
              <tbody>
                ${rows.map((r) => `<tr>
                  <td><strong>${esc(r.code)}</strong></td>
                  <td>${esc(r.name)}</td>
                  <td class="num">${fmt(r.perD)}</td>
                  <td class="num">${fmt(r.perC)}</td>
                  <td class="num">${fmt(r.closeD)}</td>
                  <td class="num">${fmt(r.closeC)}</td>
                  <td><button type="button" class="btn-ghost btn-sm" data-acc-toggle="${esc(r.code)}">${r.active ? 'Mở' : 'Khóa'}</button></td>
                </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>`;
    }

    if (activeModule === 'vouchers') {
      const list = state.vouchers.filter((v) => !searchQuery || (v.docNo + ' ' + v.party + ' ' + v.desc + ' ' + v.type).toLowerCase().includes(searchQuery.toLowerCase()));
      return `
        <div class="ap-acc-section">
          <div class="ap-acc-section-head">
            <h3 class="ap-acc-section-title">Kho chứng từ kế toán (16 loại)</h3>
            <span class="ap-acc-tag info">${list.length} chứng từ</span>
          </div>
          <div class="ap-acc-form-grid cols-2">
            <div class="ap-acc-field"><label>Loại chứng từ</label><select id="accVcType">${VOUCHER_TYPES.map((t) => `<option>${esc(t)}</option>`).join('')}</select></div>
            <div class="ap-acc-field"><label>Số chứng từ</label><input id="accVcNo" placeholder="VD: PT-001" /></div>
            <div class="ap-acc-field"><label>Ngày chứng từ</label><input id="accVcDate" type="date" value="${todayISO()}" /></div>
            <div class="ap-acc-field"><label>Đối tượng (KH/NCC)</label><input id="accVcParty" placeholder="VD: Công ty ABC" /></div>
            <div class="ap-acc-field"><label>Tổng tiền đã gồm VAT (VNĐ)</label><input id="accVcAmount" type="number" placeholder="10000000" /></div>
            <div class="ap-acc-field"><label>Thuế suất / mã VAT</label><select id="accVcVat"><option value="KCT">KCT · Không chịu thuế</option><option value="KKKNT">KKKNT · Không kê khai, tính thuế</option><option value="0">0%</option><option value="5">5%</option><option value="8">8%</option><option value="10" selected>10%</option></select></div>
            <div class="ap-acc-field"><label>TK Nợ</label><input id="accVcDebit" placeholder="VD: 1111" /></div>
            <div class="ap-acc-field"><label>TK Có</label><input id="accVcCredit" placeholder="VD: 511" /></div>
            <div class="ap-acc-field"><label for="accVcSeries">Ký hiệu hóa đơn</label><input id="accVcSeries" placeholder="VD: C26TAA" /></div>
            <div class="ap-acc-field"><label for="accVcPayment">Hình thức thanh toán</label><select id="accVcPayment">
              <option value="">Chưa xác nhận</option><option>Chuyển khoản</option><option>Tiền mặt</option><option>Không dùng tiền mặt</option><option>TM/CK</option>
            </select></div>
          </div>
          <div class="ap-acc-field"><label>Diễn giải</label><input id="accVcDesc" placeholder="Nội dung nghiệp vụ..." /></div>
          <div class="ap-acc-actions"><button type="button" class="btn-primary btn-sm" data-acc-act="add-vc">+ Lưu chứng từ</button></div>
          <div id="accVcMsg"></div>
          <div class="ap-acc-table-wrap">
            <table class="ap-acc-table">
              <thead><tr><th>Số CT</th><th>Ngày</th><th>Loại</th><th>Đối tượng</th><th class="num">Số tiền</th><th>Nợ/Có</th><th>TT</th></tr></thead>
              <tbody>
                ${list.length ? list.map((v) => `<tr>
                  <td><strong>${esc(v.docNo)}</strong></td>
                  <td>${esc(v.docDate)}</td>
                  <td>${esc(v.type)}${vatCategory(v)?" · "+vatCategory(v):""}</td>
                  <td>${esc(v.party)}</td>
                  <td class="num">${fmt(v.amount)}</td>
                  <td>${esc(v.debitAcc || '-')} / ${esc(v.creditAcc || '-')}</td>
                  <td>${v.voided ? '<span class="ap-acc-tag err">Đã hủy</span>' : `<button type="button" class="btn-ghost btn-sm" data-acc-void-vc="${esc(v.id)}">Hủy vết</button>`}</td>
                </tr>`).join('') : '<tr><td colspan="7">Chưa có chứng từ nào.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>`;
    }

    if (activeModule === 'journal') {
      const accOpts = state.accounts.filter((a) => a.active !== false && !state.accounts.some((o) => o.code !== a.code && String(o.code).startsWith(String(a.code)))).map((a) => `<option value="${esc(a.code)}">${esc(a.code)} — ${esc(a.name)}</option>`).join('');
      return `
        <div class="ap-acc-section">
          <div class="ap-acc-section-head">
            <h3 class="ap-acc-section-title">Hạch toán bút toán kép (Σ Nợ = Σ Có)</h3>
            <span class="ap-acc-tag info">${state.journalEntries.length} bút toán</span>
          </div>
          <div class="ap-acc-actions">
            <button type="button" class="btn-secondary btn-sm" data-acc-tpl="sale">Mẫu: Bán hàng VAT</button>
            <button type="button" class="btn-secondary btn-sm" data-acc-tpl="buy">Mẫu: Mua hàng VAT</button>
            <button type="button" class="btn-secondary btn-sm" data-acc-tpl="cash">Mẫu: Thu tiền mặt</button>
            <button type="button" class="btn-secondary btn-sm" data-acc-tpl="salary">Mẫu: Trả lương</button>
          </div>
          <div class="ap-acc-form-grid cols-2">
            <div class="ap-acc-field"><label>Ngày hạch toán</label><input id="accJeDate" type="date" value="${todayISO()}" /></div>
            <div class="ap-acc-field"><label>Diễn giải</label><input id="accJeDesc" placeholder="VD: Thu tiền khách hàng theo HD-01" /></div>
            <div class="ap-acc-field"><label>Tài khoản Nợ</label><select id="accJeDebitAcc">${accOpts}</select></div>
            <div class="ap-acc-field"><label>Số tiền Nợ (VNĐ)</label><input id="accJeDebitAmt" type="number" placeholder="10000000" /></div>
            <div class="ap-acc-field"><label>Tài khoản Có</label><select id="accJeCreditAcc">${accOpts}</select></div>
            <div class="ap-acc-field"><label>Số tiền Có (VNĐ)</label><input id="accJeCreditAmt" type="number" placeholder="10000000" /></div>
          </div>
          <div class="ap-acc-actions">
            <button type="button" class="btn-secondary btn-sm" data-acc-act="preview-je">Xem trước & Kiểm tra</button>
            <button type="button" class="btn-primary btn-sm" data-acc-act="post-je">Ghi sổ bút toán</button>
            <button type="button" class="btn-secondary btn-sm" data-acc-act="tpl-sale-vat">🧾 Bán tách VAT</button>
            <button type="button" class="btn-secondary btn-sm" data-acc-act="tpl-buy-vat">🛒 Mua tách VAT</button>
          </div>
          <div id="accJeMsg"></div>
          <div class="ap-acc-table-wrap">
            <table class="ap-acc-table">
              <thead><tr><th>Mã BT</th><th>Ngày</th><th>Diễn giải</th><th>Định khoản</th><th class="num">Tổng tiền</th><th>Thao tác</th></tr></thead>
              <tbody>
                ${state.journalEntries.length ? state.journalEntries.slice(0, 30).map((j) => `<tr>
                  <td><strong>${esc(j.code)}</strong></td>
                  <td>${esc(j.date)}</td>
                  <td>${esc(j.desc)}</td>
                  <td>${(j.lines || []).map((l) => `${l.debit > 0 ? 'Nợ ' + esc(l.account) + ': ' + fmt(l.debit) : 'Có ' + esc(l.account) + ': ' + fmt(l.credit)}`).join('<br/>')}</td>
                  <td class="num">${fmt(j.totalDebit)}</td>
                  <td>${j.reversesId ? '<span class="ap-acc-tag info">BT đảo</span>' : (j.reversedById ? '<span class="ap-acc-tag warn">Đã đảo</span>' : `<button type="button" class="btn-secondary btn-sm" data-acc-act="reverse-je" data-je-id="${esc(j.id)}">Đảo</button>`)}</td>
                </tr>`).join('') : '<tr><td colspan="6">Chưa có bút toán nào được ghi sổ.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>`;
    }

    if (activeModule === 'cashbank') {
      return `
        <div class="ap-acc-kpi-grid">
          <div class="ap-acc-kpi"><div class="ap-acc-kpi-label">Quỹ tiền mặt (111)</div><div class="ap-acc-kpi-val">${fmt(fs.cash111)}</div></div>
          <div class="ap-acc-kpi"><div class="ap-acc-kpi-label">Tiền gửi NH (112)</div><div class="ap-acc-kpi-val">${fmt(fs.bank112)}</div></div>
        </div>
        <div class="ap-acc-section">
          <h3 class="ap-acc-section-title">Đối chiếu ngân hàng (Bank Reconciliation)</h3>
          <div class="ap-acc-note">Dán để xem thử, nhập CSV để lưu. Mỗi dòng theo mẫu: <strong>YYYY-MM-DD | Số tiền (+thu / -chi) | Nội dung | Mã bút toán</strong>. Dòng thiếu mã hoặc khác nội dung cần đối chiếu thủ công. Hệ thống KHÔNG tự tạo bút toán điều chỉnh khi chưa có xác nhận.</div>
          <div class="ap-acc-field"><textarea id="accBankPaste" placeholder="2026-12-20 | 15000000 | KH A chuyen khoan&#10;2026-12-21 | -3200000 | Phi dich vu / TT NCC"></textarea></div>
          <div class="ap-acc-actions" style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn-primary btn-sm" data-acc-act="recon-bank">Chạy đối chiếu sao kê dán</button>
            <label class="btn-secondary btn-sm" style="cursor:pointer; display:inline-flex; align-items:center; margin:0;">
              <input type="file" accept=".csv,.tsv,.txt" style="display:none;" data-ap-chg="apImportBank" />
              📂 Nhập file sao kê CSV (tự đối chiếu từng dòng)
            </label>
            <button type="button" class="btn-secondary btn-sm" data-acc-act="ai-template-bank">⬇ Mẫu CSV sao kê</button>
          </div>
          ${(state.bankStatements || []).length ? `<div class="ap-acc-note info">Đã lưu ${(state.bankStatements || []).length} dòng sao kê • Khớp: ${reconcileBank(state.bankStatements,{preview:true}).exact.length} • Chưa khớp: ${state.bankStatements.length-reconcileBank(state.bankStatements,{preview:true}).exact.length} (dòng chưa khớp cần giải trình khi khóa sổ).</div>` : ''}
          <div id="accBankResult"></div>
        </div>`;
    }

    if (activeModule === 'arap') {
      const ar = computeAging('AR');
      const ap = computeAging('AP');
      return `
        <div class="ap-acc-section">
          <h3 class="ap-acc-section-title">Công nợ Phải thu (131) & Phải trả (331) + Aging</h3>
          <div class="ap-acc-form-grid cols-3">
            <div class="ap-acc-field"><label>Loại</label><select id="accArKind"><option value="AR">Phải thu (KH)</option><option value="AP">Phải trả (NCC)</option></select></div>
            <div class="ap-acc-field"><label>Đối tượng</label><input id="accArParty" placeholder="Tên KH/NCC" /></div>
            <div class="ap-acc-field"><label>Số tiền (VNĐ)</label><input id="accArAmount" type="number" placeholder="20000000" /></div>
            <div class="ap-acc-field"><label>Đã thanh toán (VNĐ)</label><input id="accArPaid" type="number" value="0" /></div>
            <div class="ap-acc-field"><label>Ngày đến hạn</label><input id="accArDue" type="date" value="${todayISO()}" /></div>
            <div class="ap-acc-field"><label>Số hóa đơn</label><input id="accArDoc" placeholder="HD-01" /></div>
          </div>
          <div class="ap-acc-actions"><button type="button" class="btn-primary btn-sm" data-acc-act="add-arap">+ Thêm khoản công nợ</button></div>
          <div class="ap-acc-kpi-grid">
            <div class="ap-acc-kpi"><div class="ap-acc-kpi-label">AR Chưa đến hạn</div><div class="ap-acc-kpi-val">${fmt(ar.buckets.notDue)}</div></div>
            <div class="ap-acc-kpi"><div class="ap-acc-kpi-label">AR QH 1–30 ngày</div><div class="ap-acc-kpi-val warn">${fmt(ar.buckets.d1)}</div></div>
            <div class="ap-acc-kpi"><div class="ap-acc-kpi-label">AR QH 31–90 ngày</div><div class="ap-acc-kpi-val warn">${fmt(ar.buckets.d2 + ar.buckets.d3)}</div></div>
            <div class="ap-acc-kpi"><div class="ap-acc-kpi-label">AR QH &gt; 90 ngày</div><div class="ap-acc-kpi-val neg">${fmt(ar.buckets.over)}</div></div>
          </div>
          <div class="ap-acc-table-wrap">
            <table class="ap-acc-table">
              <thead><tr><th>Loại</th><th>Đối tượng</th><th>Số HĐ</th><th>Hạn TT</th><th class="num">Còn lại</th><th>Tuổi nợ</th><th>Thao tác</th></tr></thead>
              <tbody>
                ${ar.rows.concat(ap.rows).length ? ar.rows.concat(ap.rows).map((r) => `<tr>
                  <td>${r.kind === 'AR' ? 'Phải thu' : 'Phải trả'}</td>
                  <td>${esc(r.party)}</td>
                  <td>${esc(r.docNo || '')}</td>
                  <td>${esc(r.dueDate || '')}</td>
                  <td class="num">${fmt(r.remain)}</td>
                  <td><span class="ap-acc-tag ${r.daysOver > 60 ? 'err' : r.daysOver > 0 ? 'warn' : 'ok'}">${esc(r.bucketLabel)}</span></td>
                  <td style="white-space:nowrap;"><button type="button" class="btn-secondary btn-sm" data-acc-act="arap-pay" data-id="${esc(r.id)}">Trả</button> <button type="button" class="btn-secondary btn-sm" data-acc-act="arap-del" data-id="${esc(r.id)}">Xóa</button></td>
                </tr>`).join('') : '<tr><td colspan="7">Chưa có khoản công nợ nào.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>`;
    }

    if (activeModule === 'inventory') {
      const links=pendingStockLinks();
      const inv = computeInventorySummary();
      return `
        <div class="ap-acc-section">
          <div class="ap-acc-section-head">
            <h3 class="ap-acc-section-title">Hàng tồn kho (BQGQ / FIFO / Đích danh)</h3>
            <select id="accInvMethod" style="min-height:34px;border-radius:8px;padding:4px 8px;">
              <option value="AVG" ${state.invMethod === 'AVG' ? 'selected' : ''}>Bình quân gia quyền</option>
              <option value="FIFO" ${state.invMethod === 'FIFO' ? 'selected' : ''}>FIFO</option>
              <option value="SPECIFIC" ${state.invMethod === 'SPECIFIC' ? 'selected' : ''}>Đích danh</option>
            </select>
          </div>
          <div class="ap-acc-form-grid cols-3">
            <div class="ap-acc-field"><label>Mã vật tư/HH</label><input id="accInvCode" placeholder="VT-01" /></div>
            <div class="ap-acc-field"><label>Tên vật tư/HH</label><input id="accInvName" placeholder="Thép hộp" /></div>
            <div class="ap-acc-field"><label>SL đầu kỳ</label><input id="accInvQty" type="number" value="0" /></div>
            <div class="ap-acc-field"><label>Giá trị đầu kỳ (VNĐ)</label><input id="accInvVal" type="number" value="0" /></div>
          </div>
          <div class="ap-acc-actions"><button type="button" class="btn-primary btn-sm" data-acc-act="add-inv">+ Thêm mã hàng</button></div>
          <div class="ap-acc-form-grid cols-3" style="margin-top:8px;">
            ${links.length?`<div class="ap-acc-field"><label>Hóa đơn Smart Scan đã ghi sổ</label>
              <select id="accTxScan"><option value="">Phiếu độc lập</option>${links.map(({v,j,kind})=>`<option value="${esc(v.id)}">${kind==='IN'?'Nhập':'Xuất'} · ${esc(v.docNo)} · ${esc(v.party)} · ${esc(j.date)} · ${fmt(v.amountExVat)} · ${esc(j.code)}${v.stockLines?.length>1?' · '+v.stockLines.length+' dòng tự ghép theo mã hoặc tên':''}</option>`).join('')}</select></div>`:''}
            <div class="ap-acc-field"><label>Mã VT (nhập/xuất)</label><input id="accTxCode" placeholder="SP01" /></div>
            <div class="ap-acc-field"><label>Loại phiếu</label><select id="accTxDir"><option value="IN">Nhập kho (IN)</option><option value="OUT">Xuất kho (OUT)</option></select></div>
            <div class="ap-acc-field"><label>Số lượng</label><input id="accTxQty" type="number" min="0" placeholder="10" /></div>
            <div class="ap-acc-field"><label>Đơn giá nhập / xuất đích danh (VNĐ)</label><input id="accTxCost" type="number" min="0" value="0" /></div>
            <div class="ap-acc-field"><label>Ngày ghi</label><input id="accTxDate" type="date" value="${todayISO()}" /></div>
          </div>
          <div class="ap-acc-actions"><button type="button" class="btn-secondary btn-sm" data-acc-act="inv-txn">📦 Ghi phiếu nhập/xuất kho</button></div>
          <div class="ap-acc-table-wrap">
            <table class="ap-acc-table">
              <thead><tr><th>Mã</th><th>Tên</th><th class="num">SL tồn</th><th class="num">Đơn giá BQ</th><th class="num">Giá trị tồn</th><th>Cảnh báo</th></tr></thead>
              <tbody>
                ${inv.length ? inv.map((i) => `<tr>
                  <td><strong>${esc(i.code)}</strong></td>
                  <td>${esc(i.name)}</td>
                  <td class="num">${esc(i.qty)}</td>
                  <td class="num">${fmt(i.unitAvg)}</td>
                  <td class="num">${fmt(i.value)}</td>
                  <td>${i.residualDate ? '<span class="ap-acc-tag err">Hết lượng, còn giá trị</span>' : i.invalidOpening || i.invalidTxns ? '<span class="ap-acc-tag err">Kiểm tra dữ liệu</span>' : i.negative || i.negativeValue ? '<span class="ap-acc-tag err">Tồn âm!</span>' : '<span class="ap-acc-tag ok">Ổn</span>'}</td>
                </tr>`).join('') : '<tr><td colspan="6">Chưa có danh mục hàng tồn kho.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>`;
    }

    if (activeModule === 'assets') {
      const totalDep = state.fixedAssets.reduce((s, a) => s + periodDepreciation(a), 0);
      return `
        <div class="ap-acc-section">
          <div class="ap-acc-section-head">
            <h3 class="ap-acc-section-title">Tài sản cố định & Khấu hao tháng</h3>
            <span class="ap-acc-tag info">KH/tháng: ${fmt(totalDep)}</span>
          </div>
          <div class="ap-acc-form-grid cols-3">
            <div class="ap-acc-field"><label>Mã TSCĐ</label><input id="accFaCode" placeholder="TS-01" /></div>
            <div class="ap-acc-field"><label>Tên tài sản</label><input id="accFaName" placeholder="Máy in công nghiệp" /></div>
            <div class="ap-acc-field"><label>Nguyên giá (VNĐ)</label><input id="accFaCost" type="number" placeholder="60000000" /></div>
            <div class="ap-acc-field"><label>Số tháng SD</label><input id="accFaMonths" type="number" value="36" /></div>
            <div class="ap-acc-field"><label for="accFaStart">Ngày bắt đầu sử dụng</label><input id="accFaStart" type="date" min="${esc(state.periodStart)}" max="${esc(state.periodEnd)}" value="${todayISO()>=state.periodStart&&todayISO()<=state.periodEnd?todayISO():''}" /></div>
            <div class="ap-acc-field"><label>Bộ phận sử dụng</label><input id="accFaDept" placeholder="Văn phòng" /></div>
          </div>
          <div class="ap-acc-actions"><button type="button" class="btn-primary btn-sm" data-acc-act="add-fa">+ Ghi tăng TSCĐ</button><button type="button" class="btn-secondary btn-sm" data-acc-act="post-dep">📝 Ghi khấu hao tháng</button></div>
          <div class="ap-acc-table-wrap">
            <table class="ap-acc-table">
              <thead><tr><th>Mã</th><th>Tên TSCĐ</th><th>Bộ phận</th><th class="num">Nguyên giá</th><th class="num">Tháng SD</th><th class="num">KH/tháng</th></tr></thead>
              <tbody>
                ${state.fixedAssets.length ? state.fixedAssets.map((a) => `<tr>
                  <td><strong>${esc(a.code)}</strong></td>
                  <td>${esc(a.name)}</td>
                  <td>${esc(a.dept || '')}</td>
                  <td class="num">${fmt(a.cost)}</td>
                  <td class="num">${esc(a.lifeMonths)}</td>
                  <td class="num">${fmt(periodDepreciation(a))}</td>
                </tr>`).join('') : '<tr><td colspan="6">Chưa có tài sản cố định.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>`;
    }

    if (activeModule === 'payroll') {
      const p = state.payrollPolicy;
      return `
        <div class="ap-acc-section">
          <h3 class="ap-acc-section-title">Tiền lương & Bảo hiểm (Hiệu lực: ${esc(p.effectiveDate)})</h3>
          <div class="ap-acc-note warn">${esc(p.note)} (NLĐ: BHXH ${esc(p.empBhxhPct)}% + BHYT ${esc(p.empBhytPct)}% + BHTN ${esc(p.empBhtnPct)}% | Giảm trừ BT: ${fmt(p.personalDeduction)} | NPT: ${fmt(p.dependentDeduction)} | Trần BHXH/BHYT: ${fmt(p.insCapBhxhBhyt || 50600000)} | Trần BHTN: ${fmt(p.insCapBhtn || 106200000)})</div>
          <div class="ap-acc-form-grid cols-3">
            <div class="ap-acc-field"><label>Họ tên NV</label><input id="accPrName" placeholder="Nguyễn Văn A" /></div>
            <div class="ap-acc-field"><label>Lương Gross (VNĐ)</label><input id="accPrGross" type="number" placeholder="20000000" /></div>
            <div class="ap-acc-field"><label>Số người phụ thuộc</label><input id="accPrDep" type="number" value="0" min="0" /></div>
            <div class="ap-acc-field"><label>Thưởng (VNĐ)</label><input id="accPrBonus" type="number" value="0" min="0" /></div>
            <div class="ap-acc-field"><label>Phụ cấp không đóng BH (VNĐ)</label><input id="accPrAllowance" type="number" value="0" min="0" /></div>
            <div class="ap-acc-field"><label>Phụ cấp đóng BH (VNĐ)</label><input id="accPrInsAllowance" type="number" value="0" min="0" /></div>
            <div class="ap-acc-field"><label>Khoản trừ lương (VNĐ)</label><input id="accPrDeduction" type="number" value="0" min="0" /></div>
            <div class="ap-acc-field"><label>Bản chất khoản trừ</label><select id="accPrDeductionAcc"><option value="141">Thu hồi tạm ứng (141)</option><option value="3382">Đoàn phí (3382)</option><option value="3388">Phải trả khác (3388)</option></select></div>
            <div class="ap-acc-field"><label>TK chi phí lương</label><select id="accPrExpenseAcc"><option value="622">Nhân công trực tiếp (622)</option><option value="627">Sản xuất chung (627)</option><option value="641">Bán hàng (641)</option><option value="${state.regime === 'TT133_2016' ? '6422' : '6421'}" selected>Quản lý DN (${state.regime === 'TT133_2016' ? '6422' : '6421'})</option></select></div>
          </div>
          <div class="ap-acc-actions"><button type="button" class="btn-primary btn-sm" data-acc-act="add-pr">Tính & Thêm vào bảng lương</button><button type="button" class="btn-secondary btn-sm" data-acc-act="post-payroll">📝 Ghi bút toán lương</button></div>
          <div class="ap-acc-table-wrap">
            <table class="ap-acc-table">
              <thead><tr><th>Nhân viên</th><th>Kỳ / TK CP</th><th class="num">Tổng TN</th><th class="num">BH (NLĐ)</th><th class="num">Thuế TNCN</th><th class="num">Khoản trừ</th><th class="num">Thực lĩnh</th></tr></thead>
              <tbody>
                ${state.payrollRows.length ? state.payrollRows.map((r) => `<tr>
                  <td><strong>${esc(r.name)}</strong></td>
                  <td>${esc(r.periodLabel || 'cũ')} • ${esc(r.expenseAcc || '6421')}${r.postedAt ? ' • ĐÃ GHI' : ''}</td>
                  <td class="num">${fmt(r.totalIncome)}</td>
                  <td class="num">${fmt(r.empIns)}</td>
                  <td class="num">${fmt(r.pit)}</td>
                  <td class="num">${fmt(r.deduction || 0)}</td>
                  <td class="num"><strong>${fmt(r.net)}</strong></td>
                </tr>`).join('') : '<tr><td colspan="7">Chưa có dòng lương nào.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>`;
    }

    if (activeModule === 'tax') {
      const tc = computeTaxCompliance();
      const tax = tc.tax;
      const rateKeys = ['KCT','KKKNT','0%', '5%', '8%', '10%', 'Khác'];
      return `
        <div class="ap-acc-section">
          <div class="ap-acc-section-head">
            <h3 class="ap-acc-section-title">Trung tâm Thuế (GTGT / TNDN / Rủi ro thuế)</h3>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="btn-secondary btn-sm" data-acc-act="export-vat-in">↓ Bảng kê Mua vào (.csv)</button>
              <button type="button" class="btn-secondary btn-sm" data-acc-act="export-vat-out">↓ Bảng kê Bán ra (.csv)</button>
            </div>
          </div>
          <div class="ap-acc-kpi-grid">
            <div class="ap-acc-kpi"><div class="ap-acc-kpi-label">VAT đầu vào (133)</div><div class="ap-acc-kpi-val">${fmt(tax.vatIn)}</div></div>
            <div class="ap-acc-kpi"><div class="ap-acc-kpi-label">VAT đầu ra (3331)</div><div class="ap-acc-kpi-val">${fmt(tax.vatOut)}</div></div>
            <div class="ap-acc-kpi"><div class="ap-acc-kpi-label">VAT tạm phải nộp</div><div class="ap-acc-kpi-val warn">${fmt(tax.vatPayable)}</div></div>
            <div class="ap-acc-kpi"><div class="ap-acc-kpi-label">VAT còn khấu trừ</div><div class="ap-acc-kpi-val pos">${fmt(tax.vatCredit)}</div></div>
          </div>
          <div class="ap-acc-note" style="margin-top:8px;">Kỳ trước chuyển sang: <strong>${fmt(tax.openingVatCredit)}</strong></div>
          <div class="ap-acc-field" style="margin-top:8px;"><label>VAT còn khấu trừ trước chứng từ đầu tiên trong app (VNĐ)</label><input id="accOpeningVat" inputmode="numeric" value="${Number(state.openingVatCredit) || 0}" /></div>
          <button type="button" class="btn-secondary btn-sm" data-acc-act="save-opening-vat">Lưu số dư đầu</button>
          <div class="ap-acc-grid-2" style="margin-top:10px;">
            <div class="ap-acc-field"><label>Doanh thu năm ${tc.cit.periodYear-1} (VNĐ — chọn bậc TNDN 0%/15%/17%/20%)</label><input id="accPrevYearRev" inputmode="numeric" value="${(tc.cit.hasPrevYearRevenue) ? tc.cit.prevYearRevenue : ''}" placeholder="VD: 2000000000" /></div>
            <div class="ap-acc-field"><label>Ép thuế suất TNDN (%, để trống = tự động)</label><input id="accCitRateOverride" inputmode="decimal" value="${tc.cit.manual ? tc.cit.citRatePct : ''}" placeholder="VD: 20" /></div>
          </div>
          <button type="button" class="btn-secondary btn-sm" data-acc-act="save-tax-policy">Lưu chính sách TNDN</button>
          <div class="ap-acc-table-wrap" style="margin-top:10px;">
            <table class="ap-acc-table">
              <thead><tr><th>Thuế suất GTGT</th><th class="num">Đầu vào (133)</th><th class="num">Đầu ra (3331)</th><th class="num">Chênh lệch</th></tr></thead>
              <tbody>
                ${rateKeys.map((k) => {
                  const vi = Number(tax.vatInByRate[k]) || 0;
                  const vo = Number(tax.vatOutByRate[k]) || 0;
                  return `<tr><td><strong>${esc(k)}</strong></td><td class="num">${fmt(vi)}</td><td class="num">${fmt(vo)}</td><td class="num">${fmt(vo - vi)}</td></tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
          <div class="ap-acc-kpi-grid" style="margin-top:10px;">
            <div class="ap-acc-kpi"><div class="ap-acc-kpi-label">LN trước thuế tạm tính</div><div class="ap-acc-kpi-val">${fmt(tc.cit.profitBeforeTax)}</div></div>
            <div class="ap-acc-kpi"><div class="ap-acc-kpi-label">Thuế suất TNDN dự tính</div><div class="ap-acc-kpi-val">${tc.cit.citRatePct}%</div></div>
            <div class="ap-acc-kpi"><div class="ap-acc-kpi-label">TNDN trước giảm</div><div class="ap-acc-kpi-val">${fmt(tc.cit.citBeforeReduction != null ? tc.cit.citBeforeReduction : tc.cit.estimatedCit)}</div></div>
            ${tc.cit.isCit30Eligible ? `<div class="ap-acc-kpi"><div class="ap-acc-kpi-label">Giảm 30% (NĐ 398/2026)</div><div class="ap-acc-kpi-val pos">-${fmt(tc.cit.citReduction30)}</div></div>` : ''}
            <div class="ap-acc-kpi"><div class="ap-acc-kpi-label">${tc.cit.isCit30Eligible ? 'TNDN nếu đủ điều kiện giảm' : 'TNDN tạm tính'}</div><div class="ap-acc-kpi-val warn">${fmt(tc.cit.estimatedCit)}</div></div>
            <div class="ap-acc-kpi"><div class="ap-acc-kpi-label">VAT rủi ro thanh toán</div><div class="ap-acc-kpi-val ${tc.vatAtRisk ? 'neg' : 'pos'}">${fmt(tc.vatAtRisk)}</div></div>
            <div class="ap-acc-kpi"><div class="ap-acc-kpi-label">VAT nghi trùng tạm loại</div><div class="ap-acc-kpi-val ${tc.dupVatExcluded ? 'warn' : 'pos'}">${fmt(tc.dupVatExcluded || 0)}</div></div>
          </div>
          ${tc.risks.length ? `<div class="ap-acc-note" style="margin-top:10px;"><strong>Cảnh báo rủi ro Thuế tự động (0 token):</strong><br/>${tc.risks.map((r) => `• ${esc(r.msg)}`).join('<br/>')}</div>` : `<div class="ap-acc-note" style="margin-top:10px;"><strong>Kiểm tra rủi ro Thuế (0 token):</strong> Chưa phát hiện rủi ro thanh toán hay chứng từ thuế lỗi trong kỳ.</div>`}
          <div class="ap-acc-note" style="margin-top:8px;"><strong>Căn cứ & Giới hạn:</strong><br/>
          • <em>TNDN:</em> ${esc(tc.cit.citTierLabel)} — ${esc(tc.cit.citLegalBasis || 'Luật Thuế TNDN 67/2025/QH15')}${tc.cit.isCit30Eligible ? ` (Trước giảm: ${fmt(tc.cit.citBeforeReduction)} • Giảm 30%: ${fmt(tc.cit.citReduction30)} • Sau giảm: ${fmt(tc.cit.citAfterReduction)})` : ''} — chưa loại chi phí không được trừ.<br/>
          • <em>GTGT (${esc(tc.cashBasis)}):</em> Kiểm tra thanh toán không dùng tiền mặt từ ${tc.nonCashThreshold?fmt(tc.nonCashThreshold):"ngưỡng áp dụng từng ngày"} (gồm VAT), kể cả gộp ngày và ngoại lệ.<br/>
          • <em>Lưu ý:</em> Số liệu tạm tính để rà soát nội bộ; chuyên gia/kế toán trưởng cần chốt trước khi nộp tờ khai.</div>
          <div class="ap-acc-card" style="margin-top:12px;">
            <div class="ap-acc-section-head">
              <h4 class="ap-acc-section-title" style="font-size:14px;">Thuế nhà thầu nước ngoài (FCT — TT 103/2014/TT-BTC)</h4>
              <span class="ap-acc-tag info">Gross / Net</span>
            </div>
            <div class="ap-acc-grid-2">
              <div class="ap-acc-field">
                <label>Loại hợp đồng</label>
                <select id="accFctCategory">
                  ${Object.entries(FCT_RATES).map(([k, v]) => `<option value="${esc(k)}">${esc(v.label)} (GTGT ${v.vatPct}% • TNDN ${v.citPct}%)</option>`).join('')}
                </select>
              </div>
              <div class="ap-acc-field">
                <label>Giá hợp đồng</label>
                <select id="accFctMode">
                  <option value="net">Net (chưa bao gồm thuế — gross-up)</option>
                  <option value="gross">Gross (đã bao gồm thuế)</option>
                </select>
              </div>
            </div>
            <div class="ap-acc-field" style="margin-top:6px;">
              <label>Giá trị hợp đồng (VNĐ)</label>
              <input id="accFctAmount" inputmode="numeric" placeholder="Ví dụ: 100000000" value="100000000" />
            </div>
            <button type="button" class="btn-primary btn-sm" style="margin-top:8px;" data-acc-act="calc-fct">Tính thuế nhà thầu (FCT)</button>
            <div id="accFctOut" style="margin-top:8px;"></div>
          </div>
        </div>`;
    }

    if (activeModule === 'costing') {
      return `
        <div class="ap-acc-section">
          <h3 class="ap-acc-section-title">Kế toán Giá thành (621 + 622 + 627 & WIP)</h3>
          <div class="ap-acc-form-grid cols-3">
            <div class="ap-acc-field"><label>Phương pháp</label><select id="accCostMethod"><option>Giản đơn</option><option value="avg">Bình quân gia quyền (avg)</option><option>Hệ số</option><option>Tỷ lệ</option><option>Đơn đặt hàng</option></select></div>
            <div class="ap-acc-field"><label>NVL trực tiếp (621)</label><input id="accCost621" type="number" value="0" /></div>
            <div class="ap-acc-field"><label>Nhân công TT (622)</label><input id="accCost622" type="number" value="0" /></div>
            <div class="ap-acc-field"><label>SX chung (627)</label><input id="accCost627" type="number" value="0" /></div>
            <div class="ap-acc-field"><label>Dở dang đầu kỳ</label><input id="accCostWipO" type="number" value="0" /></div>
            <div class="ap-acc-field"><label>Dở dang cuối kỳ</label><input id="accCostWipC" type="number" value="0" /></div>
            <div class="ap-acc-field"><label>SL thành phẩm hoàn thành</label><input id="accCostQty" type="number" value="1" /></div>
            <div class="ap-acc-field"><label>SL dở dang cuối kỳ (chỉ avg)</label><input id="accCostWipQty" type="number" value="0" /></div>
            <div class="ap-acc-field"><label>% hoàn thành dở dang cuối (chỉ avg)</label><input id="accCostEquivPct" type="number" value="50" /></div>
          </div>
          <div class="ap-acc-note">Bình quân gia quyền: EU = SL hoàn thành + SL dở dang cuối × % hoàn thành; đơn giá = (WIP đầu + 621+622+627) / EU. Ô "Dở dang cuối kỳ (tiền)" chỉ dùng cho giản đơn.</div>
          <div class="ap-acc-form-grid cols-2" style="margin-top:8px;"><div class="ap-acc-field"><label>Số tiền kết chuyển 154 → 155/632 (tùy chọn)</label><input id="accCostTransferAmt" type="number" min="0" placeholder="Để trống nếu chỉ KC sang 154" /></div><div class="ap-acc-field"><label>TK đích hoàn thành</label><select id="accCostTransferTarget"><option value="155">155 (Thành phẩm nhập kho)</option><option value="632">632 (Giá vốn hàng bán)</option></select></div></div>
          <div class="ap-acc-actions"><button type="button" class="btn-primary btn-sm" data-acc-act="calc-cost">Tính giá thành</button> <button type="button" class="btn-secondary btn-sm" data-acc-act="post-cost-transfer">Kết chuyển 621/622/627 → 154 (→ 155/632)</button></div>
          <div id="accCostResult"></div>
        </div>`;
    }

    if (activeModule === 'ledgers') {
      const journals=state.journalEntries.filter(j=>!j.voided),pages=Math.max(1,Math.ceil(journals.length/50));
      ledgerPage=Math.min(ledgerPage,pages-1);
      const pageRows=journals.slice(ledgerPage*50,ledgerPage*50+50);
      return `
        <div class="ap-acc-section">
          <div class="ap-acc-section-head">
            <h3 class="ap-acc-section-title">Sổ kế toán (Nhật ký chung & Sổ cái)</h3>
            <button type="button" class="btn-secondary btn-sm" data-acc-act="export-csv">↓ Xuất NKC (.csv)</button>
          </div>
          ${pages>1?`<div class="ap-acc-toolbar">
            <button class="btn-secondary" type="button" data-book-step="-1" ${!ledgerPage?'disabled':''}>Trước</button>
            <span>Trang ${ledgerPage+1}/${pages} · ${journals.length} bút toán</span>
            <button class="btn-secondary" type="button" data-book-step="1" ${ledgerPage+1===pages?'disabled':''}>Sau</button>
          </div>`:''}
          <div class="ap-acc-table-wrap">
            <table class="ap-acc-table">
              <thead><tr><th>Mã BT</th><th>Ngày</th><th>Diễn giải</th><th>TK</th><th class="num">Nợ</th><th class="num">Có</th></tr></thead>
              <tbody>
                ${pageRows.length ? pageRows.flatMap((j) => (j.lines || []).map((l) => `<tr>
                  <td>${esc(j.code)}</td><td>${esc(j.date)}</td><td>${esc(j.desc)}</td><td><strong>${esc(l.account)}</strong></td>
                  <td class="num">${l.debit ? fmt(l.debit) : ''}</td><td class="num">${l.credit ? fmt(l.credit) : ''}</td>
                </tr>`)).join('') : '<tr><td colspan="6">Chưa có phát sinh ghi sổ.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>`;
    }

    if (activeModule === 'reports') {
      const cf = computeCashFlowStatement();
      const cfInd = computeCashFlowIndirect();
      const b09 = computeFinancialNotes();
      return `
        <div class="ap-acc-section">
          <div class="ap-acc-section-head">
            <h3 class="ap-acc-section-title">Báo cáo tài chính (từ số liệu ghi sổ thực tế)</h3>
            <span class="ap-acc-tag ${fs.balancedTB ? 'ok' : 'err'}">${fs.balancedTB ? 'CĐPS CÂN BẰNG' : 'LỆCH CĐPS'}</span>
          </div>
          <div class="ap-acc-kpi-grid">
            <div class="ap-acc-kpi"><div class="ap-acc-kpi-label">Tổng tài sản</div><div class="ap-acc-kpi-val">${fmt(fs.assets)}</div></div>
            <div class="ap-acc-kpi"><div class="ap-acc-kpi-label">Nợ phải trả</div><div class="ap-acc-kpi-val">${fmt(fs.liabilities)}</div></div>
            <div class="ap-acc-kpi"><div class="ap-acc-kpi-label">Vốn CSH (4)</div><div class="ap-acc-kpi-val">${fmt(fs.equity)}</div></div>
            <div class="ap-acc-kpi"><div class="ap-acc-kpi-label">Doanh thu − Chi phí</div><div class="ap-acc-kpi-val ${fs.netProfit >= 0 ? 'pos' : 'neg'}">${fmt(fs.netProfit)}</div></div>
          </div>
          <div class="ap-acc-note ${fs.balancedBS ? 'ok' : 'warn'}">${fs.balancedBS ? 'Bảng cân đối kế toán cân bằng (Tài sản = Nợ + VCSH + LN chưa kết chuyển).' : 'Cảnh báo: Tổng Tài sản chưa bằng Nợ + VCSH + LN chưa kết chuyển — kiểm tra bút toán kết chuyển/đầu kỳ.'}</div>
          ${(fs.fsWarnings && fs.fsWarnings.length) ? `<div class="ap-acc-note warn">${fs.fsWarnings.map((w) => '⚠️ ' + esc(w)).join('<br/>')}</div>` : ''}
          ${renderReportTrace(fs)}
          <div class="ap-acc-actions" style="margin-top:6px;">
            <button type="button" class="btn-primary btn-sm" data-acc-act="closing-preview">⚡ Xem trước kết chuyển 911 → 421</button>
            ${closingPreviewEntries && closingPreviewEntries.entries.length ? `<button type="button" class="btn-accent btn-sm" data-acc-act="closing-post"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#93c5fd" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-3px;margin-right:4px;flex-shrink:0;" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" fill="rgba(147,197,253,0.14)" stroke="#93c5fd"/><path d="m8.5 12.2 2.4 2.4 4.8-5"/></svg>Xác nhận ghi sổ kết chuyển (${closingPreviewEntries.entries.length} BT)</button>` : ''}
            <button type="button" class="btn-secondary btn-sm" data-acc-act="calc-mat">📐 Tính Mức trọng yếu kiểm toán</button>
            <button type="button" class="btn-primary btn-sm" data-acc-act="export-live-report">📄 Xuất Báo cáo sống &amp; Ký live</button>
            <button type="button" class="btn-secondary btn-sm" data-acc-act="export-mgmt-letter">📋 Xuất Thư quản lý (A4)</button>
          </div>
          ${closingPreviewEntries ? (closingPreviewEntries.entries.length
            ? `<div class="ap-acc-note info"><strong>Xem trước kết chuyển kỳ ${esc(closingPreviewEntries.period)} (${esc(closingPreviewEntries.date)}):</strong> DT ${fmt(closingPreviewEntries.totalRev)} • CP ${fmt(closingPreviewEntries.totalExp)} • Lãi/Lỗ ròng ${fmt(closingPreviewEntries.netProfit)}<br/>` +
              closingPreviewEntries.entries.map((e, i) => `${i + 1}. ${esc(e.desc)}`).join('<br/>') + `</div>`
            : `<div class="ap-acc-note warn">${esc(closingPreviewEntries.error||'Không có số dư doanh thu/chi phí nào cần kết chuyển ở kỳ hiện tại.')}</div>`) : ''}
          <div id="accMatOut"></div>
          <div class="ap-acc-table-wrap">
            <table class="ap-acc-table">
              <thead><tr><th>TK</th><th>Tên tài khoản</th><th class="num">PS Nợ</th><th class="num">PS Có</th><th class="num">CK Nợ</th><th class="num">CK Có</th></tr></thead>
              <tbody>
                ${fs.tb.filter((r) => r.openD || r.openC || r.perD || r.perC).map((r) => `<tr>
                  <td><strong>${esc(r.code)}</strong></td><td>${esc(r.name)}</td>
                  <td class="num">${fmt(r.perD)}</td><td class="num">${fmt(r.perC)}</td>
                  <td class="num">${fmt(r.closeD)}</td><td class="num">${fmt(r.closeC)}</td>
                </tr>`).join('') || '<tr><td colspan="6">Chưa có số liệu phát sinh để lập BCTC.</td></tr>'}
              </tbody>
            </table>
          </div>
          <div class="ap-acc-card" style="margin-top:12px;">
            <div class="ap-acc-section-head">
              <h4 class="ap-acc-section-title" style="font-size:14px;">Báo cáo Lưu chuyển tiền tệ (B03 — Phương pháp trực tiếp)</h4>
              <span class="ap-acc-tag ${cf.reconciled ? 'ok' : 'warn'}">${cf.reconciled ? 'KHỚP SỔ QUỸ' : 'LỆCH ' + fmt(cf.diff)}</span>
            </div>
            <div class="ap-acc-kpi-grid">
              <div class="ap-acc-kpi"><div class="ap-acc-kpi-label">Tiền đầu kỳ</div><div class="ap-acc-kpi-val">${fmt(cf.openingCash)}</div></div>
              <div class="ap-acc-kpi"><div class="ap-acc-kpi-label">HĐ kinh doanh (CFO)</div><div class="ap-acc-kpi-val">${fmt(cf.cfo)}</div></div>
              <div class="ap-acc-kpi"><div class="ap-acc-kpi-label">HĐ đầu tư (CFI)</div><div class="ap-acc-kpi-val">${fmt(cf.cfi)}</div></div>
              <div class="ap-acc-kpi"><div class="ap-acc-kpi-label">HĐ tài chính (CFF)</div><div class="ap-acc-kpi-val">${fmt(cf.cff)}</div></div>
              <div class="ap-acc-kpi"><div class="ap-acc-kpi-label">Tiền cuối kỳ</div><div class="ap-acc-kpi-val pos">${fmt(cf.closingCash)}</div></div>
            </div>
            <div class="ap-acc-table-wrap" style="margin-top:8px;">
              <div class="ap-acc-note info" style="margin-top:8px;"><strong>B03 Gián tiếp (tham chiếu từ LNTT):</strong> LNTT ${fmt(cfInd.profitBeforeTax)} • Khấu hao ${fmt(cfInd.depAdj)} • Δ131 ${fmt(cfInd.dAr)} • Δ15x ${fmt(cfInd.dInv)} • Δ242 ${fmt(cfInd.dPrepaid)} • Δ331 ${fmt(cfInd.dAp)} ⇒ CFO gián tiếp <strong>${fmt(cfInd.cfoIndirect)}</strong> (${cfInd.reconciledWithDirect ? 'khớp CFO trực tiếp' : 'chênh ' + fmt(cfInd.diffVsDirect)}).</div>
              <table class="ap-acc-table">
                <thead><tr><th>Mã</th><th>Chỉ tiêu B03</th><th class="num">Số tiền</th></tr></thead>
                <tbody>
                  ${cf.items.filter((x) => x.amount !== 0).map((x) => `<tr><td>${esc(x.code)}</td><td>${esc(x.label)}</td><td class="num">${fmt(x.amount)}</td></tr>`).join('') || '<tr><td colspan="3">Chưa có phát sinh tiền (TK 111/112) trong kỳ.</td></tr>'}
                </tbody>
              </table>
            </div>
          </div>
          <div class="ap-acc-card" style="margin-top:12px;">
            <div class="ap-acc-section-head">
              <h4 class="ap-acc-section-title" style="font-size:14px;">Thuyết minh Báo cáo tài chính (B09 — Tự động)</h4>
              <span class="ap-acc-tag info">${esc(b09.regime)}</span>
            </div>
            <div class="ap-acc-table-wrap">
              <table class="ap-acc-table">
                <thead><tr><th>Mục</th><th>Nội dung thuyết minh</th><th>Chi tiết từ sổ cái</th></tr></thead>
                <tbody>
                  ${b09.sections.map((sec) => `<tr><td><strong>${esc(sec.id)}</strong></td><td>${esc(sec.title)}</td><td>${esc(sec.details)}</td></tr>`).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>`;
    }


    if (activeModule === 'auditmatrix') {
      const mx = computeAuditMatrix();
      const cls = classifyMisstatements();
      const wps = (state.workingPapers || []).filter(w=>w&&(!w.period||w.period===state.periodLabel));
      return `
        <div class="ap-acc-section">
          <h3 class="ap-acc-section-title">🧭 Ma trận kiểm toán: Cơ sở dẫn liệu → Trọng yếu → Cỡ mẫu</h3>
          <div class="ap-acc-note info">Benchmark: ${esc(mx.materiality.baseLabel)} = <strong>${fmt(mx.materiality.base)}</strong> • OM: <strong>${fmt(mx.materiality.overall)}</strong> • PM: <strong>${fmt(mx.materiality.performance)}</strong> • CTT: <strong>${fmt(mx.materiality.trivial)}</strong><br/>${esc(mx.note)}</div>
          <div class="ap-acc-table-wrap">
            <table class="ap-acc-table">
              <thead><tr><th>Phần hành</th><th>Cơ sở dẫn liệu</th><th class="num">Giá trị sổ</th><th>Rủi ro</th><th class="num">Mẫu MUS</th><th class="num">Khoảng mẫu</th><th class="num">Mẫu ngẫu nhiên</th></tr></thead>
              <tbody>
                ${mx.areas.map((a) => `<tr>
                  <td><strong>${esc(a.name)}</strong><br/><small>TK ${esc(a.accounts.join(', '))}${a.flags.length ? ' • ⚠️ ' + esc(a.flags.join('; ')) : ''}</small></td>
                  <td><small>${esc(a.assertions.join(' • '))}</small></td>
                  <td class="num">${fmt(a.bookValue)}</td>
                  <td><span class="ap-acc-tag ${a.risk === 'Cao' ? 'err' : (a.risk === 'Thấp' ? 'ok' : 'warn')}">${esc(a.risk)}</span></td>
                  <td class="num">${a.mus.sampleSize || '—'}</td>
                  <td class="num">${a.mus.interval ? fmt(a.mus.interval) : '—'}</td>
                  <td class="num">${a.random.sampleSize || '—'}</td>
                </tr>`).join('')}
              </tbody>
            </table>
          </div>
          <div class="ap-acc-note ${cls.factualTotal ? 'err' : 'info'}">Phân loại sai sót: <strong>Chắc chắn (factual) ${fmt(cls.factualTotal)}</strong> • Nghi vấn cần xác minh (judgmental) ${fmt(cls.judgmentalTotal)} • Dự phóng từ mẫu (projected) ${fmt(cls.projectedTotal)}. Cột LoaiSaiSot đã có trong file xuất sai lệch CSV.</div>
        </div>
        <div class="ap-acc-section">
          <h3 class="ap-acc-section-title">✍️ Giấy tờ làm việc & ký soát xét (Preparer → Reviewer → Partner)</h3>
          <div class="ap-acc-form-grid cols-3">
            <div class="ap-acc-field"><label>Phần hành</label><input id="accWpArea" placeholder="Doanh thu / Tiền..." /></div>
            <div class="ap-acc-field"><label>Tiêu đề giấy tờ</label><input id="accWpTitle" placeholder="WP-DT-01 Kiểm tra doanh thu" /></div>
            <div class="ap-acc-field"><label>Người lập (Preparer)</label><input id="accWpPreparer" placeholder="Họ tên" /></div>
            <div class="ap-acc-field"><label>Tên người ký Reviewer/Partner</label><input id="accWpSigner" placeholder="Họ tên (khác người lập)" /></div>
          </div>
          <div class="ap-acc-actions"><button type="button" class="btn-primary btn-sm" data-acc-act="wp-create">+ Lập giấy tờ (Preparer ký)</button></div>
          <div class="ap-acc-table-wrap">
            <table class="ap-acc-table">
              <thead><tr><th>Giấy tờ</th><th>Preparer</th><th>Reviewer</th><th>Partner</th><th>Trạng thái</th><th>Ký</th></tr></thead>
              <tbody>
                ${wps.length ? wps.map((w) => `<tr>
                  <td><strong>${esc(w.title)}</strong><br/><small>${esc(w.area || '')} · ${esc(w.period || 'Chưa gắn kỳ')}</small></td>
                  <td>${esc(w.preparer)}</td><td>${esc(w.reviewer || '—')}</td><td>${esc(w.partner || '—')}</td>
                  <td><span class="ap-acc-tag ${w.status === 'partner_signed' ? 'ok' : 'warn'}">${esc(w.status)}</span></td>
                  <td style="white-space:nowrap;">${w.status === 'prepared' ? `<button type="button" class="btn-secondary btn-sm" data-acc-act="wp-sign-reviewer" data-id="${esc(w.id)}">Reviewer ký</button>` : ''}${w.status === 'reviewed' ? `<button type="button" class="btn-secondary btn-sm" data-acc-act="wp-sign-partner" data-id="${esc(w.id)}">Partner ký</button>` : ''}</td>
                </tr>`).join('') : '<tr><td colspan="6">Chưa có giấy tờ làm việc nào.</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>`;
    }

    if (activeModule === 'mgmt') {
      const maxVal = Math.max(1, fs.revenue, fs.expenses);
      return `
        <div class="ap-acc-section">
          <h3 class="ap-acc-section-title">Kế toán quản trị & Điểm hòa vốn (BEP)</h3>
          <div class="ap-acc-bar-row">
            <div style="display:flex;justify-content:space-between;font-size:12px;"><span>Doanh thu</span><strong>${fmt(fs.revenue)}</strong></div>
            <div class="ap-acc-bar-track"><div class="ap-acc-bar-fill" style="width:${Math.round((fs.revenue / maxVal) * 100)}%;background:var(--success);"></div></div>
          </div>
          <div class="ap-acc-bar-row">
            <div style="display:flex;justify-content:space-between;font-size:12px;"><span>Chi phí</span><strong>${fmt(fs.expenses)}</strong></div>
            <div class="ap-acc-bar-track"><div class="ap-acc-bar-fill" style="width:${Math.round((fs.expenses / maxVal) * 100)}%;background:var(--danger);"></div></div>
          </div>
          <div class="ap-acc-form-grid cols-3" style="margin-top:6px;">
            <div class="ap-acc-field"><label>Định phí (FC, VNĐ)</label><input id="accBepFc" type="number" placeholder="100000000" /></div>
            <div class="ap-acc-field"><label>Giá bán đơn vị (P)</label><input id="accBepP" type="number" placeholder="500000" /></div>
            <div class="ap-acc-field"><label>Biến phí đơn vị (VC)</label><input id="accBepVc" type="number" placeholder="300000" /></div>
          </div>
          <div class="ap-acc-actions"><button type="button" class="btn-primary btn-sm" data-acc-act="calc-bep">Tính điểm hòa vốn</button></div>
          <div id="accBepResult"></div>
        </div>`;
    }

    if (activeModule === 'ai') {
      const diags = runDiagnostics();
      const auditCount = (global.APP && Array.isArray(global.APP.audits)) ? global.APP.audits.length : 0;
      const docCount = (global.APP && Array.isArray(global.APP.documents)) ? global.APP.documents.length : 0;
      const rev = runFourLayerReview();
      return `
        <div class="ap-acc-section">
          <h3 class="ap-acc-section-title">🔎 Quét chủ động 6 bước (0 token) &amp; Chat AI Kế toán</h3>
          ${(() => {
            const p = runProactiveAuditPipeline();
            const p0 = p.exceptions.filter((e) => e.sev === 'P0').length;
            const p1 = p.exceptions.filter((e) => e.sev === 'P1').length;
            const p2 = p.exceptions.filter((e) => e.sev === 'P2').length;
            const renderProof = renderFindingProof();
            const review=prepareReview(p);
            const filteredEx = aiExFilter === 'ALL' ? p.exceptions : p.exceptions.filter((e) => e.sev === aiExFilter);
            const mf = p.multiFlagItems || [];
            const scope=JSON.stringify([getActiveWorkspaceId(),state.periodLabel,aiExFilter,filteredEx.length]);
            if(scope!==glPageScope){glPageScope=scope;glPage=0;}
            const pages=Math.ceil(filteredEx.length/40);
            glPage=Math.max(0,Math.min(glPage,pages-1));
            const visibleHits=filteredEx.slice(glPage*40,glPage*40+40);
            const pillStyle = (k) => aiExFilter === k ? 'class="btn-primary btn-sm"' : 'class="btn-secondary btn-sm"';
            return `<div class="ap-acc-note" style="margin-bottom:8px;">
              ${review}
              ${p.glScope?`<p style="overflow-wrap:anywhere">${esc(p.glScope)}</p>`:''}
              <strong>Quy trình tự tìm lỗi 6 bước (${p.durationMs}ms • 0 token):</strong> ${p0} P0 • ${p1} P1 • ${p2} P2<br/>
              ${p.sequenceGaps.length ? `<details><summary>Kiểm tra dãy mã · ${p.sequenceGaps.length} khoảng trống</summary><p>Kiểm tra quy tắc đánh số và phạm vi dữ liệu. Chưa đủ căn cứ xác định thiếu giao dịch.</p>${p.sequenceGaps.slice(0,20).map(g=>`<p>Không thấy ${esc(g.missing)} trong kỳ, giữa ${esc(g.before)} và ${esc(g.after)}.</p>`).join('')}${p.sequenceGaps.length>20?'Xem đầy đủ trong CSV sai lệch.':''}</details>` : ''}
              ${p.stages.map((st) => `• <strong>${esc(st.name)}</strong> [${esc(st.status)}]: ${esc(st.summary)}`).join('<br/>')}
              <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; margin-top:8px;">
                <label class="btn-secondary btn-sm" style="cursor:pointer; display:flex; align-items:center; justify-content:center; margin:0; text-align:center;">
                  <input type="file" accept=".csv,.tsv,.txt" style="display:none;" data-ap-chg="apImportInv" />
                  📂 Nhập CSV 5.000+ HĐ
                </label>
                <button type="button" class="btn-secondary btn-sm" data-acc-act="ai-export-exceptions">↓ Xuất sai lệch (.csv)</button>
                <label class="btn-secondary btn-sm" style="cursor:pointer; display:flex; align-items:center; justify-content:center; margin:0; text-align:center;">
                  <input type="file" accept=".csv,.tsv,.txt" style="display:none;" data-ap-chg="apImportJe" />
                  📒 Nhập CSV bút toán (GL)
                </label>
                <label class="btn-secondary btn-sm" style="cursor:pointer;display:flex;align-items:center;justify-content:center;text-align:center;margin:0">
                  <input type="file" accept=".csv,.tsv,.txt" style="display:none" data-ap-chg="apScanGl" />
                  Quét GL và xuất CSV · không ghi sổ
                </label>
                <button type="button" class="btn-secondary btn-sm" data-acc-act="ai-template-invoices">⬇ Mẫu CSV hóa đơn</button>
                <button type="button" class="btn-secondary btn-sm" data-acc-act="ai-template-journal">⬇ Mẫu CSV bút toán (GL)</button>
                <button type="button" class="btn-secondary btn-sm" data-acc-act="ai-template-bank">⬇ Mẫu CSV sao kê NH</button>
              </div>
              <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:8px;">
                <button type="button" ${pillStyle('ALL')} data-acc-act="ai-ex-filter" data-ex-sev="ALL">Tất cả (${p.exceptions.length})</button>
                <button type="button" ${pillStyle('P0')} data-acc-act="ai-ex-filter" data-ex-sev="P0">P0 (${p0})</button>
                <button type="button" ${pillStyle('P1')} data-acc-act="ai-ex-filter" data-ex-sev="P1">P1 (${p1})</button>
                <button type="button" ${pillStyle('P2')} data-acc-act="ai-ex-filter" data-ex-sev="P2">P2 (${p2})</button>
              </div>
              ${filteredEx.length ? `<div style="margin-top:6px;">${pages>1?`<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><button type="button" class="btn-secondary" data-acc-act="gl-prev" ${glPage?'':'disabled'}>Trước</button>Trang ${glPage+1}/${pages}<button type="button" class="btn-secondary" data-acc-act="gl-next" ${glPage+1<pages?'':'disabled'}>Tiếp</button></div>`:'<strong>Vấn đề cần chú ý trước:</strong>'}<br/>${visibleHits.slice(0, 8).map(renderProof).join('')}</div>` : '<div style="margin-top:6px;"><em>Không có sai lệch nào ở bộ lọc này.</em></div>'}
              ${visibleHits.length>8?`<details><summary>Xem thêm ${visibleHits.length-8} cảnh báo</summary>${visibleHits.slice(8).map(renderProof).join('')}</details>`:''}
              <details><summary>Hướng dẫn nhập GL</summary><p>Mỗi MaBT và Ngay là một bút toán. Sáu cột cũ vẫn dùng được. Chọn Quét GL để kiểm tra riêng tệp. Ghi sổ sẽ cộng dữ liệu vào hồ sơ đang mở. MSTCongTy là mã số thuế của đơn vị ghi sổ, MST là mã đối tác. Có thể thêm SoChungTu, NgayHoaDon, TienTruocThue, TienVAT, ThueSuatVAT (ghi 10 hoặc 10%). Cột bổ sung ghi một lần cho mỗi bút toán, tách mã bút toán khi khác mặt hàng hoặc đối tác. TonDau là số lượng đầu kỳ, SLNhap và SLXuat là số lượng phát sinh, GiaVonChuan là tổng giá vốn đối chiếu. Không tự tạo thẻ kho hoặc sổ công nợ.</p><p>Cảnh báo GL là dấu hiệu cần xác minh. Số tiền liên quan không phải số tiền sai. Không cộng các cảnh báo để tính thiệt hại.</p></details>
              ${mf.length ? `<div style="margin-top:6px; padding-top:6px; border-top:1px solid rgba(255,255,255,0.12);"><strong>AI 5 — Chứng từ dính nhiều cờ nhất (ưu tiên số 1):</strong><br/>${mf.slice(0, 5).map((it) => `• <strong>${esc(it.code)}</strong> (${esc(it.docDate)} • ${fmt(it.amount)}) — ${esc(it.reasons.join(', '))}`).join('<br/>')}</div>` : ''}
              ${p0+p1 ? `<div class="ap-acc-actions" style="margin-top:8px;"><button type="button" class="btn-primary btn-sm" style="width:100%;" data-acc-act="ai-explain-exceptions">Giải thích P0/P1 tại máy</button></div>` : ''}
            </div>`;
          })()}
          ${renderAiChatHtml()}
          <details class="ap-ai-details">
            <summary>Kiểm tra chéo 4 lớp (${esc(rev.regime)}) &amp; Cầu nối AuditPro (${auditCount} cuộc • ${docCount} CT)</summary>
            <div style="margin-top:8px;display:flex;flex-direction:column;gap:6px;">
              ${diags.map((d) => `<div class="ap-acc-note ${d.sev}">${esc(d.msg)}</div>`).join('')}
              <div class="ap-acc-note"><strong>Kiểm tra chéo AI 4 lớp:</strong><br/>${rev.layers.map((l) => `• <strong>${esc(l.name)}</strong> [${esc(l.status)}]: ${esc(l.summary)}`).join('<br/>')}</div>
              <div class="ap-acc-actions">
                <button type="button" class="btn-primary btn-sm" data-acc-act="gen-ai-brief">Tạo bản tóm tắt (copy)</button>
                <button type="button" class="btn-secondary btn-sm" data-acc-act="sync-from-audit">Đọc chứng từ từ AuditPro</button>
              </div>
              <div id="accAiOut"></div>
            </div>
          </details>
        </div>`;
    }
    return '';
  }


