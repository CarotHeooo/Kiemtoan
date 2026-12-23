/* AuditPro Expert System v9.75 — 8 vai tro chuyen gia: rule cuc bo + AI cloud Gemini/Groq/Kilo & key may thay phien theo vai tro (khong phai 8 mo hinh rieng) */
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
function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}
function fmt(n){n=Number(n)||0;return n.toLocaleString('vi-VN').replace(/,/g,'.')+'đ';}
function getState(){try{return global.AccountingPro?global.AccountingPro.getState():null;}catch(e){return null;}}
function analyzeLocal(question){
 var st=getState()||{};var vouchers=st.vouchers||[];var jes=st.journalEntries||[];var findings=[];
 function add(level,title,detail){findings.push({level:level,title:title,detail:detail});}
 var seen={};vouchers.forEach(function(v){var k=[v.code||v.docNo||'',v.docDate||'',v.amount||0].join('|');if(k!=='||0'){if(seen[k])add('cao','Chứng từ có thể trùng',k);seen[k]=1;}
  if(!v.docDate)add('trung','Chứng từ thiếu ngày',String(v.code||v.id||''));
  if(Number(v.amount)>=5000000&&/tiền mặt|tien mat/i.test(String(v.paymentMethod||''))&&/đầu vào|mua/i.test(String(v.type||'')))add('cao','Hóa đơn đầu vào >=5tr trả tiền mặt',(v.code||'')+' '+fmt(v.amount)+' — rủi ro khấu trừ GTGT/chi phí TNDN, cần kiểm tra chứng từ thanh toán không dùng tiền mặt.');
  if(Number(v.amount)>0&&Number(v.amount)%10000000===0)add('thap','Số tiền tròn bất thường',(v.code||'')+' '+fmt(v.amount));});
 jes.forEach(function(e){var d=0,c=0;(e.lines||[]).forEach(function(l){d+=Number(l.debit)||0;c+=Number(l.credit)||0;});
  if(Math.abs(d-c)>1)add('cao','Bút toán không cân',(e.date||'')+' Nợ '+fmt(d)+' / Có '+fmt(c));
  var dt=e.date?new Date(e.date+'T00:00:00'):null;if(dt&&(dt.getDay()===0||dt.getDay()===6))add('thap','Bút toán cuối tuần',(e.date||'')+' '+(e.desc||''));});
 try{var inv=global.AccountingPro.computeInventorySummary()||[];inv.forEach(function(i){if(i.negative||Number(i.qty)<0)add('cao','Tồn kho âm',(i.name||i.id)+' SL '+(i.qty));});}catch(e){}
 try{var fs=global.AccountingPro.computeFinancialStatements();if(fs)add('thongtin','Tổng quan tài chính','Doanh thu '+fmt(fs.revenue)+' • Chi phí '+fmt(fs.expenses)+' • Lãi/lỗ '+fmt((fs.revenue||0)-(fs.expenses||0)));}catch(e){}
 try{var dg=global.AccountingPro.runDiagnostics();var arr=Array.isArray(dg)?dg:(dg&&dg.issues)||[];arr.slice(0,12).forEach(function(x){var sev=String((x&&x.sev)||'').toLowerCase();if(sev==='ok')return;var level=sev==='err'||sev==='error'||sev==='cao'?'cao':(sev==='warn'||sev==='warning'||sev==='trung'?'trung':'thongtin');add(level,'Chẩn đoán hệ thống',String((x&&(x.msg||x.message||x.title||x.detail))||JSON.stringify(x)));});}catch(e){}
 var docs=(global.APP&&global.APP.documents)||[];var fds=(global.APP&&global.APP.findings)||[];
 add('thongtin','Phạm vi dữ liệu đã kiểm','Chứng từ kế toán: '+vouchers.length+' • Bút toán: '+jes.length+' • Chứng từ kiểm toán: '+docs.length+' • Phát hiện: '+fds.length);
 if(question)add('thongtin','Câu hỏi/tình huống',question);
 var score=0;findings.forEach(function(f){score+=f.level==='cao'?25:f.level==='trung'?12:f.level==='thap'?4:0;});score=Math.min(100,score);
 return {findings:findings,riskScore:score,riskLevel:score>=60?'CAO':score>=30?'TRUNG BÌNH':score>0?'THẤP':'CHƯA THẤY DẤU HIỆU'};
}
function localReport(expert,question,analysis){
 var lines=['['+expert.name+'] Phạm vi: '+expert.scope,'Mức rủi ro cục bộ: '+analysis.riskScore+'/100 ('+analysis.riskLevel+')',''];
 analysis.findings.forEach(function(f){lines.push('- ['+f.level.toUpperCase()+'] '+f.title+': '+f.detail);});
 lines.push('','Lưu ý: Đây là phân tích bằng dữ liệu thật trong app. Căn cứ pháp lý cụ thể phải đối chiếu văn bản còn hiệu lực tại thời điểm giao dịch; không kết luận gian lận khi chưa đủ bằng chứng.');
 return lines.join('\n');
}
function getProviders(){
 var out=[];try{var pool=typeof global.getAiPool==='function'?global.getAiPool():JSON.parse(global.localStorage.getItem('auditpro_ai_pool_v1')||'[]');if(Array.isArray(pool))pool.forEach(function(it){if(it&&it.key)out.push({provider:String(it.provider||'').toLowerCase(),model:it.model||'',apiKey:it.key});});}catch(e){}
 try{var p=global.APP&&global.APP.prefs;var mainKey=typeof global.getApiKey==='function'?String(global.getApiKey()||''):'';var mainModel=typeof global.getEffectiveModel==='function'?String(global.getEffectiveModel()||''):'';if(p&&mainKey)out.unshift({provider:String(p.provider||'openai').toLowerCase(),model:mainModel||p.model||'',apiKey:mainKey});}catch(e){}
 return out.filter(function(x){return ['gemini','openai','groq','openrouter','anthropic','claude'].indexOf(x.provider)>=0;});
}
var CLOUD_ROTATION=['gemini','groq','kilo'];
function cloudReady(){
 try{
  var sess=typeof global.getCloudSession==='function'?global.getCloudSession():null;
  var cfg=typeof global.getCloudSyncConfig==='function'?global.getCloudSyncConfig():null;
  return Boolean(sess&&sess.token&&cfg&&cfg.url&&typeof global.cloudApiFetch==='function');
 }catch(e){return false;}
}
async function askCloud(provider,system,user){
 /* cloudApiFetch da parse JSON + nem loi HTTP: ket qua la object {ok,provider,model,text}, khong phai Response */
 var data=await global.cloudApiFetch('/api/ai/chat',{method:'POST',timeoutMs:45000,body:JSON.stringify({provider:provider,system:system,userText:user,maxTokens:1800,temperature:0.2})});
 if(!data||data.ok===false)throw new Error((data&&(data.error||data.message))||'Cloud AI khong tra noi dung');
 var text=String(data.text||'').trim();
 if(!text)throw new Error('Cloud AI tra ve rong');
 return {text:text,source:'Cloud '+(data.provider||provider)+(data.model?'/'+data.model:'')};
}
async function askAI(expert,question,analysis,prior,index){
 var providers=getProviders();
 var hasLocal=providers.length>0&&typeof global.callSingleProvider==='function';
 var hasCloud=cloudReady();
 if(!hasLocal&&!hasCloud)return null;
 var system='Bạn là '+expert.name+' trong AuditPro. Nhiệm vụ: '+expert.focus+'. Quy tắc bắt buộc: phân biệt chuẩn mực kế toán, chuẩn mực kiểm toán và pháp luật; không bịa điều khoản/thông tư; nếu không chắc căn cứ thì ghi "cần đối chiếu văn bản hiện hành"; giải thích công thức; phân biệt dữ liệu đã xác minh và giả định; không kết luận gian lận khi chưa đủ bằng chứng; trả lời tiếng Việt theo cấu trúc: Kết luận, Bằng chứng/số liệu, Căn cứ, Bút toán/thủ tục đề xuất, Rủi ro, Việc cần bổ sung.';
 var user='Tình huống: '+(question||'Phân tích toàn bộ dữ liệu hiện có')+'\n\nDữ liệu cục bộ đã tính:\n'+localReport(expert,question,analysis)+(prior?'\n\nKết quả các chuyên gia trước để phản biện:\n'+prior.slice(0,12000):'');
 var idx=Number.isInteger(index)?index:0;
 var channels=[];
 var first=CLOUD_ROTATION[idx%CLOUD_ROTATION.length];
 var orderedCloud=[first].concat(CLOUD_ROTATION.filter(function(x){return x!==first;}));
 if(idx%4===3&&hasLocal)channels.push({kind:'local'});
 if(hasCloud)orderedCloud.forEach(function(pv){channels.push({kind:'cloud',provider:pv});});
 if(hasLocal&&idx%4!==3)channels.push({kind:'local'});
 var lastErr=null;
 for(var i=0;i<channels.length;i++){
  var ch=channels[i];
  try{
   if(ch.kind==='cloud')return await askCloud(ch.provider,system,user);
   var localErr=null;
   for(var li=0;li<providers.length;li++){
    var c=providers[(idx+li)%providers.length];
    try{
     var txt=await global.callSingleProvider({provider:c.provider,model:c.model,apiKey:c.apiKey,system:system,userText:user});
     if(txt&&String(txt).trim())return {text:String(txt).trim(),source:'Key cục bộ '+c.provider+(c.model?'/'+c.model:'')};
     localErr=new Error('AI cục bộ trả về rỗng');
    }catch(le){localErr=le;}
   }
   throw localErr||new Error('AI cục bộ trả về rỗng');
  }catch(e){lastErr=e;}
 }
 return {text:'[AI không phản hồi: '+(lastErr&&lastErr.message?lastErr.message:lastErr)+']\n'+localReport(expert,question,analysis),source:'Rule cục bộ (AI lỗi)',aiError:true};
}
var lastReport='';
async function runCouncil(question,onProgress){
 var analysis=analyzeLocal(question);var outputs=[];
 for(var i=0;i<EXPERTS.length;i++){
  var ex=EXPERTS[i];if(onProgress)onProgress(i,ex);
  var prior=i===EXPERTS.length-1?outputs.map(function(o){return o.name+':\n'+o.text;}).join('\n\n'):'';
  var ai=await askAI(ex,question,analysis,prior,i);
  outputs.push({id:ex.id,name:ex.name,text:ai?ai.text:localReport(ex,question,analysis),ai:!!(ai&&!ai.aiError),source:ai?ai.source:'Rule cục bộ'});
 }
 lastReport='BÁO CÁO HỘI ĐỒNG 8 VAI TRÒ CHUYÊN GIA AUDITPRO (rule cục bộ + AI cloud/key máy thay phiên, không phải 8 mô hình riêng)\nNgày: '+new Date().toLocaleString('vi-VN')+'\nRủi ro cục bộ: '+analysis.riskScore+'/100 ('+analysis.riskLevel+')\n\n'+outputs.map(function(o){return '===== '+o.name+' (Nguồn: '+(o.source||'Rule cục bộ')+') =====\n'+o.text;}).join('\n\n');
 saveHistory(question,lastReport,analysis.riskScore);
 return {analysis:analysis,outputs:outputs,report:lastReport};
}
function saveHistory(q,report,score){try{var h=JSON.parse(global.localStorage.getItem(HISTORY_KEY)||'[]');h.unshift({at:new Date().toISOString(),q:q||'',score:score,report:report});global.localStorage.setItem(HISTORY_KEY,JSON.stringify(h.slice(0,30)));}catch(e){}}
function download(name,content,type){var b=new Blob([content],{type:type||'text/plain;charset=utf-8'});var a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=name;a.click();setTimeout(function(){URL.revokeObjectURL(a.href);},2000);}
function exportReport(kind){
 if(!lastReport){alert('Chưa có báo cáo. Hãy chạy Hội đồng 8 AI trước.');return;}
 if(kind==='doc')download('AuditPro_BaoCaoChuyenGia.doc','<html><meta charset="utf-8"><body><pre style="font-family:Arial;white-space:pre-wrap">'+esc(lastReport)+'</pre></body></html>','application/msword');
 else if(kind==='xls')download('AuditPro_BaoCaoChuyenGia.xls','<html><meta charset="utf-8"><table><tr><td><pre>'+esc(lastReport)+'</pre></td></tr></table></html>','application/vnd.ms-excel');
 else if(kind==='pdf'){var w=global.open('','_blank');if(w){w.document.write('<html><meta charset="utf-8"><title>Báo cáo AuditPro</title><body><pre style="font-family:Arial;white-space:pre-wrap">'+esc(lastReport)+'</pre><script>window.print()<\/script></body></html>');w.document.close();}}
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
 setInterval(placeExpertFab,600);
 var sheet=document.createElement('div');sheet.id='expertSheet';
 sheet.innerHTML='<div class="expert-head"><div><b>🧠 Hội Đồng 8 AI Chuyên Gia</b><div class="expert-sub">8 vai trò: Kế toán • Thuế • Kiểm toán • Gian lận • Tài chính • Kiểm soát • Giá thành • Phản biện — rule cục bộ + AI cloud Gemini/Groq/Kilo & key máy thay phiên theo vai trò (không phải 8 mô hình riêng)</div></div><button class="expert-close" aria-label="Đóng">✕</button></div>'
 +'<div class="expert-body">'
 +'<label class="expert-label" for="expertQuestion">Tình huống / câu hỏi nghiệp vụ</label><textarea id="expertQuestion" rows="7" placeholder="Ví dụ: Hóa đơn đầu vào 55 triệu trả tiền mặt, xử lý thuế và định khoản thế nào? Hoặc để trống để phân tích toàn bộ dữ liệu hiện có."></textarea>'
 +'<div class="expert-actions expert-run-actions"><button id="expertRun" class="expert-primary">▶ Chạy Hội Đồng 8 AI</button><button type="button" id="expertLocal">Phân tích nhanh không AI</button></div>'
 +'<div id="expertProgress" class="expert-progress"></div><div id="expertResult" class="expert-result"></div>'
 +'<div class="expert-actions"><button data-exp="doc">Xuất Word</button><button data-exp="xls">Xuất Excel</button><button data-exp="pdf">In / PDF</button><button id="expertCopy">Sao chép</button></div>'
 +'<h3>📚 Thư viện tình huống thực hành</h3><div class="expert-cases">'+CASES.map(function(c,i){return '<button class="expert-case" data-case="'+i+'"><b>'+esc(c[0])+'</b> — '+esc(c[1])+'</button>';}).join('')+'</div>'
 +'<h3>🕘 Lịch sử phân tích</h3><div id="expertHistory"></div></div>';
 document.body.appendChild(sheet);
 sheet.querySelector('.expert-close').onclick=function(){sheet.classList.remove('open');};
 sheet.querySelectorAll('[data-case]').forEach(function(b){b.onclick=function(){var c=CASES[Number(b.dataset.case)];document.getElementById('expertQuestion').value=c[1]+'. '+c[2]+' Hãy phân tích bản chất, căn cứ, định khoản/thủ tục, rủi ro và phương án xử lý.';sheet.querySelector('.expert-body').scrollTop=0;};});
 sheet.querySelectorAll('[data-exp]').forEach(function(b){b.onclick=function(){exportReport(b.dataset.exp);};});
 document.getElementById('expertCopy').onclick=function(){if(lastReport&&navigator.clipboard)navigator.clipboard.writeText(lastReport);};
 function renderHistory(){var box=document.getElementById('expertHistory');var h=[];try{h=JSON.parse(global.localStorage.getItem(HISTORY_KEY)||'[]');}catch(e){}
  box.innerHTML=h.length?h.map(function(x,i){return '<button class="expert-case" data-hist="'+i+'">'+esc(new Date(x.at).toLocaleString('vi-VN'))+' • Rủi ro '+x.score+'/100 • '+esc((x.q||'Phân tích toàn bộ').slice(0,80))+'</button>';}).join(''):'<div class="expert-sub">Chưa có lịch sử.</div>';
  box.querySelectorAll('[data-hist]').forEach(function(b){b.onclick=function(){lastReport=h[Number(b.dataset.hist)].report;document.getElementById('expertResult').innerHTML='<pre>'+esc(lastReport)+'</pre>';};});}
 renderHistory();
 document.getElementById('expertLocal').onclick=function(){
  var prog=document.getElementById('expertProgress');var res=document.getElementById('expertResult');
  try{
   var q=document.getElementById('expertQuestion').value.trim();
   prog.textContent='Đang phân tích nhanh không AI…';
   var a=analyzeLocal(q);var extra=[];
   try{var lib=global.AuditProLibrary;
    if(lib&&q){
     var laws=(lib.searchLaws?lib.searchLaws(q):[]).slice(0,5);
     laws.forEach(function(l){extra.push('- [Văn bản] '+(l.code||'')+' '+(l.title||'')+' (hiệu lực: '+(l.effective||'')+'): '+(l.note||''));});
     var _cr=lib.searchCases?lib.searchCases(q):[];var cases=(Array.isArray(_cr)?_cr:(_cr.rows||[])).slice(0,5);
     cases.forEach(function(c){extra.push('- [Tình huống] '+(c.topic||'')+' — '+(c.title||'')+': '+(c.checkpoints||''));});
    }}catch(e2){}
   lastReport='PHÂN TÍCH NHANH KHÔNG AI (rule cục bộ + thư viện trong máy)\n'+localReport(EXPERTS[7],q,a)+(extra.length?'\n\nTra cứu thư viện liên quan:\n'+extra.join('\n'):'');
   res.innerHTML='<section class="expert-out"><h4>⚡ Phân tích nhanh không AI <small>Rule cục bộ</small></h4><pre>'+esc(lastReport)+'</pre></section>';
   prog.textContent='Hoàn tất phân tích nhanh • Rủi ro cục bộ '+a.riskScore+'/100 ('+a.riskLevel+')';
   saveHistory(q,lastReport,a.riskScore);renderHistory();
   res.scrollIntoView({behavior:'smooth',block:'start'});
  }catch(e){prog.textContent='Lỗi phân tích nhanh: '+(e&&e.message?e.message:e);res.innerHTML='<pre>'+esc('Lỗi: '+(e&&e.stack?e.stack:e))+'</pre>';res.scrollIntoView({behavior:'smooth',block:'start'});}
 };
 document.getElementById('expertRun').onclick=async function(){
  var btn=this;btn.disabled=true;var q=document.getElementById('expertQuestion').value.trim();
  var prog=document.getElementById('expertProgress');var res=document.getElementById('expertResult');res.innerHTML='';
  try{var out=await runCouncil(q,function(i,ex){prog.textContent='Đang chạy '+(i+1)+'/8: '+ex.icon+' '+ex.name+'…';});
   prog.textContent='Hoàn tất • Rủi ro cục bộ '+out.analysis.riskScore+'/100 ('+out.analysis.riskLevel+') • Nguồn: '+out.outputs.map(function(o){return o.source;}).filter(function(v,i,a){return a.indexOf(v)===i;}).join(', ');
   res.innerHTML=out.outputs.map(function(o){return '<section class="expert-out"><h4>'+esc(o.name)+' <small>'+esc(o.source||'Rule cục bộ')+'</small></h4><pre>'+esc(o.text)+'</pre></section>';}).join('');
  }catch(e){prog.textContent='Lỗi: '+(e&&e.message?e.message:e);}
  btn.disabled=false;renderHistory();};
}
if(typeof document!=='undefined'){if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',buildUI);else buildUI();}
global.AuditProExperts={EXPERTS:EXPERTS,CASES:CASES,analyzeLocal:analyzeLocal,runCouncil:runCouncil,exportReport:exportReport,askAI:askAI,cloudReady:cloudReady,CLOUD_ROTATION:CLOUD_ROTATION};
if(typeof module!=='undefined'&&module.exports)module.exports=global.AuditProExperts;
})(typeof window!=='undefined'?window:globalThis);
