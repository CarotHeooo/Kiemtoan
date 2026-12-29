  function utf8ToB64(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    for (let i = 0; i < bytes.length; i+=16384) bin += String.fromCharCode(...bytes.subarray(i,i+16384));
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
      const before = ledgerSnapshot, original=state, originalJson=JSON.stringify(state);
      function check() {
        const now = global.getCloudSyncConfig();
        if (now.url !== cfg.url || now.token !== cfg.token || getActiveWorkspaceId() !== wsId ||
            !ledgerIsCurrent() || bookPending || ledgerSnapshot!==before || state!==original || state.recoveryNotice)
          throw Error('Phiên, công ty hoặc sổ đã thay đổi hay bị lỗi. Dừng để bảo vệ dữ liệu.');
      }
      async function request(path,options={}) {
        check();
        const result = await global.cloudApiFetch(path,{timeoutMs:45000,...options});
        check();
        return result;
      }
      check();
      function verifySnapshot(){
        check();
        if(JSON.stringify(state)!==originalJson)throw Error('Sổ đã thay đổi. Hãy thử lại.');
      }
      return await task({wsId,request,verifySnapshot,fileName:'accounting_'+wsId+'.json'});
    } catch (e) { return {ok:false,error:e.message || 'Không thể kết nối R2.'}; }
    finally { r2Busy = false; }
  }

  async function blockDigest(text){
    const hash=await global.crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
    return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
  }

  function syncAccountingToR2() {
    return withAccountingR2(async ({wsId,request,verifySnapshot,fileName})=>{
      const payload = JSON.stringify({
        workspaceId:wsId,updatedAt:state.updatedAt || new Date().toISOString(),
        checksum:checksumString(JSON.stringify(state)),data:state
      });
      async function upload(name,text,sha256){
        const result=await request('/api/files/upload',{method:'POST',
          body:JSON.stringify({name,contentType:'application/json',base64:utf8ToB64(text),sha256})});
        if(!result?.ok||!result.key||(sha256&&result.sha256&&result.sha256!==sha256))
          throw Error('Cloud chưa xác nhận lưu bản sao.');
        return result.key;
      }
      const bytes=new TextEncoder().encode(payload).length;
      let root=payload;
      if(bytes>1800000){
        const generation=uid('pack'),parts=[],size=900000;
        if(payload.length>size*256)throw Error('Sổ vượt giới hạn sao lưu. Hãy xuất JSON.');
        for(let from=0;from<payload.length;from+=size){
          const index=parts.length;
          const block=JSON.stringify({generation,workspaceId:wsId,index,body:payload.slice(from,from+size)});
          const sha256=await blockDigest(block);
          const key=await upload('accounting_block_'+generation+'_'+index+'.json',block,sha256);
          parts.push({key,sha256});
        }
        root=JSON.stringify({format:'ap-parts-1',generation,workspaceId:wsId,parts});
      }
      verifySnapshot();
      const key=await upload(fileName,root);
      return {ok:true,key,workspaceId:wsId,bytes};
    });
  }

  function restoreAccountingFromR2(opts) {
    return withAccountingR2(async ({wsId,request,verifySnapshot,fileName})=>{
      let latest=null, cursor='';
      const versions=[];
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
          versions.push({time,key:file.key});
          if (!latest || time > latest.time) latest = {time,key:file.key};
        }
        if (!page.has_more) break;
        cursor = page.next_cursor;
        if (typeof cursor!=='string'||!cursor||seen.has(cursor)) throw Error('Chưa duyệt đủ danh sách bản sao R2.');
        seen.add(cursor);
      } while (cursor);
      if (!latest) throw Error('Không tìm thấy bản sao R2 của hồ sơ đang mở.');
      if(opts?.choose&&versions.length>1){
        versions.sort((a,b)=>b.time-a.time);
        const choices=versions.slice(0,10);
        const choice=global.prompt('Chọn số bản sao R2 của '+wsId+' (mới nhất trước)\n'+choices.map((v,i)=>(i+1)+'. '+new Date(v.time).toLocaleString('vi-VN')).join('\n'),'1');
        if(choice===null)return {ok:false,error:'Đã hủy khôi phục.'};
        if(!/^([1-9]|10)$/.test(choice)||!choices[Number(choice)-1])throw Error('Số bản sao không hợp lệ.');
        latest=choices[Number(choice)-1];
      }
      const body = await request('/api/files/'+encodeURIComponent(latest.key));
      let parsed = body?.dataBase64 ? JSON.parse(b64ToUtf8(body.dataBase64)) : body;
      if(parsed?.format==='ap-parts-1'){
        const {parts,generation}=parsed;
        if(parsed.workspaceId!==wsId||!Array.isArray(parts)||!parts.length||parts.length>256||
            !/^pack_[a-z0-9_]+$/.test(generation))throw Error('Danh mục sao lưu không hợp lệ.');
        const fragments=[];
        for(const {key,sha256} of parts){
          const index=fragments.length;
          if(!key.endsWith('accounting_block_'+generation+'_'+index+'.json'))throw Error('Sai tên phần sao lưu.');
          const part=await request('/api/files/'+encodeURIComponent(key));
          const block=part?.dataBase64?JSON.parse(b64ToUtf8(part.dataBase64)):part;
          if(block?.generation!==generation||block.workspaceId!==wsId||block.index!==index||
              typeof block.body!=='string'||block.body.length>900000||await blockDigest(JSON.stringify(block))!==sha256)
            throw Error('Phần sao lưu '+(index+1)+' thiếu hoặc sai mã kiểm tra. Giữ nguyên sổ.');
          fragments.push(block.body);
        }
        parsed=JSON.parse(fragments.join(''));
      }
      if (parsed?.workspaceId !== wsId || !parsed.data) throw Error('Bản sao R2 thiếu mã công ty hoặc không khớp hồ sơ đang mở.');
      if (state.taxCode && state.taxCode !== parsed.data.taxCode) throw Error('Mã số thuế không khớp. Giữ nguyên sổ trên máy.');
      const remote = Date.parse(parsed.data.updatedAt || parsed.updatedAt);
      if (!opts?.force && state.updatedAt && (!Number.isFinite(remote) || remote < Date.parse(state.updatedAt)))
        if(!opts?.choose||!Number.isFinite(remote)||!global.confirm('Bản này cũ hơn sổ trên máy. Xác nhận khôi phục phiên bản '+new Date(remote).toLocaleString('vi-VN')+'?'))return {ok:false,skippedOlder:true,error:'Bản sao R2 cũ hơn sổ trên máy hoặc thiếu thời điểm cập nhật.'};
      verifySnapshot();
      const result = await importJsonBackup(parsed,{requireWorkspaceId:true});
      if (result.ok) render();
      return {...result,workspaceId:wsId,key:latest.key};
    });
  }
