
    /* -------------------- Saved Documents List -------------------- */
    function renderDocs() {
      const q = (document.getElementById('docSearch').value || '').toLowerCase().trim();
      const tp = document.getElementById('docFilterType').value;
      const audId = document.getElementById('docFilterAudit').value;

      document.getElementById('docCountBadge').textContent = APP.documents.length;
      const _allEl = document.getElementById('auditScanCntAll');
      const _penEl = document.getElementById('auditScanCntPending');
      const _revEl = document.getElementById('auditScanCntReview');
      if (_allEl || _penEl || _revEl) {
        const _docs = Array.isArray(APP.documents) ? APP.documents : [];
        const _penCnt = _docs.filter((d) => d && (d.status === 'pending' || d.status === 'draft' || !d.audit_id)).length;
        const _revCnt = _docs.filter((d) => d && (d.status === 'review' || d.status === 'flagged' || d.has_signature === 'Không rõ' || d.has_signature === 'Thiếu' || d.has_stamp === 'Thiếu' || (Array.isArray(d.anomalies) && d.anomalies.length > 0))).length;
        if (_allEl) _allEl.textContent = _docs.length;
        if (_penEl) _penEl.textContent = _penCnt;
        if (_revEl) _revEl.textContent = _revCnt;
      }

      const list = APP.documents.filter((d) => {
        if (tp && d.doc_type !== tp) return false;
        if (audId && d.audit_id !== audId) return false;
        if (!q) return true;
        return [d.doc_number, d.vendor, d.tax_code, d.notes, d.doc_type].join(' ').toLowerCase().includes(q);
      }).sort((a, b) => (b.doc_date || '').localeCompare(a.doc_date || ''));

      const el = document.getElementById('docList');
      if (!list.length) {
        el.innerHTML = '<div class="card empty">Chưa có chứng từ phù hợp. Hãy chụp hoặc tải ảnh ở tab <strong>Quét & OCR</strong>.</div>';
        return;
      }
      el.innerHTML = list.map((d) => {
        const aud = APP.audits.find((a) => a.id === d.audit_id);
        return `
          <div class="item-card" data-ap-act="openDocDetail" data-ap-a="${esc(d.id)}">
            <div class="item-top">
              <div>
                <div class="text-xs text-muted">${esc(d.doc_type)} • ${fmtDate(d.doc_date)}</div>
                <h3 class="item-title">${esc(d.doc_number)} — ${esc(d.vendor)}</h3>
              </div>
              <div class="doc-card-right">
                <strong style="white-space:nowrap; font-size:14px;">${fmtMoney(d.total)}</strong>
                <button type="button" class="doc-del-x" data-ap-act="quickDeleteDoc" data-ap-a="${esc(d.id)}" title="Xóa chứng từ" aria-label="Xóa chứng từ">✕</button>
              </div>
            </div>
            <div class="item-meta">
              <span>MST: ${esc(d.tax_code || '—')}</span>
              <span>Chữ ký: ${esc(d.has_signature)}</span>
              <span>📁 ${esc(aud ? aud.code : 'Chung')}</span>
              ${d.image_data ? '<span class="badge badge-info">Có ảnh gốc</span>' : ''}
            </div>
          </div>
        `;
      }).join('');
    }


    function quickDeleteDoc(id) {
      const d = (APP.documents || []).find((x) => x.id === id);
      if (!d) return;
      if (typeof isAuditLocked === 'function' && isAuditLocked(d.audit_id)) {
        return toast('Hồ sơ kiểm toán cha đang DUYỆT & KHÓA. Không thể xóa chứng từ.', 'error');
      }
      openConfirm('Xóa chứng từ', `Xóa chứng từ "${d.doc_number || d.id}" và ảnh bằng chứng đính kèm?`, async () => {
        await dbDelete('documents', id);
        if (typeof renderAll === 'function') renderAll();
        toast('Đã xóa chứng từ', 'success');
        if (typeof cloudSyncPush === 'function' && navigator.onLine !== false) {
          try { cloudSyncPush(false).catch(() => console.warn('[AuditPro] pushFailed')); } catch (_) { console.warn('[AuditPro] pushStart'); }
        }
      });
    }

    function openDocDetail(id) {
      const d = APP.documents.find((x) => x.id === id);
      if (!d) return;
      document.getElementById('btnDelDoc').onclick = () => {
        if (isAuditLocked(d.audit_id)) {
          return toast('Hồ sơ kiểm toán cha đang DUYỆT & KHÓA. Không thể xóa chứng từ.', 'error');
        }
        openConfirm('Xóa chứng từ', 'Xóa chứng từ và ảnh bằng chứng đính kèm?', async () => {
          await dbDelete('documents', id);
          closeModal('docDetailModal');
          renderAll();
          toast('Đã xóa chứng từ', 'success');
        });
      };
      document.getElementById('docDetailBody').innerHTML = `
        ${safeImgSrc(d.image_data) ? `<img src="${safeImgSrc(d.image_data)}" style="width:100%; border-radius:10px; margin-bottom:12px; border:1px solid var(--border);" alt="Bằng chứng" />` : '<div class="alert alert-info">Chứng từ không có ảnh hợp lệ để hiển thị.</div>'}
        <table class="mini-table">
          <tr><th>Loại</th><td>${esc(d.doc_type)}</td></tr>
          <tr><th>Số chứng từ</th><td class="mono">${esc(d.doc_number)}</td></tr>
          <tr><th>Ngày</th><td>${fmtDate(d.doc_date)}</td></tr>
          <tr><th>Nhà cung cấp</th><td>${esc(d.vendor)}</td></tr>
          <tr><th>Mã số thuế</th><td class="mono">${esc(d.tax_code || '—')}</td></tr>
          <tr><th>Tiền hàng</th><td>${fmtMoney(d.subtotal)}</td></tr>
          <tr><th>VAT</th><td>${fmtMoney(d.vat)}</td></tr>
          <tr><th>Tổng tiền</th><td><strong>${fmtMoney(d.total)}</strong></td></tr>
          <tr><th>Người duyệt</th><td>${esc(d.approver || '—')}</td></tr>
          <tr><th>Chữ ký</th><td>${esc(d.has_signature)}</td></tr>
          <tr><th>Thanh toán</th><td>${esc(d.payment_method || 'Không rõ')}</td></tr>
          <tr><th>Nguồn trích xuất</th><td>${esc(d.source || '—')}</td></tr>
          <tr><th>Ghi chú / Nghi vấn</th><td>${esc(d.notes || '—')}</td></tr>
        </table>
      `;
      document.getElementById('docDetailModal').classList.add('open');
    }

    /* -------------------- Cross-check & Anomalies -------------------- */
    function renderCrossCheckPicker() {
      const box = document.getElementById('crossCheckPicker');
      if (!APP.documents.length) {
        box.innerHTML = '<div class="empty">Chưa có chứng từ để đối chiếu.</div>';
        return;
      }
      box.innerHTML = APP.documents.map((d) => `
        <label style="display:flex; align-items:center; gap:10px; padding:10px; border:1px solid var(--border); border-radius:10px; cursor:pointer;">
          <input type="checkbox" class="cc-chk" value="${esc(d.id)}" style="width:22px; min-height:22px; height:22px;" />
          <div style="flex:1; min-width:0;">
            <div style="font-weight:700; font-size:13.5px;">${esc(d.doc_type)} ${esc(d.doc_number)} — ${fmtMoney(d.total)}</div>
            <div class="text-xs text-muted">${esc(d.vendor)} • ${fmtDate(d.doc_date)} • MST: ${esc(d.tax_code || '—')}</div>
          </div>
        </label>
      `).join('');
    }

    function getSelectedCrossCheckDocs() {
      const ids = Array.from(document.querySelectorAll('.cc-chk:checked')).map((c) => c.value);
      return APP.documents.filter((d) => ids.includes(d.id));
    }

    function runLocalCrossCheck() {
      const docs = getSelectedCrossCheckDocs();
      if (docs.length < 2) return toast('Chọn tối thiểu 2 chứng từ để đối chiếu', 'warn');
      const issues = [];
      const vendors = new Set(docs.map((d) => (d.vendor || '').trim().toLowerCase()));
      const msts = new Set(docs.map((d) => (d.tax_code || '').trim()).filter(Boolean));
      const totals = new Set(docs.map((d) => Number(d.total) || 0));

      if (vendors.size > 1) issues.push('Tên nhà cung cấp không khớp giữa các chứng từ đã chọn.');
      if (msts.size > 1) issues.push(`Phát hiện nhiều mã số thuế khác nhau: ${Array.from(msts).join(', ')}.`);
      if (totals.size > 1) issues.push(`Số tiền chênh lệch giữa các chứng từ: ${docs.map((d) => d.doc_number + ': ' + fmtMoney(d.total)).join(' | ')}.`);

      const pc = docs.filter((d) => d.doc_type === 'Phiếu chi');
      const hd = docs.filter((d) => d.doc_type === 'Hóa đơn');
      if (pc.length && hd.length) {
        pc.forEach((p) => {
          hd.forEach((h) => {
            if (p.doc_date && h.doc_date && p.doc_date < h.doc_date) {
              issues.push(`Phiếu chi ${p.doc_number} (${fmtDate(p.doc_date)}) lập TRƯỚC ngày hóa đơn ${h.doc_number} (${fmtDate(h.doc_date)}).`);
            }
          });
        });
      }

      const out = document.getElementById('crossCheckResult');
      out.classList.remove('hidden');
      out.innerHTML = `
        <div class="card-title">Kết quả đối chiếu (${docs.length} chứng từ)</div>
        ${issues.length
          ? `<div class="alert alert-danger"><ul style="margin:0; padding-left:18px;">${issues.map((i) => `<li>${esc(i)}</li>`).join('')}</ul></div>`
          : `<div class="alert alert-success">Các trường chính (nhà cung cấp, MST, số tiền, trình tự ngày) đều khớp nhau.</div>`
        }
      `;
    }

        function isSignedDoc(d) {
      const v = d && d.has_signature;
      if (v === true) return true;
      if (typeof v !== 'string') return false;
      const n = v.trim().toLowerCase();
      return n === 'có' || n === 'co' || n === 'đã ký' || n === 'da ky' || n === 'true';
    }

    function _normVendorName(name) {
      return String(name || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/\b(cong\s*ty|cty|tnhh|co\s*phan|cp|mtv|thuong\s*mai|tm|dich\s*vu|dv)\b/g, ' ')
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    }

function isAuditLocked(auditId) {
      if (!auditId) return false;
      const a = (APP.audits || []).find((x) => x && x.id === auditId);
      return !!(a && a.locked === true);
    }

    function buildDocPartyKey(d) {
      const taxClean = String(d && d.tax_code || '').replace(/\s+/g, '').toLowerCase();
      const vendorNorm = _normVendorName(d && d.vendor);
      return taxClean || vendorNorm || 'unknown';
    }
