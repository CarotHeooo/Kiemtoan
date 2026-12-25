# Thay đổi v10.52 / BE v2.4.18
- Kết chuyển VAT còn khấu trừ qua các kỳ (web + Telegram); thêm ô nhập số dư đầu ở tab Thuế.
- Nhập CSV hóa đơn: chặn kỳ đã khóa, ngày/số tiền sai; không tự điền hình thức thanh toán '112'; gán docNo.
- Máy tính TNDN: ô doanh thu năm trước để trống không còn ra 0%.
- Hội đồng AI hỏi xác nhận 1 lần; hủy gửi AI ở chat kế toán thì trả lời cục bộ.
- Hiện cảnh báo trọng yếu khi lỗ; siết mẫu nhận diện file backup khi xóa Cloud; cập nhật bối cảnh TNDN cho AI.

# Thay đổi v10.48 (Vá toàn bộ HIGH-01..05 & MEDIUM-01..03 từ review độc lập)
- **HIGH-01 (`part-init-03-cloud-account.js`):** `cloudLoginAccount()` chỉ chấp nhận `https://` (chỉ cho phép `http://` trên `localhost`/`127.0.0.1`/`[::1]`).
- **HIGH-02 (`part-smart-scan-accounting-03-ocr-extract.js`):** `extractBankTransactions()` phân biệt 3 cột Nợ/Có/Số dư, dấu `+/-`, từ khóa thu/chi; nếu không rõ hướng thì đặt `direction='unknown'`, `needsConfirmation=true`, không tự gán Nợ.
- **HIGH-03 (`part-smart-scan-accounting-05-pipeline.js`):** `runAnalysisPipeline()` merge trường mới với trường cũ, bảo toàn `userValue`, `verified`, `history`.
- **HIGH-04 (`part-smart-scan-accounting-04-quality-suggest.js`):** `suggestAccountingEntry()` khi có VAT nhưng thiếu tiền hàng sẽ suy `baseAmt = total - vatAmount` (hoặc chặn ghi sổ nếu `total <= vatAmount`) để Nợ luôn bằng Có.
- **HIGH-05 (`js-auditing-analytics-rcm.js`):** `parseDelimitedText()` ưu tiên khớp chính xác tên cột, loại trừ `ma_so_thue`/`tien_thue`/`nguoi_lap`, gắn `rows.detectedColumns`.
- **MEDIUM-01 & MEDIUM-02 (`part-smart-scan-accounting-05-pipeline.js`):** `confirmAndPostToAccounting(rec, opts)` luôn tính lại `detectDuplicates(rec)` trước khi ghi sổ, nhận `opts.allowDuplicate`, bắt buộc lý do `opts.duplicateReason`/`opts.reason` và ghi `logAudit('bypass_duplicate', ...)`.
- **MEDIUM-03 (`part-smart-scan-accounting-01-storage.js`):** `stripHeavyBlobsForLocalStorage()` xóa `_blobSaving` khỏi bản lưu, bỏ `originalDataUrl`/`processedDataUrl` khỏi `localStorage` khi có IndexedDB và offload nền an toàn để tránh vượt quota iPhone Safari.

# Thay đổi v10.47 (Hoàn tất bảng màu dịu & gộp trọn gói v10.45–v10.47)
- **CODE-DA-02:** Chuẩn hóa toàn bộ 38 mã màu đỏ/cam/vàng còn sót trong 13 file FE (`css-main.css`, `smart-scan-accounting.css`, `part-smart-scan-accounting-07-ui.js`, `index.html`, và các module `js-auditing-*`/`js-ui-*`/`js-documents-*`/`js-app-init.js`) sang tông xanh navy dịu (`#9fa8da` lỗi, `#90b4d4` cảnh báo, `#e0e7ff`/`#dbeafe` nền/chữ nhẹ).
- **Xác minh `CODE-DA-01`:** Không cần sửa vì cả `expert-library.js` và `expert-system.js` đều đã bọc trong IIFE `(function (global) { 'use strict'; ... })` — không xung đột global scope.
- Gộp chung với `v10.45` (sửa tràn phải lưới 2 cột OCR trên iPhone) và `v10.46` (sửa phủ định gian lận & màu cảnh báo trong `expert-system.js`).

