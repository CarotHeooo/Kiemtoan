
    /* ==================== CLOUD SYNC (Cloudflare Workers + D1 + R2) v8.29 ==================== */
    const LS_CLOUD_CFG = 'auditpro_cloud_cfg_v1';
    const DEFAULT_CLOUD_WORKER_URL = 'https://auditpro-api.maxtnoob.workers.dev';
    const CLOUD_SYNC_BATCH_SIZE = 400; // Giới hạn backend là 500 bản ghi/lượt

    function normalizeCloudUrl(url) {
      return String(url || '').trim().replace(/\/+$/, '');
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
      try { localStorage.setItem(LS_CLOUD_REMEMBER, remember ? '1' : '0'); } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-cloud-cloud-core]', e && e.message ? e.message : e); }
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
          try { st.removeItem(LS_CLOUD_SESSION); } catch (_) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-cloud-cloud-core]', _ && _.message ? _.message : _); }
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
      } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-cloud-cloud-core]', e && e.message ? e.message : e); }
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
      } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-cloud-cloud-core]', e && e.message ? e.message : e); }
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
      } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-cloud-cloud-core]', e && e.message ? e.message : e); }
    }

    function setCloudSyncStatus(msg, level) {
      const el = document.getElementById('cloudSyncStatus');
      if (!el) return;
      el.className = 'alert text-xs mt-2 ' + (level === 'ok' ? 'alert-success' : level === 'err' ? 'alert-danger' : level === 'warn' ? 'alert-warn' : 'alert-info');
      el.textContent = String(msg || '');
      if(el.style)el.style.display=msg?'block':'none';
      const panel=document.getElementById('cloudConflictPanel'),rows=document.getElementById('cloudConflictRows');
      if(!panel||!rows)return;
      const labels={remote_edit:'Cloud có phiên bản khác, tải Cloud để đối chiếu',pending_delete:'Máy chờ xóa',local_edit:'Máy đã sửa',changed_during_pull:'Vừa thay đổi khi tải'};
      try{
        const items=Object.values(JSON.parse(localStorage.getItem('auditpro_cloud_conflicts_v1')||'{}'));
        rows.textContent=items.map(c=>[
          c.store+' · '+c.id+' — '+(labels[c.reason]||'Cần đối chiếu'),
          'Máy '+(c.localTs||'chưa rõ thời điểm')+' / Cloud '+(c.deleted?'đã xóa ':'' )+(c.remoteTs||''),
          c.fields?.length?'Khác ở '+c.fields.join(', '):''
        ].filter(Boolean).join('\n')).join('\n\n');
        panel.hidden=!items.length;
      }catch{panel.hidden=false;rows.textContent='Chưa đọc được danh sách xung đột.';}
    }

    function loadCloudSyncUI() {
      const cfg = getCloudSyncConfig();
      const urlEl = document.getElementById('cloudWorkerUrl');
      const tokEl = document.getElementById('cloudAuthToken');
      if (urlEl) urlEl.value = cfg.url || DEFAULT_CLOUD_WORKER_URL;
      if (tokEl) tokEl.value = cfg.token || '';
      if (typeof renderCloudAccountUI === 'function') renderCloudAccountUI();
      const activeSes = getCloudSession();
      const _fmtLastSync = (ts) => {
        if (typeof formatCloudSyncTime === 'function') {
          const v = formatCloudSyncTime(ts);
          return v === 'Chưa lưu' ? '' : v;
        }
        const s = String(ts || '').trim();
        if (!s || s === '0' || /^1970-01-01/.test(s)) return '';
        const ms = /^\d+$/.test(s) ? Number(s) : Date.parse(s);
        return (Number.isFinite(ms) && ms > 86400000) ? s.slice(0, 19).replace('T', ' ') : '';
      };
      const _lastSyncFormatted = _fmtLastSync(cfg.lastSyncAt);
      if (activeSes && activeSes.user) {
        const last = _lastSyncFormatted ? ` • Đồng bộ gần nhất: ${_lastSyncFormatted}` : ' • Chưa lưu Cloud';
        setCloudSyncStatus(`Đã đăng nhập @${activeSes.user.username} (${activeSes.user.role}) • ${cfg.url}${last}`, 'ok');
      } else if (cfg.url && cfg.token) {
        const last = _lastSyncFormatted ? ` • Đồng bộ gần nhất: ${_lastSyncFormatted}` : ' • Chưa lưu Cloud';
        setCloudSyncStatus(`Đã cấu hình URL: ${cfg.url}${last} — hãy đăng nhập tài khoản để dùng Backend v2.`, 'info');
      } else {
        setCloudSyncStatus('Hãy đăng nhập bằng tài khoản AuditPro (tên đăng nhập & mật khẩu) ở khung trên.', 'info');
      }
      if (typeof renderR2FilesList === 'function') renderR2FilesList();
      const listEl = document.getElementById('cloudBackupList');
      if (listEl && !listEl._boundCloudRestore) {
        listEl._boundCloudRestore = true;
        listEl.addEventListener('click', (ev) => {
          const btn = ev.target && ev.target.closest ? ev.target.closest('[data-cloud-restore-id]') : null;
          if (!btn) return;
          const id = btn.getAttribute('data-cloud-restore-id');
          if (id) cloudRestoreBackup(id,{checkOnly:btn.hasAttribute('data-check-only')});
        });
      }
    }

    function saveCloudSyncConfig() {
      const urlEl = document.getElementById('cloudWorkerUrl');
      const tokEl = document.getElementById('cloudAuthToken');
      const url = normalizeCloudUrl(urlEl ? urlEl.value : '');
      const token = String(tokEl ? tokEl.value : '').trim();
      if (!/^https:\/\/[^/\s]+/i.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(url)) {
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

    let aiWaitUntil=0, aiWaitOwner='';
    async function cloudApiFetch(path, options) {
      const cfg = getCloudSyncConfig();
      if (!cfg.url || (!/^https:\/\//i.test(cfg.url) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(cfg.url))) {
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
      const ai=path==='/api/ai/chat';
      const owner=ai?cfg.url+'|'+cfg.token:'';
      if(ai&&owner===aiWaitOwner&&Date.now()<aiWaitUntil){
        const retryAfter=Math.ceil((aiWaitUntil-Date.now())/1000);
        throw Object.assign(Error('Đã đạt hạn mức AI. Thử lại sau '+retryAfter+' giây.'),{status:429,code:'RATE_LIMITED',retryAfter});
      }
      const ac=new AbortController();
      const abort=()=>ac.abort(),outer=opts.signal;
      if(outer?.aborted)abort();
      outer?.addEventListener('abort',abort,{once:true});
      const timer=setTimeout(abort,timeoutMs);
      opts.signal=ac.signal;
      let resp,data=null;
      try {
        resp=await fetch(cfg.url+path,opts);
        try{data=await resp.json();}catch(e){if(e.name==='AbortError')throw e;}
      }catch(err){
        if(ac.signal.aborted||err.name==='AbortError')throw Object.assign(Error('Quá thời gian chờ phản hồi máy chủ ('+Math.ceil(timeoutMs/1000)+' giây).'),{code:'TIMEOUT',status:504});
        throw err;
      }finally{clearTimeout(timer);outer?.removeEventListener('abort',abort);}
      if(!resp.ok){
        const retryAfter=Math.max(1,Math.min(86400,Number(data?.retry_after)||Number(resp.headers?.get('Retry-After'))||60));
        if(ai&&resp.status===429){aiWaitOwner=owner;aiWaitUntil=Date.now()+retryAfter*1000;}
        const msg=data?.error||('HTTP '+resp.status);
        throw Object.assign(Error(resp.status===401?'Chưa đăng nhập hoặc phiên đã hết hạn (401): '+msg:msg),{status:resp.status,code:data?.code,retryAfter});
      }
      return data;
    }

    async function collectAllCloudStoresData() {
      const dataObj = {};
      for (const store of ALL_AUDITPRO_STORES) {
        dataObj[store] = await dbGetAll(store);
      }
      if(typeof collectAppStateItemsForCloud==='function'){
        const states=collectAppStateItemsForCloud(new Date().toISOString()).filter(x=>!x.id.startsWith('accounting_state_ws_'));
        const ledgers=states.find(x=>x.id==='accounting_state_v1')?.data?.states;
        for(let i=0;i<localStorage.length;i++){
          const m=/^auditpro_accounting_v1(?:_ws_(.+))?$/.exec(localStorage.key(i));
          if(m&&!ledgers?.[m[1]||'default'])throw Error('Thiếu sổ trong bản sao lưu. Hãy kiểm tra công ty '+(m[1]||'default'));
        }
        if(localStorage.getItem('auditpro_smart_scan_v1')&&!states.some(x=>x.id==='smart_scan_queue_v1'))throw Error('Không đọc được Smart Scan.');
        if(states.length)dataObj.app_state=states;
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
        const guard=guardCloudOwner();
        const health = await cloudApiFetch('/health', { method: 'GET' });
        const bk = await cloudApiFetch('/api/backups', { method: 'GET' });
        guard();
        const count = Array.isArray(bk && bk.backups) ? bk.backups.length : 0;
        setCloudSyncStatus(`Kết nối OK • ${health.service || 'auditpro-backend'} v${health.version || '1.0'} (${health.stores || 13} kho) • Đã tải ${count} bản sao lưu trên Cloud.`, 'ok');
        renderCloudBackupsList(bk && bk.backups ? bk.backups : [],bk?.next_cursor,guard);
        if (typeof toast === 'function') toast('Kết nối Cloud Sync thành công', 'success');
        return true;
      } catch (err) {
        setCloudSyncStatus('Lỗi kết nối: ' + (err && err.message ? err.message : String(err)), 'err');
        if (typeof toast === 'function') toast('Lỗi kết nối Cloud Sync', 'error');
        return false;
      }
    }

    function renderCloudBackupsList(backups,cursor,guard=guardCloudOwner()) {
      const box = document.getElementById('cloudBackupList');
      if (!box) return;
      if (!Array.isArray(backups) || !backups.length) {
        box.innerHTML = '<div class="text-xs text-muted">Chưa có bản sao lưu nào trên Cloud.</div>';
        return;
      }
      const rows = backups.map((b) => {
        const id = esc(b.id || '');
        const when = esc(String(b.created_at || '').slice(0, 19).replace('T', ' '));
        const cnt = Number(b.record_count) || 0;
        const sha = esc(String(b.checksum_sha256 || '').slice(0, 10));
        const note = b.note ? ` • ${esc(b.note)}` : '';
        return `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;border:1px solid var(--border);border-radius:10px;margin-top:6px;flex-wrap:wrap;">
          <div class="text-xs"><strong>${id}</strong><br/><span class="text-muted">${when} • ${cnt} bản ghi • SHA ${sha}…${note}</span></div>
          <div style="display:flex;align-items:center;gap:6px;">
            <button type="button" class="btn-secondary btn-sm" data-check-only data-cloud-restore-id="${id}">Kiểm tra</button>
            <button type="button" class="btn-secondary btn-sm" data-cloud-restore-id="${id}">↓ Khôi phục</button>
            <button type="button" class="btn-secondary btn-sm" data-cloud-delete-id="${id}" aria-label="Xóa bản sao lưu ${id}" title="Xóa bản sao lưu" style="width:28px!important;min-width:28px!important;height:28px!important;min-height:28px!important;padding:0!important;border-radius:8px!important;display:inline-flex!important;align-items:center!important;justify-content:center!important;font-size:14px!important;">×</button>
          </div>
        </div>`;
      }).join('');
      box.innerHTML = `<div class="text-xs" style="font-weight:700;margin-top:6px;">Bản sao lưu trên Cloud (${backups.length}):</div>${rows}`;
      if (cursor) {
        const more=document.createElement('button');
        more.type='button';
        more.className='btn-secondary mt-2';
        more.textContent='Xem thêm bản sao lưu';
        more.onclick=async()=>{
          if(more.disabled)return;
          more.disabled=true;
          try{
            guard();
            const res=await cloudApiFetch('/api/backups?cursor='+encodeURIComponent(cursor),{method:'GET'});
            guard();
            if(!more.isConnected)return;
            if(!Array.isArray(res?.backups)||res.next_cursor===cursor) throw Error('Trang sao lưu không hợp lệ.');
            const combined=backups.concat(res.backups);
            renderCloudBackupsList(combined,res.next_cursor,guard);
            setCloudSyncStatus('Đã tải '+combined.length+' bản sao lưu từ Cloud.','ok');
          }catch(err){setCloudSyncStatus(err.message,'err');}
          finally{more.disabled=false;}
        };
        box.appendChild(more);
      }
      if (!box._boundCloudDel) {
        box._boundCloudDel = true;
        box.addEventListener('click', async (ev) => {
          const btn = ev.target && ev.target.closest ? ev.target.closest('[data-cloud-delete-id]') : null;
          if (!btn) return;
          const delId = btn.getAttribute('data-cloud-delete-id');
          if (!delId || cloudSnapshotBusy) return;
          if (typeof window !== 'undefined' && typeof window.confirm === 'function' && !window.confirm(`Xóa bản sao lưu Cloud "${delId}"? Không thể hoàn tác.`)) return;
          cloudSnapshotBusy=true;
          btn.disabled=true;
          try {
            await cloudApiFetch('/api/backup/' + encodeURIComponent(delId), { method: 'DELETE' });
            if (typeof toast === 'function') toast('Đã xóa bản sao lưu trên Cloud', 'success');
            await loadCloudBackupsList();
          } catch (err) {
            setCloudSyncStatus('Không xóa được bản sao lưu: ' + (err && err.message ? err.message : String(err)), 'err');
            if (typeof toast === 'function') toast('Xóa bản sao lưu Cloud thất bại', 'error');
          } finally { cloudSnapshotBusy=false;btn.disabled=false; }
        });
      }
    }

    async function loadCloudBackupsList() {
      setCloudSyncStatus('Đang tải danh sách sao lưu...', 'info');
      try {
        const guard=guardCloudOwner();
        const res = await cloudApiFetch('/api/backups', { method: 'GET' });
        guard();
        const backups = Array.isArray(res && res.backups) ? res.backups : [];
        renderCloudBackupsList(backups,res?.next_cursor,guard);
        setCloudSyncStatus(`Đã tải ${backups.length} bản sao lưu từ Cloud.`, 'ok');
        return backups;
      } catch (err) {
        setCloudSyncStatus('Không tải được danh sách: ' + (err && err.message ? err.message : String(err)), 'err');
        return [];
      }
    }

    async function cloudBackupNow(note) {
      if(cloudSnapshotBusy)return null;
      cloudSnapshotBusy=true;
      try{return await writeCloudSnapshot(note);}finally{cloudSnapshotBusy=false;}
    }
    async function writeCloudSnapshot(note) {
      setCloudSyncStatus('Đang đóng gói 13 kho dữ liệu và tải lên Cloud...', 'info');
      try {
        const guard=guardCloudOwner();
        const dataObj = await collectAllCloudStoresData();
        guard();
        const schemaVer = typeof DATA_SCHEMA_VERSION !== 'undefined' ? DATA_SCHEMA_VERSION : 4;
        const res = await cloudApiFetch('/api/backup', {
          method: 'POST',
          body: JSON.stringify({
            schema_version: schemaVer,
            note: String(note || `Sao lưu thủ công từ AuditPro ${todayISO()}`).slice(0, 200),
            data: dataObj
          })
        });
        guard();
        if(!res?.id||res.record_count!==Object.values(dataObj).reduce((n,rows)=>n+rows.length,0)||!/^[a-f0-9]{64}$/i.test(res.checksum_sha256))throw Error('Cloud chưa xác nhận bản sao lưu.');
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

    let cloudSnapshotBusy=false;
    async function cloudRestoreBackup(id, opts) {
      if(cloudSnapshotBusy)return false;
      cloudSnapshotBusy=true;
      try{
        const result=await exclusiveCloud(()=>restoreCloudSnapshot(id,opts));
        if(result?.ok===false){setCloudSyncStatus(result.error,'err');return false;}
        return result;
      }finally{cloudSnapshotBusy=false;}
    }
    async function restoreCloudSnapshot(id, opts) {
      if (!id) return false;
      const replaceMode = Boolean(opts && opts.replace);
      const checkOnly=Boolean(opts?.checkOnly);
      if (!checkOnly && typeof confirm === 'function') {
        const msg = replaceMode
          ? `Khôi phục QUAY LUI bản sao lưu ${id}? Các bản ghi tạo sau thời điểm backup trong các kho tương ứng sẽ bị xóa.`
          : `Khôi phục bản sao lưu ${id} từ Cloud? Dữ liệu có cùng ID trên máy sẽ được ghi đè theo bản sao lưu này.`;
        if (!confirm(msg)) return false;
      }
      setCloudSyncStatus(`Đang tải và kiểm tra SHA-256 bản ${id}...`, 'info');
      try {
        const guard=guardCloudOwner();
        const snapshots=()=>Object.keys(localStorage).filter(k=>/^auditpro_(accounting_v1|smart_scan|acc_active_ws|acc_workspaces|acc_ws_tombstones)/.test(k));
        const before=new Map(snapshots().map(k=>[k,localStorage.getItem(k)]));
        const unchanged=()=>{
          guard();
          if(snapshots().length!==before.size||[...before].some(([key,v])=>localStorage.getItem(key)!==v))
            throw Error('Dữ liệu trên máy đã thay đổi. Kiểm tra lại trước khi khôi phục.');
        };
        const res = await cloudApiFetch('/api/backup/' + encodeURIComponent(id), { method: 'GET' });
        if (!res || res.id!==id || !res.data || typeof res.data !== 'object') {
          throw new Error('Dữ liệu bản sao lưu không hợp lệ.');
        }
        // AP-11: Tự tính & đối chiếu SHA-256 trước khi ghi vào IndexedDB
        let hashStatus = 'UNVERIFIABLE';
        const expectedSha = String((res.checksum_sha256 || (res.meta && res.meta.checksum_sha256) || '')).trim().toLowerCase();
        if (/^[a-f0-9]{64}$/.test(expectedSha) && typeof sha256Hex === 'function') {
          try {
            const actualSha = String(await sha256Hex(JSON.stringify(res.data))).trim().toLowerCase();
            if (actualSha === expectedSha) hashStatus = 'MATCH';
            else {
              hashStatus = 'MISMATCH';
              throw new Error(`SHA-256 không khớp (kỳ vọng ${expectedSha.slice(0,10)}…, thực tế ${actualSha.slice(0,10)}…) — từ chối khôi phục.`);
            }
          } catch (shaErr) {
            if (hashStatus === 'MISMATCH') throw shaErr;
            hashStatus = 'UNVERIFIABLE';
          }
        }
        guard();
        if(hashStatus!=='MATCH')throw Error('Thiếu xác minh SHA-256. Không ghi dữ liệu.');
        unchanged();
        const staged=[],stores=[],items=res.data.app_state??[];
        const deleted=cloudMap('auditpro_acc_ws_tombstones_v1');
        const checked=new Map();
        for(const store of [...ALL_AUDITPRO_STORES,'app_state']){
          const arr=store==='app_state'?items:res.data[store];
          if(!Array.isArray(arr))throw Error('Thiếu kho '+store);
          const seen=new Set();
          if(store!=='app_state')stores.push(store);
          for(const row of arr){
            if(!row?.id||seen.has(String(row.id)))throw Error('Thiếu hoặc trùng ID ở '+store);
            seen.add(String(row.id));
            if(store!=='app_state'){staged.push([store,row]);continue;}
            const d=row.data||row;
            if(row.id==='smart_scan_queue_v1'){
              const q=typeof d.queue==='string'?JSON.parse(d.queue):d.queue;
              if(!Array.isArray(q?.records)||q.records.some(x=>!x?.id)||new Set(q.records.map(x=>String(x.id))).size!==q.records.length)throw Error('Lỗi hàng đợi Smart Scan.');
            }else{
              if(row.id.startsWith('accounting_state_ws_')&&d.workspaceId!==undefined&&row.id!=='accounting_state_ws_'+d.workspaceId)
                throw Error('Mã công ty không khớp bản sao.');
              if(row.id==='accounting_state_v1'&&d.dedicated===true&&!Object.keys(d.states||{}).length&&!items.some(x=>x?.id?.startsWith('accounting_state_ws_')))
                throw Error('Bản sao chỉ có danh mục, thiếu sổ riêng từng công ty.');
              const states=row.id==='accounting_state_v1'?d.states:row.id.startsWith('accounting_state_ws_')?{[row.id.slice('accounting_state_ws_'.length)]:d.state}:null;
              if(!states||typeof states!=='object'||Array.isArray(states))throw Error('Sai cấu trúc sổ.');
              for(const [ws,data] of Object.entries(states)){
                if(!validCloudWorkspace(ws)||!['accounts','vouchers','journalEntries'].every(k=>Array.isArray(data?.[k]))||data.bookV2||data.journalPack)
                  throw Error('Sổ không đầy đủ '+ws+'. Cần bản sao có đủ bút toán.');
                if(Object.hasOwn(deleted,ws))throw Error('Hồ sơ '+ws+' đã bị xóa trên máy. Không tự khôi phục.');
                if(checked.has(ws)&&checked.get(ws)!==JSON.stringify(data))throw Error('Hai bản sổ không khớp cho '+ws);
                checked.set(ws,JSON.stringify(data));
                const localBook=JSON.parse(before.get(journalStorageKey(ws))??'null');
                if(localBook?.bookV2)throw Error('Hồ sơ '+ws+' dùng sổ lớn. Khôi phục riêng trong Kế toán bằng R2 hoặc JSON.');
                if(localBook!==null&&!Array.isArray(localBook?.accounts))throw Error('Sổ trên máy bị lỗi '+ws);
                const valid=window.AccountingPro?.importJsonBackup?.({data},{validateOnly:true,allowMissingChecksum:true,cloudWorkspace:ws,localBook});
                if(!valid?.ok)throw Error('Hồ sơ '+ws+' · '+(valid?.error||'Chưa kiểm tra được sổ.'));
              }
            }
          }
        }
        if(res.record_count!==staged.length+items.length)throw Error('Số bản ghi không khớp danh mục sao lưu.');
        if(!APP.db||APP.memMode)throw Error('Không mở được IndexedDB.');
        if(checkOnly){
          // Exercise the real key paths and indexes. Abort inside the last request
          // callback before IndexedDB can commit. No localStorage writes here.
          await new Promise((resolve,reject)=>{
            const tx=APP.db.transaction(stores,'readwrite');
            let simulated=false;
            tx.onabort=()=>simulated?resolve():reject(tx.error||Error('Không thể ghi thử bản sao.'));
            tx.oncomplete=()=>reject(Error('Không xác nhận được thao tác hủy.'));
            try{
              if(replaceMode)for(const k of stores)tx.objectStore(k).clear();
              for(const [k,row] of staged)tx.objectStore(k).put(row);
              tx.objectStore(stores[0]).count().onsuccess=()=>{simulated=true;tx.abort();};
            }catch(e){tx.abort();reject(e);}
          });
          unchanged();
          setCloudSyncStatus('SHA-256 khớp · Đã thử ghi và hủy '+staged.length+' bản ghi IndexedDB, kiểm tra '+checked.size+' sổ. Chưa thử ghi sổ vào bộ nhớ máy hoặc kiểm tra tệp gốc.','ok');
          return true;
        }
        if(items.length&&!confirm('Bản sao có dữ liệu kế toán hoặc Smart Scan. Ghi đè cả dữ liệu mới hơn cùng hồ sơ?'))return false;
        unchanged();
        let restored=staged.length;
        try{
          await new Promise((resolve,reject)=>{
            const tx=APP.db.transaction(stores,'readwrite');
            tx.oncomplete=resolve;
            tx.onabort=()=>reject(tx.error||Error('Không thể ghi dữ liệu.'));
            try{
              if(replaceMode)for(const k of stores)tx.objectStore(k).clear();
              for(const [k,row] of staged)tx.objectStore(k).put(row);
              const dedicated=new Set(items.filter(x=>x.id.startsWith('accounting_state_ws_')).map(x=>x.id.slice('accounting_state_ws_'.length)));
              for(const row of items){
                const r=applyAppStateItemFromCloud({...row,store:'app_state',data:row.data||row},true,dedicated);
                if(r.skippedOlder)throw Error('Một phần sổ không thể áp dụng. Đã hủy khôi phục.');
                restored+=r.applied;
              }
            }catch(e){tx.abort();reject(e);}
          });
        }catch(e){
          if(items.length){
            for(const k of snapshots())if(!before.has(k))localStorage.removeItem(k);
            for(const [k,v] of before)localStorage.setItem(k,v);
            window.AccountingPro?.loadState?.();window.__reloadSmartScan?.();
          }
          throw e;
        }
        await refreshAppFromIndexedDB();
        // A restore is not a successful incremental sync. Keep the previous cursor.
        const shaNote = hashStatus === 'MATCH' ? 'SHA-256: MATCH' : 'SHA-256: UNVERIFIABLE (chưa đủ dữ liệu đối chiếu)';
        setCloudSyncStatus(`Khôi phục xong ${restored} bản ghi từ ${id} (${shaNote}).`, hashStatus === 'MATCH' ? 'ok' : 'warn');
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

    async function cloudDeleteAllData(){return exclusiveCloud(deleteCloudData);}
    async function deleteCloudData() {
      const guard=guardCloudOwner();
      const scope = window.prompt(
        'Xóa dữ liệu đồng bộ và chứng từ trên Cloud. Dữ liệu trên máy được giữ nguyên.\n\n' +
        'Gõ XÓA để giữ bản sao kế toán, hoặc XÓA TẤT CẢ để xóa cả nhật ký và bản sao kế toán R2. Bấm Hủy để dừng.'
      )?.trim().normalize('NFC').toUpperCase();
      if (scope !== 'XÓA' && scope !== 'XÓA TẤT CẢ') return false;
      const includeAccounting = scope === 'XÓA TẤT CẢ';
      const detail = includeAccounting ? 'Xóa cả nhật ký và bản sao kế toán R2.' : 'Giữ bản sao kế toán R2.';
      if (!window.confirm('Xóa dữ liệu đồng bộ và chứng từ trên Cloud? ' + detail + '\nKhông thể hoàn tác. Bấm Hủy để dừng.')) return false;
      guard();
      const endpoint = includeAccounting ? '/api/cloud-data?includeAccounting=1' : '/api/cloud-data';
      try {
        setCloudSyncStatus('Đang xóa dữ liệu trên Cloud...', 'info');
        const res = await cloudApiFetch(endpoint, { method: 'DELETE' });
        guard();
        if(!res?.ok)throw Error('Máy chủ chưa xác nhận xóa.');
        if(typeof journalAutoEnabled==='function'&&journalAutoEnabled())localStorage.removeItem(journalAutoKey());
        for(const key of [LS_CLOUD_BASE_TS,cloudHashKey,'auditpro_cloud_conflicts_v1'])localStorage.removeItem(key);
        persistCloudSyncConfig({...getCloudSyncConfig(),lastSyncAt:'',lastPullAt:''});
        const delRec = Number((res && res.deleted_records) || 0);
        const delFiles = Number((res && res.deleted_files) || 0);
        const keptAcct = Number((res && res.preserved_accounting_files) || 0);
        const note = keptAcct > 0
          ? `Đã xóa ${delRec} bản ghi và ${delFiles} file trên Cloud (đã giữ lại ${keptAcct} bản sao lưu kế toán).`
          : `Đã xóa ${delRec} bản ghi và ${delFiles} file trên Cloud.`;
        setCloudSyncStatus(note, 'ok');
        if (typeof addLog === 'function') await addLog('Xóa dữ liệu Cloud', note, '');
        if (typeof toast === 'function') toast(note, 'success');
        if (typeof loadCloudBackupsList === 'function') { try { await loadCloudBackupsList(); } catch (_) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-cloud-cloud-core]', _ && _.message ? _.message : _); } }
        return true;
      } catch (err) {
        const msg = 'Xóa dữ liệu Cloud thất bại: ' + (err && err.message ? err.message : String(err));
        setCloudSyncStatus(msg, 'err');
        if (typeof toast === 'function') toast(msg, 'error');
        return false;
      }
    }
