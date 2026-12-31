  /* ==================== v9.30: PARSER HÓA ĐƠN ĐIỆN TỬ XML CHUẨN TCT ==================== */
  function _xmlTag(src, tag) {
    const re = new RegExp('<(?:[\\w-]+:)?' + tag + '(?:\\s[^>]*)?>([\\s\\S]*?)<\\/(?:[\\w-]+:)?' + tag + '>', 'i');
    const m = String(src || '').match(re);
    if (!m) return '';
    return m[1]
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function _xmlBlock(src, tag) {
    const re = new RegExp('<(?:[\\w-]+:)?' + tag + '(?:\\s[^>]*)?>([\\s\\S]*?)<\\/(?:[\\w-]+:)?' + tag + '>', 'i');
    const m = String(src || '').match(re);
    return m ? m[1] : '';
  }

  function parseVietnamEInvoiceXml(xmlText) {
    let raw = String(xmlText || '');
    if(/<!DOCTYPE\b/i.test(raw))return {ok:false,error:'Không hỗ trợ khai báo DTD trong hóa đơn.'};
    let malformed=false;
    // Keep CDATA as text. Comments and processing instructions cannot supply invoice fields.
    if(typeof global.DOMParser==='function' && typeof global.XMLSerializer==='function'){
      const doc=new global.DOMParser().parseFromString(raw,'application/xml');
      malformed=!!doc.querySelector('parsererror');
      if(!malformed){
        const walker=doc.createTreeWalker(doc,8|64|128);
        const nodes=[];
        while(walker.nextNode())nodes.push(walker.currentNode);
        for(const node of nodes){
          if(node.nodeType===4)node.replaceWith(doc.createTextNode(node.data));
          else if(node.nodeType!==3)node.remove();
        }
        raw=new global.XMLSerializer().serializeToString(doc);
      }
    }
    if (!/<(?:[\w-]+:)?(?:HDon|NDHDon|TTChung|DLHDon)\b/i.test(raw)) {
      return { ok: false, error: 'Không phải cấu trúc hóa đơn điện tử XML chuẩn Tổng cục Thuế (thiếu thẻ HDon/TTChung/NDHDon).' };
    }
    const ttChung = _xmlBlock(raw, 'TTChung') || raw;
    const nban = _xmlBlock(raw, 'NBan');
    const nmua = _xmlBlock(raw, 'NMua');
    const ttoan = _xmlBlock(raw, 'TToan') || raw;

    const formNo = _xmlTag(ttChung, 'KHMSHDon');
    const symbol = _xmlTag(ttChung, 'KHHDon');
    const docNo = _xmlTag(ttChung, 'SHDon');
    const docDate = _xmlTag(ttChung, 'NLap').slice(0, 10);
    const currency = (_xmlTag(ttChung, 'DVTTe') || 'VND').toUpperCase();
    const sellerName = _xmlTag(nban, 'Ten');
    const sellerTax = _xmlTag(nban, 'MST');
    const sellerAddr = _xmlTag(nban, 'DChi');
    const buyerName = _xmlTag(nmua, 'Ten');
    const buyerTax = _xmlTag(nmua, 'MST');

    const invalidXmlNums = [];
    const numOf = (s, fieldName) => {
      const rawStr = String(s || '').trim().replace(/\s+/g, '');
      if (!rawStr) return 0;
      const neg = rawStr.startsWith('-');
      if(!/^-?\d+(?:[.,]\d+)*$/.test(rawStr)){invalidXmlNums.push(fieldName||rawStr);return 0;}
      let body = rawStr.replace(/^-/, '');
      if (!body) return 0;
      // Phân biệt dấu nghìn VN (1.234.567 hoặc 1.234.567,50) vs số thập phân quốc tế (1,234.56)
      if (body.includes('.') && body.includes(',')) {
        if (body.lastIndexOf(',') > body.lastIndexOf('.')) body = body.replace(/\./g, '').replace(',', '.');
        else body = body.replace(/,/g, '');
      } else if (/^\d{1,3}(\.\d{3})+$/.test(body) && !/^0\./.test(body) && /^(VND|VNĐ)$/.test(currency)) {
        body = body.replace(/\./g, '');
      } else if (/^\d{1,3}(,\d{3})+$/.test(body)) {
        body = body.replace(/,/g, '');
      } else {
        body = body.replace(',', '.');
      }
      const n = Number(body);
      if (!Number.isFinite(n)) { invalidXmlNums.push(fieldName||rawStr); return 0; }
      return Math.round(neg ? -n : n);
    };
    const subTotal = numOf(_xmlTag(ttoan, 'TgTCThue'), 'TgTCThue');
    const vatAmount = numOf(_xmlTag(ttoan, 'TgTThue'), 'TgTThue');
    const total = numOf(_xmlTag(ttoan, 'TgTTTBSo'), 'TgTTTBSo');
    // L14: Tách nhiều mức thuế suất theo từng thẻ <LTSuat>
    const rateNumber=t=>/^\d{1,3}(?:[.,]\d+)?%$/.test(t)?Number(t.slice(0,-1).replace(',','.')):NaN;
    const taxBreakdown = [];
    const ltRe = /<(?:[\w-]+:)?LTSuat\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?LTSuat>/gi;
    let ltMatch;
    while ((ltMatch = ltRe.exec(raw)) !== null) {
      const blk = ltMatch[1];
      const rTxt = _xmlTag(blk, 'TSuat');
      const rNum = rateNumber(rTxt);
      const thTien = numOf(_xmlTag(blk, 'ThTien'), 'ThTien');
      const tThue = numOf(_xmlTag(blk, 'TThue'), 'TThue');
      if (rTxt || thTien || tThue) {
        taxBreakdown.push({
          taxRateText: rTxt || (Number.isFinite(rNum) ? `${rNum}%` : ''),
          rate: Number.isFinite(rNum) && rTxt.includes('%') ? rNum : null,
          taxableAmount: thTien,
          taxAmount: tThue
        });
      }
    }
    const distinctRates = Array.from(new Set(taxBreakdown.map((b) => b.rate).filter((r) => r !== null)));
    const hasMixedRates = distinctRates.length > 1;
    const vatRateRaw = _xmlTag(raw, 'TSuat');
    const vatRateNum = rateNumber(vatRateRaw);
    const vatRate = hasMixedRates
      ? distinctRates[0]
      : (distinctRates.length === 1
          ? distinctRates[0]
          : (Number.isFinite(vatRateNum) && vatRateRaw.includes('%') ? vatRateNum : null));
    const vatRateLabel = hasMixedRates ? distinctRates.map((r) => `${r}%`).join(' + ') : /^\d+%$/.test(vatRateRaw)?`${vatRate}%`:'CẦN XÁC NHẬN';
    // TChat 4 là dòng ghi chú, không phải hàng hóa.
    const repeated=(block,keys)=>keys.some(tag=>(block.match(new RegExp('<(?:[\\w-]+:)?'+tag+'(?=[\\s/>])','gi'))||[]).length>1);
    const goodsRows = Array.from(raw.matchAll(/<(?:[\w-]+:)?HHDVu\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?HHDVu>/gi), (m) => m[1])
      .filter((b) => !(_xmlTag(b, 'TChat') === '4' && !repeated(b,['TChat','ThTien','SLuong','DGia','STCKhau']) && ['ThTien','SLuong','DGia','STCKhau'].every(k=>/^(?:0+(?:\.0+)?)?$/.test(_xmlTag(b,k)))));
    const itemCount = goodsRows.length;
    // XML decimals are not Vietnamese thousands separators. Ambiguous values require review.
    const items=[];
    const ambiguousVnd=/^(VND|VNĐ)$/.test(currency)&&['TgTCThue','TgTThue','TgTTTBSo'].some(k=>/^[1-9]\d{0,2}\.\d{3}$/.test(_xmlTag(ttoan,k)));
    let unsafeInvoice=malformed||!docNo||!sellerTax||!['VND','VNĐ'].includes(currency)||ambiguousVnd||hasMixedRates || !/^\d+%$/.test(vatRateRaw) ||
      !['TgTCThue','TgTThue','TgTTTBSo'].every(k=>/^\d+(?:\.0+)?$/.test(_xmlTag(ttoan,k))&&Number.isSafeInteger(Number(_xmlTag(ttoan,k))));
    if(repeated(raw,['HTTToan','DLHDon','TTChung','NBan','NMua','TToan','KHHDon','DVTTe','KHMSHDon'])||
       [nban,nmua].some(b=>repeated(b,['Ten','MST']))||!_xmlTag(ttChung,'DVTTe')||
       !/^\d{4}-\d\d-\d\d$/.test(_xmlTag(ttChung,'NLap'))||!Number.isFinite(Date.parse(docDate))||
       new Date(docDate).toISOString().slice(0,10)!==docDate)unsafeInvoice=true;
    const decimal=(block,key)=>{
      const t=_xmlTag(block,key);
      return /^\d+(?:\.\d+)?$/.test(t)&&Number.isFinite(+t)?+t:null;
    };
    for(const b of goodsRows){
      const name=_xmlTag(b,'THHDVu'),unit=_xmlTag(b,'DVTinh');
      const qty=decimal(b,'SLuong'),unitPrice=decimal(b,'DGia'),amount=decimal(b,'ThTien');
      const rate=_xmlTag(b,'TSuat');
      const _expXmlAmt=AuditInput.roundedProduct(Number(qty),Number(unitPrice),1);
      if(repeated(b,['SLuong','DGia','ThTien','TSuat','THHDVu','DVTinh','TChat','STCKhau'])||!name||!(qty>0)||unitPrice===null||!Number.isSafeInteger(amount)||!Number.isSafeInteger(_expXmlAmt)||amount!==_expXmlAmt||
         rate&&rate!==vatRateRaw||Number(_xmlTag(b,'STCKhau'))||!['','1'].includes(_xmlTag(b,'TChat')))unsafeInvoice=true;
      const lineRate=rateNumber(rate);
      if(rate && (!Number.isFinite(lineRate)||lineRate>100)) unsafeInvoice=true;
      items.push({name,unit,qty,unitPrice,amount,...(Number.isFinite(lineRate)&&lineRate<=100?{vatRate:lineRate}:{})});
    }
    const tags=[...raw.matchAll(/<(?:[\w-]+:)?TSuat\b[^>]*>([^<]*)</gi)].map(m=>m[1].trim());
    if(tags.some(t=>t!==vatRateRaw))unsafeInvoice=true;
    if(items.length!==itemCount || items.length&&items.reduce((n,x)=>n+x.amount,0)!==subTotal)unsafeInvoice=true;
    if(taxBreakdown.length && (taxBreakdown.some(x=>x.rate===null||x.taxAmount!==AuditInput.vatVnd(x.taxableAmount,x.rate))||
      taxBreakdown.reduce((n,x)=>n+x.taxableAmount,0)!==subTotal||taxBreakdown.reduce((n,x)=>n+x.taxAmount,0)!==vatAmount))unsafeInvoice=true;
    if(subTotal+vatAmount!==total||!Number.isSafeInteger(total)||total<=0||
       ![0,5,8,10].includes(vatRate)||AuditInput.vatVnd(subTotal,vatRate)!==vatAmount)unsafeInvoice=true;
    for(const tag of ['TgTCThue','TgTThue','TgTTTBSo','SHDon','NLap']){
      const pattern=new RegExp('<(?:[\\w-]+:)?'+tag+'(?:\\s|>)','gi');
      if((raw.match(pattern)||[]).length!==1)unsafeInvoice=true;
    }
    const paymentMethod = _xmlTag(ttChung, 'HTTToan') || _xmlTag(raw, 'HTTToan') || '';
    const _pmLow = String(paymentMethod).toLowerCase();
    const mode=_pmLow.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
    const payKind = AuditInput.paymentKind(paymentMethod);
    const _isCashXml = payKind==='cash' && /^(?:tm|tien mat|cash|111\d*)$/.test(mode);
    const _isBankXml = payKind==='bank' && /^(?:ck|chuyen khoan|ngan hang|bank|112\d*)$/.test(mode);
    const uncertain=!!mode&&!_isCashXml&&!_isBankXml||repeated(raw,['HTTToan']);
    const invoiceDirection=(() => {
        try {
          const ownMst = companyIdentity(true).mst;
          const sMst = String(sellerTax || '').replace(/[^\d]/g, '');
          const bMst = String(buyerTax || '').replace(/[^\d]/g, '');
          if (sMst && sMst===bMst) return 'unknown';
          if (ownMst && sMst && sMst === ownMst) return 'sale';
          if (ownMst && bMst && bMst === ownMst) return 'purchase';
        } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:part-smart-scan-accounting-08-xml-invoice]', e && e.message ? e.message : e); }
        return 'unknown';
      })();
    const warnings = [];
    if(ambiguousVnd)warnings.push('Dấu chấm có thể là phân cách nghìn hoặc thập phân. Đối chiếu số tiền gốc trước khi ghi.');
    if(uncertain)warnings.push('Cần kiểm tra chứng từ thanh toán trước khi chọn tài khoản tiền.');
    if(invalidXmlNums.length){unsafeInvoice=true;warnings.push('Giá trị số không hợp lệ trong XML ('+Array.from(new Set(invalidXmlNums)).join(', ')+') — không tự quy về 0, cần kiểm tra tệp gốc.');}
    if(unsafeInvoice)warnings.push('CẦN XÁC NHẬN · Kiểm tra trường gốc, dòng hàng và bảng thuế XML.');
    if (currency !== 'VND' && currency !== 'VNĐ') {
      warnings.push(`Ngoại tệ ${currency} — cần quy đổi sang VNĐ theo tỷ giá xác nhận trước khi ghi sổ.`);
    }
    if (!docNo) warnings.push('Thiếu số hóa đơn (SHDon).');
    if (!sellerTax) warnings.push('Thiếu MST người bán (NBan/MST).');
    const _has8PctXml = Number(vatRate) === 8 || (Array.isArray(taxBreakdown) && taxBreakdown.some((t) => Number(t.rate) === 8));
    if (_has8PctXml && docDate && ((typeof AuditInput!=='undefined'&&AuditInput.isVat8Transition)?AuditInput.isVat8Transition(docDate):(String(docDate) >= '2026-12-25' && String(docDate) <= '2026-12-31'))) {
      warnings.push('CẢNH BÁO GIAO THỜI · Thuế suất GTGT 8% · NQ 204/2025/QH15 và Điều 1, khoản 1 Điều 2 NĐ 174/2025/NĐ-CP giảm 2% đến hết 31/12/2026; từ 01/01/2027 các nhóm này quay lại 10% theo Luật Thuế GTGT 2024. Kiểm tra ngày giao dịch, điều chỉnh và văn bản mới trước khi xác định thuế suất.');
    }
    if (_has8PctXml && docDate && String(docDate) >= '2027-01-01') {
      warnings.push('CẢNH BÁO GIAO THỜI · Thuế suất GTGT 8% · NQ 204/2025/QH15 và Điều 1, khoản 1 Điều 2 NĐ 174/2025/NĐ-CP giảm 2% đến hết 31/12/2026; từ 01/01/2027 các nhóm này quay lại 10% theo Luật Thuế GTGT 2024. Kiểm tra ngày giao dịch, điều chỉnh và văn bản mới trước khi xác định thuế suất.');
    }
    const cashNote=scanCashWarning(docDate,total);
    if(invoiceDirection!=='sale'&&!uncertain&&_isCashXml&&cashNote)warnings.push(cashNote);

    if (subTotal > 0 && vatAmount >= 0 && subTotal + vatAmount !== total) {
      warnings.push(`Lệch cộng tổng: Tiền hàng (${subTotal}) + Thuế (${vatAmount}) ≠ Tổng thanh toán (${total}).`);
    }

    const summaryText = [
      `HÓA ĐƠN ĐIỆN TỬ XML (${formNo}${symbol})`,
      `Số HĐ: ${docNo || '—'} | Ngày: ${docDate || '—'} | Tiền tệ: ${currency}`,
      `Người bán: ${sellerName || '—'} | MST: ${sellerTax || '—'}`,
      `Người mua: ${buyerName || '—'} | MST: ${buyerTax || '—'}`,
      `Tiền hàng: ${subTotal.toLocaleString('vi-VN')} | GTGT (${vatRateLabel}): ${vatAmount.toLocaleString('vi-VN')} | Tổng cộng: ${total.toLocaleString('vi-VN')}`,
      `Số dòng hàng hóa: ${itemCount}`,
      warnings.length ? `Cảnh báo: ${warnings.join(' | ')}` : 'Trạng thái: Hợp lệ cấu trúc XML — sẵn sàng xác nhận ghi sổ.'
    ].join('\n');

    return {
      ok: true,
      formNo, symbol, docNo, docDate, currency, items, unsafeInvoice,
      sellerName, sellerTax, sellerAddr,
      vatRate, vatRateLabel, hasMixedRates, taxBreakdown,
      buyerName, buyerTax,
      subTotal, vatAmount, total, itemCount, paymentMethod,
      invoiceDirection,
      suggestedEntry: invoiceDirection==='sale'?{
        debit:uncertain?'131':_isCashXml?'1111':_isBankXml?'1121':'131',
        credit:'511',vatCredit:vatAmount>0?'3331':'',vatDebit:'',
        note:'Hóa đơn bán ra. Kiểm tra thanh toán, thời điểm ghi nhận doanh thu và thuế đầu ra.'
      }:invoiceDirection==='purchase'?{
        debit: '',
        vatDebit: vatAmount > 0 ? '1331' : '',
        credit: uncertain?'331':_isCashXml ? '1111' : (_isBankXml ? '1121' : '331'),
        note: `Hóa đơn mua vào (Có ${uncertain?'331':_isCashXml ? '1111' : (_isBankXml ? '1121' : '331')}) — chọn đúng TK Nợ (156/152/211/642...) theo bản chất hàng hóa, dịch vụ trước khi ghi sổ.`
      }:{
        debit: '',
        vatDebit: '',
        credit: '',
        note: 'Chưa xác định chiều hóa đơn (mua vào/bán ra) — đối chiếu MST công ty và chọn TK Nợ/Có trước khi ghi sổ.'
      },
      warnings,
      summaryText
    };
  }
  /* ==================== END PARSER XML TCT ==================== */

  global.SmartScanAccounting = {
    scanProfileMst, currentCompanyMst,
    STORAGE_KEY,
    SCHEMA_VERSION,
    DOC_TYPES,
    WORKFLOW_STEPS,
    reviewPdfPages, ledgerEvidence, readCases, reviewBatch, confirmCase, ledgerChanged,
    resetAccountView(){
      verifiedSources.clear();
      activeRecordId=selectedFieldKey=null;
      statusMessage='';
      uiView='home';
      loadStore();
      render();
    },
    loadStore,
    scanIsCurrent,
    saveStore,
    getStore: function () { return store || loadStore(); },
    detectDocumentCorners,
    computeHomography,
    applyFilterToImageData,
    computeDHashFromImageData,
    hammingDistanceHex,
    buildMultiPagePdf,
    parseVietnamEInvoiceXml,
    classifyDocument,
    parseVietnameseAmountWords,
    extractStructuredData,
    validateOcrQuality,
    detectDuplicates,
    suggestAccountingEntry,
    runAnalysisPipeline,
    confirmAndPostToAccounting,
    newScanRecord,
    BLOB_DB_NAME,
    stripHeavyBlobsForLocalStorage,
    hydrateRecordImages, scanEvidence,
    openTask, renderPanel,
    render
  };
})(typeof window !== 'undefined' ? window : globalThis);
