/* AuditPro v9.59 — Module 16/20: audit-16-guide-auto-backup.js
 * Hướng dẫn, tự soát, sao lưu tự động và định nghĩa khởi tạo app.
 * Thứ tự nạp cố định trong index.html; không đổi thứ tự nếu chưa kiểm thử hồi quy.
 */
    /* ==================== v9.16: HƯỚNG DẪN + TỰ SOÁT + SAO LƯU TỰ ĐỘNG (1 người dùng) ==================== */
    const LS_AUDIT_AUTO_BACKUPS = 'auditpro_auto_backups_v1';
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
        try { localStorage.setItem(LS_LAST_BACKUP, snap.at); } catch (e) {}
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
      const snap = list[Number(index) || 0];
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
      const findings = APP.findings || [];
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
          <button type="button" class="self-review-item" onclick="switchTab('audits')"><strong>${r.draftAudits}</strong>Cuộc kiểm toán còn Nháp</button>
          <button type="button" class="self-review-item" onclick="switchTab('findings')"><strong>${r.draftFindings}</strong>Phát hiện còn Nháp</button>
          <button type="button" class="self-review-item" onclick="switchTab('findings')"><strong>${r.noEvidence}</strong>Phát hiện thiếu bằng chứng</button>
          <button type="button" class="self-review-item" onclick="switchTab('findings')"><strong>${r.overdue}</strong>Kiến nghị quá hạn</button>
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

    /* Khởi tạo được gọi ở audit-20-bootstrap.js sau khi mọi module đã nạp. */
    async function initAuditPro() {
      loadPrefs();
      applyTheme(APP.prefs.theme);
      await openDB();
      APP.audits = await dbGetAll('audits');
      APP.findings = await dbGetAll('findings');
      APP.documents = await dbGetAll('documents');
      APP.logs = await dbGetAll('logs');
      APP.risk_universe = await dbGetAll('risk_universe');
      APP.annual_plan = await dbGetAll('annual_plan');
      APP.reviews = await dbGetAll('reviews');
      APP.samples = await dbGetAll('samples');
      APP.rcm = await dbGetAll('rcm');
      APP.employees = await dbGetAll('employees');
      APP.cases = await dbGetAll('cases');
      APP.library = await dbGetAll('library');
      APP.procedures = await dbGetAll('procedures');
      await seedIfEmpty();
      migrateDataDefaults();
      await seedPhase2IfEmpty();
      updateHeaderRolePill();
      checkPinOnStart();
      renderAll();
      renderSelfReviewCard();
      renderAuditAutoBackupStatus();
      try {
        const _bk = listAuditAutoBackups();
        const _age = _bk.length ? Date.now() - new Date(_bk[0].at).getTime() : Infinity;
        if (_age > 86400000) createAuditAutoBackup('Tự động khi mở app (bản cũ hơn 1 ngày)', false);
      } catch (e) {}
      if (!isSampleSeedSkipped() && (!APP.library || APP.library.length === 0)) { await seedLegalLibrary(false); }
      if (!isSampleSeedSkipped() && Array.isArray(APP.library) && !APP.library.some((x) => x.id === 'lib_90_2026_ttbtc')) { await seedLegalLibrary(false); }
      populateSingleAuditSelect();
      loadCloudSyncUI();
      renderSlaTracker();
      if (typeof renderSmartAlerts === 'function') renderSmartAlerts();
      initAutoHideTabBar();

      if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
        navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((reg) => {
          if (reg && typeof reg.update === 'function') reg.update().catch(() => {});
        }).catch(() => {});
        let _swReloaded = false;
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          try {
            if (_swReloaded || sessionStorage.getItem('ap_sw_reloaded_v955') === '1') return;
            const ae = document.activeElement;
            const isEditing = ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.isContentEditable);
            if (isEditing) {
              if (typeof toast === 'function') toast('Đã có bản AuditPro v9.59 mới — lưu xong dữ liệu rồi tải lại trang.', 'info');
              return;
            }
            _swReloaded = true;
            sessionStorage.setItem('ap_sw_reloaded_v955', '1');
            location.reload();
          } catch (e) {}
        });
      }
    }
