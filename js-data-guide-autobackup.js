    function renderGuide() {
      const inp = document.getElementById('guideSearch');
      if (inp && inp.value) filterGuide();
    }
    function filterGuide() {
      const q = (document.getElementById('guideSearch')?.value || '').trim().toLowerCase();
      let shown = 0;
      document.querySelectorAll('#guideGrid .guide-card').forEach((card) => {
        const hay = ((card.getAttribute('data-guide') || '') + ' ' + card.textContent).toLowerCase();
        const ok = !q || hay.includes(q);
        card.classList.toggle('hidden', !ok);
        card.classList.toggle('open', !!q && ok);
        if (ok) shown++;
      });
      const empty = document.getElementById('guideEmpty');
      if (empty) empty.classList.toggle('hidden', shown > 0);
    }
    function auditBackupPayload() {
      return {
        app: 'AuditPro', version: '3.0', schema_version: DATA_SCHEMA_VERSION,
        exported_at: new Date().toISOString(),
        prefs_safe: { provider: APP.prefs.provider, model: APP.prefs.model, ocrLang: APP.prefs.ocrLang, theme: APP.prefs.theme, maskSensitive: APP.prefs.maskSensitive, userRole: APP.prefs.userRole, splitThreshold: APP.prefs.splitThreshold },
        audits: APP.audits, findings: APP.findings, documents: APP.documents, logs: APP.logs,
        risk_universe: APP.risk_universe, annual_plan: APP.annual_plan, reviews: APP.reviews, samples: APP.samples, rcm: APP.rcm,
        procedures: APP.procedures || [], employees: APP.employees || [], cases: APP.cases || [], library: APP.library || []
      };
    }
    function listAuditAutoBackups() {
      try {
        const arr = JSON.parse(localStorage.getItem(LS_AUDIT_AUTO_BACKUPS) || '[]');
        return Array.isArray(arr) ? arr.filter((x) => x && x.payload && x.checksum) : [];
      } catch (e) { return []; }
    }
    async function createAuditAutoBackup(reason, showToast) {
      try {
        const payload = auditBackupPayload();
        const payloadJson = JSON.stringify(payload);
        if (payloadJson.length > 3500000) {
          if (showToast) toast('Dữ liệu quá lớn cho sao lưu trong máy. Hãy xuất JSON hoặc đẩy R2.', 'warn');
          return { ok: false, error: 'too-large' };
        }
        const checksum = await sha256Hex(payloadJson);
        const snap = { at: new Date().toISOString(), reason: String(reason || 'Tự động'), checksum, payload };
        const list = [snap].concat(listAuditAutoBackups()).slice(0, 3);
        localStorage.setItem(LS_AUDIT_AUTO_BACKUPS, JSON.stringify(list));
        try { localStorage.setItem(LS_LAST_BACKUP, snap.at); } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-data-guide-autobackup]', e && e.message ? e.message : e); }
        renderAuditAutoBackupStatus();
        renderSelfReviewCard();
        if (showToast) toast('Đã sao lưu tự động trong máy (' + list.length + '/3 bản)', 'success');
        return { ok: true, at: snap.at, count: list.length };
      } catch (e) {
        if (showToast) toast('Không sao lưu tự động được: ' + (e && e.message ? e.message : String(e)), 'error');
        return { ok: false, error: String(e && e.message || e) };
      }
    }
    function renderAuditAutoBackupStatus() {
      const el = document.getElementById('auditAutoBackupStatus');
      if (!el) return;
      const list = listAuditAutoBackups();
      el.textContent = list.length
        ? list.map((x, i) => `Bản ${i + 1}: ${new Date(x.at).toLocaleString('vi-VN')} • ${x.reason}`).join(' | ')
        : 'Chưa có bản sao lưu tự động nào. Bấm Sao lưu ngay để tạo bản đầu tiên.';
    }
    async function restoreAuditAutoBackup(index) {
      const list = listAuditAutoBackups();
      const _idx = (index === undefined || index === null || index === '') ? 0 : Number(index);
      if (!Number.isInteger(_idx) || _idx < 0 || _idx >= list.length) return toast('Chỉ số bản sao lưu không hợp lệ.', 'error');
      const snap = list[_idx];
      if (!snap) return toast('Chưa có bản sao lưu tự động nào.', 'warn');
      const payloadJson = JSON.stringify(snap.payload);
      const checksum = await sha256Hex(payloadJson);
      if (checksum !== snap.checksum) return toast('Bản sao lưu đã hỏng (checksum không khớp), không khôi phục.', 'error');
      openConfirm('Khôi phục sao lưu tự động', `Khôi phục bản ${new Date(snap.at).toLocaleString('vi-VN')} (${snap.reason})? Dữ liệu hiện tại sẽ được sao lưu tự động trước.`, async () => {
        const before = await createAuditAutoBackup('Trước khi khôi phục sao lưu tự động', false);
        if (!before.ok) return toast('Không sao lưu được dữ liệu hiện tại nên chưa khôi phục.', 'error');
        const data = snap.payload;
        const stores = ['audits','findings','documents','logs','risk_universe','annual_plan','reviews','samples','rcm','procedures','employees','cases','library'];
        for (const store of stores) {
          await dbClear(store);
          for (const rec of (Array.isArray(data[store]) ? data[store] : [])) await dbPut(store, rec);
          APP[store] = Array.isArray(data[store]) ? data[store] : [];
        }
        migrateDataDefaults();
        renderAll();
        renderAuditAutoBackupStatus();
        await addLog('Khôi phục sao lưu tự động', `${snap.at} • ${snap.reason || ''}`);
        toast('Đã khôi phục bản sao lưu tự động', 'success');
      });
    }
    function computeSelfReviewSummary() {
      const audits = APP.audits || [];
      const findings = AuditEvidence.current(APP.findings||[],APP.documents);
      const docs = APP.documents || [];
      const draftAudits = audits.filter((a) => a.self_review_status !== 'Đã tự soát' && a.status !== 'Hoàn thành').length;
      const draftFindings = findings.filter((f) => f.self_review_status !== 'Đã tự soát' && f.status !== 'Đã đóng').length;
      const noEvidence = findings.filter((f) => f.status !== 'Đã đóng' && !(Array.isArray(f.doc_refs) && f.doc_refs.length)).length;
      const overdue = findings.filter((f) => typeof isOverdue === 'function' && isOverdue(f)).length;
      const backups = listAuditAutoBackups();
      const lastBackupAt = backups.length ? backups[0].at : '';
      const backupAgeDays = lastBackupAt ? Math.floor((Date.now() - new Date(lastBackupAt).getTime()) / 86400000) : 999;
      return { draftAudits, draftFindings, noEvidence, overdue, docs: docs.length, lastBackupAt, backupAgeDays };
    }
    function renderSelfReviewCard() {
      const box = document.getElementById('selfReviewBox');
      if (!box) return;
      const r = computeSelfReviewSummary();
      const backupText = r.lastBackupAt ? `Sao lưu gần nhất ${new Date(r.lastBackupAt).toLocaleString('vi-VN')}` : 'Chưa sao lưu tự động';
      box.innerHTML = `
        <div>${esc(backupText)}${r.backupAgeDays >= 7 ? ' • <strong>Đã quá 7 ngày, nên sao lưu ngay.</strong>' : ''}</div>
        <div class="self-review-grid">
          <button type="button" class="self-review-item" data-ap-act="switchTab" data-ap-a="audits"><strong>${r.draftAudits}</strong>Cuộc kiểm toán còn Nháp</button>
          <button type="button" class="self-review-item" data-ap-act="switchTab" data-ap-a="findings"><strong>${r.draftFindings}</strong>Phát hiện còn Nháp</button>
          <button type="button" class="self-review-item" data-ap-act="switchTab" data-ap-a="findings"><strong>${r.noEvidence}</strong>Phát hiện thiếu bằng chứng</button>
          <button type="button" class="self-review-item" data-ap-act="switchTab" data-ap-a="findings"><strong>${r.overdue}</strong>Kiến nghị quá hạn</button>
        </div>`;
    }
    const _v916RefreshDashboard = refreshDashboard;
    refreshDashboard = function() {
      _v916RefreshDashboard();
      renderSelfReviewCard();
    };
    const _v916OpenFindingModal = openFindingModal;
    openFindingModal = function(id = null, presetAuditId = null) {
      _v916OpenFindingModal(id, presetAuditId);
      const f = id ? (APP.findings || []).find((x) => x.id === id) : null;
      const el = document.getElementById('fnSelfReview');
      if (el) el.value = f && f.self_review_status ? f.self_review_status : 'Nháp';
    };
    const _v916SwitchTab = switchTab;
    switchTab = function(tabName) {
      _v916SwitchTab(tabName);
      if (tabName === 'settings') renderAuditAutoBackupStatus();
      if (tabName === 'dashboard') renderSelfReviewCard();
    };

    async function openAuditCleanupModal() {
      const _esc = (typeof esc === "function") ? esc : (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));
      const existing = document.getElementById('auditCleanupOverlay');
      if (existing) existing.remove();
      const list = listAuditAutoBackups();
      const items = list.map((x, i) => {
        let kb = 0;
        try { kb = Math.max(1, Math.round(JSON.stringify(x).length / 1024)); } catch (_) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-data-guide-autobackup]', _ && _.message ? _.message : _); }
        return { kind: 'auto', idx: i, label: `Bản sao lưu #${i + 1}: ${new Date(x.at).toLocaleString('vi-VN')}`, sub: `${x.reason || 'Tự động'} • ~${kb} KB`, kb };
      });
      let scanKb = 0, scanSnapshot='';
      try {
        scanSnapshot = localStorage.getItem('auditpro_smart_scan_acc_v1') || '';
        if (scanSnapshot) scanKb = Math.max(1, Math.round(scanSnapshot.length / 1024));
      } catch (_) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-data-guide-autobackup]', _ && _.message ? _.message : _); }
      let cacheKeys = [];
      try {
        if (typeof caches !== 'undefined' && caches.keys) cacheKeys = (await caches.keys()).filter(k=>/^auditpro-cache-v\d+\.\d+$/.test(k));
      } catch (_) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-data-guide-autobackup]', _ && _.message ? _.message : _); }
      const logsAtOpen=[...(APP.logs||[])].sort((a,b)=>String(b.time||'').localeCompare(String(a.time||'')));
      const logCount = (typeof APP !== 'undefined' && APP && Array.isArray(APP.logs)) ? APP.logs.length : 0;

      const overlay = document.createElement('div');
      overlay.id = 'auditCleanupOverlay';
      overlay.style.cssText = 'position:fixed;inset:0;z-index:9990;background:rgba(4,9,20,.72);display:flex;align-items:center;justify-content:center;padding:14px;';
      const rowsHtml = items.map((it) => `
          <label style="display:flex;gap:10px;align-items:flex-start;padding:10px;border:1px solid rgba(148,163,184,.2);border-radius:10px;background:#111c30;cursor:pointer;">
            <input type="checkbox" class="ac-chk" data-kind="${it.kind}" data-idx="${it.idx}" data-kb="${it.kb}" style="margin-top:2px;width:16px;height:16px;" />
            <span style="flex:1;min-width:0;">
              <span style="display:block;font-size:13px;font-weight:600;color:#e2e8f0;">${_esc(it.label)}</span>
              <span style="display:block;font-size:11.5px;color:#94a3b8;">${_esc(it.sub)}</span>
            </span>
          </label>`).join('');

      const cacheHtml = cacheKeys.length ? `
        <label style="display:flex;gap:10px;align-items:flex-start;padding:10px;border:1px solid rgba(148,163,184,.2);border-radius:10px;background:#111c30;cursor:pointer;">
          <input type="checkbox" class="ac-chk" data-kind="sw_cache" data-idx="0" data-kb="0" style="margin-top:2px;width:16px;height:16px;" />
          <span style="flex:1;min-width:0;">
            <span style="display:block;font-size:13px;font-weight:600;color:#e2e8f0;">Bộ nhớ đệm của AuditPro</span>
            <span style="display:block;font-size:11.5px;color:#94a3b8;">${cacheKeys.length} kho đệm. Cần có mạng để tải lại ứng dụng sau khi xóa.</span>
          </span>
        </label>` : '';

      const scanHtml = scanKb > 0 ? `
        <label style="display:flex;gap:10px;align-items:flex-start;padding:10px;border:1px solid rgba(148,163,184,.2);border-radius:10px;background:#111c30;cursor:pointer;">
          <input type="checkbox" class="ac-chk" data-kind="smart_scan" data-idx="0" data-kb="${scanKb}" style="margin-top:2px;width:16px;height:16px;" />
          <span style="flex:1;min-width:0;">
            <span style="display:block;font-size:13px;font-weight:600;color:#e2e8f0;">Dữ liệu tạm Smart Scan phiên bản cũ</span>
            <span style="display:block;font-size:11.5px;color:#94a3b8;">Lịch sử/bản nháp quét tạm • ~${scanKb} KB</span>
          </span>
        </label>` : '';

      const logsHtml = logCount > 20 ? `
        <label style="display:flex;gap:10px;align-items:flex-start;padding:10px;border:1px solid rgba(148,163,184,.2);border-radius:10px;background:#111c30;cursor:pointer;">
          <input type="checkbox" class="ac-chk" data-kind="trim_logs" data-idx="0" data-kb="${Math.max(1, Math.round((logCount - 20) * 0.2))}" style="margin-top:2px;width:16px;height:16px;" />
          <span style="flex:1;min-width:0;">
            <span style="display:block;font-size:13px;font-weight:600;color:#e2e8f0;">Thu gọn lịch sử thao tác</span>
            <span style="display:block;font-size:11.5px;color:#94a3b8;">Xóa ${logCount - 20} dòng cũ, giữ 20 dòng gần nhất</span>
          </span>
        </label>` : '';

      const emptyHtml = (!rowsHtml && !cacheHtml && !scanHtml && !logsHtml)
        ? '<div style="font-size:12.5px;color:#94a3b8;padding:10px;text-align:center;">Không có mục tạm hay cache nào cần dọn.</div>'
        : '';

      overlay.innerHTML = `
        <div style="width:100%;max-width:440px;max-height:86vh;display:flex;flex-direction:column;gap:10px;background:#0f1b30;border:1px solid rgba(148,163,184,.28);border-radius:16px;padding:14px;color:#e2e8f0;box-shadow:0 20px 60px rgba(0,0,0,.55);">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <strong style="font-size:15px;">Dọn dẹp bộ nhớ & file tùy chọn</strong>
            <button type="button" id="acCloseBtn" style="width:28px;height:28px;min-height:28px;border-radius:8px;border:1px solid rgba(148,163,184,.25);background:#16243d;color:#e2e8f0;font-size:16px;padding:0;cursor:pointer;">×</button>
          </div>
          <div style="font-size:12px;color:#94a3b8;line-height:1.4;">Chỉ xóa các mục bạn tích chọn. Cuộc kiểm toán, phát hiện và chứng từ đang lưu không bị ảnh hưởng.</div>
          <label style="display:flex;align-items:center;gap:8px;font-size:12.5px;font-weight:600;cursor:pointer;">
            <input type="checkbox" id="acSelectAll" style="width:15px;height:15px;" /> Chọn tất cả
          </label>
          <div style="display:flex;flex-direction:column;gap:8px;overflow-y:auto;max-height:46vh;padding-right:2px;">
            ${rowsHtml}${cacheHtml}${scanHtml}${logsHtml}${emptyHtml}
          </div>
          <div id="acSummary" style="font-size:12px;color:#93c5fd;">Đã chọn: 0 mục</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <button type="button" id="acCancelBtn" class="btn-secondary btn-sm" style="height:40px;">Hủy</button>
            <button type="button" id="acDeleteBtn" class="btn-secondary btn-sm" style="height:40px;" disabled>Xóa mục đã chọn</button>
          </div>
        </div>
      `;
      document.body.appendChild(overlay);

      const close = () => overlay.remove();
      const chks = () => Array.from(overlay.querySelectorAll('.ac-chk'));
      const updateSum = () => {
        const sel = chks().filter((c) => c.checked);
        const kb = sel.reduce((s, c) => s + (Number(c.dataset.kb) || 0), 0);
        const sumEl = overlay.querySelector('#acSummary');
        const delBtn = overlay.querySelector('#acDeleteBtn');
        if (sumEl) sumEl.textContent = `Đã chọn: ${sel.length} mục${kb ? ` (~${kb} KB)` : ''}`;
        if (delBtn) delBtn.disabled = sel.length === 0;
      };
      overlay.querySelector('#acCloseBtn').addEventListener('click', close);
      overlay.querySelector('#acCancelBtn').addEventListener('click', close);
      overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
      overlay.querySelector('#acSelectAll').addEventListener('change', (e) => {
        chks().forEach((c) => { c.checked = e.target.checked; });
        updateSum();
      });
      chks().forEach((c) => c.addEventListener('change', updateSum));
      overlay.querySelector('#acDeleteBtn').addEventListener('click', async () => {
        const sel = chks().filter((c) => c.checked);
        if (!sel.length) return;
        if (typeof window !== 'undefined' && typeof window.confirm === 'function' && !window.confirm(`Xóa ${sel.length} mục đã chọn? Không thể hoàn tác.`)) return;
        const dropIdx = new Set(sel.filter((c) => c.dataset.kind === 'auto').map((c) => Number(c.dataset.idx)));
        const del=overlay.querySelector('#acDeleteBtn');
        if(del.disabled)return;
        del.disabled=true;
        try {
          if (dropIdx.size) {
            const now=listAuditAutoBackups();
            if(JSON.stringify(now)!==JSON.stringify(list))throw Error('Bản sao lưu đã thay đổi. Mở lại danh sách để chọn đúng bản.');
            localStorage.setItem(LS_AUDIT_AUTO_BACKUPS, JSON.stringify(now.filter((_, i)=>!dropIdx.has(i))));
          }
          if(sel.some(c=>c.dataset.kind==='smart_scan')){
            if(localStorage.getItem('auditpro_smart_scan_acc_v1')!==scanSnapshot)throw Error('Bản nháp đã thay đổi.');
            localStorage.removeItem('auditpro_smart_scan_acc_v1');
          }
          if(sel.some(c=>c.dataset.kind==='sw_cache'))await Promise.all(cacheKeys.map(k=>caches.delete(k)));
          if(sel.some(c=>c.dataset.kind==='trim_logs')){
            // Delete only the old entries visible at selection, in one transaction.
            const ids=new Set(logsAtOpen.slice(20).map(l=>l.id));
            if(APP.db&&!APP.memMode)await new Promise((resolve,reject)=>{
              const tx=APP.db.transaction('logs','readwrite');
              tx.oncomplete=resolve;
              tx.onabort=()=>reject(tx.error||Error('Không thể dọn nhật ký.'));
              const store=tx.objectStore('logs');
              for(const id of ids)store.delete(id);
            });
            APP.logs=APP.logs.filter(l=>!ids.has(l.id));
            if(typeof renderLogs==='function')renderLogs();
          }
        } catch(e) {
          close();
          toast('Dọn dẹp chưa hoàn tất. '+e.message,'error');
          return;
        }
        if (typeof renderAuditAutoBackupStatus === 'function') renderAuditAutoBackupStatus();
        if (typeof checkStorageQuota === 'function') { try { await checkStorageQuota(); } catch (_) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-data-guide-autobackup]', _ && _.message ? _.message : _); } }
        if (typeof toast === 'function') toast(`Đã dọn dẹp ${sel.length} mục đã chọn.`, 'success');
        close();
      });
    }
    if (typeof window !== "undefined") window.openAuditCleanupModal = openAuditCleanupModal;
