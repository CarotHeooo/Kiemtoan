/* AuditPro v9.59 — Module 02/20: audit-02-navigation-dashboard-audits-findings.js
 * Điều hướng, dashboard, cuộc kiểm toán, phát hiện.
 * Thứ tự nạp cố định trong index.html; không đổi thứ tự nếu chưa kiểm thử hồi quy.
 */
    /* -------------------- Navigation -------------------- */
    const AUDITPRO_HOMEPAGE = 'https://carotheooo.github.io/Kiemtoan/';
    function goHome(e) {
      if (e && e.preventDefault) e.preventDefault();
      if (APP.liveStream && typeof stopLiveCamera === 'function') stopLiveCamera();
      switchTab('dashboard');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function switchTab(tabName) {
      document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
      const target = document.getElementById('view-' + tabName);
      if (target) target.classList.add('active');

      document.querySelectorAll('.tab-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.tab === tabName);
      });

      window.scrollTo({ top: 0, behavior: 'instant' });
      if (tabName === 'dashboard') { refreshDashboard(); if (typeof renderSmartAlerts === 'function') renderSmartAlerts(); }
      if (tabName === 'audits') renderAudits();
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
              + 'Nguyên nhân thường gặp: (1) chưa tải đủ file <code>accounting-pro.js</code> / <code>smart-scan-accounting.js</code> lên GitHub, hoặc (2) trình duyệt còn giữ cache cũ.<br/>'
              + '<button type="button" onclick="location.reload()" style="margin-top:10px;padding:10px 14px;border-radius:10px;background:#0f766e;color:#fff;font-weight:700;border:none">Tải lại bản mới nhất</button>'
              + '</div>';
          }
        }
      }
      if (tabName === 'scan') {
        populateAuditSelects();
        renderDocs();
        renderCrossCheckPicker();
      }
      if (tabName === 'findings') renderFindings();
      if (tabName === 'settings') renderSettings();
      if (tabName === 'intelligence') renderIntelligenceHub();
    }

    function switchScanTab(sub) {
      document.querySelectorAll('[data-scantab]').forEach((b) => {
        b.classList.toggle('active', b.dataset.scantab === sub);
      });
      ['capture', 'docs', 'crosscheck', 'anomaly', 'assistant'].forEach((t) => {
        const el = document.getElementById('scantab-' + t);
        if (el) el.classList.toggle('hidden', t !== sub);
      });
      if (sub === 'docs') renderDocs();
      if (sub === 'crosscheck') renderCrossCheckPicker();
      if (sub === 'anomaly') runAnomalyScan();
      if (sub === 'assistant') renderAssistantChat();
    }

    /* -------------------- Dashboard & Charts -------------------- */
    function refreshDashboard() {
      const totalAudits = APP.audits.length;
      const inProgress = APP.audits.filter((a) => ['Thực địa', 'Soát xét', 'Báo cáo'].includes(a.status)).length;
      const completed = APP.audits.filter((a) => a.status === 'Hoàn thành').length;
      const openFindings = APP.findings.filter((f) => f.status !== 'Đã đóng');
      const highFindings = openFindings.filter((f) => f.risk === 'Cao').length;
      const overdueFindings = APP.findings.filter(isOverdue);

      document.getElementById('kpiGrid').innerHTML = `
        <div class="kpi navy">
          <div class="kpi-label">Cuộc kiểm toán</div>
          <div class="kpi-val">${totalAudits}</div>
          <div class="kpi-sub">${completed} hoàn thành • ${inProgress} đang chạy</div>
        </div>
        <div class="kpi warning">
          <div class="kpi-label">Phát hiện đang mở</div>
          <div class="kpi-val">${openFindings.length}</div>
          <div class="kpi-sub">${highFindings} mức rủi ro Cao</div>
        </div>
        <div class="kpi danger">
          <div class="kpi-label">Kiến nghị quá hạn</div>
          <div class="kpi-val">${overdueFindings.length}</div>
          <div class="kpi-sub">Cần đôn đốc xử lý</div>
        </div>
        <div class="kpi success">
          <div class="kpi-label">Chứng từ đã lưu</div>
          <div class="kpi-val">${APP.documents.length}</div>
          <div class="kpi-sub">Bằng chứng trong IndexedDB</div>
        </div>
      `;

      const avgProgress = totalAudits
        ? Math.round(APP.audits.reduce((s, a) => s + (Number(a.progress) || 0), 0) / totalAudits)
        : 0;
      document.getElementById('annualProgressText').textContent = avgProgress + '%';
      document.getElementById('annualProgressBar').style.width = avgProgress + '%';
      document.getElementById('annualProgressDesc').textContent =
        `Trung bình tiến độ ${totalAudits} cuộc kiểm toán trong kế hoạch năm 2026.`;

      renderCharts();
      renderOverdueList(overdueFindings);
    }

    function renderCharts() {
      if (typeof Chart === 'undefined') return;
      const isDark = document.documentElement.getAttribute('data-theme') === 'dark' ||
        (!document.documentElement.getAttribute('data-theme') && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
      const tickColor = isDark ? '#cbd5e1' : '#475569';
      const gridColor = isDark ? 'rgba(148,163,184,0.16)' : 'rgba(15,23,42,0.08)';

      const statuses = ['Lập kế hoạch', 'Thực địa', 'Soát xét', 'Báo cáo', 'Hoàn thành'];
      const statusCounts = statuses.map((s) => APP.audits.filter((a) => a.status === s).length);

      const ctx1 = document.getElementById('chartAuditStatus');
      if (ctx1) {
        if (APP.charts.status) APP.charts.status.destroy();
        APP.charts.status = new Chart(ctx1, {
          type: 'doughnut',
          data: {
            labels: statuses,
            datasets: [{
              data: statusCounts,
              backgroundColor: ['#64748b', '#2563eb', '#d97706', '#0284c7', '#059669'],
              borderWidth: 2,
              borderColor: isDark ? '#111c30' : '#ffffff'
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { position: 'bottom', labels: { color: tickColor, boxWidth: 12, font: { size: 11 } } }
            },
            cutout: '58%'
          }
        });
      }

      const risks = ['Cao', 'Trung bình', 'Thấp'];
      const riskCounts = risks.map((r) => APP.findings.filter((f) => f.risk === r).length);
      const ctx2 = document.getElementById('chartFindingRisk');
      if (ctx2) {
        if (APP.charts.risk) APP.charts.risk.destroy();
        APP.charts.risk = new Chart(ctx2, {
          type: 'bar',
          data: {
            labels: risks,
            datasets: [{
              label: 'Số phát hiện',
              data: riskCounts,
              backgroundColor: ['#dc2626', '#d97706', '#059669'],
              borderRadius: 8,
              maxBarThickness: 54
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
    }

    function renderOverdueList(overdueFindings) {
      const box = document.getElementById('overdueList');
      const soon = APP.findings.filter((f) => f.status !== 'Đã đóng' && !isOverdue(f))
        .sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999'))
        .slice(0, 2);
      const combined = [...overdueFindings, ...soon].slice(0, 3);

      if (!combined.length) {
        box.innerHTML = '<div class="empty">Không có kiến nghị quá hạn hoặc sắp đến hạn.</div>';
        return;
      }
      box.innerHTML = combined.map((f) => {
        const od = isOverdue(f);
        const rClass = f.risk === 'Cao' ? 'badge-cao' : f.risk === 'Trung bình' ? 'badge-tb' : 'badge-thap';
        return `
          <div class="chk-row" style="cursor:pointer;" onclick="openFindingModal('${escJs(f.id)}')">
            <div>
              <div style="font-weight:700; font-size:14px;">${esc(f.title)}</div>
              <div class="text-xs text-muted mt-2">${esc(f.owner || 'Chưa phân công')} • Hạn: ${fmtDate(f.due_date)}</div>
            </div>
            <div style="display:flex; flex-direction:column; align-items:flex-end; gap:4px; flex-shrink:0;">
              <span class="badge ${od ? 'badge-cao' : 'badge-info'}">${od ? 'Quá hạn' : f.status}</span>
              <span class="badge ${rClass}">${esc(f.risk)}</span>
            </div>
          </div>
        `;
      }).join('');
    }

    /* -------------------- Audits Module -------------------- */
    function statusBadgeClass(st) {
      if (st === 'Hoàn thành') return 'badge-thap';
      if (st === 'Soát xét') return 'badge-tb';
      if (st === 'Thực địa') return 'badge-navy';
      if (st === 'Báo cáo') return 'badge-info';
      return 'badge-muted';
    }

    function renderAudits() {
      const q = (document.getElementById('auditSearch').value || '').toLowerCase().trim();
      const st = document.getElementById('auditFilterStatus').value;
      const sort = document.getElementById('auditSort').value;

      let list = APP.audits.filter((a) => {
        if (st && a.status !== st) return false;
        if (!q) return true;
        return [a.code, a.name, a.scope, a.team, a.objective].join(' ').toLowerCase().includes(q);
      });

      list.sort((a, b) => {
        if (sort === 'progress_desc') return (Number(b.progress) || 0) - (Number(a.progress) || 0);
        if (sort === 'name_asc') return (a.name || '').localeCompare(b.name || '', 'vi');
        return (b.start_date || '').localeCompare(a.start_date || '');
      });

      const el = document.getElementById('auditList');
      if (!list.length) {
        el.innerHTML = '<div class="card empty">Không tìm thấy cuộc kiểm toán phù hợp. Bấm <strong>+ Thêm mới</strong> để tạo cuộc kiểm toán.</div>';
        return;
      }

      el.innerHTML = list.map((a) => {
        const fnCount = APP.findings.filter((f) => f.audit_id === a.id).length;
        const docCount = APP.documents.filter((d) => d.audit_id === a.id).length;
        return `
          <div class="item-card" onclick="openAuditDetail('${escJs(a.id)}')">
            <div class="item-top">
              <div>
                <div class="text-xs text-muted mono">${esc(a.code || '—')}</div>
                <h3 class="item-title">${esc(a.name)}</h3>
              </div>
              <span class="badge ${statusBadgeClass(a.status)}">${esc(a.status)}</span>
            </div>
            <div class="text-sm text-muted">${esc((a.scope || '').slice(0, 120))}${(a.scope || '').length > 120 ? '…' : ''}</div>
            <div class="progress-wrap mt-2">
              <div class="progress-bar" style="width:${Math.min(100, Math.max(0, Number(a.progress) || 0))}%"></div>
            </div>
            <div class="item-meta">
              <span>Tiến độ: <strong>${Number(a.progress) || 0}%</strong></span>
              <span>📅 ${fmtDate(a.start_date)} → ${fmtDate(a.end_date)}</span>
              <span>⚠ ${fnCount} phát hiện</span>
              <span>📄 ${docCount} chứng từ</span>
            </div>
          </div>
        `;
      }).join('');
    }

    function openAuditModal(id = null) {
      const a = id ? APP.audits.find((x) => x.id === id) : null;
      document.getElementById('auditModalTitle').textContent = a ? 'Chỉnh sửa cuộc kiểm toán' : 'Thêm cuộc kiểm toán';
      document.getElementById('aId').value = a ? a.id : '';
      document.getElementById('aCode').value = a ? a.code : `KT-2026-0${APP.audits.length + 1}`;
      document.getElementById('aName').value = a ? a.name : '';
      document.getElementById('aStatus').value = a ? a.status : 'Lập kế hoạch';
      document.getElementById('aStart').value = a ? a.start_date : todayISO();
      document.getElementById('aEnd').value = a ? a.end_date : '';
      document.getElementById('aTeam').value = a ? a.team : '';
      document.getElementById('aProgress').value = a ? (a.progress ?? 0) : 0;
      if (document.getElementById('aSelfReview')) document.getElementById('aSelfReview').value = a && a.self_review_status ? a.self_review_status : 'Nháp';
      document.getElementById('aScope').value = a ? a.scope : '';
      document.getElementById('aObjective').value = a ? a.objective : '';
      document.getElementById('btnDelAudit').classList.toggle('hidden', !a);
      document.getElementById('auditModal').classList.add('open');
    }

    async function saveAudit() {
      const name = document.getElementById('aName').value.trim();
      if (!name) return toast('Vui lòng nhập tên cuộc kiểm toán', 'warn');
      const existingId = document.getElementById('aId').value;
      const prev = existingId ? APP.audits.find((x) => x.id === existingId) : null;
      if (prev && prev.locked === true) return toast('Hồ sơ đã DUYỆT & KHÓA. Không thể sửa cuộc kiểm toán khi đang khóa.', 'error');
      const item = {
        ...(prev || {}),
        id: existingId || uid('aud'),
        code: document.getElementById('aCode').value.trim(),
        name,
        status: document.getElementById('aStatus').value,
        start_date: document.getElementById('aStart').value,
        end_date: document.getElementById('aEnd').value,
        team: document.getElementById('aTeam').value.trim(),
        progress: Math.min(100, Math.max(0, Number(document.getElementById('aProgress').value) || 0)),
        scope: document.getElementById('aScope').value.trim(),
        objective: document.getElementById('aObjective').value.trim(),
        self_review_status: document.getElementById('aSelfReview') ? document.getElementById('aSelfReview').value : 'Nháp',
        self_reviewed_at: document.getElementById('aSelfReview') && document.getElementById('aSelfReview').value === 'Đã tự soát' ? new Date().toISOString() : (prev ? (prev.self_reviewed_at || '') : ''),
        checklist: prev && prev.checklist ? prev.checklist : [
          { id: uid('chk'), text: 'Thu thập hồ sơ, chính sách và quy trình liên quan', result: 'Chưa test', note: '' },
          { id: uid('chk'), text: 'Chọn mẫu chứng từ và kiểm tra tính tuân thủ phê duyệt', result: 'Chưa test', note: '' }
        ]
      };
      await dbPut('audits', item);
      await addLog(existingId ? 'Cập nhật cuộc kiểm toán' : 'Tạo cuộc kiểm toán', `${item.code} — ${item.name} (${item.status})`);
      closeModal('auditModal');
      renderAll();
      toast('Đã lưu cuộc kiểm toán', 'success');
    }

    function deleteCurrentAudit() {
      const id = document.getElementById('aId').value;
      if (!id) return;
      const targetAudit = (APP.audits || []).find((a) => a && a.id === id);
      if (targetAudit && targetAudit.locked === true) {
        toast('Hồ sơ đã được DUYỆT & KHÓA. Không thể xóa khi đang khóa (hãy mở lại hồ sơ nếu có thẩm quyền).', 'error');
        return;
      }
      const childStores = ['findings', 'documents', 'procedures', 'rcm', 'samples', 'reviews'];
      const childCounts = childStores.map((st) => ({
        st,
        items: (APP[st] || []).filter((x) => x && x.audit_id === id)
      }));
      const totalChild = childCounts.reduce((s, g) => s + g.items.length, 0);
      const msg = totalChild
        ? `Cuộc kiểm toán này có ${totalChild} bản ghi liên kết (phát hiện/chứng từ/thủ tục/RCM/mẫu). Xóa sẽ xóa sạch cả các bản ghi con để tránh dữ liệu mồ côi. Bạn chắc chắn?`
        : 'Bạn chắc chắn muốn xóa cuộc kiểm toán này?';
      openConfirm('Xóa cuộc kiểm toán', msg, async () => {
        for (const g of childCounts) {
          for (const rec of g.items) await dbDelete(g.st, rec.id);
        }
        await dbDelete('audits', id);
        await addLog('Xóa cuộc kiểm toán (cascade)', `${id} + ${totalChild} bản ghi con`);
        closeModal('auditModal');
        renderAll();
        toast(`Đã xóa cuộc kiểm toán${totalChild ? ` và ${totalChild} bản ghi liên kết` : ''}`, 'success');
      });
    }

    function openAuditDetail(id) {
      const a = APP.audits.find((x) => x.id === id);
      if (!a) return;
      APP.activeTraceAuditId = id;
      const trCnt = (APP.procedures || []).filter((p) => p.audit_id === id).length;
      const trBadge = document.getElementById('adTraceCount');
      if (trBadge) trBadge.textContent = String(trCnt);
      if (typeof switchAuditDetailTab === 'function') switchAuditDetailTab('overview');
      document.getElementById('auditDetailTitle').textContent = `${a.code || ''} • ${a.name}`;
      document.getElementById('btnEditFromDetail').onclick = () => {
        closeModal('auditDetailModal');
        openAuditModal(id);
      };

      const relatedFindings = APP.findings.filter((f) => f.audit_id === id);
      const relatedDocs = APP.documents.filter((d) => d.audit_id === id);
      const chkHtml = (a.checklist || []).map((c) => `
        <div class="chk-row">
          <div style="flex:1;">
            <div class="text-sm" style="font-weight:600;">${esc(c.text)}</div>
            ${c.note ? `<div class="text-xs text-muted">${esc(c.note)}</div>` : ''}
          </div>
          <select style="width:128px; min-height:38px; padding:4px 8px;" onchange="updateChecklistResult('${escJs(a.id)}','${escJs(c.id)}', this.value)">
            <option value="Chưa test" ${c.result === 'Chưa test' ? 'selected' : ''}>Chưa test</option>
            <option value="Đạt" ${c.result === 'Đạt' ? 'selected' : ''}>Đạt</option>
            <option value="Không đạt" ${c.result === 'Không đạt' ? 'selected' : ''}>Không đạt</option>
            <option value="N/A" ${c.result === 'N/A' ? 'selected' : ''}>N/A</option>
          </select>
        </div>
      `).join('');

      document.getElementById('auditDetailBody').innerHTML = `
        <div class="flex-gap mb-0" style="margin-bottom:10px;">
          <span class="badge ${statusBadgeClass(a.status)}">${esc(a.status)}</span>
          <span class="badge badge-muted">Tiến độ ${Number(a.progress) || 0}%</span>
          <span class="badge badge-muted">${fmtDate(a.start_date)} → ${fmtDate(a.end_date)}</span>
        </div>
        <p class="text-sm"><strong>Nhóm thực hiện:</strong> ${esc(a.team || '—')}</p>
        <p class="text-sm"><strong>Phạm vi:</strong> ${esc(a.scope || '—')}</p>
        <p class="text-sm"><strong>Mục tiêu:</strong> ${esc(a.objective || '—')}</p>

        <div class="card mt-3" style="background:var(--surface-2);">
          <div class="card-title">Checklist thủ tục (xem nhanh)</div>
          ${chkHtml || '<div class="text-sm text-muted">Chưa có thủ tục.</div>'}
        </div>

        <div class="flex-gap mt-2">
          <button class="btn-primary btn-sm" onclick="closeModal('auditDetailModal'); switchTab('scan'); switchScanTab('assistant'); document.getElementById('assistantAuditSelect').value='${escJs(a.id)}'; renderAssistantChat();">💬 Hỏi đáp AI hồ sơ này</button>
          <button class="btn-secondary btn-sm" onclick="closeModal('auditDetailModal'); openFindingModal(null, '${escJs(a.id)}');">+ Thêm phát hiện</button>
          <button class="btn-secondary btn-sm" onclick="exportExitMeetingMinutes('${escJs(a.id)}')">📝 Biên bản họp kết thúc</button>
        </div>

        <div class="mt-3">
          <div style="font-weight:700; font-size:14px; margin-bottom:6px;">Phát hiện liên quan (${relatedFindings.length})</div>
          ${relatedFindings.map((f) => `<div class="text-sm" style="padding:5px 0; border-bottom:1px solid var(--border);"><span class="badge ${f.risk==='Cao'?'badge-cao':f.risk==='Trung bình'?'badge-tb':'badge-thap'}">${esc(f.risk)}</span> ${esc(f.title)}</div>`).join('') || '<div class="text-xs text-muted">Chưa có phát hiện.</div>'}
        </div>

        <div class="mt-3">
          <div style="font-weight:700; font-size:14px; margin-bottom:6px;">Chứng từ đã gắn (${relatedDocs.length})</div>
          ${relatedDocs.map((d) => `<div class="text-sm" style="padding:5px 0; border-bottom:1px solid var(--border);">${esc(d.doc_type)} <strong>${esc(d.doc_number)}</strong> • ${esc(d.vendor)} • ${fmtMoney(d.total)}</div>`).join('') || '<div class="text-xs text-muted">Chưa có chứng từ.</div>'}
        </div>
      `;
      document.getElementById('auditDetailModal').classList.add('open');
    }

    async function updateChecklistResult(auditId, chkId, val) {
      const a = APP.audits.find((x) => x.id === auditId);
      if (!a || !a.checklist) return;
      if (a.locked === true) return toast('Hồ sơ đã DUYỆT & KHÓA. Không thể đổi kết quả thủ tục.', 'error');
      const item = a.checklist.find((c) => c.id === chkId);
      if (item) {
        item.result = val;
        await dbPut('audits', a);
        toast('Đã cập nhật kết quả thủ tục', 'success');
      }
    }

    /* -------------------- Findings Module -------------------- */
    function renderFindings() {
      if (typeof renderSlaTracker === 'function') renderSlaTracker();
      const q = (document.getElementById('findingSearch').value || '').toLowerCase().trim();
      const rf = document.getElementById('findingFilterRisk').value;
      const sf = document.getElementById('findingFilterStatus').value;
      const sort = document.getElementById('findingSort').value;

      let list = APP.findings.filter((f) => {
        const effStatus = isOverdue(f) ? 'Quá hạn' : f.status;
        if (rf && f.risk !== rf) return false;
        if (sf && effStatus !== sf) return false;
        if (!q) return true;
        return [f.title, f.condition, f.criteria, f.owner, f.recommendation].join(' ').toLowerCase().includes(q);
      });

      const riskRank = { 'Cao': 3, 'Trung bình': 2, 'Thấp': 1 };
      list.sort((a, b) => {
        if (sort === 'risk_desc') return (riskRank[b.risk] || 0) - (riskRank[a.risk] || 0);
        if (sort === 'created_desc') return (b.created_at || '').localeCompare(a.created_at || '');
        return (a.due_date || '9999').localeCompare(b.due_date || '9999');
      });

      const el = document.getElementById('findingList');
      if (!list.length) {
        el.innerHTML = '<div class="card empty">Không có phát hiện phù hợp bộ lọc.</div>';
        return;
      }

      el.innerHTML = list.map((f) => {
        const aud = APP.audits.find((a) => a.id === f.audit_id);
        const od = isOverdue(f);
        const rClass = f.risk === 'Cao' ? 'badge-cao' : f.risk === 'Trung bình' ? 'badge-tb' : 'badge-thap';
        return `
          <div class="item-card" onclick="openFindingModal('${escJs(f.id)}')">
            <div class="item-top">
              <h3 class="item-title">${esc(f.title)}</h3>
              <span class="badge ${rClass}">${esc(f.risk)}</span>
            </div>
            <div class="text-sm text-muted">${esc((f.condition || '').slice(0, 140))}${(f.condition || '').length > 140 ? '…' : ''}</div>
            <div class="item-meta">
              <span class="badge ${od ? 'badge-cao' : f.status === 'Đã đóng' ? 'badge-thap' : 'badge-info'}">${od ? 'Quá hạn' : esc(f.status)}</span>
              <span>📁 ${esc(aud ? aud.code : 'Chung')}</span>
              <span>👤 ${esc(f.owner || '—')}</span>
              <span>⏰ Hạn: ${fmtDate(f.due_date)}</span>
            </div>
          </div>
        `;
      }).join('');
    }

    function openFindingModal(id = null, presetAuditId = null) {
      populateAuditSelects();
      const f = id ? APP.findings.find((x) => x.id === id) : null;
      document.getElementById('findingModalTitle').textContent = f ? 'Chỉnh sửa phát hiện' : 'Thêm phát hiện kiểm toán';
      document.getElementById('fnId').value = f ? f.id : '';
      document.getElementById('fnTitle').value = f ? f.title : '';
      document.getElementById('fnAuditId').value = f ? f.audit_id : (presetAuditId || (APP.audits[0] ? APP.audits[0].id : ''));
      document.getElementById('fnRisk').value = f ? f.risk : 'Trung bình';
      document.getElementById('fnStatus').value = f ? f.status : 'Mở';
      document.getElementById('fnDue').value = f ? f.due_date : '';
      document.getElementById('fnOwner').value = f ? f.owner : '';
      document.getElementById('fnCondition').value = f ? f.condition : '';
      document.getElementById('fnCriteria').value = f ? f.criteria : '';
      document.getElementById('fnCause').value = f ? f.cause : '';
      document.getElementById('fnEffect').value = f ? f.effect : '';
      document.getElementById('fnRecommendation').value = f ? f.recommendation : '';
      document.getElementById('btnDelFinding').classList.toggle('hidden', !f);
      document.getElementById('findingModal').classList.add('open');
    }

    async function saveFinding() {
      const title = document.getElementById('fnTitle').value.trim();
      if (!title) return toast('Vui lòng nhập tiêu đề phát hiện', 'warn');
      const existingId = document.getElementById('fnId').value;
      const targetAuditId = document.getElementById('fnAuditId').value;
      const existingFn = existingId ? (APP.findings || []).find((x) => x.id === existingId) : null;
      if (isAuditLocked(targetAuditId) || (existingFn && isAuditLocked(existingFn.audit_id))) {
        return toast('Hồ sơ kiểm toán cha đang DUYỆT & KHÓA. Không thể lưu phát hiện.', 'error');
      }
      const statusVal = document.getElementById('fnStatus').value;
      const remEl = document.getElementById('fnRemediation');
      const remVal = remEl ? remEl.value.trim() : '';
      if (statusVal === 'Đã đóng' && !remVal) {
        return toast('Bắt buộc nhập bằng chứng khắc phục trước khi chuyển phát hiện sang Đã đóng.', 'error');
      }
      const item = {
        id: existingId || uid('fn'),
        audit_id: targetAuditId,
        title,
        risk: document.getElementById('fnRisk').value,
        status: document.getElementById('fnStatus').value,
        due_date: document.getElementById('fnDue').value,
        owner: document.getElementById('fnOwner').value.trim(),
        condition: document.getElementById('fnCondition').value.trim(),
        criteria: document.getElementById('fnCriteria').value.trim(),
        cause: document.getElementById('fnCause').value.trim(),
        effect: document.getElementById('fnEffect').value.trim(),
        recommendation: document.getElementById('fnRecommendation').value.trim(),
        remediation_note: remVal,
        created_at: existingId ? ((APP.findings.find((x) => x.id === existingId) || {}).created_at || todayISO()) : todayISO()
      };
      await dbPut('findings', item);
      await addLog(existingId ? 'Cập nhật phát hiện' : 'Tạo phát hiện', `${item.risk}: ${item.title}`);
      closeModal('findingModal');
      renderAll();
      toast('Đã lưu phát hiện kiểm toán', 'success');
    }

    function deleteCurrentFinding() {
      const id = document.getElementById('fnId').value;
      if (!id) return;
      const existingFn = (APP.findings || []).find((x) => x.id === id);
      if (existingFn && isAuditLocked(existingFn.audit_id)) {
        return toast('Hồ sơ kiểm toán cha đang DUYỆT & KHÓA. Không thể xóa phát hiện.', 'error');
      }
      openConfirm('Xóa phát hiện', 'Bạn chắc chắn muốn xóa phát hiện này?', async () => {
        await dbDelete('findings', id);
        await addLog('Xóa phát hiện', id);
        closeModal('findingModal');
        renderAll();
        toast('Đã xóa phát hiện', 'success');
      });
    }

