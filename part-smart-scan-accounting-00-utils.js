// AuditPro · Đọc AGENTS.md trước khi sửa. AP05 · Đối chiếu XML, VAT, trùng và chiều mua bán trước khi ghi. Sửa part-* theo build.json.
/* SMART SCAN ACCOUNTING — v1.0 (Integrated into Accounting Pro / AuditPro v9.1)
 * Isolated namespace: window.SmartScanAccounting
 * Storage key: localStorage['auditpro_smart_scan_v1']
 * Reuses AuditPro's existing camera/scanner & Tesseract when available.
 * ZERO hardcoded API keys; external AI is STRICTLY opt-in (default OFF).
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'auditpro_smart_scan_v1';
  const SCHEMA_VERSION = '1.0';

  const DOC_TYPES = [
    { id: 'vat_in', name: 'Hóa đơn GTGT đầu vào', voucherType: 'Hóa đơn đầu vào', kw: ['hóa đơn giá trị gia tăng', 'gtgt', 'mã số thuế', 'người bán', 'người mua', 'tiền thuế gtgt', 'ký hiệu', 'mẫu số'] },
    { id: 'vat_out', name: 'Hóa đơn GTGT đầu ra', voucherType: 'Hóa đơn đầu ra', kw: ['hóa đơn giá trị gia tăng', 'gtgt', 'bán hàng', 'xuất bán', 'bên mua'] },
    { id: 'sales_invoice', name: 'Hóa đơn bán hàng', voucherType: 'Hóa đơn đầu ra', kw: ['hóa đơn bán hàng', 'tổng tiền thanh toán', 'người bán hàng'] },
    { id: 'receipt', name: 'Phiếu thu', voucherType: 'Phiếu thu', kw: ['phiếu thu', 'người nộp tiền', 'lý do nộp', 'đã nhận đủ số tiền'] },
    { id: 'payment', name: 'Phiếu chi', voucherType: 'Phiếu chi', kw: ['phiếu chi', 'người nhận tiền', 'lý do chi', 'đã nhận đủ số tiền'] },
    { id: 'stock_in', name: 'Phiếu nhập kho', voucherType: 'Phiếu nhập kho', kw: ['phiếu nhập kho', 'nhập tại kho', 'số lượng theo chứng từ', 'thực nhập', 'người giao hàng'] },
    { id: 'stock_out', name: 'Phiếu xuất kho', voucherType: 'Phiếu xuất kho', kw: ['phiếu xuất kho', 'xuất tại kho', 'thực xuất', 'lý do xuất kho'] },
    { id: 'debit_note', name: 'Giấy báo Nợ', voucherType: 'Giấy báo Nợ', kw: ['giấy báo nợ', 'debit advice', 'ghi nợ tài khoản'] },
    { id: 'credit_note', name: 'Giấy báo Có', voucherType: 'Giấy báo Có', kw: ['giấy báo có', 'credit advice', 'ghi có tài khoản'] },
    { id: 'bank_statement', name: 'Sao kê ngân hàng', voucherType: 'Chứng từ khác', kw: ['sao kê', 'bank statement', 'số dư đầu kỳ', 'số dư cuối kỳ', 'phát sinh nợ', 'phát sinh có', 'mã giao dịch', 'chi tiết giao dịch'] },
    { id: 'payment_order', name: 'Ủy nhiệm chi', voucherType: 'Ủy nhiệm chi', kw: ['ủy nhiệm chi', 'uỷ nhiệm chi', 'lệnh chi', 'chuyển khoản', 'số tài khoản thụ hưởng'] },
    { id: 'contract', name: 'Hợp đồng kinh tế', voucherType: 'Chứng từ khác', kw: ['hợp đồng kinh tế', 'hợp đồng dịch vụ', 'bên a', 'bên b', 'điều khoản', 'thanh lý hợp đồng'] },
    { id: 'acceptance', name: 'Biên bản nghiệm thu', voucherType: 'Biên bản giao nhận', kw: ['biên bản nghiệm thu', 'nghiệm thu hoàn thành', 'khối lượng hoàn thành'] },
    { id: 'handover', name: 'Biên bản giao nhận', voucherType: 'Biên bản giao nhận', kw: ['biên bản giao nhận', 'bên giao', 'bên nhận', 'bàn giao'] },
    { id: 'payroll', name: 'Bảng lương', voucherType: 'Chứng từ tiền lương', kw: ['bảng lương', 'lương cơ bản', 'thực lĩnh', 'bhxh', 'bhyt', 'thuế tncn'] },
    { id: 'timesheet', name: 'Bảng chấm công', voucherType: 'Chứng từ tiền lương', kw: ['bảng chấm công', 'ngày công', 'tăng ca', 'nghỉ phép'] },
    { id: 'payment_voucher', name: 'Chứng từ thanh toán', voucherType: 'Chứng từ khác', kw: ['chứng từ thanh toán', 'giấy đề nghị thanh toán', 'biên lai thu tiền'] },
    { id: 'fixed_asset_doc', name: 'Chứng từ tài sản cố định', voucherType: 'Chứng từ tài sản cố định', kw: ['tài sản cố định', 'tscđ', 'nguyên giá', 'khấu hao', 'bàn giao tscđ'] },
    { id: 'allocation_doc', name: 'Chứng từ phân bổ', voucherType: 'Chứng từ phân bổ', kw: ['phân bổ', 'chi phí trả trước', '242', 'bảng phân bổ'] },
    { id: 'einvoice', name: 'Hóa đơn điện tử', voucherType: 'Hóa đơn đầu vào', kw: ['hóa đơn điện tử', 'mã của cơ quan thuế', 'tra cứu hóa đơn', 'e-invoice', 'ký điện tử'] },
    { id: 'ar_ap_reconcile', name: 'Biên bản đối chiếu công nợ', voucherType: 'Chứng từ khác', kw: ['đối chiếu công nợ', 'xác nhận công nợ', 'dư nợ phải thu', 'dư có phải trả'] },
    { id: 'balance_sheet', name: 'Bảng cân đối kế toán', voucherType: 'Chứng từ khác', kw: ['bảng cân đối kế toán', 'tài sản ngắn hạn', 'tài sản dài hạn', 'nợ phải trả', 'vốn chủ sở hữu', 'mẫu số b 01'] },
    { id: 'income_statement', name: 'Báo cáo kết quả hoạt động kinh doanh', voucherType: 'Chứng từ khác', kw: ['kết quả hoạt động kinh doanh', 'doanh thu thuần', 'lợi nhuận gộp', 'lợi nhuận sau thuế', 'mẫu số b 02'] },
    { id: 'cash_flow', name: 'Báo cáo lưu chuyển tiền tệ', voucherType: 'Chứng từ khác', kw: ['lưu chuyển tiền tệ', 'hoạt động kinh doanh', 'hoạt động đầu tư', 'hoạt động tài chính', 'mẫu số b 03'] },
    { id: 'trial_balance', name: 'Bảng cân đối phát sinh', voucherType: 'Chứng từ khác', kw: ['bảng cân đối phát sinh', 'bảng cân đối số phát sinh', 'số dư đầu kỳ', 'số phát sinh trong kỳ', 'số dư cuối kỳ'] },
    { id: 'general_ledger', name: 'Sổ cái', voucherType: 'Chứng từ khác', kw: ['sổ cái', 'tên tài khoản', 'số hiệu tài khoản', 'nhật ký chung', 'mẫu số s03b'] },
    { id: 'sub_ledger', name: 'Sổ chi tiết tài khoản', voucherType: 'Chứng từ khác', kw: ['sổ chi tiết tài khoản', 'sổ chi tiết', 'tài khoản đối ứng', 'mẫu số s38'] },
    { id: 'general_journal', name: 'Nhật ký chung', voucherType: 'Chứng từ khác', kw: ['sổ nhật ký chung', 'mẫu số s03a', 'đã ghi sổ cái', 'tk nợ', 'tk có'] },
    { id: 'goods_list', name: 'Bảng kê hàng hóa và dịch vụ', voucherType: 'Chứng từ khác', kw: ['bảng kê hàng hóa', 'bảng kê hóa đơn', 'hàng hóa, dịch vụ mua vào', 'hàng hóa, dịch vụ bán ra'] },
    { id:'request',name:'Đề nghị mua hàng',voucherType:'Khác',kw:['đề nghị mua hàng','phiếu đề nghị mua'] },
    { id:'quote',name:'Báo giá',voucherType:'Khác',kw:['báo giá','bảng báo giá'] },
    { id:'tax_return',name:'Tờ khai thuế',voucherType:'Khác',kw:['tờ khai thuế','kỳ tính thuế'] },
    { id: 'other', name: 'Chứng từ kế toán khác', voucherType: 'Chứng từ khác', kw: [] }
  ];

  const WORKFLOW_STEPS = [
    '1. Tiếp nhận',
    '2. Đọc & chuẩn hóa',
    '3. Kiểm tra đầu vào',
    '4. Xử lý kế toán',
    '5. Đánh giá KT',
    '6. Kết quả & xác nhận'
  ];

  let store = null;
  let uiView = 'home'; // home | scan | history | pending | processed
  let activeRecordId = null;
  let selectedFieldKey = null;
  let hostEl = null;
  let draggingCorner = -1;
  let globalPointerUpBound = false;
  let statusMessage = '';

  // ==================== UTILS ====================
  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function fmt(n) {
    return Math.round(Number(n) || 0).toLocaleString('vi-VN') + 'đ';
  }

  let scanUidSequence=0;
  function uid(prefix) {
    return prefix + '_' + Date.now().toString(36) + '_' + (globalThis.crypto?.randomUUID?.() || 'local'+(++scanUidSequence).toString(36));
  }

  function todayISO() {
    const d = new Date();
    const off = d.getTimezoneOffset() * 60000;
    return new Date(d.getTime() - off).toISOString().slice(0, 10);
  }

  function normText(s) {
    return String(s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Same policy for OCR, XML, grouped reviews and the local checklist.
  function normVatRateText(raw){ return String(raw ?? '').trim().replace(/\s*%\s*$/, ''); }
  function scanCashLimit(day){
    return AuditInput.vatCashLimit(day);
  }
  function scanCashWarning(day,total){
    const limit=scanCashLimit(day);
    if(limit===null||!Number.isSafeInteger(total)||total<limit)return '';
    return 'Thanh toán tiền mặt từ '+fmt(limit)+' · kiểm tra điều kiện khấu trừ GTGT và ngoại lệ theo ngày hóa đơn'+
      (day>=AuditInput.taxRules.nonCashVatStart?' (NĐ 181/2025/NĐ-CP).':'.');
  }
  function parseNumberVN(raw) {
    if(raw==null||raw==='')return 0;
    return AuditInput.decimal(raw);
  }

