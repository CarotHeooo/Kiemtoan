# Thay đổi v9.88
- Tách script chính trong index.html thành các file js-* (nội dung mã giữ nguyên từng byte), CSS nội tuyến thành css-*.
- sw.js: sửa lệch phiên bản precache (v979 so với v987), thêm file mới, đổi cache v9.88.
- 3 file lớn (kế toán, smart scan, khởi tạo) có nguồn chia nhỏ trong các file part-*; file phát hành ghép ra giống hệt từng byte.
- Backend: router cũng chia nhỏ; src/ + script ghép; worker.js không đổi một byte.
