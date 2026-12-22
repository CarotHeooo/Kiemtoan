/* AuditPro v9.59 — Module 07/20: audit-07-workpapers-sampling.js
 * Nâng cấp schema, hồ sơ làm việc, chọn mẫu kiểm toán.
 * Thứ tự nạp cố định trong index.html; không đổi thứ tự nếu chưa kiểm thử hồi quy.
 */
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
      document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
      const target = document.getElementById('view-' + tabName);
      if (target) target.classList.add('active');

      const tabBarKey = ['riskplan', 'reviews', 'reports', 'settings', 'more'].includes(tabName) ? 'more' : tabName;
      const isAccMode = tabName === 'accounting';
      const _barAud = document.getElementById('bottomBarAudit');
      const _barAcc = document.getElementById('bottomBarAccounting');
      if (_barAud) _barAud.style.display = isAccMode ? 'none' : 'grid';
      if (_barAcc) _barAcc.style.display = isAccMode ? 'grid' : 'none';
      document.querySelectorAll('#bottomBarAudit .tab-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.tab === tabBarKey);
      });
      document.querySelectorAll('.hdr-mode-tab').forEach((b) => {
        b.classList.toggle('active', (b.dataset.hdrMode === 'accounting') === isAccMode);
      });

      window.scrollTo({ top: 0, behavior: 'instant' });
      if (tabName === 'dashboard') { refreshDashboard(); renderOverdueTrendChart(); }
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
              apRoot.innerHTML = '<div style="padding:16px;border:1px solid #dc2626;border-radius:12px;background:rgba(220,38,38,0.1);font-size:14px">'
                + '<strong>Lỗi hiển thị Accounting Pro:</strong> ' + esc(String(accErr && accErr.message || accErr)) + '</div>';
            }
          }
        } else {
          const apRoot = document.getElementById('accountingProRoot');
          if (apRoot) {
            apRoot.innerHTML = '<div style="padding:18px;border:1px solid #d97706;border-radius:12px;background:rgba(217,119,6,0.1);font-size:14px;line-height:1.5">'
              + '<strong>Chưa nạp được module Accounting Pro.</strong><br/>'
              + '<button type="button" onclick="location.reload()" style="margin-top:10px;padding:10px 14px;border-radius:10px;background:#0f766e;color:#fff;font-weight:700;border:none">Tải lại bản mới nhất</button>'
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
        const cnt = APP.findings.filter((f) => f.status !== 'Đã đóng' && f.due_date && f.due_date <= iso).length;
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
            borderColor: '#dc2626',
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
          <button class="btn-secondary btn-sm" onclick="openReviewAction('${escJs(a.id)}','reopen')">Mở lại hồ sơ</button>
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
                ${!a.locked ? `<button class="btn-ghost btn-sm" onclick="openProcModal('${escJs(a.id)}','${escJs(c.id)}')">Sửa</button>` : ''}
                ${c.result === 'Không đạt' ? `<button class="btn-danger-soft btn-sm" onclick="createFindingFromProc('${escJs(a.id)}','${escJs(c.id)}')">+ Phát hiện</button>` : ''}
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
          ${(() => { const m = getAuditMateriality(a.id); return m ? `<div class="text-xs text-muted">PM (${Math.round((m.pmPct || 0.75) * 100)}% OM): <strong>${fmtMoney(m.pm)}</strong> • CTT (${Math.round((m.cttPct || 0.05) * 100)}% PM): <strong>${fmtMoney(m.ctt)}</strong></div>` : `<div class="text-xs text-muted">Chưa đặt OM → app tạm dùng ngưỡng mặc định 1.000đ / 10.000đ / 0,5%.</div>`; })()}
          ${!a.locked ? `
          <div class="flex-gap mt-2">
            <input type="number" id="detMatOm" inputmode="numeric" value="${Number(a.materiality_om) > 0 ? a.materiality_om : ''}" placeholder="Nhập OM (VNĐ)" style="flex:1; min-height:38px;" />
            <button class="btn-secondary btn-sm" onclick="saveAuditMateriality('${escJs(a.id)}')">Lưu trọng yếu</button>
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
            <button class="btn-secondary btn-sm" onclick="saveAuditHours('${escJs(a.id)}')">Lưu giờ</button>
          </div>` : ''}
        </div>

        <div class="card mt-2" style="background:var(--surface-2);">
          <div class="card-title">
            <span>Chương trình kiểm toán (${(a.checklist || []).length} thủ tục)</span>
            ${!a.locked ? `
            <div class="flex-gap">
              <button class="btn-accent btn-sm" onclick="suggestProceduresAI('${escJs(a.id)}')">✨ AI gợi ý</button>
              <button class="btn-primary btn-sm" onclick="openProcModal('${escJs(a.id)}')">+ Thủ tục</button>
            </div>` : ''}
          </div>
          ${chkHtml || '<div class="text-sm text-muted">Chưa có thủ tục nào.</div>'}
        </div>

        <div class="flex-gap mt-2">
          <button class="btn-secondary btn-sm" onclick="openSamplingModal('${escJs(a.id)}')">🎲 Chọn mẫu (${auditSamples.length})</button>
          <button class="btn-secondary btn-sm" onclick="closeModal('auditDetailModal'); switchTab('reports'); document.getElementById('reportAuditSelect').value='${escJs(a.id)}'; renderReportPreview();">📄 Xem báo cáo</button>
          <button class="btn-primary btn-sm" onclick="closeModal('auditDetailModal'); switchTab('scan'); switchScanTab('assistant'); document.getElementById('assistantAuditSelect').value='${escJs(a.id)}'; renderAssistantChat();">💬 Hỏi đáp AI</button>
        </div>

        <div class="mt-3">
          <div class="flex-gap" style="justify-content:space-between; margin-bottom:6px;">
            <strong style="font-size:14px;">Soát xét & Lịch sử nhận xét (${revHistory.length})</strong>
            <div class="flex-gap">
              ${!a.locked && APP.prefs.userRole === 'Người soát xét' ? `
                <button class="btn-primary btn-sm" onclick="openReviewAction('${escJs(a.id)}','approve')">Duyệt</button>
                <button class="btn-danger-soft btn-sm" onclick="openReviewAction('${escJs(a.id)}','return')">Trả lại</button>
              ` : ''}
              ${!a.locked && APP.prefs.userRole !== 'Người soát xét' ? `
                <button class="btn-secondary btn-sm" onclick="submitForReview('${escJs(a.id)}')">Gửi soát xét</button>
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

    async function saveAuditMateriality(auditId) {
      const a = APP.audits.find((x) => x.id === auditId);
      if (!a || a.locked) return toast('Hồ sơ đã khóa, không thể sửa mức trọng yếu.', 'error');
      const raw = String(document.getElementById('detMatOm').value || '').trim();
      const om = raw !== '' && Number(raw) > 0 ? Math.round(Number(raw)) : null;
      a.materiality_om = om;
      a.materiality_pm_pct = 0.75;
      a.materiality_ctt_pct = 0.05;
      const m = om ? calcMaterialityLevels(om, 0.75, 0.05) : null;
      a.materiality_pm = m ? m.pm : null;
      a.materiality_ctt = m ? m.ctt : null;
      await dbPut('audits', a);
      await addLog('Cập nhật trọng yếu', m ? `${a.code}: OM ${fmtMoney(m.om)}, PM ${fmtMoney(m.pm)}, CTT ${fmtMoney(m.ctt)}` : `${a.code}: Chưa đặt`);
      openAuditDetail(auditId);
      toast('Đã cập nhật mức trọng yếu', 'success');
    }

    async function saveAuditHours(auditId) {
      const a = APP.audits.find((x) => x.id === auditId);
      if (!a || a.locked) return;
      a.actual_hours = Math.max(0, Number(document.getElementById('detActualHrs').value) || 0);
      const rawBudget = String(document.getElementById('detBudgetHrs').value || '').trim();
      a.budget_hours = rawBudget !== '' && Number(rawBudget) > 0 ? Number(rawBudget) : null;
      await dbPut('audits', a);
      await addLog('Cập nhật giờ công', `${a.code}: ${a.actual_hours}h / ${a.budget_hours ? a.budget_hours + 'h' : 'Chưa đặt'}`);
      openAuditDetail(auditId);
      toast('Đã cập nhật giờ công', 'success');
    }

    function openProcModal(auditId, procId = null) {
      const a = APP.audits.find((x) => x.id === auditId);
      if (!a) return;
      if (a.locked) return toast('Hồ sơ đã khóa, không thể sửa thủ tục.', 'warn');
      const p = procId ? (a.checklist || []).find((x) => x.id === procId) : null;
      document.getElementById('prAuditId').value = auditId;
      document.getElementById('prId').value = p ? p.id : '';
      document.getElementById('prCode').value = p ? (p.code || '') : `TT-${String((a.checklist || []).length + 1).padStart(2, '0')}`;
      document.getElementById('prResult').value = p ? p.result : 'Chưa test';
      document.getElementById('prText').value = p ? p.text : '';
      document.getElementById('prObjective').value = p ? (p.objective || '') : '';
      document.getElementById('prAssignee').value = p ? (p.assignee || '') : '';
      document.getElementById('prDate').value = p ? (p.date || todayISO()) : todayISO();
      document.getElementById('prNote').value = p ? (p.note || '') : '';
      document.getElementById('btnDelProc').classList.toggle('hidden', !p);

      const sel = document.getElementById('prDocRefs');
      const docs = APP.documents.filter((d) => d.audit_id === auditId || !d.audit_id);
      sel.innerHTML = docs.map((d) => `<option value="${esc(d.id)}" ${(p && (p.doc_refs || []).includes(d.id)) ? 'selected' : ''}>${esc(d.doc_type)} ${esc(d.doc_number)} — ${fmtMoney(d.total)}</option>`).join('');
      document.getElementById('procModal').classList.add('open');
    }

    async function saveProcedure() {
      const auditId = document.getElementById('prAuditId').value;
      const a = APP.audits.find((x) => x.id === auditId);
      if (!a) return;
      if (a.locked === true) return toast('Hồ sơ đã DUYỆT & KHÓA. Không thể sửa thủ tục.', 'error');
      const text = document.getElementById('prText').value.trim();
      if (!text) return toast('Vui lòng nhập mô tả thủ tục', 'warn');
      const pid = document.getElementById('prId').value;
      const refs = Array.from(document.getElementById('prDocRefs').selectedOptions).map((o) => o.value);
      const item = {
        id: pid || uid('chk'),
        code: document.getElementById('prCode').value.trim() || 'TT',
        text,
        objective: document.getElementById('prObjective').value.trim(),
        assignee: document.getElementById('prAssignee').value.trim(),
        date: document.getElementById('prDate').value,
        result: document.getElementById('prResult').value,
        note: document.getElementById('prNote').value.trim(),
        doc_refs: refs
      };
      a.checklist = a.checklist || [];
      const idx = a.checklist.findIndex((c) => c.id === item.id);
      if (idx >= 0) a.checklist[idx] = item; else a.checklist.push(item);
      await dbPut('audits', a);
      await addLog('Cập nhật thủ tục', `${a.code} • ${item.code} (${item.result}): ${item.text.slice(0, 80)}`);
      closeModal('procModal');
      openAuditDetail(auditId);
      toast('Đã lưu thủ tục kiểm toán', 'success');
    }

    async function deleteCurrentProc() {
      const auditId = document.getElementById('prAuditId').value;
      const pid = document.getElementById('prId').value;
      const a = APP.audits.find((x) => x.id === auditId);
      if (!a || !pid) return;
      if (a.locked === true) return toast('Hồ sơ đã DUYỆT & KHÓA. Không thể xóa thủ tục.', 'error');
      a.checklist = (a.checklist || []).filter((c) => c.id !== pid);
      await dbPut('audits', a);
      closeModal('procModal');
      openAuditDetail(auditId);
      toast('Đã xóa thủ tục', 'success');
    }

    function createFindingFromProc(auditId, procId) {
      const a = APP.audits.find((x) => x.id === auditId);
      const p = a && (a.checklist || []).find((c) => c.id === procId);
      if (!p) return;
      closeModal('auditDetailModal');
      openFindingModal(null, auditId);
      document.getElementById('fnTitle').value = `Ngoại lệ tại ${p.code}: ${p.text.slice(0, 70)}`;
      document.getElementById('fnCondition').value = `Thủ tục ${p.code} (${p.text}) có kết quả KHÔNG ĐẠT. Ghi chú: ${p.note || 'Cần bổ sung chi tiết mẫu.'}`;
      document.getElementById('fnCriteria').value = p.objective || 'Quy chế nội bộ và chuẩn mực IIA.';
      document.getElementById('fnRisk').value = 'Cao';
    }

    async function suggestProceduresAI(auditId) {
      const a = APP.audits.find((x) => x.id === auditId);
      if (!a) return;
      toast('Đang nhờ AI gợi ý thủ tục...', 'info');
      try {
        const raw = await callAI({
          system: `Bạn là Kiểm toán viên nội bộ cao cấp theo chuẩn IIA. Hãy gợi ý 5 thủ tục kiểm toán cụ thể bằng tiếng Việt.
CHỈ trả về JSON đúng schema:
{"procedures":[{"code":"TT-AI-1","text":"","objective":""}]}`,
          userText: maskSensitiveText(`Cuộc kiểm toán: ${a.name}\nPhạm vi: ${a.scope}\nMục tiêu: ${a.objective}`)
        });
        const parsed = parseAIJson(unmaskSensitiveText(raw));
        APP.pendingAiProcedures = { auditId, items: parsed.procedures || [] };
        const box = document.getElementById('aiProcList');
        box.innerHTML = APP.pendingAiProcedures.items.map((it, i) => `
          <label style="display:flex; gap:10px; padding:10px; border:1px solid var(--border); border-radius:10px; cursor:pointer;">
            <input type="checkbox" class="ai-proc-chk" value="${i}" checked style="width:22px; height:22px; min-height:22px;" />
            <div>
              <strong class="text-sm">${esc(it.code || 'TT-' + (i+1))}: ${esc(it.text)}</strong>
              <div class="text-xs text-muted">Mục tiêu: ${esc(it.objective || '—')}</div>
            </div>
          </label>`).join('') || '<div class="empty">AI không trả về thủ tục nào.</div>';
        document.getElementById('aiProcModal').classList.add('open');
      } catch (err) {
        toast('Lỗi AI: ' + err.message, 'error');
      }
    }

    async function confirmAddAiProcedures() {
      const pack = APP.pendingAiProcedures;
      if (!pack || !pack.auditId) return;
      const a = APP.audits.find((x) => x.id === pack.auditId);
      if (!a) return;
      const idxs = Array.from(document.querySelectorAll('.ai-proc-chk:checked')).map((c) => Number(c.value));
      if (!idxs.length) return toast('Chưa chọn thủ tục nào', 'warn');
      a.checklist = a.checklist || [];
      const chosen = [];
      idxs.forEach((i) => {
        const it = pack.items[i];
        if (!it) return;
        const code = `TT-${String(a.checklist.length + 1).padStart(2, '0')}`;
        a.checklist.push({
          id: uid('chk'), code, text: it.text, objective: it.objective || '',
          assignee: '', date: todayISO(), result: 'Chưa test', note: '', doc_refs: []
        });
        chosen.push(code);
      });
      await dbPut('audits', a);
      await addLog('Xác nhận thủ tục AI', `${a.code}: chọn ${chosen.length}/${pack.items.length} thủ tục`, JSON.stringify(pack.items.map((x) => x.text)), `Đã chọn: ${chosen.join(', ')}`);
      closeModal('aiProcModal');
      openAuditDetail(pack.auditId);
      toast(`Đã thêm ${chosen.length} thủ tục vào hồ sơ`, 'success');
    }

    /* ---- Sampling (Reproducible Seeded PRNG Mulberry32) ---- */
    function mulberry32(seed) {
      let a = Number(seed) >>> 0;
      return function() {
        a |= 0; a = a + 0x6D2B79F5 | 0;
        let t = Math.imul(a ^ a >>> 15, 1 | a);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
      };
    }

    function openSamplingModal(auditId) {
      document.getElementById('smpAuditId').value = auditId;
      const prev = APP.samples.filter((s) => s.audit_id === auditId).slice(-1)[0];
      if (prev) {
        document.getElementById('smpPopCount').value = prev.pop_count || '';
        document.getElementById('smpPopValue').value = prev.pop_value || '';
      const _mat = (typeof getAuditMateriality === 'function') ? getAuditMateriality(auditId) : null;
      if (document.getElementById('projPmInput')) document.getElementById('projPmInput').value = (_mat && _mat.pm) ? _mat.pm : '';
      if (typeof renderProjectionUI === 'function') renderProjectionUI();
        document.getElementById('smpMethod').value = prev.method || 'random';
        document.getElementById('smpSize').value = prev.sample_size || 5;
        document.getElementById('smpSeed').value = prev.seed || 202612;
      }
      document.getElementById('smpResultBox').innerHTML = prev
        ? `<div class="alert alert-info">Mẫu đã lưu gần nhất (${esc(prev.method)}, seed=${esc(prev.seed)}): ${prev.items.map((i) => esc(i.code)).join(', ')}</div>`
        : '';
      document.getElementById('samplingModal').classList.add('open');
    }

    function loadDocsIntoSampling() {
      const aid = document.getElementById('smpAuditId').value;
      const docs = APP.documents.filter((d) => d.audit_id === aid);
      const list = docs.length ? docs : APP.documents;
      document.getElementById('smpPopCount').value = list.length;
      document.getElementById('smpPopValue').value = list.reduce((s, d) => s + (Number(d.total) || 0), 0);
      document.getElementById('smpItemsText').value = list.map((d) => `${d.doc_number} | ${d.vendor} | ${d.total || 0}`).join('\n');
      toast(`Đã nạp ${list.length} chứng từ làm tổng thể`, 'info');
    }

    function runSamplingCalculation() {
      const rawLines = document.getElementById('smpItemsText').value.split('\n').map((l) => l.trim()).filter(Boolean);
      const items = rawLines.map((line, i) => {
        const p = line.split('|').map((x) => x.trim());
        let vt = String(p[2] || '0').trim().replace(/\s+/g, '');
        let vneg = false;
        if (/^\(.*\)$/.test(vt)) { vneg = true; vt = vt.slice(1, -1); }
        if (vt.startsWith('-')) { vneg = true; vt = vt.slice(1); }
        if (vt.includes(',')) vt = vt.replace(/\./g, '').replace(',', '.');
        else if ((vt.match(/\./g) || []).length > 1 || /^\d{1,3}(\.\d{3})+$/.test(vt)) vt = vt.replace(/\./g, '');
        const vnum = Number(vt.replace(/[^\d.]/g, '')) || 0;
        return { code: p[0] || `M-${i+1}`, desc: p[1] || '', value: vneg ? -vnum : vnum };
      });
      if (!items.length) return toast('Nhập danh sách tổng thể (hoặc bấm Nạp từ chứng từ)', 'warn');
      const method = document.getElementById('smpMethod').value;
      const size = Math.min(items.length, Math.max(1, Number(document.getElementById('smpSize').value) || 1));
      const seed = Number(document.getElementById('smpSeed').value) || 1;
      let picked = [];

      if (method === 'top_value') {
        picked = [...items].sort((a, b) => b.value - a.value).slice(0, size);
      } else if (method === 'systematic') {
        const step = items.length / size;
        const rng = mulberry32(seed);
        const start = rng() * step;
        const used = new Set();
        for (let i = 0; i < size; i++) {
          let idx = Math.min(items.length - 1, Math.floor(start + i * step));
          while (used.has(idx) && used.size < items.length) {
            idx = (idx + 1) % items.length;
          }
          if (!used.has(idx)) { used.add(idx); picked.push(items[idx]); }
        }
      } else {
        const rng = mulberry32(seed);
        const pool = [...items];
        while (picked.length < size && pool.length) {
          const idx = Math.floor(rng() * pool.length);
          picked.push(pool.splice(idx, 1)[0]);
        }
      }

      const actualPopCount = items.length;
      const actualPopValue = items.reduce((s, x) => s + x.value, 0);
      const selectionKind = method === 'top_value' ? 'key_items' : 'representative';
      const pickedVal = picked.reduce((s, x) => s + x.value, 0);
      const covPct = actualPopValue > 0 ? ((pickedVal / actualPopValue) * 100).toFixed(1) : '0.0';
      APP.lastSamplingResult = {
        method, selection_kind: selectionKind, seed, sample_size: picked.length,
        pop_count: actualPopCount,
        pop_value: actualPopValue,
        sample_value: pickedVal,
        coverage_pct: Number(covPct),
        items: picked
      };
      const kindLabel = selectionKind === 'key_items'
        ? 'Phần tử then chốt (KHÔNG ngoại suy sai sót)'
        : 'Mẫu đại diện (có thể ngoại suy sai sót ra tổng thể)';
      document.getElementById('smpResultBox').innerHTML = `
        <div class="alert alert-success">
          <strong>Đã chọn ${picked.length}/${actualPopCount} mục</strong> (${esc(method)}, seed=${seed}) • Bao phủ: <strong>${covPct}%</strong> giá trị • ${esc(kindLabel)}<br/>
          Tổng giá trị mẫu: <strong>${fmtMoney(pickedVal)}</strong> / ${fmtMoney(actualPopValue)}
          <ul style="margin:6px 0 0; padding-left:18px;">${picked.map((x) => `<li><strong>${esc(x.code)}</strong> — ${esc(x.desc)} (${fmtMoney(x.value)})</li>`).join('')}</ul>
        </div>`;
    }

    async function saveSamplingToAudit() {
      if (!APP.lastSamplingResult) return toast('Hãy bấm Thực hiện chọn mẫu trước', 'warn');
      const aid = document.getElementById('smpAuditId').value;
      if (isAuditLocked(aid)) {
        return toast('Hồ sơ kiểm toán cha đang DUYỆT & KHÓA. Không thể lưu mẫu mới.', 'error');
      }
      const rec = { id: uid('smp'), audit_id: aid, created_at: new Date().toISOString(), ...APP.lastSamplingResult };
      await dbPut('samples', rec);
      await addLog('Lưu chọn mẫu', `Phương pháp: ${rec.method}, seed=${rec.seed}, cỡ mẫu=${rec.sample_size}`);
      closeModal('samplingModal');
      openAuditDetail(aid);
      toast('Đã lưu kết quả chọn mẫu (có seed tái lập)', 'success');
    }

