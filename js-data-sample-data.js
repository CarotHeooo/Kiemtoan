
    /* -------------------- Seed Sample Data (3 Cuộc kiểm toán thực tế) -------------------- */
    function getSampleData() {
      const audits = [
        {
          id: 'aud_muahang',
          code: 'KT-2026-01',
          name: 'Kiểm toán Quy trình Mua hàng & Phải trả NCC',
          scope: 'Toàn bộ giao dịch mua sắm vật tư, dịch vụ từ 01/01/2026 – 30/11/2026 tại Hội sở và Nhà máy Bình Dương.',
          objective: 'Đánh giá tính hiệu quả của kiểm soát phê duyệt, hạn mức mua sắm, đối chiếu 3 bên (PO–PNK–HĐ) và phòng ngừa trùng lặp thanh toán.',
          start_date: '2026-11-10',
          end_date: '2026-12-28',
          team: 'Nguyễn Minh (Lead), Trần Thu Lan',
          status: 'Thực địa',
          progress: 65,
          checklist: [
            { id: 'c1', text: 'Chọn mẫu 30 hồ sơ mua hàng > 20 triệu kiểm tra báo giá cạnh tranh', result: 'Không đạt', note: 'Phát hiện 2 bộ chứng từ chia nhỏ dưới 20 triệu' },
            { id: 'c2', text: 'Đối chiếu 3 bên: PO – Biên bản nghiệm thu – Hóa đơn GTGT', result: 'Đạt', note: '28/30 mẫu khớp đầy đủ' },
            { id: 'c3', text: 'Rà soát trùng lặp số hóa đơn và nhà cung cấp trên sổ cái', result: 'Không đạt', note: 'Phát hiện cặp hóa đơn HD-000842 nghi trùng' },
            { id: 'c4', text: 'Kiểm tra phân quyền phê duyệt trên ERP theo ma trận hạn mức', result: 'Chưa test', note: '' }
          ]
        },
        {
          id: 'aud_chiphi',
          code: 'KT-2026-02',
          name: 'Kiểm toán Chi phí Hành chính & Tiếp khách',
          scope: 'Chi phí tiếp khách, công tác phí, văn phòng phẩm và sửa chữa nhỏ Quý 3–4/2026.',
          objective: 'Xác minh tính hợp lệ, hợp lý của chứng từ chi phí, chữ ký người duyệt và tuân thủ quy chế tài chính.',
          start_date: '2026-10-15',
          end_date: '2026-12-20',
          team: 'Nguyễn Minh (Lead), Phạm Gia Huy',
          status: 'Soát xét',
          progress: 85,
          checklist: [
            { id: 'c5', text: 'Kiểm tra hóa đơn tiếp khách có bảng kê & danh sách tham dự', result: 'Đạt', note: '' },
            { id: 'c6', text: 'Kiểm tra phiếu chi tiền mặt có đủ chữ ký Giám đốc/KTT', result: 'Không đạt', note: 'PC-2026-091 thiếu chữ ký phê duyệt' },
            { id: 'c7', text: 'Đối chiếu định mức công tác phí theo cấp bậc nhân sự', result: 'Đạt', note: '' }
          ]
        },
        {
          id: 'aud_cntt',
          code: 'KT-2026-03',
          name: 'Kiểm toán Kiểm soát Truy cập & An toàn CNTT',
          scope: 'Hệ thống ERP, AD, VPN và quyền quản trị cơ sở dữ liệu sản xuất năm 2026.',
          objective: 'Đảm bảo nguyên tắc quyền tối thiểu (least privilege), rà soát tài khoản nghỉ việc và sao lưu khôi phục dữ liệu.',
          start_date: '2026-12-05',
          end_date: '2027-01-20',
          team: 'Nguyễn Minh (Lead), Đỗ Quang Khải',
          status: 'Lập kế hoạch',
          progress: 25,
          checklist: [
            { id: 'c8', text: 'Thu thập danh sách user có quyền Admin/Superuser trên ERP', result: 'Đạt', note: '' },
            { id: 'c9', text: 'Đối chiếu danh sách nhân sự nghỉ việc với tài khoản còn Active', result: 'Chưa test', note: '' },
            { id: 'c10', text: 'Kiểm tra biên bản diễn tập khôi phục backup gần nhất', result: 'Chưa test', note: '' }
          ]
        }
      ];

      const findings = [
        {
          id: 'fn_1',
          audit_id: 'aud_muahang',
          title: 'Nghi ngờ chia nhỏ giao dịch mua vật tư để né hạn mức phê duyệt 20 triệu',
          condition: 'Ngày 18/11/2026, phát sinh 2 phiếu chi liên tiếp cho Công ty TNHH Vật tư Việt An cùng nội dung "văn phòng phẩm & linh kiện" với giá trị 18.500.000đ và 17.800.000đ (tổng 36.300.000đ).',
          criteria: 'Quy chế mua sắm nội bộ điều 6.2: mọi gói mua sắm cùng nhà cung cấp trong ngày ≥ 20.000.000đ phải có 3 báo giá và phê duyệt của Giám đốc Tài chính.',
          cause: 'Hệ thống ERP chưa cấu hình cảnh báo cộng dồn giao dịch cùng nhà cung cấp trong 24–72 giờ.',
          effect: 'Rủi ro gian lận, thất thoát chi phí và suy giảm hiệu lực kiểm soát phân tầng hạn mức.',
          recommendation: 'Thiết lập quy tắc kiểm soát tự động trên ERP chặn/cảnh báo cộng dồn trong 7 ngày cùng NCC; rà soát lại toàn bộ giao dịch từ 15–19,9 triệu trong năm.',
          risk: 'Cao',
          owner: 'Phòng Mua hàng — Ông Lê Hoàng',
          due_date: '2026-12-10', // Quá hạn so với 2026-12-17
          status: 'Quá hạn',
          created_at: '2026-11-28'
        },
        {
          id: 'fn_2',
          audit_id: 'aud_muahang',
          title: 'Trùng lặp hóa đơn thanh toán cùng số hiệu và số tiền',
          condition: 'Hai bản ghi chứng từ cùng số hóa đơn HD-000842 từ Công ty CP Công nghệ Sao Mai, ngày 12/11/2026, tổng tiền 44.000.000đ.',
          criteria: 'Quy trình Kế toán phải trả: mỗi số hóa đơn + MST nhà cung cấp chỉ được hạch toán thanh toán duy nhất một lần.',
          cause: 'Kế toán nhập tay không bật kiểm tra trùng khóa (MST + số HĐ + ký hiệu).',
          effect: 'Nguy cơ chi trả trùng 44.000.000đ gây thiệt hại dòng tiền trực tiếp.',
          recommendation: 'Thu hồi ngay nếu đã giải ngân; khóa trùng khóa (MST + Số HĐ) bắt buộc trên phần mềm kế toán.',
          risk: 'Cao',
          owner: 'Phòng Kế toán — Bà Nguyễn Thảo',
          due_date: '2026-12-22',
          status: 'Đang xử lý',
          created_at: '2026-12-01'
        },
        {
          id: 'fn_3',
          audit_id: 'aud_chiphi',
          title: 'Phiếu chi tiền mặt thiếu chữ ký người phê duyệt',
          condition: 'Phiếu chi PC-2026-091 trị giá 15.000.000đ (chi phí tiếp khách) chưa có chữ ký phê duyệt của Giám đốc hoặc Kế toán trưởng.',
          criteria: 'Chế độ chứng từ kế toán (TT 99/2025/TT-BTC; trước đây TT 200/2014/TT-BTC) và Quy chế chi tiêu nội bộ yêu cầu đủ chữ ký trước khi thủ quỹ xuất tiền.',
          cause: 'Thủ quỹ chi gấp ngoài giờ rồi quên hoàn thiện chữ ký.',
          effect: 'Rủi ro chi khống hoặc vượt thẩm quyền không được phát hiện kịp thời.',
          recommendation: 'Hoàn thiện phê duyệt bổ sung; quán triệt nguyên tắc "không đủ chữ ký, không xuất quỹ".',
          risk: 'Trung bình',
          owner: 'Phòng HCNS — Bà Vũ Mai',
          due_date: '2026-12-05', // Quá hạn
          status: 'Quá hạn',
          created_at: '2026-11-22'
        },
        {
          id: 'fn_4',
          audit_id: 'aud_chiphi',
          title: 'Sai lệch số học giữa tiền hàng, VAT và tổng tiền trên bản ghi hóa đơn',
          condition: 'Bản kê hóa đơn HD-001055 ghi tiền hàng 12.000.000đ, VAT 960.000đ nhưng tổng tiền ghi nhận 13.500.000đ (lệch 540.000đ).',
          criteria: 'Nguyên tắc chính xác và đầy đủ của chứng từ kế toán.',
          cause: 'Nhập sai thủ công khi không có đối chiếu tự động.',
          effect: 'Ghi nhận sai chi phí và thuế GTGT được khấu trừ.',
          recommendation: 'Đối chiếu lại bản gốc XML hóa đơn điện tử và điều chỉnh bút toán.',
          risk: 'Thấp',
          owner: 'Phòng Kế toán — Anh Trần Đức',
          due_date: '2026-12-30',
          status: 'Mở',
          created_at: '2026-12-03'
        },
        {
          id: 'fn_5',
          audit_id: 'aud_cntt',
          title: 'Chưa có lịch rà soát định kỳ quyền truy cập đặc quyền ERP',
          condition: 'Phòng CNTT chưa thực hiện rà soát quyền Admin/Superuser trong 12 tháng qua.',
          criteria: 'Khung kiểm soát CNTT COBIT / ISO 27001 yêu cầu rà soát quyền đặc quyền tối thiểu mỗi quý.',
          cause: 'Thiếu nhân sự vận hành và chưa ban hành biểu mẫu User Access Review.',
          effect: 'Rủi ro tài khoản cũ hoặc quyền dư thừa bị lạm dụng thay đổi dữ liệu kế toán.',
          recommendation: 'Ban hành quy trình rà soát quyền mỗi quý có xác nhận của chủ sở hữu nghiệp vụ.',
          risk: 'Trung bình',
          owner: 'Phòng CNTT — Anh Đỗ Quang Khải',
          due_date: '2027-01-15',
          status: 'Mở',
          created_at: '2026-12-12'
        }
      ];

      const documents = [
        {
          id: 'doc_1',
          audit_id: 'aud_muahang',
          doc_type: 'Hóa đơn',
          doc_number: 'HD-000842',
          doc_date: '2026-11-12',
          vendor: 'Công ty CP Công nghệ Sao Mai',
          tax_code: '0312456789',
          subtotal: 40000000,
          vat: 4000000,
          total: 44000000,
          approver: 'Trần Văn Hùng',
          has_signature: 'Có',
          source: 'Dữ liệu mẫu',
          notes: 'Bản gốc hóa đơn GTGT cung cấp thiết bị mạng.',
          image_data: '',
          created_at: '2026-11-15T09:00:00Z'
        },
        {
          id: 'doc_2',
          audit_id: 'aud_muahang',
          doc_type: 'Hóa đơn',
          doc_number: 'HD-000842',
          doc_date: '2026-11-12',
          vendor: 'Công ty CP Công nghệ Sao Mai',
          tax_code: '0312456789',
          subtotal: 40000000,
          vat: 4000000,
          total: 44000000,
          approver: 'Trần Văn Hùng',
          has_signature: 'Có',
          source: 'Dữ liệu mẫu',
          notes: 'Bản quét thứ 2 — nghi vấn trùng hóa đơn với doc_1.',
          image_data: '',
          created_at: '2026-11-16T10:30:00Z'
        },
        {
          id: 'doc_3',
          audit_id: 'aud_muahang',
          doc_type: 'Phiếu chi',
          doc_number: 'PC-2026-118',
          doc_date: '2026-11-18',
          vendor: 'Công ty TNHH Vật tư Việt An',
          tax_code: '0309876543',
          subtotal: 18500000,
          vat: 0,
          total: 18500000,
          approver: 'Lê Hoàng',
          has_signature: 'Có',
          source: 'Dữ liệu mẫu',
          notes: 'Thanh toán đợt 1 vật tư (sát ngưỡng 20 triệu).',
          image_data: '',
          created_at: '2026-11-18T14:00:00Z'
        },
        {
          id: 'doc_4',
          audit_id: 'aud_muahang',
          doc_type: 'Phiếu chi',
          doc_number: 'PC-2026-119',
          doc_date: '2026-11-18',
          vendor: 'Công ty TNHH Vật tư Việt An',
          tax_code: '0309876543',
          subtotal: 17800000,
          vat: 0,
          total: 17800000,
          approver: 'Lê Hoàng',
          has_signature: 'Có',
          source: 'Dữ liệu mẫu',
          notes: 'Thanh toán đợt 2 cùng ngày (nghi chia nhỏ né hạn mức).',
          image_data: '',
          created_at: '2026-11-18T15:20:00Z'
        },
        {
          id: 'doc_5',
          audit_id: 'aud_chiphi',
          doc_type: 'Phiếu chi',
          doc_number: 'PC-2026-091',
          doc_date: '2026-11-14', // Thứ 7
          vendor: 'Nhà hàng Biển Đông',
          tax_code: '0311223344',
          subtotal: 15000000,
          vat: 0,
          total: 15000000,
          approver: '',
          has_signature: 'Không',
          source: 'Dữ liệu mẫu',
          notes: 'Số tiền tròn, phát sinh cuối tuần, thiếu chữ ký phê duyệt.',
          image_data: '',
          created_at: '2026-11-14T20:10:00Z'
        },
        {
          id: 'doc_6',
          audit_id: 'aud_chiphi',
          doc_type: 'Hóa đơn',
          doc_number: 'HD-001055',
          doc_date: '2026-11-20',
          vendor: 'Công ty TNHH Văn phòng phẩm Ánh Dương',
          tax_code: '0314455667-001',
          subtotal: 12000000,
          vat: 960000,
          total: 13500000,
          approver: 'Vũ Mai',
          has_signature: 'Có',
          source: 'Dữ liệu mẫu',
          notes: 'Sai lệch cộng tổng tiền (12.000.000 + 960.000 ≠ 13.500.000).',
          image_data: '',
          created_at: '2026-11-20T16:00:00Z'
        }
      ];

      return { audits, findings, documents };
    }

    const LS_SKIP_SAMPLE_SEED = 'auditpro_skip_sample_seed_v1';
    function isSampleSeedSkipped() { try { return localStorage.getItem(LS_SKIP_SAMPLE_SEED) === '1'; } catch (e) { return false; } }

    async function seedIfEmpty() {
      // UX-01: Không tự nạp dữ liệu mẫu vào kho dữ liệu thật khi mở app lần đầu.
      // Người dùng chủ động bấm "Khôi phục dữ liệu mẫu" khi muốn dùng thử.
      return;
    }

    async function resetToSampleData(showMsg = true) {
      try { localStorage.removeItem(LS_SKIP_SAMPLE_SEED); } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-data-sample-data]', e && e.message ? e.message : e); }
      for (const _s of ['audits','findings','documents','risk_universe','annual_plan','reviews','samples','rcm','procedures','employees','cases','library']) { try { await dbClear(_s); } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-data-sample-data]', e && e.message ? e.message : e); } }
      const s = getSampleData();
      for (const a of s.audits) await dbPut('audits', a);
      for (const f of s.findings) await dbPut('findings', f);
      for (const d of s.documents) await dbPut('documents', d);
      await addLog('Khởi tạo dữ liệu', 'Đã nạp 3 cuộc kiểm toán mẫu (Mua hàng, Chi phí, CNTT), 5 phát hiện và 6 chứng từ.');
      renderAll();
      if (showMsg) toast('Đã khôi phục dữ liệu mẫu thực tế', 'success');
    }

    /* -------------------- Navigation -------------------- */
    const AUDITPRO_HOMEPAGE = 'https://carotheooo.github.io/Kiemtoan/';
