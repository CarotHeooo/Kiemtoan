
    const LS_ACTIVE_CLOUD_USER = 'auditpro_active_cloud_user_v1';

    function collectAppStateItemsForCloud(fallbackTs, excluded) {
      const large = excluded || [];
      const out = [];
      try {
        let workspaces = [{ id: 'default', name: 'Hồ sơ mặc định' }];
        let activeWorkspaceId = 'default';
        try {
          const wsRaw = localStorage.getItem('auditpro_acc_workspaces_v1');
          if (wsRaw) {
            const parsed = JSON.parse(wsRaw);
            if (!Array.isArray(parsed)||parsed.some(w=>!validCloudWorkspace(w?.id)))throw Error('Hồ sơ lỗi');
            if(parsed.length)workspaces = parsed;
          }
          const actRaw = localStorage.getItem('auditpro_acc_active_ws_v1');
          if (actRaw && /^[a-zA-Z0-9_-]{1,48}$/.test(actRaw)) activeWorkspaceId = actRaw;
        } catch (e) { throw Error('Không đọc được dữ liệu cục bộ để đồng bộ. Kiểm tra sổ và Smart Scan.'); }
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
          if (raw!==null) {
            try {
              const parsed = JSON.parse(raw);
              if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw Error('Sổ hỏng');
              if(parsed.bookV2||new TextEncoder().encode(raw).length>1850000){
                hasAnyState=true;
                large.push(safeId);
                return;
              }
              states[safeId] = parsed;
              const ts = String((parsed && (parsed.updatedAt || parsed.lastAutoBackupAt)) || fallbackTs);
              stateUpdatedAt[safeId] = ts;
              if (!newestTs || ts > newestTs) newestTs = ts;
              hasAnyState = true;
            } catch (e) { throw Error('Không đọc được dữ liệu cục bộ để đồng bộ. Kiểm tra sổ và Smart Scan.'); }
          }
        });
        if (hasAnyState) {
          const itemTs = newestTs || fallbackTs;
          // Đẩy từng workspace tách biệt theo accounting_state_ws_<id> để 2 máy sửa 2 công ty không đè mất nhau
          Object.keys(states).forEach((wsId) => {
            const wsTs = stateUpdatedAt[wsId] || itemTs;
            out.push({
              store: 'app_state',
              id: 'accounting_state_ws_' + wsId,
              data: { id: 'accounting_state_ws_' + wsId, workspaceId: wsId, state: states[wsId], updated_at: wsTs },
              updated_at: wsTs,
              deleted: false
            });
          });
          // Do not replace the remote directory with an incomplete snapshot.
          out.push({
            store: 'app_state',
            id: 'accounting_state_v1',
            data: { id: 'accounting_state_v1', activeWorkspaceId, workspaces, states, stateUpdatedAt, updated_at: itemTs },
            updated_at: itemTs,
            deleted: false
          });
        }
      } catch (e) { throw Error('Không đọc được dữ liệu cục bộ để đồng bộ. Kiểm tra sổ và Smart Scan.'); }
      try {
        const ssaRaw = localStorage.getItem('auditpro_smart_scan_v1');
        if (ssaRaw) {
          const parsedSsa = JSON.parse(ssaRaw);
          const ssaDocs = parsedSsa && Array.isArray(parsedSsa.records) ? parsedSsa.records : (parsedSsa && Array.isArray(parsedSsa.docs) ? parsedSsa.docs : (Array.isArray(parsedSsa) ? parsedSsa : []));
          const ssaDocMaxTs = ssaDocs.reduce((mx, d) => {
            const t = String((d && (d.updated_at || d.updatedAt || d.created_at || d.createdAt)) || '');
            return t > mx ? t : mx;
          }, '');
          const ssaTs = String((parsedSsa && (parsedSsa.updated_at || parsedSsa.updatedAt || parsedSsa.savedAt)) || ssaDocMaxTs || '1970-01-01T00:00:00.000Z');
          out.push({
            store: 'app_state',
            id: 'smart_scan_queue_v1',
            data: { id: 'smart_scan_queue_v1', queue: parsedSsa, updated_at: ssaTs },
            updated_at: ssaTs,
            deleted: false
          });
        }
      } catch (e) { throw Error('Không đọc được dữ liệu cục bộ để đồng bộ. Kiểm tra sổ và Smart Scan.'); }
      if(!excluded&&large.length)throw Error('Có sổ lớn. Sao lưu riêng từng công ty trong Kế toán → Sao lưu & dữ liệu → Sao lưu R2.');
      return out;
    }

    function validCloudWorkspace(id) {
      return typeof id==='string' && /^[a-zA-Z0-9_-]{1,48}$/.test(id) && !['__proto__','constructor','prototype'].includes(id);
    }

    function applyCloudLedger(id, incoming, stamp, forceOverwrite) {
      if(!validCloudWorkspace(id)||!incoming||!['accounts','journalEntries','vouchers'].every(k=>Array.isArray(incoming[k])))
        throw Error('Hồ sơ kế toán Cloud không hợp lệ. Giữ nguyên sổ trên máy.');
      const key=id==='default'?'auditpro_accounting_v1':'auditpro_accounting_v1_ws_'+id;
      const existingRaw=localStorage.getItem(key),next=JSON.stringify(incoming);
      const local=existingRaw!==null?JSON.parse(existingRaw):null;
      if(local?.bookV2)return {applied:0,skippedOlder:1};
      if(existingRaw!==null&&(!local||!Array.isArray(local.accounts)))throw Error('Sổ trên máy bị lỗi. Giữ nguyên dữ liệu để phục hồi.');
      const validation=window.AccountingPro?.importJsonBackup?.({data:incoming},{validateOnly:true,allowMissingChecksum:true,cloudWorkspace:id,localBook:local});
      if(!validation?.ok)throw Error(validation?.error||'Chưa kiểm tra được sổ Cloud.');
      if(existingRaw===next)return {applied:0,skippedOlder:0};
      const localTs=Date.parse(local?.updatedAt||local?.lastAutoBackupAt);
      const remoteTs=Date.parse(incoming.updatedAt||stamp);
      if (!forceOverwrite && existingRaw && localTs && remoteTs && remoteTs < localTs)
        return {applied:0,skippedOlder:1};
      if(existingRaw&&!forceOverwrite){
        if(!localTs||!remoteTs||remoteTs===localTs)return {applied:0,skippedOlder:1};
        // A later clock alone cannot authorize loss of a local posting or a locked period.
        for(const k of ['journalEntries','vouchers','inventoryTxns','arApItems','fixedAssets','payrollRows','lockedPeriods','inventoryItems','bankStatements','bankAccounts','accounts']){
          const idKey=k==='lockedPeriods'?'period':k==='accounts'?'code':'id';
          const oldRows=local[k]||[],newRows=incoming[k]||[];
          const conflict=()=>{throw Error('Xung đột sổ '+id+' ('+k+'). Đã giữ bản trên máy. Sao lưu và đối chiếu trước khi ghi đè.');};
          if(!Array.isArray(oldRows)||!Array.isArray(newRows))conflict();
          if(JSON.stringify(oldRows)===JSON.stringify(newRows))continue;
          const rows=new Map();
          for(const row of newRows){
            if(!row?.[idKey]||rows.has(row[idKey]))conflict();
            rows.set(row[idKey],row);
          }
          for(const old of oldRows){
            if(!old?.[idKey]||JSON.stringify(rows.get(old[idKey]))!==JSON.stringify(old))conflict();
          }
          if(k==='lockedPeriods')continue;
          for(const row of newRows){
            const date=String(row.date||row.postDate||row.docDate||row.periodLabel||'');
            if(date&&(local.lockedPeriods||[]).some(lock=>lock.period===date.slice(0,7))&&!oldRows.some(x=>x[idKey]===row[idKey]))conflict();
          }
        }
        if(local.taxCode&&local.taxCode!==incoming.taxCode)throw Error('Khác mã số thuế. Đã giữ bản trên máy.');
      }
      localStorage.setItem(key,next);
      const api=window.AccountingPro;
      if(api?.getActiveWorkspaceId?.()===id){api.loadState();api.render?.();}
      return {applied:1,skippedOlder:0};
    }

    function applyAppStateItemFromCloud(it, forceOverwrite, dedicated=new Set()) {
      if (!it || it.store !== 'app_state' || !it.data || typeof it.data !== 'object') return { applied: 0, skippedOlder: 0 };
      const deleted=cloudMap('auditpro_acc_ws_tombstones_v1');
      if(String(it.id||'').startsWith('accounting_state_ws_')){
        const id=it.id.slice('accounting_state_ws_'.length);
        if(Object.hasOwn(deleted,id))return {applied:0,skippedOlder:1};
        if(it.data.workspaceId!==undefined&&it.data.workspaceId!==id)throw Error('Mã công ty Cloud không khớp.');
        return applyCloudLedger(id,it.data.state,it.data.updated_at||it.updated_at,forceOverwrite);
      }
      if (it.id === 'accounting_state_v1') {
        const d = it.data;
        let curWs = [];
        if (Array.isArray(d.workspaces) && d.workspaces.length) {
          try { curWs = JSON.parse(localStorage.getItem('auditpro_acc_workspaces_v1') ?? '[]'); }
          catch { throw Error('Không đọc được danh sách công ty trên máy. Dừng đồng bộ.'); }
          if (!Array.isArray(curWs) || [...curWs,...d.workspaces].some(w=>!validCloudWorkspace(w?.id)))
            throw Error('Danh sách công ty không hợp lệ. Dừng đồng bộ.');
        }
        let appliedCount = 0;
        let skippedOlder = 0;
        if (d.states && typeof d.states === 'object') {
          Object.keys(d.states).forEach((wsId) => {
            if(dedicated.has(wsId)||Object.hasOwn(deleted,wsId))return;
            const result=applyCloudLedger(wsId,d.states[wsId],d.stateUpdatedAt?.[wsId]||it.updated_at,forceOverwrite);
            skippedOlder+=result.skippedOlder;
            appliedCount+=result.applied;
          });
        }
        if (Array.isArray(d.workspaces) && d.workspaces.length) {
          const mergedMap = new Map();
          curWs.concat(d.workspaces).forEach((w) => { if (w && validCloudWorkspace(w.id)&&!Object.hasOwn(deleted,w.id)) mergedMap.set(w.id, w); });
          localStorage.setItem('auditpro_acc_workspaces_v1', JSON.stringify(Array.from(mergedMap.values())));
        }
        const curActive = localStorage.getItem('auditpro_acc_active_ws_v1');
        if (!curActive && validCloudWorkspace(d.activeWorkspaceId)&&!Object.hasOwn(deleted,d.activeWorkspaceId)) {
          const actId = (typeof d.activeWorkspaceId === 'string' && /^[a-zA-Z0-9_-]{1,48}$/.test(d.activeWorkspaceId)) ? d.activeWorkspaceId : 'default';
          localStorage.setItem('auditpro_acc_active_ws_v1', actId);
          window.AccountingPro?.loadState?.();
        }
        if (appliedCount > 0 && window.AccountingPro) {
          if (typeof window.AccountingPro.loadState === 'function') window.AccountingPro.loadState();
          if (typeof window.AccountingPro.render === 'function') window.AccountingPro.render();
        }
        return { applied: appliedCount, skippedOlder };
      }
      if (it.id === 'smart_scan_queue_v1' && it.data.queue !== undefined) {
        const incomingTs = String(it.data.queue?.updated_at || it.data.updated_at || it.updated_at || '');
        const localTs = String(localStorage.getItem('auditpro_smart_scan_updated_at') || '');
        if (!forceOverwrite && localTs && (!incomingTs || incomingTs < localTs)) {
          return { applied: 0, skippedOlder: 1 };
        }
        const curRaw = localStorage.getItem('auditpro_smart_scan_v1');
        let incomingObj = it.data.queue;
        if (typeof incomingObj === 'string') { try { incomingObj = JSON.parse(incomingObj); } catch (_) { incomingObj = null; } }
        const validQueue = obj => Array.isArray(obj?.records) &&
          obj.records.every(r=>r?.id) && new Set(obj.records.map(r=>String(r.id))).size===obj.records.length;
        if (!validQueue(incomingObj)) throw Error('Hàng đợi Smart Scan trên Cloud không hợp lệ hoặc trùng mã.');
        let localObj = null;
        if (curRaw!==null && !forceOverwrite) {
          try { localObj=JSON.parse(curRaw); }
          catch { throw Error('Không đọc được Smart Scan trên máy. Dừng đồng bộ.'); }
          if (!validQueue(localObj)) throw Error('Smart Scan trên máy không hợp lệ hoặc trùng mã. Dừng đồng bộ.');
        }
        let finalVal = '';
        if (incomingObj && Array.isArray(incomingObj.records) && localObj && Array.isArray(localObj.records)) {
          const mapById = new Map();
          localObj.records.forEach((r) => { if (r && r.id) mapById.set(r.id, r); });
          incomingObj.records.forEach((r) => {
            if (!r || !r.id) return;
            const prev = mapById.get(r.id);
            if(prev&&((prev.linkedVoucherId&&prev.linkedVoucherId!==r.linkedVoucherId)||
              (prev.profileId||'default')!==(r.profileId||'default')||
              (prev.linkedJournalId&&prev.linkedJournalId!==r.linkedJournalId)))throw Error('Xung đột liên kết Smart Scan. Giữ bản trên máy.');
            if(prev?.deletedAt && (r.linkedJournalId||r.linkedVoucherId||r.status==='posted') || r.deletedAt && (prev?.linkedJournalId||prev?.linkedVoucherId||prev?.status==='posted')) throw Error('Xung đột xóa và ghi sổ Smart Scan.');
            if (!prev || (r.deletedAt && !prev.deletedAt) || (!!r.deletedAt===!!prev.deletedAt && String(r.updatedAt || '') > String(prev.updatedAt || ''))) mapById.set(r.id, r);
          });
          finalVal = JSON.stringify(Object.assign({}, localObj, incomingObj, { records: Array.from(mapById.values()) }));
        } else {
          finalVal = typeof it.data.queue === 'string' ? it.data.queue : JSON.stringify(it.data.queue);
        }
        if (curRaw!==null && curRaw!==finalVal) {
          try { localStorage.setItem('auditpro_smart_scan_backup_prev',curRaw); }
          catch { throw Error('Không lưu được bản dự phòng Smart Scan. Giữ nguyên dữ liệu trên máy.'); }
        }
        localStorage.setItem('auditpro_smart_scan_v1', finalVal);
        if (incomingTs) localStorage.setItem('auditpro_smart_scan_updated_at', incomingTs);
        if (window.__reloadSmartScan) window.__reloadSmartScan();
        return { applied: 1, skippedOlder: 0 };
      }
      return { applied: 0, skippedOlder: 0 };
    }

    async function clearLocalDataForAccountSwitch() {
      if(cloudRunning)throw Error('Đang đồng bộ. Chờ hoàn tất trước khi đổi tài khoản.');
      if(APP.db&&!APP.memMode){
        await new Promise((resolve,reject)=>{
          const tx=APP.db.transaction(ALL_AUDITPRO_STORES,'readwrite');
          tx.oncomplete=()=>resolve();
          tx.onabort=()=>reject(tx.error||Error('Không dọn được dữ liệu. Dừng đổi tài khoản.'));
          try{for(const store of ALL_AUDITPRO_STORES)tx.objectStore(store).clear();}
          catch(e){tx.abort();reject(e);}
        });
      }
      ALL_AUDITPRO_STORES.forEach((s) => { APP[s] = []; });
      try {
        const toRemove = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (!k) continue;
          if (
            k === 'auditpro_accounting_v1' ||
            k === 'auditpro_acc_workspaces_v1' ||
            k === 'auditpro_acc_ws_tombstones_v1' ||
            k === 'auditpro_acc_active_ws_v1' ||
            k.startsWith('auditpro_accounting_v1_ws_') ||
            k === 'auditpro_smart_scan_v1' ||
            k.startsWith('auditpro_accounting_auto_backups_v1') ||
            k.startsWith('auditpro_acc_r2_lastkey_ws_') ||
            k === 'auditpro_cloud_tombstones_v1' ||
            k === 'auditpro_cloud_base_ts_v1' ||
            k === 'auditpro_cloud_base_hashes_v1' ||
            k === 'auditpro_cloud_conflicts_v1' ||
            k === 'auditpro_ai_pool' ||
            k === 'auditpro_ai_keys' ||
            k.startsWith('auditpro_ai_consent_') ||
            k.includes('_pre_restore_backup') ||
            k.includes('_corrupt_') ||
            k === 'auditpro_r2_files_v1' ||
            k === 'auditpro_auto_backups_v1' ||
            k === 'auditpro_last_backup_v1' ||
            k.startsWith('auditpro_smart_scan')
          ) {
            toRemove.push(k);
          }
        }
        toRemove.forEach((k) => localStorage.removeItem(k));
        localStorage.setItem('auditpro_skip_sample_seed_v1', '1');
        // Xóa API key AI cục bộ bên trong prefs để tài khoản mới không dùng sót key tài khoản cũ
        if (APP && APP.prefs) {
          APP.prefs.apiKey = '';
          APP.prefs.geminiKey = '';
          APP.prefs.groqKey = '';
          APP.prefs.kiloKey = '';
          APP.prefs.openrouterKey = '';
          if (typeof savePrefsLocal === 'function') savePrefsLocal();
        }
        // Xóa blob ảnh Smart Scan trong IndexedDB
        if (typeof indexedDB !== 'undefined' && indexedDB.deleteDatabase) {
          await new Promise((resolve,reject)=>{
            const request=indexedDB.deleteDatabase('auditpro_smart_scan_blobs_v1');
            request.onsuccess=()=>resolve();
            request.onerror=()=>reject(request.error);
            request.onblocked=()=>reject(Error('Đóng các tab còn mở Smart Scan rồi thử lại.'));
          });
        }
      } catch (e) { throw Error('Chưa tách được dữ liệu tài khoản trước. '+e.message); }
      try {
        window.SmartScanAccounting?.resetAccountView?.();
        const cfg = getCloudSyncConfig();
        cfg.lastPullAt = '';
        cfg.lastSyncAt = '';
        persistCloudSyncConfig(cfg);
      } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-cloud-cloud-sync]', e && e.message ? e.message : e); }
      if (window.AccountingPro) {
        try {
          if (typeof window.AccountingPro.loadState === 'function') window.AccountingPro.loadState();
          if (typeof window.AccountingPro.render === 'function') window.AccountingPro.render();
        } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-cloud-cloud-sync]', e && e.message ? e.message : e); }
      }
      if (typeof renderAll === 'function') {
        try { renderAll(); } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-cloud-cloud-sync]', e && e.message ? e.message : e); }
      }
    }

    const LS_CLOUD_TOMBSTONES = 'auditpro_cloud_tombstones_v1';
    const LS_CLOUD_BASE_TS = 'auditpro_cloud_base_ts_v1';

    function cloudMap(key) {
      const raw=localStorage.getItem(key);
      if(raw===null)return {};
      try {
        const obj=JSON.parse(raw);
        if(!obj||Array.isArray(obj)||typeof obj!=='object')throw Error();
        for(const [k,v] of Object.entries(obj)){
          if(key===LS_CLOUD_TOMBSTONES){
            if(!v?.store||!v.id||k!==v.store+':'+v.id||!Number.isFinite(Date.parse(v.updated_at)))throw Error();
          }else if(typeof v!=='string'||!v)throw Error();
        }
        return obj;
      }catch{throw Error('Dữ liệu theo dõi đồng bộ bị hỏng ('+key+'). Giữ nguyên dữ liệu và đối chiếu bản sao.');}
    }
    function getCloudTombstones(){return cloudMap(LS_CLOUD_TOMBSTONES);}
    function saveCloudTombstones(map){localStorage.setItem(LS_CLOUD_TOMBSTONES,JSON.stringify(map));}
    function recordCloudTombstone(store,id){
      if(!id||!store)throw Error('Thiếu mã bản ghi cần xóa.');
      const map=getCloudTombstones(),key=store+':'+id,old=map[key];
      const ts=new Date(Math.max(Date.now(),old?Date.parse(old.updated_at)+1:0)).toISOString();
      map[key]={store,id:String(id),updated_at:ts};
      saveCloudTombstones(map);
      return ()=>{
        const latest=getCloudTombstones();
        if(latest[key]?.updated_at!==ts)return;
        if(old)latest[key]=old;else delete latest[key];
        saveCloudTombstones(latest);
      };
    }
    function getCloudBaseTsMap(){return cloudMap(LS_CLOUD_BASE_TS);}
    function saveCloudBaseTsMap(map){localStorage.setItem(LS_CLOUD_BASE_TS,JSON.stringify(map));}

    function guardCloudOwner(){
      const owner=()=>{const u=typeof getCloudSession==='function'?getCloudSession()?.user:null;return JSON.stringify([u?.id,u?.username,getCloudSyncConfig()?.url,getCloudSyncConfig()?.token]);};
      const start=owner();
      return ()=>{if(owner()!==start)throw Error('Tài khoản đã đổi. Dừng đồng bộ.');};
    }
        const cloudRecordHash = (str) => {
          let h = 2166136261;
          for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
          return (h >>> 0).toString(16) + '_' + str.length;
        };
    let cloudRunning=false;
    async function exclusiveCloud(task){
      const busy=()=>({ok:false,error:'Đang đồng bộ, hãy chờ hoàn tất.'});
      if(cloudRunning)return busy();
      cloudRunning=true;
      try{
        if(globalThis.navigator?.locks?.request)
          return await navigator.locks.request('auditpro-cloud-sync',{ifAvailable:true},lock=>lock?task():busy());
        return await task();
      }finally{cloudRunning=false;}
    }
    function cloudSyncPush(fullPush){return exclusiveCloud(()=>pushCloudChanges(fullPush));}
    async function cloudSyncPull(forceFull, opts){return exclusiveCloud(()=>pullCloudChanges(forceFull,opts));}

    function cloudBatches(items){
      const enc=new TextEncoder(),batches=[];
      let bytes=12,batch=[];
      for(const it of items){
        const size=enc.encode(JSON.stringify(it)).length+1;
        if(size>1950000)throw Error('Bản ghi '+it.id+' vượt ngưỡng an toàn D1. Chưa gửi dữ liệu. Hãy sao lưu trước khi xử lý.');
        if(batch.length&&(batch.length>=Math.min(35,CLOUD_SYNC_BATCH_SIZE)||bytes+size>4800000||it.id==='accounting_state_v1')){
          batches.push(batch);batch=[];bytes=12;
        }
        batch.push(it);bytes+=size;
      }
      if(batch.length)batches.push(batch);
      return batches;
    }
    const cloudHashKey='auditpro_cloud_base_hashes_v1';
    function appRecordHash(it){
      const data=it.data;
      if(it.id==='accounting_state_v1')return cloudRecordHash(JSON.stringify({activeWorkspaceId:data.activeWorkspaceId,workspaces:data.workspaces}));
      return cloudRecordHash(JSON.stringify(data.state??data.queue??{...data,updated_at:undefined,stateUpdatedAt:undefined,states:undefined}));
    }
    const journalStorageKey=ws=>ws==='default'?'auditpro_accounting_v1':'auditpro_accounting_v1_ws_'+ws;
    function journalLocalHash(raw){
      const value=JSON.parse(raw);
      if(!value.bookV2)return cloudRecordHash(raw);
      delete value.bookV2.meta.updatedAt;
      return 'book:'+cloudRecordHash(JSON.stringify(value.bookV2));
    }
    async function journalSha(text){
      const digest=await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
      return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
    }
    async function stageJournal(ws,raw,guard){
      const data=await AccountingPro.storedBook(raw,ws);
      const valid=AccountingPro.importJsonBackup({data},{validateOnly:true,allowMissingChecksum:true,cloudWorkspace:ws,localBook:data});
      if(!valid.ok)throw Error(valid.error);
      const {journalEntries,...meta}=data;
      const parts=[],blocks=new Map(),enc=new TextEncoder();
      if(!journalEntries.length||enc.encode(JSON.stringify(meta)).length>1850000)
        throw Error('Phần dữ liệu ngoài nhật ký quá lớn. Hãy xuất JSON hoặc sao lưu R2.');
      async function partition(rows){
        const text=JSON.stringify(rows);
        if(enc.encode(text).length>4000000){
          if(rows.length===1)throw Error('Một bút toán vượt 4 MB.');
          const mid=rows.length>>1;
          await partition(rows.slice(0,mid));await partition(rows.slice(mid));return;
        }
        if(parts.length>=42)throw Error('Vượt 42 phần nhật ký. Hãy sao lưu R2.');
        const hash=await journalSha(text);
        blocks.set(hash,rows);
        parts.push(hash);
      }
      // Chunk from the oldest end so prepending a new entry only changes the newest block.
      for(let end=journalEntries.length;end>0;end-=7000){
        const offset=parts.length;
        await partition(journalEntries.slice(Math.max(0,end-7000),end));
        parts.unshift(...parts.splice(offset));
      }
      guard();
      const known=await cloudApiFetch('/api/journal-presence/'+ws,{method:'POST',body:JSON.stringify({parts}),timeoutMs:60000});
      guard();
      if(!Array.isArray(known?.missing))throw Error('Máy chủ chưa hỗ trợ đồng bộ nhật ký.');
      for(const hash of known.missing){
        const rows=blocks.get(hash);
        if(!rows)throw Error('Danh mục Cloud không khớp.');
        guard();
        const res=await cloudApiFetch('/api/journal/'+ws+'/'+hash,{method:'POST',body:JSON.stringify({rows}),timeoutMs:60000});
        guard();
        if(!res?.ok||res.hash!==hash)throw Error('Thiếu xác nhận SHA-256.');
      }
      return {...meta,journalPack:{version:1,ws,parts,count:journalEntries.length}};
    }
    async function receiveJournal(it,base,guard){
      const {journalPack:pack,...meta}=it.data.state,ws=it.data.workspaceId;
      if(!validCloudWorkspace(ws)||it.id!=='accounting_state_ws_'+ws||ws!==pack.ws||pack.version!==1||
        !Array.isArray(pack.parts)||!pack.parts.length||pack.parts.length>42||new Set(pack.parts).size!==pack.parts.length||
        !Number.isSafeInteger(pack.count)||pack.count>150000||pack.count<1||'journalEntries' in meta)
        throw Error('Danh mục nhật ký Cloud không hợp lệ.');
      if(Object.hasOwn(JSON.parse(localStorage.getItem('auditpro_acc_ws_tombstones_v1')||'{}'),ws))return null;
      await AccountingPro.whenBookReady();
      const key=journalStorageKey(ws),raw=localStorage.getItem(key);
      const local=raw===null?null:await AccountingPro.storedBook(raw,ws);
      const dirty=raw!==null&&journalLocalHash(raw)!==base;
      const rows=[];
      for(const hash of pack.parts){
        if(!/^[a-f0-9]{64}$/.test(hash))throw Error('Sai mã phần nhật ký.');
        guard();
        const part=await cloudApiFetch('/api/journal/'+ws+'/'+hash,{timeoutMs:60000});
        if(!Array.isArray(part?.rows)||!part.rows.length||await journalSha(JSON.stringify(part.rows))!==hash)
          throw Error('Phần nhật ký bị hỏng. Giữ nguyên sổ trên máy.');
        for(const row of part.rows)rows.push(row);
        if(rows.length>pack.count)throw Error('Thừa bút toán.');
      }
      guard();
      if(rows.length!==pack.count)throw Error('Thiếu bút toán.');
      if(localStorage.getItem(key)!==raw)return null;
      if(dirty){
        const {journalEntries,...old}=local;
        if(JSON.stringify(old)!==JSON.stringify(meta)||JSON.stringify(journalEntries)!==JSON.stringify(rows))return null;
        return journalLocalHash(raw);
      }
      const r=await AccountingPro.applyJournalPack(ws,raw,local,{...meta,journalEntries:rows},guard);
      if(!r.ok)throw Error(r.error);
      return journalLocalHash(r.head);
    }
    let journalTimer,journalBusy=false;
    function journalAutoKey(){
      const id=getCloudSession()?.user?.id,cfg=getCloudSyncConfig();
      return id&&cfg?.token&&cfg.url?'auditpro_auto_journal:'+cfg.url+':'+id:null;
    }
    function journalAutoEnabled(){
      try{const key=journalAutoKey();return !!key&&localStorage.getItem(key)==='1';}catch{return false;}
    }
    function journalStatus(){
      try{
        if(globalThis.navigator?.onLine===false)return 'Ngoại tuyến · Kiểm tra lại khi có mạng';
        const ws=AccountingPro.getActiveWorkspaceId(),key='app_state:accounting_state_ws_'+ws;
        const raw=localStorage.getItem(journalStorageKey(ws)),stamp=getCloudBaseTsMap()[key];
        if(cloudMap('auditpro_cloud_conflicts_v1')[key])return 'Xung đột · Đã giữ bản trên máy';
        if(!raw||!stamp)return 'Chưa xác nhận đồng bộ sổ';
        return (journalLocalHash(raw)===cloudMap(cloudHashKey)[key]?'Đã đồng bộ':'Có thay đổi trên máy')+' · '+new Date(stamp).toLocaleString('vi-VN');
      }catch{return 'Chưa xác minh sổ Cloud';}
    }
    function showJournalStatus(text){
      const el=globalThis.document?.querySelector?.('[data-journal-status]');
      if(el)el.textContent=text;
    }
    async function runJournalSync(){
      if(journalBusy)return;
      journalBusy=true;
      try{
        const guard=guardCloudOwner();
        if(!getCloudSyncConfig()?.token)throw Error('Đăng nhập Cloud trước khi đồng bộ.');
        showJournalStatus('Đang đối chiếu phiên bản Cloud…');
        const pull=await cloudSyncPull(true);
        guard();
        if(!pull.ok||pull.skippedOlder)throw Error(pull.error||'Có xung đột. Giữ nguyên bản trên máy.');
        const push=await cloudSyncPush();
        guard();
        if(!push.ok||push.conflicts?.length)throw Error(push.error||'Có xung đột. Giữ nguyên bản trên máy.');
        showJournalStatus(journalStatus());
      }catch(e){showJournalStatus(e.message);}
      finally{journalBusy=false;}
    }
    function scheduleJournalSync(){
      if(!journalAutoEnabled())return;
      const owner=journalAutoKey();
      clearTimeout(journalTimer);
      journalTimer=setTimeout(()=>{
        if(!journalAutoEnabled()||journalAutoKey()!==owner||navigator.onLine===false)return;
        if(journalBusy||cloudRunning)scheduleJournalSync();else runJournalSync();
      },3500);
    }
    function toggleJournalAuto(){
      const key=journalAutoKey();
      if(!key)return toast('Đăng nhập Cloud trước khi bật tự đồng bộ.','warn');
      if(journalAutoEnabled())localStorage.removeItem(key);
      else{localStorage.setItem(key,'1');scheduleJournalSync();}
    }
    globalThis.addEventListener?.('online',scheduleJournalSync);
    globalThis.addEventListener?.('offline',()=>showJournalStatus('Ngoại tuyến · Dữ liệu mới chỉ có trên máy'));
    globalThis.addEventListener?.('load',scheduleJournalSync);

    async function pushCloudChanges(fullPush) {
      const guard=guardCloudOwner();
      setCloudSyncStatus('Đang chuẩn bị dữ liệu đẩy lên D1...', 'info');
      try {
        const items = [];
        const fallbackTs = new Date().toISOString();
        const baseTsMap = getCloudBaseTsMap();
        const hashKeyLS = 'auditpro_cloud_base_hashes_v1';
        let baseHashMap = {};
        baseHashMap=cloudMap(hashKeyLS);
        const pendingHashes = {};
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
            // AP-10: So sánh hash nội dung thay vì chỉ dựa đồng hồ thiết bị (tránh sót sửa khi đồng hồ iPhone chạy chậm)
            const curHash = cloudRecordHash(JSON.stringify(rec));
            const prevHash = baseHashMap[k] ? String(baseHashMap[k]) : '';
            if (!fullPush && baseTs && lastSyncAt && !rec._deleted && !tombstones[k]) {
              if (prevHash && curHash === prevHash) continue;

            }
            pendingHashes[k] = curHash;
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

        });
        const excluded=[];
        const appStateItems = collectAppStateItemsForCloud(fallbackTs,excluded);
        const pendingBooks=new Map();
        for(const ws of excluded){
          const id='accounting_state_ws_'+ws,k='app_state:'+id,key=journalStorageKey(ws);
          const raw=localStorage.getItem(key),hash=journalLocalHash(raw);
          if(!fullPush&&baseTsMap[k]&&baseHashMap[k]===hash)continue;
          const state=await stageJournal(ws,raw,guard);
          pendingBooks.set(key,raw);
          pendingHashes[k]=hash;
          items.push({store:'app_state',id,base_updated_at:baseTsMap[k]||'',data:{id,workspaceId:ws,state}});
        }
        appStateItems.forEach((x) => {
          const k = 'app_state:' + String(x.id);
          const baseTs = baseTsMap[k] ? String(baseTsMap[k]) : '';
          // Only the sync payload is compact. Full backups still contain the books.
          if(x.id==='accounting_state_v1')x.data={...x.data,states:{},dedicated:true};
          pendingHashes[k]=appRecordHash(x);
          if(!fullPush&&baseTs&&baseHashMap[k]===pendingHashes[k])return;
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
        for(const batch of cloudBatches(items)){
          guard();
          if(batch.some(it=>it.id==='accounting_state_v1')&&allConflicts.some(c=>c.store==='app_state'&&String(c.id).startsWith('accounting_state_ws_'))){
            throw Error('Có xung đột sổ công ty. Giữ nguyên danh sách công ty trên Cloud để đối chiếu.');
          }
          for(const [key,raw] of pendingBooks)if(localStorage.getItem(key)!==raw)throw Error('Sổ đã đổi khi tải lên. Hãy đồng bộ lại.');
          const res = await cloudApiFetch('/api/sync/push', {
            method: 'POST',
            body: JSON.stringify({ items: batch })
          });
          guard();
          const keys=new Set(batch.map(x=>x.store+':'+x.id));
          if(Array.isArray(res?.conflicts)&&res.conflicts.some(c=>!keys.delete(c?.store+':'+c?.id)))throw Error('Danh sách xung đột Cloud không khớp gói gửi.');
          if(!res?.ok||!Array.isArray(res.conflicts)||!res.server_time||!Number.isInteger(res.upserted)||res.upserted+res.conflicts.length!==batch.length)
            throw Error('Cloud chưa xác nhận đủ bản ghi.');
          const batchConflicts=res.conflicts;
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
            if (pendingHashes[k]) baseHashMap[k] = pendingHashes[k];
          });
          total+=res.upserted;
          const latest=getCloudTombstones();
          for(const it of batch){
            const k=it.store+':'+it.id;
            if(!conflictKeySet.has(k)&&latest[k]&&latest[k].updated_at===tombstones[k]?.updated_at){
              delete latest[k];if(it.deleted)delete baseHashMap[k];
            }
          }
          localStorage.setItem(hashKeyLS,JSON.stringify(baseHashMap));
          saveCloudBaseTsMap(baseTsMap);
          saveCloudTombstones(latest);
          const conflictKey='auditpro_cloud_conflicts_v1';
          const saved=JSON.parse(localStorage.getItem(conflictKey)||'{}');
          for(const it of batch){
            const key=it.store+':'+it.id;
            if(!conflictKeySet.has(key))delete saved[key];
            else{
              const conflict=batchConflicts.find(c=>c.store===it.store&&String(c.id)===String(it.id));
              saved[key]={store:it.store,id:it.id,reason:'remote_edit',remoteTs:conflict.server_updated_at,localTs:it.updated_at,detectedAt:new Date().toISOString()};
            }
          }
          localStorage.setItem(conflictKey,JSON.stringify(saved));
        }
        const cfg = getCloudSyncConfig();
        cfg.lastSyncAt = lastServerTime;
        persistCloudSyncConfig(cfg);

        const cMsg = allConflicts.length ? ` • ⚠️ ${allConflicts.length} bản ghi xung đột (giữ bản trên máy — hãy tải Cloud kiểm tra)` : '';
        setCloudSyncStatus(`Đã lưu trên Cloud: ${total} bản ghi (Cloudflare D1)${cMsg}.`, allConflicts.length ? 'err' : 'ok');
        if (typeof toast === 'function') toast(allConflicts.length ? `Đã đẩy ${total} bản ghi, có ${allConflicts.length} xung đột!` : `Đã đẩy ${total} bản ghi lên Cloud`, allConflicts.length ? 'warn' : 'success');
        return { ok: true, upserted: total, conflicts: allConflicts, server_time: lastServerTime };
      } catch (err) {
        setCloudSyncStatus('Đẩy dữ liệu thất bại: ' + (err && err.message ? err.message : String(err)), 'err');
        if (typeof toast === 'function') toast('Lưu trên Cloud thất bại', 'error');
        return { ok: false, error: err && err.message ? err.message : String(err) };
      }
    }

    // Compare and write in one IndexedDB transaction. A concurrent edit must win.
    async function applyCloudRecord(store,id,expected,next){
      const key=String(id);
      if(typeof APP==='undefined'||!APP.db||APP.memMode){
        if(next)await dbPut(store,next,true);else await dbDelete(store,key,true);
        return true;
      }
      return new Promise((resolve,reject)=>{
        const tx=APP.db.transaction(store,'readwrite'),table=tx.objectStore(store);
        const read=table.get(key);
        let changed=false;
        read.onsuccess=()=>{
          if(JSON.stringify(read.result)!==JSON.stringify(expected)||getCloudTombstones()[store+':'+key])return;
          if(next)table.put(next);else table.delete(key);
          changed=true;
        };
        tx.oncomplete=()=>resolve(changed);
        tx.onabort=()=>reject(tx.error||Error('Không thể lưu Cloud vào máy.'));
      });
    }
    async function pullCloudChanges(forceFull, opts) {
      const guard=guardCloudOwner();
      const forceOverwrite = Boolean(opts && opts.forceOverwrite);
      setCloudSyncStatus('Đang kéo thay đổi mới từ Cloud...', 'info');
      try {
        const cfg = getCloudSyncConfig();
        let since = (!forceFull && cfg.lastPullAt) ? cfg.lastPullAt : '1970-01-01T00:00:00.000Z';
        // Replay the tail once per pull to cover writes from older Workers.
        if(!forceFull&&cfg.lastPullAt){
          const t=Date.parse(since.split('|')[0]);
          if(Number.isFinite(t))since=new Date(Math.max(0,t-60000)).toISOString();
        }
        const items = [];
        let res = null;
        for (let page = 0; page < 200; page++) {
          guard();
          res = await cloudApiFetch('/api/sync/pull?since=' + encodeURIComponent(since) + '&limit=500', { method: 'GET' });
          guard();
          if(!Array.isArray(res?.items))throw Error('Phản hồi Cloud không hợp lệ.');
          const batch=res.items;
          items.push(...batch);
          if (!res.has_more || !res.next_since || res.next_since === since || !batch.length || page===199) {
            if(res.has_more)throw Error('Chưa tải đủ các trang Cloud. Giữ mốc đồng bộ cũ.');
            break;
          }
          since = String(res.next_since);
        }
        let applied = 0;
        let deletedApplied = 0;
        let skippedOlder = 0;
        const localCache = {};
        const baseTsMap = getCloudBaseTsMap();
        const baseHashes=cloudMap(cloudHashKey);
        getCloudTombstones();
        const conflicts=JSON.parse(localStorage.getItem('auditpro_cloud_conflicts_v1')||'{}');
        if(!conflicts||typeof conflicts!=='object'||Array.isArray(conflicts))throw Error('Danh sách xung đột bị lỗi.');
        const saveConflict=(key,it,reason,local,remote,count=true)=>{
          const fields=Object.keys({...local,...remote}).filter(k=>JSON.stringify(local?.[k])!==JSON.stringify(remote?.[k])).slice(0,12);

          if(count)skippedOlder++;
          conflicts[key]={store:it.store,id:it.id,remoteTs:it.updated_at,deleted:!!it.deleted,reason,fields,localTs:local?.updated_at,detectedAt:new Date().toISOString()};
          localStorage.setItem('auditpro_cloud_conflicts_v1',JSON.stringify(conflicts));
        };
        const dedicated=new Set(items.filter(x=>x?.store==='app_state'&&!x.deleted&&String(x.id).startsWith('accounting_state_ws_')).map(x=>x.id.slice('accounting_state_ws_'.length)));
        const prefix='app_state:accounting_state_ws_';
        for(const k of Object.keys(baseTsMap))if(k.startsWith(prefix))dedicated.add(k.slice(prefix.length));
        let appStateApplied = 0;
        for (const it of items) {
          guard();
          if (it && it.store === 'app_state' && !it.deleted) {
            const kApp = 'app_state:' + String(it.id);
            if(!forceOverwrite&&baseTsMap[kApp]&&it.updated_at<=baseTsMap[kApp]){
              const ws=it.data?.workspaceId;
              if(!it.data?.state?.journalPack||!validCloudWorkspace(ws)||localStorage.getItem(journalStorageKey(ws))!==null)continue;
            }
            if(it.data?.state?.journalPack){
              const hash=await receiveJournal(it,baseHashes[kApp],guard);
              guard();
              if(!hash){saveConflict(kApp,it,'local_edit',{},{});continue;}
              baseHashes[kApp]=hash;baseTsMap[kApp]=it.updated_at;
              delete conflicts[kApp];appStateApplied++;continue;
            }
            const current=collectAppStateItemsForCloud(it.updated_at,[]).find(x=>x.id===it.id);
            if(!forceOverwrite&&current&&baseHashes[kApp]&&appRecordHash(current)!==baseHashes[kApp]&&appRecordHash(current)!==appRecordHash(it)){
              saveConflict(kApp,it,'local_edit',current.data.state||current.data,it.data?.state||it.data);continue;
            }
            const resState = applyAppStateItemFromCloud(it, forceOverwrite,dedicated);
            if (resState.skippedOlder > 0) skippedOlder += resState.skippedOlder;
            if(resState.skippedOlder)saveConflict(kApp,it,'local_edit',current?.data?.state||current?.data,it.data?.state||it.data,false);
            if(!resState.skippedOlder){baseHashes[kApp]=appRecordHash(it);delete conflicts[kApp];}
            if (it.updated_at&&!resState.skippedOlder) baseTsMap[kApp] = String(it.updated_at);
            if (resState && typeof resState === 'object') {
              if (resState.applied > 0) appStateApplied += resState.applied;

            } else if (resState) {
              appStateApplied++;
            }
            continue;
          }
          if (!it || !ALL_AUDITPRO_STORES.includes(it.store) || !it.id) continue;
          const kRec = it.store + ':' + String(it.id);
          if (!localCache[it.store]) {
            const arr = await dbGetAll(it.store);
          guard();
            localCache[it.store] = new Map(arr.map((r) => [String(r.id), r]));
          }
          const existing = localCache[it.store].get(String(it.id));
          const remoteTs = String(it.updated_at || '');
  
          const rec=it.data&&typeof it.data==='object'?{...it.data,id:String(it.id)}:null;
          if(!it.deleted&&!rec)throw Error('Cloud thiếu nội dung bản ghi '+it.id);
          const localHash=existing?cloudRecordHash(JSON.stringify(existing)):'';
          const remoteHash=it.deleted?'':cloudRecordHash(JSON.stringify(rec));
          const tomb=getCloudTombstones()[kRec];
          if(!forceOverwrite&&baseTsMap[kRec]&&remoteTs<=baseTsMap[kRec])continue;
          if(tomb&&(!it.deleted||existing)){saveConflict(kRec,it,'pending_delete');continue;}
          // Separate device write times need not conflict. Never discard a business
          // field or change the stored local timestamp to acknowledge an identical row.
          if(existing&&rec&&!tomb&&it.store!=='logs'&&localHash!==remoteHash){
            const keys=new Set([...Object.keys(existing),...Object.keys(rec)]);
            keys.delete('updated_at');
            if([...keys].every(k=>Object.hasOwn(existing,k)&&Object.hasOwn(rec,k)&&JSON.stringify(existing[k])===JSON.stringify(rec[k]))){
              if(remoteTs)baseTsMap[kRec]=remoteTs;
              baseHashes[kRec]=localHash;
              delete conflicts[kRec];
              continue;
            }
          }
          if(!forceOverwrite&&existing&&localHash!==remoteHash&&(!baseHashes[kRec]||baseHashes[kRec]!==localHash)){
            saveConflict(kRec,it,'local_edit',existing,rec);continue;
          }
          if(it.deleted&&existing){
            if(!await applyCloudRecord(it.store,it.id,existing,null)){saveConflict(kRec,it,'changed_during_pull');continue;}
            localCache[it.store].delete(String(it.id));deletedApplied++;
          }else if(!it.deleted&&localHash!==remoteHash){
            if(!await applyCloudRecord(it.store,it.id,existing,rec)){saveConflict(kRec,it,'changed_during_pull');continue;}
            localCache[it.store].set(String(it.id),rec);applied++;
          }
          guard();
          if(remoteTs)baseTsMap[kRec]=remoteTs;
          if(it.deleted)delete baseHashes[kRec];else baseHashes[kRec]=remoteHash;
          delete conflicts[kRec];
        }
        guard();
        localStorage.setItem(cloudHashKey,JSON.stringify(baseHashes));
        localStorage.setItem('auditpro_cloud_conflicts_v1',JSON.stringify(conflicts));
        saveCloudBaseTsMap(baseTsMap);
        if (applied > 0 || deletedApplied > 0) await refreshAppFromIndexedDB();
        applied += appStateApplied;
        if(appStateApplied&&window.AccountingPro?.whenBookReady){
          await AccountingPro.whenBookReady();guard();
          if(AccountingPro.getState()?.recoveryNotice)throw Error("Chưa mở được sổ sau khi kéo Cloud.");
        }
        const newCfg = getCloudSyncConfig();
        if (skippedOlder === 0) {
          newCfg.lastPullAt = (res && (res.next_since || res.server_time)) ? (res.next_since || res.server_time) : new Date().toISOString();
          newCfg.lastSyncAt = res?.server_time||newCfg.lastPullAt.split('|')[0];
        }
        persistCloudSyncConfig(newCfg);
        setCloudSyncStatus(`Đã tải trên Cloud: áp dụng ${applied} bản ghi mới${skippedOlder ? `, giữ ${skippedOlder} bản trên máy do xung đột` : ''}.`, skippedOlder?'err':'ok');
        if (typeof toast === 'function') toast(skippedOlder?`Giữ ${skippedOlder} bản xung đột trên máy.`:`Đã kéo ${applied} bản ghi từ Cloud`,skippedOlder?'warn':'success');
        return { ok: true, applied, skippedOlder, count: items.length };
      } catch (err) {
        setCloudSyncStatus('Kéo dữ liệu thất bại: ' + (err && err.message ? err.message : String(err)), 'err');
        if (typeof toast === 'function') toast('Tải trên Cloud thất bại', 'error');
        return { ok: false, error: err && err.message ? err.message : String(err) };
      }
    }
