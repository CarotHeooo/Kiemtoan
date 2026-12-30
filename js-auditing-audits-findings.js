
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
          <div class="item-card" data-ap-act="openAuditDetail" data-ap-a="${esc(a.id)}">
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
      document.getElementById('aId').value = item.id;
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
          <button class="btn-primary btn-sm" data-ap-act="openAuditAssistant" data-ap-a="${esc(a.id)}">💬 Hỏi đáp AI hồ sơ này</button>
          <button class="btn-secondary btn-sm" data-ap-act="openNewFindingForAudit" data-ap-a="${esc(a.id)}">+ Thêm phát hiện</button>
          <button class="btn-secondary btn-sm" data-ap-act="exportExitMeetingMinutes" data-ap-a="${esc(a.id)}">📝 Biên bản họp kết thúc</button>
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

      const docIndex=AuditEvidence.indexDocs(APP.documents);
      const reopen=f=>f.status==='Đã đóng'&&AuditEvidence.recheck(f,docIndex).reopen;
      let list = APP.findings.filter((f) => {
        const effStatus = reopen(f)?'Mở':isOverdue(f) ? 'Quá hạn' : f.status;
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
          <div class="item-card" data-ap-act="openFindingModal" data-ap-a="${esc(f.id)}">
            <div class="item-top">
              <h3 class="item-title">${esc(f.title)}</h3>
              <span class="badge ${rClass}">${esc(f.risk)}</span>
            </div>
            <div class="text-sm text-muted">${esc((f.condition || '').slice(0, 140))}${(f.condition || '').length > 140 ? '…' : ''}</div>
            <div class="item-meta">
              <span class="badge ${od||reopen(f) ? 'badge-cao' : f.status === 'Đã đóng' ? 'badge-thap' : 'badge-info'}">${reopen(f)?'Cần mở lại · kiểm tra bằng chứng':od ? 'Quá hạn' : esc(f.status)}</span>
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
