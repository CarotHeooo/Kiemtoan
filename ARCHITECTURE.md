# Kiến trúc
index.html (giao diện) → css-* → js-* (script cổ điển, chung phạm vi toàn cục, nạp đúng thứ tự) → các file defer: smart-scan-accounting.js, accounting-pro.js, expert-*.js.

Dữ liệu: IndexedDB (kiểm toán), localStorage (kế toán, cài đặt) ↔ Worker ↔ D1/R2. Worker gọi Telegram và các nhà cung cấp AI.

Lưu ý: một số hàm (switchTab, saveFinding, openFindingModal...) được bọc nhiều lớp ở các file sau, nên thứ tự nạp là bắt buộc.
