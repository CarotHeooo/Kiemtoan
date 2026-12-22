/* AuditPro v9.59 — Module 17/20: audit-17-all-in-one-backup.js
 * Sao lưu gộp Kiểm toán + Kế toán + Smart Scan.
 * Thứ tự nạp cố định trong index.html; không đổi thứ tự nếu chưa kiểm thử hồi quy.
 */
    /* ==================== v9.30: SAO LƯU GỘP ALL-IN-ONE ==================== */
    async function exportAllInOneBackup() {
      try {
        const auditData = {
          audits: APP.audits || [], findings: APP.findings || [], documents: APP.documents || [],
          logs: APP.logs || [], risk_universe: APP.risk_universe || [], annual_plan: APP.annual_plan || [],
          reviews: APP.reviews || [], samples: APP.samples || [], rcm: APP.rcm || [],
          procedures: APP.procedures || [], employees: APP.employees || [], cases: APP.cases || [], library: APP.library || []
        };
        const accData = (window.AccountingPro && typeof window.AccountingPro.getState === 'function')
          ? (() => {
              const activeWorkspaceId = typeof window.AccountingPro.getActiveWorkspaceId === 'function' ? window.AccountingPro.getActiveWorkspaceId() : 'default';
              const workspaces = typeof window.AccountingPro.listWorkspaces === 'function' ? window.AccountingPro.listWorkspaces() : [{ id: 'default', name: 'Hồ sơ mặc định' }];
              const states = {};
              const ids = new Set(['default', activeWorkspaceId, ...workspaces.map((w) => w && w.id).filter(Boolean)]);
              ids.forEach((rawId) => {
                const safeId = /^[a-zA-Z0-9_-]{1,48}$/.test(String(rawId)) ? String(rawId) : 'default';
                if (safeId === '__proto__' || safeId === 'constructor' || safeId === 'prototype') return;
                const wsKey = safeId === 'default' ? 'auditpro_accounting_v1' : `auditpro_accounting_v1_ws_${safeId}`;
                try {
                  const rawWs = localStorage.getItem(wsKey);
                  if (rawWs) states[safeId] = JSON.parse(rawWs);
                } catch (e) {}
              });
              const cur = window.AccountingPro.getState();
              if (cur && activeWorkspaceId && !states[activeWorkspaceId]) states[activeWorkspaceId] = cur;
              return { activeWorkspaceId, workspaces, state: states[activeWorkspaceId] || cur, states };
            })()
          : null;
        let smartScanRaw = null;
        try {
          const ssaKey = 'auditpro_smart_scan_v1';
          const raw = localStorage.getItem(ssaKey);
          if (raw) smartScanRaw = JSON.parse(raw);
        } catch (e) {}
        const bundle = { audit: auditData, accounting: accData, smart_scan: smartScanRaw };
        const checksum = await computeSha256Hex(JSON.stringify(bundle));
        const payload = {
          app: 'AuditPro',
          backup_type: 'all_in_one',
          version: '9.39',
          schema_version: typeof DATA_SCHEMA_VERSION !== 'undefined' ? DATA_SCHEMA_VERSION : 4,
          exported_at: new Date().toISOString(),
          checksum_sha256: checksum,
          data: auditData,
          bundle
        };
        const passEl = document.getElementById('backupEncPass');
        const pass = (passEl && passEl.value || '').trim();
        let outStr = JSON.stringify(payload, null, 2);
        let fileName = `AuditPro_AllInOne_v939_${todayISO()}.json`;
        let isEnc = false;
        if (pass && window.crypto && crypto.subtle && typeof encryptBackupPayload === 'function') {
          const enc = await encryptBackupPayload(outStr, pass);
          outStr = JSON.stringify(enc, null, 2);
          fileName = `AuditPro_AllInOne_v939_${todayISO()}.enc.json`;
          isEnc = true;
        }
        const blob = new Blob([outStr], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = fileName;
        document.body.appendChild(a); a.click(); a.remove();
        URL.revokeObjectURL(url);
        try { localStorage.setItem('auditpro_last_backup', new Date().toISOString()); } catch (e) {}
        await addLog(isEnc ? 'Sao lưu All-in-One mã hóa' : 'Sao lưu All-in-One', `Kiểm toán + Kế toán + Smart Scan • SHA-256: ${checksum.slice(0, 16)}...`, '');
        toast(isEnc ? 'Đã xuất sao lưu All-in-One (mã hóa AES-GCM)' : 'Đã xuất sao lưu All-in-One (Kiểm toán + Kế toán + Smart Scan)', 'success');
      } catch (err) {
        toast('Lỗi sao lưu All-in-One: ' + (err && err.message ? err.message : String(err)), 'error');
      }
    }
    window.exportAllInOneBackup = exportAllInOneBackup;
    /* ==================== END ALL-IN-ONE ==================== */

