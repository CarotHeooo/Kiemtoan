/* AuditPro Expert System v10.81 — 8 vai tro chuyen gia: rule cuc bo + AI cloud Gemini/Groq/Kilo/OpenRouter & key may thay phien theo vai tro (khong phai 8 mo hinh rieng) */
(function(global){
'use strict';
var HISTORY_KEY='auditpro_expert_history_v1';
var EXPERTS=[
 {id:'chief',icon:'👑',name:'AI Kế Toán Trưởng',scope:'Định khoản, sổ sách, BCTC, sai sót kỳ trước',focus:'phân tích bản chất giao dịch, đề xuất định khoản Nợ/Có, kiểm tra cân đối và ảnh hưởng BCTC'},
 {id:'auditor',icon:'🔍',name:'AI Kiểm Toán Viên Cao Cấp',scope:'Chứng từ, thủ tục kiểm toán, trọng yếu, bằng chứng',focus:'xây dựng thủ tục kiểm toán, đánh giá bằng chứng, sai sót trọng yếu và ý kiến kiểm toán'},
 {id:'tax',icon:'🧾',name:'AI Chuyên Gia Thuế',scope:'GTGT, TNDN, TNCN, nhà thầu, quyết toán',focus:'phát hiện rủi ro thuế, chi phí được trừ/không được trừ, truy thu, phạt, chậm nộp'},
 {id:'fraud',icon:'🕵️',name:'AI Điều Tra Gian Lận',scope:'Doanh thu khống, hóa đơn bất thường, biển thủ',focus:'truy vết giao dịch đáng ngờ, bên liên quan, dấu hiệu làm sai lệch BCTC; không kết luận gian lận khi chưa đủ bằng chứng'},
 {id:'finance',icon:'📊',name:'AI Phân Tích Tài Chính',scope:'Thanh toán, dòng tiền, vốn, hoạt động liên tục',focus:'phân tích BCĐKT, KQKD, dòng tiền, khả năng thanh toán và dấu hiệu mất cân đối'},
 {id:'control',icon:'🛡️',name:'AI Kiểm Soát Nội Bộ',scope:'Quy trình, phê duyệt, phân quyền, rủi ro',focus:'đánh giá kiểm soát nội bộ, lỗ hổng quy trình, phân quyền và biện pháp khắc phục'},
 {id:'costing',icon:'🏭',name:'AI Định Giá & Giá Thành',scope:'Giá thành, chi phí, định giá tài sản',focus:'tập hợp/phân bổ chi phí, tính giá thành, điểm hòa vốn, hiệu quả sản xuất'},
 {id:'reviewer',icon:'⚖️',name:'AI Kiểm Định Độc Lập',scope:'Phản biện 7 AI, kiểm tra logic, tổng hợp',focus:'kiểm tra chéo kết quả 7 AI còn lại, phản biện kết luận, phát hiện lỗi logic, yêu cầu bổ sung bằng chứng'}
];
var CASES=[
 ['Kế toán','Mua hàng chưa có hóa đơn cuối kỳ','Ghi nhận hàng về trước, hóa đơn về sau; đối chiếu phiếu nhập, hợp đồng, biên bản giao nhận.'],
 ['Kế toán','Doanh thu ghi nhận trước khi bàn giao','Kiểm tra điều kiện chuyển giao rủi ro/lợi ích, thời điểm xuất hóa đơn và nghiệm thu.'],
 ['Kế toán','Chi phí trả trước nhiều kỳ','Phân bổ theo thời gian hưởng lợi, kiểm tra TK 242 và kỳ phân bổ.'],
 ['Kế toán','Sai sót kỳ trước trọng yếu','Phân biệt sai sót trọng yếu/không trọng yếu, điều chỉnh hồi tố hay kỳ hiện tại.'],
 ['Tồn kho','Xuất kho FIFO khi giá tăng','Tính lớp giá xuất, giá trị tồn cuối kỳ và ảnh hưởng giá vốn.'],
 ['Tồn kho','Kiểm kê thiếu hàng không rõ nguyên nhân','Treo TK 1381, điều tra trách nhiệm, xử lý bồi thường/giá vốn theo phê duyệt.'],
 ['Tồn kho','Dự phòng giảm giá hàng tồn kho','So giá gốc với giá trị thuần có thể thực hiện được từng mặt hàng.'],
 ['Thuế','Hóa đơn đầu vào từ 5 triệu trả tiền mặt','Rủi ro không được khấu trừ GTGT và chi phí TNDN nếu không thanh toán không dùng tiền mặt theo quy định hiện hành.'],
 ['Thuế','Chi phí không có hóa đơn','Đánh giá hồ sơ thay thế, tính chất chi phí và rủi ro bị loại khi quyết toán.'],
 ['Thuế','Thuế nhà thầu nước ngoài','Xác định đối tượng, tỷ lệ GTGT/TNDN theo loại dịch vụ và hiệp định tránh đánh thuế hai lần.'],
 ['Thuế','Lương thưởng cuối năm chưa chi','Điều kiện chi phí được trừ, thời hạn chi trả và nghĩa vụ TNCN/BHXH.'],
 ['Kiểm toán','Doanh thu tăng đột biến cuối năm','Kiểm tra cut-off, hóa đơn tháng 12, hàng trả lại tháng 1, xác nhận công nợ.'],
 ['Kiểm toán','Công nợ phải thu quá hạn lớn','Tuổi nợ, xác nhận, thu tiền sau kỳ, dự phòng nợ khó đòi.'],
 ['Kiểm toán','Bút toán điều chỉnh cuối kỳ bất thường','Truy vết người lập/duyệt, chứng từ gốc, tài khoản đối ứng lạ.'],
 ['Gian lận','Hóa đơn cùng số tiền lặp lại','Kiểm tra trùng chứng từ, nhà cung cấp, tài khoản ngân hàng nhận tiền.'],
 ['Gian lận','Chi phí tiếp khách tăng mạnh','Đối chiếu hóa đơn, danh sách tham dự, phê duyệt, giới hạn chi phí được trừ.'],
 ['Gian lận','Giao dịch bên liên quan giá bất thường','So giá thị trường, hồ sơ giá chuyển nhượng, công bố thông tin.'],
 ['Tài chính','Lãi nhưng dòng tiền âm','Phân tích vốn lưu động, phải thu, tồn kho, nợ vay ngắn hạn.'],
 ['Tài chính','Hệ số thanh toán hiện hành dưới 1','Đánh giá khả năng trả nợ, cơ cấu nợ và giả định hoạt động liên tục.'],
 ['Kiểm soát','Một người vừa mua hàng vừa thanh toán','Xung đột phân quyền, cần tách nhiệm vụ và phê duyệt độc lập.'],
 ['Kiểm soát','Quỹ tiền mặt không kiểm kê định kỳ','Kiểm kê đột xuất, đối chiếu sổ quỹ, chứng từ thu chi.'],
 ['Giá thành','Phân bổ chi phí sản xuất chung','Chọn tiêu thức phân bổ, kiểm tra công suất bình thường và chi phí bất thường.'],
 ['Giá thành','Điểm hòa vốn sản phẩm','Tách biến phí/định phí, số dư đảm phí, sản lượng hòa vốn.'],
 ['Giá thành','Sản phẩm dở dang cuối kỳ','Đánh giá theo chi phí nguyên vật liệu trực tiếp hay tương đương hoàn thành.']
];
function fmtScore(sc){return (sc===null||sc===undefined||!Number.isFinite(Number(sc)))?'Chưa đủ dữ liệu':(sc+'/100');}
function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}
function fmt(n){n=Number(n)||0;return n.toLocaleString('vi-VN').replace(/,/g,'.')+'đ';}
function getState(errs){try{if(!global.AccountingPro){if(errs)errs.push('AccountingPro chưa sẵn sàng');return null;}return global.AccountingPro.getState();}catch(e){if(errs)errs.push('Lỗi đọc sổ kế toán: '+(e&&e.message||e));return null;}}
function normPartnerKey(s){return String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/[^a-z0-9]+/g,' ').trim();}
function isCashPay(m){var s=String(m||'').trim().toLowerCase();return !s||s==='111'||s==='cash'||/tiền mặt|tien mat/.test(s);}
var AP_STOP_WORDS={va:1,la:1,co:1,khong:1,cho:1,voi:1,cua:1,trong:1,theo:1,nay:1,cac:1,mot:1,nhung:1,nhu:1,khi:1,den:1,tu:1,hay:1,phan:1,tich:1,ban:1,chat:1,can:1,cu:1,dinh:1,khoan:1,thu:1,tuc:1,rui:1,ro:1,phuong:1,an:1,xu:1,ly:1,nhanh:1,kiem:1,tra:1,hoi:1};
var AP_SYNONYMS=[
 ['thieu hang','hao hut','mat mat','kiem ke','1381','138'],
 ['thua hang','3381','338'],
 ['tien mat','quy tien','111','5tr','5 trieu'],
 ['ngan hang','sao ke','112','chuyen khoan'],
 ['ton kho','hang hoa','156','152','155','am kho'],
 ['cong no','phai thu','131','qua han','du phong','2293'],
 ['phai tra','ncc','nha cung cap','331'],
 ['tam ung','141'],
 ['gtgt','vat','khau tru','hoa don','133','3331'],
 ['tndn','chi phi khong duoc tru','3334'],
 ['luong','tncn','bhxh','bhyt','bhtn','334','3383'],
 ['tscd','khau hao','211','214'],
 ['doanh thu','511','ban hang','cut off','ban giao'],
 ['gian lan','khong','gia mao','bien thu','rua tien','ben lien quan']
];
function apFmtVnShort(iso){
 if(!iso)return '';
 var d=new Date(iso);if(isNaN(d.getTime()))return String(iso).slice(0,16).replace('T',' ');
 var vn=new Date(d.getTime()+7*3600000),pad=function(n){return String(n).padStart(2,'0');};
 return pad(vn.getUTCDate())+'/'+pad(vn.getUTCMonth()+1)+'/'+vn.getUTCFullYear()+' '+pad(vn.getUTCHours())+':'+pad(vn.getUTCMinutes())+' (GMT+7)';
}
function apTokens(text){
 var norm=normPartnerKey(text);
 if(!norm)return [];
 var out=[],seen={};
 norm.split(/\s+/).forEach(function(w){
  if(w.length<2||AP_STOP_WORDS[w]||seen[w])return;
  seen[w]=1;out.push(w);
 });
 return out;
}
function apExpandNorm(text){
 var n=normPartnerKey(text);
 AP_SYNONYMS.forEach(function(g){
  if(g.some(function(k){return n.indexOf(k)>=0;}))n+=' '+g.join(' ');
 });
 return n;
}
function apExtractAccCodes(q){
 var codes=[],seen={},re=/\b(?:tk\s*)?(1[1-8]\d{1,2}|2[1-4]\d{1,2}|3[1-5]\d{1,2}|4[1-2]\d{1,2}|5[1-2]\d{0,2}|6[1-4]\d{1,2}|711|8[1-2]1|911)\b/gi,m;
 while((m=re.exec(String(q||'')))!==null){
  var c=m[1];if(!seen[c]){seen[c]=1;codes.push(c);}
 }
 return codes;
}
function apScoreText(qTokens,qCodes,qExpanded,docText){
 var dNorm=normPartnerKey(docText);
 if(!dNorm)return 0;
 var score=0;
 qCodes.forEach(function(c){if(new RegExp('\\b'+c+'\\b').test(dNorm))score+=4;});
 qTokens.forEach(function(t){if(dNorm.indexOf(t)>=0)score+=t.length>=4?2:1;});
 AP_SYNONYMS.forEach(function(g){
  var qHas=g.some(function(k){return qExpanded.indexOf(k)>=0;});
  var dHas=g.some(function(k){return dNorm.indexOf(k)>=0;});
  if(qHas&&dHas)score+=2;
 });
 return score;
}
function enrichSmartLocalKnowledge(q,add){
 if(!q)return;
 var qTokens=apTokens(q),qCodes=apExtractAccCodes(q),qExpanded=apExpandNorm(q);
 // 1. Live account balances for any account codes mentioned in the question
 if(qCodes.length){
  try{
   if(global.AccountingPro&&global.AccountingPro.computeAccountBalances){
    var bm=global.AccountingPro.computeAccountBalances()||[];
    var bl=Array.isArray(bm)?bm:Object.keys(bm).map(function(k){var x=bm[k]||{};return {code:k,name:x.name||'',closeD:x.closeD,closeC:x.closeC};});
    var matched=[];
    bl.forEach(function(r){
     var rc=String(r&&r.code||'');
     if(qCodes.some(function(c){return rc===c||rc.indexOf(c)===0;})){
      var d=Number(r.closeD||0),c=Number(r.closeC||0);
      matched.push('TK '+rc+(r.name?' ('+r.name+')':'')+': Nợ '+fmt(d)+' / Có '+fmt(c));
     }
    });
    if(matched.length)add('thongtin','Số dư thực tế các TK liên quan',matched.slice(0,8).join(' • '));
   }
  }catch(e){}
 }
 // 2. Weighted retrieval from CASES + AuditProLibrary.CASE_BASES
 var casePool=[],seenCase={};
 function pushCase(cat,title,detail){
  var k=normPartnerKey(cat+'|'+title);
  if(!title||seenCase[k])return;seenCase[k]=1;
  casePool.push({cat:cat,title:title,detail:detail});
 }
 if(Array.isArray(CASES))CASES.forEach(function(c){pushCase(c[0],c[1],c[2]);});
 var lib=global.AuditProLibrary;
 if(lib&&lib.CASE_BASES){
  Object.keys(lib.CASE_BASES).forEach(function(cat){
   (lib.CASE_BASES[cat]||[]).forEach(function(raw){
    var parts=String(raw||'').split('|');
    pushCase(cat,parts[0]||'',parts[1]||'');
   });
  });
 }
 var topCases=casePool.map(function(c){
  return {c:c,s:apScoreText(qTokens,qCodes,qExpanded,c.cat+' '+c.title+' '+c.detail)};
 }).filter(function(x){return x.s>=4;}).sort(function(a,b){return b.s-a.s;}).slice(0,3);
 if(topCases.length){
  add('thongtin','Tình huống chuẩn khớp nhất ('+topCases.length+')',topCases.map(function(x){
   return '['+x.c.cat+'] '+x.c.title+(x.c.detail?' — '+x.c.detail:'');
  }).join(' | '));
 }
 // 3. Weighted retrieval from LAW_LIBRARY & PROCEDURES
 if(lib&&Array.isArray(lib.LAW_LIBRARY)){
  var topLaws=lib.LAW_LIBRARY.map(function(l){
   return {l:l,s:apScoreText(qTokens,qCodes,qExpanded,(l.topic||'')+' '+(l.code||'')+' '+(l.title||'')+' '+(l.note||''))};
  }).filter(function(x){return x.s>=4;}).sort(function(a,b){return b.s-a.s;}).slice(0,2);
  if(topLaws.length){
   add('thongtin','Căn cứ pháp lý liên quan',topLaws.map(function(x){
    return x.l.code+' — '+x.l.title+' (HL: '+x.l.effective+'): '+x.l.note;
   }).join(' | '));
  }
 }
 if(lib&&Array.isArray(lib.PROCEDURES)){
  var topProcs=lib.PROCEDURES.map(function(pr){
   return {pr:pr,s:apScoreText(qTokens,qCodes,qExpanded,(pr.area||'')+' '+(pr.assertion||'')+' '+(pr.procedure||''))};
  }).filter(function(x){return x.s>=4;}).sort(function(a,b){return b.s-a.s;}).slice(0,2);
  if(topProcs.length){
   add('thongtin','Thủ tục kiểm toán gợi ý',topProcs.map(function(x){
    return '['+x.pr.area+' / '+x.pr.assertion+'] '+x.pr.procedure;
   }).join(' | '));
  }
 }
 // 4. Auto-learn from previous Hội Đồng 8 AI runs stored in HISTORY_KEY (zero extra UI)
 try{
  var hist=JSON.parse(global.localStorage.getItem(HISTORY_KEY)||'[]');
  if(Array.isArray(hist)&&hist.length){
   var best=null,bestS=0;
   hist.forEach(function(h){
    if(!h||!h.q||!h.report)return;
    var hs=apScoreText(qTokens,qCodes,qExpanded,h.q);
    if(hs>bestS){bestS=hs;best=h;}
   });
   if(best&&bestS>=6){
    var sum=String(best.report||'').replace(/\s+/g,' ').trim().slice(0,320);
    add('thongtin','Tiền lệ đã học từ lần chạy AI trước ('+apFmtVnShort(best.at)+')','Câu hỏi gần nhất: "'+String(best.q).slice(0,120)+'" — Tóm tắt: '+sum+(String(best.report||'').length>320?'…':''));
   }
  }
 }catch(e){}
}
function analyzeLocal(question){
 var readErrors=[];
 var st=getState(readErrors)||{};
 var vouchers=Array.isArray(st.vouchers)?st.vouchers:[];
 var jes=Array.isArray(st.journalEntries)?st.journalEntries:[];
 var findings=[];
 function add(level,title,detail){findings.push({level:level,title:title,detail:detail});}
 if(readErrors.length){add('cao','Lỗi đọc dữ liệu',readErrors.join(' | ')+' — không thể kết luận hồ sơ sạch.');}
 var seen={};
 var cashByDayPartner={};
 vouchers.forEach(function(v){
  if(!v||v.voided)return;
  var party=normPartnerKey(v.sellerMst||v.taxCode||v.party||v.partner||'');
  var serial=String(v.series||v.docSerial||'').trim().toLowerCase();
  var code=String(v.code||v.docNo||'').trim().toLowerCase();
  var k=[v.type||'',party,serial,code,String(v.docDate||'').slice(0,4)].join('|');
  if(code){if(seen[k])add('cao','Chứng từ có thể trùng',k);seen[k]=1;}
  if(!v.docDate)add('trung','Chứng từ thiếu ngày',String(v.code||v.id||''));
  var amt=Number(v.amount)||0;
  var isInput=/đầu vào|dau vao|mua/i.test(String(v.type||''));
  if(isInput&&isCashPay(v.paymentMethod)){
   if(amt>=5000000){
    add('cao','Hóa đơn đầu vào >=5tr trả tiền mặt',(v.code||'')+' '+fmt(amt)+' — rủi ro khấu trừ GTGT/chi phí TNDN, cần kiểm tra chứng từ thanh toán không dùng tiền mặt.');
   }
   if(v.docDate&&party){
    var gKey=party+'|'+v.docDate;
    if(!cashByDayPartner[gKey])cashByDayPartner[gKey]={partner:v.party||v.partner||party,date:v.docDate,total:0,codes:[]};
    cashByDayPartner[gKey].total+=amt;
    cashByDayPartner[gKey].codes.push((v.code||v.docNo||v.id||'HĐ')+' ('+fmt(amt)+')');
   }
  }
  if(amt>0&&amt%10000000===0)add('thap','Số tiền tròn bất thường',(v.code||'')+' '+fmt(amt));
 });
 Object.keys(cashByDayPartner).forEach(function(gk){
  var g=cashByDayPartner[gk];
  if(g.codes.length>=2&&g.total>=5000000){
   add('cao','Chia nhỏ hóa đơn tiền mặt >=5tr cùng NCC/ngày',g.partner+' ngày '+g.date+': tổng '+fmt(g.total)+' qua '+g.codes.length+' HĐ ['+g.codes.join(', ')+'] — rủi ro không được khấu trừ GTGT/chi phí TNDN theo quy định thanh toán không dùng tiền mặt.');
  }
 });
 jes.forEach(function(e){var d=0,c=0;(e.lines||[]).forEach(function(l){d+=Number(l.debit)||0;c+=Number(l.credit)||0;});
  if(Math.abs(d-c)>1)add('cao','Bút toán không cân',(e.date||'')+' Nợ '+fmt(d)+' / Có '+fmt(c));
  var dt=e.date?new Date(e.date+'T00:00:00'):null;if(dt&&!isNaN(dt)&&(dt.getDay()===0||dt.getDay()===6))add('thap','Bút toán cuối tuần',(e.date||'')+' '+(e.desc||''));});
 try{if(global.AccountingPro&&global.AccountingPro.computeAccountBalances){var _bm=global.AccountingPro.computeAccountBalances()||[];var _bl=Array.isArray(_bm)?_bm:Object.keys(_bm).map(function(k){var x=_bm[k]||{};return {code:k,closeD:x.closeD,closeC:x.closeC};});var _cash=0;_bl.forEach(function(r){if(/^111/.test(String(r&&r.code||'')))_cash+=(Number(r.closeD||0)-Number(r.closeC||0));});if(_cash<-0.5)add('cao','Quỹ tiền mặt âm','TK 111 đang âm '+fmt(_cash)+' — bất thường, cần kiểm tra phiếu thu/chi hoặc số dư đầu kỳ.');}}catch(e){readErrors.push('Lỗi kiểm tra quỹ tiền mặt');add('cao','Lỗi kiểm tra quỹ tiền mặt',String(e&&e.message||e));}
 try{if(global.AccountingPro&&global.AccountingPro.computeInventorySummary){var inv=global.AccountingPro.computeInventorySummary()||[];inv.forEach(function(i){if(i.negative||Number(i.qty)<0)add('cao','Tồn kho âm',(i.name||i.id)+' SL '+(i.qty));});}}catch(e){readErrors.push('Lỗi đọc tồn kho');add('cao','Lỗi đọc tồn kho',String(e&&e.message||e));}
 try{if(global.AccountingPro&&global.AccountingPro.computeFinancialStatements){var fs=global.AccountingPro.computeFinancialStatements();if(fs)add('thongtin','Tổng quan tài chính','Doanh thu '+fmt(fs.revenue)+' • Chi phí '+fmt(fs.expenses)+' • Lãi/lỗ '+fmt((fs.revenue||0)-(fs.expenses||0)));}}catch(e){readErrors.push('Lỗi đọc BCTC');add('cao','Lỗi đọc BCTC',String(e&&e.message||e));}
 try{if(global.AccountingPro&&global.AccountingPro.runDiagnostics){var dg=global.AccountingPro.runDiagnostics();var arr=Array.isArray(dg)?dg:(dg&&dg.issues)||[];arr.slice(0,12).forEach(function(x){var sev=String((x&&x.sev)||'').toLowerCase();if(sev==='ok')return;var level=sev==='err'||sev==='error'||sev==='cao'?'cao':(sev==='warn'||sev==='warning'||sev==='trung'?'trung':'thongtin');add(level,'Chẩn đoán hệ thống',String((x&&(x.msg||x.message||x.title||x.detail))||JSON.stringify(x)));});}}catch(e){readErrors.push('Lỗi chạy chẩn đoán');add('cao','Lỗi chạy chẩn đoán',String(e&&e.message||e));}
 var docs=(global.APP&&Array.isArray(global.APP.documents))?global.APP.documents:[];
 var fds=(global.APP&&Array.isArray(global.APP.findings))?global.APP.findings:[];
 add('thongtin','Phạm vi dữ liệu đã kiểm','Chứng từ kế toán: '+vouchers.length+' • Bút toán: '+jes.length+' • Chứng từ kiểm toán: '+docs.length+' • Phát hiện: '+fds.length);
 var q=String(question||'').trim();
 var qRiskHits=[];
 if(q){
  add('thongtin','Câu hỏi/tình huống',q);
  if(/khống|gian lận|biển thủ|rửa tiền|bên liên quan|thổi phồng|giả mạo/i.test(q))qRiskHits.push('tình huống nghi vấn gian lận/doanh thu khống');
  if(/tiền mặt|tien mat|chưa có hóa đơn|chua co hoa don|không hóa đơn|5tr|5 triệu|50tr|55tr/i.test(q))qRiskHits.push('rủi ro hóa đơn/thanh toán tiền mặt');
  if(/trùng|nhầm|âm kho|mất cân|lệch|truy thu|phạt|quá hạn/i.test(q))qRiskHits.push('rủi ro sai sót/thuế/tồn kho');
 }
 try{enrichSmartLocalKnowledge(q,add);}catch(e){}
 var hasAnyData=(vouchers.length+jes.length+docs.length+fds.length)>0;
 if(readErrors.length||(!hasAnyData&&q)){
  var reason=readErrors.length?('Lỗi đọc dữ liệu ('+readErrors.join('; ')+')'):'Chưa có dữ liệu sổ sách/chứng từ trong app để kiểm chứng câu hỏi.';
  if(qRiskHits.length)add('trung','Dấu hiệu trong câu hỏi (chưa đủ dữ liệu đối chiếu)','Câu hỏi nêu: '+qRiskHits.join(', ')+' — cần bổ sung chứng từ gốc/bút toán hoặc chạy Hội đồng AI để đánh giá sâu.');
  add('trung','Chưa đủ dữ liệu kết luận',reason);
  return {findings:findings,riskScore:null,insufficientData:true,readErrors:readErrors,riskLevel:'CHƯA ĐỦ DỮ LIỆU'};
 }
 var score=0;findings.forEach(function(f){score+=f.level==='cao'?25:f.level==='trung'?12:f.level==='thap'?4:0;});score=Math.min(100,score);
 return {findings:findings,riskScore:score,insufficientData:false,readErrors:readErrors,riskLevel:score>=60?'CAO':score>=30?'TRUNG BÌNH':score>0?'THẤP':'CHƯA THẤY DẤU HIỆU'};
}
var COUNCIL_CACHE_KEY='auditpro_expert_cache_v1';
var CACHE_TTL_MS=20*60*1000;
var _VN_STOP={cua:1,va:1,cho:1,trong:1,cac:1,mot:1,nay:1,duoc:1,khi:1,the:1,nao:1,co:1,khong:1,nhu:1,la:1,den:1,voi:1,tu:1,theo:1,tai:1,hay:1,can:1,ve:1,nhung:1,biet:1,hoac:1,sau:1,truoc:1,da:1,se:1,ra:1,vao:1,len:1,xuong:1,neu:1,thi:1,ma:1,de:1,chi:1,moi:1,het:1,tren:1,duoi:1,gia:1};
var _DOMAIN_SYN={
 vat:['gtgt'],gtgt:['vat'],
 tm:['tien mat','111'],ck:['chuyen khoan','ngan hang','112'],
 tscd:['tai san co dinh','211','214','khau hao'],
 tncn:['luong','bao hiem','bhxh','npt'],
 tndn:['chi phi','quyet toan','642','641'],
 kho:['ton kho','gia von','bqgq','fifo','156','152'],
 dt:['doanh thu','511','ban hang'],
 hd:['hoa don','chung tu','einvoice','xml']
};
function _vnNorm(s){
 return String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/[^a-z0-9\s\/\-]/g,' ').replace(/\s+/g,' ').trim();
}
function _vnTokens(s){
 var raw=_vnNorm(s).split(' ').filter(function(w){return w.length>=2&&!_VN_STOP[w];});
 var seen={};var out=[];
 raw.forEach(function(w){
  if(!seen[w]){seen[w]=1;out.push(w);}
  var syn=_DOMAIN_SYN[w];
  if(syn)syn.forEach(function(sy){
   sy.split(' ').forEach(function(sw){if(sw.length>=2&&!seen[sw]){seen[sw]=1;out.push(sw);}});
  });
 });
 return out;
}
function _bigrams(normStr){
 var w=normStr.split(' ').filter(Boolean);var b=[];
 for(var k=0;k<w.length-1;k++)b.push(w[k]+' '+w[k+1]);
 return b;
}
function _scoreDoc(qTokens,qBigrams,titleNorm,topicNorm,bodyNorm){
 var score=0;
 if(!qTokens.length)return 0;
 for(var i=0;i<qTokens.length;i++){
  var t=qTokens[i];
  var idf=t.length>=5||/\d/.test(t)?1.6:1.0;
  if(titleNorm.indexOf(t)>=0)score+=3.2*idf;
  if(bodyNorm.indexOf(t)>=0)score+=1.9*idf;
  if(topicNorm.indexOf(t)>=0)score+=1.4*idf;
 }
 for(var j=0;j<qBigrams.length;j++){
  var bg=qBigrams[j];
  if(titleNorm.indexOf(bg)>=0)score+=4.5;
  else if(bodyNorm.indexOf(bg)>=0)score+=2.5;
 }
 return score;
}
var _LIB_INDEX=null;
function _ensureLibIndex(lib){
 if(_LIB_INDEX)return _LIB_INDEX;
 var cases=(typeof lib.allCases==='function'?lib.allCases():[]).map(function(c){
  return {item:c,t:_vnNorm(c.title),tp:_vnNorm(c.topic),b:_vnNorm(c.checkpoints+' '+(c.prompt||''))};
 });
 var laws=(Array.isArray(lib.LAW_LIBRARY)?lib.LAW_LIBRARY:[]).map(function(l){
  return {item:l,t:_vnNorm((l.code||'')+' '+(l.title||'')),tp:_vnNorm(l.topic),b:_vnNorm(l.note||'')};
 });
 var procs=(Array.isArray(lib.PROCEDURES)?lib.PROCEDURES:[]).map(function(p){
  return {item:p,t:_vnNorm((p.area||'')+' '+(p.assertion||'')),tp:_vnNorm(p.area),b:_vnNorm(p.procedure||'')};
 });
 _LIB_INDEX={cases:cases,laws:laws,procs:procs};
 return _LIB_INDEX;
}
function _rankTop(indexed,qTokens,qBigrams,lim){
 var hits=[];
 for(var i=0;i<indexed.length;i++){
  var d=indexed[i];
  var sc=_scoreDoc(qTokens,qBigrams,d.t,d.tp,d.b);
  if(sc>0)hits.push({item:d.item,score:sc});
 }
 hits.sort(function(a,b){return b.score-a.score;});
 var seen={};var out=[];
 for(var k=0;k<hits.length&&out.length<lim;k++){
  var it=hits[k].item;
  var dk=it.title?(it.title+'|'+(it.code||it.topic||'')):(it.procedure||'');
  if(!seen[dk]){seen[dk]=1;out.push(it);}
 }
 return out;
}
function buildLibraryContext(question,limit){
 var lib=global.AuditProLibrary;
 if(!lib)return {cases:[],laws:[],procs:[],text:''};
 var q=String(question||'').trim();
 var lim=limit||3;
 var idx=_ensureLibIndex(lib);
 var qNorm=_vnNorm(q);
 var qTokens=_vnTokens(q);
 var qBigrams=_bigrams(qNorm).slice(0,12);
 var cases=qTokens.length?_rankTop(idx.cases,qTokens,qBigrams,lim):idx.cases.slice(0,2).map(function(d){return d.item;});
 var laws=qTokens.length?_rankTop(idx.laws,qTokens,qBigrams,lim):idx.laws.slice(0,2).map(function(d){return d.item;});
 var procs=qTokens.length?_rankTop(idx.procs,qTokens,qBigrams,Math.min(lim,2)):idx.procs.slice(0,2).map(function(d){return d.item;});
 var parts=[];
 if(laws.length){
  parts.push('CĂN CỨ THƯ VIỆN PHÁP LUẬT ('+laws.length+'):');
  laws.forEach(function(lw){
   parts.push('- '+(lw.code||'')+' — '+(lw.title||'')+(lw.effective?' (hiệu lực '+lw.effective+')':'')+': '+String(lw.note||'').slice(0,180));
  });
 }
 if(cases.length){
  parts.push('TÌNH HUỐNG TƯƠNG TỰ TỪ THƯ VIỆN ('+cases.length+'):');
  cases.forEach(function(c){
   parts.push('- ['+(c.id||'')+' | '+(c.topic||'')+'] '+(c.title||'')+' — Điểm kiểm tra: '+String(c.checkpoints||'').slice(0,180));
  });
 }
 if(procs.length){
  parts.push('THỦ TỤC KIỂM TOÁN GỢI Ý ('+procs.length+'):');
  procs.forEach(function(p){
   parts.push('- ['+(p.area||'')+' | '+(p.assertion||'')+'] '+String(p.procedure||'').slice(0,200));
  });
 }
 return {cases:cases,laws:laws,procs:procs,text:parts.join('\n')};
}
function selectRelevantExperts(question,runAll){
 if(runAll)return EXPERTS.slice();
 var q=String(question||'').toLowerCase();
 if(!q)return [EXPERTS[0],EXPERTS[2],EXPERTS[7]]; // Kế toán trưởng + Thuế + Kiểm định
 var rules=[
  {id:'tax',re:/thuế|thue|vat|gtgt|tndn|tncn|nhà thầu|quyết toán|hóa đơn|hoa don|khấu trừ|8%|10%|nđ 181|204\/2025/i},
  {id:'chief',re:/định khoản|dinh khoan|bút toán|but toan|nợ|có|sổ sách|bctc|cđkt|cđps|lctt|kết chuyển|tt99|tt133|khấu hao/i},
  {id:'auditor',re:/kiểm toán|kiem toan|chứng từ|chung tu|thủ tục|trọng yếu|bằng chứng|đối chiếu|ý kiến|soát xét/i},
  {id:'fraud',re:/gian lận|gian lan|khống|bất thường|bat thuong|biển thủ|trùng|bên liên quan|rủi ro cao|lừa/i},
  {id:'finance',re:/dòng tiền|dong tien|thanh toán|vốn|tài chính|lãi|lỗ|biên lợi nhuận|tỷ số|nợ vay|khả năng/i},
  {id:'control',re:/kiểm soát|kiem soat|quy trình|quy trinh|phê duyệt|phân quyền|khóa sổ|nội bộ|sop/i},
  {id:'costing',re:/giá thành|gia thanh|hòa vốn|hoa von|fifo|tồn kho|ton kho|chi phí sản xuất|621|622|627|154|định giá/i}
 ];
 var matched=[];
 rules.forEach(function(r){if(r.re.test(q)){var ex=EXPERTS.find(function(x){return x.id===r.id;});if(ex)matched.push(ex);}});
 if(!matched.length)matched=[EXPERTS[0],EXPERTS[2]];
 if(matched.length>2)matched=matched.slice(0,2);
 var rev=EXPERTS.find(function(x){return x.id==='reviewer';});
 if(rev&&!matched.some(function(x){return x.id==='reviewer';}))matched.push(rev);
 return matched;
}
function _cacheKey(q,runAll,analysis){
 var fList=(analysis&&Array.isArray(analysis.findings))?analysis.findings.filter(function(f){return !/lịch sử|auto-learn|phiên trước|tiền lệ đã học/i.test(String(f&&f.title||''));}):[];
 var fSig=fList.length;
 var sSig=analysis&&analysis.riskScore!==null&&analysis.riskScore!==undefined?analysis.riskScore:'na';
 return String(q||'').trim().toLowerCase().slice(0,200)+'|'+(runAll?'8':'smart')+'|'+fSig+'|'+sSig;
}
var _memCouncilCache={};
function _getCouncilCache(key){
 var now=Date.now();
 var mh=_memCouncilCache[key];
 if(mh&&mh.ts&&(now-mh.ts)<CACHE_TTL_MS&&mh.val)return mh.val;
 try{
  var raw=JSON.parse(global.localStorage.getItem(COUNCIL_CACHE_KEY)||'{}');
  var hit=raw[key];
  if(hit&&hit.ts&&(now-hit.ts)<CACHE_TTL_MS&&hit.val)return hit.val;
 }catch(e){}
 return null;
}
function _setCouncilCache(key,val){
 var now=Date.now();
 _memCouncilCache[key]={ts:now,val:val};
 try{
  var raw=JSON.parse(global.localStorage.getItem(COUNCIL_CACHE_KEY)||'{}');
  Object.keys(raw).forEach(function(k){if(!raw[k]||!raw[k].ts||(now-raw[k].ts)>=CACHE_TTL_MS)delete raw[k];});
  raw[key]={ts:now,val:val};
  global.localStorage.setItem(COUNCIL_CACHE_KEY,JSON.stringify(raw));
 }catch(e){}
}
function renderChatBubble(question,items,noteText,atts){
 var box=document.getElementById('expertChatAnswer');
 if(!box)return;
 var attHtml='';
 if(Array.isArray(atts)&&atts.length){
  attHtml='<div class="ec-atts">'+atts.map(function(a){
   if(a.thumb)return '<div class="ec-att-img"><img src="'+a.thumb+'" alt="'+esc(a.name)+'"/><span>'+esc(a.name)+'</span></div>';
   return '<div class="ec-att-file">📄 '+esc(a.name)+'</div>';
  }).join('')+'</div>';
 }
 var qHtml=(question||attHtml)?'<div class="ec-msg-user">'+(question?esc(question.length>110?question.slice(0,110).trim()+'…':question):'')+attHtml+'</div>':'';
 var rowsHtml=(items||[]).map(function(it){
  var cls=it.kind||'info';
  return '<div class="ec-row ec-'+cls+'"><span class="ec-tag">'+esc(it.label)+'</span><span class="ec-txt">'+esc(it.text)+'</span></div>';
 }).join('');
 var noteHtml=noteText?'<div class="ec-note"><b>Lưu ý:</b> '+esc(noteText)+'</div>':'';
 box.innerHTML=qHtml+'<div class="ec-msg-ai">'+rowsHtml+noteHtml+'</div>';
 box.classList.add('has-msg');
 box.scrollTop=0;
}
// Keep the displayed and exported quick recommendations on the same topic.
function quickContext(question){
 var q=_vnNorm(question);
 var ctx=buildLibraryContext(question||'',1);
 var lib=global.AuditProLibrary||{};
 if(/(mua hang|mua vao|dau vao|khau tru)/.test(q)&&/tien mat/.test(q)&&!/khong (dung |su dung )?tien mat/.test(q)){
  ctx.procs=[{procedure:'Đối chiếu hóa đơn mua vào, chứng từ thanh toán và tổng mua cùng nhà cung cấp trong ngày. Kiểm tra điều kiện khấu trừ GTGT theo ngày giao dịch.'}];
  ctx.laws=(lib.LAW_LIBRARY||[]).filter(function(l){return l.code==='181/2025/NĐ-CP';});
 }else{
  var available=lib.PROCEDURES||[];
  var direct=available.filter(function(p){
   var area=_vnNorm(p.area);
   return area && (' '+q+' ').includes(' '+area+' ');
  });
  if(direct.length)ctx.procs=direct.sort(function(a,b){return b.area.length-a.area.length;});
  else ctx.procs=ctx.procs.filter(function(p){
   return _bigrams(q).some(function(pair){return _vnNorm(p.procedure).includes(pair);});
  });
 }
 if(!ctx.procs.length)ctx.procs=[{procedure:'Đối chiếu chứng từ gốc trước khi ghi sổ.'}];
 return ctx;
}
function quickSummaryItems(question,analysis){
 var hasReal=(analysis&&analysis.riskScore!==null&&analysis.riskScore!==undefined);
 var topRisk=(analysis&&Array.isArray(analysis.findings))?analysis.findings.find(function(f){return f&&f.level==='cao';}):null;
 var concl=topRisk?(topRisk.title+': '+topRisk.detail):(hasReal?('Mức rủi ro '+analysis.riskScore+'/100 ('+analysis.riskLevel+').'):'Chưa có số liệu trong sổ kỳ này — không tự suy đoán số.');
 var items=[{kind:'concl',label:'KẾT LUẬN',text:concl}];
 var libCtx=quickContext(question);
 if(libCtx.cases&&libCtx.cases[0]){
  var c=libCtx.cases[0];
  items.push({kind:'focus',label:'TRỌNG TÂM',text:(c.title||'')+(c.checkpoints?' — '+c.checkpoints:'')});
 }
 if(libCtx.laws&&libCtx.laws[0]){
  var lw=libCtx.laws[0];
  items.push({kind:'law',label:'CĂN CỨ',text:(lw.code||'')+(lw.title?' — '+lw.title:'')+(lw.effective?' (HL '+lw.effective+')':'')});
 }
 var note=libCtx.procs&&libCtx.procs[0]?libCtx.procs[0].procedure:'Đối chiếu chứng từ gốc trước khi ghi sổ.';
 return {items:items,note:note};
}
function quickSummaryReport(question,analysis){
 var lines=[];
 var hasReal=(analysis&&analysis.riskScore!==null&&analysis.riskScore!==undefined);
 var topRisk=(analysis&&Array.isArray(analysis.findings))?analysis.findings.find(function(f){return f&&f.level==='cao';}):null;
 lines.push('KẾT LUẬN: '+(topRisk?topRisk.title+' — '+topRisk.detail:(hasReal?('Mức rủi ro '+analysis.riskScore+'/100 ('+analysis.riskLevel+').'):'Chưa có số liệu trong sổ để chấm điểm rủi ro.')));
 var libCtx=quickContext(question);
 if(libCtx.cases&&libCtx.cases[0]){
  var c=libCtx.cases[0];
  lines.push('TRỌNG TÂM: '+(c.title||'')+(c.checkpoints?' → '+c.checkpoints:''));
 }
 if(libCtx.laws&&libCtx.laws[0]){
  var lw=libCtx.laws[0];
  lines.push('CĂN CỨ: '+(lw.code||'')+(lw.title?' — '+lw.title:'')+(lw.effective?' (HL '+lw.effective+')':''));
 }
 if(libCtx.procs&&libCtx.procs[0]){
  var p=libCtx.procs[0];
  lines.push('VIỆC CẦN LÀM: '+p.procedure);
 }
 return lines.join('\n');
}
function localReport(expert,question,analysis){
 var scoreLbl=(analysis.riskScore===null||analysis.riskScore===undefined)?('Chưa đủ dữ liệu ('+analysis.riskLevel+')'):(analysis.riskScore+'/100 ('+analysis.riskLevel+')');
 var lines=['['+expert.name+'] Phạm vi: '+expert.scope,'Mức rủi ro cục bộ: '+scoreLbl,''];
 analysis.findings.forEach(function(f){lines.push('- ['+f.level.toUpperCase()+'] '+f.title+': '+f.detail);});
 var libCtx=buildLibraryContext((question||'')+' '+expert.scope,2);
 if(libCtx.text){lines.push('',libCtx.text);}
 lines.push('','Lưu ý: Đây là phân tích bằng dữ liệu thật trong app + thư viện nghiệp vụ cục bộ. Căn cứ pháp lý cụ thể cần đối chiếu văn bản còn hiệu lực tại thời điểm giao dịch.');
 return lines.join('\n');
}
function getProviders(){
 var out=[];try{var pool=typeof global.getAiPool==='function'?global.getAiPool():JSON.parse(global.localStorage.getItem('auditpro_ai_pool_v1')||'[]');if(Array.isArray(pool))pool.forEach(function(it){if(it&&it.key)out.push({provider:String(it.provider||'').toLowerCase(),model:it.model||'',apiKey:it.key});});}catch(e){}
 try{var p=global.APP&&global.APP.prefs;var mainKey=typeof global.getApiKey==='function'?String(global.getApiKey()||''):'';var mainModel=typeof global.getEffectiveModel==='function'?String(global.getEffectiveModel()||''):'';if(p&&mainKey)out.unshift({provider:String(p.provider||'openai').toLowerCase(),model:mainModel||p.model||'',apiKey:mainKey});}catch(e){}
 return out.filter(function(x){return ['gemini','openai','groq','openrouter','anthropic','claude'].indexOf(x.provider)>=0;});
}
var CLOUD_ROTATION=['gemini','groq','kilo','openrouter'];
function stripMd(s){
 return String(s||'').replace(/\*\*/g,'').replace(/__/g,'').replace(/^#{1,4}\s*/gm,'').replace(/^\s*\|[-:\s|]+\|\s*$/gm,'').replace(/\n{3,}/g,'\n\n').trim();
}
function isQuotaOrTokenError(err){
 var m=String((err&&err.message)||err||'').toLowerCase();
 return /429|quota|token|rate.?limit|limit|exhaust|credit|billing|insufficient|402|overloaded|503|502|500|timeout|aborted|empty|rỗng|tra ve rong|\brong\b|chưa cấu hình|not configured|chưa gắn|401|403|404|invalid.*key|model.*not found/.test(m);
}
function smartClip(str,maxLen){
 var s=String(str||'').replace(/\s+/g,' ').trim();
 if(!maxLen||s.length<=maxLen)return s;
 var cut=s.slice(0,maxLen);
 var minGood=Math.floor(maxLen*0.55);
 var sentIdx=Math.max(cut.lastIndexOf('. '),cut.lastIndexOf('! '),cut.lastIndexOf('? '),cut.lastIndexOf('; '));
 if(sentIdx>=minGood)return cut.slice(0,sentIdx+1).trim();
 var sp=cut.lastIndexOf(' ');
 var out=(sp>=Math.floor(maxLen*0.4)?cut.slice(0,sp):cut).replace(/[,:;\-–—•(\[\s]+$/,'').trim();
 return out+'…';
}
function extractConclusion(text,expert,analysis){
 var clean=stripMd(text);
 if(!clean){
  return 'Cần rà soát thêm dữ liệu gốc theo phạm vi '+((expert&&expert.scope)||'nghiệp vụ')+' (rủi ro cục bộ: '+fmtScore(analysis?analysis.riskScore:null)+').';
 }
 var m=clean.match(/(?:^|\n)\s*(?:\d+\.?\s*)?KẾT\s*LUẬN[^\n]*\n+([\s\S]{10,700}?)(?=\n\s*(?:---+|\*\*|BẰNG CHỨNG|CĂN CỨ|BÚT TOÁN|THỦ TỤC|RỦI RO|VIỆC CẦN|VIEC CAN|$))/i);
 if(m&&m[1]){
  var lines=m[1].split('\n').map(function(x){return x.replace(/^[-•*]\s*/,'').trim();}).filter(Boolean).slice(0,3);
  if(lines.length)return smartClip(lines.join(' • '),600);
 }
 var fallback=clean.split('\n').map(function(x){return x.replace(/^[-•*|\s]+/,'').replace(/\|+$/,'').trim();}).filter(function(x){return x.length>15&&!/^===/.test(x)&&!/^\[AI không/.test(x);}).slice(0,2);
 return smartClip(fallback.join(' • ')||clean,600);
}
function stripNegatedRiskPhrases(s){
 var kw='(?:gian lận|vi phạm(?: nghiêm trọng)?|sai sót(?: trọng yếu)?|bất thường|truy thu|trùng chứng từ|tồn kho âm|không cân|quá hạn|rủi ro(?: cao| nghiêm trọng)?)';
 return String(s||'').toLowerCase()
  .replace(new RegExp('(?:không|chưa)\\s+(?:có|thấy|phát hiện|xuất hiện|ghi nhận)(?:\\s+(?:dấu hiệu|bằng chứng|cơ sở|rủi ro))?\\s*'+kw+'(?:\\s*(?:,|hoặc|hay|và)\\s*'+kw+')*','g'),' ')
  .replace(/(?:không|chưa)\s+(?:đủ\s+bằng\s+chứng\s+)?(?:để\s+)?(?:kết\s+luận|khẳng\s+định)(?:\s+có)?\s+gian\s+lận/g,' ')
  .replace(/chưa\s+đủ\s+bằng\s+chứng\s+(?:để\s+)?(?:kết\s+luận\s+)?(?:có\s+)?gian\s+lận/g,' ')
  .replace(new RegExp('(?:không|chưa)\\s+(?:tồn tại|phát hiện|thấy|có)\\s+(?:dấu hiệu\\s+)?'+kw,'g'),' ')
  .replace(new RegExp(kw+'\\s*[:：]\\s*(?:không|chưa|0)\\b','g'),' ');
}
function classifyRiskLevel(text,score){
 var s=stripNegatedRiskPhrases(text);
 var insufficient=(score===null||score===undefined);
 var num=insufficient?0:(Number(score)||0);
 if(num>=70||/gian lận|truy thu|bị loại toàn bộ|vi phạm nghiêm trọng|sai sót trọng yếu|tồn kho âm|không cân/.test(s)){
  return {code:'high',label:'CAO',desc:'Rủi ro cao',bg:'rgba(159,168,218,0.18)',border:'#9fa8da',color:'#e0e7ff',icon:'●',rank:4};
 }
 if(num>=45||/vi phạm|trùng chứng từ|tiền mặt|bất thường|cảnh báo cao|rủi ro cao|quá hạn/.test(s)){
  return {code:'med',label:'TB-CAO',desc:'Trung bình - cao',bg:'rgba(144,180,212,0.18)',border:'#90b4d4',color:'#dbeafe',icon:'◐',rank:3};
 }
 if(insufficient)return {code:'note',label:'THIẾU DL',desc:'Chưa đủ dữ liệu để kết luận',bg:'rgba(147,197,253,0.14)',border:'#93c5fd',color:'#dbeafe',icon:'○',rank:2};
 if(num>=15||/lưu ý|bổ sung|chưa đủ dữ liệu|chưa có hóa đơn|chưa có hoá đơn|đối chiếu|kiểm tra thêm|tạm ghi|giả định/.test(s)){
  return {code:'note',label:'LƯU Ý',desc:'Cần lưu ý',bg:'rgba(147,197,253,0.14)',border:'#93c5fd',color:'#dbeafe',icon:'○',rank:2};
 }
 return {code:'low',label:'THẤP',desc:'Thấp / ổn định',bg:'rgba(34,197,94,0.14)',border:'rgba(34,197,94,0.45)',color:'#bbf7d0',icon:'•',rank:1};
}
function riskBadgeHtml(rk){
 var r=rk||classifyRiskLevel('',0);
 return '<span style="display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:999px;font-size:11.5px;font-weight:800;white-space:nowrap;background:'+r.bg+';border:1px solid '+r.border+';color:'+r.color+';">'+r.icon+' '+esc(r.label)+'</span>';
}
function extractActionGuide(text,expert){
 var clean=stripMd(text);
 var lines=clean.split('\n');
 var start=-1;
 for(var i=0;i<lines.length;i++){
  if(/^(?:\d+\.?\s*)?(?:HƯỚNG\s*(?:DẪN\s*)?XỬ\s*LÝ|VIỆC\s*CẦN\s*BỔ\s*SUNG|BÚT\s*TOÁN\s*\/\s*THỦ\s*TỤC\s*ĐỀ\s*XUẤT|ĐỀ\s*XUẤT)/i.test(lines[i].trim())){
   start=i+1;break;
  }
 }
 if(start>=0){
  var out=[];
  for(var j=start;j<lines.length&&out.length<3;j++){
   var t=lines[j].replace(/^[-•*]\s*/,'').trim();
   if(!t)continue;
   if(/^(?:---|RỦI RO|KẾT LUẬN|BẰNG CHỨNG|CĂN CỨ)/i.test(t))break;
   if(t.length>8&&!/^\|/.test(t))out.push(t);
  }
  out=out.filter(function(x,i){return !(/:$/.test(x)&&i===out.length-1&&out.length>1);}).map(function(x){return x.replace(/\s*•\s*/g,'; ').replace(/[:;]+$/,'').trim();});
  if(out.length)return smartClip(out.join(' • '),520);
 }
 return 'Đối chiếu chứng từ gốc theo phạm vi '+((expert&&expert.scope)||'nghiệp vụ')+' và lưu hồ sơ giải trình trước khi khóa sổ.';
}
function extractRiskNote(text,analysis){
 var clean=stripMd(text);
 var m=clean.match(/(?:^|\n)\s*(?:\d+\.?\s*)?RỦI\s*RO[^\n]*\n+([\s\S]{8,300}?)(?=\n\s*(?:---+|VIỆC CẦN|HƯỚNG|BÚT TOÁN|CĂN CỨ|BẰNG CHỨNG|$))/i);
 if(m&&m[1]){
  var ln=m[1].split('\n').map(function(x){return x.replace(/^[-•*]\s*/,'').trim();}).filter(Boolean).slice(0,2);
  if(ln.length)return smartClip(ln.join(' • '),360);
 }
 return 'Theo dõi rủi ro cục bộ: '+fmtScore(analysis?analysis.riskScore:null)+'.';
}
function buildExecutiveSummary(outputs,analysis){
 var worst=classifyRiskLevel('',analysis?analysis.riskScore:null);
 outputs.forEach(function(o){
  var rk=o.risk||classifyRiskLevel((o.conclusion||'')+' '+(o.riskNote||''),analysis?analysis.riskScore:null);
  if(rk.rank>worst.rank)worst=rk;
 });
 var aiCount=outputs.filter(function(o){return o.ai;}).length;
 var localCount=outputs.length-aiCount;
 var reviewer=outputs.find(function(o){return o.id==='reviewer';});
 var points=[];
 var actions=[];
 if(reviewer&&reviewer.conclusion){
  points.push(reviewer.icon+' '+reviewer.name+' (tổng hợp & phản biện): '+reviewer.conclusion.split(' • ')[0]);
 }
 outputs.forEach(function(o){
  if(o.id==='reviewer')return;
  if(o.conclusion&&!/hết hạn mức|lỗi kết nối/i.test(o.conclusion)&&points.length<4){
   points.push(o.icon+' '+o.name+': '+o.conclusion.split(' • ')[0]);
  }
  if(o.action&&actions.length<3&&actions.indexOf(o.action)<0){
   actions.push(o.action);
  }
 });
 if(!actions.length)actions.push('Kiểm tra và bổ sung đầy đủ chứng từ gốc liên quan trước khi hạch toán/quyết toán.');
 var headline=aiCount===0
  ? ('Chưa có AI phản hồi ('+localCount+'/8 dùng rule cục bộ) • Mức rủi ro tổng hợp: '+worst.icon+' '+worst.label+' ('+worst.desc+')')
  : ('Hoàn tất '+aiCount+'/8 vai trò từ AI thật'+(localCount?' ('+localCount+' dùng rule cục bộ)':'')+' • Mức rủi ro tổng hợp: '+worst.icon+' '+worst.label+' ('+worst.desc+')');
 return {
  aiCount:aiCount,
  localCount:localCount,
  headline:headline,
  risk:worst,
  points:points,
  actions:actions
 };
}
function renderCouncilHtml(out){
 var exec=out.summary||buildExecutiveSummary(out.outputs,out.analysis);
 var rows=out.outputs.map(function(o){
  var rk=o.risk||classifyRiskLevel((o.conclusion||'')+' '+(o.riskNote||''),out.analysis?out.analysis.riskScore:0);
  return '<tr>'
   +'<td style="padding:8px;border:1px solid rgba(148,163,184,0.28);vertical-align:top;white-space:nowrap;font-weight:700;">'+esc((o.icon||'')+' '+o.name)+'<div style="font-size:10.5px;font-weight:500;color:'+(o.ai?'#86efac':'#cbd5e1')+';margin-top:2px;">'+(o.ai?'AI thật':'Rule cục bộ')+'</div></td>'
   +'<td style="padding:8px;border:1px solid rgba(148,163,184,0.28);vertical-align:top;text-align:center;">'+riskBadgeHtml(rk)+'</td>'
   +'<td style="padding:8px;border:1px solid rgba(148,163,184,0.28);vertical-align:top;font-size:12.5px;line-height:1.45;">'+esc(o.conclusion||'')+'</td>'
   +'<td style="padding:8px;border:1px solid rgba(148,163,184,0.28);vertical-align:top;font-size:12px;line-height:1.45;">'+esc(o.action||o.riskNote||'')+'</td>'
   +'</tr>';
 }).join('');
 var details=out.outputs.map(function(o){
  var rk=o.risk||classifyRiskLevel('',0);
  return '<details class="expert-out" style="margin-top:8px;border:1px solid rgba(148,163,184,0.25);border-radius:10px;padding:8px 10px;">'
   +'<summary style="cursor:pointer;font-weight:700;font-size:13px;display:flex;align-items:center;gap:6px;flex-wrap:wrap;"><span>'+esc((o.icon||'')+' '+o.name)+'</span>'+riskBadgeHtml(rk)+'</summary>'
   +'<pre style="white-space:pre-wrap;margin:8px 0 0;font-family:inherit;font-size:12.5px;line-height:1.5;">'+esc(stripMd(o.text))+'</pre></details>';
 }).join('');
 return '<div class="expert-exec-box" style="background:rgba(15,23,42,0.88);border:1px solid '+exec.risk.border+';border-radius:12px;padding:12px;margin:10px 0;">'
  +'<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:6px;">'
  +'<span style="font-weight:800;font-size:14px;color:#fff;">📌 KẾT LUẬN CHÍNH</span>'
  +riskBadgeHtml(exec.risk)
  +'</div>'
  +'<div style="font-size:12px;color:#93c5fd;margin-bottom:8px;">'+esc(exec.headline)+'</div>'
  +'<ul style="margin:0;padding-left:18px;display:grid;gap:5px;font-size:13px;line-height:1.45;">'+exec.points.map(function(pt){return '<li>'+esc(pt)+'</li>';}).join('')+'</ul>'
  +'<div style="margin-top:10px;padding-top:8px;border-top:1px solid rgba(148,163,184,0.25);">'
  +'<div style="font-weight:800;font-size:12.5px;color:#86efac;margin-bottom:4px;">🛠️ Hướng dẫn xử lý</div>'
  +'<ul style="margin:0;padding-left:18px;display:grid;gap:4px;font-size:12.5px;line-height:1.45;">'+exec.actions.map(function(a){return '<li>'+esc(a)+'</li>';}).join('')+'</ul>'
  +'</div></div>'
  +'<div style="font-weight:800;font-size:13.5px;margin:12px 0 6px;">📊 Bảng so sánh kết luận của 8 AI</div>'
  +'<div style="overflow-x:auto;-webkit-overflow-scrolling:touch;border-radius:10px;">'
  +'<table style="width:100%;min-width:640px;border-collapse:collapse;font-size:12.5px;background:rgba(15,23,42,0.55);">'
  +'<thead><tr style="background:rgba(30,41,59,0.95);text-align:left;">'
  +'<th style="padding:8px;border:1px solid rgba(148,163,184,0.3);">Vai trò AI</th>'
  +'<th style="padding:8px;border:1px solid rgba(148,163,184,0.3);text-align:center;">Mức rủi ro</th>'
  +'<th style="padding:8px;border:1px solid rgba(148,163,184,0.3);">Kết luận chính</th>'
  +'<th style="padding:8px;border:1px solid rgba(148,163,184,0.3);">Hướng xử lý</th>'
  +'</tr></thead><tbody>'+rows+'</tbody></table></div>'
  +'<div style="font-weight:700;font-size:13px;margin:12px 0 4px;">📄 Chi tiết báo cáo từng AI (bấm để mở)</div>'
  +details;
}
function cloudReady(){
 try{
  var sess=typeof global.getCloudSession==='function'?global.getCloudSession():null;
  var cfg=typeof global.getCloudSyncConfig==='function'?global.getCloudSyncConfig():null;
  return Boolean(sess&&sess.token&&cfg&&cfg.url&&typeof global.cloudApiFetch==='function');
 }catch(e){return false;}
}
async function askCloud(provider,system,user,opts){
 var o=opts||{};
 var timeoutMs=Number(o.timeoutMs)||10000;
 var maxTokens=Number(o.maxTokens)||1100;
 /* cloudApiFetch da parse JSON + nem loi HTTP: ket qua la object {ok,provider,model,text}, khong phai Response */
 var data=await global.cloudApiFetch('/api/ai/chat',{method:'POST',timeoutMs:timeoutMs,body:JSON.stringify({provider:provider,system:system,userText:user,maxTokens:maxTokens,temperature:0.2})});
 if(!data||data.ok===false)throw new Error((data&&(data.error||data.message))||'Cloud AI khong tra noi dung');
 var text=String(data.text||'').trim();
 if(!text)throw new Error('Cloud AI tra ve rong');
 return {text:text,source:'Cloud '+(data.provider||provider)+(data.model?'/'+data.model:'')};
}
async function askAI(expert,question,analysis,prior,index,exhaustedMap,allowSend){
 if(allowSend===false)return null;
 var exhausted=exhaustedMap||new Set();
 var providers=getProviders();
 var hasLocal=providers.length>0&&typeof global.callSingleProvider==='function';
 var hasCloud=cloudReady();
 if(!hasLocal&&!hasCloud)return null;
 var system='Bạn là '+expert.name+' trong AuditPro. Nhiệm vụ: '+expert.focus+'. BẮT BUỘC mở đầu bằng mục "KẾT LUẬN:" (2-3 gạch đầu dòng ngắn gọn, rõ ý chính). Sau đó trình bày: BẰNG CHỨNG / SỐ LIỆU, CĂN CỨ, BÚT TOÁN / THỦ TỤC ĐỀ XUẤT, RỦI RO, VIỆC CẦN BỔ SUNG. QUY TẮC TUYỆT ĐỐI CHỐNG BỊA SỐ LIỆU: (1) KHÔNG tự bịa bất kỳ con số, số tiền, ngày tháng, mã chứng từ, tỷ lệ % hay số hiệu điều khoản/thông tư nào không có trong dữ liệu đầu vào; (2) Mọi số liệu trích dẫn phải khớp chính xác 100% với mục "Dữ liệu cục bộ đã tính"; (3) Nếu dữ liệu chưa có hoặc bằng 0, ghi rõ "chưa có dữ liệu thực tế trong hệ thống" — KHÔNG ước lượng như số thật; (4) Không chắc căn cứ pháp lý thì ghi "cần đối chiếu văn bản hiện hành"; (5) Không kết luận gian lận khi chưa đủ bằng chứng; (6) Không dùng ký tự bảng markdown rườm rà.';
 var _maskExp=function(t){return String(t||'').replace(/\b(0\d{9}(?:-\d{3})?)\b/g,'[MST_DA_CHE]').replace(/\b(\d{10,16})\b/g,'[STK_DA_CHE]');};
 var rawUser='Tình huống: '+(question||'Phân tích toàn bộ dữ liệu hiện có')+'\n\nDữ liệu cục bộ đã tính:\n'+localReport(expert,question,analysis)+(prior?'\n\nTóm tắt các chuyên gia trước để phản biện:\n'+prior.slice(0,8000):'');
 var user=(typeof global.maskSensitiveText==='function')?_maskExp(global.maskSensitiveText(rawUser)):_maskExp(rawUser);
 var idx=Number.isInteger(index)?index:0;
 var channels=[];
 var first=CLOUD_ROTATION[idx%CLOUD_ROTATION.length];
 var orderedCloud=[first].concat(CLOUD_ROTATION.filter(function(x){return x!==first;}));
 if(hasCloud)orderedCloud.forEach(function(pv){if(!exhausted.has('cloud:'+pv))channels.push({kind:'cloud',provider:pv});});
 if(hasLocal&&!exhausted.has('local:all'))channels.push({kind:'local'});
 var lastErr=null;
 var switchedFrom=[];
 for(var i=0;i<channels.length;i++){
  var ch=channels[i];
  try{
   if(ch.kind==='cloud'){
    var res=await askCloud(ch.provider,system,user);
    // Đã tự chuyển nguồn ngầm, không hiện thông báo lỗi cho người dùng.
    return res;
   }
   var localErr=null;
   for(var li=0;li<providers.length;li++){
    var c=providers[(idx+li)%providers.length];
    var lk='local:'+c.provider+':'+(c.model||'');
    if(exhausted.has(lk))continue;
    try{
     var txt=await global.callSingleProvider({provider:c.provider,model:c.model,apiKey:c.apiKey,system:system,userText:user});
     if(txt&&String(txt).trim())return {text:String(txt).trim(),source:'Key cục bộ '+c.provider+(c.model?'/'+c.model:'')};
     localErr=new Error('AI cục bộ trả về rỗng');
    }catch(le){localErr=le;if(isQuotaOrTokenError(le))exhausted.add(lk);}
   }
   throw localErr||new Error('AI cục bộ trả về rỗng');
  }catch(e){
   lastErr=e;
   if(ch.kind==='cloud'){
    switchedFrom.push(ch.provider);
    if(isQuotaOrTokenError(e))exhausted.add('cloud:'+ch.provider);
   }else{
    exhausted.add('local:all');
   }
  }
 }
 return {text:'KẾT LUẬN:\n- Rà soát theo phạm vi '+expert.scope+' dựa trên dữ liệu hiện có trong hệ thống (mức rủi ro cục bộ: '+fmtScore(analysis?analysis.riskScore:null)+').\n- Cần đối chiếu chứng từ gốc trước khi ghi sổ hoặc kết luận.\n\nHƯỚNG DẪN XỬ LÝ:\n- Kiểm tra đầy đủ hóa đơn, hợp đồng, biên bản giao nhận và chứng từ thanh toán.\n- Lưu hồ sơ đối chiếu trước khi khóa sổ kỳ.\n\n'+localReport(expert,question,analysis),source:'Phân tích cục bộ',aiError:true};
}
var lastReport='';
var lastCouncilOut=null;
function _parseBatchedJson(rawText,selected){
 var s=String(rawText||'').trim();
 var m=s.match(/\{[\s\S]*\}/);
 if(!m)return null;
 try{
  var obj=JSON.parse(m[0]);
  if(obj&&typeof obj==='object'&&selected.some(function(ex){return obj[ex.id];}))return obj;
 }catch(e){}
 return null;
}
async function askCouncilBatched(selected,question,analysis,allowSend){
 if(allowSend===false)return null;
 var providers=getProviders();
 var hasLocal=providers.length>0&&typeof global.callSingleProvider==='function';
 var hasCloud=cloudReady();
 if(!hasLocal&&!hasCloud)return null;
 var libCtx=buildLibraryContext(question,3);
 var ids=selected.map(function(ex){return ex.id+': '+ex.name+' ('+ex.scope+')';}).join('; ');
 var system='Bạn là Hội đồng chuyên gia kế toán - kiểm toán Việt Nam của AuditPro. Trả về DUY NHẤT 1 JSON hợp lệ (không giải thích ngoài JSON), gồm các key đúng theo ID: '+selected.map(function(ex){return '"'+ex.id+'"';}).join(', ')+'. Mỗi key là object {"conclusion":"2 câu ngắn gọn","action":"việc cần làm cụ thể","risk":"mức & lý do rủi ro","detail":"phân tích sâu, căn cứ, bút toán Nợ/Có nếu có"}. TUYỆT ĐỐI KHÔNG bịa số tiền, ngày tháng, mã chứng từ hay thông tư không có trong dữ liệu/thư viện.';
 var _maskExp=function(t){return String(t||'').replace(/\b(0\d{9}(?:-\d{3})?)\b/g,'[MST_DA_CHE]').replace(/\b(\d{10,16})\b/g,'[STK_DA_CHE]');};
 var findingsText=(analysis&&analysis.findings||[]).map(function(f){return '- ['+f.level.toUpperCase()+'] '+f.title+': '+f.detail;}).join('\n');
 var rawUser='Vai trò cần phân tích: '+ids+'\nTình huống: '+(question||'Phân tích toàn bộ dữ liệu hiện có')+'\n\nSố liệu cục bộ:\n'+(findingsText||'Chưa có phát hiện.')+(libCtx.text?'\n\n'+libCtx.text:'');
 var user=(typeof global.maskSensitiveText==='function')?_maskExp(global.maskSensitiveText(rawUser)):_maskExp(rawUser);
 var deadline=Date.now()+20000; // Tổng thời gian tối đa 20s
 var channels=[];
 if(hasCloud)CLOUD_ROTATION.forEach(function(pv){channels.push({kind:'cloud',provider:pv});});
 if(hasLocal)providers.forEach(function(c){channels.push({kind:'local',c:c});});
 for(var i=0;i<channels.length;i++){
  var rem=deadline-Date.now();
  if(rem<2500)break;
  var ch=channels[i];
  var perCall=Math.min(10000,rem); // Chờ tối đa 10s/provider
  try{
   if(ch.kind==='cloud'){
    var res=await askCloud(ch.provider,system,user,{timeoutMs:perCall,maxTokens:selected.length>4?1500:1000});
    var parsed=_parseBatchedJson(res.text,selected);
    if(parsed)return {parsed:parsed,source:res.source};
   }else{
    var txt=await Promise.race([
     global.callSingleProvider({provider:ch.c.provider,model:ch.c.model,apiKey:ch.c.apiKey,system:system,userText:user}),
     new Promise(function(_,rej){setTimeout(function(){rej(new Error('timeout'));},perCall);})
    ]);
    var parsedL=_parseBatchedJson(txt,selected);
    if(parsedL)return {parsed:parsedL,source:'Key cục bộ '+ch.c.provider+(ch.c.model?'/'+ch.c.model:'')};
   }
  }catch(e){}
 }
 return null;
}
async function runCouncil(question,onProgress,opts){
 var runAll=Boolean(opts&&opts.runAll);
 var analysis=analyzeLocal(question);
 var selected=selectRelevantExperts(question,runAll);
 var cKey=_cacheKey(question,runAll,analysis);
 var cached=_getCouncilCache(cKey);
 if(cached){
  lastCouncilOut=cached;
  lastReport=cached.report||'';
  if(onProgress)onProgress(selected.length-1,selected[selected.length-1],'cache');
  return cached;
 }
 var allowSend=true;
 var providersNow=getProviders();
 if((cloudReady()||providersNow.length)&&typeof global.confirmAiDataSend==='function'){
  var preview='Gửi 1 lượt cho '+selected.length+' vai trò ('+selected.map(function(e){return e.name;}).join(', ')+').\nTình huống: '+(question||'Phân tích toàn bộ dữ liệu hiện có')+'\n\n'+localReport(selected[0],question,analysis);
  if(typeof global.maskSensitiveText==='function')preview=global.maskSensitiveText(preview);
  allowSend=Boolean(await global.confirmAiDataSend(preview,cloudReady()?'Cloudflare AI':providersNow[0].provider,0));
 }
 if(onProgress)onProgress(0,selected[0],'batched');
 var batch=await askCouncilBatched(selected,question,analysis,allowSend);
 var outputs=selected.map(function(ex){
  var entry=batch&&batch.parsed&&batch.parsed[ex.id];
  if(entry&&typeof entry==='object'){
   var concl=String(entry.conclusion||'').trim();
   var act=String(entry.action||'').trim();
   var rsk=String(entry.risk||'').trim();
   var det=String(entry.detail||'').trim();
   var txt='KẾT LUẬN:\n- '+concl+(act?'\n\nHÀNH ĐỘNG:\n- '+act:'')+(rsk?'\n\nRỦI RO:\n- '+rsk:'')+(det?'\n\nPHÂN TÍCH SÂU:\n'+det:'');
   return {
    id:ex.id,icon:ex.icon,name:ex.name,text:txt,ai:true,source:batch.source,
    conclusion:concl||extractConclusion(txt,ex,analysis),
    riskNote:rsk||extractRiskNote(txt,analysis),
    action:act||extractActionGuide(txt,ex),
    risk:classifyRiskLevel(concl,analysis?analysis.riskScore:null)
   };
  }
  var fallbackTxt=localReport(ex,question,analysis);
  return {
   id:ex.id,icon:ex.icon,name:ex.name,text:fallbackTxt,ai:false,source:'Rule cục bộ + Thư viện',
   conclusion:extractConclusion(fallbackTxt,ex,analysis),
   riskNote:extractRiskNote(fallbackTxt,analysis),
   action:extractActionGuide(fallbackTxt,ex),
   risk:classifyRiskLevel('',analysis?analysis.riskScore:null)
  };
 });
 var summary=buildExecutiveSummary(outputs,analysis);
 var reportText='BÁO CÁO HỘI ĐỒNG ('+selected.length+' VAI TRÒ) AUDITPRO\nNgày: '+new Date().toLocaleString('vi-VN')+'\n'+summary.headline+'\n\nKẾT LUẬN CHÍNH:\n'+summary.points.map(function(pt){return '- '+pt;}).join('\n')+'\n\nBẢNG SO SÁNH:\n'+outputs.map(function(o){return '- '+o.name+' ['+(o.source||'Rule cục bộ')+']: '+o.conclusion+' | Rủi ro: '+o.riskNote;}).join('\n')+'\n\n'+outputs.map(function(o){return '===== '+o.name+' (Nguồn: '+(o.source||'Rule cục bộ')+') =====\n'+o.text;}).join('\n\n');
 var result={analysis:analysis,outputs:outputs,summary:summary,report:reportText,question:question||'',batched:true,cached:false,selectedCount:selected.length};
 lastCouncilOut=result;
 lastReport=reportText;
 _setCouncilCache(cKey,Object.assign({},result,{cached:true}));
 saveHistory(question,lastReport,analysis.riskScore);
 return result;
}
function saveHistory(q,report,score){try{var h=JSON.parse(global.localStorage.getItem(HISTORY_KEY)||'[]');h.unshift({at:new Date().toISOString(),q:q||'',score:score,report:report});global.localStorage.setItem(HISTORY_KEY,JSON.stringify(h.slice(0,30)));}catch(e){}}
function download(name,content,type){var b=new Blob([content],{type:type||'text/plain;charset=utf-8'});var a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=name;a.click();setTimeout(function(){URL.revokeObjectURL(a.href);},2000);}
function exportReport(kind){
 if(!lastReport){alert('Chưa có báo cáo. Hãy chạy Hội đồng 8 AI trước.');return;}
 if(kind==='doc'){
  var docBody=lastCouncilOut
   ?'<div style="font-family:Arial,sans-serif;font-size:13px;line-height:1.45;">'
    +'<h2 style="margin:0 0 6px;">BÁO CÁO HỘI ĐỒNG 8 VAI TRÒ CHUYÊN GIA AUDITPRO</h2>'
    +'<p style="margin:0 0 10px;color:#334155;">Ngày: '+esc(new Date().toLocaleString('vi-VN'))+' • '+esc(lastCouncilOut.summary.headline)+'</p>'
    +'<div style="background:#eff6ff;border:1px solid #93c5fd;padding:10px;border-radius:6px;margin-bottom:12px;">'
    +'<b>KẾT LUẬN CHÍNH</b><ul>'+lastCouncilOut.summary.points.map(function(pt){return '<li>'+esc(pt)+'</li>';}).join('')+'</ul></div>'
    +'<h3>Bảng so sánh kết luận của 8 AI</h3>'
    +'<table border="1" cellspacing="0" cellpadding="6" style="width:100%;border-collapse:collapse;font-size:12px;">'
    +'<tr style="background:#e2e8f0;"><th>Vai trò AI</th><th>Mức rủi ro</th><th>Kết luận chính</th><th>Hướng xử lý</th></tr>'
    +lastCouncilOut.outputs.map(function(o){var rk=o.risk||classifyRiskLevel('',0);return '<tr><td><b>'+esc((o.icon||'')+' '+o.name)+'</b></td><td>'+esc(rk.icon+' '+rk.label+' ('+rk.desc+')')+'</td><td>'+esc(o.conclusion||'')+'</td><td>'+esc(o.action||o.riskNote||'')+'</td></tr>';}).join('')
    +'</table>'
    +lastCouncilOut.outputs.map(function(o){return '<h4 style="margin:14px 0 4px;">'+esc((o.icon||'')+' '+o.name)+' ('+esc(o.source||'')+')</h4><pre style="font-family:Arial,sans-serif;white-space:pre-wrap;font-size:12px;margin:0;">'+esc(stripMd(o.text))+'</pre>';}).join('')
    +'</div>'
   :'<pre style="font-family:Arial;white-space:pre-wrap">'+esc(lastReport)+'</pre>';
  download('AuditPro_BaoCaoChuyenGia.doc','<html><meta charset="utf-8"><body>'+docBody+'</body></html>','application/msword');
 }
 else if(kind==='xls')download('AuditPro_BaoCaoChuyenGia.xls','<html><meta charset="utf-8"><table><tr><td><pre>'+esc(lastReport)+'</pre></td></tr></table></html>','application/vnd.ms-excel');
 else if(kind==='pdf'){var pScrBlob=new Blob(['window.addEventListener("load",function(){try{window.print();}catch(e){}});'],{type:'application/javascript;charset=utf-8'});var pScrUrl=URL.createObjectURL(pScrBlob);var pdfHtml='<!doctype html><html><head><meta charset="utf-8"><title>Báo cáo AuditPro</title><style>body{font-family:Arial,sans-serif;padding:16px;}pre{white-space:pre-wrap;font-family:inherit;line-height:1.45;}@media print{body{padding:0;}}</style></head><body><pre>'+esc(lastReport)+'</pre><script src="'+pScrUrl+'"><\/script></body></html>';setTimeout(function(){try{URL.revokeObjectURL(pScrUrl);}catch(e){}},60000);var pBlob=new Blob([pdfHtml],{type:'text/html;charset=utf-8'});var pUrl=URL.createObjectURL(pBlob);var w=global.open(pUrl,'_blank');if(!w){download('AuditPro_BaoCaoChuyenGia_InPDF.html',pdfHtml,'text/html;charset=utf-8');}setTimeout(function(){URL.revokeObjectURL(pUrl);},60000);}
 else download('AuditPro_BaoCaoChuyenGia.txt',lastReport);
}

function placeExpertFab(){
 var fab=document.getElementById('expertFab');
 if(!fab){
   fab=document.createElement('button');fab.id='expertFab';fab.type='button';
   fab.setAttribute('aria-label','Mở Hội Đồng 8 AI Chuyên Gia');
   fab.innerHTML='<span class="ef-main">🧠 8 AI</span><span class="ef-sub">Chuyên Gia</span>';
   fab.onclick=function(){var s=document.getElementById('expertSheet');if(s)s.classList.add('open');};
   document.body.appendChild(fab);
 }
 var slots=document.querySelectorAll('.expert-slot');var target=null;
 for(var i=0;i<slots.length;i++){
   var r=slots[i].getBoundingClientRect();
   if(r.width>0&&r.height>=0&&slots[i].offsetParent!==null){target=slots[i];break;}
 }
 if(!target){fab.style.display='none';return;}
 if(fab.parentNode!==target)target.appendChild(fab);
 fab.style.display='flex';
}
function buildUI(){
 if(document.getElementById('expertFab'))return;
 var fab=document.createElement('button');fab.id='expertFab';fab.type='button';
 fab.setAttribute('aria-label','Mở Hội Đồng 8 AI Chuyên Gia');
 fab.innerHTML='<span class="ef-main">🧠 8 AI</span><span class="ef-sub">Chuyên Gia</span>';
 fab.onclick=function(){document.getElementById('expertSheet').classList.add('open');};
 document.body.appendChild(fab);
 placeExpertFab();
 if(typeof MutationObserver!=='undefined'){
   var mo=new MutationObserver(function(){placeExpertFab();});
   mo.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class','style']});
 }
 setInterval(placeExpertFab,1500);
 var sheet=document.createElement('div');sheet.id='expertSheet';
 sheet.innerHTML='<div class="expert-head"><div><b>🧠 Hội Đồng 8 AI Chuyên Gia</b><div class="expert-sub">8 vai trò: Kế toán • Thuế • Kiểm toán • Gian lận • Tài chính • Kiểm soát • Giá thành • Phản biện — rule cục bộ + AI cloud Gemini/Groq/Kilo/OpenRouter & key máy thay phiên theo vai trò (không phải 8 mô hình riêng)</div></div><button class="expert-close" aria-label="Đóng">✕</button></div>'
 +'<div class="expert-body">'
 +'<div class="expert-chat-box"><div id="expertChatAnswer" class="expert-chat-answer" aria-live="polite"></div><div id="expertAttachPreview" class="expert-attach-preview"></div><div class="expert-input-row"><button type="button" id="expertAttachBtn" class="expert-attach-btn" title="Thêm tệp hoặc ảnh" aria-label="Thêm tệp hoặc ảnh">📎</button><input type="file" id="expertFileInput" accept="image/*,.pdf,.xml,.csv,.txt,.doc,.docx,.xls,.xlsx" multiple hidden /><textarea id="expertQuestion" rows="2" placeholder="Nhập câu hỏi nghiệp vụ (hoặc để trống để phân tích dữ liệu đang có)..."></textarea></div></div>'
 +'<div class="expert-actions expert-run-actions"><button id="expertRun" class="expert-primary">▶ Phân tích</button><button id="expertLocal">Phân tích nhanh</button></div>'
 +'<div id="expertProgress" class="expert-progress"></div><div id="expertResult" class="expert-result"></div>'
 +'<div class="expert-actions"><button data-exp="doc">Xuất Word</button><button data-exp="xls">Xuất Excel</button><button data-exp="pdf">In / PDF</button><button id="expertCopy">Sao chép</button></div>'
 +'<details class="expert-collapse"><summary>📚 Thư viện tình huống thực hành</summary><div class="expert-cases">'+CASES.map(function(c,i){return '<button class="expert-case" data-case="'+i+'"><b>'+esc(c[0])+'</b> — '+esc(c[1])+'</button>';}).join('')+'</div></details>'
 +'<h3>🕘 Lịch sử phân tích</h3><div id="expertHistory"></div></div>';
 document.body.appendChild(sheet);
 sheet.querySelector('.expert-close').onclick=function(){sheet.classList.remove('open');};
 sheet.querySelectorAll('[data-case]').forEach(function(b){b.onclick=function(){var c=CASES[Number(b.dataset.case)];document.getElementById('expertQuestion').value=c[1]+'. '+c[2]+' Hãy phân tích bản chất, căn cứ, định khoản/thủ tục, rủi ro và phương án xử lý.';sheet.querySelector('.expert-body').scrollTop=0;};});
 sheet.querySelectorAll('[data-exp]').forEach(function(b){b.onclick=function(){exportReport(b.dataset.exp);};});
 document.getElementById('expertCopy').onclick=function(){if(lastReport&&navigator.clipboard)navigator.clipboard.writeText(lastReport);};
 function renderHistory(){var box=document.getElementById('expertHistory');var h=[];try{h=JSON.parse(global.localStorage.getItem(HISTORY_KEY)||'[]');}catch(e){}
  box.innerHTML=h.length?h.map(function(x,i){return '<button class="expert-case" data-hist="'+i+'">'+esc(new Date(x.at).toLocaleString('vi-VN'))+' • Rủi ro '+fmtScore(x.score)+' • '+esc((x.q||'Phân tích toàn bộ').slice(0,80))+'</button>';}).join(''):'<div class="expert-sub">Chưa có lịch sử.</div>';
  box.querySelectorAll('[data-hist]').forEach(function(b){b.onclick=function(){lastReport=h[Number(b.dataset.hist)].report;document.getElementById('expertResult').innerHTML='<pre>'+esc(lastReport)+'</pre>';};});}
 renderHistory();
 var _pendingAtts=[];
 function _renderAttachPreview(){
  var pv=document.getElementById('expertAttachPreview');if(!pv)return;
  if(!_pendingAtts.length){pv.innerHTML='';pv.classList.remove('has-items');return;}
  pv.classList.add('has-items');
  pv.innerHTML=_pendingAtts.map(function(a,i){
   return '<div class="eap-chip">'+(a.thumb?'<img src="'+a.thumb+'" alt=""/>':'📄 ')+'<span>'+esc(a.name.slice(0,22))+'</span><button type="button" data-rmatt="'+i+'" aria-label="Xóa">×</button></div>';
  }).join('');
  pv.querySelectorAll('[data-rmatt]').forEach(function(b){b.onclick=function(){_pendingAtts.splice(Number(b.dataset.rmatt),1);_renderAttachPreview();};});
 }
 function _clearAtts(){var snap=_pendingAtts.slice();_pendingAtts=[];_renderAttachPreview();return snap;}
 function _buildQueryWithAtts(baseQ,atts){
  if(!atts||!atts.length)return baseQ;
  var extra=atts.map(function(a){return a.text?('[Tệp '+a.name+']: '+a.text.slice(0,1200)):('[Tệp đính kèm: '+a.name+']');}).join('\n');
  return (baseQ?baseQ+'\n':'')+extra;
 }
 var _ab=document.getElementById('expertAttachBtn'),_fi=document.getElementById('expertFileInput');
 if(_ab&&_fi){
  _ab.onclick=function(){_fi.value='';_fi.click();};
  _fi.onchange=function(){
   var files=Array.prototype.slice.call(_fi.files||[],0,5);
   files.forEach(function(file){
    if(file.size>10*1024*1024)return;
    var isImg=/^image\/(png|jpe?g|webp|gif)$/i.test(file.type||'');
    var isTxt=/\.(txt|csv|xml|json|md)$/i.test(file.name||'')||/^text\//i.test(file.type||'');
    if(isImg&&typeof FileReader!=='undefined'){
     var fr=new FileReader();
     fr.onload=function(){_pendingAtts.push({name:file.name,type:file.type,thumb:String(fr.result||'')});_renderAttachPreview();};
     fr.readAsDataURL(file);
    }else if(isTxt&&typeof FileReader!=='undefined'){
     var frt=new FileReader();
     frt.onload=function(){_pendingAtts.push({name:file.name,type:file.type,text:String(frt.result||'').slice(0,4000)});_renderAttachPreview();};
     frt.readAsText(file,'utf-8');
    }else{
     _pendingAtts.push({name:file.name,type:file.type||''});
     _renderAttachPreview();
    }
   });
  };
 }
 document.getElementById('expertLocal').onclick=function(){var q=document.getElementById('expertQuestion').value.trim();var atts=_clearAtts();var qAll=_buildQueryWithAtts(q,atts);var a=analyzeLocal(qAll);var pack=quickSummaryItems(qAll,a);lastReport=quickSummaryReport(qAll,a);renderChatBubble(q,pack.items,pack.note,atts);var _qi=document.getElementById('expertQuestion');if(_qi)_qi.value='';var prog=document.getElementById('expertProgress');var res=document.getElementById('expertResult');if(prog)prog.textContent='Xong (gọn, tức thì)';if(res)res.innerHTML='';saveHistory(q||(atts.length?atts[0].name:''),lastReport,a.riskScore);renderHistory();};
 async function _execCouncil(btn,runAll){
  btn.disabled=true;var q=document.getElementById('expertQuestion').value.trim();var atts=_clearAtts();var qAll=_buildQueryWithAtts(q,atts);
  var prog=document.getElementById('expertProgress');var res=document.getElementById('expertResult');res.innerHTML='';
  var t0=Date.now();
  try{var out=await runCouncil(qAll,function(i,ex,mode){prog.textContent=mode==='cache'?'Đang nạp từ bộ nhớ đệm 20 phút…':('Đang gọi 1 lượt AI ('+(runAll?'8':'2–3')+' vai trò đúng câu hỏi, tối đa 20s)…');},{runAll:runAll});
   var sec=((Date.now()-t0)/1000).toFixed(1);
   var chatItems=out.outputs.slice(0,3).map(function(o,ix){return {kind:ix===0?'concl':(ix===1?'focus':'law'),label:o.name.replace(/^AI\s+/i,'').toUpperCase(),text:String(o.conclusion||'').slice(0,220)};});
   var firstNote=out.outputs[0]&&out.outputs[0].action?out.outputs[0].action:'Đối chiếu chứng từ gốc trước khi ghi sổ.';
   renderChatBubble(q,chatItems,firstNote,atts);
   var _qi2=document.getElementById('expertQuestion');if(_qi2)_qi2.value='';
   prog.textContent=(out.cached?'[Cache 0đ] ':'['+sec+'s] ')+out.summary.headline;
   res.innerHTML='';
  }catch(e){prog.textContent='Chuyển sang phân tích cục bộ (thử lại sau).';}
  btn.disabled=false;renderHistory();
 }
 document.getElementById('expertRun').onclick=function(){_execCouncil(this,false);};

}
if(typeof document!=='undefined'){if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',buildUI);else buildUI();}
global.AuditProExperts={EXPERTS:EXPERTS,CASES:CASES,analyzeLocal:analyzeLocal,selectRelevantExperts:selectRelevantExperts,buildLibraryContext:buildLibraryContext,quickSummaryReport:quickSummaryReport,askCouncilBatched:askCouncilBatched,runCouncil:runCouncil,exportReport:exportReport,askAI:askAI,cloudReady:cloudReady,CLOUD_ROTATION:CLOUD_ROTATION,extractConclusion:extractConclusion,extractActionGuide:extractActionGuide,classifyRiskLevel:classifyRiskLevel,buildExecutiveSummary:buildExecutiveSummary,renderCouncilHtml:renderCouncilHtml};
if(typeof module!=='undefined'&&module.exports)module.exports=global.AuditProExperts;
})(typeof window!=='undefined'?window:globalThis);
