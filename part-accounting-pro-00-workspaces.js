// AuditPro · Đọc AGENTS.md trước khi sửa. AP02–04 · Cân Nợ/Có, kỳ, khóa sổ và bằng chứng. Sửa part-* theo build.json.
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

  function createWorkspace(name) {
    const clean=String(name||'').trim().slice(0,60);
    if (!clean) return {ok:false,error:'Tên công ty/hồ sơ không được để trống.'};
    try{
      const ls=getStorage(),raw=ls.getItem(WS_LIST_KEY);
      if(raw!==null&&!Array.isArray(JSON.parse(raw)))throw Error('Danh sách công ty bị lỗi.');
      const id=uid('co'),list=listWorkspaces();
      list.push({id,name:clean,createdAt:new Date().toISOString()});
      const saved=JSON.stringify(list);
      ls.setItem(WS_LIST_KEY,saved);
      const result=switchWorkspace(id);
      if(!result.ok&&ls.getItem(WS_LIST_KEY)===saved){
        if(raw===null)ls.removeItem(WS_LIST_KEY);else ls.setItem(WS_LIST_KEY,raw);
      }
      return result;
    }catch(e){return {ok:false,error:'Không tạo được hồ sơ. Kiểm tra danh sách công ty và dung lượng.'};}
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
    const ls=getStorage(),key=storageKeyForWorkspace(id);
    const active=getActiveWorkspaceId();
    try {
      const disk=ls.getItem(key);
      const book=active===id?state:disk===null?null:JSON.parse(disk);
      if(active===id&&!ledgerIsCurrent()||book?.recoveryNotice||disk!==null&&(!book||!Array.isArray(book.accounts)))
        return {ok:false,error:'Sổ lỗi hoặc vừa thay đổi. Không xóa.'};
      if(book?.lockedPeriods!=null&&(!Array.isArray(book.lockedPeriods)||book.lockedPeriods.length))
        return {ok:false,error:'Không xóa công ty đang có kỳ khóa.'};
      const oldList=ls.getItem(WS_LIST_KEY),oldMarks=ls.getItem(WS_TOMBSTONES_KEY);
      const marks=oldMarks===null?{}:JSON.parse(oldMarks);
      if(!marks||typeof marks!=='object'||Array.isArray(marks))throw Error('Danh sách xóa lỗi.');
      if(active===id&&!saveState())throw Error('Không lưu được hồ sơ đang mở.');
      const nextList=list.filter(w=>w.id!==id);
      marks[id]=new Date().toISOString();
      ls.setItem(WS_TOMBSTONES_KEY,JSON.stringify(marks));
      try{
        ls.setItem(WS_LIST_KEY,JSON.stringify(nextList));
        if(active===id)ls.setItem(WS_ACTIVE_KEY,'default');
        ls.removeItem(key);
      }catch(e){
        if(oldMarks===null)ls.removeItem(WS_TOMBSTONES_KEY);else ls.setItem(WS_TOMBSTONES_KEY,oldMarks);
        ls.setItem(WS_LIST_KEY,oldList);
        if(active===id)ls.setItem(WS_ACTIVE_KEY,id);
        throw e;
      }
      if(active===id){state=null;loadState();}
    }catch(e){return {ok:false,error:'Không xóa được hồ sơ. Kiểm tra dung lượng và danh sách công ty.'};}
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
