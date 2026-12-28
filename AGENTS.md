# AuditPro • Frontend Kiemtoan

Đọc CONTRIBUTING.md, build.json và README_UP_DE.txt trước khi sửa mã.

- Không sửa trực tiếp accounting-pro.js, smart-scan-accounting.js hoặc js-app-init.js. Sửa part-*.js theo build.json. Phần mới chỉ khai báo một lần trong đúng danh sách ghép, không tải độc lập.
- Với mô-đun trình duyệt độc lập, dùng js-<nhóm>-<chức-năng>.js ở gốc. Đăng ký đúng thứ tự phụ thuộc trong index.html và cùng URL có ?v= trong CORE_ASSETS của sw.js. Kiểm tra trùng hàm, sự kiện và CSS. Ưu tiên js-input-rules.js cho đầu vào địa phương, giữ nguyên quy ước dữ liệu đã lưu.
- Dùng Node 24. Sau khi sửa nguồn ghép chạy node build.mjs. Khi phát hành ứng dụng, chạy node sync-version.mjs với mã mới lớn hơn bản hiện hành để đồng bộ ?v= và CACHE_NAME. Không tăng phiên bản khi chỉ sửa tài liệu.
- Kiểm tra bằng node build.mjs --check và node sync-version.mjs --check. Chuẩn bị môi trường theo README_UP_DE.txt. Chạy node quality/run.mjs khi có kho API bên cạnh. Nếu chỉ có FE, chạy node quality/run.mjs --frontend-only và ghi rõ chưa kiểm tra liên kho.
- Với giao diện, thử trên màn hình hẹp và rộng, bấm nhanh 10–20 lần ở môi trường thử, chuyển tab và kiểm tra không nhân đôi thao tác. Với PWA, thử nâng cấp cache, ngoại tuyến và giữ bản nháp.

## Trước khi sửa
- Đọc yêu cầu mới nhất, xem git status và diff nếu có Git. Giữ mọi sửa đổi có sẵn của người dùng. Xác định nguồn, nơi gọi, dữ liệu lưu và kiểm thử liên quan.
- Giới hạn thay đổi trong nhiệm vụ. Không tự viết lại cả mô-đun, đổi tên API, thay thư viện, đổi giao diện hay định dạng hàng loạt. Tệp mã mới dùng kebab-case, hàm dùng camelCase theo quy ước hiện có.
- Khi sửa lỗi, tái hiện trước và thêm ca hồi quy. Không xóa hoặc nới điều kiện kiểm thử để lấy kết quả xanh. Giữ quy tắc này đồng bộ trong AGENTS.md, CLAUDE.md, GEMINI.md và .github/copilot-instructions.md khi được yêu cầu sửa hướng dẫn.

## Bảo toàn dữ liệu
- Kiểm tra đúng công ty, kỳ, quyền, khóa sổ và liên kết chứng từ. Không tự xóa dữ liệu, ghi đè xung đột, bỏ qua bản ghi đã xóa hoặc mở khóa kỳ. Thay đổi cấu trúc lưu cần kiểm tra dữ liệu cũ và đường khôi phục.
- Số tiền không hợp lệ hoặc thiếu phải được phân biệt với 0. Kiểm tra đơn vị, quy tắc làm tròn, ngày hợp lệ, cân Nợ và Có. Với quy định thuế, xác minh nguồn và kỳ hiệu lực. Thiếu bằng chứng thì ghi cần xác nhận.
- Không coi gợi ý AI là chứng từ. Kết luận phải truy ra số liệu, phép tính và nguồn. Không tự ghi sổ từ câu trả lời AI.
- Chỉ dùng dữ liệu kiểm thử tách biệt. Không đưa khóa, token hay dữ liệu khách hàng vào Git và log. Không gửi tệp ra dịch vụ thật hoặc triển khai nếu chưa được phép.

## Kiểm chứng và bàn giao
- Chạy thử luồng bị tác động với đầu vào hợp lệ, sai, thiếu và trùng. Kiểm tra lưu, mở lại và xuất tệp nếu liên quan. Sửa lỗi phát hiện được và chạy lại cả ca lỗi và các ca liên quan.
- Kiểm tra diff cuối. Chỉ bàn giao tệp thay đổi đúng đường dẫn, gồm nguồn và kết quả build cần thiết. Nếu giao ZIP, giải nén đè lên bản sao sạch đúng phiên bản rồi chạy kiểm tra.
- Báo bằng tiếng Việt, kèm bảng ca thử, kết quả và bằng chứng. Phân biệt mô phỏng với dịch vụ thật. Ghi CHƯA TEST và lý do cho phần chưa chạy.

## Nguồn dùng chung & hợp đồng đã khóa (KHÔNG PHÁ)
- Dùng chung 5 hàm chuẩn trong `AuditInput` (`js-input-rules.js`), không tự viết lại ở file khác:
  - `AuditInput.normVi(raw)`: chuẩn hóa tiếng Việt thường, bỏ dấu NFD, `đ/Đ -> d`, gộp khoảng trắng.
  - `AuditInput.paymentKind(raw)`: phân loại thanh toán NĐ 181/2025 (`noncash | bank | cash | pending`); *"Không dùng tiền mặt"* là `noncash`, *"Chưa chuyển khoản"* là `pending`.
  - `AuditInput.invoiceKey(raw)`: bỏ số `0` đầu cho mã hóa đơn số thuần (khớp BE `src/70-telegram-accounting.js:102`).
  - `AuditInput.localDateISO(d)`: ngày `YYYY-MM-DD` theo giờ Việt Nam (`UTC+7`).
  - `AuditInput.bhxhCap(isoDate)`: trần BHXH/BHYT (`46800000` trước `2026-07-01`, `50600000` từ `2026-07-01`).
- Không sửa ngược các điểm cố ý fail-closed / khóa contract test:
  - BE `src/96-file-locks.js:147` (`catch { return true; }` để chặn xóa bằng chứng khi queue lỗi).
  - `js-cloud-cloud-sync.js:327, 342` (throw khi không ghi được tombstone/baseTs).
  - `projectMisstatement().projected` giữ giá trị dương (có `signedProjected` riêng); `computeMateriality().trivial` giữ 5% OM.
- Bắt buộc chạy xanh trước khi bàn giao: `node build.mjs --check`, `node sync-version.mjs --check`, `node verify.mjs` (`222/222`) và `node --test accounting.test.mjs director.test.mjs static.test.mjs` (`202/202`).
