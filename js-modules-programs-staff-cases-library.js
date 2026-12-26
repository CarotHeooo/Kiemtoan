

    /* ============================================================
     * AuditPro v4.0 — Complete 14-Module Consumer Finance Workbench
     * ============================================================ */

    const AUDIT_PROGRAM_TEMPLATES = [
      { code: 'P-01', name: 'Kiểm toán cấp tín dụng', procs: ['Đối chiếu điều kiện cấp tín dụng với hồ sơ khách hàng', 'Kiểm tra hạn mức tín dụng và phân quyền phê duyệt', 'Rà soát tỷ lệ hồ sơ ngoại lệ (exception)'] },
      { code: 'P-02', name: 'Kiểm toán thẩm định', procs: ['Xác minh cuộc gọi thẩm định & nguồn thu nhập', 'Kiểm tra trùng số điện thoại / thông tin định danh', 'Đánh giá thời gian xử lý bất thường (quá nhanh)'] },
      { code: 'P-03', name: 'Kiểm toán phê duyệt', procs: ['Kiểm tra tỷ lệ phê duyệt cao bất thường theo nhân viên', 'Đối chiếu tuân thủ ma trận thẩm quyền phê duyệt', 'Kiểm tra hồ sơ được duyệt lại sau khi từ chối'] },
      { code: 'P-04', name: 'Kiểm toán giải ngân', procs: ['Đối chiếu lệnh giải ngân với hợp đồng vay', 'Kiểm tra trùng tài khoản ngân hàng nhận giải ngân', 'Rà soát chênh lệch số tiền giải ngân và phí'] },
      { code: 'P-05', name: 'Kiểm toán quản lý khoản vay', procs: ['Đối chiếu lịch trả nợ và cách tính lãi/phí', 'Kiểm tra các bút toán điều chỉnh thủ công khoản vay', 'Rà soát phân loại nợ và trích lập dự phòng'] },
      { code: 'P-06', name: 'Kiểm toán thu hồi nợ', procs: ['Đối chiếu tiền thu với hạch toán hệ thống', 'Kiểm tra thanh toán chưa cập nhật / độ trễ bất thường', 'Rà soát tuân thủ quy chuẩn ứng xử thu hồi nợ'] },
      { code: 'P-07', name: 'Kiểm toán kinh doanh', procs: ['Rà soát hồ sơ tập trung theo một nhân viên / điểm bán', 'Kiểm tra chỉ tiêu KPI và hủy hồ sơ sau giải ngân', 'Đối chiếu hồ sơ khách hàng với xác nhận thực tế'] },
      { code: 'P-08', name: 'Kiểm toán hoa hồng và thưởng', procs: ['Tính lại hoa hồng theo chính sách hiện hành', 'Kiểm tra thu hồi hoa hồng (clawback) với nợ xấu sớm', 'Phát hiện trùng tài khoản nhận hoa hồng'] },
      { code: 'P-09', name: 'Kiểm toán tài chính', procs: ['Đối chiếu số dư ngân hàng và nguồn vốn', 'Phân tích biến động chi phí đột biến theo tháng', 'Rà soát giao dịch bên liên quan'] },
      { code: 'P-10', name: 'Kiểm toán kế toán', procs: ['Kiểm tra bút toán thủ công cuối kỳ và ngày nghỉ', 'Đối chiếu sổ cái với báo cáo tài chính', 'Rà soát chứng từ kế toán thiếu phê duyệt'] },
      { code: 'P-11', name: 'Kiểm toán CNTT', procs: ['Rà soát tài khoản quyền quản trị (Admin/DBA)', 'Kiểm tra quy trình quản lý thay đổi (Change Management)', 'Xác minh biên bản kiểm thử khôi phục sao lưu'] },
      { code: 'P-12', name: 'Kiểm toán an toàn thông tin', procs: ['Đối chiếu danh sách nghỉ việc với tài khoản còn hiệu lực', 'Kiểm tra mã hóa và kiểm soát trích xuất dữ liệu khách hàng', 'Rà soát nhật ký truy cập bất thường'] },
      { code: 'P-13', name: 'Kiểm toán nhân sự', procs: ['Kiểm tra trùng số tài khoản nhận lương', 'Đối chiếu chấm công với bảng lương thực chi', 'Rà soát hồ sơ tuyển dụng và xung đột lợi ích'] },
      { code: 'P-14', name: 'Kiểm toán mua sắm', procs: ['Kiểm tra báo giá cạnh tranh và phê duyệt hạn mức', 'Phát hiện chia nhỏ giao dịch trong 7–30 ngày', 'Đối chiếu 3 bên PO – Biên bản nghiệm thu – Hóa đơn'] },
      { code: 'P-15', name: 'Kiểm toán đối tác', procs: ['Kiểm tra năng lực pháp lý và SLA của đối tác', 'Đối chiếu hóa đơn dịch vụ với khối lượng thực tế', 'Rà soát dấu hiệu xung đột lợi ích nhân sự nội bộ'] },
      { code: 'P-16', name: 'Kiểm toán tuân thủ', procs: ['Rà soát tuân thủ quy định bảo vệ quyền lợi người tiêu dùng', 'Kiểm tra quy trình phòng chống rửa tiền (AML/KYC)', 'Đánh giá bảo vệ dữ liệu cá nhân theo quy định hiện hành'] },
      { code: 'P-17', name: 'Kiểm toán chăm sóc khách hàng', procs: ['Phân tích khiếu nại lặp lại và thời gian xử lý', 'Đối chiếu ghi âm tổng đài với kết quả giải quyết', 'Rà soát dấu hiệu phí ẩn hoặc tư vấn chưa rõ ràng'] },
      { code: 'P-18', name: 'Kiểm toán phòng chống gian lận', procs: ['Chạy phân tích Benford và trùng lặp trên toàn tổng thể', 'Kiểm tra các trường hợp dữ liệu hồ sơ bị sửa sau phê duyệt', 'Xây dựng giả thuyết xác minh và bảo toàn chuỗi bằng chứng'] }
    ];

    // Extend switchTab for new v4 views
    const _v3SwitchTab = switchTab;
    switchTab = function(tabName) {
      if (['programs', 'staff', 'cases', 'library', 'guide'].includes(tabName)) {
        document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
        document.getElementById('view-' + tabName).classList.add('active');
        document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === 'more'));
        window.scrollTo({ top: 0, behavior: 'instant' });
        if (tabName === 'programs') renderProgramLibrary();
        if (tabName === 'staff') renderStaffView();
        if (tabName === 'cases') renderCasesView();
        if (tabName === 'library') renderLibraryView();
        if (tabName === 'guide' && typeof renderGuide === 'function') renderGuide();
        return;
      }
      _v3SwitchTab(tabName);
      if (tabName === 'settings') checkStorageQuota();
    };

    // Upgrade Excel (.xlsx/.xls) support in handleAnalyticsFile using SheetJS
    function _updateAnaLoadedFilesBar(list) {
      const bar = document.getElementById('anaLoadedFilesBar');
      if (!bar) return;
      if (!list || !list.length) { bar.classList.add('hidden'); bar.innerHTML = ''; return; }
      bar.classList.remove('hidden');
      bar.innerHTML = `Đã nạp <strong>${list.length} tệp</strong>: ${list.map((n) => esc(n)).join(' • ')}`;
    }
    handleAnalyticsFile = async function(file, opts) {
      if (!file) return;
      const name = String(file.name || '').trim();
      const isExcel = /\.(xlsx|xls|xlsm|xlsb|ods)$/i.test(name) || /spreadsheetml|ms-excel|opendocument\.spreadsheet/i.test(String(file.type || ''));
      const isText = /\.(csv|tsv|txt)$/i.test(name) || /^text\//.test(String(file.type || ''));
      if (isExcel) {
        if (typeof XLSX === 'undefined') {
          toast('Chưa tải được thư viện đọc Excel (SheetJS). Hãy kết nối mạng lần đầu hoặc đổi file sang .CSV.', 'error');
          return;
        }
        toast(`Đang đọc file Excel "${name}"...`, 'info');
        try {
          const buf = (typeof file.arrayBuffer === 'function')
            ? await file.arrayBuffer()
            : await new Promise((resolve, reject) => {
                const rd = new FileReader();
                rd.onerror = () => reject(new Error('Không thể đọc file Excel trên thiết bị.'));
                rd.onload = (e) => resolve(e.target.result);
                rd.readAsArrayBuffer(file);
              });
          const wb = XLSX.read(new Uint8Array(buf), { type: 'array' });
          if (!wb.SheetNames || !wb.SheetNames.length) {
            toast('File Excel không có sheet dữ liệu.', 'warn');
            return;
          }
          const sheetName = wb.SheetNames[0];
          const csv = XLSX.utils.sheet_to_csv(wb.Sheets[sheetName]);
          const box = document.getElementById('anaCsvInput');
          const isAppend = Boolean(opts && opts.append && box && String(box.value || '').trim());
          APP._loadedAnalyticsFiles = isAppend ? (APP._loadedAnalyticsFiles || []) : [];
          if (box) {
            if (isAppend) {
              const curLines = String(box.value || '').trim().split(/\r?\n/);
              const newLines = String(csv || '').trim().split(/\r?\n/);
              const sameHeader = curLines.length && newLines.length && curLines[0].trim() === newLines[0].trim();
              const bodyToAdd = sameHeader ? newLines.slice(1).join('\n') : newLines.join('\n');
              if (bodyToAdd.trim()) box.value = box.value.trim() + '\n' + bodyToAdd;
            } else {
              box.value = csv;
            }
            if (typeof box.scrollIntoView === 'function') box.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
          APP._loadedAnalyticsFiles.push(`${name} (${sheetName})`);
          _updateAnaLoadedFilesBar(APP._loadedAnalyticsFiles);
          toast(`Đã đọc Excel "${name}" (sheet: ${sheetName}${wb.SheetNames.length>1?` / tổng ${wb.SheetNames.length} sheet`:''}). Bấm Chạy phân tích.`, 'success');
        } catch (err) {
          toast('Lỗi đọc file Excel: ' + (err && err.message ? err.message : err), 'error');
        }
        return;
      }
      if (!isText) {
        toast('Chỉ hỗ trợ file Excel (.xlsx, .xls, .xlsm) hoặc văn bản (.csv, .tsv, .txt).', 'warn');
        return;
      }
      try {
        const text = (typeof file.text === 'function')
          ? await file.text()
          : await new Promise((resolve, reject) => {
              const rd = new FileReader();
              rd.onerror = () => reject(new Error('Không thể đọc file văn bản trên thiết bị.'));
              rd.onload = (e) => resolve(e.target.result);
              rd.readAsText(file, 'utf-8');
            });
        const box = document.getElementById('anaCsvInput');
        const isAppend = Boolean(opts && opts.append && box && String(box.value || '').trim());
        APP._loadedAnalyticsFiles = isAppend ? (APP._loadedAnalyticsFiles || []) : [];
        if (box) {
          if (isAppend) {
            const curLines = String(box.value || '').trim().split(/\r?\n/);
            const newLines = String(text || '').trim().split(/\r?\n/);
            const sameHeader = curLines.length && newLines.length && curLines[0].trim() === newLines[0].trim();
            const bodyToAdd = sameHeader ? newLines.slice(1).join('\n') : newLines.join('\n');
            if (bodyToAdd.trim()) box.value = box.value.trim() + '\n' + bodyToAdd;
          } else {
            box.value = text;
          }
        }
        APP._loadedAnalyticsFiles.push(name);
        _updateAnaLoadedFilesBar(APP._loadedAnalyticsFiles);
        toast(`Đã nạp file ${name}. Bấm Chạy phân tích để xem kết quả.`, 'info');
      } catch (err) {
        toast('Lỗi đọc file văn bản: ' + (err && err.message ? err.message : err), 'error');
      }
    };

    // Storage Quota Monitor (Safari eviction awareness)
    async function checkStorageQuota() {
      const box = document.getElementById('storageQuotaBox');
      if (!box) return;
      let msg = 'Dữ liệu lưu cục bộ trong IndexedDB. Lưu ý: Safari có thể xóa dữ liệu nếu bạn xóa lịch sử website — hãy sao lưu định kỳ.';
      if (navigator.storage && navigator.storage.estimate) {
        try {
          const est = await navigator.storage.estimate();
          const usedMB = ((est.usage || 0) / (1024 * 1024)).toFixed(2);
          const quotaMB = ((est.quota || 0) / (1024 * 1024)).toFixed(0);
          const pct = est.quota ? ((est.usage / est.quota) * 100).toFixed(1) : '0';
          msg = `Dung lượng đang dùng: <strong>${usedMB} MB / ${quotaMB} MB (${pct}%)</strong>. ${Number(pct) > 75 ? '⚠️ Sắp đầy bộ nhớ!' : ''} Dữ liệu trong Safari có thể mất nếu xóa dữ liệu web — hãy xuất sao lưu định kỳ.`;
          box.className = Number(pct) > 75 ? 'alert alert-danger text-xs' : 'alert alert-info text-xs';
        } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-modules-programs-staff-cases-library]', e && e.message ? e.message : e); }
      }
      box.innerHTML = msg;
    }

    // 18-Topic Program Library
    function renderProgramLibrary() {
      const sel = document.getElementById('progTargetAudit');
      if (sel && sel.options.length !== APP.audits.length) {
        sel.innerHTML = APP.audits.map((a) => `<option value="${esc(a.id)}">Áp dụng vào: ${esc(a.code)}</option>`).join('');
      }
      const q = (document.getElementById('progLibSearch').value || '').toLowerCase().trim();
      const list = AUDIT_PROGRAM_TEMPLATES.filter((t) => !q || t.name.toLowerCase().includes(q) || t.procs.join(' ').toLowerCase().includes(q));
      document.getElementById('programLibraryList').innerHTML = list.map((t) => `
        <div class="item-card">
          <div class="item-top">
            <h3 class="item-title">${esc(t.code)} — ${esc(t.name)}</h3>
            <button class="btn-primary btn-sm" data-ap-act="applyProgramTemplate" data-ap-a="${esc(t.code)}">+ Áp dụng</button>
          </div>
          <ul class="text-xs text-muted" style="margin:6px 0 0; padding-left:18px;">
            ${t.procs.map((p) => `<li>${esc(p)}</li>`).join('')}
          </ul>
        </div>`).join('');
    }

    async function applyProgramTemplate(code) {
      const t = AUDIT_PROGRAM_TEMPLATES.find((x) => x.code === code);
      const aid = document.getElementById('progTargetAudit').value;
      const a = APP.audits.find((x) => x.id === aid);
      if (!t || !a) return toast('Hãy chọn cuộc kiểm toán đích trước.', 'warn');
      if (a.locked) return toast('Hồ sơ đã khóa, không thể thêm thủ tục.', 'warn');
      a.checklist = a.checklist || [];
      t.procs.forEach((p) => {
        a.checklist.push({
          id: uid('chk'), code: `TT-${String(a.checklist.length + 1).padStart(2, '0')}`,
          text: p, objective: t.name, assignee: '', date: todayISO(), result: 'Chưa test', note: '', doc_refs: []
        });
      });
      await dbPut('audits', a);
      await addLog('Áp dụng mẫu chương trình', `${t.name} → ${a.code} (+${t.procs.length} thủ tục)`);
      toast(`Đã thêm ${t.procs.length} thủ tục "${t.name}" vào ${a.code}`, 'success');
    }

    // Module 11: Staff Management
    function renderStaffView() {
      document.getElementById('staffList').innerHTML = APP.employees.map((e) => {
        const loadAudits = APP.audits.filter((a) => (a.team || '').toLowerCase().includes((e.name || '').toLowerCase()) && a.status !== 'Hoàn thành').length;
        const loadTasks = APP.reviews.filter((t) => (t.assignee || '').toLowerCase().includes((e.name || '').toLowerCase()) && t.status !== 'Hoàn thành').length;
        return `<div class="item-card" data-ap-act="openStaffModal" data-ap-a="${esc(e.id)}">
          <div class="item-top"><div><span class="text-xs text-muted mono">${esc(e.code)} • ${esc(e.role)}</span><h3 class="item-title">${esc(e.name)}</h3></div><span class="badge badge-navy">${loadAudits} cuộc • ${loadTasks} việc</span></div>
          <div class="text-xs text-muted">Chuyên môn: ${esc(e.spec || '—')} • KN: ${e.exp || 0} năm • Xung đột lợi ích: ${esc(e.coi || 'Không có')}</div>
        </div>`;
      }).join('') || '<div class="card empty">Chưa có hồ sơ nhân sự.</div>';
    }
    function openStaffModal(id = null) {
      const e = id ? APP.employees.find((x) => x.id === id) : null;
      document.getElementById('stId').value = e ? e.id : '';
      document.getElementById('stCode').value = e ? e.code : `IA-0${APP.employees.length + 1}`;
      document.getElementById('stRole').value = e ? e.role : 'Senior Internal Auditor';
      document.getElementById('stName').value = e ? e.name : '';
      document.getElementById('stSpec').value = e ? (e.spec||'') : '';
      document.getElementById('stExp').value = e ? (e.exp||0) : 3;
      document.getElementById('stCoi').value = e ? (e.coi||'') : 'Không có';
      document.getElementById('btnDelStaff').classList.toggle('hidden', !e);
      document.getElementById('staffModal').classList.add('open');
    }
    async function saveStaff() {
      const name = document.getElementById('stName').value.trim();
      if (!name) return toast('Nhập họ tên KTV', 'warn');
      await dbPut('employees', {
        id: document.getElementById('stId').value || uid('emp'),
        code: document.getElementById('stCode').value.trim(),
        role: document.getElementById('stRole').value,
        name, spec: document.getElementById('stSpec').value.trim(),
        exp: Number(document.getElementById('stExp').value) || 0,
        coi: document.getElementById('stCoi').value.trim()
      });
      closeModal('staffModal'); renderStaffView(); toast('Đã lưu hồ sơ KTV', 'success');
    }
    async function deleteCurrentStaff() {
      await dbDelete('employees', document.getElementById('stId').value);
      closeModal('staffModal'); renderStaffView();
    }

    // Module 13: Fraud Investigation Cases
    function renderCasesView() {
      document.getElementById('caseList').innerHTML = APP.cases.map((c) => `
        <div class="item-card" data-ap-act="openCaseModal" data-ap-a="${esc(c.id)}">
          <div class="item-top"><div><span class="text-xs text-muted mono">${esc(c.code)} • ${esc(c.type)}</span><h3 class="item-title">${esc(c.title)}</h3></div><span class="badge ${c.status==='Đã đóng'?'badge-thap':'badge-cao'}">${esc(c.status)}</span></div>
          <div class="text-xs text-muted">Phụ trách: ${esc(c.owner||'—')} • ${esc((c.plan||'').slice(0,110))}</div>
        </div>`).join('') || '<div class="card empty">Chưa có hồ sơ vụ việc điều tra.</div>';
    }
    function openCaseModal(id = null) {
      const c = id ? APP.cases.find((x) => x.id === id) : null;
      document.getElementById('csId').value = c ? c.id : '';
      document.getElementById('csCode').value = c ? c.code : `CASE-2026-00${APP.cases.length + 1}`;
      document.getElementById('csStatus').value = c ? c.status : 'Mới tiếp nhận';
      document.getElementById('csTitle').value = c ? c.title : '';
      document.getElementById('csType').value = c ? c.type : 'Giải ngân bất thường';
      document.getElementById('csOwner').value = c ? (c.owner||'') : '';
      document.getElementById('csPlan').value = c ? (c.plan||'') : '';
      document.getElementById('csEvidence').value = c ? (c.evidence||'') : '';
      document.getElementById('btnDelCase').classList.toggle('hidden', !c);
      document.getElementById('caseModal').classList.add('open');
    }
    async function saveCase() {
      const title = document.getElementById('csTitle').value.trim();
      if (!title) return toast('Nhập tên vụ việc', 'warn');
      await dbPut('cases', {
        id: document.getElementById('csId').value || uid('cs'),
        code: document.getElementById('csCode').value.trim(),
        status: document.getElementById('csStatus').value,
        title, type: document.getElementById('csType').value,
        owner: document.getElementById('csOwner').value.trim(),
        plan: document.getElementById('csPlan').value.trim(),
        evidence: document.getElementById('csEvidence').value.trim(),
        updated_at: new Date().toISOString()
      });
      await addLog('Hồ sơ điều tra', title);
      closeModal('caseModal'); renderCasesView(); toast('Đã lưu hồ sơ điều tra', 'success');
    }
    async function deleteCurrentCase() {
      await dbDelete('cases', document.getElementById('csId').value);
      closeModal('caseModal'); renderCasesView();
    }

    // Legal & Standards Library
    function renderLibraryView() {
      const q = (document.getElementById('libSearch').value || '').toLowerCase().trim();
      const list = APP.library.filter((l) => !q || [l.title, l.code, l.issuer, l.notes].join(' ').toLowerCase().includes(q));
      document.getElementById('libraryList').innerHTML = list.map((l) => `
        <div class="item-card" data-ap-act="openLibModal" data-ap-a="${esc(l.id)}">
          <div class="item-top"><div><span class="text-xs text-muted mono">${esc(l.code)} • ${esc(l.issuer)}</span><h3 class="item-title">${esc(l.title)}</h3></div><span class="badge ${l.status==='Còn hiệu lực'?'badge-thap':'badge-tb'}">${esc(l.status)}</span></div>
          <div class="text-xs text-muted" style="margin-top:4px;">${l.effective ? `<strong>Hiệu lực:</strong> ${esc(l.effective)} • ` : ''}${esc(l.notes || '')}</div>
          ${l.url ? `<div style="margin-top:6px;"><a href="${/^https:\/\//i.test(String(l.url||''))?esc(l.url):'#'}" target="_blank" rel="noopener" class="text-xs" style="color:var(--accent); font-weight:600;" data-ap-stop="1">Xem nguồn chính thức ↗</a></div>` : ''}
        </div>`).join('') || '<div class="card empty">Chưa có văn bản nào. Nhấn <strong>↺ Nạp 11 văn bản chuẩn</strong> để tải nhanh danh mục tham chiếu.</div>';
    }
    function openLibModal(id = null) {
      const l = id ? APP.library.find((x) => x.id === id) : null;
      document.getElementById('lbId').value = l ? l.id : '';
      document.getElementById('lbTitle').value = l ? l.title : '';
      document.getElementById('lbCode').value = l ? (l.code||'') : '';
      document.getElementById('lbIssuer').value = l ? (l.issuer||'') : '';
      document.getElementById('lbEffective').value = l ? (l.effective||'') : '';
      document.getElementById('lbStatus').value = l ? l.status : 'Cần xác minh lại';
      document.getElementById('lbNotes').value = l ? (l.notes||'') : '';
      document.getElementById('btnDelLib').classList.toggle('hidden', !l);
      document.getElementById('libModal').classList.add('open');
    }
    async function saveLib() {
      const title = document.getElementById('lbTitle').value.trim();
      if (!title) return toast('Nhập tên văn bản', 'warn');
      await dbPut('library', {
        id: document.getElementById('lbId').value || uid('lb'),
        title, code: document.getElementById('lbCode').value.trim(),
        issuer: document.getElementById('lbIssuer').value.trim(),
        effective: document.getElementById('lbEffective').value,
        status: document.getElementById('lbStatus').value,
        notes: document.getElementById('lbNotes').value.trim()
      });
      closeModal('libModal'); renderLibraryView(); toast('Đã lưu văn bản tham chiếu', 'success');
    }
    async function deleteCurrentLib() {
      await dbDelete('library', document.getElementById('lbId').value);
      closeModal('libModal'); renderLibraryView();
    }

    async function seedV4IfEmpty() {
      if (isSampleSeedSkipped()) return;
      if (APP.employees.length === 0) {
        await dbPut('employees', { id: 'emp_1', code: 'IA-01', role: 'Audit Manager', name: 'Nguyễn Minh', spec: 'Tín dụng, Mua sắm, Quản trị rủi ro', exp: 9, coi: 'Không có' });
        await dbPut('employees', { id: 'emp_2', code: 'IA-02', role: 'Senior Internal Auditor', name: 'Trần Thu Lan', spec: 'Tài chính, Kế toán, Thu hồi nợ', exp: 5, coi: 'Không có' });
        await dbPut('employees', { id: 'emp_3', code: 'IA-03', role: 'Senior Internal Auditor', name: 'Đỗ Quang Khải', spec: 'CNTT & An toàn thông tin', exp: 6, coi: 'Không có' });
      }
      if (APP.library.length === 0) {
        const docs = [
          { id: 'lb_1', code: 'NĐ 05/2019/NĐ-CP', title: 'Nghị định về kiểm toán nội bộ', issuer: 'Chính phủ', effective: '2019-04-01', status: 'Cần xác minh lại', notes: 'Kiểm tra văn bản sửa đổi/bổ sung mới nhất trước khi trích dẫn.' },
          { id: 'lb_2', code: 'GIAS 2024', title: 'Chuẩn mực Kiểm toán nội bộ Toàn cầu IIA', issuer: 'The IIA', effective: '2025-01-09', status: 'Còn hiệu lực', notes: 'Khung 5 miền, 15 nguyên tắc hành nghề kiểm toán nội bộ.' },
          { id: 'lb_3', code: 'Luật các TCTD', title: 'Luật Các tổ chức tín dụng hiện hành', issuer: 'Quốc hội', effective: '', status: 'Cần xác minh lại', notes: 'Xác minh điều khoản áp dụng cho công ty tài chính tiêu dùng.' },
          { id: 'lb_4', code: 'PDPL / BV Dữ liệu', title: 'Quy định bảo vệ dữ liệu cá nhân', issuer: 'Chính phủ', effective: '', status: 'Cần xác minh lại', notes: 'Lưu ý hạn chế gửi thông tin định danh khách hàng ra AI bên ngoài.' },
          { id: 'lb_5', code: 'AML', title: 'Quy định phòng chống rửa tiền', issuer: 'Quốc hội / NHNN', effective: '', status: 'Cần xác minh lại', notes: 'Kiểm soát KYC và báo cáo giao dịch đáng ngờ.' }
        ];
        for (const d of docs) await dbPut('library', d);
      }
    }
