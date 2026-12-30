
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
      const valid=x=>['number','string'].includes(typeof x)&&String(x).trim()!==''&&Number.isFinite(Number(x));
      if(!valid(sampleError)||!['random','systematic','top_value'].includes(method))
        return {known_error:null,projected_error:null,extrapolated:false,exceeds_pm:null,note:'Kiểm tra sai sót và phương pháp chọn mẫu.'};
      const err = Number(sampleError);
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
      if (!valid(sampleValue)||!valid(popValue)||sVal <= 0 || pVal <= 0 || sVal > pVal) {
        return {
          known_error: Math.round(err),
          projected_error: null,
          extrapolated: false,
          exceeds_pm: null,
          note: 'Giá trị mẫu và tổng thể phải dương, mẫu không vượt tổng thể.'
        };
      }
      const proj = Math.sign(err)*Math.round((Math.abs(err) / sVal) * pVal);
      if(!Number.isSafeInteger(proj))return {known_error:err,projected_error:null,extrapolated:false,exceeds_pm:null,note:'Kết quả vượt giới hạn chính xác.'};
      return {
        known_error: Math.round(err),
        projected_error: proj,
        extrapolated: true,
        exceeds_pm: pm > 0 ? Math.abs(proj) >= pm : null,
        note: pm > 0 ? (Math.abs(proj) >= pm ? 'Trị tuyệt đối của sai sót ngoại suy ≥ PM (cần mở rộng mẫu hoặc đề nghị điều chỉnh).' : 'Trị tuyệt đối của sai sót ngoại suy < PM.') : 'Chưa đặt PM để so sánh.'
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
      const docIds=new Set((APP.documents||[]).filter(d=>d?.audit_id===auditId&&d.id).map(d=>d.id));
      const procsWithoutEvidence = checklist.filter((c) => c && testedStatuses.has(c.result) && (!Array.isArray(c.doc_refs) || !c.doc_refs.some(id=>docIds.has(id)))).length;
      const openHighNoRem = (APP.findings || []).filter((f) => f && f.audit_id === auditId && f.risk === 'Cao' && f.status !== 'Đã đóng' && !String(f.remediation_note || '').trim()).length;
      return {
        controls_without_proc: controlsWithoutProc,
        procs_without_evidence: procsWithoutEvidence,
        open_high_no_rem: openHighNoRem,
        total_blind_spots: controlsWithoutProc + procsWithoutEvidence + openHighNoRem
      };
    }

    function evalMathMismatch(sub, vat, tot, mat = null) {
      if([sub,vat,tot].some(x=>x==null||!String(x).trim()||!Number.isFinite(Number(x))))return null;
      const s = Number(sub);
      const v = Number(vat) || 0;
      const t = Number(tot) || 0;
      
      if(!s&&!v)return null; // legacy scans may store only the total
      const diff = (s + v) - t;
      const absDiff = Math.abs(diff);
      const pctDiff = t !== 0 ? (absDiff / Math.abs(t)) * 100 : 100;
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
      const pageNumber=p=>typeof p!=='boolean'&&Number.isSafeInteger(Number(p))&&Number(p)>0?Number(p):0;
      const fallbackPage=pageNumber(fallbackMeta?.page)||1;
      const clean = [];
      if (Array.isArray(rawList)) {
        rawList.forEach((it) => {
          if (!it || typeof it !== 'object') return;
          clean.push({
            doc_name: String(it.doc_name || (fallbackMeta && fallbackMeta.doc_name) || 'Chưa rõ tài liệu').trim(),
            page: pageNumber(it.page)||fallbackPage,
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
          page: fallbackPage,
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

      const dateOK=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
      if(!list.length)addIssue('Cao','Tổng thể rỗng',null,'Chưa có chứng từ để kiểm tra.',false,'Nạp chứng từ.');
      if(periodStart&&!dateOK(periodStart)||periodEnd&&!dateOK(periodEnd)||periodStart&&periodEnd&&periodStart>periodEnd)
        addIssue('Cao','Kỳ không hợp lệ',null,'Kiểm tra mốc đầu và cuối kỳ.',false,'Sửa kỳ kiểm tra.');
      const money=x=>typeof x==='number'||typeof x==='string'&&/^[+-]?\d+(?:\.\d+)?$/.test(x.trim())?Number(x):NaN;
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
        if (dt && !dateOK(dt)) {
          addIssue('Cao', 'Đúng kiểu dữ liệu', rowNo, `Ngày "${dt}" không đúng chuẩn ISO YYYY-MM-DD.`, true, 'Chuẩn hóa định dạng ngày sang YYYY-MM-DD.');
        }
        ['subtotal', 'vat', 'total'].forEach((amtKey) => {
          if (r[amtKey] === undefined || r[amtKey] === null || r[amtKey] === '') return;
          const num = money(r[amtKey]);
          if (!Number.isFinite(num)||Math.abs(num)>Number.MAX_SAFE_INTEGER) {
            addIssue('Cao', 'Định dạng số tiền', rowNo, `Trường "${amtKey}" không phải số hợp lệ trong giới hạn chính xác ("${r[amtKey]}").`, true, 'Loại bỏ ký tự chữ/dấu phân cách sai trước khi chuyển số.');
          } else if (!allowNegative && num < 0) {
            addIssue('Cao', 'Định dạng số tiền', rowNo, `Trường "${amtKey}" bị âm (${num}).`, false, 'Xác minh xem đây có phải hóa đơn điều chỉnh giảm/hoàn tiền.');
          }
        });
        const totNum = money(r.total);
        if (Number.isFinite(totNum)&&Math.abs(totNum)<=Number.MAX_SAFE_INTEGER) {
          sumTotal+=totNum;
          if(Math.abs(sumTotal)>Number.MAX_SAFE_INTEGER)addIssue('Cao','Tổng kiểm soát',rowNo,'Tổng vượt giới hạn chính xác.',false,'Tách bộ dữ liệu.');
        }

        // Check 5: Duplicate transaction key
        const numberKey=String(r.doc_number||'').trim().toLowerCase().replace(/^0+(?=\d+$)/,'');
        const txKey=JSON.stringify([r.audit_id||'',buildDocPartyKey(r),r.series||r.doc_serial||'',numberKey,dt,totNum]);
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
      const totals=list.filter(d=>d&&d.total!=null&&String(d.total).trim()).map(d=>Number(d.total)).filter(Number.isFinite);
      const vendorNames=new Map();
      const totalSpend = totals.reduce((s, n) => s + n, 0);
      const vendorMap = new Map();
      const monthMap = new Map();
      const vatBuckets = { '0%': 0, '5%': 0, '8%': 0, '10%': 0, 'Khác': 0 };
      let cashTotal = 0, nonCashTotal = 0, weekendCount = 0, roundCount = 0;

      list.forEach((d) => {
        if (!d) return;
        const tot = Number(d.total); if(!Number.isFinite(tot))return;
        const sub = Number(d.subtotal) || 0;
        const vat = Number(d.vat) || 0;
        const label=String(d.vendor||'Chưa rõ NCC').trim();
        const taxId=String(d.tax_code||'').replace(/\s+/g,'');
        const vKey=taxId?'tax:'+taxId:'name:'+label.normalize('NFC').toLowerCase().replace(/\s+/g,' ');
        if(!vendorNames.has(vKey))vendorNames.set(vKey,taxId?label+' ('+taxId+')':label);
        vendorMap.set(vKey, (vendorMap.get(vKey) || 0) + tot);
        const dt = String(d.doc_date || '');
        if (/^\d{4}-\d{2}-\d{2}$/.test(dt)&&Number.isFinite(Date.parse(dt))&&new Date(dt).toISOString().slice(0,10)===dt) {
          const ym = dt.slice(0, 7);
          monthMap.set(ym, (monthMap.get(ym) || 0) + tot);
          const day = new Date(dt + 'T00:00:00').getDay();
          if (day === 0 || day === 6) weekendCount++;
        }
        if (tot >= 10000000 && tot % 1000000 === 0) roundCount++;
        const pm = String(d.payment_method || '').trim().toLowerCase();
        const kind=pm.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[đĐ]/g,'d').replace(/\s+/g,' ');
        if (/^(tm|tien mat|cash|111\d*)$/.test(kind)) cashTotal += tot;
        else if (/^(ck|chuyen khoan|khong dung tien mat|ngan hang|bank|112\d*)$/.test(kind)) nonCashTotal += tot;
        if (sub > 0 && d.vat!=null && String(d.vat).trim() && Number.isFinite(vat)) {
          const rate = [0,5,8,10].find(r=>Math.abs(Math.round(sub*r/100)-vat)<=1);
          if (rate === 0) vatBuckets['0%']++;
          else if (rate === 5) vatBuckets['5%']++;
          else if (rate === 8) vatBuckets['8%']++;
          else if (rate === 10) vatBuckets['10%']++;
          else vatBuckets['Khác']++;
        }
      });

      const topVendors = Array.from(vendorMap.entries())
        .map(([vendor, amount]) => ({ vendor:vendorNames.get(vendor), amount: Math.round(amount), share_pct: totalSpend > 0 ? Number(((amount / totalSpend) * 100).toFixed(1)) : 0 }))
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

      // Reserve unique exact pairs before considering tolerance. Never choose among ties by array order.
      const prepare=doc=>{
        const d=doc||{},date=String(d.doc_date||''),time=Date.parse(date);
        const party=buildDocPartyKey(d),amount=Number(d.total);
        const valid=party!=='unknown'&&['number','string'].includes(typeof d.total)&&Number.isSafeInteger(amount)&&amount!==0&&
          /^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===date;
        return {d,time,amount,valid,key:JSON.stringify([party,d.audit_id||'',String(d.currency||'VND').trim().toUpperCase(),Math.sign(amount)])};
      };
      const left=ledger.map(prepare),right=bank.map(prepare),used=new Set(),blocked=new Set(),blockedBank=new Set();
      const groups=new Map();
      right.forEach((b,i)=>{if(b.valid){if(!groups.has(b.key))groups.set(b.key,[]);groups.get(b.key).push(i)}});
      for(const exact of [true,false]){
        const candidates=new Map(),counts=new Map();
        left.forEach((l,i)=>{
          if(!l.valid||used.has(i)||blocked.has(i))return;
          const ids=(groups.get(l.key)||[]).filter(k=>{
            if(usedBank.has(k)||blockedBank.has(k))return false;
            const b=right[k],gap=Math.abs(l.amount-b.amount),days=Math.abs(l.time-b.time)/86400000;
            return exact?gap===0&&days===0:gap<=amtTol&&days<=dayTol;
          });
          if(ids.length)candidates.set(i,ids);
          ids.forEach(k=>counts.set(k,(counts.get(k)||0)+1));
        });
        for(const [i,ids] of candidates){
          const k=ids[0];
          if(ids.length!==1||counts.get(k)!==1){blocked.add(i);ids.forEach(x=>blockedBank.add(x));continue}
          const l=left[i],b=right[k];
          used.add(i);usedBank.add(k);
          (exact?exactMatches:toleranceMatches).push({ledger_ref:l.d.doc_number||l.d.id,bank_ref:b.d.doc_number||b.d.id,diff_amount:l.amount-b.amount});
        }
      }
      const describe=({d,amount,valid},ambiguous)=>({ref:d.doc_number||d.id,vendor:d.vendor||'',total:Number.isFinite(amount)?amount:null,doc_date:d.doc_date||'',ambiguous,invalid:!valid});
      left.forEach((l,i)=>{if(!used.has(i))unmatchedLedger.push(describe(l,blocked.has(i)))});
      const unmatchedBank=[];
      right.forEach((b,i)=>{if(!usedBank.has(i))unmatchedBank.push(describe(b,blockedBank.has(i)))});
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
      const findings = AuditEvidence.current((APP.findings||[]).filter(f=>f&&(!auditId||f.audit_id===auditId)),APP.documents);
      const dq = runDataQualityAudit(docs);
      const fin = runFinancialAnalysis(docs);
      const facts = computeCrossCheckAuditFacts(docs);
      const contradictions = buildContradictionMatrix(docs);
      const blindSpots = auditId ? computeTraceabilityBlindSpots(auditId) : null;
      const withProv = docs.filter((d) => Array.isArray(d.source_locations) && d.source_locations.length > 0).length;
      const closedWithEv = findings.filter((f) => f.status === 'Đã đóng' && String(f.remediation_note || '').trim()).length;
      const openHigh = findings.filter((f) => ['Cao','Nghiêm trọng'].includes(f.risk) && f.status !== 'Đã đóng').length;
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
        const payments=docs.filter(d=>/^phiếu chi$|^phieu chi$/i.test(String(d?.doc_type||'').normalize('NFC').trim()));
        const paymentTotal=payments.reduce((n,d)=>n+Number(d.total),0);
        const confirmed=payments.length && payments.every(d=>d.total!=null && ['string','number'].includes(typeof d.total)&&String(d.total).trim()&&Number.isSafeInteger(Number(d.total))) && Number.isSafeInteger(paymentTotal);
        htmlOut = `
          <div class="card" style="padding:10px; background:var(--surface-2); margin-bottom:8px;">
            <div>Số chứng từ: <strong>${fin.doc_count}</strong> • Tổng phiếu chi: <strong>${confirmed?fmtMoney(paymentTotal):payments.length?'Cần kiểm tra số tiền':'Chưa có phiếu chi'}</strong></div>
            <div>Tổng giá trị chứng từ: <strong>${fmtMoney(fin.total_spend)}</strong></div>
            <div class="text-xs text-muted">Thống kê bên dưới tính theo từng chứng từ. Hóa đơn và phiếu chi có thể cùng phản ánh một giao dịch.</div>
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
