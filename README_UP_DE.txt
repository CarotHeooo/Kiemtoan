AuditPro 12.46 · Bản vá từ FE 12.45 và API 2.4.30
Sao lưu từng công ty trước khi cập nhật.
Chép các tệp trong Kiemtoan-main vào gốc kho frontend, giữ nguyên đường dẫn và các tệp khác.
Chép nội dung auditpro-api-main vào gốc kho API. Chạy npm run build và npm test. Triển khai API 2.4.31 cùng đợt frontend.
Kiểm tra bằng node build.mjs --check và node sync-version.mjs --check.
Khi Pages triển khai xong, mở /Kiemtoan/?v=1246 và tải lại các tab cũ.
Không xóa dữ liệu trang web khi còn bản ghi chưa đồng bộ.

Kiểm tra cả hai kho với Node 24, Python 3.12, tên thư mục backend auditpro-api-main hoặc auditpro-api bên cạnh frontend. Từ thư mục frontend chạy
npm ci --prefix quality --ignore-scripts
python3 -m pip install playwright==1.62.0
python3 -m playwright install chromium
node quality/run.mjs

Trên Linux có thể dùng CHROMIUM_PATH=/usr/bin/chromium nếu đã cài trình duyệt.
Đặt AUDIT_MAP trỏ tới một tệp JSON đầu ra mới để lưu danh sách phụ thuộc. Không trỏ vào mã nguồn.
Chỉ kiểm tra frontend bằng node quality/run.mjs --frontend-only. Chế độ này bỏ qua 13 ca cần Worker và không kiểm thử API.
Phải giữ cả thư mục .github/workflows ở mỗi kho. Workflow không triển khai hay tự chặn GitHub Pages.
Tránh đưa quality/node_modules và dữ liệu kế toán thật lên kho mã nguồn.
