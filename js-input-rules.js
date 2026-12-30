// AuditPro · Đọc AGENTS.md trước khi sửa. AP02 · Dùng chung đầu vào với kế toán, kiểm toán và đối chiếu Telegram.
// AuditPro • Boundary between localized user input and canonical stored data.
// Never apply localized grouping to stored JSON numbers, dates or XML quantities.
const AuditInput = (() => {
  const limit=Number.MAX_SAFE_INTEGER;
  function decimal(raw) {
    if(typeof raw==='number')return Number.isFinite(raw)&&Math.abs(raw)<=limit?raw:NaN;
    if(typeof raw!=='string'||raw.length>128||/[\r\n\t]/.test(raw))return NaN;
    let t=raw.trim().replace(/[\u00a0\u202f]/g,' ').replace(/^−/,'-');
    const currency=/^(?:vnd|vnđ|đ|₫|đồng)\s*|\s*(?:vnd|vnđ|đồng|đ|₫)$/iu;
    const bare=t.replace(currency,'').trim();
    const paren=bare.startsWith('(')&&bare.endsWith(')');
    const negative=paren||bare.startsWith('-');
    t=paren?bare.slice(1,-1).trim():bare.replace(/^[+-]/,'').trim();
    if(paren&&bare===raw.trim().replace(/[\u00a0\u202f]/g,' '))t=t.replace(currency,'').trim();
    let canonical;
    if(/^\d+$/.test(t))canonical=t;
    else if(/^[1-9]\d{0,2}(?: \d{3})+(?:[.,]\d+)?$/.test(t))canonical=t.replace(/ /g,'').replace(',','.');
    else if(/^[1-9]\d{0,2}(?:\.\d{3})+(?:,\d+)?$/.test(t))canonical=t.replace(/\./g,'').replace(',','.');
    else if(/^[1-9]\d{0,2}(?:,\d{3})+(?:\.\d+)?$/.test(t))canonical=t.replace(/,/g,'');
    else if(/^\d+[.,]\d+$/.test(t))canonical=t.replace(',','.');
    else return NaN;
    const n=Number(canonical);
    if(!Number.isFinite(n)||n>limit)return NaN;
    // Refuse decimals that Number would silently promote to whole dong or round away.
    if(canonical.includes('.')){
      const [whole,fraction]=canonical.split('.');
      const f=fraction.replace(/0+$/,'');
      if(f&&(f.length>15||n.toFixed(f.length)!==Number(whole)+'.'+f))return NaN;
    }
    return negative&&n!==0?-n:n;
  }

  function vnd(raw){
    const n=decimal(raw);
    return Number.isSafeInteger(n)?n:NaN;
  }

  function isISO(value){
    if(typeof value!=='string'||!/^\d{4}-\d\d-\d\d$/.test(value)||value.startsWith('00'))return false;
    const time=Date.parse(value);
    return Number.isFinite(time)&&new Date(time).toISOString().slice(0,10)===value;
  }

  function date(raw){
    if(typeof raw!=='string')return '';
    const t=raw.trim();
    const m=/^(\d{1,2})([\/-])(\d{1,2})\2(\d{4})$/.exec(t);
    const iso=m?m[4]+'-'+m[3].padStart(2,'0')+'-'+m[1].padStart(2,'0'):t;
    return isISO(iso)?iso:'';
  }

  function dateFromText(raw){
    const m=String(raw??'').match(/\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}[\/-]\d{1,2}[\/-]\d{4})\b|ngày\s*(\d{1,2})\s*tháng\s*(\d{1,2})\s*năm\s*(\d{4})\b/iu);
    return !m?'':date(m[1]?m[1]+'/'+m[2]+'/'+m[3]:m[0]);
  }

  // Whole, already isolated money phrase. Reject an unparsed suffix, a repeated
  // magnitude or a fractional dong rather than computing from a partial match.
  function phrase(raw){
    if(typeof raw==='number')return vnd(raw);
    if(typeof raw!=='string'||raw.length>160)return NaN;
    let s=raw.normalize('NFC').trim().toLowerCase();
    const negative=/^(?:[−-]|(?:âm|am|lỗ|lo)\s)/.test(s);
    if(negative)s=s.replace(/^(?:[−-]|(?:âm|am|lỗ|lo)\s)\s*/,'');
    const simple=vnd(s);
    if(Number.isFinite(simple))return negative?(simple>=0?-simple:NaN):simple;
    let prev=Infinity,total=0;
    while(s){
      const m=/^(\d[\d., \u00a0\u202f]*?)\s*(triệu|trieu|tr|củ|cu|tỷ|ty|tỉ|ti|nghìn|nghin|ngàn|ngan|k|đồng|dong|vnđ|vnd|đ|₫)(?:\s*(rưỡi|ruoi))?(?=\s|\d|$)/u.exec(s);
      if(!m)return NaN;
      const scale=/^(?:tỷ|ty|tỉ|ti)$/.test(m[2])?1e9:/^(?:triệu|trieu|tr|củ|cu)$/.test(m[2])?1e6:/^(?:nghìn|nghin|ngàn|ngan|k)$/.test(m[2])?1e3:1;
      if(scale>=prev||(m[3]&&scale===1))return NaN;
      const amount=decimal(m[1]);
      if(!Number.isFinite(amount))return NaN;
      const scaled=amount*scale+(m[3]?scale/2:0);
      if(!Number.isSafeInteger(Math.round(scaled))||Math.abs(scaled-Math.round(scaled))>Math.min(1e-6,Number.EPSILON*scaled))return NaN;
      total+=Math.round(scaled);
      if(!Number.isSafeInteger(total))return NaN;
      prev=scale;
      s=s.slice(m[0].length).trim();
      if(scale>1&&/^(?:đồng|dong|vnđ|vnd|đ|₫)$/.test(s))s='';
    }
    return negative?-total:total;
  }
  // Extract exactly one amount. Mask only recognized context, never search
  // for a smaller valid suffix inside an invalid numeric token.
  function questionMoney(raw){
    let s=String(raw).normalize('NFC').toLowerCase();
    if(/[$€¥£]|\b(?:usd|eur|jpy|gbp|cny|aud|cad|sgd|krw|thb)\b/.test(s))return NaN;
    for(const m of s.matchAll(/\b(?:\d{4}-\d\d-\d\d|\d{1,2}[-/]\d{1,2}[-/]\d{4})\b/g)){
      if(!date(m[0]))return NaN;
      s=s.replace(m[0],' ');
    }
    s=s.replace(/(?:tháng|thang)\s*\d{1,2}(?:\/20\d\d)?\b|(?:năm|nam)\s+20\d\d\b|\b(?:20\d\d-\d\d|\d{1,2}\/20\d\d)\b/gu,' ')
       .replace(/(?:người phụ thuộc|nguoi phu thuoc|npt)\s*(?:là|:|=)?\s*\d+\b|\d+\s*(?:người phụ thuộc|nguoi phu thuoc|npt|con\b)/gu,' ');
    const m=/\d[\d., \u00a0\u202f]*\d|\d/u.exec(s);
    if(!m)return NaN;
    const left=s.slice(0,m.index),right=s.slice(m.index+m[0].length);
    if(/\d|[\p{L}.,/]$|(?:[-−(]|âm|lỗ)\s*$/u.test(left))return NaN;
    const tail=right.match(/^(?:\s*(?:triệu|trieu|tr|củ|cu|tỷ|ty|tỉ|ti|nghìn|nghin|ngàn|ngan|k|đồng|dong|vnđ|vnd|đ|₫|rưỡi|ruoi)(?!\p{L})|\s*\d[\d.,]*\d|\s*\d)*/u)[0];
    if(!tail&&(/^\p{L}/u.test(right)||!Number.isSafeInteger(vnd(m[0]))||vnd(m[0])<1000))return NaN;
    if(/\d/.test(right.slice(tail.length))||/^[.,]\d/.test(right))return NaN;
    if(/(?:[., ]\d{3}){2}/.test(m[0])&&/^\s*(?:tr|tỷ|tỉ|ty|ti|ng|k|củ)/u.test(tail))return NaN;
    return phrase(m[0]+tail);
  }
  function normVi(raw){
    return String(raw??'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[đĐ]/g,'d').replace(/\s+/g,' ').trim();
  }
  function paymentKind(method) {
    if (typeof method !== 'string' && !Number.isSafeInteger(method)) return 'pending';
    const s = normVi(method);
    if (/^(?:thanh toan )?khong dung tien mat[.]?$/.test(s)) return 'noncash';
    if (/\b(chua|khong|not|unpaid|pending|failed|cho|huy|loi|that bai|du kien|tu choi|se|tra sau|tra cham)\b/.test(s)) return 'pending';
    const bank = /\b(?:tk\s*)?112\d*\b|\bchuyen\s*khoan\b|\bngan\s*hang\b|\bbank\b|\bck\b/.test(s);
    const cash = /\b(?:tk\s*)?111\d*\b|\btm\b|\btien\s*mat\b|\bcash\b/.test(s);
    return bank === cash ? 'pending' : bank ? 'bank' : 'cash';
  }
  function invoiceKey(raw){
    const s=String(raw??'').trim().toLowerCase().replace(/\s+/g,'');
    return /^\d+$/.test(s)?s.replace(/^0+(?=\d)/,''):s;
  }
  function localDateISO(d){
    const t=d?new Date(d):new Date();
    const ms=t.getTime()+7*3600000;
    return Number.isFinite(ms)?new Date(ms).toISOString().slice(0,10):'';
  }
  function bhxhCap(isoDate){
    const d=String(isoDate??'').slice(0,10);
    // Trần tháng = 20 × lương cơ sở (NĐ 38/2019, 24/2023, 73/2024, 161/2026).
    if (d && d < '2023-07-01') return 29800000;
    if (d && d < '2024-07-01') return 36000000;
    return (d&&d<'2026-07-01')?46800000:50600000;
  }
  const taxRules=Object.freeze({
    vat8Start:'2025-07-01',
    vat8End:'2026-12-31',
    vat8WarnFrom:'2026-12-25',
    nonCashVatStart:'2025-07-01',
    nonCashVatThreshold:5000000,
    legacyCashThreshold:20000000
  });
  // Ngưỡng sàng lọc GTGT trên giá gồm thuế. TT 219/2013 Điều 15 và NĐ 181/2025 Điều 26.
  function vatCashLimit(day){
    if(!isISO(day))return null;
    return day<taxRules.nonCashVatStart?taxRules.legacyCashThreshold:taxRules.nonCashVatThreshold;
  }
  function isVat8Active(isoDate){
    const d=String(isoDate??'').slice(0,10);
    return isISO(d)&&d>=taxRules.vat8Start&&d<=taxRules.vat8End;
  }
  function isVat8Transition(isoDate){
    const d=String(isoDate??'').slice(0,10);
    return isISO(d)&&d>=taxRules.vat8WarnFrom&&d<=taxRules.vat8End;
  }
  return Object.freeze({questionMoney,decimal,vnd,isISO,date,dateFromText,phrase,normVi,paymentKind,invoiceKey,localDateISO,bhxhCap,taxRules,vatCashLimit,isVat8Active,isVat8Transition});
})();
