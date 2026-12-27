

    /* -------------------- Helpers -------------------- */
    let coreUidSequence=0;
    function uid(prefix = 'id') {
      return prefix + '_' + Date.now().toString(36) + '_' + (globalThis.crypto?.randomUUID?.() || 'local'+(++coreUidSequence).toString(36));
    }

    function fmtMoney(n) {
      const num = Number(n) || 0;
      return num.toLocaleString('vi-VN') + 'đ';
    }

    function fmtDate(dStr) {
      if (!dStr) return '—';
      const parts = dStr.split('-');
      if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
      return dStr;
    }

    function esc(s) {
      return String(s ?? '').replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
      }[c]));
    }

    function safeImgSrc(src) {
      const s = String(src ?? '').trim();
      if (!s) return '';
      if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(s)) return s;
      if (/^https:\/\/[^\s"'<>]+$/i.test(s)) return esc(s);
      return '';
    }

    function escJs(s) {
      return String(s ?? '')
        .replace(/&/g, '&amp;')
        .replace(/\\/g, '\\\\')
        .replace(/'/g, "\\'")
        .replace(/\r/g, '\\r')
        .replace(/\n/g, '\\n')
        .replace(/\u2028/g, '\\u2028')
        .replace(/\u2029/g, '\\u2029')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    }

    function todayISO() {
      const d = new Date();
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }

    function isOverdue(f) {
      if (!f || !f.due_date) return false;
      if (['Đã đóng', 'Đã khắc phục', 'Hoàn thành'].includes(f.status)) return false;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(f.due_date)) return f.status === 'Quá hạn';
      return f.due_date < todayISO() || f.status === 'Quá hạn';
    }

    function toast(msg, type = 'info') {
      const wrap = document.getElementById('toastWrap');
      const el = document.createElement('div');
      el.className = 'toast ' + (type === 'error' ? 'err' : type === 'success' ? 'ok' : type === 'warn' ? 'warn' : '');
      el.textContent = msg;
      if (wrap.lastElementChild?.textContent === msg && wrap.lastElementChild.className === el.className) return;
      while (wrap.childElementCount >= 3) wrap.firstElementChild.remove();
      wrap.appendChild(el);
      setTimeout(() => {
        el.style.opacity = '0';
        el.style.transition = 'opacity 0.25s';
        setTimeout(() => el.remove(), 260);
      }, 3300);
    }

    function openConfirm(title, message, onOk) {
      document.getElementById('confirmTitle').textContent = title;
      document.getElementById('confirmMessage').textContent = message;
      const btn = document.getElementById('confirmOkBtn');
      btn.onclick = () => {
        btn.onclick = null;
        closeModal('confirmModal');
        if (onOk) onOk();
      };
      document.getElementById('confirmModal').classList.add('open');
    }

    function closeModal(id) {
      document.getElementById(id).classList.remove('open');
    }

    /* -------------------- Safe Storage (Prefs + API Key) -------------------- */
    function loadPrefs() {
      try {
        const raw = localStorage.getItem(LS_PREFS);
        if (raw) APP.prefs = Object.assign(APP.prefs, JSON.parse(raw));
      } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-core-utils]', e && e.message ? e.message : e); }
      // Auto-migrate retired Gemini model IDs stored in old localStorage
      if (APP.prefs.provider === 'gemini' && (APP.prefs.model === 'gemini-2.0-flash' || APP.prefs.model === 'gemini-1.5-pro')) {
        APP.prefs.model = 'gemini-3.8-flash';
        savePrefsLocal();
      }
      if (APP.prefs.provider === 'gemini' && APP.prefs.model === 'custom' && APP.prefs.customModel === 'gemini-2.0-flash') {
        APP.prefs.customModel = 'gemini-3.8-flash';
        savePrefsLocal();
      }
    }
    function savePrefsLocal() {
      try {
        localStorage.setItem(LS_PREFS, JSON.stringify(APP.prefs));
      } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-core-utils]', e && e.message ? e.message : e); }
    }
    /* Bao mat API key: KHONG luu chu thuong trong localStorage.
     * Mac dinh giu trong sessionStorage (xoa khi dong tab).
     * Neu muon luu qua phien, dung AuditProKeyVault (AES-GCM 256-bit + PBKDF2-SHA256). */
    const LS_KEY_VAULT = 'auditpro_key_vault_v1';
    let _memApiKey = '';
    (function _migrateLegacyPlaintextKey() {
      try {
        const legacy = localStorage.getItem(LS_API_KEY);
        if (legacy) {
          sessionStorage.setItem(LS_API_KEY, legacy);
          localStorage.removeItem(LS_API_KEY);
          _memApiKey = legacy;
        } else {
          _memApiKey = sessionStorage.getItem(LS_API_KEY) || '';
        }
      } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-core-utils]', e && e.message ? e.message : e); }
    })();
    function getApiKey() {
      try { return _memApiKey || sessionStorage.getItem(LS_API_KEY) || ''; } catch (e) { return _memApiKey || ''; }
    }
    function setApiKey(k) {
      const val = k ? String(k).trim() : '';
      _memApiKey = val;
      try {
        localStorage.removeItem(LS_API_KEY); // Khong bao gio ghi plaintext vao localStorage
        if (val) sessionStorage.setItem(LS_API_KEY, val);
        else sessionStorage.removeItem(LS_API_KEY);
      } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-core-utils]', e && e.message ? e.message : e); }
      if (typeof updateHeaderStatus === 'function') updateHeaderStatus();
    }
    const AuditProKeyVault = (function () {
      const ITER = 100000;
      const toB64 = (buf) => {
        const b = new Uint8Array(buf);
        let s = '';
        for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
        return btoa(s);
      };
      const fromB64 = (str) => {
        const s = atob(str);
        const b = new Uint8Array(s.length);
        for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
        return b;
      };
      async function deriveKey(passphrase, salt) {
        const enc = new TextEncoder();
        const baseKey = await crypto.subtle.importKey('raw', enc.encode(String(passphrase)), 'PBKDF2', false, ['deriveKey']);
        return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: ITER, hash: 'SHA-256' }, baseKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      }
      async function encryptAndSave(passphrase) {
        if (!passphrase || String(passphrase).length < 6) throw new Error('Mật khẩu kho key tối thiểu 6 ký tự.');
        const salt = crypto.getRandomValues(new Uint8Array(16));
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const key = await deriveKey(passphrase, salt);
        let pool = [];
        try { pool = JSON.parse(sessionStorage.getItem('auditpro_ai_pool_v1') || '[]'); } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-core-utils]', e && e.message ? e.message : e); }
        const payload = JSON.stringify({ apiKey: getApiKey(), pool });
        const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(payload));
        const record = { alg: 'AES-GCM', iter: ITER, salt: toB64(salt), iv: toB64(iv), ct: toB64(ct) };
        localStorage.setItem(LS_KEY_VAULT, JSON.stringify(record));
        localStorage.removeItem(LS_API_KEY);
        localStorage.removeItem('auditpro_ai_pool_v1');
        return true;
      }
      async function unlock(passphrase) {
        const raw = localStorage.getItem(LS_KEY_VAULT);
        if (!raw) return { ok: false, reason: 'EMPTY' };
        const rec = JSON.parse(raw);
        const key = await deriveKey(passphrase, fromB64(rec.salt));
        const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(rec.iv) }, key, fromB64(rec.ct));
        const data = JSON.parse(new TextDecoder().decode(pt));
        if (data.apiKey) setApiKey(data.apiKey);
        if (Array.isArray(data.pool)) {
          try { sessionStorage.setItem('auditpro_ai_pool_v1', JSON.stringify(data.pool)); } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-core-utils]', e && e.message ? e.message : e); }
          localStorage.removeItem('auditpro_ai_pool_v1');
        }
        return { ok: true, hasKey: Boolean(data.apiKey), poolCount: Array.isArray(data.pool) ? data.pool.length : 0 };
      }
      function hasVault() { try { return Boolean(localStorage.getItem(LS_KEY_VAULT)); } catch (e) { return false; } }
      function clearVault() { try { localStorage.removeItem(LS_KEY_VAULT); } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-core-utils]', e && e.message ? e.message : e); } }
      return { encryptAndSave, unlock, hasVault, clearVault };
    })();
    if (typeof window !== 'undefined') window.AuditProKeyVault = AuditProKeyVault;
    function getEffectiveModel() {
      let m = APP.prefs.model === 'custom' ? (APP.prefs.customModel || '').trim() : APP.prefs.model;
      if (APP.prefs.provider === 'gemini' && (m === 'gemini-2.0-flash' || m === 'gemini-1.5-pro')) {
        m = 'gemini-3.8-flash';
      }
      return m;
    }

    function _aiProviderLabel(p) {
      let k = String(p || '').toLowerCase();
      const isCloud = k.startsWith('cloud:');
      if (isCloud) k = k.slice(6);
      let name = p ? String(p) : 'AI';
      if (k === 'anthropic') name = 'Claude';
      else if (k === 'openai') name = 'OpenAI';
      else if (k === 'groq') name = 'Groq';
      else if (k === 'kilo') name = 'Kilo';
      else if (k === 'openrouter') name = 'OpenRouter';
      else if (k === 'gemini') name = 'Gemini';
      return isCloud ? `Cloud ${name}` : name;
    }

    function _hasCloudSessionReady() {
      try {
        const s = (typeof getCloudSession === 'function') ? getCloudSession() : null;
        const c = (typeof getCloudSyncConfig === 'function') ? getCloudSyncConfig() : { url: '' };
        return Boolean(s && s.token && c && c.url && typeof cloudApiFetch === 'function');
      } catch (_) {
        return false;
      }
    }

    function _getEffectiveHeaderAiProvider() {
      if (typeof APP !== 'undefined' && APP._activeAiProvider) return APP._activeAiProvider;
      if (typeof getApiKey === 'function' && getApiKey()) return APP.prefs.provider;
      if (typeof getAiPool === 'function') {
        const first = getAiPool().find((it) => it && (it.key || '').trim() && it.provider);
        if (first) return first.provider;
      }
      if (typeof APP !== 'undefined' && APP._cloudAiStatus && APP._cloudAiStatus.any && Array.isArray(APP._cloudAiStatus.ready) && APP._cloudAiStatus.ready.length) {
        return `cloud:${APP._cloudAiStatus.ready[0]}`;
      }
      return '';
    }

    function _ensureCloudAiStatusChecked() {
      if (typeof APP === 'undefined' || !APP) return;
      if (!_hasCloudSessionReady()) return;
      if (typeof checkCloudAiStatus !== 'function') return;
      const now = Date.now();
      if (APP._cloudAiCheckInFlight) return;
      if (APP._cloudAiStatus && now - (APP._cloudAiStatus.checkedAt || 0) < 60000) return;
      APP._cloudAiCheckInFlight = true;
      Promise.resolve(checkCloudAiStatus()).finally(() => {
        APP._cloudAiCheckInFlight = false;
      });
    }

    function updateHeaderStatus() {
      const pill = document.getElementById('aiStatusPill');
      if (!pill) return;
      const online = navigator.onLine !== false;
      if (!online) {
        pill.innerHTML = '<span class="dot off"></span>Ngoại tuyến';
        return;
      }
      const effProvider = _getEffectiveHeaderAiProvider();
      const hasKey = !!(typeof getApiKey === 'function' && getApiKey()) || !!effProvider;
      const cs = (typeof APP !== 'undefined' && APP) ? APP._cloudAiStatus : null;
      if (hasKey) {
        const pName = _aiProviderLabel(effProvider || APP.prefs.provider);
        const countBadge = (String(effProvider).startsWith('cloud:') && cs && Array.isArray(cs.ready) && cs.ready.length > 1)
          ? ` (${cs.ready.length})`
          : '';
        pill.innerHTML = `<span class="dot"></span>${String(effProvider).startsWith('cloud:') ? '' : 'AI: '}${esc(pName)}${countBadge}`;
        if (cs && Array.isArray(cs.ready) && cs.ready.length) {
          pill.title = 'AI trên Cloudflare sẵn sàng: ' + cs.ready.join(', ');
        }
      } else if (_hasCloudSessionReady()) {
        if (!cs) {
          pill.innerHTML = '<span class="dot"></span>AI Cloud…';
          _ensureCloudAiStatusChecked();
        } else {
          pill.innerHTML = '<span class="dot warn"></span>Chưa có key';
        }
      } else {
        pill.innerHTML = '<span class="dot warn"></span>Chưa có key';
      }
      const settingsBox = document.getElementById('cloudAiSettingsBox');
      if (settingsBox) {
        if (!_hasCloudSessionReady()) {
          settingsBox.className = 'alert alert-warn text-xs';
          settingsBox.textContent = 'Chưa đăng nhập Cloudflare. Đăng nhập ở mục Đồng bộ đám mây bên dưới để dùng AI gắn sẵn.';
        } else if (cs && cs.any && Array.isArray(cs.ready) && cs.ready.length) {
          settingsBox.className = 'alert alert-info text-xs';
          settingsBox.textContent = '✅ Sẵn sàng trên Cloudflare (' + cs.ready.length + ' AI): ' + cs.ready.join(', ') + '. Không cần nhập key trên máy.';
        } else if (cs && cs.ok && !cs.any) {
          settingsBox.className = 'alert alert-warn text-xs';
          settingsBox.textContent = 'Cloudflare chưa có API key nào được bật.';
        } else {
          settingsBox.className = 'alert alert-info text-xs';
          settingsBox.textContent = 'Đang dùng API key bảo mật trên Cloudflare — bấm "Cập nhật trạng thái" để kiểm tra.';
        }
      }
    }

if (typeof window !== 'undefined' && typeof esc === 'function') { window.AuditProEscapeHtml = esc; }
