
    /* ---- Sampling (Reproducible Seeded PRNG Mulberry32) ---- */
    function mulberry32(seed) {
      let a = Number(seed) >>> 0;
      return function() {
        a |= 0; a = a + 0x6D2B79F5 | 0;
        let t = Math.imul(a ^ a >>> 15, 1 | a);
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
        return ((t ^ t >>> 14) >>> 0) / 4294967296;
      };
    }

    function openSamplingModal(auditId) {
      document.getElementById('smpAuditId').value = auditId;
      APP.lastSamplingResult = null;
      const modal = document.getElementById('samplingModal');
      modal.querySelectorAll('textarea,input:not([type=hidden])').forEach(el => el.value = el.defaultValue);
      document.getElementById('smpMethod').selectedIndex = 0;
      modal.oninput = e => {
        if (!e.target.id.startsWith('smp')) return;
        clearSamplingResult();
      };
      const prev = APP.samples.filter((s) => s.audit_id === auditId).slice(-1)[0];
      if (prev) {
        document.getElementById('smpPopCount').value = prev.pop_count || '';
        document.getElementById('smpPopValue').value = prev.pop_value ?? '';
        document.getElementById('smpMethod').value = prev.method || 'random';
        document.getElementById('smpSize').value = prev.sample_size || 5;
        document.getElementById('smpSeed').value = prev.seed ?? 202612;
      }
      renderProjectionUI();
      document.getElementById('smpResultBox').innerHTML = prev
        ? `<div class="alert alert-info">Mẫu đã lưu gần nhất (${esc(prev.method)}, seed=${esc(prev.seed)}): ${prev.items.map((i) => esc(i.code)).join(', ')}</div>`
        : '';
      document.getElementById('samplingModal').classList.add('open');
    }

    function clearSamplingResult() {
      APP.lastSamplingResult = null;
      for (const id of ['smpResultBox','projResultBox']) document.getElementById(id).textContent = '';
      for (const id of ['projSampleValue','projSampleError']) document.getElementById(id).value = '';
    }

    function loadDocsIntoSampling() {
      clearSamplingResult();
      const aid = document.getElementById('smpAuditId').value;
      const docs = APP.documents.filter((d) => d.audit_id === aid);
      const list = docs; if(!list.length){toast('Cuộc kiểm toán này chưa có chứng từ — không lấy chứng từ cuộc khác làm tổng thể.','warn');return;}
      document.getElementById('smpPopCount').value = list.length;
      const invalidTotals = list.filter((d) => !Number.isFinite(Number(d.total)) || Number(d.total) < 0);
      if (invalidTotals.length) toast(`Cảnh báo: ${invalidTotals.length} chứng từ có tổng tiền không hợp lệ — kiểm tra lại trước khi chọn mẫu.`, 'warn');
      document.getElementById('smpPopValue').value = list.reduce((s, d) => s + (Number.isFinite(Number(d.total)) && Number(d.total) >= 0 ? Number(d.total) : 0), 0);
      document.getElementById('smpItemsText').value = list.map((d) => `${d.doc_number} | ${d.vendor} | ${d.total ?? ''}`).join('\n');
      toast(`Đã nạp ${list.length} chứng từ làm tổng thể`, 'info');
    }

    function runSamplingCalculation() {
      clearSamplingResult();
      const rawLines = document.getElementById('smpItemsText').value.split('\n').map((l) => l.trim()).filter(Boolean);
      const items = rawLines.map((line, i) => {
        const p = line.split('|').map((x) => x.trim());
        const _parseAmtFlex = (raw) => {
          let t = String(raw ?? '').trim().replace(/^(vnd|vnđ|đ|usd|₫)+|(vnd|vnđ|đ|usd|₫)+$/gi, '');
          t=t.trim();
          if (/\s/.test(t)&&!/^[-+]?\d{1,3}(?:\s\d{3})+(?:[.,]\d+)?$/.test(t))return NaN;
          t=t.replace(/\s/g,'');
          if (!t) return NaN;
          let neg = false;
          if (/^\(.*\)$/.test(t)) { neg = true; t = t.slice(1, -1); }
          if (t.startsWith('-')) { neg = true; t = t.slice(1); }
          if (t.startsWith('+')) t = t.slice(1);
          if (/[a-zA-Z]/.test(t) || !/^[\d.,]+$/.test(t)) return NaN;
          if (/^[.,]|[.,]$|[.,]{2}/.test(t)) return NaN;
          if (/([.,]).*\1/.test(t) || (t.includes(',') && t.includes('.'))) {
            if (!/^\d{1,3}(?:,\d{3})+(?:\.\d+)?$|^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(t)) return NaN;
          }
          if (t.includes(',') && t.includes('.')) {
            if (t.lastIndexOf('.') > t.lastIndexOf(',')) t = t.replace(/,/g, '');
            else t = t.replace(/\./g, '').replace(',', '.');
          } else if (t.includes(',')) {
            if ((t.match(/,/g) || []).length > 1 || /^[1-9]\d{0,2}(,\d{3})+$/.test(t)) t = t.replace(/,/g, '');
            else t = t.replace(',', '.');
          } else if ((t.match(/\./g) || []).length > 1 || /^[1-9]\d{0,2}(\.\d{3})+$/.test(t)) {
            t = t.replace(/\./g, '');
          }
          const n = Number(t);
          return Number.isFinite(n) ? (neg ? -n : n) : NaN;
        };
        const vnum = _parseAmtFlex(p[2]);
        return { code: p[0] || `M-${i+1}`, desc: p[1] || '', value: Number.isFinite(vnum) ? vnum : NaN, invalid: p.length !== 3 || !p[0] || !Number.isFinite(vnum) || vnum < 0 || vnum > Number.MAX_SAFE_INTEGER };
      });
      if (!items.length) return toast('Nhập danh sách tổng thể (hoặc bấm Nạp từ chứng từ)', 'warn');
      const badItems = items.filter((x) => x.invalid);
      if (badItems.length) return toast(`Phát hiện ${badItems.length} dòng có giá trị không hợp lệ (ví dụ: ${badItems[0].code}). Sửa trước khi chọn mẫu.`, 'error');
      const method = document.getElementById('smpMethod').value;
      const size = Number(document.getElementById('smpSize').value);
      const seed = Number(document.getElementById('smpSeed').value);
      if (!Number.isInteger(size) || size < 1 || size > items.length)
        return toast('Cỡ mẫu phải là số nguyên từ 1 đến ' + items.length, 'warn');
      if (!document.getElementById('smpSeed').value || !Number.isSafeInteger(seed))
        return toast('Seed phải là số nguyên', 'warn');
      if (new Set(items.map(x => JSON.stringify(x))).size !== items.length)
        return toast('Có dòng trùng. Hãy phân biệt từng chứng từ trước khi chọn mẫu.', 'warn');
      let picked = [];

      if (method === 'top_value') {
        picked = [...items].sort((a, b) => b.value - a.value).slice(0, size);
      } else if (method === 'systematic') {
        const step = items.length / size;
        const rng = mulberry32(seed);
        const start = rng() * step;
        const used = new Set();
        for (let i = 0; i < size; i++) {
          let idx = Math.min(items.length - 1, Math.floor(start + i * step));
          while (used.has(idx) && used.size < items.length) {
            idx = (idx + 1) % items.length;
          }
          if (!used.has(idx)) { used.add(idx); picked.push(items[idx]); }
        }
      } else {
        const rng = mulberry32(seed);
        const pool = [...items];
        while (picked.length < size && pool.length) {
          const idx = Math.floor(rng() * pool.length);
          picked.push(pool.splice(idx, 1)[0]);
        }
      }

      const actualPopCount = items.length;
      const actualPopValue = items.reduce((s, x) => s + x.value, 0);
      const selectionKind = method === 'top_value' ? 'key_items' : 'representative';
      const pickedVal = picked.reduce((s, x) => s + x.value, 0);
      const covPct = actualPopValue > 0 ? ((pickedVal / actualPopValue) * 100).toFixed(1) : 'N/A';
      if (actualPopValue > Number.MAX_SAFE_INTEGER) return toast('Tổng giá trị quá lớn', 'error');
      document.getElementById('smpPopCount').value = actualPopCount;
      document.getElementById('smpPopValue').value = actualPopValue;
      document.getElementById('projSampleValue').value = pickedVal;
      renderProjectionUI();
      APP.lastSamplingResult = {
        audit_id: document.getElementById('smpAuditId').value,
        method, selection_kind: selectionKind, seed, sample_size: picked.length,
        pop_count: actualPopCount,
        pop_value: actualPopValue,
        sample_value: pickedVal,
        coverage_pct: covPct === 'N/A' ? null : Number(covPct),
        items: picked
      };
      const kindLabel = selectionKind === 'key_items'
        ? 'Phần tử then chốt (KHÔNG ngoại suy sai sót)'
        : 'Mẫu đại diện (có thể ngoại suy sai sót ra tổng thể)';
      document.getElementById('smpResultBox').innerHTML = `
        <div class="alert alert-success">
          <strong>Đã chọn ${picked.length}/${actualPopCount} mục</strong> (${esc(method)}, seed=${seed}) • Bao phủ: <strong>${covPct}%</strong> giá trị • ${esc(kindLabel)}<br/>
          Tổng giá trị mẫu: <strong>${fmtMoney(pickedVal)}</strong> / ${fmtMoney(actualPopValue)}
          <ul style="margin:6px 0 0; padding-left:18px;">${picked.map((x) => `<li><strong>${esc(x.code)}</strong> — ${esc(x.desc)} (${fmtMoney(x.value)})</li>`).join('')}</ul>
        </div>`;
    }

    async function saveSamplingToAudit() {
      if (!APP.lastSamplingResult) return toast('Hãy bấm Thực hiện chọn mẫu trước', 'warn');
      const aid = document.getElementById('smpAuditId').value;
      if (!aid || APP.lastSamplingResult.audit_id !== aid) return toast("Chọn lại mẫu cho hồ sơ này", "warn");
      if (isAuditLocked(aid)) {
        return toast('Hồ sơ kiểm toán cha đang DUYỆT & KHÓA. Không thể lưu mẫu mới.', 'error');
      }
      const rec = { id: uid('smp'), audit_id: aid, created_at: new Date().toISOString(), ...APP.lastSamplingResult };
      APP.lastSamplingResult = null;
      await dbPut('samples', rec);
      await addLog('Lưu chọn mẫu', `Phương pháp: ${rec.method}, seed=${rec.seed}, cỡ mẫu=${rec.sample_size}`);
      closeModal('samplingModal');
      openAuditDetail(aid);
      toast('Đã lưu kết quả chọn mẫu (có seed tái lập)', 'success');
    }
