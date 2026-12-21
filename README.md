# AuditPro PWA (bản hiện tại: v8.27 — Intelligence, Data Quality & Provenance)

## Tên file cố định để up đè trực tiếp lên GitHub
- `index.html` — toàn bộ ứng dụng PWA
- `sw.js` — Service Worker (`auditpro-cache-v8.27`)
- `manifest.json` — cấu hình PWA
- `README.md` — tài liệu cập nhật (tùy chọn)
- `verify.mjs` — bộ kiểm thử Node độc lập (tùy chọn)

## Nâng cấp mới trong v8.27
1. **Lưu vị trí nguồn (`source_locations`) & chống bịa số liệu**:
   - Schema: `{ doc_name, page, region, field, value, extracted_text }`.
   - Hàm `normalizeSourceLocations()` lưu vị trí nguồn khi lưu chứng từ; nếu chưa có tọa độ thì ghi rõ `'Chưa xác định vùng (cần đối chiếu ảnh gốc)'`.
   - Siết prompt AI: tuyệt đối không tự tạo số liệu, không tự xác nhận chứng từ hợp lệ, phải trích `[Tên tài liệu | Trang X | Vùng Y]` nếu có.
2. **Hệ thống Kiểm soát Chất lượng Dữ liệu (`runDataQualityAudit`)**:
   - 8 kiểm tra độc lập: đủ cột bắt buộc, đúng kiểu dữ liệu, không mất dòng, định dạng số tiền, không trùng khóa giao dịch, ngày trong kỳ, tổng số dư/phát sinh hợp lý, truy ngược dữ liệu gốc.
   - Trả điểm chất lượng (`0–100`), mức độ (`Cao`/`Trung bình`/`Thấp`), cờ `fixable` và hướng sửa (`repair_hint`).
3. **Bộ máy Phân tích Dữ liệu Tài chính (`runFinancialAnalysis`)**:
   - Tính hoàn toàn bằng code: tổng/TB/min/max, tỷ trọng tiền mặt, phân bổ thuế suất GTGT (`0%/5%/8%/10%/Khác`), top 5 NCC, xu hướng theo tháng, đếm ngày cuối tuần và số tiền tròn.
4. **Bộ máy Đối chiếu Thông minh (`runSmartReconciliation`)**:
   - Khớp tuyệt đối, khớp dung sai (`±3 ngày`, `±1.000đ`), danh sách lệch sổ, lệch sao kê/chi và `%` tỷ lệ khớp.
5. **Audit Intelligence Center (`buildAuditIntelligenceSummary`)**:
   - Gộp Dashboard rủi ro, độ phủ vị trí nguồn, điểm chất lượng dữ liệu, phân tích tài chính, tiến độ khắc phục, điểm mù truy vết và danh sách ưu tiên tự động — gửi thẳng vào ngữ cảnh `AUDIT_INTELLIGENCE_CENTER` cho AI.

## Giới hạn còn lại (trung thực)
- Chưa gắn giao diện/modal riêng cho người dùng bấm trực tiếp `runDataQualityAudit`, `runFinancialAnalysis`, `runSmartReconciliation` (các engine đã chạy trong code và cấp dữ liệu vào AI Assistant).
- Chưa gộp bản vá bảo mật `auditpro-pwa-v8.23.zip` của AI khác (chưa được đính kèm).
- Chưa kiểm thử trực tiếp trên Safari iPhone thật và API Gemini live.
