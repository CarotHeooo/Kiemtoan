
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
  <div class="toolbar"><button type="button" id="btnPrintMinutes">🖨 In / Lưu PDF (A4)</button></div>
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
<script>document.getElementById("btnPrintMinutes")?.addEventListener("click",function(){window.print();});</script>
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
