  function syncBottomAccBar() {
    const doc = global.document;
    if (!doc) return;
    doc.querySelectorAll('#bottomBarAccounting .tab-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.accBottom === activeModule);
    });
  }

  const moduleGroups = [
    ['Báo cáo', ['costing','reports','mgmt']],
    ['Quản lý', ['cashbank','arap','inventory']],
    ['Kế toán', ['journal','ledgers','payroll']],
    ['Kiểm tra và thiết lập', ['auditmatrix','coa']]
  ];
  function moduleLink(id) {
    const m = MODULES.find(x => x.id === id);
    return `<button type="button" data-acc-nav="${id}" ${activeModule===id?'aria-current="page"':''}>${id === 'journal' ? 'Ghi sổ' : esc(m.title)}</button>`;
  }
  // Keep the journal draft in this tab only, scoped to the loaded company and period.
  let journalDraft;
  function draftScope() {
    const user = global.getCloudSession?.()?.user;
    return JSON.stringify([user?.id || user?.username || '',getActiveWorkspaceId(),state.periodLabel]);
  }
  function bindJournalDraft(root) {
    if (journalDraft && (journalDraft.owner !== state || journalDraft.scope !== draftScope())) journalDraft = null;
    if (activeModule !== 'journal') return;
    const fields = [...root.querySelectorAll('input[id^="accJe"],select[id^="accJe"]')];
    const remember = () => {
      journalDraft = {owner:state, scope:draftScope(), values:Object.fromEntries(fields.map(f=>[f.id,f.value]))};
    };
    fields.forEach(f => {
      if (journalDraft && Object.hasOwn(journalDraft.values,f.id)) f.value = journalDraft.values[f.id];
      f.addEventListener('input',remember);
      f.addEventListener('change',remember);
    });
  }

  function openModule(modId) {
    if (!MODULES.some((m) => m.id === modId)) return false;
    activeModule = modId;
    render();
    return true;
  }

  function render() {
    const root = global.document && global.document.getElementById('accountingProRoot');
    if (!root) return;
    if (!state) loadState();
    if(bookPending||state.bookWaiting){
      root.textContent=bookPending?'Đang lưu sổ lớn. Chờ xác nhận trước khi đóng trang.':state.recoveryNotice;
      if(state.bookFailed){
        const retry=global.document.createElement('button');
        retry.type='button';
        retry.className='btn-secondary';
        retry.textContent='Thử mở lại sổ';
        retry.onclick=()=>{loadState();render();};
        root.appendChild(retry);
      }
      return;
    }
    syncChatOwner();
    const regimeOpts = Object.values(REGIMES).map((r) => `<option value="${r.id}" ${state.regime === r.id ? 'selected' : ''}>${esc(r.label)}</option>`).join('');
    root.innerHTML = `
      <div class="ap-acc-root">
        <div class="ap-acc-hero">
          <div class="ap-acc-hero-top">
            <div class="ap-acc-hero-title-row">
              <h2>${esc(MODULES.find(m=>m.id===activeModule)?.title || 'Kế toán')}</h2>
              ${activeModule==='overview'?`<button type="button" id="apCompanyToggle" class="btn-secondary" aria-controls="apCompanyPanel" aria-expanded="false"><span>Quản lý công ty</span> <span>&amp; dữ liệu</span></button>`:''}
              <span class="ap-acc-badge">Kỳ ${esc(state.periodLabel)}</span>
            </div>
          </div>
          ${activeModule==='overview'?companyPanel():''}
          <div class="ap-controls ap-shortcuts">
            <details class="ap-menu ap-export" name="ap-controls"><summary>Xuất báo cáo</summary><div class="ap-acc-actions-2col">
              <button type="button" class="btn-primary btn-sm ap-span-2" data-acc-act="export-live-report">In A4 ký tay &amp; Chọn định dạng</button>
              <button type="button" class="btn-secondary btn-sm" data-acc-act="export-live-xlsx">Xuất Excel (.xlsx)</button>
              <button type="button" class="btn-secondary btn-sm" data-acc-act="export-live-pdf">Xuất PDF (.pdf)</button>
              <button type="button" class="btn-secondary btn-sm ap-span-2" data-acc-act="export-csv">Xuất NKC (.csv)</button></div></details>
            <details class="ap-menu ap-profile" name="ap-controls">
              <summary>Hồ sơ &amp; tìm</summary>
              <div class="ap-acc-inline-panel" id="accProfilePanel">
                <div class="ap-acc-toolbar" style="margin:0;">
                  <select id="accWorkspaceSelect" aria-label="Chọn hồ sơ công ty">
                    ${listWorkspaces().map((w) => `<option value="${esc(w.id)}" ${w.id === getActiveWorkspaceId() ? 'selected' : ''}>${esc(w.name)}</option>`).join('')}
                  </select>
                  <button type="button" class="btn-secondary btn-sm" style="flex:0 0 auto;min-height:42px;" data-acc-act="ws-add">+ Công ty</button>
                </div>
                <select id="accRegimeSelect" aria-label="Chế độ kế toán" style="width:100%;">${regimeOpts}</select>
                <div style="position:relative;width:100%;">
                  <input id="accSearchInput" type="search" value="${esc(searchQuery)}" placeholder="Tìm nhanh phân hệ, tài khoản, chứng từ..." style="width:100%;box-sizing:border-box;" />
                  <div id="accSearchDropdown" style="display:none;position:absolute;left:0;right:0;top:calc(100% + 4px);z-index:60;background:#0f1b30;border:1px solid rgba(148,163,184,.28);border-radius:12px;max-height:240px;overflow-y:auto;"></div>
                </div>
              </div>
            </details>
          </div>
          <div class="ap-controls">
            <details class="ap-menu" name="ap-controls">
              <summary ${moduleGroups.some(([,ids])=>ids.includes(activeModule))?'class="btn-primary" aria-current="true"':''}>Phân hệ</summary>
              <div class="ap-menu-list">
                ${moduleGroups.map(([label,ids])=>`<section><h3>${label}</h3>${ids.map(moduleLink).join('')}</section>`).join('')}
              </div>
            </details>
            <button type="button" class="${activeModule==='ai'?'btn-primary':'btn-secondary'}" ${activeModule==='ai'?'aria-current="page"':''} data-acc-nav="ai">AI Kế toán</button>
            <button type="button" class="${activeModule==='tax'?'btn-primary':'btn-secondary'}" ${activeModule==='tax'?'aria-current="page"':''} data-acc-nav="tax">Thuế</button>
          </div>
        </div>
        <div data-director></div>
        ${renderModuleContent()}
      </div>`;
    bindEvents(root);
    if(activeModule==="overview")scheduleFindingScan();
    bindJournalDraft(root);
    root.onkeydown = event => {
      if (event.key !== 'Escape') return;
      const menu = event.target.closest('.ap-menu[open]');
      if (menu) {menu.open = false; menu.querySelector('summary').focus();}
    };
    syncBottomAccBar();
    try { global.DirectorReview?.schedule(); } catch (e) { console.warn('Góc điều hành',e); }
    if (activeModule === 'smart_scan' && global.SmartScanAccounting) {
      const ssaHost = root.querySelector('#smartScanAccountingRoot');
      if (ssaHost) global.SmartScanAccounting.renderPanel(ssaHost);
    }
  }

  function companyPanel(){
    const id=getActiveWorkspaceId(), companies=listWorkspaces();
    const count=rows=>rows.filter(r=>r&&!r.voided).length.toLocaleString('vi-VN');
    return `<section id="apCompanyPanel" hidden aria-label="Quản lý công ty và dữ liệu">
      <div class="ap-co-line"><strong>Quản lý công ty &amp; dữ liệu</strong>
        <button type="button" class="btn-secondary" data-co-close aria-label="Đóng quản lý công ty">×</button></div>
      <label for="apCompanyChoice">Hồ sơ đang mở · Kỳ ${esc(state.periodLabel)}</label>
      <div class="ap-co-line">
        <select id="apCompanyChoice" class="ap-acc-input">${companies.map(w=>`<option value="${esc(w.id)}" ${w.id===id?'selected':''}>${esc(w.name)}</option>`).join('')}</select>
        <button type="button" class="btn-secondary" data-co-link="ws-add">+ Công ty</button>
      </div>
      <div class="ap-co-totals"><span>Bút toán <b>${count(state.journalEntries)}</b></span><span>Chứng từ <b>${count(state.vouchers)}</b></span></div>
      <small>Toàn bộ các kỳ của hồ sơ, trừ mục đã hủy.</small>
      <div class="ap-co-actions">
        <button type="button" class="btn-primary" data-co-file="gl">Nhập GL</button>
        <button type="button" class="btn-secondary" data-co-link="export-csv">Xuất nhật ký</button>
        <button type="button" class="btn-secondary" data-co-link="import-json-btn">Nhập JSON</button>
        <button type="button" class="btn-secondary" data-co-link="export-json">Xuất JSON</button>
        <button type="button" class="btn-secondary" data-co-link="auto-backup">Sao lưu ngay</button>
        <button type="button" class="btn-secondary" data-co-link="restore-auto-backup">Khôi phục</button>
        <button type="button" class="btn-secondary" data-co-file="scan">Quét GL và xuất CSV · không ghi sổ</button>
      </div>
      <input type="file" hidden data-co-input="gl" accept=".csv,.tsv,.txt">
      <input type="file" hidden data-co-input="scan" accept=".csv,.tsv,.txt">
    </section>`;
  }

  function bindCompanyPanel(root){
    const panel=root.querySelector('#apCompanyPanel'),trigger=root.querySelector('#apCompanyToggle');
    if(!panel||!trigger)return;
    function toggle(open){
      panel.hidden=!open;
      trigger.setAttribute('aria-expanded',String(open));
      if(!open)trigger.focus();
      else for(const d of root.querySelectorAll('.ap-menu[open]'))d.open=false;
    }
    trigger.onclick=()=>toggle(panel.hidden);
    panel.querySelector('[data-co-close]').onclick=()=>toggle(false);
    trigger.onkeydown=panel.onkeydown=e=>{if(e.key==='Escape'&&!panel.hidden)toggle(false);};
    panel.querySelector('#apCompanyChoice').onchange=function(){
      const res=switchWorkspace(this.value);
      if(!res.ok)this.value=getActiveWorkspaceId();
      notify(res.ok?'Đã chuyển sang hồ sơ: '+res.workspace.name:res.error,res.ok?'success':'error');
    };
    for(const b of panel.querySelectorAll('[data-co-link]')){
      b.onclick=()=>root.querySelector('[data-acc-act="'+b.dataset.coLink+'"]')?.click();
    }
    for(const b of panel.querySelectorAll('[data-co-file]')){
      const input=panel.querySelector('[data-co-input="'+b.dataset.coFile+'"]');
      b.onclick=()=>input.click();
      input.onchange=()=>{if(input.isConnected)(b.dataset.coFile==='scan'?scanJournalFile:importBulkJournalFile)(input);};
    }
  }

  function bindEvents(root) {
    bindCompanyPanel(root);
    bindReportTrace(root);
    root.querySelectorAll('[data-book-step]').forEach(b=>b.onclick=()=>{
      if(b.isConnected&&!b.disabled){ledgerPage=Math.max(0,ledgerPage+Number(b.dataset.bookStep));render();}
    });
    const readers = {apImportBank:importBankStatementFile, apImportInv:importBulkInvoicesFile, apImportJe:importBulkJournalFile, apScanGl:scanJournalFile};
    root.querySelectorAll('input[type=file][data-ap-chg]').forEach(input => {
      const read = readers[input.dataset.apChg];
      if (read) input.onchange = () => read(input);
    });
    const regSel = root.querySelector('#accRegimeSelect');
    if (regSel) {
      regSel.onchange = function () {
        if (this.value === state.regime) return;
        const ok = typeof global.confirm === 'function' ? global.confirm('Đổi chế độ kế toán? TK mặc định của chế độ mới sẽ được BỔ SUNG; TK và số dư hiện có được giữ nguyên. Lưu ý: tên TK 6421/6422 khác nhau giữa TT99 và TT133 — hãy rà soát lại.') : true;
        if (!ok) { this.value = state.regime; return; }
        createAutoBackup('Trước khi đổi chế độ kế toán');
        const prevRegime = state.regime;
        const prevAccounts = state.accounts.slice();
        const prevLogsLen = (state.logs || []).length;
        state.regime = this.value;
        const haveCodes = new Set(state.accounts.map((a) => a.code));
        seedAccountsForRegime(this.value).forEach((a) => { if (!haveCodes.has(a.code)) state.accounts.push(a); });
        state.accounts.sort((a, b) => String(a.code).localeCompare(String(b.code)));
        addAccLog('Đổi chế độ kế toán', REGIMES[this.value].label);
        if (!saveState()) {
          state.regime = prevRegime;
          state.accounts = prevAccounts;
          if (Array.isArray(state.logs)) state.logs.length = prevLogsLen;
          this.value = prevRegime;
          notify('Không lưu được chế độ kế toán mới (bộ nhớ đầy). Đã hoàn tác.', 'err');
          return;
        }
        render();
      };
    }
    const sInp = root.querySelector('#accSearchInput');
    const sDrop = root.querySelector('#accSearchDropdown');
    const updateAccDrop = (qRaw) => {
      if (!sDrop) return;
      const q = String(qRaw || '').trim().toLowerCase();
      if (!q) { sDrop.style.display = 'none'; sDrop.innerHTML = ''; return; }
      const hits = [];
      MODULES.forEach((m) => {
        if ((m.title + ' ' + m.sub).toLowerCase().includes(q)) {
          hits.push({ mod: m.id, badge: 'Phân hệ', title: `${m.ico} ${m.title}`, sub: m.sub });
        }
      });
      (state && Array.isArray(state.accounts) ? state.accounts : []).forEach((a) => {
        if (hits.length >= 12) return;
        if ((String(a.code || '') + ' ' + String(a.name || '')).toLowerCase().includes(q)) {
          hits.push({ mod: 'coa', badge: 'TK', title: `${a.code} — ${a.name}`, sub: 'Hệ thống tài khoản (CoA)' });
        }
      });
      (state && Array.isArray(state.vouchers) ? state.vouchers : []).forEach((v) => {
        if (hits.length >= 16) return;
        if ((String(v.docNo || '') + ' ' + String(v.party || '') + ' ' + String(v.desc || '')).toLowerCase().includes(q)) {
          hits.push({ mod: 'vouchers', badge: 'CT', title: `${v.docNo || 'Chứng từ'} • ${v.party || ''}`, sub: v.desc || v.type || '' });
        }
      });
      if (!hits.length) {
        sDrop.innerHTML = '<div style="padding:10px 12px;font-size:12.5px;color:#94a3b8;">Không tìm thấy phân hệ, tài khoản hoặc chứng từ phù hợp.</div>';
      } else {
        sDrop.innerHTML = hits.slice(0, 10).map((h) => `<button type="button" class="ap-sd-item" data-jump-mod="${esc(h.mod)}" style="display:flex;align-items:center;gap:8px;width:100%;text-align:left;padding:9px 12px;background:transparent;border:0;border-bottom:1px solid rgba(148,163,184,.12);color:#e2e8f0;cursor:pointer;font-size:12.5px;">
          <span style="font-size:10.5px;padding:2px 6px;border-radius:6px;background:rgba(147,197,253,.14);color:#93c5fd;flex-shrink:0;">${esc(h.badge)}</span>
          <span style="min-width:0;flex:1;"><strong style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(h.title)}</strong><small style="color:#94a3b8;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(h.sub)}</small></span>
        </button>`).join('');
      }
      sDrop.style.display = 'block';
      sDrop.querySelectorAll('.ap-sd-item').forEach((b) => {
        b.onclick = () => {
          searchQuery = '';
          activeModule = b.getAttribute('data-jump-mod') || 'overview';
          sDrop.style.display = 'none';
          render();
        };
      });
    };
    if (sInp) {
      sInp.oninput = function () {
        searchQuery = this.value;
        updateAccDrop(searchQuery);
      };
      sInp.onfocus = function () { if (this.value && this.value.trim()) updateAccDrop(this.value); };
    }
    const aiInput = root.querySelector('#accAiChatInput');
    if (aiInput) {
      aiInput.onkeydown = function (ev) {
        if (ev.key === 'Enter' && !ev.shiftKey) {
          ev.preventDefault();
          const txt = this.value;
          if (txt.trim()) { this.value = ''; sendAccountingAiChat(txt); }
        }
      };
    }
    const wsSel = root.querySelector('#accWorkspaceSelect');
    if (wsSel) {
      wsSel.onchange = function () {
        const res = switchWorkspace(this.value);
        if (res.ok) notify(`Đã chuyển sang hồ sơ: ${res.workspace.name}`, 'success');
        else notify(res.error, 'error');
      };
    }
    const invSel = root.querySelector('#accInvMethod');
    if (invSel) {
      invSel.onchange = function () {
        if(state.invMethodLocked||state.inventoryTxns.some(x=>x.dir==='OUT'&&!x.reversedById)){
          this.value=state.invMethod;
          return notify('Đã có phiếu xuất hoặc phương pháp đã khóa. Giữ nguyên cách tính giá vốn.','warn');
        }
        const previous=state.invMethod,logs=state.logs.slice();
        state.invMethod = this.value;
        addAccLog('Đổi phương pháp tồn kho', this.value);
        if(!saveState()){state.invMethod=previous;state.logs=logs;}
        render();
      };
    }

    root.querySelectorAll('[data-acc-nav]').forEach((btn) => {
      btn.onclick = function () { const mod = this.getAttribute('data-acc-nav'); if (mod === 'export-live-report') { const r = exportLiveSignableReport(); notify(r.ok ? (r.mode === 'window' ? 'Đã mở báo cáo A4 ở tab mới (chọn In hoặc xuất định dạng ngay).' : `Đã tải ${r.filename} — mở bằng Safari để dùng đủ nút.`) : 'Không xuất được báo cáo sống.', r.ok ? 'success' : 'error'); return; } if (!this.isConnected) return;
        searchQuery = '';
        if (openModule(mod)) global.scrollTo({top:0,behavior:'instant'});
      };
    });
    root.querySelectorAll('[data-acc-toggle]').forEach((btn) => {
      btn.onclick = function () {
        const code = this.getAttribute('data-acc-toggle');
        const acc = findAccount(code);
        if (!acc) return;
        const prevActive = acc.active;
        const prevLogsLen = (state.logs || []).length;
        acc.active = acc.active === false ? true : false;
        addAccLog(acc.active ? 'Mở khóa TK' : 'Khóa TK', code);
        if (!saveState()) {
          acc.active = prevActive;
          if (Array.isArray(state.logs)) state.logs.length = prevLogsLen;
          notify('Không lưu được thay đổi trạng thái TK (bộ nhớ đầy). Đã hoàn tác.', 'err');
          return;
        }
        render();
      };
    });
    root.querySelectorAll('[data-acc-void-vc]').forEach((btn) => {
      btn.onclick = function () {
        const id = this.getAttribute('data-acc-void-vc');
        const v = state.vouchers.find((x) => x.id === id);
        if (!v) return;
        const linkedJe = (state.journalEntries || []).find((j) => j.voucherId === v.id && !j.voided && !j.reversedById);
        if (linkedJe) { notify(`Chứng từ ${v.docNo} đã ghi sổ (${linkedJe.code}). Hãy đảo bút toán đó trước, rồi mới hủy chứng từ.`, 'error'); return; }
        const ok = typeof global.confirm === 'function' ? global.confirm(`Hủy lưu vết chứng từ ${v.docNo}? (Không xóa vật lý)`) : true;
        if (!ok) return;
        const prevVoided = v.voided, prevStatus = v.status, prevHistLen = v.history.length, prevLogsLen = (state.logs || []).length;
        v.voided = true;
        v.status = 'Đã hủy';
        v.history.push({ at: new Date().toISOString(), action: 'Hủy lưu vết', note: 'Theo xác nhận người dùng' });
        addAccLog('Hủy chứng từ', v.docNo);
        if (!saveState()) {
          v.voided = prevVoided; v.status = prevStatus; v.history.length = prevHistLen;
          if (Array.isArray(state.logs)) state.logs.length = prevLogsLen;
          notify('Không lưu được hủy chứng từ (bộ nhớ đầy). Đã hoàn tác.', 'err');
          return;
        }
        render();
      };
    });
    root.querySelectorAll('[data-acc-tpl]').forEach((btn) => {
      btn.onclick = function () {
        const t = this.getAttribute('data-acc-tpl');
        const map = {
          sale: ['131', '511', 'Doanh thu bán hàng'],
          buy: ['156', '331', 'Mua hàng nhập kho'],
          cash: ['1111', '131', 'Thu tiền mặt khách hàng'],
          salary: [state.regime === 'TT133_2016' ? '6422' : '6421', '334', 'Chi phí tiền lương phải trả']
        };
        const p = map[t];
        if (!p) return;
        const dEl = root.querySelector('#accJeDebitAcc');
        const cEl = root.querySelector('#accJeCreditAcc');
        const descEl = root.querySelector('#accJeDesc');
        if (dEl) dEl.value = p[0];
        if (cEl) cEl.value = p[1];
        if (descEl && (!descEl.value || Object.values(map).some(row=>row[2] === descEl.value))) descEl.value = p[2];
        descEl?.dispatchEvent(new Event('input',{bubbles:true}));
      };
    });

    root.querySelectorAll('[data-acc-act]').forEach((btn) => {
      btn.onclick = function () {
        if (!this.isConnected || this.disabled) return;
        const act = this.dataset.accAct;
        if (/^r2-/.test(act)) {
          if (root.syncPending) return;
          root.syncPending = true;
          this.disabled = true;
          Promise.resolve().then(() => handleAction(act,root,this)).finally(() => {
            this.disabled = false;
            root.syncPending = false;
          });
          return;
        }
        if (/^(export-|auto-backup$|restore-auto-backup$|toggle-period-lock$|mark-self-reviewed$)/.test(act)) {
          const now = Date.now();
          if (root.lastAction?.key === act && now-root.lastAction.at < 550) return;
          root.lastAction = {key:act,at:now};
        }
        handleAction(act,root,this);
      };
    });
  }

  function saveTaxSetting(key,value,action,detail) {
    const had=Object.hasOwn(state,key),before=state[key],logs=state.logs.slice();
    state[key]=value;
    addAccLog(action,detail);
    if(saveState())return true;
    if(had)state[key]=before;else delete state[key];
    state.logs=logs;
    return false;
  }

  function insertAccountingRow(collection, row, action, detail) {
    const oldRows = state[collection], oldLogs = state.logs;
    state[collection] = collection === 'arApItems' ? [row, ...oldRows] : [...oldRows, row];
    if (collection === 'accounts') state.accounts.sort((a,b) => a.code.localeCompare(b.code));
    state.logs = oldLogs.slice();
    addAccLog(action, detail);
    if (!saveState()) {
      state[collection] = oldRows;
      state.logs = oldLogs;
      return false;
    }
    render();
    return true;
  }

  function handleAction(act, root, btn) {
    if(act.startsWith('review-'))return handleReview(act,btn,root);
    const val = (id) => { const el = root.querySelector('#' + id); return el ? el.value : ''; };
    if (['add-acc','add-arap','add-inv','add-fa','add-pr','post-payroll'].includes(act) && isPeriodLocked(state.periodLabel))
      return notify('Kỳ đã khóa. Không thể thay đổi dữ liệu kế toán.', 'warn');
    if (act === 'add-pr' || act === 'post-payroll') {
      const ids = ['accPrGross','accPrBonus','accPrAllowance','accPrInsAllowance','accPrDeduction','accPrDep'];
      if (ids.some(id => root.querySelector('#'+id)?.validity.badInput || !Number.isSafeInteger(Number(val(id))) ||
        Number(val(id)) < 0 || !isSafeMoneyAmount(val(id))))
        return notify('Kiểm tra lương, phụ cấp, khoản trừ và người phụ thuộc. Cần số nguyên không âm.', 'warn');
    }
    if (act === 'auto-backup') {
      const r = createAutoBackup('Sao lưu thủ công từ Tổng quan');
      notify(r.ok ? 'Đã sao lưu tự động trong máy (' + r.count + '/3 bản).' : r.error, r.ok ? 'success' : 'error');
      if (r.ok) render();
      return;
    }
    if (act === 'cleanup-backups') {
      const wsId = getActiveWorkspaceId();
      const list = listAutoBackups(wsId);
      const logCount = (state && Array.isArray(state.logs)) ? state.logs.length : 0;
      const existing = document.getElementById('accCleanupOverlay');
      if (existing) existing.remove();
      const overlay = document.createElement('div');
      overlay.id = 'accCleanupOverlay';
      overlay.style.cssText = 'position:fixed;inset:0;z-index:9990;background:rgba(4,9,20,.72);display:flex;align-items:center;justify-content:center;padding:14px;';
      const rowsHtml = list.length
        ? list.map((x, i) => {
          let kb = 0;
          try { kb = Math.max(1, Math.round(JSON.stringify(x).length / 1024)); } catch (_) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:part-accounting-pro-13-ui-render-2]', _ && _.message ? _.message : _); }
          return `<label style="display:flex;gap:10px;align-items:flex-start;padding:10px;border:1px solid rgba(148,163,184,.2);border-radius:10px;background:#111c30;cursor:pointer;">
            <input type="checkbox" class="ap-cl-chk" data-kind="auto" data-idx="${i}" data-kb="${kb}" style="margin-top:2px;width:16px;height:16px;" />
            <span style="flex:1;min-width:0;">
              <span style="display:block;font-size:13px;font-weight:600;color:#e2e8f0;">Bản sao lưu #${i + 1}: ${esc(new Date(x.at).toLocaleString('vi-VN'))}</span>
              <span style="display:block;font-size:11.5px;color:#94a3b8;">${esc(x.reason || 'Tự động')} • ~${kb} KB</span>
            </span>
          </label>`;
        }).join('')
        : '<div style="font-size:12.5px;color:#94a3b8;padding:10px;text-align:center;">Chưa có bản sao lưu tự động nào cho hồ sơ này.</div>';
      const logsHtml = logCount > 20
        ? `<label style="display:flex;gap:10px;align-items:flex-start;padding:10px;border:1px solid rgba(148,163,184,.2);border-radius:10px;background:#111c30;cursor:pointer;">
            <input type="checkbox" class="ap-cl-chk" data-kind="trim_logs" data-idx="0" data-kb="${Math.max(1, Math.round((logCount - 20) * 0.2))}" style="margin-top:2px;width:16px;height:16px;" />
            <span style="flex:1;min-width:0;">
              <span style="display:block;font-size:13px;font-weight:600;color:#e2e8f0;">Thu gọn nhật ký cũ</span>
              <span style="display:block;font-size:11.5px;color:#94a3b8;">Xóa ${logCount - 20} dòng cũ, giữ 20 dòng gần nhất</span>
            </span>
          </label>` : '';
      overlay.innerHTML = `<div style="width:100%;max-width:440px;max-height:86vh;display:flex;flex-direction:column;gap:10px;background:#0f1b30;border:1px solid rgba(148,163,184,.28);border-radius:16px;padding:14px;color:#e2e8f0;box-shadow:0 20px 60px rgba(0,0,0,.55);">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
          <strong style="font-size:15px;">🧹 Dọn dẹp file tùy chọn</strong>
          <button type="button" id="apClClose" style="width:32px;height:32px;border-radius:8px;border:1px solid rgba(148,163,184,.25);background:#16243d;color:#e2e8f0;font-size:16px;cursor:pointer;">×</button>
        </div>
        <div style="font-size:12px;color:#94a3b8;line-height:1.4;">Chỉ xóa các mục bạn tích chọn. Chứng từ, bút toán và số dư không bị ảnh hưởng.</div>
        <label style="display:flex;align-items:center;gap:8px;font-size:12.5px;font-weight:600;cursor:pointer;">
          <input type="checkbox" id="apClAll" style="width:15px;height:15px;" /> Chọn tất cả
        </label>
        <div style="display:flex;flex-direction:column;gap:8px;overflow-y:auto;max-height:46vh;">${rowsHtml}${logsHtml}</div>
        <div id="apClSum" style="font-size:12px;color:#93c5fd;">Đã chọn: 0 mục (~0 KB)</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <button type="button" id="apClCancel" class="btn-secondary btn-sm" style="height:40px;">Hủy</button>
          <button type="button" id="apClDel" class="btn-danger-soft btn-sm" style="height:40px;" disabled>Xóa mục đã chọn</button>
        </div>
      </div>`;
      document.body.appendChild(overlay);
      const close = () => overlay.remove();
      const chks = () => Array.from(overlay.querySelectorAll('.ap-cl-chk'));
      const updateSum = () => {
        const sel = chks().filter((c) => c.checked);
        const kb = sel.reduce((s, c) => s + (Number(c.dataset.kb) || 0), 0);
        overlay.querySelector('#apClSum').textContent = `Đã chọn: ${sel.length} mục (~${kb} KB)`;
        overlay.querySelector('#apClDel').disabled = sel.length === 0;
      };
      overlay.querySelector('#apClClose').addEventListener('click', close);
      overlay.querySelector('#apClCancel').addEventListener('click', close);
      overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
      overlay.querySelector('#apClAll').addEventListener('change', (e) => { chks().forEach((c) => { c.checked = e.target.checked; }); updateSum(); });
      chks().forEach((c) => c.addEventListener('change', updateSum));
      overlay.querySelector('#apClDel').addEventListener('click', () => {
        const sel = chks().filter((c) => c.checked);
        if (!sel.length) return;
        if (typeof global.confirm === 'function' && !global.confirm(`Xóa ${sel.length} mục đã chọn? Không thể hoàn tác.`)) return;
        const dropIdx = new Set(sel.filter((c) => c.dataset.kind === 'auto').map((c) => Number(c.dataset.idx)));
        if (dropIdx.size) {
          const ls = getStorage();
          const kept = listAutoBackups(wsId).filter((_, i) => !dropIdx.has(i));
          if (ls) ls.setItem(autoBackupKeyForWorkspace(wsId), JSON.stringify(kept));
        }
        if (sel.some((c) => c.dataset.kind === 'trim_logs') && state && Array.isArray(state.logs) && state.logs.length > 20) {
          const prevLogs = state.logs;
          state.logs = state.logs.slice(0, 20);
          if (!saveState()) {
            state.logs = prevLogs;
            notify('Không lưu được thao tác cắt gọn nhật ký (bộ nhớ đầy).', 'err');
            return;
          }
        }
        notify(`Đã dọn dẹp ${sel.length} mục đã chọn.`, 'success');
        close();
        render();
      });
      return;
    }
    if (act === 'restore-auto-backup') {
      const list = listAutoBackups();
      if (!list.length) return notify('Chưa có bản sao lưu tự động nào.', 'warn');
      const okRestore = typeof global.confirm === 'function' ? global.confirm('Khôi phục bản sao lưu tự động gần nhất (' + list[0].at + ')? Dữ liệu hiện tại sẽ được sao lưu trước.') : true;
      if (!okRestore) return;
      const r = restoreAutoBackup(0);
      if(r?.then)return r.then(res=>{notify(res.ok?'Đã khôi phục '+res.at:res.error,res.ok?'success':'error');});
      notify(r.ok ? 'Đã khôi phục bản sao lưu ' + r.at : r.error, r.ok ? 'success' : 'error');
      if (r.ok) render();
      return;
    }
    if (act === 'mark-self-reviewed') {
      const r = markSelfReviewed('');
      notify(r.ok ? 'Đã đánh dấu Đã tự soát kỳ ' + state.periodLabel : r.error, r.ok ? 'success' : 'error');
      render();
      return;
    }
    if (act === 'open-guide') {
      if (typeof global.switchTab === 'function') global.switchTab('guide');
      else notify('Mở mục Khác → Hướng dẫn sử dụng.', 'info');
      return;
    }
    if (act === 'toggle-period-lock') {
      const ym = state.periodLabel;
      if (isPeriodLocked(ym)) {
        const reason = (typeof global.prompt === 'function') ? global.prompt(`Nhập lý do mở khóa kỳ ${ym}:`) : '';
        const res = unlockPeriod(ym, 'Người dùng', reason || '');
        if (!res.ok) notify(res.error, 'error');
        else { notify(`Đã mở khóa kỳ ${ym} trên máy. Đồng bộ Cloud để cập nhật máy chủ.`, 'success'); render(); }
      } else {
        const check=closingEvidence(ym);
        const list=status=>check.items.filter(x=>x.status===status).map(x=>'• '+x.label+' — '+x.detail).join('\n');
        if(check.failCount){global.alert('Chưa thể khóa '+ym+'\n'+list('fail'));return;}
        const reason=check.warnCount?global.prompt('Giải trình '+check.warnCount+' cảnh báo để khóa '+ym+'\n'+list('warn')):'';
        if(reason===null||(!check.warnCount&&!global.confirm('Khóa kỳ '+ym+' và lưu kết quả kiểm tra?')))return;
        const res = lockPeriod(ym, 'Người dùng',reason);
        if (!res.ok) notify(res.error, 'error');
        else { notify(`Đã khóa kỳ ${ym} trên máy. Đồng bộ Cloud để bảo vệ tệp trên máy chủ.`, 'success'); render(); }
      }
      return;
    }
    if (act === 'reverse-je') {
      const jeId = btn && btn.dataset ? btn.dataset.jeId : '';
      const reason = (typeof global.prompt === 'function') ? global.prompt('Nhập lý do đảo bút toán (Storno):') : '';
      const res = reverseJournalEntry(jeId, reason || '', 'Người dùng', todayISO());
      if (!res.ok) notify(res.error, 'error');
      else { notify(`Đã tạo bút toán đảo ${res.reversal.code}`, 'success'); render(); }
      return;
    }
    if(act==='auto-journal'){
      if(!global.journalAutoEnabled?.()&&!global.confirm('Tự động đẩy và kéo dữ liệu Cloud của tài khoản này, gồm các hồ sơ trên máy, khi lưu sổ lớn và khi có mạng lại?'))return;
      global.toggleJournalAuto?.();render();return;
    }
    if(act==='sync-journal')return global.runJournalSync?.();
    if (act === 'r2-push') {
      notify('Đang đẩy dữ liệu kế toán lên Cloud…', 'info');
      return syncAccountingToR2().then((r) => notify(r.ok ? 'Đã đẩy lên Cloud (' + r.bytes + ' bytes).' : r.error, r.ok ? 'success' : 'error'))
        .catch((e) => notify('Lỗi đẩy R2: ' + (e && e.message), 'error'));
    }
    if (act === 'r2-pull') {
      const okPull = typeof global.confirm === 'function' ? global.confirm('Kéo dữ liệu từ Cloud sẽ THAY THẾ dữ liệu kế toán hiện tại (bản hiện tại được sao lưu dự phòng trong máy). Tiếp tục?') : true;
      if (!okPull) return;
      notify('Đang kéo dữ liệu từ Cloud…', 'info');
      return restoreAccountingFromR2({choose:true}).then((r) => { notify(r.ok ? 'Đã khôi phục từ Cloud: ' + r.accounts + ' TK, ' + r.vouchers + ' chứng từ.' : r.error, r.ok ? 'success' : 'error'); if (r.ok) render(); })
        .catch((e) => notify('Lỗi kéo R2: ' + (e && e.message), 'error'));
    }
    if (act === 'change-period') {
      const ym = val('accPeriodPicker');
      const r = setActivePeriod(ym);
      notify(r.ok ? `Đã chuyển sang kỳ ${r.period}` : r.error, r.ok ? 'success' : 'error');
      if (r.ok) render();
      return;
    }
    if (act === 'import-json-btn') {
      const inp = root.querySelector('#accImportJsonInput');
      if (inp) {
        inp.value = '';
        inp.onchange = function () {
          const f = inp.files && inp.files[0];
          if (!f) return;
          const reader = new FileReader();
          reader.onload = async function () {
            const r = await importJsonBackup(String(reader.result || ''));
            notify(r.ok ? `Đã khôi phục ${r.accounts} TK, ${r.journalEntries} bút toán` : r.error, r.ok ? 'success' : 'error');
            if (r.ok) render();
          };
          reader.readAsText(f, 'utf-8');
        };
        inp.click();
      }
      return;
    }
    if (act === 'tpl-sale-vat' || act === 'tpl-buy-vat') {
      const isSale = act === 'tpl-sale-vat';
      const amtStr = typeof global.prompt === 'function' ? global.prompt(isSale ? 'Tổng tiền BÁN (gồm VAT, VNĐ):' : 'Tổng tiền MUA (gồm VAT, VNĐ):', '11000000') : '';
      if (!amtStr) return;
      const vatStr = typeof global.prompt === 'function' ? global.prompt('Thuế suất GTGT (%):', '10') : '10';
      if (vatStr === null) return;
      const discStr = typeof global.prompt === 'function' ? global.prompt('Chiết khấu / giảm giá trước VAT (VNĐ):', '0') : '0';
      if (discStr === null) return;
      const paidStr = typeof global.prompt === 'function' ? global.prompt(isSale ? 'Khách trả ngay (VNĐ):' : 'Trả ngay NCC (VNĐ):', '0') : '0';
      if (paidStr === null) return;
      const opts = { amount: parseMoneyVN(amtStr), vatRate: Number(vatStr.replace(',', '.')), discount: parseMoneyVN(discStr), paidNow: parseMoneyVN(paidStr), isGross: true };
      if (!/^\d+(?:\.\d{1,2})?$/.test(vatStr.trim().replace(',', '.')) || !Number.isFinite(opts.vatRate) || opts.vatRate < 0 || opts.vatRate > 100 ||
          ![opts.amount,opts.discount,opts.paidNow].every(n=>Number.isSafeInteger(n)&&n>=0&&isSafeMoneyAmount(n)) || opts.amount<=0)
        return notify('Kiểm tra số tiền, thuế suất, chiết khấu và thanh toán.', 'warn');
      const built = isSale ? buildSaleJournalLines(opts) : buildPurchaseJournalLines(opts);
      if (built.discountCapped || built.paidNow !== opts.paidNow)
        return notify('Chiết khấu hoặc thanh toán vượt số tiền cho phép.', 'warn');
      const dt = val('accJeDate') || todayISO();
      const desc = val('accJeDesc').trim() || (isSale ? `Bán hàng tách VAT ${opts.vatRate}%` : `Mua hàng tách VAT ${opts.vatRate}%`);
      const res = postJournalEntry({ date: dt, desc, lines: built.lines });
      notify(res.ok ? `Đã ghi sổ ${res.entry.code} (${built.lines.length} dòng tách VAT)` : (res.errors || []).join(' | '), res.ok ? 'success' : 'error');
      if (res.ok) { journalDraft=null; render(); }
      return;
    }
    if (act === 'inv-txn') {
      const scanVoucherId=val('accTxScan'),kind=val('accTxDir'),date=val('accTxDate');
      const qty=Number(val('accTxQty')),unitCost=Number(val('accTxCost')),itemCode=val('accTxCode').trim();
      const pending=pendingStockLinks().filter(x=>x.kind===kind&&x.j.date===date);
      if(!scanVoucherId&&pending.some(x=>kind==='OUT'||x.v.amountExVat===Math.round(qty*unitCost))&&
         !global.confirm('Có hóa đơn Smart Scan cùng ngày chưa ghép kho. Ghi phiếu độc lập sẽ tạo bút toán mới. Xác nhận đây là giao dịch khác?'))return;
      let account;
      if(scanVoucherId){
        const match=pending.find(x=>x.v.id===scanVoucherId);
        if(!match)return notify('Ngày hoặc chiều nhập/xuất khác hóa đơn.','error');
        if(match.v.stockLines?.length>1){
          const fallback=kind==='OUT'?global.prompt('TK xuất cho mặt hàng chưa có tài khoản kho. Để trống nếu đã khai báo từng mã.'):'';
          if(fallback===null)return;
          const batch=recordStockBatch(scanVoucherId,fallback,m=>global.confirm(m));
          notify(batch.ok?'Đã ghi '+batch.count+' mặt hàng · '+fmt(batch.sum):batch.error,batch.ok?'success':'warn');
          if(batch.ok)render();
          return;
        }
        if(kind==='OUT'){
          account=global.prompt('Nhập TK kho xuất đối ứng 632 theo sổ chi tiết (152, 153 hoặc 156).');
          if(!account)return;
        }
        if(!global.confirm('Xác nhận đã kiểm tra toàn bộ phiếu kho cho HĐ '+match.v.docNo+' · '+match.v.party+' · '+date+' · '+itemCode+' × '+qty+'? '+(kind==='IN'?'Chỉ cập nhật kho, không ghi trùng bút toán mua.':'Ghi giá vốn theo sổ kho, không dùng giá bán.')))return;
      }
      const r=recordInventoryTxn({itemCode,kind,qty,unitCost,date,scanVoucherId,account});
      notify(r.ok ? `Đã ghi ${r.txn.dir} ${r.txn.qty} ${r.txn.itemCode}` : r.error, r.ok ? 'success' : 'error');
      if (r.ok) render();
      return;
    }
    if (act === 'post-cost-transfer') {
      const r = postCostingTransfer({ date: state.periodEnd || lastDayOfMonth(state.periodLabel), finishedCost: Number(val('accCostTransferAmt')) || 0, targetAcc: val('accCostTransferTarget') || '155' });
      notify(r.ok ? `Đã kết chuyển: sang 154 (${fmt(r.transferredTo154)})` + (r.transferredOut154 > 0 ? ` • sang ${r.targetAcc} (${fmt(r.transferredOut154)})` : '') : r.error, r.ok ? 'success' : 'error');
      if (r.ok) render();
      return;
    }
    if (act === 'post-dep') {
      const r = postMonthlyDepreciation(state.periodEnd || lastDayOfMonth(state.periodLabel));
      notify(r.ok ? `Đã ghi khấu hao tháng (${r.entry.code})` : (r.error || (r.errors || []).join(' | ')), r.ok ? 'success' : 'error');
      if (r.ok) render();
      return;
    }
    if (act === 'post-payroll') {
      const gross = Number(val('accPrGross')) || 0;
      const dep = Number(val('accPrDep')) || 0;
      const bonus = Number(val('accPrBonus')) || 0;
      const allRows = state.payrollRows || [];
      const rows = allRows.filter((x) => x && !x.postedAt && (!x.periodLabel || x.periodLabel === state.periodLabel));
      const uiDed = Math.max(0, Number(val('accPrDeduction')) || 0);
      const uiAllow = Math.max(0, Number(val('accPrAllowance')) || 0);
      const uiInsAllow = Math.max(0, Number(val('accPrInsAllowance')) || 0);
      if (rows.length && (gross > 0 || dep > 0 || val('accPrName').trim() || uiDed > 0 || bonus > 0 || uiAllow > 0 || uiInsAllow > 0)) return notify('Có thông tin lương chưa được thêm vào bảng lương. Hãy bấm "Tính & Thêm vào bảng lương" trước, hoặc xóa về 0 để ghi các dòng đã có.', 'warn');
      if (!rows.length && allRows.some((x) => x && !x.postedAt && x.periodLabel && x.periodLabel !== state.periodLabel)) return notify('Bảng lương có dòng thuộc kỳ khác chưa ghi. Hãy chuyển về đúng kỳ của dòng lương trước khi ghi sổ.', 'warn');
      const agg = rows.length ? rows.reduce((a, x) => {
        a.totalIncome += Number(x.totalIncome) || 0; a.orgIns += Number(x.orgIns) || 0; a.empIns += Number(x.empIns) || 0; a.pit += Number(x.pit) || 0;
        ['bhxh', 'bhyt', 'bhtn'].forEach((k) => { a.empInsBreakdown[k] += Number(x.empInsBreakdown && x.empInsBreakdown[k]) || 0; a.orgInsBreakdown[k] += Number(x.orgInsBreakdown && x.orgInsBreakdown[k]) || 0; });
        if ((Number(x.deduction) || 0) > 0) a.deductions.push({ account: String(x.deductionAcc || '3388'), amount: Number(x.deduction) });
        const expAcc = String(x.expenseAcc || (state.regime === 'TT133_2016' ? '6422' : '6421'));
        const expAmt = Math.round((Number(x.totalIncome) || 0) + (Number(x.orgIns) || 0));
        const found = a.expenseAllocations.find((e) => e.account === expAcc);
        if (found) found.amount += expAmt; else a.expenseAllocations.push({ account: expAcc, amount: expAmt });
        return a;
      }, { totalIncome: 0, deductions: [], orgIns: 0, empIns: 0, pit: 0, empInsBreakdown: { bhxh: 0, bhyt: 0, bhtn: 0 }, orgInsBreakdown: { bhxh: 0, bhyt: 0, bhtn: 0 }, expenseAllocations: [] }) : null;
      const hasBreakdown = rows.length && rows.every((x) => x.empInsBreakdown && x.orgInsBreakdown);
      if (agg && !hasBreakdown) { delete agg.empInsBreakdown; delete agg.orgInsBreakdown; }
      const totalDed = agg && agg.deductions ? agg.deductions.reduce((s, x) => s + (Number(x.amount) || 0), 0) : uiDed;
      const directAgg = { allowance: uiAllow, insurableAllowance: uiInsAllow, deductions: uiDed > 0 ? [{ account: val('accPrDeductionAcc') || '3388', amount: uiDed }] : [], expenseAcc: val('accPrExpenseAcc') || (state.regime === 'TT133_2016' ? '6422' : '6421') };
      const r = postPayrollEntry(state.periodEnd || lastDayOfMonth(state.periodLabel), gross, dep, bonus, totalDed, agg && agg.totalIncome > 0 ? agg : directAgg, rows);
      notify(r.ok ? `Đã ghi bút toán lương & BH (${r.entry.code})` : (r.error || (r.errors || []).join(' | ')), r.ok ? 'success' : 'error');
      if (r.ok) render();
      return;
    }
    if (act === 'arap-pay') {
      const id = btn.getAttribute('data-id');
      const it = (state.arApItems || []).find((x) => x && x.id === id);
      if (!it) return;
      const remain = Math.max(0, (Number(it.amount) || 0) - (Number(it.paid) || 0));
      const paidStr = typeof global.prompt === 'function' ? global.prompt(`Tổng số tiền ĐÃ thanh toán cho ${it.party} (tối đa ${fmt(it.amount)}, còn lại ${fmt(remain)}):`, String(it.paid || 0)) : '';
      if (paidStr === null || paidStr === '') return;
      const accStr = typeof global.prompt === 'function' ? global.prompt('Thu/chi qua TK nào? Nhập 111 (tiền mặt) hoặc 112 (ngân hàng):', '112') : '112';
      if (accStr === null) return;
      const dateStr = typeof global.prompt === 'function' ? global.prompt('Ngày thanh toán (YYYY-MM-DD, để trống = hôm nay):', paymentToday()) : paymentToday();
      if (dateStr === null) return;
      const r = updateArApPayment(id, parseMoneyVN(paidStr), String(accStr).trim(), String(dateStr || '').trim() || undefined);
      notify(r.ok ? 'Đã cập nhật thanh toán công nợ' : r.error, r.ok ? 'success' : 'error');
      if (r.ok) render();
      return;
    }
    if (act === 'arap-del') {
      const id = btn.getAttribute('data-id');
      const r = deleteArApItem(id);
      notify(r.ok ? 'Đã xóa khoản công nợ' : r.error, r.ok ? 'success' : 'error');
      if (r.ok) render();
      return;
    }
    if (act === 'export-json') return exportJsonBackup();
    if (act === 'export-csv') return exportLedgerCsv();
    if (act === 'export-vat-in') return exportVatScheduleCsv('IN');
    if (act === 'export-vat-out') return exportVatScheduleCsv('OUT');
    if (act === 'add-acc') {
      const code = val('accNewCode').trim();
      const name = val('accNewName').trim();
      if (!/^\d{3,6}$/.test(code) || !name) return notify('Mã TK phải gồm 3–6 chữ số và có tên.', 'warn');
      if (findAccount(code)) return notify('Mã tài khoản đã tồn tại.', 'warn');
      const openD = Number(val('accNewOpenD')) || 0, openC = Number(val('accNewOpenC')) || 0;
      if ((openD||openC)&&state.lockedPeriods?.length)return notify('Không đổi số dư đầu khi còn kỳ khóa.', 'warn');
      if (openD < 0 || openC < 0) return notify('Số dư đầu kỳ không được âm.', 'warn');
      if (openD > 0 && openC > 0) return notify('Một TK chỉ ghi số dư đầu kỳ một bên Nợ hoặc Có.', 'warn');
      const parentWithData = state.accounts.find((a) => a && code.startsWith(a.code) && a.code !== code && ((Number(a.openD) || 0) > 0 || (Number(a.openC) || 0) > 0));
      if ((openD || openC) && state.accounts.some(a => a.code.startsWith(code)))
        return notify('Chỉ nhập số dư vào tài khoản chi tiết.', 'warn');
      if (state.journalEntries.some(j => isPostedJE(j) && j.lines.some(l => code.startsWith(l.account) && code !== l.account)))
        return notify('Tài khoản cha đã có phát sinh. Cần chuyển số liệu trước khi mở tài khoản chi tiết.', 'warn');
      if (parentWithData) return notify(`TK tổng hợp ${parentWithData.code} đang có số dư đầu kỳ. Hãy chuyển số dư sang TK chi tiết trước để tránh cộng trùng.`, 'warn');
      if (!insertAccountingRow('accounts', { code, name, group: code[0], level: code.length >= 4 ? 2 : 1, nature: (code[0] === '1' || code[0] === '2' || code[0] === '6' || code[0] === '8') ? 'D' : 'C', active: true, openD, openC }, 'Thêm TK', `${code} — ${name}`)) return; notify('Đã thêm tài khoản ' + code, 'success');
    } else if (act === 'add-vc') {
      const res = addVoucher({
        type: val('accVcType'), docNo: val('accVcNo'), docDate: val('accVcDate'),
        series: val('accVcSeries'), rejectDuplicate: true, paymentMethod: val('accVcPayment'), party: val('accVcParty'), amount: val('accVcAmount'), vatIncluded:true, vatRate: val('accVcVat'),
        debitAcc: val('accVcDebit'), creditAcc: val('accVcCredit'), desc: val('accVcDesc')
      });
      if (!res.ok) {
        const msg = root.querySelector('#accVcMsg');
        if (msg) msg.innerHTML = `<div class="ap-acc-note err">${res.errors.map(esc).join('<br/>')}</div>`;
        return;
      }
      render();
      if (res.warnings.length) notify('Đã lưu kèm cảnh báo: ' + res.warnings[0], 'warn');
      else notify('Đã lưu chứng từ ' + res.voucher.docNo, 'success');
    } else if (act === 'preview-je' || act === 'post-je') {
      const entry = {
        date: val('accJeDate'), desc: val('accJeDesc'),
        lines: [
          { account: val('accJeDebitAcc'), debit: Number(val('accJeDebitAmt')) || 0, credit: 0 },
          { account: val('accJeCreditAcc'), debit: 0, credit: Number(val('accJeCreditAmt')) || 0 }
        ]
      };
      const box = root.querySelector('#accJeMsg');
      if (act === 'preview-je') {
        const v = validateJournalEntry(entry);
        if (box) box.innerHTML = `<div class="ap-acc-note ${v.ok ? 'ok' : 'err'}">${v.ok ? `Hợp lệ: Tổng Nợ = Tổng Có = ${fmt(v.totalDebit)}.` : v.errors.map(esc).join('<br/>')}${v.warnings.length ? '<br/><em>' + v.warnings.map(esc).join(' | ') + '</em>' : ''}</div>`;
      } else {
        const res = postJournalEntry(entry);
        if (!res.ok) {
          if (box) box.innerHTML = `<div class="ap-acc-note err">${res.errors.map(esc).join('<br/>')}</div>`;
          return;
        }
        journalDraft = null;
        render();
        notify('Đã ghi sổ ' + res.entry.code, 'success');
      }
    } else if (act === 'recon-bank') {
      const lines = val('accBankPaste').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const rows = lines.map((l) => {
        const p = l.split('|').map((x) => x.trim());
        let d = p[0] || '';
        const dm = d.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
        if (dm) d = dm[3] + '-' + dm[2].padStart(2, '0') + '-' + dm[1].padStart(2, '0');
        return { date: d, amount: parseMoneyVN(p[1]), desc: p[2] || '', ref:p.length===4?p[3]:'' };
      });
      const res = reconcileBank(rows,{preview:true});
      const box = root.querySelector('#accBankResult');
      if (box) {
        box.innerHTML = `<div class="ap-acc-note info">Khớp ngày, tiền, mã và nội dung: <strong>${res.exact.length}</strong> • Cần xác nhận (≤3 ngày): <strong>${res.partial.length}</strong> • Nhiều ứng viên: <strong>${res.ambiguous.length}</strong> • NH chưa khớp: <strong>${res.bankOnly.length-res.ambiguous.length}</strong> • Dòng sổ chưa xác nhận: <strong>${res.ledgerOnly.length}</strong> • Nghi trùng: <strong>${res.dupBank.length}</strong> • Dòng sao kê không hợp lệ: <strong>${(res.invalidRows || []).length}</strong>.</div>${res.partial.slice(0,30).map(x=>`<p>${esc(x.reason)} · ${esc(x.bank.date)} · ${fmt(Number(x.bank.amount))}<br>Sao kê · ${esc(x.bank.desc||'Thiếu nội dung')}<br>Sổ · ${esc(x.ledger.code)} · ${esc(x.ledger.desc)}</p>`).join('')}`;
      }
    } else if (act === 'add-arap') {
      const party = val('accArParty').trim();
      const amount = Number(val('accArAmount')) || 0;
      const paid = Number(val('accArPaid')) || 0;
      if (!party || amount <= 0) return notify('Nhập đủ đối tượng và số tiền > 0.', 'warn');
      if (paid < 0 || paid > amount) return notify('Đã thanh toán phải từ 0 đến số tiền công nợ; trả thừa ghi riêng khoản trả trước.', 'warn');
      if (!isValidIsoDate(val('accArDue'))) return notify('Ngày đến hạn không hợp lệ.', 'warn');
      if (!insertAccountingRow('arApItems', { id: uid('ap'), kind: val('accArKind'), party, amount, paid, dueDate: val('accArDue'), docNo: val('accArDoc').trim() }, 'Thêm công nợ', `${party}: ${fmt(amount)}`)) return;
    } else if (act === 'add-inv') {
      const code = val('accInvCode').trim(), name = val('accInvName').trim();
      if (!code || !name) return notify('Nhập mã và tên vật tư.', 'warn');
      if (state.inventoryItems.some((x) => String(x.code).toLowerCase() === code.toLowerCase())) return notify('Mã vật tư đã tồn tại.', 'warn');
      const openQty = Number(val('accInvQty')) || 0, openVal = Number(val('accInvVal')) || 0;
      if ((openQty||openVal)&&state.lockedPeriods?.length)return notify('Không đổi tồn đầu khi còn kỳ khóa.', 'warn');
      if (openQty < 0 || openVal < 0) return notify('Số lượng/giá trị đầu kỳ không được âm.', 'warn');
      if (openQty === 0 && openVal !== 0) return notify('Có giá trị đầu kỳ nhưng số lượng = 0 — kiểm tra lại.', 'warn');
      if (!insertAccountingRow('inventoryItems', { id: uid('iv'), code, name, openQty, openVal }, 'Thêm vật tư', `${code} — ${name}`)) return;
    } else if (act === 'add-fa') {
      const code = val('accFaCode').trim(), name = val('accFaName').trim(), cost = Number(val('accFaCost')) || 0;
      const startDate=val('accFaStart');
      if(!isValidIsoDate(startDate)||startDate<state.periodStart||startDate>state.periodEnd)return notify('Chọn ngày bắt đầu sử dụng trong kỳ đang mở.', 'warn');
      if(!Number.isSafeInteger(cost)||!isSafeMoneyAmount(cost))return notify('Nguyên giá phải là số nguyên đồng hợp lệ.', 'warn');
      if (!code || !name || cost <= 0) return notify('Nhập mã, tên TSCĐ và nguyên giá > 0.', 'warn');
      if (state.fixedAssets.some((x) => String(x.code).toLowerCase() === code.toLowerCase())) return notify('Mã TSCĐ đã tồn tại.', 'warn');
      const lifeMonths = Number(val('accFaMonths'));
      if (!Number.isInteger(lifeMonths) || lifeMonths < 1) return notify('Số tháng sử dụng phải là số nguyên >= 1.', 'warn');
      if (!insertAccountingRow('fixedAssets', { id: uid('fa'), code, name, cost, lifeMonths, dept: val('accFaDept').trim(), startDate }, 'Ghi tăng TSCĐ', `${code}: ${fmt(cost)}`)) return;
    } else if (act === 'add-pr') {
      const name = val('accPrName').trim(), gross = Number(val('accPrGross')) || 0;
      if (!name || gross <= 0) return notify('Nhập họ tên và lương Gross > 0.', 'warn');
      const ded = Number(val('accPrDeduction')) || 0;
      if (ded < 0) return notify('Khoản trừ lương không được âm.', 'warn');
      const calc = computePayroll(gross, val('accPrDep'), val('accPrBonus'), ded, state.periodEnd || lastDayOfMonth(state.periodLabel), { allowance: Number(val('accPrAllowance')) || 0, insurableAllowance: Number(val('accPrInsAllowance')) || 0 });
      if (state.periodEnd < '2022-07-01') return notify('Thiếu bảng trần bảo hiểm trước 07/2022.', 'warn');
      if (calc.net < 0) return notify('Thực lĩnh âm — khoản trừ vượt thu nhập sau bảo hiểm và thuế.', 'warn');
      if (!insertAccountingRow('payrollRows', Object.assign({ id: uid('pr'), name, gross, periodLabel: state.periodLabel, expenseAcc: val('accPrExpenseAcc') || (state.regime === 'TT133_2016' ? '6422' : '6421'), deductionAcc: val('accPrDeductionAcc') || '3388', postedAt: '' }, calc), 'Tính lương', `${name}: thực lĩnh ${fmt(calc.net)}`)) return;
    } else if (act === 'calc-cost') {
      const res = computeCosting(val('accCost621'), val('accCost622'), val('accCost627'), val('accCostWipO'), val('accCostWipC'), val('accCostQty'), val('accCostMethod'), { wipCloseQty: val('accCostWipQty'), equivPct: val('accCostEquivPct') });
      const box = root.querySelector('#accCostResult');
      if (box) box.innerHTML = `<div class="ap-acc-note ${res.ok ? 'ok' : 'err'}">${res.warnings && res.warnings.length ? esc(res.warnings.join(' ')) + '<br/>' : ''}Phương pháp: <strong>${esc(res.method)}</strong> • Tổng CP trong kỳ: <strong>${fmt(res.totalCost)}</strong> • Tổng giá thành Z = WIPđk + CP − WIPck = <strong>${fmt(res.totalZ)}</strong> • Giá thành đơn vị: <strong>${fmt(res.unitCost)}</strong>.</div>`;
    } else if (act === 'calc-bep') {
      const res = computeBreakEven(val('accBepFc'), val('accBepP'), val('accBepVc'));
      const box = root.querySelector('#accBepResult');
      if (box) box.innerHTML = res.ok
        ? `<div class="ap-acc-note ok">Lãi gộp đơn vị: <strong>${fmt(res.cm)}</strong> (${res.cmRatio}%) • Sản lượng hòa vốn: <strong>${fmtNum(res.bepQty)}</strong> SP • Doanh thu hòa vốn: <strong>${fmt(res.bepRevenue)}</strong>.</div>`
        : `<div class="ap-acc-note err">${esc(res.note)}</div>`;
    } else if (act === 'ai-send') {
      const inp = root.querySelector('#accAiChatInput');
      const txt = inp ? inp.value : '';
      if (!String(txt || '').trim()) return notify('Nhập câu hỏi trước khi gửi nhé.', 'info');
      if (inp) inp.value = '';
      sendAccountingAiChat(txt);
    } else if (act === 'gl-prev'||act === 'gl-next') {
      glPage+=act==='gl-next'?1:-1;
      render();
    } else if (act === 'ai-ex-filter') {
      const nextFilter=btn.getAttribute('data-ex-sev')||'ALL';
      if(aiExFilter===nextFilter)return;
      aiExFilter=nextFilter;
      render();
    } else if (act === 'ai-export-exceptions') {
      exportExceptionsCsv();
    } else if (act === 'ai-template-invoices') {
      downloadCsvTemplate('invoices');
    } else if (act === 'ai-template-journal') {
      downloadCsvTemplate('journal');
    } else if (act === 'ai-template-bank') {
      downloadCsvTemplate('bank');
    } else if (act === 'wp-create') {
      const res = createWorkingPaper({ area: val('accWpArea'), title: val('accWpTitle'), preparer: val('accWpPreparer') });
      if (!res.ok) return notify(res.error, 'warn');
      render(); notify('Đã lập giấy tờ làm việc (Preparer đã ký).', 'success');
    } else if (act === 'wp-sign-reviewer' || act === 'wp-sign-partner') {
      const role = act === 'wp-sign-reviewer' ? 'reviewer' : 'partner';
      const res = signWorkingPaper(btn.getAttribute('data-id'), role, val('accWpSigner'));
      if (!res.ok) return notify(res.error, 'warn');
      render(); notify('Đã ký soát xét: ' + res.workingPaper.status, 'success');
    } else if (act === 'ai-explain-exceptions') {
      explainPriority();
    } else if (act === 'ai-chip') {
      const q = btn.getAttribute('data-ai-q') || '';
      if (q) sendAccountingAiChat(q);
    } else if (act === 'ai-cancel') {
      aiChatReqSeq++;
      aiChatBusy = false;
      notify('Đã hủy yêu cầu AI đang chờ.', 'info');
      render();
    } else if (act === 'ai-clear') {
      aiChatReqSeq++;
      aiChatHistory = [];
      aiChatBusy = false;
      render();
    } else if (act === 'ai-toggle-mode') {
      aiChatReqSeq++;
      aiChatBusy = false;
      aiUseLocalOnly = !aiUseLocalOnly;
      render();
    } else if (act === 'ai-jump') {
      const mod = btn.getAttribute('data-jump-mod');
      if (mod) openModule(mod);
    } else if (act === 'ai-copy-msg') {
      const idx = Number(btn.getAttribute('data-msg-idx'));
      const m = aiChatHistory[idx];
      if (m && m.text) {
        if (global.navigator && global.navigator.clipboard && global.navigator.clipboard.writeText) {
          global.navigator.clipboard.writeText(m.mode==='live'?'AI trực tiếp · Cần kiểm chứng với hồ sơ gốc\n'+m.text:m.text).then(() => notify('Đã sao chép trả lời AI', 'success')).catch(() => notify('Không sao chép được tự động', 'warn'));
        } else {
          notify('Trình duyệt không hỗ trợ copy tự động', 'info');
        }
      }
    } else if (act === 'ws-add') {
      const name = typeof global.prompt === 'function' ? global.prompt('Nhập tên công ty / hồ sơ kế toán mới:') : '';
      if (!name || !String(name).trim()) return;
      const res = createWorkspace(name);
      if (res.ok) notify(`Đã tạo & chuyển sang hồ sơ: ${res.workspace.name}`, 'success');
      else notify(res.error, 'error');
    } else if (act === 'closing-preview') {
      closingPreviewEntries = buildClosingEntries(state.periodEnd || lastDayOfMonth(state.periodLabel));
      render();
    } else if (act === 'closing-post') {
      const ok = typeof global.confirm === 'function' ? global.confirm('Xác nhận ghi sổ các bút toán kết chuyển cuối kỳ 911 → 421?') : true;
      if (!ok) return;
      const res = postClosingEntries(state.periodEnd || lastDayOfMonth(state.periodLabel));
      notify(res.ok ? `Đã kết chuyển ${res.posted} bút toán (LN ròng ${fmt(res.netProfit)}). Bấm "Xuất Báo cáo sống & Ký live" để ký duyệt & lưu hồ sơ.` : (res.error || (res.errors || []).join('; ')), res.ok ? 'success' : 'error');
      render();
    } else if (act === 'export-live-pdf') {
      const res = exportLiveReportPdf();
      notify(res.ok ? `Đã xuất PDF UTF-8: ${res.filename}` : res.error, res.ok ? 'success' : 'error');
    } else if (act === 'export-live-xlsx') {
      const res = exportLiveReportXlsx();
      notify(res.ok ? `Đã xuất Excel chuẩn (.xlsx — ${res.sheets} sheet): ${res.filename}` : res.error, res.ok ? 'success' : 'error');
    } else if (act === 'export-mgmt-letter') {
      const res = exportManagementLetter();
      notify(res.ok ? `Đã xuất Thư quản lý (A4): ${res.filename}` : 'Không xuất được Thư quản lý.', res.ok ? 'success' : 'error');
    } else if (act === 'export-live-report') {
      const res = exportLiveSignableReport();
      notify(res.ok ? (res.mode === 'window' ? 'Đã mở báo cáo sống A4 ở tab mới (chọn In / Xuất / Ký live ngay).' : `Đã tải ${res.filename} — mở bằng Safari để dùng đủ nút.`) : 'Không xuất được báo cáo sống.', res.ok ? 'success' : 'error');
    } else if (act === 'calc-fct') {
      const catEl = document.getElementById('accFctCategory');
      const modeEl = document.getElementById('accFctMode');
      const amtEl = document.getElementById('accFctAmount');
      const outEl = document.getElementById('accFctOut');
      const amtVal = parseMoneyVN(amtEl ? amtEl.value : '0');
      const res = computeFct({ category: catEl ? catEl.value : 'service_saas', priceMode: modeEl ? modeEl.value : 'net', amount: amtVal });
      if (outEl) {
        if(!res.ok){outEl.textContent=res.error;return;}
        outEl.innerHTML = `<div class="ap-acc-note info"><strong>${esc(res.categoryLabel)} (${res.priceMode.toUpperCase()})</strong><br/>`
          + `GTGT nhà thầu (${res.vatPct}%): <strong>${fmt(res.vatTax)}</strong> (cơ sở ${fmt(res.vatBase)})<br/>`
          + `TNDN nhà thầu (${res.citPct}%): <strong>${fmt(res.citTax)}</strong> (cơ sở ${fmt(res.citBase)})<br/>`
          + `Tổng thuế FCT: <strong>${fmt(res.totalFct)}</strong> | Thực trả nhà thầu: <strong>${fmt(res.netToVendor)}</strong> | Tổng chi phí DN: <strong>${fmt(res.grossCost)}</strong><br/>`
          + `<span style="opacity:.8">${esc(res.basis)}</span></div>`;
      }
    } else if (act === 'save-opening-vat') {
      const raw = String((root.querySelector('#accOpeningVat') || {}).value || '').trim();
      if(state.lockedPeriods?.length)return notify('Không đổi số dư VAT đầu khi còn kỳ khóa.', 'warn');
      const n=AuditInput.vnd(raw);
      if(!Number.isSafeInteger(n)||n<0||!isSafeMoneyAmount(n))return notify('Nhập số nguyên đồng không âm. Nhập 0 nếu không có số dư.', 'warn');
      const before=Number(state.openingVatCredit||0);
      if(n===before)return;
      if(!saveTaxSetting('openingVatCredit',n,'Số dư VAT đầu',fmt(before)+' → '+fmt(n)))return;
      render();
    } else if (act === 'save-tax-policy') {
      const revRaw = String((root.querySelector('#accPrevYearRev') || {}).value || '').trim();
      const rateRaw = String((root.querySelector('#accCitRateOverride') || {}).value || '').trim();
      const year=state.periodStart.slice(0,4);
      if(state.lockedPeriods?.some(l=>String(l?.period??l).slice(0,4)===year))
        return notify('Có kỳ đã khóa trong năm '+year+'. Không thể sửa chính sách thuế của năm này.', 'warn');
      const current=state.taxPolicy||{};
      const previous=current.byYear?.[year]??current;
      const tp={};
      if (revRaw === '') {delete tp.prevYearRevenue;delete tp.prevRevenueYear;}
      else {
        const rv = parseMoneyVN(revRaw);
        if (!Number.isSafeInteger(rv) || rv < 0) return notify('Doanh thu năm trước không hợp lệ.', 'warn');
        tp.prevYearRevenue = rv;
        tp.prevRevenueYear=Number(state.periodStart.slice(0,4))-1;
      }
      if (rateRaw === '') {
        tp.citRateOverride = false;
        tp.citRatePct = 20;
      } else {
        const rt = Number(rateRaw.replace(',', '.'));
        if (!/^\d+(?:[.,]\d{1,2})?$/.test(rateRaw) || rt <= 0 || rt > 50) return notify('Thuế suất TNDN ép tay phải trong khoảng 0 < x <= 50%.', 'warn');
        tp.citRatePct = rt;
        tp.citRateOverride = true;
      }
      if(JSON.stringify(current.byYear?.[year])===JSON.stringify(tp))return;
      const next={...current,byYear:{...current.byYear,[year]:tp}};
      if(!saveTaxSetting('taxPolicy',next,'Chính sách thuế TNDN '+year,
        'Doanh thu năm trước '+(previous.prevYearRevenue??'chưa có')+' → '+(tp.prevYearRevenue??'chưa có')+
        ', thuế suất '+(previous.citRateOverride?previous.citRatePct:'tự động')+' → '+(tp.citRateOverride?tp.citRatePct:'tự động')))return;
      render();
      notify('Đã lưu chính sách thuế TNDN.', 'ok');
    } else if (act === 'calc-mat') {
      const fsNow = computeFinancialStatements();
      const bm = fsNow.revenue > 0 ? 'revenue' : (fsNow.assets > 0 ? 'assets' : 'profit');
      const m = computeMateriality(bm, bm === 'profit' ? 5 : 1, 75);
      const box = root.querySelector('#accMatOut');
      if (box && !m.valid) { box.textContent=m.warning; return; }
      if (box) {
        box.innerHTML = `${m.warning ? `<div class="ap-acc-note">${esc(m.warning)}</div>` : ''}<div class="ap-acc-note ok"><strong>📐 Mức trọng yếu kiểm toán (từ BCTC thật):</strong><br/>• Cơ sở: ${esc(m.baseLabel)} = <strong>${fmt(m.base)}</strong> (${m.pct}%)<br/>• Trọng yếu tổng thể (OM): <strong>${fmt(m.overall)}</strong><br/>• Trọng yếu thực hiện (PM ${m.pmRatio}%): <strong>${fmt(m.performance)}</strong><br/>• Sai sót nhỏ không đáng kể (CTT 5%): <strong>${fmt(m.trivial)}</strong></div>`;
      }
    } else if (act === 'gen-ai-brief') {
      const fs = computeFinancialStatements();
      const diags = runDiagnostics();
      const brief = `Tóm tắt Accounting Pro (${state.periodLabel}, chế độ ${REGIMES[state.regime].label}):\n- Tiền & NH: ${fmt(fs.cashTotal)} | Phải thu: ${fmt(fs.ar131)} | Phải trả: ${fmt(fs.ap331)}\n- Doanh thu: ${fmt(fs.revenue)} | Chi phí: ${fmt(fs.expenses)} | LN kỳ: ${fmt(fs.netProfit)}\n- CĐPS cân bằng: ${fs.balancedTB ? 'Có' : 'KHÔNG'}\n- Cảnh báo:\n${diags.map((d) => '  + ' + d.msg).join('\n')}`;
      const box = root.querySelector('#accAiOut');
      if (box) box.innerHTML = `<div class="ap-acc-field"><label>Bản tóm tắt (chỉ gửi AI khi bạn chủ động sao chép/xác nhận)</label><textarea readonly style="min-height:130px;">${esc(brief)}</textarea></div>`;
    } else if (act === 'sync-from-audit') {
      return readAuditVouchers();
    }
  }


