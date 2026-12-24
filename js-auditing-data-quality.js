
    function calcMaterialityLevels(omAmount, pmPct = 0.75, cttPct = 0.05) {
      const om = Number(omAmount) || 0;
      if (om <= 0) return null;
      const pPct = Math.min(0.95, Math.max(0.1, Number(pmPct) || 0.75));
      const cPct = Math.min(0.25, Math.max(0.01, Number(cttPct) || 0.05));
      const pm = Math.round(om * pPct);
      const ctt = Math.round(pm * cPct);
      return { om: Math.round(om), pm, ctt, pmPct: pPct, cttPct: cPct };
    }

    function getAuditMateriality(auditId) {
      if (!auditId) return null;
      const a = (APP.audits || []).find((x) => x && x.id === auditId);
      if (!a || !(Number(a.materiality_om) > 0)) return null;
      return calcMaterialityLevels(a.materiality_om, a.materiality_pm_pct || 0.75, a.materiality_ctt_pct || 0.05);
    }

    function projectMisstatement(sampleError, sampleValue, popValue, method = 'random', pm = null) {
      // KT-02: Giữ dấu sai sót âm (ghi thiếu) và so sánh theo trị tuyệt đối với PM
      const err = Number(sampleError) || 0;
      const sVal = Number(sampleValue) || 0;
      const pVal = Number(popValue) || 0;
      if (method === 'top_value') {
        return {
          known_error: Math.round(err),
          projected_error: Math.round(err),
          extrapolated: false,
          exceeds_pm: pm > 0 ? Math.abs(err) >= pm : null,
          note: 'Chọn phần tử then chốt (key items) — KHÔNG ngoại suy ra toàn tổng thể.'
        };
      }
      if (sVal <= 0 || pVal <= 0) {
        return {
          known_error: Math.round(err),
          projected_error: null,
          extrapolated: false,
          exceeds_pm: null,
          note: 'Thiếu giá trị mẫu hoặc tổng thể để ngoại suy sai sót.'
        };
      }
      const proj = Math.round((err / sVal) * pVal);
      return {
        known_error: Math.round(err),
        projected_error: proj,
        extrapolated: true,
        exceeds_pm: pm > 0 ? Math.abs(proj) >= pm : null,
        note: pm > 0 ? (proj >= pm ? 'Sai sót ngoại suy ≥ PM (cần mở rộng mẫu hoặc đề nghị điều chỉnh).' : 'Sai sót ngoại suy < PM.') : 'Chưa đặt PM để so sánh.'
      };
    }

    function computeTraceabilityBlindSpots(auditId) {
      const a = (APP.audits || []).find((x) => x && x.id === auditId);
      const rcmRows = (APP.rcm || []).filter((r) => r && r.audit_id === auditId);
      const procs = (APP.procedures || []).filter((p) => p && p.audit_id === auditId);
      const linkedCtrlIds = new Set();
      procs.forEach((p) => {
        if (Array.isArray(p.control_ids)) p.control_ids.forEach((cid) => linkedCtrlIds.add(cid));
      });
      const controlsWithoutProc = rcmRows.filter((r) => !linkedCtrlIds.has(r.id)).length;
      const checklist = (a && Array.isArray(a.checklist)) ? a.checklist : [];
      const testedStatuses = new Set(['Đạt', 'Không đạt', 'Cần cải thiện']);
      const procsWithoutEvidence = checklist.filter((c) => c && testedStatuses.has(c.result) && (!Array.isArray(c.doc_refs) || c.doc_refs.length === 0)).length;
      const openHighNoRem = (APP.findings || []).filter((f) => f && f.audit_id === auditId && f.risk === 'Cao' && f.status !== 'Đã đóng' && !String(f.remediation_note || '').trim()).length;
      return {
        controls_without_proc: controlsWithoutProc,
        procs_without_evidence: procsWithoutEvidence,
        open_high_no_rem: openHighNoRem,
        total_blind_spots: controlsWithoutProc + procsWithoutEvidence + openHighNoRem
      };
    }

    function evalMathMismatch(sub, vat, tot, mat = null) {
      const s = Number(sub) || 0;
      const v = Number(vat) || 0;
      const t = Number(tot) || 0;
      if (!(s > 0 || v > 0)) return null;
      const diff = (s + v) - t;
      const absDiff = Math.abs(diff);
      const pctDiff = t > 0 ? (absDiff / t) * 100 : 100;
      if (mat && mat.pm > 0 && mat.ctt >= 0) {
        if (absDiff <= mat.ctt) return null;
        const isMaterial = absDiff >= mat.pm;
        return {
          diff, absDiff, pctDiff: Number(pctDiff.toFixed(2)), isMaterial,
          basis: 'PM/CTT',
          muc_do: isMaterial ? 'Trọng yếu (≥ PM)' : 'Nhẹ (> CTT)',
          level: isMaterial ? 'Cao' : 'Trung bình'
        };
      }
      if (absDiff <= 1000) return null;
      const isMaterial = absDiff > 10000 || pctDiff > 0.5;
      return {
        diff, absDiff, pctDiff: Number(pctDiff.toFixed(2)), isMaterial,
        basis: 'Mặc định',
        muc_do: isMaterial ? 'Trọng yếu' : 'Nhẹ',
        level: isMaterial ? 'Cao' : 'Trung bình'
      };
    }

    function normalizeSourceLocations(rawList, fallbackMeta = null) {
      const clean = [];
      if (Array.isArray(rawList)) {
        rawList.forEach((it) => {
          if (!it || typeof it !== 'object') return;
          clean.push({
            doc_name: String(it.doc_name || (fallbackMeta && fallbackMeta.doc_name) || 'Chưa rõ tài liệu').trim(),
            page: Math.max(1, Number(it.page) || (fallbackMeta && Number(fallbackMeta.page)) || 1),
            region: String(it.region || 'Chưa xác định vùng').trim(),
            field: String(it.field || '').trim(),
            value: it.value !== undefined && it.value !== null ? it.value : '',
            extracted_text: String(it.extracted_text || '').trim().slice(0, 300)
          });
        });
      }
      if (!clean.length && fallbackMeta) {
        clean.push({
          doc_name: String(fallbackMeta.doc_name || 'Chưa rõ tài liệu').trim(),
          page: Math.max(1, Number(fallbackMeta.page) || 1),
          region: 'Chưa xác định vùng (cần đối chiếu ảnh gốc)',
          field: String(fallbackMeta.field || 'total').trim(),
          value: fallbackMeta.value !== undefined && fallbackMeta.value !== null ? fallbackMeta.value : '',
          extracted_text: String(fallbackMeta.extracted_text || '').trim().slice(0, 300)
        });
      }
      return clean;
    }

    function runDataQualityAudit(rows, options = {}) {
      const list = Array.isArray(rows) ? rows : [];
      const requiredCols = Array.isArray(options.requiredCols) ? options.requiredCols : ['doc_number', 'doc_date', 'vendor', 'total'];
      const periodStart = options.periodStart || '';
      const periodEnd = options.periodEnd || '';
      const expectedRowCount = typeof options.expectedRowCount === 'number' ? options.expectedRowCount : null;
      const expectedTotal = typeof options.expectedTotal === 'number' ? options.expectedTotal : null;
      const allowNegative = !!options.allowNegative;
      const issues = [];
      const seenTx = new Map();
      let sumTotal = 0;

      const addIssue = (severity, check, row, message, fixable, repair_hint) => {
        issues.push({ severity, check, row, message, fixable, repair_hint });
      };

      // Check 3: Missing / dropped rows
      if (expectedRowCount !== null && list.length !== expectedRowCount) {
        addIssue('Cao', 'Số dòng đầy đủ', null, `Số dòng thực tế (${list.length}) khác số dòng kỳ vọng (${expectedRowCount}).`, false, 'Kiểm tra lại file nguồn/phân tách dòng khi nhập.');
      }

      list.forEach((r, idx) => {
        const rowNo = idx + 1;
        if (!r || typeof r !== 'object') {
          addIssue('Cao', 'Dòng rỗng/lỗi', rowNo, 'Dòng không hợp lệ hoặc bị rỗng.', true, 'Loại bỏ hoặc khôi phục từ file gốc.');
          return;
        }
        // Check 1: Required columns
        requiredCols.forEach((col) => {
          const val = r[col];
          if (val === undefined || val === null || String(val).trim() === '') {
            addIssue('Cao', 'Đủ cột bắt buộc', rowNo, `Thiếu giá trị cột bắt buộc "${col}".`, true, `Bổ sung "${col}" từ chứng từ gốc.`);
          }
        });
        // Check 2 & 4: Date & numeric amount format
        const dt = String(r.doc_date || '').trim();
        if (dt && !/^\d{4}-\d{2}-\d{2}$/.test(dt)) {
          addIssue('Trung bình', 'Đúng kiểu dữ liệu', rowNo, `Ngày "${dt}" không đúng chuẩn ISO YYYY-MM-DD.`, true, 'Chuẩn hóa định dạng ngày sang YYYY-MM-DD.');
        }
        ['subtotal', 'vat', 'total'].forEach((amtKey) => {
          if (r[amtKey] === undefined || r[amtKey] === null || r[amtKey] === '') return;
          const num = Number(r[amtKey]);
          if (!Number.isFinite(num)) {
            addIssue('Cao', 'Định dạng số tiền', rowNo, `Trường "${amtKey}" có giá trị không phải số ("${r[amtKey]}").`, true, 'Loại bỏ ký tự chữ/dấu phân cách sai trước khi chuyển số.');
          } else if (!allowNegative && num < 0) {
            addIssue('Cao', 'Định dạng số tiền', rowNo, `Trường "${amtKey}" bị âm (${num}).`, false, 'Xác minh xem đây có phải hóa đơn điều chỉnh giảm/hoàn tiền.');
          }
        });
        const totNum = Number(r.total);
        if (Number.isFinite(totNum)) sumTotal += totNum;

        // Check 5: Duplicate transaction key
        const txKey = `${buildDocPartyKey(r)}|${String(r.doc_number || '').trim().toLowerCase()}|${dt}|${Number.isFinite(totNum) ? totNum : 'NaN'}`;
        if (r.doc_number && seenTx.has(txKey)) {
          addIssue('Cao', 'Trùng khóa giao dịch', rowNo, `Trùng giao dịch với dòng ${seenTx.get(txKey)} (${r.doc_number}).`, false, 'Kiểm tra và loại bỏ bản ghi trùng hoặc xác nhận 2 giao dịch độc lập.');
        } else if (r.doc_number) {
          seenTx.set(txKey, rowNo);
        }

        // Check 6: Out-of-period date
        if (dt && /^\d{4}-\d{2}-\d{2}$/.test(dt)) {
          if (periodStart && dt < periodStart) {
            addIssue('Trung bình', 'Ngày ngoài kỳ', rowNo, `Ngày ${dt} trước đầu kỳ (${periodStart}).`, false, 'Kiểm tra ghi nhận đúng kỳ kế toán (cut-off).');
          }
          if (periodEnd && dt > periodEnd) {
            addIssue('Trung bình', 'Ngày ngoài kỳ', rowNo, `Ngày ${dt} sau cuối kỳ (${periodEnd}).`, false, 'Kiểm tra ghi nhận đúng kỳ kế toán (cut-off).');
          }
        }

        // Check 7 (row-level): subtotal + vat vs total
        const mm = evalMathMismatch(r.subtotal, r.vat, r.total, getAuditMateriality(r.audit_id));
        if (mm) {
          addIssue(mm.level, 'Cân đối số học', rowNo, `Lệch Tiền hàng + VAT vs Tổng: ${mm.absDiff} (${mm.pctDiff}%, ${mm.muc_do}).`, false, 'Đối chiếu lại ảnh/file gốc.');
        }

        // Check 8: Traceability back to source
        const hasSource = !!(r.id || r.source_row || r.source_file || (Array.isArray(r.source_locations) && r.source_locations.length));
        if (!hasSource) {
          addIssue('Trung bình', 'Truy ngược nguồn gốc', rowNo, 'Bản ghi thiếu định danh nguồn (id / source_row / source_file / source_locations).', true, 'Gắn mã chứng từ, tên file và số trang/dòng gốc.');
        }
      });

      // Check 7 (dataset-level): expected total control sum
      if (expectedTotal !== null && Math.abs(sumTotal - expectedTotal) > 1000) {
        addIssue('Cao', 'Tổng kiểm soát', null, `Tổng cộng (${Math.round(sumTotal)}) lệch tổng kỳ vọng (${Math.round(expectedTotal)}): chênh ${Math.round(sumTotal - expectedTotal)}.`, false, 'Đối chiếu lại tổng phát sinh/số dư với bảng cân đối nguồn.');
      }

      const highCnt = issues.filter((x) => x.severity === 'Cao').length;
      const medCnt = issues.filter((x) => x.severity === 'Trung bình').length;
      const score = Math.max(0, 100 - highCnt * 12 - medCnt * 5);
      return {
        pass: highCnt === 0,
        score,
        total_rows: list.length,
        sum_total: Math.round(sumTotal),
        counts: { cao: highCnt, trung_binh: medCnt, thap: issues.filter((x) => x.severity === 'Thấp').length, total: issues.length },
        issues,
        checks: [
          'Đủ cột bắt buộc', 'Đúng kiểu dữ liệu', 'Không mất dòng', 'Định dạng số tiền',
          'Không trùng khóa giao dịch', 'Không có ngày ngoài kỳ', 'Tổng số dư/phát sinh hợp lý', 'Truy ngược dữ liệu gốc'
        ]
      };
    }

    function runFinancialAnalysis(docs) {
      const list = Array.isArray(docs) ? docs : [];
      const totals = list.map((d) => Number(d && d.total) || 0).filter((n) => n > 0);
      const totalSpend = totals.reduce((s, n) => s + n, 0);
      const vendorMap = new Map();
      const monthMap = new Map();
      const vatBuckets = { '0%': 0, '5%': 0, '8%': 0, '10%': 0, 'Khác': 0 };
      let cashTotal = 0, nonCashTotal = 0, weekendCount = 0, roundCount = 0;

      list.forEach((d) => {
        if (!d) return;
        const tot = Number(d.total) || 0;
        const sub = Number(d.subtotal) || 0;
        const vat = Number(d.vat) || 0;
        const vKey = String(d.vendor || 'Chưa rõ NCC').trim();
        vendorMap.set(vKey, (vendorMap.get(vKey) || 0) + tot);
        const dt = String(d.doc_date || '');
        if (/^\d{4}-\d{2}/.test(dt)) {
          const ym = dt.slice(0, 7);
          monthMap.set(ym, (monthMap.get(ym) || 0) + tot);
        }
        if (/^\d{4}-\d{2}-\d{2}$/.test(dt)) {
          const day = new Date(dt + 'T00:00:00').getDay();
          if (day === 0 || day === 6) weekendCount++;
        }
        if (tot >= 10000000 && tot % 1000000 === 0) roundCount++;
        const pm = String(d.payment_method || '').trim().toLowerCase();
        if (pm === 'tiền mặt') cashTotal += tot;
        else if (pm) nonCashTotal += tot;
        if (sub > 0) {
          const rate = Math.round((vat / sub) * 100);
          if (rate === 0) vatBuckets['0%']++;
          else if (rate === 5) vatBuckets['5%']++;
          else if (rate === 8) vatBuckets['8%']++;
          else if (rate === 10) vatBuckets['10%']++;
          else vatBuckets['Khác']++;
        }
      });

      const topVendors = Array.from(vendorMap.entries())
        .map(([vendor, amount]) => ({ vendor, amount: Math.round(amount), share_pct: totalSpend > 0 ? Number(((amount / totalSpend) * 100).toFixed(1)) : 0 }))
        .sort((a, b) => b.amount - a.amount)
        .slice(0, 5);
      const monthlyTrend = Array.from(monthMap.entries())
        .map(([month, amount]) => ({ month, amount: Math.round(amount) }))
        .sort((a, b) => a.month.localeCompare(b.month));

      return {
        doc_count: list.length,
        total_spend: Math.round(totalSpend),
        avg_spend: totals.length ? Math.round(totalSpend / totals.length) : 0,
        min_spend: totals.length ? Math.min(...totals) : 0,
        max_spend: totals.length ? Math.max(...totals) : 0,
        cash_total: Math.round(cashTotal),
        non_cash_total: Math.round(nonCashTotal),
        cash_ratio_pct: totalSpend > 0 ? Number(((cashTotal / totalSpend) * 100).toFixed(1)) : 0,
        vat_rate_buckets: vatBuckets,
        top_vendors: topVendors,
        monthly_trend: monthlyTrend,
        weekend_count: weekendCount,
        round_amount_count: roundCount
      };
    }

    function runSmartReconciliation(ledgerDocs, bankDocs, options = {}) {
      const ledger = Array.isArray(ledgerDocs) ? ledgerDocs : [];
      const bank = Array.isArray(bankDocs) ? bankDocs : [];
      const amtTol = typeof options.amountTolerance === 'number' ? options.amountTolerance : 1000;
      const dayTol = typeof options.dateToleranceDays === 'number' ? options.dateToleranceDays : 3;
      const usedBank = new Set();
      const exactMatches = [];
      const toleranceMatches = [];
      const unmatchedLedger = [];

      const dayDiff = (d1, d2) => {
        if (!d1 || !d2) return 9999;
        return Math.abs((new Date(d1 + 'T00:00:00').getTime() - new Date(d2 + 'T00:00:00').getTime()) / 86400000);
      };

      ledger.forEach((l) => {
        const lk = buildDocPartyKey(l);
        const lAmt = Number(l && l.total) || 0;
        let hitIdx = -1;
        let kind = '';
        for (let i = 0; i < bank.length; i++) {
          if (usedBank.has(i)) continue;
          const b = bank[i];
          if (lk !== 'unknown' && buildDocPartyKey(b) !== lk) continue;
          const bAmt = Number(b && b.total) || 0;
          if (Math.abs(lAmt - bAmt) === 0 && l.doc_date && b.doc_date && l.doc_date === b.doc_date) {
            hitIdx = i; kind = 'exact'; break;
          }
        }
        if (hitIdx === -1) {
          for (let i = 0; i < bank.length; i++) {
            if (usedBank.has(i)) continue;
            const b = bank[i];
            if (lk !== 'unknown' && buildDocPartyKey(b) !== lk) continue;
            const bAmt = Number(b && b.total) || 0;
            if (Math.abs(lAmt - bAmt) <= amtTol && dayDiff(l.doc_date, b.doc_date) <= dayTol) {
              hitIdx = i; kind = 'tolerance'; break;
            }
          }
        }
        if (hitIdx >= 0) {
          usedBank.add(hitIdx);
          const pair = { ledger_ref: l.doc_number || l.id, bank_ref: bank[hitIdx].doc_number || bank[hitIdx].id, diff_amount: lAmt - (Number(bank[hitIdx].total) || 0) };
          if (kind === 'exact') exactMatches.push(pair);
          else toleranceMatches.push(pair);
        } else {
          unmatchedLedger.push({ ref: l.doc_number || l.id, vendor: l.vendor || '', total: lAmt, doc_date: l.doc_date || '' });
        }
      });

      const unmatchedBank = bank.filter((_, i) => !usedBank.has(i)).map((b) => ({ ref: b.doc_number || b.id, vendor: b.vendor || '', total: Number(b.total) || 0, doc_date: b.doc_date || '' }));
      const matchedCount = exactMatches.length + toleranceMatches.length;
      return {
        exact_matches: exactMatches,
        tolerance_matches: toleranceMatches,
        unmatched_ledger: unmatchedLedger,
        unmatched_bank: unmatchedBank,
        match_rate_pct: ledger.length ? Number(((matchedCount / ledger.length) * 100).toFixed(1)) : 0
      };
    }

    function buildAuditIntelligenceSummary(auditId = null) {
      const docs = auditId ? (APP.documents || []).filter((d) => d && d.audit_id === auditId) : (APP.documents || []);
      const findings = auditId ? (APP.findings || []).filter((f) => f && f.audit_id === auditId) : (APP.findings || []);
      const dq = runDataQualityAudit(docs);
      const fin = runFinancialAnalysis(docs);
      const facts = computeCrossCheckAuditFacts(docs);
      const contradictions = buildContradictionMatrix(docs);
      const blindSpots = auditId ? computeTraceabilityBlindSpots(auditId) : null;
      const withProv = docs.filter((d) => Array.isArray(d.source_locations) && d.source_locations.length > 0).length;
      const closedWithEv = findings.filter((f) => f.status === 'Đã đóng' && String(f.remediation_note || '').trim()).length;
      const openHigh = findings.filter((f) => f.risk === 'Cao' && f.status !== 'Đã đóng').length;
      const priorities = [];
      if (dq.counts.cao > 0) priorities.push(`Xử lý ${dq.counts.cao} lỗi chất lượng dữ liệu mức Cao (điểm DQ: ${dq.score}/100).`);
      if (facts.sai_lech_so_hoc.length > 0) priorities.push(`Đối chiếu ${facts.sai_lech_so_hoc.length} chứng từ sai lệch số học.`);
      if (facts.trung_so_ct.length > 0) priorities.push(`Xác minh ${facts.trung_so_ct.length} cặp chứng từ nghi trùng lặp.`);
      if (openHigh > 0) priorities.push(`Theo dõi ${openHigh} phát hiện mức Cao chưa đóng.`);
      if (blindSpots && blindSpots.total_blind_spots > 0) priorities.push(`Bịt ${blindSpots.total_blind_spots} điểm mù truy vết (RCM/thủ tục/khắc phục).`);
      if (withProv < docs.length) priorities.push(`Bổ sung vị trí nguồn (trang/vùng) cho ${docs.length - withProv}/${docs.length} chứng từ.`);

      return {
        scope: auditId || 'ALL',
        evidence_provenance: {
          with_source_locations: withProv,
          total_docs: docs.length,
          coverage_pct: docs.length ? Number(((withProv / docs.length) * 100).toFixed(1)) : 0
        },
        data_quality: { pass: dq.pass, score: dq.score, counts: dq.counts },
        financial_analysis: fin,
        discrepancy_summary: {
          math_errors: facts.sai_lech_so_hoc.length,
          duplicates: facts.trung_so_ct.length,
          mst_conflicts: facts.ncc_nhieu_mst_khac_nhau.length + facts.mst_nhieu_ncc_khac_nhau.length,
          contradictions: contradictions.length
        },
        remediation_progress: {
          total_findings: findings.length,
          open_high: openHigh,
          closed_with_evidence: closedWithEv,
          closure_rate_pct: findings.length ? Number(((closedWithEv / findings.length) * 100).toFixed(1)) : 0
        },
        traceability_blind_spots: blindSpots,
        suggested_priorities: priorities
      };
    }

    function openAuditIntelModal(tab = 'overview', auditId = null) {
      const modal = document.getElementById('auditIntelModal');
      const titleEl = document.getElementById('auditIntelTitle');
      const bodyEl = document.getElementById('auditIntelBody');
      if (!bodyEl) return;
      const docs = auditId ? (APP.documents || []).filter((d) => d && d.audit_id === auditId) : (APP.documents || []);
      let htmlOut = '';

      if (tab === 'dq') {
        if (titleEl) titleEl.textContent = 'Kiểm soát Chất lượng Dữ liệu (8 tiêu chí)';
        const dq = runDataQualityAudit(docs);
        htmlOut = `
          <div class="alert ${dq.pass ? 'alert-success' : 'alert-warn'}">
            Điểm chất lượng: <strong>${dq.score}/100</strong> • ${dq.total_rows} dòng • Lỗi Cao: <strong>${dq.counts.cao}</strong>, TB: <strong>${dq.counts.trung_binh}</strong>
          </div>
          ${dq.issues.length ? dq.issues.slice(0, 30).map((it) => `
            <div class="card" style="padding:8px 10px; margin-bottom:6px; background:var(--surface-2);">
              <span class="badge ${it.severity === 'Cao' ? 'badge-cao' : 'badge-tb'}">${esc(it.severity)}</span>
              <strong>${esc(it.check)}</strong>${it.row ? ` (dòng ${it.row})` : ''}<br/>
              <span>${esc(it.message)}</span><br/>
              <span class="text-xs text-muted">Hướng sửa: ${esc(it.repair_hint)}</span>
            </div>`).join('') : '<div class="alert alert-info">Không phát hiện lỗi chất lượng dữ liệu.</div>'}`;
      } else if (tab === 'fin') {
        if (titleEl) titleEl.textContent = 'Phân tích Dữ liệu Tài chính';
        const fin = runFinancialAnalysis(docs);
        htmlOut = `
          <div class="card" style="padding:10px; background:var(--surface-2); margin-bottom:8px;">
            <div>Số chứng từ: <strong>${fin.doc_count}</strong> • Tổng chi: <strong>${fmtMoney(fin.total_spend)}</strong></div>
            <div>TB/chứng từ: <strong>${fmtMoney(fin.avg_spend)}</strong> • Min: <strong>${fmtMoney(fin.min_spend)}</strong> • Max: <strong>${fmtMoney(fin.max_spend)}</strong></div>
            <div>Tiền mặt: <strong>${fmtMoney(fin.cash_total)}</strong> (${fin.cash_ratio_pct}%) • Cuối tuần: <strong>${fin.weekend_count}</strong> • Tiền tròn: <strong>${fin.round_amount_count}</strong></div>
            <div class="text-xs text-muted" style="margin-top:4px;">Phân bổ VAT: 0% (${fin.vat_rate_buckets['0%']}) • 5% (${fin.vat_rate_buckets['5%']}) • 8% (${fin.vat_rate_buckets['8%']}) • 10% (${fin.vat_rate_buckets['10%']}) • Khác (${fin.vat_rate_buckets['Khác']})</div>
          </div>
          <div class="card" style="padding:10px; margin-bottom:8px;">
            <strong>Top nhà cung cấp</strong>
            ${fin.top_vendors.length ? `<ul style="margin:6px 0 0; padding-left:18px;">${fin.top_vendors.map((v) => `<li><strong>${esc(v.vendor)}</strong>: ${fmtMoney(v.amount)} (${v.share_pct}%)</li>`).join('')}</ul>` : '<div class="text-muted">Chưa có dữ liệu.</div>'}
          </div>
          <div class="card" style="padding:10px;">
            <strong>Xu hướng theo tháng</strong>
            ${fin.monthly_trend.length ? `<ul style="margin:6px 0 0; padding-left:18px;">${fin.monthly_trend.map((m) => `<li>${esc(m.month)}: <strong>${fmtMoney(m.amount)}</strong></li>`).join('')}</ul>` : '<div class="text-muted">Chưa có dữ liệu.</div>'}
          </div>`;
      } else if (tab === 'recon') {
        if (titleEl) titleEl.textContent = 'Đối chiếu Thông minh (Hóa đơn ↔ Chứng từ chi)';
        const invs = docs.filter((d) => String(d.doc_type || '').toLowerCase().includes('hóa đơn') || String(d.doc_type || '').toLowerCase().includes('hoa don'));
        const pays = docs.filter((d) => /phiếu chi|phieu chi|unc|giải ngân|chuyển khoản/i.test(String(d.doc_type || '')));
        const rec = runSmartReconciliation(invs, pays);
        htmlOut = `
          <div class="alert alert-info">
            Tỷ lệ khớp: <strong>${rec.match_rate_pct}%</strong> • Khớp tuyệt đối: <strong>${rec.exact_matches.length}</strong> • Khớp dung sai: <strong>${rec.tolerance_matches.length}</strong><br/>
            HĐ chưa có chi: <strong>${rec.unmatched_ledger.length}</strong> • Chi chưa có HĐ: <strong>${rec.unmatched_bank.length}</strong>
          </div>
          ${rec.unmatched_ledger.length ? `<div class="card" style="padding:10px; margin-bottom:8px;"><strong>Hóa đơn chưa khớp chứng từ chi</strong><ul style="margin:6px 0 0; padding-left:18px;">${rec.unmatched_ledger.slice(0, 20).map((u) => `<li>${esc(u.ref)} — ${esc(u.vendor)} (${fmtMoney(u.total)})</li>`).join('')}</ul></div>` : ''}
          ${rec.unmatched_bank.length ? `<div class="card" style="padding:10px;"><strong>Chứng từ chi chưa khớp hóa đơn</strong><ul style="margin:6px 0 0; padding-left:18px;">${rec.unmatched_bank.slice(0, 20).map((u) => `<li>${esc(u.ref)} — ${esc(u.vendor)} (${fmtMoney(u.total)})</li>`).join('')}</ul></div>` : ''}`;
      } else {
        if (titleEl) titleEl.textContent = 'Audit Intelligence Center';
        const s = buildAuditIntelligenceSummary(auditId);
        htmlOut = `
          <div class="card" style="padding:10px; background:var(--surface-2); margin-bottom:8px;">
            <div>Chất lượng dữ liệu: <strong>${s.data_quality.score}/100</strong> • Độ phủ vị trí nguồn: <strong>${s.evidence_provenance.coverage_pct}%</strong> (${s.evidence_provenance.with_source_locations}/${s.evidence_provenance.total_docs})</div>
            <div>Sai lệch số học: <strong>${s.discrepancy_summary.math_errors}</strong> • Trùng CT: <strong>${s.discrepancy_summary.duplicates}</strong> • Lệch MST: <strong>${s.discrepancy_summary.mst_conflicts}</strong> • Mâu thuẫn: <strong>${s.discrepancy_summary.contradictions}</strong></div>
            <div>Phát hiện Cao mở: <strong>${s.remediation_progress.open_high}</strong> • Đã đóng có bằng chứng: <strong>${s.remediation_progress.closed_with_evidence}/${s.remediation_progress.total_findings}</strong> (${s.remediation_progress.closure_rate_pct}%)</div>
          </div>
          <div class="card" style="padding:10px;">
            <strong>Đề xuất ưu tiên xem xét</strong>
            ${s.suggested_priorities.length ? `<ul style="margin:6px 0 0; padding-left:18px;">${s.suggested_priorities.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>` : '<div class="text-muted">Chưa có cảnh báo ưu tiên.</div>'}
          </div>`;
      }

      bodyEl.innerHTML = htmlOut;
      if (modal && modal.classList) modal.classList.add('open');
    }
