/* AuditPro Expert Library v9.92 — kho tinh huong, van ban phap luat, thu tuc kiem toan, may tinh nghiep vu */
(function (global) {
'use strict';
var LAW_UPDATED = '23/12/2026';
var LAW_RAW = [
['Thuế GTGT','174/2025/NĐ-CP','Giảm thuế giá trị gia tăng','01/07/2025','Điều 1 quy định phạm vi và ngoại lệ. Khoản 1 Điều 2 quy định thời hạn đến hết 31/12/2026.'],
['Thuế GTGT','204/2025/QH15','Giảm thuế giá trị gia tăng','01/07/2025','Đối chiếu điều kiện tại Nghị định 174/2025/NĐ-CP và văn bản sửa đổi.'],
['Kế toán','88/2015/QH13','Luật Kế toán','01/01/2017','Luật gốc về kế toán, chứng từ, sổ sách, báo cáo tài chính'],
['Kế toán','99/2025/TT-BTC','Thông tư hướng dẫn Chế độ kế toán doanh nghiệp','01/01/2026','Áp dụng cho năm tài chính bắt đầu từ/sau 01/01/2026, thay thế TT 200/2014/TT-BTC trừ chuyển tiếp'],
['Kế toán','200/2014/TT-BTC','Chế độ kế toán doanh nghiệp (giai đoạn trước 2026)','01/01/2015','Dùng cho kỳ trước 2026 và trường hợp chuyển tiếp theo TT 99/2025'],
['Kế toán','133/2016/TT-BTC','Chế độ kế toán doanh nghiệp nhỏ và vừa','01/01/2017','Doanh nghiệp nhỏ và vừa được lựa chọn áp dụng'],
['Kế toán','132/2018/TT-BTC','Hướng dẫn chế độ kế toán cho doanh nghiệp siêu nhỏ','15/02/2019','Doanh nghiệp siêu nhỏ'],
['Kế toán','26 chuẩn mực VAS','Hệ thống Chuẩn mực kế toán Việt Nam','Theo từng quyết định ban hành','VAS 01 đến VAS 30 (26 chuẩn mực đã ban hành), đối chiếu từng chuẩn mực theo nghiệp vụ'],
['Kế toán','345/QĐ-BTC','Đề án áp dụng chuẩn mực báo cáo tài chính tại Việt Nam (IFRS)','16/03/2020','Lộ trình áp dụng IFRS/VFRS'],
['Kiểm toán','67/2011/QH12','Luật Kiểm toán độc lập','01/01/2012','Kiểm toán báo cáo tài chính, kiểm toán viên, doanh nghiệp kiểm toán'],
['Kiểm toán','214/2012/TT-BTC','Hệ thống chuẩn mực kiểm toán Việt Nam','01/01/2014','Chuẩn mực kiểm toán VN (VSA), gồm đánh giá rủi ro, bằng chứng, ý kiến kiểm toán'],
['Kiểm toán','05/2019/NĐ-CP','Kiểm toán nội bộ','01/04/2019','Tổ chức và hoạt động kiểm toán nội bộ'],
['Kiểm toán','08/2021/TT-BTC','Chuẩn mực kiểm toán nội bộ Việt Nam','01/04/2021','Nguyên tắc, đạo đức và chuẩn mực thực hành kiểm toán nội bộ'],
['Quản lý thuế','38/2019/QH14','Luật Quản lý thuế (giai đoạn trước/chuyển tiếp)','01/07/2020','Đăng ký, khai, nộp, hoàn, kiểm tra, thanh tra thuế, tiền chậm nộp 0,03%/ngày. Phải đối chiếu Luật Quản lý thuế 108/2025/QH15 và điều khoản chuyển tiếp'],
['Quản lý thuế','126/2020/NĐ-CP','Quy định chi tiết Luật Quản lý thuế','05/12/2020','Hướng dẫn quản lý thuế'],
['Quản lý thuế','80/2021/TT-BTC','Hướng dẫn thi hành Luật Quản lý thuế','01/01/2022','Hồ sơ, thủ tục thuế'],
['Quản lý thuế','108/2025/QH15','Luật Quản lý thuế (mới)','Theo điều khoản chuyển tiếp','Căn cứ để ban hành NĐ 252/2026/NĐ-CP và TT 90/2026/TT-BTC về đăng ký thuế. Bắt buộc đối chiếu bản chính thức và điều khoản chuyển tiếp trước khi áp dụng'],
['Quản lý thuế','252/2026/NĐ-CP','Nghị định hướng dẫn Luật Quản lý thuế 108/2025/QH15','Theo điều khoản chuyển tiếp','Được TT 90/2026/TT-BTC hướng dẫn chi tiết về đăng ký thuế. Đối chiếu bản chính thức trước khi áp dụng'],
['Đăng ký thuế','90/2026/TT-BTC','Thông tư quy định về đăng ký thuế (thay thế TT 86/2024/TT-BTC)','01/07/2026','Ban hành 30/06/2026, thay thế hoàn toàn TT 86/2024/TT-BTC, bãi bỏ Điều 10 TT 40/2025/TT-BTC. MST 10 số đơn vị độc lập, MST 13 số đơn vị phụ thuộc, số định danh cá nhân làm MST cho cá nhân/hộ kinh doanh, trả kết quả điện tử 2-3 ngày làm việc, rủi ro trạng thái 09 chờ xác minh địa chỉ, trọn bộ 52 biểu mẫu mới gồm 01-ĐKT, 03-ĐKT, 08-MST, 20-ĐKT-TH'],
['Thuế GTGT','48/2024/QH15','Luật Thuế giá trị gia tăng','01/07/2025','Thay Luật GTGT 2008, đã có sửa đổi bổ sung, phải dùng bản hợp nhất mới nhất'],
['Thuế GTGT','181/2025/NĐ-CP','Hướng dẫn Luật Thuế GTGT','01/07/2025','Điều 26: mua vào từ 5 triệu đồng gồm GTGT phải có chứng từ thanh toán không dùng tiền mặt mới được khấu trừ, đã sửa đổi bởi NĐ 144/2026/NĐ-CP theo tra cứu 12/2026'],
['Thuế TNDN','67/2025/QH15','Luật Thuế thu nhập doanh nghiệp','01/10/2025','Áp dụng từ kỳ tính thuế 2025. Điều 10: thuế suất 15% nếu doanh thu năm trước liền kề không quá 3 tỷ, 17% nếu trên 3 đến 50 tỷ, 20% còn lại trừ ưu đãi'],
['Thuế TNDN','320/2025/NĐ-CP','Hướng dẫn Luật Thuế TNDN','15/12/2025','Áp dụng từ kỳ tính thuế 2025, thay thế NĐ 218/2013, đã sửa đổi bởi NĐ 141/2026/NĐ-CP theo tra cứu 12/2026'],
['Thuế TNCN','109/2025/QH15','Luật Thuế thu nhập cá nhân','01/07/2026','Thu nhập từ kinh doanh, tiền lương tiền công của cá nhân cư trú áp dụng từ kỳ tính thuế 2026. Biểu lũy tiến 5 bậc, giảm trừ bản thân 15,5 triệu/tháng, người phụ thuộc 6,2 triệu/tháng'],
['Thuế TNCN','110/2025/UBTVQH15','Nghị quyết điều chỉnh mức giảm trừ gia cảnh','Kỳ tính thuế 2026','Bản thân 15,5 triệu/tháng, mỗi người phụ thuộc 6,2 triệu/tháng'],
['Hóa đơn','254/2026/NĐ-CP','Quy định về hóa đơn điện tử, chứng từ điện tử','01/07/2026','Theo tra cứu 12/2026: thay thế NĐ 123/2020/NĐ-CP và NĐ 70/2025/NĐ-CP từ 01/07/2026, bắt buộc đối chiếu bản chính thức trước khi áp dụng'],
['Hóa đơn','123/2020/NĐ-CP + 70/2025/NĐ-CP','Hóa đơn, chứng từ (giai đoạn trước 01/07/2026)','01/07/2022 / 01/06/2025','NĐ 70/2025 sửa đổi NĐ 123/2020, dùng cho giao dịch trước thời điểm NĐ 254/2026 có hiệu lực'],
['Hóa đơn','78/2021/TT-BTC','Hướng dẫn hóa đơn điện tử','01/07/2022','Hướng dẫn NĐ 123/2020 giai đoạn trước'],
['Giao dịch liên kết','132/2020/NĐ-CP','Quản lý thuế đối với doanh nghiệp có giao dịch liên kết','20/12/2020','Giá chuyển nhượng, hồ sơ xác định giá giao dịch liên kết'],
['Tài sản cố định','45/2013/TT-BTC','Quản lý, sử dụng và trích khấu hao tài sản cố định','10/06/2013','Đã sửa đổi bổ sung, dùng bản hợp nhất. Khung thời gian khấu hao theo phụ lục'],
['Dự phòng','48/2019/TT-BTC','Trích lập và xử lý các khoản dự phòng','10/10/2019','Dự phòng giảm giá tồn kho, nợ phải thu khó đòi, đầu tư tài chính, bảo hành'],
['Lao động','45/2019/QH14','Bộ luật Lao động','01/01/2021','Hợp đồng, tiền lương, thời giờ làm việc, kỷ luật, chấm dứt hợp đồng'],
['BHXH','41/2024/QH15','Luật Bảo hiểm xã hội','01/07/2025','BHXH bắt buộc, tự nguyện, chế độ ốm đau thai sản hưu trí'],
['Doanh nghiệp','59/2020/QH14','Luật Doanh nghiệp','01/01/2021','Thành lập, quản trị, vốn, cổ đông, thành viên, giải thể'],
['Giá','16/2023/QH15','Luật Giá','01/07/2024','Định giá, thẩm định giá, kê khai giá'],
['Đấu thầu','22/2023/QH15','Luật Đấu thầu','01/01/2024','Lựa chọn nhà thầu, mua sắm công'],
['Thuế nhà thầu','103/2014/TT-BTC','Thuế nhà thầu nước ngoài','06/10/2014','Đã sửa đổi bổ sung, phải đối chiếu quy định thuế hiện hành và hiệp định tránh đánh thuế hai lần'],
['Kế toán','90/2025/QH15','Luật sửa đổi bổ sung một số điều của các luật thuế','Theo điều khoản chuyển tiếp','Sửa đổi liên quan GTGT và các luật thuế, dùng bản hợp nhất'],
['Thuế','09/2026/QH16','Luật sửa đổi TNCN, GTGT, TNDN, tiêu thụ đặc biệt','24/04/2026','Theo tra cứu 12/2026, bắt buộc đối chiếu bản hợp nhất mới nhất của từng luật thuế']
];
const official=new Map([
 ['174/2025/NĐ-CP','https://vanban.chinhphu.vn/?classid=1&docid=214310&pageid=27160&typegroupid=4'],
 ['204/2025/QH15','https://vanban.chinhphu.vn/default.aspx?docid=214209&pageid=27160'],
 ['99/2025/TT-BTC','https://congbao.chinhphu.vn/van-ban/thong-tu-so-99-2025-tt-btc-46529/59652.htm']
]);
const lawChecks = new Map();
function lawStatusFor(code){
  const check=lawChecks.get(code);
  if(!Number.isFinite(check?.at) || Date.now()-check.at>21600000 || check.at>Date.now()) return "Chưa đối chiếu trực tuyến hoặc kết quả đã cũ.";
  return check.status;
}

var LAW_LIBRARY = LAW_RAW.map(function (r) {
  return { topic: r[0], code: r[1], title: r[2], effective: r[3], note: r[4],url:official.get(r[1]),expires:/^(174|204)\/2025/.test(r[1])?"2026-12-31":undefined };
});

var CASE_BASES = {
'Doanh thu': [
'Bán hàng chưa bàn giao đã xuất hóa đơn|Điều kiện ghi nhận doanh thu, biên bản bàn giao, cut-off cuối kỳ',
'Doanh thu dịch vụ nhiều kỳ thu tiền trước|Phân bổ doanh thu chưa thực hiện TK 3387, nghiệm thu từng giai đoạn',
'Hàng bán bị trả lại sau kỳ|Giảm doanh thu, nhập kho, hóa đơn điều chỉnh, ảnh hưởng kỳ trước',
'Chiết khấu thương mại cuối năm|Ghi giảm doanh thu hay chi phí, điều kiện trong hợp đồng',
'Bán hàng cho bên liên quan giá thấp|Giá thị trường, giao dịch liên kết, rủi ro ấn định thuế',
'Doanh thu xây lắp theo tiến độ|Nghiệm thu khối lượng, chi phí tương ứng, hợp đồng xây dựng',
'Thu hộ chi hộ lẫn doanh thu|Bản chất đại lý hay chủ thể, ghi doanh thu gộp hay ròng',
'Khuyến mãi tặng hàng kèm|Phân bổ giá bán, hóa đơn, thuế GTGT hàng tặng'],
'Chi phí': [
'Chi phí không có hóa đơn|Hồ sơ thay thế, chi phí được trừ TNDN, rủi ro loại chi phí',
'Chi tiếp khách vượt định mức nội bộ|Hóa đơn, danh sách tham dự, phê duyệt, tính hợp lý',
'Chi phí trả trước phân bổ sai kỳ|TK 242, thời gian hưởng lợi, điều chỉnh sai sót',
'Chi sửa chữa lớn tài sản|Vốn hóa hay chi phí kỳ, nâng cấp làm tăng công suất',
'Chi phí lãi vay bên liên quan|Giới hạn lãi vay giao dịch liên kết, vốn điều lệ góp đủ chưa',
'Chi phạt vi phạm hành chính|Không được trừ TNDN, hạch toán TK 811',
'Chi bảo hành sản phẩm|Dự phòng bảo hành, chi thực tế, hoàn nhập dự phòng',
'Chi nghiên cứu phát triển|Ghi chi phí hay tài sản vô hình, điều kiện vốn hóa'],
'Tồn kho': [
'Xuất kho FIFO giá tăng mạnh|Tính lớp giá, giá vốn, tồn cuối kỳ',
'Kiểm kê thiếu hàng không rõ nguyên nhân|TK 1381, điều tra trách nhiệm, xử lý bồi thường',
'Hàng hóa hư hỏng hết hạn|Biên bản kiểm kê, dự phòng, hủy hàng, thuế GTGT đầu vào',
'Hàng gửi bán chưa xác nhận|Quyền sở hữu, doanh thu chưa ghi, đối chiếu đại lý',
'Nhập kho chưa có hóa đơn|Giá tạm tính, công nợ TK 331, điều chỉnh khi hóa đơn về',
'Dự phòng giảm giá tồn kho|Giá gốc so giá trị thuần có thể thực hiện được từng mặt hàng',
'Tồn kho âm trên sổ|Xuất trước nhập sau, ngày chứng từ, kiểm kê thực tế',
'Chi phí vận chuyển mua hàng|Phân bổ vào giá gốc hàng tồn kho hay chi phí kỳ'],
'Tài sản cố định': [
'Mua TSCĐ trả góp|Nguyên giá, lãi trả chậm tách chi phí tài chính',
'Khấu hao nhanh không đúng khung|TT 45/2013, thời gian sử dụng, hồ sơ đăng ký phương pháp',
'Thanh lý TSCĐ chưa khấu hao hết|Giá trị còn lại, thu thanh lý, hóa đơn, lãi lỗ khác',
'Nâng cấp TSCĐ kéo dài tuổi thọ|Vốn hóa nguyên giá, khấu hao lại thời gian còn lại',
'TSCĐ không sử dụng vẫn khấu hao|Ngừng khấu hao, chi phí không được trừ',
'Thuê tài chính hay thuê hoạt động|Chuyển giao rủi ro lợi ích, ghi tài sản nợ thuê',
'Đánh giá lại TSCĐ khi góp vốn|Giá trị hợp lý, chênh lệch đánh giá lại, thuế',
'Chi phí vay vốn hóa vào xây dựng cơ bản|Tài sản dở dang, thời điểm ngừng vốn hóa'],
'Công nợ': [
'Phải thu quá hạn 2 năm|Dự phòng nợ khó đòi, hồ sơ đòi nợ, xóa nợ',
'Khách hàng ứng trước chưa xuất hóa đơn|TK 131 dư Có, doanh thu chưa thực hiện, thuế GTGT',
'Cấn trừ công nợ hai chiều|Biên bản đối chiếu cấn trừ, hóa đơn hai bên',
'Nợ phải trả không ai đòi nhiều năm|Hoàn nhập thu nhập khác, rủi ro thuế',
'Ứng trước nhà cung cấp mất khả năng giao hàng|Dự phòng, đòi tiền, kiện tụng',
'Xác nhận công nợ chênh lệch|Đối chiếu sổ chi tiết, chứng từ gốc, thư xác nhận',
'Vay cá nhân không lãi suất|Giao dịch liên kết, lãi vay ấn định, hồ sơ vay',
'Bảo lãnh cho công ty con|Nghĩa vụ tiềm tàng, công bố thông tin, dự phòng'],
'Tiền và ngân hàng': [
'Quỹ tiền mặt âm sổ|Chi trước thu sau, chứng từ ngày tháng, kiểm kê quỹ',
'Séc chưa thanh toán cuối kỳ|Đối chiếu ngân hàng, khoản chênh lệch thời gian',
'Tiền gửi kỳ hạn thế chấp vay|Hạn chế sử dụng, trình bày BCTC, lãi dự thu',
'Chênh lệch tỷ giá cuối kỳ|Đánh giá lại số dư ngoại tệ, lãi lỗ tỷ giá chưa thực hiện',
'Nhân viên tạm ứng quá hạn|TK 141, hoàn ứng, khấu trừ lương',
'Thu tiền mặt không xuất hóa đơn|Doanh thu ngoài sổ, rủi ro gian lận và thuế',
'Chuyển khoản nhầm tài khoản cá nhân|Truy vết dòng tiền, biển thủ, hoàn trả',
'Sổ phụ ngân hàng thiếu giao dịch|Đối chiếu sao kê, phí ngân hàng, lãi tiền gửi'],
'Thuế GTGT': [
'Hóa đơn đầu vào từ 5 triệu trả tiền mặt|Điều 26 NĐ 181/2025, khấu trừ GTGT, chi phí TNDN',
'Chia nhỏ hóa đơn dưới 5 triệu cùng ngày|Tổng mua cùng người bán trong ngày, chống chia nhỏ',
'Hóa đơn sai mã số thuế người mua|Điều chỉnh hay thay thế hóa đơn, khấu trừ đầu vào',
'Hàng xuất khẩu thiếu tờ khai hải quan|Thuế suất 0 phần trăm, chứng từ thanh toán qua ngân hàng',
'GTGT đầu vào dùng chung chịu thuế và không chịu thuế|Phân bổ thuế đầu vào được khấu trừ theo doanh thu',
'Hóa đơn đầu vào của nhà cung cấp bỏ trốn|Rủi ro hóa đơn bất hợp pháp, giải trình giao dịch thật',
'Điều chỉnh giảm giá hàng bán|Hóa đơn điều chỉnh, kê khai kỳ phát sinh điều chỉnh',
'Hoàn thuế GTGT dự án đầu tư|Điều kiện hoàn, hồ sơ, kiểm tra trước hoàn'],
'Thuế TNDN và TNCN': [
'Thưởng Tết chi sau quyết toán|Chi phí được trừ, thời hạn chi trả, TNCN',
'Thu nhập khác từ xóa nợ phải trả|Thu nhập chịu thuế TNDN, thời điểm ghi nhận',
'Lỗ chuyển kỳ nhiều năm|Thời hạn chuyển lỗ 5 năm, hồ sơ quyết toán',
'Ưu đãi thuế suất theo doanh thu|Luật TNDN 2025 Điều 10, doanh thu năm trước liền kề',
'Lương giám đốc chủ sở hữu công ty TNHH một thành viên|Chi phí được trừ, TNCN, BHXH',
'Thuê cá nhân không ký hợp đồng lao động|Khấu trừ TNCN 10 phần trăm, chứng từ chi trả',
'Giảm trừ người phụ thuộc trùng hai nơi|Đăng ký người phụ thuộc, quyết toán TNCN',
'Chi phí quảng cáo không hợp đồng|Hồ sơ nghiệm thu, hóa đơn, chi phí được trừ'],
'Lương và BHXH': [
'Lương làm thêm giờ vượt trần|Bộ luật Lao động, chi phí được trừ, TNCN phần vượt',
'Đóng BHXH thấp hơn lương thực tế|Mức lương đóng, truy thu, phạt chậm đóng',
'Trợ cấp thôi việc và mất việc|Thời gian làm việc, quỹ dự phòng, TNCN',
'Thưởng bằng cổ phiếu cho nhân viên|Ghi chi phí, pha loãng, TNCN khi chuyển nhượng',
'Lương thử việc 85 phần trăm|Hợp đồng thử việc, BHXH, khấu trừ TNCN',
'Chi đào tạo nhân viên cam kết làm việc|Phân bổ chi phí, bồi thường khi nghỉ sớm',
'Phụ cấp ăn ca bằng tiền|Mức miễn TNCN theo quy định, BHXH',
'Quyết toán TNCN ủy quyền sai điều kiện|Thu nhập hai nơi, người lao động tự quyết toán'],
'Giá thành': [
'Phân bổ chi phí sản xuất chung|Tiêu thức phân bổ, công suất bình thường',
'Sản phẩm dở dang đánh giá sai|Nguyên vật liệu trực tiếp, tương đương hoàn thành',
'Phế liệu thu hồi từ sản xuất|Giảm giá thành, nhập kho phế liệu, bán phế liệu',
'Chi phí sản xuất vượt định mức|Phân tích biến động giá và lượng, trách nhiệm bộ phận',
'Giá thành theo đơn đặt hàng|Tập hợp chi phí từng đơn, dở dang cuối kỳ',
'Sản phẩm phụ và sản phẩm chính|Phân bổ chi phí liên hợp, giá trị thuần sản phẩm phụ',
'Điểm hòa vốn thay đổi cơ cấu sản phẩm|Số dư đảm phí bình quân, sản lượng hòa vốn',
'Thuê gia công ngoài toàn bộ|Giá thành gia công, kiểm soát nguyên vật liệu gửi gia công'],
'Gian lận': [
'Doanh thu tăng đột biến tháng 12|Cut-off, hàng trả lại tháng 1, xác nhận công nợ',
'Hóa đơn cùng số tiền lặp lại nhiều lần|Trùng chứng từ, nhà cung cấp, tài khoản nhận tiền',
'Nhân viên mua hàng nhận hoa hồng nhà cung cấp|Xung đột lợi ích, giá mua cao bất thường, điều tra nội bộ',
'Bút toán điều chỉnh cuối kỳ người lập là giám đốc|Phân quyền, chứng từ gốc, tài khoản đối ứng lạ',
'Bán hàng giá thấp cho công ty sân sau|Bên liên quan, chuyển giá, lợi ích nhóm',
'Chi phí khống qua công ty ma|Hóa đơn không giao dịch thật, dòng tiền quay vòng',
'Thao túng kiểm kê kho|Giấu hàng thiếu, mượn hàng kiểm kê, niêm phong kho',
'Sửa số liệu báo cáo để vay ngân hàng|Doanh thu khống, công nợ ảo, ý kiến kiểm toán'],
'Kiểm soát nội bộ': [
'Một người vừa mua hàng vừa thanh toán|Tách nhiệm vụ, phê duyệt độc lập, ma trận phân quyền',
'Quỹ tiền mặt không kiểm kê định kỳ|Kiểm kê đột xuất, đối chiếu sổ quỹ',
'Thay đổi thông tin tài khoản nhà cung cấp|Gian lận chuyển khoản, xác minh độc lập trước thanh toán',
'Không có quy trình phê duyệt chi phí|Hạn mức phê duyệt, chứng từ bắt buộc',
'Quyền admin hệ thống kế toán dùng chung|Nhật ký truy cập, khóa kỳ, sao lưu dữ liệu',
'Hợp đồng ký vượt thẩm quyền|Điều lệ, ủy quyền, hiệu lực hợp đồng',
'Không đối chiếu công nợ định kỳ|Lịch đối chiếu, xử lý chênh lệch, xác nhận độc lập',
'Tài sản cố định không gắn mã kiểm kê|Danh mục tài sản, kiểm kê, người chịu trách nhiệm']
};
var PAYMENTS = ['thanh toán tiền mặt','chuyển khoản ngân hàng','chưa thanh toán, còn công nợ','cấn trừ công nợ'];
var EVIDENCE = ['đủ hồ sơ chứng từ','thiếu hóa đơn','thiếu biên bản nghiệm thu/bàn giao','chứng từ ký bổ sung sau ngày giao dịch'];
var TIMING = ['phát sinh trong kỳ','phát sinh sát ngày khóa sổ cuối kỳ'];

function generateCases() {
  var out = []; var n = 0;
  Object.keys(CASE_BASES).forEach(function (topic) {
    CASE_BASES[topic].forEach(function (base) {
      var parts = base.split('|');
      PAYMENTS.forEach(function (pay) {
        EVIDENCE.forEach(function (ev) {
          TIMING.forEach(function (tm) {
            n++;
            out.push({
              id: 'TH' + n, topic: topic, title: parts[0],
              prompt: parts[0] + '. Bối cảnh: ' + tm + ', ' + pay + ', ' + ev + '. Điểm kiểm tra: ' + parts[1] + '. Hãy phân tích bản chất, căn cứ pháp lý theo thời điểm giao dịch, định khoản hoặc thủ tục kiểm toán, rủi ro thuế và kiểm soát, phương án xử lý và bằng chứng cần bổ sung.',
              checkpoints: parts[1]
            });
          });
        });
      });
    });
  });
  return out;
}
var _cases = null;
function allCases() { if (!_cases) _cases = generateCases(); return _cases; }
function norm(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd'); }
var _LIB_STOPWORDS = {'la':1,'gi':1,'the':1,'nao':1,'cua':1,'va':1,'cho':1,'voi':1,'khi':1,'co':1,'khong':1,'thi':1,'bi':1,'nhu':1,'nay':1,'do':1,'trong':1,'bao':1,'nhieu':1,'cac':1,'mot':1,'duoc':1,'tu':1,'den':1,'ve':1,'ra':1,'lam':1,'sao':1,'can':1,'phai':1,'neu':1,'hoac':1,'hay':1,'tai':1,'ma':1,'theo':1,'de':1,'nha':1,'em':1,'anh':1,'chi':1,'ban':1,'minh':1,'toi':1,'hoi':1,'xem':1,'kiem':1,'tra':1};
function _tokenizeLib(s) {
  return norm(s).replace(/[^a-z0-9/\-]+/g, ' ').trim().split(/\s+/).filter(function (w) {
    return w.length >= 2 && !_LIB_STOPWORDS[w];
  });
}
function _scoreLibMatch(rawQuery, primaryText, secondaryText) {
  var q = norm(rawQuery).replace(/[^a-z0-9/\-]+/g, ' ').trim();
  if (!q) return 1;
  var p = norm(primaryText), sec = norm(secondaryText), full = p + ' ' + sec;
  var score = 0;
  if (full.indexOf(q) >= 0) score += 20;
  var tokens = _tokenizeLib(rawQuery);
  if (!tokens.length) return full.indexOf(q) >= 0 ? 10 : 0;
  var matched = 0;
  for (var i = 0; i < tokens.length; i++) {
    var t = tokens[i];
    if (p.indexOf(t) >= 0) { score += 5; matched++; }
    else if (sec.indexOf(t) >= 0) { score += 3; matched++; }
    if (i + 1 < tokens.length) {
      var bg = t + ' ' + tokens[i + 1];
      if (p.indexOf(bg) >= 0) score += 8;
      else if (sec.indexOf(bg) >= 0) score += 5;
    }
  }
  if (matched === tokens.length && tokens.length >= 2) score += 6;
  return matched > 0 ? score : 0;
}
function searchCases(query, topic, limit) {
  var hasQ = !!String(query || '').trim();
  var scored = [];
  allCases().forEach(function (c) {
    if (topic && topic !== 'Tất cả' && c.topic !== topic) return;
    if (!hasQ) { scored.push({ row: c, score: 1 }); return; }
    var sc = _scoreLibMatch(query, c.topic + ' ' + c.title, c.checkpoints || '');
    if (sc > 0) scored.push({ row: c, score: sc });
  });
  scored.sort(function (a, b) { return b.score - a.score; });
  var rows = scored.map(function (x) { return x.row; });
  return { total: rows.length, rows: rows.slice(0, limit || 30) };
}
function searchLaws(query, topic) {
  var hasQ = !!String(query || '').trim();
  var scored = [];
  LAW_LIBRARY.forEach(function (l) {
    if (topic && topic !== 'Tất cả' && l.topic !== topic) return;
    if (!hasQ) { scored.push({ row: l, score: 1 }); return; }
    var sc = _scoreLibMatch(query, l.topic + ' ' + l.code + ' ' + l.title, l.note || '');
    if (sc > 0) scored.push({ row: l, score: sc });
  });
  scored.sort(function (a, b) { return b.score - a.score; });
  return scored.map(function (x) { return x.row; });
}

var PROCEDURES = [
['Doanh thu','Hiện hữu','Chọn mẫu hóa đơn bán hàng, đối chiếu hợp đồng, biên bản bàn giao, chứng từ vận chuyển và thu tiền'],
['Doanh thu','Đầy đủ','Rà soát hóa đơn xuất sau khóa sổ, hàng xuất chưa xuất hóa đơn, doanh thu chưa ghi nhận'],
['Doanh thu','Đúng kỳ','Kiểm tra cut-off 15 ngày trước/sau ngày kết thúc kỳ, hàng trả lại đầu kỳ sau'],
['Phải thu','Hiện hữu','Gửi thư xác nhận công nợ độc lập, kiểm tra thu tiền sau kỳ'],
['Phải thu','Đánh giá','Phân tích tuổi nợ, dự phòng nợ khó đòi, nợ quá hạn và khả năng thu hồi'],
['Tồn kho','Hiện hữu','Chứng kiến kiểm kê, kiểm tra đếm thử hai chiều sổ sách và thực tế'],
['Tồn kho','Đánh giá','Tính lại FIFO/bình quân, kiểm tra giá trị thuần có thể thực hiện được, hàng chậm luân chuyển'],
['Tồn kho','Đầy đủ','Kiểm tra hàng nhập chưa ghi sổ, hàng gửi bán, hàng giữ hộ bên thứ ba'],
['TSCĐ','Hiện hữu','Kiểm kê tài sản, đối chiếu mã tài sản, giấy tờ sở hữu'],
['TSCĐ','Đánh giá','Tính lại khấu hao, kiểm tra thời gian sử dụng, tài sản không sử dụng, giảm giá trị'],
['Phải trả','Đầy đủ','Tìm nợ chưa ghi sổ: hóa đơn nhận sau kỳ, thanh toán sau kỳ, biên bản nhận hàng chưa có hóa đơn'],
['Phải trả','Hiện hữu','Xác nhận nhà cung cấp, đối chiếu sao kê và thanh toán sau kỳ'],
['Tiền','Hiện hữu','Xác nhận ngân hàng độc lập, kiểm kê quỹ đột xuất, đối chiếu sổ phụ'],
['Vay','Đầy đủ và trình bày','Đọc hợp đồng vay, điều khoản vi phạm cam kết, phân loại ngắn/dài hạn, lãi dự trả'],
['Chi phí','Hiện hữu','Chọn mẫu chi phí lớn, đối chiếu hợp đồng, nghiệm thu, hóa đơn, thanh toán'],
['Chi phí','Đúng kỳ','Rà soát chi phí trả trước, chi phí dồn tích, hóa đơn về sau kỳ'],
['Thuế GTGT','Tuân thủ','Đối chiếu tờ khai, bảng kê mua vào bán ra, sổ cái TK 133/3331, hóa đơn rủi ro'],
['Thuế TNDN','Tuân thủ','Rà soát chi phí không được trừ, thu nhập khác, chuyển lỗ, ưu đãi thuế suất'],
['Thuế TNCN','Tuân thủ','Đối chiếu bảng lương, khấu trừ, giảm trừ gia cảnh, quyết toán, người phụ thuộc'],
['Lương','Hiện hữu','Đối chiếu bảng lương với hợp đồng, chấm công, BHXH, chi trả qua ngân hàng, nhân viên ma'],
['Giá vốn','Đánh giá','Phân tích biên lợi nhuận gộp theo sản phẩm/tháng, biến động bất thường'],
['Bút toán nhật ký','Gian lận','Lọc bút toán cuối kỳ, cuối tuần, số tròn, tài khoản đối ứng lạ, người lập bất thường'],
['Bên liên quan','Trình bày','Rà soát danh sách bên liên quan, giao dịch giá bất thường, công bố thông tin'],
['Hoạt động liên tục','Đánh giá','Phân tích dòng tiền, nợ đến hạn, lỗ lũy kế, kế hoạch của ban giám đốc'],
['Kiểm soát nội bộ','Thiết kế','Walkthrough quy trình mua hàng, bán hàng, thanh toán, phân quyền hệ thống'],
['Kiểm soát nội bộ','Vận hành','Kiểm tra mẫu phê duyệt, tách nhiệm vụ, thay đổi thông tin nhà cung cấp'],
['Sự kiện sau kỳ','Trình bày','Đọc biên bản họp, kiện tụng, thanh toán lớn sau kỳ đến ngày báo cáo kiểm toán'],
['Dự phòng','Đánh giá','Kiểm tra giả định, dữ liệu quá khứ, sự kiện sau kỳ, tính lại dự phòng']
].map(function (r) { return { area: r[0], assertion: r[1], procedure: r[2] }; });

// AP02 · Same rounding boundary as the gross purchase journal.
function calcVat(amountIncl, ratePercent) {
  if(!validCalc(amountIncl)||!Number.isSafeInteger(Number(amountIncl))||!validCalc(ratePercent))
    return {error:'Kiểm tra số tiền nguyên VND và thuế suất.'};
  var a = Number(amountIncl) || 0; if (a < 0 || !(Number(ratePercent) >= 0 && Number(ratePercent) <= 100)) return { error: 'Số tiền và thuế suất GTGT (0-100%) không hợp lệ' }; var r = (Number(ratePercent) || 0) / 100;
  var net = r === 0 ? a : (a * 100) / (100 + Number(ratePercent));
  return { net: Math.round(net), vat: a - Math.round(net), gross: a, rate: Number(ratePercent) || 0 };
}
function citRate(prevYearRevenue, taxYear) {
  var rev = Number(prevYearRevenue) || 0;
  var yr = taxYear === undefined || taxYear === null || taxYear === '' ? 2026 : Number(taxYear);
  if (prevYearRevenue !== undefined && prevYearRevenue !== null && prevYearRevenue !== '' && rev >= 0 && rev <= 1000000000 && yr >= 2026) return 0;
  if (rev > 0 && rev <= 3000000000) return 15;
  if (rev > 3000000000 && rev <= 50000000000) return 17;
  return 20;
}
function calcCit(taxableIncome, prevYearRevenue, taxYear, currentYearRevenue) {
  var yr = (taxYear === undefined || taxYear === null || taxYear === '') ? 2026 : Number(taxYear);
  var hasCur = currentYearRevenue !== undefined && currentYearRevenue !== null && currentYearRevenue !== '';
  var curRev = hasCur ? Number(currentYearRevenue) : null;
  if(![taxableIncome,prevYearRevenue,currentYearRevenue].every((x,i)=>i>0&&(x==null||x==='')||/^\d+$/.test(String(x))&&Number.isSafeInteger(+x))||!Number.isInteger(yr))return {error:'Kiểm tra số tiền nguyên không âm và năm tính thuế.'};
  var rate = citRate(prevYearRevenue, yr);
  var before = Math.round(Math.max(0, Number(taxableIncome) || 0) * rate / 100);
  var hasRevFor30 = hasCur && String(currentYearRevenue).trim()!=='';
  var elig30 = (yr === 2026 || yr === 2027) && hasRevFor30 && Number.isFinite(curRev) && curRev > 0 && curRev <= 10000000000 && rate > 0 && before > 0;
  var red30 = elig30 ? Math.round(before * 0.30) : 0;
  var after = before - red30;
  return {
    rate: rate, taxBeforeReduction: before, reduction30: red30, tax: after, isNd398Eligible: elig30,
    basis: elig30
      ? 'Nghị định 398/2026/NĐ-CP (Điều 3, hiệu lực 29/10/2026) — giảm 30% TNDN kỳ 2026–2027 cho DT ≤ 10 tỷ đồng; Luật TNDN 67/2025/QH15'
      : 'Luật TNDN 67/2025/QH15 Điều 10 (kèm NĐ 141/2026 miễn 0% nếu DT năm trước ≤ 1 tỷ)'
  };
}
function validCalc(x){
  return (typeof x==='number'||typeof x==='string'&&/^[+-]?\d+(?:\.\d+)?$/.test(x.trim()))&&Number.isFinite(Number(x));
}
function calcPit2026(monthlyIncome, dependents, insurance) {
  if(![monthlyIncome,dependents,insurance].every(validCalc))return {error:'Kiểm tra dữ liệu số và các trường bắt buộc.'};

  if ((Number(monthlyIncome)||0) < 0 || (Number(insurance)||0) < 0 || !Number.isInteger(Number(dependents)||0) || (Number(dependents)||0) < 0) return { error: 'Thu nhập, bảo hiểm và số người phụ thuộc (số nguyên >= 0) không hợp lệ' };
  var taxable = Math.max(0, (Number(monthlyIncome) || 0) - (Number(insurance) || 0) - 15500000 - 6200000 * (Number(dependents) || 0));
  var brackets = [[10000000, 0.05], [30000000, 0.10], [60000000, 0.20], [100000000, 0.30], [Infinity, 0.35]];
  var tax = 0; var prev = 0;
  for (var i = 0; i < brackets.length; i++) {
    var cap = brackets[i][0]; var rate = brackets[i][1];
    if (taxable > prev) tax += (Math.min(taxable, cap) - prev) * rate;
    prev = cap;
  }
  return { taxable: taxable, tax: Math.round(tax), basis: 'Luật TNCN 109/2025/QH15, biểu 5 bậc, giảm trừ 15,5 triệu và 6,2 triệu/người phụ thuộc, áp dụng kỳ tính thuế 2026' };
}
function beUnitsExact(f,p,v) {
  // Compare in integer decimal units to avoid a spurious extra unit at an exact boundary.
  const parts=[f,p,v].map(n=>Number(n).toString().split('e')).map(([str,e])=>{
    const [whole,frac='']=str.split('.');
    return {n:BigInt(whole+frac),scale:frac.length-Number(e||0)};
  });
  const scale=Math.max(...parts.map(x=>x.scale));
  const [cost,price,variable]=parts.map(x=>x.n*10n**BigInt(scale-x.scale));
  return Number((cost+price-variable-1n)/(price-variable));
}
function calcBreakEven(fixedCost, price, variableCost) {
  if(![fixedCost,price,variableCost].every(validCalc))return {error:'Kiểm tra dữ liệu số và các trường bắt buộc.'};

  if ((Number(fixedCost)||0) < 0 || (Number(price)||0) < 0 || (Number(variableCost)||0) < 0) return { error: 'Định phí, giá bán, biến phí không được âm' };
  var margin = (Number(price) || 0) - (Number(variableCost) || 0);
  if (margin <= 0) return { error: 'Giá bán phải lớn hơn biến phí đơn vị' };
  var units = beUnitsExact(fixedCost,price,variableCost);
  return { units: units, revenue: units * (Number(price) || 0), marginPerUnit: margin };
}
function calcFifo(layers, outQty) {
  if(![outQty].every(validCalc)||!Array.isArray(layers)||layers.some(l=>!Array.isArray(l)||l.length!==2||!validCalc(l[0])||!validCalc(l[1])))return {error:'Kiểm tra dữ liệu số và các trường bắt buộc.'};

  var remain = Number(outQty) || 0; if (remain < 0 || !Array.isArray(layers) || layers.some(function(l){return (Number(l[0])||0)<0||(Number(l[1])||0)<0;})) return { error: 'Số lượng xuất và lớp tồn kho không được âm' }; var cost = 0; var left = [];
  var totalQty = layers.reduce(function (s, l) { return s + (Number(l[0]) || 0); }, 0);
  const tolerance = Number.EPSILON*Math.max(remain,totalQty)*Math.max(1,layers.length);
  if (remain > totalQty+tolerance) return { error: 'Số lượng xuất vượt tồn kho' };
  layers.forEach(function (l) {
    var q = Number(l[0]) || 0; var p = Number(l[1]) || 0;
    var take = Math.min(q, remain);
    cost += take * p; remain -= take;
    if (q - take > Number.EPSILON*q*Math.max(1,layers.length)) left.push([q - take, p]);
  });
  var remainValue = left.reduce(function (s, l) { return s + l[0] * l[1]; }, 0);
  return { cost: cost, remainLayers: left, remainValue: remainValue };
}
function calcMateriality(revenue, profitBeforeTax, totalAssets) {
  if(![revenue,profitBeforeTax,totalAssets].every(validCalc)||revenue<0||totalAssets<0)return {error:'Kiểm tra dữ liệu số và các trường bắt buộc.'};

  return {
    byRevenue: [Math.round((Number(revenue) || 0) * 0.005), Math.round((Number(revenue) || 0) * 0.01)],
    byProfit: [Math.round(Math.abs(Number(profitBeforeTax) || 0) * 0.05), Math.round(Math.abs(Number(profitBeforeTax) || 0) * 0.10)],
    byAssets: [Math.round((Number(totalAssets) || 0) * 0.005), Math.round((Number(totalAssets) || 0) * 0.01)],
    note: 'Khoảng tham chiếu thực hành kiểm toán, kiểm toán viên phải chọn tiêu chí theo bản chất doanh nghiệp và ghi rõ lý do'
  };
}
function calcDepreciation(cost, salvage, years) {
  if(![cost,salvage,years].every(validCalc))return {error:'Kiểm tra dữ liệu số và các trường bắt buộc.'};

  var y = Number(years) || 0;
  if (y <= 0) return { error: 'Thời gian khấu hao phải lớn hơn 0' }; if (!((Number(cost)||0)>0) || (Number(salvage)||0)<0 || (Number(salvage)||0)>(Number(cost)||0)) return { error: 'Nguyên giá phải > 0 và giá trị thanh lý từ 0 đến nguyên giá' };
  var annual = ((Number(cost) || 0) - (Number(salvage) || 0)) / y;
  return { annual: Math.round(annual), monthly: Math.round(annual / 12) };
}
function calcLatePayment(taxAmount, days) {
  if(![taxAmount,days].every(validCalc))return {error:'Kiểm tra dữ liệu số và các trường bắt buộc.'};
 if ((Number(taxAmount)||0)<0 || !Number.isInteger(Number(days)||0) || (Number(days)||0)<0) return { error: 'Số thuế và số ngày chậm nộp (số nguyên >= 0) không hợp lệ' };
  return { amount: Math.round(Number(taxAmount) * 3 * Number(days) / 10000), ratePerDay: '0,03%/ngày', basis: 'Luật Quản lý thuế 38/2019/QH14' };
}

function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'); }
function fmt(n) { return (Number(n) || 0).toLocaleString('vi-VN').replace(/,/g, '.') + 'đ'; }
function parseMoney(s) { return AuditInput.decimal(s); }

function buildLibraryUI() {
  var sheet = document.getElementById('expertSheet');
  if (!sheet || document.getElementById('expertLib')) return false;
  var body = sheet.querySelector('.expert-body');
  if (!body) return false;
  var topics = ['Tất cả'].concat(Object.keys(CASE_BASES));
  var lawTopics = ['Tất cả'];
  LAW_LIBRARY.forEach(function (l) { if (lawTopics.indexOf(l.topic) < 0) lawTopics.push(l.topic); });
  var areas = ['Tất cả'];
  PROCEDURES.forEach(function (p) { if (areas.indexOf(p.area) < 0) areas.push(p.area); });

  var sec = document.createElement('div');
  sec.id = 'expertLib';
  sec.innerHTML =
    '<details class="expert-collapse"><summary>🏛️ Thư Viện Nghiệp Vụ Chuyên Sâu</summary>' +
    '<div class="expert-sub">Kho tình huống tổ hợp từ 96 tình huống gốc × thanh toán × hồ sơ × thời điểm. Văn bản cập nhật tra cứu tới ' + LAW_UPDATED + ', luôn đối chiếu bản hợp nhất chính thức trước khi kết luận.</div>' +
    '<div class="lib-tabs">' +
    '<button data-libtab="cases" class="lib-tab active">📚 Tình huống (' + allCases().length.toLocaleString('vi-VN') + ')</button>' +
    '<button data-libtab="laws" class="lib-tab">⚖️ Văn bản (' + LAW_LIBRARY.length + ')</button>' +
    '<button data-libtab="calc" class="lib-tab">🧮 Máy tính</button>' +
    '<button data-libtab="proc" class="lib-tab">🔎 Thủ tục kiểm toán</button></div>' +

    '<div class="lib-panel" data-libpanel="cases">' +
    '<div class="lib-row"><input id="libCaseQ" placeholder="Tìm tình huống: hóa đơn, tồn kho, gian lận..."><select id="libCaseTopic">' +
    topics.map(function (t) { return '<option>' + esc(t) + '</option>'; }).join('') + '</select></div>' +
    '<div id="libCaseCount" class="expert-sub"></div><div id="libCaseList" class="expert-cases"></div></div>' +

    '<div class="lib-panel" data-libpanel="laws" style="display:none">' +
    '<div class="lib-row"><input id="libLawQ" placeholder="Tìm số hiệu, tên văn bản..."><select id="libLawTopic">' +
    lawTopics.map(function (t) { return '<option>' + esc(t) + '</option>'; }).join('') + '</select></div>' +
    '<button type="button" id="apLawCheck">Kiểm tra 3 nguồn Chính phủ</button><p id="apLawStatus" role="status"></p><small>So tiêu đề, ngày hiệu lực và liên kết PDF với mốc đầu tiên. Có thể dùng dữ liệu đệm 6 giờ. Cần kiểm tra sửa đổi và điều khoản chuyển tiếp riêng.</small>'+
    '<div id="libLawList"></div></div>' +

    '<div class="lib-panel" data-libpanel="calc" style="display:none">' +
    '<div class="lib-calc"><b>Tách thuế GTGT</b><div class="lib-row"><input id="cVatAmt" inputmode="numeric" placeholder="Tổng tiền gồm GTGT"><input id="cVatRate" inputmode="numeric" placeholder="Thuế suất % (10)"></div><button id="cVatBtn">Tính</button><div id="cVatOut" class="lib-out"></div></div>' +
    '<div class="lib-calc"><b>Thuế TNDN tạm tính</b><div class="lib-row"><input id="cCitTaxable" inputmode="numeric" placeholder="Thu nhập tính thuế"><input id="cCitRev" inputmode="numeric" placeholder="Doanh thu năm trước liền kề"></div><div class="lib-row"><input id="cCitCurrent" inputmode="numeric" placeholder="Doanh thu cả năm tính thuế"><select id="cCitYear" aria-label="Năm tính thuế"><option>2026</option><option>2027</option></select></div><button id="cCitBtn">Tính</button><div id="cCitOut" class="lib-out"></div></div>' +
    '<div class="lib-calc"><b>Thuế TNCN lương 2026 (5 bậc)</b><div class="lib-row"><input id="cPitIncome" inputmode="numeric" placeholder="Thu nhập tháng"><input id="cPitDep" inputmode="numeric" placeholder="Số người phụ thuộc"><input id="cPitIns" inputmode="numeric" placeholder="BHXH/BHYT/BHTN"></div><button id="cPitBtn">Tính</button><div id="cPitOut" class="lib-out"></div></div>' +
    '<div class="lib-calc"><b>Điểm hòa vốn</b><div class="lib-row"><input id="cBeFixed" inputmode="numeric" placeholder="Định phí"><input id="cBePrice" inputmode="numeric" placeholder="Giá bán"><input id="cBeVar" inputmode="numeric" placeholder="Biến phí/đơn vị"></div><button id="cBeBtn">Tính</button><div id="cBeOut" class="lib-out"></div></div>' +
    '<div class="lib-calc"><b>Xuất kho FIFO</b><div class="lib-row"><input id="cFifoLayers" placeholder="Lớp tồn: 100x50000, 50x60000"><input id="cFifoOut" inputmode="numeric" placeholder="Số lượng xuất"></div><button id="cFifoBtn">Tính</button><div id="cFifoOutBox" class="lib-out"></div></div>' +
    '<div class="lib-calc"><b>Mức trọng yếu tham chiếu</b><div class="lib-row"><input id="cMatRev" inputmode="numeric" placeholder="Doanh thu"><input id="cMatProfit" inputmode="numeric" placeholder="Lợi nhuận trước thuế"><input id="cMatAssets" inputmode="numeric" placeholder="Tổng tài sản"></div><button id="cMatBtn">Tính</button><div id="cMatOut" class="lib-out"></div></div>' +
    '<div class="lib-calc"><b>Khấu hao đường thẳng + Tiền chậm nộp thuế</b><div class="lib-row"><input id="cDepCost" inputmode="numeric" placeholder="Nguyên giá"><input id="cDepYears" inputmode="numeric" placeholder="Số năm"><input id="cLateTax" inputmode="numeric" placeholder="Tiền thuế chậm nộp"><input id="cLateDays" inputmode="numeric" placeholder="Số ngày chậm"></div><button id="cDepBtn">Tính</button><div id="cDepOut" class="lib-out"></div></div>' +
    '</div>' +

    '<div class="lib-panel" data-libpanel="proc" style="display:none">' +
    '<div class="lib-row"><select id="libProcArea">' + areas.map(function (a) { return '<option>' + esc(a) + '</option>'; }).join('') + '</select></div>' +
    '<div id="libProcList"></div></div></details>';

  body.appendChild(sec);

  const lawStatus=document.getElementById('apLawStatus');
  let checking=false,lastCheck=0;
  async function watch(){
    if(checking||Date.now()-lastCheck<15000)return;
    checking=true;lastCheck=Date.now();lawChecks.clear();
    lawStatus.textContent='Đang đối chiếu ba trang văn bản…';
    try{
      const out=await global.cloudApiFetch('/api/legal/watch',{timeoutMs:12000});
      const lines=LAW_LIBRARY.filter(l=>l.url).map(l=>{
        const row=out.rows.find(x=>x.code===l.code&&x.url===l.url);
        const key='ap:law:baseline:'+l.code;
        if(!row?.read||!row.fingerprint)return l.code+' · Chưa đọc được nguồn';
        const remember=status=>{
          lawChecks.set(l.code,{status,at:new Date(out.checkedAt).getTime()});
          return l.code+' · '+status;
        };
        if(row.effective!==l.effective)return remember('Ngày hiệu lực khác thư viện. Kiểm tra lại.');
        const old=localStorage.getItem(key);
        if(!old)localStorage.setItem(key,row.fingerprint);
        if(old&&old!==row.fingerprint)return remember('Thông tin trang đã đổi. Mở bản gốc để kiểm tra.');
        return remember(old?'Chưa thấy thay đổi thông tin trang':'Đã lưu mốc so sánh đầu tiên');
      });
      lawStatus.textContent=new Date(out.checkedAt).toLocaleString('vi-VN')+' · '+lines.join(' • ');
    }catch{lawStatus.textContent='Chưa kiểm tra trực tuyến. Xem bản gốc bên dưới và kiểm tra kết nối Cloud.';}
    finally{checking=false;}
  }
  document.getElementById('apLawCheck').onclick=watch;
  sec.querySelectorAll('[data-libtab]').forEach(function (b) {
    b.onclick = function () {
      sec.querySelectorAll('.lib-tab').forEach(function (x) { x.classList.remove('active'); });
      b.classList.add('active');
      if(b.getAttribute('data-libtab')==='laws')watch();
      sec.querySelectorAll('[data-libpanel]').forEach(function (p) {
        p.style.display = p.getAttribute('data-libpanel') === b.getAttribute('data-libtab') ? '' : 'none';
      });
    };
  });

  function renderCases() {
    var q = document.getElementById('libCaseQ').value;
    var topic = document.getElementById('libCaseTopic').value;
    var r = searchCases(q, topic, 30);
    document.getElementById('libCaseCount').textContent = 'Tìm thấy ' + r.total.toLocaleString('vi-VN') + ' tình huống, hiện 30 đầu tiên. Bấm để nạp vào ô câu hỏi rồi chạy Hội Đồng 8 AI.';
    var list = document.getElementById('libCaseList');
    list.innerHTML = r.rows.map(function (c) {
      return '<button class="expert-case" data-caseid="' + c.id + '"><b>' + esc(c.topic) + '</b> — ' + esc(c.title) + '<br><small>' + esc(c.prompt.split('. Bối cảnh: ')[1].split('. Điểm kiểm tra')[0]) + '</small></button>';
    }).join('') || '<div class="expert-sub">Không có tình huống khớp.</div>';
    list.querySelectorAll('[data-caseid]').forEach(function (btn) {
      btn.onclick = function () {
        var c = allCases().filter(function (x) { return x.id === btn.getAttribute('data-caseid'); })[0];
        if (c) {
          document.getElementById('expertQuestion').value = c.prompt;
          body.scrollTop = 0;
        }
      };
    });
  }
  document.getElementById('libCaseQ').addEventListener('input', renderCases);
  document.getElementById('libCaseTopic').addEventListener('change', renderCases);
  renderCases();

  function renderLaws() {
    var rows = searchLaws(document.getElementById('libLawQ').value, document.getElementById('libLawTopic').value);
    document.getElementById('libLawList').innerHTML = rows.map(function (l) {
      return '<div class="lib-law"><b>' + esc(l.code) + '</b> — ' + esc(l.title) +
        '<div class="expert-sub">' + esc(l.topic) + ' • Hiệu lực: ' + esc(l.effective) + '</div>' +
        (l.url?'<a target="_blank" rel="noopener noreferrer" href="'+esc(l.url)+'">Bản gốc Chính phủ</a>':'')+
        (l.expires?'<div>Hết mốc áp dụng theo thư viện '+esc(l.expires)+'</div>':'')+
        '<div class="lib-note">' + esc(l.note) + '</div>' +
        '<div class="expert-actions"><button data-lawcopy="' + esc(l.code) + '">Sao chép số hiệu</button>' +
        '<button data-lawweb="' + esc(l.code + ' ' + l.title) + '">Tra cứu bản mới</button></div></div>';
    }).join('') || '<div class="expert-sub">Không có văn bản khớp.</div>';
    sec.querySelectorAll('[data-lawcopy]').forEach(function (b) {
      b.onclick = function () { if (navigator.clipboard) navigator.clipboard.writeText(b.getAttribute('data-lawcopy')); b.textContent = 'Đã sao chép ✓'; };
    });
    sec.querySelectorAll('[data-lawweb]').forEach(function (b) {
      b.onclick = function () { global.open('https://www.google.com/search?q=' + encodeURIComponent(b.getAttribute('data-lawweb') + ' văn bản hợp nhất vbpl.vn'), '_blank'); };
    });
  }
  document.getElementById('libLawQ').addEventListener('input', renderLaws);
  document.getElementById('libLawTopic').addEventListener('change', renderLaws);
  renderLaws();

  function renderProc() {
    var area = document.getElementById('libProcArea').value;
    var rows = PROCEDURES.filter(function (p) { return area === 'Tất cả' || p.area === area; });
    document.getElementById('libProcList').innerHTML = rows.map(function (p) {
      return '<button class="expert-case" data-proc="' + esc(p.area + ' — ' + p.assertion + ': ' + p.procedure) + '"><b>' + esc(p.area) + '</b> • ' + esc(p.assertion) + '<br><small>' + esc(p.procedure) + '</small></button>';
    }).join('');
    sec.querySelectorAll('[data-proc]').forEach(function (b) {
      b.onclick = function () {
        document.getElementById('expertQuestion').value = 'Xây dựng chương trình kiểm toán chi tiết cho thủ tục sau, gồm mục tiêu, chọn mẫu, bằng chứng, tiêu chí sai sót và kết luận: ' + b.getAttribute('data-proc');
        body.scrollTop = 0;
      };
    });
  }
  document.getElementById('libProcArea').addEventListener('change', renderProc);
  renderProc();

  function val(id) { return parseMoney(document.getElementById(id).value); }
  function integerVnd(id){
    const raw=document.getElementById(id).value.trim();
    if(!raw)return null;
    const n=AuditInput.vnd(raw);
    return n>=0?n:NaN;
  }
  document.getElementById('cVatBtn').onclick = function () {
    const amt=integerVnd('cVatAmt'),rate=document.getElementById('cVatRate').value.trim().replace(',','.');
    const out=document.getElementById('cVatOut');
    if(!Number.isSafeInteger(amt)||!/^\d{1,3}(?:\.\d{1,2})?$/.test(rate)||+rate>100){out.textContent='Kiểm tra tổng tiền và thuế suất từ 0 đến 100%.';return;}
    const r=calcVat(amt,+rate);
    out.textContent='Chưa GTGT '+fmt(r.net)+' • GTGT '+r.rate+'% · '+fmt(r.vat);
  };
  document.getElementById('cCitBtn').onclick = function () {
    const income=integerVnd('cCitTaxable'),prev=integerVnd('cCitRev'),cur=integerVnd('cCitCurrent');
    const out=document.getElementById('cCitOut');
    if(income===null||prev===null){out.textContent='Cần thu nhập tính thuế và doanh thu năm trước.';return;}
    const r=calcCit(income,prev,document.getElementById('cCitYear').value,cur);
    if(r.error){out.textContent=r.error;return;}
    out.textContent='Thuế suất tham khảo '+r.rate+'% • Trước giảm '+fmt(r.taxBeforeReduction)+(cur===null?' • Chưa xét giảm 30% do thiếu doanh thu năm tính thuế.':r.isNd398Eligible?' • Nếu đủ điều kiện giảm '+fmt(r.reduction30)+' còn '+fmt(r.tax):' • Chưa tính giảm 30%.')+' • '+r.basis+' • Kiểm tra doanh thu hợp nhất và điều kiện riêng trước khi kê khai.';
  };
  document.getElementById('cPitBtn').onclick = function () {
    var r = calcPit2026(val('cPitIncome'), val('cPitDep'), val('cPitIns'));
    if(r.error)return document.getElementById('cPitOut').textContent=r.error;
    document.getElementById('cPitOut').textContent = 'Thu nhập tính thuế: ' + fmt(r.taxable) + ' • Thuế TNCN: ' + fmt(r.tax) + ' • ' + r.basis;
  };
  document.getElementById('cBeBtn').onclick = function () {
    var r = calcBreakEven(val('cBeFixed'), val('cBePrice'), val('cBeVar'));
    document.getElementById('cBeOut').textContent = r.error || ('Hòa vốn: ' + r.units.toLocaleString('vi-VN') + ' đơn vị • Doanh thu hòa vốn: ' + fmt(r.revenue));
  };
  document.getElementById('cFifoBtn').onclick = function () {
    var layers = document.getElementById('cFifoLayers').value.split(',').map(function (s) {
      var p = s.trim().split(/[xX*]/); return p.length===2?[parseMoney(p[0]), parseMoney(p[1])]:null;
    });
    var r = calcFifo(layers, val('cFifoOut'));
    document.getElementById('cFifoOutBox').textContent = r.error || ('Giá vốn xuất: ' + fmt(r.cost) + ' • Tồn còn: ' + r.remainLayers.map(function (l) { return l[0] + ' x ' + fmt(l[1]); }).join(', ') + ' = ' + fmt(r.remainValue));
  };
  document.getElementById('cMatBtn').onclick = function () {
    var r = calcMateriality(val('cMatRev'), val('cMatProfit'), val('cMatAssets'));
    if(r.error)return document.getElementById('cMatOut').textContent=r.error;
    document.getElementById('cMatOut').textContent = 'Theo doanh thu: ' + fmt(r.byRevenue[0]) + ' – ' + fmt(r.byRevenue[1]) + ' • Theo lợi nhuận: ' + fmt(r.byProfit[0]) + ' – ' + fmt(r.byProfit[1]) + ' • Theo tài sản: ' + fmt(r.byAssets[0]) + ' – ' + fmt(r.byAssets[1]) + '. ' + r.note;
  };
  document.getElementById('cDepBtn').onclick = function () {
    var d = calcDepreciation(val('cDepCost'), 0, val('cDepYears'));
    var l = calcLatePayment(val('cLateTax'), val('cLateDays'));
    document.getElementById('cDepOut').textContent = (d.error || ('Khấu hao: ' + fmt(d.annual) + '/năm, ' + fmt(d.monthly) + '/tháng')) + ' • Chậm nộp: ' + (l.error || (fmt(l.amount) + ' (' + l.ratePerDay + ')'));
  };
  return true;
}

if (typeof document !== 'undefined') {
  var tries = 0;
  var timer = setInterval(function () {
    tries++;
    if (buildLibraryUI() || tries > 40) clearInterval(timer);
  }, 300);
}

global.AuditProLibrary = {
  lawStatusFor, LAW_LIBRARY: LAW_LIBRARY, LAW_UPDATED: LAW_UPDATED, CASE_BASES: CASE_BASES,
  allCases: allCases, searchCases: searchCases, searchLaws: searchLaws,
  PROCEDURES: PROCEDURES, calcVat: calcVat, calcCit: calcCit, citRate: citRate,
  calcPit2026: calcPit2026, calcBreakEven: calcBreakEven, calcFifo: calcFifo,
  calcMateriality: calcMateriality, calcDepreciation: calcDepreciation, calcLatePayment: calcLatePayment
};
if (typeof module !== 'undefined' && module.exports) module.exports = global.AuditProLibrary;
})(typeof window !== 'undefined' ? window : globalThis);
