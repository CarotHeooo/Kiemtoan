/* AuditPro v9.59 — Module 08/20: audit-08-reviews-reports-risk-contract.js
 * Soát xét/giao việc, báo cáo, rủi ro/kế hoạch năm, hợp đồng/quy chế.
 * Thứ tự nạp cố định trong index.html; không đổi thứ tự nếu chưa kiểm thử hồi quy.
 */
    /* -------------------- MODULE 2: SOÁT XÉT & GIAO VIỆC -------------------- */
    function renderReviewsView() {
      migrateDataDefaults();
      const q = (document.getElementById('revSearch').value || '').toLowerCase().trim();
      const sf = document.getElementById('revFilterStatus').value;
      const sort = document.getElementById('revSort').value;

      const acBox = document.getElementById('auditReviewCards');
      const auditsFiltered = APP.audits.filter((a) => {
        if (sf && a.review_status !== sf) return false;
        if (!q) return true;
        return [a.code, a.name, a.team].join(' ').toLowerCase().includes(q);
      });
      acBox.innerHTML = auditsFiltered.map((a) => `
        <div class="item-card">
          <div class="item-top">
            <div>
              <div class="text-xs text-muted mono">${esc(a.code)}</div>
              <h3 class="item-title">${esc(a.name)}</h3>
            </div>
            <span class="badge ${a.review_status==='Đã duyệt'?'badge-thap':a.review_status==='Trả lại'?'badge-cao':'badge-info'}">${a.locked ? '🔒 ' : ''}${esc(a.review_status)}</span>
          </div>
          <div class="flex-gap mt-2">
            <button class="btn-secondary btn-sm" onclick="openAuditDetail('${escJs(a.id)}')">Mở hồ sơ</button>
            ${!a.locked && APP.prefs.userRole === 'Người soát xét' ? `
              <button class="btn-primary btn-sm" onclick="openReviewAction('${escJs(a.id)}','approve')">✓ Duyệt</button>
              <button class="btn-danger-soft btn-sm" onclick="openReviewAction('${escJs(a.id)}','return')">↩ Trả lại</button>
            ` : ''}
            ${a.locked ? `<button class="btn-secondary btn-sm" onclick="openReviewAction('${escJs(a.id)}','reopen')">Mở lại (ghi lý do)</button>` : ''}
            ${!a.locked && APP.prefs.userRole !== 'Người soát xét' ? `<button class="btn-secondary btn-sm" onclick="submitForReview('${escJs(a.id)}')">Gửi soát xét</button>` : ''}
          </div>
        </div>
      `).join('') || '<div class="empty">Không có hồ sơ phù hợp bộ lọc.</div>';

      const prioRank = { 'Cao': 3, 'Trung bình': 2, 'Thấp': 1 };
      let tasks = APP.reviews.filter((t) => {
        if (!q) return true;
        return [t.title, t.assignee, t.status].join(' ').toLowerCase().includes(q);
      });
      tasks.sort((a, b) => sort === 'prio_desc' ? (prioRank[b.priority]||0)-(prioRank[a.priority]||0) : (a.due_date||'9999').localeCompare(b.due_date||'9999'));
      const tkBox = document.getElementById('assignedTaskList');
      tkBox.innerHTML = tasks.map((t) => {
        const a = APP.audits.find((x) => x.id === t.audit_id);
        return `
          <div class="chk-row">
            <div>
              <div style="font-weight:700; font-size:14px;">${esc(t.title)}</div>
              <div class="text-xs text-muted">Giao cho: <strong>${esc(t.assignee)}</strong> • ${esc(a ? a.code : '—')} • Hạn: ${fmtDate(t.due_date)}</div>
            </div>
            <div class="flex-gap">
              <span class="badge ${t.priority==='Cao'?'badge-cao':t.priority==='Trung bình'?'badge-tb':'badge-thap'}">${esc(t.priority)}</span>
              <select style="width:128px; min-height:36px; padding:4px 8px;" onchange="updateTaskStatus('${escJs(t.id)}', this.value)">
                <option value="Đang làm" ${t.status==='Đang làm'?'selected':''}>Đang làm</option>
                <option value="Chờ soát xét" ${t.status==='Chờ soát xét'?'selected':''}>Chờ soát xét</option>
                <option value="Hoàn thành" ${t.status==='Hoàn thành'?'selected':''}>Hoàn thành</option>
              </select>
            </div>
          </div>`;
      }).join('') || '<div class="empty">Chưa có công việc nào được giao. Bấm <strong>+ Giao việc mới</strong>.</div>';
    }

    function openTaskModal() {
      populateAuditSelects();
      const sel = document.getElementById('tkAuditId');
      sel.innerHTML = APP.audits.map((a) => `<option value="${esc(a.id)}">${esc(a.code)} — ${esc(a.name)}</option>`).join('');
      document.getElementById('tkTitle').value = '';
      document.getElementById('tkAssignee').value = '';
      document.getElementById('tkDue').value = todayISO();
      document.getElementById('taskModal').classList.add('open');
    }

    async function saveAssignedTask() {
      const title = document.getElementById('tkTitle').value.trim();
      const assignee = document.getElementById('tkAssignee').value.trim();
      if (!title || !assignee) return toast('Nhập nội dung công việc và tên người nhận', 'warn');
      const item = {
        id: uid('tsk'),
        audit_id: document.getElementById('tkAuditId').value,
        title, assignee,
        due_date: document.getElementById('tkDue').value,
        priority: document.getElementById('tkPriority').value,
        status: 'Đang làm',
        created_at: new Date().toISOString()
      };
      await dbPut('reviews', item);
      await addLog('Giao việc soát xét', `${assignee}: ${title}`);
      closeModal('taskModal');
      renderReviewsView();
      toast('Đã giao việc cho ' + assignee, 'success');
    }

    async function updateTaskStatus(id, val) {
      const t = APP.reviews.find((x) => x.id === id);
      if (!t) return;
      t.status = val;
      await dbPut('reviews', t);
      await addLog('Cập nhật việc giao', `${t.title} → ${val}`);
      toast('Đã cập nhật trạng thái công việc', 'success');
    }

    async function submitForReview(auditId) {
      const a = APP.audits.find((x) => x.id === auditId);
      if (!a) return;
      a.review_status = 'Chờ soát xét';
      a.review_history = a.review_history || [];
      a.review_history.push({ time: new Date().toISOString(), role: APP.prefs.userRole, action: 'Gửi soát xét', comment: 'Đã hoàn thiện hồ sơ và gửi Người soát xét.' });
      await dbPut('audits', a);
      await addLog('Gửi soát xét', a.code + ' — ' + a.name);
      renderReviewsView();
      if (document.getElementById('auditDetailModal').classList.contains('open')) openAuditDetail(auditId);
      toast('Đã gửi hồ sơ lên soát xét', 'success');
    }

    function openReviewAction(auditId, type) {
      document.getElementById('revActAuditId').value = auditId;
      document.getElementById('revActType').value = type;
      document.getElementById('revActComment').value = '';
      document.getElementById('revActTitle').textContent = type === 'approve' ? 'Duyệt & Khóa hồ sơ' : type === 'return' ? 'Trả lại hồ sơ' : 'Mở lại hồ sơ đã duyệt';
      document.getElementById('revActDesc').textContent = type === 'approve'
        ? 'Sau khi duyệt, hồ sơ sẽ bị khóa chỉnh sửa để đảm bảo tính toàn vẹn bằng chứng.'
        : type === 'reopen'
        ? 'Bắt buộc ghi rõ lý do mở lại hồ sơ đã duyệt. Lịch sử cũ vẫn được giữ nguyên.'
        : 'Ghi nhận xét cụ thể để KTV bổ sung và hoàn thiện.';
      document.getElementById('revActLabel').textContent = type === 'reopen' ? 'Lý do mở lại *' : 'Nhận xét soát xét *';
      document.getElementById('reviewActionModal').classList.add('open');
    }

    async function submitReviewAction() {
      const auditId = document.getElementById('revActAuditId').value;
      const type = document.getElementById('revActType').value;
      const comment = document.getElementById('revActComment').value.trim();
      if (!comment) return toast('Vui lòng nhập nhận xét / lý do bắt buộc', 'warn');
      const a = APP.audits.find((x) => x.id === auditId);
      if (!a) return;
      a.review_history = a.review_history || [];
      const actionLabel = type === 'approve' ? 'Duyệt & Khóa' : type === 'return' ? 'Trả lại' : 'Mở lại hồ sơ';
      if (type === 'approve') { a.review_status = 'Đã duyệt'; a.locked = true; }
      else if (type === 'return') { a.review_status = 'Trả lại'; a.locked = false; }
      else if (type === 'reopen') { a.review_status = 'Đang thực hiện'; a.locked = false; }
      a.review_history.push({ time: new Date().toISOString(), role: APP.prefs.userRole, action: actionLabel, comment });
      await dbPut('audits', a);
      await addLog('Soát xét: ' + actionLabel, `${a.code}: ${comment}`);
      closeModal('reviewActionModal');
      renderReviewsView();
      if (document.getElementById('auditDetailModal').classList.contains('open')) openAuditDetail(auditId);
      toast(`Đã thực hiện: ${actionLabel}`, 'success');
    }

    /* -------------------- MODULE 3: BÁO CÁO & XUẤT PDF / .DOC -------------------- */
    function initReportsView() {
      const sel = document.getElementById('reportAuditSelect');
      const cur = sel.value;
      sel.innerHTML = APP.audits.map((a) => `<option value="${esc(a.id)}">${esc(a.code)} — ${esc(a.name)}</option>`).join('');
      if (cur && APP.audits.some((a) => a.id === cur)) sel.value = cur;
      onReportConfigChange();
    }

    function onReportConfigChange() {
      const type = document.getElementById('reportType').value;
      const isExec = type === 'executive';
      document.getElementById('reportAuditWrap').classList.toggle('hidden', isExec);
      document.getElementById('reportEditCard').classList.toggle('hidden', isExec);
      document.getElementById('btnAiDraftReport').classList.toggle('hidden', isExec);
      renderReportPreview();
    }

    function saveReportDraftFields() {
      const a = APP.audits.find((x) => x.id === document.getElementById('reportAuditSelect').value);
      if (!a) return;
      a.report_exec_summary = document.getElementById('repExecSummary').value;
      a.report_auditee_comment = document.getElementById('repAuditeeComment').value;
      a.report_conclusion = document.getElementById('repConclusion').value;
      dbPut('audits', a);
      renderReportPreview(false);
    }

    function renderReportPreview(loadFields = true) {
      const type = document.getElementById('reportType').value;
      const box = document.getElementById('reportPreview');

      if (type === 'executive') {
        const total = APP.findings.length;
        const high = APP.findings.filter((f) => f.risk === 'Cao').length;
        const med = APP.findings.filter((f) => f.risk === 'Trung bình').length;
        const low = APP.findings.filter((f) => f.risk === 'Thấp').length;
        const overdue = APP.findings.filter(isOverdue);
        const byOwner = {};
        APP.findings.filter((f) => f.status !== 'Đã đóng').forEach((f) => {
          const k = (f.owner || 'Chưa phân công').split('—')[0].trim();
          if (!byOwner[k]) byOwner[k] = { open: 0, overdue: 0 };
          byOwner[k].open++;
          if (isOverdue(f)) byOwner[k].overdue++;
        });
        box.innerHTML = `
          <h1>BÁO CÁO TỔNG HỢP KIỂM TOÁN NỘI BỘ</h1>
          <div class="text-xs text-muted">Kính gửi: Ban Lãnh đạo / Ủy ban Kiểm toán • Ngày lập: ${fmtDate(todayISO())}</div>
          <h2>1. Tổng quan rủi ro & phát hiện</h2>
          <table>
            <tr><th>Tổng phát hiện</th><th>Rủi ro Cao</th><th>Rủi ro Trung bình</th><th>Rủi ro Thấp</th><th>Quá hạn</th></tr>
            <tr><td><strong>${total}</strong></td><td>${high}</td><td>${med}</td><td>${low}</td><td><strong>${overdue.length}</strong></td></tr>
          </table>
          <h2>2. Kiến nghị tồn đọng & quá hạn theo đơn vị</h2>
          <table>
            <tr><th>Đơn vị / Bộ phận</th><th>Đang mở</th><th>Quá hạn</th></tr>
            ${Object.entries(byOwner).map(([u, v]) => `<tr><td>${esc(u)}</td><td>${v.open}</td><td><strong>${v.overdue}</strong></td></tr>`).join('') || '<tr><td colspan="3">Không có kiến nghị tồn đọng.</td></tr>'}
          </table>
          <h2>3. Tiến độ kế hoạch kiểm toán năm 2026</h2>
          <table>
            <tr><th>Mã</th><th>Cuộc kiểm toán</th><th>Trạng thái</th><th>Tiến độ</th><th>Soát xét</th></tr>
            ${APP.audits.map((a) => `<tr><td class="mono">${esc(a.code)}</td><td>${esc(a.name)}</td><td>${esc(a.status)}</td><td>${a.progress||0}%</td><td>${esc(a.review_status||'—')}</td></tr>`).join('')}
          </table>`;
        return;
      }

      const a = APP.audits.find((x) => x.id === document.getElementById('reportAuditSelect').value);
      if (!a) { box.innerHTML = '<div class="empty">Chưa có cuộc kiểm toán nào.</div>'; return; }
      if (loadFields) {
        document.getElementById('repExecSummary').value = a.report_exec_summary || '';
        document.getElementById('repAuditeeComment').value = a.report_auditee_comment || '';
        document.getElementById('repConclusion').value = a.report_conclusion || '';
      }
      const fns = APP.findings.filter((f) => f.audit_id === a.id);
      const smps = APP.samples.filter((s) => s.audit_id === a.id);
      const pass = (a.checklist || []).filter((c) => c.result === 'Đạt').length;
      const fail = (a.checklist || []).filter((c) => c.result === 'Không đạt').length;

      box.innerHTML = `
        <h1>BÁO CÁO KIỂM TOÁN NỘI BỘ</h1>
        <div class="text-sm"><strong>${esc(a.code)} — ${esc(a.name)}</strong></div>
        <div class="text-xs text-muted">Thời gian: ${fmtDate(a.start_date)} → ${fmtDate(a.end_date)} • Nhóm: ${esc(a.team || '—')} • Ngày xuất: ${fmtDate(todayISO())}</div>
        <h2>1. Tóm tắt điều hành</h2>
        <p style="white-space:pre-wrap;">${esc(a.report_exec_summary || `Đã hoàn thành thử nghiệm ${(a.checklist||[]).length} thủ tục (${pass} Đạt, ${fail} Không đạt) và ghi nhận ${fns.length} phát hiện kiểm toán.`)}</p>
        <h2>2. Phạm vi và mục tiêu</h2>
        <p><strong>Phạm vi:</strong> ${esc(a.scope || '—')}</p>
        <p><strong>Mục tiêu:</strong> ${esc(a.objective || '—')}</p>
        <h2>3. Phương pháp & chọn mẫu</h2>
        <p>Áp dụng chuẩn mực thực hành kiểm toán nội bộ IIA. Giờ công thực tế: <strong>${a.actual_hours||0}h / ${Number(a.budget_hours)>0?a.budget_hours+'h':'Chưa đặt'}</strong>.</p>
        ${smps.length ? `<p>Thông tin mẫu đã lưu: ${smps.map((s) => `${esc(s.method)} (seed=${esc(s.seed)}, n=${esc(s.sample_size)})`).join('; ')}.</p>` : '<p class="text-muted">Chưa ghi nhận mẫu thống kê riêng.</p>'}
        <h2>4. Kết quả thử nghiệm thủ tục</h2>
        <table>
          <tr><th>Mã</th><th>Thủ tục</th><th>Kết quả</th><th>Ghi chú</th></tr>
          ${(a.checklist||[]).map((c) => `<tr><td class="mono">${esc(c.code||'—')}</td><td>${esc(c.text)}</td><td><strong>${esc(c.result)}</strong></td><td>${esc(c.note||'')}</td></tr>`).join('') || '<tr><td colspan="4">Chưa có thủ tục.</td></tr>'}
        </table>
        <h2>5. Phát hiện kiểm toán & Kiến nghị</h2>
        ${fns.map((f, i) => `
          <div style="margin-bottom:12px; page-break-inside:avoid;">
            <strong>${i+1}. [${esc(f.risk)}] ${esc(f.title)}</strong><br/>
            <span class="text-sm"><strong>Điều kiện:</strong> ${esc(f.condition)}</span><br/>
            <span class="text-sm"><strong>Tiêu chí:</strong> ${esc(f.criteria)}</span><br/>
            <span class="text-sm"><strong>Nguyên nhân:</strong> ${esc(f.cause)}</span><br/>
            <span class="text-sm"><strong>Hậu quả:</strong> ${esc(f.effect)}</span><br/>
            <span class="text-sm"><strong>Kiến nghị:</strong> ${esc(f.recommendation)} (Phụ trách: ${esc(f.owner||'—')} • Hạn: ${fmtDate(f.due_date)})</span>
          </div>`).join('') || '<p>Không ghi nhận phát hiện.</p>'}
        <h2>6. Ý kiến của đơn vị được kiểm toán</h2>
        <p style="white-space:pre-wrap;">${esc(a.report_auditee_comment || 'Đơn vị được kiểm toán chưa gửi phản hồi bằng văn bản.')}</p>
        <h2>7. Kết luận</h2>
        <p style="white-space:pre-wrap;">${esc(a.report_conclusion || 'Đề nghị các đơn vị hoàn thành khắc phục đúng thời hạn đã cam kết; Kiểm toán nội bộ sẽ theo dõi hậu kiểm.')}</p>`;
    }

    async function aiDraftReportSections() {
      const a = APP.audits.find((x) => x.id === document.getElementById('reportAuditSelect').value);
      if (!a) return;
      const btn = document.getElementById('btnAiDraftReport');
      btn.disabled = true; btn.textContent = 'Đang soạn...';
      try {
        const fns = APP.findings.filter((f) => f.audit_id === a.id).map((f) => ({ title: f.title, risk: f.risk, recommendation: f.recommendation }));
        const raw = await callAI({
          system: 'Bạn là Trưởng kiểm toán nội bộ theo chuẩn IIA. Hãy soạn nháp Tóm tắt điều hành và Kết luận súc tích bằng tiếng Việt. CHỈ trả về JSON: {"exec_summary":"","conclusion":""}',
          userText: maskSensitiveText(JSON.stringify({ code: a.code, name: a.name, scope: a.scope, objective: a.objective, findings: fns }))
        });
        const p = parseAIJson(unmaskSensitiveText(raw));
        if (p.exec_summary) document.getElementById('repExecSummary').value = p.exec_summary;
        if (p.conclusion) document.getElementById('repConclusion').value = p.conclusion;
        saveReportDraftFields();
        await addLog('AI soạn nháp báo cáo', a.code + ' — Tóm tắt điều hành & Kết luận');
        toast('Đã soạn nháp báo cáo — hãy rà soát và chỉnh sửa trước khi in', 'success');
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        btn.disabled = false; btn.textContent = '✨ AI soạn nháp Tóm tắt & Kết luận';
      }
    }

    function exportReportDoc() {
      const content = document.getElementById('reportPreview').innerHTML;
      const docHtml = `<!DOCTYPE html><html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self' https: data: blob:; script-src 'self' 'unsafe-inline' 'unsafe-eval' https://cdn.jsdelivr.net blob:; style-src 'self' 'unsafe-inline' https:; img-src 'self' data: blob: https:; media-src 'self' blob: mediastream:; font-src 'self' data: https:; connect-src 'self' https: blob: data:; worker-src 'self' blob: https://cdn.jsdelivr.net; object-src 'none'; base-uri 'self';"><title>Bao cao kiem toan</title><style>body{font-family:Arial,sans-serif;font-size:11pt;line-height:1.5;}h1{color:#0f1f3d;}h2{color:#0f1f3d;border-bottom:1px solid #0f1f3d;padding-bottom:3px;}table{width:100%;border-collapse:collapse;margin:8px 0;}th,td{border:1px solid #666;padding:6px;text-align:left;vertical-align:top;}th{background:#eef2f7;}</style></head><body>${content}</body></html>`;
      const blob = new Blob(['\ufeff', docHtml], { type: 'application/msword' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `AuditPro_BaoCao_${todayISO()}.doc`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      addLog('Xuất báo cáo Word', `Đã xuất file .doc ngày ${todayISO()}`);
      toast('Đã xuất file .doc để chỉnh sửa trong Word', 'success');
    }

    /* -------------------- MODULE 4: RỦI RO & KẾ HOẠCH NĂM -------------------- */
    function riskTier(score) {
      const _s = Number(score);
      if (!Number.isFinite(_s) || _s <= 0) return { label: 'Chưa đánh giá', cls: 'hm-low', badge: 'badge-muted' };
      if (_s >= 15) return { label: 'Cực cao', cls: 'hm-crit', badge: 'badge-cao' };
      if (_s >= 10) return { label: 'Cao', cls: 'hm-high', badge: 'badge-tb' };
      if (_s >= 5) return { label: 'Trung bình', cls: 'hm-med', badge: 'badge-info' };
      return { label: 'Thấp', cls: 'hm-low', badge: 'badge-thap' };
    }

    function renderHeatmap() {
      const grid = document.getElementById('heatmapGrid');
      if (!grid) return;
      let html = '<div class="hm-axis">K\\T</div>';
      for (let imp = 1; imp <= 5; imp++) html += `<div class="hm-axis">T${imp}</div>`;
      for (let prob = 5; prob >= 1; prob--) {
        html += `<div class="hm-axis">K${prob}</div>`;
        for (let imp = 1; imp <= 5; imp++) {
          const score = prob * imp;
          const tier = riskTier(score);
          const count = APP.risk_universe.filter((r) => Number(r.prob) === prob && Number(r.impact) === imp).length;
          const active = APP.hmFilter && APP.hmFilter.prob === prob && APP.hmFilter.impact === imp;
          html += `<button type="button" class="hm-cell ${tier.cls} ${active?'active':''}" onclick="toggleHmCell(${prob},${imp})">${score}<small>${count ? count + ' mục' : ''}</small></button>`;
        }
      }
      grid.innerHTML = html;
      document.getElementById('btnClearHmFilter').style.display = APP.hmFilter ? 'inline-flex' : 'none';
    }

    function toggleHmCell(prob, impact) {
      if (APP.hmFilter && APP.hmFilter.prob === prob && APP.hmFilter.impact === impact) APP.hmFilter = null;
      else APP.hmFilter = { prob, impact };
      renderHeatmap();
      renderRiskUniverse();
    }
    function clearHmFilter() { APP.hmFilter = null; renderHeatmap(); renderRiskUniverse(); }

    function renderRiskUniverse() {
      const q = (document.getElementById('riskSearch').value || '').toLowerCase().trim();
      const tp = document.getElementById('riskFilterType').value;
      const sort = document.getElementById('riskSort').value;

      let list = APP.risk_universe.filter((r) => {
        if (APP.hmFilter && (Number(r.prob) !== APP.hmFilter.prob || Number(r.impact) !== APP.hmFilter.impact)) return false;
        if (tp && r.type !== tp) return false;
        if (!q) return true;
        return [r.name, r.owner, r.type, r.notes].join(' ').toLowerCase().includes(q);
      });
      list.sort((a, b) => sort === 'name_asc' ? a.name.localeCompare(b.name, 'vi') : (b.score||0) - (a.score||0));
      document.getElementById('riskCountBadge').textContent = list.length;

      const el = document.getElementById('riskUniverseList');
      el.innerHTML = list.map((r, i) => {
        const tier = riskTier(r.score || (r.prob * r.impact));
        return `
          <div class="item-card" onclick="openRiskModal('${escJs(r.id)}')">
            <div class="item-top">
              <div>
                <div class="text-xs text-muted">#${i+1} • ${esc(r.type)} • ${esc(r.owner || '—')}</div>
                <h3 class="item-title">${esc(r.name)}</h3>
              </div>
              <span class="badge ${tier.badge}">${r.score || r.prob*r.impact}đ • ${tier.label}</span>
            </div>
            <div class="text-xs text-muted">Khả năng: ${r.prob}/5 × Tác động: ${r.impact}/5 ${r.notes ? '• ' + esc(r.notes) : ''}</div>
          </div>`;
      }).join('') || '<div class="empty">Không có đối tượng kiểm toán phù hợp bộ lọc.</div>';
    }

    function openRiskModal(id = null) {
      const r = id ? APP.risk_universe.find((x) => x.id === id) : null;
      document.getElementById('riskModalTitle').textContent = r ? 'Sửa đối tượng kiểm toán' : 'Thêm đối tượng kiểm toán';
      document.getElementById('rkId').value = r ? r.id : '';
      document.getElementById('rkName').value = r ? r.name : '';
      document.getElementById('rkType').value = r ? r.type : 'Quy trình';
      document.getElementById('rkOwner').value = r ? (r.owner || '') : '';
      document.getElementById('rkProb').value = r ? r.prob : 3;
      document.getElementById('rkImpact').value = r ? r.impact : 3;
      document.getElementById('rkNotes').value = r ? (r.notes || '') : '';
      document.getElementById('btnDelRisk').classList.toggle('hidden', !r);
      updateRiskScorePreview();
      document.getElementById('riskModal').classList.add('open');
    }

    function updateRiskScorePreview() {
      const p = Number(document.getElementById('rkProb').value) || 1;
      const i = Number(document.getElementById('rkImpact').value) || 1;
      const sc = p * i;
      document.getElementById('rkScorePreview').textContent = `Điểm rủi ro: ${sc} / 25 (${riskTier(sc).label})`;
    }

    async function saveRiskItem() {
      const name = document.getElementById('rkName').value.trim();
      if (!name) return toast('Nhập tên đối tượng kiểm toán', 'warn');
      const id = document.getElementById('rkId').value || uid('rk');
      const prob = Number(document.getElementById('rkProb').value) || 1;
      const impact = Number(document.getElementById('rkImpact').value) || 1;
      await dbPut('risk_universe', {
        id, name,
        type: document.getElementById('rkType').value,
        owner: document.getElementById('rkOwner').value.trim(),
        prob, impact, score: prob * impact,
        notes: document.getElementById('rkNotes').value.trim()
      });
      await addLog('Cập nhật rủi ro', `${name} (${prob}×${impact}=${prob*impact})`);
      closeModal('riskModal');
      renderHeatmap(); renderRiskUniverse();
      toast('Đã lưu đối tượng kiểm toán', 'success');
    }

    async function deleteCurrentRisk() {
      const id = document.getElementById('rkId').value;
      if (!id) return;
      const linkedProcs = (APP.procedures || []).filter((p) => Array.isArray(p.direct_risk_ids) && p.direct_risk_ids.includes(id));
      openConfirm('Xóa rủi ro', linkedProcs.length ? `Có ${linkedProcs.length} thủ tục đang liên kết rủi ro này. Xóa sẽ gỡ liên kết khỏi các thủ tục đó. Tiếp tục?` : 'Bạn chắc chắn muốn xóa rủi ro này?', async () => {
        for (const p of linkedProcs) {
          p.direct_risk_ids = p.direct_risk_ids.filter((rid) => rid !== id);
          p.updated_at = new Date().toISOString();
          await dbPut('procedures', p);
        }
        await dbDelete('risk_universe', id);
        closeModal('riskModal');
        renderHeatmap(); renderRiskUniverse();
        toast('Đã xóa đối tượng rủi ro', 'success');
      });
    }

    function renderAnnualPlanBoard() {
      const board = document.getElementById('annualPlanBoard');
      if (!board) return;
      const quarters = ['Q1', 'Q2', 'Q3', 'Q4'];
      board.innerHTML = quarters.map((q) => {
        const items = APP.annual_plan.filter((p) => p.quarter === q).sort((a, b) => (b.score||0) - (a.score||0));
        return `
          <div class="quarter-col" ondragover="event.preventDefault(); this.classList.add('drag-over');" ondragleave="this.classList.remove('drag-over');" ondrop="onPlanDrop(event,'${q}', this)">
            <div class="quarter-head"><span>Quý ${q.slice(1)}</span><span class="badge badge-muted">${items.length}</span></div>
            ${items.map((p) => {
              const tier = riskTier(p.score || 0);
              return `
                <div class="plan-card" draggable="true" ondragstart="event.dataTransfer.setData('text/plain','${esc(p.id)}')">
                  <div style="font-weight:700;">${esc(p.name)}</div>
                  <div class="flex-gap mt-2" style="justify-content:space-between;">
                    <span class="badge ${tier.badge}">${p.score || 0}đ</span>
                    <select style="width:70px; min-height:30px; padding:2px 4px; font-size:13px !important;" onchange="movePlanToQuarter('${escJs(p.id)}', this.value)">
                      ${quarters.map((qq) => `<option value="${qq}" ${qq===q?'selected':''}>${qq}</option>`).join('')}
                    </select>
                  </div>
                  <div class="mt-2">
                    ${p.audit_id
                      ? `<button class="btn-ghost btn-sm" style="padding:0;" onclick="openAuditDetail('${escJs(p.audit_id)}')">Đã tạo cuộc KT →</button>`
                      : `<button class="btn-secondary btn-sm" style="width:100%;" onclick="createAuditFromPlan('${escJs(p.id)}')">+ Tạo cuộc kiểm toán</button>`}
                  </div>
                </div>`;
            }).join('') || '<div class="text-xs text-muted">Trống — kéo thẻ vào đây</div>'}
          </div>`;
      }).join('');
    }

    async function onPlanDrop(ev, quarter, el) {
      ev.preventDefault();
      el.classList.remove('drag-over');
      const pid = ev.dataTransfer.getData('text/plain');
      if (pid) await movePlanToQuarter(pid, quarter);
    }

    async function movePlanToQuarter(planId, quarter) {
      const p = APP.annual_plan.find((x) => x.id === planId);
      if (!p) return;
      p.quarter = quarter;
      await dbPut('annual_plan', p);
      renderAnnualPlanBoard();
      toast(`Đã chuyển "${p.name}" sang ${quarter}`, 'info');
    }

    async function autoProposeAnnualPlan() {
      const sorted = [...APP.risk_universe].sort((a, b) => (b.score||0) - (a.score||0));
      const qs = ['Q1', 'Q2', 'Q3', 'Q4'];
      let added = 0;
      for (let i = 0; i < sorted.length; i++) {
        const r = sorted[i];
        if (APP.annual_plan.some((p) => p.risk_id === r.id)) continue;
        await dbPut('annual_plan', {
          id: uid('pl'), risk_id: r.id, name: r.name, score: r.score || (r.prob * r.impact),
          quarter: qs[i % 4], status: 'Dự kiến', audit_id: ''
        });
        added++;
      }
      renderAnnualPlanBoard();
      await addLog('Đề xuất kế hoạch năm', `Tự động gán ${added} mục mới theo thứ tự điểm rủi ro.`);
      toast(added ? `Đã thêm ${added} mục vào kế hoạch năm` : 'Tất cả đối tượng rủi ro đã có trong kế hoạch.', 'success');
    }

    async function createAuditFromPlan(planId) {
      const p = APP.annual_plan.find((x) => x.id === planId);
      if (!p) return;
      const newAudit = {
        id: uid('aud'),
        code: `KT-2026-0${APP.audits.length + 1}`,
        name: `Kiểm toán ${p.name}`,
        scope: `Theo kế hoạch năm 2026 (${p.quarter}) — điểm rủi ro ${p.score}/25.`,
        objective: 'Đánh giá thiết kế và hiệu lực vận hành các kiểm soát trọng yếu.',
        start_date: todayISO(), end_date: '', team: '', status: 'Lập kế hoạch', progress: 10,
        budget_hours: null, actual_hours: 0, review_status: 'Đang thực hiện', review_history: [], locked: false,
        checklist: [{ id: uid('chk'), code: 'TT-01', text: 'Thu thập quy chế và hồ sơ mẫu', objective: '', assignee: '', date: todayISO(), result: 'Chưa test', note: '', doc_refs: [] }]
      };
      await dbPut('audits', newAudit);
      p.audit_id = newAudit.id;
      p.status = 'Đang chạy';
      await dbPut('annual_plan', p);
      await addLog('Tạo cuộc KT từ kế hoạch', `${newAudit.code} — ${newAudit.name}`);
      renderAll();
      renderAnnualPlanBoard();
      toast('Đã tạo cuộc kiểm toán từ kế hoạch năm', 'success');
    }

    /* -------------------- MODULE 5: TÓM TẮT HỢP ĐỒNG / QUY CHẾ -------------------- */
    function loadRawOcrToContract() {
      const raw = document.getElementById('fRawText').value.trim();
      if (!raw) return toast('Chưa có văn bản OCR từ tab Quét & OCR', 'warn');
      document.getElementById('contractInput').value = raw;
      toast('Đã nạp văn bản OCR', 'info');
    }

    async function runContractSummary() {
      const txt = document.getElementById('contractInput').value.trim();
      if (!txt) return toast('Vui lòng dán nội dung hợp đồng hoặc quy chế', 'warn');
      const btn = document.getElementById('btnSummarizeContract');
      btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Đang tóm tắt...';
      try {
        const masked = maskSensitiveText(txt.slice(0, 18000));
        const reply = await callAI({
          system: 'Bạn là chuyên gia kiểm toán nội bộ và pháp chế. Hãy tóm tắt văn bản bằng tiếng Việt gồm: (1) Điểm chính, (2) Nghĩa vụ & hạn mức quan trọng cần kiểm tra, (3) Điều khoản rủi ro / điểm cần lưu ý.',
          userText: masked
        });
        const clean = unmaskSensitiveText(reply);
        const out = document.getElementById('contractSummaryResult');
        out.classList.remove('hidden');
        out.innerHTML = `<div class="card-title">Kết quả tóm tắt AI</div><div class="text-sm" style="white-space:pre-wrap;">${esc(clean)}</div>`;
        await addLog('AI tóm tắt hợp đồng/quy chế', `Độ dài đầu vào: ${txt.length} ký tự (đã che thông tin nhạy cảm).`);
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        btn.disabled = false; btn.textContent = '✨ AI tóm tắt điểm chính';
      }
    }

