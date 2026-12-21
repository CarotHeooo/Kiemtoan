# AuditPro v8.23 — Gom logic dùng chung & vá các lỗi nghiệp vụ còn lại

## Các điểm gom sạch trong v8.23
1. **3 hàm dùng chung (single source of truth)**:
   - `isAuditLocked(auditId)`: kiểm tra trạng thái khóa của cuộc kiểm toán cha.
   - `buildDocPartyKey(d)`: `tax_code` (bỏ khoảng trắng, chữ thường) hoặc `_normVendorName(d.vendor)`.
   - `evalMathMismatch(sub, vat, tot)`: ngưỡng phân tầng VN dùng chung (`<= 1.000đ` bỏ qua; `1.001–10.000đ` & `<= 0,5%` = `Nhẹ`/`Trung bình`; `> 10.000đ` hoặc `> 0,5%` = `Trọng yếu`/`Cao`), **bắt cả `tot === 0` khi `sub > 0 || vat > 0`**.
2. **Sửa hồi quy chữ ký trong `runAnomalyScan()`**:
   - `'Không'` → mức `Cao` (`Thiếu chữ ký duyệt`).
   - `'Không rõ'` / trống → mức `Trung bình` (`Chưa xác minh chữ ký`).
3. **Đồng bộ kiểm tra số học ở cả 3 nơi**: form quét chứng từ, `computeCrossCheckAuditFacts()`, và `runAnomalyScan()`.
4. **Dùng `Map` thay vì object `{}`** trong `runAnomalyScan()` (tránh đụng prototype như `doc_number = "constructor"`).
5. **Bỏ suy ngược VAT 10% cứng trong OCR ngoại tuyến**: đặt `subtotal = 0`, `vat = 0` và cảnh báo nhập tay theo ảnh gốc.
6. **Sửa `buildContradictionMatrix()`**: chỉ ghép cặp và so sánh số tiền trong cùng đối tượng (`sameParty`), loại trừ hợp đồng khỏi phép so sánh `min–max` hóa đơn/thanh toán, hạ chi trước hóa đơn sang `Trung bình` kèm nhắc kiểm tra tạm ứng/trả trước.
7. **Chặn sửa/xóa bản ghi con khi hồ sơ cha đã khóa**: `saveFinding()`, `deleteCurrentFinding()`, `saveRcmItem()`, `deleteCurrentRcm()` (cùng với `deleteCurrentAudit()` từ `v8.21`).
8. **Xuất CSV/Excel**: `Gio_Du_Kien` để rỗng `''` khi `budget_hours` là `null`.
9. **Service Worker**: `auditpro-cache-v8.23`.

## File cần ghi đè trên GitHub (`CarotHeooo/Kiemtoan`, nhánh `main`)
- `index.html`
- `sw.js`
- `README_V8_23.md` (tùy chọn)
- `verify_v823.mjs` (tùy chọn)

## Các mục nghiệp vụ mở rộng chưa làm trong v8.23
- Phân biệt ngưỡng thanh toán không dùng tiền mặt 5 triệu (NĐ 181/2025) vs hạn mức nội bộ 20 triệu + trường phương thức thanh toán (`#7`).
- Cửa sổ chia nhỏ 7 ngày cho chứng từ trong app (`#8`).
- Mức trọng yếu tổng thể / thực hiện theo chuẩn kiểm toán (`#9`).
- Chọn mẫu thống kê, ngoại suy sai sót và chống trùng `systematic` (`#10`).
- Bắt buộc bằng chứng khắc phục trước khi đóng phát hiện (`#13`).
- Chặn sửa/xóa từng chứng từ (`documents`) và mẫu (`samples`) khi hồ sơ cha đã khóa (mới chặn ở `audits`, `findings`, `rcm`).
