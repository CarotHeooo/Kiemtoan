
    /* ==================== R2 EVIDENCE FILES + PROJECTION UI (v8.31) ==================== */
    const LS_R2_FILES = 'auditpro_r2_files_v1';
    const R2_MAX_RAW_BYTES = 10 * 1024 * 1024; // Đồng bộ trần 10 MB với worker.js v2.3.0

    function getR2FilesHistory() {
      try {
        const raw = localStorage.getItem(LS_R2_FILES);
        const arr = raw ? JSON.parse(raw) : [];
        return Array.isArray(arr) ? arr : [];
      } catch (e) {
        return [];
      }
    }

    function saveR2FilesHistory(list) {
      try {
        localStorage.setItem(LS_R2_FILES, JSON.stringify((Array.isArray(list) ? list : []).slice(0, 100)));
      } catch (e) {}
    }

    function _arrayBufToBase64(buf) {
      const bytes = new Uint8Array(buf);
      const chunk = 0x8000;
      let bin = '';
      for (let i = 0; i < bytes.length; i += chunk) {
        bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
      }
      return btoa(bin);
    }

    function _fmtBytes(n) {
      const b = Number(n) || 0;
      if (b >= 1024 * 1024) return (b / (1024 * 1024)).toFixed(2) + ' MB';
      if (b >= 1024) return (b / 1024).toFixed(1) + ' KB';
      return b + ' B';
    }

    function renderR2FilesList() {
      const box = document.getElementById('r2FilesList');
      if (!box) return;
      if (!box._boundR2Download) {
        box._boundR2Download = true;
        box.addEventListener('click', async (ev) => {
          const delBtn = ev.target && ev.target.closest ? ev.target.closest('[data-r2-delete-key]') : null;
          if (delBtn) {
            const key = delBtn.getAttribute('data-r2-delete-key');
            const name = delBtn.getAttribute('data-r2-delete-name') || 'file';
            if (!key) return;
            if (typeof window !== 'undefined' && typeof window.confirm === 'function' && !window.confirm(`Xóa file "${name}" khỏi Cloud R2 và danh sách?`)) return;
            try {
              if (typeof cloudApiFetch === 'function') {
                await cloudApiFetch('/api/files/' + encodeURIComponent(key), { method: 'DELETE' });
              }
            } catch (err) {
              if (typeof toast === 'function') toast('Đã xóa khỏi danh sách trên máy (Cloud: ' + ((err && err.message) || 'chưa hỗ trợ xóa R2') + ')', 'warn');
            }
            const kept = getR2FilesHistory().filter((f) => f && f.key !== key);
            try { saveR2FilesHistory(kept); } catch (_) { try { localStorage.setItem(LS_R2_FILES, JSON.stringify(kept)); } catch (__) {} }
            renderR2FilesList();
            if (typeof toast === 'function') toast('Đã xóa file ' + name, 'success');
            return;
          }
          const btn = ev.target && ev.target.closest ? ev.target.closest('[data-r2-download-key]') : null;
          if (!btn) return;
          const key = btn.getAttribute('data-r2-download-key');
          const name = btn.getAttribute('data-r2-download-name') || 'chung-tu';
          if (key) downloadEvidenceFromR2(key, name);
        });
      }
      const list = getR2FilesHistory();
      if (!list.length) {
        box.innerHTML = '<div class="text-xs text-muted">Chưa có file chứng từ nào được đẩy lên Cloud từ thiết bị này.</div>';
        return;
      }
      const rows = list.slice(0, 20).map((f) => {
        const keyAttr = esc(f.key || '');
        const nameEsc = esc(f.name || f.key || 'file');
        const when = esc(String(f.uploaded_at || '').slice(0, 19).replace('T', ' '));
        return `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border:1px solid var(--border);border-radius:10px;margin-top:6px;flex-wrap:wrap;">
          <div class="text-xs" style="min-width:0;flex:1;"><strong>${nameEsc}</strong><br/><span class="text-muted">${_fmtBytes(f.size)} • ${when}</span></div>
          <div style="display:flex;align-items:center;gap:6px;">
            <button type="button" class="btn-secondary btn-sm" data-r2-download-key="${keyAttr}" data-r2-download-name="${nameEsc}">↓ Tải về</button>
            <button type="button" class="btn-secondary btn-sm" data-r2-delete-key="${keyAttr}" data-r2-delete-name="${nameEsc}" aria-label="Xóa file ${nameEsc}" title="Xóa file" style="width:28px!important;min-width:28px!important;height:28px!important;min-height:28px!important;padding:0!important;border-radius:8px!important;display:inline-flex!important;align-items:center!important;justify-content:center!important;font-size:14px!important;">×</button>
          </div>
        </div>`;
      }).join('');
      box.innerHTML = `<div class="text-xs" style="font-weight:700;margin-top:4px;">File đã đẩy lên Cloud (${list.length}):</div>${rows}`;
    }

    async function uploadEvidenceBlobToR2(name, contentType, arrayBuffer) {
      if (!arrayBuffer || arrayBuffer.byteLength === 0) {
        throw new Error('File rỗng.');
      }
      if (arrayBuffer.byteLength > R2_MAX_RAW_BYTES) {
        throw new Error(`File vượt quá giới hạn 10 MB của Worker: ${_fmtBytes(arrayBuffer.byteLength)}.`);
      }
      const b64 = _arrayBufToBase64(arrayBuffer);
      const res = await cloudApiFetch('/api/files/upload', {
        method: 'POST',
        body: JSON.stringify({
          name: String(name || 'evidence_file'),
          contentType: String(contentType || 'application/octet-stream'),
          base64: b64
        })
      });
      const entry = {
        key: res.key,
        name: String(name || 'evidence_file'),
        contentType: String(contentType || 'application/octet-stream'),
        size: Number(res.size) || arrayBuffer.byteLength,
        uploaded_at: new Date().toISOString()
      };
      const hist = getR2FilesHistory().filter((x) => x && x.key !== entry.key);
      hist.unshift(entry);
      saveR2FilesHistory(hist);
      renderR2FilesList();
      return entry;
    }

    globalThis.AuditProCloudUploadBase64 = async function (name, contentType, base64) {
      const bin = atob(String(base64 || ''));
      const buf = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
      return uploadEvidenceBlobToR2(name, contentType, buf.buffer);
    };
    globalThis.AuditProCloudSyncPush = function () { return cloudSyncPush(); };

    async function uploadSelectedEvidenceToR2() {
      const inp = document.getElementById('r2EvidenceFileInput');
      const statusEl = document.getElementById('r2UploadStatus');
      const files = inp && inp.files ? Array.from(inp.files) : [];
      if (!files.length) {
        if (statusEl) statusEl.textContent = 'Vui lòng chọn ít nhất 1 file chứng từ trước.';
        if (typeof toast === 'function') toast('Chưa chọn file để đẩy lên Cloud', 'warn');
        return [];
      }
      const uploaded = [];
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        if (statusEl) statusEl.textContent = `Đang tải lên (${i + 1}/${files.length}): ${f.name}...`;
        try {
          const buf = await f.arrayBuffer();
          const entry = await uploadEvidenceBlobToR2(f.name, f.type || 'application/octet-stream', buf);
          uploaded.push(entry);
        } catch (err) {
          const msg = `Lỗi tải "${f.name}": ${err && err.message ? err.message : String(err)}`;
          if (statusEl) statusEl.textContent = msg;
          if (typeof toast === 'function') toast(msg, 'error');
          return uploaded;
        }
      }
      if (inp) inp.value = '';
      if (statusEl) statusEl.textContent = `Đã đẩy xong ${uploaded.length} file lên Cloudflare R2.`;
      if (typeof addLog === 'function') {
        await addLog('Tải chứng từ lên Cloud', `${uploaded.length} file (${uploaded.map((x) => x.name).join(', ').slice(0, 120)})`, '');
      }
      if (typeof toast === 'function') toast(`Đã đẩy ${uploaded.length} file lên Cloud`, 'success');
      return uploaded;
    }

    async function downloadEvidenceFromR2(key, filename) {
      const statusEl = document.getElementById('r2UploadStatus');
      if (statusEl) statusEl.textContent = `Đang tải xuống ${filename || key}...`;
      try {
        const cfg = getCloudSyncConfig();
        if (!cfg.url || !cfg.token) throw new Error('Thiếu cấu hình Worker URL hoặc AUTH_TOKEN.');
        const resp = await fetch(`${cfg.url}/api/files/${encodeURIComponent(key)}`, {
          method: 'GET',
          headers: { 'Authorization': `Bearer ${cfg.token}` }
        });
        if (!resp.ok) throw new Error(resp.status === 401 ? 'Sai AUTH_TOKEN (401).' : `HTTP ${resp.status}`);
        const blob = await resp.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = String(filename || 'chung-tu');
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        if (statusEl) statusEl.textContent = `Đã tải về: ${filename || key}`;
      } catch (err) {
        const msg = `Không tải được file: ${err && err.message ? err.message : String(err)}`;
        if (statusEl) statusEl.textContent = msg;
        if (typeof toast === 'function') toast(msg, 'error');
      }
    }

    function renderProjectionUI() {
      const box = document.getElementById('projResultBox');
      if (!box || typeof projectMisstatement !== 'function') return null;
      const errVal = Number((document.getElementById('projSampleError') || {}).value) || 0;
      const smpVal = Number((document.getElementById('projSampleValue') || {}).value) || 0;
      const popVal = Number((document.getElementById('smpPopValue') || {}).value) || 0;
      const method = (document.getElementById('projMethod') || {}).value || (document.getElementById('smpMethod') || {}).value || 'random';
      const auditId = (document.getElementById('smpAuditId') || {}).value || '';
      const pmInputEl = document.getElementById('projPmInput');
      let pmVal = Number(pmInputEl && pmInputEl.value) || 0;
      if (!pmVal && typeof getAuditMateriality === 'function' && auditId) {
        const mat = getAuditMateriality(auditId);
        if (mat && mat.pm > 0) {
          pmVal = mat.pm;
          if (pmInputEl && !pmInputEl.value) pmInputEl.value = String(mat.pm);
        }
      }
      const res = projectMisstatement(errVal, smpVal, popVal, method, pmVal || null);
      const money = (typeof fmtMoney === 'function') ? fmtMoney : (n) => `${Math.round(Number(n) || 0).toLocaleString('vi-VN')}đ`;
      box.className = 'alert text-xs mt-2 ' + (res.exceeds_pm === true ? 'alert-danger' : (res.projected_error !== null ? 'alert-success' : 'alert-info'));
      const projText = res.projected_error !== null ? money(res.projected_error) : 'Chưa đủ dữ liệu';
      const pmText = pmVal > 0 ? money(pmVal) : 'Chưa đặt PM';
      const flagText = res.exceeds_pm === true ? '⚠ VƯỢT/BẰNG PM' : (res.exceeds_pm === false ? '✓ Dưới PM' : '—');
      box.innerHTML = `<div><strong>Sai sót đã biết:</strong> ${money(res.known_error)} &nbsp;|&nbsp; <strong>Sai sót ngoại suy:</strong> ${projText}</div>
        <div style="margin-top:4px;"><strong>Đối chiếu PM (${pmText}):</strong> ${flagText} • <strong>Ngoại suy:</strong> ${res.extrapolated ? 'Có' : 'Không'}</div>
        <div class="text-muted" style="margin-top:4px;">${esc(res.note || '')}</div>`;
      return res;
    }
    /* ==================== END R2 + PROJECTION UI (v8.31) ==================== */

    /* ==================== END CLOUD SYNC v8.29 ==================== */


    /* ==================== v9.16: HƯỚNG DẪN + TỰ SOÁT + SAO LƯU TỰ ĐỘNG (1 người dùng) ==================== */
    const LS_AUDIT_AUTO_BACKUPS = 'auditpro_auto_backups_v1';