# Thay đổi v10.46 (Sửa lỗi phân loại rủi ro AI & bảng màu dịu)
- **AI-BUG-01 (`expert-system.js`):** Sửa `stripNegatedRiskPhrases()` xử lý đúng các câu phủ định *"chưa đủ bằng chứng để kết luận gian lận"* / *"không phát hiện rủi ro nghiêm trọng"* (tránh báo động giả rủi ro cao).
- **AI-BUG-02 (`expert-system.js`):** Đổi nhãn/màu rủi ro trong `classifyRiskLevel()` sang tông xanh navy dịu (`#9fa8da` / `#90b4d4` / `#93c5fd`), bỏ hoàn toàn đỏ/cam/vàng (`#ef4444` / `#f97316` / `#eab308`).

# Thay đổi v10.45 (Sửa tràn phải lưới 2 cột OCR trên iPhone)
- Sửa `.ssa-grid-2` trong `smart-scan-accounting.css` từ `1fr 1fr` sang `minmax(0, 1fr) minmax(0, 1fr)` kèm `width: 100%`, `min-width: 0`, `box-sizing: border-box` cho tất cả `input/select` và `.ssa-card` để chấm dứt lỗi ô nhập bị tràn ra ngoài mép phải màn hình iPhone.
- Sắp lại thứ tự cặp trường bằng CSS `order` để không còn ô trống nửa hàng (`MST người bán` | `MST người mua`, `Tiền hàng` | `Thuế suất`, `Tiền thuế` | `Thanh toán`).

# Thay đổi v10.44 (Bố cục rút gọn Quét & AI + gộp trọn gói v10.42–v10.44)
- **Gọn giao diện Quét & AI trên iPhone (`smart-scan-accounting.css`, `part-smart-scan-accounting-07-ui.js`):**
  - Thu gọn thanh **MST doanh nghiệp** & **Cách dùng** thành 2 nút mở gọn trên 1 hàng ngang (giữ nguyên `#ssaCompanyMst`, `#ssaSaveMst`, `data-ssa-act="open-guide"`).
  - Thu gọn khung xem trước ảnh (`max-height: 220px` trên điện thoại) kèm nút **⤢ Phóng to / ⤡ Thu gọn**.
  - Gom các dải nút công cụ OCR & chỉnh ảnh thành 1 dòng vuốt ngang (`.ssa-tool-strip`), giảm tình trạng xuống dòng 3 tầng.
  - Sắp xếp 14 trường nhập liệu OCR theo **lưới 2 cột gọn gàng** trên iPhone (các trường dài như tên đơn vị, bằng chữ, tổng tiền chiếm cả dòng).
  - Giữ nguyên bản sửa cuộn ảnh `touch-action: pan-y` (chỉ khóa `none` khi kéo 4 góc cắt), giữ nguyên `v10.42` (xóa 2 nút Dọn dẹp trùng) và `v10.43` (BUG-DA-01..04).

# Thay đổi v10.43 (Deep Audit & Full Fix — chờ gom gửi 1 lượt)
- **BUG-DA-01 (HIGH — OCR/Số tiền):** Sửa `parseNumberVN("0.125")` trong `smart-scan-accounting.js` (`part-smart-scan-accounting-00-utils.js`) trả đúng `0.125` thay vì `125` (không xóa dấu chấm thập phân khi phần nguyên là `0`/`-0`).
- **BUG-DA-02 (HIGH — TSCĐ):** Sửa `accounting-pro.js:656` đọc thống nhất `a.accumulated ?? a.accumDep` trong danh sách kiểm tra khóa sổ (khớp các hàm tính khấu hao & BCTC).
- **BUG-DA-03 (HIGH — Cuộn ảnh iPhone):** Sửa `.ssa-canvas-box canvas` trong `smart-scan-accounting.css` từ `touch-action: none` sang `touch-action: pan-y`; chỉ khóa `touch-action: none` khi `data-mode="crop"` (đang kéo 4 góc cắt).
- **BUG-DA-04 (LOW — UX Quét & AI):** Bỏ nút `✨ Đọc bằng AI Vision` trùng lặp ngay dưới nút `✨ AI Vision` chính trong `part-smart-scan-accounting-07-ui.js`.

