  // ==================== EXPORT / BACKUP ====================
  function exportJsonBackup() {
    const dataJson = JSON.stringify(state);
    const exportedAt = new Date().toISOString();
    const wsId = getActiveWorkspaceId();
    const checksum = checksumString(dataJson);
    const counts = {
      accounts: (state && Array.isArray(state.accounts)) ? state.accounts.length : 0,
      vouchers: (state && Array.isArray(state.vouchers)) ? state.vouchers.length : 0,
      journalEntries: (state && Array.isArray(state.journalEntries)) ? state.journalEntries.length : 0,
      arApItems: (state && Array.isArray(state.arApItems)) ? state.arApItems.length : 0,
      inventoryItems: (state && Array.isArray(state.inventoryItems)) ? state.inventoryItems.length : 0,
      fixedAssets: (state && Array.isArray(state.fixedAssets)) ? state.fixedAssets.length : 0,
      logs: (state && Array.isArray(state.logs)) ? state.logs.length : 0
    };
    const manifest = { app: 'AccountingPro', schemaVersion: SCHEMA_VERSION, workspaceId: wsId, exportedAt, checksum, counts, byteLength: dataJson.length };
    const payload = { app: 'AccountingPro', schemaVersion: SCHEMA_VERSION, workspaceId: wsId, exportedAt, checksum, manifest, data: state };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `AccountingPro_Backup_${todayISO()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    notify('Đã xuất JSON sao lưu Accounting Pro', 'success');
  }

  function exportLedgerCsv() {
    if (!state) loadState();
    const rows = [['Ma_BT', 'Ngay', 'Dien_giai', 'Tai_khoan', 'No', 'Co', 'Ghi_chu']];
    state.journalEntries.filter((j) => isPostedJE(j)).forEach((j) => {
      (j.lines || []).forEach((l) => {
        rows.push([j.code, j.date, j.desc, l.account, l.debit, l.credit, l.note || '']);
      });
    });
    const csvCell = (v) => {
      let t = String(v ?? '');
      if (/^[\s]*[=+\-@\t\r]/.test(t) && !/^-?\d+(\.\d+)?$/.test(t.trim())) t = "'" + t; // chống CSV/formula injection khi mở bằng Excel
      return '"' + t.replace(/"/g, '""') + '"';
    };
    const csv = '\uFEFF' + rows.map((r) => r.map(csvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SoNhatKyChung_${todayISO()}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    notify('Đã xuất Sổ Nhật ký chung (.csv)', 'success');
  }

  // ==================== UI RENDERERS ====================


