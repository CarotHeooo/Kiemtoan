/* AuditPro v9.59 — Module 14/20: audit-14-intelligence-traceability.js
 * Audit Intelligence, chất lượng bằng chứng, RCA, ma trận truy vết.
 * Thứ tự nạp cố định trong index.html; không đổi thứ tự nếu chưa kiểm thử hồi quy.
 */
    /* ==================== v8.0 AUDITPRO INTELLIGENCE (3 MODULES) ==================== */
    const RISK_THR_KEY = 'auditpro_risk_thresholds_v1';
    const DEFAULT_RISK_THR = { low: 4, med: 9, high: 14, vhigh: 19 };

    function getRiskThresholds() {
      try {
        const raw = localStorage.getItem(RISK_THR_KEY);
        if (raw) {
          const p = JSON.parse(raw);
          if (p && p.low < p.med && p.med < p.high && p.high < p.vhigh) return p;
        }
      } catch (e) {}
      return { ...DEFAULT_RISK_THR };
    }

    function classifyRiskScore(score, thr) {
      const s = Number(score) || 0;
      const _t0 = thr || getRiskThresholds();
      const _sorted = [_t0.low, _t0.med, _t0.high, _t0.vhigh].map(Number).sort((a, b) => a - b);
      const t = { low: _sorted[0], med: _sorted[1], high: _sorted[2], vhigh: _sorted[3] };
      if (s <= t.low) return 'Thấp';
      if (s <= t.med) return 'Trung bình';
      if (s <= t.high) return 'Cao';
      if (s <= t.vhigh) return 'Rất cao';
      return 'Nghiêm trọng';
    }

    function computeResidualScore(inherentScore, controlEff) {
      const inh = Number(inherentScore) || 1;
      const eff = String(controlEff || '').toLowerCase();
      let factor = 1.0;
      if (eff.includes('không hiệu quả') || eff.includes('yếu') || eff.includes('kém')) factor = 0.9;
      else if (eff.includes('mạnh') || eff.includes('hiệu quả cao')) factor = 0.45;
      else if (eff.includes('trung bình') || eff.includes('hiệu quả')) factor = 0.7;
      return Math.max(1, Math.round(inh * factor));
    }

    function switchIntelTab(sub) {
      document.querySelectorAll('[data-inteltab]').forEach((b) => {
        b.classList.toggle('active', b.getAttribute('data-inteltab') === sub);
      });
      ['risk', 'evidence', 'rca'].forEach((t) => {
        const el = document.getElementById('intelTab-' + t);
        if (el) el.classList.toggle('hidden', t !== sub);
      });
      if (sub === 'risk') renderRiskIntelligence();
      if (sub === 'evidence') renderEvidenceIntelligence();
      if (sub === 'rca') renderRcaModule();
    }

    function renderIntelligenceHub() {
      renderRiskIntelligence();
      renderEvidenceIntelligence();
      renderRcaModule();
    }

    function toggleRiskThresholdPanel() {
      const p = document.getElementById('riThresholdPanel');
      if (!p) return;
      const t = getRiskThresholds();
      document.getElementById('riThrLow').value = t.low;
      document.getElementById('riThrMed').value = t.med;
      document.getElementById('riThrHigh').value = t.high;
      document.getElementById('riThrVHigh').value = t.vhigh;
      p.classList.toggle('hidden');
    }

    function saveRiskThresholds() {
      const low = Number(document.getElementById('riThrLow').value);
      const med = Number(document.getElementById('riThrMed').value);
      const high = Number(document.getElementById('riThrHigh').value);
      const vhigh = Number(document.getElementById('riThrVHigh').value);
      if (!(low >= 1 && low < med && med < high && high < vhigh && vhigh <= 24)) {
        return toast('Ngưỡng phải tăng dần hợp lệ: 1 ≤ Thấp < TB < Cao < Rất cao ≤ 24.', 'warn');
      }
      localStorage.setItem(RISK_THR_KEY, JSON.stringify({ low, med, high, vhigh }));
      document.getElementById('riThresholdPanel').classList.add('hidden');
      toast('Đã lưu ngưỡng ma trận rủi ro 5×5.', 'success');
      renderRiskIntelligence();
    }

    function resetRiskThresholds() {
      localStorage.setItem(RISK_THR_KEY, JSON.stringify(DEFAULT_RISK_THR));
      document.getElementById('riThresholdPanel').classList.add('hidden');
      toast('Đã đặt lại ngưỡng mặc định (4 / 9 / 14 / 19).', 'info');
      renderRiskIntelligence();
    }

    function renderRiskIntelligence() {
      const risks = Array.isArray(APP.risk_universe) ? APP.risk_universe : [];
      const thr = getRiskThresholds();
      const enriched = risks.map((r) => {
        const prob = Math.max(1, Math.min(5, Number(r.prob) || 1));
        const imp = Math.max(1, Math.min(5, Number(r.impact) || 1));
        const score = prob * imp;
        const level = classifyRiskScore(score, thr);
        const residual = r.residual_score ? Number(r.residual_score) : computeResidualScore(score, r.control_eff);
        const resLevel = classifyRiskScore(residual, thr);
        return { ...r, prob, impact: imp, score, level, residual, resLevel };
      });

      const criticalCount = enriched.filter((r) => r.level === 'Nghiêm trọng' || r.level === 'Rất cao').length;
      const openCount = enriched.filter((r) => String(r.status || '').toLowerCase() !== 'đã xử lý' && String(r.status || '').toLowerCase() !== 'đã đóng').length;
      const aboveAppetite = enriched.filter((r) => r.residual > thr.med).length;

      const kpi = document.getElementById('riKpiGrid');
      if (kpi) {
        kpi.innerHTML = [
          { lbl: 'Tổng rủi ro', val: enriched.length, cls: '' },
          { lbl: 'Nghiêm trọng / Rất cao', val: criticalCount, cls: 'danger' },
          { lbl: 'Chưa xử lý', val: openCount, cls: 'warn' },
          { lbl: 'Còn lại vượt ngưỡng', val: aboveAppetite, cls: 'danger' }
        ].map((k) => `<div class="kpi-card"><div class="kpi-val ${k.cls}">${k.val}</div><div class="kpi-lbl">${esc(k.lbl)}</div></div>`).join('');
      }

      // 5x5 heatmap
      const hm = document.getElementById('riHeatmapBox');
      if (hm) {
        let html = '<div style="display:grid; grid-template-columns:42px repeat(5,1fr); gap:4px; font-size:11px; text-align:center;">';
        html += '<div></div>' + [1,2,3,4,5].map((i) => `<div style="font-weight:700; color:var(--text-muted);">AH ${i}</div>`).join('');
        for (let p = 5; p >= 1; p--) {
          html += `<div style="display:flex; align-items:center; justify-content:center; font-weight:700; color:var(--text-muted);">KN ${p}</div>`;
          for (let i = 1; i <= 5; i++) {
            const sc = p * i;
            const lv = classifyRiskScore(sc, thr);
            const cnt = enriched.filter((r) => r.prob === p && r.impact === i).length;
            const bg = lv === 'Nghiêm trọng' ? '#991b1b' : lv === 'Rất cao' ? '#dc2626' : lv === 'Cao' ? '#d97706' : lv === 'Trung bình' ? '#ca8a04' : '#15803d';
            html += `<div style="padding:8px 4px; border-radius:8px; background:${bg}; color:#fff; font-weight:700; opacity:${cnt ? 1 : 0.42};">${sc}${cnt ? `<div style="font-size:10px; font-weight:600;">${cnt} RR</div>` : ''}</div>`;
          }
        }
        html += '</div>';
        hm.innerHTML = html;
      }

      const q = (document.getElementById('riSearchInput') && document.getElementById('riSearchInput').value || '').trim().toLowerCase();
      const lvF = (document.getElementById('riLevelFilter') && document.getElementById('riLevelFilter').value) || '';
      const catF = (document.getElementById('riCatFilter') && document.getElementById('riCatFilter').value) || '';
      const filtered = enriched
        .filter((r) => (!q || JSON.stringify(r).toLowerCase().includes(q)) && (!lvF || r.level === lvF) && (!catF || String(r.category || r.domain || '').includes(catF)))
        .sort((a, b) => b.score - a.score)
        .slice(0, 50);

      const tbl = document.getElementById('riTableBox');
      if (tbl) {
        if (!filtered.length) {
          tbl.innerHTML = '<p class="text-sm text-muted mb-0">Chưa có rủi ro khớp bộ lọc. Nhấn "+ Thêm rủi ro" để khởi tạo.</p>';
        } else {
          tbl.innerHTML = `<table><thead><tr><th>Mã / Tên</th><th>Nhóm / Đơn vị</th><th>Vốn có</th><th>Còn lại</th><th>Chủ sở hữu</th></tr></thead><tbody>` +
            filtered.map((r) => `<tr>
              <td><strong>${esc(r.code || r.id)}</strong><br/><span class="text-xs">${esc(r.title || r.name || '')}</span></td>
              <td class="text-xs">${esc(r.category || r.domain || 'Vận hành')}<br/><span class="text-muted">${esc(r.unit || r.process || '—')}</span></td>
              <td class="text-xs"><span class="badge ${r.score > thr.high ? 'badge-danger' : r.score > thr.med ? 'badge-warn' : 'badge-success'}">${r.score} • ${esc(r.level)}</span></td>
              <td class="text-xs"><span class="badge ${r.residual > thr.med ? 'badge-warn' : 'badge-success'}">${r.residual} • ${esc(r.resLevel)}</span></td>
              <td class="text-xs">${esc(r.owner || 'Chưa gán')}</td>
            </tr>`).join('') + '</tbody></table>';
        }
      }
    }

    function detectLatentRisks(findings, risks, docs, cases) {
      const suggestions = [];
      const fList = Array.isArray(findings) ? findings : [];
      const rList = Array.isArray(risks) ? risks : [];
      const riskText = rList.map((r) => String(r.title || r.name || '').toLowerCase()).join(' | ');

      // 1. High/Critical findings without matching risk in Risk Universe
      const unmappedHigh = fList.filter((f) => (f.risk === 'Cao' || f.risk === 'Nghiêm trọng') && !f.risk_id && !riskText.includes(String(f.title || '').toLowerCase().slice(0, 14)));
      if (unmappedHigh.length) {
        suggestions.push({
          title: `Lỗ hổng kiểm soát lặp ở ${unmappedHigh.length} phát hiện mức Cao/Nghiêm trọng chưa vào Risk Register`,
          basis: unmappedHigh.slice(0, 4).map((f) => f.title || f.id).join('; '),
          reason: 'Các phát hiện nghiêm trọng chưa được ánh xạ sang danh mục rủi ro chính thức sẽ khiến Ban điều hành đánh giá thấp tổng mức rủi ro.',
          confidence: 'Cao (tất định từ dữ liệu hồ sơ)',
          assumption: 'Giả định các phát hiện này phản ánh rủi ro còn mở.',
          missing: 'Mức độ hiệu quả kiểm soát bù trừ (compensating controls).',
          procedure: 'Mở rộng Risk Universe, gắn mã risk_id cho từng phát hiện và chấm lại rủi ro vốn có / còn lại.'
        });
      }

      // 2. Weak/missing root cause taxonomy -> systemic risk
      const rcCounts = {};
      fList.forEach((f) => {
        if (f.root_cause_cat) rcCounts[f.root_cause_cat] = (rcCounts[f.root_cause_cat] || 0) + 1;
      });
      Object.entries(rcCounts).forEach(([rc, cnt]) => {
        if (cnt >= 2) {
          suggestions.push({
            title: `Rủi ro hệ thống nhóm nguyên nhân ${rc} (${cnt} phát hiện liên quan)`,
            basis: `${cnt} phát hiện cùng mang mã ${rc}.`,
            reason: 'Nhiều sai sót ở các hồ sơ khác nhau chia sẻ cùng nguyên nhân gốc rễ là dấu hiệu rủi ro lan truyền liên phòng ban.',
            confidence: 'Trung bình–Cao',
            assumption: 'Mã RC đã được kiểm toán viên phân loại chính xác.',
            missing: 'Phạm vi toàn công ty của quy trình chịu ảnh hưởng.',
            procedure: 'Thực hiện kiểm tra xuyên suốt (end-to-end walkthrough) và đánh giá lại thiết kế kiểm soát (TOD).'
          });
        }
      });

      // 3. Fraud / Integrity signals from cases
      if ((cases || []).length > 0) {
        suggestions.push({
          title: `Rủi ro gian lận & xung đột lợi ích (${cases.length} vụ việc đã ghi nhận)`,
          basis: `${cases.length} hồ sơ trong phân hệ Vụ việc gian lận.`,
          reason: 'Tồn tại vụ việc gian lận là chỉ báo đỏ cho rủi ro quản trị và điểm mù kiểm soát.',
          confidence: 'Cao',
          assumption: 'Các vụ việc đang cần rà soát phòng ngừa tái diễn.',
          missing: 'Ước tính tổn thất gián tiếp và danh sách đại lý/nhân sự liên quan.',
          procedure: 'Quét tách lệnh né ngưỡng (Structuring Detector) và đối chiếu chéo toàn bộ chứng từ cùng đơn vị.'
        });
      }

      // 4. Unverified evidence pool
      const noHashDocs = (docs || []).filter((d) => !d.sha256).length;
      if (noHashDocs > 0) {
        suggestions.push({
          title: `Rủi ro toàn vẹn bằng chứng (${noHashDocs} chứng từ chưa có mã băm SHA-256)`,
          basis: `${noHashDocs}/${(docs || []).length} chứng từ thiếu hash SHA-256.`,
          reason: 'Không thể chứng minh chứng từ không bị chỉnh sửa sau khi tiếp nhận nếu thiếu mã băm toàn vẹn.',
          confidence: 'Cao',
          assumption: 'Chứng từ được dùng để hỗ trợ kết luận kiểm toán.',
          missing: 'Nguồn gốc phát hành độc lập từ bên thứ ba.',
          procedure: 'Chạy Kiểm tra SHA-256 ở tab Evidence Intelligence và thu thập lại bản gốc từ hệ thống nguồn.'
        });
      }
      return suggestions;
    }

    function runLatentRiskDiscovery() {
      const box = document.getElementById('riLatentBox');
      if (!box) return;
      const items = detectLatentRisks(APP.findings || [], APP.risk_universe || [], APP.documents || [], APP.cases || []);
      if (!items.length) {
        box.innerHTML = '<span style="color:var(--success); font-weight:600;">✓ Chưa phát hiện rủi ro tiềm ẩn mới ngoài danh mục hiện hữu.</span>';
        return;
      }
      box.innerHTML = items.map((s, idx) => `
        <div style="padding:9px 11px; margin-bottom:8px; border-radius:10px; border-left:3px solid #d97706; background:var(--surface-2);">
          <div style="font-weight:700; margin-bottom:4px;">${idx + 1}. ${esc(s.title)}</div>
          <div><strong>Căn cứ:</strong> ${esc(s.basis)}</div>
          <div><strong>Lý do:</strong> ${esc(s.reason)}</div>
          <div><strong>Độ tin cậy:</strong> ${esc(s.confidence)}</div>
          <div><strong>Giả định:</strong> ${esc(s.assumption)}</div>
          <div><strong>Thông tin còn thiếu:</strong> ${esc(s.missing)}</div>
          <div><strong>Thủ tục xác minh:</strong> ${esc(s.procedure)}</div>
        </div>`).join('');
    }

    function exportRiskIntelExcel() {
      if (typeof XLSX === 'undefined') return toast('Thư viện SheetJS chưa tải được.', 'warn');
      const thr = getRiskThresholds();
      const rows = (APP.risk_universe || []).map((r) => {
        const sc = (Number(r.prob) || 1) * (Number(r.impact) || 1);
        const res = r.residual_score ? Number(r.residual_score) : computeResidualScore(sc, r.control_eff);
        return {
          Ma_RR: r.code || r.id, Ten_Rui_Ro: r.title || r.name || '', Nhom: r.category || r.domain || '',
          Don_Vi: r.unit || r.process || '', KN: r.prob || 1, AH: r.impact || 1,
          Diem_Von_Co: sc, Muc_Von_Co: classifyRiskScore(sc, thr),
          Hieu_Qua_KS: r.control_eff || '', Diem_Con_Lai: res, Muc_Con_Lai: classifyRiskScore(res, thr),
          Chu_So_Huu: r.owner || '', Trang_Thai: r.status || ''
        };
      });
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.length ? rows : [{ Ghi_Chu: 'Chưa có dữ liệu rủi ro' }]), 'Risk_Intelligence');
      XLSX.writeFile(wb, `AuditPro_Risk_Intelligence_${new Date().toISOString().slice(0,10)}.xlsx`);
      toast('Đã xuất báo cáo Risk Intelligence (.xlsx).', 'success');
    }

    // ---- MODULE 2: EVIDENCE INTELLIGENCE ----
    function evaluateEvidenceQuality8(doc) {
      const d = doc || {};
      const checks = [
        { k: 'Tính phù hợp', ok: !!(d.doc_type && d.audit_id) },
        { k: 'Tính đầy đủ', ok: !!(d.doc_number && d.doc_date && Number(d.total) > 0) },
        { k: 'Tính chính xác', ok: !!(d.vendor && d.tax_code) },
        { k: 'Tính xác thực (hash kỹ thuật)', ok: !!d.sha256 },
        { k: 'Tính độc lập nguồn', ok: /bên thứ ba|ngân hàng|thuế|hóa đơn điện tử|hệ thống/i.test(String(d.source || d.doc_type || '')) },
        { k: 'Tính kịp thời', ok: !!d.doc_date },
        { k: 'Khả năng tái kiểm tra', ok: !!(d.image_data || d.ocr_text || d.file_name) },
        { k: 'Truy xuất nguồn gốc', ok: !!(d.audit_id && (d.created_at || d.doc_date)) }
      ];
      const score = checks.filter((c) => c.ok).length;
      const rating = score >= 6 ? 'Mạnh' : (score >= 4 ? 'Trung bình' : 'Yếu');
      const missing = checks.filter((c) => !c.ok).map((c) => c.k);
      return { score, total: 8, rating, missing, note: 'Đánh giá dựa trên cấu trúc & metadata — không tự khẳng định tài liệu xác thực tuyệt đối.' };
    }

    function runEvidenceGapAnalysisLogic(docs, findings) {
      const dList = Array.isArray(docs) ? docs : [];
      const fList = Array.isArray(findings) ? findings : [];
      const docById = {};
      dList.forEach((d) => { docById[d.id] = d; });

      const noEvidenceHigh = fList.filter((f) => (f.risk === 'Cao' || f.risk === 'Nghiêm trọng') && (!Array.isArray(f.doc_refs) || !f.doc_refs.length));
      const weakEvidence = fList.filter((f) => Array.isArray(f.doc_refs) && f.doc_refs.length && f.doc_refs.every((id) => {
        const d = docById[id];
        return !d || evaluateEvidenceQuality8(d).rating === 'Yếu';
      }));
      const seenSig = {};
      const duplicates = [];
      dList.forEach((d) => {
        const sig = d.sha256 ? ('H:' + d.sha256) : (d.doc_number ? (`N:${String(d.doc_number).toLowerCase()}|${d.total || 0}|${String(d.vendor || '').toLowerCase()}`) : '');
        if (!sig) return;
        if (seenSig[sig]) duplicates.push(`${seenSig[sig].doc_number || seenSig[sig].id} ↔ ${d.doc_number || d.id}`);
        else seenSig[sig] = d;
      });
      const unhashed = dList.filter((d) => !d.sha256);
      const contradictions = typeof buildContradictionMatrix === 'function' ? buildContradictionMatrix(dList) : [];
      return { noEvidenceHigh, weakEvidence, duplicates, unhashed, contradictions };
    }

    function renderEvidenceIntelligence() {
      const docs = Array.isArray(APP.documents) ? APP.documents : [];
      const findings = Array.isArray(APP.findings) ? APP.findings : [];
      const scored = docs.map((d) => ({ doc: d, q: evaluateEvidenceQuality8(d) }));
      const strong = scored.filter((x) => x.q.rating === 'Mạnh').length;
      const weak = scored.filter((x) => x.q.rating === 'Yếu').length;
      const hashed = docs.filter((d) => !!d.sha256).length;

      const kpi = document.getElementById('eiKpiGrid');
      if (kpi) {
        kpi.innerHTML = [
          { lbl: 'Tổng bằng chứng', val: docs.length, cls: '' },
          { lbl: 'Chất lượng Mạnh', val: strong, cls: 'success' },
          { lbl: 'Chất lượng Yếu', val: weak, cls: 'danger' },
          { lbl: 'Đã gắn SHA-256', val: `${hashed}/${docs.length}`, cls: hashed === docs.length ? 'success' : 'warn' }
        ].map((k) => `<div class="kpi-card"><div class="kpi-val ${k.cls}">${k.val}</div><div class="kpi-lbl">${esc(k.lbl)}</div></div>`).join('');
      }

      const tbl = document.getElementById('eiTableBox');
      if (tbl) {
        if (!scored.length) {
          tbl.innerHTML = '<p class="text-sm text-muted mb-0">Chưa có chứng từ nào trong kho bằng chứng.</p>';
        } else {
          tbl.innerHTML = `<table><thead><tr><th>Mã / Chứng từ</th><th>Chất lượng (8 tiêu chí)</th><th>SHA-256</th><th>Liên kết phát hiện</th></tr></thead><tbody>` +
            scored.slice(0, 60).map(({ doc, q }) => {
              const linked = findings.filter((f) => Array.isArray(f.doc_refs) && f.doc_refs.includes(doc.id)).length;
              return `<tr>
                <td><strong>${esc(doc.doc_number || doc.id)}</strong><br/><span class="text-xs text-muted">${esc(doc.doc_type || '—')} • ${esc(doc.doc_date || '—')}</span></td>
                <td class="text-xs"><span class="badge ${q.rating === 'Mạnh' ? 'badge-success' : q.rating === 'Trung bình' ? 'badge-warn' : 'badge-danger'}">${q.rating} (${q.score}/8)</span>${q.missing.length ? `<br/><span class="text-muted">Thiếu: ${esc(q.missing.slice(0, 2).join(', '))}${q.missing.length > 2 ? '…' : ''}</span>` : ''}</td>
                <td class="mono text-xs">${doc.sha256 ? esc(String(doc.sha256).slice(0, 12) + '…') : '<span class="badge badge-warn">Chưa có</span>'}</td>
                <td class="text-xs">${linked} phát hiện</td>
              </tr>`;
            }).join('') + '</tbody></table>';
        }
      }
    }

    async function verifyAllEvidenceIntegrity() {
      const box = document.getElementById('eiGapBox');
      const docs = Array.isArray(APP.documents) ? APP.documents : [];
      if (!docs.length) return toast('Chưa có chứng từ để kiểm tra SHA-256.', 'warn');
      let okCount = 0, changed = 0, missing = 0;
      const changedList = [];
      for (const d of docs) {
        const payload = String(d.image_data || d.ocr_text || '');
        if (!d.sha256) { missing++; continue; }
        if (!payload || !crypto || !crypto.subtle) { okCount++; continue; }
        try {
          const buf = new TextEncoder().encode(payload);
          const digest = await crypto.subtle.digest('SHA-256', buf);
          const hex = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
          if (hex === d.sha256) okCount++;
          else { changed++; changedList.push(d.doc_number || d.id); }
        } catch (e) { missing++; }
      }
      if (box) {
        box.innerHTML = `<div class="alert ${changed ? 'alert-danger' : (missing ? 'alert-warn' : 'alert-success')}">
          <strong>Kết quả kiểm tra toàn vẹn SHA-256:</strong> Khớp ${okCount} • Chưa có hash ${missing} • Cảnh báo thay đổi ${changed}${changedList.length ? ' (' + esc(changedList.join(', ')) + ')' : ''}.
        </div>`;
      }
      if (changed) await addLog('Cảnh báo SHA-256', `Phát hiện ${changed} tài liệu có hash thay đổi`, changedList.join(', '));
    }

    function runEvidenceGapAnalysis() {
      const box = document.getElementById('eiGapBox');
      if (!box) return;
      const g = runEvidenceGapAnalysisLogic(APP.documents || [], APP.findings || []);
      box.innerHTML = `<div class="alert ${(g.noEvidenceHigh.length || g.contradictions.length) ? 'alert-warn' : 'alert-success'}">
        <strong>Evidence Gap Analysis:</strong><br/>
        • Phát hiện Cao/Nghiêm trọng thiếu bằng chứng: <strong>${g.noEvidenceHigh.length}</strong><br/>
        • Phát hiện chỉ có bằng chứng Yếu: <strong>${g.weakEvidence.length}</strong><br/>
        • Tài liệu nghi trùng lặp: <strong>${g.duplicates.length}</strong>${g.duplicates.length ? ' (' + esc(g.duplicates.slice(0,3).join('; ')) + ')' : ''}<br/>
        • Tài liệu chưa có SHA-256: <strong>${g.unhashed.length}</strong><br/>
        • Mâu thuẫn chéo giữa các chứng từ: <strong>${g.contradictions.length}</strong>
      </div>`;
    }

    function exportEvidenceIntelExcel() {
      if (typeof XLSX === 'undefined') return toast('Thư viện SheetJS chưa tải được.', 'warn');
      const rows = (APP.documents || []).map((d) => {
        const q = evaluateEvidenceQuality8(d);
        return {
          Ma_CT: d.doc_number || d.id, Loai: d.doc_type || '', Ngay: d.doc_date || '',
          Nha_Cung_Cap: d.vendor || '', So_Tien: Number(d.total) || 0,
          Diem_CL: `${q.score}/8`, Xep_Loai: q.rating, Con_Thieu: q.missing.join('; '),
          SHA256: d.sha256 || 'Chưa có'
        };
      });
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.length ? rows : [{ Ghi_Chu: 'Chưa có bằng chứng' }]), 'Evidence_Intel');
      XLSX.writeFile(wb, `AuditPro_Evidence_Intelligence_${new Date().toISOString().slice(0,10)}.xlsx`);
      toast('Đã xuất báo cáo Evidence Intelligence (.xlsx).', 'success');
    }

    // ---- MODULE 3: ROOT CAUSE ANALYSIS (5 Whys + Fishbone 6M + Fault Tree) ----
    function renderRcaModule() {
      const sel = document.getElementById('rcaFindingSelect');
      if (!sel) return;
      const cur = sel.value;
      const findings = Array.isArray(APP.findings) ? APP.findings : [];
      sel.innerHTML = findings.length
        ? findings.map((f) => `<option value="${esc(f.id)}">${esc(f.title || f.id)} (${esc(f.risk || '—')})</option>`).join('')
        : '<option value="">(Chưa có phát hiện nào)</option>';
      if (cur && findings.some((f) => f.id === cur)) sel.value = cur;
      loadRcaForSelectedFinding();
    }

    function loadRcaForSelectedFinding() {
      const sel = document.getElementById('rcaFindingSelect');
      const f = (APP.findings || []).find((x) => x.id === (sel && sel.value));
      const rca = (f && f.rca_analysis) || {};
      const whys = rca.whys || ['', '', '', '', ''];
      for (let i = 1; i <= 5; i++) {
        const el = document.getElementById('rcaWhy' + i);
        if (el) el.value = whys[i - 1] || (i === 1 && f ? (f.cause || '') : '');
      }
      const fb = rca.fishbone || {};
      [['fbPeople','people'],['fbProcess','process'],['fbTech','tech'],['fbData','data'],['fbMgmt','mgmt'],['fbEnv','env']].forEach(([id, k]) => {
        const el = document.getElementById(id);
        if (el) el.value = fb[k] || '';
      });
      const gate = document.getElementById('rcaFaultGate');
      if (gate) gate.value = rca.faultGate || 'OR';
      const branches = rca.faultBranches || [false, false, false, false, false, false];
      for (let i = 1; i <= 6; i++) {
        const el = document.getElementById('ftB' + i);
        if (el) el.checked = !!branches[i - 1];
      }
      renderFishboneSvg();
      evaluateFaultTreeUi();
    }

    function renderFishboneSvg() {
      const box = document.getElementById('rcaFishboneVisual');
      if (!box) return;
      const items = [
        ['Con người', (document.getElementById('fbPeople') && document.getElementById('fbPeople').value) || '—'],
        ['Quy trình', (document.getElementById('fbProcess') && document.getElementById('fbProcess').value) || '—'],
        ['Công nghệ', (document.getElementById('fbTech') && document.getElementById('fbTech').value) || '—'],
        ['Dữ liệu', (document.getElementById('fbData') && document.getElementById('fbData').value) || '—'],
        ['Quản lý', (document.getElementById('fbMgmt') && document.getElementById('fbMgmt').value) || '—'],
        ['Môi trường', (document.getElementById('fbEnv') && document.getElementById('fbEnv').value) || '—']
      ];
      box.innerHTML = `<div style="display:grid; grid-template-columns:repeat(auto-fit,minmax(145px,1fr)); gap:6px;">` +
        items.map(([k, v]) => `<div style="padding:7px 9px; border-radius:8px; border-left:3px solid ${v !== '—' ? 'var(--accent)' : 'var(--border)'}; background:var(--surface-2); font-size:11px;"><strong>${esc(k)}</strong><br/><span class="text-muted">${esc(v.slice(0, 60))}</span></div>`).join('') +
        `</div>`;
    }

    function computeFaultTreeOutcome(gate, branches) {
      const list = Array.isArray(branches) ? branches.map(Boolean) : [];
      const activeCount = list.filter(Boolean).length;
      const triggered = gate === 'AND' ? (list.length > 0 && activeCount === list.length) : activeCount > 0;
      return { gate: gate === 'AND' ? 'AND' : 'OR', activeCount, total: list.length, triggered };
    }

    function evaluateFaultTreeUi() {
      const out = document.getElementById('rcaFaultResult');
      if (!out) return;
      const gate = (document.getElementById('rcaFaultGate') && document.getElementById('rcaFaultGate').value) || 'OR';
      const branches = [1,2,3,4,5,6].map((i) => !!(document.getElementById('ftB' + i) && document.getElementById('ftB' + i).checked));
      const r = computeFaultTreeOutcome(gate, branches);
      out.className = 'alert text-xs mb-0 ' + (r.triggered ? 'alert-warn' : 'alert-info');
      out.textContent = r.triggered
        ? `Cổng ${r.gate}: KÍCH HOẠT SỰ KIỆN RỦI RO (${r.activeCount}/${r.total} nhánh lỗ hổng kiểm soát đang mở).`
        : `Cổng ${r.gate}: Chưa đủ điều kiện kích hoạt (${r.activeCount}/${r.total} nhánh được chọn).`;
    }

    async function saveRcaAnalysis() {
      const sel = document.getElementById('rcaFindingSelect');
      const f = (APP.findings || []).find((x) => x.id === (sel && sel.value));
      if (!f) return toast('Hãy chọn một phát hiện để lưu RCA.', 'warn');
      f.rca_analysis = {
        whys: [1,2,3,4,5].map((i) => (document.getElementById('rcaWhy' + i) && document.getElementById('rcaWhy' + i).value || '').trim()),
        fishbone: {
          people: (document.getElementById('fbPeople') && document.getElementById('fbPeople').value || '').trim(),
          process: (document.getElementById('fbProcess') && document.getElementById('fbProcess').value || '').trim(),
          tech: (document.getElementById('fbTech') && document.getElementById('fbTech').value || '').trim(),
          data: (document.getElementById('fbData') && document.getElementById('fbData').value || '').trim(),
          mgmt: (document.getElementById('fbMgmt') && document.getElementById('fbMgmt').value || '').trim(),
          env: (document.getElementById('fbEnv') && document.getElementById('fbEnv').value || '').trim()
        },
        faultGate: (document.getElementById('rcaFaultGate') && document.getElementById('rcaFaultGate').value) || 'OR',
        faultBranches: [1,2,3,4,5,6].map((i) => !!(document.getElementById('ftB' + i) && document.getElementById('ftB' + i).checked)),
        updated_at: new Date().toISOString()
      };
      await dbPut('findings', f);
      await addLog('Lưu RCA', f.title || f.id, 'Đã cập nhật 5 Whys / Fishbone 6M / Fault Tree');
      toast('Đã lưu phân tích nguyên nhân gốc rễ vào hồ sơ phát hiện.', 'success');
    }

    async function runAiRcaAssist() {
      const box = document.getElementById('rcaAiBox');
      const sel = document.getElementById('rcaFindingSelect');
      const f = (APP.findings || []).find((x) => x.id === (sel && sel.value));
      if (!box || !f) return toast('Chưa chọn phát hiện nào.', 'warn');
      if (!hasAnyAiKey()) {
        box.classList.remove('hidden');
        box.textContent = 'Chế độ ngoại tuyến: hãy điền lần lượt chuỗi 5 Whys, các nhánh Fishbone 6M và chọn lỗ hổng kiểm soát ở mục C. Thêm API key trong Cài đặt để AI gợi ý sâu hơn.';
        return;
      }
      const payload = JSON.stringify({ title: f.title, condition: f.condition, criteria: f.criteria, cause: f.cause, root_cause_cat: f.root_cause_cat, effect: f.effect }, null, 2);
      const inj = detectPromptInjection(payload);
      if (inj.detected) {
        box.classList.remove('hidden');
        box.textContent = '⚠️ Đã chặn gửi AI do phát hiện mẫu lệnh đáng ngờ: ' + inj.hits.join(', ');
        return;
      }
      box.classList.remove('hidden');
      box.textContent = '⏳ Đang phân tích 5 Whys & Fishbone 6M bằng AI...';
      try {
        const aiText = await callAI({
          system: 'Bạn là chuyên gia phân tích nguyên nhân gốc rễ (RCA) trong kiểm toán nội bộ. Không suy đoán động cơ cá nhân và không bịa bằng chứng. Trình bày ngắn gọn bằng tiếng Việt: (1) Gợi ý 5 Whys, (2) Phân loại theo Fishbone 6M, (3) Câu hỏi phỏng vấn để xác minh.',
          userText: maskSensitiveText(payload),
          imagesBase64: []
        });
        box.textContent = unmaskSensitiveText(aiText);
      } catch (err) {
        box.textContent = '⚠️ Không gọi được AI: ' + (err.message || err);
      }
    }

    function exportRcaExcel() {
      if (typeof XLSX === 'undefined') return toast('Thư viện SheetJS chưa tải được.', 'warn');
      const rows = (APP.findings || []).map((f) => {
        const rca = f.rca_analysis || {};
        const fb = rca.fishbone || {};
        const whys = rca.whys || [];
        return {
          Ma_PH: f.id, Tieu_De: f.title || '', Muc_Do: f.risk || '',
          Why_1: whys[0] || '', Why_5_Goc_Re: whys[4] || '',
          Con_Nguoi: fb.people || '', Quy_Trinh: fb.process || '', Cong_Nghe: fb.tech || '',
          Du_Lieu: fb.data || '', Quan_Ly: fb.mgmt || '', Moi_Truong: fb.env || '',
          Cong_Fault_Tree: rca.faultGate || '—'
        };
      });
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.length ? rows : [{ Ghi_Chu: 'Chưa có dữ liệu RCA' }]), 'RCA_Report');
      XLSX.writeFile(wb, `AuditPro_RCA_${new Date().toISOString().slice(0,10)}.xlsx`);
      toast('Đã xuất báo cáo Root Cause Analysis (.xlsx).', 'success');
    }


    /* ==================== v8.2 MA TRẬN TRUY VẾT KIỂM TOÁN (TRACEABILITY MATRIX) ==================== */
    const TRACE_GAP_LABELS = {
      'GAP-01': 'Thủ tục chưa liên kết Rủi ro (trực tiếp hoặc qua RCM)',
      'GAP-02': 'Thủ tục kiểm soát (TOD/TOE) chưa gắn Kiểm soát (RCM)',
      'GAP-03': 'Thủ tục thiếu mục tiêu, tiêu chí hoặc phương pháp kiểm tra',
      'GAP-04': 'Thủ tục đang thực hiện nhưng chưa có Mẫu kiểm toán',
      'GAP-05': 'Thủ tục đã hoàn thành nhưng thiếu Bằng chứng đính kèm',
      'GAP-06': 'Mẫu có ngoại lệ nhưng chưa tạo Phát hiện liên kết',
      'GAP-07': 'Thủ tục kết luận "Có phát hiện" nhưng chưa có Phát hiện liên kết',
      'GAP-08': 'Phát hiện chưa có Bằng chứng (doc_refs trống)',
      'GAP-09': 'Phát hiện thiếu Nguyên nhân gốc rễ',
      'GAP-10': 'Phát hiện thiếu Kiến nghị, đơn vị hoặc hạn khắc phục',
      'GAP-11': 'Trạng thái "Không áp dụng" nhưng chưa nhập lý do (na_reason)',
      'GAP-12': 'Phát hiện Cao/Nghiêm trọng "Đã đóng" nhưng thiếu bằng chứng hậu kiểm'
    };

    function createProcedureRecord(input) {
      const now = new Date().toISOString();
      const d = input || {};
      return {
        id: d.id || ('PROC-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6)).toUpperCase(),
        audit_id: d.audit_id || '',
        code: (d.code || '').trim(),
        title: (d.title || '').trim(),
        objective: (d.objective || '').trim(),
        procedure_type: d.procedure_type || 'TOE',
        direct_risk_ids: Array.isArray(d.direct_risk_ids) ? [...new Set(d.direct_risk_ids.filter(Boolean))] : [],
        control_ids: Array.isArray(d.control_ids) ? [...new Set(d.control_ids.filter(Boolean))] : [],
        criteria: (d.criteria || '').trim(),
        method: (d.method || '').trim(),
        status: d.status || 'Chưa bắt đầu',
        result: (d.result || '').trim(),
        conclusion: d.conclusion || 'Chưa kết luận',
        na_reason: (d.na_reason || '').trim(),
        library_topic_id: d.library_topic_id || null,
        sort_order: Number(d.sort_order) || 0,
        created_at: d.created_at || now,
        updated_at: now
      };
    }

    // One-way links -> compute reverse links on the fly when displaying
    function resolveProcedureChain(proc, state) {
      const s = state || APP;
      const rcmList = Array.isArray(s.rcm) ? s.rcm : [];
      const riskList = Array.isArray(s.risk_universe) ? s.risk_universe : [];
      const sampleList = Array.isArray(s.samples) ? s.samples : [];
      const docList = Array.isArray(s.documents) ? s.documents : [];
      const findingList = Array.isArray(s.findings) ? s.findings : [];

      const controls = rcmList.filter((c) => (proc.control_ids || []).includes(c.id));
      const inheritedRiskIds = new Set(proc.direct_risk_ids || []);
      controls.forEach((c) => {
        (Array.isArray(c.risk_ids) ? c.risk_ids : (c.risk_id ? [c.risk_id] : [])).forEach((rid) => {
          if (rid) inheritedRiskIds.add(rid);
        });
      });
      const risks = riskList.filter((r) => inheritedRiskIds.has(r.id));
      const samples = sampleList.filter((sm) => sm.procedure_id === proc.id);
      const sampleIds = new Set(samples.map((sm) => sm.id));
      const docs = docList.filter((d) => d.procedure_id === proc.id || (d.sample_id && sampleIds.has(d.sample_id)));
      const findings = findingList.filter((f) => f.procedure_id === proc.id || (f.sample_id && sampleIds.has(f.sample_id)));
      const linkedDocRefs = new Set();
      findings.forEach((f) => (Array.isArray(f.doc_refs) ? f.doc_refs : []).forEach((id) => linkedDocRefs.add(id)));
      const allEvidenceDocs = docs.slice();
      docList.forEach((d) => {
        if (linkedDocRefs.has(d.id) && !allEvidenceDocs.some((x) => x.id === d.id)) allEvidenceDocs.push(d);
      });

      return { risks, controls, samples, docs: allEvidenceDocs, directDocs: docs, findings, riskIds: Array.from(inheritedRiskIds) };
    }

    // Evaluate GAP-01..GAP-12 with N/A + na_reason suppression & "Không phát hiện" complete chain support
    function evaluateTraceabilityGaps(proc, chain) {
      const gaps = [];
      const addGap = (code, customMsg) => {
        if (!gaps.some((g) => g.code === code)) {
          gaps.push({ code, msg: customMsg || (TRACE_GAP_LABELS[code] || code) });
        }
      };
      if (!proc || typeof proc !== 'object' || !proc.id) {
        addGap('GAP-03', 'Thủ tục không tồn tại hoặc sai định dạng.');
        return { gaps, complete: false, suppressedByNA: false };
      }

      const status = String(proc.status || '');
      const conclusion = String(proc.conclusion || '');
      const isNA = status === 'Không áp dụng' || conclusion === 'Không áp dụng';

      if (isNA) {
        if (!String(proc.na_reason || '').trim()) {
          addGap('GAP-11', TRACE_GAP_LABELS['GAP-11']);
        }
        return { gaps, complete: gaps.length === 0, suppressedByNA: gaps.length === 0 };
      }

      // Kiểm chứng sự tồn tại, hiệu lực và đúng audit_id của rủi ro, kiểm soát và bằng chứng (AP-004)
      const riskMap = new Map((APP.risk_universe || []).filter((r) => r && r.id).map((r) => [r.id, r]));
      const rcmMap = new Map((APP.rcm || []).filter((c) => c && c.id).map((c) => [c.id, c]));
      const docMap = new Map((APP.documents || []).filter((d) => d && d.id).map((d) => [d.id, d]));

      const rawDirectRiskIds = Array.isArray(proc.direct_risk_ids) ? Array.from(new Set(proc.direct_risk_ids.filter(Boolean))) : [];
      const rawRiskIds = rawDirectRiskIds.length
        ? rawDirectRiskIds
        : (Array.isArray(chain && chain.riskIds) ? Array.from(new Set(chain.riskIds.filter(Boolean))) : []);
      const validRisks = rawRiskIds
        .map((id) => riskMap.get(id))
        .filter((r) => r && (!r.audit_id || !proc.audit_id || r.audit_id === proc.audit_id) && !r.disabled && r.status !== 'Vô hiệu hóa' && r.status !== 'Đã đóng');
      if (!validRisks.length) {
        addGap('GAP-01', rawRiskIds.length ? 'Rủi ro liên kết không tồn tại, đã vô hiệu hóa hoặc thuộc cuộc kiểm toán khác.' : TRACE_GAP_LABELS['GAP-01']);
      }

      const rawCtrlIds = Array.isArray(proc.control_ids) ? Array.from(new Set(proc.control_ids.filter(Boolean))) : [];
      const validRiskIdSet = new Set(validRisks.map((r) => r.id));
      const directRiskIdSet = new Set(rawDirectRiskIds.filter((id) => validRiskIdSet.has(id)));
      const ctrlRiskCheckSet = rawDirectRiskIds.length ? directRiskIdSet : validRiskIdSet;
      const validControls = rawCtrlIds
        .map((id) => rcmMap.get(id))
        .filter((c) => {
          if (!c) return false;
          if (c.audit_id && proc.audit_id && c.audit_id !== proc.audit_id) return false;
          const cRisks = Array.isArray(c.risk_ids) ? c.risk_ids.filter(Boolean) : (c.risk_id ? [c.risk_id] : []);
          if (rawDirectRiskIds.length && cRisks.length && !cRisks.some((rid) => ctrlRiskCheckSet.has(rid))) return false;
          if (!rawDirectRiskIds.length && cRisks.length && ctrlRiskCheckSet.size && !cRisks.some((rid) => ctrlRiskCheckSet.has(rid))) return false;
          return true;
        });
      if ((proc.procedure_type === 'TOE' || proc.procedure_type === 'TOD') && !validControls.length) {
        addGap('GAP-02', rawCtrlIds.length ? 'Kiểm soát RCM liên kết không tồn tại, thuộc cuộc kiểm toán khác hoặc không gắn rủi ro hợp lệ của thủ tục.' : TRACE_GAP_LABELS['GAP-02']);
      }

      if (!String(proc.objective || '').trim() || !String(proc.criteria || '').trim() || !String(proc.method || '').trim()) {
        addGap('GAP-03', TRACE_GAP_LABELS['GAP-03']);
      }

      const samples = Array.isArray(chain && chain.samples) ? chain.samples.filter((sm) => sm && (!sm.audit_id || !proc.audit_id || sm.audit_id === proc.audit_id)) : [];
      if ((status === 'Đang thực hiện' || status === 'Hoàn thành') && !samples.length && proc.procedure_type !== 'Phân tích') {
        addGap('GAP-04', TRACE_GAP_LABELS['GAP-04']);
      }

      const validProcDocs = (Array.isArray(chain && chain.docs) ? chain.docs : []).filter((d) => d && d.id && docMap.has(d.id) && (!d.audit_id || !proc.audit_id || d.audit_id === proc.audit_id) && (!d.procedure_id || d.procedure_id === proc.id));
      if (status === 'Hoàn thành' && !validProcDocs.length) {
        addGap('GAP-05', TRACE_GAP_LABELS['GAP-05']);
      }

      const findings = Array.isArray(chain && chain.findings) ? chain.findings.filter((f) => f && f.id && (!f.audit_id || !proc.audit_id || f.audit_id === proc.audit_id)) : [];
      const excSamples = samples.filter((sm) => Number(sm.exceptions) > 0 || sm.result === 'Không đạt');
      if (excSamples.length) {
        const covered = excSamples.every((sm) => findings.some((f) => f.sample_id === sm.id || (f.procedure_id === proc.id && f.covers_all_samples === true)));
        if (!covered) addGap('GAP-06', TRACE_GAP_LABELS['GAP-06']);
      }
      if (conclusion === 'Có phát hiện' && !findings.length) {
        addGap('GAP-07', TRACE_GAP_LABELS['GAP-07']);
      }

      findings.forEach((f) => {
        const refs = Array.isArray(f.doc_refs) ? Array.from(new Set(f.doc_refs.filter(Boolean))) : [];
        const validFindingDocs = refs.filter((docId) => {
          const d = docMap.get(docId);
          if (!d) return false;
          if (d.audit_id && proc.audit_id && d.audit_id !== proc.audit_id) return false;
          if (d.procedure_id && d.procedure_id !== proc.id) return false;
          if (d.finding_id && d.finding_id !== f.id) return false;
          return true;
        });
        if (!validFindingDocs.length) {
          addGap('GAP-08', refs.length ? 'Bằng chứng gắn với phát hiện không tồn tại hoặc thuộc thủ tục/cuộc kiểm toán khác.' : TRACE_GAP_LABELS['GAP-08']);
        }
        if (!String(f.root_cause_cat || '').trim() && !String(f.cause || '').trim()) {
          addGap('GAP-09', TRACE_GAP_LABELS['GAP-09']);
        }
        if (!String(f.recommendation || '').trim() || !String(f.owner || '').trim() || !String(f.due_date || '').trim()) {
          addGap('GAP-10', TRACE_GAP_LABELS['GAP-10']);
        }
        const isHigh = f.risk === 'Cao' || f.risk === 'Nghiêm trọng';
        if (isHigh && f.status === 'Đã đóng' && (!validFindingDocs.length && !String(f.remediation || '').trim())) {
          addGap('GAP-12', TRACE_GAP_LABELS['GAP-12']);
        }
      });

      const noFindingComplete = status === 'Hoàn thành' && conclusion === 'Không phát hiện' && gaps.length === 0;
      const findingComplete = status === 'Hoàn thành' && findings.length > 0 && gaps.length === 0;
      return { gaps, complete: noFindingComplete || findingComplete, suppressedByNA: false };
    }

    // Non-destructive legacy link suggestions (never mutates existing records!)
    function suggestTraceabilityLinks(auditId, state) {
      const s = state || APP;
      const procs = (s.procedures || []).filter((p) => p.audit_id === auditId);
      const suggestions = [];
      if (!procs.length) return suggestions;
      const tok = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').split(/[^a-z0-9]+/).filter((w) => w.length >= 3);

      (s.findings || []).filter((f) => f.audit_id === auditId && !f.procedure_id).forEach((f) => {
        const ft = new Set(tok(f.title));
        const match = procs.find((p) => tok(p.title).some((w) => ft.has(w)));
        if (match) suggestions.push({ type: 'finding', itemId: f.id, itemLabel: f.title || f.id, procedureId: match.id, procedureLabel: (match.code || match.id) + ' — ' + match.title });
      });
      (s.documents || []).filter((d) => d.audit_id === auditId && !d.procedure_id).forEach((d) => {
        const dt = new Set(tok((d.doc_type || '') + ' ' + (d.doc_number || '') + ' ' + (d.vendor || '')));
        const match = procs.find((p) => tok(p.title).some((w) => dt.has(w)));
        if (match) suggestions.push({ type: 'document', itemId: d.id, itemLabel: d.doc_number || d.doc_type || d.id, procedureId: match.id, procedureLabel: (match.code || match.id) + ' — ' + match.title });
      });
      return suggestions;
    }

    async function confirmSuggestedLink(type, itemId, procedureId) {
      if (type === 'finding') {
        const f = (APP.findings || []).find((x) => x.id === itemId);
        if (f) { f.procedure_id = procedureId; await dbPut('findings', f); }
      } else if (type === 'document') {
        const d = (APP.documents || []).find((x) => x.id === itemId);
        if (d) { d.procedure_id = procedureId; await dbPut('documents', d); }
      }
      toast('Đã xác nhận gắn liên kết truy vết.', 'success');
      renderAuditTraceabilityPane(APP.activeTraceAuditId);
    }

    // Inheritance helpers for creating linked child items
    async function createProcedureFromRcm(auditId, rcmId) {
      const ctrl = (APP.rcm || []).find((c) => c.id === rcmId);
      if (!ctrl) return toast('Không tìm thấy kiểm soát RCM.', 'warn');
      const riskIds = Array.isArray(ctrl.risk_ids) ? ctrl.risk_ids : (ctrl.risk_id ? [ctrl.risk_id] : []);
      const count = (APP.procedures || []).filter((p) => p.audit_id === auditId).length + 1;
      const proc = createProcedureRecord({
        audit_id: auditId,
        code: `TT-${String(count).padStart(2, '0')}`,
        title: `Kiểm tra: ${ctrl.control || ctrl.control_name || ctrl.title || ctrl.code || ctrl.id}`,
        objective: ctrl.objective || 'Xác minh thiết kế và hiệu quả vận hành của kiểm soát.',
        procedure_type: 'TOE',
        direct_risk_ids: riskIds,
        control_ids: [ctrl.id],
        criteria: ctrl.criteria || '',
        method: 'Chọn mẫu & kiểm tra chứng từ gốc'
      });
      await dbPut('procedures', proc);
      toast(`Đã tạo thủ tục ${proc.code} kế thừa liên kết từ RCM.`, 'success');
      renderAuditTraceabilityPane(auditId);
      return proc;
    }

    async function createSampleFromProcedure(procId) {
      const proc = (APP.procedures || []).find((p) => p.id === procId);
      if (!proc) return;
      const now = new Date().toISOString();
      const sample = {
        id: 'SMP-' + Date.now().toString(36).toUpperCase(),
        audit_id: proc.audit_id,
        procedure_id: proc.id,
        title: `Mẫu cho ${proc.code || proc.title}`,
        size: 0,
        exceptions: 0,
        result: 'Chưa test',
        created_at: now
      };
      await dbPut('samples', sample);
      toast(`Đã tạo mẫu gắn thủ tục ${proc.code || proc.id}.`, 'success');
      renderAuditTraceabilityPane(proc.audit_id);
      return sample;
    }

    function scanDocForProcedure(procId, sampleId) {
      APP.pendingDocLink = { procedure_id: procId, sample_id: sampleId || null };
      closeModal('auditDetailModal');
      switchTab('scan');
      toast('Chụp/tải chứng từ — sẽ tự kế thừa liên kết thủ tục này khi lưu.', 'info');
    }

    async function createFindingFromSampleException(sampleId) {
      const sm = (APP.samples || []).find((x) => x.id === sampleId);
      if (!sm) return;
      const proc = (APP.procedures || []).find((p) => p.id === sm.procedure_id);
      const chain = proc ? resolveProcedureChain(proc) : { riskIds: [], controls: [] };
      const f = {
        id: 'F-' + Date.now().toString(36).toUpperCase(),
        audit_id: sm.audit_id,
        title: `Ngoại lệ mẫu: ${sm.title || sm.id}`,
        risk: 'Trung bình',
        status: 'Mở',
        procedure_id: proc ? proc.id : null,
        sample_id: sm.id,
        control_id: (proc && proc.control_ids && proc.control_ids[0]) || null,
        risk_id: chain.riskIds[0] || null,
        doc_refs: [],
        created_at: new Date().toISOString()
      };
      await dbPut('findings', f);
      toast('Đã tạo phát hiện kế thừa procedure_id, sample_id, control_id, risk_id.', 'success');
      renderAuditTraceabilityPane(sm.audit_id);
      return f;
    }

    async function updateProcedureField(procId, field, value) {
      const p = (APP.procedures || []).find((x) => x.id === procId);
      if (!p) return;
      p[field] = typeof value === 'string' ? value.trim() : value;
      p.updated_at = new Date().toISOString();
      await dbPut('procedures', p);
      toast(`Đã cập nhật thủ tục ${p.code || p.id}.`, 'success');
      renderAuditTraceabilityPane(p.audit_id);
    }

    function switchAuditDetailTab(tab) {
      document.querySelectorAll('#auditDetailTabs [data-adtab]').forEach((b) => {
        b.classList.toggle('active', b.getAttribute('data-adtab') === tab);
      });
      const ov = document.getElementById('auditDetailBody');
      const tr = document.getElementById('auditTracePane');
      if (ov) ov.classList.toggle('hidden', tab !== 'overview');
      if (tr) tr.classList.toggle('hidden', tab !== 'trace');
      if (tab === 'trace') renderAuditTraceabilityPane(APP.activeTraceAuditId);
    }

    async function submitQuickProcedure(auditId) {
      const title = (document.getElementById('qpTitle') && document.getElementById('qpTitle').value || '').trim();
      if (!title) return toast('Nhập tên thủ tục kiểm toán.', 'warn');
      const count = (APP.procedures || []).filter((p) => p.audit_id === auditId).length + 1;
      const riskSel = document.getElementById('qpRiskId');
      const ctrlSel = document.getElementById('qpControlId');
      const status = (document.getElementById('qpStatus') && document.getElementById('qpStatus').value) || 'Chưa bắt đầu';
      const conclusion = (document.getElementById('qpConclusion') && document.getElementById('qpConclusion').value) || 'Chưa kết luận';
      const naReason = (document.getElementById('qpNaReason') && document.getElementById('qpNaReason').value || '').trim();
      const proc = createProcedureRecord({
        audit_id: auditId,
        code: (document.getElementById('qpCode') && document.getElementById('qpCode').value || `TT-${String(count).padStart(2, '0')}`).trim(),
        title,
        objective: (document.getElementById('qpObjective') && document.getElementById('qpObjective').value || '').trim(),
        procedure_type: (document.getElementById('qpType') && document.getElementById('qpType').value) || 'TOE',
        direct_risk_ids: riskSel && riskSel.value ? [riskSel.value] : [],
        control_ids: ctrlSel && ctrlSel.value ? [ctrlSel.value] : [],
        criteria: (document.getElementById('qpCriteria') && document.getElementById('qpCriteria').value || '').trim(),
        method: (document.getElementById('qpMethod') && document.getElementById('qpMethod').value || '').trim(),
        status, conclusion, na_reason: naReason,
        sort_order: count
      });
      await dbPut('procedures', proc);
      const badge = document.getElementById('adTraceCount');
      if (badge) badge.textContent = String((APP.procedures || []).filter((p) => p.audit_id === auditId).length);
      toast(`Đã thêm thủ tục ${proc.code}.`, 'success');
      renderAuditTraceabilityPane(auditId);
    }

    function buildTraceMatrixRows(auditId) {
      const audits = {};
      (APP.audits || []).forEach((a) => { audits[a.id] = a.code || a.name || a.id; });
      const procs = (APP.procedures || []).filter((p) => !auditId || p.audit_id === auditId);
      return procs.map((p) => {
        const ch = resolveProcedureChain(p);
        const ev = evaluateTraceabilityGaps(p, ch);
        const remStatus = ch.findings.length ? ch.findings.map((f) => `${f.title || f.id}: ${f.status || 'Mở'}`).join('; ') : (p.conclusion === 'Không phát hiện' ? 'Không cần khắc phục' : '—');
        return {
          Ma_KT: audits[p.audit_id] || p.audit_id || '',
          Ma_Thu_Tuc: p.code || p.id,
          Tieu_De: p.title || '',
          Loai: p.procedure_type || '',
          Trang_Thai: p.status || '',
          Ket_Luan: p.conclusion || '',
          Ly_Do_NA: p.na_reason || '',
          Rui_Ro: ch.risks.map((r) => r.code || r.title || r.id).join('; '),
          Kiem_Soat: ch.controls.map((c) => c.code || c.control_name || c.id).join('; '),
          So_Mau: ch.samples.length,
          So_Bang_Chung: ch.docs.length,
          So_Phat_Hien: ch.findings.length,
          Trang_Thai_Khac_Phuc: remStatus,
          Canh_Bao_GAP: ev.gaps.map((g) => g.code).join(', '),
          Chuoi_Hoan_Chinh: ev.complete ? 'Đạt' : (ev.suppressedByNA ? 'N/A (có lý do)' : 'Thiếu')
        };
      });
    }

    function exportTraceMatrixExcel(auditId) {
      if (typeof XLSX === 'undefined') return toast('Thư viện SheetJS chưa tải được.', 'warn');
      const rows = buildTraceMatrixRows(auditId || null);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.length ? rows : [{ Ghi_Chu: 'Chưa có thủ tục kiểm toán nào' }]), 'Trace_Matrix');
      XLSX.writeFile(wb, `AuditPro_Trace_Matrix_${new Date().toISOString().slice(0,10)}.xlsx`);
      toast('Đã xuất file Excel Trace_Matrix (mỗi dòng 1 thủ tục).', 'success');
    }

    function renderAuditTraceabilityPane(auditId) {
      const pane = document.getElementById('auditTracePane');
      if (!pane || !auditId) return;
      const procs = (APP.procedures || []).filter((p) => p.audit_id === auditId).sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0));
      const riskOpts = (APP.risk_universe || []).map((r) => `<option value="${esc(r.id)}">${esc(r.code || r.id)} — ${esc((r.title || r.name || '').slice(0, 40))}</option>`).join('');
      const ctrlOpts = (APP.rcm || []).map((c) => `<option value="${esc(c.id)}">${esc(c.code || c.id)} — ${esc((c.control_name || c.title || '').slice(0, 40))}</option>`).join('');
      const sugg = suggestTraceabilityLinks(auditId);

      let html = `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
          <strong class="text-sm">Chuỗi truy vết dọc (tối ưu iPhone)</strong>
          <button type="button" class="btn-secondary btn-sm" onclick="exportTraceMatrixExcel('${escJs(auditId)}')">📊 Xuất Trace_Matrix (.xlsx)</button>
        </div>

        <details style="margin-bottom:10px; padding:9px; border-radius:10px; background:var(--surface-2); border:1px solid var(--border);">
          <summary style="cursor:pointer; font-weight:700; font-size:13px;">+ Thêm thủ tục kiểm toán</summary>
          <div style="display:grid; gap:7px; margin-top:8px;">
            <div style="display:grid; grid-template-columns:90px 1fr; gap:6px;">
              <input type="text" id="qpCode" placeholder="Mã TT" style="min-height:36px;" />
              <input type="text" id="qpTitle" placeholder="Tên thủ tục *" style="min-height:36px;" />
            </div>
            <input type="text" id="qpObjective" placeholder="Mục tiêu kiểm tra" style="min-height:36px;" />
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
              <input type="text" id="qpCriteria" placeholder="Tiêu chí / Quy định" style="min-height:36px;" />
              <input type="text" id="qpMethod" placeholder="Phương pháp" style="min-height:36px;" />
            </div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
              <select id="qpType" style="min-height:36px;"><option value="TOE">TOE (Vận hành)</option><option value="TOD">TOD (Thiết kế)</option><option value="Cơ bản">Kiểm tra cơ bản</option><option value="Phân tích">Phân tích</option></select>
              <select id="qpStatus" style="min-height:36px;"><option>Chưa bắt đầu</option><option>Đang thực hiện</option><option>Hoàn thành</option><option>Không áp dụng</option></select>
            </div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
              <select id="qpRiskId" style="min-height:36px;"><option value="">-- Rủi ro --</option>${riskOpts}</select>
              <select id="qpControlId" style="min-height:36px;"><option value="">-- Kiểm soát RCM --</option>${ctrlOpts}</select>
            </div>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
              <select id="qpConclusion" style="min-height:36px;"><option>Chưa kết luận</option><option>Không phát hiện</option><option>Có phát hiện</option><option>Không áp dụng</option></select>
              <input type="text" id="qpNaReason" placeholder="Lý do N/A (nếu Không áp dụng)" style="min-height:36px;" />
            </div>
            <button type="button" class="btn-primary btn-sm" onclick="submitQuickProcedure('${escJs(auditId)}')">Lưu thủ tục</button>
          </div>
        </details>`;

      if (sugg.length) {
        html += `<div class="alert alert-info text-xs" style="margin-bottom:10px;">
          <strong>Gợi ý liên kết cho dữ liệu cũ (chưa tự gắn — bấm để xác nhận):</strong>
          ${sugg.slice(0, 5).map((sg) => `<div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-top:5px;">
            <span>${sg.type === 'finding' ? 'Phát hiện' : 'Chứng từ'}: <strong>${esc(sg.itemLabel)}</strong> → ${esc(sg.procedureLabel)}</span>
            <button type="button" class="btn-secondary btn-sm" style="padding:3px 8px; min-height:28px;" onclick="confirmSuggestedLink('${escJs(sg.type)}','${escJs(sg.itemId)}','${escJs(sg.procedureId)}')">Gắn</button>
          </div>`).join('')}
        </div>`;
      }

      if (!procs.length) {
        html += '<p class="text-sm text-muted">Chưa có thủ tục nào cho cuộc kiểm toán này. Mở mục "+ Thêm thủ tục kiểm toán" ở trên để bắt đầu chuỗi truy vết dọc.</p>';
      } else {
        html += procs.map((p) => {
          const ch = resolveProcedureChain(p);
          const ev = evaluateTraceabilityGaps(p, ch);
          const badgeCls = ev.complete ? 'badge-success' : (ev.suppressedByNA ? 'badge-muted' : 'badge-warn');
          const badgeTxt = ev.complete ? 'Chuỗi hoàn chỉnh' : (ev.suppressedByNA ? 'Không áp dụng' : `${ev.gaps.length} GAP`);
          const step = (icon, lbl, val, extra) => `<div style="display:flex; gap:8px; padding:6px 0; border-bottom:1px dashed var(--border); font-size:12px;"><span style="width:20px; text-align:center;">${icon}</span><div style="flex:1;"><strong>${lbl}:</strong> ${val}${extra || ''}</div></div>`;
          return `<div class="card" style="padding:11px; margin-bottom:10px;">
            <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; margin-bottom:6px;">
              <div><strong>${esc(p.code || p.id)} — ${esc(p.title)}</strong><div class="text-xs text-muted">${esc(p.procedure_type)} • ${esc(p.status)} • ${esc(p.conclusion)}</div></div>
              <span class="badge ${badgeCls}">${badgeTxt}</span>
            </div>
            ${step('🎯', 'Rủi ro', ch.risks.length ? esc(ch.risks.map((r) => r.code || r.title).join(', ')) : '<span class="text-muted">Chưa gắn</span>')}
            ${step('🛡️', 'Kiểm soát', ch.controls.length ? esc(ch.controls.map((c) => c.code || c.control_name).join(', ')) : '<span class="text-muted">Chưa gắn</span>')}
            ${step('📋', 'Thủ tục', esc(p.objective || 'Chưa nhập mục tiêu'))}
            <div style="display:flex; gap:6px; flex-wrap:wrap; margin:4px 0 6px;">
              <select style="width:auto; min-height:30px; padding:2px 6px; font-size:11px;" onchange="updateProcedureField('${escJs(p.id)}','status', this.value)">
                ${['Chưa bắt đầu','Đang thực hiện','Hoàn thành','Không áp dụng'].map((st) => `<option value="${st}" ${p.status===st?'selected':''}>${st}</option>`).join('')}
              </select>
              <select style="width:auto; min-height:30px; padding:2px 6px; font-size:11px;" onchange="updateProcedureField('${escJs(p.id)}','conclusion', this.value)">
                ${['Chưa kết luận','Không phát hiện','Có phát hiện','Không áp dụng'].map((cl) => `<option value="${cl}" ${p.conclusion===cl?'selected':''}>${cl}</option>`).join('')}
              </select>
            </div>
            ${step('🎲', 'Mẫu', `${ch.samples.length} mẫu`, ` <button type="button" class="btn-ghost btn-sm" style="padding:2px 6px; min-height:24px;" onclick="createSampleFromProcedure('${escJs(p.id)}')">+ Mẫu</button>` + ch.samples.filter((sm) => Number(sm.exceptions) > 0 || sm.result === 'Không đạt').map((sm) => ` <button type="button" class="btn-ghost btn-sm" style="padding:2px 6px; min-height:24px; color:#dc2626;" onclick="createFindingFromSampleException('${escJs(sm.id)}')">+ Phát hiện (${esc(sm.title || sm.id)})</button>`).join(''))}
            ${step('📎', 'Bằng chứng', `${ch.docs.length} chứng từ`, ` <button type="button" class="btn-ghost btn-sm" style="padding:2px 6px; min-height:24px;" onclick="scanDocForProcedure('${escJs(p.id)}')">+ Quét</button>`)}
            ${step('⚠️', 'Phát hiện', ch.findings.length ? esc(ch.findings.map((f) => f.title || f.id).join(', ')) : (p.conclusion === 'Không phát hiện' ? '<span style="color:var(--success);">Không phát hiện (đạt)</span>' : '<span class="text-muted">0</span>'))}
            ${step('✅', 'Khắc phục', ch.findings.length ? esc(ch.findings.map((f) => (f.status || 'Mở')).join(', ')) : '<span class="text-muted">—</span>')}
            ${ev.gaps.length ? `<div class="alert alert-warn text-xs mt-2 mb-0">${ev.gaps.map((g) => `<strong>${g.code}</strong>: ${esc(g.msg)}`).join('<br/>')}</div>` : ''}
          </div>`;
        }).join('');
      }
      pane.innerHTML = html;
    }

