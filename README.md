# AuditPro PWA (bản hiện tại: v8.28 — Audit Intelligence Center UI)

## Tên file cố định để up đè trực tiếp lên GitHub
- `index.html` — toàn bộ ứng dụng PWA
- `sw.js` — Service Worker (`auditpro-cache-v8.28`)
- `manifest.json` — cấu hình PWA
- `README.md` — tài liệu cập nhật (tùy chọn)
- `verify.mjs` — bộ kiểm thử Node độc lập (tùy chọn)

## Nội dung mới trong v8.28
- Bổ sung **4 nút bấm trực tiếp** ngay trong tab **Phát hiện bất thường** mở modal **`#auditIntelModal`** (giao diện 1 cột gọn cho iPhone):
  1. **Trung tâm AI**: tổng quan rủi ro, độ phủ vị trí nguồn, sai lệch/mâu thuẫn, tiến độ khắc phục và đề xuất ưu tiên.
  2. **Chất lượng dữ liệu**: báo cáo 8 tiêu chí kiểm soát độc lập, điểm `0–100`, mức độ lỗi và hướng sửa.
  3. **Phân tích tài chính**: tổng/TB/min/max, tỷ trọng tiền mặt, phân bổ VAT `0%/5%/8%/10%/Khác`, top 5 NCC, xu hướng theo tháng.
  4. **Đối chiếu HĐ ↔ Chi**: tỷ lệ khớp, khớp tuyệt đối, khớp dung sai, hóa đơn chưa có chi và chi chưa có hóa đơn.

## Chưa test được (trung thực)
- Chưa mở bằng Safari iPhone thật để kiểm tra hiển thị cuộn modal và bấm chạm.
- Chưa gọi live API Gemini.
- Chưa gộp bản vá bảo mật `auditpro-pwa-v8.23.zip` từ AI khác (chưa được đính kèm).
