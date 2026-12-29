// AuditPro · Đọc AGENTS.md trước khi sửa. AP06–07 · Bảo toàn dữ liệu, trạng thái và 4 theme. Sửa part-* theo build.json.

    (async function init() {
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
      } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:part-init-00-startup]', e && e.message ? e.message : e); }
      const _lib90 = Array.isArray(APP.library) ? APP.library.find((x) => x.id === 'lib_90_2026_ttbtc') : null;
      if (!isSampleSeedSkipped() && (!APP.library || APP.library.length === 0 || !_lib90 || !String(_lib90.notes || '').includes('52 biểu mẫu'))) { await seedLegalLibrary(false); }
      populateSingleAuditSelect();
      loadCloudSyncUI();
      renderSlaTracker();
      if (typeof renderSmartAlerts === 'function') renderSmartAlerts();
      initAutoHideTabBar();

      if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
        // Keep unsaved edits, including forms where the user has moved focus.
        let controlled = Boolean(navigator.serviceWorker.controller);
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          if (controlled) toast('Đã có bản AuditPro mới — lưu xong dữ liệu rồi tải lại trang.', 'info');
          controlled = true;
        });
        navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((reg) => {
          if (reg && typeof reg.update === 'function') reg.update().catch(() => {});
        }).catch(() => {});
      }

