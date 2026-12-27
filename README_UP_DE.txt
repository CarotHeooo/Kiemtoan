AuditPro 12.40 • API 2.4.28
Sao lưu từng công ty và giữ bản sao ngoại tuyến trước khi cập nhật.
1. Up đè nội dung gói auditpro-api vào gốc repo backend, giữ nguyên src/, script/ và test/.
   Kiểm tra bằng npm install rồi npm test. Triển khai Worker trước và kiểm tra phiên bản API.
2. Up đè nội dung gói Kiemtoan vào gốc repo frontend. Không xóa các tệp khác.
   Chạy node build.mjs --check và node verify.mjs với repo backend đặt cạnh frontend.
3. Khi Pages đã triển khai, mở /Kiemtoan/?v=1240 và tải lại các tab cũ.
   Không xóa dữ liệu trang web nếu còn dữ liệu chưa đồng bộ.
4. Kỳ cũ thiếu mã công ty trong biên bản có thể bị từ chối đồng bộ.
   Người có thẩm quyền cần đối chiếu bản sao, mở khóa có lý do và khóa lại đúng công ty.
   Không tự sửa biên bản. Nếu có xung đột hãy giữ cả hai bản để đối chiếu trước khi ghi đè.
5. Mỗi bản ghi đồng bộ (kể cả sổ từng công ty) giới hạn an toàn 1.950.000 byte.
   Khi vượt giới hạn, giữ bản sao ngoại tuyến. Không xóa chứng từ để giảm dung lượng.
