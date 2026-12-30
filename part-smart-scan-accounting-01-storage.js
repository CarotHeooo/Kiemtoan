  // ==================== STORAGE & AUDIT TRAIL ====================
  function defaultStore() {
    return {
      schemaVersion: SCHEMA_VERSION,
      settings: {
        allowExternalAI: false, companyMst: '', mstByProfile: {}, // MST doanh nghiep de phan biet hoa don mua/ban
        preferLocalOcr: true,
        autoEdgeDetect: true,
        defaultFilter: 'document',
        keepTempDays: 7
      },
      records: [],
      auditLog: []
    };
  }

  let scanSnapshot;
  function scanIsCurrent(){
    try{return scanSnapshot===(global.localStorage.getItem(STORAGE_KEY)??null);}
    catch(_){return false;}
  }
  function loadStore() {
    archiveMessage='';scanSnapshot=undefined;
    let raw = null;
    try { raw = global.localStorage.getItem(STORAGE_KEY); scanSnapshot=raw??null; } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:part-smart-scan-accounting-01-storage]', e && e.message ? e.message : e); }
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (!parsed || !Array.isArray(parsed.records)) throw new Error('bad-shape');
        store = Object.assign(defaultStore(), parsed);
        store.settings = Object.assign(defaultStore().settings, parsed.settings || {});
        if (!Array.isArray(store.auditLog)) store.auditLog = [];
        for(const r of store.records)if(r?.compactScan===1){
          for(const [key,f] of Object.entries(r.fields||{}))r.fields[key]={...makeField('',0),...f};
          if(r.sameOcrText)r.ocrText=r.rawText;
          if(r.quality?.recheck)r.quality=validateOcrQuality(r);
          delete r.sameOcrText;
          delete r.compactScan;
        }
        return store;
      } catch (e) {
        let key = '';
        try {
          key = STORAGE_KEY + '_corrupt_' + new Date().toISOString().replace(/[:.]/g, '-');
          global.localStorage.setItem(key, raw);
        } catch (e2) { key = ''; }
        store = defaultStore();
        store.recoveryNotice = 'Dữ liệu Smart Scan lưu trữ bị hỏng. Bản gốc đã cách ly tại khóa ' + (key || '(không ghi được)') + ' — không bị xóa.';
        statusMessage = store.recoveryNotice;
        return store;
      }
    }
    store = defaultStore();
    return store;
  }



  function currentProfileId() {
    try { if (global.AccountingPro && global.AccountingPro.getActiveWorkspaceId) return String(global.AccountingPro.getActiveWorkspaceId() || 'default'); } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:part-smart-scan-accounting-01-storage]', e && e.message ? e.message : e); }
    return 'default';
  }
  function scanProfileMst() {
    if (!store) loadStore();
    const by = (store.settings && store.settings.mstByProfile) || {};
    return String(by[currentProfileId()] || (currentProfileId()==='default' && !Object.keys(by).length && store.settings && store.settings.companyMst) || '');
  }
  function companyIdentity(includeJournal=false) {
    const account=global.AccountingPro?.getState?.();
    const ids=new Set([scanProfileMst(),account?.taxCode,account?.companyTaxCode].map(taxKey).filter(Boolean));
    if(includeJournal) for(const j of account?.journalEntries||[]) {
      if(!j.voided && j.glInfo?.ownerTax) ids.add(taxKey(j.glInfo.ownerTax));
    }
    const mst=ids.values().next().value||'';
    const conflict=ids.size>1 || (!!mst&&!/^\d{10}(?:\d{3})?$/.test(mst));
    return {mst:conflict?'':mst,conflict};
  }
  function currentCompanyMst() { return companyIdentity().mst; }
  function saveCompanyMst(v) {
    if (!store) loadStore();
    const mst = String(v || '').replace(/[^0-9-]/g, '');
    if (!store.settings.mstByProfile) store.settings.mstByProfile = {};
    const by=store.settings.mstByProfile;
    if(!Object.keys(by).length && store.settings.companyMst) by.default=store.settings.companyMst;
    by[currentProfileId()] = mst;
    store.settings.companyMst = mst;
    saveStore();
    return mst;
  }
  // Keep original bytes separate from OCR previews. Bind each request to the signed-in account.
  let archiveJob=null,archiveMessage='',archiveTimer,archiveAttempts=0;
  const archiveSession=()=>{
    const s=global.getCloudSession?.(),c=global.getCloudSyncConfig?.();
    if(!s?.user?.id||!s.token||!c?.url||c.token!==s.token||!/^https:\/\//i.test(c.url)||
       global.localStorage.getItem('auditpro_active_cloud_user_v1')!==String(s.user.id))return null;
    return {id:String(s.user.id),url:c.url,token:s.token,queue:store};
  };
  function sameArchive(session){
    const now=archiveSession();
    return !!now&&!!session&&now.queue===session.queue&&now.id===session.id&&now.url===session.url&&now.token===session.token&&scanIsCurrent();
  }
  function receipt(r,session){
    const a=r.originalR2;
    return a&&session&&a.owner===session.id&&a.url===session.url&&a.sha===r.fileHash&&
      typeof a.key==='string'&&a.key.startsWith('evidence/'+session.id+'/')?a:null;
  }
  async function fetchOriginal(session,key,sha){
    if(!sameArchive(session)||!key.startsWith('evidence/'+session.id+'/'))throw Error('Sai phiên Cloud.');
    const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),30000);
    try{
      const res=await global.fetch(session.url+'/api/files/'+encodeURIComponent(key),{
        headers:{Authorization:'Bearer '+session.token},cache:'no-store',redirect:'error',signal:ctrl.signal});
      if(!res.ok)throw Error('R2 HTTP '+res.status);
      const blob=await res.blob();
      if(await sha256Hex(new Uint8Array(await blob.arrayBuffer()))!==sha||!sameArchive(session))
        throw Error('Bản gốc R2 không khớp hoặc phiên đã đổi.');
      return blob;
    }finally{clearTimeout(timer);}
  }
  async function originalBlob(r){
    const key='case:'+r.id,local=await idbGetPageBlob(key);
    if(local?.originalDataUrl)return local;
    const session=archiveSession(),a=receipt(r,session);
    if(!a||global.navigator?.onLine===false)return null;
    const blob=await fetchOriginal(session,a.key,a.sha);
    const data=await new Promise((resolve,reject)=>{
      const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob);
    });
    if(!sameArchive(session)||r.fileHash!==a.sha)return null;
    const row={id:key,key,originalDataUrl:data};
    if(!await idbPutPageBlob(row))throw Error('Không đủ chỗ lưu bản gốc.');
    return row;
  }
  function archiveStatus(text){
    archiveMessage=text;
    const el=hostEl?.querySelector?.('#originalState');
    if(el)el.textContent=text;
  }
  function queueArchive(delay=900){
    if(!global.setTimeout||!store?.records?.some(r=>r.batchSource)||!archiveSession())return;
    clearTimeout(archiveTimer);
    archiveTimer=setTimeout(()=>syncOriginals(false),delay);
  }
  async function syncOriginals(manual=true){
    if(archiveJob)return archiveJob;
    const session=archiveSession();
    if(!session||global.navigator?.onLine===false){archiveStatus('Chờ đăng nhập và kết nối Cloud.');return false;}
    const marker='auditpro_pending_originals_'+session.id;
    const rows=store.records.filter(r=>r.batchSource);
    if(!rows.length)return false;
    if(!manual&&rows.every(r=>receipt(r,session))&&!global.localStorage.getItem(marker))return true;
    archiveJob=(async()=>{
      let failed=0,changed=0,reason='',sent=0,telegramWarning='';
      const known=new Map(),fresh=new Set();
      for(const r of rows)if(receipt(r,session))known.set(r.fileHash,r.originalR2);
      const checkpoint=()=>{
        if(!sameArchive(session))throw Error('Phiên hoặc dữ liệu thay đổi.');
        global.localStorage.setItem(marker,'1');
        if(!saveStore())throw Error('Chưa lưu được liên kết bản gốc.');
      };
      for(const [i,r] of rows.entries()){
        if(!sameArchive(session))throw Error('Tải lại đúng tài khoản và dữ liệu.');
        if(receipt(r,session)&&(!manual||fresh.has(r.fileHash)))continue;
        archiveStatus('Đối chiếu bản gốc R2 · '+(i+1)+'/'+rows.length);
        try{
          const sha=r.fileHash;
          if(!r.sourceSaved||!/^[a-f0-9]{64}$/.test(sha))throw Error('Thiếu bản gốc hoặc SHA-256.');
          if(known.has(sha)&&manual&&!fresh.has(sha)){
            await fetchOriginal(session,known.get(sha).key,sha);
            fresh.add(sha);
            if(receipt(r,session))continue;
          }
          if(!known.has(sha)){
            const data=(await idbGetPageBlob('case:'+r.id))?.originalDataUrl;
            const base64=data?.split(',')[1];
            if(!base64||base64.length>13981016)throw Error('Thiếu tệp hoặc vượt 10 MB.');
            if(await sha256Hex(base64ToUint8(base64))!==sha)throw Error('Sai mã toàn vẹn trên máy.');
            if(!sameArchive(session))throw Error('Phiên đã thay đổi.');
            const ext=String(r.title||'').match(/\.([a-z0-9]{2,5})$/i)?.[1]||(/^data:image\/jpeg/.test(data)?'jpg':'');
            if(!ext)throw Error('Chưa rõ định dạng.');
            const res=await global.cloudApiFetch('/api/files/upload',{method:'POST',timeoutMs:45000,
              body:JSON.stringify({name:'original_'+sha.slice(0,16)+'.'+ext,originalName:r.title,contentType:'application/octet-stream',base64,sha256:sha})});
            if(!res?.ok||res.sha256!==sha||!res.key)throw Error('Chưa xác nhận lưu R2.');
            if(res.telegram?.sent)sent++;
            if(res.telegram?.error)telegramWarning=res.telegram.error;
            await fetchOriginal(session,res.key,sha);
            fresh.add(sha);known.set(sha,{key:res.key,sha,owner:session.id,url:session.url});
          }
          if(!sameArchive(session)||r.fileHash!==sha||!store.records.includes(r))throw Error('Hồ sơ đã đổi.');
          r.originalR2=known.get(sha);r.updatedAt=new Date().toISOString();changed++;
        }catch(e){failed++;reason=String(r.title||r.id)+' · '+e.message;}
        if(changed&&changed%25===0)checkpoint();
        if(global.navigator?.onLine===false||/401|403|429|507|95%|quota|failed to fetch/i.test(reason))break;
      }
      if(changed||global.localStorage.getItem(marker)){
        checkpoint();
        const result=await global.AuditProCloudSyncPush?.();
        if(!sameArchive(session)||!result?.ok||result.conflicts?.length)throw Error('Chưa xác nhận đồng bộ danh sách D1. Kiểm tra xung đột Cloud.');
        global.localStorage.removeItem(marker);

      }
      const count=rows.filter(r=>receipt(r,session)&&(!manual||fresh.has(r.fileHash))).length;
      archiveStatus('Bản gốc đã đối chiếu R2 '+count+'/'+rows.length+(sent?' · Đã gửi Telegram '+sent+' tệp.':'')+(telegramWarning?' · '+telegramWarning:'')+(failed?' · CẦN XÁC NHẬN · '+reason:''));
      return !failed&&count===rows.length;
    })().catch(e=>{if(store===session.queue)archiveStatus('CẦN XÁC NHẬN · '+e.message);return false;});
    try{
      const ok=await archiveJob;
      if(ok){archiveAttempts=0;if(store===session.queue&&store.records.filter(r=>r.batchSource).length>rows.length)queueArchive();}
      else if(sameArchive(session)&&archiveAttempts<3)queueArchive(15000*2**archiveAttempts++);
      return ok;
    }finally{archiveJob=null;}
  }

  async function cloudUploadDataUrl(name, dataUrl) {
    if (!dataUrl || typeof global.AuditProCloudUploadBase64 !== 'function') return null;
    const m = String(dataUrl).match(/^data:([^;]+);base64,(.*)$/);
    if (!m) return null;
    return global.AuditProCloudUploadBase64(name, m[1], m[2]);
  }
  async function autoCloudRecord(rec) {
    if (!rec) return;
    rec.cloudPending = true;
    try {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) { saveStore(); return; }
      for (let i = 0; i < (rec.pages || []).length; i++) {
        const pg = rec.pages[i];
        if (pg.cloudKey) continue;
        if (!pg.processedDataUrl && pg.blobStored) { try { await hydrateRecordImages(rec); } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:part-smart-scan-accounting-01-storage]', e && e.message ? e.message : e); } }
        const up = await cloudUploadDataUrl(`smart-scan_${rec.id}_trang${i + 1}.jpg`, pg.processedDataUrl || pg.originalDataUrl);
        if (up && up.key) pg.cloudKey = up.key;
      }
      for (const at of (rec.attachments || [])) {
        if (at.keepOriginal && at.dataUrl && !at.cloudKey) {
          const up = await cloudUploadDataUrl(at.name, at.dataUrl);
          if (up && up.key) { at.cloudKey = up.key; delete at.dataUrl; }
        }
      }
      rec.cloudPending = (rec.pages || []).some((p) => !p.cloudKey)||(rec.attachments||[]).some(a=>a.keepOriginal&&!a.cloudKey);
      rec.cloudSyncedAt = rec.cloudPending ? (rec.cloudSyncedAt || '') : new Date().toISOString();
      saveStore();
      if (!rec.cloudPending && typeof global.AuditProCloudSyncPush === 'function') {
        try { await global.AuditProCloudSyncPush(); } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:part-smart-scan-accounting-01-storage]', e && e.message ? e.message : e); }
      }
    } catch (e) { rec.cloudPending = true; saveStore(); }
  }
  async function autoProcessRecord(rec) {
    if (!rec) return;
    saveStore(); // 2a tu luu ngay
    try {
      const texts = []; const boxes = []; let uncertain=false;
      for (let pi = 0; pi < (rec.pages || []).length; pi++) {
        const pg = rec.pages[pi];
        if (!pg.processedDataUrl && pg.blobStored) { try { await hydrateRecordImages(rec); } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:part-smart-scan-accounting-01-storage]', e && e.message ? e.message : e); } }
        const r1 = await readScanPage(pg,pi);
        if(!r1.ok||!r1.text?.trim()||r1.confidence<60||r1.conflict)uncertain=true;

        if (r1.ok && r1.text) { texts.push(`[Trang ${pi + 1}]\n` + r1.text); boxes.push(...(r1.wordBoxes || [])); }
      }
      if(rec.pages?.length)rec.ocrUncertain=uncertain;
      const allText = [texts.join('\n\n'), rec.ocrText || ''].filter(Boolean).join('\n\n');
      if (allText.trim()) runAnalysisPipeline(rec, allText, boxes, texts.length ? 'local-tesseract' : 'file-text'); // 4a+5a tu doc, tu dien
    } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:part-smart-scan-accounting-01-storage]', e && e.message ? e.message : e); }
    saveStore();
    autoCloudRecord(rec); // 1c+9a tu gui dam may, khong chan giao dien
  }
  let tempCleanupAsked = false;
  function checkOldTempRecords() {
    if (tempCleanupAsked || !store) return;
    tempCleanupAsked = true;
    const cutoff = Date.now() - 7 * 24 * 3600 * 1000;
    const old = (store.records || []).filter((r) => !r.batchSource && (r.status === 'draft' || r.status === 'pending') && Date.parse(r.createdAt || '') < cutoff);
    if (!old.length || typeof global.confirm !== 'function') return;
    if (global.confirm(`Có ${old.length} bản quét tạm quá 7 ngày chưa xác nhận. Xóa các bản này?`)) {
      const ids = new Set(old.map((r) => r.id));
      store.records = store.records.filter((r) => !ids.has(r.id));
      saveStore(); logAudit('clear_temp_7d', '', `removed=${old.length}`);
      statusMessage = `Đã xóa ${old.length} bản tạm quá 7 ngày.`;
    }
  }
  if (typeof global.addEventListener === 'function') {
    global.addEventListener('online', () => {
      if (!store) loadStore();
      archiveAttempts=0;queueArchive();
      (store.records || []).filter((r) => r.cloudPending).forEach((r) => autoCloudRecord(r));
    });
  }

  // ==================== DEDICATED INDEXEDDB BLOB STORE (iPhone Safari 5MB-safe) ====================
  const BLOB_DB_NAME = 'auditpro_smart_scan_blobs_v1';
  const BLOB_STORE = 'pages';
  let blobDbPromise = null;

  function openBlobDb() {
    if (blobDbPromise) return blobDbPromise;
    blobDbPromise = new Promise((resolve) => {
      try {
        if (!global.indexedDB) { resolve(null); return; }
        const req = global.indexedDB.open(BLOB_DB_NAME, 1);
        req.onupgradeneeded = function (ev) {
          const db = ev.target.result;
          if (!db.objectStoreNames.contains(BLOB_STORE)) {
            db.createObjectStore(BLOB_STORE, { keyPath: 'key' });
          }
        };
        req.onsuccess = function (ev) {
          const db=ev.target.result;
          db.onversionchange=()=>{db.close();blobDbPromise=null;};
          resolve(db);
        };
        req.onerror = function () { resolve(null); };
      } catch (e) {
        resolve(null);
      }
    });
    return blobDbPromise;
  }

  async function idbPutPageBlob(page) {
    if (!page || !page.id) return false;
    const db = await openBlobDb();
    if (!db) return false;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(BLOB_STORE, 'readwrite');
        tx.objectStore(BLOB_STORE).put({
          key: page.id,
          originalDataUrl: page.originalDataUrl || '',
          processedDataUrl: page.processedDataUrl || ''
        });
        tx.oncomplete = () => resolve(true);
        tx.onabort = tx.onerror = () => resolve(false);
      } catch (e) {
        resolve(false);
      }
    });
  }

  async function idbGetPageBlob(pageId) {
    if (!pageId) return null;
    const db = await openBlobDb();
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(BLOB_STORE, 'readonly');
        const req = tx.objectStore(BLOB_STORE).get(pageId);
        req.onsuccess = () => resolve(req.result || null);
        tx.onabort = req.onerror = () => resolve(null);
      } catch (e) {
        resolve(null);
      }
    });
  }

  // Export the same IndexedDB keys that the viewer and case verifier read.
  async function scanEvidence(records, incoming) {
    const restoring = incoming !== undefined;
    const result = [], pending = [], keys = new Set(), files = new Map();
    if (restoring) for (const b of incoming) {
      if (!b?.key || files.has(b.key)) throw Error('Khóa ảnh thiếu hoặc trùng.');
      files.set(b.key,b);
    }
    async function collect(key,record) {
      if (!key || keys.has(key)) throw Error('Trùng hoặc thiếu mã trang quét.');
      keys.add(key);
      const local=!restoring&&record?await originalBlob(record):await idbGetPageBlob(key);
      const blob=files.get(key)||local;
      files.delete(key);
      if (!blob || !(blob.originalDataUrl||blob.processedDataUrl))
        throw Error('Thiếu bản gốc Smart Scan '+key+'. CẦN XÁC NHẬN.');
      const row={key,originalDataUrl:blob.originalDataUrl||'',processedDataUrl:blob.processedDataUrl||''};
      if(record && (!row.originalDataUrl || !/^[a-f0-9]{64}$/i.test(record.fileHash) ||
          await sha256Hex(base64ToUint8(row.originalDataUrl.split(',')[1]))!==record.fileHash))
        throw Error('Bản gốc không khớp hồ sơ '+record.id);
      if(restoring && local && (local.originalDataUrl!==row.originalDataUrl || local.processedDataUrl!==row.processedDataUrl))
        throw Error('Xung đột tệp gốc '+key+'. Đã giữ bản trên máy.');
      if(!local)pending.push(row);
      result.push(row);
    }
    for(const r of records){
      if(r.batchSource || r.sourceSaved)await collect('case:'+r.id,r);
      for(const pg of r.pages||[])if(pg.blobStored)await collect(pg.id);
    }
    if(files.size)throw Error('Bản sao có tệp không khớp hồ sơ.');
    if(!restoring)return result;
    const write=async(remove)=>{
      if(!pending.length)return;
      const db=await openBlobDb();
      if(!db)throw Error('Không mở được kho ảnh.');
      await new Promise((resolve,reject)=>{
        const tx=db.transaction(BLOB_STORE,'readwrite'),os=tx.objectStore(BLOB_STORE);
        tx.oncomplete=()=>resolve();
        tx.onabort=()=>reject(Error('Không thể cập nhật kho ảnh.'));
        try{for(const row of pending)remove?os.delete(row.key):os.add(row);}
        catch(e){tx.abort();reject(e);}
      });
    };
    await write(false);
    verifiedSources.clear();
    return ()=>write(true);
  }

  async function hydrateRecordImages(rec) {
    if (!rec || !Array.isArray(rec.pages)) return rec;
    let changed = false;
    for (const pg of rec.pages) {
      if (pg && pg.id && (!pg.originalDataUrl || !pg.processedDataUrl) && pg.blobStored) {
        const blob = await idbGetPageBlob(pg.id);
        if (blob) {
          pg.originalDataUrl = blob.originalDataUrl || pg.originalDataUrl || '';
          pg.processedDataUrl = blob.processedDataUrl || pg.processedDataUrl || '';
          changed = true;
        }
      }
    }
    return changed;
  }

  function stripHeavyBlobsForLocalStorage(rawStore) {
    const canOffload = !!global.indexedDB;
    if (!canOffload) return rawStore;
    const clone = Object.assign({}, rawStore, {
      records: (rawStore.records || []).map((r) => Object.assign({}, r, {
        // Similarity hints can be regenerated. Hard hits remain available for inspection.
        duplicates: r.batchSource ? (r.duplicates||[]).filter(x=>x.severity!=='soft') : r.duplicates,
        attachments: (r.attachments || []).map((a) => {
          if (!a) return a;
          const c = Object.assign({}, a);
          if (c.blobStored === true) delete c.dataUrl;
          return c;
        }),
        pages: (r.pages || []).map((pg) => {
          if (!pg) return pg;
          const copy = Object.assign({}, pg);
          delete copy._blobSaving;
          if (copy.originalDataUrl || copy.processedDataUrl) {
            if (copy.blobStored === true) {
              delete copy.originalDataUrl;
              delete copy.processedDataUrl;
            } else {
              // L06: Chỉ xóa ảnh nặng khỏi bản localStorage SAU KHI IndexedDB xác nhận đã lưu thành công
              if (!pg._blobSaving) {
                const payload = Object.assign({}, pg);
                delete payload._blobSaving;
                pg._blobSaving = true;
                idbPutPageBlob(payload).then((ok) => {
                  pg._blobSaving = false;
                  if (ok) {
                    pg.blobStored = payload.processedDataUrl===pg.processedDataUrl && payload.originalDataUrl===pg.originalDataUrl;
                    try { saveStore(); } catch (_) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:part-smart-scan-accounting-01-storage]', _ && _.message ? _.message : _); }
                  } else {
                    statusMessage = 'Cảnh báo: không lưu được ảnh gốc vào IndexedDB — giữ tạm trong bộ nhớ cục bộ.';
                  }
                }).catch(() => {
                  pg._blobSaving = false;
                  statusMessage = 'Cảnh báo: lỗi IndexedDB khi lưu ảnh — chưa xóa bản trong localStorage.';
                });
              }
            }
          }
          return copy;
        })
      }))
    });
    // Preserve originals, user edits, history and all non-default field metadata.
    for(const r of clone.records){
      if(!r.batchSource||!r.rawText)continue;
      r.compactScan=1;
      if(r.ocrText===r.rawText){delete r.ocrText;r.sameOcrText=true;}
      const defaults=makeField('',0);
      r.fields=Object.fromEntries(Object.entries(r.fields||{}).map(([key,f])=>{
        const entry={...f};
        for(const k of Object.keys(defaults))if(entry[k]===defaults[k])delete entry[k];
        if(Array.isArray(entry.history)&&!entry.history.length)delete entry.history;
        return [key,entry];
      }));
      if(r.quality?.checks)r.quality={...r.quality,recheck:true,checks:r.quality.checks.filter(x=>x.status==='fail')};
    }
    return clone;
  }

  let deferScanSave=false;
  function saveStore() {
    if(deferScanSave)return true;
    if (!store) return false;
    try {
      if (!global.localStorage) return false;
      store.updated_at=new Date().toISOString();
      const payload=JSON.stringify(stripHeavyBlobsForLocalStorage(store));
      if(!scanIsCurrent()||store.recoveryNotice){
        statusMessage='Chưa lưu Smart Scan. Tải lại dữ liệu và kiểm tra bản sao lưu.';
        return false;
      }
      global.localStorage.setItem(STORAGE_KEY,payload);
      scanSnapshot=payload;
      try { global.DirectorReview?.schedule(); } catch (e) { console.warn('Góc điều hành',e); }
      // L11: Cập nhật mốc thời gian mỗi lần lưu để Cloud sync không ghi đè bản mới bằng bản cũ
      try { global.localStorage.setItem('auditpro_smart_scan_updated_at',store.updated_at); } catch (_) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:part-smart-scan-accounting-01-storage]', _ && _.message ? _.message : _); }
      return true;
    } catch (e) {
      statusMessage = 'Cảnh báo: bộ nhớ cục bộ gần đầy, hãy xuất sao lưu JSON hoặc xóa bản tạm.';
      return false;
    }
  }

  function logAudit(action, recordId, detail) {
    if (!store) loadStore();
    store.auditLog.unshift({
      id: uid('log'),
      ts: new Date().toISOString(),
      actor:global.getCloudSession?.()?.user?.username||'Cục bộ',profileId:currentProfileId(),
      action,
      recordId: recordId || '',
      detail: String(detail || '')
    });
    if (store.auditLog.length > 300) store.auditLog = store.auditLog.slice(0, 300);
    return saveStore();
  }

