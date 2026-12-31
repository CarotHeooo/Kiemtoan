
function computeCrossCheckAuditFacts(docs) {
      const list = Array.isArray(docs) ? docs : [];
      const dupDocNo = [];
      const seenDocNo = new Map();
      const dupCombo = [];
      const seenCombo = new Map();
      const mathErrors = [];
      const missingControl = [];
      const vendorTaxMap = new Map();
      const taxVendorMap = new Map();
      const invalidTaxCodes = [];
      let sumSubtotal = 0, sumVat = 0, sumTotal = 0;

      list.forEach((d, idx) => {
        const stt = idx + 1;
        const docNo = String(d && d.doc_number || '').trim();
        const vendor = String(d && d.vendor || '').trim();
        const tax = String(d && d.tax_code || '').trim();
        const date = String(d && d.doc_date || '').trim();
        const sub = Number(d && d.subtotal) || 0;
        const vat = Number(d && d.vat) || 0;
        const tot = Number(d && d.total) || 0;

        sumSubtotal += sub;
        sumVat += vat;
        sumTotal += tot;

        const vendorNorm = _normVendorName(vendor);
        const taxClean = tax.replace(/\s+/g, '');
        if (docNo) {
          const partyKey = buildDocPartyKey(d);
          const k = `${partyKey}|${docNo.toLowerCase()}`;
          if (seenDocNo.has(k)) dupDocNo.push({ so_ct: docNo, ncc: vendor || taxClean, dong: [seenDocNo.get(k), stt] });
          else seenDocNo.set(k, stt);
        }
        if (vendor && tot > 0 && date) {
          const ck = `${vendorNorm || vendor.toLowerCase()}|${date}|${tot}`;
          if (seenCombo.has(ck)) dupCombo.push({ ncc: vendor, ngay: date, tong_tien: tot, dong: [seenCombo.get(ck), stt] });
          else seenCombo.set(ck, stt);
        }
        const mm = evalMathMismatch(d.subtotal, d.vat, d.total, getAuditMateriality(d.audit_id));
        if (mm) {
          mathErrors.push({
            so_ct: docNo || `Dòng ${stt}`,
            truoc_vat: sub,
            vat,
            tong_tien: tot,
            chenh_lech: mm.diff,
            ty_le_lech_pct: mm.pctDiff,
            muc_do: mm.muc_do
          });
        }
        if (vendor && taxClean) {
          const vk = vendorNorm || vendor.toLowerCase();
          if (!vendorTaxMap.has(vk)) vendorTaxMap.set(vk, new Set());
          vendorTaxMap.get(vk).add(taxClean);
          if (!taxVendorMap.has(taxClean)) taxVendorMap.set(taxClean, new Set());
          taxVendorMap.get(taxClean).add(vk);
        }
        if (taxClean && !/^\d{10}(?:-\d{3})?$/.test(taxClean)) {
          invalidTaxCodes.push({ so_ct: docNo || `Dòng ${stt}`, mst: taxClean });
        }
        const signed = isSignedDoc(d);
        if (!signed || !String(d.approver || '').trim()) {
          missingControl.push({
            so_ct: docNo || `Dòng ${stt}`,
            thieu_chu_ky: !signed,
            thieu_nguoi_duyet: !String(d.approver || '').trim()
          });
        }
      });

      const taxConflicts = [];
      vendorTaxMap.forEach((taxSet, vk) => {
        if (taxSet.size > 1) taxConflicts.push({ ncc: vk, so_luong_mst_khac_nhau: taxSet.size });
      });

      const mstMultiVendor = [];
      taxVendorMap.forEach((vSet, mst) => {
        if (vSet.size > 1) mstMultiVendor.push({ mst, so_ten_ncc_khac_nhau: vSet.size });
      });

      return {
        so_chung_tu: list.length,
        tong_truoc_vat: sumSubtotal,
        tong_vat: sumVat,
        tong_cong: sumTotal,
        trung_so_ct: dupDocNo,
        nghi_trung_ncc_ngay_tien: dupCombo,
        sai_lech_so_hoc: mathErrors,
        ncc_nhieu_mst_khac_nhau: taxConflicts,
        mst_nhieu_ncc_khac_nhau: mstMultiVendor,
        mst_sai_dinh_dang: invalidTaxCodes,
        thieu_kiem_soat_duyet_ky: missingControl
      };
    }

