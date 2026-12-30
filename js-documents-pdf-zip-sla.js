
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
      const originals = AuditEvidence.scopedFindings(audit,APP.audits,APP.findings||[]);
      if(!originals)return toast('Trùng mã hồ sơ. Gắn lại phát hiện cũ với đúng cuộc kiểm toán trước khi xuất.', 'error');
      const findings = AuditEvidence.current(originals,APP.documents);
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
      const dataObj = { audits: [audit], findings:originals, documents: docs, rcm: rcmItems, reviews, samples, procedures };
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
      const open = AuditEvidence.current(APP.findings||[],APP.documents).filter((f) => f.status !== 'Đã đóng' && f.status !== 'Đã khắc phục' && f.status !== 'Hoàn thành');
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
        box('Quá hạn', b.overdue.length, '#9fa8da', 'rgba(159,168,218,0.10)') +
        box('Sắp đến hạn (≤7 ngày)', b.dueSoon.length, '#90b4d4', 'rgba(144,180,212,0.12)') +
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
            ? `<strong style="color:#9fa8da;">Trễ ${Math.abs(f._days)} ngày</strong>`
            : `<strong style="color:#90b4d4;">Còn ${f._days} ngày</strong>`;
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
