/* AuditPro v9.59 — Module 03/20: audit-03-camera-ocr.js
 * Camera, tiền xử lý ảnh, OCR, hàng đợi quét.
 * Thứ tự nạp cố định trong index.html; không đổi thứ tự nếu chưa kiểm thử hồi quy.
 */
    /* -------------------- Camera, Preprocess & OCR -------------------- */
    async function toggleLiveCamera() {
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
        APP.liveStream = stream;
        const video = document.getElementById('camVideo');
        video.srcObject = stream;
        wrap.classList.add('open');
        document.getElementById('btnLiveCam').textContent = '⏹ Đóng camera';
        initCamTorchCapability(stream);
        startAutoDocDetect();
        setTimeout(() => {
          wrap.scrollIntoView({ behavior: 'smooth', block: 'center' });
          if (typeof hideTabBar === 'function') hideTabBar();
        }, 180);
      } catch (err) {
        warn.classList.remove('hidden');
        toast('Không mở được camera trực tiếp. Hãy kiểm tra quyền Safari.', 'warn');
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

      if (navigator.vibrate) try { navigator.vibrate(40); } catch (e) {}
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
        const dt = new Date(f.doc_date + 'T00:00:00');
        const dow = dt.getDay();
        if (dow === 0 || dow === 6) {
          addFlag(`Ngày lập chứng từ (${f.doc_date}) rơi vào cuối tuần — cần kiểm tra tính hợp lý nghiệp vụ.`);
        }
      }
      parsed.anomalies = list;
      return parsed;
    }

    function hasVisionAiKey() {
      const p = APP.prefs || {};
      const mainProv = p.provider || 'gemini';
      const mainKey = (p.apiKey || '').trim();
      if (mainKey && ['gemini', 'claude', 'openai'].includes(mainProv)) return true;
      try {
        const pool = JSON.parse(localStorage.getItem('auditpro_ai_pool_v1') || '[]');
        return Array.isArray(pool) && pool.some((it) => it && it.key && ['gemini', 'claude', 'openai'].includes(it.provider));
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

    let _pickerBusy = false;
    let _pickerUnlockTimer = null;

    function unlockScanPicker() {
      _pickerBusy = false;
      clearTimeout(_pickerUnlockTimer);
      document.querySelectorAll('.is-busy, #btnScanCamera, #btnLiveCam, #btnScanAny').forEach((b) => {
        if (!b) return;
        b.classList.remove('is-busy');
        b.disabled = false;
        if (typeof b.blur === 'function') b.blur();
      });
    }

    function openScanPicker(kind, btnEl) {
      if (btnEl && btnEl.blur) btnEl.blur();
      if (_pickerBusy) return;
      const inputMap = { camera: 'cameraInput', gallery: 'universalFileInput', pdf: 'universalFileInput', excel: 'universalFileInput', any: 'universalFileInput' };
      const input = document.getElementById(inputMap[kind]);
      if (!input) return;

      // Nếu đang mở camera trực tiếp thì tắt trước khi mở camera gốc / chọn file để tránh treo Safari
      if (APP.liveStream) {
        stopLiveCamera();
      }

      _pickerBusy = true;
      if (btnEl) btnEl.classList.add('is-busy');
      try { input.value = ''; } catch (e) {}

      // Tự mở khóa sau 900ms (kể cả khi người dùng bấm Hủy trên hộp thoại iOS)
      clearTimeout(_pickerUnlockTimer);
      _pickerUnlockTimer = setTimeout(unlockScanPicker, 900);

      try {
        input.click();
      } catch (err) {
        unlockScanPicker();
        toast('Không mở được bộ chọn tệp. Vui lòng thử lại.', 'warn');
      }
    }

    // Phân loại tệp thống nhất theo đuôi tệp & MIME (an toàn với iOS Safari khi MIME trống hoặc đuôi viết hoa)
    function classifyUploadedFile(file) {
      if (!file) return 'invalid';
      const name = String(file.name || '').trim().toLowerCase();
      const mime = String(file.type || '').trim().toLowerCase();
      if (file.size === 0) return 'empty';
      if (/\.svg$/.test(name) || mime === 'image/svg+xml') return 'unsupported';
      if (/\.(jpg|jpeg|png|webp|heic|heif|gif|bmp|tif|tiff)$/.test(name)) return 'image';
      if (mime.startsWith('image/') && !/\.[a-z0-9]{1,8}$/.test(name)) return 'image';
      if (/\.pdf$/.test(name) || mime === 'application/pdf') return 'pdf';
      if (/\.(xlsx|xls|xlsm|xlsb|ods)$/.test(name) || /spreadsheetml|ms-excel|opendocument\.spreadsheet/.test(mime)) return 'excel';
      if (/\.(csv|tsv|txt)$/.test(name) || mime.startsWith('text/')) return 'text';
      if (/\.json$/.test(name) || mime === 'application/json') return 'json';
      if (/\.docx$/.test(name) || /wordprocessingml\.document/.test(mime)) return 'docx';
      if (/\.doc$/.test(name) || mime === 'application/msword') return 'doc_legacy';
      return 'unsupported';
    }

    async function handleDocxImport(file, opts) {
      const name = String(file && file.name || 'document.docx');
      if (typeof JSZip === 'undefined') {
        toast('Chưa tải được thư viện đọc Word (JSZip). Hãy kết nối mạng lần đầu hoặc đổi file sang .PDF/.TXT.', 'error');
        return;
      }
      toast(`Đang đọc file Word "${name}"...`, 'info');
      try {
        const buf = (typeof file.arrayBuffer === 'function')
          ? await file.arrayBuffer()
          : await new Promise((resolve, reject) => {
              const rd = new FileReader();
              rd.onerror = () => reject(new Error('Không thể đọc file Word trên thiết bị.'));
              rd.onload = (e) => resolve(e.target.result);
              rd.readAsArrayBuffer(file);
            });
        const zip = await JSZip.loadAsync(buf);
        const xmlFile = zip.file('word/document.xml');
        if (!xmlFile) {
          toast('File Word không có nội dung word/document.xml hợp lệ.', 'warn');
          return;
        }
        const xml = await xmlFile.async('string');
        const text = xml
          .replace(/<\/w:p>/gi, '\n')
          .replace(/<w:tab[^>]*\/>/gi, '\t')
          .replace(/<[^>]+>/g, '')
          .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
          .replace(/\n{3,}/g, '\n\n')
          .trim();
        if (!text) {
          toast('Không trích xuất được văn bản từ file Word này.', 'warn');
          return;
        }
        if (typeof switchTab === 'function') switchTab('scan');
        if (typeof switchScanTab === 'function') switchScanTab('summarize');
        const box = document.getElementById('contractInput');
        const isAppend = Boolean(opts && opts.append && box && String(box.value || '').trim());
        if (box) {
          box.value = isAppend
            ? `${box.value}\n\n=== TỆP: ${name} ===\n${text}`
            : (opts && opts.showHeader ? `=== TỆP: ${name} ===\n${text}` : text);
          if (typeof box.scrollIntoView === 'function') box.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        toast(`Đã nạp nội dung Word "${name}" (${text.length.toLocaleString('vi-VN')} ký tự) vào mục Tóm tắt văn bản.`, 'success');
      } catch (err) {
        toast('Lỗi đọc file Word: ' + (err && err.message ? err.message : err), 'error');
      }
    }

    async function routeUniversalFiles(fileList) {
      const files = Array.from(fileList || []).filter(Boolean);
      if (!files.length) return toast('Chưa chọn được tệp nào. Vui lòng thử lại.', 'warn');
      const images = [];
      const unsupported = [];
      let tableCount = 0;
      let docxCount = 0;
      let jsonCount = 0;
      const totalTables = files.filter((x) => { const k = classifyUploadedFile(x); return k === 'excel' || k === 'text'; }).length;
      const totalDocx = files.filter((x) => classifyUploadedFile(x) === 'docx').length;
      for (const f of files) {
        const kind = classifyUploadedFile(f);
        if (kind === 'image') {
          images.push(f);
        } else if (kind === 'pdf') {
          if (typeof switchTab === 'function') switchTab('scan');
          if (typeof switchScanTab === 'function') switchScanTab('capture');
          await handlePdfImport(f);
        } else if (kind === 'excel' || kind === 'text') {
          if (typeof switchTab === 'function') switchTab('scan');
          if (typeof switchScanTab === 'function') switchScanTab('analytics');
          await handleAnalyticsFile(f, { append: tableCount > 0 });
          tableCount++;
        } else if (kind === 'json') {
          if (jsonCount === 0) {
            await importBackupJson(f);
          } else {
            toast(`Chỉ mở 1 tệp sao lưu JSON mỗi lần (bỏ qua "${f.name}").`, 'warn');
          }
          jsonCount++;
        } else if (kind === 'docx') {
          await handleDocxImport(f, { append: docxCount > 0, showHeader: totalDocx > 1 });
          docxCount++;
        } else if (kind === 'doc_legacy') {
          toast(`"${f.name}" là định dạng Word cũ (.doc). Hãy lưu lại thành .docx hoặc .pdf rồi tải lên.`, 'warn');
        } else if (kind === 'empty') {
          toast(`Tệp "${f.name || 'không tên'}" đang rỗng (0 byte).`, 'warn');
        } else {
          unsupported.push(f.name || 'không rõ tên');
        }
      }
      if (images.length) {
        if (typeof switchTab === 'function') switchTab('scan');
        if (typeof switchScanTab === 'function') switchScanTab('capture');
        handleFilesSelected(images);
      }
      if (totalTables > 1 && tableCount > 1) {
        toast(`Đã nạp gộp đủ ${tableCount}/${totalTables} tệp bảng tính vào Phân tích dữ liệu.`, 'success');
      }
      if (totalDocx > 1 && docxCount > 1) {
        toast(`Đã nạp gộp đủ ${docxCount}/${totalDocx} tệp Word vào Tóm tắt văn bản.`, 'success');
      }
      if (unsupported.length) {
        toast(`Định dạng chưa hỗ trợ (${unsupported.join(', ')}). Hỗ trợ: Ảnh, PDF, Excel (.xlsx/.xls/.xlsm/.xlsb/.ods), CSV/TSV/TXT, Word (.docx), JSON sao lưu.`, 'warn');
      }
    }

    function onScanInputChange(kind, inputEl) {
      unlockScanPicker();
      if (!inputEl || !inputEl.files || !inputEl.files.length) return;
      const files = Array.from(inputEl.files);
      inputEl.value = '';
      if (kind === 'camera') {
        handleFilesSelected(files);
        return;
      }
      routeUniversalFiles(files);
    }

    window.addEventListener('focus', () => setTimeout(unlockScanPicker, 120));
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) setTimeout(unlockScanPicker, 120);
    });

    function handleFilesSelected(fileList) {
      if (!fileList || !fileList.length) return;
      Array.from(fileList).forEach((file) => {
        const _ft = String(file.type || '').toLowerCase(); const _fn = String(file.name || '').toLowerCase(); if (!_ft.startsWith('image/') && !/\.(jpg|jpeg|png|webp|heic|heif|gif|bmp|tif|tiff)$/.test(_fn)) return;
        const reader = new FileReader();
        reader.onload = async (e) => {
          const compressed = await compressImageDataUrl(e.target.result, 1600, 0.82);
          addScanPage(compressed);
        };
        reader.readAsDataURL(file);
      });
      const _cameraInput = document.getElementById('cameraInput'); if (_cameraInput) _cameraInput.value = '';
      const _galleryInput = document.getElementById('galleryInput'); if (_galleryInput) _galleryInput.value = '';
    }

    function compressImageDataUrl(src, maxSide = 1600, quality = 0.82) {
      return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
          let w = img.width, h = img.height;
          if (Math.max(w, h) > maxSide) {
            const scale = maxSide / Math.max(w, h);
            w = Math.round(w * scale);
            h = Math.round(h * scale);
          }
          const c = document.createElement('canvas');
          c.width = w; c.height = h;
          c.getContext('2d').drawImage(img, 0, 0, w, h);
          resolve(c.toDataURL('image/jpeg', quality));
        };
        img.onerror = () => resolve(src);
        img.src = src;
      });
    }

    function compressCanvasToDataUrl(canvas, maxSide = 1600, quality = 0.82) {
      let w = canvas.width, h = canvas.height;
      if (Math.max(w, h) > maxSide) {
        const scale = maxSide / Math.max(w, h);
        const c2 = document.createElement('canvas');
        c2.width = Math.round(w * scale);
        c2.height = Math.round(h * scale);
        c2.getContext('2d').drawImage(canvas, 0, 0, c2.width, c2.height);
        return Promise.resolve(c2.toDataURL('image/jpeg', quality));
      }
      return Promise.resolve(canvas.toDataURL('image/jpeg', quality));
    }

    function addScanPage(dataUrl) {
      const sizeKB = Math.round((dataUrl.length * 0.75) / 1024);
      APP.scanQueue.push({
        id: uid('pg'),
        origDataUrl: dataUrl,
        curDataUrl: dataUrl,
        rotation: 0,
        contrast: false,
        cropLevel: 0,
        sizeKB
      });
      APP.activePageIdx = APP.scanQueue.length - 1;
      renderScanQueue();
      renderActiveCanvas();
      populateAuditSelects();
      document.getElementById('pageStripWrap').classList.remove('hidden');
      document.getElementById('scanWorkspace').classList.remove('hidden');
    }

    function clearScanQueue() {
      APP.scanQueue = [];
      APP.activePageIdx = -1;
      document.getElementById('pageStripWrap').classList.add('hidden');
      document.getElementById('scanWorkspace').classList.add('hidden');
      document.getElementById('logicAlerts').innerHTML = '';
      document.getElementById('aiErrorBox').classList.add('hidden');
    }

    function renderScanQueue() {
      document.getElementById('pageCount').textContent = APP.scanQueue.length;
      const strip = document.getElementById('thumbStrip');
      strip.innerHTML = APP.scanQueue.map((p, idx) => `
        <div class="thumb-item ${idx === APP.activePageIdx ? 'active' : ''}" onclick="selectScanPage(${idx})">
          <img src="${p.curDataUrl}" alt="Trang ${idx + 1}" />
          <button class="thumb-del" onclick="event.stopPropagation(); removeScanPage(${idx})">×</button>
        </div>
      `).join('');
    }

    function selectScanPage(idx) {
      APP.activePageIdx = idx;
      renderScanQueue();
      renderActiveCanvas();
    }

    function removeScanPage(idx) {
      APP.scanQueue.splice(idx, 1);
      if (!APP.scanQueue.length) {
        clearScanQueue();
        return;
      }
      APP.activePageIdx = Math.min(APP.activePageIdx, APP.scanQueue.length - 1);
      renderScanQueue();
      renderActiveCanvas();
    }

    function renderActiveCanvas() {
      const page = APP.scanQueue[APP.activePageIdx];
      if (!page) return;
      const img = new Image();
      img.onload = () => {
        const crop = page.cropLevel || 0;
        const sx = Math.round(img.width * crop);
        const sy = Math.round(img.height * crop);
        const sw = Math.round(img.width * (1 - crop * 2));
        const sh = Math.round(img.height * (1 - crop * 2));

        const rot = ((page.rotation % 360) + 360) % 360;
        const isSwap = rot === 90 || rot === 270;
        const c = document.getElementById('previewCanvas');
        let tw = isSwap ? sh : sw;
        let th = isSwap ? sw : sh;
        if (Math.max(tw, th) > 1600) {
          const sc = 1600 / Math.max(tw, th);
          tw = Math.round(tw * sc);
          th = Math.round(th * sc);
        }
        c.width = tw;
        c.height = th;
        const ctx = c.getContext('2d');
        const mode = page.filterMode || (page.contrast ? 'bw' : 'original');
        ctx.save();
        ctx.translate(tw / 2, th / 2);
        ctx.rotate((rot * Math.PI) / 180);
        if (mode === 'bw') {
          ctx.filter = 'grayscale(1) contrast(1.65) brightness(1.08)';
        } else if (mode === 'enhance') {
          ctx.filter = 'contrast(1.18) brightness(1.05) saturate(1.08)';
        } else if (mode === 'color_clean') {
          ctx.filter = 'contrast(1.26) brightness(1.16) saturate(1.12)';
        }
        const dw = isSwap ? th : tw;
        const dh = isSwap ? tw : th;
        ctx.drawImage(img, sx, sy, sw, sh, -dw / 2, -dh / 2, dw, dh);
        ctx.restore();

        // Làm trắng nền giấy bị đổ bóng nhẹ (giữ nguyên mực xanh/con dấu đỏ)
        if (mode === 'color_clean' || mode === 'bw') {
          try {
            const imgData = ctx.getImageData(0, 0, tw, th);
            applySmartPaperClean(imgData.data, mode);
            ctx.putImageData(imgData, 0, 0);
          } catch (e) {}
        }

        const outUrl = c.toDataURL('image/jpeg', 0.84);
        page.curDataUrl = outUrl;
        page.sizeKB = Math.round((outUrl.length * 0.75) / 1024);
        const qSuffix = typeof page.qualityScore === 'number' ? ` • Nét ${page.qualityScore}/100` : '';
        document.getElementById('imgMetaInfo').textContent = `${tw}×${th}px • ~${page.sizeKB}KB${qSuffix}`;
        const btnContrast = document.getElementById('btnContrast');
        if (btnContrast) {
          btnContrast.classList.toggle('btn-primary', mode === 'bw');
          btnContrast.classList.toggle('btn-secondary', mode !== 'bw');
        }
        document.querySelectorAll('#scanFilterBar [data-sfilter]').forEach((b) => {
          const active = b.getAttribute('data-sfilter') === mode;
          b.classList.toggle('btn-primary', active);
          b.classList.toggle('btn-secondary', !active);
        });
        renderScanQueue();
      };
      img.src = page.origDataUrl;
    }

    function applySmartPaperClean(data, mode) {
      for (let i = 0; i < data.length; i += 4) {
        const r = data[i], g = data[i + 1], b = data[i + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        if (mode === 'bw') {
          // Ngưỡng thích ứng đơn giản giữ chữ rõ, nền trắng sạch
          const v = lum > 176 ? 255 : (lum < 85 ? Math.max(0, Math.round(lum * 0.65)) : Math.round((lum - 85) * 2.4));
          data[i] = data[i + 1] = data[i + 2] = Math.max(0, Math.min(255, v));
        } else if (mode === 'color_clean') {
          const sat = Math.max(r, g, b) - Math.min(r, g, b);
          // Chỉ nâng nền giấy ít màu, giữ nguyên con dấu đỏ và chữ ký mực xanh
          if (sat < 36 && lum > 158) {
            const lift = Math.min(255, Math.round(lum + (255 - lum) * 0.72));
            const delta = lift - lum;
            data[i] = Math.min(255, Math.round(r + delta));
            data[i + 1] = Math.min(255, Math.round(g + delta));
            data[i + 2] = Math.min(255, Math.round(b + delta));
          }
        }
      }
    }

    function setScanFilterMode(mode) {
      const p = APP.scanQueue[APP.activePageIdx];
      if (!p) return;
      p.filterMode = mode;
      p.contrast = mode === 'bw';
      renderActiveCanvas();
    }

    function rotateCurrentImage() {
      const p = APP.scanQueue[APP.activePageIdx];
      if (!p) return;
      p.rotation = (p.rotation + 90) % 360;
      renderActiveCanvas();
    }
    function cropCurrentImage(step) {
      const p = APP.scanQueue[APP.activePageIdx];
      if (!p) return;
      p.cropLevel = Math.min(0.24, (p.cropLevel || 0) + step);
      renderActiveCanvas();
    }
    function toggleContrast() {
      const p = APP.scanQueue[APP.activePageIdx];
      if (!p) return;
      const next = (p.filterMode || (p.contrast ? 'bw' : 'original')) === 'bw' ? 'original' : 'bw';
      p.filterMode = next;
      p.contrast = next === 'bw';
      renderActiveCanvas();
    }
    function resetCurrentImage() {
      const p = APP.scanQueue[APP.activePageIdx];
      if (!p) return;
      p.rotation = 0; p.cropLevel = 0; p.contrast = false; p.filterMode = 'original';
      renderActiveCanvas();
    }

