# AuditPro v8.4 — Hoàn thiện Bảo mật, Che dữ liệu & Trạng thái AI

## Các vướng mắc đã xử lý trong v8.4
1. **BUG-UI-01 (nhãn AI trên header)**: `updateHeaderStatus()` hiện hiển thị đúng provider đang hoạt động thực tế (`APP._activeAiProvider` sau khi failover, hoặc key dự phòng đầu tiên trong `auditpro_ai_pool_v1` khi chưa có key chính) và hỗ trợ đầy đủ nhãn `Gemini`, `OpenAI`, `Claude`, `Groq`, `OpenRouter`.
2. **BUG-OPS-01 (pre-cache ảnh cũ trong `sw.js`)**: Đã bỏ `./og-image.jpg` khỏi `CORE_ASSETS` và nâng cache lên `auditpro-cache-v8.4` để tiết kiệm dung lượng tải offline.
3. **BUG-MASK-01 (nhận nhầm MST 10 số bắt đầu bằng `03` thành SĐT)**: Nâng cấp `maskSensitiveText()` theo thứ tự ưu tiên nhãn (`MST:` / `Mã số thuế:` → `[MST_n]`, `SĐT:` / `Tel:` → `[SDT_n]`), tự nhận diện MST không nhãn đầu `030`/`031` (phổ biến tại TP.HCM) là `[MST_n]`.
4. **BUG-SEC-02 (Content-Security-Policy)**: Bổ sung `<meta http-equiv="Content-Security-Policy">` cho phép HTTPS CDN jsDelivr, camera (`mediastream:`), blob worker của Tesseract/PDF.js và các endpoint API AI, đồng thời chặn `object-src 'none'`, `base-uri 'self'` và mixed content `http:`.
5. **BUG-SEC-04 (hộp thoại xác nhận trước khi gửi dữ liệu nhạy cảm lên AI)**: Thêm `confirmAiDataSend()` hiển thị bản xem trước khi prompt có dữ liệu đã che/nhạy cảm, ảnh đính kèm hoặc cảnh báo rò rỉ API key; có tùy chọn *"Không hỏi lại trong phiên làm việc này"* để không làm gián đoạn thao tác.

## Lý do chưa gắn SRI (`BUG-SEC-03`)
Môi trường đóng gói không có kết nối mạng ra ngoài để tải byte gốc của 5 file CDN `cdn.jsdelivr.net` và tính mã SHA-384 chính xác. Gắn mã SRI suy đoán sẽ làm hỏng Chart.js, Tesseract.js, SheetJS, JSZip và PDF.js khi mở ứng dụng. Nếu muốn bổ sung SRI thật, chạy lệnh sau trên máy có internet để lấy hash cho từng file `<script src="...">`:

```bash
curl -sL <URL_CDN> | openssl dgst -sha384 -binary | openssl base64 -A
```

## Tệp cần ghi đè khi deploy lên GitHub Pages (`CarotHeooo/Kiemtoan`)
- `index.html`
- `sw.js`
- `README_V8_4.md` (tùy chọn)
