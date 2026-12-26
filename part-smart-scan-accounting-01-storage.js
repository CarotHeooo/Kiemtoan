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
    scanSnapshot=undefined;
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
  function currentCompanyMst() {
    if (!store) loadStore();
    const by = (store.settings && store.settings.mstByProfile) || {};
    return String(by[currentProfileId()] || (!Object.keys(by).length && store.settings && store.settings.companyMst) || '');
  }
  function saveCompanyMst(v) {
    if (!store) loadStore();
    const mst = String(v || '').replace(/[^0-9-]/g, '');
    if (!store.settings.mstByProfile) store.settings.mstByProfile = {};
    store.settings.mstByProfile[currentProfileId()] = mst;
    store.settings.companyMst = mst;
    saveStore();
    return mst;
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
      rec.cloudPending = (rec.pages || []).some((p) => !p.cloudKey);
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
      const local=await idbGetPageBlob(key);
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
      action,
      recordId: recordId || '',
      detail: String(detail || '')
    });
    if (store.auditLog.length > 300) store.auditLog = store.auditLog.slice(0, 300);
    return saveStore();
  }

