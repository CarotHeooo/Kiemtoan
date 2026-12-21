# AuditPro PWA (bản hiện tại: v8.26)

## Tên file cố định để up đè trực tiếp lên GitHub
- `index.html` — toàn bộ ứng dụng PWA
- `sw.js` — Service Worker (`auditpro-cache-v8.26`)
- `manifest.json` — cấu hình PWA
- `README.md` — tài liệu cập nhật (tùy chọn)
- `verify.mjs` — bộ kiểm thử đa kịch bản (tùy chọn)

## 3 lỗi thực tế phát hiện qua chạy mô phỏng kiểm toán và đã vá ở v8.26
1. **Đồng nhất `muc_do` giữa `computeCrossCheckAuditFacts()` và `runAnomalyScan()`**: cả hai đều truyền `getAuditMateriality(d.audit_id)` vào `evalMathMismatch()`.
2. **Cửa sổ chia nhỏ 7 ngày không cộng trùng `Phiếu chi` + `Hóa đơn` và bỏ cửa sổ tập con**: tách nhóm theo `(partyKey, docTypeGroup)` và chỉ giữ cửa sổ lớn nhất (maximal windows).
3. **`buildContradictionMatrix()` hết báo giả giữa 2 hóa đơn mua khác nhau cùng NCC**: chỉ so lệch số tiền giữa **Chứng từ chi ↔ Hóa đơn** cùng đối tượng.
4. **Reset `APP.lastAnomalies = []`** khi bộ chứng từ không có bất thường hoặc rỗng.

## Chưa làm / chưa test được
- Chưa test trên Safari iPhone thật và API Gemini live.
- Chưa gộp bản vá bảo mật `auditpro-pwa-v8.23.zip` từ AI khác (chưa được đính kèm).
- Chưa gắn ô nhập số tiền sai sót trực tiếp lên modal chọn mẫu để gọi `projectMisstatement()` từ UI.
