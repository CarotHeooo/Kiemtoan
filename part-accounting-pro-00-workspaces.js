/* ACCOUNTING PRO — Phân hệ nghiệp vụ kế toán độc lập tích hợp trong AuditPro v9.0
 * Namespace duy nhất: window.AccountingPro
 * Kho lưu trữ riêng: localStorage['auditpro_accounting_v1'] (KHÔNG chạm 13 kho IndexedDB của AuditPro)
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'auditpro_accounting_v1';

  /* ==================== v9.30: ĐA HỒ SƠ / ĐA CÔNG TY ==================== */
  const WS_LIST_KEY = 'auditpro_acc_workspaces_v1';
  const WS_ACTIVE_KEY = 'auditpro_acc_active_ws_v1';

  function getActiveWorkspaceId() {
    try {
      const ls = getStorage();
      const id = ls && ls.getItem(WS_ACTIVE_KEY);
      return id ? String(id) : 'default';
    } catch (e) { return 'default'; }
  }

  function storageKeyForWorkspace(wsId) {
    const id = String(wsId || 'default');
    return id === 'default' ? STORAGE_KEY : `${STORAGE_KEY}_ws_${id}`;
  }

  function listWorkspaces() {
    try {
      const ls = getStorage();
      const raw = ls && ls.getItem(WS_LIST_KEY);
      const arr = raw ? JSON.parse(raw) : null;
      if (Array.isArray(arr) && arr.length) {
        if (!arr.some((w) => w && w.id === 'default')) arr.unshift({ id: 'default', name: 'Hồ sơ mặc định' });
        return arr;
      }
    } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:part-accounting-pro-00-workspaces]', e && e.message ? e.message : e); }
    return [{ id: 'default', name: 'Hồ sơ mặc định' }];
  }

  function saveWorkspacesList(list) {
    try {
      const ls = getStorage();
      if (ls) ls.setItem(WS_LIST_KEY, JSON.stringify(list));
    } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:part-accounting-pro-00-workspaces]', e && e.message ? e.message : e); }
  }

  function createWorkspace(name) {
    const clean = String(name || '').trim().slice(0, 60);
    if (!clean) return { ok: false, error: 'Tên công ty/hồ sơ không được để trống.' };
    const id = 'co_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
    const list = listWorkspaces();
    list.push({ id, name: clean, createdAt: new Date().toISOString() });
    saveWorkspacesList(list);
    return switchWorkspace(id);
  }

  const WS_TOMBSTONES_KEY = 'auditpro_acc_ws_tombstones_v1';
  function getDeletedWorkspaces() {
    try {
      const ls = getStorage();
      const raw = ls && ls.getItem(WS_TOMBSTONES_KEY);
      const obj = raw ? JSON.parse(raw) : {};
      return (obj && typeof obj === 'object' && !Array.isArray(obj)) ? obj : {};
    } catch (_) {
      return {};
    }
  }
  function deleteWorkspace(wsId) {
    const id = String(wsId || '').trim();
    if (!id || id === 'default') return { ok: false, error: 'Không thể xóa hồ sơ mặc định.' };
    const list = listWorkspaces();
    const idx = list.findIndex((w) => w && w.id === id);
    if (idx < 0) return { ok: false, error: 'Không tìm thấy hồ sơ cần xóa.' };
    const active = getActiveWorkspaceId();
    if (active === id) {
      const swRes = switchWorkspace('default');
      if (!swRes || !swRes.ok) return swRes || { ok: false, error: 'Không chuyển được về hồ sơ mặc định.' };
    }
    const nextList = list.filter((w) => w && w.id !== id);
    saveWorkspacesList(nextList);
    try {
      const ls = getStorage();
      if (ls) {
        const tombs = getDeletedWorkspaces();
        tombs[id] = new Date().toISOString();
        ls.setItem(WS_TOMBSTONES_KEY, JSON.stringify(tombs));
        ls.removeItem(storageKeyForWorkspace(id));
      }
    } catch (_) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:part-accounting-pro-00-workspaces]', _ && _.message ? _.message : _); }
    render();
    return { ok: true, deletedId: id };
  }

  function switchWorkspace(wsId) {
    const list = listWorkspaces();
    const target = list.find((w) => w && w.id === wsId);
    if (!target) return { ok: false, error: 'Không tìm thấy hồ sơ công ty.' };
    try {
      if (state && !saveState()) {
        return { ok: false, error: 'Không lưu được dữ liệu hồ sơ cũ (bộ nhớ đầy) — đã hủy chuyển hồ sơ để tránh mất dữ liệu.' };
      }
      const ls = getStorage();
      if (ls) ls.setItem(WS_ACTIVE_KEY, target.id);
    } catch (e) {
      return { ok: false, error: 'Không thể cập nhật mã hồ sơ đang mở: ' + (e && e.message ? e.message : String(e)) };
    }
    state = null;
    loadState();
    render();
    return { ok: true, workspace: target };
  }
  /* ==================== END ĐA HỒ SƠ ==================== */
