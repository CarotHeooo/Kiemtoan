"""Kiểm thử chính sách lõi trên trình duyệt thật (AP02, AP04, AP05)."""


def check_policy(page):
    results = page.evaluate("""() => {
      const checks = [];
      const expect = (label, ok, detail = '') => {
        if (!ok) throw Error(label + (detail ? ': ' + detail : ''));
        checks.push(label);
      };

      // 1. computePayroll: trần BHXH/BHYT theo ngày hiệu lực (NĐ 73/2024 vs NĐ 161/2026)
      const pre = AccountingPro.computePayroll(60000000, 0, 0, 0, '2026-06-30');
      const post = AccountingPro.computePayroll(60000000, 0, 0, 0, '2026-07-01');
      expect('computePayroll trước 01/07/2026 trần 46.800.000', pre.appliedCapBhxhBhyt === 46800000 && pre.baseBB === 46800000, JSON.stringify(pre));
      expect('computePayroll từ 01/07/2026 trần 50.600.000', post.appliedCapBhxhBhyt === 50600000 && post.baseBB === 50600000, JSON.stringify(post));

      // 2. suggestAccountingEntry: bút toán VAT phải cân Nợ = Có và chặn khi thiếu tiền hàng
      const okRec = {
        docTypeId: 'vat_invoice',
        rawText: 'Hóa đơn GTGT dịch vụ tư vấn',
        fields: {
          subtotal: { value: '1000000' },
          vatAmount: { value: '100000' },
          total: { value: '1100000' },
          paymentMethod: { value: 'Chuyển khoản' },
        },
      };
      const okSug = SmartScanAccounting.suggestAccountingEntry(okRec);
      const debitSum = okSug.lines.filter(l => l.side === 'Nợ').reduce((s, l) => s + Number(l.amount || 0), 0);
      const creditSum = okSug.lines.filter(l => l.side === 'Có').reduce((s, l) => s + Number(l.amount || 0), 0);
      expect('suggestAccountingEntry cân đối Nợ/Có', okSug.lines.length >= 2 && debitSum === creditSum && debitSum === 1100000, JSON.stringify(okSug));

      const badRec = {
        docTypeId: 'vat_invoice',
        rawText: 'Hóa đơn thiếu tiền hàng',
        fields: {
          subtotal: { value: '0' },
          vatAmount: { value: '100000' },
          total: { value: '50000' },
          paymentMethod: { value: 'Chuyển khoản' },
        },
      };
      const badSug = SmartScanAccounting.suggestAccountingEntry(badRec);
      expect('suggestAccountingEntry chặn VAT > tổng tiền', Array.isArray(badSug.lines) && badSug.lines.length === 0, JSON.stringify(badSug));

      // 3. computeMateriality: PM theo tỷ lệ chọn và trivial = 5% OM
      const mat = AccountingPro.computeMateriality('revenue', 1, 75);
      if (mat.valid) {
        expect('computeMateriality trivial = 5% OM', mat.trivial === Math.round(mat.overall * 0.05), JSON.stringify(mat));
        expect('computeMateriality PM = 75% OM', mat.performance === Math.round(mat.overall * 0.75), JSON.stringify(mat));
      } else {
        expect('computeMateriality trả lỗi hợp lệ khi thiếu cơ sở', typeof mat.warning === 'string' && mat.warning.length > 0, JSON.stringify(mat));
      }

      // 4. queryAiLocal: trả lời cục bộ không rỗng, không ném lỗi
      const aiText = AccountingPro.queryAiLocal('Tổng quan số liệu kỳ này?');
      expect('queryAiLocal trả chuỗi hợp lệ', typeof aiText === 'string' && aiText.trim().length > 0, String(aiText));

      return checks;
    }""")
    assert len(results) >= 5, 'Thiếu ca kiểm tra policy'
    print('Policy checks', len(results), results)
