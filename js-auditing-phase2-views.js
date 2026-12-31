

    /* ============================================================
     * AuditPro — GIAI ĐOẠN 2 MODULES (1 → 7)
     * Giữ nguyên dữ liệu GĐ1, nâng cấp schema v1 → v2 an toàn
     * ============================================================ */

    /* -------------------- Schema Migration v1 → v2 -------------------- */
    function migrateDataDefaults() {
      APP.audits.forEach((a) => {
        if (typeof a.budget_hours !== 'number' || a.budget_hours <= 0) a.budget_hours = null;
        if (typeof a.actual_hours !== 'number') a.actual_hours = 0;
        if (!a.review_status) a.review_status = 'Đang thực hiện'; // Đang thực hiện | Chờ soát xét | Trả lại | Đã duyệt
        if (!Array.isArray(a.review_history)) a.review_history = [];
        if (typeof a.locked !== 'boolean') a.locked = a.review_status === 'Đã duyệt';
        if (!a.report_exec_summary) a.report_exec_summary = '';
        if (!a.report_auditee_comment) a.report_auditee_comment = '';
        if (!a.report_conclusion) a.report_conclusion = '';
        if (!Array.isArray(a.checklist)) a.checklist = [];
        a.checklist.forEach((c, idx) => {
          if (!c.code) c.code = `TT-${String(idx + 1).padStart(2, '0')}`;
          if (!c.objective) c.objective = '';
          if (!c.assignee) c.assignee = a.team ? a.team.split(',')[0].trim() : '';
          if (!c.date) c.date = '';
          if (!Array.isArray(c.doc_refs)) c.doc_refs = [];
        });
      });
      if (!APP.prefs.userRole) APP.prefs.userRole = 'Người thực hiện';
      if (!Number(APP.prefs.splitThreshold)) APP.prefs.splitThreshold = 20000000;
    }

    async function seedPhase2IfEmpty() {
      if (isSampleSeedSkipped()) return;
      if (APP.risk_universe.length === 0) {
        const defaults = [
          { id: 'rk_1', name: 'Quy trình Mua hàng & Phải trả NCC', type: 'Quy trình', owner: 'Phòng Mua hàng', prob: 4, impact: 5, score: 20, notes: 'Giá trị giao dịch lớn, nguy cơ chia nhỏ né hạn mức và trùng hóa đơn.' },
          { id: 'rk_2', name: 'Kiểm soát Truy cập & An toàn CNTT', type: 'Hệ thống', owner: 'Phòng CNTT', prob: 4, impact: 4, score: 16, notes: 'Quyền đặc quyền ERP chưa rà soát định kỳ.' },
          { id: 'rk_3', name: 'Chi phí Hành chính & Tiếp khách', type: 'Quy trình', owner: 'Phòng HCNS', prob: 3, impact: 3, score: 9, notes: 'Tần suất phiếu chi mặt cao, dễ thiếu chữ ký.' },
          { id: 'rk_4', name: 'Quản lý Hàng tồn kho & Kho vận', type: 'Đơn vị', owner: 'Nhà máy Bình Dương', prob: 3, impact: 4, score: 12, notes: 'Chênh lệch kiểm kê bán niên cần theo dõi.' },
          { id: 'rk_5', name: 'Quy trình Tính lương & Thưởng', type: 'Quy trình', owner: 'Phòng Nhân sự', prob: 2, impact: 4, score: 8, notes: 'Dữ liệu nhạy cảm, kiểm soát phân quyền chặt.' },
          { id: 'rk_6', name: 'Quản lý Tài sản cố định', type: 'Đơn vị', owner: 'Phòng Kế toán', prob: 2, impact: 2, score: 4, notes: 'Biến động thấp trong năm.' }
        ];
        for (const r of defaults) await dbPut('risk_universe', r);
      }
      if (APP.annual_plan.length === 0) {
        const plans = [
          { id: 'pl_1', risk_id: 'rk_1', name: 'Quy trình Mua hàng & Phải trả NCC', score: 20, quarter: 'Q4', status: 'Đang chạy', audit_id: 'aud_muahang' },
          { id: 'pl_2', risk_id: 'rk_3', name: 'Chi phí Hành chính & Tiếp khách', score: 9, quarter: 'Q4', status: 'Đang chạy', audit_id: 'aud_chiphi' },
          { id: 'pl_3', risk_id: 'rk_2', name: 'Kiểm soát Truy cập & An toàn CNTT', score: 16, quarter: 'Q1', status: 'Đang chạy', audit_id: 'aud_cntt' },
          { id: 'pl_4', risk_id: 'rk_4', name: 'Quản lý Hàng tồn kho & Kho vận', score: 12, quarter: 'Q2', status: 'Dự kiến', audit_id: '' }
        ];
        for (const p of plans) await dbPut('annual_plan', p);
      }
    }

    function updateHeaderRolePill() {
      const el = document.getElementById('headerRolePill');
      if (el) el.textContent = APP.prefs.userRole === 'Người soát xét' ? 'Soát xét' : 'Thực hiện';
    }

    /* Override switchTab to support new Phase 2 views */
    const _origSwitchTab = switchTab;
    switchTab = function(tabName) {
      const target = document.getElementById('view-' + tabName);
      if (!target?.classList.contains('view')) return;
      if (tabName !== 'scan' && (APP.liveStream || document.querySelector('#btnLiveCam[aria-busy]'))) stopLiveCamera();
      document.querySelectorAll('.view.active').forEach(v => v.classList.remove('active'));
      target.classList.add('active');
      document.querySelectorAll('#auditTools[open],.ap-menu[open]').forEach(el => el.open = false);
      if (typeof closeHeaderUserMenuSafe === 'function') closeHeaderUserMenuSafe();

      const tabBarKey = ['riskplan','reviews','reports','settings','more','findings','programs','staff','cases','library','guide','rcm','intelligence'].includes(tabName) ? 'more' : tabName;
      const isAccMode = tabName === 'accounting';
      const _barAud = document.getElementById('bottomBarAudit');
      const _barAcc = document.getElementById('bottomBarAccounting');
      if (_barAud) _barAud.style.display = isAccMode ? 'none' : 'grid';
      if (_barAcc) _barAcc.style.display = isAccMode ? 'grid' : 'none';
      document.querySelectorAll('#bottomBarAudit .tab-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.tab === tabBarKey);
      });
      document.querySelectorAll('.hdr-mode-tab').forEach((b) => {
        const selected = (b.dataset.hdrMode === 'accounting') === isAccMode;
        b.classList.toggle('active', selected);
        b.setAttribute('aria-selected', String(selected));
      });
      const _hdrAccGuide = document.getElementById('hdrAccGuideBtn');
      if (_hdrAccGuide) {
        _hdrAccGuide.style.display = 'inline-flex';
        _hdrAccGuide.title = isAccMode ? 'Cách dùng Kế Toán' : 'Cách dùng Kiểm Toán';
      }

      window.scrollTo({ top: 0, behavior: 'instant' });
      if (tabName === 'dashboard') { refreshDashboard(); if (typeof renderSmartAlerts === 'function') renderSmartAlerts(); if (typeof renderSlaTracker === 'function') renderSlaTracker(); renderOverdueTrendChart(); }
      if (tabName === 'audits') renderAudits();
      if (tabName === 'scan') { populateAuditSelects(); renderDocs(); renderCrossCheckPicker(); }
      if (tabName === 'findings') renderFindings();
      if (tabName === 'settings') { renderSettings(); renderPhase2Settings(); }
      if (tabName === 'riskplan') { renderHeatmap(); renderRiskUniverse(); renderAnnualPlanBoard(); }
      if (tabName === 'reviews') renderReviewsView();
      if (tabName === 'reports') initReportsView();
      if (tabName === 'intelligence' && typeof renderIntelligenceHub === 'function') renderIntelligenceHub();
      if (tabName === 'accounting') {
        if (window.AccountingPro && typeof window.AccountingPro.render === 'function') {
          try {
            window.AccountingPro.render();
          } catch (accErr) {
            const apRoot = document.getElementById('accountingProRoot');
            if (apRoot) {
              apRoot.innerHTML = '<div style="padding:16px;border:1px solid #9fa8da;border-radius:12px;background:rgba(220,38,38,0.1);font-size:14px">'
                + '<strong>Lỗi hiển thị Accounting Pro:</strong> ' + esc(String(accErr && accErr.message || accErr)) + '</div>';
            }
          }
        } else {
          const apRoot = document.getElementById('accountingProRoot');
          if (apRoot) {
            apRoot.innerHTML = '<div style="padding:18px;border:1px solid #90b4d4;border-radius:12px;background:rgba(144,180,212,0.12);font-size:14px;line-height:1.5">'
              + '<strong>Chưa nạp được module Accounting Pro.</strong><br/>'
              + '<button type="button" data-ap-act="reload" style="margin-top:10px;padding:10px 14px;border-radius:10px;background:#0f766e;color:#fff;font-weight:700;border:none">Tải lại bản mới nhất</button>'
              + '</div>';
          }
        }
      }
    };

    /* Override refreshDashboard to also render Overdue Trend Chart */
    const _origRefreshDashboard = refreshDashboard;
    refreshDashboard = function() {
      _origRefreshDashboard();
      const totalPlan = APP.annual_plan.length || APP.audits.length || 1;
      const donePlan = APP.audits.filter((a) => a.status === 'Hoàn thành').length;
      const avgProgress = APP.audits.length
        ? Math.round(APP.audits.reduce((s, a) => s + (Number(a.progress) || 0), 0) / APP.audits.length)
        : 0;
      const desc = document.getElementById('annualProgressDesc');
      if (desc) {
        desc.textContent = `Tiến độ TB ${avgProgress}% • ${donePlan}/${totalPlan} mục kế hoạch năm đã hoàn thành.`;
      }
      renderOverdueTrendChart();
    };

    function renderOverdueTrendChart() {
      const ctx = document.getElementById('chartOverdueTrend');
      if (!ctx || typeof Chart === 'undefined') return;
      const isDark = document.documentElement.getAttribute('data-theme') === 'dark' ||
        (!document.documentElement.getAttribute('data-theme') && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
      const tickColor = isDark ? '#cbd5e1' : '#475569';
      const gridColor = isDark ? 'rgba(148,163,184,0.16)' : 'rgba(15,23,42,0.08)';

      const months = [];
      const counts = [];
      const now = new Date();
      for (let i = 5; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 28);
        const iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
        months.push(`T${d.getMonth() + 1}/${String(d.getFullYear()).slice(-2)}`);
        const cnt = AuditEvidence.current(APP.findings||[],APP.documents).filter((f) => f.status !== 'Đã đóng' && f.due_date && f.due_date <= iso).length;
        counts.push(cnt);
      }
      if (APP.charts.overdue) APP.charts.overdue.destroy();
      APP.charts.overdue = new Chart(ctx, {
        type: 'line',
        data: {
          labels: months,
          datasets: [{
            label: 'Kiến nghị quá hạn lũy kế',
            data: counts,
            borderColor: '#9fa8da',
            backgroundColor: 'rgba(220,38,38,0.14)',
            fill: true,
            tension: 0.3,
            pointRadius: 4
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { ticks: { color: tickColor }, grid: { display: false } },
            y: { beginAtZero: true, ticks: { stepSize: 1, color: tickColor }, grid: { color: gridColor } }
          }
        }
      });
    }

    /* -------------------- MODULE 1: HỒ SƠ LÀM VIỆC & CHỌN MẪU -------------------- */
    openAuditDetail = function(id) {
      migrateDataDefaults();
      const a = APP.audits.find((x) => x.id === id);
      if (!a) return;
      APP.activeTraceAuditId = id;
      const trCnt = (APP.procedures || []).filter((p) => p.audit_id === id).length;
      const trBadge = document.getElementById('adTraceCount');
      if (trBadge) trBadge.textContent = String(trCnt);
      if (typeof switchAuditDetailTab === 'function') switchAuditDetailTab('overview');
      document.getElementById('auditDetailTitle').textContent = `${a.code || ''} • ${a.name}`;
      const editBtn = document.getElementById('btnEditFromDetail');
      editBtn.disabled = !!a.locked;
      editBtn.textContent = a.locked ? 'Đã khóa' : 'Chỉnh sửa';
      editBtn.onclick = () => {
        if (a.locked) return toast('Hồ sơ đã duyệt và khóa. Mở lại ở mục Soát xét để sửa.', 'warn');
        closeModal('auditDetailModal');
        openAuditModal(id);
      };

      const relatedFindings = APP.findings.filter((f) => f.audit_id === id);
      const relatedDocs = APP.documents.filter((d) => d.audit_id === id);
      const auditSamples = APP.samples.filter((s) => s.audit_id === id);
      const revHistory = a.review_history || [];
      const hourPct = a.budget_hours > 0 ? Math.min(100, Math.round(((a.actual_hours || 0) / a.budget_hours) * 100)) : 0;

      const lockBanner = a.locked ? `
        <div class="locked-banner">
          <span>🔒 Hồ sơ đã được DUYỆT và khóa chỉnh sửa.</span>
          <button class="btn-secondary btn-sm" data-ap-act="openReviewAction" data-ap-a1="${escJs(a.id)}" data-ap-a2="reopen">Mở lại hồ sơ</button>
        </div>` : '';

      const chkHtml = (a.checklist || []).map((c) => {
        const docTags = (c.doc_refs || []).map((did) => {
          const d = APP.documents.find((x) => x.id === did);
          return d ? `<span class="badge badge-info">📎 ${esc(d.doc_number)}</span>` : '';
        }).join(' ');
        return `
          <div class="chk-row" style="flex-direction:column; gap:6px;">
            <div style="display:flex; width:100%; justify-content:space-between; gap:8px; align-items:flex-start;">
              <div style="flex:1;">
                <div class="text-sm"><strong class="mono">${esc(c.code || '')}</strong> ${esc(c.text)}</div>
                ${c.objective ? `<div class="text-xs text-muted">Mục tiêu: ${esc(c.objective)}</div>` : ''}
                <div class="text-xs text-muted">${esc(c.assignee || 'Chưa phân công')}${c.date ? ' • ' + fmtDate(c.date) : ''}</div>
                ${c.note ? `<div class="text-xs" style="color:var(--text-muted); margin-top:2px;">Ghi chú: ${esc(c.note)}</div>` : ''}
                <div class="flex-gap mt-2">${docTags}</div>
              </div>
              <div style="display:flex; flex-direction:column; gap:4px; align-items:flex-end;">
                <span class="badge ${c.result === 'Đạt' ? 'badge-thap' : c.result === 'Không đạt' ? 'badge-cao' : 'badge-muted'}">${esc(c.result)}</span>
                ${!a.locked ? `<button class="btn-ghost btn-sm" data-ap-act="openProcModal" data-ap-a1="${escJs(a.id)}" data-ap-a2="${escJs(c.id)}">Sửa</button>` : ''}
                ${c.result === 'Không đạt' ? `<button class="btn-danger-soft btn-sm" data-ap-act="createFindingFromProc" data-ap-a1="${escJs(a.id)}" data-ap-a2="${escJs(c.id)}">+ Phát hiện</button>` : ''}
              </div>
            </div>
          </div>`;
      }).join('');

      document.getElementById('auditDetailBody').innerHTML = `
        ${lockBanner}
        <div class="flex-gap" style="margin-bottom:10px;">
          <span class="badge ${statusBadgeClass(a.status)}">${esc(a.status)}</span>
          <span class="badge ${a.review_status === 'Đã duyệt' ? 'badge-thap' : a.review_status === 'Trả lại' ? 'badge-cao' : 'badge-info'}">Soát xét: ${esc(a.review_status)}</span>
          <span class="badge badge-muted">Tiến độ ${Number(a.progress) || 0}%</span>
        </div>
        <p class="text-sm"><strong>Nhóm:</strong> ${esc(a.team || '—')} • <strong>Thời gian:</strong> ${fmtDate(a.start_date)} → ${fmtDate(a.end_date)}</p>
        <p class="text-sm"><strong>Phạm vi:</strong> ${esc(a.scope || '—')}</p>
        <p class="text-sm"><strong>Mục tiêu:</strong> ${esc(a.objective || '—')}</p>

        <div class="card mt-2" style="background:var(--surface-2);">
          <div class="card-title">
            <span>Điểm mù truy vết (4 mắt xích)</span>
            ${(() => { const b = computeTraceabilityBlindSpots(a.id); return `<span class="badge ${b.total_blind_spots > 0 ? 'badge-tb' : 'badge-navy'}">${b.total_blind_spots} điểm mù</span>`; })()}
          </div>
          ${(() => { const b = computeTraceabilityBlindSpots(a.id); return `<div class="text-xs text-muted">RCM chưa gắn thủ tục: <strong>${b.controls_without_proc}</strong> • Thủ tục đã test thiếu bằng chứng: <strong>${b.procs_without_evidence}</strong> • Phát hiện Cao chưa có khắc phục: <strong>${b.open_high_no_rem}</strong></div>`; })()}
        </div>

        <div class="card mt-2" style="background:var(--surface-2);">
          <div class="card-title">
            <span>Mức trọng yếu (OM / PM / CTT)</span>
            ${(() => { const m = getAuditMateriality(a.id); return m ? `<span class="badge badge-navy">OM ${fmtMoney(m.om)}</span>` : `<span class="badge badge-thap">Chưa đặt</span>`; })()}
          </div>
          ${(() => { const m = getAuditMateriality(a.id); return m ? `<div class="text-xs text-muted">PM (${Math.round((m.pmPct || 0.75) * 100)}% OM): <strong>${fmtMoney(m.pm)}</strong> • CTT (${Math.round((m.cttPct || 0.05) * 100)}% ${m.basis}): <strong>${fmtMoney(m.ctt)}</strong></div>` : `<div class="text-xs text-muted">Chưa đặt OM → app tạm dùng ngưỡng mặc định 1.000đ / 10.000đ / 0,5%.</div>`; })()}
          ${!a.locked ? `
          <div class="flex-gap mt-2">
            <input type="number" id="detMatOm" inputmode="numeric" value="${Number(a.materiality_om) > 0 ? a.materiality_om : ''}" placeholder="Nhập OM (VNĐ)" style="flex:1; min-height:38px;" />
            <button class="btn-secondary btn-sm" data-ap-act="saveAuditMateriality" data-ap-a1="${escJs(a.id)}">Lưu trọng yếu</button>
          </div>` : ''}
        </div>

        <div class="card mt-2" style="background:var(--surface-2);">
          <div class="card-title">
            <span>Giờ công thực tế / Ngân sách</span>
            <span class="badge ${hourPct >= 100 ? 'badge-cao' : 'badge-navy'}">${a.actual_hours || 0}h / ${Number(a.budget_hours) > 0 ? a.budget_hours + 'h' : 'Chưa đặt'}</span>
          </div>
          <div class="progress-wrap"><div class="progress-bar" style="width:${hourPct}%; ${hourPct>=100?'background:var(--danger);':''}"></div></div>
          ${!a.locked ? `
          <div class="flex-gap mt-2">
            <input type="number" id="detActualHrs" inputmode="numeric" value="${a.actual_hours || 0}" style="width:96px; min-height:38px;" />
            <span class="text-xs text-muted">/ ngân sách</span>
            <input type="number" id="detBudgetHrs" inputmode="numeric" value="${Number(a.budget_hours) > 0 ? a.budget_hours : ''}" placeholder="Chưa đặt" style="width:96px; min-height:38px;" />
            <button class="btn-secondary btn-sm" data-ap-act="saveAuditHours" data-ap-a1="${escJs(a.id)}">Lưu giờ</button>
          </div>` : ''}
        </div>

        <div class="card mt-2" style="background:var(--surface-2);">
          <div class="card-title">
            <span>Chương trình kiểm toán (${(a.checklist || []).length} thủ tục)</span>
            ${!a.locked ? `
            <div class="flex-gap">
              <button class="btn-accent btn-sm" data-ap-act="suggestProceduresAI" data-ap-a1="${escJs(a.id)}">✨ AI gợi ý</button>
              <button class="btn-primary btn-sm" data-ap-act="openProcModal" data-ap-a1="${escJs(a.id)}">+ Thủ tục</button>
            </div>` : ''}
          </div>
          ${chkHtml || '<div class="text-sm text-muted">Chưa có thủ tục nào.</div>'}
        </div>

        <div class="flex-gap mt-2">
          <button class="btn-secondary btn-sm" data-ap-act="openSamplingModal" data-ap-a1="${escJs(a.id)}">🎲 Chọn mẫu (${auditSamples.length})</button>
          <button class="btn-secondary btn-sm" data-ap-act="openReportsForAudit" data-ap-a1="${escJs(a.id)}">📄 Xem báo cáo</button>
          <button class="btn-primary btn-sm" data-ap-act="openAssistantForAudit" data-ap-a1="${escJs(a.id)}">💬 Hỏi đáp AI</button>
        </div>

        <div class="mt-3">
          <div class="flex-gap" style="justify-content:space-between; margin-bottom:6px;">
            <strong style="font-size:14px;">Soát xét & Lịch sử nhận xét (${revHistory.length})</strong>
            <div class="flex-gap">
              ${!a.locked && APP.prefs.userRole === 'Người soát xét' ? `
                <button class="btn-primary btn-sm" data-ap-act="openReviewAction" data-ap-a1="${escJs(a.id)}" data-ap-a2="approve">Duyệt</button>
                <button class="btn-danger-soft btn-sm" data-ap-act="openReviewAction" data-ap-a1="${escJs(a.id)}" data-ap-a2="return">Trả lại</button>
              ` : ''}
              ${!a.locked && APP.prefs.userRole !== 'Người soát xét' ? `
                <button class="btn-secondary btn-sm" data-ap-act="submitForReview" data-ap-a1="${escJs(a.id)}">Gửi soát xét</button>
              ` : ''}
            </div>
          </div>
          ${revHistory.slice().reverse().map((h) => `
            <div class="log-item">
              <div style="display:flex; justify-content:space-between;"><strong>${esc(h.action)} (${esc(h.role)})</strong><span class="text-xs text-muted">${new Date(h.time).toLocaleString('vi-VN')}</span></div>
              <div class="text-muted">${esc(h.comment)}</div>
            </div>`).join('') || '<div class="text-xs text-muted">Chưa có nhận xét soát xét nào.</div>'}
        </div>

        <div class="mt-3">
          <strong style="font-size:14px;">Phát hiện (${relatedFindings.length}) • Chứng từ (${relatedDocs.length})</strong>
          <div class="mt-2">${relatedFindings.map((f) => `<div class="text-sm" style="padding:4px 0;"><span class="badge ${f.risk==='Cao'?'badge-cao':f.risk==='Trung bình'?'badge-tb':'badge-thap'}">${esc(f.risk)}</span> ${esc(f.title)}</div>`).join('') || '<div class="text-xs text-muted">Chưa có phát hiện.</div>'}</div>
        </div>
      `;
      document.getElementById('auditDetailModal').classList.add('open');
    };
