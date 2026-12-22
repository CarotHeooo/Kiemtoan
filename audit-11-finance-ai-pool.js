/* AuditPro v9.59 — Module 11/20: audit-11-finance-ai-pool.js
 * Workbench tài chính tiêu dùng, kho AI và chuyển key dự phòng.
 * Thứ tự nạp cố định trong index.html; không đổi thứ tự nếu chưa kiểm thử hồi quy.
 */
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
        } catch (e) {}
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
            <button class="btn-primary btn-sm" onclick="applyProgramTemplate('${escJs(t.code)}')">+ Áp dụng</button>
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
        return `<div class="item-card" onclick="openStaffModal('${escJs(e.id)}')">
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
        <div class="item-card" onclick="openCaseModal('${escJs(c.id)}')">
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
        <div class="item-card" onclick="openLibModal('${escJs(l.id)}')">
          <div class="item-top"><div><span class="text-xs text-muted mono">${esc(l.code)} • ${esc(l.issuer)}</span><h3 class="item-title">${esc(l.title)}</h3></div><span class="badge ${l.status==='Còn hiệu lực'?'badge-thap':'badge-tb'}">${esc(l.status)}</span></div>
          <div class="text-xs text-muted" style="margin-top:4px;">${l.effective ? `<strong>Hiệu lực:</strong> ${esc(l.effective)} • ` : ''}${esc(l.notes || '')}</div>
          ${l.url ? `<div style="margin-top:6px;"><a href="${esc(l.url)}" target="_blank" rel="noopener" class="text-xs" style="color:var(--accent); font-weight:600;" onclick="event.stopPropagation()">Xem nguồn chính thức ↗</a></div>` : ''}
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


    /* ============================================================
     * AuditPro v4.1 — Multi-API AI Pool & Automatic Failover
     * Keys stored ONLY in localStorage (auditpro_ai_pool_v1), NEVER exported/logged
     * ============================================================ */
    const LS_AI_POOL = 'auditpro_ai_pool_v1';
    const POOL_DEFAULT_MODELS = {
      gemini: 'gemini-3.6-flash',
      groq: 'openai/gpt-oss-120b',
      openrouter: 'meta-llama/llama-3.3-70b-instruct:free',
      anthropic: 'claude-3-5-haiku-20241022',
      openai: 'gpt-4o-mini'
    };

    function getAiPool() {
      try { return JSON.parse(localStorage.getItem(LS_AI_POOL) || '[]'); } catch (e) { return []; }
    }
    function saveAiPool(pool) {
      try { localStorage.setItem(LS_AI_POOL, JSON.stringify(pool)); } catch (e) {}
      renderAiPoolList();
    }
    function onPoolProviderChange() {
      const pv = document.getElementById('poolProvider').value;
      document.getElementById('poolModel').value = POOL_DEFAULT_MODELS[pv] || '';
    }
    function addPoolKey() {
      const provider = document.getElementById('poolProvider').value;
      const model = document.getElementById('poolModel').value.trim() || POOL_DEFAULT_MODELS[provider];
      const key = document.getElementById('poolApiKey').value.trim();
      if (!key) return toast('Vui lòng dán API key dự phòng', 'warn');
      const pool = getAiPool();
      pool.push({ id: uid('ak'), provider, model, key });
      saveAiPool(pool);
      document.getElementById('poolApiKey').value = '';
      toast(`Đã thêm API dự phòng (${provider} / ${model})`, 'success');
    }
    function removePoolKey(id) {
      saveAiPool(getAiPool().filter((x) => x.id !== id));
      toast('Đã xóa API dự phòng', 'info');
    }
    function renderAiPoolList() {
      const box = document.getElementById('aiPoolList');
      if (!box) return;
      const pool = getAiPool();
      if (!pool.length) {
        box.innerHTML = '<div class="text-xs text-muted">Chưa có API dự phòng. Có thể thêm key Groq, OpenRouter, Claude, OpenAI hoặc Gemini khác.</div>';
        return;
      }
      box.innerHTML = pool.map((it, idx) => `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:8px 10px; border:1px solid var(--border); border-radius:10px; background:var(--surface-2);">
          <div style="min-width:0;">
            <strong class="text-xs">#${idx+1} • ${esc(it.provider.toUpperCase())}</strong>
            <div class="text-xs text-muted mono" style="overflow:hidden; text-overflow:ellipsis;">${esc(it.model)} • ••••${esc(it.key.slice(-4))}</div>
          </div>
          <button class="btn-danger-soft btn-sm" onclick="removePoolKey('${escJs(it.id)}')">Xóa</button>
        </div>`).join('');
    }

    async function callSingleProvider({ provider, model, apiKey, system, userText, imagesBase64 = [] }) {
      const ctrl = new AbortController();
      const tid = setTimeout(() => ctrl.abort(), 40000);
      try {
        if (provider === 'anthropic') {
          const content = [];
          imagesBase64.forEach((d) => {
            const m = d.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
            if (m) content.push({ type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } });
          });
          content.push({ type: 'text', text: userText });
          const res = await fetch('https://api.anthropic.com/v1/messages', {
            method: 'POST', signal: ctrl.signal,
            headers: { 'Content-Type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
            body: JSON.stringify({ model, max_tokens: 8192, temperature: 0.2, system, messages: [{ role: 'user', content }] })
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) { const e = new Error((data.error && data.error.message) || `Lỗi Anthropic (${res.status})`); e.status = res.status; throw e; }
          return (data.content || []).map((c) => c.text || '').join('\n');
        }
        if (provider === 'gemini') {
          const parts = [{ text: system + '\n\n' + userText }];
          imagesBase64.forEach((d) => {
            const m = d.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
            if (m) parts.push({ inline_data: { mime_type: m[1], data: m[2] } });
          });
          const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
            method: 'POST', signal: ctrl.signal,
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
            body: JSON.stringify({ contents: [{ parts }], generationConfig: { temperature: 0.2, maxOutputTokens: 8192 } })
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) { const e = new Error((data.error && data.error.message) || `Lỗi Gemini (${res.status})`); e.status = res.status; throw e; }
          return (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts || []).map((x) => x.text || '').join('\n');
        }
        // OpenAI, Groq, OpenRouter (OpenAI-compatible endpoint)
        const endpoint = provider === 'groq'
          ? 'https://api.groq.com/openai/v1/chat/completions'
          : provider === 'openrouter'
          ? 'https://openrouter.ai/api/v1/chat/completions'
          : 'https://api.openai.com/v1/chat/completions';
        const userContent = imagesBase64.length && provider === 'openai'
          ? [{ type: 'text', text: userText }, ...imagesBase64.map((url) => ({ type: 'image_url', image_url: { url } }))]
          : userText;
        const headers = { 'Content-Type': 'application/json', 'Authorization': `Bearer ${apiKey}` };
        const res = await fetch(endpoint, {
          method: 'POST', signal: ctrl.signal, headers,
          body: JSON.stringify({ model, temperature: 0.2, messages: [{ role: 'system', content: system }, { role: 'user', content: userContent }], max_tokens: 8192 })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) { const e = new Error((data.error && data.error.message) || `Lỗi ${provider} (${res.status})`); e.status = res.status; throw e; }
        return data.choices && data.choices[0] ? data.choices[0].message.content : '';
      } catch (err) {
        if (err.name === 'AbortError') { const e = new Error(`Quá thời gian chờ (${provider}, 25s).`); e.status = 504; throw e; }
        throw err;
      } finally { clearTimeout(tid); }
    }

    function confirmAiDataSend(userText, providerName, imageCount) {
      return new Promise((resolve) => {
        try {
          if (sessionStorage.getItem('auditpro_ai_consent_ok') === '1') return resolve(true);
        } catch (e) {}
        const txt = String(userText || '');
        const hasSensitive = /\[(?:EMAIL|MST|CCCD|SDT|TK)_\d+\]|\b\d{10,12}\b|[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(txt);
        const hasKeyLeak = typeof detectPromptInjection === 'function' && detectPromptInjection(txt).hits.some((h) => h.includes('API key'));
        if (hasKeyLeak) {
          toast('Cảnh báo bảo mật: phát hiện chuỗi giống API key trong nội dung gửi AI.', 'error');
        }
        if (!hasSensitive && !imageCount && !hasKeyLeak) return resolve(true);
        if (typeof document === 'undefined' || !document.body) return resolve(true);

        const existing = document.getElementById('aiConsentModal');
        if (existing) existing.remove();
        const modal = document.createElement('div');
        modal.id = 'aiConsentModal';
        modal.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,.68);display:flex;align-items:center;justify-content:center;padding:16px;';
        const preview = txt.slice(0, 320) + (txt.length > 320 ? '…' : '');
        const pLabel = typeof _aiProviderLabel === 'function' ? _aiProviderLabel(providerName) : (providerName || 'AI');
        modal.innerHTML = `<div style="background:#fff;color:#0f172a;border-radius:14px;max-width:460px;width:100%;padding:18px;box-shadow:0 20px 45px rgba(0,0,0,.35);font-family:system-ui,sans-serif">
          <h3 style="margin:0 0 8px;font-size:16px;color:#0f294a">Xác nhận gửi dữ liệu tới ${esc(pLabel)}</h3>
          <p style="margin:0 0 10px;font-size:13px;color:#334155;line-height:1.45">
            ${hasKeyLeak ? '<strong style="color:#b91c1c">Cảnh báo: phát hiện chuỗi giống API key trong văn bản!</strong><br>' : ''}
            Nội dung sắp gửi có ${imageCount ? `<strong>${imageCount} ảnh đính kèm</strong>` : ''}${imageCount && hasSensitive ? ' và ' : ''}${hasSensitive ? 'dữ liệu đã che/nhạy cảm' : ''}. Hãy kiểm tra trước khi gửi ra ngoài thiết bị.
          </p>
          <pre style="margin:0 0 12px;background:#f1f5f9;border:1px solid #cbd5e1;border-radius:8px;padding:8px 10px;font-size:11px;white-space:pre-wrap;word-break:break-word;max-height:140px;overflow:auto">${esc(preview || '(Chỉ gửi hình ảnh)')}</pre>
          <label style="display:flex;align-items:center;gap:8px;font-size:12px;color:#334155;margin-bottom:14px;cursor:pointer">
            <input type="checkbox" id="aiConsentRemember" style="width:16px;height:16px"> Không hỏi lại trong phiên làm việc này
          </label>
          <div style="display:flex;gap:8px;justify-content:flex-end">
            <button type="button" id="aiConsentCancel" style="padding:8px 14px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;color:#334155;font-weight:600;cursor:pointer">Hủy</button>
            <button type="button" id="aiConsentOk" style="padding:8px 14px;border-radius:8px;border:0;background:#0f294a;color:#fff;font-weight:600;cursor:pointer">Xác nhận gửi</button>
          </div>
        </div>`;
        document.body.appendChild(modal);
        const cleanup = (val) => { modal.remove(); resolve(val); };
        modal.querySelector('#aiConsentCancel').onclick = () => cleanup(false);
        modal.querySelector('#aiConsentOk').onclick = () => {
          const chk = modal.querySelector('#aiConsentRemember');
          if (chk && chk.checked) {
            try { sessionStorage.setItem('auditpro_ai_consent_ok', '1'); } catch (e) {}
          }
          cleanup(true);
        };
      });
    }

    // Upgrade callAI to walk primary + backup pool automatically on failure/overload
    // Bộ chuyển đổi Markdown đơn giản & an toàn (XSS-escaped) cho phản hồi AI trên màn hình iPhone
    function renderSimpleAiMarkdown(raw) {
      const safe = esc(String(raw || ''));
      const lines = safe.split(/\r?\n/);
      const out = [];
      let inList = false;
      const inlineFmt = (s) => s
        .replace(/\*\*([^\*]+)\*\*/g, '<strong>$1</strong>')
        .replace(/(^|[\s(>])\*([^\*\n]+)\*(?=[\s).,;:<]|$)/g, '$1<em>$2</em>');
      const closeList = () => { if (inList) { out.push('</ul>'); inList = false; } };

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) { closeList(); out.push('<div style="height:6px"></div>'); continue; }
        if (/^---+$/.test(line)) { closeList(); continue; }
        // Skip markdown table separator rows
        if (/^\|?[\s:\-]+\|[\s\-:|]+$/.test(line)) continue;
        // Table row -> compact mobile card line
        if (line.startsWith('|') && line.endsWith('|')) {
          closeList();
          const cells = line.slice(1, -1).split('|').map((c) => inlineFmt(c.trim())).filter((c) => c !== '');
          out.push(`<div style="padding:5px 8px;margin:3px 0;background:rgba(148,163,184,0.12);border-radius:6px;font-size:12px;line-height:1.45">${cells.join(' · ')}</div>`);
          continue;
        }
        if (line.startsWith('### ')) { closeList(); out.push(`<div style="font-weight:700;font-size:13px;margin:10px 0 4px;color:inherit">${inlineFmt(line.slice(4))}</div>`); continue; }
        if (line.startsWith('## ')) { closeList(); out.push(`<div style="font-weight:700;font-size:14px;margin:12px 0 5px;color:#93c5fd">${inlineFmt(line.slice(3))}</div>`); continue; }
        if (line.startsWith('# ')) { closeList(); out.push(`<div style="font-weight:700;font-size:15px;margin:12px 0 6px;color:#93c5fd">${inlineFmt(line.slice(2))}</div>`); continue; }
        if (line.startsWith('&gt; ')) {
          closeList();
          out.push(`<div style="border-left:3px solid #60a5fa;padding:6px 10px;margin:8px 0;background:rgba(59,130,246,0.12);border-radius:0 6px 6px 0;font-size:12.5px;line-height:1.45">${inlineFmt(line.slice(5))}</div>`);
          continue;
        }
        if (/^[-*]\s+/.test(line) || /^\d+\.\s+/.test(line)) {
          if (!inList) { out.push('<ul style="margin:4px 0 6px 18px;padding:0;line-height:1.5">'); inList = true; }
          const item = line.replace(/^([-*]|\d+\.)\s+/, '');
          out.push(`<li style="margin:3px 0">${inlineFmt(item)}</li>`);
          continue;
        }
        closeList();
        out.push(`<p style="margin:4px 0;line-height:1.5">${inlineFmt(line)}</p>`);
      }
      closeList();
      return out.join('');
    }

    callAI = async function({ system, userText, imagesBase64 = [] }) {
      const viRule = 'BẮT BUỘC NGÔN NGỮ: Trả lời 100% bằng tiếng Việt có dấu (không dùng tiếng Anh cho tiêu đề, nhãn, nhận định hay kết luận; chỉ giữ nguyên mã chứng từ, số hiệu và tên riêng gốc).';
      const enforcedSystem = String(system || '').includes('100% bằng tiếng Việt')
        ? String(system || '')
        : `${viRule}\n${String(system || '')}`;
      const candidates = [];
      const primaryKey = getApiKey();
      const primaryModel = getEffectiveModel();
      if (primaryKey && primaryModel) {
        candidates.push({ provider: APP.prefs.provider, model: primaryModel, apiKey: primaryKey, label: `${APP.prefs.provider}/${primaryModel}` });
      }
      // Always include gemini-3.6-flash fallback for primary Gemini if using 3.8
      if (APP.prefs.provider === 'gemini' && primaryKey && primaryModel !== 'gemini-3.6-flash') {
        candidates.push({ provider: 'gemini', model: 'gemini-3.6-flash', apiKey: primaryKey, label: 'gemini/gemini-3.6-flash' });
      }
      getAiPool().forEach((it, i) => {
        if (it.key && it.model) candidates.push({ provider: it.provider, model: it.model, apiKey: it.key, label: `dự phòng #${i+1} (${it.provider})` });
      });
      if (!candidates.length) throw new Error('Chưa nhập API Key. Vào Cài đặt để thêm key chính hoặc key dự phòng.');

      // BUG-SEC-04: Xác nhận trước khi gửi dữ liệu nhạy cảm / ảnh ra ngoài API AI (1 lần / phiên)
      if (typeof confirmAiDataSend === 'function') {
        const okToSend = await confirmAiDataSend(userText, candidates[0].provider, imagesBase64.length);
        if (!okToSend) throw new Error('Đã hủy gửi dữ liệu tới AI theo lựa chọn của người dùng.');
      }

      let lastErr = null;
      for (let i = 0; i < candidates.length; i++) {
        const c = candidates[i];
        try {
          if (i > 0) toast(`Đang chuyển sang ${c.label}...`, 'warn');
          const out = await callSingleProvider({ ...c, system: enforcedSystem, userText, imagesBase64 });
          APP._activeAiProvider = c.provider;
          if (typeof updateHeaderStatus === 'function') updateHeaderStatus();
          return out;
        } catch (err) {
          lastErr = err;
        }
      }
      throw lastErr || new Error('Tất cả API đều không phản hồi.');
    };

    async function testPrimaryAi() {
      toast('Đang kiểm tra kết nối AI...', 'info');
      try {
        const reply = await callAI({ system: 'Trả lời đúng 1 câu ngắn bằng tiếng Việt.', userText: 'Kết nối AuditPro thành công chưa?' });
        toast('Kết nối OK: ' + reply.slice(0, 60), 'success');
      } catch (err) {
        toast('Lỗi kết nối: ' + err.message, 'error');
      }
    }

    const _v4RenderSettings = renderSettings;
    renderSettings = function() {
      _v4RenderSettings();
      renderAiPoolList();
    };

    /* -------------------- Init & Service Worker -------------------- */
    window.addEventListener('online', updateHeaderStatus);
    window.addEventListener('offline', updateHeaderStatus);


