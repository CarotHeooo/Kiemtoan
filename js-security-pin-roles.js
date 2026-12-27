
    /* -------------------- MODULE 7: PIN LOCK, LOG EXPORT, BACKUP V2 -------------------- */
    async function sha256Hex(str) {
      if (window.crypto && crypto.subtle && window.TextEncoder) {
        const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
        return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
      }
      // Simple fallback hash if Web Crypto unavailable
      let h = 5381;
      for (let i = 0; i < str.length; i++) h = ((h << 5) + h) ^ str.charCodeAt(i);
      return 'fb_' + (h >>> 0).toString(16);
    }

    function renderPhase2Settings() {
      const rEl = document.getElementById('setUserRole');
      if (rEl) rEl.value = APP.prefs.userRole || 'Người thực hiện';
      const sEl = document.getElementById('setSplitThreshold');
      if (sEl) sEl.value = APP.prefs.splitThreshold || 20000000;
      let hasPin = false;
      try { hasPin = !!localStorage.getItem(LS_PIN_HASH); } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-security-pin-roles]', e && e.message ? e.message : e); }
      const currentField=document.getElementById('currentPinField');
      if(currentField)currentField.hidden=!hasPin;
      const ps = document.getElementById('pinStatusText');
      if (ps) ps.textContent = hasPin ? 'Trạng thái: Đang bật khóa PIN (lưu ý: chỉ khóa giao diện, dữ liệu cục bộ chưa mã hóa at-rest — hãy dùng Sao lưu mã hóa AES-GCM).' : 'Trạng thái: Chưa bật khóa PIN (dữ liệu cục bộ chưa mã hóa at-rest).';
    }

    function onRoleChange() {
      APP.prefs.userRole = document.getElementById('setUserRole').value;
      savePrefsLocal();
      updateHeaderRolePill();
      toast('Đã chuyển vai trò: ' + APP.prefs.userRole, 'info');
    }

    const _origSavePrefsSilent = savePrefsSilent;
    savePrefsSilent = function() {
      _origSavePrefsSilent();
      const sEl = document.getElementById('setSplitThreshold');
      if (sEl) APP.prefs.splitThreshold = Math.max(1000000, Number(sEl.value) || 20000000);
      savePrefsLocal();
    };

    const PIN_PBKDF2_ITERS = 100000;

    function _bytesToB64(bytes) {
      let bin = '';
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      return btoa(bin);
    }

    function _b64ToBytes(b64) {
      const bin = atob(String(b64 || ''));
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    }

    function _timingSafeEq(a, b) {
      const sa = String(a || ''), sb = String(b || '');
      let diff = sa.length ^ sb.length;
      const n = Math.max(sa.length, sb.length);
      for (let i = 0; i < n; i++) diff |= (sa.charCodeAt(i) || 0) ^ (sb.charCodeAt(i) || 0);
      return diff === 0;
    }

    async function hashPinPbkdf2(pin, saltBytes, iters) {
      const salt = saltBytes || crypto.getRandomValues(new Uint8Array(16));
      const rounds = Number(iters) || PIN_PBKDF2_ITERS;
      const baseKey = await crypto.subtle.importKey(
        'raw', new TextEncoder().encode(String(pin)), 'PBKDF2', false, ['deriveBits']
      );
      const bits = await crypto.subtle.deriveBits(
        { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, baseKey, 256
      );
      const hashB64 = _bytesToB64(new Uint8Array(bits));
      return `pbkdf2$${rounds}$${_bytesToB64(salt)}$${hashB64}`;
    }

    async function verifyPinHash(pin, saved) {
      const s = String(saved || '');
      if (!s) return { ok: false, legacy: false };
      if (s.startsWith('pbkdf2$')) {
        const parts = s.split('$');
        if (parts.length !== 4) return { ok: false, legacy: false };
        const rounds=Number(parts[1]);
        if(!Number.isSafeInteger(rounds)||rounds<1||rounds>1000000)return {ok:false,legacy:false};
        let salt;
        try{salt=_b64ToBytes(parts[2]);}catch{return {ok:false,legacy:false};}
        if(!salt.length)return {ok:false,legacy:false};
        const computed = await hashPinPbkdf2(pin, salt, rounds);
        return { ok: _timingSafeEq(computed, s), legacy: false };
      }
      // Tương thích ngược với mã PIN SHA-256 cũ
      const legacyHash = await sha256Hex('auditpro_salt_' + pin);
      return { ok: _timingSafeEq(legacyHash, s), legacy: true };
    }

    async function savePinCode() { return changeLocalPin(false); }
    async function removePinCode() { return changeLocalPin(true); }
    let pinChangeBusy=false;
    async function changeLocalPin(remove){
      if(pinChangeBusy)return;
      pinChangeBusy=true;
      const current=document.getElementById('currentPin'),next=document.getElementById('setNewPin');
      try{
        const saved=localStorage.getItem(LS_PIN_HASH);
        const pin=next.value.trim();
        if(!remove&&!/^\d{4,8}$/.test(pin))return toast('PIN mới phải gồm 4 đến 8 chữ số.','warn');
        if(remove&&!saved)return toast('Chưa bật khóa PIN.','info');
        if(saved){
          const lock=_getPinLockState();
          if(lock.lockUntil>Date.now())return toast('Đang tạm khóa. Vui lòng thử lại sau.','warn');
          const input=current?.value.trim()||'';
          if(!input)return toast('Nhập PIN hiện tại để tiếp tục.','warn');
          if(!(await verifyPinHash(input,saved)).ok){
            const fails=(Number(lock.fails)||0)+1;
            _savePinLockState({fails,lockUntil:fails<5?0:Date.now()+1000*Math.min(900,30*2**(fails-5))});
            return toast('Không xác minh được PIN hiện tại.','error');
          }
        }
        const hash=remove?null:await hashPinPbkdf2(pin);
        if(saved!==localStorage.getItem(LS_PIN_HASH))return toast('PIN đã đổi ở cửa sổ khác. Tải lại trước khi tiếp tục.','warn');
        if(remove)localStorage.removeItem(LS_PIN_HASH);
        else localStorage.setItem(LS_PIN_HASH,hash);
        _savePinLockState({fails:0,lockUntil:0});
        next.value='';
        renderPhase2Settings();
        toast(remove?'Đã tắt khóa PIN':'Đã lưu PIN','success');
        try{await addLog('Bảo mật PIN',remove?'Tắt khóa PIN':'Bật hoặc cập nhật PIN');}
        catch{toast('Đã đổi cài đặt nhưng chưa ghi được nhật ký.','warn');}
      }catch{toast('Không thể cập nhật PIN. Kiểm tra bộ nhớ trình duyệt.','error');}
      finally{if(current)current.value='';pinChangeBusy=false;}
    }

    function checkPinOnStart() {
      let hash = '';
      try { hash = localStorage.getItem(LS_PIN_HASH) || ''; } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-security-pin-roles]', e && e.message ? e.message : e); }
      if (hash) document.getElementById('pinOverlay').classList.remove('hidden');
    }

    const LS_PIN_LOCK_STATE = 'auditpro_pin_lock_state_v1';
    function _getPinLockState() {
      try { return JSON.parse(localStorage.getItem(LS_PIN_LOCK_STATE) || '{"fails":0,"lockUntil":0}') || { fails: 0, lockUntil: 0 }; } catch (e) { return { fails: 0, lockUntil: 0 }; }
    }
    function _savePinLockState(st) {
      try { localStorage.setItem(LS_PIN_LOCK_STATE, JSON.stringify(st)); } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-security-pin-roles]', e && e.message ? e.message : e); }
    }
    async function unlockWithPin() {
      const errEl = document.getElementById('pinUnlockErr');
      const now = Date.now();
      const lockSt = _getPinLockState();
      if (lockSt.lockUntil && now < lockSt.lockUntil) {
        const waitSec = Math.ceil((lockSt.lockUntil - now) / 1000);
        if (errEl) errEl.textContent = `Đã nhập sai quá nhiều lần. Vui lòng thử lại sau ${waitSec} giây.`;
        return false;
      }
      const pin = document.getElementById('pinUnlockInput').value.trim();
      let saved = '';
      try { saved = localStorage.getItem(LS_PIN_HASH) || ''; } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-security-pin-roles]', e && e.message ? e.message : e); }
      const res = await verifyPinHash(pin, saved);
      if (res.ok) {
        _savePinLockState({ fails: 0, lockUntil: 0 });
        if (res.legacy) {
          // Tự nâng cấp mã PIN SHA-256 cũ lên PBKDF2 ngay khi mở khóa đúng
          try {
            const upgraded = await hashPinPbkdf2(pin);
            localStorage.setItem(LS_PIN_HASH, upgraded);
          } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-security-pin-roles]', e && e.message ? e.message : e); }
        }
        document.getElementById('pinOverlay').classList.add('hidden');
        document.getElementById('pinUnlockInput').value = '';
        if (errEl) errEl.textContent = '';
        return true;
      } else {
        const fails = (Number(lockSt.fails) || 0) + 1;
        let lockUntil = 0;
        if (fails >= 5) {
          const lockSec = Math.min(900, 30 * Math.pow(2, fails - 5));
          lockUntil = now + lockSec * 1000;
          if (errEl) errEl.textContent = `Sai PIN ${fails} lần. Tạm khóa ${lockSec} giây để bảo mật.`;
        } else {
          if (errEl) errEl.textContent = `Mã PIN không đúng (${fails}/5 lần trước khi tạm khóa).`;
        }
        _savePinLockState({ fails, lockUntil });
        return false;
      }
    }

    function exportLogsFile() {
      const lines = APP.logs.slice().sort((a, b) => a.time.localeCompare(b.time))
        .map((l) => `[${l.time}] ${l.action} | ${l.detail}${l.userChange ? ' | Sửa: ' + l.userChange : ''}`).join('\n');
      const blob = new Blob([lines || 'Chưa có nhật ký.'], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `AuditPro_NhatKy_${todayISO()}.txt`;
      document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
      toast('Đã xuất file nhật ký thao tác', 'success');
    }

    /* Override export/import backup to include schema_version=2 + all Phase 2 stores (NEVER API key!) */
    /* [v8.16] Đã dọn override cũ không còn dùng: exportBackupJson (v2.0) */

    /* [v8.16] Đã dọn override cũ không còn dùng: importBackupJson (v2) */

    /* Extend init to load new Phase 2 stores, run migration, seed defaults, check PIN */
    const OLD_INIT_MARKER_USED = true;
