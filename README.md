# AuditPro (frontend)
PWA kế toán - kiểm toán, HTML/CSS/JS thuần, lưu IndexedDB/localStorage, đồng bộ qua Cloudflare Worker (repo auditpro-api).

- Chạy thử: `python3 -m http.server 8000` rồi mở http://localhost:8000
- Kiểm thử: `node --test *.test.mjs`
- Triển khai (GitHub Pages, repo Kiemtoan): tải lên TOÀN BỘ file, giữ nguyên các file js-*, css-*, part-*. Giữ các ảnh icon/og đang có trên repo.

Gói này đặt mọi file ở thư mục gốc (js-*, css-*, part-*) để tải lên được từ iPhone. Tài liệu nào ghi js/, css/, src/ của frontend thì hiểu là các file tiền tố tương ứng.
