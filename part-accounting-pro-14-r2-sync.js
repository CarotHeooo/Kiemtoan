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

  // The file listing, not a device-specific cached key, determines the latest backup.
  let r2Busy = false;
  async function withAccountingR2(task) {
    if (r2Busy) return {ok:false,error:'Đang xử lý sao lưu R2. Vui lòng đợi.'};
    r2Busy = true;
    try {
      const wsId = getActiveWorkspaceId();
      if (!/^[a-zA-Z0-9_-]{1,48}$/.test(wsId)) throw Error('Mã hồ sơ không hợp lệ.');
      if (!state) loadState();
      const cfg = global.getCloudSyncConfig?.();
      if (!cfg?.url || !cfg.token || !global.cloudApiFetch) throw Error('Hãy đăng nhập Cloud trước khi sao lưu hoặc khôi phục.');
      const before = JSON.stringify(state);
      function check() {
        const now = global.getCloudSyncConfig();
        if (now.url !== cfg.url || now.token !== cfg.token || getActiveWorkspaceId() !== wsId ||
            !ledgerIsCurrent() || JSON.stringify(state) !== before || state.recoveryNotice)
          throw Error('Phiên, công ty hoặc sổ đã thay đổi hay bị lỗi. Dừng để bảo vệ dữ liệu.');
      }
      async function request(path,options={}) {
        check();
        const result = await global.cloudApiFetch(path,{timeoutMs:45000,...options});
        check();
        return result;
      }
      check();
      return await task({wsId,request,fileName:'accounting_'+wsId+'.json'});
    } catch (e) { return {ok:false,error:e.message || 'Không thể kết nối R2.'}; }
    finally { r2Busy = false; }
  }

  function syncAccountingToR2() {
    return withAccountingR2(async ({wsId,request,fileName})=>{
      const payload = JSON.stringify({
        workspaceId:wsId,updatedAt:state.updatedAt || new Date().toISOString(),
        checksum:checksumString(JSON.stringify(state)),data:state
      });
      const result = await request('/api/files/upload',{method:'POST',
        body:JSON.stringify({name: fileName, contentType: 'application/json', base64: utf8ToB64(payload)})});
      if (!result?.ok || !result.key) throw Error('Cloud chưa xác nhận lưu bản sao.');
      return {ok:true,key:result.key,workspaceId:wsId,bytes:new TextEncoder().encode(payload).length};
    });
  }

  function restoreAccountingFromR2(opts) {
    return withAccountingR2(async ({wsId,request,fileName})=>{
      let latest=null, cursor='';
      const seen = new Set();
      do {
        const page = await request('/api/files'+(cursor?'?cursor='+encodeURIComponent(cursor):''));
        if (!Array.isArray(page?.files)) throw Error('Danh sách tệp Cloud không hợp lệ.');
        for (const file of page.files) {
          if (typeof file?.key !== 'string') continue;
          const name = file.key.split('/').pop();
          if (name.replace(/^\d+_[a-zA-Z0-9-]+_/,'') !== fileName) continue;
          const uploaded = Date.parse(file.uploaded);
          const time = Number.isFinite(uploaded) ? uploaded : Number(name.match(/^(\d+)_/)?.[1] || 0);
          if (!latest || time > latest.time) latest = {time,key:file.key};
        }
        if (!page.has_more) break;
        cursor = page.next_cursor;
        if (typeof cursor!=='string'||!cursor||seen.has(cursor)) throw Error('Chưa duyệt đủ danh sách bản sao R2.');
        seen.add(cursor);
      } while (cursor);
      if (!latest) throw Error('Không tìm thấy bản sao R2 của hồ sơ đang mở.');
      const body = await request('/api/files/'+encodeURIComponent(latest.key));
      const parsed = body?.dataBase64 ? JSON.parse(b64ToUtf8(body.dataBase64)) : body;
      if (parsed?.workspaceId !== wsId || !parsed.data) throw Error('Bản sao R2 thiếu mã công ty hoặc không khớp hồ sơ đang mở.');
      if (state.taxCode && state.taxCode !== parsed.data.taxCode) throw Error('Mã số thuế không khớp. Giữ nguyên sổ trên máy.');
      const remote = Date.parse(parsed.data.updatedAt || parsed.updatedAt);
      if (!opts?.force && state.updatedAt && (!Number.isFinite(remote) || remote < Date.parse(state.updatedAt)))
        return {ok:false,skippedOlder:true,error:'Bản sao R2 cũ hơn sổ trên máy hoặc thiếu thời điểm cập nhật.'};
      const result = importJsonBackup(parsed,{requireWorkspaceId:true});
      if (result.ok) render();
      return {...result,workspaceId:wsId,key:latest.key};
    });
  }
