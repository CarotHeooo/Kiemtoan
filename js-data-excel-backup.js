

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

      const reviewed = AuditEvidence.current(APP.findings||[],APP.documents);
      const sumRows = [
        { Chi_Tieu: 'Phiên bản AuditPro', Gia_Tri: 'v9.75' },
        { Chi_Tieu: 'Ngày xuất báo cáo', Gia_Tri: new Date().toLocaleString('vi-VN') },
        { Chi_Tieu: 'Tổng số cuộc kiểm toán', Gia_Tri: (APP.audits || []).length },
        { Chi_Tieu: 'Tổng số phát hiện 5C', Gia_Tri: (APP.findings || []).length },
        { Chi_Tieu: 'Phát hiện Nghiêm trọng/Cao', Gia_Tri: (APP.findings || []).filter((f) => (f.risk === 'Cao' || f.risk === 'Nghiêm trọng' || f.severity === 'Cao' || f.severity === 'Nghiêm trọng')).length },
        { Chi_Tieu: 'Kiến nghị chưa hoàn thành', Gia_Tri: reviewed.filter((f) => f.status !== 'Đã đóng' && f.status !== 'Hoàn thành').length },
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

      const findingRows = reviewed.map((f) => ({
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
        So_Chung_Tu: d.doc_number || (d.fields && d.fields.doc_number) || '', Ngay: d.doc_date || (d.fields && d.fields.doc_date) || '',
        Don_Vi_NCC: d.vendor || (d.fields && d.fields.vendor) || '', MST: d.tax_code || (d.fields && d.fields.tax_code) || '',
        Truoc_Thue: Number(d.subtotal) || 0, VAT: Number(d.vat) || 0,
        Tong_Tien: Number(d.total) || (d.fields && d.fields.total) || 0, Nguoi_Duyet: d.approver || (d.fields && d.fields.approver) || '',
        Chu_Ky: d.has_signature || (d.fields && d.fields.has_signature) || '', SHA256_Hash: d.sha256 || d.image_hash || ''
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

      const originals = AuditEvidence.scopedFindings(audit,APP.audits,APP.findings||[]);
      if(!originals)return toast('Trùng mã hồ sơ. Gắn lại phát hiện cũ với đúng cuộc kiểm toán trước khi xuất.', 'error');
      const core = {
        app: 'AuditPro',
        backup_type: 'single_audit',
        version: '5.0',
        schema_version: typeof DATA_SCHEMA_VERSION !== 'undefined' ? DATA_SCHEMA_VERSION : 4,
        exported_at: new Date().toISOString(),
        data: {
          audits: [audit],
          findings: originals,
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
        if(file.size>50*1024*1024)throw Error('Tệp quá 50 MB.');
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
        const target=obj.backup_type==='all_in_one'?obj.bundle:obj.data;
        if(!target||!window.crypto?.subtle)throw Error('Không thể kiểm tra SHA-256.');
        const computed = await computeSha256Hex(JSON.stringify(target));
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
            ? `<strong>Khớp SHA-256 của khối dữ liệu.</strong> File <em>${esc(file.name)}</em> • Mã: <code>${computed.slice(0, 20)}...</code>`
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
      try { localStorage.setItem('auditpro_last_backup_v1', new Date().toISOString()); } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-data-excel-backup]', e && e.message ? e.message : e); }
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

    // Stage the local records first. Roll them back if the audit transaction aborts.
    async function prepareCombinedRestore(bundle, aioRestoredParts) {
      const changes=new Map(), applied=[];
      const stage=(k,v)=>changes.set(k,{before:localStorage.getItem(k),after:v});
      const acc=bundle.accounting, scanKey='auditpro_smart_scan_v1';
      const validId=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,48}$/.test(id)&&!['__proto__','constructor','prototype'].includes(id);
      if(acc!=null){
        const id=acc.activeWorkspaceId??'default';
        let states, restoredWsCount=0;
        if (acc.states && typeof acc.states === 'object') {
          states=acc.states;
        }else if(acc.states==null){
          states={[id]:acc.state};
        }else throw Error('Danh sách sổ không hợp lệ.');
        if(!validId(id)||!Object.hasOwn(states,id)||Array.isArray(states))throw Error('Thiếu sổ công ty đang mở.');
        const tombKey='auditpro_acc_ws_tombstones_v1';
        const tombs=JSON.parse(localStorage.getItem(tombKey)||'{}');
        for(const k of Object.keys(states))delete tombs[k];
        stage(tombKey,JSON.stringify(tombs));
        const key='auditpro_acc_workspaces_v1';
        const local=JSON.parse(localStorage.getItem(key)||'[]');
        const ws=new Map(local.map(w=>[w.id,w]));
        for(const w of acc.workspaces||[]){
          if(!validId(w?.id))throw Error('Mã công ty không hợp lệ.');
          if(Object.hasOwn(states,w.id))ws.set(w.id,w);
        }
        for(const [k,st] of Object.entries(states)){
          if(!validId(k)||!st||!Array.isArray(st.accounts)||!Array.isArray(st.journalEntries))throw Error('Sổ không hợp lệ.');
          const check=window.AccountingPro.importJsonBackup({data:st},{allowMissingChecksum:true,validateOnly:true});
          if(!check.ok)throw Error(check.error);
          const ledger='auditpro_accounting_v1'+(k==='default'?'':'_ws_'+k);
          const previous=localStorage.getItem(ledger);
          if(previous&&previous!==JSON.stringify(st)){
            const old=JSON.parse(previous);
            if(old.taxCode&&old.taxCode!==st.taxCode)throw Error('Khác MST công ty '+k);
            stage(ledger+'_pre_import_backup',previous);
          }
          stage(ledger,JSON.stringify(st));
          restoredWsCount++;
          if(!ws.has(k))ws.set(k,{id:k,name:k});
        }
        stage(key,JSON.stringify([...ws.values()]));
        stage('auditpro_acc_active_ws_v1',id);
        aioRestoredParts.push(`Kế toán (${restoredWsCount} hồ sơ)`);
      }
      let undoFiles;
      if(bundle.smart_scan==null&&bundle.smart_scan_evidence?.length)throw Error('Có ảnh nhưng thiếu hồ sơ Smart Scan.');
      if(bundle.smart_scan!=null){
        const inc=typeof bundle.smart_scan==='string'?JSON.parse(bundle.smart_scan):bundle.smart_scan;
        const cur=JSON.parse(localStorage.getItem(scanKey)||'{"records":[]}');
        if(!Array.isArray(inc.records)||!Array.isArray(cur.records))throw Error('Sai định dạng Smart Scan.');
        const map=new Map(cur.records.map(r=>[r.id,r])), seen=new Set();
        for(const r of inc.records){
          if(!r?.id||seen.has(r.id)||r.pages&&!Array.isArray(r.pages))throw Error('Hồ sơ quét thiếu mã hoặc trùng.');
          const old=map.get(r.id);
          if(old && (old.fileHash!==r.fileHash||old.profileId!==r.profileId||old.linkedJournalId&&!r.linkedJournalId))
            throw Error('Xung đột hồ sơ '+r.id);
          seen.add(r.id);map.set(r.id,r);
        }
        const now=new Date().toISOString();
        const logs=new Map([...(inc.auditLog||[]),...(cur.auditLog||[])].map(l=>[l.id,l]));
        const settings={...inc.settings,...cur.settings,allowExternalAI:cur.settings?.allowExternalAI===true};
        stage(scanKey,JSON.stringify({...cur,...inc,settings,records:[...map.values()],auditLog:[...logs.values()],updated_at:now}));
        stage('auditpro_smart_scan_updated_at',now);
        undoFiles=await window.SmartScanAccounting.scanEvidence(inc.records,bundle.smart_scan_evidence??[]);
        aioRestoredParts.push('Smart Scan ('+seen.size+' hồ sơ)');
      }
      async function rollback(){
        let failed=false;
        for(const k of applied.reverse()){
          const {before,after}=changes.get(k);
          try{
            if(localStorage.getItem(k)!==after){failed=true;continue;}
            if(before===null)localStorage.removeItem(k);else localStorage.setItem(k,before);
          }catch(e){failed=true;}
        }
        if(!failed&&undoFiles)await undoFiles();
        if(failed)throw Error('Hoàn tác chưa đủ. CẦN XÁC NHẬN.');
      }
      try{
        for(const [k,{before,after}] of changes){
          if(localStorage.getItem(k)!==before)throw Error('Dữ liệu thay đổi trong lúc khôi phục.');
          if(before===after)continue;
          localStorage.setItem(k,after);applied.push(k);
        }
      }catch(e){await rollback();throw e;}
      return rollback;
    }

importBackupJson = async function(file) {
      if (!file) return;
      if (file.size > 50 * 1024 * 1024) {
        return toast('File sao lưu vượt quá giới hạn an toàn 50MB.', 'error');
      }
      let raw,hasDangerousKey;
      try {
        if(file.size>50*1024*1024)throw Error('Tệp quá 50 MB.');
        const text = await file.text();
        raw = JSON.parse(text);
        if (!raw || typeof raw !== 'object') throw new Error('Nội dung JSON không hợp lệ.');
        hasDangerousKey = (root) => {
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
          if(!raw||hasDangerousKey(raw))throw Error('Sai định dạng.');
        } catch (err) {
          return toast('Sai mật khẩu hoặc file mã hóa bị hỏng.', 'error');
        }
      }

      // Hỗ trợ cả cấu trúc All-in-One (v9.30+), cấu trúc lồng raw.data (v5.0/v8.7) và cấu trúc phẳng cũ (v1-v3)
      const isAllInOne = raw.backup_type === 'all_in_one' && raw.bundle && typeof raw.bundle === 'object' && !Array.isArray(raw.bundle);
      if(raw.backup_type==='all_in_one'&&(!isAllInOne||!raw.bundle.audit||!raw.checksum_sha256||!window.crypto?.subtle))
        return toast('Thiếu dữ liệu hoặc không xác minh được gói All-in-One.','error');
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
            if (!rec || typeof rec !== 'object' || typeof rec.id !== 'string' || !rec.id.trim()){ skippedInvalidCount++;return false; }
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
        let rollback,committed=false;
        const aioRestoredParts=[];
        try {
          if(isAllInOne&&skippedInvalidCount)throw Error('Có bản ghi kiểm toán sai cấu trúc. Chưa nhập.');
          if(isAllInOne&&(!APP.db||APP.memMode))throw Error('Kho kiểm toán chưa sẵn sàng để lưu lâu dài.');
          if(isAllInOne)rollback=await prepareCombinedRestore(raw.bundle,aioRestoredParts);
          // Single atomic multi-store IndexedDB transaction (rollback cả đĩa & bộ nhớ nếu bất kỳ bản ghi nào lỗi)
          if (APP.db && !APP.memMode && presentStores.length) {
            await new Promise((resolve, reject) => {
              const tx = APP.db.transaction(presentStores, 'readwrite');
              tx.oncomplete = () => resolve();
              tx.onerror = () => reject(tx.error || new Error('Lỗi transaction IndexedDB khi khôi phục.'));
              tx.onabort = () => reject(tx.error || new Error('Giao dịch khôi phục bị hủy (đã rollback toàn bộ).'));
              try { presentStores.forEach((store) => {
                const os = tx.objectStore(store);
                validByStore[store].forEach((rec) => os.put(rec));
              }); }catch(e){tx.abort();reject(e);}
            });
          }
          committed=true;
          applyMergedToMem();
          if(isAllInOne){
            if(raw.bundle.accounting)window.AccountingPro.loadState();
            if(raw.bundle.smart_scan)window.SmartScanAccounting.loadStore();
            window.AccountingPro?.render?.();
          }
          const aioSuffix = aioRestoredParts.length ? ` + ${aioRestoredParts.join(' + ')}` : '';
          if (typeof migrateDataDefaults === 'function') migrateDataDefaults();
          await addLog(isAllInOne ? 'Khôi phục All-in-One v9.73' : 'Khôi phục/Gộp sao lưu v8.20', `Đã gộp nguyên tử ${presentStores.length}/13 store${aioSuffix} từ schema v${fromVer}${skippedLockedCount ? ` (bỏ qua ${skippedLockedCount} bản ghi đang khóa locked)` : ''}${skippedInvalidCount ? ` (loại ${skippedInvalidCount} bản ghi sai cấu trúc)` : ''}${checksumWarn}.`);
          renderAll();
          toast(`Đã nhập ${presentStores.length}/13 store${aioSuffix}${checksumWarn}`, checksumWarn ? 'warn' : 'success');
        } catch (err) {
          if(committed)return toast('Đã ghi dữ liệu. Tải lại để kiểm tra. '+err.message,'warn');
          try{if(rollback)await rollback();}
          catch(e){return toast('CẦN XÁC NHẬN · '+e.message,'error');}
          toast('Khôi phục thất bại · '+err.message,'error');
        }
      };

      const aioConfirmHint = isAllInOne
        ? ` • Kèm ${raw.bundle.accounting ? 'thay thế sổ Kế toán trùng mã công ty, lưu bản trước khi nhập' : 'không có Kế toán'} & ${raw.bundle.smart_scan ? 'hàng đợi Smart Scan' : 'không có Smart Scan'}`
        : '';
      openConfirm(
        isAllInOne ? 'Khôi phục sao lưu All-in-One (Kiểm toán + Kế toán + Smart Scan)' : 'Khôi phục sao lưu (Chế độ gộp đủ 13 store)',
        `Tìm thấy ${src.audits.length} cuộc KT, ${src.findings.length} phát hiện, ${(src.procedures || []).length} thủ tục, ${(src.rcm || []).length} RCM (${presentStores.length}/13 store)${aioConfirmHint}${checksumWarn}. Kiểm toán và Smart Scan gộp theo ID, bản nhập thay thế bản trùng. Tiếp tục?`,
        mergeImport
      );
    };
