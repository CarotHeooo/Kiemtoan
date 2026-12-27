
    /* ==================== R2 EVIDENCE FILES + PROJECTION UI (v8.31) ==================== */
    const LS_R2_FILES = 'auditpro_r2_files_v1';
    const LS_R2_RETRY_QUEUE = 'auditpro_r2_retry_queue_v1';
    const R2_MAX_RAW_BYTES = 10 * 1024 * 1024; // Đồng bộ trần 10 MB với worker.js v2.4.21
    const IPHONE_CACHE_TARGET_BYTES = 100 * 1024 * 1024; // Mục tiêu < 100 MB trên iPhone
    let _lastCloudUsage = null;

    async function _sha256Hex(arrayBuffer) {
      if (typeof crypto === 'undefined' || !crypto.subtle || !arrayBuffer) return '';
      const digest = await crypto.subtle.digest('SHA-256', arrayBuffer);
      return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
    }

    function _estimateLocalStorageBytes() {
      let total = 0;
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i) || '';
          const v = localStorage.getItem(k) || '';
          total += (k.length + v.length) * 2;
        }
      } catch (_) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-cloud-r2-files]', _ && _.message ? _.message : _); }
      return total;
    }

    function getR2RetryQueue() {
      try {
        const arr = JSON.parse(localStorage.getItem(LS_R2_RETRY_QUEUE) || '[]');
        return Array.isArray(arr) ? arr : [];
      } catch (_) { return []; }
    }

    function saveR2RetryQueue(list) {
      try {
        localStorage.setItem(LS_R2_RETRY_QUEUE, JSON.stringify((Array.isArray(list) ? list : []).slice(0, 20)));
        return true;
      } catch (_) { return false; }
    }

    function _barColorForPct(pct) {
      const n = Number(pct) || 0;
      if (n >= 85) return '#9fa8da'; // periwinkle
      if (n >= 70) return '#90b4d4'; // steel-blue
      return '#3b82f6'; // sky-blue
    }

    function _fmtGBorMB(n) {
      const b = Number(n) || 0;
      if (b >= 1024 * 1024 * 1024) return (b / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
      if (b >= 1024 * 1024) return (b / (1024 * 1024)).toFixed(1) + ' MB';
      if (b >= 1024) return (b / 1024).toFixed(1) + ' KB';
      return b + ' B';
    }

    function renderCloudStorageUsage(usage) {
      if (usage) _lastCloudUsage = usage;
      const box = document.getElementById('r2FilesList');
      if (!box) return;
      let panel = document.getElementById('r2StorageUsageBar');
      if (!panel) {
        panel = document.createElement('div');
        panel.id = 'r2StorageUsageBar';
        panel.style.cssText = 'border:1px solid var(--border,#243554);background:var(--surface-2,#16243d);border-radius:10px;padding:10px;margin-bottom:8px;font-size:12px;';
        box.parentNode && box.parentNode.insertBefore(panel, box);
      }
      const u = _lastCloudUsage;
      const localBytes = _estimateLocalStorageBytes();
      const localPct = Math.min(100, Math.round((localBytes / IPHONE_CACHE_TARGET_BYTES) * 1000) / 10);
      const qCount = getR2RetryQueue().length;
      if (!u || !u.r2) {
        panel.innerHTML = `<div style="display:flex;justify-content:space-between;color:var(--text,#f1f5f9);"><strong>Bộ nhớ thiết bị</strong><span>${_fmtGBorMB(localBytes)} / 100 MB (${localPct}%)</span></div>`
          + `<div style="height:6px;background:#0d1629;border-radius:999px;overflow:hidden;margin-top:5px;"><div style="height:100%;width:${Math.max(2, localPct)}%;background:${_barColorForPct(localPct)};"></div></div>`
          + (qCount ? `<div class="text-muted" style="margin-top:5px;">Đang chờ đồng bộ khi có mạng: ${qCount} file</div>` : '')
          + `<div class="text-muted" style="margin-top:4px;">R2/D1: đăng nhập Cloud để xem hạn mức thực tế (70% / 85% / 95%).</div>`;
        return;
      }
      const r2Pct = Number(u.r2.pct) || 0;
      const d1Pct = Number(u.d1 && u.d1.pct) || 0;
      const warnHtml = (Array.isArray(u.warnings) && u.warnings.length)
        ? `<div style="margin-top:6px;color:#9fa8da;font-weight:600;">${esc(u.warnings.join(' · '))}</div>`
        : '';
      const dedupTxt = Number(u.r2.dedup_saved_bytes) > 0 ? ` · Khử trùng tiết kiệm ${_fmtGBorMB(u.r2.dedup_saved_bytes)}` : '';
      panel.innerHTML =
        `<div style="display:flex;justify-content:space-between;color:var(--text,#f1f5f9);"><strong>R2 riêng</strong><span>${_fmtGBorMB(u.r2.total_bytes)} / 10 GB (${r2Pct}%)</span></div>`
        + (Number.isFinite(u.r2.shared_pct)?`<div>Toàn kho R2 <b>${u.r2.shared_pct}%</b> · Dừng ghi từ 95% của 10 GB. Chưa tính phí thao tác.</div>`:'')
        + `<div style="height:6px;background:#0d1629;border-radius:999px;overflow:hidden;margin-top:4px;"><div style="height:100%;width:${Math.min(100, Math.max(1, r2Pct))}%;background:${_barColorForPct(r2Pct)};"></div></div>`
        + `<div class="text-muted" style="margin-top:4px;">Ảnh ${_fmtGBorMB(u.r2.evidence_bytes)} · TL ${_fmtGBorMB(u.r2.docs_bytes)} · Backup ${_fmtGBorMB(u.r2.backup_bytes)}${dedupTxt}</div>`
        + `<div style="display:flex;justify-content:space-between;margin-top:7px;color:var(--text-muted,#cbd5e1);"><span>D1 (~500 MB/DB)</span><span>${_fmtGBorMB(u.d1 && u.d1.approx_bytes || 0)} (${d1Pct}%)</span></div>`
        + `<div style="display:flex;justify-content:space-between;margin-top:4px;color:var(--text-muted,#cbd5e1);"><span>Cache máy (&lt;100 MB)</span><span>${_fmtGBorMB(localBytes)} (${localPct}%)${qCount ? ' · Chờ: ' + qCount : ''}</span></div>`
        + warnHtml;
    }

    async function refreshCloudStorageUsage() {
      try {
        if (typeof cloudApiFetch !== 'function') return null;
        const res = await cloudApiFetch('/api/storage/usage', { method: 'GET' });
        if (res && res.usage) {
          renderCloudStorageUsage(res.usage);
          return res.usage;
        }
      } catch (_) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-cloud-r2-files]', _ && _.message ? _.message : _); }
      renderCloudStorageUsage(null);
      return null;
    }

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
      } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-cloud-r2-files]', e && e.message ? e.message : e); }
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

    const telegramEvidencePending = new Set();
    async function sendEvidenceToTelegram(button,key,name,sha256) {
      if (!key || button.disabled || telegramEvidencePending.has(key)) return;
      if (!window.confirm('Gửi tệp “'+name+'” đến Telegram riêng đã liên kết?')) return;
      telegramEvidencePending.add(key);
      button.disabled=true;
      const label=button.textContent;
      button.textContent='Đang gửi…';
      try {
        const res=await cloudApiFetch('/api/files/telegram',{
          method:'POST',timeoutMs:45000,body:JSON.stringify({key,name,sha256})
        });
        if (!res?.sent) throw Error('Telegram chưa xác nhận tệp.');
        toast('Đã gửi tệp '+name+' đến Telegram.','success');
      } catch(e) {
        toast(e.message || 'Chưa gửi được tệp.','error');
      } finally {
        telegramEvidencePending.delete(key);
        button.disabled=false;
        button.textContent=label;
      }
    }

    function renderR2FilesList() {
      const box = document.getElementById('r2FilesList');
      if (!box) return;
      if (!box._boundR2Download) {
        box._boundR2Download = true;
        box.addEventListener('click', async (ev) => {
          const tg = ev.target.closest?.('[data-r2-telegram]');
          if (tg) {
            const f=getR2FilesHistory().find(x=>x.key===tg.dataset.r2Telegram);
            if (f) await sendEvidenceToTelegram(tg,f.key,f.name,f.sha256);
            return;
          }
          const delBtn = ev.target && ev.target.closest ? ev.target.closest('[data-r2-delete-key]') : null;
          if (delBtn) {
            const key = delBtn.getAttribute('data-r2-delete-key');
            const name = delBtn.getAttribute('data-r2-delete-name') || 'file';
            if (!key) return;
            if (typeof window !== 'undefined' && typeof window.confirm === 'function' && !window.confirm(`Xóa file "${name}" khỏi Cloud R2 và danh sách?`)) return;
            let delRes = null;
            try {
              if (typeof cloudApiFetch === 'function') {
                delRes = await cloudApiFetch('/api/files/' + encodeURIComponent(key), { method: 'DELETE' });
              }
            } catch (err) {
              const em = (err && err.message) || 'Lỗi xoá trên Cloud';
              if (/đã khóa|409/i.test(em)) {
                if (typeof toast === 'function') toast(em, 'error');
                return;
              }
              if (typeof toast === 'function') toast('Chưa xoá được trên Cloud: ' + em, 'warn');
              return;
            }
            if (delRes && delRes.usage) renderCloudStorageUsage(delRes.usage);
            const kept = getR2FilesHistory().filter((f) => f && f.key !== key);
            try { saveR2FilesHistory(kept); } catch (_) { try { localStorage.setItem(LS_R2_FILES, JSON.stringify(kept)); } catch (__) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-cloud-r2-files]', __ && __.message ? __.message : __); } }
            renderR2FilesList();
            const freedMsg = delRes && delRes.object_removed === false
              ? `Đã gỡ liên kết (còn ${delRes.remaining_refs} bản ghi dùng chung file)`
              : `Đã xóa ${name}${delRes && delRes.freed_bytes ? ' (giải phóng ' + _fmtGBorMB(delRes.freed_bytes) + ')' : ''}`;
            if (typeof toast === 'function') toast(freedMsg, 'success');
            return;
          }
          const btn = ev.target && ev.target.closest ? ev.target.closest('[data-r2-download-key]') : null;
          if (!btn) return;
          const key = btn.getAttribute('data-r2-download-key');
          const name = btn.getAttribute('data-r2-download-name') || 'chung-tu';
          if (key) downloadEvidenceFromR2(key, name);
        });
      }
      renderCloudStorageUsage(null);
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
          <div class="text-xs" style="min-width:0;flex:1 1 100%;overflow-wrap:anywhere;"><strong>${nameEsc}</strong><br/><span class="text-muted">${_fmtBytes(f.size)} • ${when}${f.verified ? ' • SHA-256 ✓' : ''}${f.deduplicated ? ' • Khử trùng' : ''}</span></div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn-secondary btn-sm" data-r2-telegram="${keyAttr}">Gửi Telegram</button>
            <button type="button" class="btn-secondary btn-sm" data-r2-download-key="${keyAttr}" data-r2-download-name="${nameEsc}">↓ Tải về</button>
            <button type="button" class="btn-secondary btn-sm" data-r2-delete-key="${keyAttr}" data-r2-delete-name="${nameEsc}" aria-label="Xóa file ${nameEsc}" title="Xóa file" style="width:28px!important;min-width:28px!important;height:28px!important;min-height:28px!important;padding:0!important;border-radius:8px!important;display:inline-flex!important;align-items:center!important;justify-content:center!important;font-size:14px!important;">×</button>
          </div>
        </div>`;
      }).join('');
      box.innerHTML = `<div class="text-xs" style="font-weight:700;margin-top:4px;">File đã đẩy lên Cloud (${list.length}):</div>${rows}`;
    }

    async function uploadEvidenceBlobToR2(name, contentType, arrayBuffer, opts) {
      if (!arrayBuffer || arrayBuffer.byteLength === 0) {
        throw new Error('File rỗng.');
      }
      if (arrayBuffer.byteLength > R2_MAX_RAW_BYTES) {
        throw new Error(`File vượt quá giới hạn 10 MB của Worker: ${_fmtBytes(arrayBuffer.byteLength)}.`);
      }
      const o = opts || {};
      const localSha = await _sha256Hex(arrayBuffer);
      const b64 = _arrayBufToBase64(arrayBuffer);
      let res;
      try {
        res = await cloudApiFetch('/api/files/upload', {
          timeoutMs:60000,
          method: 'POST',
          body: JSON.stringify({
            name: String(name || 'evidence_file'),
            contentType: String(contentType || 'application/octet-stream'),
            base64: b64,
            sha256: localSha || undefined
          })
        });
      } catch (err) {
        const msg = String((err && err.message) || err || '');
        const isQuota = /95%|STORAGE_QUOTA_95|507/i.test(msg);
        const isNet = !isQuota && (typeof navigator !== 'undefined' && navigator.onLine === false || /failed to fetch|network|timeout|offline|503|502|500/i.test(msg));
        if (isNet && !o.fromRetry && arrayBuffer.byteLength <= 1500000) {
          const q = getR2RetryQueue().filter((x) => x && x.sha256 !== localSha);
          q.push({ name: String(name || 'evidence_file'), contentType: String(contentType || 'application/octet-stream'), base64: b64, sha256: localSha, queued_at: new Date().toISOString() });
          saveR2RetryQueue(q);
          renderCloudStorageUsage(null);
        }
        throw err;
      }
      if (localSha && res && res.sha256 && String(res.sha256).toLowerCase() !== localSha.toLowerCase()) {
        throw new Error('Xác minh SHA-256 thất bại sau khi tải lên — giữ nguyên bản gốc trên máy.');
      }
      if (res && res.usage) renderCloudStorageUsage(res.usage);
      const entry = {
        telegram: res.telegram,
        key: res.key,
        name: String(name || 'evidence_file'),
        contentType: String(contentType || 'application/octet-stream'),
        size: Number(res.size) || arrayBuffer.byteLength,
        sha256: res.sha256 || localSha || null,
        verified: Boolean(localSha && res && res.sha256 && String(res.sha256).toLowerCase() === localSha.toLowerCase()),
        deduplicated: Boolean(res && res.deduplicated),
        ref_count: Number(res && res.ref_count) || 1,
        uploaded_at: new Date().toISOString()
      };
      const hist = getR2FilesHistory().filter((x) => x && x.key !== entry.key);
      hist.unshift(entry);
      saveR2FilesHistory(hist);
      renderR2FilesList();
      if (entry.deduplicated && typeof toast === 'function') {
        toast('File đã có sẵn trên Cloud (khử trùng SHA-256, không tốn thêm dung lượng).', 'success');
      }
      return entry;
    }

    async function flushR2RetryQueue() {
      const q = getR2RetryQueue();
      if (!q.length) return { uploaded: 0, remaining: 0 };
      const kept = [];
      let uploaded = 0;
      for (const item of q) {
        try {
          const bin = atob(String(item.base64 || ''));
          const buf = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
          await uploadEvidenceBlobToR2(item.name, item.contentType, buf.buffer, { fromRetry: true });
          uploaded++;
        } catch (_) {
          kept.push(item);
        }
      }
      saveR2RetryQueue(kept);
      renderCloudStorageUsage(null);
      return { uploaded, remaining: kept.length };
    }

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('online', () => { flushR2RetryQueue().catch(() => {}); });
    }
    globalThis.AuditProRefreshCloudStorage = refreshCloudStorageUsage;
    globalThis.AuditProFlushR2RetryQueue = flushR2RetryQueue;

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
      const sent=uploaded.filter(f=>f.telegram?.sent).length;
      const duplicates=uploaded.filter(f=>f.deduplicated).length;
      const warning=uploaded.find(f=>f.telegram?.error)?.telegram.error;
      if (statusEl) statusEl.textContent = `Đã lưu ${uploaded.length} tệp trên R2. Telegram đã nhận ${sent} tệp.`
        +(duplicates?' Tệp trùng không tự gửi lại.':'')+(warning?' '+warning:'');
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
      const errorField = document.getElementById("projSampleError");
      if (!errorField?.value.trim()) {
        box.className = "alert alert-info text-xs mt-2";
        box.textContent = "Nhập sai sót mẫu (nhập 0 nếu không phát hiện sai sót).";
        return null;
      }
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
      const projText = method === 'top_value' ? 'Không áp dụng' : res.projected_error !== null ? money(res.projected_error) : 'Chưa đủ dữ liệu';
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
