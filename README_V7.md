# AuditPro v7.0 — Giai đoạn 4 (Enterprise AI Audit Intelligence)

Nâng cấp trực tiếp trên nền tảng AuditPro v6.8 (giữ nguyên toàn bộ 12 kho IndexedDB, dữ liệu người dùng, homepage cố định `https://carotheooo.github.io/Kiemtoan/?v=67` và API key cục bộ).

## Các module mới đã triển khai thực tế
1. **Bảo mật & Kiểm soát AI (Phân hệ 10)**:
   - Che dữ liệu nhạy cảm mở rộng theo **Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15**: tự che & khôi phục **Email, SĐT Việt Nam, CCCD (12 số), MST (10/13 số), STK ngân hàng (9–16 số)**.
   - Bộ phát hiện **Prompt Injection** (tiếng Việt & tiếng Anh) trước khi gửi văn bản phát hiện cho AI.
2. **Phân tích 5 Whys & Phản biện độc lập (Phân hệ 4)**:
   - Nút **`🧠 5 Whys & Phản biện`** ngay trong form Phát hiện 5C: chạy kiểm tra chất lượng tất định offline trước, sau đó (nếu có API key) gọi AI gợi ý chuỗi 5 Whys và phản biện độc lập — chỉ hiển thị tham khảo, **không tự ghi đè kết luận của kiểm toán viên**.
3. **Cảnh báo kiểm toán thông minh (Phân hệ 7)**:
   - Bảng **`Cảnh báo kiểm toán thông minh`** trên Dashboard tính trực tiếp từ dữ liệu thật (kiến nghị quá hạn/sắp đến hạn SLA, phát hiện mức Cao thiếu `doc_refs`, thiếu phân loại nguyên nhân gốc rễ, thiếu người phụ trách/SLA, quá 7 ngày chưa sao lưu).

## Lưu ý trung thực về phạm vi kiến trúc
Vì AuditPro chạy **Local-first PWA (không có backend máy chủ trung tâm)**: các chức năng đòi hỏi **backend phân quyền RBAC đa người dùng, lưu trữ đám mây đồng bộ tập trung, hay tích hợp hệ thống nội bộ FE CREDIT** không nằm trong bản thuần trình duyệt này.

## Cập nhật lên repo `Kiemtoan`
Giải nén `auditpro-pwa.zip`, chép đè **`index.html`**, **`sw.js`** (`auditpro-cache-v7.0`) và **`README_V7.md`**.