async function runAiCrossCheck() {
      const docs = getSelectedCrossCheckDocs();
      if (docs.length < 2) return toast('Chọn tối thiểu 2 chứng từ để đối chiếu AI', 'warn');
      const btn = document.getElementById('btnAiCrossCheck');
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner"></span> Đang đối chiếu...';
      try {
        const cleanDocs = docs.map((d, idx) => ({
          STT: idx + 1,
          Loại: d.doc_type,
          Số_CT: d.doc_number,
          Ngày: d.doc_date,
          Nhà_cung_cấp: d.vendor,
          MST: maskSensitiveText(d.tax_code),
          Trước_VAT: d.subtotal,
          Thuế_VAT: d.vat,
          Tổng_tiền: d.total,
          Người_duyệt: d.approver,
          Có_chữ_ký: isSignedDoc(d) ? 'Có' : (String(d.has_signature || '').trim() || 'Chưa rõ/Không'),
          Ghi_chú: maskSensitiveText(d.notes)
        }));
        const preCalc = computeCrossCheckAuditFacts(docs);
        const reply = await callAI({
          system: 'Bạn là kiểm toán viên nội bộ cao cấp. BẮT BUỘC trả lời 100% bằng tiếng Việt có dấu (không dùng tiếng Anh cho tiêu đề, nhãn hay kết luận). Không kẻ bảng rộng nhiều cột (tối ưu màn hình iPhone). Bạn được cung cấp sẵn kết quả kiểm toán số học tính bằng code (PHAN_TICH_SO_HOC_BANG_CODE) — HÃY DÙNG CHÍNH XÁC các con số và cảnh báo đó, không tự nhẩm lại phép cộng trừ. Trình bày ngắn gọn theo đúng 3 mục: (1) Tóm tắt chứng từ & tổng giá trị đã đối chiếu, (2) Sai lệch & dấu hiệu trùng lặp/bất thường (trích dẫn đúng Số_CT), (3) Giả thuyết cần xác minh & thủ tục kiểm tra tiếp theo. Chỉ dựa trên dữ liệu cung cấp, không tự bịa quy định nội bộ hoặc kết luận gian lận khi thiếu bằng chứng.',
          userText: JSON.stringify({ PHAN_TICH_SO_HOC_BANG_CODE: preCalc, CHUNG_TU: cleanDocs }, null, 2)
        });
        const out = document.getElementById('crossCheckResult');
        out.classList.remove('hidden');
        const unmasked = unmaskSensitiveText(reply);
        out.innerHTML = `<div class="card-title">Phân tích đối chiếu chéo bằng AI</div><div class="text-sm">${typeof renderSimpleAiMarkdown === 'function' ? renderSimpleAiMarkdown(unmasked) : esc(unmasked)}</div>`;
        await addLog('AI đối chiếu chéo', `Đã đối chiếu ${docs.length} chứng từ.`);
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = '✨ Đối chiếu bằng AI';
      }
    }

    function runAnomalyScan() {
      const findings = [];
      const docs = APP.documents;

      // 1. Trùng số hóa đơn + MST/NCC (dùng Map tránh đụng prototype)
      const seenKey = new Map();
      docs.forEach((d) => {
        if (!d.doc_number) return;
        const k = `${buildDocPartyKey(d)}|${d.doc_number.trim().toLowerCase()}`;
        if (seenKey.has(k)) {
          findings.push({ level: 'Cao', type: 'Trùng hóa đơn', desc: `Chứng từ ${d.doc_number} (${d.vendor}) xuất hiện trùng lặp với số tiền ${fmtMoney(d.total)}.` });
        } else {
          seenKey.set(k, d);
        }
      });

      // 2. Sai cộng tổng VAT (dùng chung evalMathMismatch — bắt cả tot === 0)
      docs.forEach((d) => {
        const sub = Number(d.subtotal) || 0, vat = Number(d.vat) || 0, tot = Number(d.total) || 0;
        const mm = evalMathMismatch(d.subtotal, d.vat, d.total, getAuditMateriality(d.audit_id));
        if (mm) {
          findings.push({ level: mm.level, type: 'Sai lệch số học', desc: `${d.doc_number}: Tiền hàng (${fmtMoney(sub)}) + VAT (${fmtMoney(vat)}) ≠ Tổng (${fmtMoney(tot)}), lệch ${fmtMoney(mm.absDiff)} (${mm.pctDiff.toFixed(2)}%, ${mm.muc_do}).` });
        }
      });

      // 3. Thiếu chữ ký (tách riêng 'Không' mức Cao vs 'Không rõ'/trống mức Trung bình)
      docs.forEach((d) => {
        if (isSignedDoc(d)) return;
        const sigText = String(d.has_signature || '').trim();
        if (sigText.toLowerCase() === 'không' || sigText.toLowerCase() === 'khong') {
          findings.push({ level: 'Cao', type: 'Thiếu chữ ký duyệt', desc: `${d.doc_type} ${d.doc_number} (${fmtMoney(d.total)}) chưa có chữ ký phê duyệt.` });
        } else {
          findings.push({ level: 'Trung bình', type: 'Chưa xác minh chữ ký', desc: `${d.doc_type} ${d.doc_number} (${fmtMoney(d.total)}) chưa xác minh được chữ ký (${sigText || 'trống'}).` });
        }
      });

      // 4. Số tiền tròn đáng ngờ >= 10tr
      docs.forEach((d) => {
        const tot = Number(d.total) || 0;
        if (tot >= 10000000 && tot % 1000000 === 0) {
          findings.push({ level: 'Thấp', type: 'Số tiền tròn', desc: `${d.doc_number} (${d.vendor}) có tổng tiền tròn ${fmtMoney(tot)}.` });
        }
      });

      // 5. Ngày cuối tuần
      docs.forEach((d) => {
        if (!d.doc_date) return;
        const day = new Date(d.doc_date + 'T00:00:00Z').getUTCDay();
        if (day === 0 || day === 6) {
          findings.push({ level: 'Thấp', type: 'Ngày cuối tuần', desc: `${d.doc_number} (${d.vendor}) lập vào ${day === 0 ? 'Chủ nhật' : 'Thứ 7'} (${fmtDate(d.doc_date)}).` });
        }
      });

      // 6. Rủi ro thuế GTGT theo ngày hóa đơn (AuditInput.vatCashLimit: 20tr trước 01/07/2025 theo TT 219/2013; 5tr từ 01/07/2025 theo NĐ 181/2025)
      docs.forEach((d) => {
        const day = String(d.doc_date || '').slice(0, 10);
        const cashVatThr = (typeof AuditInput !== 'undefined' && AuditInput.vatCashLimit)
          ? AuditInput.vatCashLimit(day)
          : null;
        if (cashVatThr === null) return;
        const isCashPm = (typeof AuditInput !== 'undefined' && AuditInput.paymentKind)
          ? AuditInput.paymentKind(d.payment_method) === 'cash'
          : (/^(?:thanh toan )?(?:tm|tien mat|cash|111\d*)$/.test(String(d.payment_method || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').replace(/\s+/g, ' ')));
        const tot = Number(d.total) || 0;
        if (isCashPm && tot >= cashVatThr) {
          const ruleRef = day < '2025-07-01' ? 'TT 219/2013' : 'NĐ 181/2025';
          findings.push({
            level: 'Cao',
            type: 'Rủi ro khấu trừ thuế GTGT',
            desc: `${d.doc_number} (${d.vendor}) thanh toán Tiền mặt ${fmtMoney(tot)} (≥ ${fmtMoney(cashVatThr)} gồm VAT — kiểm tra điều kiện thanh toán không dùng tiền mặt theo ${ruleRef}).`
          });
        }
      });

      // 7. Chia nhỏ giao dịch cùng NCC & CÙNG NHÓM LOẠI CT (không cộng trùng Phiếu chi + Hóa đơn; bỏ cửa sổ tập con)
      const thr = Number(APP.prefs.splitThreshold) || 20000000;
      const getDocSplitGroup = (d) => {
        const dt = String(d.doc_type || '').toLowerCase();
        if (dt.includes('hóa đơn') || dt.includes('hoa don')) return 'invoice';
        if (/phiếu chi|phieu chi|unc|giải ngân|chuyển khoản/.test(dt)) return 'payment';
        return 'other';
      };
      const byPartyType = new Map();
      docs.forEach((d) => {
        const pk = buildDocPartyKey(d);
        if (pk === 'unknown' || !d.doc_date) return;
        const tot = Number(d.total) || 0;
        if (tot <= 0 || tot >= thr) return;
        const gKey = `${pk}|${getDocSplitGroup(d)}`;
        if (!byPartyType.has(gKey)) byPartyType.set(gKey, []);
        byPartyType.get(gKey).push(d);
      });
      const candidateWins = [];
      byPartyType.forEach((grp) => {
        if (grp.length < 2) return;
        const sorted = grp.slice().sort((a, b) => String(a.doc_date).localeCompare(String(b.doc_date)));
        for (let i = 0; i < sorted.length; i++) {
          const t0 = new Date(sorted[i].doc_date + 'T00:00:00Z').getTime();
          const win = [sorted[i]];
          let sum = Number(sorted[i].total) || 0;
          for (let j = i + 1; j < sorted.length; j++) {
            const tj = new Date(sorted[j].doc_date + 'T00:00:00Z').getTime();
            if ((tj - t0) <= 6 * 86400000) {
              win.push(sorted[j]);
              sum += Number(sorted[j].total) || 0;
            } else break;
          }
          if (win.length >= 2 && sum >= thr) {
            const idSet = new Set(win.map((x, idx) => x.id || `${x.doc_number}_${x.doc_date}_${idx}`));
            candidateWins.push({ win, sum, idSet });
          }
        }
      });
      const isSubset = (small, big) => small.size < big.size && [...small].every((x) => big.has(x));
      const seenWinSig = new Set();
      candidateWins.forEach((cw, idx) => {
        if (candidateWins.some((other, j) => j !== idx && isSubset(cw.idSet, other.idSet))) return;
        const sig = [...cw.idSet].sort().join('|');
        if (seenWinSig.has(sig)) return;
        seenWinSig.add(sig);
        const w = cw.win;
        findings.push({
          level: 'Cao',
          type: 'Nghi chia nhỏ né hạn mức (7 ngày)',
          desc: `${w[0].vendor} từ ${fmtDate(w[0].doc_date)} đến ${fmtDate(w[w.length - 1].doc_date)} có ${w.length} chứng từ < ${fmtMoney(thr)} cộng dồn ${fmtMoney(cw.sum)} (${w.map((g) => g.doc_number).join(', ')}).`
        });
      });

      const el = document.getElementById('anomalyResults');
      if (!findings.length) {
        APP.lastAnomalies = [];
        el.innerHTML = '<div class="alert alert-success">Chưa phát hiện bất thường nào trên bộ chứng từ hiện tại.</div>';
        return;
      }
      APP.lastAnomalies = findings;
      el.innerHTML = findings.map((f, idx) => `
        <div class="chk-row">
          <div style="flex:1;">
            <div class="flex-gap" style="margin-bottom:3px;">
              <span class="badge ${f.level === 'Cao' ? 'badge-cao' : f.level === 'Trung bình' ? 'badge-tb' : 'badge-thap'}">${esc(f.level)}</span>
              <strong class="text-sm">${esc(f.type)}</strong>
            </div>
            <div class="text-sm text-muted">${esc(f.desc)}</div>
          </div>
          <button class="btn-secondary btn-sm" data-ap-act="createFindingFromAnomalyIdx" data-ap-a="${idx}">+ Tạo phát hiện</button>
        </div>
      `).join('');
    }

    function createFindingFromAnomaly(type, desc, level) {
      openFindingModal();
      document.getElementById('fnTitle').value = type;
      document.getElementById('fnCondition').value = desc;
      document.getElementById('fnRisk').value = level;
      document.getElementById('fnCriteria').value = 'Quy chế tài chính / Chính sách mua sắm và chuẩn mực IIA.';
    }

    /* -------------------- AI Draft Finding -------------------- */
    async function aiDraftFindingInModal() {
      const title = document.getElementById('fnTitle').value.trim();
      const cond = document.getElementById('fnCondition').value.trim();
      if (!title && !cond) return toast('Nhập ít nhất tiêu đề hoặc điều kiện thực trạng trước', 'warn');

      const btn = document.getElementById('btnAiDraftFinding');
      btn.disabled = true;
      btn.textContent = 'Đang soạn...';
      try {
        const raw = await callAI({
          system: `Bạn là Kiểm toán viên nội bộ cao cấp theo chuẩn IIA. Hãy hoàn thiện phát hiện kiểm toán 5 yếu tố bằng tiếng Việt.
CHỈ trả về JSON đúng schema:
{"title":"","risk":"Cao|Trung bình|Thấp","condition":"","criteria":"","cause":"","effect":"","recommendation":""}`,
          userText: `Tiêu đề: ${maskSensitiveText(title)}\nThực trạng: ${maskSensitiveText(cond)}`
        });
        const p = parseAIJson(raw);
        if (p.title) document.getElementById('fnTitle').value = p.title;
        if (['Cao', 'Trung bình', 'Thấp'].includes(p.risk)) document.getElementById('fnRisk').value = p.risk;
        if (p.condition) document.getElementById('fnCondition').value = p.condition;
        if (p.criteria) document.getElementById('fnCriteria').value = p.criteria;
        if (p.cause) document.getElementById('fnCause').value = p.cause;
        if (p.effect) document.getElementById('fnEffect').value = p.effect;
        if (p.recommendation) document.getElementById('fnRecommendation').value = p.recommendation;
        await addLog('AI soạn nháp phát hiện', p.title || title);
        toast('Đã soạn nháp 5 yếu tố — hãy rà soát trước khi lưu', 'success');
      } catch (err) {
        toast(err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = '✨ AI soạn nháp';
      }
    }
