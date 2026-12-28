# Quy tắc sửa mã AuditPro

## Frontend

- Xem thứ tự ghép trong `build.json`. Ba tệp sinh tự động là `accounting-pro.js`, `smart-scan-accounting.js` và `js-app-init.js`. Chỉ sửa nguồn `part-*.js` tương ứng. Khi thêm phần mới, khai báo đúng một lần trong danh sách của tệp ghép. Không tải riêng phần này trong HTML hoặc cache.
- Với mô-đun trình duyệt độc lập mới, dùng tên `js-<nhóm>-<chức-năng>.js` ở thư mục gốc. Thêm một thẻ script vào `index.html` sau các phụ thuộc và trước nơi sử dụng. Thêm cùng URL vào mảng `CORE_ASSETS` của `sw.js`. Ví dụ `./js-input-rules.js?v=1245`. Áp dụng tương tự cho CSS với thẻ link.
- Chạy `node build.mjs`. Khi phát hành FE, chọn mã mới lớn hơn mã đang chạy. Ví dụ từ 12.44 lên 12.45 dùng `node sync-version.mjs 1245`. Lệnh cập nhật các URL đã có ?v= và CACHE_NAME. Kiểm tra bằng `node build.mjs --check` và `node sync-version.mjs --check`.
- Chạy `node quality/run.mjs` với cả hai kho theo README_UP_DE.txt. Khi chỉ có FE, dùng `node quality/run.mjs --frontend-only` và ghi rõ chưa kiểm tra liên kho.
- Commit cùng lần các nguồn đã sửa, tệp ghép được tạo lại, khai báo tài nguyên và kiểm thử. Không đưa dữ liệu thật, khóa bí mật hay node_modules lên GitHub.

## Backend

- Sửa `src/*.js` trong kho auditpro-api. Lệnh `npm run build` chạy `script/build.mjs`, ghép theo thứ tự tên và bỏ qua danh sách OLD. Đặt tiền tố số cho tệp mới theo thứ tự phụ thuộc. Không khôi phục tệp đã bị loại.
- Chạy `npm test` trên Node 24 để kiểm tra worker và test/api.test.mjs. Commit nguồn cùng `worker.js` đã sinh. Không sửa tay worker.js.

## Quy ước

Tên tệp mới dùng kebab-case, tên hàm dùng camelCase. Giữ các tên chuẩn của công cụ, tệp kiểm thử và giao diện công khai đã có. Thêm ca tái hiện trước khi sửa và chạy lại sau khi sửa. Khi đổi cấu trúc dữ liệu cần kiểm tra đọc dữ liệu cũ.