# Thay đổi v10.42
- Xóa 2 nút dọn dẹp trùng lặp trong `index.html` (`🧹 Dọn dẹp` ở tab Sao lưu và `🧹 Dọn dẹp bản sao lưu trên máy` ở tab Cloud), giữ nguyên nút `× Xóa` ở góc trên phải thẻ Sao lưu và nút `🗑 Xóa dữ liệu trên Cloud`.

# Thay đổi v10.41
- Thêm nút **Xóa dữ liệu trên Cloud** trong mục Sao lưu Cloud (`index.html`, `js-cloud-cloud-core.js`), gọi `DELETE /api/cloud-data` với 2 bước xác nhận rõ ràng (mặc định giữ lại backup kế toán `accounting_*` trên R2 trừ khi chọn xóa luôn `?includeAccounting=1`).

# Thay đổi v10.40 (Nâng cấp sau kiểm định 50 hồ sơ — đang chờ duyệt)
- **UX-01**: Tắt tự động nạp dữ liệu mẫu vào kho dữ liệu thật khi mở app lần đầu (`seedIfEmpty()` không ghi đè kho trống; chỉ nạp khi người dùng chủ động bấm "Khôi phục dữ liệu mẫu").
- **N-02**: Chuyển `.toast-wrap` xuống phía trên thanh tab dưới cùng (`bottom: calc(var(--tab-height, 64px) + var(--safe-bottom, 0px) + 12px)`) và thêm `pointer-events: none` để không che tiêu đề/nút.
- **N-06**: Ghi rõ định dạng xuất báo cáo là HTML tương thích Word (`.doc`), bỏ thẻ CSP thừa bên trong file xuất.

# Thay đổi v10.39 (Bản vá theo AuditPro_BaoCao_RaSoat.docx — đang chờ duyệt)
- **NT-01**: Sửa đọc số tiền quốc tế `"1,234,567"` trong phân tích dữ liệu và chọn mẫu.
- **KT-01**: Chuẩn hóa tiêu đề CSV tiếng Việt có dấu (tránh lệch cột).
- **KT-02**: `projectMisstatement()` giữ dấu sai sót âm (ghi thiếu) và so trị tuyệt đối với PM.
- **KT-03**: Chặn duyệt & khóa hồ sơ khi còn thủ tục `"Chưa test"`.
- **AI-01**: `parseVietnamEInvoiceXml()` đọc thẻ `<HTTToan>`, đề xuất Có `1111`/`1121`/`331`, cảnh báo tiền mặt >= 5tr.
- **AI-02**: Phân biệt trùng cứng (`hard`) và cảnh báo mềm (`soft`) khi khác số HĐ cùng ngày/tiền.
- **AI-03 / AI-06**: Loại tiêu đề `"Tên hàng hóa, dịch vụ"` khi gợi ý TK `156`; chi lương gợi ý `334`; không khớp `"phiếu"` thành `"phí"`.
- **AI-04**: `parseVietnameseAmountWords()` sửa `"không trăm"` = `0` (`15.005.000`).
- **AI-05**: `heuristicParseVietnamese()` ưu tiên MST có nhãn, loại số ĐT, ưu tiên tổng tiền có nhãn (hỗ trợ `< 1tr`).
- **AI-07**: Cảnh báo rõ khi cắt PDF > 10 trang, Excel > 3 sheet hoặc quá giới hạn ký tự.

