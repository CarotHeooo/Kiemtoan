

    /* ============================================================
     * AuditPro v3.0 — Giai đoạn 3 (Data Analytics, RCM, SHA-256 Evidence,
     * Encrypted Backup AES-GCM-256, Remediation Tracking, Walkthrough AI)
     * ============================================================ */

    // Extend switchTab for 'rcm'
    const _v2SwitchTab = switchTab;
    switchTab = function(tabName) {
      if (tabName === 'rcm') {
        document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
        document.getElementById('view-rcm').classList.add('active');
        document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === 'more'));
        window.scrollTo({ top: 0, behavior: 'instant' });
        populateRcmAuditSelects();
        renderRcmView();
        return;
      }
      _v2SwitchTab(tabName);
      if (tabName === 'dashboard') renderBackupReminder();
    };

    // Extend switchScanTab for 'analytics'
    const _v2SwitchScanTab = switchScanTab;
    switchScanTab = function(sub) {
      ['capture', 'docs', 'crosscheck', 'anomaly', 'analytics', 'summarize', 'assistant'].forEach((t) => {
        const el = document.getElementById('scantab-' + t);
        if (el) el.classList.toggle('hidden', t !== sub);
      });
      document.querySelectorAll('[data-scantab]').forEach((b) => b.classList.toggle('active', b.dataset.scantab === sub));
      if (sub === 'analytics') return;
      if (sub === 'summarize') return;
      _v2SwitchScanTab(sub);
    };

    /* ---- 1. Full-Population Data Analytics & Benford's Law ---- */
    function parseDelimitedText(text) {
      const clean = String(text || '').replace(/^\ufeff/, '').trim();
      if (!clean) return [];
      const lines = clean.split(/\r?\n/).filter((l) => l.trim());
      if (lines.length < 2) return [];
      const sample = lines[0];
      const delim = sample.includes('\t') ? '\t' : (sample.split(';').length > sample.split(',').length ? ';' : ',');
      const splitLine = (ln) => {
        const out = []; let cur = '', inQ = false;
        for (let i = 0; i < ln.length; i++) {
          const ch = ln[i];
          if (inQ) {
            if (ch === '"' && ln[i + 1] === '"') { cur += '"'; i++; }
            else if (ch === '"') inQ = false;
            else cur += ch;
          } else if (ch === '"') inQ = true;
          else if (ch === delim) { out.push(cur.trim()); cur = ''; }
          else cur += ch;
        }
        out.push(cur.trim());
        return out;
      };
      const _normHdr = (h) => String(h || '').toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd').replace(/[\s\-]+/g, '_').replace(/[^a-z0-9_]/g, '').trim();
      const headers = splitLine(lines[0]).map(_normHdr);
      const findIdx = (exactKws, partialKws, excludeKws, fallback) => {
        const ex = excludeKws || [];
        const isExcl = (h) => ex.some((x) => h.includes(x));
        for (const k of exactKws) {
          const i = headers.findIndex((h) => h === k && !isExcl(h));
          if (i >= 0) return i;
        }
        for (const k of partialKws) {
          const i = headers.findIndex((h) => h.includes(k) && !isExcl(h));
          if (i >= 0) return i;
        }
        return fallback;
      };
      const iRef = findIdx(['ma_gd', 'so_ct', 'so_chung_tu', 'ma_chung_tu', 'so_hd', 'ref', 'doc_no', 'id'], ['so_ct', 'so_chung_tu', 'ma_gd', 'chung_tu', 'ref', 'doc'], ['ma_so_thue', 'mst', 'ma_hang', 'ma_vt', 'ma_tk'], 0);
      const iDate = findIdx(['ngay_ct', 'ngay_lap', 'ngay', 'date'], ['ngay', 'date'], [], 1);
      const iVendor = findIdx(['doi_tac', 'ten_ncc', 'ncc', 'vendor', 'khach_hang', 'ten_don_vi'], ['doi_tac', 'ncc', 'vendor', 'khach', 'ten_'], ['ten_hang', 'ten_vt'], 2);
      const iAmt = findIdx(['tong_tien', 'tong_thanh_toan', 'so_tien', 'amount', 'total', 'gia_tri'], ['tong_tien', 'so_tien', 'thanh_toan', 'amount', 'total', 'gia_tri', 'tien'], ['tien_thue', 'thue', 'vat', 'chiet_khau'], 3);
      const iAppr = findIdx(['nguoi_duyet', 'approver', 'approved_by'], ['nguoi_duyet', 'duyet', 'approver'], ['nguoi_lap', 'nguoi_mua', 'nguoi_ban', 'nguoi_nop', 'nguoi_nhan'], 4);
      const rows = [];
      const invalidAmounts = [];
      for (let i = 1; i < lines.length; i++) {
        const cols = splitLine(lines[i]);
        const _parseAmtFlex = (raw) => {
          let t = String(raw == null ? '' : raw).trim().replace(/\s+/g, '').replace(/^(vnd|vnđ|đ|usd|₫)+|(vnd|vnđ|đ|usd|₫)+$/gi, '');
          if (!t) return NaN;
          let neg = false;
          if (/^\(.*\)$/.test(t)) { neg = true; t = t.slice(1, -1); }
          if (t.startsWith('-')) { neg = true; t = t.slice(1); }
          if (t.startsWith('+')) t = t.slice(1);
          if (/[a-zA-Z]/.test(t) || !/^[\d.,]+$/.test(t)) return NaN;
          if (/^[.,]|[.,]$|[.,]{2}/.test(t)) return NaN;
          if (t.includes(',') && t.includes('.')) {
            if (t.lastIndexOf('.') > t.lastIndexOf(',')) t = t.replace(/,/g, '');
            else t = t.replace(/\./g, '').replace(',', '.');
          } else if (t.includes(',')) {
            if ((t.match(/,/g) || []).length > 1 || /^[1-9]\d{0,2}(,\d{3})+$/.test(t)) t = t.replace(/,/g, '');
            else t = t.replace(',', '.');
          } else if ((t.match(/\./g) || []).length > 1 || /^[1-9]\d{0,2}(\.\d{3})+$/.test(t)) {
            t = t.replace(/\./g, '');
          }
          const n = Number(t);
          return Number.isFinite(n) ? (neg ? -n : n) : NaN;
        };
        const rawAmt = cols[iAmt];
        const _parsedAmt = _parseAmtFlex(rawAmt);
        const amtValid = Number.isFinite(_parsedAmt);
        const amt = amtValid ? _parsedAmt : null;
        if (!amtValid) {
          invalidAmounts.push({ row: i + 1, ref: cols[iRef] || `ROW-${i}`, raw: String(rawAmt == null ? '' : rawAmt) });
        }
        let dstr = String(cols[iDate] || '').trim();
        const dm = dstr.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
        if (dm) dstr = dm[3] + '-' + dm[2].padStart(2, '0') + '-' + dm[1].padStart(2, '0');
        rows.push({
          ref: cols[iRef] || `ROW-${i}`,
          date: dstr,
          vendor: cols[iVendor] || 'Không rõ',
          amount: amt,
          amountInvalid: !amtValid,
          rawAmount: amtValid ? undefined : String(rawAmt == null ? '' : rawAmt),
          approver: cols[iAppr] || ''
        });
      }
      rows.detectedColumns = { ref: headers[iRef] || '', date: headers[iDate] || '', vendor: headers[iVendor] || '', amount: headers[iAmt] || '', approver: headers[iAppr] || '' };
      rows.invalidAmounts = invalidAmounts;
      return rows;
    }

    function handleAnalyticsFile(file) {
      if (!file) return;
      const r = new FileReader();
      r.onload = (e) => {
        document.getElementById('anaCsvInput').value = e.target.result;
        toast(`Đã nạp file ${file.name}. Bấm Chạy phân tích để xem kết quả.`, 'info');
      };
      r.readAsText(file, 'utf-8');
    }

    function loadSampleAnalyticsCsv() {
      document.getElementById('anaCsvInput').value = [
        'ma_gd,ngay,doi_tac,so_tien,nguoi_duyet',
        'GD-001,2026-11-02,Cty Vat Tu A,18500000,Le Hoang',
        'GD-002,2026-11-04,Cty Vat Tu A,17900000,Le Hoang',
        'GD-003,2026-11-06,Cty Vat Tu A,16800000,Le Hoang',
        'GD-004,2026-11-07,Nha hang Bien Dong,15000000,',
        'GD-005,2026-11-10,Cty Sao Mai,44000000,Tran Hung',
        'GD-006,2026-11-10,Cty Sao Mai,44000000,Tran Hung',
        'GD-007,2026-11-11,Cty Van Phong B,3240000,Vu Mai',
        'GD-008,2026-11-12,Cty Van Phong C,12850000,Vu Mai',
        'GD-009,2026-11-13,Cty Logistics D,21500000,Tran Hung',
        'GD-010,2026-11-16,Cty Bao Tri E,7600000,Vu Mai',
        'GD-011,2026-11-17,Cty Ky Thuat F,4520000,Tran Hung',
        'GD-012,2026-11-18,Cty Thiet Bi G,14900000,Le Hoang'
      ].join('\n');
      toast('Đã nạp 12 dòng bảng kê giả lập (gồm giao dịch chia nhỏ 7 ngày, trùng & cuối tuần).', 'info');
    }

    function computeBenford(amounts) {
      const counts = Array(10).fill(0);
      let n = 0;
      amounts.forEach((a) => {
        if (a === null || a === undefined || a === '') return;
        const v = Math.abs(Number(a));
        if (!Number.isFinite(v) || v === 0) return;
        const d = Number(v.toExponential(15)[0]);
        if (d >= 1 && d <= 9) { counts[d]++; n++; }
      });
      const actual = [], expected = [];
      let mad = 0;
      for (let d = 1; d <= 9; d++) {
        const act = n ? (counts[d] / n) * 100 : 0;
        const exp = Math.log10(1 + 1 / d) * 100;
        actual.push(Number(act.toFixed(1)));
        expected.push(Number(exp.toFixed(1)));
        mad += Math.abs(act - exp) / 100;
      }
      mad = n ? mad / 9 : 0;
      return { n, actual, expected, mad };
    }

    function runFullPopulationAnalytics() {
      const raw = document.getElementById('anaCsvInput').value;
      const rows = parseDelimitedText(raw);
      if (!rows.length) return toast('Chưa có dữ liệu hợp lệ (cần ít nhất dòng tiêu đề + 1 dòng dữ liệu).', 'warn');
      APP.analyticsRows = rows;
      const thr = Number(APP.prefs.splitThreshold) || 20000000;
      const winDays = Number(document.getElementById('anaWindowDays').value) || 7;
      const anomalies = [];

      // 1. Duplicates (vendor + amount + date)
      const seen = {};
      if (Array.isArray(rows.invalidAmounts) && rows.invalidAmounts.length) {
        anomalies.push({ level: 'Cao', type: 'Số tiền CSV lỗi', desc: `${rows.invalidAmounts.length} dòng có số tiền không hợp lệ (không tự quy về 0): ` + rows.invalidAmounts.slice(0, 5).map((x) => `dòng ${x.row} "${x.raw}"`).join(', ') });
      }
      rows.forEach((r) => {
        if (r.amountInvalid || r.amount === null) return;
        const k = `${r.vendor.toLowerCase()}|${r.amount}|${r.date}`;
        if (seen[k]) anomalies.push({ level: 'Cao', type: 'Trùng lặp giao dịch', desc: `${r.ref} trùng với ${seen[k].ref}: ${r.vendor} • ${fmtMoney(r.amount)} ngày ${r.date}` });
        else seen[k] = r;
        if (!r.approver) anomalies.push({ level: 'Cao', type: 'Thiếu người duyệt', desc: `${r.ref} (${r.vendor}, ${fmtMoney(r.amount)}) để trống cột người duyệt.` });
        if (r.amount >= 10000000 && r.amount % 1000000 === 0) anomalies.push({ level: 'Thấp', type: 'Số tiền tròn', desc: `${r.ref} (${r.vendor}) có số tiền tròn ${fmtMoney(r.amount)}.` });
        if (r.date && /^\d{4}-\d{2}-\d{2}$/.test(r.date)) {
          const day = new Date(r.date + 'T00:00:00').getDay();
          if (day === 0 || day === 6) anomalies.push({ level: 'Thấp', type: 'Cuối tuần', desc: `${r.ref} phát sinh ngày ${r.date} (${day===0?'CN':'T7'}).` });
        }
      });

      // 2. Multi-day rolling window split transactions
      const byVendor = {};
      rows.forEach((r) => {
        if (!r.date || r.amount === null || r.amountInvalid || r.amount >= thr) return;
        const k = r.vendor.toLowerCase();
        (byVendor[k] = byVendor[k] || []).push(r);
      });
      const flaggedGroups = new Set();
      Object.values(byVendor).forEach((list) => {
        list.sort((a, b) => a.date.localeCompare(b.date));
        for (let i = 0; i < list.length; i++) {
          const t0 = new Date(list[i].date + 'T00:00:00').getTime();
          if (isNaN(t0)) continue;
          const grp = [list[i]];
          for (let j = i + 1; j < list.length; j++) {
            const tj = new Date(list[j].date + 'T00:00:00').getTime();
            if (!isNaN(tj) && tj >= t0 && (tj - t0) / 86400000 < winDays) grp.push(list[j]);
          }
          const sum = grp.reduce((s, x) => s + x.amount, 0);
          if (grp.length >= 2 && sum >= thr) {
            const sig = grp.map((x) => x.ref).sort().join('|');
            if (!flaggedGroups.has(sig)) {
              flaggedGroups.add(sig);
              anomalies.push({ level: 'Cao', type: `Chia nhỏ ${winDays} ngày`, desc: `${grp[0].vendor}: ${grp.length} GD dưới ${fmtMoney(thr)} (${grp.map((x) => x.ref).join(', ')}) cộng dồn ${fmtMoney(sum)}.` });
            }
          }
        }
      });

      APP.analyticsAnomalies = anomalies;
      const totalAmt = rows.reduce((s, r) => s + (Number.isFinite(r.amount) ? r.amount : 0), 0);
      const sumCard = document.getElementById('anaSummaryCard');
      sumCard.classList.remove('hidden');
      sumCard.innerHTML = `<div class="card-title">Tổng quan tổng thể đã phân tích</div>
        <div class="grid-kpi mb-0" style="margin-bottom:0;">
          <div class="kpi navy"><div class="kpi-label">Số dòng</div><div class="kpi-val">${rows.length}</div></div>
          <div class="kpi success"><div class="kpi-label">Tổng giá trị</div><div class="kpi-val" style="font-size:18px;">${fmtMoney(totalAmt)}</div></div>
          <div class="kpi danger"><div class="kpi-label">Bất thường</div><div class="kpi-val">${anomalies.length}</div></div>
          <div class="kpi warning"><div class="kpi-label">Cửa sổ</div><div class="kpi-val">${winDays}d</div></div>
        </div>`;

      // Benford chart
      const ben = computeBenford(rows.filter((r) => !r.amountInvalid && Number.isFinite(r.amount)).map((r) => r.amount));
      document.getElementById('anaBenfordCard').classList.remove('hidden');
      const madPct = (ben.mad * 100).toFixed(2);
      const badge = document.getElementById('anaBenfordBadge');
      badge.textContent = `MAD: ${madPct}%`;
      badge.className = 'badge ' + (ben.mad > 0.015 ? 'badge-cao' : ben.mad > 0.012 ? 'badge-tb' : 'badge-thap');
      document.getElementById('anaBenfordNote').textContent = ben.n < 30
        ? `Cỡ mẫu n=${ben.n} nhỏ (<30 dòng) — Benford chỉ mang tính tham khảo trực quan.`
        : `Phân tích trên n=${ben.n} giá trị. MAD > 1,5% gợi ý cần kiểm tra sâu dữ liệu bất thường (chỉ là dấu hiệu rủi ro, không phải kết luận gian lận).`;
      if (typeof Chart !== 'undefined') {
        const ctx = document.getElementById('chartBenford');
        if (APP.charts.benford) APP.charts.benford.destroy();
        APP.charts.benford = new Chart(ctx, {
          type: 'bar',
          data: {
            labels: ['1','2','3','4','5','6','7','8','9'],
            datasets: [
              { label: 'Thực tế (%)', data: ben.actual, backgroundColor: '#2563eb', borderRadius: 5 },
              { label: 'Benford kỳ vọng (%)', data: ben.expected, type: 'line', borderColor: '#9fa8da', backgroundColor: 'transparent', tension: 0.25 }
            ]
          },
          options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } }
        });
      }

      const listCard = document.getElementById('anaAnomaliesCard');
      listCard.classList.remove('hidden');
      document.getElementById('anaAnomaliesList').innerHTML = anomalies.map((a, idx) => `
        <div class="chk-row">
          <div style="flex:1;">
            <span class="badge ${a.level==='Cao'?'badge-cao':a.level==='Trung bình'?'badge-tb':'badge-thap'}">${esc(a.level)}</span>
            <strong class="text-sm"> ${esc(a.type)}</strong>
            <div class="text-sm text-muted">${esc(a.desc)}</div>
          </div>
          <button class="btn-secondary btn-sm" data-ap-act="createFindingFromAnalytics" data-ap-a="${idx}">+ Phát hiện</button>
        </div>`).join('') || '<div class="alert alert-success">Không phát hiện ngoại lệ theo các quy tắc hiện tại.</div>';
      addLog('Phân tích dữ liệu CSV', `Đã phân tích ${rows.length} dòng, phát hiện ${anomalies.length} ngoại lệ (cửa sổ ${winDays} ngày).`);
    }

    function createFindingFromAnalytics(idx) {
      const a = (APP.analyticsAnomalies || [])[idx];
      if (!a) return;
      openFindingModal();
      document.getElementById('fnTitle').value = a.type;
      document.getElementById('fnCondition').value = a.desc;
      document.getElementById('fnRisk').value = a.level;
      document.getElementById('fnBasis').value = 'Giả thuyết cần xác minh';
    }

    /* ---- 2. Risk & Control Matrix (RCM) ---- */
    function populateRcmAuditSelects() {
      const optsAll = '<option value="">Tất cả cuộc KT</option>' + APP.audits.map((a) => `<option value="${esc(a.id)}">${esc(a.code)}</option>`).join('');
      const f = document.getElementById('rcmFilterAudit'); if (f) f.innerHTML = optsAll;
      const m = document.getElementById('rcmAuditId'); if (m) m.innerHTML = APP.audits.map((a) => `<option value="${esc(a.id)}">${esc(a.code)} — ${esc(a.name)}</option>`).join('');
    }

    function renderRcmView() {
      const q = (document.getElementById('rcmSearch').value || '').toLowerCase().trim();
      const toe = document.getElementById('rcmFilterToe').value;
      const aud = document.getElementById('rcmFilterAudit').value;
      const list = APP.rcm.filter((r) => {
        if (toe && r.toe !== toe) return false;
        if (aud && r.audit_id !== aud) return false;
        if (!q) return true;
        return [r.code, r.risk, r.control, r.ref].join(' ').toLowerCase().includes(q);
      });
      document.getElementById('rcmList').innerHTML = list.map((r) => {
        const a = APP.audits.find((x) => x.id === r.audit_id);
        return `<div class="item-card" data-ap-act="openRcmModal" data-ap-a="${esc(r.id)}">
          <div class="item-top">
            <div><span class="text-xs text-muted mono">${esc(r.code)} • ${esc(a?a.code:'—')}</span><h3 class="item-title">${esc(r.risk)}</h3></div>
            <span class="badge ${r.toe==='Hiệu quả'?'badge-thap':r.toe==='Không hiệu quả'?'badge-cao':'badge-tb'}">TOE: ${esc(r.toe)}</span>
          </div>
          <div class="text-sm text-muted">Kiểm soát: ${esc(r.control)}</div>
          <div class="item-meta"><span>TOD: <strong>${esc(r.tod)}</strong></span>${r.ref?`<span>📎 ${esc(r.ref)}</span>`:''}${r.audit_id?`<button type="button" class="btn btn-sm btn-ghost" style="margin-left:auto;padding:3px 8px;font-size:11px" data-ap-stop="1" data-ap-act="createProcedureFromRcm" data-ap-a="${esc(r.audit_id)}" data-ap-b="${esc(r.id)}">+ Thủ tục</button>`:''}</div>
        </div>`;
      }).join('') || '<div class="card empty">Chưa có dòng RCM nào. Bấm <strong>+ Thêm dòng RCM</strong> để tạo ma trận kiểm soát.</div>';
    }

    function openRcmModal(id = null) {
      populateRcmAuditSelects();
      const r = id ? APP.rcm.find((x) => x.id === id) : null;
      document.getElementById('rcmId').value = r ? r.id : '';
      document.getElementById('rcmCode').value = r ? r.code : `RCM-${String(APP.rcm.length + 1).padStart(2, '0')}`;
      document.getElementById('rcmAuditId').value = r ? r.audit_id : (APP.audits[0]?APP.audits[0].id:'');
      document.getElementById('rcmRisk').value = r ? r.risk : '';
      document.getElementById('rcmControl').value = r ? r.control : '';
      document.getElementById('rcmTod').value = r ? r.tod : 'Chưa đánh giá';
      document.getElementById('rcmToe').value = r ? r.toe : 'Chưa đánh giá';
      document.getElementById('rcmRef').value = r ? (r.ref||'') : '';
      document.getElementById('btnDelRcm').classList.toggle('hidden', !r);
      document.getElementById('rcmModal').classList.add('open');
    }

    async function saveRcmItem() {
      const risk = document.getElementById('rcmRisk').value.trim();
      const control = document.getElementById('rcmControl').value.trim();
      if (!risk || !control) return toast('Nhập mô tả rủi ro và hoạt động kiểm soát', 'warn');
      const existingId = document.getElementById('rcmId').value;
      const targetAuditId = document.getElementById('rcmAuditId').value;
      const existingRcm = existingId ? (APP.rcm || []).find((x) => x.id === existingId) : null;
      if (isAuditLocked(targetAuditId) || (existingRcm && isAuditLocked(existingRcm.audit_id))) {
        return toast('Hồ sơ kiểm toán cha đang DUYỆT & KHÓA. Không thể lưu RCM.', 'error');
      }
      const id = existingId || uid('rcm');
      await dbPut('rcm', {
        id, audit_id: targetAuditId,
        code: document.getElementById('rcmCode').value.trim(),
        risk, control,
        tod: document.getElementById('rcmTod').value,
        toe: document.getElementById('rcmToe').value,
        ref: document.getElementById('rcmRef').value.trim()
      });
      await addLog('Cập nhật RCM', `${risk.slice(0,80)}`);
      closeModal('rcmModal'); renderRcmView(); toast('Đã lưu dòng RCM', 'success');
    }

    async function deleteCurrentRcm() {
      const id = document.getElementById('rcmId').value;
      if (!id) return;
      const existingRcm = (APP.rcm || []).find((x) => x.id === id);
      if (existingRcm && isAuditLocked(existingRcm.audit_id)) {
        return toast('Hồ sơ kiểm toán cha đang DUYỆT & KHÓA. Không thể xóa RCM.', 'error');
      }
      const linkedProcs = (APP.procedures || []).filter((p) => Array.isArray(p.control_ids) && p.control_ids.includes(id));
      openConfirm('Xóa dòng RCM', linkedProcs.length ? `Có ${linkedProcs.length} thủ tục đang liên kết kiểm soát này. Xóa sẽ gỡ liên kết khỏi các thủ tục đó. Tiếp tục?` : 'Bạn chắc chắn muốn xóa dòng RCM này?', async () => {
        for (const p of linkedProcs) {
          p.control_ids = p.control_ids.filter((cid) => cid !== id);
          p.updated_at = new Date().toISOString();
          await dbPut('procedures', p);
        }
        await dbDelete('rcm', id);
        closeModal('rcmModal'); renderRcmView(); toast('Đã xóa dòng RCM', 'success');
      });
    }

    /* ---- 3. Evidence SHA-256 Hash + EV-xxx Ref Code ---- */
    const _v2SaveScannedDoc = saveScannedDocument;
    saveScannedDocument = async function() {
      const allPages = (APP.scanQueue || []).map((p) => (p && (p.curDataUrl || p.dataUrl)) || '').filter(Boolean);
      const page = APP.scanQueue[APP.activePageIdx];
      let evHash = '';
      let shaScope = 'none';
      if (allPages.length > 0) {
        try {
          const payload = allPages.map((d, idx) => `#${idx + 1}:${d}`).join('\n');
          evHash = await sha256Hex(payload);
          shaScope = 'all_pages';
        } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-auditing-analytics-rcm]', e && e.message ? e.message : e); }
      } else if (page && page.curDataUrl) {
        try { evHash = await sha256Hex(page.curDataUrl); shaScope = 'single_page'; } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-auditing-analytics-rcm]', e && e.message ? e.message : e); }
      }
      const evCode = `EV-${String(APP.documents.length + 1).padStart(3, '0')}`;
      await _v2SaveScannedDoc();
      const newest = APP.documents[APP.documents.length - 1];
      if (newest && !newest.ev_code) {
        newest.ev_code = evCode;
        newest.sha256 = evHash;
        newest.sha256_scope = shaScope;
        newest.sha256_page_count = allPages.length || (evHash ? 1 : 0);
        await dbPut('documents', newest);
      }
    };

    const _v2OpenDocDetail = openDocDetail;
    openDocDetail = function(id) {
      _v2OpenDocDetail(id);
      const d = APP.documents.find((x) => x.id === id);
      if (d && (d.ev_code || d.sha256)) {
        const body = document.getElementById('docDetailBody');
        body.insertAdjacentHTML('beforeend', `<div class="alert alert-info mt-2 mb-0 text-xs"><strong>Toàn vẹn bằng chứng:</strong> ${esc(d.ev_code || 'EV')}${d.sha256 ? `<br/><span class="mono" style="word-break:break-all;">SHA-256: ${esc(d.sha256)}</span>` : ''}</div>`);
      }
    };

    /* ---- 4. AES-GCM-256 Encrypted Backup & 7-Day Reminder ---- */
    function bytesToBase64Chunked(arrLike) {
      const bytes = arrLike instanceof Uint8Array ? arrLike : new Uint8Array(arrLike);
      const CHUNK = 0x8000; // 32KB per chunk — tránh RangeError: Maximum call stack size exceeded
      let binary = '';
      for (let i = 0; i < bytes.length; i += CHUNK) {
        binary += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
      }
      return btoa(binary);
    }

    async function deriveAesKey(password, saltBytes, iterations = 600000) {
      const baseKey = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
      return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: saltBytes, iterations: Number(iterations) || 600000, hash: 'SHA-256' }, baseKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    }

    async function encryptBackupPayload(jsonStr, password) {
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const iterations = 600000;
      const key = await deriveAesKey(password, salt, iterations);
      const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(jsonStr));
      return { app: 'AuditPro', encrypted: true, alg: 'AES-GCM-256', iterations, salt: bytesToBase64Chunked(salt), iv: bytesToBase64Chunked(iv), data: bytesToBase64Chunked(cipher) };
    }

    async function decryptBackupPayload(encObj, password) {
      const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
      const iters = Number(encObj && encObj.iterations) || 100000; // Tương thích ngược backup cũ 100k vòng
      const key = await deriveAesKey(password, fromB64(encObj.salt), iters);
      const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(encObj.iv) }, key, fromB64(encObj.data));
      return new TextDecoder().decode(plain);
    }

    exportBackupJson = async function() {
      const payloadObj = {
        app: 'AuditPro', version: '3.0', schema_version: DATA_SCHEMA_VERSION,
        exported_at: new Date().toISOString(),
        prefs_safe: { provider: APP.prefs.provider, model: APP.prefs.model, ocrLang: APP.prefs.ocrLang, theme: APP.prefs.theme, maskSensitive: APP.prefs.maskSensitive, userRole: APP.prefs.userRole, splitThreshold: APP.prefs.splitThreshold },
        audits: APP.audits, findings: APP.findings, documents: APP.documents, logs: APP.logs,
        risk_universe: APP.risk_universe, annual_plan: APP.annual_plan, reviews: APP.reviews, samples: APP.samples, rcm: APP.rcm,
        procedures: APP.procedures || [], employees: APP.employees || [], cases: APP.cases || [], library: APP.library || []
      };
      const pass = (document.getElementById('backupEncPass') ? document.getElementById('backupEncPass').value : '').trim();
      let outStr = JSON.stringify(payloadObj, null, 2);
      let fileName = `AuditPro_Backup_v3_${todayISO()}.json`;
      if (pass && window.crypto && crypto.subtle) {
        try {
          const enc = await encryptBackupPayload(outStr, pass);
          outStr = JSON.stringify(enc, null, 2);
          fileName = `AuditPro_Backup_v3_${todayISO()}.enc.json`;
        } catch (err) {
          toast('Lỗi mã hóa sao lưu (file chưa được xuất): ' + (err && err.message ? err.message : String(err)), 'error');
          return;
        }
      }
      const blob = new Blob([outStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = fileName;
      document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
      try { localStorage.setItem(LS_LAST_BACKUP, new Date().toISOString()); } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-auditing-analytics-rcm]', e && e.message ? e.message : e); }
      if (document.getElementById('backupEncPass')) document.getElementById('backupEncPass').value = '';
      renderBackupReminder();
      addLog('Sao lưu JSON v3', pass ? 'Đã xuất bản sao lưu MÃ HÓA AES-256 (không gồm API key).' : 'Đã xuất bản sao lưu JSON v3 (không gồm API key).');
      toast(pass ? 'Đã xuất file sao lưu MÃ HÓA AES-256' : 'Đã xuất file sao lưu JSON v3', 'success');
    };

    function renderBackupReminder() {
      const el = document.getElementById('backupReminderBanner');
      if (!el) return;
      let last = '';
      try { last = localStorage.getItem(LS_LAST_BACKUP) || ''; } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-auditing-analytics-rcm]', e && e.message ? e.message : e); }
      const days = last ? Math.floor((Date.now() - new Date(last).getTime()) / 86400000) : 999;
      if (days >= 7) {
        el.className = 'alert alert-warn';
        el.innerHTML = `<strong>Nhắc sao lưu dữ liệu:</strong> ${last ? `Đã ${days} ngày bạn chưa xuất sao lưu.` : 'Bạn chưa từng xuất sao lưu.'} Dữ liệu lưu cục bộ trên máy — <a href="#" data-ap-prev="1" data-ap-act="switchTab" data-ap-a="settings" style="font-weight:700; color:inherit; text-decoration:underline;">Vào Cài đặt sao lưu ngay</a>.`;
      } else {
        el.className = 'hidden';
      }
    }

    /* ---- 5. Finding Remediation Field Integration ---- */
    const _v2OpenFn = openFindingModal;
    openFindingModal = function(id = null, presetAuditId = null) {
      _v2OpenFn(id, presetAuditId);
      const f = id ? APP.findings.find((x) => x.id === id) : null;
      const rem = document.getElementById('fnRemediation');
      if (rem) rem.value = (f && f.remediation_note) ? f.remediation_note : '';
    };
    // saveFinding() in core now enforces remediation_note and saves by exact item.id (no title lookup).

    /* ---- 6. Seed default RCM rows + Load v3 store on init ---- */
    async function seedRcmIfEmpty() {
      if (isSampleSeedSkipped()) return;
      if (APP.rcm.length === 0) {
        const defs = [
          { id: 'rcm_1', audit_id: 'aud_muahang', code: 'RCM-01', risk: 'Thanh toán trùng lặp hóa đơn nhà cung cấp', control: 'ERP kiểm tra trùng (MST + Số HĐ) & KTT phê duyệt lệnh chi', tod: 'Cần cải thiện', toe: 'Không hiệu quả', ref: 'WP-01, EV-001' },
          { id: 'rcm_2', audit_id: 'aud_muahang', code: 'RCM-02', risk: 'Chia nhỏ giao dịch để né hạn mức 20 triệu', control: 'Cảnh báo cộng dồn giao dịch cùng NCC trong 7 ngày', tod: 'Không đạt', toe: 'Không hiệu quả', ref: 'PC-2026-118/119' },
          { id: 'rcm_3', audit_id: 'aud_cntt', code: 'RCM-03', risk: 'Nhân sự nghỉ việc vẫn giữ quyền truy cập ERP', control: 'Rà soát quyền đặc quyền hàng quý giữa CNTT & HCNS', tod: 'Cần cải thiện', toe: 'Chưa đánh giá', ref: 'KT-2026-03' }
        ];
        for (const r of defs) await dbPut('rcm', r);
      }
    }

    const _v2InitExtra = () => {};
