  // ==================== 12-CHECK DATA QUALITY GATE ====================
  // Cùng một kiểm tra cho OCR, đề xuất và lần tính lại ngay trước khi ghi sổ.
  function scanAmounts(rec) {
    const invoice=['vat_in','vat_out','sales_invoice'].includes(rec.docTypeId);
    const read=key=>{
      const field=rec.fields?.[key];
      const raw=field?.userValue ?? field?.value;
      if(raw==null || (typeof raw==='string'&&!raw.trim()))return null;
      return AuditInput.vnd(raw);
    };
    const net=read('subtotal'), tax=read('vatAmount'), gross=read('total');
    const bad=msg=>({error:msg,net,tax,gross});
    if(rec.docTypeId==='vat_invoice')return bad('Chọn hóa đơn đầu vào hoặc đầu ra trước khi định khoản.');
    if([gross,net,tax].some(n=>n!==null&&(!Number.isSafeInteger(n)||n<0||n>9e13)))
      return bad('Kiểm tra tiền hàng, thuế và tổng thanh toán. Cần số nguyên đồng không âm trong giới hạn lưu trữ.');
    if(!(gross>0))return bad('Thiếu tổng thanh toán hợp lệ. Đối chiếu chứng từ gốc.');
    if(tax!==null && tax>=gross)return bad('Thuế GTGT phải nhỏ hơn tổng thanh toán.');
    if(invoice){
      const rawRate=normVatRateText(getFieldVal(rec,'vatRate'));
      if(rawRate!==''&&!/^(0|5|8|10)$/.test(rawRate))
        return bad('Thuế suất chưa hỗ trợ. Kiểm tra hóa đơn gốc hoặc hạch toán thủ công.');
      if(rawRate!==''&&tax!==null&&AuditInput.vatVnd(net??(gross-tax),Number(rawRate))!==tax)
        return bad('Tiền thuế không khớp thuế suất. Kiểm tra tiền hàng và các mức thuế trên hóa đơn.');
      if(net!==null && (net<=0||net>gross))return bad('Tiền hàng phải dương và không vượt tổng thanh toán.');
      if(net!==null && tax!==null && net+tax!==gross)
        return bad('Tiền hàng cộng thuế lệch tổng thanh toán '+fmt(Math.abs(net+tax-gross))+'. Kiểm tra giảm giá và điều chỉnh.');
      if(tax===null && ((net!==null && net!==gross)||parseNumberVN(normVatRateText(getFieldVal(rec,'vatRate')))>0))
        return bad('Thiếu tiền thuế GTGT. Đối chiếu hóa đơn trước khi ghi sổ.');
    }
    return {net,tax,gross,error:''};
  }

  function validateOcrQuality(rec) {
    const checks = [];
    const rawStr = String(rec.rawText || '').trim();
    const hasOcr = rawStr.length >= 8;
    const rawNorm = normText(rawStr);
    const docKeywordHits = [
      'hoa don', 'gtgt', 'vat', 'phieu thu', 'phieu chi', 'bien lai', 'sao ke',
      'ngan hang', 'chuyen khoan', 'uy nhiem chi', 'cong ty', 'mst', 'ma so thue',
      'tong cong', 'thanh tien', 'thanh toan', 'bang luong', 'hop dong', 'bao gia',
      'invoice', 'receipt', 'total', 'tax', 'subtotal', 'payment', 'bank', 'vnd', 'đồng'
    ].filter((kw) => rawNorm.includes(normText(kw))).length;
    const docNo = getFieldVal(rec, 'docNo');
    const docDate = getFieldVal(rec, 'docDate');
    const sellerMst = getFieldVal(rec, 'sellerMst');
    const buyerMst = getFieldVal(rec, 'buyerMst');
    const subtotal = parseNumberVN(getFieldVal(rec, 'subtotal'));
    const vatRate = parseNumberVN(normVatRateText(getFieldVal(rec, 'vatRate')));
    const vatAmount = parseNumberVN(getFieldVal(rec, 'vatAmount'));
    const total = parseNumberVN(getFieldVal(rec, 'total'));
    const words = getFieldVal(rec, 'amountInWords');

    const _mstOk = (m) => { const s = String(m || '').replace(/\D/g, ''); if (!/^\d{10}(\d{3})?$/.test(s)) return false; const w = [31,29,23,19,17,13,7,5,3]; let sum = 0; for (let i = 0; i < 9; i++) sum += Number(s[i]) * w[i]; return (10 - (sum % 11)) % 10 === Number(s[9]); };
    // 1. Invoice / Doc number structure
    const isInv = ['vat_in', 'vat_out', 'sales_invoice'].includes(rec.docTypeId);
    if (!docNo) checks.push({ id: 1, name: 'Cấu trúc số chứng từ/HĐ', status: 'fail', msg: 'Thiếu số chứng từ / số hóa đơn.' });
    else if (isInv && !/^\d{1,8}$/.test(docNo)) checks.push({ id: 1, name: 'Cấu trúc số chứng từ/HĐ', status: 'warn', msg: `Số HĐ "${docNo}" không đúng dạng 1–8 chữ số.` });
    else checks.push({ id: 1, name: 'Cấu trúc số chứng từ/HĐ', status: 'pass', msg: `Hợp lệ (${docNo}).` });

    // 2. Date validity
    const dateOk = AuditInput.isISO(docDate);
    if (!docDate || !dateOk) {
      checks.push({ id: 2, name: 'Ngày chứng từ hợp lý', status: 'fail', msg: 'Thiếu, sai định dạng hoặc ngày không tồn tại trên lịch (VD 31/02).' });
    } else if (docDate > todayISO()) {
      checks.push({ id: 2, name: 'Ngày chứng từ hợp lý', status: 'warn', msg: `Ngày ${docDate} nằm ở tương lai.` });
    } else {
      checks.push({ id: 2, name: 'Ngày chứng từ hợp lý', status: 'pass', msg: `Hợp lệ (${docDate}).` });
    }

    // 3. MST format
    const mstRx = /^\d{10}(?:-\d{3})?$/;
    if (isInv && !sellerMst) checks.push({ id: 3, name: 'Định dạng MST', status: 'fail', msg: 'Thiếu MST người bán.' });
    else if ((sellerMst && !mstRx.test(sellerMst)) || (buyerMst && !mstRx.test(buyerMst))) {
      checks.push({ id: 3, name: 'Định dạng MST', status: 'fail', msg: 'MST phải gồm 10 chữ số hoặc 10-3 chữ số.' });
    } else if ((sellerMst && !_mstOk(sellerMst)) || (buyerMst && !_mstOk(buyerMst))) {
      checks.push({ id: 3, name: 'Định dạng MST', status: 'warn', msg: 'MST đúng định dạng nhưng sai checksum — kiểm tra lại số đọc OCR.' });
    } else {
      checks.push({ id: 3, name: 'Định dạng MST', status: (sellerMst || buyerMst) ? 'pass' : (hasOcr ? 'pass' : 'info'), msg: sellerMst ? `Hợp lệ (${sellerMst}).` : (hasOcr ? 'Không yêu cầu MST.' : 'Chưa chạy OCR để kiểm tra MST.') });
    }

    // 4. Sum line items vs subtotal
    const items = rec.lineItems || [];
    for(const [i,l] of items.entries()){
      const expected=AuditInput.roundedProduct(Number(l.qty),Number(l.unitPrice),1);
      if(!(Number(l.qty)>0&&Number(l.unitPrice)>=0&&Number.isSafeInteger(expected)&&Number.isSafeInteger(l.amount)&&expected===l.amount))
        checks.push({id:'line'+i,name:'Thành tiền dòng '+(i+1),status:'fail',
          msg:'Kiểm tra số lượng × đơn giá, chiết khấu và thành tiền trên bản gốc.'});
    }
    if (items.length && subtotal > 0) {
      const badItemIdx = items.findIndex((it) => !it || it.amount === '' || it.amount == null || !Number.isSafeInteger(Number(it.amount)) || Number(it.amount) < 0);
      if (badItemIdx >= 0) {
        checks.push({
          id: 4,
          name: 'Tổng các dòng hàng vs tiền hàng',
          status: 'fail',
          msg: `Dòng ${badItemIdx + 1} thiếu hoặc sai định dạng thành tiền — không tự coi bằng 0.`
        });
      } else {
        const sumItems = items.reduce((s, it) => s + Number(it.amount), 0);
        const diff = Math.abs(sumItems - subtotal);
        checks.push({
          id: 4,
          name: 'Tổng các dòng hàng vs tiền hàng',
          status: diff === 0 ? 'pass' : 'fail',
          msg: diff === 0 ? `Khớp (${fmt(sumItems)}).` : `Lệch ${fmt(diff)}: tổng dòng ${fmt(sumItems)} ≠ tiền hàng ${fmt(subtotal)}.`
        });
      }
    } else {
      checks.push({ id: 4, name: 'Tổng các dòng hàng vs tiền hàng', status: 'info', msg: hasOcr ? 'Chưa trích xuất bảng chi tiết.' : 'Chưa có dữ liệu OCR để đối chiếu.' });
    }

    // 5. VAT math
    if(isInv&&(!getFieldVal(rec,'vatRate').trim()||!getFieldVal(rec,'vatAmount').trim())){
      checks.push({id:5,name:'Thuế GTGT theo thuế suất',status:rec.docTypeId==='sales_invoice'&&!vatAmount?'info':'fail',
        msg:'Chưa đủ thuế suất và tiền thuế để đối chiếu. Không tự suy ra 0%.'});
    } else if (subtotal > 0 && vatRate >= 0 && vatAmount >= 0) {
      const expectedVat = AuditInput.vatVnd(subtotal,vatRate);
      const diffVat = Math.abs(expectedVat - vatAmount);
      if (vatRate === 0 && vatAmount === 0) checks.push({ id: 5, name: 'Thuế GTGT theo thuế suất', status: 'pass', msg: 'Số thuế bằng 0. Đối chiếu mã 0%, KCT hoặc KKKNT trên hóa đơn.' });
      else checks.push({
        id: 5,
        name: 'Thuế GTGT theo thuế suất',
        status: diffVat === 0 ? 'pass' : 'fail',
        msg: diffVat === 0 ? `Khớp (${fmt(vatAmount)}).` : `Lệch ${fmt(diffVat)}: ${fmt(subtotal)} × ${vatRate}% = ${fmt(expectedVat)} ≠ ${fmt(vatAmount)}.`
      });
    } else {
      checks.push({ id: 5, name: 'Thuế GTGT theo thuế suất', status: 'info', msg: hasOcr ? 'Không phát sinh đối chiếu thuế.' : 'Chưa có dữ liệu OCR để đối chiếu thuế.' });
    }

    // 6. Total = subtotal + VAT
    const balance=scanAmounts(rec);
    if(isInv && balance.error){
      checks.push({id:6,name:'Đối chiếu tổng thanh toán',status:'fail',msg:balance.error});
    } else if(isInv && (balance.net===null || balance.tax===null)){
      checks.push({id:6,name:'Đối chiếu tổng thanh toán',status:'warn',msg:'Thiếu tiền hàng hoặc tiền thuế. Chưa xác minh cơ cấu tổng thanh toán.'});
    } else if (subtotal > 0 && total > 0) {
      const expectedTotal = subtotal + vatAmount;
      const diffT = Math.abs(expectedTotal - total);
      checks.push({
        id: 6,
        name: 'Tổng thanh toán = Tiền hàng + Thuế',
        status: diffT === 0 ? 'pass' : 'fail',
        msg: diffT === 0 ? `Khớp (${fmt(total)}).` : `Lệch ${fmt(diffT)}: ${fmt(expectedTotal)} ≠ ${fmt(total)}.`
      });
    } else {
      checks.push({ id: 6, name: 'Tổng thanh toán = Tiền hàng + Thuế', status: total > 0 ? 'pass' : 'warn', msg: total > 0 ? `Tổng: ${fmt(total)}.` : 'Chưa có tổng thanh toán.' });
    }

    // 7. Amount in words vs numbers
    if (words && total > 0) {
      const parsedWords = parseVietnameseAmountWords(words);
      if (parsedWords === null) checks.push({ id: 7, name: 'Số tiền bằng chữ vs bằng số', status:rec.fields?.amountInWords?.verified?'warn':'fail', msg: 'Chưa tự đọc được câu tiền bằng chữ — vui lòng kiểm tra mắt.' });
      else {
        const diffW = Math.abs(parsedWords - total);
        checks.push({
          id: 7,
          name: 'Số tiền bằng chữ vs bằng số',
          status: diffW === 0 ? 'pass' : 'fail',
          msg: diffW === 0 ? `Khớp (${fmt(parsedWords)}).` : `Lệch! Bằng chữ=${fmt(parsedWords)} ≠ Bằng số=${fmt(total)}.`
        });
      }
    } else {
      checks.push({ id: 7, name: 'Số tiền bằng chữ vs bằng số', status: 'info', msg: hasOcr ? 'Không có dòng tiền bằng chữ.' : 'Chưa có dữ liệu OCR.' });
    }

    // 8. Missing page marker
    const pageFrac = String(rec.rawText || '').match(/trang\s*(\d+)\s*\/\s*(\d+)/i);
    if (pageFrac && Number(pageFrac[2]) > (rec.pages || []).length) {
      checks.push({ id: 8, name: 'Dấu hiệu thiếu trang', status: 'warn', msg: `Văn bản ghi "${pageFrac[0]}" nhưng mới có ${(rec.pages || []).length} trang.` });
    } else {
      checks.push({ id: 8, name: 'Dấu hiệu thiếu trang', status: hasOcr ? 'pass' : 'info', msg: hasOcr ? `Đủ trang (${(rec.pages || []).length || 1} trang).` : `Đã chụp ${(rec.pages || []).length || 1} trang — chưa chạy OCR kiểm tra số trang.` });
    }

    // 9. Cropped border ink check
    const cutoffPage = (rec.pages || []).find((p) => p.borderCutoff && p.borderCutoff.suspected);
    if (cutoffPage) {
      checks.push({ id: 9, name: 'Dấu hiệu bị cắt mất nội dung', status: 'warn', msg: 'Mép ảnh có tỷ lệ mực cao — kiểm tra xem có bị mất góc/chữ không.' });
    } else {
      checks.push({ id: 9, name: 'Dấu hiệu bị cắt mất nội dung', status: 'pass', msg: 'Không phát hiện mất góc rõ rệt.' });
    }

    // 10. Duplicate detection summary
    const dups = rec.duplicates || [];
    checks.push({
      id: 10,
      name: 'Cảnh báo trùng chứng từ',
      status: dups.length ? 'warn' : 'pass',
      msg: dups.length ? `Phát hiện ${dups.length} dấu hiệu nghi trùng (chỉ cảnh báo, không tự xóa).` : 'Không phát hiện trùng.'
    });

    // 11. Low-confidence OCR fields
    const lowFields = uncertainFields(rec).map(fieldLabel);
    checks.push({
      id: 11,
      name: 'Trường OCR độ tin cậy thấp (<95%)',
      status: lowFields.length ? 'warn' : (hasOcr ? 'pass' : 'info'),
      msg: lowFields.length ? `Cần kiểm tra lại: ${lowFields.join(', ')}.` : (hasOcr ? 'Tất cả trường đã trích xuất ≥95% hoặc đã xác minh.' : 'Chưa chạy OCR nên chưa có điểm tin cậy trường.')
    });

    // 12. Contradictions & NĐ 181/2025 cash threshold
    const contradictions = [];
    if (taxKey(sellerMst) && taxKey(buyerMst) && taxKey(sellerMst) === taxKey(buyerMst)) contradictions.push('MST người bán trùng MST người mua.');
    const _payKindQ = AuditInput.paymentKind(getFieldVal(rec, 'paymentMethod'));
    const cashNote=scanCashWarning(docDate,total);
    if(['vat_in','einvoice'].includes(rec.docTypeId)&&_payKindQ==='cash'&&cashNote)contradictions.push(cashNote);
    if(isInv&&vatRate===8&&AuditInput.isISO(docDate)&&docDate>AuditInput.taxRules.vat8End)
      contradictions.push('Hóa đơn lập từ 01/01/2027 ghi thuế suất 8%. Giảm thuế theo NQ 204/2025/QH15 hết hiệu lực 31/12/2026; kiểm tra văn bản mới hoặc hóa đơn điều chỉnh.');
    checks.push({
      id: 12,
      name: 'Mâu thuẫn nghiệp vụ',
      status: contradictions.length ? 'warn' : (hasOcr ? 'pass' : 'info'),
      msg: contradictions.length ? contradictions.join(' ') : (hasOcr ? 'Không phát hiện mâu thuẫn.' : 'Chưa có dữ liệu OCR để kiểm tra mâu thuẫn.')
    });

    // 13. Foreign currency: app ghi sổ VNĐ, không tự quy đổi khi chưa có tỷ giá xác nhận
    const rawUp = String(rec.rawText || '').toUpperCase();
    const fx = rawUp.match(/\b(USD|EUR|JPY|CNY|GBP|AUD|SGD|KRW|HKD|THB)\b/) || String(rec.rawText || '').match(/[$€¥£]\s*[\d.,]/);
    checks.push({
      id: 13,
      name: 'Tiền tệ ghi sổ',
      status: fx ? 'fail' : (hasOcr ? 'pass' : 'info'),
      msg: fx ? `Chứng từ có dấu hiệu ngoại tệ (${fx[1] || fx[0].trim()}) — app chưa tự quy đổi; nhập lại tổng VNĐ theo tỷ giá xác nhận rồi mới ghi sổ.` : (hasOcr ? 'Không phát hiện ngoại tệ, ghi sổ VNĐ.' : 'Chưa chạy OCR để kiểm tra ngoại tệ.')
    });

    // 14. Auto-classification & non-document detection
    const looksLikeNonDoc = hasOcr && docKeywordHits === 0 && !docNo && !total && !sellerMst;
    if (!hasOcr) {
      checks.push({ id: 14, name: 'Nhận diện & phân loại tài liệu', status: 'info', msg: 'Chưa chạy OCR / AI Vision — bấm "Chạy OCR cục bộ" hoặc "AI Vision" để tự phân loại.' });
    } else if (looksLikeNonDoc) {
      checks.push({ id: 14, name: 'Nhận diện & phân loại tài liệu', status: 'fail', msg: 'Không giống chứng từ kế toán (không thấy từ khóa hóa đơn/phiếu/sao kê/số tiền) — vui lòng chụp rõ lại tài liệu.' });
    } else {
      checks.push({ id: 14, name: 'Nhận diện & phân loại tài liệu', status: 'pass', msg: `Đã nhận diện: ${rec.docTypeName || 'Chứng từ'} (${docKeywordHits} dấu hiệu khớp).` });
    }

    if(caseRole(rec)==='invoice'){
      const issues=[];
      for(const [k,label] of Object.entries({subtotal:'tiền hàng',total:'tổng thanh toán',vatRate:'thuế suất',vatAmount:'tiền thuế'})){
        const value=caseMoney(rec,k);
        if(value===null||value!==parseNumberVN(k==='vatRate'?normVatRateText(cf(rec,k)):cf(rec,k))||k==='vatRate'&&![0,5,8,10].includes(value))issues.push(label);
      }
      if(!rec.xmlData){
        const labels=[
          ['total','tổng thanh toán',/(?:tổng cộng tiền thanh toán|tổng tiền thanh toán|tổng thanh toán)\s*[:=]?\s*([−-]?[\d., ]+)/giu],
          ['subtotal','tiền hàng',/(?:cộng tiền hàng|thành tiền chưa thuế)\s*[:=]?\s*([−-]?[\d., ]+)/giu],
          ['vatAmount','tiền thuế',/tiền thuế(?: gtgt)?\s*[:=]?\s*([−-]?[\d., ]+)/giu],
          ['vatRate','thuế suất',/(?:thuế suất(?: gtgt)?|vat)\s*[:=]?\s*([\d.,]+)\s*%/giu]
        ];
        for(const [key,label,re] of labels){
          const vals=[...String(rec.rawText||'').matchAll(re)].map(m=>m[1].trim()).filter(Boolean);
          const bad=vals.some(v=>!/^\d+$|^\d{1,3}(?:[., ]\d{3})+$/.test(v)||Number(v.replace(/[., ]/g,''))!==caseMoney(rec,key));
          if(bad&&!rec.fields?.[key]?.verified)issues.push(label+' khác nguồn · '+[...new Set(vals)].slice(0,4).join(' / '));
        }
      }
      if(rec.xmlData?.unsafeInvoice)issues.push('cấu trúc hoặc số liệu XML');
      for(const [i,x] of items.entries()){
        const _expLine=AuditInput.roundedProduct(Number(x.qty),Number(x.unitPrice),1);
        if(!(Number(x.qty)>0&&Number(x.unitPrice)>=0&&Number.isSafeInteger(x.amount)&&Number.isSafeInteger(_expLine))||_expLine!==x.amount)
          issues.push('dòng '+(i+1)+' · '+x.name+' · '+x.qty+' × '+x.unitPrice+' ≠ '+x.amount);
      }
      if(issues.length)checks.push({id:15,name:'Xác minh dữ liệu hóa đơn',status:'fail',msg:'CẦN XÁC NHẬN · '+issues.join(' · ')});
      if(!cf(rec,'vatRate')||!cf(rec,'vatAmount')){
        const check=checks.find(x=>x.id===5);
        check.status='fail';check.msg='Thiếu thuế suất hoặc tiền thuế. Không mặc định 0%.';
      }
    }
    // 16. Dual-source consensus check (OCR cục bộ ↔ AI Vision)
    const _hDiffs = Array.isArray(rec.hybridDiff) ? rec.hybridDiff.filter((d) => !(rec.fields && rec.fields[d.key] && rec.fields[d.key].verified)) : [];
    const _criticalHybridKeys = new Set(['docNo', 'docDate', 'sellerMst', 'buyerMst', 'subtotal', 'vatAmount', 'total']);
    if (_hDiffs.length) {
      const hasCriticalDiff = _hDiffs.some((d) => _criticalHybridKeys.has(d.key));
      const detail = _hDiffs.slice(0, 4).map((d) => `${d.label}: OCR="${d.localVal || 'trống'}" ≠ AI="${d.aiVal || 'trống'}"`).join(' · ');
      checks.push({
        id: 16,
        name: 'Đối chiếu đồng thuận OCR ↔ AI',
        status: hasCriticalDiff ? 'fail' : 'warn',
        msg: `Cần xác nhận (${_hDiffs.length} trường lệch giữa 2 nguồn) · ${detail}`
      });
    } else if (rec.hybridConsensus === true && rec.localOcrText && rec.aiOcrText &&
      reconcileHybridFields(extractStructuredData(rec.localOcrText,rec.docTypeId,[]).fields,
        extractStructuredData(rec.aiOcrText,rec.docTypeId,[]).fields,rec).consensus) {
      checks.push({
        id: 16,
        name: 'Đối chiếu đồng thuận OCR ↔ AI',
        status: 'pass',
        msg: 'OCR cục bộ và AI Vision trùng khớp hoàn toàn các trường trọng yếu.'
      });
    }

    // 17. Per-line multi-rate VAT reconciliation (when line items carry vatRate)
    const _ratedItems = items.filter((it) => it && it.amount > 0 && it.vatRate !== undefined && it.vatRate !== null && String(it.vatRate).trim() !== '');
    if (isInv && _ratedItems.length && vatAmount >= 0 && _ratedItems.length === items.length) {
      let _badRateMsg = '';
      let _sumLineVat = 0;
      for (const [idx, it] of _ratedItems.entries()) {
        const _rNorm = normVatRateText(it.vatRate).toUpperCase();
        if (_rNorm === 'KCT' || _rNorm === 'KKKNT') continue;
        if (!/^(0|5|8|10)$/.test(_rNorm)) {
          _badRateMsg = `Dòng ${idx + 1} có thuế suất "${String(it.vatRate).trim()}" chưa hợp lệ hoặc chưa hỗ trợ.`;
          break;
        }
        const _lineVat = AuditInput.vatVnd(Number(it.amount), Number(_rNorm));
        if (!Number.isSafeInteger(_lineVat)) {
          _badRateMsg = `Không tính được tiền thuế dòng ${idx + 1} — kiểm tra số tiền và thuế suất.`;
          break;
        }
        _sumLineVat += _lineVat;
      }
      if (_badRateMsg) {
        checks.push({
          id: 17,
          name: 'Đối chiếu thuế GTGT từng dòng hàng',
          status: 'fail',
          msg: _badRateMsg
        });
      } else {
        const _diffLineVat = Math.abs(_sumLineVat - vatAmount);
        if (_diffLineVat > 0) {
          checks.push({
            id: 17,
            name: 'Đối chiếu thuế GTGT từng dòng hàng',
            status: 'fail',
            msg: `Lệch ${fmt(_diffLineVat)}: tổng thuế theo dòng (${fmt(_sumLineVat)}) ≠ tiền thuế trên hóa đơn (${fmt(vatAmount)}).`
          });
        }
      }
    }

    const fails = checks.filter((c) => c.status === 'fail').length;
    const warns = checks.filter((c) => c.status === 'warn').length;
    const infos = checks.filter((c) => c.status === 'info').length;
    let score = Math.max(0, 100 - fails * 16 - warns * 6 - infos * 3);
    if (looksLikeNonDoc) score = Math.min(score, 25);
    return { score, fails, warns, infos, checks, isNonDocument: looksLikeNonDoc };
  }

  // ==================== SMART DUPLICATE DETECTION ====================
  function jaccardSimilarity(a, b) {
    const setA = new Set(normText(a).split(' ').filter((w) => w.length > 2));
    const setB = new Set(normText(b).split(' ').filter((w) => w.length > 2));
    if (!setA.size || !setB.size) return 0;
    let inter = 0;
    setA.forEach((w) => { if (setB.has(w)) inter++; });
    return inter / (setA.size + setB.size - inter);
  }

  function detectDuplicates(candidate, existingRecords) {
    const list = existingRecords || (store ? store.records : []);
    const alerts = [];
    const docNo = getFieldVal(candidate, 'docNo');
    const sellerMst = getFieldVal(candidate, 'sellerMst');
    const lookupCode = getFieldVal(candidate, 'lookupCode');
    const docDate = getFieldVal(candidate, 'docDate');
    const total = parseNumberVN(getFieldVal(candidate, 'total'));

    for (const r of list) {
      if (r.deletedAt || r.id === candidate.id || r.replacedBy || (r.profileId && candidate.profileId && r.profileId!==candidate.profileId)) continue;
      if (candidate.batchSource && r.batchSource && caseRole(candidate)!==caseRole(r)) continue;
      if (candidate.batchSource && candidate.fileHash && candidate.fileHash===r.fileHash && candidate.createdAt<=r.createdAt && !r.linkedJournalId) continue;
      const reasons = [];
      if (candidate.fileHash && r.fileHash && candidate.fileHash === r.fileHash) reasons.push('Trùng SHA-256 tệp (file giống hệt)');
      if (candidate.dHash && r.dHash && hammingDistanceHex(candidate.dHash, r.dHash) <= 10) reasons.push(`Trùng perceptual dHash (khoảng cách ${hammingDistanceHex(candidate.dHash, r.dHash)})`);
      const rSellerMst = getFieldVal(r, 'sellerMst');
      const a=billSeries(candidate),b=billSeries(r);
      const distinctSeries=caseRole(candidate)==='invoice'&&caseRole(r)==='invoice'&&
        [a,b].every(k=>/^[CK]\d{2}[A-Z]{3}$/.test(k))&&a!==b;
      if (!distinctSeries && docNo && AuditInput.invoiceKey(docNo) === AuditInput.invoiceKey(getFieldVal(r, 'docNo')) && taxKey(sellerMst) && taxKey(rSellerMst) && taxKey(sellerMst) === taxKey(rSellerMst)) reasons.push(`Trùng số chứng từ/HĐ "${docNo}"`);
      if (lookupCode && lookupCode === getFieldVal(r, 'lookupCode')) reasons.push(`Trùng mã tra cứu "${lookupCode}"`);
      if (total > 0 && total === parseNumberVN(getFieldVal(r, 'total')) && docDate && docDate === getFieldVal(r, 'docDate')) reasons.push(`Cùng số tiền (${fmt(total)}) và ngày (${docDate})`);
      const sim = jaccardSimilarity(candidate.rawText, r.rawText);
      if (sim >= 0.78) reasons.push(`Nội dung OCR giống nhau ${Math.round(sim * 100)}%`);
      if (reasons.length) {
        const rDocNo = getFieldVal(r, 'docNo');
        const isDifferentDocNo = Boolean(docNo && rDocNo && AuditInput.invoiceKey(docNo) !== AuditInput.invoiceKey(rDocNo));
        const hasStrongKey = reasons.some((x) => /SHA-256|dHash|Trùng số chứng từ|mã tra cứu/i.test(x));
        const severity = hasStrongKey ? 'hard' : (isDifferentDocNo || distinctSeries ? 'soft' : 'hard');
        alerts.push({ matchId: r.id, matchDocNo: rDocNo || r.title, severity, reasons });
      }
    }
    try {
      const docs = (global.APP && global.APP.documents) || [];
      docs.forEach((d) => {
        if (docNo && AuditInput.invoiceKey(d.doc_number) === AuditInput.invoiceKey(docNo) && taxKey(sellerMst) && taxKey(d.tax_code) && taxKey(d.tax_code) === taxKey(sellerMst)) {
          alerts.push({ matchId: d.id, matchDocNo: d.doc_number, reasons: ['Đã có trong kho chứng từ kiểm toán (APP.documents)'] });
        }
      });
    } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:part-smart-scan-accounting-04-quality-suggest]', e && e.message ? e.message : e); }
    return alerts;
  }

  // ==================== REGIME-AWARE AI ACCOUNTING SUGGESTER ====================
  function suggestAccountingEntry(rec) {
    const accApi = global.AccountingPro;
    const accState = accApi && accApi.getState ? accApi.getState() : null;
    const regime = (accState && accState.regime) || 'TT99_2025';
    const docTypeId = rec.docTypeId || 'other';
    const text = normText(rec.rawText || '');
    const {net:subtotal,tax:vatAmount,gross:total,error}=scanAmounts(rec);
    const stop=reason=>({regime,lines:[],debitAccount:'',creditAccount:'',vatAccount:'',
      expenseItem:'Cần đối chiếu',costCenter:'',party:'',note:reason,description:reason,
      totalAmount:Number.isSafeInteger(total)?total:null,baseAmount:null,vatAmount:Number.isSafeInteger(vatAmount)?vatAmount:null,
      requiresManualEntry:true});
    if(error)return stop(error);
    const _payKindSsa = AuditInput.paymentKind(getFieldVal(rec, 'paymentMethod'));
    const isCash = _payKindSsa === 'cash';
    const isBankPaid = _payKindSsa === 'bank';
    const payAcc = isCash ? '1111' : (isBankPaid ? '1121' : '331');

    let debitAccount = regime === 'TT133_2016' ? '6422' : '6427';
    let creditAccount = payAcc;
    let vatAccount = '';
    let expenseItem = 'Chi phí quản lý';
    let costCenter = 'Văn phòng';
    let note = '';

    const sale=docTypeId==='vat_out'||docTypeId==='sales_invoice';
    if (docTypeId === 'vat_in') {
      // AI-03: Bỏ cụm tiêu đề cột mẫu "tên hàng hóa, dịch vụ" để tránh gán nhầm dịch vụ vào TK 156
      const textNoColHdr = text.replace(/ten\s+hang\s+hoa[,;\s/]+dich\s+vu/g, '').replace(/hang\s+hoa[,;\s/]+dich\s+vu/g, '');
      // Bỏ dấu làm "thuế" trùng "thuê", nên xét "thuê" trên văn bản còn dấu.
      const isServiceDesc = /\b(tu van|dich vu|cuoc|bao tri|sua chua|van chuyen)\b/.test(textNoColHdr) ||
        /(?<!\p{L})thuê(?!\p{L})|\bthue (?:van phong|xe|nha|kho|mat bang)\b/u.test(String(rec.rawText || '').normalize('NFC').toLowerCase());
      if (!isServiceDesc && (textNoColHdr.includes('hang hoa') || textNoColHdr.includes('nhap kho') || textNoColHdr.includes('ton kho'))) {
        debitAccount = '156';
        expenseItem = 'Hàng hóa nhập kho';
        costCenter = 'Kho hàng';
      } else if (text.includes('may tinh') || text.includes('thiet bi') || text.includes('tai san co dinh')) {
        const _under30m = subtotal > 0 && subtotal < 30000000;
        debitAccount = _under30m ? '242' : '211';
        expenseItem = _under30m
          ? 'Thiết bị/máy tính dưới 30 triệu (gợi ý TK 242/CCDC thay vì TK 211 theo TT 45/2013 — cần xác nhận mục đích & thời gian phân bổ)'
          : 'Mua tài sản cố định (cần xác nhận nguyên giá/thời gian sử dụng, không tự kết luận chỉ theo số tiền)';
        costCenter = _under30m ? 'Văn phòng' : 'Đầu tư TSCĐ';
      } else if (text.includes('van phong pham') || text.includes('giay in') || text.includes('muc in')) {
        debitAccount = regime === 'TT133_2016' ? '6422' : '6423';
        expenseItem = 'Văn phòng phẩm';
        costCenter = 'Hành chính';
      } else {
        debitAccount = regime === 'TT133_2016' ? '6422' : '6427';
        expenseItem = 'Chi phí dịch vụ mua ngoài';
      }
      creditAccount = payAcc;
      vatAccount = vatAmount > 0 ? '1331' : '';
      note = `Đề xuất theo chế độ ${regime}; kiểm tra lại mục đích sử dụng trước khi ghi sổ.`;
    } else if (sale) {
      debitAccount = isCash ? '1111' : (isBankPaid ? '1121' : '131');
      creditAccount = '511';
      vatAccount = vatAmount > 0 ? '3331' : '';
      expenseItem = 'Doanh thu bán hàng/dịch vụ';
      costCenter = 'Kinh doanh';
    } else if (docTypeId === 'receipt') {
      debitAccount = '1111';
      creditAccount = '131';
      expenseItem = 'Thu tiền khách hàng';
    } else if (docTypeId === 'payment') {
      // AI-06: Phân biệt chi lương (334) với trả NCC (331)
      // "Số lượng" bỏ dấu thành "so luong"; chỉ nhận cụm từ tiền lương.
      if (/(?<!\p{L})(?:tiền lương|trả lương|chi lương|lương tháng|ứng lương|thanh toán lương)(?!\p{L})|\b(?:tien luong|tra luong|chi luong|luong thang|ung luong)\b/u.test(String(rec.rawText || '').normalize('NFC').toLowerCase())) {
        debitAccount = '334';
        expenseItem = 'Chi trả lương nhân viên';
      } else {
        debitAccount = '331';
        expenseItem = 'Chi tiền mặt';
      }
      creditAccount = '1111';
    } else if (docTypeId === 'debit_note' || docTypeId === 'payment_order') {
      // AI-06: Không khớp từ "phiếu" (phieu) thành "phí" (phi)
      // "Chi phí ..." trả nhà cung cấp là tất toán 331, không ghi chi phí lần nữa.
      const bankFee = /(?<!chi )(?<!\p{L})(?:phí|phi) (?:chuyển tiền|chuyển khoản|chuyen tien|chuyen khoan|dịch vụ|dich vu|quản lý tài khoản|quan ly tai khoan|thường niên|thuong nien|duy trì|duy tri|sms|ngân hàng|ngan hang)/u.test(String(rec.rawText || '').normalize('NFC').toLowerCase());
      debitAccount = bankFee ? (regime === 'TT133_2016' ? '6422' : '6427') : '331';
      creditAccount = '1121';
      expenseItem = 'Chi qua ngân hàng';
    } else if (docTypeId === 'credit_note') {
      debitAccount = '1121';
      creditAccount = '131';
      expenseItem = 'Thu qua ngân hàng';
    } else if (docTypeId === 'stock_in') {
      debitAccount = '156';
      creditAccount = '331';
      expenseItem = 'Nhập kho hàng hóa';
    } else if (docTypeId === 'stock_out') {
      debitAccount = '632';
      creditAccount = '156';
      expenseItem = 'Xuất kho giá vốn';
    } else if (docTypeId === 'payroll') {
      // TT99: 6421 = chi phí nhân viên quản lý; TT133: 6421 = chi phí bán hàng, 6422 = quản lý DN
      debitAccount = regime === 'TT133_2016' ? '6422' : '6421';
      creditAccount = '334';
      expenseItem = 'Chi phí tiền lương';
    } else if (docTypeId === 'fixed_asset_doc') {
      debitAccount = '211';
      creditAccount = '331';
      expenseItem = 'Ghi tăng TSCĐ';
    } else {
      return stop('Tài liệu đối chiếu hoặc chưa có quy tắc định khoản. Cần xác minh giao dịch gốc trước khi ghi sổ.');
    }
    const baseAmt=vatAccount ? total-vatAmount : total;
    if(vatAccount && subtotal===null)note+=' Tiền hàng tạm tính bằng tổng trừ thuế. Đối chiếu bản gốc.';
    const lines = [];
    if (sale && vatAccount) {
      lines.push({ side: 'Nợ', account: debitAccount, amount: total });
      lines.push({ side: 'Có', account: creditAccount, amount: baseAmt });
      lines.push({ side: 'Có', account: vatAccount, amount: vatAmount });
    } else if (vatAccount && vatAmount > 0) {
      lines.push({ side: 'Nợ', account: debitAccount, amount: baseAmt });
      lines.push({ side: 'Nợ', account: vatAccount, amount: vatAmount });
      lines.push({ side: 'Có', account: creditAccount, amount: total });
    } else {
      lines.push({ side: 'Nợ', account: debitAccount, amount: total });
      lines.push({ side: 'Có', account: creditAccount, amount: total });
    }

    const sum=side=>lines.reduce((n,l)=>n+(l.side===side?l.amount:0),0);
    if(lines.some(l=>!Number.isSafeInteger(l.amount)||l.amount<=0||!l.account) ||
       sum('Nợ')!==total || sum('Có')!==total)
      return stop('Nợ và Có phải cùng bằng tổng thanh toán. Chưa tạo bút toán.');
    return {
      regime,
      debitAccount,
      creditAccount,
      vatAccount,
      baseAmount: baseAmt,
      vatAmount,
      totalAmount: total,
      party: sale ? getFieldVal(rec,'buyerName') : docTypeId==='vat_in' ? getFieldVal(rec,'sellerName') :
        getFieldVal(rec,'sellerName') || getFieldVal(rec,'buyerName') || getFieldVal(rec,'person') || '',
      costCenter,
      expenseItem,
      description: `${rec.docTypeName || 'Chứng từ'} #${getFieldVal(rec, 'docNo') || 'chưa rõ'} - ${getFieldVal(rec, 'reason') || expenseItem}`,
      lines,
      note
    };
  }