# Thay đổi v10.38 (Bản vá theo Báo cáo rà soát 24/12/2026 — đang chờ duyệt)
- **C1**: Lưu cờ `isClosing` trong `postJournalEntry()`; loại bút toán kết chuyển / TK `911` khỏi `_cit821` khi tính thuế TNDN ước tính (`120.000.000đ` giữ nguyên sau kết chuyển).
- **C2**: BE thêm `GET /api/files` (phạm vi `evidence/${account.id}/`); FE `restoreAccountingFromR2()` dự phòng liệt kê bản sao R2 khi máy mới thiếu `lastkey`.
- **C3**: `updateVoucher()` xóa `vatAmount`/`amountExVat` cũ khi đổi `amount`/`vatRate` và kiểm tra `vatAmount <= amount` + tổng khớp sau khi gán `next.amount`.
- **C4**: `validateJournalEntry()` kiểm tra tồn quỹ `TK 111*` lũy kế theo ngày hạch toán, chặn chi tiền mặt lùi ngày gây âm quỹ tại ngày đó.
- **C5**: `computeTaxCompliance()` gộp hóa đơn mua vào cùng người bán (`sellerMst`/`party`) và cùng ngày trước khi so ngưỡng `5.000.000đ` (NĐ 181/2025).
- **C6**: `postMonthlyDepreciation()` trích khấu hao tháng đầu theo số ngày sử dụng (TT 45/2013).
- **C7**: Đồng bộ lại toàn bộ `part-accounting-pro-*.js` với `accounting-pro.js` (`build.mjs --check` đạt).
- **T1**: `disposeFixedAsset()` ghi riêng thu nhập khác (`711`), thuế GTGT đầu ra (`33311`) và chi phí khác (`811` = GTCL + chi phí thanh lý).
- **T2**: `adjustFixedAssetCost()` kiểm tra khóa kỳ (`isPeriodLocked`).
- **T3**: BE `POST /api/sync/push` kiểm tra toàn bộ bản ghi trước khi ghi DB để tránh ghi dở dang.
- **T4**: Cập nhật model Claude mặc định sang `claude-haiku-4-5-20251001` (FE + BE).
- **T5**: BE `DELETE /api/cloud-data` bảo vệ file backup kế toán (`accounting_*` / `accounting-pro/`) trừ khi truyền `?includeAccounting=1`.
- **T6**: `postCostingTransfer()` ghi Có đúng từng TK chi tiết (`6211`, `6221`, `6271`...) thay vì TK cha.
- **T8**: `updateVoucher()` cảnh báo khi sửa `docNo` trùng chứng từ khác chưa hủy.
- **T9**: `sw.js` bổ sung cache offline cho `cdn.sheetjs.com`.
- **N1**: Đảm bảo nút đầu trang trên màn hình điện thoại (`<= 900px`) đạt tối thiểu `44px`.
- **N2**: Cập nhật `CHANGELOG.md` từ `v9.89` đến `v10.38`.
- **N4**: `parseMoneyVN()` sửa regex dấu tách hàng nghìn để `"0.125"`/`"0,125"` giữ đúng `0.125`.

# Thay đổi v9.89
- AP-06: Hoàn tác cả state.logs khi postJournalEntry/reverseJournalEntry gặp lỗi lưu trữ.
- AP-05: Thu/chi công nợ nguyên tử (1 lần lưu duy nhất cùng bút toán & log).
- AP-04: Khấu hao tháng nguyên tử (hoàn tác accumDep/lastDepMonth nếu lưu thất bại).
- AP-01/AP-02: Smart Scan chỉ xóa dataUrl khi IndexedDB đã xác nhận blobStored=true.
- AP-03: Báo rõ trạng thái memory_only khi IndexedDB bị chặn/lỗi.
- AP-07: importJsonBackup chặn bút toán 1 dòng hoặc không cân Nợ/Có kể cả khi khớp checksum.
- AP-15: Cloud Sync bắt buộc HTTPS (chỉ cho HTTP trên localhost/127.0.0.1).
- AP-17/AP-18/AP-28: Chọn mẫu từ chối chuỗi rác kiểu '12abc34', cảnh báo tổng tiền lỗi, hiển thị 'N/A' khi tổng thể <= 0.
- AP-27: computePayroll cảnh báo rõ khi chuỗi không phải số cho gross/thưởng/phụ cấp/khoản trừ.
- AP-26: Đồng bộ phiên bản v9.89 / ?v=989 / auditpro-cache-v9.89 và thêm openrouter vào CLOUD_ROTATION.

# Thay đổi v9.88
- Tách script chính trong index.html thành các file js-* (nội dung mã giữ nguyên từng byte), CSS nội tuyến thành css-*.
- sw.js: sửa lệch phiên bản precache (v979 so với v987), thêm file mới, đổi cache v9.88.
- 3 file lớn (kế toán, smart scan, khởi tạo) có nguồn chia nhỏ trong các file part-*; file phát hành ghép ra giống hệt từng byte.
- Backend: router cũng chia nhỏ; src/ + script ghép; worker.js không đổi một byte.
