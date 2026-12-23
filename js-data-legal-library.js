
    // ==================== v6.6: THƯ VIỆN PHÁP LÝ & CHUẨN MỰC (DỮ LIỆU XÁC MINH 2026) ====================
    const DEFAULT_LEGAL_LIBRARY = [
      {
        id: 'lib_32_2024_qh15',
        code: '32/2024/QH15',
        title: 'Luật Các tổ chức tín dụng 2024',
        issuer: 'Quốc hội',
        effective: '01/07/2024',
        status: 'Còn hiệu lực',
        url: 'https://vanban.chinhphu.vn/?pageid=27160&docid=211190',
        notes: 'Khung pháp lý gốc cho ngân hàng và công ty tài chính; kiểm tra thêm các luật sửa đổi bổ sung (43/2024/QH15, 96/2025/QH15, 142/2025/QH15, 23/2026/QH16).'
      },
      {
        id: 'lib_91_2025_qh15',
        code: '91/2025/QH15',
        title: 'Luật Bảo vệ dữ liệu cá nhân',
        issuer: 'Quốc hội',
        effective: '01/01/2026',
        status: 'Còn hiệu lực',
        url: 'https://chinhphu.vn/?pageid=27160&docid=214590&classid=1&typegroupid=3',
        notes: 'Quy định quyền dữ liệu cá nhân, đồng thuận xử lý dữ liệu và nghĩa vụ bảo mật — căn cứ quan trọng khi kiểm toán dữ liệu khách hàng & sử dụng AI.'
      },
      {
        id: 'lib_31_2024_nhnn',
        code: '31/2024/TT-NHNN',
        title: 'Phân loại tài sản có trong hoạt động của NHTM, TCTD phi ngân hàng',
        issuer: 'Ngân hàng Nhà nước',
        effective: '01/07/2024',
        status: 'Còn hiệu lực',
        url: 'https://vanban.chinhphu.vn/?pageid=27160&docid=210625',
        notes: 'Nguyên tắc tự phân loại nợ nhóm 1–5 và đồng nhất nhóm nợ rủi ro cao nhất của khách hàng (sửa đổi bởi 37/2025/TT-NHNN).'
      },
      {
        id: 'lib_12_2024_nhnn',
        code: '12/2024/TT-NHNN',
        title: 'Sửa đổi Thông tư 39/2016/TT-NHNN về hoạt động cho vay',
        issuer: 'Ngân hàng Nhà nước',
        effective: '01/07/2024',
        status: 'Còn hiệu lực',
        url: 'https://congbao.chinhphu.vn/van-ban/thong-tu-so-12-2024-tt-nhnn-42150/50658.htm',
        notes: 'Quy định hồ sơ vay vốn, kiểm tra sử dụng tiền vay (bao gồm khoản vay giá trị nhỏ), lưu trữ hồ sơ và giới hạn cho vay.'
      },
      {
        id: 'lib_18_2019_nhnn',
        code: '18/2019/TT-NHNN (sửa đổi 43/2016)',
        title: 'Cho vay tiêu dùng của công ty tài chính',
        issuer: 'Ngân hàng Nhà nước',
        effective: '01/01/2020 (trần 30% từ 01/01/2024)',
        status: 'Còn hiệu lực',
        url: 'https://vanban.chinhphu.vn/?pageid=27160&docid=199410',
        notes: 'Quản lý tách bạch giải ngân trực tiếp, biện pháp đôn đốc thu hồi nợ, xử lý khiếu nại và tỷ lệ tối đa giải ngân tiền mặt trực tiếp 30%.'
      },
      {
        id: 'lib_13_2018_nhnn',
        code: '13/2018/TT-NHNN',
        title: 'Hệ thống kiểm soát nội bộ của TCTD & chi nhánh NHNNg',
        issuer: 'Ngân hàng Nhà nước',
        effective: '01/01/2019',
        status: 'Tham chiếu chính',
        url: 'https://vanban.chinhphu.vn/default.aspx?pageid=27160&docid=194140',
        notes: 'Mô hình 3 tuyến phòng vệ, quản lý rủi ro trọng yếu, báo cáo kiểm soát nội bộ và giám sát kiểm toán nội bộ. Cần đối chiếu quy định mới áp dụng từ 01/07/2026.'
      },
      {
        id: 'lib_14_2022_qh15',
        code: '14/2022/QH15',
        title: 'Luật Phòng, chống rửa tiền 2022',
        issuer: 'Quốc hội',
        effective: '01/03/2023',
        status: 'Còn hiệu lực',
        url: 'https://chinhphu.vn/?docid=207710&pageid=27160',
        notes: 'Nhận biết khách hàng (KYC), đánh giá rủi ro rửa tiền định kỳ, chủ sở hữu hưởng lợi và báo cáo giao dịch giá trị lớn/đáng ngờ.'
      },
      {
        id: 'lib_05_2019_ndcp',
        code: '05/2019/NĐ-CP & 08/2021/TT-BTC',
        title: 'Quy định về Kiểm toán nội bộ tại doanh nghiệp Việt Nam',
        issuer: 'Chính phủ / Bộ Tài chính',
        effective: '01/04/2019',
        status: 'Còn hiệu lực',
        url: 'https://luyenthicia.com/nghi-dinh-05-kiem-toan-noi-bo',
        notes: 'Nền tảng pháp lý về tổ chức bộ máy, tính độc lập, quy chế và chuẩn mực đạo đức của kiểm toán nội bộ tại doanh nghiệp niêm yết & tập đoàn.'
      },
      {
        id: 'lib_90_2026_ttbtc',
        code: '90/2026/TT-BTC',
        title: 'Thông tư quy định về đăng ký thuế (thay thế TT 86/2024/TT-BTC)',
        issuer: 'Bộ Tài chính',
        effective: '01/07/2026',
        status: 'Còn hiệu lực',
        url: 'https://phapluat.gov.vn/legal-documents/0bc29250-7e6a-11f1-aa75-4d9976596c61',
        notes: 'Ban hành 30/06/2026 (hiệu lực 01/07/2026); hướng dẫn Luật Quản lý thuế 108/2025/QH15 & NĐ 252/2026/NĐ-CP. Thay thế hoàn toàn TT 86/2024/TT-BTC và bãi bỏ Điều 10 TT 40/2025/TT-BTC. Điểm đối chiếu kiểm toán/kế toán trọng yếu: (1) MST 10 số cho đơn vị độc lập, NCCNN và MST nộp thay riêng của chủ quản nền tảng TMĐT/kinh tế số; MST 13 số (có dấu gạch ngang) cho đơn vị phụ thuộc & đối tượng nộp thay; (2) Dùng Số định danh cá nhân (VNeID) làm MST cho cá nhân, hộ gia đình, hộ kinh doanh; (3) Bổ sung đối tượng Thuế tối thiểu toàn cầu & cá nhân không cư trú trên nền tảng TMĐT; (4) Trả kết quả điện tử trong 02 ngày làm việc (không đổi GCN) / 03 ngày làm việc (cấp mới/đổi GCN); (5) Rủi ro Trạng thái 09 (chờ xác minh địa chỉ trụ sở) — quá 05 ngày làm việc không kê khai/phản hồi có thể bị khóa MST; (6) Chấm dứt MST đơn vị phụ thuộc phải hoàn thành nghĩa vụ thuế/hóa đơn hoặc đơn vị chủ quản cam kết kế thừa nợ thuế; tự động chấm dứt giảm trừ gia cảnh khi cơ quan chi trả đóng MST; (7) Trọn bộ 52 biểu mẫu mới: 01-ĐKT (tổ chức, thay 01-ĐK-TCT), 03-ĐKT (hộ/cá nhân KD), 08-MST (thay đổi thông tin, thời hạn 10 ngày làm việc), 20-ĐKT-TH (người phụ thuộc), 01/NCCNN & 01-1/NCCNN, 31/ĐKT, 40/TB-ĐKT. Xử phạt chậm thông báo đối chiếu NĐ 125/2020/NĐ-CP (sửa đổi bởi NĐ 310/2025/NĐ-CP & NĐ 291/2026/NĐ-CP).'
      },
      {
        id: 'lib_iia_gias_2024',
        code: 'IIA GIAS 2024',
        title: 'Global Internal Audit Standards (Chuẩn mực KTNB Toàn cầu)',
        issuer: 'The IIA',
        effective: '09/01/2025',
        status: 'Còn hiệu lực',
        url: 'https://nghiencuu.tapchikinhtetaichinh.vn/nhung-diem-moi-trong-chuan-muc-kiem-toan-noi-bo-quoc-te-thach-thuc-va-co-hoi-doi-voi-viet-nam-173339.html',
        notes: 'Thay thế IPPF cũ từ 09/01/2025; nhấn mạnh tính độc lập, quản trị KTNB, đánh giá chất lượng và kiểm toán dựa trên rủi ro.'
      },
      {
        id: 'lib_coso_ic',
        code: 'COSO 2013',
        title: 'COSO Internal Control — Integrated Framework',
        issuer: 'COSO',
        effective: 'Chuẩn quốc tế hiện hành',
        status: 'Tham chiếu chính',
        url: '',
        notes: '5 thành phần kiểm soát nội bộ: Môi trường kiểm soát, Đánh giá rủi ro, Hoạt động kiểm soát, Thông tin & Truyền thông, Giám sát.'
      }
    ];

    async function seedLegalLibrary(forceToast) {
      if (!Array.isArray(APP.library)) APP.library = [];
      let added = 0;
      let updated = 0;
      for (const item of DEFAULT_LEGAL_LIBRARY) {
        const idx = APP.library.findIndex((x) => x.id === item.id || (x.code && x.code === item.code));
        if (idx < 0) {
          APP.library.push(Object.assign({}, item));
          await dbPut('library', item);
          added++;
        } else {
          const cur = APP.library[idx];
          const changed = ['code', 'title', 'issuer', 'effective', 'status', 'url', 'notes'].some((k) => String(cur[k] || '') !== String(item[k] || ''));
          if (changed) {
            APP.library[idx] = Object.assign({}, cur, item);
            await dbPut('library', APP.library[idx]);
            updated++;
          }
        }
      }
      if (typeof renderLibraryView === 'function') renderLibraryView();
      if (forceToast) {
        const changedCount = added + updated;
        toast(changedCount ? `Đã nạp/cập nhật ${changedCount} văn bản & chuẩn mực chuẩn` : `Thư viện đã có đầy đủ ${DEFAULT_LEGAL_LIBRARY.length} văn bản chuẩn`, changedCount ? 'success' : 'info');
      }
    }
