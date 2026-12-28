

    /* ==================== v7.3 ENTERPRISE AUDIT MODULES (#2, #4, #5, #7) ==================== */

    // #2: Split-Transaction / Structuring Detector (rolling window)
    function detectStructuringPatterns(rows, threshold, windowDays) {
      const thr = Number(threshold) > 0 ? Number(threshold) : 50000000;
      const win = Number(windowDays) > 0 ? Number(windowDays) : 7;
      const msPerDay = 86400000;
      const flagged = [];

      const byKey = {};
      (rows || []).forEach((r) => {
        const amt = Number(r.amount) || 0;
        const _validIso = r.date && /^\d{4}-\d{2}-\d{2}$/.test(r.date) && !isNaN(Date.parse(r.date + 'T00:00:00Z')) && new Date(r.date + 'T00:00:00Z').toISOString().slice(0, 10) === r.date;
        const dt = _validIso ? Date.parse(r.date + 'T00:00:00Z') : NaN;
        if (!amt || amt <= 0 || amt >= thr || isNaN(dt)) return;
        const vendorKey = String(r.vendor || '').trim().toLowerCase();
        const approverKey = String(r.approver || '').trim().toLowerCase();
        if (vendorKey) {
          const k = 'V|' + vendorKey;
          (byKey[k] = byKey[k] || { groupType: 'Đối tác / Khách hàng', label: String(r.vendor || '').trim(), items: [] }).items.push({ ...r, _ts: dt, _amt: amt });
        }
        if (approverKey) {
          const k = 'A|' + approverKey;
          (byKey[k] = byKey[k] || { groupType: 'Người phê duyệt', label: String(r.approver || '').trim(), items: [] }).items.push({ ...r, _ts: dt, _amt: amt });
        }
      });

      Object.values(byKey).forEach((grp) => {
        const sorted = grp.items.sort((a, b) => a._ts - b._ts);
        let i = 0;
        const usedKeys = new Set();
        for (let j = 0; j < sorted.length; j++) {
          while (sorted[j]._ts - sorted[i]._ts >= win * msPerDay) i++;
          const slice = sorted.slice(i, j + 1);
          if (slice.length >= 2) {
            const sum = slice.reduce((acc, x) => acc + x._amt, 0);
            if (sum >= thr) {
              const sig = grp.groupType + '|' + grp.label + '|' + slice.map((x) => x.ref || x.date + ':' + x._amt).join(',');
              if (!usedKeys.has(sig)) {
                usedKeys.add(sig);
                const maxSingle = Math.max(...slice.map((x) => x._amt));
                const nearThreshold = slice.some((x) => x._amt >= thr * 0.7 && x._amt < thr);
                flagged.push({
                  groupType: grp.groupType,
                  label: grp.label,
                  count: slice.length,
                  startDate: slice[0].date,
                  endDate: slice[slice.length - 1].date,
                  total: sum,
                  threshold: thr,
                  ratio: sum / thr,
                  maxSingle,
                  risk: (nearThreshold || sum >= thr * 1.5) ? 'Cao' : 'Trung bình',
                  refs: slice.map((x) => x.ref || x.date)
                });
              }
            }
          }
        }
      });

      flagged.sort((a, b) => b.total - a.total);
      return flagged;
    }

    function runStructuringDetector() {
      const card = document.getElementById('anaStructuringCard');
      if (!card) return;
      const raw = (document.getElementById('anaCsvInput') && document.getElementById('anaCsvInput').value) || '';
      const rows = (raw.trim() ? parseDelimitedText(raw) : (APP.analyticsRows || []));
      if (!rows.length) {
        toast('Chưa có dữ liệu CSV/Excel. Hãy nạp file hoặc dán bảng kê trước.', 'warn');
        return;
      }
      const thr = Number(document.getElementById('anaSplitThreshold') && document.getElementById('anaSplitThreshold').value) || 50000000;
      const win = Number(document.getElementById('anaWindowDays') && document.getElementById('anaWindowDays').value) || 7;
      const hits = detectStructuringPatterns(rows, thr, win);
      card.classList.remove('hidden');

      if (!hits.length) {
        card.innerHTML = `<div class="card-title"><span>Kết quả quét tách lệnh né ngưỡng</span><span class="badge badge-success">Không phát hiện</span></div>
          <p class="text-sm text-muted mb-0">Đã kiểm tra ${rows.length} dòng dữ liệu với ngưỡng <strong>${fmtMoney(thr)}</strong> trong cửa sổ <strong>${win} ngày</strong> — không có cụm lệnh nhỏ nào cộng dồn vượt ngưỡng.</p>`;
        return;
      }

      const rowsHtml = hits.slice(0, 30).map((h) => `
        <tr>
          <td><span class="badge ${h.risk === 'Cao' ? 'badge-danger' : 'badge-warn'}">${esc(h.risk)}</span></td>
          <td><strong>${esc(h.label)}</strong><br/><span class="text-xs text-muted">${esc(h.groupType)}</span></td>
          <td class="mono text-xs">${esc(h.startDate)} → ${esc(h.endDate)} (${h.count} lệnh)</td>
          <td class="mono text-xs"><strong>${fmtMoney(h.total)}</strong><br/><span class="text-muted">${Math.round(h.ratio * 100)}% ngưỡng</span></td>
          <td class="text-xs">${esc(h.refs.slice(0, 5).join(', '))}${h.refs.length > 5 ? '…' : ''}</td>
        </tr>`).join('');

      card.innerHTML = `<div class="card-title"><span>⚡ Nghi vấn tách lệnh né ngưỡng (Structuring)</span><span class="badge badge-danger">${hits.length} cụm</span></div>
        <p class="text-xs text-muted" style="margin-top:0;">Ngưỡng kiểm tra: <strong>${fmtMoney(thr)}</strong> • Cửa sổ: <strong>${win} ngày</strong> • Quy tắc: từ ≥ 2 giao dịch riêng lẻ đều nhỏ hơn ngưỡng nhưng cộng dồn ≥ ngưỡng. Đây là dấu hiệu cần kiểm tra hồ sơ phê duyệt gốc.</p>
        <div class="table-wrap"><table><thead><tr><th>Mức độ</th><th>Đối tượng</th><th>Khoảng ngày</th><th>Tổng cộng dồn</th><th>Mã GD</th></tr></thead><tbody>${rowsHtml}</tbody></table></div>`;
    }

    // #4: Contradiction Matrix across documents
    function buildContradictionMatrix(docs) {
      const contradictions = [];
      const list = Array.isArray(docs) ? docs : [];
      if (list.length < 2) return contradictions;

      const byType = (t) => list.filter((d) => String(d.doc_type || '').toLowerCase().includes(t));
      const invoices = byType('hóa đơn');
      const payments = list.filter((d) => /phiếu chi|unc|giải ngân|chuyển khoản/i.test(String(d.doc_type || '')));
      const contracts = byType('hợp đồng');

      // 1. Chronology check: only pair documents sharing the same party (MST or normalized vendor)
      const sameParty = (a, b) => {
        const ka = buildDocPartyKey(a);
        const kb = buildDocPartyKey(b);
        return ka !== 'unknown' && kb !== 'unknown' && ka === kb;
      };
      // 1-to-1 matching first so settled payment↔invoice pairs are never falsely cross-paired with unrelated transactions
      const matchedPayments = new Set();
      const matchedInvoices = new Set();
      payments.forEach((p) => {
        const pTot = Number(p.total) || 0;
        if (pTot <= 0) return;
        const candidates = invoices
          .filter((h) => !matchedInvoices.has(h) && sameParty(p, h))
          .filter((h) => {
            const hTot = Number(h.total) || 0;
            return hTot > 0 && Math.abs(pTot - hTot) <= 1000 && (!p.doc_date || !h.doc_date || p.doc_date >= h.doc_date);
          })
          .sort((a, b) => String(b.doc_date || '').localeCompare(String(a.doc_date || '')));
        if (candidates.length) {
          matchedPayments.add(p);
          matchedInvoices.add(candidates[0]);
        }
      });
      const openPayments = payments.filter((p) => !matchedPayments.has(p));
      const openInvoices = invoices.filter((h) => !matchedInvoices.has(h));

      openPayments.forEach((p) => {
        openInvoices.forEach((h) => {
          if (sameParty(p, h) && p.doc_date && h.doc_date && p.doc_date < h.doc_date) {
            contradictions.push({
              severity: 'Trung bình',
              category: 'Mâu thuẫn thời gian',
              docs: `${p.doc_number || p.id} ↔ ${h.doc_number || h.id}`,
              detail: `Cùng đối tượng: thanh toán/chi (${p.doc_date}) lập TRƯỚC ngày hóa đơn (${h.doc_date}) — kiểm tra xem có phải tạm ứng/trả trước hợp lệ.`
            });
          }
        });
      });
      payments.forEach((p) => {
        contracts.forEach((c) => {
          if (sameParty(p, c) && p.doc_date && c.doc_date && p.doc_date < c.doc_date) {
            contradictions.push({
              severity: 'Cao',
              category: 'Mâu thuẫn thời gian',
              docs: `${p.doc_number || p.id} ↔ ${c.doc_number || c.id}`,
              detail: `Cùng đối tượng: thanh toán/giải ngân (${p.doc_date}) diễn ra TRƯỚC ngày ký hợp đồng (${c.doc_date}).`
            });
          }
        });
      });

      // 2. Amount mismatch (> 1,000 VND) ONLY among unmatched payments & invoices of same party
      openPayments.forEach((p) => {
        const pTot = Number(p.total) || 0;
        if (pTot <= 0) return;
        openInvoices.forEach((h) => {
          if (!sameParty(p, h)) return;
          const hTot = Number(h.total) || 0;
          if (hTot <= 0) return;
          const diff = Math.abs(pTot - hTot);
          const pct = (diff / Math.max(pTot, hTot)) * 100;
          if (diff > 1000) {
            const isMaterial = diff > 10000 || pct > 0.5;
            contradictions.push({
              severity: isMaterial ? 'Cao' : 'Trung bình',
              category: 'Lệch số tiền (Chi ↔ HĐ)',
              docs: `${p.doc_number || p.id} ↔ ${h.doc_number || h.id}`,
              detail: `Cùng đối tượng: chứng từ chi ${fmtMoney(pTot)} ≠ hóa đơn ${fmtMoney(hTot)}, chênh lệch ${fmtMoney(diff)} (${pct.toFixed(2)}%).`
            });
          }
        });
      });

      // 3. MST / Tax Code conflict (only conflict when same vendor has >1 MST or same MST has >1 vendor)
      const vToMst = new Map();
      const mstToV = new Map();
      list.forEach((d) => {
        const mst = String(d.tax_code || '').replace(/\s+/g, '').toLowerCase();
        const vn = _normVendorName(d.vendor);
        if (!mst || !vn) return;
        if (!vToMst.has(vn)) vToMst.set(vn, new Set());
        vToMst.get(vn).add(mst);
        if (!mstToV.has(mst)) mstToV.set(mst, new Set());
        mstToV.get(mst).add(vn);
      });
      vToMst.forEach((set, vn) => {
        if (set.size > 1) {
          contradictions.push({
            severity: 'Cao',
            category: 'Lệch MST cùng NCC',
            docs: vn,
            detail: `Cùng nhà cung cấp "${vn}" nhưng có ${set.size} MST khác nhau: ${Array.from(set).join(', ')}.`
          });
        }
      });
      mstToV.forEach((set, mst) => {
        if (set.size > 1) {
          contradictions.push({
            severity: 'Cao',
            category: '1 MST nhiều NCC',
            docs: mst,
            detail: `Cùng MST "${mst}" nhưng gắn với ${set.size} tên NCC khác nhau: ${Array.from(set).join(', ')}.`
          });
        }
      });

      // 4. Duplicate invoice number scoped by same party (using Map)
      const seenInv = new Map();
      invoices.forEach((h) => {
        const rawNum = String(h.doc_number || '').trim().toLowerCase();
        if (!rawNum) return;
        const num = `${buildDocPartyKey(h)}|${rawNum}`;
        if (seenInv.has(num)) {
          const prev = seenInv.get(num);
          if (prev.doc_date !== h.doc_date || Number(prev.total) !== Number(h.total)) {
            contradictions.push({
              severity: 'Cao',
              category: 'Trùng số hóa đơn',
              docs: `${prev.doc_number} ↔ ${h.doc_number}`,
              detail: `Cùng số hóa đơn nhưng khác ngày/số tiền (${prev.doc_date || '?'} / ${fmtMoney(prev.total)} vs ${h.doc_date || '?'} / ${fmtMoney(h.total)}).`
            });
          }
        } else {
          seenInv.set(num, h);
        }
      });

      return contradictions;
    }

    function runContradictionMatrix() {
      const card = document.getElementById('contradictionMatrixCard');
      if (!card) return;
      const docs = getSelectedCrossCheckDocs();
      if (docs.length < 2) return toast('Chọn tối thiểu 2 chứng từ để lập ma trận mâu thuẫn.', 'warn');
      const items = buildContradictionMatrix(docs);
      card.classList.remove('hidden');

      if (!items.length) {
        card.innerHTML = `<div class="card-title"><span>⚖ Ma trận mâu thuẫn bằng chứng</span><span class="badge badge-success">Nhất quán</span></div>
          <p class="text-sm text-muted mb-0">Không phát hiện mâu thuẫn ngày tháng, số tiền, MST hay số hóa đơn giữa <strong>${docs.length}</strong> chứng từ đã chọn.</p>`;
        return;
      }

      const body = items.map((c) => `
        <tr>
          <td><span class="badge ${c.severity === 'Cao' ? 'badge-danger' : 'badge-warn'}">${esc(c.severity)}</span></td>
          <td><strong>${esc(c.category)}</strong></td>
          <td class="mono text-xs">${esc(c.docs)}</td>
          <td class="text-xs">${esc(c.detail)}</td>
        </tr>`).join('');

      card.innerHTML = `<div class="card-title"><span>⚖ Ma trận mâu thuẫn bằng chứng</span><span class="badge badge-danger">${items.length} mâu thuẫn</span></div>
        <div class="table-wrap"><table><thead><tr><th>Mức độ</th><th>Loại mâu thuẫn</th><th>Cặp chứng từ</th><th>Chi tiết</th></tr></thead><tbody>${body}</tbody></table></div>`;
    }

    // #5: Repeat Finding Escalation across multiple audits / periods
    function _normalizeTokensVi(text) {
      return String(text || '')
        .toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !['cua','cho','cac','nhung','trong','khong','duoc','theo','tai','voi','nay','den','tren','duoi','van','bang','mot','hai'].includes(w));
    }

    function detectRepeatFindings(findings, audits) {
      const list = Array.isArray(findings) ? findings : [];
      const auditMap = {};
      (audits || []).forEach((a) => { auditMap[a.id] = a.code || a.name || a.id; });
      const clusters = [];
      const visited = new Set();

      for (let i = 0; i < list.length; i++) {
        if (visited.has(i)) continue;
        const a = list[i];
        const aTokens = new Set(_normalizeTokensVi(a.title));
        const group = [a];
        const auditIds = new Set([a.audit_id || 'NO_AUDIT']);

        for (let j = i + 1; j < list.length; j++) {
          if (visited.has(j)) continue;
          const b = list[j];
          // Chỉ coi là tái diễn nếu khác cuộc kiểm toán
          if ((a.audit_id || 'NO_AUDIT') === (b.audit_id || 'NO_AUDIT')) continue;
          const bTokens = new Set(_normalizeTokensVi(b.title));
          let common = 0;
          aTokens.forEach((t) => { if (bTokens.has(t)) common++; });
          const union = new Set([...aTokens, ...bTokens]).size || 1;
          const jaccard = common / union;
          const sameRc = a.root_cause_cat && b.root_cause_cat && a.root_cause_cat === b.root_cause_cat;
          const sameOwner = a.owner && b.owner && String(a.owner).trim().toLowerCase() === String(b.owner).trim().toLowerCase();

          if ((sameRc && (sameOwner || common >= 2)) || jaccard >= 0.5) {
            group.push(b);
            auditIds.add(b.audit_id || 'NO_AUDIT');
            visited.add(j);
          }
        }

        if (auditIds.size >= 2) {
          visited.add(i);
          clusters.push({
            keyTitle: a.title || '(Không tiêu đề)',
            rootCause: a.root_cause_cat || 'Chưa phân loại',
            owner: a.owner || 'Chưa gán đơn vị',
            auditCount: auditIds.size,
            findingCount: group.length,
            escalation: auditIds.size >= 3 ? 'Báo cáo khẩn Ủy ban KT' : 'Đề xuất nâng mức rủi ro',
            audits: Array.from(auditIds).map((id) => auditMap[id] || id),
            findings: group.map((g) => g.title || g.id)
          });
        }
      }
      clusters.sort((x, y) => y.auditCount - x.auditCount);
      return clusters;
    }

    function openRepeatFindingsPanel() {
      const box = document.getElementById('repeatFindingsBox');
      if (!box) return;
      const isHidden = box.classList.contains('hidden');
      if (!isHidden) {
        box.classList.add('hidden');
        return;
      }
      const clusters = detectRepeatFindings(APP.findings || [], APP.audits || []);
      const badge = document.getElementById('repeatCountBadge');
      if (badge) badge.textContent = String(clusters.length);
      box.classList.remove('hidden');

      if (!clusters.length) {
        box.innerHTML = '<span style="color:var(--success); font-weight:600;">✓ Chưa ghi nhận phát hiện nào tái diễn qua từ 2 cuộc kiểm toán trở lên.</span>';
        return;
      }
      box.innerHTML = `<div style="font-weight:700; margin-bottom:6px; color:#9fa8da;">♻ Phát hiện tái diễn qua nhiều kỳ (${clusters.length} nhóm):</div>` +
        clusters.map((c) => `
          <div style="padding:7px 9px; margin-bottom:6px; border-radius:8px; border-left:3px solid #9fa8da; background:var(--surface-2);">
            <div style="font-weight:700;">${esc(c.keyTitle)} <span class="badge badge-danger">${c.auditCount} kỳ</span></div>
            <div class="text-xs text-muted" style="margin-top:2px;">Nguyên nhân: <strong>${esc(c.rootCause)}</strong> • Đơn vị: ${esc(c.owner)} • Cuộc KT: ${esc(c.audits.join(', '))}</div>
            <div class="text-xs" style="margin-top:2px; color:#9fa8da; font-weight:600;">→ ${esc(c.escalation)}</div>
          </div>`).join('');
    }

    // #7: Auditee Pushback Simulator (AI + deterministic offline fallback)
    function buildOfflinePushback(draft) {
      const rcMap = {
        'RC-01': 'Con người / Năng lực',
        'RC-02': 'Quy trình chưa rõ ràng',
        'RC-03': 'Hệ thống / Kiểm soát tự động',
        'RC-04': 'Văn hóa / Giám sát',
        'RC-05': 'Bên thứ ba / Đại lý',
        'RC-06': 'Quy định bên ngoài thay đổi'
      };
      const items = [];
      items.push(`1) Phản bác về cỡ mẫu: "Đây chỉ là sai sót cá biệt, không đại diện toàn chi nhánh."\n   • Câu hỏi vặn lại: Đề nghị đơn vị cung cấp toàn bộ dữ liệu kỳ kiểm toán để mở rộng mẫu xác minh.\n   • Bằng chứng cần chuẩn bị: Bảng chọn mẫu ${draft.doc_refs && draft.doc_refs.length ? '(' + draft.doc_refs.join(', ') + ')' : '(chưa gắn doc_refs — CẦN bổ sung ngay)'}.`);
      if (!draft.criteria) {
        items.push('2) Phản bác về căn cứ: "Không có văn bản nội bộ nào cấm rõ ràng hành vi này."\n   • Hành động bắt buộc: Bổ sung trích dẫn điều/khoản cụ thể vào ô Tiêu chí trước buổi Exit Meeting.');
      } else {
        items.push(`2) Phản bác về diễn giải quy định: "Chúng tôi hiểu quy định (${draft.criteria.slice(0, 60)}) theo cách khác."\n   • Câu hỏi vặn lại: Ai có thẩm quyền ban hành/giải thích quy định này và đơn vị đã từng xin ý kiến Pháp chế/Tuân thủ chưa?`);
      }
      items.push(`3) Phản bác về nguyên nhân (${rcMap[draft.root_cause_cat] || 'chưa phân loại mã RC'}): "Lỗi do áp lực chỉ tiêu / hệ thống chậm, không phải do cố ý."\n   • Câu hỏi vặn lại: Đã có báo cáo sự cố hay ticket IT nào được mở trước ngày kiểm toán chưa?`);
      items.push(`4) Phản bác về mức độ rủi ro (${draft.risk || 'chưa gán'}): "Chưa xảy ra tổn thất thực tế bằng tiền."\n   • Câu hỏi vặn lại: Phân biệt rõ tổn thất đã xảy ra và tổn thất tiềm tàng (exposure) khi lỗ hổng kiểm soát còn mở.`);
      items.push(`5) Phản bác về hạn khắc phục (${draft.due_date || 'chưa gán'}): "Không đủ nguồn lực để sửa đúng hạn."\n   • Đề xuất chốt: Tách biện pháp khắc phục tạm thời (chặn rủi ro ngay) và giải pháp hệ thống dài hạn có mốc cụ thể.`);
      return items.join('\n\n');
    }

    async function runAuditeePushbackSim() {
      const box = document.getElementById('fnPushbackBox');
      if (!box) return;
      const docRefsSel = document.getElementById('fnDocRefs');
      const selectedRefs = docRefsSel ? Array.from(docRefsSel.selectedOptions).map((o) => o.value).filter(Boolean) : [];
      const draft = {
        title: (document.getElementById('fnTitle') && document.getElementById('fnTitle').value || '').trim(),
        risk: (document.getElementById('fnRisk') && document.getElementById('fnRisk').value) || '',
        condition: (document.getElementById('fnCondition') && document.getElementById('fnCondition').value || '').trim(),
        criteria: (document.getElementById('fnCriteria') && document.getElementById('fnCriteria').value || '').trim(),
        root_cause_cat: (document.getElementById('fnRootCauseCat') && document.getElementById('fnRootCauseCat').value) || '',
        cause: (document.getElementById('fnCause') && document.getElementById('fnCause').value || '').trim(),
        effect: (document.getElementById('fnEffect') && document.getElementById('fnEffect').value || '').trim(),
        recommendation: (document.getElementById('fnRecommendation') && document.getElementById('fnRecommendation').value || '').trim(),
        owner: (document.getElementById('fnOwner') && document.getElementById('fnOwner').value || '').trim(),
        due_date: (document.getElementById('fnDue') && document.getElementById('fnDue').value) || '',
        doc_refs: selectedRefs
      };

      const offlineText = buildOfflinePushback(draft);
      box.classList.remove('hidden', 'alert-info', 'alert-danger');
      box.classList.add('alert-warn');
      box.textContent = '🎭 GIẢ LẬP PHẢN BIỆN ĐƠN VỊ (Khung ngoại tuyến — chuẩn bị Exit Meeting):\n\n' + offlineText +
        (hasAnyAiKey() ? '\n\n⏳ Đang nhờ AI nhập vai Giám đốc chi nhánh / Trưởng phòng nghiệp vụ để phản biện sâu theo hồ sơ...' : '');

      if (!hasAnyAiKey()) {
        toast('Đã sinh kịch bản phản biện ngoại tuyến. Thêm API key để bật AI nhập vai.', 'info');
        return;
      }

      const combined = [draft.title, draft.condition, draft.criteria, draft.cause, draft.effect, draft.recommendation].join('\n');
      const inj = detectPromptInjection(combined);
      if (inj.detected) {
        box.textContent = '⚠️ Đã tạm chặn gửi AI do phát hiện mẫu lệnh đáng ngờ (' + inj.hits.join(', ') + ').\n\n' + offlineText;
        return;
      }

      try {
        const maskedPayload = maskSensitiveText(JSON.stringify(draft, null, 2));
        const system = `Bạn là Giám đốc Chi nhánh / Trưởng phòng Nghiệp vụ khó tính nhưng thực tế trong buổi Exit Meeting kiểm toán nội bộ tài chính tiêu dùng tại Việt Nam.
Dựa CHỈ trên hồ sơ phát hiện dưới đây (không bịa số liệu hay chứng từ mới), hãy viết bằng tiếng Việt ngắn gọn:
- Đúng 5 lý do phản bác thực tế và khó trả lời nhất mà đơn vị sẽ đưa ra.
- Với mỗi lý do, kèm: (a) Câu hỏi vặn lại sắc bén của Kiểm toán viên, (b) Bằng chứng cụ thể KTV phải cầm sẵn trước khi họp.
Lưu ý cuối: Đây là kịch bản giả lập nội bộ để chuẩn bị họp, không thay thế phán đoán chuyên môn.`;
        const aiText = await callAI({ system, userText: maskedPayload, imagesBase64: [] });
        box.classList.remove('alert-warn');
        box.classList.add('alert-info');
        box.textContent = '🎭 GIẢ LẬP PHẢN BIỆN ĐƠN VỊ (AI trực tuyến):\n\n' + unmaskSensitiveText(aiText);
      } catch (err) {
        box.textContent = '⚠️ Không gọi được AI (' + (err.message || err) + ') — giữ nguyên kịch bản ngoại tuyến:\n\n' + offlineText;
      }
    }
