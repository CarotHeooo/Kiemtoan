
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
              if (typeof toast === 'function') toast('Đã có bản AuditPro v9.75 mới — lưu xong dữ liệu rồi tải lại trang.', 'info');
              return;
            }
            _swReloaded = true;
            sessionStorage.setItem('ap_sw_reloaded_v955', '1');
            location.reload();
          } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:part-init-00-startup]', e && e.message ? e.message : e); }
        });
      }

    /* ==================== v9.30: SAO LƯU GỘP ALL-IN-ONE ==================== */
    async function exportAllInOneBackup() {
      try {
        const auditData = JSON.parse(JSON.stringify({
          audits: APP.audits || [], findings: APP.findings || [], documents: APP.documents || [],
          logs: APP.logs || [], risk_universe: APP.risk_universe || [], annual_plan: APP.annual_plan || [],
          reviews: APP.reviews || [], samples: APP.samples || [], rcm: APP.rcm || [],
          procedures: APP.procedures || [], employees: APP.employees || [], cases: APP.cases || [], library: APP.library || []
        }));
        if(!window.AccountingPro?.getState || !window.SmartScanAccounting?.scanEvidence)
          throw Error('Chờ tải đủ Kế toán và Smart Scan.');
        const snapshots=new Map();
        const read=k=>{const v=localStorage.getItem(k);snapshots.set(k,v);return v;};
        const listRaw=read('auditpro_acc_workspaces_v1');
        if(listRaw&&!Array.isArray(JSON.parse(listRaw)))throw Error('Danh sách công ty không hợp lệ.');
        read('auditpro_acc_active_ws_v1');
        const accData = (window.AccountingPro && typeof window.AccountingPro.getState === 'function')
          ? (() => {
              const activeWorkspaceId = typeof window.AccountingPro.getActiveWorkspaceId === 'function' ? window.AccountingPro.getActiveWorkspaceId() : 'default';
              const workspaces = typeof window.AccountingPro.listWorkspaces === 'function' ? window.AccountingPro.listWorkspaces() : [{ id: 'default', name: 'Hồ sơ mặc định' }];
              const states = {};
              const ids = new Set(['default', activeWorkspaceId, ...workspaces.map((w) => w && w.id).filter(Boolean)]);
              ids.forEach((rawId) => {
                const safeId = /^[a-zA-Z0-9_-]{1,48}$/.test(String(rawId)) ? String(rawId) : 'default';
                if(safeId!==rawId||['__proto__','constructor','prototype'].includes(safeId))throw Error('Mã hồ sơ không hợp lệ.');
                const wsKey = safeId === 'default' ? 'auditpro_accounting_v1' : `auditpro_accounting_v1_ws_${safeId}`;
                try {
                  const rawWs = read(wsKey);
                  if (rawWs) states[safeId] = JSON.parse(rawWs);
                } catch (e) { throw Error('Không đọc được sổ '+safeId); }
              });
              const cur = window.AccountingPro.getState();
              if (cur && activeWorkspaceId && !states[activeWorkspaceId]) states[activeWorkspaceId] = JSON.parse(JSON.stringify(cur));
              if(!AccountingPro.ledgerIsCurrent()||cur?.recoveryNotice)throw Error('Tải lại đúng sổ trước khi xuất.');
              for(const st of Object.values(states)){
                if(!st)throw Error('Thiếu sổ kế toán.');
                const valid=AccountingPro.importJsonBackup({data:st},{allowMissingChecksum:true,validateOnly:true});
                if(!valid.ok)throw Error(valid.error);
              }
              return { activeWorkspaceId, workspaces, state: states[activeWorkspaceId] || cur, states };
            })()
          : null;
        const scanRaw=read('auditpro_smart_scan_v1');
        const smartScanRaw=scanRaw===null?null:JSON.parse(scanRaw);
        if(scanRaw!==null&&!Array.isArray(smartScanRaw?.records))throw Error('Kho Smart Scan không hợp lệ.');
        const evidence=smartScanRaw?await window.SmartScanAccounting.scanEvidence(smartScanRaw.records):[];
        if(localStorage.getItem('auditpro_smart_scan_v1')!==scanRaw)
          throw Error('Smart Scan vừa thay đổi. Hãy sao lưu lại.');
        const bundle = {
          audit: auditData,
          accounting: accData,
          smart_scan: smartScanRaw,
          smart_scan_evidence: evidence, smart_scan_blob_status: 'complete', smart_scan_missing_blobs: 0
        };
        if(!window.crypto?.subtle)throw Error('Trình duyệt chưa hỗ trợ kiểm tra SHA-256.');
        const checksum = await computeSha256Hex(JSON.stringify(bundle));
        const payload = {
          app: 'AuditPro',
          backup_type: 'all_in_one',
          version: '10.90',
          schema_version: typeof DATA_SCHEMA_VERSION !== 'undefined' ? DATA_SCHEMA_VERSION : 4,
          exported_at: new Date().toISOString(),
          checksum_sha256: checksum,
          data: auditData,
          bundle
        };
        const passEl = document.getElementById('backupEncPass');
        const pass = (passEl && passEl.value || '').trim();
        let outStr = JSON.stringify(payload);
        let fileName = `AuditPro_AllInOne_v1090_${todayISO()}.json`;
        let isEnc = false;
        if(pass&&typeof encryptBackupPayload!=='function')throw Error('Không thể mã hóa, chưa xuất file.');
        if (pass && window.crypto && crypto.subtle && typeof encryptBackupPayload === 'function') {
          const enc = await encryptBackupPayload(outStr, pass);
          outStr = JSON.stringify(enc);
          fileName = `AuditPro_AllInOne_v1090_${todayISO()}.enc.json`;
          isEnc = true;
        }
        const blob = new Blob([outStr], { type: 'application/json' });
        if(blob.size>50*1024*1024)throw Error('Bản sao vượt giới hạn phục hồi 50 MB. CẦN XÁC NHẬN.');
        for(const [k,v] of snapshots)if(localStorage.getItem(k)!==v)throw Error('Dữ liệu vừa thay đổi. Xuất lại bản sao lưu.');
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = fileName;
        document.body.appendChild(a); a.click(); a.remove();
        URL.revokeObjectURL(url);
        try { localStorage.setItem('auditpro_last_backup_v1', new Date().toISOString()); } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:part-init-01-backup-all]', e && e.message ? e.message : e); }
        await addLog(isEnc ? 'Sao lưu All-in-One mã hóa' : 'Sao lưu All-in-One', `Kiểm toán + Kế toán + Smart Scan • SHA-256: ${checksum.slice(0, 16)}...`, '');
        toast(isEnc ? 'Đã xuất sao lưu All-in-One (mã hóa AES-GCM)' : 'Đã xuất sao lưu All-in-One (Kiểm toán + Kế toán + Smart Scan)', 'success');
      } catch (err) {
        toast('Lỗi sao lưu All-in-One: ' + (err && err.message ? err.message : String(err)), 'error');
      }
    }
    window.exportAllInOneBackup = exportAllInOneBackup;
    /* ==================== END ALL-IN-ONE ==================== */

    /* ==================== v9.32: BÁO CÁO TELEGRAM / ZALO ==================== */
    function formatVndShort(n) {
      const v = Number(n) || 0;
      return Math.round(v).toLocaleString('vi-VN') + 'đ';
    }

    function buildTelegramSummaryReport() {
      const audits = Array.isArray(APP.audits) ? APP.audits : [];
      const findings = Array.isArray(APP.findings) ? APP.findings : [];
      const procedures = Array.isArray(APP.procedures) ? APP.procedures : [];
      const samples = Array.isArray(APP.samples) ? APP.samples : [];
      const highCount = findings.filter((f) => f && /cao|high|nghiêm trọng|critical/i.test(String(f.severity || f.risk || f.level || ''))).length;
      const medCount = findings.filter((f) => f && /trung bình|medium|tb/i.test(String(f.severity || f.risk || f.level || ''))).length;
      const lowCount = Math.max(0, findings.length - highCount - medCount);
      const now = new Date();
      const stamp = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

      const lines = [
        `📊 BÁO CÁO TÓM TẮT AUDITPRO`,
        `🕒 ${stamp}`,
        ``,
        `🔍 KIỂM TOÁN`,
        `• Cuộc kiểm toán: ${audits.length}`,
        `• Phát hiện: ${findings.length} (Cao: ${highCount} | TB: ${medCount} | Thấp: ${lowCount})`,
        `• Thủ tục / Mẫu: ${procedures.length} / ${samples.length}`
      ];

      if (window.AccountingPro && typeof window.AccountingPro.computeFinancialStatements === 'function') {
        try {
          const book = window.AccountingPro.getState();
          if (!window.AccountingPro.ledgerIsCurrent() || book.recoveryNotice) throw Error('Sổ không còn hiện hành.');
          const fsData = window.AccountingPro.computeFinancialStatements() || {};
          const wsName = (typeof window.AccountingPro.getActiveWorkspaceId === 'function') ? window.AccountingPro.getActiveWorkspaceId() : 'default';
          const entries = (book.journalEntries || []).filter(e => e && !e.voided && (!e.status || e.status==='posted') &&
            (!book.periodStart || !book.periodEnd || !e.date || (book.periodStart<=e.date && e.date<=book.periodEnd)));
          const rev = Number(fsData.revenue);
          const exp = Number(fsData.expenses);
          const profit = Number(fsData.netProfit);
          lines.push(``);
          lines.push(`📒 KẾ TOÁN (Hồ sơ: ${wsName} · Kỳ ${book.periodLabel || book.periodStart || "chưa chọn"})`);
          lines.push(`• Bút toán đã ghi sổ: ${entries.length}`);
          if (!entries.length) lines.push('Chưa có bút toán đã ghi trong kỳ. Tệp tải lên R2 chưa được tính vào sổ.');
          else if (![rev,exp,profit].every(Number.isFinite)) lines.push('Chưa xác định được kết quả kinh doanh.');
          else {
            lines.push(`• Doanh thu: ${formatVndShort(rev)}`);
            lines.push(`• Chi phí: ${formatVndShort(exp)}`);
            lines.push(`• Lợi nhuận: ${formatVndShort(profit)}`);
            if (fsData.balancedBS !== undefined) {
              lines.push(`• BCTC cân đối: ${fsData.balancedBS ? '✅ Có' : '⚠️ Cần kiểm tra'}`);
            }
          }
          if (typeof window.AccountingPro.computeTaxSummary === 'function') {
            const tx = window.AccountingPro.computeTaxSummary() || {};
            if (tx.vatOut || tx.vatIn) {
              lines.push(`• Thuế GTGT đầu ra / vào: ${formatVndShort(tx.vatOut)} / ${formatVndShort(tx.vatIn)}`);
            }
          }
        } catch (e) {
          lines.push(``);
          lines.push('📒 KẾ TOÁN: Không đọc được số liệu. Hãy kiểm tra sổ trên máy.');
        }
      }

      lines.push(``);
      lines.push(`🔒 Chỉ gửi số liệu tổng hợp (đã loại thông tin MST/CCCD/STK).`);
      return lines.join('\n').slice(0, 3900);
    }

    async function copyTelegramReport() {
      const text = buildTelegramSummaryReport();
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(text);
          toast('Đã copy báo cáo tóm tắt — dán vào Zalo hoặc Telegram', 'success');
          return { ok: true, text };
        }
      } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:part-init-02-telegram-zalo]', e && e.message ? e.message : e); }
      if (typeof setCloudSyncStatus === 'function') setCloudSyncStatus(text, 'info');
      toast('Đã tạo báo cáo tóm tắt (không truy cập được clipboard)', 'warn');
      return { ok: false, text };
    }

    async function setupTelegramWebhookFromApp() {
      setCloudSyncStatus('Đang cài lại Webhook Telegram...', 'info');
      try {
        const res = await cloudApiFetch('/api/telegram/set-webhook', { method: 'POST' });
        if (res && res.ok) {
          setCloudSyncStatus('Đã cài lại Webhook Telegram thành công: ' + (res.webhook || ''), 'ok');
          if (typeof toast === 'function') toast('Đã cài lại Webhook Telegram — hãy gõ /menu trong Telegram', 'success');
        } else {
          setCloudSyncStatus('Cài Webhook chưa thành công: ' + ((res && res.error) || 'kiểm tra quyền admin / AUTH_TOKEN'), 'err');
        }
        return res;
      } catch (err) {
        const msg = err && err.message ? err.message : String(err);
        setCloudSyncStatus('Lỗi cài Webhook Telegram: ' + msg, 'err');
        if (typeof toast === 'function') toast('Lỗi cài Webhook Telegram', 'error');
        return { ok: false, error: msg };
      }
    }
    window.setupTelegramWebhookFromApp = setupTelegramWebhookFromApp;

    async function checkTelegramWebhookInfo() {
      setCloudSyncStatus('Đang kiểm tra trạng thái Webhook Telegram...', 'info');
      try {
        const res = await cloudApiFetch('/api/telegram/info', { method: 'GET' });
        const hook = (res && res.webhook) || {};
        const pending = Number(hook.pending_update_count) || 0;
        const lastErr = hook.last_error_message ? String(hook.last_error_message) : 'Không có';
        const urlStr = hook.url ? String(hook.url) : '(chưa cài)';
        const botName = (res && res.bot && res.bot.username) ? '@' + res.bot.username : 'bot';
        const summary = `Bot ${botName} • URL: ${urlStr} • Chờ xử lý: ${pending} • Lỗi gần nhất: ${lastErr}`;
        setCloudSyncStatus(summary, hook.last_error_message ? 'err' : 'ok');
        return { ok: true, summary, webhook: hook };
      } catch (err) {
        const msg = err && err.message ? err.message : String(err);
        setCloudSyncStatus('Không kiểm tra được Webhook: ' + msg, 'err');
        return { ok: false, error: msg };
      }
    }
    window.checkTelegramWebhookInfo = checkTelegramWebhookInfo;

    async function sendTelegramReport() {
      const text = buildTelegramSummaryReport();
      if (typeof setCloudSyncStatus === 'function') setCloudSyncStatus('Đang gửi báo cáo tóm tắt lên Telegram qua Cloud...', 'info');
      try {
        const res = await cloudApiFetch('/api/telegram', {
          method: 'POST',
          body: JSON.stringify({ text })
        });
        if (!res?.ok || !Number.isInteger(res.sent) || res.sent<1) throw Error('Chưa có xác nhận gửi báo cáo từ Telegram.');
        if (typeof setCloudSyncStatus === 'function') setCloudSyncStatus('Đã gửi báo cáo tóm tắt sang Telegram thành công.', 'ok');
        try { await addLog('Gửi báo cáo Telegram', `Đã gửi tóm tắt (${text.length} ký tự) qua Cloud Worker.`, ''); } catch { console.warn('Không lưu được nhật ký gửi Telegram.'); }
        toast('Đã gửi báo cáo sang Telegram', 'success');
        return { ok: true, res };
      } catch (err) {
        const msg = err && err.message ? err.message : String(err);
        if (typeof setCloudSyncStatus === 'function') {
          setCloudSyncStatus(`Chưa gửi được Telegram: ${msg}.`, 'err');
        }
        toast('Chưa gửi được Telegram: ' + msg, 'error');
        return { ok: false, error: msg, text };
      }
    }

    window.buildTelegramSummaryReport = buildTelegramSummaryReport;
    window.copyTelegramReport = copyTelegramReport;
    window.sendTelegramReport = sendTelegramReport;
    /* ==================== END TELEGRAM / ZALO ==================== */

    /* ==================== v9.33: TÀI KHOẢN CLOUD v2, LIÊN KẾT TELEGRAM & ADMIN ==================== */
    function escCloud(s) {
      return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;').replace(/`/g, '&#96;');
    }
    function formatCloudSyncTime(ts) {
      if (ts === null || ts === undefined || ts === '' || ts === 0 || ts === '0') return 'Chưa lưu';
      const s = String(ts).trim();
      if (!s || /^1970-01-01/.test(s)) return 'Chưa lưu';
      const ms = /^\d+$/.test(s) ? Number(s) : Date.parse(s);
      if (!Number.isFinite(ms) || ms <= 0) return 'Chưa lưu';
      const d = new Date(ms);
      if (d.getUTCFullYear() <= 1970 && ms < 86400000) return 'Chưa lưu';
      const pad = (n) => String(n).padStart(2, '0');
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    }

    function updateHeaderUserBadge(ses) {
      const nameEl = document.getElementById('headerUserName');
      const pillEl = document.getElementById('headerUserPill');
      if (!nameEl) return;
      if (ses && ses.user) {
        const label = String(ses.user.display_name || ses.user.username || '').trim() || 'Đã đăng nhập';
        nameEl.textContent = label;
        if (pillEl) pillEl.setAttribute('title', `@${ses.user.username || ''} (${ses.user.role || 'user'}) — bấm để quản lý / đăng xuất`);
      } else {
        nameEl.textContent = 'Chưa đăng nhập';
        if (pillEl) pillEl.setAttribute('title', 'Chưa đăng nhập — bấm để mở khung đăng nhập');
      }
    }

    function closeHeaderUserMenu() {
      const dd = document.getElementById('headerUserDropdown');
      const pill = document.getElementById('headerUserPill');
      if (dd) { dd.classList.remove('open'); dd.style.display = 'none'; }
      if (pill) pill.setAttribute('aria-expanded', 'false');
    }

    function renderHeaderUserDropdown() {
      const ses = getCloudSession();
      const nameEl = document.getElementById('hudDisplayName');
      const userEl = document.getElementById('hudUsername');
      const detEl = document.getElementById('hudDetails');
      if (!detEl) return;
      if (!ses || !ses.user) {
        if (nameEl) nameEl.textContent = 'Chưa đăng nhập';
        if (userEl) userEl.textContent = 'Bấm Đăng nhập để tải dữ liệu riêng';
        detEl.innerHTML = '<div class="hud-row"><span class="hud-label">Trạng thái</span><span class="hud-val">Khách</span></div>';
        return;
      }
      const u = ses.user;
      if (nameEl) nameEl.textContent = String(u.display_name || u.username || 'User');
      if (userEl) userEl.textContent = `@${u.username || ''}`;
      const roleLabel = u.role === 'admin' ? 'Admin (quản trị user)' : 'Thành viên';
      const tgLabel = ses.telegram_linked ? '✅ Đã liên kết' : '⚪ Chưa liên kết';
      const isAccActive = Boolean(document.getElementById('view-accounting') && document.getElementById('view-accounting').classList.contains('active'));
      const activeModeLabel = isAccActive ? '📒 Kế toán' : '🔍 Kiểm toán';
      const audCount = Array.isArray(APP.audits) ? APP.audits.length : 0;
      const fndCount = Array.isArray(APP.findings) ? APP.findings.length : 0;
      const docCount = Array.isArray(APP.documents) ? APP.documents.length : 0;
      let accCount = 0;
      try {
        if (window.AccountingPro && typeof window.AccountingPro.getState === 'function') {
          const st = window.AccountingPro.getState() || {};
          accCount = (Array.isArray(st.journalEntries) ? st.journalEntries.length : 0) + (Array.isArray(st.vouchers) ? st.vouchers.length : 0);
        }
      } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:part-init-03-cloud-account]', e && e.message ? e.message : e); }
      const cfg = getCloudSyncConfig();
      const lastSync = formatCloudSyncTime(cfg.lastSyncAt);
      detEl.innerHTML = [
        `<div class="hud-row"><span class="hud-label">Quyền</span><span class="hud-val">${escCloud(roleLabel)}</span></div>`,
        `<div class="hud-row"><span class="hud-label">Telegram</span><span class="hud-val">${escCloud(tgLabel)}</span></div>`,
        `<div class="hud-row"><span class="hud-label">Đang mở</span><span class="hud-val">${escCloud(activeModeLabel)}</span></div>`,
        `<div class="hud-row"><span class="hud-label">Dữ liệu Kiểm toán</span><span class="hud-val">${audCount} KT • ${fndCount} PH • ${docCount} TL</span></div>`,
        `<div class="hud-row"><span class="hud-label">Dữ liệu Kế toán</span><span class="hud-val">${accCount} chứng từ / bút toán</span></div>`,
        `<div class="hud-row"><span class="hud-label">Cloud gần nhất</span><span class="hud-val">${escCloud(lastSync)}</span></div>`,
        `<div class="hud-row"><span class="hud-label">Loại dữ liệu</span><span class="hud-val">${(audCount || fndCount || docCount) && accCount ? 'Kiểm toán + Kế toán' : (accCount ? 'Kế toán' : 'Kiểm toán')}</span></div>`
      ].join('');
    }

    function closeHeaderUserMenuSafe() {
      const dd = document.getElementById('headerUserDropdown');
      const pill = document.getElementById('headerUserPill');
      if (dd) { dd.classList.remove('open'); dd.style.display = 'none'; }
      if (pill) pill.setAttribute('aria-expanded', 'false');
    }

    function toggleHeaderUserMenu(ev) {
      try {
        if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
        if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
        const ses = getCloudSession();
        if (!ses || !ses.user) {
          showCloudAuthGate();
          return;
        }
        const dd = document.getElementById('headerUserDropdown');
        const pill = document.getElementById('headerUserPill');
        if (!dd) return;
        const willOpen = !dd.classList.contains('open');
        if (willOpen) {
          renderHeaderUserDropdown();
          dd.classList.add('open');
          dd.style.display = 'block';
          if (pill) pill.setAttribute('aria-expanded', 'true');
        } else {
          closeHeaderUserMenuSafe();
        }
      } catch (err) {
        if (typeof toast === 'function') toast('Lỗi mở menu tài khoản: ' + (err && err.message ? err.message : String(err)), 'error');
      }
    }

    if (typeof document !== 'undefined') {
      document.addEventListener('click', (ev) => {
        const wrap = document.getElementById('headerUserWrap');
        const dd = document.getElementById('headerUserDropdown');
        if (dd && dd.classList.contains('open') && wrap && !wrap.contains(ev.target)) {
          closeHeaderUserMenu();
        }
      });
    }

    function switchSettingsTab(tabKey) {
      const allowed = ['ai', 'cloud', 'backup', 'security'];
      const key = allowed.includes(tabKey) ? tabKey : 'ai';
      document.querySelectorAll('.settings-tab-btn').forEach((b) => {
        const active = b.dataset.settingsTab === key;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      document.querySelectorAll('.settings-tab-panel').forEach((p) => {
        p.classList.toggle('active', p.dataset.settingsPanel === key);
      });
      try { sessionStorage.setItem('auditpro_settings_tab', key); } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:part-init-03-cloud-account]', e && e.message ? e.message : e); }
    }
    if (typeof window !== 'undefined') window.switchSettingsTab = switchSettingsTab;
    function openCloudAccountPanel() {
      const ses = getCloudSession();
      if (!ses || !ses.user) {
        showCloudAuthGate();
        return;
      }
      if (typeof switchTab === 'function') switchTab('settings');
      switchSettingsTab('cloud');
      setTimeout(() => {
        const card = document.getElementById('cloudSyncCard');
        if (card && typeof card.scrollIntoView === 'function') card.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
    }

    function showCloudAuthGate() {
      const gate = document.getElementById('cloudAuthGate');
      if (!gate) return;
      gate.classList.add('open');
      if (document.body) document.body.classList.add('auth-locked');
      const remEl = document.getElementById('gateRememberMe');
      const rem = getCloudRememberPref();
      if (remEl) remEl.checked = rem;
      const uEl = document.getElementById('gateLoginUser');
      if (uEl && !uEl.value && rem) {
        try {
          const savedU = localStorage.getItem(LS_CLOUD_SAVED_USER) || '';
          if (savedU) uEl.value = savedU;
        } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:part-init-03-cloud-account]', e && e.message ? e.message : e); }
      }
    }

    function hideCloudAuthGate() {
      const gate = document.getElementById('cloudAuthGate');
      if (gate) gate.classList.remove('open');
      if (document.body) document.body.classList.remove('auth-locked');
    }

    function toggleGatePassVisibility() {
      const passEl = document.getElementById('gateLoginPass');
      const btnEl = document.getElementById('gateLoginPassToggle');
      if (!passEl) return;
      const show = passEl.type === 'password';
      passEl.type = show ? 'text' : 'password';
      if (btnEl) btnEl.textContent = show ? 'Ẩn' : 'Hiện';
    }

    async function gateLoginSubmit() {
      const uEl = document.getElementById('gateLoginUser');
      const pEl = document.getElementById('gateLoginPass');
      const remEl = document.getElementById('gateRememberMe');
      const msgEl = document.getElementById('gateLoginMsg');
      const btnEl = document.getElementById('gateLoginSubmitBtn');
      const username = String(uEl ? uEl.value : '').trim().toLowerCase();
      const password = String(pEl ? pEl.value : '');
      const remember = remEl ? Boolean(remEl.checked) : true;
      const showMsg = (txt, isErr) => {
        if (!msgEl) return;
        msgEl.style.display = '';
        msgEl.className = 'alert text-xs mt-2 ' + (isErr ? 'alert-danger' : 'alert-info');
        msgEl.textContent = txt;
      };
      if (!username || !password) return showMsg('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.', true);
      const url = (typeof getCloudSyncConfig === 'function' ? getCloudSyncConfig().url : DEFAULT_CLOUD_WORKER_URL) || DEFAULT_CLOUD_WORKER_URL;
      if (btnEl) { btnEl.disabled = true; btnEl.textContent = 'Đang đăng nhập...'; }
      showMsg('Đang xác thực & tải dữ liệu riêng từ Cloudflare...', false);
      try {
        const resp = await fetch(url + '/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password })
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok || !data.ok || !data.token) {
          throw new Error(data.error || `HTTP ${resp.status}`);
        }
        const prevUserId = (function () { try { return localStorage.getItem(LS_ACTIVE_CLOUD_USER) || ''; } catch (e) { return ''; } })();
        const newUserId = String(data.user && data.user.id || '');
        if (newUserId && prevUserId !== newUserId && typeof clearLocalDataForAccountSwitch === 'function') {
          await clearLocalDataForAccountSwitch();
        }
        try { if (newUserId) localStorage.setItem(LS_ACTIVE_CLOUD_USER, newUserId); } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:part-init-03-cloud-account]', e && e.message ? e.message : e); }
        setCloudRememberPref(remember);
        try {
          if (remember && username) localStorage.setItem(LS_CLOUD_SAVED_USER, username);
          else localStorage.removeItem(LS_CLOUD_SAVED_USER);
        } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:part-init-03-cloud-account]', e && e.message ? e.message : e); }
        setCloudSession({ token: data.token, expires_at: data.expires_at, user: data.user, telegram_linked: false }, remember);
        if (pEl) { pEl.value = ''; pEl.type = 'password'; }
        const tgBtn = document.getElementById('gateLoginPassToggle');
        if (tgBtn) tgBtn.textContent = 'Hiện';
        if (msgEl) msgEl.style.display = 'none';
        hideCloudAuthGate();
        if (data.user && data.user.must_change_password) {
          showForceChangePassword();
          return;
        }
        await cloudRefreshAccount();
        if (typeof cloudSyncPull === 'function') await cloudSyncPull(true);
        if (data.user && data.user.role === 'admin' && typeof adminLoadUsersList === 'function') adminLoadUsersList();
        if (typeof toast === 'function') toast(`Xin chào ${data.user.display_name || data.user.username}!`, 'success');
      } catch (err) {
        showMsg('Đăng nhập thất bại: ' + (err && err.message ? err.message : String(err)), true);
      } finally {
        if (btnEl) { btnEl.disabled = false; btnEl.textContent = '🔑 Đăng nhập'; }
      }
    }

    function initCloudAuthGate() {
      const ses = getCloudSession();
      updateHeaderUserBadge(ses);
      if (!ses || !ses.user) {
        showCloudAuthGate();
      } else {
        hideCloudAuthGate();
      }
    }

    function renderCloudAccountUI() {
      const loginForm = document.getElementById('cloudLoginForm');
      const infoBox = document.getElementById('cloudAccountInfo');
      const sumEl = document.getElementById('cloudAccountSummary');
      const adminBox = document.getElementById('cloudAdminUsersBox');
      const ses = getCloudSession();
      updateHeaderUserBadge(ses);
      if (!ses || !ses.user) {
        showCloudAuthGate();
      } else {
        hideCloudAuthGate();
      }
      if (!loginForm || !infoBox) return;
      if (!ses || !ses.user) {
        loginForm.style.display = '';
        infoBox.style.display = 'none';
        if (adminBox) adminBox.style.display = 'none';
        const remEl = document.getElementById('cloudRememberMe');
        const rem = getCloudRememberPref();
        if (remEl) remEl.checked = rem;
        const userEl = document.getElementById('cloudLoginUser');
        if (userEl && !userEl.value && rem) {
          try {
            const savedU = localStorage.getItem(LS_CLOUD_SAVED_USER) || '';
            if (savedU) userEl.value = savedU;
          } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:part-init-03-cloud-account]', e && e.message ? e.message : e); }
        }
        return;
      }
      loginForm.style.display = 'none';
      infoBox.style.display = '';
      if (sumEl) {
        const tgBadge = ses.telegram_linked ? '✅ Đã liên kết' : '⚪ Chưa liên kết';
        const roleLabel = ses.user.role === 'admin' ? 'Admin' : 'Thành viên';
        sumEl.innerHTML = `<strong>${escCloud(ses.user.display_name || ses.user.username)}</strong> (@${escCloud(ses.user.username)}) • Quyền: <strong>${roleLabel}</strong> • Telegram: <strong>${tgBadge}</strong>`;
      }
      if (adminBox) adminBox.style.display = ses.user.role === 'admin' ? '' : 'none';
    }

    async function cloudLoginAccount() {
      const urlEl = document.getElementById('cloudWorkerUrl');
      const userEl = document.getElementById('cloudLoginUser');
      const passEl = document.getElementById('cloudLoginPass');
      const url = normalizeCloudUrl(urlEl ? urlEl.value : DEFAULT_CLOUD_WORKER_URL);
      const username = String(userEl ? userEl.value : '').trim().toLowerCase();
      const password = String(passEl ? passEl.value : '');
      const _isValidCloudUrl = /^https:\/\/[^/\s]+/i.test(url) || /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/i.test(url);
      if (!_isValidCloudUrl) {
        return setCloudSyncStatus('Worker URL bắt buộc dùng HTTPS (chỉ cho phép HTTP trên localhost/127.0.0.1).', 'err');
      }
      if (!username || !password) {
        return setCloudSyncStatus('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.', 'warn');
      }
      const prev = getCloudSyncConfig();
      persistCloudSyncConfig({ url, token: '', lastPullAt: prev.lastPullAt, lastSyncAt: prev.lastSyncAt });
      setCloudSyncStatus('Đang đăng nhập...', 'info');
      try {
        const resp = await fetch(url + '/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username, password })
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok || !data.ok || !data.token) {
          throw new Error(data.error || `HTTP ${resp.status}`);
        }
        const prevUserId = (function () { try { return localStorage.getItem(LS_ACTIVE_CLOUD_USER) || ''; } catch (e) { return ''; } })();
        const newUserId = String(data.user && data.user.id || '');
        const switchedAccount = Boolean(newUserId && prevUserId !== newUserId);
        if (switchedAccount) {
          await clearLocalDataForAccountSwitch();
        }
        try { if (newUserId) localStorage.setItem(LS_ACTIVE_CLOUD_USER, newUserId); } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:part-init-03-cloud-account]', e && e.message ? e.message : e); }
        const remEl = document.getElementById('cloudRememberMe');
        const remember = remEl ? Boolean(remEl.checked) : getCloudRememberPref();
        setCloudRememberPref(remember);
        try {
          if (remember && username) localStorage.setItem(LS_CLOUD_SAVED_USER, username);
          else localStorage.removeItem(LS_CLOUD_SAVED_USER);
        } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:part-init-03-cloud-account]', e && e.message ? e.message : e); }
        setCloudSession({ token: data.token, expires_at: data.expires_at, user: data.user, telegram_linked: false }, remember);
        if (passEl) { passEl.value = ''; passEl.type = 'password'; }
        const tgBtn = document.getElementById('cloudLoginPassToggle');
        if (tgBtn) tgBtn.textContent = 'Hiện';
        if (data.user && data.user.must_change_password) {
          showForceChangePassword();
          toast('Vui lòng đổi mật khẩu tạm trước khi sử dụng dữ liệu', 'warn');
          return;
        }
        await cloudRefreshAccount();
        if (typeof cloudSyncPull === 'function') {
          setCloudSyncStatus(`Đang tải toàn bộ dữ liệu riêng của @${data.user.username} từ Cloudflare...`, 'info');
          await cloudSyncPull(true);
        }
        if (data.user && data.user.role === 'admin') adminLoadUsersList();
        toast(`Đã đăng nhập @${data.user.username} & nạp dữ liệu riêng từ Cloud`, 'success');
      } catch (err) {
        const msg = err && err.message ? err.message : String(err);
        setCloudSyncStatus('Đăng nhập thất bại: ' + msg, 'err');
        toast('Đăng nhập thất bại: ' + msg, 'error');
      }
    }

    async function cloudRefreshAccount() {
      const ses = getCloudSession();
      if (!ses) { renderCloudAccountUI(); return; }
      try {
        const me = await cloudApiFetch('/api/auth/me', { method: 'GET' });
        setCloudSession({ token: ses.token, expires_at: ses.expires_at, user: me.user, telegram_linked: Boolean(me.telegram_linked) }, ses.remember);
        renderCloudAccountUI();
        setCloudSyncStatus(`Đã đăng nhập @${me.user.username} • Telegram: ${me.telegram_linked ? 'Đã liên kết' : 'Chưa liên kết'}`, 'ok');
      } catch (err) {
        const msg = err && err.message ? err.message : String(err);
        if (msg.includes('(401)')) {
          setCloudSession(null);
          renderCloudAccountUI();
        }
        setCloudSyncStatus('Không làm mới được tài khoản: ' + msg, 'warn');
      }
    }

    async function cloudLogoutAccount() {
      const doLogout = async () => {
        try { await cloudApiFetch('/api/auth/logout', { method: 'POST' }); } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:part-init-03-cloud-account]', e && e.message ? e.message : e); }
        setCloudSession(null);
        try { localStorage.removeItem(LS_ACTIVE_CLOUD_USER); } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:part-init-03-cloud-account]', e && e.message ? e.message : e); }
        await clearLocalDataForAccountSwitch();
        const resEl = document.getElementById('cloudTgLinkResult');
        if (resEl) { resEl.style.display = 'none'; resEl.innerHTML = ''; }
        renderCloudAccountUI();
        setCloudSyncStatus('Đã đăng xuất và dọn cache cục bộ — dữ liệu vẫn an toàn trên Cloudflare.', 'info');
        toast('Đã đăng xuất & tách sạch dữ liệu cục bộ', 'info');
      };
      if (typeof openConfirm === 'function') {
        openConfirm(
          'Đăng xuất & tách dữ liệu cục bộ',
          'Nhắc: hãy bấm ☁️ Lưu trên Cloud trước nếu bạn vừa sửa dữ liệu chưa lưu lên Cloud. Khi đăng xuất, dữ liệu tạm trên máy này sẽ được dọn sạch để tài khoản sau không bao giờ bị chồng chéo. Tiếp tục?',
          doLogout
        );
      } else {
        await doLogout();
      }
    }

    async function cloudCreateTelegramLinkCode() {
      const resEl = document.getElementById('cloudTgLinkResult');
      try {
        const data = await cloudApiFetch('/api/telegram/link-code', { method: 'POST' });
        const cmd = data.command || (`/link ${data.code}`);
        if (resEl) {
          resEl.style.display = '';
          resEl.className = 'alert alert-info text-xs mt-2';
          resEl.innerHTML = `Gửi lệnh này vào bot <strong>AuditPro</strong> trên Telegram (hết hạn sau 10 phút): <code style="font-size:13px;font-weight:700;">${escCloud(cmd)}</code> <button type="button" class="btn-secondary btn-sm" data-ap-act="copyText" data-ap-a="${escCloud(cmd)}">Copy</button>`;
        }
        toast('Đã tạo mã liên kết Telegram: ' + data.code, 'success');
      } catch (err) {
        const msg = err && err.message ? err.message : String(err);
        setCloudSyncStatus('Lỗi tạo mã liên kết Telegram: ' + msg, 'err');
        toast('Lỗi tạo mã Telegram: ' + msg, 'error');
      }
    }

    async function cloudTestTelegramLink() {
      try {
        const data = await cloudApiFetch('/api/telegram/test', { method: 'GET' });
        toast(data && data.ok ? 'Đã gửi tin thử sang Telegram' : 'Không gửi được tin thử', data && data.ok ? 'success' : 'error');
        await cloudRefreshAccount();
      } catch (err) {
        const msg = err && err.message ? err.message : String(err);
        toast('Thử Telegram thất bại: ' + msg, 'error');
        setCloudSyncStatus('Thử Telegram thất bại: ' + msg, 'warn');
      }
    }

    async function cloudUnlinkTelegram() {
      try {
        await cloudApiFetch('/api/telegram/link', { method: 'DELETE' });
        await cloudRefreshAccount();
        const resEl = document.getElementById('cloudTgLinkResult');
        if (resEl) { resEl.style.display = 'none'; resEl.innerHTML = ''; }
        toast('Đã hủy liên kết Telegram cho tài khoản này', 'info');
      } catch (err) {
        toast('Hủy liên kết thất bại: ' + (err && err.message ? err.message : String(err)), 'error');
      }
    }

    function showForceChangePassword(prefillCur) {
      const ov = document.getElementById('cloudForcePassOverlay');
      if (ov) ov.style.display = 'flex';
      const cur = document.getElementById('forceCurPass');
      if (cur && prefillCur) cur.value = prefillCur;
      const msg = document.getElementById('forcePassMsg');
      if (msg) { msg.style.display = 'none'; msg.textContent = ''; }
    }
    function hideForceChangePassword() {
      const ov = document.getElementById('cloudForcePassOverlay');
      if (ov) ov.style.display = 'none';
      ['forceCurPass', 'forceNewPass', 'forceConfirmPass'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.value = '';
      });
    }
    window.showForceChangePassword = showForceChangePassword;
    window.hideForceChangePassword = hideForceChangePassword;

    async function performChangePassword(current_password, new_password) {
      const data = await cloudApiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ current_password, new_password })
      });
      if (data && data.token && data.user) {
        const remember = typeof getCloudRememberPref === 'function' ? getCloudRememberPref() : true;
        setCloudSession({ token: data.token, expires_at: data.expires_at, user: data.user, telegram_linked: false }, remember);
      }
      return data;
    }

    async function submitForceChangePassword(ev) {
      if (ev && ev.preventDefault) ev.preventDefault();
      const cur = String((document.getElementById('forceCurPass') || {}).value || '');
      const next = String((document.getElementById('forceNewPass') || {}).value || '');
      const conf = String((document.getElementById('forceConfirmPass') || {}).value || '');
      const msg = document.getElementById('forcePassMsg');
      const showErr = (t) => { if (msg) { msg.textContent = t; msg.style.display = 'block'; msg.style.color = '#9fa8da'; } };
      if (!cur || next.length < 8) return showErr('Mật khẩu mới phải từ 8 ký tự trở lên.');
      if (next !== conf) return showErr('Xác nhận mật khẩu mới không khớp.');
      try {
        await performChangePassword(cur, next);
        hideForceChangePassword();
        if (typeof cloudRefreshAccount === 'function') await cloudRefreshAccount();
        if (typeof cloudSyncPull === 'function') await cloudSyncPull(true);
        if (typeof toast === 'function') toast('Đã đổi mật khẩu thành công!', 'success');
      } catch (err) {
        showErr('Đổi mật khẩu thất bại: ' + (err && err.message ? err.message : String(err)));
      }
      return false;
    }
    window.submitForceChangePassword = submitForceChangePassword;

    async function submitSettingsChangePassword() {
      const cur = String((document.getElementById('settingsCurPass') || {}).value || '');
      const next = String((document.getElementById('settingsNewPass') || {}).value || '');
      const conf = String((document.getElementById('settingsConfirmPass') || {}).value || '');
      const msg = document.getElementById('settingsChangePassMsg');
      const showMsg = (t, isErr) => { if (msg) { msg.textContent = t; msg.style.display = 'block'; msg.style.color = isErr ? '#9fa8da' : '#16a34a'; } };
      if (!cur || next.length < 8) return showMsg('Nhập mật khẩu hiện tại và mật khẩu mới (≥ 8 ký tự).', true);
      if (next !== conf) return showMsg('Xác nhận mật khẩu mới không khớp.', true);
      try {
        await performChangePassword(cur, next);
        ['settingsCurPass', 'settingsNewPass', 'settingsConfirmPass'].forEach((id) => {
          const el = document.getElementById(id);
          if (el) el.value = '';
        });
        showMsg('Đã đổi mật khẩu thành công.', false);
        if (typeof toast === 'function') toast('Đã đổi mật khẩu tài khoản', 'success');
      } catch (err) {
        showMsg('Lỗi đổi mật khẩu: ' + (err && err.message ? err.message : String(err)), true);
      }
    }
    window.submitSettingsChangePassword = submitSettingsChangePassword;

    async function adminResetUserPassword(userId, username) {
      const tempPass = prompt(`Nhập mật khẩu tạm mới cho @${username} (tối thiểu 8 ký tự):`);
      if (tempPass === null) return;
      if (String(tempPass).length < 8) return toast('Mật khẩu tạm phải từ 8 ký tự.', 'warn');
      try {
        await cloudApiFetch('/api/admin/users/' + encodeURIComponent(userId) + '/reset-password', {
          method: 'POST',
          body: JSON.stringify({ password: String(tempPass) })
        });
        toast(`Đã reset mật khẩu @${username} (bắt buộc đổi khi đăng nhập lại)`, 'success');
        adminLoadUsersList();
      } catch (err) {
        toast('Lỗi reset mật khẩu: ' + (err && err.message ? err.message : String(err)), 'error');
      }
    }
    window.adminResetUserPassword = adminResetUserPassword;

    async function adminLoadUsersList() {
      const box = document.getElementById('adminUsersList');
      if (!box) return;
      try {
        const data = await cloudApiFetch('/api/admin/users', { method: 'GET' });
        const users = Array.isArray(data.users) ? data.users : [];
        if (!users.length) { box.textContent = 'Chưa có tài khoản nào.'; return; }
        box.innerHTML = users.map((u) => {
          const st = u.disabled ? '🔒 Đã khóa' : '🟢 Hoạt động';
          const actBtn = u.role === 'admin'
            ? ''
            : ` <span style="display:inline-flex; gap:4px; flex-wrap:wrap;"><button type="button" class="btn-secondary btn-sm" data-ap-act="adminResetUserPassword" data-ap-a="${escCloud(u.id)}" data-ap-b="${escCloud(u.username)}">Reset MK</button><button type="button" class="btn-secondary btn-sm" data-ap-act="adminToggleUser" data-ap-a="${escCloud(u.id)}" data-ap-b="${u.disabled ? 'false' : 'true'}">${u.disabled ? 'Mở khóa' : 'Khóa'}</button></span>`;
          return `<div style="padding:5px 0; border-bottom:1px solid var(--border); display:flex; justify-content:space-between; align-items:center; gap:6px;">
            <span><strong>@${escCloud(u.username)}</strong> (${escCloud(u.display_name || u.username)}) • ${escCloud(u.role)} • ${st}</span>${actBtn}
          </div>`;
        }).join('');
      } catch (err) {
        box.textContent = 'Lỗi tải danh sách: ' + (err && err.message ? err.message : String(err));
      }
    }

    async function adminCreateUserAccount() {
      const uEl = document.getElementById('adminNewUsername');
      const dEl = document.getElementById('adminNewDisplayName');
      const pEl = document.getElementById('adminNewPassword');
      const username = String(uEl ? uEl.value : '').trim().toLowerCase();
      const display_name = String(dEl ? dEl.value : '').trim();
      const password = String(pEl ? pEl.value : '');
      if (!username || !password) return toast('Nhập tên đăng nhập và mật khẩu tạm.', 'warn');
      try {
        const data = await cloudApiFetch('/api/admin/users', {
          method: 'POST',
          body: JSON.stringify({ username, display_name, password })
        });
        if (uEl) uEl.value = '';
        if (dEl) dEl.value = '';
        if (pEl) pEl.value = '';
        toast(`Đã tạo tài khoản @${data.user.username} (dữ liệu riêng trên Cloud)`, 'success');
        await adminLoadUsersList();
      } catch (err) {
        toast('Tạo tài khoản lỗi: ' + (err && err.message ? err.message : String(err)), 'error');
      }
    }

    async function adminToggleUser(id, disabled) {
      try {
        await cloudApiFetch('/api/admin/users/' + encodeURIComponent(id), {
          method: 'PATCH',
          body: JSON.stringify({ disabled: Boolean(disabled) })
        });
        toast(disabled ? 'Đã khóa tài khoản' : 'Đã mở khóa tài khoản', 'success');
        await adminLoadUsersList();
      } catch (err) {
        toast('Cập nhật lỗi: ' + (err && err.message ? err.message : String(err)), 'error');
      }
    }

    window.cloudLoginAccount = cloudLoginAccount;
    window.cloudRefreshAccount = cloudRefreshAccount;
    window.cloudLogoutAccount = cloudLogoutAccount;
    window.cloudCreateTelegramLinkCode = cloudCreateTelegramLinkCode;
    window.cloudTestTelegramLink = cloudTestTelegramLink;
    window.cloudUnlinkTelegram = cloudUnlinkTelegram;
    window.adminLoadUsersList = adminLoadUsersList;
    window.adminCreateUserAccount = adminCreateUserAccount;
    window.adminToggleUser = adminToggleUser;
    if (typeof window !== 'undefined') {
      window.openCloudAccountPanel = openCloudAccountPanel;
      window.switchSettingsTab = switchSettingsTab;
      window.showCloudAuthGate = showCloudAuthGate;
      window.hideCloudAuthGate = hideCloudAuthGate;
      window.toggleGatePassVisibility = toggleGatePassVisibility;
      window.gateLoginSubmit = gateLoginSubmit;
      window.initCloudAuthGate = initCloudAuthGate;
      window.updateHeaderUserBadge = updateHeaderUserBadge;
      window.toggleHeaderUserMenu = toggleHeaderUserMenu;
      window.closeHeaderUserMenu = closeHeaderUserMenu;
      window.renderHeaderUserDropdown = renderHeaderUserDropdown;
    }
    if (typeof document !== 'undefined') {
      if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => { try { initCloudAuthGate(); } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:part-init-03-cloud-account]', e && e.message ? e.message : e); } });
      } else {
        try { initCloudAuthGate(); } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:part-init-03-cloud-account]', e && e.message ? e.message : e); }
      }
    }
    Object.assign(window,{renderCloudAccountUI,formatCloudSyncTime,closeHeaderUserMenuSafe});
    window.clearLocalDataForAccountSwitch = clearLocalDataForAccountSwitch;
    window.collectAppStateItemsForCloud = collectAppStateItemsForCloud;
    window.applyAppStateItemFromCloud = applyAppStateItemFromCloud;
    /* ==================== END CLOUD v2 ACCOUNT ==================== */
    })();
