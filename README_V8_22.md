# AuditPro v8.22 — Vá triệt để lỗi soát chéo từ v8.21

## Các điểm đã vá trong v8.22
1. **Xóa sạch 3 chỗ gán giả `budget_hours = 40` còn sót (`#11`)**:
   - `migrateDataDefaults()`: không tự gán `40`; đặt `null` nếu chưa có hoặc `<= 0`.
   - `saveAuditHours()`: để trống hoặc `<= 0` lưu `null`, ghi log `'Chưa đặt'`.
   - Tạo cuộc kiểm toán từ kế hoạch năm: mặc định `budget_hours: null`.
2. **Đồng bộ chuẩn hóa tên NCC cho `seenCombo` (`#4`)**: Trong `computeCrossCheckAuditFacts()`, khóa trùng NCC + ngày + tiền dùng `vendorNorm || vendor.toLowerCase()`.
3. **Đồng bộ `runAnomalyScan()` với `computeCrossCheckAuditFacts()` (`#3`, `#4`, `#1`)**:
   - Khóa trùng số hóa đơn dùng `(taxClean || _normVendorName(d.vendor) || 'unknown') + '|' + doc_number`.
   - Ngưỡng lệch số học thống nhất `> 1.000đ` (phân tầng `Nhẹ` / `Trung bình` và `Trọng yếu` / `Cao` khi `> 10.000đ` hoặc `> 0,5%`).
   - Kiểm tra chữ ký dùng `!isSignedDoc(d)`.
4. **Service Worker**: `auditpro-cache-v8.22`.

## File cần ghi đè trên GitHub (`CarotHeooo/Kiemtoan`, nhánh `main`)
- `index.html`
- `sw.js`
- `README_V8_22.md` (tùy chọn)
- `verify_v822.mjs` (tùy chọn)

## Chưa vá (còn tồn đọng, để tách đợt sau)
- `#2`: OCR ngoại tuyến tự suy ngược `total / 1.1` (VAT cứng 10%) và lấy số lớn nhất trong ảnh.
- `#3` (một module phụ còn lại): dòng `10787` (`diff > 1000`, `Cao` từ `5.000.000đ`) trong module đối chiếu hợp đồng/thanh toán.
- `#5`: Ghép chéo mâu thuẫn thời gian/số tiền giữa các chứng từ không có khóa liên kết.
- `#6` (phần còn lại): Chặn sửa/xóa từng bản ghi con (`findings`, `documents`, `samples`, `rcm`) khi hồ sơ cha `locked === true`.
- `#7`–`#10`, `#13`: Phân biệt ngưỡng thanh toán không dùng tiền mặt 5 triệu (NĐ 181/2025) vs 20 triệu nội bộ + phương thức thanh toán; cửa sổ 7 ngày trên chứng từ trong app; mức trọng yếu chuẩn; chọn mẫu thống kê/ngoại suy; bắt buộc bằng chứng khi đóng phát hiện.
