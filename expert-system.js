/* AuditPro Expert System v9.74 — 8 vai tro chuyen gia: rule cuc bo + AI cloud Gemini/Groq/Kilo & key may thay phien theo vai tro (khong phai 8 mo hinh rieng) */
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
var CLOUD_ROTATION=['gemini','groq','kilo','openrouter','openai','anthropic'];
function stripMd(s){
 return String(s||'').replace(/\*\*/g,'').replace(/__/g,'').replace(/^#{1,4}\s*/gm,'').replace(/^\s*\|[-:\s|]+\|\s*$/gm,'').replace(/\n{3,}/g,'\n\n').trim();
}
function isQuotaOrTokenError(err){
 var m=String((err&&err.message)||err||'').toLowerCase();
 return /429|quota|token|rate.?limit|limit|exhaust|credit|billing|insufficient|402|overloaded|503|timeout|aborted|empty|rỗng|tra ve rong|\brong\b/.test(m);
}
function extractConclusion(text,expert,analysis){
 var clean=stripMd(text);
 if(!clean){
  return 'Cần rà soát thêm dữ liệu gốc theo phạm vi '+((expert&&expert.scope)||'nghiệp vụ')+' (rủi ro cục bộ '+(analysis?analysis.riskScore:0)+'/100).';
 }
 var m=clean.match(/(?:^|\n)\s*(?:\d+\.?\s*)?KẾT\s*LUẬN[^\n]*\n+([\s\S]{10,700}?)(?=\n\s*(?:---+|\*\*|BẰNG CHỨNG|CĂN CỨ|BÚT TOÁN|THỦ TỤC|RỦI RO|VIỆC CẦN|VIEC CAN|$))/i);
 if(m&&m[1]){
  var lines=m[1].split('\n').map(function(x){return x.replace(/^[-•*]\s*/,'').trim();}).filter(Boolean).slice(0,3);
  if(lines.length)return lines.join(' • ').slice(0,420);
 }
 var fallback=clean.split('\n').map(function(x){return x.replace(/^[-•*|\s]+/,'').replace(/\|+$/,'').trim();}).filter(function(x){return x.length>15&&!/^===/.test(x)&&!/^\[AI không/.test(x);}).slice(0,2);
 return (fallback.join(' • ')||clean.slice(0,280)).slice(0,420);
}
function extractRiskNote(text,analysis){
 var clean=stripMd(text);
 var m=clean.match(/(?:^|\n)\s*(?:\d+\.?\s*)?RỦI\s*RO[^\n]*\n+([\s\S]{8,300}?)(?=\n\s*(?:---+|VIỆC CẦN|BÚT TOÁN|CĂN CỨ|BẰNG CHỨNG|$))/i);
 if(m&&m[1]){
  var ln=m[1].split('\n').map(function(x){return x.replace(/^[-•*]\s*/,'').trim();}).filter(Boolean).slice(0,2);
  if(ln.length)return ln.join(' • ').slice(0,220);
 }
 return 'Rủi ro cục bộ '+(analysis?analysis.riskScore:0)+'/100 ('+(analysis?analysis.riskLevel:'')+')';
}
function buildExecutiveSummary(outputs,analysis){
 var rev=outputs.filter(function(o){return o.id==='reviewer';})[0];
 var answered=outputs.filter(function(o){return o.ai;}).length;
 var points=[];
 if(rev&&rev.conclusion)points.push('Tổng hợp Kiểm định: '+rev.conclusion);
 outputs.slice(0,3).forEach(function(o){if(o.conclusion)points.push(o.icon+' '+o.name+': '+o.conclusion.split(' • ')[0]);});
 return {
  headline:'Đã hoàn tất '+outputs.length+'/8 vai trò AI ('+answered+' phản hồi Cloud/API, '+(outputs.length-answered)+' dự phòng cục bộ) • Rủi ro cục bộ '+analysis.riskScore+'/100 ('+analysis.riskLevel+')',
  points:points.slice(0,4)
 };
}
function renderCouncilHtml(out){
 var exec=out.summary||buildExecutiveSummary(out.outputs,out.analysis);
 var rows=out.outputs.map(function(o){
  var srcBadge=o.ai?'<span style="color:#34d399;font-weight:700;">● '+esc(o.source||'Cloud AI')+'</span>':'<span style="color:#fbbf24;font-weight:700;">● '+esc(o.source||'Dự phòng cục bộ')+'</span>';
  return '<tr>'
   +'<td style="padding:8px;border:1px solid rgba(148,163,184,0.28);vertical-align:top;white-space:nowrap;font-weight:700;">'+esc((o.icon||'')+' '+o.name)+'</td>'
   +'<td style="padding:8px;border:1px solid rgba(148,163,184,0.28);vertical-align:top;font-size:12px;">'+srcBadge+'</td>'
   +'<td style="padding:8px;border:1px solid rgba(148,163,184,0.28);vertical-align:top;font-size:12.5px;line-height:1.45;">'+esc(o.conclusion||'')+'</td>'
   +'<td style="padding:8px;border:1px solid rgba(148,163,184,0.28);vertical-align:top;font-size:12px;line-height:1.4;">'+esc(o.riskNote||'')+'</td>'
   +'</tr>';
 }).join('');
 var details=out.outputs.map(function(o){
  return '<details class="expert-out" style="margin-top:8px;border:1px solid rgba(148,163,184,0.25);border-radius:10px;padding:8px 10px;">'
   +'<summary style="cursor:pointer;font-weight:700;font-size:13px;">'+esc((o.icon||'')+' '+o.name)+' <small style="font-weight:400;opacity:0.8;">('+esc(o.source||'Rule cục bộ')+')</small></summary>'
   +'<pre style="white-space:pre-wrap;margin:8px 0 0;font-family:inherit;font-size:12.5px;line-height:1.5;">'+esc(o.text)+'</pre></details>';
 }).join('');
 return '<div class="expert-exec-box" style="background:rgba(37,99,235,0.14);border:1px solid rgba(96,165,250,0.45);border-radius:12px;padding:12px;margin:10px 0;">'
  +'<div style="font-weight:800;font-size:14px;color:#fff;margin-bottom:6px;">📌 KẾT LUẬN CHÍNH (Ý chính tại khung chat)</div>'
  +'<div style="font-size:12.5px;color:#93c5fd;margin-bottom:6px;">'+esc(exec.headline)+'</div>'
  +'<ul style="margin:0;padding-left:18px;display:grid;gap:4px;font-size:13px;line-height:1.45;">'+exec.points.map(function(pt){return '<li>'+esc(pt)+'</li>';}).join('')+'</ul>'
  +'</div>'
  +'<div style="font-weight:800;font-size:13.5px;margin:12px 0 6px;">📊 Bảng so sánh kết luận của 8 AI</div>'
  +'<div style="overflow-x:auto;-webkit-overflow-scrolling:touch;border-radius:10px;">'
  +'<table style="width:100%;min-width:620px;border-collapse:collapse;font-size:12.5px;background:rgba(15,23,42,0.55);">'
  +'<thead><tr style="background:rgba(30,41,59,0.95);text-align:left;">'
  +'<th style="padding:8px;border:1px solid rgba(148,163,184,0.3);">Vai trò AI</th>'
  +'<th style="padding:8px;border:1px solid rgba(148,163,184,0.3);">Nguồn</th>'
  +'<th style="padding:8px;border:1px solid rgba(148,163,184,0.3);">Kết luận chính</th>'
  +'<th style="padding:8px;border:1px solid rgba(148,163,184,0.3);">Rủi ro / Đề xuất</th>'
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
async function askCloud(provider,system,user){
 /* cloudApiFetch da parse JSON + nem loi HTTP: ket qua la object {ok,provider,model,text}, khong phai Response */
 var data=await global.cloudApiFetch('/api/ai/chat',{method:'POST',timeoutMs:45000,body:JSON.stringify({provider:provider,system:system,userText:user,maxTokens:1800,temperature:0.2})});
 if(!data||data.ok===false)throw new Error((data&&(data.error||data.message))||'Cloud AI khong tra noi dung');
 var text=String(data.text||'').trim();
 if(!text)throw new Error('Cloud AI tra ve rong');
 return {text:text,source:'Cloud '+(data.provider||provider)+(data.model?'/'+data.model:'')};
}
async function askAI(expert,question,analysis,prior,index,exhaustedMap){
 var exhausted=exhaustedMap||new Set();
 var providers=getProviders();
 var hasLocal=providers.length>0&&typeof global.callSingleProvider==='function';
 var hasCloud=cloudReady();
 if(!hasLocal&&!hasCloud)return null;
 var system='Bạn là '+expert.name+' trong AuditPro. Nhiệm vụ: '+expert.focus+'. BẮT BUỘC mở đầu bằng mục "KẾT LUẬN:" (2-3 gạch đầu dòng ngắn gọn, rõ ý chính). Sau đó trình bày: BẰNG CHỨNG / SỐ LIỆU, CĂN CỨ, BÚT TOÁN / THỦ TỤC ĐỀ XUẤT, RỦI RO, VIỆC CẦN BỔ SUNG. QUY TẮC TUYỆT ĐỐI CHỐNG BỊA SỐ LIỆU: (1) KHÔNG tự bịa bất kỳ con số, số tiền, ngày tháng, mã chứng từ, tỷ lệ % hay số hiệu điều khoản/thông tư nào không có trong dữ liệu đầu vào; (2) Mọi số liệu trích dẫn phải khớp chính xác 100% với mục "Dữ liệu cục bộ đã tính"; (3) Nếu dữ liệu chưa có hoặc bằng 0, ghi rõ "chưa có dữ liệu thực tế trong hệ thống" — KHÔNG ước lượng như số thật; (4) Không chắc căn cứ pháp lý thì ghi "cần đối chiếu văn bản hiện hành"; (5) Không kết luận gian lận khi chưa đủ bằng chứng; (6) Không dùng ký tự bảng markdown rườm rà.';
 var user='Tình huống: '+(question||'Phân tích toàn bộ dữ liệu hiện có')+'\n\nDữ liệu cục bộ đã tính:\n'+localReport(expert,question,analysis)+(prior?'\n\nTóm tắt các chuyên gia trước để phản biện:\n'+prior.slice(0,8000):'');
 var idx=Number.isInteger(index)?index:0;
 var channels=[];
 var first=CLOUD_ROTATION[idx%3];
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
    if(switchedFrom.length)res.source=res.source+' (đã tự chuyển từ '+switchedFrom.join('→')+')';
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
 return {text:'KẾT LUẬN:\n- Đã hoàn tất phân tích dự phòng bằng rule cục bộ do các AI cloud hết hạn mức/lỗi kết nối ('+(lastErr&&lastErr.message?lastErr.message:'không rõ')+').\n- Cần rà soát lại chứng từ gốc theo phạm vi '+expert.scope+'.\n\n'+localReport(expert,question,analysis),source:'Rule cục bộ (tự dự phòng)',aiError:true};
}
var lastReport='';
var lastCouncilOut=null;
async function runCouncil(question,onProgress){
 var analysis=analyzeLocal(question);
 var outputs=[];
 var exhausted=new Set();
 for(var i=0;i<EXPERTS.length;i++){
  var ex=EXPERTS[i];if(onProgress)onProgress(i,ex);
  var prior=i===EXPERTS.length-1?outputs.map(function(o){return o.name+': '+o.conclusion;}).join('\n'):'';
  var ai=await askAI(ex,question,analysis,prior,i,exhausted);
  var txt=ai?ai.text:('KẾT LUẬN:\n- '+localReport(ex,question,analysis));
  outputs.push({
   id:ex.id,
   icon:ex.icon,
   name:ex.name,
   text:txt,
   ai:!!(ai&&!ai.aiError),
   source:ai?ai.source:'Rule cục bộ',
   conclusion:extractConclusion(txt,ex,analysis),
   riskNote:extractRiskNote(txt,analysis)
  });
 }
 var summary=buildExecutiveSummary(outputs,analysis);
 lastCouncilOut={analysis:analysis,outputs:outputs,summary:summary,question:question||''};
 lastReport='BÁO CÁO HỘI ĐỒNG 8 VAI TRÒ CHUYÊN GIA AUDITPRO\nNgày: '+new Date().toLocaleString('vi-VN')+'\n'+summary.headline+'\n\nKẾT LUẬN CHÍNH:\n'+summary.points.map(function(pt){return '- '+pt;}).join('\n')+'\n\nBẢNG SO SÁNH 8 AI:\n'+outputs.map(function(o){return '- '+o.name+' ['+(o.source||'Rule cục bộ')+']: '+o.conclusion+' | Rủi ro: '+o.riskNote;}).join('\n')+'\n\n'+outputs.map(function(o){return '===== '+o.name+' (Nguồn: '+(o.source||'Rule cục bộ')+') =====\n'+o.text;}).join('\n\n');
 saveHistory(question,lastReport,analysis.riskScore);
 return {analysis:analysis,outputs:outputs,summary:summary,report:lastReport};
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
    +'<tr style="background:#e2e8f0;"><th>Vai trò AI</th><th>Nguồn</th><th>Kết luận chính</th><th>Rủi ro / Đề xuất</th></tr>'
    +lastCouncilOut.outputs.map(function(o){return '<tr><td><b>'+esc((o.icon||'')+' '+o.name)+'</b></td><td>'+esc(o.source||'')+'</td><td>'+esc(o.conclusion||'')+'</td><td>'+esc(o.riskNote||'')+'</td></tr>';}).join('')
    +'</table>'
    +lastCouncilOut.outputs.map(function(o){return '<h4 style="margin:14px 0 4px;">'+esc((o.icon||'')+' '+o.name)+' ('+esc(o.source||'')+')</h4><pre style="font-family:Arial,sans-serif;white-space:pre-wrap;font-size:12px;margin:0;">'+esc(stripMd(o.text))+'</pre>';}).join('')
    +'</div>'
   :'<pre style="font-family:Arial;white-space:pre-wrap">'+esc(lastReport)+'</pre>';
  download('AuditPro_BaoCaoChuyenGia.doc','<html><meta charset="utf-8"><body>'+docBody+'</body></html>','application/msword');
 }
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
 setInterval(placeExpertFab,1500);
 var sheet=document.createElement('div');sheet.id='expertSheet';
 sheet.innerHTML='<div class="expert-head"><div><b>🧠 Hội Đồng 8 AI Chuyên Gia</b><div class="expert-sub">8 vai trò: Kế toán • Thuế • Kiểm toán • Gian lận • Tài chính • Kiểm soát • Giá thành • Phản biện — rule cục bộ + AI cloud Gemini/Groq/Kilo & key máy thay phiên theo vai trò (không phải 8 mô hình riêng)</div></div><button class="expert-close" aria-label="Đóng">✕</button></div>'
 +'<div class="expert-body">'
 +'<label class="expert-label" for="expertQuestion">Tình huống / câu hỏi nghiệp vụ</label><textarea id="expertQuestion" rows="7" placeholder="Ví dụ: Hóa đơn đầu vào 55 triệu trả tiền mặt, xử lý thuế và định khoản thế nào? Hoặc để trống để phân tích toàn bộ dữ liệu hiện có."></textarea>'
 +'<div class="expert-actions expert-run-actions"><button id="expertRun" class="expert-primary">▶ Chạy Hội Đồng 8 AI</button><button id="expertLocal">Phân tích nhanh không AI</button></div>'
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
 document.getElementById('expertLocal').onclick=function(){var q=document.getElementById('expertQuestion').value.trim();var a=analyzeLocal(q);lastReport=localReport(EXPERTS[7],q,a);document.getElementById('expertResult').innerHTML='<pre>'+esc(lastReport)+'</pre>';saveHistory(q,lastReport,a.riskScore);renderHistory();};
 document.getElementById('expertRun').onclick=async function(){
  var btn=this;btn.disabled=true;var q=document.getElementById('expertQuestion').value.trim();
  var prog=document.getElementById('expertProgress');var res=document.getElementById('expertResult');res.innerHTML='';
  try{var out=await runCouncil(q,function(i,ex){prog.textContent='Đang chạy '+(i+1)+'/8: '+ex.icon+' '+ex.name+'…';});
   prog.textContent='Hoàn tất 8/8 AI • Rủi ro cục bộ '+out.analysis.riskScore+'/100 ('+out.analysis.riskLevel+')';
   res.innerHTML=renderCouncilHtml(out);
  }catch(e){prog.textContent='Lỗi: '+(e&&e.message?e.message:e);}
  btn.disabled=false;renderHistory();};
}
if(typeof document!=='undefined'){if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',buildUI);else buildUI();}
global.AuditProExperts={EXPERTS:EXPERTS,CASES:CASES,analyzeLocal:analyzeLocal,runCouncil:runCouncil,exportReport:exportReport,askAI:askAI,cloudReady:cloudReady,CLOUD_ROTATION:CLOUD_ROTATION,extractConclusion:extractConclusion,buildExecutiveSummary:buildExecutiveSummary,renderCouncilHtml:renderCouncilHtml};
if(typeof module!=='undefined'&&module.exports)module.exports=global.AuditProExperts;
})(typeof window!=='undefined'?window:globalThis);
