

    /* ==================== v8.2 MA TRẬN TRUY VẾT KIỂM TOÁN (TRACEABILITY MATRIX) ==================== */
    const TRACE_GAP_LABELS = {
      'GAP-01': 'Thủ tục chưa liên kết Rủi ro (trực tiếp hoặc qua RCM)',
      'GAP-02': 'Thủ tục kiểm soát (TOD/TOE) chưa gắn Kiểm soát (RCM)',
      'GAP-03': 'Thủ tục thiếu mục tiêu, tiêu chí hoặc phương pháp kiểm tra',
      'GAP-04': 'Thủ tục đang thực hiện nhưng chưa có Mẫu kiểm toán',
      'GAP-05': 'Thủ tục đã hoàn thành nhưng thiếu Bằng chứng đính kèm',
      'GAP-06': 'Mẫu có ngoại lệ nhưng chưa tạo Phát hiện liên kết',
      'GAP-07': 'Thủ tục kết luận "Có phát hiện" nhưng chưa có Phát hiện liên kết',
      'GAP-08': 'Phát hiện chưa có Bằng chứng (doc_refs trống)',
      'GAP-09': 'Phát hiện thiếu Nguyên nhân gốc rễ',
      'GAP-10': 'Phát hiện thiếu Kiến nghị, đơn vị hoặc hạn khắc phục',
      'GAP-11': 'Trạng thái "Không áp dụng" nhưng chưa nhập lý do (na_reason)',
      'GAP-12': 'Phát hiện Cao/Nghiêm trọng "Đã đóng" nhưng thiếu bằng chứng hậu kiểm'
    };

    function createProcedureRecord(input) {
      const now = new Date().toISOString();
      const d = input || {};
      return {
        id: d.id || uid('PROC').toUpperCase(),
        audit_id: d.audit_id || '',
        code: (d.code || '').trim(),
        title: (d.title || '').trim(),
        objective: (d.objective || '').trim(),
        procedure_type: d.procedure_type || 'TOE',
        direct_risk_ids: Array.isArray(d.direct_risk_ids) ? [...new Set(d.direct_risk_ids.filter(Boolean))] : [],
        control_ids: Array.isArray(d.control_ids) ? [...new Set(d.control_ids.filter(Boolean))] : [],
        criteria: (d.criteria || '').trim(),
        method: (d.method || '').trim(),
        status: d.status || 'Chưa bắt đầu',
        result: (d.result || '').trim(),
        conclusion: d.conclusion || 'Chưa kết luận',
        na_reason: (d.na_reason || '').trim(),
        library_topic_id: d.library_topic_id || null,
        sort_order: Number(d.sort_order) || 0,
        created_at: d.created_at || now,
        updated_at: now
      };
    }

    // One-way links -> compute reverse links on the fly when displaying
    function resolveProcedureChain(proc, state) {
      const s = state || APP;
      const rcmList = Array.isArray(s.rcm) ? s.rcm : [];
      const riskList = Array.isArray(s.risk_universe) ? s.risk_universe : [];
      const sampleList = Array.isArray(s.samples) ? s.samples : [];
      const docList = Array.isArray(s.documents) ? s.documents : [];
      const findingList = Array.isArray(s.findings) ? s.findings : [];

      const controls = rcmList.filter((c) => (proc.control_ids || []).includes(c.id));
      const inheritedRiskIds = new Set(proc.direct_risk_ids || []);
      controls.forEach((c) => {
        (Array.isArray(c.risk_ids) ? c.risk_ids : (c.risk_id ? [c.risk_id] : [])).forEach((rid) => {
          if (rid) inheritedRiskIds.add(rid);
        });
      });
      const risks = riskList.filter((r) => inheritedRiskIds.has(r.id));
      const samples = sampleList.filter((sm) => sm.procedure_id === proc.id);
      const sampleIds = new Set(samples.map((sm) => sm.id));
      const docs = docList.filter((d) => d.procedure_id === proc.id || (d.sample_id && sampleIds.has(d.sample_id)));
      const findings = findingList.filter((f) => f.procedure_id === proc.id || (f.sample_id && sampleIds.has(f.sample_id)));
      const linkedDocRefs = new Set();
      findings.forEach((f) => (Array.isArray(f.doc_refs) ? f.doc_refs : []).forEach((id) => linkedDocRefs.add(id)));
      const allEvidenceDocs = docs.slice();
      docList.forEach((d) => {
        if (linkedDocRefs.has(d.id) && !allEvidenceDocs.some((x) => x.id === d.id)) allEvidenceDocs.push(d);
      });

      return { risks, controls, samples, docs: allEvidenceDocs, directDocs: docs, findings, riskIds: Array.from(inheritedRiskIds) };
    }

    // Evaluate GAP-01..GAP-12 with N/A + na_reason suppression & "Không phát hiện" complete chain support
    function evaluateTraceabilityGaps(proc, chain) {
      const gaps = [];
      const addGap = (code, customMsg) => {
        if (!gaps.some((g) => g.code === code)) {
          gaps.push({ code, msg: customMsg || (TRACE_GAP_LABELS[code] || code) });
        }
      };
      if (!proc || typeof proc !== 'object' || !proc.id) {
        addGap('GAP-03', 'Thủ tục không tồn tại hoặc sai định dạng.');
        return { gaps, complete: false, suppressedByNA: false };
      }

      const status = String(proc.status || '');
      const conclusion = String(proc.conclusion || '');
      const isNA = status === 'Không áp dụng' || conclusion === 'Không áp dụng';

      if (isNA) {
        if (!String(proc.na_reason || '').trim()) {
          addGap('GAP-11', TRACE_GAP_LABELS['GAP-11']);
        }
        return { gaps, complete: gaps.length === 0, suppressedByNA: gaps.length === 0 };
      }

      // Kiểm chứng sự tồn tại, hiệu lực và đúng audit_id của rủi ro, kiểm soát và bằng chứng (AP-004)
      const riskMap = new Map((APP.risk_universe || []).filter((r) => r && r.id).map((r) => [r.id, r]));
      const rcmMap = new Map((APP.rcm || []).filter((c) => c && c.id).map((c) => [c.id, c]));
      const docMap = new Map((APP.documents || []).filter((d) => d && d.id).map((d) => [d.id, d]));

      const rawDirectRiskIds = Array.isArray(proc.direct_risk_ids) ? Array.from(new Set(proc.direct_risk_ids.filter(Boolean))) : [];
      const rawRiskIds = rawDirectRiskIds.length
        ? rawDirectRiskIds
        : (Array.isArray(chain && chain.riskIds) ? Array.from(new Set(chain.riskIds.filter(Boolean))) : []);
      const validRisks = rawRiskIds
        .map((id) => riskMap.get(id))
        .filter((r) => r && (!r.audit_id || !proc.audit_id || r.audit_id === proc.audit_id) && !r.disabled && r.status !== 'Vô hiệu hóa' && r.status !== 'Đã đóng');
      if (!validRisks.length) {
        addGap('GAP-01', rawRiskIds.length ? 'Rủi ro liên kết không tồn tại, đã vô hiệu hóa hoặc thuộc cuộc kiểm toán khác.' : TRACE_GAP_LABELS['GAP-01']);
      }

      const rawCtrlIds = Array.isArray(proc.control_ids) ? Array.from(new Set(proc.control_ids.filter(Boolean))) : [];
      const validRiskIdSet = new Set(validRisks.map((r) => r.id));
      const directRiskIdSet = new Set(rawDirectRiskIds.filter((id) => validRiskIdSet.has(id)));
      const ctrlRiskCheckSet = rawDirectRiskIds.length ? directRiskIdSet : validRiskIdSet;
      const validControls = rawCtrlIds
        .map((id) => rcmMap.get(id))
        .filter((c) => {
          if (!c) return false;
          if (c.audit_id && proc.audit_id && c.audit_id !== proc.audit_id) return false;
          const cRisks = Array.isArray(c.risk_ids) ? c.risk_ids.filter(Boolean) : (c.risk_id ? [c.risk_id] : []);
          if (rawDirectRiskIds.length && cRisks.length && !cRisks.some((rid) => ctrlRiskCheckSet.has(rid))) return false;
          if (!rawDirectRiskIds.length && cRisks.length && ctrlRiskCheckSet.size && !cRisks.some((rid) => ctrlRiskCheckSet.has(rid))) return false;
          return true;
        });
      if ((proc.procedure_type === 'TOE' || proc.procedure_type === 'TOD') && !validControls.length) {
        addGap('GAP-02', rawCtrlIds.length ? 'Kiểm soát RCM liên kết không tồn tại, thuộc cuộc kiểm toán khác hoặc không gắn rủi ro hợp lệ của thủ tục.' : TRACE_GAP_LABELS['GAP-02']);
      }

      if (!String(proc.objective || '').trim() || !String(proc.criteria || '').trim() || !String(proc.method || '').trim()) {
        addGap('GAP-03', TRACE_GAP_LABELS['GAP-03']);
      }

      const samples = Array.isArray(chain && chain.samples) ? chain.samples.filter((sm) => sm && (!sm.audit_id || !proc.audit_id || sm.audit_id === proc.audit_id)) : [];
      if ((status === 'Đang thực hiện' || status === 'Hoàn thành') && !samples.length && proc.procedure_type !== 'Phân tích') {
        addGap('GAP-04', TRACE_GAP_LABELS['GAP-04']);
      }

      const validProcDocs = (Array.isArray(chain && chain.docs) ? chain.docs : []).filter((d) => d && d.id && docMap.has(d.id) && (!d.audit_id || !proc.audit_id || d.audit_id === proc.audit_id) && (!d.procedure_id || d.procedure_id === proc.id));
      if (status === 'Hoàn thành' && !validProcDocs.length) {
        addGap('GAP-05', TRACE_GAP_LABELS['GAP-05']);
      }

      const findings = Array.isArray(chain && chain.findings) ? chain.findings.filter((f) => f && f.id && (!f.audit_id || !proc.audit_id || f.audit_id === proc.audit_id)) : [];
      const excSamples = samples.filter((sm) => Number(sm.exceptions) > 0 || sm.result === 'Không đạt');
      if (excSamples.length) {
        const covered = excSamples.every((sm) => findings.some((f) => f.sample_id === sm.id || (f.procedure_id === proc.id && f.covers_all_samples === true)));
        if (!covered) addGap('GAP-06', TRACE_GAP_LABELS['GAP-06']);
      }
      if (conclusion === 'Có phát hiện' && !findings.length) {
        addGap('GAP-07', TRACE_GAP_LABELS['GAP-07']);
      }

      findings.forEach((f) => {
        const refs = Array.isArray(f.doc_refs) ? Array.from(new Set(f.doc_refs.filter(Boolean))) : [];
        const validFindingDocs = refs.filter((docId) => {
          const d = docMap.get(docId);
          if (!d) return false;
          if (d.audit_id && proc.audit_id && d.audit_id !== proc.audit_id) return false;
          if (d.procedure_id && d.procedure_id !== proc.id) return false;
          if (d.finding_id && d.finding_id !== f.id) return false;
          return true;
        });
        if (!validFindingDocs.length) {
          addGap('GAP-08', refs.length ? 'Bằng chứng gắn với phát hiện không tồn tại hoặc thuộc thủ tục/cuộc kiểm toán khác.' : TRACE_GAP_LABELS['GAP-08']);
        }
        if (!String(f.root_cause_cat || '').trim() && !String(f.cause || '').trim()) {
          addGap('GAP-09', TRACE_GAP_LABELS['GAP-09']);
        }
        if (!String(f.recommendation || '').trim() || !String(f.owner || '').trim() || !String(f.due_date || '').trim()) {
          addGap('GAP-10', TRACE_GAP_LABELS['GAP-10']);
        }
        const isHigh = f.risk === 'Cao' || f.risk === 'Nghiêm trọng';
        if (isHigh && f.status === 'Đã đóng' && (!validFindingDocs.length && !String(f.remediation || '').trim())) {
          addGap('GAP-12', TRACE_GAP_LABELS['GAP-12']);
        }
      });

      if(findings.some(f=>f.status==='Đã đóng')&&globalThis.AuditEvidence){
        const idx=AuditEvidence.indexDocs(APP.documents);
        for(const f of findings)if(AuditEvidence.recheck(f,idx).reopen)addGap('GAP-13','Cần tái kiểm tra bằng chứng đóng phát hiện.');
      }
      const noFindingComplete = status === 'Hoàn thành' && conclusion === 'Không phát hiện' && gaps.length === 0;
      const findingComplete = status === 'Hoàn thành' && findings.length > 0 && gaps.length === 0;
      return { gaps, complete: noFindingComplete || findingComplete, suppressedByNA: false };
    }

    // Non-destructive legacy link suggestions (never mutates existing records!)
    function suggestTraceabilityLinks(auditId, state) {
      const s = state || APP;
      const procs = (s.procedures || []).filter((p) => p.audit_id === auditId);
      const suggestions = [];
      if (!procs.length) return suggestions;
      const tok = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').split(/[^a-z0-9]+/).filter((w) => w.length >= 3);

      (s.findings || []).filter((f) => f.audit_id === auditId && !f.procedure_id).forEach((f) => {
        const ft = new Set(tok(f.title));
        const match = procs.find((p) => tok(p.title).some((w) => ft.has(w)));
        if (match) suggestions.push({ type: 'finding', itemId: f.id, itemLabel: f.title || f.id, procedureId: match.id, procedureLabel: (match.code || match.id) + ' — ' + match.title });
      });
      (s.documents || []).filter((d) => d.audit_id === auditId && !d.procedure_id).forEach((d) => {
        const dt = new Set(tok((d.doc_type || '') + ' ' + (d.doc_number || '') + ' ' + (d.vendor || '')));
        const match = procs.find((p) => tok(p.title).some((w) => dt.has(w)));
        if (match) suggestions.push({ type: 'document', itemId: d.id, itemLabel: d.doc_number || d.doc_type || d.id, procedureId: match.id, procedureLabel: (match.code || match.id) + ' — ' + match.title });
      });
      return suggestions;
    }

    async function confirmSuggestedLink(type, itemId, procedureId) {
      if (type === 'finding') {
        const f = (APP.findings || []).find((x) => x.id === itemId);
        if (f) { f.procedure_id = procedureId; await dbPut('findings', f); }
      } else if (type === 'document') {
        const d = (APP.documents || []).find((x) => x.id === itemId);
        if (d) { d.procedure_id = procedureId; await dbPut('documents', d); }
      }
      toast('Đã xác nhận gắn liên kết truy vết.', 'success');
      renderAuditTraceabilityPane(APP.activeTraceAuditId);
    }

    // Inheritance helpers for creating linked child items
    async function createProcedureFromRcm(auditId, rcmId) {
      const ctrl = (APP.rcm || []).find((c) => c.id === rcmId);
      if (!ctrl) return toast('Không tìm thấy kiểm soát RCM.', 'warn');
      const riskIds = Array.isArray(ctrl.risk_ids) ? ctrl.risk_ids : (ctrl.risk_id ? [ctrl.risk_id] : []);
      const count = (APP.procedures || []).filter((p) => p.audit_id === auditId).length + 1;
      const proc = createProcedureRecord({
        audit_id: auditId,
        code: `TT-${String(count).padStart(2, '0')}`,
        title: `Kiểm tra: ${ctrl.control || ctrl.control_name || ctrl.title || ctrl.code || ctrl.id}`,
        objective: ctrl.objective || 'Xác minh thiết kế và hiệu quả vận hành của kiểm soát.',
        procedure_type: 'TOE',
        direct_risk_ids: riskIds,
        control_ids: [ctrl.id],
        criteria: ctrl.criteria || '',
        method: 'Chọn mẫu & kiểm tra chứng từ gốc'
      });
      await dbPut('procedures', proc);
      toast(`Đã tạo thủ tục ${proc.code} kế thừa liên kết từ RCM.`, 'success');
      renderAuditTraceabilityPane(auditId);
      return proc;
    }

    async function createSampleFromProcedure(procId) {
      const proc = (APP.procedures || []).find((p) => p.id === procId);
      if (!proc) return;
      const now = new Date().toISOString();
      const sample = {
        id: 'SMP-' + Date.now().toString(36).toUpperCase(),
        audit_id: proc.audit_id,
        procedure_id: proc.id,
        title: `Mẫu cho ${proc.code || proc.title}`,
        size: 0,
        exceptions: 0,
        result: 'Chưa test',
        created_at: now
      };
      await dbPut('samples', sample);
      toast(`Đã tạo mẫu gắn thủ tục ${proc.code || proc.id}.`, 'success');
      renderAuditTraceabilityPane(proc.audit_id);
      return sample;
    }

    function scanDocForProcedure(procId, sampleId) {
      APP.pendingDocLink = { procedure_id: procId, sample_id: sampleId || null };
      closeModal('auditDetailModal');
      switchTab('scan');
      toast('Chụp/tải chứng từ — sẽ tự kế thừa liên kết thủ tục này khi lưu.', 'info');
    }

    async function createFindingFromSampleException(sampleId) {
      const sm = (APP.samples || []).find((x) => x.id === sampleId);
      if (!sm) return;
      const proc = (APP.procedures || []).find((p) => p.id === sm.procedure_id);
      const chain = proc ? resolveProcedureChain(proc) : { riskIds: [], controls: [] };
      const f = {
        id: 'F-' + Date.now().toString(36).toUpperCase(),
        audit_id: sm.audit_id,
        title: `Ngoại lệ mẫu: ${sm.title || sm.id}`,
        risk: 'Trung bình',
        status: 'Mở',
        procedure_id: proc ? proc.id : null,
        sample_id: sm.id,
        control_id: (proc && proc.control_ids && proc.control_ids[0]) || null,
        risk_id: chain.riskIds[0] || null,
        doc_refs: [],
        created_at: new Date().toISOString()
      };
      await dbPut('findings', f);
      toast('Đã tạo phát hiện kế thừa procedure_id, sample_id, control_id, risk_id.', 'success');
      renderAuditTraceabilityPane(sm.audit_id);
      return f;
    }

    async function updateProcedureField(procId, field, value) {
      const p = (APP.procedures || []).find((x) => x.id === procId);
      if (!p) return;
      p[field] = typeof value === 'string' ? value.trim() : value;
      p.updated_at = new Date().toISOString();
      await dbPut('procedures', p);
      toast(`Đã cập nhật thủ tục ${p.code || p.id}.`, 'success');
      renderAuditTraceabilityPane(p.audit_id);
    }

    function switchAuditDetailTab(tab) {
      document.querySelectorAll('#auditDetailTabs [data-adtab]').forEach((b) => {
        b.classList.toggle('active', b.getAttribute('data-adtab') === tab);
      });
      const ov = document.getElementById('auditDetailBody');
      const tr = document.getElementById('auditTracePane');
      if (ov) ov.classList.toggle('hidden', tab !== 'overview');
      if (tr) tr.classList.toggle('hidden', tab !== 'trace');
      if (tab === 'trace') renderAuditTraceabilityPane(APP.activeTraceAuditId);
    }

    async function submitQuickProcedure(auditId) {
      const title = (document.getElementById('qpTitle') && document.getElementById('qpTitle').value || '').trim();
      if (!title) return toast('Nhập tên thủ tục kiểm toán.', 'warn');
      const count = (APP.procedures || []).filter((p) => p.audit_id === auditId).length + 1;
      const riskSel = document.getElementById('qpRiskId');
      const ctrlSel = document.getElementById('qpControlId');
      const status = (document.getElementById('qpStatus') && document.getElementById('qpStatus').value) || 'Chưa bắt đầu';
      const conclusion = (document.getElementById('qpConclusion') && document.getElementById('qpConclusion').value) || 'Chưa kết luận';
      const naReason = (document.getElementById('qpNaReason') && document.getElementById('qpNaReason').value || '').trim();
      const proc = createProcedureRecord({
        audit_id: auditId,
        code: (document.getElementById('qpCode') && document.getElementById('qpCode').value || `TT-${String(count).padStart(2, '0')}`).trim(),
        title,
        objective: (document.getElementById('qpObjective') && document.getElementById('qpObjective').value || '').trim(),
        procedure_type: (document.getElementById('qpType') && document.getElementById('qpType').value) || 'TOE',
        direct_risk_ids: riskSel && riskSel.value ? [riskSel.value] : [],
        control_ids: ctrlSel && ctrlSel.value ? [ctrlSel.value] : [],
        criteria: (document.getElementById('qpCriteria') && document.getElementById('qpCriteria').value || '').trim(),
        method: (document.getElementById('qpMethod') && document.getElementById('qpMethod').value || '').trim(),
        status, conclusion, na_reason: naReason,
        sort_order: count
      });
      await dbPut('procedures', proc);
      const badge = document.getElementById('adTraceCount');
      if (badge) badge.textContent = String((APP.procedures || []).filter((p) => p.audit_id === auditId).length);
      toast(`Đã thêm thủ tục ${proc.code}.`, 'success');
      renderAuditTraceabilityPane(auditId);
    }

    function buildTraceMatrixRows(auditId) {
      const audits = {};
      (APP.audits || []).forEach((a) => { audits[a.id] = a.code || a.name || a.id; });
      const procs = (APP.procedures || []).filter((p) => !auditId || p.audit_id === auditId);
      const idx=globalThis.AuditEvidence?.indexDocs(APP.documents);
      return procs.map((p) => {
        const ch = resolveProcedureChain(p);
        const ev = evaluateTraceabilityGaps(p, ch);
        const remStatus = ch.findings.length ? ch.findings.map((f) => `${f.title || f.id}: ${idx&&AuditEvidence.recheck(f,idx).reopen?'Cần mở lại':f.status || 'Mở'}`).join('; ') : (p.conclusion === 'Không phát hiện' ? 'Không cần khắc phục' : '—');
        return {
          Ma_KT: audits[p.audit_id] || p.audit_id || '',
          Ma_Thu_Tuc: p.code || p.id,
          Tieu_De: p.title || '',
          Loai: p.procedure_type || '',
          Trang_Thai: p.status || '',
          Ket_Luan: p.conclusion || '',
          Ly_Do_NA: p.na_reason || '',
          Rui_Ro: ch.risks.map((r) => r.code || r.title || r.id).join('; '),
          Kiem_Soat: ch.controls.map((c) => c.code || c.control_name || c.id).join('; '),
          So_Mau: ch.samples.length,
          So_Bang_Chung: ch.docs.length,
          So_Phat_Hien: ch.findings.length,
          Trang_Thai_Khac_Phuc: remStatus,
          Canh_Bao_GAP: ev.gaps.map((g) => g.code).join(', '),
          Chuoi_Hoan_Chinh: ev.complete ? 'Đạt' : (ev.suppressedByNA ? 'N/A (có lý do)' : 'Thiếu')
        };
      });
    }

    function exportTraceMatrixExcel(auditId) {
      if (typeof XLSX === 'undefined') return toast('Thư viện SheetJS chưa tải được.', 'warn');
      const rows = buildTraceMatrixRows(auditId || null);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.length ? rows : [{ Ghi_Chu: 'Chưa có thủ tục kiểm toán nào' }]), 'Trace_Matrix');
      XLSX.writeFile(wb, `AuditPro_Trace_Matrix_${(typeof AuditInput!=='undefined'&&AuditInput.localDateISO)?AuditInput.localDateISO():new Date().toISOString().slice(0,10)}.xlsx`);
      toast('Đã xuất file Excel Trace_Matrix (mỗi dòng 1 thủ tục).', 'success');
    }

    function renderAuditTraceabilityPane(auditId) {
      const pane = document.getElementById('auditTracePane');
      if (!pane || !auditId) return;
      const procs = (APP.procedures || []).filter((p) => p.audit_id === auditId).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
      const riskOpts = (APP.risk_universe || []).map((r) => `<option value="${esc(r.id)}">${esc(r.code || r.id)} — ${esc((r.title || r.name || '').slice(0, 40))}</option>`).join('');
      const ctrlOpts = (APP.rcm || []).map((c) => `<option value="${esc(c.id)}">${esc(c.code || c.id)} — ${esc((c.control_name || c.title || '').slice(0, 40))}</option>`).join('');
      const sugg = suggestTraceabilityLinks(auditId);
      const tasks=AuditEvidence.plan(auditId,APP.documents,APP.findings);

      let html = `
        <details class="card" ${tasks.length?'open':''}>
          <summary><b>Ưu tiên kiểm tra · ${tasks.length}</b></summary>
          <p>Soát theo cuộc kiểm toán đang mở. Không cộng các dấu hiệu thành thiệt hại.</p>
          ${tasks.slice(0,40).map(t=>'<p style="overflow-wrap:anywhere"><b>P'+t.rank+' · '+esc(t.title)+'</b><br>'+esc(t.action)+'<br><small>Nguồn · '+esc(t.refs.join(', '))+'</small></p>').join('')}
          ${tasks.length>40?'Hiển thị 40 mục ưu tiên đầu tiên.':''}
        </details>
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
          <strong class="text-sm">Chuỗi truy vết dọc (tối ưu iPhone)</strong>
          <button type="button" class="btn-secondary btn-sm" data-ap-act="exportTraceMatrixExcel" data-ap-a="${esc(auditId)}">📊 Xuất Trace_Matrix (.xlsx)</button>
        </div>

        <details style="margin-bottom:10px; padding:9px; border-radius:10px; background:var(--surface-2); border:1px solid var(--border);">
          <summary style="cursor:pointer; font-weight:700; font-size:13px;">+ Thêm thủ tục kiểm toán</summary>
          <div style="display:grid; gap:7px; margin-top:8px;">
            <div style="display:grid; grid-template-columns:90px 1fr; gap:6px;">
              <input type="text" id="qpCode" placeholder="Mã TT" style="min-height:36px;" />
              <input type="text" id="qpTitle" placeholder="Tên thủ tục *" style="min-height:36px;" />
            </div>
            <input type="text" id="qpObjective" placeholder="Mục tiêu kiểm tra" style="min-height:36px;" />
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
              <input type="text" id="qpCriteria" placeholder="Tiêu chí / Quy định" style="min-height:36px;" />
              <input type="text" id="qpMethod" placeholder="Phương pháp" style="min-height:36px;" />
            </div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
              <select id="qpType" style="min-height:36px;"><option value="TOE">TOE (Vận hành)</option><option value="TOD">TOD (Thiết kế)</option><option value="Cơ bản">Kiểm tra cơ bản</option><option value="Phân tích">Phân tích</option></select>
              <select id="qpStatus" style="min-height:36px;"><option>Chưa bắt đầu</option><option>Đang thực hiện</option><option>Hoàn thành</option><option>Không áp dụng</option></select>
            </div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
              <select id="qpRiskId" style="min-height:36px;"><option value="">-- Rủi ro --</option>${riskOpts}</select>
              <select id="qpControlId" style="min-height:36px;"><option value="">-- Kiểm soát RCM --</option>${ctrlOpts}</select>
            </div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
              <select id="qpConclusion" style="min-height:36px;"><option>Chưa kết luận</option><option>Không phát hiện</option><option>Có phát hiện</option><option>Không áp dụng</option></select>
              <input type="text" id="qpNaReason" placeholder="Lý do N/A (nếu Không áp dụng)" style="min-height:36px;" />
            </div>
            <button type="button" class="btn-primary btn-sm" data-ap-act="submitQuickProcedure" data-ap-a="${esc(auditId)}">Lưu thủ tục</button>
          </div>
        </details>`;

      if (sugg.length) {
        html += `<div class="alert alert-info text-xs" style="margin-bottom:10px;">
          <strong>Gợi ý liên kết cho dữ liệu cũ (chưa tự gắn — bấm để xác nhận):</strong>
          ${sugg.slice(0, 5).map((sg) => `<div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-top:5px;">
            <span>${sg.type === 'finding' ? 'Phát hiện' : 'Chứng từ'}: <strong>${esc(sg.itemLabel)}</strong> → ${esc(sg.procedureLabel)}</span>
            <button type="button" class="btn-secondary btn-sm" style="padding:3px 8px; min-height:28px;" data-ap-act="confirmSuggestedLink" data-ap-a="${esc(sg.type)}" data-ap-b="${esc(sg.itemId)}" data-ap-c="${esc(sg.procedureId)}">Gắn</button>
          </div>`).join('')}
        </div>`;
      }

      if (!procs.length) {
        html += '<p class="text-sm text-muted">Chưa có thủ tục nào cho cuộc kiểm toán này. Mở mục "+ Thêm thủ tục kiểm toán" ở trên để bắt đầu chuỗi truy vết dọc.</p>';
      } else {
        html += procs.map((p) => {
          const ch = resolveProcedureChain(p);
          const ev = evaluateTraceabilityGaps(p, ch);
          const badgeCls = ev.complete ? 'badge-success' : (ev.suppressedByNA ? 'badge-muted' : 'badge-warn');
          const badgeTxt = ev.complete ? 'Chuỗi hoàn chỉnh' : (ev.suppressedByNA ? 'Không áp dụng' : `${ev.gaps.length} GAP`);
          const step = (icon, lbl, val, extra) => `<div style="display:flex; gap:8px; padding:6px 0; border-bottom:1px dashed var(--border); font-size:12px;"><span style="width:20px; text-align:center;">${icon}</span><div style="flex:1;"><strong>${lbl}:</strong> ${val}${extra || ''}</div></div>`;
          return `<div class="card" style="padding:11px; margin-bottom:10px;">
            <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; margin-bottom:6px;">
              <div><strong>${esc(p.code || p.id)} — ${esc(p.title)}</strong><div class="text-xs text-muted">${esc(p.procedure_type)} • ${esc(p.status)} • ${esc(p.conclusion)}</div></div>
              <span class="badge ${badgeCls}">${badgeTxt}</span>
            </div>
            ${step('🎯', 'Rủi ro', ch.risks.length ? esc(ch.risks.map((r) => r.code || r.title).join(', ')) : '<span class="text-muted">Chưa gắn</span>')}
            ${step('🛡️', 'Kiểm soát', ch.controls.length ? esc(ch.controls.map((c) => c.code || c.control_name).join(', ')) : '<span class="text-muted">Chưa gắn</span>')}
            ${step('📋', 'Thủ tục', esc(p.objective || 'Chưa nhập mục tiêu'))}
            <div style="display:flex; gap:6px; flex-wrap:wrap; margin:4px 0 6px;">
              <select style="width:auto; min-height:30px; padding:2px 6px; font-size:11px;" onchange="updateProcedureField('${escJs(p.id)}','status', this.value)">
                ${['Chưa bắt đầu','Đang thực hiện','Hoàn thành','Không áp dụng'].map((st) => `<option value="${st}" ${p.status===st?'selected':''}>${st}</option>`).join('')}
              </select>
              <select style="width:auto; min-height:30px; padding:2px 6px; font-size:11px;" onchange="updateProcedureField('${escJs(p.id)}','conclusion', this.value)">
                ${['Chưa kết luận','Không phát hiện','Có phát hiện','Không áp dụng'].map((cl) => `<option value="${cl}" ${p.conclusion===cl?'selected':''}>${cl}</option>`).join('')}
              </select>
            </div>
            ${step('🎲', 'Mẫu', `${ch.samples.length} mẫu`, ` <button type="button" class="btn-ghost btn-sm" style="padding:2px 6px; min-height:24px;" data-ap-act="createSampleFromProcedure" data-ap-a="${esc(p.id)}">+ Mẫu</button>` + ch.samples.filter((sm) => Number(sm.exceptions) > 0 || sm.result === 'Không đạt').map((sm) => ` <button type="button" class="btn-ghost btn-sm" style="padding:2px 6px; min-height:24px; color:#9fa8da;" data-ap-act="createFindingFromSampleException" data-ap-a="${esc(sm.id)}">+ Phát hiện (${esc(sm.title || sm.id)})</button>`).join(''))}
            ${step('📎', 'Bằng chứng', `${ch.docs.length} chứng từ`, ` <button type="button" class="btn-ghost btn-sm" style="padding:2px 6px; min-height:24px;" data-ap-act="scanDocForProcedure" data-ap-a="${esc(p.id)}">+ Quét</button>`)}
            ${step('⚠️', 'Phát hiện', ch.findings.length ? esc(ch.findings.map((f) => f.title || f.id).join(', ')) : (p.conclusion === 'Không phát hiện' ? '<span style="color:var(--success);">Không phát hiện (đạt)</span>' : '<span class="text-muted">0</span>'))}
            ${step('✅', 'Khắc phục', ch.findings.length ? esc(ch.findings.map((f) => (f.status || 'Mở')).join(', ')) : '<span class="text-muted">—</span>')}
            ${ev.gaps.length ? `<div class="alert alert-warn text-xs mt-2 mb-0">${ev.gaps.map((g) => `<strong>${g.code}</strong>: ${esc(g.msg)}`).join('<br/>')}</div>` : ''}
          </div>`;
        }).join('');
      }
      pane.innerHTML = html;
    }
