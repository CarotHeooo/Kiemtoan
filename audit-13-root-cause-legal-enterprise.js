/* AuditPro v9.59 — Module 13/20: audit-13-root-cause-legal-enterprise.js
 * Nguyên nhân gốc, thư viện pháp lý, cảnh báo, module doanh nghiệp.
 * Thứ tự nạp cố định trong index.html; không đổi thứ tự nếu chưa kiểm thử hồi quy.
 */
    // ==================== v6.5: ROOT CAUSE TAXONOMY (#7) & EXIT MEETING MINUTES (#10) ====================
    const _v65OpenFn = openFindingModal;
    openFindingModal = function(id = null, presetAuditId = null) {
      _v65OpenFn(id, presetAuditId);
      const rcEl = document.getElementById('fnRootCauseCat');
      if (!rcEl) return;
      const existing = id ? (APP.findings || []).find((x) => x.id === id) : null;
      rcEl.value = (existing && existing.root_cause_cat) || '';
      const cb = document.getElementById('fnAiChallengeBox'); if (cb) { cb.classList.add('hidden'); cb.textContent = ''; }
    };

    const _v65SaveFn = saveFinding;
    saveFinding = async function() {
      const existingId = document.getElementById('fnId') && document.getElementById('fnId').value;
      const rcVal = (document.getElementById('fnRootCauseCat') && document.getElementById('fnRootCauseCat').value) || '';
      const beforeIds = new Set((APP.findings || []).map((f) => f.id));
      await _v65SaveFn();
      const target = existingId
        ? (APP.findings || []).find((f) => f.id === existingId)
        : (APP.findings || []).find((f) => !beforeIds.has(f.id));
      if (target) {
        target.root_cause_cat = rcVal;
        await dbPut('findings', target);
        if (typeof renderRootCauseSummary === 'function') renderRootCauseSummary();
      }
    };

    function renderRootCauseSummary() {
      const box = document.getElementById('rootCauseSummaryBox');
      if (!box) return;
      const counts = {};
      (APP.findings || []).forEach((f) => {
        const key = f.root_cause_cat || 'Chưa phân loại';
        counts[key] = (counts[key] || 0) + 1;
      });
      const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
      if (!entries.length) {
        box.innerHTML = '<span class="text-muted">Phân loại nguyên nhân gốc rễ: chưa có phát hiện nào.</span>';
        return;
      }
      box.innerHTML = '<div style="font-weight:700; margin-bottom:5px;">Tổng hợp nguyên nhân gốc rễ (Root Cause Taxonomy):</div>' +
        '<div style="display:flex; flex-wrap:wrap; gap:6px;">' +
        entries.map(([k, v]) =>
          `<span style="display:inline-flex; align-items:center; gap:5px; padding:3px 9px; border-radius:999px; background:var(--surface-2); border:1px solid var(--border); font-size:11px;"><strong>${esc(k)}</strong>: ${v}</span>`
        ).join('') + '</div>';
    }

    const _v65RenderSla = renderSlaTracker;
    renderSlaTracker = function() {
      _v65RenderSla();
      renderRootCauseSummary();
    };

    async function exportExitMeetingMinutes(auditIdArg) {
      const sel = document.getElementById('singleAuditSelect');
      const aid = auditIdArg || (sel && sel.value);
      if (!aid) return toast('Vui lòng chọn 1 cuộc kiểm toán để lập biên bản', 'warn');
      const audit = (APP.audits || []).find((a) => a.id === aid);
      if (!audit) return toast('Không tìm thấy cuộc kiểm toán', 'error');

      const findings = (APP.findings || []).filter((f) => f.audit_id === aid || f.audit_code === audit.code);
      const safeCode = String(audit.code || 'KT').replace(/[^a-zA-Z0-9_-]/g, '_');
      const todayStr = new Date().toLocaleDateString('vi-VN');

      const minutesHtml = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Biên bản họp kết thúc — ${esc(audit.code || '')}</title>
  <style>
    body { font-family: "Times New Roman", Times, serif; max-width: 820px; margin: 24px auto; padding: 0 20px; color: #111; line-height: 1.5; font-size: 13.5px; }
    .toolbar { display: flex; justify-content: flex-end; gap: 8px; margin-bottom: 14px; font-family: system-ui, sans-serif; }
    .toolbar button { padding: 8px 14px; border: 1px solid #1e3a8a; background: #1e3a8a; color: #fff; border-radius: 6px; cursor: pointer; font-weight: 600; }
    .header { text-align: center; border-bottom: 2px solid #111; padding-bottom: 10px; margin-bottom: 16px; }
    .header h1 { font-size: 18px; margin: 4px 0; text-transform: uppercase; }
    table { width: 100%; border-collapse: collapse; margin: 12px 0; }
    th, td { border: 1px solid #333; padding: 7px 8px; vertical-align: top; font-size: 12.5px; }
    th { background: #f1f5f9; font-weight: bold; text-align: left; }
    .resp-box { border: 1px dashed #666; padding: 8px; min-height: 52px; margin-top: 6px; background: #fafafa; }
    .sig-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; text-align: center; margin-top: 28px; }
    .sig-box { min-height: 110px; }
    @media print { .toolbar { display: none; } body { margin: 0; padding: 12mm; } }
  </style>
</head>
<body>
  <div class="toolbar"><button onclick="window.print()">🖨 In / Lưu PDF (A4)</button></div>
  <div class="header">
    <div><strong>PHÒNG KIỂM TOÁN NỘI BỘ</strong></div>
    <h1>BIÊN BẢN HỌP KẾT THÚC &amp; XÁC NHẬN SỐ LIỆU KIỂM TOÁN</h1>
    <div>Số: BBKT-${esc(safeCode)}/${new Date().getFullYear()} &nbsp;•&nbsp; Ngày lập: ${todayStr}</div>
  </div>

  <p><strong>1. Thông tin cuộc kiểm toán</strong><br/>
  - Mã cuộc kiểm toán: <strong>${esc(audit.code || '')}</strong><br/>
  - Tên cuộc kiểm toán: <strong>${esc(audit.name || audit.title || '')}</strong><br/>
  - Đơn vị / Phạm vi kiểm toán: <strong>${esc(audit.unit || audit.scope || '')}</strong><br/>
  - Thời gian thực hiện: ${esc(audit.start_date || '...')} đến ${esc(audit.end_date || '...')}<br/>
  - Nhóm / Trưởng nhóm kiểm toán: ${esc(audit.team || audit.lead || '............................')}</p>

  <p><strong>2. Thành phần tham dự</strong><br/>
  - Đại diện Đoàn kiểm toán: ......................................................................................<br/>
  - Đại diện Đơn vị được kiểm toán: ..............................................................................</p>

  <p><strong>3. Tổng hợp phát hiện, kiến nghị &amp; ý kiến phản hồi của đơn vị (${findings.length} phát hiện)</strong></p>
  ${findings.length ? `<table>
    <thead>
      <tr>
        <th style="width:4%;">STT</th>
        <th style="width:28%;">Phát hiện &amp; Thực trạng</th>
        <th style="width:14%;">Mức độ / NN gốc rễ</th>
        <th style="width:24%;">Kiến nghị khắc phục</th>
        <th style="width:30%;">Ý kiến phản hồi (Management Response) &amp; Cam kết</th>
      </tr>
    </thead>
    <tbody>
      ${findings.map((f, i) => `<tr>
        <td>${i + 1}</td>
        <td><strong>${esc(f.title || '')}</strong><br/>${esc(f.condition || '')}</td>
        <td><strong>${esc(f.risk || f.severity || '')}</strong><br/><span style="font-size:11px;">${esc(f.root_cause_cat || 'Chưa phân loại')}</span></td>
        <td>${esc(f.recommendation || '')}<br/><span style="font-size:11px;">Phụ trách: ${esc(f.owner || '...')}<br/>Hạn: ${esc(f.due_date || '...')}</span></td>
        <td><div class="resp-box">Đồng ý / Không đồng ý:<br/>Kế hoạch thực hiện:<br/>Người cam kết &amp; hạn:</div></td>
      </tr>`).join('')}
    </tbody>
  </table>` : '<p><em>Không ghi nhận phát hiện kiểm toán nào trong cuộc kiểm toán này.</em></p>'}

  <p><strong>4. Kết luận chung:</strong> Hai bên đã trao đổi, rà soát số liệu và thống nhất nội dung ghi nhận nêu trên. Đơn vị được kiểm toán có trách nhiệm thực hiện khắc phục đúng thời hạn cam kết và cung cấp bằng chứng phục vụ hậu kiểm.</p>

  <div class="sig-grid">
    <div class="sig-box"><strong>TRƯỞNG NHÓM KIỂM TOÁN</strong><br/><em style="font-size:11px;">(Ký, ghi rõ họ tên)</em></div>
    <div class="sig-box"><strong>ĐẠI DIỆN ĐƠN VỊ ĐƯỢC KT</strong><br/><em style="font-size:11px;">(Ký, ghi rõ họ tên)</em></div>
    <div class="sig-box"><strong>TRƯỞNG PHÒNG KTNB / CAE</strong><br/><em style="font-size:11px;">(Phê duyệt phát hành)</em></div>
  </div>
</body>
</html>`;

      const blob = new Blob([minutesHtml], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `BienBan_HopKetThuc_${safeCode}_${todayISO()}.html`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      await addLog('Xuất biên bản họp kết thúc', `${audit.code || aid} • ${findings.length} phát hiện`, '');
      toast(`Đã xuất Biên bản họp kết thúc (${safeCode})`, 'success');
    }

    // ==================== v6.6: THƯ VIỆN PHÁP LÝ & CHUẨN MỰC (DỮ LIỆU XÁC MINH 2026) ====================
    const DEFAULT_LEGAL_LIBRARY = [
      {
        id: 'lib_32_2024_qh15',
        code: '32/2024/QH15',
        title: 'Luật Các tổ chức tín dụng 2024',
        issuer: 'Quốc hội',
        effective: '01/07/2024',
        status: 'Còn hiệu lực',
        url: 'https://vanban.chinhphu.vn/?pageid=27160&docid=211190',
        notes: 'Khung pháp lý gốc cho ngân hàng và công ty tài chính; kiểm tra thêm các luật sửa đổi bổ sung (43/2024/QH15, 96/2025/QH15, 142/2025/QH15, 23/2026/QH16).'
      },
      {
        id: 'lib_91_2025_qh15',
        code: '91/2025/QH15',
        title: 'Luật Bảo vệ dữ liệu cá nhân',
        issuer: 'Quốc hội',
        effective: '01/01/2026',
        status: 'Còn hiệu lực',
        url: 'https://chinhphu.vn/?pageid=27160&docid=214590&classid=1&typegroupid=3',
        notes: 'Quy định quyền dữ liệu cá nhân, đồng thuận xử lý dữ liệu và nghĩa vụ bảo mật — căn cứ quan trọng khi kiểm toán dữ liệu khách hàng & sử dụng AI.'
      },
      {
        id: 'lib_31_2024_nhnn',
        code: '31/2024/TT-NHNN',
        title: 'Phân loại tài sản có trong hoạt động của NHTM, TCTD phi ngân hàng',
        issuer: 'Ngân hàng Nhà nước',
        effective: '01/07/2024',
        status: 'Còn hiệu lực',
        url: 'https://vanban.chinhphu.vn/?pageid=27160&docid=210625',
        notes: 'Nguyên tắc tự phân loại nợ nhóm 1–5 và đồng nhất nhóm nợ rủi ro cao nhất của khách hàng (sửa đổi bởi 37/2025/TT-NHNN).'
      },
      {
        id: 'lib_12_2024_nhnn',
        code: '12/2024/TT-NHNN',
        title: 'Sửa đổi Thông tư 39/2016/TT-NHNN về hoạt động cho vay',
        issuer: 'Ngân hàng Nhà nước',
        effective: '01/07/2024',
        status: 'Còn hiệu lực',
        url: 'https://congbao.chinhphu.vn/van-ban/thong-tu-so-12-2024-tt-nhnn-42150/50658.htm',
        notes: 'Quy định hồ sơ vay vốn, kiểm tra sử dụng tiền vay (bao gồm khoản vay giá trị nhỏ), lưu trữ hồ sơ và giới hạn cho vay.'
      },
      {
        id: 'lib_18_2019_nhnn',
        code: '18/2019/TT-NHNN (sửa đổi 43/2016)',
        title: 'Cho vay tiêu dùng của công ty tài chính',
        issuer: 'Ngân hàng Nhà nước',
        effective: '01/01/2020 (trần 30% từ 01/01/2024)',
        status: 'Còn hiệu lực',
        url: 'https://vanban.chinhphu.vn/?pageid=27160&docid=199410',
        notes: 'Quản lý tách bạch giải ngân trực tiếp, biện pháp đôn đốc thu hồi nợ, xử lý khiếu nại và tỷ lệ tối đa giải ngân tiền mặt trực tiếp 30%.'
      },
      {
        id: 'lib_13_2018_nhnn',
        code: '13/2018/TT-NHNN',
        title: 'Hệ thống kiểm soát nội bộ của TCTD & chi nhánh NHNNg',
        issuer: 'Ngân hàng Nhà nước',
        effective: '01/01/2019',
        status: 'Tham chiếu chính',
        url: 'https://vanban.chinhphu.vn/default.aspx?pageid=27160&docid=194140',
        notes: 'Mô hình 3 tuyến phòng vệ, quản lý rủi ro trọng yếu, báo cáo kiểm soát nội bộ và giám sát kiểm toán nội bộ. Cần đối chiếu quy định mới áp dụng từ 01/07/2026.'
      },
      {
        id: 'lib_14_2022_qh15',
        code: '14/2022/QH15',
        title: 'Luật Phòng, chống rửa tiền 2022',
        issuer: 'Quốc hội',
        effective: '01/03/2023',
        status: 'Còn hiệu lực',
        url: 'https://chinhphu.vn/?docid=207710&pageid=27160',
        notes: 'Nhận biết khách hàng (KYC), đánh giá rủi ro rửa tiền định kỳ, chủ sở hữu hưởng lợi và báo cáo giao dịch giá trị lớn/đáng ngờ.'
      },
      {
        id: 'lib_05_2019_ndcp',
        code: '05/2019/NĐ-CP & 08/2021/TT-BTC',
        title: 'Quy định về Kiểm toán nội bộ tại doanh nghiệp Việt Nam',
        issuer: 'Chính phủ / Bộ Tài chính',
        effective: '01/04/2019',
        status: 'Còn hiệu lực',
        url: 'https://luyenthicia.com/nghi-dinh-05-kiem-toan-noi-bo',
        notes: 'Nền tảng pháp lý về tổ chức bộ máy, tính độc lập, quy chế và chuẩn mực đạo đức của kiểm toán nội bộ tại doanh nghiệp niêm yết & tập đoàn.'
      },
      {
        id: 'lib_90_2026_ttbtc',
        code: '90/2026/TT-BTC',
        title: 'Thông tư quy định về đăng ký thuế (thay thế TT 86/2024/TT-BTC)',
        issuer: 'Bộ Tài chính',
        effective: '01/07/2026',
        status: 'Còn hiệu lực',
        url: 'https://phapluat.gov.vn/legal-documents/0bc29250-7e6a-11f1-aa75-4d9976596c61',
        notes: 'Ban hành 30/06/2026 (hiệu lực 01/07/2026); hướng dẫn Luật Quản lý thuế 108/2025/QH15 & NĐ 252/2026/NĐ-CP. Thay thế hoàn toàn TT 86/2024/TT-BTC và bãi bỏ Điều 10 TT 40/2025/TT-BTC. Điểm đối chiếu kiểm toán/kế toán trọng yếu: (1) MST 10 số cho đơn vị độc lập, NCCNN và MST nộp thay riêng của chủ quản nền tảng TMĐT/kinh tế số; MST 13 số (có dấu gạch ngang) cho đơn vị phụ thuộc & đối tượng nộp thay; (2) Dùng Số định danh cá nhân (VNeID) làm MST cho cá nhân, hộ gia đình, hộ kinh doanh; (3) Bổ sung đối tượng Thuế tối thiểu toàn cầu & cá nhân không cư trú trên nền tảng TMĐT; (4) Trả kết quả điện tử trong 02 ngày làm việc (không đổi GCN) / 03 ngày làm việc (cấp mới/đổi GCN); (5) Rủi ro Trạng thái 09 (chờ xác minh địa chỉ trụ sở) — quá 05 ngày làm việc không kê khai/phản hồi có thể bị khóa MST; (6) Chấm dứt MST đơn vị phụ thuộc phải hoàn thành nghĩa vụ thuế/hóa đơn hoặc đơn vị chủ quản cam kết kế thừa nợ thuế; tự động chấm dứt giảm trừ gia cảnh khi cơ quan chi trả đóng MST; (7) Trọn bộ 52 biểu mẫu mới: 01-ĐKT (tổ chức, thay 01-ĐK-TCT), 03-ĐKT (hộ/cá nhân KD), 08-MST (thay đổi thông tin, thời hạn 10 ngày làm việc), 20-ĐKT-TH (người phụ thuộc), 01/NCCNN & 01-1/NCCNN, 31/ĐKT, 40/TB-ĐKT. Xử phạt chậm thông báo đối chiếu NĐ 125/2020/NĐ-CP (sửa đổi bởi NĐ 310/2025/NĐ-CP & NĐ 291/2026/NĐ-CP).'
      },
      {
        id: 'lib_iia_gias_2024',
        code: 'IIA GIAS 2024',
        title: 'Global Internal Audit Standards (Chuẩn mực KTNB Toàn cầu)',
        issuer: 'The IIA',
        effective: '09/01/2025',
        status: 'Còn hiệu lực',
        url: 'https://nghiencuu.tapchikinhtetaichinh.vn/nhung-diem-moi-trong-chuan-muc-kiem-toan-noi-bo-quoc-te-thach-thuc-va-co-hoi-doi-voi-viet-nam-173339.html',
        notes: 'Thay thế IPPF cũ từ 09/01/2025; nhấn mạnh tính độc lập, quản trị KTNB, đánh giá chất lượng và kiểm toán dựa trên rủi ro.'
      },
      {
        id: 'lib_coso_ic',
        code: 'COSO 2013',
        title: 'COSO Internal Control — Integrated Framework',
        issuer: 'COSO',
        effective: 'Chuẩn quốc tế hiện hành',
        status: 'Tham chiếu chính',
        url: '',
        notes: '5 thành phần kiểm soát nội bộ: Môi trường kiểm soát, Đánh giá rủi ro, Hoạt động kiểm soát, Thông tin & Truyền thông, Giám sát.'
      }
    ];

    async function seedLegalLibrary(forceToast) {
      if (!Array.isArray(APP.library)) APP.library = [];
      let added = 0;
      for (const item of DEFAULT_LEGAL_LIBRARY) {
        const exists = APP.library.some((x) => x.id === item.id || (x.code && x.code === item.code));
        if (!exists) {
          APP.library.push(Object.assign({}, item));
          await dbPut('library', item);
          added++;
        }
      }
      if (typeof renderLibraryView === 'function') renderLibraryView();
      if (forceToast) {
        toast(added ? `Đã nạp thêm ${added} văn bản & chuẩn mực chuẩn` : 'Thư viện đã có đầy đủ 11 văn bản chuẩn', added ? 'success' : 'info');
      }
    }

    // ==================== v7.0 (GIAI ĐOẠN 4): SMART ALERTS, 5 WHYS & DEVIL'S ADVOCATE ====================
    function evaluateFindingQuality(f) {
      const issues = [];
      if (!String(f.condition || '').trim()) issues.push('Thiếu Điều kiện (thực trạng thực tế).');
      if (!String(f.criteria || '').trim()) issues.push('Thiếu Tiêu chí (quy định/chuẩn mực đối chiếu).');
      if (!String(f.cause || '').trim()) issues.push('Thiếu Nguyên nhân chi tiết.');
      if (!String(f.root_cause_cat || '').trim()) issues.push('Chưa phân loại mã nguyên nhân gốc rễ (RC-01..RC-06).');
      if (!String(f.effect || '').trim()) issues.push('Thiếu Hậu quả / mức độ ảnh hưởng.');
      if (!String(f.recommendation || '').trim() || String(f.recommendation || '').trim().length < 20) issues.push('Kiến nghị còn quá ngắn hoặc thiếu hành động cụ thể.');
      if (!String(f.owner || '').trim()) issues.push('Chưa gán người/đơn vị chịu trách nhiệm khắc phục.');
      if (!String(f.due_date || '').trim()) issues.push('Chưa có hạn khắc phục (SLA).');
      if ((f.risk === 'Cao' || f.risk === 'Nghiêm trọng') && (!Array.isArray(f.doc_refs) || !f.doc_refs.length)) {
        issues.push('Phát hiện mức Cao/Nghiêm trọng nhưng chưa đính kèm bằng chứng (doc_refs).');
      }
      return issues;
    }

    async function runFindingChallenge() {
      const box = document.getElementById('fnAiChallengeBox');
      if (!box) return;
      const docRefsSel = document.getElementById('fnDocRefs');
      const selectedRefs = docRefsSel ? Array.from(docRefsSel.selectedOptions).map((o) => o.value).filter(Boolean) : [];
      const draft = {
        title: (document.getElementById('fnTitle') && document.getElementById('fnTitle').value || '').trim(),
        risk: (document.getElementById('fnRisk') && document.getElementById('fnRisk').value) || '',
        condition: (document.getElementById('fnCondition') && document.getElementById('fnCondition').value || '').trim(),
        criteria: (document.getElementById('fnCriteria') && document.getElementById('fnCriteria').value || '').trim(),
        root_cause_cat: (document.getElementById('fnRootCauseCat') && document.getElementById('fnRootCauseCat').value) || '',
        cause: (document.getElementById('fnCause') && document.getElementById('fnCause').value || '').trim(),
        effect: (document.getElementById('fnEffect') && document.getElementById('fnEffect').value || '').trim(),
        recommendation: (document.getElementById('fnRecommendation') && document.getElementById('fnRecommendation').value || '').trim(),
        owner: (document.getElementById('fnOwner') && document.getElementById('fnOwner').value || '').trim(),
        due_date: (document.getElementById('fnDue') && document.getElementById('fnDue').value) || '',
        doc_refs: selectedRefs
      };

      const qaIssues = evaluateFindingQuality(draft);
      let out = '1) KIỂM TRA CHẤT LƯỢNG TẤT ĐỊNH (OFFLINE):\n' +
        (qaIssues.length ? qaIssues.map((x) => '• ' + x).join('\n') : '• Hồ sơ phát hiện đã điền đủ các trường trọng yếu 5C.');

      box.classList.remove('hidden', 'alert-success', 'alert-warn');
      box.classList.add(qaIssues.length ? 'alert-warn' : 'alert-info');
      box.textContent = out + (hasAnyAiKey() ? '\n\nĐang nhờ AI phân tích 5 Whys & phản biện độc lập...' : '');

      if (!hasAnyAiKey()) {
        toast('Đã kiểm tra chất lượng phát hiện (offline). Thêm API key để bật gợi ý 5 Whys từ AI.', 'info');
        return;
      }

      const combinedText = [draft.title, draft.condition, draft.criteria, draft.cause, draft.effect, draft.recommendation].join('\n');
      const inj = detectPromptInjection(combinedText);
      if (inj.detected) {
        box.classList.remove('alert-info');
        box.classList.add('alert-warn');
        box.textContent = out + '\n\n⚠️ CẢNH BÁO BẢO MẬT (Prompt Injection): phát hiện mẫu lệnh đáng ngờ trong nội dung (' + inj.hits.join(', ') + '). Đã tạm chặn gửi AI để an toàn.';
        await addLog('Chặn Prompt Injection', inj.hits.join(', '), draft.title);
        return;
      }

      try {
        const prompt = `Bạn là Trưởng phòng Kiểm toán Nội bộ & QA Reviewer độc lập (chuẩn IIA GIAS 2024).
Hãy phân tích phát hiện nháp dưới đây bằng tiếng Việt ngắn gọn, rõ ràng theo đúng 3 mục:
A. PHÂN TÍCH 5 WHYS (gợi ý chuỗi nguyên nhân gốc rễ, KHÔNG bịa số liệu/chứng từ ngoài thông tin được cung cấp).
B. PHẢN BIỆN ĐỘC LẬP (bằng chứng nào còn thiếu? Có giả thuyết thay thế không? Mức rủi ro có bị đánh giá quá cao/thấp không?).
C. ĐỀ XUẤT CẢI THIỆN KIẾN NGHỊ (giải quyết đúng nguyên nhân gốc rễ, khả thi đo lường được).
Ghi rõ lưu ý: Đây là gợi ý tham khảo, kiểm toán viên phải tự xác minh trước khi ghi nhận chính thức.`;
        const aiText = await callAI({
          system: prompt,
          userText: JSON.stringify(draft, null, 2),
          imagesBase64: []
        });
        await addLog('AI 5 Whys & Phản biện', draft.title || 'Phát hiện nháp', `qaIssues=${qaIssues.length}`);
        box.classList.remove('alert-warn');
        box.classList.add('alert-info');
        box.textContent = out + '\n\n2) PHÂN TÍCH 5 WHYS & PHẢN BIỆN (AI THAM KHẢO):\n' + aiText;
        toast('Đã hoàn tất phân tích 5 Whys & Phản biện', 'success');
      } catch (err) {
        box.textContent = out + '\n\n(Không gọi được AI lúc này: ' + (err.message || err) + ')';
      }
    }

    function computeSmartAlerts() {
      const alerts = [];
      const b = typeof computeSlaBuckets === 'function' ? computeSlaBuckets() : { overdue: [], dueSoon: [] };
      const findings = Array.isArray(APP.findings) ? APP.findings : [];

      if (b.overdue.length) {
        alerts.push({ level: 'danger', text: `${b.overdue.length} kiến nghị đang QUÁ HẠN khắc phục SLA.`, tab: 'findings' });
      }
      if (b.dueSoon.length) {
        alerts.push({ level: 'warn', text: `${b.dueSoon.length} kiến nghị sắp đến hạn trong 7 ngày tới.`, tab: 'findings' });
      }
      const noEvidenceHigh = findings.filter((f) => (f.risk === 'Cao' || f.risk === 'Nghiêm trọng') && (!Array.isArray(f.doc_refs) || !f.doc_refs.length)).length;
      if (noEvidenceHigh) {
        alerts.push({ level: 'danger', text: `${noEvidenceHigh} phát hiện mức Cao/Nghiêm trọng chưa gắn bằng chứng (doc_refs).`, tab: 'findings' });
      }
      const noRootCause = findings.filter((f) => !String(f.root_cause_cat || '').trim()).length;
      if (noRootCause) {
        alerts.push({ level: 'warn', text: `${noRootCause} phát hiện chưa phân loại nguyên nhân gốc rễ (Root Cause Taxonomy).`, tab: 'findings' });
      }
      const repeats = typeof detectRepeatFindings === 'function' ? detectRepeatFindings(findings, APP.audits || []) : [];
      const repBadge = document.getElementById('repeatCountBadge');
      if (repBadge) repBadge.textContent = String(repeats.length);
      if (repeats.length) {
        alerts.push({ level: 'danger', text: `${repeats.length} nhóm phát hiện TÁI DIỄN qua nhiều kỳ — cần xem xét báo cáo Ủy ban Kiểm toán.`, tab: 'findings' });
      }
      const noOwnerOrDue = findings.filter((f) => f.status !== 'Đã đóng' && (!String(f.owner || '').trim() || !String(f.due_date || '').trim())).length;
      if (noOwnerOrDue) {
        alerts.push({ level: 'info', text: `${noOwnerOrDue} phát hiện đang mở thiếu người phụ trách hoặc hạn SLA.`, tab: 'findings' });
      }
      try {
        const last = localStorage.getItem('auditpro_last_backup');
        if (!last) {
          alerts.push({ level: 'warn', text: 'Chưa từng xuất bản sao lưu JSON/mã hóa trên thiết bị này.', tab: 'settings' });
        } else {
          const days = Math.floor((Date.now() - new Date(last).getTime()) / 86400000);
          if (days >= 7) {
            alerts.push({ level: 'warn', text: `Đã ${days} ngày chưa sao lưu dữ liệu IndexedDB — nên xuất sao lưu ngay.`, tab: 'settings' });
          }
        }
      } catch (e) {}
      return alerts;
    }

    function toggleDashboardMore(btn) {
      const view = document.getElementById('view-dashboard');
      const opening = !view.classList.contains('show-more');
      view.classList.toggle('show-more', opening);
      btn.textContent = opening ? 'Thu gọn biểu đồ & truy cập nhanh' : '📊 Biểu đồ, quá hạn & truy cập nhanh';
      if (opening && typeof renderCharts === 'function') renderCharts();
    }
    function toggleCompactExtra(btn) {
      const box = btn.parentElement;
      const extras = box.querySelectorAll('.compact-extra');
      const opening = extras.length && extras[0].style.display === 'none';
      extras.forEach((el) => { el.style.display = opening ? 'flex' : 'none'; });
      btn.textContent = opening ? 'Thu gọn' : ('Xem thêm ' + extras.length + ' cảnh báo');
    }
    function renderSmartAlerts() {
      const box = document.getElementById('smartAlertsBox');
      const badge = document.getElementById('smartAlertsBadge');
      if (!box || !badge) return;
      const alerts = computeSmartAlerts();
      badge.textContent = `${alerts.length} cảnh báo`;
      if (!alerts.length) {
        box.innerHTML = '<span style="color:var(--success); font-weight:600;">✓ Không có cảnh báo tồn đọng. Hồ sơ kiểm toán đang ở trạng thái tốt.</span>';
        return;
      }
      const colorMap = { danger: '#dc2626', warn: '#d97706', info: '#0284c7' };
      box.innerHTML = alerts.map((a, i) =>
        `<div class="${i >= 2 ? 'compact-extra' : ''}" onclick="switchTab('${escJs(a.tab)}')" style="${i >= 2 ? 'display:none;' : ''}cursor:pointer; display:${i >= 2 ? 'none' : 'flex'}; align-items:center; justify-content:space-between; gap:8px; padding:6px 8px; margin-bottom:5px; border-radius:8px; border-left:3px solid ${colorMap[a.level] || '#0284c7'}; background:var(--surface-2);">
          <span>${esc(a.text)}</span>
          <span style="color:var(--accent); font-weight:700; white-space:nowrap;">Xem →</span>
        </div>`
      ).join('') + (alerts.length > 2 ? `<button type="button" class="btn-ghost btn-sm compact-more" onclick="toggleCompactExtra(this)">Xem thêm ${alerts.length - 2} cảnh báo</button>` : '');
    }

    // ==================== ALWAYS-VISIBLE BOTTOM TAB BAR ====================
    let _tabHideTimer = null;
    function getTabHideDelay() { return 0; }
    function hideTabBar() {
      const bar = document.querySelector('.tab-bar');
      const handle = document.getElementById('tabBarHandle');
      if (bar) bar.classList.remove('tab-bar-hidden');
      if (handle) handle.classList.remove('visible');
      clearTimeout(_tabHideTimer);
    }
    function showTabBarTemporarily() {
      hideTabBar();
    }
    function initAutoHideTabBar() {
      hideTabBar();
    }


    /* ==================== v7.3 ENTERPRISE AUDIT MODULES (#2, #4, #5, #7) ==================== */

    // #2: Split-Transaction / Structuring Detector (rolling window)
    function detectStructuringPatterns(rows, threshold, windowDays) {
      const thr = Number(threshold) > 0 ? Number(threshold) : 50000000;
      const win = Number(windowDays) > 0 ? Number(windowDays) : 7;
      const msPerDay = 86400000;
      const flagged = [];

      const byKey = {};
      (rows || []).forEach((r) => {
        const amt = Number(r.amount) || 0;
        const dt = r.date && /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? new Date(r.date + 'T00:00:00').getTime() : NaN;
        if (!amt || amt <= 0 || amt >= thr || isNaN(dt)) return;
        const vendorKey = String(r.vendor || '').trim().toLowerCase();
        const approverKey = String(r.approver || '').trim().toLowerCase();
        if (vendorKey) {
          const k = 'V|' + vendorKey;
          (byKey[k] = byKey[k] || { groupType: 'Đối tác / Khách hàng', label: String(r.vendor || '').trim(), items: [] }).items.push({ ...r, _ts: dt, _amt: amt });
        }
        if (approverKey) {
          const k = 'A|' + approverKey;
          (byKey[k] = byKey[k] || { groupType: 'Người phê duyệt', label: String(r.approver || '').trim(), items: [] }).items.push({ ...r, _ts: dt, _amt: amt });
        }
      });

      Object.values(byKey).forEach((grp) => {
        const sorted = grp.items.sort((a, b) => a._ts - b._ts);
        let i = 0;
        const usedKeys = new Set();
        for (let j = 0; j < sorted.length; j++) {
          while (sorted[j]._ts - sorted[i]._ts > win * msPerDay) i++;
          const slice = sorted.slice(i, j + 1);
          if (slice.length >= 2) {
            const sum = slice.reduce((acc, x) => acc + x._amt, 0);
            if (sum >= thr) {
              const sig = grp.groupType + '|' + grp.label + '|' + slice.map((x) => x.ref || x.date + ':' + x._amt).join(',');
              if (!usedKeys.has(sig)) {
                usedKeys.add(sig);
                const maxSingle = Math.max(...slice.map((x) => x._amt));
                const nearThreshold = slice.some((x) => x._amt >= thr * 0.7 && x._amt < thr);
                flagged.push({
                  groupType: grp.groupType,
                  label: grp.label,
                  count: slice.length,
                  startDate: slice[0].date,
                  endDate: slice[slice.length - 1].date,
                  total: sum,
                  threshold: thr,
                  ratio: sum / thr,
                  maxSingle,
                  risk: (nearThreshold || sum >= thr * 1.5) ? 'Cao' : 'Trung bình',
                  refs: slice.map((x) => x.ref || x.date)
                });
              }
            }
          }
        }
      });

      flagged.sort((a, b) => b.total - a.total);
      return flagged;
    }

    function runStructuringDetector() {
      const card = document.getElementById('anaStructuringCard');
      if (!card) return;
      const raw = (document.getElementById('anaCsvInput') && document.getElementById('anaCsvInput').value) || '';
      const rows = (raw.trim() ? parseDelimitedText(raw) : (APP.analyticsRows || []));
      if (!rows.length) {
        toast('Chưa có dữ liệu CSV/Excel. Hãy nạp file hoặc dán bảng kê trước.', 'warn');
        return;
      }
      const thr = Number(document.getElementById('anaSplitThreshold') && document.getElementById('anaSplitThreshold').value) || 50000000;
      const win = Number(document.getElementById('anaWindowDays') && document.getElementById('anaWindowDays').value) || 7;
      const hits = detectStructuringPatterns(rows, thr, win);
      card.classList.remove('hidden');

      if (!hits.length) {
        card.innerHTML = `<div class="card-title"><span>Kết quả quét tách lệnh né ngưỡng</span><span class="badge badge-success">Không phát hiện</span></div>
          <p class="text-sm text-muted mb-0">Đã kiểm tra ${rows.length} dòng dữ liệu với ngưỡng <strong>${fmtMoney(thr)}</strong> trong cửa sổ <strong>${win} ngày</strong> — không có cụm lệnh nhỏ nào cộng dồn vượt ngưỡng.</p>`;
        return;
      }

      const rowsHtml = hits.slice(0, 30).map((h) => `
        <tr>
          <td><span class="badge ${h.risk === 'Cao' ? 'badge-danger' : 'badge-warn'}">${esc(h.risk)}</span></td>
          <td><strong>${esc(h.label)}</strong><br/><span class="text-xs text-muted">${esc(h.groupType)}</span></td>
          <td class="mono text-xs">${esc(h.startDate)} → ${esc(h.endDate)} (${h.count} lệnh)</td>
          <td class="mono text-xs"><strong>${fmtMoney(h.total)}</strong><br/><span class="text-muted">${Math.round(h.ratio * 100)}% ngưỡng</span></td>
          <td class="text-xs">${esc(h.refs.slice(0, 5).join(', '))}${h.refs.length > 5 ? '…' : ''}</td>
        </tr>`).join('');

      card.innerHTML = `<div class="card-title"><span>⚡ Nghi vấn tách lệnh né ngưỡng (Structuring)</span><span class="badge badge-danger">${hits.length} cụm</span></div>
        <p class="text-xs text-muted" style="margin-top:0;">Ngưỡng kiểm tra: <strong>${fmtMoney(thr)}</strong> • Cửa sổ: <strong>${win} ngày</strong> • Quy tắc: từ ≥ 2 giao dịch riêng lẻ đều nhỏ hơn ngưỡng nhưng cộng dồn ≥ ngưỡng. Đây là dấu hiệu cần kiểm tra hồ sơ phê duyệt gốc.</p>
        <div class="table-wrap"><table><thead><tr><th>Mức độ</th><th>Đối tượng</th><th>Khoảng ngày</th><th>Tổng cộng dồn</th><th>Mã GD</th></tr></thead><tbody>${rowsHtml}</tbody></table></div>`;
    }

    // #4: Contradiction Matrix across documents
    function buildContradictionMatrix(docs) {
      const contradictions = [];
      const list = Array.isArray(docs) ? docs : [];
      if (list.length < 2) return contradictions;

      const byType = (t) => list.filter((d) => String(d.doc_type || '').toLowerCase().includes(t));
      const invoices = byType('hóa đơn');
      const payments = list.filter((d) => /phiếu chi|unc|giải ngân|chuyển khoản/i.test(String(d.doc_type || '')));
      const contracts = byType('hợp đồng');

      // 1. Chronology check: only pair documents sharing the same party (MST or normalized vendor)
      const sameParty = (a, b) => {
        const ka = buildDocPartyKey(a);
        const kb = buildDocPartyKey(b);
        return ka !== 'unknown' && kb !== 'unknown' && ka === kb;
      };
      payments.forEach((p) => {
        invoices.forEach((h) => {
          if (sameParty(p, h) && p.doc_date && h.doc_date && p.doc_date < h.doc_date) {
            contradictions.push({
              severity: 'Trung bình',
              category: 'Mâu thuẫn thời gian',
              docs: `${p.doc_number || p.id} ↔ ${h.doc_number || h.id}`,
              detail: `Cùng đối tượng: thanh toán/chi (${p.doc_date}) lập TRƯỚC ngày hóa đơn (${h.doc_date}) — kiểm tra xem có phải tạm ứng/trả trước hợp lệ.`
            });
          }
        });
        contracts.forEach((c) => {
          if (sameParty(p, c) && p.doc_date && c.doc_date && p.doc_date < c.doc_date) {
            contradictions.push({
              severity: 'Cao',
              category: 'Mâu thuẫn thời gian',
              docs: `${p.doc_number || p.id} ↔ ${c.doc_number || c.id}`,
              detail: `Cùng đối tượng: thanh toán/giải ngân (${p.doc_date}) diễn ra TRƯỚC ngày ký hợp đồng (${c.doc_date}).`
            });
          }
        });
      });

      // 2. Amount mismatch (> 1,000 VND): compare Payment vs Invoice of same party ONLY (avoid flagging 2 separate invoices as contradiction)
      payments.forEach((p) => {
        const pTot = Number(p.total) || 0;
        if (pTot <= 0) return;
        invoices.forEach((h) => {
          if (!sameParty(p, h)) return;
          const hTot = Number(h.total) || 0;
          if (hTot <= 0) return;
          const diff = Math.abs(pTot - hTot);
          const pct = (diff / Math.max(pTot, hTot)) * 100;
          if (diff > 1000) {
            const isMaterial = diff > 10000 || pct > 0.5;
            contradictions.push({
              severity: isMaterial ? 'Cao' : 'Trung bình',
              category: 'Lệch số tiền (Chi ↔ HĐ)',
              docs: `${p.doc_number || p.id} ↔ ${h.doc_number || h.id}`,
              detail: `Cùng đối tượng: chứng từ chi ${fmtMoney(pTot)} ≠ hóa đơn ${fmtMoney(hTot)}, chênh lệch ${fmtMoney(diff)} (${pct.toFixed(2)}%).`
            });
          }
        });
      });

      // 3. MST / Tax Code conflict (only conflict when same vendor has >1 MST or same MST has >1 vendor)
      const vToMst = new Map();
      const mstToV = new Map();
      list.forEach((d) => {
        const mst = String(d.tax_code || '').replace(/\s+/g, '').toLowerCase();
        const vn = _normVendorName(d.vendor);
        if (!mst || !vn) return;
        if (!vToMst.has(vn)) vToMst.set(vn, new Set());
        vToMst.get(vn).add(mst);
        if (!mstToV.has(mst)) mstToV.set(mst, new Set());
        mstToV.get(mst).add(vn);
      });
      vToMst.forEach((set, vn) => {
        if (set.size > 1) {
          contradictions.push({
            severity: 'Cao',
            category: 'Lệch MST cùng NCC',
            docs: vn,
            detail: `Cùng nhà cung cấp "${vn}" nhưng có ${set.size} MST khác nhau: ${Array.from(set).join(', ')}.`
          });
        }
      });
      mstToV.forEach((set, mst) => {
        if (set.size > 1) {
          contradictions.push({
            severity: 'Cao',
            category: '1 MST nhiều NCC',
            docs: mst,
            detail: `Cùng MST "${mst}" nhưng gắn với ${set.size} tên NCC khác nhau: ${Array.from(set).join(', ')}.`
          });
        }
      });

      // 4. Duplicate invoice number scoped by same party (using Map)
      const seenInv = new Map();
      invoices.forEach((h) => {
        const rawNum = String(h.doc_number || '').trim().toLowerCase();
        if (!rawNum) return;
        const num = `${buildDocPartyKey(h)}|${rawNum}`;
        if (seenInv.has(num)) {
          const prev = seenInv.get(num);
          if (prev.doc_date !== h.doc_date || Number(prev.total) !== Number(h.total)) {
            contradictions.push({
              severity: 'Cao',
              category: 'Trùng số hóa đơn',
              docs: `${prev.doc_number} ↔ ${h.doc_number}`,
              detail: `Cùng số hóa đơn nhưng khác ngày/số tiền (${prev.doc_date || '?'} / ${fmtMoney(prev.total)} vs ${h.doc_date || '?'} / ${fmtMoney(h.total)}).`
            });
          }
        } else {
          seenInv.set(num, h);
        }
      });

      return contradictions;
    }

    function runContradictionMatrix() {
      const card = document.getElementById('contradictionMatrixCard');
      if (!card) return;
      const docs = getSelectedCrossCheckDocs();
      if (docs.length < 2) return toast('Chọn tối thiểu 2 chứng từ để lập ma trận mâu thuẫn.', 'warn');
      const items = buildContradictionMatrix(docs);
      card.classList.remove('hidden');

      if (!items.length) {
        card.innerHTML = `<div class="card-title"><span>⚖ Ma trận mâu thuẫn bằng chứng</span><span class="badge badge-success">Nhất quán</span></div>
          <p class="text-sm text-muted mb-0">Không phát hiện mâu thuẫn ngày tháng, số tiền, MST hay số hóa đơn giữa <strong>${docs.length}</strong> chứng từ đã chọn.</p>`;
        return;
      }

      const body = items.map((c) => `
        <tr>
          <td><span class="badge ${c.severity === 'Cao' ? 'badge-danger' : 'badge-warn'}">${esc(c.severity)}</span></td>
          <td><strong>${esc(c.category)}</strong></td>
          <td class="mono text-xs">${esc(c.docs)}</td>
          <td class="text-xs">${esc(c.detail)}</td>
        </tr>`).join('');

      card.innerHTML = `<div class="card-title"><span>⚖ Ma trận mâu thuẫn bằng chứng</span><span class="badge badge-danger">${items.length} mâu thuẫn</span></div>
        <div class="table-wrap"><table><thead><tr><th>Mức độ</th><th>Loại mâu thuẫn</th><th>Cặp chứng từ</th><th>Chi tiết</th></tr></thead><tbody>${body}</tbody></table></div>`;
    }

    // #5: Repeat Finding Escalation across multiple audits / periods
    function _normalizeTokensVi(text) {
      return String(text || '')
        .toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !['cua','cho','cac','nhung','trong','khong','duoc','theo','tai','voi','nay','den','tren','duoi','van','bang','mot','hai'].includes(w));
    }

    function detectRepeatFindings(findings, audits) {
      const list = Array.isArray(findings) ? findings : [];
      const auditMap = {};
      (audits || []).forEach((a) => { auditMap[a.id] = a.code || a.name || a.id; });
      const clusters = [];
      const visited = new Set();

      for (let i = 0; i < list.length; i++) {
        if (visited.has(i)) continue;
        const a = list[i];
        const aTokens = new Set(_normalizeTokensVi(a.title));
        const group = [a];
        const auditIds = new Set([a.audit_id || 'NO_AUDIT']);

        for (let j = i + 1; j < list.length; j++) {
          if (visited.has(j)) continue;
          const b = list[j];
          // Chỉ coi là tái diễn nếu khác cuộc kiểm toán
          if ((a.audit_id || 'NO_AUDIT') === (b.audit_id || 'NO_AUDIT')) continue;
          const bTokens = new Set(_normalizeTokensVi(b.title));
          let common = 0;
          aTokens.forEach((t) => { if (bTokens.has(t)) common++; });
          const union = new Set([...aTokens, ...bTokens]).size || 1;
          const jaccard = common / union;
          const sameRc = a.root_cause_cat && b.root_cause_cat && a.root_cause_cat === b.root_cause_cat;
          const sameOwner = a.owner && b.owner && String(a.owner).trim().toLowerCase() === String(b.owner).trim().toLowerCase();

          if ((sameRc && (sameOwner || common >= 2)) || jaccard >= 0.5) {
            group.push(b);
            auditIds.add(b.audit_id || 'NO_AUDIT');
            visited.add(j);
          }
        }

        if (auditIds.size >= 2) {
          visited.add(i);
          clusters.push({
            keyTitle: a.title || '(Không tiêu đề)',
            rootCause: a.root_cause_cat || 'Chưa phân loại',
            owner: a.owner || 'Chưa gán đơn vị',
            auditCount: auditIds.size,
            findingCount: group.length,
            escalation: auditIds.size >= 3 ? 'Báo cáo khẩn Ủy ban KT' : 'Đề xuất nâng mức rủi ro',
            audits: Array.from(auditIds).map((id) => auditMap[id] || id),
            findings: group.map((g) => g.title || g.id)
          });
        }
      }
      clusters.sort((x, y) => y.auditCount - x.auditCount);
      return clusters;
    }

    function openRepeatFindingsPanel() {
      const box = document.getElementById('repeatFindingsBox');
      if (!box) return;
      const isHidden = box.classList.contains('hidden');
      if (!isHidden) {
        box.classList.add('hidden');
        return;
      }
      const clusters = detectRepeatFindings(APP.findings || [], APP.audits || []);
      const badge = document.getElementById('repeatCountBadge');
      if (badge) badge.textContent = String(clusters.length);
      box.classList.remove('hidden');

      if (!clusters.length) {
        box.innerHTML = '<span style="color:var(--success); font-weight:600;">✓ Chưa ghi nhận phát hiện nào tái diễn qua từ 2 cuộc kiểm toán trở lên.</span>';
        return;
      }
      box.innerHTML = `<div style="font-weight:700; margin-bottom:6px; color:#dc2626;">♻ Phát hiện tái diễn qua nhiều kỳ (${clusters.length} nhóm):</div>` +
        clusters.map((c) => `
          <div style="padding:7px 9px; margin-bottom:6px; border-radius:8px; border-left:3px solid #dc2626; background:var(--surface-2);">
            <div style="font-weight:700;">${esc(c.keyTitle)} <span class="badge badge-danger">${c.auditCount} kỳ</span></div>
            <div class="text-xs text-muted" style="margin-top:2px;">Nguyên nhân: <strong>${esc(c.rootCause)}</strong> • Đơn vị: ${esc(c.owner)} • Cuộc KT: ${esc(c.audits.join(', '))}</div>
            <div class="text-xs" style="margin-top:2px; color:#dc2626; font-weight:600;">→ ${esc(c.escalation)}</div>
          </div>`).join('');
    }

    // #7: Auditee Pushback Simulator (AI + deterministic offline fallback)
    function buildOfflinePushback(draft) {
      const rcMap = {
        'RC-01': 'Con người / Năng lực',
        'RC-02': 'Quy trình chưa rõ ràng',
        'RC-03': 'Hệ thống / Kiểm soát tự động',
        'RC-04': 'Văn hóa / Giám sát',
        'RC-05': 'Bên thứ ba / Đại lý',
        'RC-06': 'Quy định bên ngoài thay đổi'
      };
      const items = [];
      items.push(`1) Phản bác về cỡ mẫu: "Đây chỉ là sai sót cá biệt, không đại diện toàn chi nhánh."\n   • Câu hỏi vặn lại: Đề nghị đơn vị cung cấp toàn bộ dữ liệu kỳ kiểm toán để mở rộng mẫu xác minh.\n   • Bằng chứng cần chuẩn bị: Bảng chọn mẫu ${draft.doc_refs && draft.doc_refs.length ? '(' + draft.doc_refs.join(', ') + ')' : '(chưa gắn doc_refs — CẦN bổ sung ngay)'}.`);
      if (!draft.criteria) {
        items.push('2) Phản bác về căn cứ: "Không có văn bản nội bộ nào cấm rõ ràng hành vi này."\n   • Hành động bắt buộc: Bổ sung trích dẫn điều/khoản cụ thể vào ô Tiêu chí trước buổi Exit Meeting.');
      } else {
        items.push(`2) Phản bác về diễn giải quy định: "Chúng tôi hiểu quy định (${draft.criteria.slice(0, 60)}) theo cách khác."\n   • Câu hỏi vặn lại: Ai có thẩm quyền ban hành/giải thích quy định này và đơn vị đã từng xin ý kiến Pháp chế/Tuân thủ chưa?`);
      }
      items.push(`3) Phản bác về nguyên nhân (${rcMap[draft.root_cause_cat] || 'chưa phân loại mã RC'}): "Lỗi do áp lực chỉ tiêu / hệ thống chậm, không phải do cố ý."\n   • Câu hỏi vặn lại: Đã có báo cáo sự cố hay ticket IT nào được mở trước ngày kiểm toán chưa?`);
      items.push(`4) Phản bác về mức độ rủi ro (${draft.risk || 'chưa gán'}): "Chưa xảy ra tổn thất thực tế bằng tiền."\n   • Câu hỏi vặn lại: Phân biệt rõ tổn thất đã xảy ra và tổn thất tiềm tàng (exposure) khi lỗ hổng kiểm soát còn mở.`);
      items.push(`5) Phản bác về hạn khắc phục (${draft.due_date || 'chưa gán'}): "Không đủ nguồn lực để sửa đúng hạn."\n   • Đề xuất chốt: Tách biện pháp khắc phục tạm thời (chặn rủi ro ngay) và giải pháp hệ thống dài hạn có mốc cụ thể.`);
      return items.join('\n\n');
    }

    async function runAuditeePushbackSim() {
      const box = document.getElementById('fnPushbackBox');
      if (!box) return;
      const docRefsSel = document.getElementById('fnDocRefs');
      const selectedRefs = docRefsSel ? Array.from(docRefsSel.selectedOptions).map((o) => o.value).filter(Boolean) : [];
      const draft = {
        title: (document.getElementById('fnTitle') && document.getElementById('fnTitle').value || '').trim(),
        risk: (document.getElementById('fnRisk') && document.getElementById('fnRisk').value) || '',
        condition: (document.getElementById('fnCondition') && document.getElementById('fnCondition').value || '').trim(),
        criteria: (document.getElementById('fnCriteria') && document.getElementById('fnCriteria').value || '').trim(),
        root_cause_cat: (document.getElementById('fnRootCauseCat') && document.getElementById('fnRootCauseCat').value) || '',
        cause: (document.getElementById('fnCause') && document.getElementById('fnCause').value || '').trim(),
        effect: (document.getElementById('fnEffect') && document.getElementById('fnEffect').value || '').trim(),
        recommendation: (document.getElementById('fnRecommendation') && document.getElementById('fnRecommendation').value || '').trim(),
        owner: (document.getElementById('fnOwner') && document.getElementById('fnOwner').value || '').trim(),
        due_date: (document.getElementById('fnDue') && document.getElementById('fnDue').value) || '',
        doc_refs: selectedRefs
      };

      const offlineText = buildOfflinePushback(draft);
      box.classList.remove('hidden', 'alert-info', 'alert-danger');
      box.classList.add('alert-warn');
      box.textContent = '🎭 GIẢ LẬP PHẢN BIỆN ĐƠN VỊ (Khung ngoại tuyến — chuẩn bị Exit Meeting):\n\n' + offlineText +
        (hasAnyAiKey() ? '\n\n⏳ Đang nhờ AI nhập vai Giám đốc chi nhánh / Trưởng phòng nghiệp vụ để phản biện sâu theo hồ sơ...' : '');

      if (!hasAnyAiKey()) {
        toast('Đã sinh kịch bản phản biện ngoại tuyến. Thêm API key để bật AI nhập vai.', 'info');
        return;
      }

      const combined = [draft.title, draft.condition, draft.criteria, draft.cause, draft.effect, draft.recommendation].join('\n');
      const inj = detectPromptInjection(combined);
      if (inj.detected) {
        box.textContent = '⚠️ Đã tạm chặn gửi AI do phát hiện mẫu lệnh đáng ngờ (' + inj.hits.join(', ') + ').\n\n' + offlineText;
        return;
      }

      try {
        const maskedPayload = maskSensitiveText(JSON.stringify(draft, null, 2));
        const system = `Bạn là Giám đốc Chi nhánh / Trưởng phòng Nghiệp vụ khó tính nhưng thực tế trong buổi Exit Meeting kiểm toán nội bộ tài chính tiêu dùng tại Việt Nam.
Dựa CHỈ trên hồ sơ phát hiện dưới đây (không bịa số liệu hay chứng từ mới), hãy viết bằng tiếng Việt ngắn gọn:
- Đúng 5 lý do phản bác thực tế và khó trả lời nhất mà đơn vị sẽ đưa ra.
- Với mỗi lý do, kèm: (a) Câu hỏi vặn lại sắc bén của Kiểm toán viên, (b) Bằng chứng cụ thể KTV phải cầm sẵn trước khi họp.
Lưu ý cuối: Đây là kịch bản giả lập nội bộ để chuẩn bị họp, không thay thế phán đoán chuyên môn.`;
        const aiText = await callAI({ system, userText: maskedPayload, imagesBase64: [] });
        box.classList.remove('alert-warn');
        box.classList.add('alert-info');
        box.textContent = '🎭 GIẢ LẬP PHẢN BIỆN ĐƠN VỊ (AI trực tuyến):\n\n' + unmaskSensitiveText(aiText);
      } catch (err) {
        box.textContent = '⚠️ Không gọi được AI (' + (err.message || err) + ') — giữ nguyên kịch bản ngoại tuyến:\n\n' + offlineText;
      }
    }


