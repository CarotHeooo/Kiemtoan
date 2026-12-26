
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
      try { input.value = ''; } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-smart-scan-import-image]', e && e.message ? e.message : e); }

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

    function clearScanQueue(skipConfirm) {
      const q = Array.isArray(APP.scanQueue) ? APP.scanQueue : [];
      if (!skipConfirm && q.length > 0 && typeof window !== 'undefined' && typeof window.confirm === 'function') {
        if (!window.confirm(`Xóa ${q.length} trang đang chờ trong hàng đợi quét?`)) return false;
      }
      q.forEach((p) => {
        if (!p || typeof URL === 'undefined' || typeof URL.revokeObjectURL !== 'function') return;
        ['curDataUrl', 'origDataUrl', 'previewUrl'].forEach((k) => {
          if (typeof p[k] === 'string' && p[k].startsWith('blob:')) {
            try { URL.revokeObjectURL(p[k]); } catch (_) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-smart-scan-import-image]', _ && _.message ? _.message : _); }
          }
        });
      });
      APP.scanQueue = [];
      APP.activePageIdx = -1;
      document.getElementById('pageStripWrap').classList.add('hidden');
      document.getElementById('scanWorkspace').classList.add('hidden');
      document.getElementById('logicAlerts').innerHTML = '';
      document.getElementById('aiErrorBox').classList.add('hidden');
      return true;
    }

    function renderScanQueue() {
      document.getElementById('pageCount').textContent = APP.scanQueue.length;
      const strip = document.getElementById('thumbStrip');
      strip.innerHTML = APP.scanQueue.map((p, idx) => `
        <div class="thumb-item ${idx === APP.activePageIdx ? 'active' : ''}" data-ap-act="selectScanPage" data-ap-a="${idx}">
          <img src="${p.curDataUrl}" alt="Trang ${idx + 1}" />
          <button class="thumb-del" data-ap-stop="1" data-ap-act="removeScanPage" data-ap-a="${idx}">×</button>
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
          } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-smart-scan-import-image]', e && e.message ? e.message : e); }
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
