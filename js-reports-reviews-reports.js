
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
            <button class="btn-secondary btn-sm" data-ap-act="openAuditDetail" data-ap-a="${esc(a.id)}">Mở hồ sơ</button>
            ${!a.locked && APP.prefs.userRole === 'Người soát xét' ? `
              <button class="btn-primary btn-sm" data-ap-act="openReviewAction" data-ap-a="${esc(a.id)}" data-ap-b="approve">✓ Duyệt</button>
              <button class="btn-danger-soft btn-sm" data-ap-act="openReviewAction" data-ap-a="${esc(a.id)}" data-ap-b="return">↩ Trả lại</button>
            ` : ''}
            ${a.locked ? `<button class="btn-secondary btn-sm" data-ap-act="openReviewAction" data-ap-a="${esc(a.id)}" data-ap-b="reopen">Mở lại (ghi lý do)</button>` : ''}
            ${!a.locked && APP.prefs.userRole !== 'Người soát xét' ? `<button class="btn-secondary btn-sm" data-ap-act="submitForReview" data-ap-a="${esc(a.id)}">Gửi soát xét</button>` : ''}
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
      if (type === 'approve') {
        const scoped=AuditEvidence.scopedFindings(a,APP.audits,APP.findings||[]);
        if(!scoped||AuditEvidence.current(scoped,APP.documents).some(f=>f.needsEvidenceReview))
          return toast('Chưa thể khóa. Kiểm tra lại liên kết hồ sơ và bằng chứng của các phát hiện đã đóng.', 'warn');
        const pendingProcs = (APP.procedures || []).filter((p) => p && p.audit_id === auditId && /chưa test|chưa thực hiện|pending/i.test(String(p.status || '')));
        if (pendingProcs.length > 0) {
          return toast(`Chưa thể duyệt & khóa hồ sơ: còn ${pendingProcs.length} thủ tục chưa thực hiện (ví dụ: ${pendingProcs[0].title || pendingProcs[0].code || pendingProcs[0].id}).`, 'warn');
        }
        a.review_status = 'Đã duyệt'; a.locked = true;
      }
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
        const overdue = AuditEvidence.current(APP.findings||[],APP.documents).filter(isOverdue);
        const byOwner = {};
        AuditEvidence.current(APP.findings||[],APP.documents).filter((f) => f.status !== 'Đã đóng').forEach((f) => {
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
<title>Báo cáo kiểm toán AuditPro</title><style>body{font-family:Arial,sans-serif;font-size:11pt;line-height:1.5;}h1{color:#0f1f3d;}h2{color:#0f1f3d;border-bottom:1px solid #0f1f3d;padding-bottom:3px;}table{width:100%;border-collapse:collapse;margin:8px 0;}th,td{border:1px solid #666;padding:6px;text-align:left;vertical-align:top;}th{background:#eef2f7;}</style></head><body>${content}</body></html>`;
      const blob = new Blob(['\ufeff', docHtml], { type: 'application/msword' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `AuditPro_BaoCao_${todayISO()}.doc`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      addLog('Xuất báo cáo Word (HTML)', `Đã xuất file .doc (HTML tương thích Word) ngày ${todayISO()}`);
      toast('Đã xuất báo cáo HTML tương thích Word (.doc) — nên mở bằng Word rồi lưu lại dạng .docx nếu cần gửi chính thức', 'success');
    }
