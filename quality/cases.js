async()=>{
const res=[],el=id=>document.getElementById(id)
let group='Ngoại suy'
function T(name,expected,f){let got;try{got=f()}catch(e){got=e.message}res.push({group,name,expected,got:got??null,pass:got===expected})}
const d={id:'d',doc_number:'01',vendor:'An Phát',doc_date:'2026-12-10',total:10000},a=AccountingPro
const proj=(...x)=>projectMisstatement(...x)
T('Sai sót −100 trên mẫu 200, tổng thể 2.000, PM 500. Ghi chú ≥ PM',true,()=>proj(-100,200,2000,'random',500).note.includes('≥ PM'))
T('Từ chối mẫu 200 vượt tổng thể 100',null,()=>proj(10,200,100).projected_error)
T('Sai sót abc phải chặn ngoại suy',null,()=>proj('abc',100,200).projected_error)
T('Giữ dấu −1 khi ngoại suy từ 2 lên 3, làm tròn đối xứng',-2,()=>proj(-1,2,3).projected_error)
T('Đối chứng dự phóng kế toán dùng trị tuyệt đối của −10/100 × 200',20,()=>a.projectMisstatement(-10,100,200).projected)
T('Phương pháp không xác định không được ngoại suy',false,()=>proj(20,100,200,'?').extrapolated)
group='Chất lượng dữ liệu'
const dq=(r,o)=>runDataQualityAudit(r,o)
T('Tệp 0 dòng không được đạt',false,()=>dq([]).pass)
T('Ngày 30/02/2026 không tồn tại',false,()=>dq([{...d,doc_date:'2026-02-30'}]).pass)
T('Tổng tiền true không phải 1 đồng',false,()=>dq([{...d,total:true}]).pass)
T('Không dùng số vượt 2^53 làm tổng kiểm soát',false,()=>dq([{...d,total:'9007199254740993'}]).pass)
T('Kỳ tháng 12 có ngày bắt đầu sau ngày kết thúc phải báo lỗi',false,()=>dq([d],{periodStart:'2026-12-20',periodEnd:'2026-12-01'}).pass)
T('Không báo trùng giữa hai hồ sơ độc lập A và B',true,()=>dq([{...d,audit_id:'A'},{...d,id:'b',audit_id:'B'}]).pass)
T('Cùng NCC, số hóa đơn 01 và 0001 cùng ngày, tiền. Phải cảnh báo trùng',false,()=>dq([d,{...d,id:'b',doc_number:'0001'}]).pass)
T('Điều chỉnh −100.000 −10.000 nhưng tổng −90.000, chênh tuyệt đối',20000,()=>evalMathMismatch(-100000,-10000,-90000)?.absDiff||0)
T('Không kết luận lệch số học khi thiếu tiền hàng, chỉ có VAT 5.000',null,()=>evalMathMismatch(null,5000,55000)?.diff??null)
T('Trang nguồn 1,5 phải dùng trang dự phòng 4',4,()=>normalizeSourceLocations([{page:1.5}],{page:4})[0].page)
T('Đã kiểm tra nhưng doc_refs chỉ chứa mã không tồn tại',1,()=>{APP.audits=[{id:'A',checklist:[{result:'Đạt',doc_refs:['gone']}]}];return computeTraceabilityBlindSpots('A').procs_without_evidence})
group='Phân tích tài chính'
const fin=(o)=>runFinancialAnalysis([{...d,...o}])
T('Chi 10.000 và hoàn 3.000, tổng phải khớp biến động tháng',7000,()=>runFinancialAnalysis([d,{...d,total:-3000}]).total_spend)
T('TM là tiền mặt',10000,()=>fin({payment_method:'TM'}).cash_total)
T('Chưa thanh toán không phải chuyển khoản',0,()=>fin({payment_method:'Chưa thanh toán'}).non_cash_total)
T('Thiếu số thuế không được tính vào nhóm 0%',0,()=>fin({subtotal:10000}).vat_rate_buckets['0%'])
T('840/10.000 là 8,4%, không làm tròn thành 8%',1,()=>fin({subtotal:10000,vat:840}).vat_rate_buckets['Khác'])
T('Kỳ 2026-13 không xuất hiện trên biểu đồ tháng',0,()=>fin({doc_date:'2026-13-02'}).monthly_trend.length)
T('Gộp cùng NCC khi chỉ khác chữ hoa',1,()=>runFinancialAnalysis([d,{...d,vendor:'AN PHÁT'}]).top_vendors.length)
T('Phân biệt hai NCC cùng tên khác MST',2,()=>runFinancialAnalysis([{...d,tax_code:'0123456789'},{...d,tax_code:'0123456788'}]).top_vendors.length)
group='Đối chiếu thông minh'
const rec=(l,b)=>runSmartReconciliation(l,b)
const match=(l,b)=>rec([{...d,...l}],[{...d,...b}]).match_rate_pct
T('Dòng 10.500 không chiếm giao dịch 10.000 khớp chính xác của dòng sau',1,()=>rec([{...d,total:10500},d],[d]).exact_matches.length)
T('Thiếu NCC không ghép với NCC bất kỳ',0,()=>match({vendor:''},{}))
T('Hai khoản tiền lỗi abc và xyz không khớp',0,()=>match({total:'abc'},{total:'xyz'}))
T('Ngày sai lịch ở hai nguồn không thể khớp',0,()=>match({doc_date:'2026-02-31'},{doc_date:'2026-02-31'}))
T('Không ghép thu 400 với chi −400 trong dung sai 1.000',0,()=>match({total:400},{total:-400}))
T('Hai ứng viên y hệt phải để chờ xác minh',0,()=>rec([d],[{...d,id:'B1'}, {...d,id:'B2'}]).match_rate_pct)
T('Đối chiếu khác hồ sơ kiểm toán A và B',0,()=>match({audit_id:'A'},{audit_id:'B'}))
T('Dòng null phía ngân hàng phải giữ lại để rà soát',1,()=>rec([d],[null]).unmatched_bank.length)
T('Khác tiền tệ USD và VND không khớp trực tiếp',0,()=>match({currency:'USD'},{currency:'VND'}))
group='CSV và phân tích tổng thể'
const head='ref,date,vendor,amount,approver\n',parse=s=>parseDelimitedText(head+s)
T('Tên NCC xuống dòng trong ngoặc kép chỉ tạo 1 giao dịch',1,()=>parse('A,2026-12-01,"An\nPhát",120,B').length)
T('Dư cột do nhập 1,000 không bọc nháy, không nhận thành 1',true,()=>!!parse('A,2026-12-01,X,1,000,B')[0]?.amountInvalid)
T('Không ghép nhóm nghìn sai 1 00 0 thành 1000',true,()=>parse('A,2026-12-01,X,1 00 0,B')[0].amountInvalid)
T('Không cộng USD vào tổng VND',true,()=>parse('A,2026-12-01,X,100 USD,B')[0].amountInvalid)
T('Không dùng cột thuế VAT thay tổng tiền còn thiếu',true,()=>!!parseDelimitedText('ref,date,vendor,vat\nA,2026-12-01,X,500')[0]?.amountInvalid)
T('Thiếu người duyệt không dùng cột ghi chú làm người duyệt','',()=>parseDelimitedText('ref,date,vendor,amount,note\nA,2026-12-01,X,100,abc')[0].approver)
const ana=s=>{el('anaCsvInput').value=s?head+s:'';APP.prefs.splitThreshold=20000000;el('anaWindowDays').value='7';runFullPopulationAnalytics();return APP.analyticsAnomalies}
const split=s=>ana(s).filter(x=>x.type.startsWith('Chia nhỏ')).length
T('Không tự ghép hai NCC bỏ trống thành cụm chia nhỏ',0,()=>split('A,2026-12-01,,15000000,N\nB,2026-12-01,,12000000,N'))
T('Khoản hoàn −10 triệu không che 2 khoản chi 11 triệu',1,()=>split('A,2026-12-01,X,11000000,N\nB,2026-12-02,X,-10000000,N\nC,2026-12-03,X,11000000,N'))
T('Hai NCC dùng cùng dãy tham chiếu A,B phải phát hiện hai cụm',2,()=>split(['X','Y'].map(x=>'A,2026-12-01,'+x+',11000000,N\nB,2026-12-02,'+x+',12000000,N').join('\n')))
T('Nhập trống sau lần chạy hợp lệ phải xóa kết quả cũ',0,()=>{ana('A,2026-12-01,X,100,N');ana('');return APP.analyticsRows.length})
T('Tên NCC constructor phải xử lý bình thường',0,()=>split('A,2026-12-01,constructor,100,N'))
T('Số tiền sai vẫn báo thiếu phê duyệt độc lập',true,()=>ana('A,2026-12-01,X,abc,').some(x=>x.type==='Thiếu người duyệt'))
T('Không báo giao dịch trùng khi cả hai cùng thiếu ngày',false,()=>ana('A,,X,100,N\nB,,X,100,N').some(x=>x.type.startsWith('Trùng')))
group='Kế toán'
const inv=s=>a.parseBulkInvoicesCsv('code,date,type,partner,amount,vat\n'+s)
T('CSV hóa đơn ngày 31/02 không đưa vào danh sách nhận dạng hợp lệ',0,()=>inv('A,2026-02-31,mua,ABC,110,10').vouchers.length)
T('Chặn hai cột amount mâu thuẫn 110 và 220',0,()=>a.parseBulkInvoicesCsv('code,date,type,partner,amount,vat,amount\nA,2026-12-01,mua,ABC,110,10,220').vouchers.length)
T('CSV thuế suất chèn % giữa chữ số 1%0 không phải 10%',0,()=>inv('A,2026-12-01,mua,ABC,110,1%0').vouchers.length)
T('Dấu nháy kép nằm giữa tên không bọc nháy phải báo dòng lỗi',1,()=>inv('A,2026-12-01,mua,A"B,110,10').skipped)
T('GL dạng TKNo/TKCo giữ ghi chú dòng','Phí',()=>a.parseBulkJournalCsv('MaBT,Ngay,TKNo,TKCo,SoTien,GhiChu\nA,2026-12-01,6421,1111,100,Phí').entries[0].lines[0].note||'')
T('GL có hai sơ đồ định khoản mâu thuẫn không được chọn ngầm một sơ đồ',0,()=>a.parseBulkJournalCsv('MaBT,Ngay,TKNo,TKCo,SoTien,TK,No,Co\nA,2026-12-01,6421,1111,100,1121,200,0').entries.length)
T('Chi phí nguyên liệu để trống phải yêu cầu nhập rõ 0',false,()=>a.computeCosting('',200,0,0,0,1).ok)
T('Hòa vốn 0,9 / (0,3 − 0,2) đúng 9 sản phẩm',9,()=>a.computeBreakEven(.9,.3,.2).bepQty)
T('Tiền chậm nộp 5.000 × 0,03% × 1 ngày làm tròn 2 đồng',2,()=>AuditProLibrary.calcLatePayment(5000,1).amount)
T('FIFO nhập 0,1 và 0,7 xuất 0,8 phải hết hàng',0,()=>AuditProLibrary.calcFifo([[.1,100],[.7,100]],.8).remainValue??-1)
group='Hóa đơn XML'
const xml=(extra='',pay='CK',seller='An',n='10000',rate='10%',no='01')=>SmartScanAccounting.parseVietnamEInvoiceXml('<HDon><TTChung><KHMSHDon>1</KHMSHDon><KHHDon>C26TAA</KHHDon><SHDon>'+no+'</SHDon><NLap>2026-12-01</NLap><DVTTe>VND</DVTTe><HTTToan>'+pay+'</HTTToan></TTChung><NBan><MST>0123456789</MST><Ten>'+seller+'</Ten></NBan><NMua><MST>0123456788</MST></NMua>'+extra+'<TToan><TSuat>'+rate+'</TSuat><TgTCThue>'+n+'</TgTCThue><TgTThue>1000</TgTThue><TgTTTBSo>11000</TgTTTBSo></TToan></HDon>')
T('Giải mã tên bên bán A&#38;B','A&B',()=>xml('','CK','A&#38;B').sellerName)
T('CDATA chứa tên A<B>C phải giữ nguyên','A<B>C',()=>xml('','CK','<![CDATA[A<B>C]]>').sellerName)
T('Không tính hàng hóa bị chú thích XML',0,()=>xml('<!-- <HHDVu></HHDVu> -->').itemCount)
T('Tiền chứa chữ 1abc0000 không được ghép thành 10.000',0,()=>xml('','CK','An','1abc0000').subTotal)
T('Thuế suất 8,5% không phải 85%',8.5,()=>xml('','CK','An','10000','8,5%').vatRate)
T('Hai hình thức thanh toán CK và TM phải đánh dấu mâu thuẫn',true,()=>xml('<HTTToan>TM</HTTToan>').unsafeInvoice)
// Xác định chiều theo MST trước khi kiểm tra tài khoản thanh toán.
function xmlForCompany(mst,pay){
  const state=a.getState(),had=Object.hasOwn(state,'companyTaxCode'),previous=state.companyTaxCode
  try{
    state.companyTaxCode=mst
    return xml('',pay)
  }finally{
    if(had)state.companyTaxCode=previous
    else delete state.companyTaxCode
  }
}
T('TM hoặc CK chưa rõ chỉ gợi ý Có 331 khi đã xác định bên mua',true,()=>{
  const pay='Tiền mặt hoặc chuyển khoản'
  const purchase=xmlForCompany('0123456788',pay),entry=purchase.suggestedEntry
  if(purchase.invoiceDirection!=='purchase'||entry.credit!=='331'||entry.debit!==''||entry.vatDebit!=='1331')return false
  for(const mst of ['','0123456787']){
    const r=xmlForCompany(mst,pay)
    if(r.invoiceDirection!=='unknown'||r.suggestedEntry.debit!==''||r.suggestedEntry.credit!==''||
       r.suggestedEntry.vatDebit||r.suggestedEntry.vatCredit)return false
  }
  return true
})
T('Không tự xác nhận hóa đơn thiếu số',true,()=>xml('','CK','An','10000','10%','').unsafeInvoice)
T('Bên bán là công ty đang mở, chuyển khoản ghi Nợ 1121 và Có 511, 3331',true,()=>{
  const r=xmlForCompany('0123456789','CK'),entry=r.suggestedEntry
  return r.invoiceDirection==='sale'&&entry.debit==='1121'&&entry.credit==='511'&&entry.vatCredit==='3331'&&!entry.vatDebit
})
group='Nối tệp và kiểm tra chéo AI'
const cs=(text,name='a.csv',type='text/csv')=>new File([text],name,{type})
const basecsv=head+'A,2026-12-01,X,100,N'
await handleAnalyticsFile(cs(basecsv))
await handleAnalyticsFile(cs('ref,date,vendor,approver,amount\nB,2026-12-02,X,900,200','b.csv'),{append:true})
T('Không nối tệp đảo vị trí cột người duyệt và tổng tiền',basecsv,()=>el('anaCsvInput').value)
el('anaCsvInput').value=''
await handleAnalyticsFile(cs(basecsv,'v.csv','application/vnd.ms-excel'))
T('Đọc CSV có MIME Excel khi ngoại tuyến',basecsv,()=>el('anaCsvInput').value)
T('Đối chiếu AI không suy diễn chênh khi thiếu tiền hàng',0,()=>computeCrossCheckAuditFacts([{...d,total:55000,vat:5000}]).sai_lech_so_hoc.length)
group='Đối chứng'
T('Đối chiếu đúng ngày, đúng tiền',100,()=>match({},{}))
T('Dung sai hợp lệ 500 đồng, 1 ngày',1,()=>rec([d],[{...d,total:10500,doc_date:'2026-12-11'}]).tolerance_matches.length)
T('Nhận chi tiết thanh toán CK',10000,()=>fin({payment_method:'CK'}).non_cash_total)
T('Hóa đơn đủ thông tin, đóng thẻ chuẩn',false,()=>xml().unsafeInvoice)
T('Giữ nguyên năm nhuận',true,()=>dq([{...d,doc_date:'2024-02-29'}]).pass)
T('Chọn phần tử lớn không ngoại suy',false,()=>proj(1,100,200,'top_value').extrapolated)
T('Chênh lệch thật khi tổng bằng 0',11000,()=>evalMathMismatch(10000,1000,0).absDiff)
T('Thực xuất vượt tồn',true,()=>!!AuditProLibrary.calcFifo([[1,10]],2).error)
T('Nợ và Có đúng từ CSV',100,()=>a.parseBulkJournalCsv('MaBT,Ngay,TKNo,TKCo,SoTien\nBT,2026-12-01,1121,411,100').entries[0].lines[1].credit)
T('Số VND nhóm nghìn',1000000,()=>parse('A,2026-12-01,An,1.000.000,B')[0].amount)
group='Tổng chi'
T('Hóa đơn và phiếu chi mỗi bên 10.000, chỉ tính 10.000 trên phiếu chi',10000,()=>{
APP.documents=[{...d,doc_type:'Hóa đơn'},{...d,id:'pay',doc_type:'Phiếu chi'}]
openAuditIntelModal('fin')
const t=el('auditIntelBody').innerText.match(/(?:Tổng chi|Tổng phiếu chi):\s*([0-9.,]+)/)
return Number(t?.[1]?.replace(/\D/g,''))
})
return res
}
