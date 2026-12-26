  // ==================== CLOUDFLARE R2 SYNC (REUSES EXISTING auditpro-api) ====================
  function getCloudCfg() {
    try {
      const raw = global.localStorage && global.localStorage.getItem('auditpro_cloud_sync_v1');
      if (raw) {
        const cfg = JSON.parse(raw);
        if (cfg && cfg.apiUrl && cfg.authToken) return cfg;
      }
      if (typeof global.getCloudSyncConfig === 'function') {
        const c = global.getCloudSyncConfig();
        if (c && (c.url || c.apiUrl) && (c.token || c.authToken)) {
          return { apiUrl: c.url || c.apiUrl, authToken: c.token || c.authToken };
        }
      }
    } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:part-accounting-pro-14-r2-sync]', e && e.message ? e.message : e); }
    return null;
  }

  function utf8ToB64(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function b64ToUtf8(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  async function syncAccountingToR2() {
    const cfg = getCloudCfg();
    if (!cfg) {
      return { ok: false, error: 'Chưa cấu hình Cloudflare Worker URL & AUTH_TOKEN trong Cài đặt AuditPro → Đồng bộ Cloud.' };
    }
    const wsId = getActiveWorkspaceId();
    const r2Key = r2KeyForWorkspace(wsId);
    const curState = state || loadState();
    const dataJson = JSON.stringify(curState);
    const envelope = {
      workspaceId: wsId,
      updatedAt: curState.updatedAt || new Date().toISOString(),
      checksum: checksumString(dataJson),
      data: JSON.parse(dataJson)
    };
    const payload = JSON.stringify(envelope);
    const base = String(cfg.apiUrl).replace(/\/+$/, '');
    const safeWs = /^[a-zA-Z0-9_-]{1,48}$/.test(wsId) ? wsId : 'default';
    const fileName = `accounting_${safeWs}.json`;
    const res = await fetch(base + '/api/files/upload', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + cfg.authToken
      },
      body: JSON.stringify({
        name: fileName,
        contentType: 'application/json',
        base64: utf8ToB64(payload)
      })
    });
    if (!res.ok) return { ok: false, error: 'Cloudflare R2 trả về HTTP ' + res.status };
    const data = await res.json().catch(() => ({}));
    const savedKey = data.key || r2Key;
    try {
      const ls0 = getStorage();
      if (ls0) ls0.setItem('auditpro_acc_r2_lastkey_ws_' + safeWs, savedKey);
    } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:part-accounting-pro-14-r2-sync]', e && e.message ? e.message : e); }
    return { ok: true, key: savedKey, workspaceId: wsId, bytes: payload.length };
  }

  async function restoreAccountingFromR2(opts) {
    const cfg = getCloudCfg();
    if (!cfg) {
      return { ok: false, error: 'Chưa cấu hình Cloudflare Worker URL & AUTH_TOKEN trong Cài đặt AuditPro → Đồng bộ Cloud.' };
    }
    const wsId = getActiveWorkspaceId();
    const safeWs = /^[a-zA-Z0-9_-]{1,48}$/.test(wsId) ? wsId : 'default';
    let r2Key = r2KeyForWorkspace(wsId);
    try {
      const ls0 = getStorage();
      const cached = ls0 && ls0.getItem('auditpro_acc_r2_lastkey_ws_' + safeWs);
      if (cached) r2Key = cached;
    } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:part-accounting-pro-14-r2-sync]', e && e.message ? e.message : e); }
    const force = !!(opts && opts.force);
    const base = String(cfg.apiUrl).replace(/\/+$/, '');
    let key = encodeURIComponent(r2Key);
    let res = await fetch(base + '/api/files/' + key, {
      method: 'GET',
      headers: { 'Authorization': 'Bearer ' + cfg.authToken }
    });
    // v10.36: Trên máy mới / sau khi xóa dữ liệu trình duyệt, localStorage mất lastkey ->
    // tự gọi GET /api/files để tìm bản sao lưu R2 mới nhất của đúng hồ sơ (safeWs).
    if (!res.ok && res.status === 404) {
      try {
        const listRes = await fetch(base + '/api/files', {
          method: 'GET',
          headers: { 'Authorization': 'Bearer ' + cfg.authToken }
        });
        if (listRes.ok) {
          const listBody = await listRes.json();
          const items = Array.isArray(listBody && listBody.files) ? listBody.files : [];
          const matched = items
            .filter((it) => it && typeof it.key === 'string' && it.key.includes('acc_') && (it.key.includes('_' + safeWs) || it.key.includes(safeWs)))
            .sort((a, b) => String(b.uploaded || '').localeCompare(String(a.uploaded || '')));
          const pick = matched[0] || items.find((it) => it && typeof it.key === 'string' && it.key.endsWith('.json') && it.key.includes('accounting'));
          if (pick && pick.key) {
            r2Key = pick.key;
            key = encodeURIComponent(r2Key);
            res = await fetch(base + '/api/files/' + key, {
              method: 'GET',
              headers: { 'Authorization': 'Bearer ' + cfg.authToken }
            });
            if (res.ok) {
              try {
                const ls1 = getStorage();
                if (ls1) ls1.setItem('auditpro_acc_r2_lastkey_ws_' + safeWs, r2Key);
              } catch (_) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:part-accounting-pro-14-r2-sync]', _ && _.message ? _.message : _); }
            }
          }
        }
      } catch (_) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:part-accounting-pro-14-r2-sync]', _ && _.message ? _.message : _); }
    }
    if (!res.ok) return { ok: false, error: 'Chưa có bản sao lưu trên R2 cho hồ sơ này hoặc lỗi HTTP ' + res.status };
    const ct = (res.headers && res.headers.get && res.headers.get('content-type')) || '';
    let parsed = null;
    if (ct.includes('application/json')) {
      const body = await res.json();
      if (body && body.dataBase64) parsed = JSON.parse(b64ToUtf8(body.dataBase64));
      else if (body && body.accounts) parsed = body;
      else if (body && body.data && Array.isArray(body.data.accounts)) parsed = body;
    } else {
      parsed = JSON.parse(await res.text());
    }
    if (parsed && parsed.workspaceId && parsed.workspaceId !== wsId) {
      return { ok: false, error: `Bản sao lưu R2 thuộc hồ sơ "${parsed.workspaceId}", không khớp hồ sơ đang mở "${wsId}".` };
    }
    const data = (parsed && parsed.data && Array.isArray(parsed.data.accounts)) ? parsed.data : parsed;
    if (!data || !Array.isArray(data.accounts) || !Array.isArray(data.vouchers || []) || !Array.isArray(data.journalEntries || [])) {
      return { ok: false, error: 'Dữ liệu kéo từ Cloud không đúng cấu trúc Accounting Pro.' };
    }
    const allowUnverified = !!(opts && opts.allowUnverified);
    if (!allowUnverified && (!parsed || !parsed.checksum || !parsed.data)) {
      return { ok: false, error: 'Bản sao lưu R2 thiếu checksum hoặc dữ liệu bọc chuẩn — từ chối khôi phục để tránh dữ liệu hỏng (AP-08).' };
    }
    if (parsed && parsed.checksum && parsed.data && checksumString(JSON.stringify(parsed.data)) !== parsed.checksum) {
      return { ok: false, error: 'Checksum bản sao lưu R2 không khớp — dữ liệu có thể đã hỏng/sửa, từ chối khôi phục.' };
    }
    const r2Entries = Array.isArray(data.journalEntries) ? data.journalEntries : [];
    for (const je of r2Entries) {
      if (!je || !isPostedJE(je)) continue;
      const lines = Array.isArray(je.lines) ? je.lines : [];
      if (lines.length < 2) {
        return { ok: false, error: `Bút toán ${je.code || je.id || ''} có ít hơn 2 dòng định khoản — từ chối khôi phục R2 (AP-08).` };
      }
      const sumD = lines.reduce((a, l) => a + (Number(l && l.debit) || 0), 0);
      const sumC = lines.reduce((a, l) => a + (Number(l && l.credit) || 0), 0);
      if (Math.abs(sumD - sumC) > 1) {
        return { ok: false, error: `Bút toán ${je.code || je.id || ''} không cân đối Nợ/Có (${sumD} ≠ ${sumC}) — từ chối khôi phục R2 (AP-08).` };
      }
    }
    const prevState = state || loadState();
    const remoteTs = String((parsed && parsed.updatedAt) || (data && data.updatedAt) || '');
    const localTs = String((prevState && prevState.updatedAt) || '');
    if (!force && localTs && remoteTs && remoteTs < localTs) {
      return { ok: false, skippedOlder: true, error: 'Dữ liệu Kế toán trên máy mới hơn bản sao lưu R2 — đã từ chối ghi đè.' };
    }
    createAutoBackup('Trước khi kéo dữ liệu từ Cloud');
    try {
      const ls0 = getStorage(); if (ls0) ls0.setItem(storageKeyForWorkspace(wsId) + '_pre_restore_backup', JSON.stringify(prevState));
    } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:part-accounting-pro-14-r2-sync]', e && e.message ? e.message : e); }
    state = migrateState(Object.assign(defaultState(), data));
    if (!saveState()) { state = prevState; return { ok: false, error: 'Không lưu được dữ liệu khôi phục (bộ nhớ đầy) — đã giữ nguyên dữ liệu hiện tại.' }; }
    render();
    return { ok: true, workspaceId: wsId, key: r2Key, accounts: state.accounts.length, vouchers: (state.vouchers || []).length };
  }


