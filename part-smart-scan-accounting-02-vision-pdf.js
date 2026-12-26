  // ==================== HASHING (SHA-256 + PERCEPTUAL dHash) ====================
  async function sha256Hex(textOrBytes) {
    try {
      if (global.crypto && global.crypto.subtle) {
        const data = typeof textOrBytes === 'string'
          ? new TextEncoder().encode(textOrBytes)
          : textOrBytes;
        const buf = await global.crypto.subtle.digest('SHA-256', data);
        return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
      }
    } catch (e) {
      // fallback below
    }
    const s = typeof textOrBytes === 'string' ? textOrBytes : Array.from(textOrBytes || []).join(',');
    let h1 = 0x811c9dc5;
    let h2 = 0x01000193;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      h1 ^= c;
      h1 = Math.imul(h1, 0x01000193) >>> 0;
      h2 = (Math.imul(h2, 31) + c) >>> 0;
    }
    return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
  }

  // 64-bit difference hash (9x8 grayscale grid)
  function computeDHashFromImageData(rgba, width, height) {
    const gw = 9;
    const gh = 8;
    const gray = new Float32Array(gw * gh);
    for (let y = 0; y < gh; y++) {
      const sy = Math.min(height - 1, Math.floor((y + 0.5) * height / gh));
      for (let x = 0; x < gw; x++) {
        const sx = Math.min(width - 1, Math.floor((x + 0.5) * width / gw));
        const idx = (sy * width + sx) * 4;
        gray[y * gw + x] = 0.299 * rgba[idx] + 0.587 * rgba[idx + 1] + 0.114 * rgba[idx + 2];
      }
    }
    let hex = '';
    for (let y = 0; y < gh; y++) {
      let byte = 0;
      for (let x = 0; x < 8; x++) {
        const bit = gray[y * gw + x] > gray[y * gw + x + 1] ? 1 : 0;
        byte = (byte << 1) | bit;
      }
      hex += byte.toString(16).padStart(2, '0');
    }
    return hex;
  }

  function hammingDistanceHex(a, b) {
    if (!a || !b || a.length !== b.length) return 64;
    let dist = 0;
    for (let i = 0; i < a.length; i++) {
      let x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
      while (x) { dist += x & 1; x >>= 1; }
    }
    return dist;
  }

  // ==================== REAL COMPUTER VISION (EDGE, HOMOGRAPHY, ENHANCE) ====================
  // Sobel edge-based document quad detector (returns normalized corners 0..1 + confidence)
  function detectDocumentCorners(imageData) {
    const w = imageData.width;
    const h = imageData.height;
    const data = imageData.data;
    const gray = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) {
      gray[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
    }

    // Sobel gradient magnitude
    const edgePts = [];
    const stride = Math.max(1, Math.floor(Math.min(w, h) / 180));
    let sumMag = 0;
    let cntMag = 0;
    for (let y = 2; y < h - 2; y += stride) {
      for (let x = 2; x < w - 2; x += stride) {
        const gx = -gray[(y - 1) * w + (x - 1)] + gray[(y - 1) * w + (x + 1)]
          - 2 * gray[y * w + (x - 1)] + 2 * gray[y * w + (x + 1)]
          - gray[(y + 1) * w + (x - 1)] + gray[(y + 1) * w + (x + 1)];
        const gy = -gray[(y - 1) * w + (x - 1)] - 2 * gray[(y - 1) * w + x] - gray[(y - 1) * w + (x + 1)]
          + gray[(y + 1) * w + (x - 1)] + 2 * gray[(y + 1) * w + x] + gray[(y + 1) * w + (x + 1)];
        const mag = Math.hypot(gx, gy);
        sumMag += mag;
        cntMag++;
        if (mag > 65) edgePts.push([x, y, mag]);
      }
    }

    const avgMag = cntMag ? sumMag / cntMag : 0;
    if (edgePts.length < 30 || avgMag < 4) {
      return {
        detected: false,
        confidence: 0,
        corners: [{ x: 0.04, y: 0.04 }, { x: 0.96, y: 0.04 }, { x: 0.96, y: 0.96 }, { x: 0.04, y: 0.96 }],
        reason: 'Ảnh ít tương phản, không tự xác định được mép tài liệu — vui lòng kéo chỉnh 4 góc thủ công.'
      };
    }

    // Extreme points for TL, TR, BR, BL using sum/diff projections
    let tl = edgePts[0], tr = edgePts[0], br = edgePts[0], bl = edgePts[0];
    let minSum = Infinity, maxSum = -Infinity, minDiff = Infinity, maxDiff = -Infinity;
    for (let i = 0; i < edgePts.length; i++) {
      const [x, y] = edgePts[i];
      const s = x + y;
      const d = x - y;
      if (s < minSum) { minSum = s; tl = edgePts[i]; }
      if (s > maxSum) { maxSum = s; br = edgePts[i]; }
      if (d > maxDiff) { maxDiff = d; tr = edgePts[i]; }
      if (d < minDiff) { minDiff = d; bl = edgePts[i]; }
    }

    const area = 0.5 * Math.abs(
      (tl[0] * tr[1] - tr[0] * tl[1]) +
      (tr[0] * br[1] - br[0] * tr[1]) +
      (br[0] * bl[1] - bl[0] * br[1]) +
      (bl[0] * tl[1] - tl[0] * bl[1])
    );
    const ratio = area / (w * h);
    const detected = ratio >= 0.18 && ratio <= 0.99;
    const confidence = detected ? Math.min(92, Math.round(45 + Math.min(ratio, 0.85) * 52)) : 28;

    if (!detected) {
      return {
        detected: false,
        confidence,
        corners: [{ x: 0.05, y: 0.05 }, { x: 0.95, y: 0.05 }, { x: 0.95, y: 0.95 }, { x: 0.05, y: 0.95 }],
        reason: 'Diện tích vùng nhận diện bất thường — vui lòng kéo chỉnh 4 góc thủ công.'
      };
    }

    return {
      detected: true,
      confidence,
      areaRatio: Number(ratio.toFixed(3)),
      corners: [
        { x: Math.max(0, Math.min(1, tl[0] / w)), y: Math.max(0, Math.min(1, tl[1] / h)) },
        { x: Math.max(0, Math.min(1, tr[0] / w)), y: Math.max(0, Math.min(1, tr[1] / h)) },
        { x: Math.max(0, Math.min(1, br[0] / w)), y: Math.max(0, Math.min(1, br[1] / h)) },
        { x: Math.max(0, Math.min(1, bl[0] / w)), y: Math.max(0, Math.min(1, bl[1] / h)) }
      ],
      reason: 'Đã phát hiện 4 góc tài liệu bằng Sobel edge map.'
    };
  }

  // Solve 8x8 linear system for projective homography H (dst -> src)
  function solveLinear8(A, b) {
    const n = 8;
    const M = A.map((row, i) => row.slice().concat([b[i]]));
    for (let i = 0; i < n; i++) {
      let maxRow = i;
      for (let r = i + 1; r < n; r++) {
        if (Math.abs(M[r][i]) > Math.abs(M[maxRow][i])) maxRow = r;
      }
      const tmp = M[i]; M[i] = M[maxRow]; M[maxRow] = tmp;
      const pivot = M[i][i];
      if (Math.abs(pivot) < 1e-10) return null;
      for (let c = i; c <= n; c++) M[i][c] /= pivot;
      for (let r = 0; r < n; r++) {
        if (r === i) continue;
        const factor = M[r][i];
        for (let c = i; c <= n; c++) M[r][c] -= factor * M[i][c];
      }
    }
    return M.map((row) => row[n]);
  }

  function computeHomography(dstPts, srcPts) {
    const A = [];
    const b = [];
    for (let i = 0; i < 4; i++) {
      const x = dstPts[i].x, y = dstPts[i].y;
      const u = srcPts[i].x, v = srcPts[i].y;
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
      b.push(u);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
      b.push(v);
    }
    const h = solveLinear8(A, b);
    if (!h) return null;
    return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
  }

  // Real perspective warp using homography (works in browser canvas)
  function warpPerspective(srcCanvas, cornersNorm, filterMode, rotationDeg) {
    const sw = srcCanvas.width;
    const sh = srcCanvas.height;
    const srcPts = cornersNorm.map((c) => ({ x: c.x * sw, y: c.y * sh }));
    const widthTop = Math.hypot(srcPts[1].x - srcPts[0].x, srcPts[1].y - srcPts[0].y);
    const widthBot = Math.hypot(srcPts[2].x - srcPts[3].x, srcPts[2].y - srcPts[3].y);
    const heightL = Math.hypot(srcPts[3].x - srcPts[0].x, srcPts[3].y - srcPts[0].y);
    const heightR = Math.hypot(srcPts[2].x - srcPts[1].x, srcPts[2].y - srcPts[1].y);
    let dw = Math.max(200, Math.round(Math.max(widthTop, widthBot)));
    let dh = Math.max(200, Math.round(Math.max(heightL, heightR)));
    const maxDim = 1500;
    if (dw > maxDim || dh > maxDim) {
      const scale = maxDim / Math.max(dw, dh);
      dw = Math.round(dw * scale);
      dh = Math.round(dh * scale);
    }

    const dstPts = [{ x: 0, y: 0 }, { x: dw - 1, y: 0 }, { x: dw - 1, y: dh - 1 }, { x: 0, y: dh - 1 }];
    const H = computeHomography(dstPts, srcPts);
    const sCtx = srcCanvas.getContext('2d');
    const srcData = sCtx.getImageData(0, 0, sw, sh).data;

    const outCanvas = document.createElement('canvas');
    outCanvas.width = dw;
    outCanvas.height = dh;
    const oCtx = outCanvas.getContext('2d');
    const outImg = oCtx.createImageData(dw, dh);
    const out = outImg.data;

    if (H) {
      for (let y = 0; y < dh; y++) {
        for (let x = 0; x < dw; x++) {
          const denom = H[6] * x + H[7] * y + H[8];
          const sx = Math.round((H[0] * x + H[1] * y + H[2]) / denom);
          const sy = Math.round((H[3] * x + H[4] * y + H[5]) / denom);
          const oIdx = (y * dw + x) * 4;
          if (sx >= 0 && sx < sw && sy >= 0 && sy < sh) {
            const sIdx = (sy * sw + sx) * 4;
            out[oIdx] = srcData[sIdx];
            out[oIdx + 1] = srcData[sIdx + 1];
            out[oIdx + 2] = srcData[sIdx + 2];
            out[oIdx + 3] = 255;
          } else {
            out[oIdx] = 255; out[oIdx + 1] = 255; out[oIdx + 2] = 255; out[oIdx + 3] = 255;
          }
        }
      }
      applyFilterToImageData(outImg, filterMode || 'document');
      oCtx.putImageData(outImg, 0, 0);
    } else {
      oCtx.drawImage(srcCanvas, 0, 0, dw, dh);
      const fallbackImg = oCtx.getImageData(0, 0, dw, dh);
      applyFilterToImageData(fallbackImg, filterMode || 'document');
      oCtx.putImageData(fallbackImg, 0, 0);
    }

    const rot = ((Number(rotationDeg) || 0) % 360 + 360) % 360;
    if (rot === 0) return outCanvas;
    const rCanvas = document.createElement('canvas');
    if (rot === 90 || rot === 270) {
      rCanvas.width = dh;
      rCanvas.height = dw;
    } else {
      rCanvas.width = dw;
      rCanvas.height = dh;
    }
    const rCtx = rCanvas.getContext('2d');
    rCtx.translate(rCanvas.width / 2, rCanvas.height / 2);
    rCtx.rotate((rot * Math.PI) / 180);
    rCtx.drawImage(outCanvas, -dw / 2, -dh / 2);
    return rCanvas;
  }

  // Image enhancement: color (kept crisp), document (contrast boost), bw (Otsu threshold)
  function applyFilterToImageData(imageData, mode) {
    const d = imageData.data;
    const n = imageData.width * imageData.height;
    if (mode === 'color') return imageData;

    if (mode === 'bw') {
      const hist = new Uint32Array(256);
      const lum = new Uint8Array(n);
      for (let i = 0; i < n; i++) {
        const g = Math.round(0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]);
        lum[i] = g;
        hist[g]++;
      }
      // Otsu threshold
      let sum = 0;
      for (let t = 0; t < 256; t++) sum += t * hist[t];
      let sumB = 0, wB = 0, maxVar = 0, threshold = 140;
      for (let t = 0; t < 256; t++) {
        wB += hist[t];
        if (!wB) continue;
        const wF = n - wB;
        if (!wF) break;
        sumB += t * hist[t];
        const mB = sumB / wB;
        const mF = (sum - sumB) / wF;
        const v = wB * wF * (mB - mF) * (mB - mF);
        if (v > maxVar) { maxVar = v; threshold = t; }
      }
      for (let i = 0; i < n; i++) {
        const val = lum[i] > threshold ? 255 : 0;
        d[i * 4] = val; d[i * 4 + 1] = val; d[i * 4 + 2] = val;
      }
      return imageData;
    }

    // 'document': boost contrast + whiten light paper background
    for (let i = 0; i < n; i++) {
      const p = i * 4;
      for (let c = 0; c < 3; c++) {
        let v = (d[p + c] - 128) * 1.32 + 138;
        if (v > 228) v = 255;
        d[p + c] = Math.max(0, Math.min(255, Math.round(v)));
      }
    }
    return imageData;
  }

  // Edge dark-ink cutoff check (detects possible cropped content near borders)
  function checkBorderCutoff(imageData) {
    const w = imageData.width;
    const h = imageData.height;
    const d = imageData.data;
    const pad = Math.max(2, Math.round(Math.min(w, h) * 0.015));
    let dark = 0;
    let total = 0;
    for (let x = 0; x < w; x += 2) {
      for (const y of [pad, h - 1 - pad]) {
        const idx = (y * w + x) * 4;
        const g = 0.299 * d[idx] + 0.587 * d[idx + 1] + 0.114 * d[idx + 2];
        if (g < 85) dark++;
        total++;
      }
    }
    for (let y = 0; y < h; y += 2) {
      for (const x of [pad, w - 1 - pad]) {
        const idx = (y * w + x) * 4;
        const g = 0.299 * d[idx] + 0.587 * d[idx + 1] + 0.114 * d[idx + 2];
        if (g < 85) dark++;
        total++;
      }
    }
    const ratio = total ? dark / total : 0;
    return { ratio: Number(ratio.toFixed(3)), suspected: ratio > 0.28 };
  }

  // ==================== PURE-JS MULTI-PAGE PDF 1.4 BUILDER ====================
  function base64ToUint8(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function buildMultiPagePdf(jpegPages) {
    // jpegPages: [{ dataUrl, width, height }]
    const encoder = new TextEncoder();
    const chunks = [];
    let offset = 0;
    const offsets = [0];

    function pushStr(str) {
      const bytes = encoder.encode(str);
      chunks.push(bytes);
      offset += bytes.length;
    }
    function pushBytes(bytes) {
      chunks.push(bytes);
      offset += bytes.length;
    }
    function startObj(id) {
      offsets[id] = offset;
      pushStr(`${id} 0 obj\n`);
    }
    function endObj() {
      pushStr('\nendobj\n');
    }

    pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

    const n = jpegPages.length;
    const pagesObjId = 2;
    const firstPageObjId = 3;
    const kids = [];
    for (let i = 0; i < n; i++) kids.push(`${firstPageObjId + i * 3} 0 R`);

    startObj(1);
    pushStr(`<< /Type /Catalog /Pages ${pagesObjId} 0 R >>`);
    endObj();

    startObj(2);
    pushStr(`<< /Type /Pages /Kids [ ${kids.join(' ')} ] /Count ${n} >>`);
    endObj();

    for (let i = 0; i < n; i++) {
      const p = jpegPages[i];
      const pageId = firstPageObjId + i * 3;
      const contentId = pageId + 1;
      const imgId = pageId + 2;
      const pw = 595.28; // A4 width pt
      const ph = Math.max(200, Math.min(841.89, pw * ((p.height || 1400) / (p.width || 1000))));
      const drawW = pw;
      const drawH = ph;
      const b64 = String(p.dataUrl || '').split(',')[1] || '';
      const imgBytes = base64ToUint8(b64);

      startObj(pageId);
      pushStr(`<< /Type /Page /Parent ${pagesObjId} 0 R /MediaBox [0 0 ${pw.toFixed(2)} ${ph.toFixed(2)}] /Resources << /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>`);
      endObj();

      const stream = `q\n${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} 0 0 cm\n/Im0 Do\nQ\n`;
      startObj(contentId);
      pushStr(`<< /Length ${stream.length} >>\nstream\n${stream}endstream`);
      endObj();

      startObj(imgId);
      pushStr(`<< /Type /XObject /Subtype /Image /Width ${p.width || 1000} /Height ${p.height || 1400} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${imgBytes.length} >>\nstream\n`);
      pushBytes(imgBytes);
      pushStr('\nendstream');
      endObj();
    }

    const xrefOffset = offset;
    const totalObjs = offsets.length;
    pushStr(`xref\n0 ${totalObjs}\n0000000000 65535 f \n`);
    for (let i = 1; i < totalObjs; i++) {
      pushStr(String(offsets[i]).padStart(10, '0') + ' 00000 n \n');
    }
    pushStr(`trailer\n<< /Size ${totalObjs} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);

    const totalLen = chunks.reduce((s, c) => s + c.length, 0);
    const merged = new Uint8Array(totalLen);
    let pos = 0;
    for (const c of chunks) { merged.set(c, pos); pos += c.length; }
    return merged;
  }

  // ==================== AI DOCUMENT RECOGNITION (20 TYPES) ====================
  function classifyDocument(rawText) {
    const t = normText(rawText);
    if (!t) {
      return {
        primary: DOC_TYPES.find((d) => d.id === 'other'),
        candidates: [{ id: 'other', name: 'Chứng từ kế toán khác', confidence: 0 }],
        multiDetected: [],
        needsUserConfirmation: true,
        reason: 'Chưa có văn bản OCR để nhận diện.'
      };
    }

    const scored = DOC_TYPES.filter((d) => d.id !== 'other').map((d) => {
      let hits = 0;
      d.kw.forEach((kw) => {
        if (t.includes(normText(kw))) hits += kw.includes(' ') ? 2 : 1;
      });
      const maxPts = Math.max(2, d.kw.reduce((s, k) => s + (k.includes(' ') ? 2 : 1), 0));
      let conf = Math.min(96, Math.round((hits / maxPts) * 120));
      // Strong exact-phrase boost for Vietnamese primary headings
      if ((d.id === 'vat_in' || d.id === 'vat_out') && t.includes('hoa don gia tri gia tang')) conf = Math.max(conf, 84);
      if (d.id === 'receipt' && t.includes('phieu thu')) conf = Math.max(conf, 88);
      if (d.id === 'payment' && t.includes('phieu chi')) conf = Math.max(conf, 88);
      if (d.id === 'stock_in' && t.includes('phieu nhap kho')) conf = Math.max(conf, 88);
      if (d.id === 'stock_out' && t.includes('phieu xuat kho')) conf = Math.max(conf, 88);
      if (d.id === 'bank_statement' && (t.includes('sao ke') || t.includes('bank statement'))) conf = Math.max(conf, 86);
      if (d.id === 'payment_order' && t.includes('uy nhiem chi')) conf = Math.max(conf, 85);
      if (d.id === 'debit_note' && t.includes('giay bao no')) conf = Math.max(conf, 85);
      if (d.id === 'credit_note' && t.includes('giay bao co')) conf = Math.max(conf, 85);
      return { id: d.id, name: d.name, voucherType: d.voucherType, hits, confidence: conf };
    }).filter((x) => x.hits > 0).sort((a, b) => b.confidence - a.confidence);

    if (!scored.length) {
      return {
        primary: DOC_TYPES.find((d) => d.id === 'other'),
        candidates: [{ id: 'other', name: 'Chứng từ kế toán khác', confidence: 20 }],
        multiDetected: [],
        needsUserConfirmation: true,
        reason: 'Không đủ từ khóa đặc trưng — vui lòng tự chọn loại chứng từ.'
      };
    }

    // Phan biet mua/ban bang MST doanh nghiep nam o muc Nguoi ban hay Nguoi mua
    try {
      const myMst = currentCompanyMst().replace(/[^0-9-]/g, '');
      if (myMst && t.includes('hoa don')) {
        const iBan = t.indexOf('nguoi ban'); const iMua = t.indexOf('nguoi mua');
        const iMine = t.replace(/[^0-9a-z-]/g, ' ').indexOf(myMst);
        const rawMine = t.indexOf(myMst);
        const pos = rawMine >= 0 ? rawMine : iMine;
        if (pos >= 0 && iBan >= 0 && iMua > iBan) {
          const isSeller = pos > iBan && pos < iMua;
          const isBuyer = pos > iMua;
          scored.forEach((x) => {
            if (isSeller && x.id === 'vat_out') x.confidence = 96;
            if (isSeller && x.id === 'vat_in') x.confidence = Math.min(x.confidence, 40);
            if (isBuyer && x.id === 'vat_in') x.confidence = 96;
            if (isBuyer && x.id === 'vat_out') x.confidence = Math.min(x.confidence, 40);
          });
          scored.sort((a, b) => b.confidence - a.confidence);
        }
      }
    } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:part-smart-scan-accounting-02-vision-pdf]', e && e.message ? e.message : e); }
    // 6c app tu doan mua/ban khi chua khop MST
    if (t.includes('hoa don')) {
      const sellScore = ['ban hang', 'xuat ban', 'khach hang', 'ben mua'].filter((k) => t.includes(k)).length;
      const buyScore = ['mua vao', 'nhap mua', 'nha cung cap', 'ben ban'].filter((k) => t.includes(k)).length;
      scored.forEach((x) => {
        if (sellScore > buyScore && x.id === 'vat_out') x.confidence = Math.max(x.confidence, 88);
        if (sellScore > buyScore && x.id === 'vat_in') x.confidence = Math.min(x.confidence, 70);
        if (buyScore > sellScore && x.id === 'vat_in') x.confidence = Math.max(x.confidence, 88);
        if (buyScore > sellScore && x.id === 'vat_out') x.confidence = Math.min(x.confidence, 70);
      });
      scored.sort((a, b) => b.confidence - a.confidence);
    }
    const top = scored[0];
    const second = scored[1];
    const multiDetected = scored.filter((x) => x.confidence >= 55);
    const hasTie = t.includes('hoa don') && second && ((top.id === 'vat_in' && second.id === 'vat_out') || (top.id === 'vat_out' && second.id === 'vat_in')) && Math.abs(top.confidence - second.confidence) < 5;
    const ambiguous = hasTie || top.confidence < 60 || (second && top.confidence - second.confidence < 15);

    return {
      primary: DOC_TYPES.find((d) => d.id === top.id),
      candidates: scored.slice(0, 5),
      multiDetected,
      needsUserConfirmation: ambiguous,
      reason: ambiguous
        ? 'Độ chắc chắn chưa cao hoặc có nhiều loại chứng từ gần nhau — cần người dùng xác nhận.'
        : `Nhận diện tự động (${top.confidence}%).`
    };
  }

