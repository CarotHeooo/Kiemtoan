/* AuditPro v9.59 — Module 15/20: audit-15-cloud-sync-r2.js
 * Đồng bộ Cloudflare, tệp bằng chứng R2, giao diện dự phóng.
 * Thứ tự nạp cố định trong index.html; không đổi thứ tự nếu chưa kiểm thử hồi quy.
 */
    /* ==================== CLOUD SYNC (Cloudflare Workers + D1 + R2) v8.29 ==================== */
    const LS_CLOUD_CFG = 'auditpro_cloud_cfg_v1';
    const DEFAULT_CLOUD_WORKER_URL = 'https://auditpro-api.maxtnoob.workers.dev';
    const CLOUD_SYNC_BATCH_SIZE = 400; // Giới hạn backend là 500 bản ghi/lượt

    function normalizeCloudUrl(url) {
      return String(url || '').trim().replace(/\/+$/, '');
    }

    function formatCloudDateTimeVN(value) {
      const raw = String(value || '').trim();
      if (!raw) return '';
      const d = new Date(raw);
      if (Number.isNaN(d.getTime())) return raw.slice(0, 19).replace('T', ' ');
      try {
        const parts = new Intl.DateTimeFormat('en-GB', {
          timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
          hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
        }).formatToParts(d);
        const p = {};
        parts.forEach((part) => { p[part.type] = part.value; });
        return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
      } catch (e) {
        return raw.slice(0, 19).replace('T', ' ');
      }
    }

    const LS_CLOUD_SESSION = 'auditpro_cloud_session_v2';
    const LS_CLOUD_SAVED_USER = 'auditpro_cloud_saved_username_v1';
    const LS_CLOUD_REMEMBER = 'auditpro_cloud_remember_v1';

    function getCloudRememberPref() {
      try {
        const v = localStorage.getItem(LS_CLOUD_REMEMBER);
        return v === null ? true : v === '1';
      } catch (e) { return true; }
    }

    function setCloudRememberPref(remember) {
      try { localStorage.setItem(LS_CLOUD_REMEMBER, remember ? '1' : '0'); } catch (e) {}
    }

    function getCloudSession() {
      const checkStorage = (st) => {
        if (!st) return null;
        try {
          const raw = st.getItem(LS_CLOUD_SESSION);
          if (!raw) return null;
          const parsed = JSON.parse(raw);
          if (!parsed || !parsed.token) { st.removeItem(LS_CLOUD_SESSION); return null; }
          if (parsed.expires_at && String(parsed.expires_at) <= new Date().toISOString()) {
            st.removeItem(LS_CLOUD_SESSION);
            return null;
          }
          return parsed;
        } catch (e) {
          try { st.removeItem(LS_CLOUD_SESSION); } catch (_) {}
          return null;
        }
      };
      return checkStorage(typeof localStorage !== 'undefined' ? localStorage : null)
        || checkStorage(typeof sessionStorage !== 'undefined' ? sessionStorage : null);
    }

    function setCloudSession(ses, rememberOpt) {
      const remember = (rememberOpt === undefined) ? getCloudRememberPref() : Boolean(rememberOpt);
      try {
        if (!ses || !ses.token) {
          if (typeof localStorage !== 'undefined') localStorage.removeItem(LS_CLOUD_SESSION);
          if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(LS_CLOUD_SESSION);
          return;
        }
        const payload = JSON.stringify({
          token: String(ses.token),
          expires_at: String(ses.expires_at || ''),
          user: ses.user || null,
          telegram_linked: Boolean(ses.telegram_linked),
          remember: remember
        });
        if (remember) {
          if (typeof localStorage !== 'undefined') localStorage.setItem(LS_CLOUD_SESSION, payload);
          if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(LS_CLOUD_SESSION);
        } else {
          if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(LS_CLOUD_SESSION, payload);
          if (typeof localStorage !== 'undefined') localStorage.removeItem(LS_CLOUD_SESSION);
        }
      } catch (e) {}
    }

    function toggleCloudPassVisibility() {
      const passEl = document.getElementById('cloudLoginPass');
      const btnEl = document.getElementById('cloudLoginPassToggle');
      if (!passEl) return;
      const show = passEl.type === 'password';
      passEl.type = show ? 'text' : 'password';
      if (btnEl) btnEl.textContent = show ? 'Ẩn' : 'Hiện';
    }
    if (typeof window !== 'undefined') window.toggleCloudPassVisibility = toggleCloudPassVisibility;

    function getCloudSyncConfig() {
      let cfg = { url: DEFAULT_CLOUD_WORKER_URL, token: '', lastPullAt: '', lastSyncAt: '' };
      try {
        const raw = localStorage.getItem(LS_CLOUD_CFG);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            cfg.url = normalizeCloudUrl(parsed.url || DEFAULT_CLOUD_WORKER_URL);
            cfg.token = String(parsed.token || '').trim();
            cfg.lastPullAt = String(parsed.lastPullAt || '');
            cfg.lastSyncAt = String(parsed.lastSyncAt || '');
          }
        }
      } catch (e) {}
      if (!cfg.token && globalThis._ephemeralAuthToken) cfg.token = String(globalThis._ephemeralAuthToken).trim();
      const ses = getCloudSession();
      if (ses && ses.token) cfg.token = String(ses.token).trim();
      return cfg;
    }

    function persistCloudSyncConfig(cfg) {
      try {
        localStorage.setItem(LS_CLOUD_CFG, JSON.stringify({
          url: normalizeCloudUrl(cfg.url),
          token: '',
          lastPullAt: String(cfg.lastPullAt || ''),
          lastSyncAt: String(cfg.lastSyncAt || '')
        }));
      } catch (e) {}
    }

    function setCloudSyncStatus(msg, level) {
      const el = document.getElementById('cloudSyncStatus');
      if (!el) return;
      el.className = 'alert text-xs mt-2 ' + (level === 'ok' ? 'alert-success' : level === 'err' ? 'alert-danger' : level === 'warn' ? 'alert-warn' : 'alert-info');
      el.textContent = String(msg || '');
    }

    function loadCloudSyncUI() {
      const cfg = getCloudSyncConfig();
      const urlEl = document.getElementById('cloudWorkerUrl');
      const tokEl = document.getElementById('cloudAuthToken');
      if (urlEl) urlEl.value = cfg.url || DEFAULT_CLOUD_WORKER_URL;
      if (tokEl) tokEl.value = cfg.token || '';
      if (typeof renderCloudAccountUI === 'function') renderCloudAccountUI();
      const activeSes = getCloudSession();
      if (activeSes && activeSes.user) {
        const last = cfg.lastSyncAt ? ` • Đồng bộ gần nhất: ${formatCloudDateTimeVN(cfg.lastSyncAt)}` : '';
        setCloudSyncStatus(`Đã đăng nhập @${activeSes.user.username} (${activeSes.user.role}) • ${cfg.url}${last}`, 'ok');
      } else if (cfg.url && cfg.token) {
        const last = cfg.lastSyncAt ? ` • Đồng bộ gần nhất: ${formatCloudDateTimeVN(cfg.lastSyncAt)}` : '';
        setCloudSyncStatus(`Đã cấu hình URL: ${cfg.url}${last} — hãy đăng nhập tài khoản để dùng Backend v2.`, 'info');
      } else {
        setCloudSyncStatus('Hãy đăng nhập bằng tài khoản AuditPro (tên đăng nhập & mật khẩu) ở khung trên.', 'info');
      }
      if (typeof renderR2FilesList === 'function') renderR2FilesList();
      const listEl = document.getElementById('cloudBackupList');
      if (listEl && !listEl._boundCloudRestore) {
        listEl._boundCloudRestore = true;
        listEl.addEventListener('click', (ev) => {
          const delBtn = ev.target && ev.target.closest ? ev.target.closest('[data-cloud-delete-id]') : null;
          if (delBtn) { cloudDeleteBackup(delBtn.getAttribute('data-cloud-delete-id')); return; }
          const delAllBtn = ev.target && ev.target.closest ? ev.target.closest('[data-cloud-delete-all]') : null;
          if (delAllBtn) { cloudDeleteAllBackups(); return; }
          const btn = ev.target && ev.target.closest ? ev.target.closest('[data-cloud-restore-id]') : null;
          if (!btn) return;
          const id = btn.getAttribute('data-cloud-restore-id');
          if (id) cloudRestoreBackup(id);
        });
      }
    }

    function saveCloudSyncConfig() {
      const urlEl = document.getElementById('cloudWorkerUrl');
      const tokEl = document.getElementById('cloudAuthToken');
      const url = normalizeCloudUrl(urlEl ? urlEl.value : '');
      const token = String(tokEl ? tokEl.value : '').trim();
      if (!/^https?:\/\/[^/\s]+/i.test(url)) {
        setCloudSyncStatus('Worker URL không hợp lệ (cần bắt đầu bằng https://).', 'err');
        if (typeof toast === 'function') toast('Worker URL không hợp lệ.', 'error');
        return false;
      }
      const prev = getCloudSyncConfig();
      globalThis._ephemeralAuthToken = token || '';
      persistCloudSyncConfig({ url, token: '', lastPullAt: prev.lastPullAt, lastSyncAt: prev.lastSyncAt });
      if (urlEl) urlEl.value = url;
      setCloudSyncStatus(token ? `Đã lưu cấu hình Cloud Sync (${url}).` : 'Đã lưu Worker URL — vui lòng nhập thêm AUTH_TOKEN để dùng /api/*.', token ? 'ok' : 'warn');
      if (typeof toast === 'function') toast('Đã lưu cấu hình Cloud Sync', 'success');
      return true;
    }

    async function cloudApiFetch(path, options) {
      const cfg = getCloudSyncConfig();
      if (!cfg.url || !/^https?:\/\//i.test(cfg.url)) {
        throw new Error('Chưa cấu hình Worker URL hợp lệ.');
      }
      const isPublic = path === '/health';
      if (!isPublic && !cfg.token) {
        throw new Error('Thiếu AUTH_TOKEN. Nhập AUTH_TOKEN rồi bấm Lưu cấu hình.');
      }
      const headers = Object.assign({}, (options && options.headers) || {});
      if (!isPublic) headers['Authorization'] = `Bearer ${cfg.token}`;
      if (options && options.body && !headers['Content-Type']) {
        headers['Content-Type'] = 'application/json';
      }
      const opts = Object.assign({}, options || {}, { headers });
      const timeoutMs = (options && Number(options.timeoutMs) > 0) ? Number(options.timeoutMs) : 25000;
      const ac = (!opts.signal && typeof AbortController !== 'undefined') ? new AbortController() : null;
      const timer = ac ? setTimeout(() => ac.abort(), timeoutMs) : null;
      if (ac) opts.signal = ac.signal;
      let resp;
      try {
        resp = await fetch(cfg.url + path, opts);
      } catch (err) {
        if (err && err.name === 'AbortError') throw new Error(`Quá thời gian chờ phản hồi máy chủ (${Math.round(timeoutMs / 1000)} giây). Kiểm tra mạng và thử lại.`);
        throw err;
      } finally {
        if (timer) clearTimeout(timer);
      }
      let data = null;
      try { data = await resp.json(); } catch (_) {}
      if (!resp.ok) {
        const msg = (data && data.error) ? data.error : `HTTP ${resp.status}`;
        if (resp.status === 401) throw new Error(`Chưa đăng nhập hoặc phiên đã hết hạn (401): ${msg}`);
        throw new Error(msg);
      }
      return data;
    }

    async function collectAllCloudStoresData() {
      const dataObj = {};
      for (const store of ALL_AUDITPRO_STORES) {
        dataObj[store] = await dbGetAll(store);
      }
      return dataObj;
    }

    async function refreshAppFromIndexedDB() {
      for (const store of ALL_AUDITPRO_STORES) {
        APP[store] = await dbGetAll(store);
      }
      if (typeof migrateDataDefaults === 'function') migrateDataDefaults();
      if (typeof renderAll === 'function') renderAll();
      if (typeof populateSingleAuditSelect === 'function') populateSingleAuditSelect();
    }

    async function testCloudSyncConnection() {
      saveCloudSyncConfig();
      setCloudSyncStatus('Đang kiểm tra kết nối tới Worker...', 'info');
      try {
        const health = await cloudApiFetch('/health', { method: 'GET' });
        const bk = await cloudApiFetch('/api/backups', { method: 'GET' });
        const count = Array.isArray(bk && bk.backups) ? bk.backups.length : 0;
        setCloudSyncStatus(`Kết nối OK • ${health.service || 'auditpro-backend'} v${health.version || '1.0'} (${health.stores || 13} kho) • Hiện có ${count} bản sao lưu trên Cloud.`, 'ok');
        renderCloudBackupsList(bk && bk.backups ? bk.backups : []);
        if (typeof toast === 'function') toast('Kết nối Cloud Sync thành công', 'success');
        return true;
      } catch (err) {
        setCloudSyncStatus('Lỗi kết nối: ' + (err && err.message ? err.message : String(err)), 'err');
        if (typeof toast === 'function') toast('Lỗi kết nối Cloud Sync', 'error');
        return false;
      }
    }

    function renderCloudBackupsList(backups) {
      const box = document.getElementById('cloudBackupList');
      if (!box) return;
      if (!Array.isArray(backups) || !backups.length) {
        box.innerHTML = '<div class="text-xs text-muted">Chưa có bản sao lưu nào trên Cloud.</div>';
        return;
      }
      const rows = backups.slice(0, 15).map((b) => {
        const id = esc(b.id || '');
        const when = esc(formatCloudDateTimeVN(b.created_at));
        const cnt = Number(b.record_count) || 0;
        const sha = esc(String(b.checksum_sha256 || '').slice(0, 10));
        const note = b.note ? ` • ${esc(b.note)}` : '';
        return `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border:1px solid var(--border);border-radius:10px;margin-top:6px;flex-wrap:wrap;">
          <div class="text-xs"><strong>${id}</strong><br/><span class="text-muted">${when} • ${cnt} bản ghi • SHA ${sha}…${note}</span></div>
          <span style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="btn-secondary btn-sm" data-cloud-restore-id="${id}">↓ Khôi phục</button><button type="button" class="btn-secondary btn-sm" data-cloud-delete-id="${id}">🗑 Xóa bản này</button></span>
        </div>`;
      }).join('');
      box.innerHTML = `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:6px;"><span class="text-xs" style="font-weight:700;">Các bản sao lưu đã tạo (${backups.length}):</span><button type="button" class="btn-secondary btn-sm" data-cloud-delete-all="1">🗑 Xóa tất cả bản sao lưu</button></div>${rows}`;
    }

    async function loadCloudBackupsList() {
      setCloudSyncStatus('Đang xem các bản sao lưu...', 'info');
      try {
        const res = await cloudApiFetch('/api/backups', { method: 'GET' });
        const backups = Array.isArray(res && res.backups) ? res.backups : [];
        renderCloudBackupsList(backups);
        setCloudSyncStatus(`Đã xem ${backups.length} bản sao lưu đã tạo.`, 'ok');
        return backups;
      } catch (err) {
        setCloudSyncStatus('Không tải được danh sách: ' + (err && err.message ? err.message : String(err)), 'err');
        return [];
      }
    }

    async function cloudDeleteBackup(id) {
      if (!id) return false;
      if (!confirm('Xóa bản sao lưu này trên đám mây?\n\nDữ liệu trên máy này không bị xóa. Bản đã xóa không khôi phục được.')) return false;
      try {
        await cloudApiFetch('/api/backup/' + encodeURIComponent(id), { method: 'DELETE' });
        setCloudSyncStatus('Đã xóa 1 bản sao lưu trên đám mây. Dữ liệu trên máy vẫn còn.', 'ok');
        if (typeof toast === 'function') toast('Đã xóa bản sao lưu', 'success');
        await loadCloudBackupsList();
        return true;
      } catch (err) {
        setCloudSyncStatus('Xóa bản sao lưu thất bại: ' + (err && err.message ? err.message : String(err)), 'err');
        return false;
      }
    }
    async function cloudDeleteAllBackups() {
      if (!confirm('Xóa TẤT CẢ bản sao lưu trên đám mây của tài khoản này?\n\nDữ liệu trên máy và dữ liệu đồng bộ không bị xóa.')) return false;
      if (prompt('Gõ XOA để xác nhận xóa tất cả bản sao lưu:') !== 'XOA') return false;
      try {
        const res = await cloudApiFetch('/api/backups', { method: 'DELETE' });
        setCloudSyncStatus(`Đã xóa ${Number(res.deleted_backups) || 0} bản sao lưu trên đám mây. Dữ liệu trên máy vẫn còn.`, 'ok');
        if (typeof toast === 'function') toast('Đã xóa tất cả bản sao lưu', 'success');
        await loadCloudBackupsList();
        return true;
      } catch (err) {
        setCloudSyncStatus('Xóa tất cả bản sao lưu thất bại: ' + (err && err.message ? err.message : String(err)), 'err');
        return false;
      }
    }
    async function cloudDeleteCloudData() {
      if (!confirm('Xóa dữ liệu đồng bộ trên đám mây của tài khoản này?\n\nGồm dữ liệu đã Gửi lên và file chứng từ trên đám mây.\nKHÔNG xóa dữ liệu trên máy này.\nKHÔNG xóa các bản sao lưu.')) return false;
      if (prompt('Gõ XOA để xác nhận xóa dữ liệu trên đám mây:') !== 'XOA') return false;
      try {
        const res = await cloudApiFetch('/api/cloud-data', { method: 'DELETE' });
        const cfg = getCloudSyncConfig(); cfg.lastPullAt = ''; cfg.lastSyncAt = ''; persistCloudSyncConfig(cfg);
        try { localStorage.removeItem(LS_CLOUD_BASE_TS); localStorage.removeItem(LS_CLOUD_TOMBSTONES); localStorage.removeItem(LS_R2_FILES); } catch (e) {}
        if (typeof renderR2FilesList === 'function') renderR2FilesList();
        setCloudSyncStatus(`Đã xóa dữ liệu trên đám mây: ${Number(res.deleted_records) || 0} bản ghi, ${Number(res.deleted_files) || 0} file. Dữ liệu trên máy và bản sao lưu vẫn còn.`, 'ok');
        if (typeof toast === 'function') toast('Đã xóa dữ liệu trên đám mây', 'success');
        return true;
      } catch (err) {
        setCloudSyncStatus('Xóa dữ liệu trên đám mây thất bại: ' + (err && err.message ? err.message : String(err)), 'err');
        return false;
      }
    }
    async function cloudBackupNow(note) {
      setCloudSyncStatus('Đang đóng gói 13 kho dữ liệu và tải lên Cloud...', 'info');
      try {
        const dataObj = await collectAllCloudStoresData();
        const schemaVer = typeof DATA_SCHEMA_VERSION !== 'undefined' ? DATA_SCHEMA_VERSION : 4;
        const res = await cloudApiFetch('/api/backup', {
          method: 'POST',
          body: JSON.stringify({
            schema_version: schemaVer,
            note: String(note || `Sao lưu thủ công từ AuditPro ${todayISO()}`).slice(0, 200),
            data: dataObj
          })
        });
        const cfg = getCloudSyncConfig();
        cfg.lastSyncAt = res.created_at || new Date().toISOString();
        persistCloudSyncConfig(cfg);
        setCloudSyncStatus(`Sao lưu thành công • ${res.id} (${res.record_count} bản ghi • SHA ${String(res.checksum_sha256 || '').slice(0, 10)}…).`, 'ok');
        if (typeof addLog === 'function') {
          await addLog('Sao lưu Cloud', `${res.id} • ${res.record_count} bản ghi`, '');
        }
        if (typeof toast === 'function') toast('Đã sao lưu lên Cloudflare Cloud', 'success');
        await loadCloudBackupsList();
        return res;
      } catch (err) {
        setCloudSyncStatus('Sao lưu thất bại: ' + (err && err.message ? err.message : String(err)), 'err');
        if (typeof toast === 'function') toast('Sao lưu Cloud thất bại', 'error');
        return null;
      }
    }

    async function cloudRestoreBackup(id) {
      if (!id) return false;
      if (typeof confirm === 'function') {
        const ok = confirm(`Khôi phục bản sao lưu ${id} từ Cloud? Dữ liệu có cùng ID trên máy sẽ được ghi đè theo bản sao lưu này.`);
        if (!ok) return false;
      }
      setCloudSyncStatus(`Đang tải và kiểm tra SHA-256 bản ${id}...`, 'info');
      try {
        const res = await cloudApiFetch('/api/backup/' + encodeURIComponent(id), { method: 'GET' });
        if (!res || !res.data || typeof res.data !== 'object') {
          throw new Error('Dữ liệu bản sao lưu không hợp lệ.');
        }
        let restored = 0;
        for (const store of ALL_AUDITPRO_STORES) {
          const arr = res.data[store];
          if (!Array.isArray(arr)) continue;
          for (const item of arr) {
            if (item && typeof item === 'object' && item.id) {
              await dbPut(store, item, true);
              restored++;
            }
          }
        }
        await refreshAppFromIndexedDB();
        const cfg = getCloudSyncConfig();
        cfg.lastSyncAt = new Date().toISOString();
        persistCloudSyncConfig(cfg);
        setCloudSyncStatus(`Khôi phục xong ${restored} bản ghi từ ${id} (SHA-256 đã xác thực).`, 'ok');
        if (typeof addLog === 'function') {
          await addLog('Khôi phục Cloud', `${id} • ${restored} bản ghi`, '');
        }
        if (typeof toast === 'function') toast('Đã khôi phục dữ liệu từ Cloud', 'success');
        return true;
      } catch (err) {
        setCloudSyncStatus('Khôi phục thất bại: ' + (err && err.message ? err.message : String(err)), 'err');
        if (typeof toast === 'function') toast('Khôi phục Cloud thất bại', 'error');
        return false;
      }
    }

    const LS_ACTIVE_CLOUD_USER = 'auditpro_active_cloud_user_v1';

    function collectAppStateItemsForCloud(fallbackTs) {
      const out = [];
      try {
        let workspaces = [{ id: 'default', name: 'Hồ sơ mặc định' }];
        let activeWorkspaceId = 'default';
        try {
          const wsRaw = localStorage.getItem('auditpro_acc_workspaces_v1');
          if (wsRaw) {
            const parsed = JSON.parse(wsRaw);
            if (Array.isArray(parsed) && parsed.length) workspaces = parsed;
          }
          const actRaw = localStorage.getItem('auditpro_acc_active_ws_v1');
          if (actRaw && /^[a-zA-Z0-9_-]{1,48}$/.test(actRaw)) activeWorkspaceId = actRaw;
        } catch (e) {}
        const states = {};
        const stateUpdatedAt = {};
        let newestTs = '';
        let hasAnyState = false;
        const ids = new Set(['default', activeWorkspaceId, ...workspaces.map((w) => w && w.id).filter(Boolean)]);
        ids.forEach((id) => {
          const safeId = /^[a-zA-Z0-9_-]{1,48}$/.test(String(id)) ? String(id) : 'default';
          if (['__proto__','constructor','prototype'].includes(safeId)) return;
          const key = safeId === 'default' ? 'auditpro_accounting_v1' : `auditpro_accounting_v1_ws_${safeId}`;
          const raw = localStorage.getItem(key);
          if (raw) {
            try {
              const parsed = JSON.parse(raw);
              states[safeId] = parsed;
              const ts = String((parsed && (parsed.updatedAt || parsed.lastAutoBackupAt)) || fallbackTs);
              stateUpdatedAt[safeId] = ts;
              if (!newestTs || ts > newestTs) newestTs = ts;
              hasAnyState = true;
            } catch (e) {}
          }
        });
        if (hasAnyState) {
          const itemTs = newestTs || fallbackTs;
          out.push({
            store: 'app_state',
            id: 'accounting_state_v1',
            data: { id: 'accounting_state_v1', activeWorkspaceId, workspaces, states, stateUpdatedAt, updated_at: itemTs },
            updated_at: itemTs,
            deleted: false
          });
        }
      } catch (e) {}
      try {
        const ssaRaw = localStorage.getItem('auditpro_smart_scan_v1');
        if (ssaRaw) {
          const parsedSsa = JSON.parse(ssaRaw);
          out.push({
            store: 'app_state',
            id: 'smart_scan_queue_v1',
            data: { id: 'smart_scan_queue_v1', queue: parsedSsa, updated_at: fallbackTs },
            updated_at: fallbackTs,
            deleted: false
          });
        }
      } catch (e) {}
      return out;
    }

    function applyAppStateItemFromCloud(it, forceOverwrite) {
      if (!it || it.store !== 'app_state' || !it.data || typeof it.data !== 'object') return { applied: 0, skippedOlder: 0 };
      if (it.id === 'accounting_state_v1') {
        const d = it.data;
        let appliedCount = 0;
        let skippedOlder = 0;
        if (d.states && typeof d.states === 'object') {
          Object.keys(d.states).forEach((wsId) => {
            if (!/^[a-zA-Z0-9_-]{1,48}$/.test(wsId) || ['__proto__','constructor','prototype'].includes(wsId)) return;
            const key = wsId === 'default' ? 'auditpro_accounting_v1' : `auditpro_accounting_v1_ws_${wsId}`;
            const remoteState = d.states[wsId];
            if (!remoteState || typeof remoteState !== 'object') return;
            const remoteTs = String((d.stateUpdatedAt && d.stateUpdatedAt[wsId]) || remoteState.updatedAt || it.updated_at || '');
            let localTs = '';
            const existingRaw = localStorage.getItem(key);
            if (existingRaw) {
              try {
                const existing = JSON.parse(existingRaw);
                localTs = String((existing && (existing.updatedAt || existing.lastAutoBackupAt)) || '');
              } catch (e) {}
            }
            if (!forceOverwrite && existingRaw && localTs && remoteTs && remoteTs < localTs) {
              skippedOlder++;
              return;
            }
            localStorage.setItem(key, JSON.stringify(remoteState));
            appliedCount++;
          });
        }
        if (Array.isArray(d.workspaces) && d.workspaces.length) {
          let curWs = [];
          try { curWs = JSON.parse(localStorage.getItem('auditpro_acc_workspaces_v1') || '[]') || []; } catch (e) {}
          const mergedMap = new Map();
          curWs.concat(d.workspaces).forEach((w) => { if (w && w.id) mergedMap.set(w.id, w); });
          localStorage.setItem('auditpro_acc_workspaces_v1', JSON.stringify(Array.from(mergedMap.values())));
        }
        const curActive = localStorage.getItem('auditpro_acc_active_ws_v1');
        if (!curActive) {
          const actId = (typeof d.activeWorkspaceId === 'string' && /^[a-zA-Z0-9_-]{1,48}$/.test(d.activeWorkspaceId)) ? d.activeWorkspaceId : 'default';
          localStorage.setItem('auditpro_acc_active_ws_v1', actId);
        }
        if (appliedCount > 0 && window.AccountingPro) {
          if (typeof window.AccountingPro.loadState === 'function') window.AccountingPro.loadState();
          if (typeof window.AccountingPro.render === 'function') window.AccountingPro.render();
        }
        return { applied: appliedCount, skippedOlder };
      }
      if (it.id === 'smart_scan_queue_v1' && it.data.queue !== undefined) {
        const val = typeof it.data.queue === 'string' ? it.data.queue : JSON.stringify(it.data.queue);
        localStorage.setItem('auditpro_smart_scan_v1', val);
        return { applied: 1, skippedOlder: 0 };
      }
      return { applied: 0, skippedOlder: 0 };
    }

    async function clearLocalDataForAccountSwitch() {
      try {
        if (APP.db && !APP.memMode) {
          await new Promise((resolve) => {
            try {
              const tx = APP.db.transaction(ALL_AUDITPRO_STORES, 'readwrite');
              ALL_AUDITPRO_STORES.forEach((s) => {
                try { tx.objectStore(s).clear(); } catch (e) {}
              });
              tx.oncomplete = () => resolve();
              tx.onerror = () => resolve();
              tx.onabort = () => resolve();
            } catch (e) { resolve(); }
          });
        }
      } catch (e) {}
      ALL_AUDITPRO_STORES.forEach((s) => { APP[s] = []; });
      try {
        const toRemove = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (!k) continue;
          if (
            k === 'auditpro_accounting_v1' ||
            k === 'auditpro_acc_workspaces_v1' ||
            k === 'auditpro_acc_active_ws_v1' ||
            k.startsWith('auditpro_accounting_v1_ws_') ||
            k === 'auditpro_smart_scan_v1' ||
            k.startsWith('auditpro_accounting_auto_backups_v1') ||
            k.startsWith('auditpro_acc_r2_lastkey_ws_') ||
            k === 'auditpro_cloud_tombstones_v1' ||
            k === 'auditpro_cloud_base_ts_v1' ||
            k.includes('_pre_restore_backup') ||
            k.includes('_corrupt_') ||
            k === 'auditpro_r2_files_v1'
          ) {
            toRemove.push(k);
          }
        }
        toRemove.forEach((k) => localStorage.removeItem(k));
        localStorage.setItem('auditpro_skip_sample_seed_v1', '1');
      } catch (e) {}
      try {
        const cfg = getCloudSyncConfig();
        cfg.lastPullAt = '';
        cfg.lastSyncAt = '';
        persistCloudSyncConfig(cfg);
      } catch (e) {}
      if (window.AccountingPro) {
        try {
          if (typeof window.AccountingPro.loadState === 'function') window.AccountingPro.loadState();
          if (typeof window.AccountingPro.render === 'function') window.AccountingPro.render();
        } catch (e) {}
      }
      if (typeof renderAll === 'function') {
        try { renderAll(); } catch (e) {}
      }
    }

    const LS_CLOUD_TOMBSTONES = 'auditpro_cloud_tombstones_v1';
    const LS_CLOUD_BASE_TS = 'auditpro_cloud_base_ts_v1';

    function getCloudTombstones() {
      try {
        const raw = localStorage.getItem(LS_CLOUD_TOMBSTONES);
        const obj = raw ? JSON.parse(raw) : {};
        return (obj && typeof obj === 'object' && !Array.isArray(obj)) ? obj : {};
      } catch (e) { return {}; }
    }
    function saveCloudTombstones(map) {
      try { localStorage.setItem(LS_CLOUD_TOMBSTONES, JSON.stringify(map || {})); } catch (e) {}
    }
    function recordCloudTombstone(store, id) {
      if (!store || !id) return;
      const map = getCloudTombstones();
      map[store + ':' + String(id)] = { store, id: String(id), updated_at: new Date().toISOString() };
      saveCloudTombstones(map);
    }
    function getCloudBaseTsMap() {
      try {
        const raw = localStorage.getItem(LS_CLOUD_BASE_TS);
        const obj = raw ? JSON.parse(raw) : {};
        return (obj && typeof obj === 'object' && !Array.isArray(obj)) ? obj : {};
      } catch (e) { return {}; }
    }
    function saveCloudBaseTsMap(map) {
      try { localStorage.setItem(LS_CLOUD_BASE_TS, JSON.stringify(map || {})); } catch (e) {}
    }

    async function cloudSyncPush(fullPush) {
      setCloudSyncStatus('Đang chuẩn bị dữ liệu đẩy lên D1...', 'info');
      try {
        const items = [];
        const fallbackTs = new Date().toISOString();
        const baseTsMap = getCloudBaseTsMap();
        const tombstones = getCloudTombstones();
        const pushedKeys = new Set();
        const cfg0 = getCloudSyncConfig();
        const lastSyncAt = String(cfg0.lastSyncAt || '');
        for (const store of ALL_AUDITPRO_STORES) {
          const arr = await dbGetAll(store);
          for (const rec of arr) {
            if (!rec || !rec.id) continue;
            const k = store + ':' + String(rec.id);
            const recTs = String(rec.updated_at || rec.created_at || fallbackTs);
            const baseTs = baseTsMap[k] ? String(baseTsMap[k]) : '';
            if (!fullPush && baseTs && lastSyncAt && recTs <= baseTs && !rec._deleted) continue;
            items.push({
              store,
              id: String(rec.id),
              data: rec,
              updated_at: recTs,
              base_updated_at: baseTs || undefined,
              deleted: Boolean(rec._deleted)
            });
            pushedKeys.add(k);
          }
        }
        // Push pending local delete tombstones
        const sentTombKeys = [];
        Object.keys(tombstones).forEach((k) => {
          const tb = tombstones[k];
          if (!tb || !tb.store || !tb.id || pushedKeys.has(k)) return;
          const baseTs = baseTsMap[k] ? String(baseTsMap[k]) : '';
          items.push({
            store: tb.store,
            id: String(tb.id),
            data: { id: String(tb.id), _deleted: true },
            updated_at: String(tb.updated_at || fallbackTs),
            base_updated_at: baseTs || undefined,
            deleted: true
          });
          sentTombKeys.push(k);
        });
        const appStateItems = collectAppStateItemsForCloud(fallbackTs);
        appStateItems.forEach((x) => {
          const k = 'app_state:' + String(x.id);
          const baseTs = baseTsMap[k] ? String(baseTsMap[k]) : '';
          if (baseTs) x.base_updated_at = baseTs;
          items.push(x);
        });
        if (!items.length) {
          setCloudSyncStatus('Không có thay đổi mới nào cần đẩy lên Cloud.', 'ok');
          return { ok: true, upserted: 0, conflicts: [] };
        }
        let total = 0;
        let lastServerTime = fallbackTs;
        const allConflicts = [];
        const conflictKeySet = new Set();
        for (let i = 0; i < items.length; i += CLOUD_SYNC_BATCH_SIZE) {
          const batch = items.slice(i, i + CLOUD_SYNC_BATCH_SIZE);
          const res = await cloudApiFetch('/api/sync/push', {
            method: 'POST',
            body: JSON.stringify({ items: batch })
          });
          const batchConflicts = Array.isArray(res && res.conflicts) ? res.conflicts : [];
          batchConflicts.forEach((c) => {
            allConflicts.push(c);
            conflictKeySet.add(c.store + ':' + String(c.id));
          });
          const srvTime = (res && res.server_time) ? res.server_time : fallbackTs;
          lastServerTime = srvTime;
          batch.forEach((it) => {
            const k = it.store + ':' + String(it.id);
            if (conflictKeySet.has(k)) return;
            baseTsMap[k] = srvTime;
          });
          total += Number(res && res.upserted) || Math.max(0, batch.length - batchConflicts.length);
        }
        sentTombKeys.forEach((k) => { if (!conflictKeySet.has(k)) delete tombstones[k]; });
        saveCloudTombstones(tombstones);
        saveCloudBaseTsMap(baseTsMap);
        const cfg = getCloudSyncConfig();
        cfg.lastSyncAt = lastServerTime;
        persistCloudSyncConfig(cfg);
        const cMsg = allConflicts.length ? ` • ⚠️ ${allConflicts.length} bản ghi xung đột (giữ bản trên máy — hãy tải Cloud kiểm tra)` : '';
        setCloudSyncStatus(`Đã lưu trên Cloud: ${total} bản ghi (Cloudflare D1)${cMsg}.`, allConflicts.length ? 'err' : 'ok');
        if (typeof toast === 'function') toast(allConflicts.length ? `Đã đẩy ${total} bản ghi, có ${allConflicts.length} xung đột!` : `Đã đẩy ${total} bản ghi lên Cloud`, allConflicts.length ? 'warn' : 'success');
        return { ok: true, upserted: total, conflicts: allConflicts, server_time: lastServerTime };
      } catch (err) {
        setCloudSyncStatus('Đẩy dữ liệu thất bại: ' + (err && err.message ? err.message : String(err)), 'err');
        if (typeof toast === 'function') toast('Gửi dữ liệu mới thất bại', 'error');
        return { ok: false, error: err && err.message ? err.message : String(err) };
      }
    }

    async function cloudSyncPull(forceFull, opts) {
      const forceOverwrite = Boolean(opts && opts.forceOverwrite);
      setCloudSyncStatus('Đang kéo thay đổi mới từ Cloud...', 'info');
      try {
        const cfg = getCloudSyncConfig();
        let since = (!forceFull && cfg.lastPullAt) ? cfg.lastPullAt : '1970-01-01T00:00:00.000Z';
        const items = [];
        let res = null;
        for (let page = 0; page < 20; page++) {
          res = await cloudApiFetch('/api/sync/pull?since=' + encodeURIComponent(since) + '&limit=500', { method: 'GET' });
          const batch = Array.isArray(res && res.items) ? res.items : [];
          items.push(...batch);
          if (!res || !res.has_more || !res.next_since || res.next_since === since || batch.length === 0) break;
          since = String(res.next_since);
        }
        let applied = 0;
        let deletedApplied = 0;
        let skippedOlder = 0;
        const localCache = {};
        const baseTsMap = getCloudBaseTsMap();
        const tombstones = getCloudTombstones();
        let appStateApplied = 0;
        for (const it of items) {
          if (it && it.store === 'app_state' && !it.deleted) {
            const resState = applyAppStateItemFromCloud(it, forceOverwrite);
            const kApp = 'app_state:' + String(it.id);
            if (it.updated_at) baseTsMap[kApp] = String(it.updated_at);
            if (resState && typeof resState === 'object') {
              if (resState.applied > 0) appStateApplied += resState.applied;
              if (resState.skippedOlder > 0) skippedOlder += resState.skippedOlder;
            } else if (resState) {
              appStateApplied++;
            }
            continue;
          }
          if (!it || !ALL_AUDITPRO_STORES.includes(it.store) || !it.id) continue;
          const kRec = it.store + ':' + String(it.id);
          if (!localCache[it.store]) {
            const arr = await dbGetAll(it.store);
            localCache[it.store] = new Map(arr.map((r) => [String(r.id), r]));
          }
          const existing = localCache[it.store].get(String(it.id));
          const remoteTs = String(it.updated_at || '');
          const localTs = existing ? String(existing.updated_at || existing.created_at || '') : '';
          if (it.deleted) {
            if (!forceOverwrite && existing && localTs && remoteTs && remoteTs < localTs) {
              skippedOlder++;
              continue;
            }
            if (existing) {
              await dbDelete(it.store, String(it.id), true);
              localCache[it.store].delete(String(it.id));
              deletedApplied++;
            }
            delete tombstones[kRec];
            if (remoteTs) baseTsMap[kRec] = remoteTs;
            continue;
          }
          if (!forceOverwrite && existing && localTs && remoteTs && remoteTs < localTs) {
            skippedOlder++;
            continue;
          }
          const rec = (it.data && typeof it.data === 'object') ? Object.assign({}, it.data, { id: String(it.id) }) : null;
          if (rec) {
            await dbPut(it.store, rec, true);
            localCache[it.store].set(String(it.id), rec);
            delete tombstones[kRec];
            if (remoteTs) baseTsMap[kRec] = remoteTs;
            applied++;
          }
        }
        saveCloudBaseTsMap(baseTsMap);
        saveCloudTombstones(tombstones);
        if (applied > 0 || deletedApplied > 0) await refreshAppFromIndexedDB();
        applied += appStateApplied;
        const newCfg = getCloudSyncConfig();
        if (skippedOlder === 0) {
          newCfg.lastPullAt = (res && res.server_time) ? res.server_time : new Date().toISOString();
          newCfg.lastSyncAt = newCfg.lastPullAt;
        }
        persistCloudSyncConfig(newCfg);
        setCloudSyncStatus(`Đã tải trên Cloud: áp dụng ${applied} bản ghi mới${skippedOlder ? `, bỏ qua ${skippedOlder} bản cũ hơn` : ''}.`, 'ok');
        if (typeof toast === 'function') toast(`Đã kéo ${applied} bản ghi từ Cloud`, 'success');
        return { ok: true, applied, skippedOlder, count: items.length };
      } catch (err) {
        setCloudSyncStatus('Kéo dữ liệu thất bại: ' + (err && err.message ? err.message : String(err)), 'err');
        if (typeof toast === 'function') toast('Nhận dữ liệu mới thất bại', 'error');
        return { ok: false, error: err && err.message ? err.message : String(err) };
      }
    }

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
        box.addEventListener('click', (ev) => {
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
        const when = esc(formatCloudDateTimeVN(f.uploaded_at));
        return `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:7px 10px;border:1px solid var(--border);border-radius:10px;margin-top:6px;flex-wrap:wrap;">
          <div class="text-xs" style="min-width:0;flex:1;"><strong>${nameEsc}</strong><br/><span class="text-muted">${_fmtBytes(f.size)} • ${when}</span></div>
          <button type="button" class="btn-secondary btn-sm" data-r2-download-key="${keyAttr}" data-r2-download-name="${nameEsc}">↓ Tải về</button>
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


