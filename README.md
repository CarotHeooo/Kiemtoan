# AuditPro PWA (bản hiện tại: v8.25 — Gói Nghiệp Vụ Kiểm Toán Đợt 2)

## Tên file cố định để up đè trực tiếp lên GitHub
- `index.html` — toàn bộ ứng dụng PWA
- `sw.js` — Service Worker (`auditpro-cache-v8.25`)
- `manifest.json` — cấu hình PWA
- `README.md` — tài liệu cập nhật (tùy chọn)
- `verify.mjs` — bộ kiểm thử Node độc lập (tùy chọn)

## Nội dung mới trong Đợt 2 (v8.25)
1. **Nâng cấp chọn mẫu (`runSamplingCalculation` & `projectMisstatement`)**:
   - Sửa lỗi `systematic` có thể trả thiếu mẫu khi trùng chỉ số do làm tròn.
   - Tách rõ `top_value` (**phần tử then chốt — không ngoại suy**) khỏi mẫu đại diện (**có thể ngoại suy sai sót**).
   - Bổ sung hàm `projectMisstatement()` ngoại suy sai sót theo giá trị và so với `PM`.
   - Khóa `saveSamplingToAudit()` khi hồ sơ cha `locked === true`.
   - Ghi nhận đúng `pop_count` / `pop_value` theo tổng thể thực tế đã nạp (không bị ghi đè sai).
2. **Kiểm tra điểm mù truy vết 4 mắt xích (`computeTraceabilityBlindSpots`)**:
   - Hiển thị ngay trong chi tiết từng cuộc kiểm toán: số dòng RCM chưa gắn thủ tục, số thủ tục đã test thiếu bằng chứng đính kèm, và số phát hiện `Cao` chưa đóng thiếu ghi chú khắc phục.

## Giữ nguyên từ Đợt 1 (v8.24)
- Mức trọng yếu chuẩn `OM / PM / CTT` tích hợp vào `evalMathMismatch()`.
- Trường `Phương thức thanh toán` + bắt riêng **Tiền mặt >= 5.000.000đ (gồm VAT)** theo NĐ 181/2025.
- Cửa sổ trượt 7 ngày cho chia nhỏ giao dịch trên chứng từ trong app.
- Remediation Gate (chặn `'Đã đóng'` khi trống `remediation_note`, lưu theo `item.id`).
- Khóa hồ sơ cha cho `audits`, `documents`, `findings`, `rcm`, `samples`.

## Chưa làm / chưa test được
- Chưa gộp bản vá bảo mật `auditpro-pwa-v8.23.zip` của AI khác (chưa được đính kèm).
- Chưa kiểm thử trực tiếp trên Safari iPhone thật và API Gemini live.
