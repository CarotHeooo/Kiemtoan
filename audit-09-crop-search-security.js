/* AuditPro v9.59 — Module 09/20: audit-09-crop-search-security.js
 * Cắt 4 góc, tìm kiếm toàn cục, PIN, log, sao lưu và vá bảo mật.
 * Thứ tự nạp cố định trong index.html; không đổi thứ tự nếu chưa kiểm thử hồi quy.
 */
    /* -------------------- MODULE 6: CẮT 4 GÓC NẮN PHẲNG + TÌM KIẾM TOÀN CỤC -------------------- */
    function openPerspectiveCrop() {
      const p = APP.scanQueue[APP.activePageIdx];
      if (!p) return toast('Chưa có ảnh chứng từ để cắt', 'warn');
      const img = new Image();
      img.onload = () => {
        const maxW = Math.min(520, window.innerWidth - 64);
        const scale = Math.min(1, maxW / img.width);
        const cw = Math.round(img.width * scale);
        const ch = Math.round(img.height * scale);
        const c = document.getElementById('cropCanvas');
        c.width = cw; c.height = ch;
        const padX = Math.round(cw * 0.08), padY = Math.round(ch * 0.08);
        APP.cropState = {
          img, cw, ch, dragIdx: -1,
          pts: [
            { x: padX, y: padY },
            { x: cw - padX, y: padY },
            { x: cw - padX, y: ch - padY },
            { x: padX, y: ch - padY }
          ]
        };
        bindCropEvents(c);
        drawCropOverlay();
        document.getElementById('cropModal').classList.add('open');
      };
      img.src = p.curDataUrl;
    }

    function resetCropCorners() {
      if (!APP.cropState) return;
      const { cw, ch } = APP.cropState;
      APP.cropState.pts = [
        { x: cw * 0.08, y: ch * 0.08 }, { x: cw * 0.92, y: ch * 0.08 },
        { x: cw * 0.92, y: ch * 0.92 }, { x: cw * 0.08, y: ch * 0.92 }
      ];
      drawCropOverlay();
    }

    function bindCropEvents(canvas) {
      const getPos = (e) => {
        const r = canvas.getBoundingClientRect();
        const pt = e.touches ? e.touches[0] : e;
        return { x: (pt.clientX - r.left) * (canvas.width / r.width), y: (pt.clientY - r.top) * (canvas.height / r.height) };
      };
      const down = (e) => {
        if (!APP.cropState) return;
        const pos = getPos(e);
        let best = -1, bestD = 32;
        APP.cropState.pts.forEach((p, idx) => {
          const d = Math.hypot(p.x - pos.x, p.y - pos.y);
          if (d < bestD) { bestD = d; best = idx; }
        });
        APP.cropState.dragIdx = best;
        if (best >= 0) e.preventDefault();
      };
      const move = (e) => {
        if (!APP.cropState || APP.cropState.dragIdx < 0) return;
        e.preventDefault();
        const pos = getPos(e);
        const pt = APP.cropState.pts[APP.cropState.dragIdx];
        pt.x = Math.max(0, Math.min(APP.cropState.cw, pos.x));
        pt.y = Math.max(0, Math.min(APP.cropState.ch, pos.y));
        drawCropOverlay();
      };
      const up = () => { if (APP.cropState) APP.cropState.dragIdx = -1; };
      canvas.onpointerdown = down; canvas.onpointermove = move; canvas.onpointerup = up;
      canvas.ontouchstart = down; canvas.ontouchmove = move; canvas.ontouchend = up;
    }

    function drawCropOverlay() {
      const st = APP.cropState;
      if (!st) return;
      const c = document.getElementById('cropCanvas');
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, st.cw, st.ch);
      ctx.drawImage(st.img, 0, 0, st.cw, st.ch);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(st.pts[0].x, st.pts[0].y);
      st.pts.slice(1).forEach((p) => ctx.lineTo(p.x, p.y));
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = 'rgba(56,189,248,0.14)';
      ctx.fill();
      st.pts.forEach((p) => {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 12, 0, Math.PI * 2);
        ctx.fillStyle = '#0284c7';
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.stroke();
      });
    }

    function applyPerspectiveCrop() {
      const st = APP.cropState;
      const p = APP.scanQueue[APP.activePageIdx];
      if (!st || !p) return;
      // Nắn phẳng đơn giản theo bilinear mapping từ tứ giác 4 góc về hình chữ nhật chuẩn
      const srcPts = st.pts.map((pt) => ({ x: pt.x * (st.img.width / st.cw), y: pt.y * (st.img.height / st.ch) }));
      const wTop = Math.hypot(srcPts[1].x - srcPts[0].x, srcPts[1].y - srcPts[0].y);
      const wBot = Math.hypot(srcPts[2].x - srcPts[3].x, srcPts[2].y - srcPts[3].y);
      const hLeft = Math.hypot(srcPts[3].x - srcPts[0].x, srcPts[3].y - srcPts[0].y);
      const hRight = Math.hypot(srcPts[2].x - srcPts[1].x, srcPts[2].y - srcPts[1].y);
      let outW = Math.round(Math.max(wTop, wBot));
      let outH = Math.round(Math.max(hLeft, hRight));
      const scale = Math.min(1, 1400 / Math.max(outW, outH));
      outW = Math.max(100, Math.round(outW * scale));
      outH = Math.max(100, Math.round(outH * scale));

      const srcC = document.createElement('canvas');
      srcC.width = st.img.width; srcC.height = st.img.height;
      srcC.getContext('2d').drawImage(st.img, 0, 0);
      const srcData = srcC.getContext('2d').getImageData(0, 0, srcC.width, srcC.height).data;

      const outC = document.createElement('canvas');
      outC.width = outW; outC.height = outH;
      const outCtx = outC.getContext('2d');
      const outImg = outCtx.createImageData(outW, outH);
      const dst = outImg.data;
      const [tl, tr, br, bl] = srcPts;
      const sw = srcC.width, sh = srcC.height;

      for (let y = 0; y < outH; y++) {
        const v = y / (outH - 1 || 1);
        for (let x = 0; x < outW; x++) {
          const u = x / (outW - 1 || 1);
          const sx = Math.min(sw - 1, Math.max(0, Math.round((1 - u) * (1 - v) * tl.x + u * (1 - v) * tr.x + u * v * br.x + (1 - u) * v * bl.x)));
          const sy = Math.min(sh - 1, Math.max(0, Math.round((1 - u) * (1 - v) * tl.y + u * (1 - v) * tr.y + u * v * br.y + (1 - u) * v * bl.y)));
          const si = (sy * sw + sx) * 4;
          const di = (y * outW + x) * 4;
          dst[di] = srcData[si]; dst[di+1] = srcData[si+1]; dst[di+2] = srcData[si+2]; dst[di+3] = 255;
        }
      }
      outCtx.putImageData(outImg, 0, 0);
      p.origDataUrl = outC.toDataURL('image/jpeg', 0.85);
      p.rotation = 0; p.cropLevel = 0;
      renderActiveCanvas();
      closeModal('cropModal');
      toast('Đã cắt 4 góc & nắn phẳng ảnh chứng từ', 'success');
    }

    function openGlobalSearch() {
      document.getElementById('globalSearchModal').classList.add('open');
      setTimeout(() => document.getElementById('globalSearchInput').focus(), 120);
      runGlobalSearch();
    }

    function runGlobalSearch() {
      const q = (document.getElementById('globalSearchInput').value || '').toLowerCase().trim();
      const box = document.getElementById('globalSearchResults');
      if (!q) { box.innerHTML = '<div class="empty">Gõ từ khóa để tìm xuyên suốt cuộc kiểm toán, thủ tục, phát hiện và chứng từ.</div>'; return; }
      const hits = [];
      APP.audits.forEach((a) => {
        if ([a.code, a.name, a.scope].join(' ').toLowerCase().includes(q)) {
          hits.push({ tag: 'Cuộc KT', title: `${a.code} — ${a.name}`, sub: a.status, kind: 'audit', id: String(a.id || '') });
        }
        (a.checklist || []).forEach((c) => {
          if ([c.code, c.text, c.note].join(' ').toLowerCase().includes(q)) {
            hits.push({ tag: 'Thủ tục', title: `${c.code}: ${c.text}`, sub: `${a.code} • ${c.result}`, kind: 'audit', id: String(a.id || '') });
          }
        });
      });
      APP.findings.forEach((f) => {
        if ([f.title, f.condition, f.owner].join(' ').toLowerCase().includes(q)) {
          hits.push({ tag: 'Phát hiện', title: f.title, sub: `${f.risk} • ${f.status}`, kind: 'finding', id: String(f.id || '') });
        }
      });
      APP.documents.forEach((d) => {
        if ([d.doc_number, d.vendor, d.tax_code, d.notes].join(' ').toLowerCase().includes(q)) {
          hits.push({ tag: 'Chứng từ', title: `${d.doc_type} ${d.doc_number} — ${d.vendor}`, sub: fmtMoney(d.total), kind: 'doc', id: String(d.id || '') });
        }
      });
      if (!box.dataset.gsBound) {
        box.dataset.gsBound = '1';
        box.addEventListener('click', (ev) => {
          const card = ev.target && ev.target.closest ? ev.target.closest('[data-gs-kind]') : null;
          if (!card) return;
          const kind = card.getAttribute('data-gs-kind');
          const id = card.getAttribute('data-gs-id') || '';
          if (!id) return;
          closeModal('globalSearchModal');
          if (kind === 'audit') openAuditDetail(id);
          else if (kind === 'finding') openFindingModal(id);
          else if (kind === 'doc') openDocDetail(id);
        });
      }
      box.innerHTML = hits.slice(0, 30).map((h) => `
        <div class="item-card" role="button" tabindex="0" data-gs-kind="${esc(h.kind)}" data-gs-id="${esc(h.id)}">
          <div class="flex-gap" style="justify-content:space-between;">
            <strong class="text-sm">${esc(h.title)}</strong>
            <span class="badge badge-navy">${esc(h.tag)}</span>
          </div>
          <div class="text-xs text-muted mt-2">${esc(h.sub)}</div>
        </div>`).join('') || '<div class="empty">Không tìm thấy kết quả phù hợp.</div>';
    }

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
      try { hasPin = !!localStorage.getItem(LS_PIN_HASH); } catch (e) {}
      const ps = document.getElementById('pinStatusText');
      if (ps) ps.textContent = hasPin ? 'Trạng thái: Đang bật khóa PIN.' : 'Trạng thái: Chưa bật khóa PIN.';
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
        const rounds = Number(parts[1]) || PIN_PBKDF2_ITERS;
        const salt = _b64ToBytes(parts[2]);
        const computed = await hashPinPbkdf2(pin, salt, rounds);
        return { ok: _timingSafeEq(computed, s), legacy: false };
      }
      // Tương thích ngược với mã PIN SHA-256 cũ
      const legacyHash = await sha256Hex('auditpro_salt_' + pin);
      return { ok: _timingSafeEq(legacyHash, s), legacy: true };
    }

    async function savePinCode() {
      const pin = document.getElementById('setNewPin').value.trim();
      if (!/^\d{4,8}$/.test(pin)) return toast('Mã PIN phải gồm 4 đến 8 chữ số', 'warn');
      const h = await hashPinPbkdf2(pin);
      try { localStorage.setItem(LS_PIN_HASH, h); } catch (e) {}
      document.getElementById('setNewPin').value = '';
      renderPhase2Settings();
      await addLog('Bảo mật PIN', 'Đã bật/cập nhật mã PIN (PBKDF2-SHA256, 100.000 vòng + salt ngẫu nhiên).');
      toast('Đã bật khóa PIN (PBKDF2) cho ứng dụng', 'success');
    }

    function removePinCode() {
      try { localStorage.removeItem(LS_PIN_HASH); } catch (e) {}
      renderPhase2Settings();
      toast('Đã tắt khóa PIN', 'info');
    }

    function checkPinOnStart() {
      let hash = '';
      try { hash = localStorage.getItem(LS_PIN_HASH) || ''; } catch (e) {}
      if (hash) document.getElementById('pinOverlay').classList.remove('hidden');
    }

    async function unlockWithPin() {
      const pin = document.getElementById('pinUnlockInput').value.trim();
      let saved = '';
      try { saved = localStorage.getItem(LS_PIN_HASH) || ''; } catch (e) {}
      const res = await verifyPinHash(pin, saved);
      if (res.ok) {
        if (res.legacy) {
          // Tự nâng cấp mã PIN SHA-256 cũ lên PBKDF2 ngay khi mở khóa đúng
          try {
            const upgraded = await hashPinPbkdf2(pin);
            localStorage.setItem(LS_PIN_HASH, upgraded);
          } catch (e) {}
        }
        document.getElementById('pinOverlay').classList.add('hidden');
        document.getElementById('pinUnlockInput').value = '';
        document.getElementById('pinUnlockErr').textContent = '';
      } else {
        document.getElementById('pinUnlockErr').textContent = 'Mã PIN không đúng. Vui lòng thử lại.';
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


    /* ============================================================
     * AuditPro v2.1 — QA, Security & Senior Audit Hardening Patch
     * ============================================================ */
    APP.lastAnomalies = [];
    APP.pinAttempts = 0;
    APP.pinLockUntil = 0;

    function createFindingFromAnomalyIdx(idx) {
      const f = (APP.lastAnomalies || [])[idx];
      if (!f) return;
      openFindingModal();
      document.getElementById('fnTitle').value = f.type;
      document.getElementById('fnCondition').value = f.desc;
      document.getElementById('fnRisk').value = f.level;
      document.getElementById('fnBasis').value = 'Giả thuyết cần xác minh';
      document.getElementById('fnCriteria').value = 'Cần đối chiếu quy chế nội bộ cụ thể trước khi kết luận.';
    }

    // Override saveAudit: validate end_date >= start_date + warn duplicate audit code
    const _origSaveAudit = saveAudit;
    saveAudit = async function() {
      const name = document.getElementById('aName').value.trim();
      const code = document.getElementById('aCode').value.trim();
      const start = document.getElementById('aStart').value;
      const end = document.getElementById('aEnd').value;
      const existingId = document.getElementById('aId').value;

      if (!name) return toast('Vui lòng nhập tên cuộc kiểm toán', 'warn');
      if (start && end && end < start) {
        return toast('Lỗi logic: Ngày kết thúc không được trước ngày bắt đầu.', 'error');
      }
      if (code && APP.audits.some((a) => a.code && a.code.toLowerCase() === code.toLowerCase() && a.id !== existingId)) {
        openConfirm('Cảnh báo trùng mã', `Mã cuộc kiểm toán "${code}" đã tồn tại. Bạn vẫn muốn lưu bản ghi này?`, () => _origSaveAudit());
        return;
      }
      await _origSaveAudit();
    };

    // Extend openFindingModal to populate new Senior Audit fields & edit history
    const _origOpenFindingModal = openFindingModal;
    openFindingModal = function(id = null, presetAuditId = null) {
      _origOpenFindingModal(id, presetAuditId);
      const f = id ? APP.findings.find((x) => x.id === id) : null;
      document.getElementById('fnBasis').value = (f && f.evidence_basis) ? f.evidence_basis : 'Sự kiện đã xác minh';
      document.getElementById('fnImpactVnd').value = (f && f.financial_impact) ? f.financial_impact : '';
      document.getElementById('fnResidualRisk').value = (f && f.residual_risk) ? f.residual_risk : 'Chưa đánh giá';

      const docSel = document.getElementById('fnDocRefs');
      if (docSel) {
        const curRefs = (f && Array.isArray(f.doc_refs)) ? f.doc_refs : [];
        docSel.innerHTML = APP.documents.map((d) =>
          `<option value="${esc(d.id)}" ${curRefs.includes(d.id) ? 'selected' : ''}>${esc(d.doc_type)} ${esc(d.doc_number)} — ${esc(d.vendor)} (${fmtMoney(d.total)})</option>`
        ).join('');
      }

      const histWrap = document.getElementById('fnHistoryWrap');
      const histList = document.getElementById('fnHistoryList');
      const hist = (f && Array.isArray(f.edit_history)) ? f.edit_history : [];
      if (hist.length) {
        histWrap.classList.remove('hidden');
        histList.innerHTML = hist.slice().reverse().map((h) =>
          `<div class="text-xs text-muted" style="padding:4px 0; border-bottom:1px solid var(--border);">[${esc(new Date(h.time).toLocaleString('vi-VN'))}] <strong>${esc(h.role)}</strong>: ${esc(h.note)}</div>`
        ).join('');
      } else {
        histWrap.classList.add('hidden');
      }

      renderFindingQaWarnings();
    };

    function renderFindingQaWarnings() {
      const box = document.getElementById('fnQaWarnings');
      if (!box) return;
      const warnings = [];
      const cond = document.getElementById('fnCondition').value.trim();
      const crit = document.getElementById('fnCriteria').value.trim();
      const cause = document.getElementById('fnCause').value.trim();
      const eff = document.getElementById('fnEffect').value.trim();
      const rec = document.getElementById('fnRecommendation').value.trim();
      const risk = document.getElementById('fnRisk').value;
      const status = document.getElementById('fnStatus').value;
      const resid = document.getElementById('fnResidualRisk').value;
      const impact = Number(document.getElementById('fnImpactVnd').value) || 0;
      const docCount = document.getElementById('fnDocRefs') ? document.getElementById('fnDocRefs').selectedOptions.length : 0;

      const missing5c = [];
      if (!cond) missing5c.push('Điều kiện');
      if (!crit) missing5c.push('Tiêu chí');
      if (!cause) missing5c.push('Nguyên nhân');
      if (!eff) missing5c.push('Ảnh hưởng');
      if (!rec) missing5c.push('Kiến nghị');
      if (missing5c.length) warnings.push(`Thiếu yếu tố 5C: ${missing5c.join(', ')}.`);
      if (docCount === 0) warnings.push('Chưa liên kết bằng chứng / chứng từ gốc.');
      if (risk === 'Thấp' && impact >= 100000000) warnings.push('Cảnh báo: Mức rủi ro đang đặt "Thấp" nhưng tác động tài chính ≥ 100 triệu VNĐ.');
      if (status === 'Đã đóng' && resid === 'Cao') warnings.push('Cảnh báo: Phát hiện đã Đóng nhưng Rủi ro còn lại vẫn ở mức CAO.');

      box.innerHTML = warnings.length
        ? `<div class="alert alert-warn mb-0"><strong>Kiểm tra chất lượng phát hiện:</strong><ul style="margin:4px 0 0; padding-left:18px;">${warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>`
        : '';
    }

    // Override saveFinding to persist 5C QA metadata, evidence links, edit history
    saveFinding = async function() {
      const title = document.getElementById('fnTitle').value.trim();
      if (!title) return toast('Vui lòng nhập tiêu đề phát hiện', 'warn');
      const existingId = document.getElementById('fnId').value;
      const prev = existingId ? APP.findings.find((x) => x.id === existingId) : null;
      const targetAuditId2 = document.getElementById('fnAuditId').value;
      if (isAuditLocked(targetAuditId2) || (prev && isAuditLocked(prev.audit_id))) {
        return toast('Hồ sơ kiểm toán cha đang DUYỆT & KHÓA. Không thể lưu phát hiện.', 'error');
      }
      const remEl2 = document.getElementById('fnRemediation');
      const remVal2 = remEl2 ? remEl2.value.trim() : ((prev && prev.remediation_note) || '');
      if (document.getElementById('fnStatus').value === 'Đã đóng' && !remVal2) {
        return toast('Bắt buộc nhập bằng chứng khắc phục trước khi chuyển phát hiện sang Đã đóng.', 'error');
      }
      const docRefs = document.getElementById('fnDocRefs')
        ? Array.from(document.getElementById('fnDocRefs').selectedOptions).map((o) => o.value)
        : [];
      const history = (prev && Array.isArray(prev.edit_history)) ? [...prev.edit_history] : [];
      history.push({
        time: new Date().toISOString(),
        role: APP.prefs.userRole || 'Người thực hiện',
        note: prev ? `Cập nhật trạng thái: ${document.getElementById('fnStatus').value}, rủi ro: ${document.getElementById('fnRisk').value}` : 'Tạo phát hiện mới'
      });

      const item = {
        ...(prev || {}),
        remediation_note: remVal2,
        id: existingId || uid('fn'),
        audit_id: document.getElementById('fnAuditId').value,
        title,
        risk: document.getElementById('fnRisk').value,
        status: document.getElementById('fnStatus').value,
        evidence_basis: document.getElementById('fnBasis').value,
        financial_impact: Math.max(0, Number(document.getElementById('fnImpactVnd').value) || 0),
        residual_risk: document.getElementById('fnResidualRisk').value,
        self_review_status: document.getElementById('fnSelfReview') ? document.getElementById('fnSelfReview').value : 'Nháp',
        self_reviewed_at: document.getElementById('fnSelfReview') && document.getElementById('fnSelfReview').value === 'Đã tự soát' ? new Date().toISOString() : (prev ? (prev.self_reviewed_at || '') : ''),
        doc_refs: docRefs,
        edit_history: history,
        due_date: document.getElementById('fnDue').value,
        owner: document.getElementById('fnOwner').value.trim(),
        condition: document.getElementById('fnCondition').value.trim(),
        criteria: document.getElementById('fnCriteria').value.trim(),
        cause: document.getElementById('fnCause').value.trim(),
        effect: document.getElementById('fnEffect').value.trim(),
        recommendation: document.getElementById('fnRecommendation').value.trim(),
        created_at: prev ? (prev.created_at || todayISO()) : todayISO()
      };

      const warnings = [];
      if (!item.condition || !item.criteria || !item.recommendation) warnings.push('thiếu yếu tố 5C');
      if (!item.doc_refs.length) warnings.push('chưa gắn bằng chứng');

      await dbPut('findings', item);
      await addLog(existingId ? 'Cập nhật phát hiện' : 'Tạo phát hiện', `${item.risk} [${item.evidence_basis}]: ${item.title} (${item.doc_refs.length} bằng chứng)`);
      closeModal('findingModal');
      renderAll();
      toast(warnings.length ? `Đã lưu (lưu ý: ${warnings.join(', ')})` : 'Đã lưu phát hiện kiểm toán', warnings.length ? 'warn' : 'success');
    };

    // Harden backup import: size limit + validate before clearing + non-destructive merge option
    /* [v8.16] Đã dọn override cũ không còn dùng: importBackupJson (v2.1) */

    // Harden PIN unlock with brute-force lockout (5 attempts -> 30s cooldown)
    const _origUnlockWithPin = unlockWithPin;
    unlockWithPin = async function() {
      const errEl = document.getElementById('pinUnlockErr');
      if (Date.now() < APP.pinLockUntil) {
        const sec = Math.ceil((APP.pinLockUntil - Date.now()) / 1000);
        errEl.textContent = `Đã khóa tạm do nhập sai nhiều lần. Thử lại sau ${sec} giây.`;
        return;
      }
      const pin = document.getElementById('pinUnlockInput').value.trim();
      let saved = '';
      try { saved = localStorage.getItem(LS_PIN_HASH) || ''; } catch (e) {}
      const h = await sha256Hex('auditpro_salt_' + pin);
      if (h === saved) {
        APP.pinAttempts = 0;
        APP.pinLockUntil = 0;
        document.getElementById('pinOverlay').classList.add('hidden');
        document.getElementById('pinUnlockInput').value = '';
        errEl.textContent = '';
      } else {
        APP.pinAttempts++;
        if (APP.pinAttempts >= 5) {
          APP.pinLockUntil = Date.now() + 30000;
          APP.pinAttempts = 0;
          errEl.textContent = 'Nhập sai 5 lần liên tiếp. Đã tạm khóa 30 giây.';
        } else {
          errEl.textContent = `Mã PIN không đúng (còn ${5 - APP.pinAttempts} lần thử trước khi tạm khóa).`;
        }
      }
    };


