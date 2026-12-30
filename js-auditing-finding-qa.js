

    /* ============================================================
     * AuditPro v2.1 — QA, Security & Senior Audit Hardening Patch
     * ============================================================ */
    APP.lastAnomalies = [];
    APP.pinAttempts = 0;
    APP.pinLockUntil = 0;

    function createFindingFromAnomalyIdx(idx) {
      const f = (APP.lastAnomalies || [])[idx];
      if (!f) return;
      openFindingModal();
      document.getElementById('fnTitle').value = f.type;
      document.getElementById('fnCondition').value = f.desc;
      document.getElementById('fnRisk').value = f.level;
      document.getElementById('fnBasis').value = 'Giả thuyết cần xác minh';
      document.getElementById('fnCriteria').value = 'Cần đối chiếu quy chế nội bộ cụ thể trước khi kết luận.';
    }

    // Override saveAudit: validate end_date >= start_date + warn duplicate audit code
    const _origSaveAudit = saveAudit;
    saveAudit = async function() {
      const name = document.getElementById('aName').value.trim();
      const code = document.getElementById('aCode').value.trim();
      const start = document.getElementById('aStart').value;
      const end = document.getElementById('aEnd').value;
      const existingId = document.getElementById('aId').value;

      if (!name) return toast('Vui lòng nhập tên cuộc kiểm toán', 'warn');
      if (start && end && end < start) {
        return toast('Lỗi logic: Ngày kết thúc không được trước ngày bắt đầu.', 'error');
      }
      if (code && APP.audits.some((a) => a.code && a.code.toLowerCase() === code.toLowerCase() && a.id !== existingId)) {
        openConfirm('Cảnh báo trùng mã', `Mã cuộc kiểm toán "${code}" đã tồn tại. Bạn vẫn muốn lưu bản ghi này?`, () => _origSaveAudit());
        return;
      }
      await _origSaveAudit();
    };

    // Extend openFindingModal to populate new Senior Audit fields & edit history
    const _origOpenFindingModal = openFindingModal;
    openFindingModal = function(id = null, presetAuditId = null) {
      _origOpenFindingModal(id, presetAuditId);
      const f = id ? APP.findings.find((x) => x.id === id) : null;
      document.getElementById('fnBasis').value = (f && f.evidence_basis) ? f.evidence_basis : 'Sự kiện đã xác minh';
      document.getElementById('fnImpactVnd').value = (f && f.financial_impact!=null) ? f.financial_impact : '';
      document.getElementById('fnResidualRisk').value = (f && f.residual_risk) ? f.residual_risk : 'Chưa đánh giá';

      const docSel = document.getElementById('fnDocRefs');
      if (docSel) {
        const curRefs = (f && Array.isArray(f.doc_refs)) ? f.doc_refs : [];
        docSel.innerHTML = APP.documents.map((d) =>
          `<option value="${esc(d.id)}" ${curRefs.includes(d.id) ? 'selected' : ''}>${esc(d.doc_type)} ${esc(d.doc_number)} — ${esc(d.vendor)} (${fmtMoney(d.total)})</option>`
        ).join('');
      }

      const histWrap = document.getElementById('fnHistoryWrap');
      const histList = document.getElementById('fnHistoryList');
      const hist = (f && Array.isArray(f.edit_history)) ? f.edit_history : [];
      if (hist.length) {
        histWrap.classList.remove('hidden');
        histList.innerHTML = hist.slice().reverse().map((h) =>
          `<div class="text-xs text-muted" style="padding:4px 0; border-bottom:1px solid var(--border);">[${esc(new Date(h.time).toLocaleString('vi-VN'))}] <strong>${esc(h.role)}</strong>: ${esc(h.note)}</div>`
        ).join('');
      } else {
        histWrap.classList.add('hidden');
      }

      renderFindingQaWarnings();
    };

    function renderFindingQaWarnings() {
      const box = document.getElementById('fnQaWarnings');
      if (!box) return;
      const warnings = [];
      const cond = document.getElementById('fnCondition').value.trim();
      const crit = document.getElementById('fnCriteria').value.trim();
      const cause = document.getElementById('fnCause').value.trim();
      const eff = document.getElementById('fnEffect').value.trim();
      const rec = document.getElementById('fnRecommendation').value.trim();
      const risk = document.getElementById('fnRisk').value;
      const status = document.getElementById('fnStatus').value;
      const resid = document.getElementById('fnResidualRisk').value;
      const impact = Number(document.getElementById('fnImpactVnd').value) || 0;
      const docCount = document.getElementById('fnDocRefs') ? document.getElementById('fnDocRefs').selectedOptions.length : 0;

      const missing5c = [];
      if (!cond) missing5c.push('Điều kiện');
      if (!crit) missing5c.push('Tiêu chí');
      if (!cause) missing5c.push('Nguyên nhân');
      if (!eff) missing5c.push('Ảnh hưởng');
      if (!rec) missing5c.push('Kiến nghị');
      if (missing5c.length) warnings.push(`Thiếu yếu tố 5C: ${missing5c.join(', ')}.`);
      if (docCount === 0) warnings.push('Chưa liên kết bằng chứng / chứng từ gốc.');
      if (risk === 'Thấp' && impact >= 100000000) warnings.push('Cảnh báo: Mức rủi ro đang đặt "Thấp" nhưng tác động tài chính ≥ 100 triệu VNĐ.');
      if (status === 'Đã đóng' && resid === 'Cao') warnings.push('Cảnh báo: Phát hiện đã Đóng nhưng Rủi ro còn lại vẫn ở mức CAO.');

      box.innerHTML = warnings.length
        ? `<div class="alert alert-warn mb-0"><strong>Kiểm tra chất lượng phát hiện:</strong><ul style="margin:4px 0 0; padding-left:18px;">${warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>`
        : '';
    }

    // Override saveFinding to persist 5C QA metadata, evidence links, edit history
    saveFinding = async function() {
      const title = document.getElementById('fnTitle').value.trim();
      if (!title) return toast('Vui lòng nhập tiêu đề phát hiện', 'warn');
      const existingId = document.getElementById('fnId').value;
      const prev = existingId ? APP.findings.find((x) => x.id === existingId) : null;
      const targetAuditId2 = document.getElementById('fnAuditId').value;
      if (isAuditLocked(targetAuditId2) || (prev && isAuditLocked(prev.audit_id))) {
        return toast('Hồ sơ kiểm toán cha đang DUYỆT & KHÓA. Không thể lưu phát hiện.', 'error');
      }
      const remEl2 = document.getElementById('fnRemediation');
      const remVal2 = remEl2 ? remEl2.value.trim() : ((prev && prev.remediation_note) || '');
      const docRefs = document.getElementById('fnDocRefs')
        ? Array.from(document.getElementById('fnDocRefs').selectedOptions).map((o) => o.value)
        : [];
      const nextStatus = document.getElementById('fnStatus').value;
      if (nextStatus === 'Đã đóng' && (!remVal2 || !docRefs.length)) {
        return toast('AP-24: Bắt buộc nhập bằng chứng khắc phục và gắn ít nhất 1 tài liệu liên kết trước khi đóng phát hiện.', 'error');
      }
      const impactText=document.getElementById('fnImpactVnd').value.trim();
      const impact=impactText?AuditInput.vnd(impactText):null;
      if(impact!==null&&(!Number.isSafeInteger(impact)||impact<0))return toast('Kiểm tra số tiền ảnh hưởng, cần số nguyên đồng không âm.','error');
      let evidenceSnapshot=null;
      if(nextStatus==='Đã đóng'){
        const check=AuditEvidence.recheck({audit_id:targetAuditId2,doc_refs:docRefs},AuditEvidence.indexDocs(APP.documents));
        if(check.issues.length)return toast('Chưa thể đóng · '+check.issues.join(' · '),'error');
        if(!globalThis.confirm('Đã kiểm tra lại việc khắc phục trên '+check.rows.length+' tài liệu? Kết quả này do người duyệt xác nhận.'))return;
        evidenceSnapshot=check.stamp;
      }
      const history = (prev && Array.isArray(prev.edit_history)) ? [...prev.edit_history] : [];
      history.push({
        time: new Date().toISOString(),
        role: APP.prefs.userRole || 'Người thực hiện',
        note: prev ? `Cập nhật trạng thái: ${document.getElementById('fnStatus').value}, rủi ro: ${document.getElementById('fnRisk').value}` : 'Tạo phát hiện mới'
      });

      const item = {
        ...(prev || {}),
        remediation_note: remVal2,
        root_cause_cat: document.getElementById('fnRootCauseCat')?.value ?? prev?.root_cause_cat ?? '',
        id: existingId || uid('fn'),
        audit_id: document.getElementById('fnAuditId').value,
        title,
        risk: document.getElementById('fnRisk').value,
        status: document.getElementById('fnStatus').value,
        evidence_basis: document.getElementById('fnBasis').value,
        financial_impact: impact, evidenceSnapshot,
        residual_risk: document.getElementById('fnResidualRisk').value,
        self_review_status: document.getElementById('fnSelfReview') ? document.getElementById('fnSelfReview').value : 'Nháp',
        self_reviewed_at: document.getElementById('fnSelfReview') && document.getElementById('fnSelfReview').value === 'Đã tự soát' ? new Date().toISOString() : (prev ? (prev.self_reviewed_at || '') : ''),
        doc_refs: docRefs,
        edit_history: history,
        due_date: document.getElementById('fnDue').value,
        owner: document.getElementById('fnOwner').value.trim(),
        condition: document.getElementById('fnCondition').value.trim(),
        criteria: document.getElementById('fnCriteria').value.trim(),
        cause: document.getElementById('fnCause').value.trim(),
        effect: document.getElementById('fnEffect').value.trim(),
        recommendation: document.getElementById('fnRecommendation').value.trim(),
        created_at: prev ? (prev.created_at || todayISO()) : todayISO()
      };

      const warnings = [];
      if (!item.condition || !item.criteria || !item.recommendation) warnings.push('thiếu yếu tố 5C');
      if (!item.doc_refs.length) warnings.push('chưa gắn bằng chứng');

      await dbPut('findings', item);
      await addLog(existingId ? 'Cập nhật phát hiện' : 'Tạo phát hiện', `${item.risk} [${item.evidence_basis}]: ${item.title} (${item.doc_refs.length} bằng chứng)`);
      if (typeof renderRootCauseSummary === 'function') renderRootCauseSummary();
      closeModal('findingModal');
      renderAll();
      toast(warnings.length ? `Đã lưu (lưu ý: ${warnings.join(', ')})` : 'Đã lưu phát hiện kiểm toán', warnings.length ? 'warn' : 'success');
    };

    // Harden backup import: size limit + validate before clearing + non-destructive merge option
    /* [v8.16] Đã dọn override cũ không còn dùng: importBackupJson (v2.1) */

    // Harden PIN unlock with brute-force lockout (5 attempts -> 30s cooldown)
    const _origUnlockWithPin = unlockWithPin;
    unlockWithPin = async function() {
      const errEl = document.getElementById('pinUnlockErr');
      if (Date.now() < APP.pinLockUntil) {
        const sec = Math.ceil((APP.pinLockUntil - Date.now()) / 1000);
        errEl.textContent = `Đã khóa tạm do nhập sai nhiều lần. Thử lại sau ${sec} giây.`;
        return;
      }
      const pin = document.getElementById('pinUnlockInput').value.trim();
      let saved = '';
      try { saved = localStorage.getItem(LS_PIN_HASH) || ''; } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-auditing-finding-qa]', e && e.message ? e.message : e); }
      const _pinRes = await verifyPinHash(pin, saved);
      if (_pinRes.ok) {
        if (_pinRes.legacy) { try { localStorage.setItem(LS_PIN_HASH, await hashPinPbkdf2(pin)); } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-auditing-finding-qa]', e && e.message ? e.message : e); } }
        APP.pinAttempts = 0;
        APP.pinLockUntil = 0;
        document.getElementById('pinOverlay').classList.add('hidden');
        document.getElementById('pinUnlockInput').value = '';
        errEl.textContent = '';
      } else {
        APP.pinAttempts++;
        if (APP.pinAttempts >= 5) {
          APP.pinLockUntil = Date.now() + 30000;
          APP.pinAttempts = 0;
          errEl.textContent = 'Nhập sai 5 lần liên tiếp. Đã tạm khóa 30 giây.';
        } else {
          errEl.textContent = `Mã PIN không đúng (còn ${5 - APP.pinAttempts} lần thử trước khi tạm khóa).`;
        }
      }
    };
