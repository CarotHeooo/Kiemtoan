
    /* -------------------- Settings, Backup & Logs -------------------- */
    function renderSettings() {
      document.getElementById('setProvider').value = APP.prefs.provider;
      populateModelSelect();
      document.getElementById('setApiKey').value = getApiKey();
      document.getElementById('setOcrLang').value = APP.prefs.ocrLang;
      document.getElementById('setTheme').value = APP.prefs.theme;
      document.getElementById('setMaskSensitive').checked = APP.prefs.maskSensitive !== false;
      document.getElementById('anthropicNote').classList.toggle('hidden', APP.prefs.provider !== 'anthropic');
      renderLogs();
    }

    function populateModelSelect() {
      const p = document.getElementById('setProvider').value;
      const models = PROVIDER_MODELS[p] || [];
      const sel = document.getElementById('setModelSelect');
      sel.innerHTML = models.map((m) => `<option value="${esc(m.id)}">${esc(m.label)}</option>`).join('');
      const hasPreset = models.some((m) => m.id === APP.prefs.model);
      sel.value = hasPreset ? APP.prefs.model : models[0].id;
      document.getElementById('setCustomModel').value = APP.prefs.customModel || '';
      onModelSelectChange();
    }

    function onProviderChange() {
      const p = document.getElementById('setProvider').value;
      APP.prefs.provider = p;
      APP.prefs.model = PROVIDER_MODELS[p][0].id;
      populateModelSelect();
      document.getElementById('anthropicNote').classList.toggle('hidden', p !== 'anthropic');
    }

    function onModelSelectChange() {
      const val = document.getElementById('setModelSelect').value;
      document.getElementById('customModelWrap').classList.toggle('hidden', val !== 'custom');
    }

    function saveSettings() {
      APP.prefs.provider = document.getElementById('setProvider').value;
      APP.prefs.model = document.getElementById('setModelSelect').value;
      APP.prefs.customModel = document.getElementById('setCustomModel').value.trim();
      savePrefsLocal();
      setApiKey(document.getElementById('setApiKey').value);
      toast('Đã lưu cấu hình AI cục bộ trên thiết bị', 'success');
    }

    function savePrefsSilent() {
      APP.prefs.ocrLang = document.getElementById('setOcrLang').value;
      APP.prefs.maskSensitive = document.getElementById('setMaskSensitive').checked;
      savePrefsLocal();
    }

    function toggleKeyVisibility() {
      const inp = document.getElementById('setApiKey');
      const btn = document.getElementById('btnToggleKey');
      if (inp.type === 'password') {
        inp.type = 'text'; btn.textContent = 'Ẩn';
      } else {
        inp.type = 'password'; btn.textContent = 'Hiện';
      }
    }

    function deleteApiKey() {
      openConfirm('Xóa API Key', 'Xóa khóa API khỏi thiết bị này?', () => {
        document.getElementById('setApiKey').value = '';
        setApiKey('');
        try { localStorage.removeItem('auditpro_ai_pool_v1'); } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-ui-settings]', e && e.message ? e.message : e); }
        if (APP.prefs) { APP.prefs.apiKey = ''; }
        toast('Đã xóa API Key và pool AI khỏi thiết bị', 'success');
      });
    }

    function applyThemeFromSelect() {
      const t = document.getElementById('setTheme').value;
      APP.prefs.theme = t;
      savePrefsLocal();
      applyTheme(t);
      renderCharts();
    }

    function applyTheme(t) {
      if (t === 'system') document.documentElement.removeAttribute('data-theme');
      else document.documentElement.setAttribute('data-theme', t);
    }

    /* [v8.16] Đã dọn override cũ không còn dùng: exportBackupJson (v1.0) */

    /* [v8.16] Đã dọn override cũ không còn dùng: importBackupJson (v1) */

    function confirmSeedReset() {
      openConfirm('Khôi phục dữ liệu mẫu', 'Thao tác này sẽ thay thế toàn bộ dữ liệu hiện tại bằng 3 cuộc kiểm toán mẫu (Mua hàng, Chi phí, CNTT). API key vẫn được giữ nguyên.', () => resetToSampleData(true));
    }

    function confirmClearAll() {
      openConfirm('Xóa toàn bộ dữ liệu (13/13 bảng)', 'Xóa sạch TẤT CẢ 13 bảng dữ liệu kiểm toán (cuộc KT, phát hiện, chứng từ, nhật ký, rủi ro, RCM, mẫu, thủ tục, nhân sự, tiền lệ, thư viện, soát xét, kế hoạch năm)? (API key giữ riêng)', async () => {
        const stores = (typeof ALL_AUDITPRO_STORES !== 'undefined' && Array.isArray(ALL_AUDITPRO_STORES))
          ? ALL_AUDITPRO_STORES
          : ['audits','findings','documents','logs','risk_universe','annual_plan','reviews','samples','rcm','employees','cases','library','procedures'];
        for (const s of stores) { await dbClear(s); if (Array.isArray(APP[s])) APP[s] = []; }
        try { localStorage.setItem(LS_SKIP_SAMPLE_SEED, '1'); } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-ui-settings]', e && e.message ? e.message : e); }
        renderAll();
        if (typeof renderSmartAlerts === 'function') renderSmartAlerts();
        toast(`Đã xóa sạch toàn bộ ${stores.length}/13 bảng (mở lại sẽ KHÔNG tự nạp dữ liệu mẫu)`, 'success');
      });
    }

    function renderLogs() {
      const box = document.getElementById('logsContainer');
      if (!box) return;
      const sorted = [...APP.logs].sort((a, b) => (b.time || '').localeCompare(a.time || ''));
      if (!sorted.length) {
        box.innerHTML = '<div class="empty">Chưa có nhật ký thao tác.</div>';
        return;
      }
      box.innerHTML = sorted.slice(0, 60).map((l) => `
        <div class="log-item">
          <div style="display:flex; justify-content:space-between; gap:8px;">
            <strong>${esc(l.action)}</strong>
            <span class="text-xs text-muted">${new Date(l.time).toLocaleString('vi-VN')}</span>
          </div>
          <div class="text-muted">${esc(l.detail)}</div>
          ${l.userChange ? `<div class="text-xs" style="color:var(--accent);">Người dùng chỉnh sửa: ${esc(l.userChange)}</div>` : ''}
        </div>
      `).join('');
    }

    async function clearLogs() {
      openConfirm('Xóa nhật ký thao tác', 'Xóa nhật ký sẽ làm đứt chuỗi dấu vết kiểm toán hiện tại. Nên sao lưu JSON trước khi xóa. Bạn chắc chắn muốn xóa?', async () => {
        await dbClear('logs');
        renderLogs();
        toast('Đã xóa nhật ký thao tác', 'success');
      });
    }

    /* -------------------- Shared Populators -------------------- */
    function populateAuditSelects() {
      const optsAll = '<option value="">Tất cả cuộc kiểm toán</option>' +
        APP.audits.map((a) => `<option value="${esc(a.id)}">${esc(a.code)} — ${esc(a.name)}</option>`).join('');
      const opts = APP.audits.map((a) => `<option value="${esc(a.id)}">${esc(a.code)} — ${esc(a.name)}</option>`).join('') || '<option value="">Chưa có cuộc kiểm toán</option>';

      const fDocAudit = document.getElementById('fDocAudit');
      if (fDocAudit) fDocAudit.innerHTML = opts;
      const fnAuditId = document.getElementById('fnAuditId');
      if (fnAuditId) fnAuditId.innerHTML = opts;
      const docFilterAudit = document.getElementById('docFilterAudit');
      if (docFilterAudit) {
        const cur = docFilterAudit.value;
        docFilterAudit.innerHTML = optsAll;
        docFilterAudit.value = cur;
      }
      const asstSel = document.getElementById('assistantAuditSelect');
      if (asstSel) {
        const cur = asstSel.value;
        asstSel.innerHTML = optsAll;
        asstSel.value = cur;
      }
    }

    function renderAll() {
      populateAuditSelects();
      refreshDashboard();
      if (typeof renderSmartAlerts === 'function') renderSmartAlerts();
      if (typeof renderSlaTracker === 'function') renderSlaTracker();
      renderAudits();
      renderFindings();
      renderDocs();
      renderLogs();
      updateHeaderStatus();
    }
