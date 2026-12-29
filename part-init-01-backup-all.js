    /* ==================== v9.30: SAO LƯU GỘP ALL-IN-ONE ==================== */
    async function exportAllInOneBackup() {
      try {
        const auditData = JSON.parse(JSON.stringify({
          audits: APP.audits || [], findings: APP.findings || [], documents: APP.documents || [],
          logs: APP.logs || [], risk_universe: APP.risk_universe || [], annual_plan: APP.annual_plan || [],
          reviews: APP.reviews || [], samples: APP.samples || [], rcm: APP.rcm || [],
          procedures: APP.procedures || [], employees: APP.employees || [], cases: APP.cases || [], library: APP.library || []
        }));
        if(!window.AccountingPro?.getState || !window.SmartScanAccounting?.scanEvidence)
          throw Error('Chờ tải đủ Kế toán và Smart Scan.');
        const snapshots=new Map();
        const read=k=>{const v=localStorage.getItem(k);snapshots.set(k,v);return v;};
        const listRaw=read('auditpro_acc_workspaces_v1');
        if(listRaw&&!Array.isArray(JSON.parse(listRaw)))throw Error('Danh sách công ty không hợp lệ.');
        read('auditpro_acc_active_ws_v1');
        const accData = (window.AccountingPro && typeof window.AccountingPro.getState === 'function')
          ? await (async () => {
              const activeWorkspaceId = typeof window.AccountingPro.getActiveWorkspaceId === 'function' ? window.AccountingPro.getActiveWorkspaceId() : 'default';
              const workspaces = typeof window.AccountingPro.listWorkspaces === 'function' ? window.AccountingPro.listWorkspaces() : [{ id: 'default', name: 'Hồ sơ mặc định' }];
              const states = {};
              const ids = new Set(['default', activeWorkspaceId, ...workspaces.map((w) => w && w.id).filter(Boolean)]);
              for(const rawId of ids){
                const safeId = /^[a-zA-Z0-9_-]{1,48}$/.test(String(rawId)) ? String(rawId) : 'default';
                if(safeId!==rawId||['__proto__','constructor','prototype'].includes(safeId))throw Error('Mã hồ sơ không hợp lệ.');
                const wsKey = safeId === 'default' ? 'auditpro_accounting_v1' : `auditpro_accounting_v1_ws_${safeId}`;
                try {
                  const rawWs = read(wsKey);
                  if(rawWs)states[safeId]=await AccountingPro.storedBook(rawWs,safeId);
                } catch (e) { throw Error('Không đọc được sổ '+safeId); }
              }
              const cur = window.AccountingPro.getState();
              if (cur && activeWorkspaceId && !states[activeWorkspaceId]) states[activeWorkspaceId] = JSON.parse(JSON.stringify(cur));
              if(!AccountingPro.ledgerIsCurrent()||cur?.recoveryNotice)throw Error('Tải lại đúng sổ trước khi xuất.');
              for(const [ws,st] of Object.entries(states)){
                if(!st)throw Error('Thiếu sổ kế toán.');
                const valid=AccountingPro.importJsonBackup({data:st},{allowMissingChecksum:true,validateOnly:true,cloudWorkspace:ws,localBook:st});
                if(!valid.ok)throw Error(valid.error);
              }
              return { activeWorkspaceId, workspaces, state: states[activeWorkspaceId] || cur, states };
            })()
          : null;
        const scanRaw=read('auditpro_smart_scan_v1');
        const smartScanRaw=scanRaw===null?null:JSON.parse(scanRaw);
        if(scanRaw!==null&&!Array.isArray(smartScanRaw?.records))throw Error('Kho Smart Scan không hợp lệ.');
        const evidence=smartScanRaw?await window.SmartScanAccounting.scanEvidence(smartScanRaw.records):[];
        if(localStorage.getItem('auditpro_smart_scan_v1')!==scanRaw)
          throw Error('Smart Scan vừa thay đổi. Hãy sao lưu lại.');
        const bundle = {
          audit: auditData,
          accounting: accData,
          smart_scan: smartScanRaw,
          smart_scan_evidence: evidence, smart_scan_blob_status: 'complete', smart_scan_missing_blobs: 0
        };
        if(!window.crypto?.subtle)throw Error('Trình duyệt chưa hỗ trợ kiểm tra SHA-256.');
        const checksum = await computeSha256Hex(JSON.stringify(bundle));
        const payload = {
          app: 'AuditPro',
          backup_type: 'all_in_one',
          version: '10.90',
          schema_version: typeof DATA_SCHEMA_VERSION !== 'undefined' ? DATA_SCHEMA_VERSION : 4,
          exported_at: new Date().toISOString(),
          checksum_sha256: checksum,
          data: auditData,
          bundle
        };
        const passEl = document.getElementById('backupEncPass');
        const pass = (passEl && passEl.value || '').trim();
        let outStr = JSON.stringify(payload);
        let fileName = `AuditPro_AllInOne_v1090_${todayISO()}.json`;
        let isEnc = false;
        if(pass&&typeof encryptBackupPayload!=='function')throw Error('Không thể mã hóa, chưa xuất file.');
        if (pass && window.crypto && crypto.subtle && typeof encryptBackupPayload === 'function') {
          const enc = await encryptBackupPayload(outStr, pass);
          outStr = JSON.stringify(enc);
          fileName = `AuditPro_AllInOne_v1090_${todayISO()}.enc.json`;
          isEnc = true;
        }
        const blob = new Blob([outStr], { type: 'application/json' });
        if(blob.size>50*1024*1024)throw Error('Bản sao vượt giới hạn phục hồi 50 MB. CẦN XÁC NHẬN.');
        for(const [k,v] of snapshots)if(localStorage.getItem(k)!==v)throw Error('Dữ liệu vừa thay đổi. Xuất lại bản sao lưu.');
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = fileName;
        document.body.appendChild(a); a.click(); a.remove();
        URL.revokeObjectURL(url);
        try { localStorage.setItem('auditpro_last_backup_v1', new Date().toISOString()); } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:part-init-01-backup-all]', e && e.message ? e.message : e); }
        await addLog(isEnc ? 'Sao lưu All-in-One mã hóa' : 'Sao lưu All-in-One', `Kiểm toán + Kế toán + Smart Scan • SHA-256: ${checksum.slice(0, 16)}...`, '');
        toast(isEnc ? 'Đã xuất sao lưu All-in-One (mã hóa AES-GCM)' : 'Đã xuất sao lưu All-in-One (Kiểm toán + Kế toán + Smart Scan)', 'success');
      } catch (err) {
        toast('Lỗi sao lưu All-in-One: ' + (err && err.message ? err.message : String(err)), 'error');
      }
    }
    window.exportAllInOneBackup = exportAllInOneBackup;
    /* ==================== END ALL-IN-ONE ==================== */

