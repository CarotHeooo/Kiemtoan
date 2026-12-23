# Thay đổi v9.89
- AP-06: Hoàn tác cả state.logs khi postJournalEntry/reverseJournalEntry gặp lỗi lưu trữ.
- AP-05: Thu/chi công nợ nguyên tử (1 lần lưu duy nhất cùng bút toán & log).
- AP-04: Khấu hao tháng nguyên tử (hoàn tác accumDep/lastDepMonth nếu lưu thất bại).
- AP-01/AP-02: Smart Scan chỉ xóa dataUrl khi IndexedDB đã xác nhận blobStored=true.
- AP-03: Báo rõ trạng thái memory_only khi IndexedDB bị chặn/lỗi.
- AP-07: importJsonBackup chặn bút toán 1 dòng hoặc không cân Nợ/Có kể cả khi khớp checksum.
- AP-15: Cloud Sync bắt buộc HTTPS (chỉ cho HTTP trên localhost/127.0.0.1).
- AP-17/AP-18/AP-28: Chọn mẫu từ chối chuỗi rác kiểu '12abc34', cảnh báo tổng tiền lỗi, hiển thị 'N/A' khi tổng thể <= 0.
- AP-27: computePayroll cảnh báo rõ khi chuỗi không phải số cho gross/thưởng/phụ cấp/khoản trừ.
- AP-26: Đồng bộ phiên bản v9.89 / ?v=989 / auditpro-cache-v9.89 và thêm openrouter vào CLOUD_ROTATION.

# Thay đổi v9.88
- Tách script chính trong index.html thành các file js-* (nội dung mã giữ nguyên từng byte), CSS nội tuyến thành css-*.
- sw.js: sửa lệch phiên bản precache (v979 so với v987), thêm file mới, đổi cache v9.88.
- 3 file lớn (kế toán, smart scan, khởi tạo) có nguồn chia nhỏ trong các file part-*; file phát hành ghép ra giống hệt từng byte.
- Backend: router cũng chia nhỏ; src/ + script ghép; worker.js không đổi một byte.
