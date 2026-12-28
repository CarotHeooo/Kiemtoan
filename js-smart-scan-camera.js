
    /* -------------------- Camera, Preprocess & OCR -------------------- */
    let pendingCamera = null;
    window.addEventListener('pagehide', () => { if (APP.liveStream || pendingCamera) stopLiveCamera(); });
    async function toggleLiveCamera() {
      if (pendingCamera) return;
      const wrap = document.getElementById('camWrap');
      const warn = document.getElementById('camPermWarn');
      warn.classList.add('hidden');

      if (APP.liveStream) {
        stopLiveCamera();
        return;
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        warn.classList.remove('hidden');
        return;
      }
      const request = {};
      pendingCamera = request;
      const liveButton = document.getElementById('btnLiveCam');
      liveButton.setAttribute('aria-busy','true');
      try {
        const isPortrait = window.innerHeight >= window.innerWidth;
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
            aspectRatio: { ideal: isPortrait ? 3 / 4 : 16 / 9 }
          },
          audio: false
        });
        if (pendingCamera !== request || !document.querySelector('#view-scan.active #scantab-capture:not(.hidden)')) {
          stream.getTracks().forEach(track => track.stop());
          return;
        }
        APP.liveStream = stream;
        const video = document.getElementById('camVideo');
        video.srcObject = stream;
        wrap.classList.add('open');
        document.getElementById('btnLiveCam').textContent = '⏹ Đóng camera';
        initCamTorchCapability(stream);
        startAutoDocDetect();
        setTimeout(() => {
          if (APP.liveStream !== stream) return;
          wrap.scrollIntoView({ behavior: 'smooth', block: 'center' });
          if (typeof hideTabBar === 'function') hideTabBar();
        }, 180);
      } catch (err) {
        if (pendingCamera !== request) return;
        stopLiveCamera();
        warn.classList.remove('hidden');
        toast('Không mở được camera. Hãy kiểm tra quyền truy cập của trình duyệt.', 'warn');
      } finally {
        if (pendingCamera === request) {
          pendingCamera = null;
          liveButton.removeAttribute('aria-busy');
        }
      }
    }

    let _autoDetectTimer = null;
    let _prevFrameData = null;
    let _stableTicks = 0;
    let _captureLocked = false;
    let _camBatchMode = false;
    let _camBatchTimer = null;
    let _camTorchOn = false;
    let _lastFrameMetrics = null;

    function setCamStatus(text, state) {
      const pill = document.getElementById('camStatusPill');
      const guide = document.getElementById('camGuide');
      const isOk = state === true || state === 'ok';
      const isWarn = state === 'warn';
      if (pill) {
        pill.textContent = text;
        pill.classList.toggle('ok', isOk);
        pill.classList.toggle('warn', isWarn);
      }
      if (guide) guide.classList.toggle('detected', isOk);
    }

    function updateCamQualityChips(m) {
      const lightEl = document.getElementById('qLightChip');
      const sharpEl = document.getElementById('qSharpChip');
      const steadyEl = document.getElementById('qSteadyChip');
      if (!m) return;
      if (lightEl) {
        const ok = m.lightOk;
        lightEl.textContent = m.glareRatio > 0.22 ? 'Lóa sáng' : (m.mean < 68 ? 'Thiếu sáng' : 'Sáng: Tốt');
        lightEl.className = 'cam-q-chip ' + (ok ? 'ok' : 'bad');
      }
      if (sharpEl) {
        sharpEl.textContent = m.sharpOk ? 'Nét: Tốt' : 'Hơi mờ';
        sharpEl.className = 'cam-q-chip ' + (m.sharpOk ? 'ok' : 'bad');
      }
      if (steadyEl) {
        steadyEl.textContent = m.steadyOk ? 'Ổn định: OK' : 'Đang rung';
        steadyEl.className = 'cam-q-chip ' + (m.steadyOk ? 'ok' : '');
      }
    }

    function updateCamHoldBar(progress) {
      const bar = document.getElementById('camHoldBar');
      const fill = document.getElementById('camHoldFill');
      if (!bar || !fill) return;
      const pct = Math.max(0, Math.min(100, Math.round(progress * 100)));
      bar.classList.toggle('show', pct > 0);
      fill.style.width = pct + '%';
    }

    function initCamTorchCapability(stream) {
      const btn = document.getElementById('btnCamTorch');
      _camTorchOn = false;
      if (!btn || !stream) return;
      try {
        const track = stream.getVideoTracks()[0];
        const caps = track && track.getCapabilities ? track.getCapabilities() : null;
        if (caps && caps.torch) {
          btn.classList.remove('hidden');
          btn.classList.remove('active');
          btn.textContent = '🔦 Đèn';
        } else {
          btn.classList.add('hidden');
        }
      } catch (e) {
        btn.classList.add('hidden');
      }
    }

    async function toggleCamTorch() {
      const btn = document.getElementById('btnCamTorch');
      if (!APP.liveStream) return;
      const track = APP.liveStream.getVideoTracks()[0];
      if (!track || !track.applyConstraints) {
        toast('Thiết bị không hỗ trợ bật đèn flash từ trình duyệt.', 'warn');
        return;
      }
      const next = !_camTorchOn;
      try {
        await track.applyConstraints({ advanced: [{ torch: next }] });
        _camTorchOn = next;
        if (btn) {
          btn.classList.toggle('active', next);
          btn.textContent = next ? '🔦 Bật' : '🔦 Đèn';
        }
      } catch (e) {
        toast('Không bật được đèn flash trên thiết bị này.', 'warn');
      }
    }

    function toggleCamBatchMode() {
      _camBatchMode = !_camBatchMode;
      const btn = document.getElementById('btnCamBatch');
      if (btn) {
        btn.classList.toggle('btn-primary', _camBatchMode);
        btn.classList.toggle('btn-secondary', !_camBatchMode);
        btn.textContent = _camBatchMode ? 'Liên tục: BẬT' : 'Liên tục';
      }
      toast(_camBatchMode ? 'Đã bật chụp liên tục — đổi sang trang tiếp theo sẽ tự chụp.' : 'Đã tắt chụp liên tục.', 'info');
    }

    let _lastCapturedGray = null;

    function computeFrameDiff(a, b) {
      if (!a || !b || a.length !== b.length) return 999;
      let diff = 0;
      for (let i = 0; i < a.length; i++) diff += Math.abs(a[i] - b[i]);
      return diff / a.length;
    }

    function computeFrameDocMetrics(gray, prevGray, w, h) {
      let sum = 0, sumSq = 0, edges = 0, motion = 0, glareCount = 0, paperCount = 0;
      let lapSum = 0, lapSumSq = 0, lapN = 0, textLikeRows = 0;
      const n = w * h;
      for (let i = 0; i < n; i++) {
        const v = gray[i];
        sum += v;
        sumSq += v * v;
        if (v >= 246) glareCount++;
        if (v >= 145) paperCount++;
        if (prevGray) motion += Math.abs(v - prevGray[i]);
      }
      const mean = sum / n;
      const std = Math.sqrt(Math.max(0, sumSq / n - mean * mean));
      const glareRatio = glareCount / n;
      const paperRatio = paperCount / n;

      // Mật độ cạnh (chữ / viền giấy) + độ nét (Laplacian) + mật độ dòng chữ ngang
      for (let y = 1; y < h - 1; y++) {
        const row = y * w;
        let rowTransitions = 0;
        let rowBright = 0;
        for (let x = 1; x < w - 1; x++) {
          const idx = row + x;
          const v = gray[idx];
          if (v >= 145) rowBright++;
          const gx = Math.abs(gray[idx + 1] - gray[idx - 1]);
          const gy = Math.abs(gray[idx + w] - gray[idx - w]);
          if (gx + gy > 46) edges++;
          if (gx > 32) rowTransitions++;
          const lap = gray[idx - 1] + gray[idx + 1] + gray[idx - w] + gray[idx + w] - 4 * v;
          lapSum += lap;
          lapSumSq += lap * lap;
          lapN++;
        }
        // Dòng giống dòng chữ/bảng trên nền giấy sáng
        if (rowBright / (w - 2) >= 0.35 && rowTransitions >= 6) textLikeRows++;
      }
      const edgeDensity = edges / ((w - 2) * (h - 2));
      const textRowRatio = textLikeRows / Math.max(1, h - 2);
      const lapMean = lapN ? lapSum / lapN : 0;
      const sharpness = lapN ? Math.max(0, lapSumSq / lapN - lapMean * lapMean) : 0;
      const avgMotion = prevGray ? (motion / n) : 99;

      // Chặn mạnh báo giả (mặt bàn tối, đùi, nền rối không phải giấy sáng có chữ)
      const lightOk = mean >= 95 && mean <= 240 && glareRatio <= 0.28;
      const sharpOk = sharpness >= 105;
      const steadyOk = avgMotion < 7.5;
      const hasPaperSurface = paperRatio >= 0.36;
      const hasDocContent = hasPaperSurface && std > 22 && edgeDensity > 0.06 && textRowRatio >= 0.14;
      const qualityScore = Math.round(
        (hasPaperSurface ? 25 : 0) +
        (lightOk ? 25 : (mean >= 75 ? 12 : 4)) +
        (sharpOk ? 25 : Math.min(20, Math.round((sharpness / 105) * 20))) +
        (steadyOk ? 25 : Math.max(4, Math.round((1 - Math.min(avgMotion, 25) / 25) * 25)))
      );

      return {
        mean, std, edgeDensity, avgMotion, glareRatio, paperRatio, textRowRatio, sharpness,
        hasPaperSurface, lightOk, sharpOk, steadyOk, hasDocContent, qualityScore
      };
    }

    function getSmartGuidance(m) {
      if (m.mean < 95) return { text: 'Thiếu sáng — đưa giấy ra chỗ sáng hơn', state: 'warn' };
      if (m.glareRatio > 0.28) return { text: 'Bị lóa sáng — nghiêng nhẹ tài liệu', state: 'warn' };
      if (!m.hasPaperSurface) return { text: 'Không thấy nền giấy sáng — đưa chứng từ vào khung', state: false };
      if (!m.hasDocContent) return { text: 'Đưa rõ chữ/bảng chứng từ vào khung...', state: false };
      if (!m.sharpOk) return { text: 'Ảnh hơi mờ — giữ yên & lùi nhẹ tay', state: 'warn' };
      if (!m.steadyOk) return { text: 'Thấy tài liệu — giữ yên tay để tự chụp', state: false };
      return { text: 'Đủ sáng & nét — giữ yên...', state: 'ok' };
    }

    function startAutoDocDetect() {
      stopAutoDocDetect();
      _prevFrameData = null;
      _lastCapturedGray = null;
      _stableTicks = 0;
      _captureLocked = false;
      updateCamHoldBar(0);
      setCamStatus('Đưa giấy/chứng từ vào khung...', false);

      const sampleCanvas = document.createElement('canvas');
      const sw = 128, sh = 160;
      sampleCanvas.width = sw;
      sampleCanvas.height = sh;
      const sctx = sampleCanvas.getContext('2d', { willReadFrequently: true });

      _autoDetectTimer = setInterval(() => {
        const autoChk = document.getElementById('camAutoDetect');
        if (!autoChk || !autoChk.checked) {
          setCamStatus('Chế độ chụp tay — nhấn Chụp ngay', false);
          updateCamHoldBar(0);
          return;
        }
        if (_captureLocked) return;
        const video = document.getElementById('camVideo');
        if (!video || !video.videoWidth || !APP.liveStream) return;

        // Lấy vùng giữa khung hình (đại diện vùng khung xanh)
        const vw = video.videoWidth, vh = video.videoHeight;
        const sx = Math.round(vw * 0.12), sy = Math.round(vh * 0.12);
        const cw = Math.round(vw * 0.76), ch = Math.round(vh * 0.70);
        sctx.drawImage(video, sx, sy, cw, ch, 0, 0, sw, sh);
        const rgba = sctx.getImageData(0, 0, sw, sh).data;
        const gray = new Uint8Array(sw * sh);
        for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
          gray[i] = (rgba[p] * 77 + rgba[p + 1] * 150 + rgba[p + 2] * 29) >> 8;
        }
        const m = computeFrameDocMetrics(gray, _prevFrameData, sw, sh);
        _prevFrameData = gray;
        _lastFrameMetrics = m;

        // Ở chế độ liên tục, nếu trang chưa thay đổi thì chưa chụp lặp lại
        const pageChanged = !_lastCapturedGray || computeFrameDiff(gray, _lastCapturedGray) >= 14;
        const readyToCapture = m.hasDocContent && m.lightOk && m.sharpOk && m.steadyOk && pageChanged;
        if (!pageChanged && m.hasDocContent) {
          _stableTicks = 0;
          updateCamHoldBar(0);
          setCamStatus('Đổi sang trang tiếp theo để tự chụp...', false);
        } else if (readyToCapture) {
          _stableTicks++;
          updateCamHoldBar(_stableTicks / 2);
          if (_stableTicks === 1) {
            setCamStatus(`Đã thấy giấy (${m.qualityScore}/100) — giữ yên...`, 'ok');
          }
          if (_stableTicks >= 2) {
            _captureLocked = true;
            _stableTicks = 0;
            _lastCapturedGray = new Uint8Array(gray);
            updateCamHoldBar(1);
            captureDocToMiniPreview(true);
          }
        } else {
          _stableTicks = 0;
          updateCamHoldBar(0);
          const g = getSmartGuidance(m);
          setCamStatus(g.text, g.state);
        }
      }, 420);
    }

    function stopAutoDocDetect() {
      if (_autoDetectTimer) {
        clearInterval(_autoDetectTimer);
        _autoDetectTimer = null;
      }
      if (_camBatchTimer) {
        clearTimeout(_camBatchTimer);
        _camBatchTimer = null;
      }
      updateCamHoldBar(0);
    }

    async function captureDocToMiniPreview(isAuto) {
      const video = document.getElementById('camVideo');
      const wrap = document.getElementById('camWrap');
      if (!video || !video.videoWidth) return;

      const vw = video.videoWidth, vh = video.videoHeight;
      const vRect = video.getBoundingClientRect();
      const guideEl = document.getElementById('camGuide') || (wrap && wrap.querySelector('.cam-guide'));
      let sx = 0, sy = 0, sw = vw, sh = vh;
      if (vRect.width > 0 && vRect.height > 0 && guideEl) {
        const gRect = guideEl.getBoundingClientRect();
        const coverScale = Math.max(vRect.width / vw, vRect.height / vh);
        const dispW = vw * coverScale, dispH = vh * coverScale;
        const offX = (dispW - vRect.width) / 2, offY = (dispH - vRect.height) / 2;
        const pad = 10;
        const lx = Math.max(0, gRect.left - vRect.left - pad);
        const ly = Math.max(0, gRect.top - vRect.top - pad);
        const rx = Math.min(vRect.width, gRect.right - vRect.left + pad);
        const by = Math.min(vRect.height, gRect.bottom - vRect.top + pad);
        sx = Math.max(0, Math.round((lx + offX) / coverScale));
        sy = Math.max(0, Math.round((ly + offY) / coverScale));
        sw = Math.min(vw - sx, Math.round((rx - lx) / coverScale));
        sh = Math.min(vh - sy, Math.round((by - ly) / coverScale));
        if (sw < 120 || sh < 120) { sx = 0; sy = 0; sw = vw; sh = vh; }
      }

      const c = document.createElement('canvas');
      c.width = sw;
      c.height = sh;
      c.getContext('2d').drawImage(video, sx, sy, sw, sh, 0, 0, sw, sh);
      const dataUrl = await compressCanvasToDataUrl(c, 1600, 0.85);
      addScanPage(dataUrl);
      const curPage = APP.scanQueue[APP.scanQueue.length - 1];
      if (curPage && _lastFrameMetrics) {
        curPage.qualityScore = _lastFrameMetrics.qualityScore;
        curPage.filterMode = 'enhance';
      }

      if (navigator.vibrate) try { navigator.vibrate(40); } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-smart-scan-camera]', e && e.message ? e.message : e); }
      const qScore = _lastFrameMetrics ? _lastFrameMetrics.qualityScore : null;
      const qText = qScore !== null ? `Chất lượng ${qScore}/100` : 'Đã nén sẵn cho OCR';
      setCamStatus(`✓ Đã nhận diện (Trang ${APP.scanQueue.length})`, 'ok');
      toast(isAuto ? `Tự nhận tài liệu — Trang ${APP.scanQueue.length} (${qText})` : `Đã chụp — Trang ${APP.scanQueue.length}`, 'success');

      // Hiện mẫu nhỏ (thumbnail) góc trái màn hình với nút Tiếp tục
      const mini = document.getElementById('camMiniPreview');
      const thumb = document.getElementById('camMiniThumb');
      const title = document.getElementById('camMiniTitle');
      const meta = document.getElementById('camMiniMeta');
      if (thumb) thumb.src = dataUrl;
      if (title) title.textContent = `✓ Đã nhận • Trang ${APP.scanQueue.length}`;
      if (meta) meta.textContent = _camBatchMode ? `${qText} • Tự mở trang kế...` : qText;
      if (mini) mini.classList.add('show');
      updateCamHoldBar(0);
      _captureLocked = true;

      if (_camBatchMode) {
        if (_camBatchTimer) clearTimeout(_camBatchTimer);
        _camBatchTimer = setTimeout(() => {
          if (APP.liveStream && _camBatchMode) {
            dismissMiniPreviewAndScanNext();
          }
        }, 1600);
      }
    }

    function manualCapturePreview() {
      captureDocToMiniPreview(false);
    }

    function dismissMiniPreviewAndScanNext() {
      const mini = document.getElementById('camMiniPreview');
      if (mini) mini.classList.remove('show');
      _prevFrameData = null;
      _stableTicks = 0;
      _captureLocked = false;
      setCamStatus('Đưa trang tiếp theo vào khung xanh...', false);
    }

    async function proceedFromMiniPreview() {
      const mini = document.getElementById('camMiniPreview');
      if (mini) mini.classList.remove('show');
      stopLiveCamera();
      const targetPanel = document.getElementById('btnAiExtract') || document.getElementById('ocrProgressText');
      if (targetPanel) {
        setTimeout(() => targetPanel.scrollIntoView({ behavior: 'smooth', block: 'center' }), 150);
      }
      if (hasVisionAiKey()) {
        toast('Đang chuyển đổi tài liệu bằng AI Vision...', 'info');
        await runAiExtraction();
      } else {
        toast('Đang chuyển đổi tài liệu bằng OCR & AI kiểm toán...', 'info');
        await runTesseractOcr();
      }
    }

    function stopLiveCamera() {
      pendingCamera = null;
      document.getElementById('btnLiveCam')?.removeAttribute('aria-busy');
      document.getElementById('camVideo').srcObject = null;
      stopAutoDocDetect();
      if (APP.liveStream) {
        APP.liveStream.getTracks().forEach((t) => t.stop());
        APP.liveStream = null;
      }
      const mini = document.getElementById('camMiniPreview');
      if (mini) mini.classList.remove('show');
      document.getElementById('camWrap').classList.remove('open');
      const liveBtn = document.getElementById('btnLiveCam');
      if (liveBtn) liveBtn.textContent = '🎥 Camera trực tiếp';
      if (typeof unlockScanPicker === 'function') unlockScanPicker();
    }

    function hasAnyAiKey() {
      const p = APP.prefs || {};
      if ((p.apiKey || '').trim()) return true;
      try {
        const pool = JSON.parse(localStorage.getItem('auditpro_ai_pool_v1') || '[]');
        return Array.isArray(pool) && pool.some((it) => it && (it.key || '').trim());
      } catch (e) {
        return false;
      }
    }

    function enrichAuditAnomalies(parsed) {
      if (!parsed || typeof parsed !== 'object') return parsed;
      const f = parsed.fields || {};
      const list = Array.isArray(parsed.anomalies) ? parsed.anomalies.filter(Boolean) : [];
      const addFlag = (msg) => {
        if (!list.some((x) => x.toLowerCase().includes(msg.slice(0, 18).toLowerCase()))) list.push(msg);
      };
      const sub = Number(f.subtotal) || 0;
      const vat = Number(f.vat) || 0;
      const tot = Number(f.total) || 0;
      if (sub > 0 && tot > 0 && Math.abs((sub + vat) - tot) > 1000) {
        addFlag(`Sai lệch số học kiểm toán: Tạm tính (${sub.toLocaleString('vi-VN')}) + VAT (${vat.toLocaleString('vi-VN')}) ≠ Tổng tiền (${tot.toLocaleString('vi-VN')}).`);
      }
      if (!String(f.tax_code || '').trim() && (parsed.doc_type === 'Hóa đơn' || parsed.doc_type === 'Hợp đồng')) {
        addFlag('Thiếu mã số thuế (MST) nhà cung cấp/đối tác trên chứng từ.');
      }
      if (f.has_signature === 'Không') {
        addFlag('Chứng từ có dấu hiệu thiếu chữ ký/con dấu xác nhận.');
      }
      if (!String(f.approver || '').trim() && tot >= 5000000) {
        addFlag('Chưa ghi nhận người phê duyệt cho chứng từ từ 5.000.000đ trở lên.');
      }
      if (tot >= 10000000 && tot % 1000000 === 0) {
        addFlag('Số tiền tròn triệu lớn — cần đối chiếu hóa đơn/bảng kê chi tiết.');
      }
      if (/^\d{4}-\d{2}-\d{2}$/.test(String(f.doc_date || ''))) {
        const dt = new Date(f.doc_date + 'T00:00:00Z');
        if (isNaN(dt.getTime()) || dt.toISOString().slice(0, 10) !== f.doc_date) {
          addFlag(`Ngày lập chứng từ (${f.doc_date}) không tồn tại trên lịch.`);
        } else {
          const dow = dt.getUTCDay();
          if (dow === 0 || dow === 6) {
            addFlag(`Ngày lập chứng từ (${f.doc_date}) rơi vào cuối tuần — cần kiểm tra tính hợp lý nghiệp vụ.`);
          }
        }
      }
      parsed.anomalies = list;
      return parsed;
    }

    function hasVisionAiKey() {
      const p = APP.prefs || {};
      const mainProv = p.provider || 'gemini';
      const mainKey = (p.apiKey || '').trim();
      if (mainKey && ['gemini', 'anthropic', 'claude', 'openai'].includes(mainProv)) return true;
      try {
        const pool = JSON.parse(localStorage.getItem('auditpro_ai_pool_v1') || '[]');
        return Array.isArray(pool) && pool.some((it) => it && it.key && ['gemini', 'anthropic', 'claude', 'openai'].includes(it.provider));
      } catch (e) {
        return false;
      }
    }

    async function captureFromVideo(forceConvert) {
      const video = document.getElementById('camVideo');
      const wrap = document.getElementById('camWrap');
      if (!video || !video.videoWidth) return;

      const vw = video.videoWidth;
      const vh = video.videoHeight;
      const vRect = video.getBoundingClientRect();
      const guideEl = wrap ? wrap.querySelector('.cam-guide') : null;

      // Cắt đúng vùng tài liệu nằm trong khung xanh (hỗ trợ chuẩn cả khi để dọc điện thoại)
      let sx = 0, sy = 0, sw = vw, sh = vh;
      if (vRect.width > 0 && vRect.height > 0 && guideEl) {
        const gRect = guideEl.getBoundingClientRect();
        const coverScale = Math.max(vRect.width / vw, vRect.height / vh);
        const dispW = vw * coverScale;
        const dispH = vh * coverScale;
        const offX = (dispW - vRect.width) / 2;
        const offY = (dispH - vRect.height) / 2;
        const pad = 10; // chừa nhẹ viền để không mất sát mép chữ
        const lx = Math.max(0, gRect.left - vRect.left - pad);
        const ly = Math.max(0, gRect.top - vRect.top - pad);
        const rx = Math.min(vRect.width, gRect.right - vRect.left + pad);
        const by = Math.min(vRect.height, gRect.bottom - vRect.top + pad);
        sx = Math.max(0, Math.round((lx + offX) / coverScale));
        sy = Math.max(0, Math.round((ly + offY) / coverScale));
        sw = Math.min(vw - sx, Math.round((rx - lx) / coverScale));
        sh = Math.min(vh - sy, Math.round((by - ly) / coverScale));
        if (sw < 120 || sh < 120) { sx = 0; sy = 0; sw = vw; sh = vh; }
      }

      const c = document.createElement('canvas');
      c.width = sw;
      c.height = sh;
      c.getContext('2d').drawImage(video, sx, sy, sw, sh, 0, 0, sw, sh);
      const dataUrl = await compressCanvasToDataUrl(c, 1600, 0.85);
      addScanPage(dataUrl);

      const autoChk = document.getElementById('camAutoConvert');
      const shouldConvert = forceConvert === true || (forceConvert !== false && autoChk && autoChk.checked);
      if (!shouldConvert) {
        toast('Đã chụp thêm 1 trang chứng từ', 'success');
        return;
      }

      stopLiveCamera();
      const targetPanel = document.getElementById('btnAiExtract') || document.getElementById('ocrProgressText');
      if (targetPanel) {
        setTimeout(() => targetPanel.scrollIntoView({ behavior: 'smooth', block: 'center' }), 150);
      }

      if (hasVisionAiKey()) {
        toast('Đang tự động quét và chuyển đổi thành dữ liệu...', 'info');
        await runAiExtraction();
      } else {
        toast('Đang tự động chuyển đổi bằng OCR ngoại tuyến (chưa có key Vision)...', 'info');
        await runTesseractOcr();
      }
    }
