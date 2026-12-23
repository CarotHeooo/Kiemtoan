  // ==================== EXPORT / BACKUP ====================
  function exportJsonBackup() {
    const dataJson = JSON.stringify(state);
    const payload = { app: 'AccountingPro', schemaVersion: SCHEMA_VERSION, workspaceId: getActiveWorkspaceId(), exportedAt: new Date().toISOString(), checksum: checksumString(dataJson), data: state };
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


