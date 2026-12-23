
    /* -------------------- MODULE 5: TÓM TẮT HỢP ĐỒNG / QUY CHẾ -------------------- */
    function loadRawOcrToContract() {
      const raw = document.getElementById('fRawText').value.trim();
      if (!raw) return toast('Chưa có văn bản OCR từ tab Quét & OCR', 'warn');
      document.getElementById('contractInput').value = raw;
      toast('Đã nạp văn bản OCR', 'info');
    }

    async function runContractSummary() {
      const txt = document.getElementById('contractInput').value.trim();
      if (!txt) return toast('Vui lòng dán nội dung hợp đồng hoặc quy chế', 'warn');
      const btn = document.getElementById('btnSummarizeContract');
      btn.disabled = true; btn.innerHTML = '<span class="spinner"></span> Đang tóm tắt...';
      try {
        const masked = maskSensitiveText(txt.slice(0, 18000));
        const reply = await callAI({
          system: 'Bạn là chuyên gia kiểm toán nội bộ và pháp chế. Hãy tóm tắt văn bản bằng tiếng Việt gồm: (1) Điểm chính, (2) Nghĩa vụ & hạn mức quan trọng cần kiểm tra, (3) Điều khoản rủi ro / điểm cần lưu ý.',
          userText: masked
        });
        const clean = unmaskSensitiveText(reply);
        const out = document.getElementById('contractSummaryResult');
        out.classList.remove('hidden');
        out.innerHTML = `<div class="card-title">Kết quả tóm tắt AI</div><div class="text-sm" style="white-space:pre-wrap;">${esc(clean)}</div>`;
        await addLog('AI tóm tắt hợp đồng/quy chế', `Độ dài đầu vào: ${txt.length} ký tự (đã che thông tin nhạy cảm).`);
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        btn.disabled = false; btn.textContent = '✨ AI tóm tắt điểm chính';
      }
    }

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
