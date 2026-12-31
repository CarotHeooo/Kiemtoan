
    async function saveAuditMateriality(auditId) {
      const a = APP.audits.find((x) => x.id === auditId);
      if (!a || a.locked) return toast('Hồ sơ đã khóa, không thể sửa mức trọng yếu.', 'error');
      const raw = String(document.getElementById('detMatOm').value || '').trim();
      const old=getAuditMateriality(auditId);
      const m=raw?calcMaterialityLevels(raw, a.materiality_pm_pct??.75, a.materiality_ctt_pct??.05):null;
      if(raw&&!m)return toast('Kiểm tra OM và tỷ lệ trọng yếu. Đã giữ nguyên dữ liệu.','error');
      if(!raw&&a.materiality_om&&!confirm('Xóa mức trọng yếu đã lưu?'))return;
      if(m&&old?.basis==='PM'&&!confirm('Hồ sơ cũ tính CTT theo PM ('+fmtMoney(old.ctt)+'). Chuyển sang OM ('+fmtMoney(m.ctt)+')?'))return;
      const next={...a,materiality_om:m?.om??null,materiality_pm_pct:m?.pmPct??.75,
        materiality_ctt_pct:m?.cttPct??.05,materiality_ctt_basis:'OM',
        materiality_pm:m?.pm??null,materiality_ctt:m?.ctt??null};
      try{await dbPut('audits',next);}catch{ return toast('Không lưu được mức trọng yếu. Kiểm tra bộ nhớ và thử lại.','error'); }
      await addLog('Cập nhật trọng yếu', m ? `${a.code}: OM ${fmtMoney(m.om)}, PM ${fmtMoney(m.pm)}, CTT theo OM ${fmtMoney(m.ctt)}` : `${a.code}: Chưa đặt`);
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
