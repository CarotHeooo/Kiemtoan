  function disposedAsset(a) {
    return ['disposed','liquidated','sold','thanh lý','đã thanh lý'].includes(String(a.status||'').trim().toLowerCase());
  }
  function depreciationProblem(a) {
    const cost=Number(a.cost),salvage=Number(a.salvage??0),accum=Number(a.accumulated??a.accumDep??0);
    if(a.startDate&&!isValidIsoDate(a.startDate))return 'Ngày sử dụng không hợp lệ';
    if(a.lastDepMonth&&!isValidIsoDate(a.lastDepMonth+'-01'))return 'Kỳ khấu hao không hợp lệ';
    if(![cost,salvage,accum].every(n=>Number.isSafeInteger(n)&&n>=0&&isSafeMoneyAmount(n))||
       !cost||accum+salvage>cost)return 'Kiểm tra nguyên giá, giá trị thu hồi và hao mòn';
    if(!Number.isSafeInteger(Number(a.lifeMonths))||Number(a.lifeMonths)<1)return 'Thời gian sử dụng không hợp lệ';
    return '';
  }
  // Use the same first-month proration for display, local chat and posting.
  function periodDepreciation(a,date=state.periodEnd){
    const ym=date.slice(0,7);
    if(disposedAsset(a)||String(a.status).toLowerCase()==='inactive'||a.startDate>date||depreciationProblem(a))return 0;
    if(a.lastDepMonth===ym){
      const j=state.journalEntries.find(j=>isPostedJE(j)&&!j.reversedById&&!j.reversesId&&j.date?.slice(0,7)===ym&&j.depPlan?.some(d=>d.id===a.id));
      return Number(j?.depPlan.find(d=>d.id===a.id)?.charge)||0;
    }
    if(a.lastDepMonth>ym)return 0;
    const remain=Number(a.cost)-Number(a.salvage||0)-Number(a.accumulated??a.accumDep??0);
    let monthly=computeMonthlyDepreciation(a);
    if(a.startDate?.slice(0,7)===ym){
      const days=Number(lastDayOfMonth(ym).slice(-2));
      monthly=AuditInput.roundedProduct(monthly,days-Number(a.startDate.slice(-2))+1,days);
    }
    return Math.min(remain,monthly);
  }
  function computeMonthlyDepreciation(asset) {
    return AuditInput.monthlyDepreciation(asset);
  }

  function computePayroll(gross, dependents, bonus, deduction, periodDate, opts) {
    if (!state) loadState();
    const p = state.payrollPolicy;
    const warnings = [];
    const clamp = (x, label) => {
      const raw = (x === undefined || x === null || String(x).trim() === '') ? 0 : Number(x);
      if (!Number.isFinite(raw) || raw < 0) { warnings.push(label + ' không hợp lệ/âm — đã coi bằng 0.'); return 0; }
      return raw;
    };
    const _po = opts && typeof opts === 'object' ? opts : {};
    const g = clamp(gross, 'Lương gross');
    const b = clamp(bonus, 'Thưởng');
    const allow = clamp(_po.allowance || 0, 'Phụ cấp không đóng BH');
    const insAllow = clamp(_po.insurableAllowance || 0, 'Phụ cấp đóng BH');
    const d = clamp(deduction, 'Khoản trừ');
    if (Number(dependents) % 1 !== 0) warnings.push('Số người phụ thuộc không phải số nguyên — đã lấy phần nguyên.');
    let dep = Math.floor(Number(dependents) || 0);
    if (dep < 0 || !Number.isFinite(dep)) { warnings.push('Số người phụ thuộc không hợp lệ — đã coi bằng 0.'); dep = 0; }
    if (dep > 20) { warnings.push('Số người phụ thuộc > 20 — cần xác nhận lại.'); }
    const pct = (x, label) => {
      const n = Number(x);
      if (!Number.isFinite(n) || n < 0 || n > 100) { warnings.push('Tỷ lệ ' + label + ' trong chính sách lương không hợp lệ — đã coi bằng 0, cần kiểm tra lại chính sách.'); return 0; }
      return n;
    };
    const dedAmt = (x, label) => {
      const n = Number(x);
      if (!Number.isFinite(n) || n < 0) { warnings.push(label + ' trong chính sách lương không hợp lệ — đã coi bằng 0.'); return 0; }
      return n;
    };
    const totalIncome = g + b + allow + insAllow;
    const insBase = g + insAllow;
    const effDate = isValidIsoDate(periodDate) ? periodDate : (state.periodEnd || state.periodStart || '2026-07-01');
    const statutoryCapBB = AuditInput.bhxhCap(effDate);
    const configuredCapBB = dedAmt(p.insCapBhxhBhyt, 'Trần BHXH/BHYT');
    const capBB = (configuredCapBB && configuredCapBB !== 50600000 && configuredCapBB !== 46800000) ? configuredCapBB : statutoryCapBB;
    // AP-22: Trần BHTN theo vùng (I-IV) và ngày hiệu lực (20x lương tối thiểu vùng)
    const _bhtnRegion = ['I', 'II', 'III', 'IV'].includes(String(_po.region || p.region || 'I').toUpperCase())
      ? String(_po.region || p.region || 'I').toUpperCase() : 'I';
    if(effDate<'2022-07-01') warnings.push('Kỳ trước 07/2022 nằm ngoài bảng trần bảo hiểm được hỗ trợ. Không dùng kết quả để chi lương.');
    const _bhtnTable = [
      // NĐ 38/2022, 20 lần lương tối thiểu tháng theo vùng.
      { from: '2022-07-01', I: 93600000, II: 83200000, III: 72800000, IV: 65000000 },
      { from: '2024-07-01', I: 99200000, II: 88200000, III: 77200000, IV: 69000000 },
      ...(Array.isArray(p.bhtnCapsByEffectiveDate) && p.bhtnCapsByEffectiveDate.length
        ? p.bhtnCapsByEffectiveDate
        : [
            { from: '2026-01-01', I: 106200000, II: 94600000, III: 82800000, IV: 74000000 },
            { from: '2027-01-01', I: 114000000, II: 101600000, III: 89000000, IV: 80800000 }
          ])
    ];
    const _bhtnRow = _bhtnTable.slice().sort((a, b) => String(a.from).localeCompare(String(b.from))).filter((r) => effDate >= String(r.from)).pop() || _bhtnTable[0];
    const statutoryCapTN = Number(_bhtnRow[_bhtnRegion]) || 106200000;
    const configuredCapTN = dedAmt(p.insCapBhtn, 'Trần BHTN');
    const knownDefaultBhtn = [99200000, 88200000, 77200000, 69000000, 106200000, 94600000, 82800000, 74000000, 114000000, 101600000, 89000000, 80800000];
    const capTN = (configuredCapTN && !knownDefaultBhtn.includes(configuredCapTN)) ? configuredCapTN : statutoryCapTN;
    const baseBB = Math.min(insBase, capBB);
    const baseTN = Math.min(insBase, capTN);
    if (insBase > capBB) warnings.push('Nền đóng BH vượt trần BHXH/BHYT ' + fmt(capBB) + ' — phần vượt không tính BHXH/BHYT.');
    if (insBase > capTN) warnings.push('Nền đóng BH vượt trần BHTN ' + fmt(capTN) + ' — phần vượt không tính BHTN.');
    const empInsBreakdown = {
      bhxh: Math.round(baseBB * pct(p.empBhxhPct, 'BHXH NLĐ') / 100),
      bhyt: Math.round(baseBB * pct(p.empBhytPct, 'BHYT NLĐ') / 100),
      bhtn: Math.round(baseTN * pct(p.empBhtnPct, 'BHTN NLĐ') / 100)
    };
    const orgInsBreakdown = {
      bhxh: Math.round(baseBB * pct(p.orgBhxhPct, 'BHXH DN') / 100),
      bhyt: Math.round(baseBB * pct(p.orgBhytPct, 'BHYT DN') / 100),
      bhtn: Math.round(baseTN * pct(p.orgBhtnPct, 'BHTN DN') / 100)
    };
    const empIns = empInsBreakdown.bhxh + empInsBreakdown.bhyt + empInsBreakdown.bhtn;
    const orgIns = orgInsBreakdown.bhxh + orgInsBreakdown.bhyt + orgInsBreakdown.bhtn;
    const _isPre2026Pit = effDate < '2026-01-01';
    const _cfgPersonal = dedAmt(p.personalDeduction, 'Giảm trừ bản thân');
    const _cfgDependent = dedAmt(p.dependentDeduction, 'Giảm trừ người phụ thuộc');
    const _personalDed = (_isPre2026Pit && _cfgPersonal === AuditInput.pitDefault.personal) ? 11000000 : _cfgPersonal;
    const _dependentDed = (_isPre2026Pit && _cfgDependent === AuditInput.pitDefault.dependent) ? 4400000 : _cfgDependent;
    if (_isPre2026Pit) warnings.push('Kỳ lương trước 2026: áp dụng giảm trừ 11tr/4,4tr (NQ 954/2020) và biểu TNCN 7 bậc cũ.');
    const calculation=AuditInput.monthlyPit(totalIncome,empIns,dep,effDate,_personalDed,_dependentDed);
    if(calculation.error)throw new RangeError(calculation.error);
    const {taxable,tax:pit}=calculation;
    const net = Math.round(totalIncome - empIns - pit - d);
    if (net < 0) warnings.push('Thực lĩnh âm (' + fmt(net) + ') — khoản trừ vượt thu nhập, kiểm tra lại trước khi chi lương.');
    return { bonus: b, allowance: allow, insurableAllowance: insAllow, insBase, baseBB, baseTN, appliedCapBhxhBhyt: capBB, totalIncome, empIns, orgIns, empInsBreakdown, orgInsBreakdown, taxable, pit, net, deduction: d, warnings };
  }

  function computeTaxSummary() {
    if (!state) loadState();
    return AuditInput.taxSummary(state);
  }

  function computeTaxCompliance() {
    if (!state) loadState();
    const tax = computeTaxSummary();
    const fs = computeFinancialStatements();
    const limit=AuditInput.vatCashLimit(state.periodStart);
    const sameLimit=limit===AuditInput.vatCashLimit(state.periodEnd);
    const cashBasis=!sameLimit?'theo ngày hóa đơn':state.periodStart>=AuditInput.taxRules.nonCashVatStart?'NĐ 181/2025':'TT 219/2013';
    // Reuse the schedule after deduplication and aggregation of VAT-inclusive totals.
    const cashRiskVouchers = [...tax.nonDeductibleCashVouchers, ...tax.pendingPaymentVouchers].filter(v=>v.vatAmt>0);
    const vatAtRisk = cashRiskVouchers.reduce((sum,v)=>sum+v.vatAmt,0);
    const rev = Math.max(0, fs.revenue);
    const profitBeforeTax = fs.profitBeforeTax;
    const policy=state.taxPolicy?.byYear?.[state.periodStart.slice(0,4)]??state.taxPolicy??{};
    const _periodYear=Number(state.periodStart.slice(0,4));
    const wholeYear=state.periodStart===_periodYear+"-01-01"&&state.periodEnd===_periodYear+"-12-31";
    const {rawPrevRev,hasPrevRev,prevRev,_isCitExempt2026,manual,citRatePct,citTierLabel,citBeforeReduction,citReductionEligibleYear,isCit30Eligible,citReduction30,citAfterReduction,estimatedCit,citLegalBasis}=
      AuditInput.corporateTax(profitBeforeTax,rev,_periodYear,policy,wholeYear);
    const risks = [];
    if(hasPrevRev&&policy.prevRevenueYear===undefined)risks.push({sev:'warn',code:'CIT_YEAR_UNKNOWN',
      msg:'Cấu hình cũ chưa gắn năm. Xác nhận lại doanh thu năm '+(_periodYear-1)+' trước khi dùng kết quả.'});
    if((rawPrevRev!=null&&rawPrevRev!==''&&!hasPrevRev)||(policy.citRateOverride===true&&!manual))
      risks.push({sev:'warn',code:'CIT_INVALID_POLICY',msg:'Doanh thu sai năm, sai định dạng hoặc mức ép tay không hợp lệ. Đã bỏ dữ liệu lỗi, cần kiểm tra cấu hình TNDN.'});
    if (!hasPrevRev && !manual) {
      risks.push({
        sev: 'warn',
        code: 'CIT_MISSING_PREV_REVENUE',
        msg: 'Chưa nhập doanh thu kỳ tính thuế liền trước (prevYearRevenue) — đang tạm áp thuế suất TNDN phổ thông 20% theo Luật TNDN 67/2025 (không tự chọn bậc 15%/17% theo doanh thu kỳ đang mở).'
      });
    }
    if (cashRiskVouchers.length) {
      risks.push({
        sev: 'warn',
        code: 'VAT_NON_CASH',
        msg: `${cashRiskVouchers.length} HĐ đầu vào đạt ngưỡng riêng hoặc gộp ngày, trả tiền mặt hoặc chưa ghi rõ chuyển khoản — VAT có nguy cơ bị loại khấu trừ: ${fmt(vatAtRisk)} (${cashBasis}).`
      });
    }
    if (tax.invalidCount > 0) {
      risks.push({ sev: 'err', code: 'VAT_INVALID', msg: `${tax.invalidCount} chứng từ đã loại khỏi tổng thuế. ${tax.invalidVouchers.slice(0,5).map(item=>item.code+' · '+item.error).join(' | ')}` });
    }
    if (tax.ignoredTypeCount > 0) {
      risks.push({ sev: 'warn', code: 'VAT_TYPE', msg: `${tax.ignoredTypeCount} chứng từ có thuế suất nhưng loại chứng từ không phải hóa đơn đầu vào/đầu ra.` });
    }
    const dupVatInExcluded = Math.round(Number(tax.duplicateVatIn) || 0);
    const dupVatOutExcluded = Math.round(Number(tax.duplicateVatOut) || 0);
    const dupVatExcluded = dupVatInExcluded + dupVatOutExcluded;
    if (tax.duplicateCount > 0) {
      risks.push({
        sev: 'warn',
        code: 'VAT_DUPLICATE_EXCLUDED',
        msg: `${tax.duplicateCount} hóa đơn nghi trùng đã tạm loại khỏi bảng kê VAT (VAT loại trừ: ${fmt(dupVatExcluded)}).`
      });
    }
    if (citRatePct === 0 && _isCitExempt2026) {
      risks.push({
        sev: 'info',
        code: 'CIT_EXEMPT_EXCLUSION_CHECK',
        msg: 'Đang áp miễn thuế TNDN 0% (DT năm trước ≤ 1 tỷ — NĐ 141/2026/NĐ-CP, hiệu lực 01/01/2026). Lưu ý loại trừ: không áp dụng nếu là công ty con hoặc có quan hệ liên kết với DN không đáp ứng điều kiện miễn thuế.'
      });
    }
    if (!wholeYear && citReductionEligibleYear && citBeforeReduction>0) {
      risks.push({sev:'info',code:'CIT_ANNUAL_SCOPE',msg:'Chưa tính giảm 30% theo Điều 3 NĐ 398/2026/NĐ-CP vì kỳ đang chọn chưa đủ năm. Đối chiếu doanh thu năm toàn doanh nghiệp và các điều kiện áp dụng.'});
    }
    if (isCit30Eligible) {
      risks.push({
        sev: 'info',
        code: 'CIT_ND398_REDUCTION_APPLIED',
        msg: `Mô phỏng giảm 30% thuế TNDN theo Nghị định 398/2026/NĐ-CP (Điều 3, kỳ ${_periodYear}, DT ≤ 10 tỷ): trước giảm ${fmt(citBeforeReduction)}, số giảm ${fmt(citReduction30)}, sau giảm ${fmt(citAfterReduction)}. Cần xác minh doanh thu tổng hợp, chia tách và các điều kiện khác.`
      });
    }
    if (Array.isArray(tax.transition8PctVouchers) && tax.transition8PctVouchers.length) {
      risks.push({
        sev: 'info',
        code: 'VAT_RATE_TRANSITION_8PCT',
        msg: `${tax.transition8PctVouchers.length} hóa đơn giai đoạn giao thời 25–31/12/2026 đang áp 8%. NQ 204/2025/QH15 và Điều 1, khoản 1 Điều 2 NĐ 174/2025/NĐ-CP giảm 2% đến hết 31/12/2026; từ 01/01/2027 các nhóm này quay lại 10% theo Luật Thuế GTGT 2024. Kiểm tra ngày giao dịch, điều chỉnh và văn bản mới trước khi xác định thuế suất.`
      });
    }
    if (Array.isArray(tax.expired8PctVouchers) && tax.expired8PctVouchers.length) {
      risks.push({
        sev: 'warn',
        code: 'VAT_RATE_EXPIRED_8PCT',
        msg: `${tax.expired8PctVouchers.length} hóa đơn từ 01/01/2027 đang dùng thuế suất 8%. NQ 204/2025/QH15 và Điều 1, khoản 1 Điều 2 NĐ 174/2025/NĐ-CP giảm 2% đến hết 31/12/2026; từ 01/01/2027 các nhóm này quay lại 10% theo Luật Thuế GTGT 2024. Kiểm tra ngày giao dịch, điều chỉnh và văn bản mới trước khi xác định thuế suất.`
      });
    }
    if (Array.isArray(tax.unusualRateVouchers) && tax.unusualRateVouchers.length) {
      risks.push({
        sev: 'warn',
        code: 'VAT_RATE_UNUSUAL',
        msg: `${tax.unusualRateVouchers.length} hóa đơn có thuế suất khác chuẩn 0%/5%/8%/10% (ví dụ ${tax.unusualRateVouchers[0].vatRate}%).`
      });
    }
    if (tax.outOfPeriodCount > 0) {
      risks.push({ sev: 'info', code: 'VAT_PERIOD', msg: `${tax.outOfPeriodCount} hóa đơn ngoài kỳ kế toán hiện tại không tính vào GTGT kỳ này.` });
    }
    return {
      tax,
      nonCashThreshold: sameLimit?limit:null, cashBasis,
      cashRiskVouchers,
      vatAtRisk,
      dupVatExcluded,
      dupVatInExcluded,
      dupVatOutExcluded,
      cit: { manual, revenue: rev, prevYearRevenue: prevRev, hasPrevYearRevenue: hasPrevRev, periodYear: _periodYear, profitBeforeTax, citRatePct, citTierLabel, citBeforeReduction, citReduction30, citAfterReduction, isCit30Eligible, citLegalBasis, estimatedCit },
      risks
    };
  }

  function buildVatScheduleRows(kind) {
    if (!state) loadState();
    const schedule=[];
    AuditInput.summarizeVat(state.vouchers,0,state.periodStart,state.periodEnd,schedule);
    const rows=[['Loại CT','Ký hiệu','Số CT','Ngày CT','MST người bán','MST người mua','Diễn giải','Đối tượng','Hình thức TT','Tiền gồm VAT','Thuế suất (%)','Tiền chưa VAT','Thuế GTGT tính vào tổng','Cảnh báo thanh toán','Trạng thái kê khai','Thuế GTGT trên chứng từ']];
    for(const row of schedule){
      if(row.out!==(kind==='OUT'))continue;
      const v=row.v;
      rows.push([v.type,v.series||v.docSerial||'',v.docNo||v.code||v.id,v.docDate,v.sellerMst||v.taxCode||'',v.buyerMst||'',v.desc||'',v.party||v.partner||'',v.paymentMethod||v.payMethod||v.paymentType||'',
        row.gross,row.rate,row.net,row.included,row.note,row.status,row.original]);
    }
    return rows;
  }

  function exportVatScheduleCsv(kind) {
    const k = kind === 'OUT' ? 'OUT' : 'IN';
    const rows = buildVatScheduleRows(k);
    const csvCell = (v) => {
      let t = String(v ?? '');
      if (/^[\s]*[=+\-@\t\r]/.test(t) && !/^-?\d+(\.\d+)?$/.test(t.trim())) t = "'" + t;
      return '"' + t.replace(/"/g, '""') + '"';
    };
    const csv = '\uFEFF' + rows.map((r) => r.map(csvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `BangKe_${k === 'OUT' ? 'BanRa' : 'MuaVao'}_${state.periodLabel || todayISO()}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    notify(`Đã xuất bảng kê ${k === 'OUT' ? 'bán ra' : 'mua vào'} (${rows.length - 1} hóa đơn)`, 'success');
  }

  function computeCosting(mat, labor, overhead, wipOpen, wipClose, qty, method, opts) {
    const values=[mat,labor,overhead,wipOpen,wipClose,qty];
    const inputs=values.map(x=>x==null||String(x).trim()===''?NaN:Number(x));
    const warnings = [];
    if(inputs.some(x=>!Number.isFinite(x)))return {ok:false,warnings:['Cần nhập đủ chi phí và số lượng. Nhập 0 nếu không phát sinh.'],totalCost:0,totalZ:0,qty:0,unitCost:0};
    if (inputs.some((x) => x < 0)) warnings.push('Có chi phí/sản lượng âm — kiểm tra lại số nhập.');
    const m = String(method || 'Giản đơn');
    const isAvg = /avg|bình quân|binh quan|gia quyền|gia quyen/i.test(m);
    const isSimple = /giản đơn|gian don|simple/i.test(m);
    const totalCost = inputs[0] + inputs[1] + inputs[2];
    const q = Math.max(0, inputs[5]);
    if (!(q > 0)) warnings.push('Sản lượng hoàn thành phải > 0 để tính giá thành đơn vị.');
    if (isAvg) {
      const o = opts || {};
      const wipCloseQty = Number(o.wipCloseQty);
      const equivPct = Number(o.equivPct);
      if (!(wipCloseQty >= 0) || !(equivPct >= 0 && equivPct <= 100) || ![o.wipCloseQty,o.equivPct].every(x=>x!=null && String(x).trim()!=='' && Number.isFinite(Number(x)))) {
        warnings.push('Phương pháp bình quân gia quyền (avg) cần nhập thêm SL dở dang cuối kỳ và % hoàn thành tương đương — chưa đủ dữ liệu nên KHÔNG trả giá thành giản đơn thay thế.');
        return { ok: false, warnings, method: m, totalCost: Math.round(totalCost), totalZ: 0, qty: q, unitCost: 0, equivalentUnits: 0, wipCloseValue: 0 };
      }
      const eu = q + wipCloseQty * (equivPct / 100);
      if (!(eu > 0)) warnings.push('Sản lượng tương đương (EU) phải > 0.');
      const unitRaw = eu > 0 ? (inputs[3] + totalCost) / eu : 0;
      const totalZ = Math.round(unitRaw * q);
      const wipCloseValue = Math.round(inputs[3]+totalCost) - totalZ;
      if (totalZ < 0) warnings.push('Tổng giá thành Z âm — số liệu không hợp lý.');
      return { ok: warnings.length === 0, warnings, method: m, totalCost: Math.round(totalCost), totalZ, qty: q, unitCost: Math.round(unitRaw), equivalentUnits: Math.round(eu * 100) / 100, wipCloseValue };
    }
    if (!isSimple) warnings.push('Phương pháp "' + m + '" chưa được tính riêng — kết quả dưới đây là giản đơn, không dùng để kết luận giá thành theo phương pháp đó.');
    const z = Math.round(inputs[3] + totalCost - inputs[4]);
    if (z < 0) warnings.push('Tổng giá thành Z âm (WIP cuối kỳ lớn hơn WIP đầu kỳ + chi phí) — số liệu không hợp lý.');
    try {
      const _invChk = (state && typeof computeInventorySummary === 'function') ? computeInventorySummary() : [];
      const _negItems = _invChk.filter((it) => it && (it.negative || it.negativeValue));
      if (_negItems.length) warnings.push(`Cảnh báo tồn kho âm ở ${_negItems.length} mã vật tư/thành phẩm (${_negItems.map((x) => x.code || x.name).slice(0, 5).join(', ')}) — cần kiểm tra lại trước khi chốt giá thành.`);
    } catch (_) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:part-accounting-pro-05-core-engine-2]', _ && _.message ? _.message : _); }
    const unitCost = q > 0 && z >= 0 ? Math.round(z / q) : 0;
    return { ok: warnings.length === 0, warnings, method: m, totalCost: Math.round(totalCost), totalZ: z, qty: q, unitCost };
  }

  // Only stage journal entries and their logs. Publish one complete ledger snapshot.
  function commitJournalBatch(entries){
    if(stagingScan||!ledgerIsCurrent()||state.recoveryNotice)
      return {ok:false,error:'Sổ đã thay đổi hoặc đang xử lý. Tải lại trước khi ghi.'};
    const oldRows=state.journalEntries,oldLogs=state.logs,posted=[];
    state.journalEntries=oldRows.slice();
    state.logs=oldLogs.slice();
    let committed=false;
    try{
      stagingScan=true;
      for(const draft of entries){
        const result=postJournalEntry(draft);
        if(!result.ok)throw Error(result.errors?.join(' | ')||result.error||'Không ghi được bút toán.');
        posted.push(result.entry);
      }
      stagingScan=false;
      if(!saveState())throw Error('Không lưu được toàn bộ lô. Đã giữ nguyên sổ trước kết chuyển.');
      committed=true;
      return {ok:true,entries:posted};
    }catch(e){
      return {ok:false,rolledBack:true,posted:0,error:e.message,errors:[e.message]};
    }finally{
      stagingScan=false;
      if(!committed){state.journalEntries=oldRows;state.logs=oldLogs;}
    }
  }

  function postCostingTransfer(opts) {
    if (!state) loadState();
    const o = opts && typeof opts === 'object' ? opts : {};
    const dt=o.date??state.periodEnd;
    if(!isValidIsoDate(dt)||dt<state.periodStart||dt>state.periodEnd)return {ok:false,error:'Ngày kết chuyển giá thành phải thuộc kỳ đang mở.'};
    if(o.targetAcc!=null&&!['155','632'].includes(String(o.targetAcc).trim()))return {ok:false,error:'Kiểm tra tài khoản nhận giá thành.'};
    const tb = computeAccountBalances({asOf:dt});
    const blocked=tb.find(r=>isWipCostAcc(r.code)&&(r.closeD||r.closeC)&&
      state.accounts.some(a=>a.code!==r.code&&String(a.code).startsWith(r.code)));
    if(blocked)return {ok:false,error:'TK tổng hợp '+blocked.code+' có số dư trực tiếp. Đối chiếu và phân bổ sang tài khoản chi tiết trước khi kết chuyển.'};
    const costs=tb.filter(r=>isWipCostAcc(r.code));
    if(costs.some(r=>r.closeC>0))return {ok:false,error:'TK chi phí sản xuất đang có số dư Có. Kiểm tra trước khi kết chuyển.'};
    const wipIn=fromMinor(costs.reduce((n,r)=>n+toMinor(r.closeD),0));
    const finishedCost=Number(o.finishedCost??0);
    if(!isSafeMoneyAmount(finishedCost)||finishedCost<0||ledgerMoney(finishedCost)!==finishedCost)
      return {ok:false,error:'Giá thành hoàn thành không hợp lệ.'};
    const targetAcc = String(o.targetAcc || '155').trim() === '632' ? '632' : '155';
    if (wipIn <= 0 && finishedCost <= 0) {
      return { ok: false, error: 'Chưa có phát sinh Nợ trên TK 621/622/623/627 và chưa nhập giá thành hoàn thành để kết chuyển.' };
    }
    const entries = [];
    if (wipIn > 0) {
      const lines1 = [{ account: '154', debit: wipIn, credit: 0 }];
      for(const r of costs)if(r.closeD>0)lines1.push({account:r.code,debit:0,credit:r.closeD});
      entries.push({date:dt,desc:o.desc||'Kết chuyển chi phí sản xuất sang 154',lines:lines1,isClosing:true});
    }
    if(finishedCost>0){
      const available=tb.filter(r=>/^154/.test(r.code)).reduce((sum,r)=>sum+toMinor(r.closeD)-toMinor(r.closeC),toMinor(wipIn));
      if(toMinor(finishedCost)>available)return {ok:false,error:'Giá thành vượt số dư Nợ TK 154 có thể kết chuyển.'};
      entries.push({date:dt,desc:'Kết chuyển giá thành hoàn thành từ 154 sang '+targetAcc,
        lines:[{account:targetAcc,debit:finishedCost,credit:0},{account:'154',debit:0,credit:finishedCost}],isClosing:false});
    }
    const result=commitJournalBatch(entries);
    return result.ok?{...result,transferredTo154:wipIn,transferredOut154:finishedCost,targetAcc}:result;
  }

  function balanceSide(r,wip){
    if(/^131/.test(r.code)&&r.closeC>0)return 'liabilities';
    if(/^331/.test(r.code)&&r.closeD>0)return 'assets';
    if(isWipCostAcc(r.code))return wip>0?'assets':wip<0?'liabilities':'';
    return /^[12]/.test(r.code)?'assets':/^3/.test(r.code)?'liabilities':'';
  }

  function computeFinancialStatements() {
    if (!state) loadState();
    const tb = computeAccountBalances();
    // BUG-FS-01 (v9.73): computeAccountBalances cộng trực tiếp theo TK ghi trên dòng
    // bút toán, KHÔNG rollup cha/con. Lọc "TK lá" cũ loại mất TK cha có phát sinh
    // trực tiếp (vd 642, 111) nên CĐPS báo cân giả. Totals phải cộng TOÀN BỘ dòng tb.

    const leafTb = tb;
    const total=k=>fromMinor(leafTb.reduce((s,r)=>s+toMinor(r[k]),0));
    const totalOpenD=total('openD'),totalOpenC=total('openC'),totalPerD=total('perD'),totalPerC=total('perC');
    const totalCloseD=total('closeD'),totalCloseC=total('closeC');
    const balance=match=>fromMinor(leafTb.reduce((sum,r)=>match(r)?sum+toMinor(r.closeD)-toMinor(r.closeC):sum,0));
    const wipCost=balance(r=>isWipCostAcc(r.code));
    const wipAsset = Math.max(0, wipCost);
    const wipCreditBalance = Math.max(0, -wipCost);
    const fsWarnings = [];
    const integrity = ledgerIntegrity(tb);
    if (wipCreditBalance > 0) fsWarnings.push(`TK 621/622/623/627 đang có số dư Có ${fmt(wipCreditBalance)} — kết chuyển vượt chi phí phát sinh; số dư Có được trình bày bên nguồn vốn để không làm âm tài sản, cần rà soát bút toán kết chuyển.`);
    if(![totalOpenD,totalOpenC,totalPerD,totalPerC,totalCloseD,totalCloseC].every(n=>Number.isSafeInteger(toMinor(n))))
      integrity.push('Tổng sổ vượt giới hạn chính xác');
    if(integrity.length)fsWarnings.push('Có '+integrity.length+' lỗi dữ liệu sổ. '+integrity.slice(0,4).join(' · '));
    // Classify each booked account by its ending balance. A contra-asset (214/229)
    // stays in assets. No guessed split by counterparty without a reconciled subledger.
    const customerAdvances=ledgerMoney(-balance(r=>/^131/.test(r.code)&&r.closeC>0));
    const supplierAdvances=balance(r=>/^331/.test(r.code)&&r.closeD>0);
    const tradeReceivables=balance(r=>/^131/.test(r.code)&&r.closeD>0);
    const tradePayables=ledgerMoney(-balance(r=>/^331/.test(r.code)&&r.closeC>0));
    const assets=ledgerMoney(balance(r=>balanceSide(r,wipCost)==='assets'));
    const liabilities=ledgerMoney(-balance(r=>balanceSide(r,wipCost)==='liabilities'));
    if(customerAdvances||supplierAdvances)fsWarnings.push('Theo số dư từng tài khoản, khách trả trước '+fmt(customerAdvances)+', trả trước người bán '+fmt(supplierAdvances)+'. Cần đối chiếu chi tiết từng đối tượng.');
    const equity=ledgerMoney(-balance(r=>/^4/.test(r.code)));
    const result=periodResult();
    const unclosedProfit=ledgerMoney(-balance(r=>/^[5-9]/.test(r.code)&&!isWipCostAcc(r.code)));
    const cash111=balance(r=>/^111/.test(r.code)),bank112=balance(r=>/^112/.test(r.code));
    const ar131=balance(r=>/^131/.test(r.code)),ap331=ledgerMoney(-balance(r=>/^331/.test(r.code)));

    const unbalancedEntries = (state.journalEntries || []).filter((j) => isPostedJE(j)
      && isValidIsoDate(j.date) && (!state.periodEnd || j.date <= state.periodEnd))
      .map((j) => {
        const d = ledgerLines(j).reduce((a, l) => a + toMinor(l.debit || 0), 0);
        const c = ledgerLines(j).reduce((a, l) => a + toMinor(l.credit || 0), 0);
        return { id: j.id, code: j.code || j.id, date: j.date, desc: j.desc || '', totalDebit: fromMinor(d), totalCredit: fromMinor(c), diff: fromMinor(d - c) };
      }).filter((x) => x.diff !== 0);
    const balancedTB=!integrity.length&&!unbalancedEntries.length&&totalOpenD===totalOpenC&&totalPerD===totalPerC&&totalCloseD===totalCloseC;
    return {
      tb,totals:{totalOpenD,totalOpenC,totalPerD,totalPerC,totalCloseD,totalCloseC,diff:ledgerMoney(totalCloseD-totalCloseC)},
      customerAdvances,supplierAdvances,tradeReceivables,tradePayables,
      unbalancedEntries,integrity,balancedTB,assets,wipCost,wipAsset,wipCreditBalance,fsWarnings,liabilities,equity,
      balancedBS:balancedTB&&toMinor(assets)===toMinor(liabilities)+toMinor(equity)+toMinor(unclosedProfit),
      ...result,unclosedProfit,cashTotal:fromMinor(toMinor(cash111)+toMinor(bank112)),cash111,bank112,ar131,ap331
    };
  }

  function computeBreakEven(fixedCost,unitPrice,unitVarCost) {
    return AuditInput.breakEven(fixedCost,unitPrice,unitVarCost);
  }

  function crossCheckSubledgers() {
    if (!state) loadState();
    const bal = computeAccountBalances();
    const leafBal = bal.filter(Boolean); // computeAccountBalances keeps direct postings only.
    const netByRegex = (re, side) => {
      let s = 0;
      leafBal.forEach((a) => {
        if (re.test(String(a.code))) s += side === 'D' ? ((Number(a.closeD) || 0) - (Number(a.closeC) || 0)) : ((Number(a.closeC) || 0) - (Number(a.closeD) || 0));
      });
      return ledgerMoney(s);
    };
    const ar = computeAging('AR',state.periodEnd);
    const ap = computeAging('AP',state.periodEnd);
    const invSummary = computeInventorySummary();
    const invSub = ledgerMoney(invSummary.reduce((s, i) => s + (Number(i.value) || 0), 0));
    const faAccumSub = ledgerMoney((state.fixedAssets || []).reduce((s,a)=>{
      if(!a||a.startDate>state.periodEnd||(disposedAsset(a)&&(!a.disposal?.date||a.disposal.date<=state.periodEnd)))return s;
      return s+(Number(a.accumulated??a.accumDep)||0);
    },0));
    const checks = [
      { key: 'AR_131', label: 'Công nợ phải thu ↔ TK 131', sub: ledgerMoney((ar.buckets && ar.buckets.total) || 0), gl: netByRegex(/^131/, 'D') },
      { key: 'AP_331', label: 'Công nợ phải trả ↔ TK 331', sub: ledgerMoney((ap.buckets && ap.buckets.total) || 0), gl: netByRegex(/^331/, 'C') },
      { key: 'INV_15x', label: 'Tồn kho ↔ TK 151/152/153/155/156/157', sub: invSub, gl: netByRegex(/^(151|152|153|155|156|157)/, 'D') },
      { key: 'FA_214', label: 'Hao mòn lũy kế TSCĐ ↔ TK 214', sub: faAccumSub, gl: netByRegex(/^214/, 'C') }
    ].map((c) => {
      const covered={AR_131:ar.rows.length,AP_331:ap.rows.length,INV_15x:invSummary.length,
        FA_214:(state.fixedAssets||[]).some(a=>a&&a.startDate<=state.periodEnd&&(!disposedAsset(a)||a.disposal?.date>state.periodEnd))};
      c.noDetail=!covered[c.key];
      const diff = fromMinor(toMinor(c.sub)-toMinor(c.gl));
      const mismatched = diff!==0;
      return Object.assign({}, c, { diff, ok: !mismatched });
    });
    return { ok: checks.every((c) => c.ok), checks, mismatches: checks.filter((c) => !c.ok) };
  }

  function runDiagnostics() {
    if (!state) loadState();
    const fs = computeFinancialStatements();
    const findings = [];
    if (!fs.balancedTB) {
      findings.push({ sev: 'err', msg: `Bảng cân đối KHÔNG cân — Đầu kỳ Nợ ${fmt(fs.totals.totalOpenD)} / Có ${fmt(fs.totals.totalOpenC)}; Phát sinh Nợ ${fmt(fs.totals.totalPerD)} / Có ${fmt(fs.totals.totalPerC)}; Cuối kỳ Nợ ${fmt(fs.totals.totalCloseD)} / Có ${fmt(fs.totals.totalCloseC)}.` });
    }
    const invSummary = computeInventorySummary();
    const badInv = invSummary.filter((i) => i.invalidOpening || i.invalidTxns > 0);
    if (badInv.length) {
      findings.push({ sev: 'err', msg: `Kho có dữ liệu không hợp lệ (đầu kỳ âm/có giá trị không số lượng/giao dịch sai): ${badInv.map((x) => x.code).join(', ')}.` });
    }
    const negValInv = invSummary.filter((i) => i.negativeValue);
    if (negValInv.length) {
      findings.push({ sev: 'err', msg: `Kho còn số lượng nhưng giá trị ÂM (giá xuất đích danh/FIFO vượt giá trị tồn): ${negValInv.map((x) => x.code).join(', ')}.` });
    }
    const negInv = invSummary.filter((i) => i.negative);
    if (negInv.length) {
      findings.push({ sev: 'err', msg: `Phát hiện ${negInv.length} vật tư/hàng hóa bị tồn kho ÂM: ${negInv.map((x) => x.code).join(', ')}.` });
    }
    const ar = computeAging('AR',state.periodEnd);
    const apAging = computeAging('AP',state.periodEnd);
    if (ar.buckets.invalid > 0 || apAging.buckets.invalid > 0) {
      findings.push({ sev: 'err', msg: `Công nợ có dòng ngày/số tiền không hợp lệ: phải thu ${fmt(ar.buckets.invalid)}, phải trả ${fmt(apAging.buckets.invalid)} — không xếp tuổi nợ cho các dòng này.` });
    }
    if (ar.buckets.overpaid > 0 || apAging.buckets.overpaid > 0) {
      findings.push({ sev: 'warn', msg: `Thanh toán thừa công nợ: phải thu ${fmt(ar.buckets.overpaid)}, phải trả ${fmt(apAging.buckets.overpaid)} — kiểm tra có phải khoản trả trước/ứng trước.` });
    }
    if (ar.buckets.over > 0) {
      findings.push({ sev: 'warn', msg: `Công nợ phải thu quá hạn > ${ar.limits[2]} ngày: ${fmt(ar.buckets.over)}.` });
    }
    const missingDesc = state.vouchers.filter((v) => !v.voided && !String(v.desc || '').trim()).length;
    if (missingDesc > 0) {
      findings.push({ sev: 'warn', msg: `Có ${missingDesc} chứng từ thiếu diễn giải.` });
    }
    const tax = computeTaxSummary();
    if (tax.vatPayable > 0) {
      findings.push({ sev: 'info', msg: `Thuế GTGT đầu ra - đầu vào tạm tính phải nộp: ${fmt(tax.vatPayable)}.` });
    }
    if (tax.invalidCount > 0) {
      findings.push({ sev: 'err', msg: `Có ${tax.invalidCount} chứng từ thuế suất GTGT/số tiền không hợp lệ — đã loại khỏi tổng thuế, cần sửa.` });
    }
    if (tax.duplicateCount > 0) {
      findings.push({ sev: 'err', msg: `Có ${tax.duplicateCount} hóa đơn NGHI TRÙNG (${tax.duplicateVouchers.map((x) => x.code).join(', ')}) — đã TẠM LOẠI ${fmt(tax.duplicateVatIn + tax.duplicateVatOut)} VAT khỏi bảng kê chính thức (BUG-TAX-01), cần xác minh bản gốc trước khi kê khai.` });
    }
    const _rc = revenueCostCheck();
    if (_rc.revenue511 > 0 && _rc.cogs632 <= 0) {
      findings.push({ sev: 'err', msg: `Doanh thu bán hàng TK 511 là ${fmt(_rc.revenue511)} nhưng KHÔNG có giá vốn TK 632 đi kèm — chặn khóa sổ, cần ghi nhận giá vốn hoặc giải trình bằng văn bản (dịch vụ thuần túy).` });
    }
    const tcDiag = computeTaxCompliance();
    if (tcDiag.cashRiskVouchers.length > 0) {
      findings.push({ sev: 'warn', msg: `Rủi ro khấu trừ GTGT (${tcDiag.cashBasis}): ${tcDiag.cashRiskVouchers.length} HĐ đầu vào đạt ngưỡng riêng hoặc gộp ngày, trả tiền mặt/chưa rõ CK (${fmt(tcDiag.vatAtRisk)} VAT có nguy cơ bị loại).` });
    }
    if (state.recoveryNotice) findings.push({ sev: 'err', msg: state.recoveryNotice });
    const codes = {};
    (state.journalEntries || []).filter((j) => isPostedJE(j)).forEach((j) => { codes[j.code] = (codes[j.code] || 0) + 1; });
    const dupCodes = Object.keys(codes).filter((c) => codes[c] > 1);
    if (dupCodes.length) findings.push({ sev: 'err', msg: `Trùng mã bút toán: ${dupCodes.join(', ')}.` });
    const unbalanced = (state.journalEntries || []).filter((j) => isPostedJE(j) &&
      ledgerLines(j).reduce((a, l) => a + toMinor(l.debit || 0), 0) !== ledgerLines(j).reduce((a, l) => a + toMinor(l.credit || 0), 0));
    if (unbalanced.length) findings.push({ sev: 'err', msg: `Có ${unbalanced.length} bút toán đã lưu KHÔNG cân Nợ/Có: ${unbalanced.map((j) => j.code).join(', ')}.` });
    const postedCodes = new Set();
    (state.journalEntries || []).filter((j) => isPostedJE(j)).forEach((j) => (j.lines || []).forEach((l) => postedCodes.add(String(l.account))));
    const openingCodes = new Set((state.accounts || []).filter((a) => a && ((Number(a.openD) || 0) !== 0 || (Number(a.openC) || 0) !== 0)).map((a) => String(a.code)));
    const parentOpening = Array.from(openingCodes).filter((c) => Array.from(openingCodes).some((o) => o !== c && o.startsWith(c)));
    if (parentOpening.length) findings.push({ sev: 'warn', msg: `Số dư đầu kỳ ghi cả TK tổng hợp và TK chi tiết (${parentOpening.join(', ')}) — nguy cơ cộng trùng tài sản/nguồn vốn, cần rà soát.` });
    const strangeJe = (state.journalEntries || []).filter((j) => j && !j.voided && !isPostedJE(j));
    if (strangeJe.length) findings.push({ sev: 'warn', msg: `${strangeJe.length} bút toán có trạng thái không phải 'posted' (${strangeJe.map((j) => j.code || j.id).slice(0, 5).join(', ')}) — không tính vào sổ cái/BCTC/đối chiếu NH.` });
    const parentChild = Array.from(postedCodes).filter((c) => Array.from(postedCodes).some((o) => o !== c && o.startsWith(c)));
    if (parentChild.length) findings.push({ sev: 'warn', msg: `Đã ghi sổ cả TK tổng hợp và TK chi tiết (${parentChild.join(', ')}) — nguy cơ cộng trùng trên BCTC, cần rà soát.` });
    const xchk = crossCheckSubledgers();
    xchk.mismatches.forEach((m) => {
      findings.push({ sev: 'warn', msg: m.noDetail?`Thiếu sổ chi tiết (${m.label}). Sổ cái ${fmt(m.gl)}, chưa tính được chênh lệch.`:`Lệch sổ chi tiết & sổ cái (${m.label}): Sổ chi tiết ${fmt(m.sub)} vs Sổ cái ${fmt(m.gl)} (chênh ${fmt(m.diff)}).` });
    });
    const _bmCash = computeAccountBalances();
    const _bmList = Array.isArray(_bmCash) ? _bmCash : Object.keys(_bmCash || {}).map((k) => ({ code: k, ...(_bmCash[k] || {}) }));
    let _cashBal = 0;
    _bmList.forEach((r) => {
      if (String(r && r.code || '').startsWith('111')) _cashBal += (Number(r.closeD || 0) - Number(r.closeC || 0));
    });
    if (_cashBal < -0.5) {
      findings.push({ sev: 'err', msg: `Quỹ tiền mặt (TK 111) đang ÂM ${fmt(_cashBal)} — bất thường, cần kiểm tra phiếu thu/chi hoặc số dư đầu kỳ.` });
    }
    const _fsDiag = computeFinancialStatements();
    if (_fsDiag && Array.isArray(_fsDiag.fsWarnings) && _fsDiag.fsWarnings.length) {
      _fsDiag.fsWarnings.forEach((w) => findings.push({ sev: 'warn', msg: w }));
    }
    if (!findings.length) {
      const _vCount = (state.vouchers || []).filter((v) => v && !v.voided).length;
      const _jCount = (state.journalEntries || []).filter((j) => j && !j.voided).length;
      if (_vCount === 0 && _jCount === 0) {
        findings.push({ sev: 'warn', msg: 'Chưa đủ dữ liệu để kiểm tra bất thường (hãy nhập chứng từ hoặc bút toán liên quan).' });
      } else {
        findings.push({ sev: 'ok', msg: 'Chưa phát hiện bất thường kế toán nào trên dữ liệu hiện có.' });
      }
    }
    return findings;
  }


