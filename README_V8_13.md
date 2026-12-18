# AuditPro PWA v8.13 — Khắc phục Atomic Backup & Ràng buộc Truy vết Vòng 2

Ngày phát hành: 2026-12-18  
Baseline đối chiếu/rollback: `v8.12`

## Thay đổi trong v8.13
1. **Atomic Multi-Store Backup Restore (`AP-001` / `AP-002`)**:
   - Nâng cấp hàm `importBackupJson()` (bản override đang hoạt động) sang **1 transaction IndexedDB đa-store nguyên tử duy nhất**: `APP.db.transaction(presentStores, 'readwrite')`.
   - Khi bất kỳ store hoặc bản ghi nào gặp lỗi (`tx.onerror` / `tx.onabort`), toàn bộ giao dịch trên đĩa và bộ nhớ `APP` đều được rollback hoàn toàn — không để xảy ra trạng thái ghi dở dang.
2. **Siết chặt `evaluateTraceabilityGaps()` (`AP-004` Vòng 2)**:
   - Kiểm tra độ chồng lấp `c.risk_ids` của kiểm soát RCM dựa trên `directRiskIdSet` (rủi ro trực tiếp `proc.direct_risk_ids` hợp lệ) thay vì tập `chain.riskIds` có chứa rủi ro kế thừa ngược từ chính kiểm soát đó — chặn triệt để trường hợp kiểm soát thuộc rủi ro khác lọt qua `GAP-02`.
   - Chặn `doc_ref` gắn nhầm `finding_id` thuộc phát hiện khác (`GAP-08`).
3. **Cập nhật Service Worker (`AP-007`)**:
   - Nâng cache version lên `auditpro-cache-v8.13`.

## Giữ nguyên (Bảo toàn dữ liệu & kiến trúc)
- Tên DB `AuditProDB`, `DB_VERSION = 5`, đủ 13 object store (bao gồm `procedures`).
- Homepage / canonical / `start_url`: `https://carotheooo.github.io/Kiemtoan/?v=67`.
- Ảnh OG Messenger: `https://carotheooo.github.io/Kiemtoan/og-share-1200x630.jpg`.
- Nút chọn tệp hợp nhất `Chọn tệp`, `unlockScanPicker()`, gộp nhiều tệp, quy tắc AI tiếng Việt.

## Kiểm thử tự động đã chạy (v8.13)
- `node --check`: PASS (0 lỗi cú pháp).
- Inline handlers: PASS (312/312 handler hợp lệ, 0 thiếu).
- 13 IndexedDB stores: PASS.
- `AP-005` (không còn duplicate `.push()` sau `await dbPut()`): PASS.
- `AP-004.12` (kiểm soát khác rủi ro -> `GAP-02`): PASS.
- `AP-004.13` (bằng chứng khác phát hiện -> `GAP-08`): PASS.
- `AP-004.14` (liên kết M:N hợp lệ + ID trùng -> 0 lỗ hổng): PASS.
- `AP-003.1..4` (`dbPut`/`dbDelete`/`dbClear` commit chỉ trong `tx.oncomplete`, reject không sửa `APP` khi abort): PASS.
- `BK.9` & `BK.10` (rollback nguyên tử & commit đa-store trong `importBackupJson`): PASS.

## Hạng mục còn mở / BLOCKED / NOT TESTED
- `AP-006`: CSP còn `'unsafe-inline'`/`'unsafe-eval'` (do kiến trúc single-file inline JS + WASM worker); `auditpro_ai_pool_v1` vẫn lưu plaintext trong `localStorage`.
- SRI hash cho 5 CDN jsDelivr: **BLOCKED** (sandbox không có internet).
- Thiết bị iPhone/iPad Safari thật, camera/torch, live AI API, migration thực tế v4→v5 trên trình duyệt, mở file trên Excel/Word desktop: **NOT TESTED**.
