
    /* -------------------- IndexedDB Layer -------------------- */
    function openDB() {
      return new Promise((resolve) => {
        if (!('indexedDB' in window)) {
          APP.memMode = true;
          return resolve(null);
        }
        try {
          const req = indexedDB.open(DB_NAME, DB_VERSION);
          req.onupgradeneeded = (e) => {
            const db = e.target.result;
            ['audits', 'findings', 'documents', 'logs', 'risk_universe', 'annual_plan', 'reviews', 'samples', 'rcm', 'employees', 'cases', 'library', 'procedures'].forEach((s) => {
              if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id' });
            });
          };
          req.onsuccess = (e) => {
            const db = e.target.result;
            db.onversionchange = () => {
              try { db.close(); } catch (_) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-data-db]', _ && _.message ? _.message : _); }
              APP.db = null;
            };
            APP.db = db;
            resolve(APP.db);
          };
          const markMemMode = (reason) => {
            APP.memMode = true;
            APP.persistenceStatus = 'memory_only';
            console.warn('[AuditPro] IndexedDB không khả dụng (' + reason + ') — dữ liệu chỉ lưu tạm trong RAM, cần xuất backup trước khi tải lại.');
            if (!APP._memModeWarned && typeof toast === 'function') {
              APP._memModeWarned = true;
              toast('Bộ nhớ bền vững (IndexedDB) bị lỗi — dữ liệu phiên này chỉ giữ tạm trong RAM, hãy xuất backup!', 'error');
            }
          };
          req.onblocked = () => { markMemMode('bị chặn bởi tab khác'); resolve(null); };
          req.onerror = () => { markMemMode('lỗi mở DB'); resolve(null); };
        } catch (err) {
          APP.memMode = true;
          APP.persistenceStatus = 'memory_only';
          console.warn('[AuditPro] IndexedDB ngoại lệ:', err);
          resolve(null);
        }
      });
    }

    function dbGetAll(store) {
      return new Promise((resolve, reject) => {
        if (!APP.db || APP.memMode) return resolve(APP[store] || []);
        try {
          const tx = APP.db.transaction(store, 'readonly');
          const req = tx.objectStore(store).getAll();
          req.onsuccess = () => resolve(req.result || []);
          req.onerror = () => {
            APP._lastDbReadError = { store, time: new Date().toISOString(), message: String((req.error && req.error.message) || 'Lỗi đọc IndexedDB') };
            reject(req.error || new Error(`Lỗi đọc IndexedDB (${store}).`));
          };
        } catch (e) {
          APP._lastDbReadError = { store, time: new Date().toISOString(), message: String((e && e.message) || e) };
          reject(e);
        }
      });
    }

    function dbPut(store, item, preserveTimestamp) {
      return new Promise((resolve, reject) => {
        if (!Array.isArray(APP[store])) APP[store] = [];
        if (!item || typeof item !== 'object' || !item.id) {
          return reject(new Error(`dbPut(${store}): bản ghi thiếu id hợp lệ.`));
        }
        const record = Object.assign({}, item);
        if (!preserveTimestamp && store !== 'logs') {
          record.updated_at = new Date().toISOString();
        }
        const applyMem = () => {
          if (record.updated_at !== undefined) item.updated_at = record.updated_at;
          const idx = APP[store].findIndex((x) => x.id === record.id);
          if (idx >= 0) APP[store][idx] = record; else APP[store].push(record);
        };
        if (!APP.db || APP.memMode) {
          applyMem();
          return resolve(record);
        }
        try {
          const tx = APP.db.transaction(store, 'readwrite');
          const req = tx.objectStore(store).put(record);
          tx.oncomplete = () => {
            applyMem();
            resolve(record);
          };
          tx.onerror = () => reject((tx && tx.error) || (req && req.error) || new Error(`Lỗi ghi IndexedDB (${store}).`));
          tx.onabort = () => reject((tx && tx.error) || new Error(`Giao dịch IndexedDB bị hủy (${store}).`));
        } catch (e) {
          reject(e);
        }
      });
    }

    function dbDelete(store, id, fromCloud) {
      return new Promise((resolve, reject) => {
        if (!Array.isArray(APP[store])) APP[store] = [];
        const mark=()=>!fromCloud&&typeof recordCloudTombstone==='function'?recordCloudTombstone(store, id):null;
        const applyMem=()=>{APP[store]=APP[store].filter(x=>x.id!==id);};
        if (!APP.db || APP.memMode) {
          mark();
          applyMem();
          return resolve();
        }
        try {
          const tx = APP.db.transaction(store, 'readwrite');
          const req = tx.objectStore(store).delete(id);
          let undo,failed;
          // Stage the local deletion marker while IndexedDB can still abort.
          req.onsuccess=()=>{
            try{undo=mark();}
            catch(e){failed=e;tx.abort();}
          };
          tx.oncomplete = () => {
            applyMem();
            resolve();
          };
          tx.onerror = () => reject((tx && tx.error) || (req && req.error) || new Error(`Lỗi xóa IndexedDB (${store}).`));
          tx.onabort=()=>{
            try{undo?.();}catch(e){reject(e);return;}
            reject(failed||tx.error||new Error('Giao dịch xóa IndexedDB bị hủy.'));
          };
        } catch (e) {
          reject(e);
        }
      });
    }

    function dbClear(store) {
      return new Promise((resolve, reject) => {
        const applyMem = () => { APP[store] = []; };
        if (!APP.db || APP.memMode) {
          applyMem();
          return resolve();
        }
        try {
          const tx = APP.db.transaction(store, 'readwrite');
          const req = tx.objectStore(store).clear();
          tx.oncomplete = () => {
            applyMem();
            resolve();
          };
          tx.onerror = () => reject((tx && tx.error) || (req && req.error) || new Error(`Lỗi xóa store IndexedDB (${store}).`));
          tx.onabort = () => reject((tx && tx.error) || new Error(`Giao dịch xóa store bị hủy (${store}).`));
        } catch (e) {
          reject(e);
        }
      });
    }

    async function addLog(action, detail, aiProposal = null, userChange = null) {
      const sortedPrev = [...(APP.logs || [])].sort((a, b) => (b.time || '').localeCompare(a.time || ''));
      const prevHash = (sortedPrev[0] && sortedPrev[0].hash) ? String(sortedPrev[0].hash) : 'GENESIS';
      const entry = {
        id: uid('log'),
        time: new Date().toISOString(),
        action,
        detail: String(detail || '').slice(0, 400),
        aiProposal: aiProposal ? String(aiProposal).slice(0, 400) : '',
        userChange: userChange ? String(userChange).slice(0, 400) : '',
        prev_hash: prevHash,
        hash: ''
      };
      if (typeof computeSha256Hex === 'function') {
        try {
          entry.hash = await computeSha256Hex(`${prevHash}|${entry.time}|${entry.action}|${entry.detail}|${entry.userChange}`);
        } catch (_) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-data-db]', _ && _.message ? _.message : _); }
      }
      await dbPut('logs', entry);
      if (APP.logs.length > 2000) {
        APP.logs.sort((a, b) => (b.time || '').localeCompare(a.time || ''));
        const extra = APP.logs.slice(2000);
        for (const e of extra) await dbDelete('logs', e.id);
      }
      renderLogs();
    }
