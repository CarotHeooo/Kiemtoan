# Quy tắc sửa mã
- accounting-pro.js, smart-scan-accounting.js, js-app-init.js là file GHÉP: sửa trong các file part-*, chạy `node build.mjs`, rồi chạy test. Không sửa trực tiếp.
- Thêm module: tạo file trong js-<nhóm>-, thêm thẻ script vào index.html và URL vào sw.js (CORE_ASSETS).
- Mỗi lần phát hành: tăng ?v= trong index.html và sw.js, đổi CACHE_NAME.
- Backend: sửa trong các file part-*, chạy `npm run build`, rồi `npm test`. Không sửa trực tiếp worker.js.
- Đặt tên: file kebab-case, hàm camelCase.
