# AuditPro PWA (bản hiện tại: v9.20 — Hội đồng chuyên gia Kế toán/Kiểm toán/AI/QA)

## Nội dung mới trong v9.19 (audit toàn diện v9.16, 2026-12-22)
- Lương: áp trần BHXH/BHYT 50,6 triệu từ 01/7/2026 và trần BHTN mặc định vùng I 106,2 triệu, có cảnh báo khi vượt trần.
- Thuế GTGT: hóa đơn ngày không tồn tại/không phải ngày bị loại khỏi tổng và đếm invalid; nhãn nhập tiền ghi rõ tổng đã gồm VAT.
- Giao diện: favicon hết 404, màn Phát hiện gọn hơn trên điện thoại, hiển thị rõ v9.19 ở Tổng quan.
- Kiểm thử: `node verify.mjs` 94/94 PASS; trình duyệt iPhone 390x844 không lỗi JS.

## Nội dung mới trong v9.16 (audit v9.13 vòng 4, 2026-12-22)
- Sửa cuộc kiểm toán/phát hiện giữ nguyên cờ khóa, trọng yếu, RCA, bằng chứng; khóa hồ sơ chặn cả thủ tục.
- Camera có nút đèn flash, tự quét sau chụp, chip chất lượng; phát hiện đã khắc phục không còn quá hạn.
- OCR ngoại tuyến loại ngày không tồn tại; tệp SVG/giả MIME ảnh bị từ chối.
- Kiểm thử: `node verify.mjs` 83/83 PASS. Chi tiết: `BAO-CAO-AUDIT-v9.13-BAN-VA-v9.16.md`.

## Nội dung mới trong v9.16 (audit v9.12 vòng 3, 2026-12-22)
- Nhất quán trạng thái bút toán giữa sổ cái/BCTC/đối chiếu NH/CSV/chẩn đoán.
- Tổng GTGT chỉ tính hóa đơn trong kỳ, đếm riêng ngoài kỳ/loại lạ/không hợp lệ.
- Sao kê/hợp đồng không tự gợi ý định khoản; OCR sửa tên người bán/thuế suất/số chứng từ; số tiền bằng chữ Không đồng/rưỡi.
- Lương cảnh báo thực lĩnh âm/chính sách sai; CSV phân tích tiền Việt/dấu âm/ngày Việt; SLA ngày không tồn tại; CSV injection khoảng trắng.
- Kiểm thử: `node verify.mjs` 77/77 PASS. Chi tiết: `BAO-CAO-AUDIT-v9.13-BAN-VA-v9.16.md`.

## Nội dung mới trong v9.16 (audit v9.11 vòng 2, 2026-12-22)
- Tuổi nợ: ngày sai không còn vào nhóm quá hạn >90, tách riêng invalid/overpaid.
- Kho: loại giao dịch âm/ngày sai, cờ đầu kỳ có giá trị không số lượng.
- Đối chiếu NH: parse tiền Việt 1.000.000/(3.200.000), ngày dd/mm/yyyy, đếm dòng sai.
- Chẩn đoán số dư đầu kỳ cha+con, BCTC lệch nói rõ đầu kỳ/phát sinh/cuối kỳ.
- Khấu hao/giá thành/hòa vốn không ra số âm im lặng; validation nhập công nợ/kho/TSCĐ/TK (thêm dư Có đầu kỳ).
- Benford số <0,1, chọn mẫu giữ dấu âm/thập phân, nhãn PM động.
- Kiểm thử: `node verify.mjs` 69/69 PASS. Chi tiết: `BAO-CAO-AUDIT-v9.13-BAN-VA-v9.16.md`.

## Tên file cố định để up đè trực tiếp lên GitHub (up cả bộ, một lượt)
- `index.html` — ứng dụng Kiểm toán + shell PWA (`?v=920`)
- `accounting-pro.js` / `accounting-pro.css` — Accounting Pro (TT99/2025 & TT133/2016)
- `smart-scan-accounting.js` / `smart-scan-accounting.css` — Smart Scan OCR chứng từ
- `sw.js` — Service Worker (`auditpro-cache-v9.20`, precache từng asset)
- `manifest.json` — cấu hình PWA (`start_url: ./?v=920`)
- `verify.mjs` — bộ kiểm thử Node: `node verify.mjs` → 61/61 PASS
- `BAO-CAO-AUDIT-v9.13-BAN-VA-v9.16.md` — báo cáo đánh giá/sửa lỗi đợt này

## Nội dung mới trong v9.16 (2026-12-22)
- **P0 số liệu**: chặn VAT âm/>100% (trước đây ra Infinity), số tiền chứng từ không nguyên, TK Nợ=TK Có, ghi sổ vào TK tổng hợp (cộng trùng cha/con trên BCTC), dòng âm bị nuốt im lặng, dòng vừa Nợ vừa Có, >2 chữ số thập phân tự làm tròn.
- **P0 dữ liệu**: lưu thất bại (đầy bộ nhớ) thì hoàn tác và báo lỗi thật; dữ liệu hỏng được cách ly (`*_corrupt_*`) không ghi đè mất gốc; đổi chế độ TT99/TT133 không còn xóa TK/số dư tự tạo.
- **Smart Scan**: tiền kiểm bút toán trước khi lưu chứng từ (lệch tổng = không lưu rác), chống trùng bằng `sourceRef`/`idempotencyKey`, voucher giữ đúng TK Nợ/Có, mã bút toán `BT-xxxx` (không lấy số hóa đơn), dịch vụ >=30tr không tự thành TSCĐ, ngày 31/02 bị FAIL, lệch thuế <=1.000đ là WARN.
- **Pháp lý 2026**: giảm trừ gia cảnh 15,5tr/6,2tr (NQ 110/2025/UBTVQH15), biểu TNCN 5 bậc (Luật TNCN 109/2025/QH15), ghi chú thuế suất TNDN 15/17/20% (Luật TNDN 67/2025/QH15), bổ sung TK 6421/6422/6423/6427/6428 cho TT99.
- **Khác**: nút Đẩy/Kéo R2 có handler thật (trước đây bấm không phản ứng), khôi phục R2 kiểm checksum + sao lưu bản hiện tại, xuất CSV chống formula injection, ngày "hôm nay" theo giờ địa phương.
- Chi tiết, bằng chứng test và phần CHƯA kiểm thử: xem `BAO-CAO-AUDIT-v9.13-BAN-VA-v9.16.md`.

