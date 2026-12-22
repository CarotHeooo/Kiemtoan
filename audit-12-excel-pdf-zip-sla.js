/* AuditPro v9.59 — Module 12/20: audit-12-excel-pdf-zip-sla.js
 * Excel, sao lưu từng cuộc, PDF, ZIP hồ sơ, SLA.
 * Thứ tự nạp cố định trong index.html; không đổi thứ tự nếu chưa kiểm thử hồi quy.
 */
    // ==================== PHASE 2 (v5.0): EXCEL WORKBOOK, SINGLE-AUDIT BACKUP & CHECKSUM ====================
    async function computeSha256Hex(str) {
      if (window.crypto && crypto.subtle) {
        const buf = new TextEncoder().encode(str);
        const hash = await crypto.subtle.digest('SHA-256', buf);
        return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, '0')).join('');
      }
      // Fallback nhẹ nếu trình duyệt không hỗ trợ SubtleCrypto
      let h = 5381;
      for (let i = 0; i < str.length; i++) h = ((h << 5) + h) ^ str.charCodeAt(i);
      return 'fb_' + (h >>> 0).toString(16);
    }

    function populateSingleAuditSelect() {
      const sel = document.getElementById('singleAuditSelect');
      if (!sel) return;
      const audits = Array.isArray(APP.audits) ? APP.audits : [];
      if (!audits.length) {
        sel.innerHTML = '<option value="">Chưa có cuộc kiểm toán nào</option>';
        return;
      }
      const prev = sel.value;
      sel.innerHTML = audits.map((a) =>
        `<option value="${esc(a.id)}">${esc(a.code || a.id)} — ${esc((a.name || a.title || '').slice(0, 48))}</option>`
      ).join('');
      if (prev && audits.some((a) => a.id === prev)) sel.value = prev;
    }

    function exportAuditExcelWorkbook() {
      if (typeof XLSX === 'undefined') {
        toast('Chưa tải được thư viện Excel (SheetJS). Vui lòng kết nối mạng lần đầu.', 'warn');
        return;
      }
      const wb = XLSX.utils.book_new();

      const sumRows = [
        { Chi_Tieu: 'Phiên bản AuditPro', Gia_Tri: 'v5.0 (Giai đoạn 2)' },
        { Chi_Tieu: 'Ngày xuất báo cáo', Gia_Tri: new Date().toLocaleString('vi-VN') },
        { Chi_Tieu: 'Tổng số cuộc kiểm toán', Gia_Tri: (APP.audits || []).length },
        { Chi_Tieu: 'Tổng số phát hiện 5C', Gia_Tri: (APP.findings || []).length },
        { Chi_Tieu: 'Phát hiện Nghiêm trọng/Cao', Gia_Tri: (APP.findings || []).filter((f) => (f.risk === 'Cao' || f.risk === 'Nghiêm trọng' || f.severity === 'Cao' || f.severity === 'Nghiêm trọng')).length },
        { Chi_Tieu: 'Kiến nghị chưa hoàn thành', Gia_Tri: (APP.findings || []).filter((f) => f.status !== 'Đã đóng' && f.status !== 'Hoàn thành').length },
        { Chi_Tieu: 'Tổng số chứng từ đã lưu', Gia_Tri: (APP.documents || []).length },
        { Chi_Tieu: 'Rủi ro trong Risk Register', Gia_Tri: (APP.risk_universe || []).length },
        { Chi_Tieu: 'Bút toán RCM', Gia_Tri: (APP.rcm || []).length },
        { Chi_Tieu: 'Hồ sơ điều tra gian lận', Gia_Tri: (APP.cases || []).length }
      ];
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sumRows), 'Tong_Quan');

      const auditRows = (APP.audits || []).map((a) => ({
        Ma_KT: a.code || '', Tieu_De: a.name || a.title || '', Don_Vi_Pham_Vi: a.unit || a.scope || '',
        Trang_Thai: a.status || '', Tu_Ngay: a.start_date || '', Den_Ngay: a.end_date || '',
        Nhom_Phu_Trach: a.team || a.lead || '', Tien_Do_Pct: a.progress || 0, Gio_Du_Kien: Number(a.budget_hours) > 0 ? a.budget_hours : '', Gio_Thuc_Te: a.actual_hours || 0
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(auditRows.length ? auditRows : [{ Ghi_Chu: 'Chưa có dữ liệu' }]), 'Cuoc_Kiem_Toan');

      const findingRows = (APP.findings || []).map((f) => ({
        Ma_KT: f.audit_code || f.audit_id || '', Tieu_De: f.title || '',
        Muc_Do: f.risk || f.severity || '', Trang_Thai: f.status || '',
        Tac_Dong_Tai_Chinh: f.financial_impact || 0, Rui_Ro_Con_Lai: f.residual_risk || '',
        Dieu_Kien: f.condition || '', Tieu_Chuan: f.criteria || '',
        Phan_Loai_NN: f.root_cause_cat || '', Nguyen_Nhan: f.cause || '', Hau_Qua: f.effect || '', Kien_Nghi: f.recommendation || '',
        Han_Khac_Phuc: f.due_date || '', Nguoi_Phu_Trach: f.owner || '',
        Ma_Bang_Chung: Array.isArray(f.doc_refs) ? f.doc_refs.join(', ') : (f.doc_refs || '')
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(findingRows.length ? findingRows : [{ Ghi_Chu: 'Chưa có dữ liệu' }]), 'Phat_Hien_5C');

      const riskRows = (APP.risk_universe || []).map((r) => ({
        Ma_Rui_Ro: r.code || r.id || '', Ten: r.title || r.name || '', Nhom: r.category || r.process || '',
        Kha_Nang: r.likelihood || '', Tac_Dong: r.impact || '',
        Diem_Von_Co: (Number(r.likelihood) || 0) * (Number(r.impact) || 0),
        Kiem_Soat: r.controls || '', Rui_Ro_Con_Lai: r.residual || ''
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(riskRows.length ? riskRows : [{ Ghi_Chu: 'Chưa có dữ liệu' }]), 'Rui_Ro_Register');

      const rcmRows = (APP.rcm || []).map((x) => ({
        Ma_KT: x.audit_id || '', Quy_Trinh: x.process || '', Rui_Ro: x.risk || '',
        Kiem_Soat: x.control || '', TOD: x.tod_result || '', TOE: x.toe_result || '', Ghi_Chu: x.note || ''
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rcmRows.length ? rcmRows : [{ Ghi_Chu: 'Chưa có dữ liệu' }]), 'RCM_Ma_Tran');

      const docRows = (APP.documents || []).map((d) => ({
        Ma_Chung_Tu: d.ev_ref || d.id || '', Loai: d.doc_type || '',
        So_Chung_Tu: (d.fields && d.fields.doc_number) || '', Ngay: (d.fields && d.fields.doc_date) || '',
        Don_Vi_NCC: (d.fields && d.fields.vendor) || '', MST: (d.fields && d.fields.tax_code) || '',
        Tong_Tien: (d.fields && d.fields.total) || 0, Nguoi_Duyet: (d.fields && d.fields.approver) || '',
        Chu_Ky: (d.fields && d.fields.has_signature) || '', SHA256_Hash: d.sha256 || ''
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(docRows.length ? docRows : [{ Ghi_Chu: 'Chưa có dữ liệu' }]), 'Chung_Tu_Hash');

      const caseRows = (APP.cases || []).map((c) => ({
        Ma_Vu_Viec: c.code || c.id || '', Tieu_De: c.title || '', Loai_Vu_Viec: c.type || '',
        Trang_Thai: c.status || '', Phu_Trach: c.owner || '', Ke_Hoach: c.plan || '', Bang_Chung: c.evidence || ''
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(caseRows.length ? caseRows : [{ Ghi_Chu: 'Chưa có dữ liệu' }]), 'Vu_Viec_Gian_Lan');

      if (typeof buildTraceMatrixRows === 'function') {
        const tmRows = buildTraceMatrixRows(null);
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(tmRows.length ? tmRows : [{ Ghi_Chu: 'Chưa có thủ tục kiểm toán nào' }]), 'Trace_Matrix');
      }

      const fname = `AuditPro_BaoCao_DaSheet_${todayISO()}.xlsx`;
      XLSX.writeFile(wb, fname);
      addLog('Xuất Excel đa sheet', fname, `Audits=${auditRows.length}, Findings=${findingRows.length}`);
      toast('Đã xuất báo cáo Excel (.xlsx) đa sheet', 'success');
    }

    async function exportSingleAuditBackup() {
      const sel = document.getElementById('singleAuditSelect');
      const aid = sel && sel.value;
      if (!aid) return toast('Chưa chọn cuộc kiểm toán để sao lưu', 'warn');
      const audit = (APP.audits || []).find((a) => a.id === aid);
      if (!audit) return toast('Không tìm thấy cuộc kiểm toán', 'error');

      const core = {
        app: 'AuditPro',
        backup_type: 'single_audit',
        version: '5.0',
        schema_version: typeof DATA_SCHEMA_VERSION !== 'undefined' ? DATA_SCHEMA_VERSION : 4,
        exported_at: new Date().toISOString(),
        data: {
          audits: [audit],
          findings: (APP.findings || []).filter((f) => f.audit_id === aid || f.audit_code === audit.code),
          documents: (APP.documents || []).filter((d) => d.audit_id === aid),
          reviews: (APP.reviews || []).filter((r) => r.audit_id === aid),
          samples: (APP.samples || []).filter((s) => s.audit_id === aid),
          rcm: (APP.rcm || []).filter((x) => x.audit_id === aid),
          procedures: (APP.procedures || []).filter((p) => p.audit_id === aid)
        }
      };
      const checksum = await computeSha256Hex(JSON.stringify(core.data));
      core.checksum_sha256 = checksum;

      const blob = new Blob([JSON.stringify(core, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const safeCode = String(audit.code || 'KT').replace(/[^a-zA-Z0-9_-]/g, '_');
      a.href = url;
      a.download = `AuditPro_HoSo_${safeCode}_${todayISO()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      await addLog('Sao lưu hồ sơ cuộc KT', `${audit.code || aid} • SHA-256: ${checksum.slice(0, 16)}...`, '');
      toast(`Đã xuất hồ sơ ${audit.code || aid} kèm mã SHA-256`, 'success');
    }

    async function verifyBackupFileChecksum(file) {
      if (!file) return;
      const box = document.getElementById('checksumResultBox');
      if (box) {
        box.classList.remove('hidden', 'alert-success', 'alert-danger', 'alert-warn');
        box.classList.add('alert-info');
        box.textContent = 'Đang kiểm tra tính toàn vẹn SHA-256...';
      }
      try {
        const text = await file.text();
        const obj = JSON.parse(text);
        if (obj.encrypted) {
          if (box) {
            box.classList.remove('alert-info');
            box.classList.add('alert-warn');
            box.innerHTML = '<strong>File sao lưu có mã hóa AES-256.</strong> Vui lòng nhập mật khẩu qua nút <em>Nhập JSON</em> để giải mã và xác minh.';
          }
          return;
        }
        if (!obj.data || typeof obj.data !== 'object') {
          throw new Error('Cấu trúc file sao lưu không hợp lệ (thiếu khối data).');
        }
        const computed = await computeSha256Hex(JSON.stringify(obj.data));
        if (!obj.checksum_sha256) {
          if (box) {
            box.classList.remove('alert-info');
            box.classList.add('alert-warn');
            box.innerHTML = `<strong>Bản sao lưu cũ (chưa gắn mã checksum).</strong> Cấu trúc JSON hợp lệ • Phiên bản: ${esc(obj.version || 'cũ')} • SHA-256 hiện tại: <code>${computed.slice(0, 20)}...</code>`;
          }
          return;
        }
        const ok = computed === obj.checksum_sha256;
        if (box) {
          box.classList.remove('alert-info');
          box.classList.add(ok ? 'alert-success' : 'alert-danger');
          box.innerHTML = ok
            ? `<strong>Toàn vẹn 100% (Khớp SHA-256).</strong> File <em>${esc(file.name)}</em> chưa bị chỉnh sửa • Mã: <code>${computed.slice(0, 20)}...</code>`
            : `<strong>Cảnh báo: Mã SHA-256 KHÔNG khớp!</strong> File <em>${esc(file.name)}</em> có thể đã bị chỉnh sửa hoặc lỗi truyền tải. Không nên khôi phục đè dữ liệu hiện tại.`;
        }
        toast(ok ? 'Xác minh SHA-256 hợp lệ' : 'Cảnh báo: Checksum không khớp!', ok ? 'success' : 'error');
      } catch (err) {
        if (box) {
          box.classList.remove('alert-info');
          box.classList.add('alert-danger');
          box.textContent = 'Không thể xác minh file: ' + (err.message || err);
        }
        toast('File sao lưu không hợp lệ', 'error');
      }
    }

    // Gói sao lưu đầy đủ v5.0: gồm toàn bộ 12 IndexedDB store + checksum SHA-256 (tuyệt đối KHÔNG chứa API key)
    const _prevExportBackupJson = typeof exportBackupJson === 'function' ? exportBackupJson : null;
    exportBackupJson = async function() {
      const passEl = document.getElementById('backupEncPass');
      const pass = (passEl && passEl.value || '').trim();
      const dataObj = {
        audits: APP.audits || [],
        findings: APP.findings || [],
        documents: APP.documents || [],
        logs: APP.logs || [],
        risk_universe: APP.risk_universe || [],
        annual_plan: APP.annual_plan || [],
        reviews: APP.reviews || [],
        samples: APP.samples || [],
        rcm: APP.rcm || [],
        procedures: APP.procedures || [],
        employees: APP.employees || [],
        cases: APP.cases || [],
        library: APP.library || []
      };
      const checksum = await computeSha256Hex(JSON.stringify(dataObj));
      const payload = {
        app: 'AuditPro',
        backup_type: 'full',
        version: '5.0',
        schema_version: typeof DATA_SCHEMA_VERSION !== 'undefined' ? DATA_SCHEMA_VERSION : 4,
        exported_at: new Date().toISOString(),
        checksum_sha256: checksum,
        prefs_safe: {
          provider: APP.prefs.provider, model: APP.prefs.model, ocrLang: APP.prefs.ocrLang,
          theme: APP.prefs.theme, maskSensitive: APP.prefs.maskSensitive, role: APP.prefs.role
        },
        data: dataObj
      };
      let outStr = JSON.stringify(payload, null, 2);
      let fileName = `AuditPro_FullBackup_v5_${todayISO()}.json`;
      let isEnc = false;
      if (pass && window.crypto && crypto.subtle && typeof encryptBackupPayload === 'function') {
        try {
          const enc = await encryptBackupPayload(outStr, pass);
          outStr = JSON.stringify(enc, null, 2);
          fileName = `AuditPro_FullBackup_v5_${todayISO()}.enc.json`;
          isEnc = true;
        } catch (err) {
          toast('Lỗi mã hóa sao lưu (file chưa được xuất): ' + (err && err.message ? err.message : String(err)), 'error');
          return;
        }
      } else if (pass && _prevExportBackupJson) {
        return _prevExportBackupJson();
      }
      const blob = new Blob([outStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      try { localStorage.setItem('auditpro_last_backup', new Date().toISOString()); } catch (e) {}
      await addLog(isEnc ? 'Sao lưu mã hóa AES-GCM v5.0' : 'Sao lưu toàn bộ v5.0', `13 store • SHA-256: ${checksum.slice(0, 16)}...`, '');
      toast(isEnc ? 'Đã xuất JSON mã hóa AES-GCM v5.0 kèm SHA-256' : 'Đã xuất JSON đầy đủ v5.0 kèm mã SHA-256', 'success');
    };

    // v8.7 Unified Restore (FIND-CRIT-01/02/03): hỗ trợ phẳng (v1-v3), lồng data (v5.0/v8.7), giải mã .enc.json và đủ 13/13 store
    const ALL_AUDITPRO_STORES = [
      'audits', 'findings', 'documents', 'logs', 'risk_universe',
      'annual_plan', 'reviews', 'samples', 'rcm', 'procedures',
      'employees', 'cases', 'library'
    ];
        function askPasswordModal(title, label) {
      return new Promise((resolve) => {
        if (typeof document === 'undefined' || !document.body) {
          return resolve((typeof prompt === 'function') ? prompt(label || title) : '');
        }
        const prev = document.getElementById('apPwdModal');
        if (prev) prev.remove();
        const wrap = document.createElement('div');
        wrap.id = 'apPwdModal';
        wrap.style.cssText = 'position:fixed;inset:0;z-index:10000;background:rgba(15,23,42,.72);display:flex;align-items:center;justify-content:center;padding:16px;';
        wrap.innerHTML = `<div style="background:#fff;color:#0f172a;border-radius:14px;max-width:380px;width:100%;padding:18px;box-shadow:0 20px 45px rgba(0,0,0,.35);font-family:inherit;">
          <div style="font-weight:700;font-size:15px;margin-bottom:8px;">${esc(title || 'Nhập mật khẩu')}</div>
          <div style="font-size:13px;color:#475569;margin-bottom:10px;">${esc(label || '')}</div>
          <input id="apPwdInput" type="password" autocomplete="current-password" placeholder="Mật khẩu..." style="width:100%;box-sizing:border-box;padding:10px 12px;border:1px solid #cbd5e1;border-radius:10px;font-size:14px;margin-bottom:14px;" />
          <div style="display:flex;gap:8px;justify-content:flex-end;">
            <button id="apPwdCancel" type="button" style="padding:8px 14px;border-radius:9px;border:1px solid #cbd5e1;background:#f8fafc;color:#0f172a;cursor:pointer;">Hủy</button>
            <button id="apPwdOk" type="button" style="padding:8px 14px;border-radius:9px;border:none;background:#2563eb;color:#fff;font-weight:600;cursor:pointer;">Xác nhận</button>
          </div>
        </div>`;
        document.body.appendChild(wrap);
        const inp = wrap.querySelector('#apPwdInput');
        const done = (val) => { wrap.remove(); resolve(val); };
        wrap.querySelector('#apPwdCancel').onclick = () => done('');
        wrap.querySelector('#apPwdOk').onclick = () => done(inp ? inp.value : '');
        if (inp) {
          inp.focus();
          inp.onkeydown = (e) => { if (e.key === 'Enter') done(inp.value); if (e.key === 'Escape') done(''); };
        }
      });
    }

importBackupJson = async function(file) {
      if (!file) return;
      if (file.size > 25 * 1024 * 1024) {
        return toast('File sao lưu vượt quá giới hạn an toàn 25MB.', 'error');
      }
      let raw;
      try {
        const text = await file.text();
        raw = JSON.parse(text);
        if (!raw || typeof raw !== 'object') throw new Error('Nội dung JSON không hợp lệ.');
        const hasDangerousKey = (root) => {
          const stack = [root];
          const seen = new WeakSet();
          while (stack.length) {
            const obj = stack.pop();
            if (!obj || typeof obj !== 'object' || seen.has(obj)) continue;
            seen.add(obj);
            for (const k of Object.keys(obj)) {
              if (k === '__proto__' || k === 'constructor' || k === 'prototype') return true;
              const val = obj[k];
              if (val && typeof val === 'object') stack.push(val);
            }
          }
          return false;
        };
        if (hasDangerousKey(raw)) {
          throw new Error('File JSON chứa khóa nguy hiểm (__proto__/constructor/prototype).');
        }
      } catch (err) {
        return toast('File sao lưu lỗi/không hợp lệ (dữ liệu hiện tại được giữ nguyên): ' + err.message, 'error');
      }

      // Hỗ trợ giải mã file .enc.json
      if (raw.encrypted === true && raw.salt && raw.iv && raw.data) {
        const pwd = (typeof askPasswordModal === 'function') ? await askPasswordModal('Giải mã sao lưu AES-GCM', 'Nhập mật khẩu giải mã file .enc.json:') : ((typeof prompt === 'function') ? prompt('File sao lưu đã mã hóa AES-GCM. Nhập mật khẩu giải mã:') : '');
        if (!pwd) return toast('Đã hủy giải mã file sao lưu.', 'warn');
        try {
          const plain = await decryptBackupPayload(raw, pwd);
          raw = JSON.parse(plain);
        } catch (err) {
          return toast('Sai mật khẩu hoặc file mã hóa bị hỏng.', 'error');
        }
      }

      // Hỗ trợ cả cấu trúc All-in-One (v9.30+), cấu trúc lồng raw.data (v5.0/v8.7) và cấu trúc phẳng cũ (v1-v3)
      const isAllInOne = raw.backup_type === 'all_in_one' && raw.bundle && typeof raw.bundle === 'object' && !Array.isArray(raw.bundle);
      const isNested = raw.data && typeof raw.data === 'object' && !Array.isArray(raw.data);
      const src = isAllInOne
        ? ((raw.bundle.audit && typeof raw.bundle.audit === 'object') ? raw.bundle.audit : (isNested ? raw.data : raw))
        : (isNested ? raw.data : raw);
      if (!Array.isArray(src.audits) || !Array.isArray(src.findings)) {
        return toast('File sao lưu lỗi/không hợp lệ (dữ liệu hiện tại được giữ nguyên): Thiếu cấu trúc audits/findings hợp lệ của AuditPro.', 'error');
      }

      // Kiểm tra chặt chẽ checksum SHA-256 (All-in-One băm toàn bộ raw.bundle; bản thường băm raw.data)
      let checksumWarn = '';
      if ((isAllInOne || isNested) && raw.checksum_sha256 && typeof computeSha256Hex === 'function') {
        const checksumTarget = isAllInOne ? raw.bundle : src;
        const actual = await computeSha256Hex(JSON.stringify(checksumTarget));
        if (actual !== raw.checksum_sha256) {
          return toast('Đã chặn khôi phục: mã kiểm tra SHA-256 không khớp (file sao lưu bị hỏng hoặc đã bị sửa đổi).', 'error');
        }
      }

      const fromVer = Number(raw.schema_version) || 1;
      const presentStores = ALL_AUDITPRO_STORES.filter((s) => Array.isArray(src[s]));
      // DATA-02: Kiểm tra hình dạng từng bản ghi khi khôi phục sao lưu
      function validateBackupRecordShape(store, rec) {
        if (!rec || typeof rec !== 'object' || Array.isArray(rec)) return false;
        if (typeof rec.id !== 'string' || !rec.id.trim() || rec.id.length > 160) return false;
        if (['__proto__', 'constructor', 'prototype'].includes(rec.id)) return false;
        const isStrOrUndef = (v) => v === undefined || v === null || typeof v === 'string';
        const isArrOrUndef = (v) => v === undefined || v === null || Array.isArray(v);
        const isNumOrUndef = (v) => v === undefined || v === null || (typeof v === 'number' && Number.isFinite(v));
        if (store === 'audits') return isStrOrUndef(rec.code) && isStrOrUndef(rec.name) && isArrOrUndef(rec.checklist);
        if (store === 'findings') return isStrOrUndef(rec.title) && isStrOrUndef(rec.risk) && isStrOrUndef(rec.status);
        if (store === 'documents') return isStrOrUndef(rec.doc_number) && isStrOrUndef(rec.vendor) && isNumOrUndef(rec.total);
        if (store === 'library') return isStrOrUndef(rec.code) && isStrOrUndef(rec.title) && isStrOrUndef(rec.notes);
        return true;
      }
      const mergeImport = async () => {
        const validByStore = {};
        let skippedLockedCount = 0;
        let skippedInvalidCount = 0;
        presentStores.forEach((store) => {
          const localLockedIds = new Set(
            (Array.isArray(APP[store]) ? APP[store] : [])
              .filter((x) => x && x.locked === true && x.id)
              .map((x) => String(x.id))
          );
          validByStore[store] = src[store].filter((rec) => {
            if (!rec || typeof rec !== 'object' || typeof rec.id !== 'string' || !rec.id.trim()) return false;
            if (!validateBackupRecordShape(store, rec)) {
              skippedInvalidCount++;
              return false;
            }
            if (localLockedIds.has(rec.id)) {
              skippedLockedCount++;
              return false;
            }
            return true;
          });
        });
        const applyMergedToMem = () => {
          presentStores.forEach((store) => {
            if (!Array.isArray(APP[store])) APP[store] = [];
            validByStore[store].forEach((rec) => {
              const idx = APP[store].findIndex((x) => x && x.id === rec.id);
              if (idx >= 0) APP[store][idx] = rec; else APP[store].push(rec);
            });
          });
        };
        try {
          // Single atomic multi-store IndexedDB transaction (rollback cả đĩa & bộ nhớ nếu bất kỳ bản ghi nào lỗi)
          if (APP.db && !APP.memMode && presentStores.length) {
            await new Promise((resolve, reject) => {
              const tx = APP.db.transaction(presentStores, 'readwrite');
              tx.oncomplete = () => resolve();
              tx.onerror = () => reject(tx.error || new Error('Lỗi transaction IndexedDB khi khôi phục.'));
              tx.onabort = () => reject(tx.error || new Error('Giao dịch khôi phục bị hủy (đã rollback toàn bộ).'));
              presentStores.forEach((store) => {
                const os = tx.objectStore(store);
                validByStore[store].forEach((rec) => os.put(rec));
              });
            });
          }
          applyMergedToMem();
          let aioRestoredParts = [];
          if (isAllInOne) {
            try {
              const acc = raw.bundle.accounting;
              if (acc && typeof acc === 'object' && ((acc.states && typeof acc.states === 'object') || (acc.state && typeof acc.state === 'object'))) {
                const wsIdRaw = typeof acc.activeWorkspaceId === 'string' && acc.activeWorkspaceId.trim() ? acc.activeWorkspaceId.trim() : 'default';
                const wsId = /^[a-zA-Z0-9_-]{1,48}$/.test(wsIdRaw) && !['__proto__','constructor','prototype'].includes(wsIdRaw) ? wsIdRaw : 'default';
                if (Array.isArray(acc.workspaces) && acc.workspaces.length > 0) {
                  localStorage.setItem('auditpro_acc_workspaces_v1', JSON.stringify(acc.workspaces));
                }
                let restoredWsCount = 0;
                if (acc.states && typeof acc.states === 'object') {
                  Object.keys(acc.states).forEach((k) => {
                    if (!/^[a-zA-Z0-9_-]{1,48}$/.test(k) || ['__proto__','constructor','prototype'].includes(k)) return;
                    const st = acc.states[k];
                    if (!st || typeof st !== 'object') return;
                    const kKey = k === 'default' ? 'auditpro_accounting_v1' : `auditpro_accounting_v1_ws_${k}`;
                    localStorage.setItem(kKey, JSON.stringify(st));
                    restoredWsCount++;
                  });
                } else if (acc.state && typeof acc.state === 'object') {
                  const wsKey = wsId === 'default' ? 'auditpro_accounting_v1' : `auditpro_accounting_v1_ws_${wsId}`;
                  localStorage.setItem(wsKey, JSON.stringify(acc.state));
                  restoredWsCount = 1;
                }
                localStorage.setItem('auditpro_acc_active_ws_v1', wsId);
                if (window.AccountingPro) {
                  if (typeof window.AccountingPro.loadState === 'function') window.AccountingPro.loadState();
                  if (typeof window.AccountingPro.render === 'function') window.AccountingPro.render();
                }
                aioRestoredParts.push(`Kế toán (${restoredWsCount} hồ sơ)`);
              }
              if (raw.bundle.smart_scan !== null && raw.bundle.smart_scan !== undefined) {
                const ssaVal = typeof raw.bundle.smart_scan === 'string' ? raw.bundle.smart_scan : JSON.stringify(raw.bundle.smart_scan);
                localStorage.setItem('auditpro_smart_scan_v1', ssaVal);
                aioRestoredParts.push('Smart Scan');
              }
            } catch (aioErr) {
              checksumWarn += ' • Lưu ý: lỗi khôi phục Kế toán/Smart Scan';
            }
          }
          const aioSuffix = aioRestoredParts.length ? ` + ${aioRestoredParts.join(' + ')}` : '';
          if (typeof migrateDataDefaults === 'function') migrateDataDefaults();
          await addLog(isAllInOne ? 'Khôi phục All-in-One v9.59' : 'Khôi phục/Gộp sao lưu v8.20', `Đã gộp nguyên tử ${presentStores.length}/13 store${aioSuffix} từ schema v${fromVer}${skippedLockedCount ? ` (bỏ qua ${skippedLockedCount} bản ghi đang khóa locked)` : ''}${skippedInvalidCount ? ` (loại ${skippedInvalidCount} bản ghi sai cấu trúc)` : ''}${checksumWarn}.`);
          renderAll();
          toast(`Đã khôi phục an toàn ${presentStores.length}/13 store${aioSuffix}${checksumWarn}`, checksumWarn ? 'warn' : 'success');
        } catch (err) {
          renderAll();
          toast('Khôi phục thất bại — đã rollback toàn bộ dữ liệu trên đĩa & bộ nhớ: ' + (err && err.message ? err.message : err), 'error');
        }
      };

      const aioConfirmHint = isAllInOne
        ? ` • Kèm ${raw.bundle.accounting && raw.bundle.accounting.state ? 'dữ liệu Kế toán' : 'không có Kế toán'} & ${raw.bundle.smart_scan ? 'hàng đợi Smart Scan' : 'không có Smart Scan'}`
        : '';
      openConfirm(
        isAllInOne ? 'Khôi phục sao lưu All-in-One (Kiểm toán + Kế toán + Smart Scan)' : 'Khôi phục sao lưu (Chế độ gộp đủ 13 store)',
        `Tìm thấy ${src.audits.length} cuộc KT, ${src.findings.length} phát hiện, ${(src.procedures || []).length} thủ tục, ${(src.rcm || []).length} RCM (${presentStores.length}/13 store)${aioConfirmHint}${checksumWarn}. Hệ thống sẽ GỘP theo ID mà không xóa dữ liệu hiện có. Tiếp tục?`,
        mergeImport
      );
    };

    // ==================== v6.0: PDF.JS READER, ZIP DOSSIER & SLA TRACKER ====================
    async function handlePdfImport(file) {
      if (!file) return;
      if (typeof pdfjsLib === 'undefined') {
        toast('Chưa tải được thư viện PDF.js (cần kết nối mạng lần đầu để cache).', 'warn');
        return;
      }
      pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js';
      const prog = document.getElementById('ocrProgressText');
      if (prog) prog.textContent = `Đang đọc file PDF: ${file.name}...`;
      toast(`Đang xử lý PDF: ${file.name}`, 'info');

      try {
        const buf = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise;
        const maxPages = Math.min(pdf.numPages, 10);
        let fullText = '';

        for (let i = 1; i <= maxPages; i++) {
          const page = await pdf.getPage(i);
          const tc = await page.getTextContent();
          const line = tc.items.map((it) => it.str || '').join(' ');
          fullText += `\n--- TRANG ${i} ---\n` + line;
        }

        // Nếu PDF có chữ gốc rõ ràng -> chuyển thẳng sang phân tích & chuẩn hóa chuẩn kiểm toán
        if (fullText.replace(/--- TRANG \d+ ---/g, '').trim().length >= 40) {
          let parsed = heuristicParseVietnamese(fullText);
          let sourceLabel = `PDF (${maxPages}/${pdf.numPages} trang)`;
          if (hasAnyAiKey()) {
            try {
              if (prog) prog.textContent = 'Đang dùng AI chuẩn hóa nội dung PDF theo chuẩn kiểm toán...';
              const pdfPrompt = `Bạn là Chuyên gia Kiểm toán nội bộ (chuẩn IIA). Từ văn bản PDF dưới đây, hãy trích xuất và chuẩn hóa thành dữ liệu kiểm toán. KHÔNG bịa số liệu nếu không có trong văn bản.
CHỈ trả về duy nhất JSON hợp lệ theo schema:
{
  "doc_type": "Hóa đơn" | "Phiếu chi" | "Hợp đồng" | "Biên bản" | "Phiếu nhập/xuất kho" | "Khác",
  "fields": {
    "doc_number": "", "doc_date": "YYYY-MM-DD hoặc rỗng", "vendor": "", "tax_code": "",
    "subtotal": 0, "vat": 0, "total": 0, "approver": "", "has_signature": "Không rõ"
  },
  "confidence": {
    "doc_type": 0.85, "doc_number": 0.8, "doc_date": 0.8, "vendor": 0.8,
    "tax_code": 0.8, "subtotal": 0.8, "vat": 0.8, "total": 0.85,
    "approver": 0.7, "has_signature": 0.5
  },
  "anomalies": ["Liệt kê các rủi ro/bất thường kiểm toán phát hiện được từ nội dung PDF"],
  "raw_text": "Tóm tắt nội dung chính và các điều khoản/số liệu trọng yếu của PDF"
}`;
              const rawJson = await callAI({
                system: pdfPrompt,
                userText: fullText.slice(0, 12000),
                imagesBase64: []
              });
              const aiParsed = parseAIJson(rawJson);
              if (aiParsed && aiParsed.fields) {
                parsed = aiParsed;
                sourceLabel = `PDF + AI Kiểm toán (${maxPages} tr.)`;
              }
            } catch (e) {
              console.warn('AI PDF parse lỗi, dùng heuristic:', e);
            }
          }
          parsed = enrichAuditAnomalies(parsed);
          applyExtractedResult(parsed, sourceLabel);
          if (prog) prog.textContent = `Đã đọc xong ${maxPages}/${pdf.numPages} trang PDF. Kiểm tra cảnh báo trước khi lưu.`;
          toast(`Đã trích xuất dữ liệu từ PDF (${maxPages} trang)`, 'success');
        } else {
          // PDF dạng ảnh scan -> render tối đa 3 trang đầu ra canvas rồi đẩy vào hàng đợi OCR/Vision
          const renderCount = Math.min(pdf.numPages, 3);
          for (let i = 1; i <= renderCount; i++) {
            const page = await pdf.getPage(i);
            const vp = page.getViewport({ scale: 1.8 });
            const c = document.createElement('canvas');
            c.width = vp.width;
            c.height = vp.height;
            await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
            const dataUrl = await compressCanvasToDataUrl(c, 1600, 0.85);
            addScanPage(dataUrl);
          }
          if (prog) prog.textContent = `PDF dạng ảnh scan: đã tách ${renderCount}/${pdf.numPages} trang vào khay quét. Hãy nhấn Nhận diện AI Vision hoặc OCR ngoại tuyến.`;
          toast(`Đã tách ${renderCount} trang ảnh từ PDF scan`, 'success');
        }
        await addLog('Nhập file PDF', `${file.name} (${pdf.numPages} trang)`, '');
      } catch (err) {
        if (prog) prog.textContent = 'Lỗi đọc file PDF: ' + (err.message || err);
        toast('Không đọc được file PDF: ' + (err.message || err), 'error');
      }
    }

    async function exportAuditDossierZip() {
      if (typeof JSZip === 'undefined') {
        toast('Chưa tải được thư viện JSZip. Vui lòng kết nối mạng lần đầu.', 'warn');
        return;
      }
      const sel = document.getElementById('singleAuditSelect');
      const aid = sel && sel.value;
      if (!aid) return toast('Chưa chọn cuộc kiểm toán để xuất gói ZIP', 'warn');
      const audit = (APP.audits || []).find((a) => a.id === aid);
      if (!audit) return toast('Không tìm thấy cuộc kiểm toán', 'error');

      toast('Đang đóng gói hồ sơ kiểm toán (.zip)...', 'info');
      const safeCode = String(audit.code || 'KT').replace(/[^a-zA-Z0-9_-]/g, '_');
      const findings = (APP.findings || []).filter((f) => f.audit_id === aid || f.audit_code === audit.code);
      const docs = (APP.documents || []).filter((d) => d.audit_id === aid);
      const rcmItems = (APP.rcm || []).filter((x) => x.audit_id === aid);
      const reviews = (APP.reviews || []).filter((r) => r.audit_id === aid);
      const samples = (APP.samples || []).filter((s) => s.audit_id === aid);
      const procedures = (APP.procedures || []).filter((p) => p.audit_id === aid);

      const zip = new JSZip();
      const manifestLines = [
        `AUDITPRO v6.0 — MANIFEST TOAN VEN HO SO KIEM TOAN`,
        `Ma cuoc kiem toan: ${audit.code || aid}`,
        `Tieu de: ${audit.name || audit.title || ''}`,
        `Don vi/Pham vi: ${audit.unit || audit.scope || ''}`,
        `Thoi gian xuat: ${new Date().toISOString()}`,
        `--------------------------------------------------`
      ];

      // 1. JSON data
      const dataObj = { audits: [audit], findings, documents: docs, rcm: rcmItems, reviews, samples, procedures };
      const jsonChecksum = await computeSha256Hex(JSON.stringify(dataObj));
      const jsonStr = JSON.stringify({
        app: 'AuditPro', backup_type: 'dossier_zip', version: '6.0',
        exported_at: new Date().toISOString(), checksum_sha256: jsonChecksum, data: dataObj
      }, null, 2);
      const jsonName = `data_${safeCode}.json`;
      zip.file(jsonName, jsonStr);
      manifestLines.push(`${jsonChecksum}  ${jsonName}`);

      // 2. Multi-sheet Excel (if SheetJS loaded)
      if (typeof XLSX !== 'undefined') {
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
          { Truong: 'Mã KT', Gia_Tri: audit.code || '' },
          { Truong: 'Tiêu đề', Gia_Tri: audit.name || audit.title || '' },
          { Truong: 'Đơn vị / Phạm vi', Gia_Tri: audit.unit || audit.scope || '' },
          { Truong: 'Trạng thái', Gia_Tri: audit.status || '' },
          { Truong: 'Từ ngày', Gia_Tri: audit.start_date || '' },
          { Truong: 'Đến ngày', Gia_Tri: audit.end_date || '' },
          { Truong: 'Số phát hiện', Gia_Tri: findings.length },
          { Truong: 'Số chứng từ', Gia_Tri: docs.length }
        ]), 'Tong_Quan');
        const fRows = findings.map((f) => ({
          Tieu_De: f.title || '', Muc_Do: f.risk || f.severity || '', Trang_Thai: f.status || '',
          Tac_Dong_TC: f.financial_impact || 0, Dieu_Kien: f.condition || '',
          Tieu_Chuan: f.criteria || '', Nguyen_Nhan: f.cause || '', Hau_Qua: f.effect || '',
          Kien_Nghi: f.recommendation || '', Han_Khac_Phuc: f.due_date || '', Nguoi_Phu_Trach: f.owner || ''
        }));
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(fRows.length ? fRows : [{ Ghi_Chu: 'Không có phát hiện' }]), 'Phat_Hien_5C');
        const rRows = rcmItems.map((x) => ({ Quy_Trinh: x.process || '', Rui_Ro: x.risk || '', Kiem_Soat: x.control || '', TOD: x.tod_result || '', TOE: x.toe_result || '' }));
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rRows.length ? rRows : [{ Ghi_Chu: 'Không có RCM' }]), 'RCM');
        const dRows = docs.map((d) => ({ Ma_EV: d.ev_ref || d.id || '', Loai: d.doc_type || '', So_CT: (d.fields && d.fields.doc_number) || '', Ngay: (d.fields && d.fields.doc_date) || '', NCC: (d.fields && d.fields.vendor) || '', Tong_Tien: (d.fields && d.fields.total) || 0, SHA256: d.sha256 || '' }));
        XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(dRows.length ? dRows : [{ Ghi_Chu: 'Không có chứng từ' }]), 'Chung_Tu_Hash');
        if (typeof buildTraceMatrixRows === 'function') {
          const tmRows = buildTraceMatrixRows(aid);
          XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(tmRows.length ? tmRows : [{ Ghi_Chu: 'Không có thủ tục' }]), 'Trace_Matrix');
        }
        const xlsxArr = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
        const xlsxName = `HoSo_KiemToan_${safeCode}.xlsx`;
        zip.file(xlsxName, xlsxArr);
        manifestLines.push(`(binary-xlsx)  ${xlsxName}`);
      }

      // 3. Clean printable HTML Summary Report
      const reportHtml = `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>Báo cáo ${esc(audit.code || '')}</title>
<style>body{font-family:system-ui,Arial,sans-serif;max-width:860px;margin:24px auto;padding:0 16px;color:#0f172a;line-height:1.5}h1{border-bottom:2px solid #0f294a;padding-bottom:8px;color:#0f294a}table{width:100%;border-collapse:collapse;margin:14px 0}th,td{border:1px solid #cbd5e1;padding:7px 9px;font-size:13px;text-align:left;vertical-align:top}th{background:#f1f5f9}.muted{color:#64748b;font-size:12px}</style></head><body>
<h1>Báo cáo Tổng hợp Kiểm toán — ${esc(audit.code || '')}</h1>
<p><strong>Cuộc kiểm toán:</strong> ${esc(audit.name || audit.title || '')}<br><strong>Đơn vị / Phạm vi:</strong> ${esc(audit.unit || audit.scope || '')} | <strong>Trạng thái:</strong> ${esc(audit.status || '')}<br><strong>Thời gian:</strong> ${esc(audit.start_date || '')} → ${esc(audit.end_date || '')}</p>
<h2>Phát hiện &amp; Kiến nghị 5C (${findings.length})</h2>
${findings.length ? `<table><tr><th>#</th><th>Tiêu đề</th><th>Mức độ</th><th>Trạng thái</th><th>Hạn khắc phục</th><th>Kiến nghị</th></tr>${findings.map((f, i) => `<tr><td>${i+1}</td><td>${esc(f.title||'')}</td><td>${esc(f.risk||f.severity||'')}</td><td>${esc(f.status||'')}</td><td>${esc(f.due_date||'')}</td><td>${esc(f.recommendation||'')}</td></tr>`).join('')}</table>` : '<p class="muted">Chưa ghi nhận phát hiện.</p>'}
<h2>Chứng từ bằng chứng (${docs.length})</h2>
${docs.length ? `<table><tr><th>Mã</th><th>Loại</th><th>Số CT</th><th>Ngày</th><th>NCC</th><th>Tổng tiền</th><th>SHA-256</th></tr>${docs.map((d) => `<tr><td>${esc(d.ev_ref||d.id||'')}</td><td>${esc(d.doc_type||'')}</td><td>${esc((d.fields&&d.fields.doc_number)||'')}</td><td>${esc((d.fields&&d.fields.doc_date)||'')}</td><td>${esc((d.fields&&d.fields.vendor)||'')}</td><td>${Number((d.fields&&d.fields.total)||0).toLocaleString('vi-VN')}</td><td style="font-size:10px;word-break:break-all">${esc((d.sha256||'').slice(0,24))}...</td></tr>`).join('')}</table>` : '<p class="muted">Chưa có chứng từ gắn kèm.</p>'}
<p class="muted">Xuất tự động từ AuditPro v6.0 lúc ${new Date().toLocaleString('vi-VN')} • Checksum data JSON: ${jsonChecksum}</p>
</body></html>`;
      const htmlName = `BaoCao_TongQuan_${safeCode}.html`;
      zip.file(htmlName, reportHtml);
      manifestLines.push(`${await computeSha256Hex(reportHtml)}  ${htmlName}`);

      // 4. Evidence images folder (bang_chung/)
      const evFolder = zip.folder('bang_chung');
      let imgCount = 0;
      for (let i = 0; i < docs.length; i++) {
        const d = docs[i];
        const pages = Array.isArray(d.images) ? d.images : (d.image ? [d.image] : []);
        const ref = String(d.ev_ref || d.id || `EV_${i+1}`).replace(/[^a-zA-Z0-9_-]/g, '_');
        for (let p = 0; p < pages.length; p++) {
          const dataUrl = pages[p];
          const m = typeof dataUrl === 'string' && dataUrl.match(/^data:image\/([a-zA-Z0-9+]+);base64,(.+)$/);
          if (!m) continue;
          const ext = m[1] === 'png' ? 'png' : 'jpg';
          const fname = `${ref}_p${p+1}.${ext}`;
          evFolder.file(fname, m[2], { base64: true });
          manifestLines.push(`(image)  bang_chung/${fname}`);
          imgCount++;
        }
      }

      // 5. Immutable manifest file
      zip.file('manifest_sha256.txt', manifestLines.join('\n'));

      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `AuditPro_HoSo_${safeCode}_${todayISO()}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      await addLog('Xuất gói ZIP hồ sơ', `${audit.code || aid} • ${findings.length} phát hiện • ${imgCount} ảnh`, '');
      toast(`Đã xuất gói ZIP ${safeCode} (${imgCount} ảnh bằng chứng)`, 'success');
    }

    function computeSlaBuckets() {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const open = (APP.findings || []).filter((f) => f.status !== 'Đã đóng' && f.status !== 'Đã khắc phục' && f.status !== 'Hoàn thành');
      const overdue = [], dueSoon = [], onTrack = [], noDue = [];
      open.forEach((f) => {
        const _dm = String(f.due_date || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
        const _dt = _dm ? new Date(Number(_dm[1]), Number(_dm[2]) - 1, Number(_dm[3])) : null;
        const _dtOk = !!(_dt && _dt.getFullYear() === Number(_dm[1]) && _dt.getMonth() === Number(_dm[2]) - 1 && _dt.getDate() === Number(_dm[3]));
        if (!_dtOk) {
          noDue.push(Object.assign({ _days: null }, f));
          return;
        }
        const dt = new Date(f.due_date + 'T00:00:00');
        const diff = Math.round((dt - today) / 86400000);
        const item = Object.assign({ _days: diff }, f);
        if (diff < 0) overdue.push(item);
        else if (diff <= 7) dueSoon.push(item);
        else onTrack.push(item);
      });
      overdue.sort((a, b) => a._days - b._days);
      dueSoon.sort((a, b) => a._days - b._days);
      return { overdue, dueSoon, onTrack, noDue, totalOpen: open.length };
    }

    function renderSlaTracker() {
      const grid = document.getElementById('slaSummaryGrid');
      const list = document.getElementById('slaUrgentList');
      if (!grid || !list) return;
      const b = computeSlaBuckets();
      const box = (label, count, color, bg) =>
        `<div style="background:${bg}; border:1px solid ${color}40; border-radius:10px; padding:9px 10px;">
          <div style="font-size:20px; font-weight:800; color:${color}; line-height:1.1;">${count}</div>
          <div class="text-xs" style="color:var(--text-soft); margin-top:2px;">${label}</div>
        </div>`;
      grid.innerHTML =
        box('Quá hạn', b.overdue.length, '#dc2626', 'rgba(220,38,38,0.08)') +
        box('Sắp đến hạn (≤7 ngày)', b.dueSoon.length, '#d97706', 'rgba(217,119,6,0.09)') +
        box('Trong hạn', b.onTrack.length, '#059669', 'rgba(5,150,105,0.08)') +
        box('Chưa gán hạn', b.noDue.length, '#64748b', 'rgba(100,116,116,0.08)');

      const urgent = [...b.overdue, ...b.dueSoon].slice(0, 6);
      if (!urgent.length) {
        list.innerHTML = '<span class="text-muted">Không có kiến nghị quá hạn hoặc sắp đến hạn trong 7 ngày tới.</span>';
        return;
      }
      list.innerHTML = `<div style="font-weight:700; margin-bottom:4px;">Ưu tiên đôn đốc (${urgent.length}):</div>` +
        urgent.map((f) => {
          const badge = f._days < 0
            ? `<strong style="color:#dc2626;">Trễ ${Math.abs(f._days)} ngày</strong>`
            : `<strong style="color:#d97706;">Còn ${f._days} ngày</strong>`;
          return `<div style="padding:5px 0; border-bottom:1px dashed var(--border); display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap;">
            <span>${esc((f.title || 'Kiến nghị').slice(0, 56))} <span class="text-muted">(${esc(f.owner || 'Chưa giao')})</span></span>
            <span>${badge}</span>
          </div>`;
        }).join('');
    }

    function exportSlaFollowupExcel() {
      if (typeof XLSX === 'undefined') {
        toast('Chưa tải được thư viện Excel (SheetJS).', 'warn');
        return;
      }
      const b = computeSlaBuckets();
      const all = [...b.overdue, ...b.dueSoon, ...b.onTrack, ...b.noDue];
      const rows = all.map((f) => ({
        Tinh_Trang_SLA: f._days === null ? 'Chưa gán hạn' : (f._days < 0 ? `Quá hạn (${Math.abs(f._days)} ngày)` : (f._days <= 7 ? `Sắp đến hạn (còn ${f._days} ngày)` : `Trong hạn (còn ${f._days} ngày)`)),
        Ma_KT: f.audit_code || f.audit_id || '',
        Tieu_De_Phat_Hien: f.title || '',
        Muc_Do: f.risk || f.severity || '',
        Trang_Thai: f.status || '',
        Han_Khac_Phuc: f.due_date || '',
        Nguoi_Phu_Trach: f.owner || '',
        Kien_Nghi: f.recommendation || ''
      }));
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.length ? rows : [{ Ghi_Chu: 'Không có kiến nghị đang mở' }]), 'SLA_Nhac_Viec');
      XLSX.writeFile(wb, `AuditPro_SLA_FollowUp_${todayISO()}.xlsx`);
      toast('Đã xuất Agenda đôn đốc SLA (.xlsx)', 'success');
    }

