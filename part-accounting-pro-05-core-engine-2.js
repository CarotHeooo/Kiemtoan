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
      monthly=Math.round(monthly*(days-Number(a.startDate.slice(-2))+1)/days);
    }
    return remain-monthly<=1 ? remain : Math.min(remain,monthly);
  }
  function computeMonthlyDepreciation(asset) {
    const cost = Number(asset && asset.cost) || 0;
    const months = Number(asset && asset.lifeMonths);
    if (!(cost > 0) || !Number.isFinite(months) || months < 1) return 0;
    const salvage = Math.min(cost, Math.max(0, Number(asset.salvage) || 0));
    const n = Math.floor(months);
    const totalDep = Math.round(cost - salvage);
    const base = Math.floor(totalDep / n);
    const accumRaw = asset && (asset.accumulated !== undefined ? asset.accumulated : asset.accumDep);
    if (accumRaw !== undefined && accumRaw !== null && accumRaw !== '' && Number.isFinite(Number(accumRaw))) {
      const remain = Math.max(0, totalDep - Math.round(Number(accumRaw)));
      if (remain === 0) return 0;
      const doneMonths = Number(asset && asset.depMonths);
      if (Number.isFinite(doneMonths) && doneMonths >= n - 1) return remain;
      if (remain <= base + n) return remain;
      return base;
    }
    return Math.round(totalDep / n);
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
    // Trần BHXH/BHYT theo ngày hiệu lực: trước 01/07/2026 là 46.800.000đ (20 x 2.340.000đ); từ 01/07/2026 là 50.600.000đ (20 x 2.530.000đ)
    const effDate = isValidIsoDate(periodDate) ? periodDate : (state.periodEnd || state.periodStart || '2026-07-01');
    const statutoryCapBB = effDate < '2026-07-01' ? 46800000 : 50600000;
    const configuredCapBB = dedAmt(p.insCapBhxhBhyt, 'Trần BHXH/BHYT');
    const capBB = (configuredCapBB && configuredCapBB !== 50600000 && configuredCapBB !== 46800000) ? configuredCapBB : statutoryCapBB;
    // AP-22: Trần BHTN theo vùng (I-IV) và ngày hiệu lực (20x lương tối thiểu vùng)
    const _bhtnRegion = ['I', 'II', 'III', 'IV'].includes(String(_po.region || p.region || 'I').toUpperCase())
      ? String(_po.region || p.region || 'I').toUpperCase() : 'I';
    const _bhtnTable = [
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
    const _personalDed = (_isPre2026Pit && _cfgPersonal === 15500000) ? 11000000 : _cfgPersonal;
    const _dependentDed = (_isPre2026Pit && _cfgDependent === 6200000) ? 4400000 : _cfgDependent;
    if (_isPre2026Pit) warnings.push('Kỳ lương trước 2026: áp dụng giảm trừ 11tr/4,4tr (NQ 954/2020) và biểu TNCN 7 bậc cũ.');
    const taxable = Math.max(0, totalIncome - empIns - _personalDed - dep * _dependentDed);
    // Biểu thuế TNCN lũy tiến: trước 2026 dùng 7 bậc (TT 111/2013); từ kỳ tính thuế 2026 dùng 5 bậc (Luật TNCN 109/2025/QH15)
    const brackets = _isPre2026Pit
      ? [
          [5000000, 0.05], [5000000, 0.10], [8000000, 0.15], [14000000, 0.20],
          [20000000, 0.25], [28000000, 0.30], [Infinity, 0.35]
        ]
      : [
          [10000000, 0.05], [20000000, 0.10], [30000000, 0.20],
          [40000000, 0.30], [Infinity, 0.35]
        ];
    let rem = taxable, pit = 0;
    for (const [span, rate] of brackets) {
      if (rem <= 0) break;
      const chunk = Math.min(rem, span);
      pit += chunk * rate;
      rem -= chunk;
    }
    pit = Math.round(pit);
    const net = Math.round(totalIncome - empIns - pit - d);
    if (net < 0) warnings.push('Thực lĩnh âm (' + fmt(net) + ') — khoản trừ vượt thu nhập, kiểm tra lại trước khi chi lương.');
    return { bonus: b, allowance: allow, insurableAllowance: insAllow, insBase, baseBB, baseTN, appliedCapBhxhBhyt: capBB, totalIncome, empIns, orgIns, empInsBreakdown, orgInsBreakdown, taxable, pit, net, deduction: d, warnings };
  }

  // Kết chuyển thuế GTGT còn được khấu trừ qua các kỳ trước kỳ đang mở (theo tháng; kỳ dài hơn 45 ngày thì theo quý).
  function computeVatCarryForward() {
    let credit = Math.max(0, Math.round(Number(state.openingVatCredit) || 0));
    const start = state.periodStart;
    if (!start || !isValidIsoDate(start)) return credit;
    const quarterly = state.periodEnd && (Date.parse(state.periodEnd) - Date.parse(start)) > 45 * 86400000;
    // Apply exactly the same eligibility, adjustments and duplicate rules to past periods.
    const periods = new Map();
    for (const v of state.vouchers) {
      if (!v || v.voided || !isValidIsoDate(v.docDate) || v.docDate >= start) continue;
      const month = Number(v.docDate.slice(5, 7));
      const key = v.docDate.slice(0, 5) + (quarterly ? Math.ceil(month / 3) : v.docDate.slice(5, 7));
      if (!periods.has(key)) periods.set(key, []);
      periods.get(key).push(v);
    }
    for (const key of [...periods.keys()].sort()) {
      credit = summarizeVat(periods.get(key), credit).vatCredit;
    }
    return credit;
  }

  function computeTaxSummary() {
    if (!state) loadState();
    return summarizeVat(state.vouchers, computeVatCarryForward(), state.periodStart, state.periodEnd);
  }

  function vatPaymentKind(method) {
    if (typeof method !== 'string' && !Number.isSafeInteger(method)) return 'pending';
    const s = String(method).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').trim().replace(/\s+/g,' ');
    if (/^(?:thanh toan )?khong dung tien mat[.]?$/.test(s)) return 'noncash';
    if (/\b(chua|khong|not|unpaid|pending|failed|cho|huy|loi|that bai|du kien|tu choi|se|tra sau|tra cham)\b/.test(s)) return 'pending';
    const bank = /\b(?:tk\s*)?112\d*\b|\bchuyen\s*khoan\b|\bngan\s*hang\b|\bbank\b|\bck\b/.test(s);
    const cash = /\b(?:tk\s*)?111\d*\b|\btm\b|\btien\s*mat\b|\bcash\b/.test(s);
    return bank === cash ? 'pending' : bank ? 'bank' : 'cash';
  }

  // Canonical stored values only. Localized numbers are parsed at import.
  function vatCategory(v) {
    const code=String(v.vatCode||'').trim().toUpperCase();
    const rate=typeof v.vatRate==='string'?v.vatRate.trim().toUpperCase():'';
    return ['KCT','KKKNT'].includes(code)?code:['KCT','KKKNT'].includes(rate)?rate:'';
  }
  function vatDataError(v) {
    const present=x=>x!=null && x!=='';
    const numeric=x=>typeof x==='number'||(typeof x==='string' && /^\d+(?:\.\d+)?$/.test(x.trim()));
    const money=x=>numeric(x)&&Number.isSafeInteger(Number(x))&&Number(x)>=0&&Number(x)<=9e13;
    if (!money(v.amount)||Number(v.amount)===0) return 'Số tiền phải là số nguyên đồng dương trong giới hạn lưu trữ.';
    if ([v.vatAmount,v.amountExVat].some(x=>present(x)&&!money(x))) return 'Tiền hàng và VAT phải là số nguyên đồng không âm.';
    const category=vatCategory(v);
    const coded=category&&typeof v.vatRate==='string'&&v.vatRate.trim().toUpperCase()===category;
    if (present(v.vatRate)&&!coded&&(!numeric(v.vatRate)||Number(v.vatRate)<0||Number(v.vatRate)>100)) return 'Thuế suất không hợp lệ.';
    const rate=coded?0:Number(v.vatRate||0);
    if(category&&rate!==0||rate===0&&Number(v.vatAmount)>0)return 'Mã miễn kê khai, 0% hoặc thiếu thuế suất không khớp tiền thuế.';
    const flags=[v.vatIncluded,v.amountIncludesVat].filter(x=>x!=null);
    if (flags.some(x=>typeof x!=='boolean')||new Set(flags).size>1) return 'Cần xác nhận giá đã gồm hay chưa gồm VAT.';
    const amt=Number(v.amount), net=Number(v.amountExVat), tax=Number(v.vatAmount);
    if (present(v.vatAmount)&&tax>amt) return 'Thuế GTGT vượt số tiền chứng từ.';
    if (present(v.amountExVat)) {
      const excluded=flags[0]===false;
      const expected=excluded?net:net+(present(v.vatAmount)?tax:Math.round(net*rate/100));
      const reason=typeof v.vatMismatchReason==='string' && v.vatMismatchReason.trim();
      if (!reason && (excluded||present(v.vatAmount)||present(v.vatRate)) && expected!==amt)
        return 'Tiền chưa VAT và thuế không khớp số tiền chứng từ.';
      if (!reason && net>amt) return 'Tiền hàng vượt tổng chứng từ.';
    }
    return '';
  }

  function summarizeVat(vouchers, openingVatCredit, start, end, schedule) {
    let vatIn = 0, vatOut = 0, invalidCount = 0, ignoredTypeCount = 0, outOfPeriodCount = 0;
    // BUG-TAX-01 (v9.73): khử trùng hóa đơn theo (loại + đối tác + số HĐ) khi tính
    // bảng kê chính thức; bản trùng bị TẠM LOẠI khỏi VAT và liệt kê riêng.
    const _seenInv = new Set();
    const duplicateVouchers = [];
    const expired8PctVouchers = [];
    const transition8PctVouchers = [];
    const unusualRateVouchers = [];
    let duplicateVatIn = 0, duplicateVatOut = 0, nonDeductibleCashVatIn = 0, pendingPaymentVatIn = 0;
    const nonDeductibleCashVouchers = [], pendingPaymentVouchers = [];
    const byRate = { 'KCT':0, 'KKKNT':0, '0%': 0, '5%': 0, '8%': 0, '10%': 0, 'Khác': 0 };
    const vatInByRate = { 'KCT':0, 'KKKNT':0, '0%': 0, '5%': 0, '8%': 0, '10%': 0, 'Khác': 0 };
    const vatOutByRate = { 'KCT':0, 'KKKNT':0, '0%': 0, '5%': 0, '8%': 0, '10%': 0, 'Khác': 0 };
    const invalidVouchers = [];
    const cashByDay = new Map();
    const inputs = [];
    vouchers.filter((v) => v && !v.voided).forEach((v) => {
      const category=vatCategory(v), r=category?0:Number(v.vatRate||0);
      const amt = Number(v.amount);
      const dateOk=isValidIsoDate(v.docDate);
      if (dateOk && ((start && v.docDate < start) || (end && v.docDate > end))) { outOfPeriodCount++; return; }
      const error=dateOk?vatDataError(v):'Ngày chứng từ không hợp lệ.';
      if (error) {
        invalidCount++;
        invalidVouchers.push({id:v.id,code:v.docNo||v.code||v.id||'Thiếu mã',error});
        return;
      }
      const isSaleAdj = (v.type === 'Hàng bán bị trả lại' || v.type === 'Giảm giá hàng bán');
      const isBuyAdj = (v.type === 'Hàng mua trả lại' || v.type === 'Hàng mua bị trả lại' || v.type === 'Giảm giá hàng mua');
      if (v.type !== 'Hóa đơn đầu vào' && v.type !== 'Hóa đơn đầu ra' && !isSaleAdj && !isBuyAdj) { if (r > 0) ignoredTypeCount += 1; return; }
      const key = category || ([0,5,8,10].includes(r) ? `${r}%` : 'Khác');
      if (r === 8 && v.docDate >= '2027-01-01') { expired8PctVouchers.push({ id: v.id, code: v.docNo || v.code || '', docDate: v.docDate }); }
      if (r === 8 && ((typeof AuditInput!=='undefined'&&AuditInput.isVat8Transition)?AuditInput.isVat8Transition(v.docDate):(v.docDate >= '2026-12-25' && v.docDate <= '2026-12-31'))) { transition8PctVouchers.push({ id: v.id, code: v.docNo || v.code || '', docDate: v.docDate }); }
      if (r !== 0 && r !== 5 && r !== 8 && r !== 10) { unusualRateVouchers.push({ id: v.id, code: v.docNo || v.code || '', docDate: v.docDate, vatRate: r }); }
      const hasExVat = v.amountExVat !== undefined && v.amountExVat !== null && v.amountExVat !== '' && Number.isFinite(Number(v.amountExVat));
      const hasVatAmt = v.vatAmount !== undefined && v.vatAmount !== null && v.vatAmount !== '' && Number.isFinite(Number(v.vatAmount)) && Number(v.vatAmount) >= 0;
      const vatAmt = hasVatAmt
        ? Math.round(Number(v.vatAmount))
        : hasExVat
          ? Math.round((Number(v.amountExVat) * r) / 100)
          : (v.vatIncluded === false || v.amountIncludesVat === false)
            ? Math.round((amt * r) / 100)
            : Math.round((amt * r) / (100 + r));
      if(vatAmt>amt){invalidCount++;return;}
      const _invCodeRaw = String(v.docNo || v.code || '').trim().toLowerCase().replace(/\s+/g, '');
      const _invCode = /^\d+$/.test(_invCodeRaw) ? _invCodeRaw.replace(/^0+(?=\d)/, '') : _invCodeRaw;
      const _invSerial = String(v.series || v.docSerial || '').trim().toLowerCase().replace(/[\s-]/g, '').replace(/^[12](?=[a-z]\d{2}[a-z])/i, '');
      const _invParty = String(v.sellerMst || v.taxCode || v.party || v.partner || '').trim().toLowerCase().replace(/[\s.\-]/g, '');
      const _invKey = _invCode ? (v.type + '|' + _invParty + '|' + _invSerial + '|' + _invCode + '|' + String(v.docDate || '').slice(0, 4)) : '';
      const isAdjustment=isBuyAdj||isSaleAdj;
      const sign=isAdjustment?-1:1;
      const net=hasExVat?Math.round(Number(v.amountExVat)):(v.vatIncluded===false||v.amountIncludesVat===false)?amt:amt-vatAmt;
      const row=schedule&&{v,out:isSaleAdj||v.type==='Hóa đơn đầu ra',rate:category||r,net:sign*net,gross:sign*((v.vatIncluded===false||v.amountIncludesVat===false)?amt+vatAmt:amt),original:sign*vatAmt,
        included:sign*vatAmt,note:'',status:isAdjustment?'Đã trừ điều chỉnh':'Đã tính vào tổng VAT'};
      if(row)schedule.push(row);
      if (_invKey && _seenInv.has(_invKey)) {
        if(row)Object.assign(row,{included:0,status:'NGHI TRÙNG — ĐÃ TẠM LOẠI khỏi tổng VAT'});
        duplicateVouchers.push({ id: v.id, code: v.docNo || v.code || '', type: v.type, docDate: v.docDate, amount: Math.round(amt), vatAmt });
        if (isBuyAdj||v.type === 'Hóa đơn đầu vào') duplicateVatIn += vatAmt; else duplicateVatOut += vatAmt;
        return;
      }
      if (_invKey && (v.type!=='Hóa đơn đầu vào'||key!=='Khác')) _seenInv.add(_invKey);
      if (isSaleAdj) {
        vatOut -= vatAmt;
        byRate[key] -= vatAmt;
        vatOutByRate[key] -= vatAmt;
        return;
      }
      if (isBuyAdj) {
        vatIn -= vatAmt;
        byRate[key] -= vatAmt;
        vatInByRate[key] -= vatAmt;
        return;
      }
      if (v.type === 'Hóa đơn đầu vào') {
        // BUG-NV-002: Không cộng thuế suất bất hợp lệ (ngoài 0/5/8/10%) vào thuế GTGT đầu vào khấu trừ
        if (r !== 0 && r !== 5 && r !== 8 && r !== 10) {
          if(row)Object.assign(row,{included:0,status:'CẦN XÁC NHẬN · Thuế suất chưa được tính'});
          return;
        }
        const pmRaw = String(v.paymentMethod || v.payMethod || v.paymentType || '').trim();
        const kind = vatPaymentKind(pmRaw);
        const isBank = kind==='bank'||kind==='noncash', isCash = kind==='cash';
        const day = isCash && _invParty ? _invParty + '|' + v.docDate : '';
        const gross = (v.vatIncluded === false || v.amountIncludesVat === false) ? amt + vatAmt : amt;
        if (day) cashByDay.set(day, (cashByDay.get(day) || 0) + gross);
        inputs.push({ v, day, gross, amt, vatAmt, key, isCash, isBank, pmRaw, row });
      }
      if (v.type === 'Hóa đơn đầu ra') { vatOut += vatAmt; byRate[key] += vatAmt; vatOutByRate[key] += vatAmt; }
    });
    // Aggregate only unique cash invoices with a known supplier on the same day.
    for (const { v, day, gross, amt, vatAmt, key, isCash, isBank, pmRaw, row } of inputs) {
      if (vatAmt>0 && !isBank && (gross >= 5000000 || (day && cashByDay.get(day) >= 5000000))) {
        if(row)Object.assign(row,{included:0,
          status:isCash?'Đã loại khỏi VAT khấu trừ':'Chờ xác nhận thanh toán, chưa tính khấu trừ',
          note:day&&gross<5000000?'Cộng tiền mặt cùng ngày và nhà cung cấp từ 5tr':'HĐ >= 5tr trả tiền mặt/chưa rõ CK'});
        const detail = { id: v.id, code: v.docNo || v.code || '', docDate: v.docDate, amount: gross, vatAmt, vatRate:Number(v.vatRate), paymentMethod: pmRaw, payLabel:pmRaw || "Chưa ghi hình thức TT" };
        if (isCash) {
          nonDeductibleCashVatIn += vatAmt;
          nonDeductibleCashVouchers.push(detail);
        } else {
          pendingPaymentVatIn += vatAmt;
          pendingPaymentVouchers.push(detail);
        }
        continue;
      }
      vatIn += vatAmt; byRate[key] += vatAmt; vatInByRate[key] += vatAmt;
    }
    const balance = vatOut - vatIn - openingVatCredit;
    return { openingVatCredit, vatIn, vatOut, vatPayable: balance > 0 ? balance : 0, vatCredit: balance < 0 ? -balance : 0, byRate, vatInByRate, vatOutByRate, invalidCount, invalidVouchers, ignoredTypeCount, outOfPeriodCount, duplicateCount: duplicateVouchers.length, duplicateVouchers, duplicateVatIn, duplicateVatOut, expired8PctVouchers, transition8PctVouchers, unusualRateVouchers, nonDeductibleCashVatIn, nonDeductibleCashCount: nonDeductibleCashVouchers.length, nonDeductibleCashVouchers, pendingPaymentVatIn, pendingPaymentCount: pendingPaymentVouchers.length, pendingPaymentVouchers };
  }

  function computeTaxCompliance() {
    if (!state) loadState();
    const tax = computeTaxSummary();
    const fs = computeFinancialStatements();
    const NON_CASH_THRESHOLD = 5000000; // NĐ 181/2025: HĐ mua vào >= 5.000.000đ (gồm VAT)
    // Reuse the schedule after deduplication and aggregation of VAT-inclusive totals.
    const cashRiskVouchers = [...tax.nonDeductibleCashVouchers, ...tax.pendingPaymentVouchers].filter(v=>v.vatAmt>0);
    const vatAtRisk = cashRiskVouchers.reduce((sum,v)=>sum+v.vatAmt,0);
    const rev = Math.max(0, fs.revenue);
    const profitBeforeTax = fs.profitBeforeTax;
    const policy=state.taxPolicy?.byYear?.[state.periodStart.slice(0,4)]??state.taxPolicy??{};
    const rawPrevRev=policy.prevYearRevenue;
    const _periodYear=Number(state.periodStart.slice(0,4));
    const yearOK=policy.prevRevenueYear===undefined||policy.prevRevenueYear===_periodYear-1;
    const hasPrevRev=yearOK&&(typeof rawPrevRev==='number'||typeof rawPrevRev==='string'&&/^\d+$/.test(rawPrevRev))&&
      Number.isSafeInteger(Number(rawPrevRev))&&Number(rawPrevRev)>=0;
    const prevRev=hasPrevRev?Number(rawPrevRev):null;
    const _isCitExempt2026 = hasPrevRev && prevRev <= 1000000000 && _periodYear >= 2026;
    const defaultRate = hasPrevRev && _periodYear>=2025
      ? (_isCitExempt2026 ? 0 : (prevRev <= 3000000000 ? 15 : (prevRev <= 50000000000 ? 17 : 20)))
      : 20;
    const rawRate=policy.citRatePct;
    const manual=policy.citRateOverride===true&&(typeof rawRate==='number'||typeof rawRate==='string')&&
      /^\d+(?:\.\d{1,2})?$/.test(String(rawRate))&&Number(rawRate)>0&&Number(rawRate)<=50;
    const citRatePct=manual?Number(rawRate):defaultRate;
    const citTierLabel=manual?citRatePct+'% theo cấu hình thủ công':
      !hasPrevRev?'20% tạm tính, chưa có doanh thu hợp lệ của năm trước':
      citRatePct+'% ước tính theo doanh thu năm '+(_periodYear-1)+', cần xác minh điều kiện áp dụng';
    // Profit in hundredths of VND × basis points. Round once to whole VND.
    const citBeforeReduction=profitBeforeTax>0?Number((BigInt(toMinor(profitBeforeTax))*BigInt(Math.round(citRatePct*100))+500000n)/1000000n):0;
    const citReductionEligibleYear = (_periodYear === 2026 || _periodYear === 2027);
    const wholeYear=state.periodStart===_periodYear+"-01-01"&&state.periodEnd===_periodYear+"-12-31";
    const isCit30Eligible = Boolean(wholeYear && citReductionEligibleYear && rev > 0 && rev <= 10000000000 && citBeforeReduction > 0 && citRatePct > 0);
    const citReduction30 = isCit30Eligible ? Math.round(citBeforeReduction * 0.30) : 0;
    const citAfterReduction = citBeforeReduction - citReduction30;
    const estimatedCit = citAfterReduction;
    const citLegalBasis = isCit30Eligible
      ? 'Nghị định 398/2026/NĐ-CP (Điều 3, hiệu lực 29/10/2026) — giảm 30% thuế TNDN cho DT ≤ 10 tỷ đồng, kỳ 2026–2027'
      : (_isCitExempt2026 && citRatePct === 0
        ? 'Nghị định 141/2026/NĐ-CP (hiệu lực 01/01/2026) — miễn thuế TNDN (0%) cho DT năm trước ≤ 1 tỷ đồng'
        : 'Luật Thuế TNDN 67/2025/QH15');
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
        msg: `${cashRiskVouchers.length} HĐ đầu vào ≥ 5.000.000đ trả tiền mặt hoặc chưa ghi rõ chuyển khoản — VAT có nguy cơ bị loại khấu trừ: ${fmt(vatAtRisk)} (NĐ 181/2025).`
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
      nonCashThreshold: NON_CASH_THRESHOLD,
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
    summarizeVat(state.vouchers,0,state.periodStart,state.periodEnd,schedule);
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

function beUnitsExact(f,p,v) {
  // Compare in integer decimal units to avoid a spurious extra unit at an exact boundary.
  const parts=[f,p,v].map(n=>Number(n).toString().split('e')).map(([str,e])=>{
    const [whole,frac='']=str.split('.');
    return {n:BigInt(whole+frac),scale:frac.length-Number(e||0)};
  });
  const scale=Math.max(...parts.map(x=>x.scale));
  const [cost,price,variable]=parts.map(x=>x.n*10n**BigInt(scale-x.scale));
  return Number((cost+price-variable-1n)/(price-variable));
}
  function computeBreakEven(fixedCost, unitPrice, unitVarCost) {
    if([fixedCost,unitPrice,unitVarCost].some(x=>x==null||!String(x).trim()||!Number.isFinite(Number(x))))
      return {ok:false,note:'Cần nhập đủ ba số hợp lệ. Nhập 0 nếu không phát sinh chi phí.'};
    if ([fixedCost, unitPrice, unitVarCost].some((x) => (Number(x) || 0) < 0)) {
      return { ok: false, note: 'Định phí, giá bán và biến phí không được âm — kiểm tra lại số nhập.' };
    }
    const fc = Math.max(0, Number(fixedCost) || 0);
    const p = Math.max(0, Number(unitPrice) || 0);
    const vc = Math.max(0, Number(unitVarCost) || 0);
    const cm = p - vc;
    if (cm <= 0) return { ok: false, note: 'Giá bán phải lớn hơn biến phí đơn vị để đạt điểm hòa vốn.' };
    const qty = beUnitsExact(fc,p,vc);
    const rev = Math.round(qty * p);
    const cmRatio = Number(((cm / p) * 100).toFixed(1));
    return { ok: true, cm, cmRatio, bepQty: qty, bepRevenue: rev };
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
      findings.push({ sev: 'warn', msg: `Rủi ro khấu trừ GTGT (NĐ 181/2025): ${tcDiag.cashRiskVouchers.length} HĐ đầu vào ≥ 5.000.000đ trả tiền mặt/chưa rõ CK (${fmt(tcDiag.vatAtRisk)} VAT có nguy cơ bị loại).` });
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
      findings.push({ sev: 'warn', msg: `Lệch sổ chi tiết & sổ cái (${m.label}): Sổ chi tiết ${fmt(m.sub)} vs Sổ cái ${fmt(m.gl)} (chênh ${fmt(m.diff)}).` });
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