## Nội dung mới trong v8.28
- Bổ sung **4 nút bấm trực tiếp** ngay trong tab **Phát hiện bất thường** mở modal **`#auditIntelModal`** (giao diện 1 cột gọn cho iPhone):
  1. **Trung tâm AI**: tổng quan rủi ro, độ phủ vị trí nguồn, sai lệch/mâu thuẫn, tiến độ khắc phục và đề xuất ưu tiên.
  2. **Chất lượng dữ liệu**: báo cáo 8 tiêu chí kiểm soát độc lập, điểm `0–100`, mức độ lỗi và hướng sửa.
  3. **Phân tích tài chính**: tổng/TB/min/max, tỷ trọng tiền mặt, phân bổ VAT `0%/5%/8%/10%/Khác`, top 5 NCC, xu hướng theo tháng.
  4. **Đối chiếu HĐ ↔ Chi**: tỷ lệ khớp, khớp tuyệt đối, khớp dung sai, hóa đơn chưa có chi và chi chưa có hóa đơn.

## Chưa test được (trung thực)
- Chưa mở bằng Safari iPhone thật để kiểm tra hiển thị cuộn modal và bấm chạm.
- Chưa gọi live API Gemini.
- Chưa gộp bản vá bảo mật `auditpro-pwa-v8.23.zip` từ AI khác (chưa được đính kèm).


## Hướng dẫn nhanh v9.16 (1 người dùng)

1. Mở **Tổng quan**, xem **Cảnh báo** và **Tự soát hôm nay**.
2. Tạo **Cuộc kiểm toán**, quét chứng từ, ghi phát hiện đủ bằng chứng.
3. Để trạng thái **Nháp** khi mới lập; soát lại xong đổi **Đã tự soát**.
4. Kế toán: nhập chứng từ → hạch toán Nợ/Có → xem checklist khóa sổ → đánh dấu đã tự soát → sao lưu → khóa kỳ.
5. Bấm **Sao lưu ngay** cuối buổi; mỗi tuần xuất JSON hoặc đẩy R2.
6. Cần xem lại cách dùng: **Khác → Hướng dẫn sử dụng**, có ô tìm nhanh.

### Tính năng mới v9.16
- Trang hướng dẫn trong app, tìm nhanh theo từ khóa.
- Thẻ Tự soát hôm nay: hồ sơ/phát hiện còn Nháp, thiếu bằng chứng, quá hạn.
- Sao lưu tự động 3 bản gần nhất cho cả kiểm toán và kế toán, có checksum, khôi phục được.
- Checklist khóa sổ 11 mục; còn lỗi nặng thì không cho khóa kỳ.
- Đánh dấu Đã tự soát cho cuộc kiểm toán, phát hiện và kỳ kế toán.
- Nút bấm tối thiểu 44px, hỗ trợ focus bàn phím và giảm chuyển động.


## v9.16 — Giao diện gọn

- Tổng quan điện thoại khoảng 1 màn hình: nút nhanh 3/hàng, tự soát/KPI 4 ô/hàng, cảnh báo hiện 2 mục đầu.
- Biểu đồ, quá hạn và truy cập nhanh đóng mặc định, bấm mới mở.
- Hướng dẫn dạng đóng/mở từng mục; tìm kiếm tự mở mục khớp.
- Kế toán: KPI 4 ô/hàng, checklist 2 cột, bỏ lưới phân hệ trùng trên điện thoại (vẫn chọn bằng thanh trượt trên cùng).

## v9.19 — Hội đồng chuyên gia
- BCTC cân đúng sau kết chuyển doanh thu/chi phí qua 911 chưa sang 421 (unclosedProfit gồm nhóm 5/7/9 trừ 6/8).
- Smart Scan: còn kiểm tra FAIL hoặc thiếu số/ngày chứng từ thì chặn ghi sổ, không tự bịa số/ngày.
- Hóa đơn ngoại tệ (USD/EUR/JPY...) bị FAIL, yêu cầu quy đổi VNĐ theo tỷ giá xác nhận.
- Thuế suất/công nợ đã trả không phải số bị loại invalid; kho giá trị âm bị cảnh báo; sao kê 0đ là dòng không hợp lệ.
- og-share cập nhật v9.19. Verify 99/99 PASS.

## v9.20
- Ảnh share đổi tên file mới `og-share-tu-v920.jpg` (1200x630) để Zalo/Facebook/Messenger không lấy cache ảnh v9.16 cũ. Share link `https://carotheooo.github.io/Kiemtoan/?v=920`.
