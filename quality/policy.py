"""Kiểm thử chính sách lõi trên trình duyệt thật (AP02, AP04, AP05)."""


def check_policy(page):
    results = page.evaluate("""() => {
      const checks = [];
      const expect = (label, ok, detail = '') => {
        if (!ok) throw Error(label + (detail ? ': ' + detail : ''));
        checks.push(label);
      };

      // 1. computePayroll: trần BHXH/BHYT theo ngày hiệu lực (NĐ 73/2024 vs NĐ 161/2026)
      const pre = AccountingPro.computePayroll(60000000, 0, 0, 0, '2026-06-30');
      const post = AccountingPro.computePayroll(60000000, 0, 0, 0, '2026-07-01');
      expect('computePayroll trước 01/07/2026 trần 46.800.000', pre.appliedCapBhxhBhyt === 46800000 && pre.baseBB === 46800000, JSON.stringify(pre));
      expect('computePayroll từ 01/07/2026 trần 50.600.000', post.appliedCapBhxhBhyt === 50600000 && post.baseBB === 50600000, JSON.stringify(post));

      // 2. suggestAccountingEntry: bút toán VAT phải cân Nợ = Có và chặn khi thiếu tiền hàng
      const okRec = {
        docTypeId: 'vat_in',
        rawText: 'Hóa đơn GTGT dịch vụ tư vấn',
        fields: {
          subtotal: { value: '1000000' },
          vatAmount: { value: '100000' },
          total: { value: '1100000' },
          paymentMethod: { value: 'Chuyển khoản' },
        },
      };
      const okSug = SmartScanAccounting.suggestAccountingEntry(okRec);
      const debitSum = okSug.lines.filter(l => l.side === 'Nợ').reduce((s, l) => s + Number(l.amount || 0), 0);
      const creditSum = okSug.lines.filter(l => l.side === 'Có').reduce((s, l) => s + Number(l.amount || 0), 0);
      expect('suggestAccountingEntry cân đối Nợ/Có', okSug.lines.length >= 2 && debitSum === creditSum && debitSum === 1100000, JSON.stringify(okSug));

      const badRec = {
        docTypeId: 'vat_in',
        rawText: 'Hóa đơn thiếu tiền hàng',
        fields: {
          subtotal: { value: '0' },
          vatAmount: { value: '100000' },
          total: { value: '50000' },
          paymentMethod: { value: 'Chuyển khoản' },
        },
      };
      const badSug = SmartScanAccounting.suggestAccountingEntry(badRec);
      expect('suggestAccountingEntry chặn VAT > tổng tiền', Array.isArray(badSug.lines) && badSug.lines.length === 0, JSON.stringify(badSug));

      const suggest=(type,sub,tax,total)=>SmartScanAccounting.suggestAccountingEntry({
        ...okRec,docTypeId:type,fields:{...okRec.fields,subtotal:{value:sub},vatAmount:{value:tax},total:{value:total}}});
      for(const type of ['vat_in','vat_out','sales_invoice']){
        for(const [net,tax,gross] of [[10000,100000,50000],[1000000,100000,1100001],[1000000,0,0],
          [1000000,'abc',1000000],[1000000,-1,999999],[1000000,100000,''],[1000000,0.1,1000000.1],
          [0,100000,1100000],[1000000,'',1100000],[1,0,Number.MAX_SAFE_INTEGER+1]]){
          const result=suggest(type,net,tax,gross);
          expect(type+' chặn '+[net,tax,gross],result.requiresManualEntry && result.lines.length===0,JSON.stringify(result));
        }
        const sample=rate=>({...okRec,docTypeId:type,fields:{...okRec.fields,vatRate:{value:rate},
          sellerName:{value:'Bên bán'},buyerName:{value:'Bên mua'},paymentMethod:{value:'Chưa thanh toán'}}});
        for(const invalid of ['abc','1%0',-1,0,8,12]){
          const rejected=SmartScanAccounting.suggestAccountingEntry(sample(invalid));
          expect(type+' loại thuế suất sai '+invalid,rejected.requiresManualEntry&&!rejected.lines.length);
        }
        const entry=SmartScanAccounting.suggestAccountingEntry(sample(10));
        const sale=type!=='vat_in';
        expect(type+' đối tác và chiều thuế',entry.party===(sale?'Bên mua':'Bên bán')&&
          entry.lines.some(l=>l.side===(sale?'Có':'Nợ')&&l.account===(sale?'3331':'1331')&&l.amount===100000)&&
          (sale?entry.debitAccount==='131'&&entry.creditAccount==='511':entry.creditAccount==='331'),JSON.stringify(entry));
        expect(type+' thiếu thuế suất',SmartScanAccounting.validateOcrQuality(sample('')).checks.some(c=>c.id===5&&c.status==='fail'));
        for(const rate of [0,5,8,10]){
          const tax=10000*rate,gross=1000000+tax;
          const result=suggest(type,1000000,tax,gross);
          const journal=AccountingPro.buildPurchaseJournalLines({amount:gross,vatRate:rate,isGross:true});
          const calc=AuditProLibrary.calcVat(gross,rate);
          const sum=side=>result.lines.filter(l=>l.side===side).reduce((a,l)=>a+l.amount,0);
          expect(type+' VAT '+rate,calc.vat===tax && calc.net===1000000 && journal.vatAmt===tax &&
            journal.netAfterDisc===1000000 && result.baseAmount===1000000 && result.vatAmount===tax &&
            sum('Nợ')===gross && sum('Có')===gross && (!tax || result.vatAccount===(type==='vat_in'?'1331':'3331')),JSON.stringify(result));
        }
      }
      expect('Không ngầm đoán hướng hóa đơn',!suggest('vat_invoice',100,10,110).lines.length);
      const qc=(value,confidence,verified=false,bbox=null)=>SmartScanAccounting.validateOcrQuality({
        ...okRec,fields:{sellerName:{value,confidence,verified,bbox}}}).checks.find(x=>x.id===11).status;
      for(const [conf,mark] of [[94,'warn'],[95,'pass'],[100,'pass'],[undefined,'warn'],[101,'warn']])
        expect('Độ tin cậy '+conf,qc('Công ty',conf)===mark);
      expect('Giữ số 0 cần xác nhận',qc(0,94)==='warn');
      expect('Lấy điểm thấp hơn giữa trường và vùng ảnh',qc('Tên',98,false,{confidence:55})==='warn');
      expect('Đã xác nhận theo gốc',qc('Tên',88,true)==='pass');
      const badLine=SmartScanAccounting.validateOcrQuality({...okRec,lineItems:[{qty:2,unitPrice:3,amount:1000000}]});
      expect('Chặn dòng sai dù tổng khớp',badLine.checks.some(x=>x.id==='line0'&&x.status==='fail'));
      for(const type of ['request','quote','acceptance','handover','tax_return','bank_statement','contract','other','unmapped']){
        const x=suggest(type,100000,0,100000);
        expect('Không ghi tài liệu tham chiếu '+type,x.requiresManualEntry&&!x.lines.length);
      }
      for(const [date,total,warn] of [['2025-06-30',6000000,false],['2025-06-30',20000000,true],['2025-07-01',4999999,false],['2025-07-01',5000000,true]]){
        const x=SmartScanAccounting.validateOcrQuality({...okRec,fields:{total:{value:total},docDate:{value:date},paymentMethod:{value:'Tiền mặt'}}});
        expect('Ngưỡng GTGT '+date+' '+total,(x.checks.find(i=>i.id===12).status==='warn')===warn);
      }
      for(const [desc,cols,dir] of [['Ghi no','21.000.000 0 50.000.000','debit'],['Ghi co','0 21000000 50000000','credit'],['Ghi co','21000000 0 50000000','unknown'],['Ghi no','10000 20000 50000000','unknown']]){
        const t=SmartScanAccounting.extractStructuredData('12/12/2026 FT123 '+desc+' '+cols,'bank_statement',[]).bankTxs[0];
        expect('Sao kê '+desc+' '+cols,t?.direction===dir&&t.balance===50000000&&
          (dir==='unknown'?t.needsConfirmation&&t.amount===null:t.amount===21000000));
      }
      const bill={id:'h',ref:'HD1',amount:110000000},first={id:'a',ref:'A',amount:60000000},second={id:'b',ref:'B',amount:45000000};
      const paid=legs=>AuditEvidence.settlements([bill],legs);
      expect('Cộng hai lần trả',paid([first,second]).delta===-5000000);
      expect('Không cộng lại mã chuyển tiền',paid([first,{...second,ref:'A'}]).delta===null);
      expect('Thiếu tiền không mặc định 0',paid([{...first,amount:''}]).delta===null);
      expect('Nhiều hóa đơn nhiều khoản',AuditEvidence.settlements([bill,{id:'2',ref:'HD2',amount:10000000}],[first,{...second,amount:60000000}]).delta===0);
      const pdf=SmartScanAccounting.reviewPdfPages;
      expect('PDF khác số hóa đơn',pdf(['Số hóa đơn: 12','Số hóa đơn: 13']).stop);
      expect('PDF thiếu trang',pdf(['Trang 1/3','Trang 3/3']).stop);
      expect('PDF trang trùng',pdf(['Dòng 1','Dòng 1']).stop);
      expect('PDF cùng số đủ trang',!pdf(['Số hóa đơn: 12 Trang 1/2','Số hóa đơn: 12 Trang 2/2']).stop);
      const doc={id:'doc',audit_id:'audit',doc_number:'123',doc_type:'Hóa đơn',tax_code:'0101234567',vendor:'Công ty A',doc_date:'2026-01-02',total:100000};
      const finding={audit_id:'audit',doc_refs:['doc']};
      const index=AuditEvidence.indexDocs([doc]);
      const closed={...finding,status:'Đã đóng',evidenceSnapshot:AuditEvidence.recheck(finding,index).stamp};
      const scopeA={id:'audit',code:'KT'},scopeB={id:'other',code:'KT'};
      const rowsScoped=[{...closed,audit_code:'KT'},{audit_id:'other',audit_code:'KT'}];
      const scopeCheck=(rows,others=[scopeB])=>AuditEvidence.scopedFindings(scopeA,[scopeA,...others],rows);
      expect('Trùng mã nhưng khác ID',scopeCheck(rowsScoped).length===1&&scopeCheck(rowsScoped)[0]===rowsScoped[0]);
      expect('Không trộn hai hồ sơ thiếu mã',AuditEvidence.scopedFindings({id:'audit'},[],[closed,{audit_id:'other'}]).length===1);
      expect('Chặn mã cũ không duy nhất',scopeCheck([{audit_code:'KT'}])===null);
      expect('Giữ hồ sơ cũ mã duy nhất',scopeCheck([{audit_code:'KT'}],[]).length===1);
      const changed=AuditEvidence.current([closed],[{...doc,vat:990}]);
      expect('Đổi VAT giữ nguyên tổng',changed[0].status==='Mở'&&changed[0].needsEvidenceReview);
      expect('Giữ nguyên lịch sử',closed.status==='Đã đóng'&&AuditEvidence.current([closed],[doc])[0].status==='Đã đóng');
      expect('Bằng chứng giữ nguyên',!AuditEvidence.recheck(closed,index).reopen);
      for(const change of [{deletedAt:'2026-01-04'},{audit_id:'other'},{total:200000},{status:'pending'}])
        expect('Mở lại khi nguồn đổi '+Object.keys(change)[0],AuditEvidence.recheck(closed,AuditEvidence.indexDocs([{...doc,...change}])).reopen);
      expect('Trùng bản gốc',AuditEvidence.recheck(closed,AuditEvidence.indexDocs([doc,{...doc,id:'d2'}])).reopen);
      const leg=(kind,id)=>({...doc,id,doc_number:id,doc_type:kind});
      const mixed=AuditEvidence.inspect([doc,leg('Phiếu chi','pc'),leg('Giấy báo Có','bc')]);
      expect('Chặn cộng thu với chi',!mixed.results.length&&mixed.issues.some(x=>x.includes('cả thu và chi')));
      const paired=AuditEvidence.inspect([doc,leg('Phiếu chi','pc'),leg('Giấy báo Nợ','bn')]);
      expect('Không cộng hai nguồn cùng giao dịch',!paired.issues.length&&paired.results.length===2);
      expect('Không đóng bằng chứng từ đã hủy',AuditEvidence.recheck(finding,AuditEvidence.indexDocs([{...doc,status:'Đã hủy'}])).issues.length>0);
      const series=Array.from({length:6},(_,i)=>({...doc,id:'d'+i,doc_date:'2026-01-0'+(i+1),doc_number:String(i),total:i===5?350000:100000}));
      const busy=Array.from({length:50},(_,i)=>({...series[5],id:'n'+i,doc_number:'N'+i,total:100000}));
      expect('Không mất lịch sử khi cùng ngày có 50 hóa đơn',AuditEvidence.plan('audit',[...series.slice(0,5),...busy,series[5]],[]).length===1);
      expect('Giá trị so với trung vị',AuditEvidence.plan('audit',series,[]).length===1);
      // 3. computeMateriality: PM theo tỷ lệ chọn và trivial = 5% OM
      const mat = AccountingPro.computeMateriality('revenue', 1, 75);
      if (mat.valid) {
        expect('computeMateriality trivial = 5% OM', mat.trivial === Math.round(mat.overall * 0.05), JSON.stringify(mat));
        expect('computeMateriality PM = 75% OM', mat.performance === Math.round(mat.overall * 0.75), JSON.stringify(mat));
      } else {
        expect('computeMateriality trả lỗi hợp lệ khi thiếu cơ sở', typeof mat.warning === 'string' && mat.warning.length > 0, JSON.stringify(mat));
      }

      // 4. queryAiLocal: trả lời cục bộ không rỗng, không ném lỗi
      const aiText = AccountingPro.queryAiLocal('Tổng quan số liệu kỳ này?');
      expect('queryAiLocal trả chuỗi hợp lệ', typeof aiText?.text === 'string' && aiText.text.trim().length > 0, JSON.stringify(aiText));

      return checks;
    }""")
    assert len(results) >= 124, 'Thiếu ca kiểm tra policy'
    print('Policy checks', len(results), results)
