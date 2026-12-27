    /* ==================== v9.32: BÁO CÁO TELEGRAM / ZALO ==================== */
    function formatVndShort(n) {
      const v = Number(n) || 0;
      return Math.round(v).toLocaleString('vi-VN') + 'đ';
    }

    function buildTelegramSummaryReport() {
      const audits = Array.isArray(APP.audits) ? APP.audits : [];
      const findings = Array.isArray(APP.findings) ? APP.findings : [];
      const procedures = Array.isArray(APP.procedures) ? APP.procedures : [];
      const samples = Array.isArray(APP.samples) ? APP.samples : [];
      const highCount = findings.filter((f) => f && /cao|high|nghiêm trọng|critical/i.test(String(f.severity || f.risk || f.level || ''))).length;
      const medCount = findings.filter((f) => f && /trung bình|medium|tb/i.test(String(f.severity || f.risk || f.level || ''))).length;
      const lowCount = Math.max(0, findings.length - highCount - medCount);
      const now = new Date();
      const stamp = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

      const lines = [
        `📊 BÁO CÁO TÓM TẮT AUDITPRO`,
        `🕒 ${stamp}`,
        ``,
        `🔍 KIỂM TOÁN`,
        `• Cuộc kiểm toán: ${audits.length}`,
        `• Phát hiện: ${findings.length} (Cao: ${highCount} | TB: ${medCount} | Thấp: ${lowCount})`,
        `• Thủ tục / Mẫu: ${procedures.length} / ${samples.length}`
      ];

      if (window.AccountingPro && typeof window.AccountingPro.computeFinancialStatements === 'function') {
        try {
          const book = window.AccountingPro.getState();
          if (!window.AccountingPro.ledgerIsCurrent() || book.recoveryNotice) throw Error('Sổ không còn hiện hành.');
          const fsData = window.AccountingPro.computeFinancialStatements() || {};
          const wsName = (typeof window.AccountingPro.getActiveWorkspaceId === 'function') ? window.AccountingPro.getActiveWorkspaceId() : 'default';
          const entries = (book.journalEntries || []).filter(e => e && !e.voided && (!e.status || e.status==='posted') &&
            (!book.periodStart || !book.periodEnd || !e.date || (book.periodStart<=e.date && e.date<=book.periodEnd)));
          const rev = Number(fsData.revenue);
          const exp = Number(fsData.expenses);
          const profit = Number(fsData.netProfit);
          lines.push(``);
          lines.push(`📒 KẾ TOÁN (Hồ sơ: ${wsName} · Kỳ ${book.periodLabel || book.periodStart || "chưa chọn"})`);
          lines.push(`• Bút toán đã ghi sổ: ${entries.length}`);
          if (!entries.length) lines.push('Chưa có bút toán đã ghi trong kỳ. Tệp tải lên R2 chưa được tính vào sổ.');
          else if (![rev,exp,profit].every(Number.isFinite)) lines.push('Chưa xác định được kết quả kinh doanh.');
          else {
            lines.push(`• Doanh thu: ${formatVndShort(rev)}`);
            lines.push(`• Chi phí: ${formatVndShort(exp)}`);
            lines.push(`• Lợi nhuận: ${formatVndShort(profit)}`);
            if (fsData.balancedBS !== undefined) {
              lines.push(`• BCTC cân đối: ${fsData.balancedBS ? '✅ Có' : '⚠️ Cần kiểm tra'}`);
            }
          }
          if (typeof window.AccountingPro.computeTaxSummary === 'function') {
            const tx = window.AccountingPro.computeTaxSummary() || {};
            if (tx.vatOut || tx.vatIn) {
              lines.push(`• Thuế GTGT đầu ra / vào: ${formatVndShort(tx.vatOut)} / ${formatVndShort(tx.vatIn)}`);
            }
          }
        } catch (e) {
          lines.push(``);
          lines.push('📒 KẾ TOÁN: Không đọc được số liệu. Hãy kiểm tra sổ trên máy.');
        }
      }

      lines.push(``);
      lines.push(`🔒 Chỉ gửi số liệu tổng hợp (đã loại thông tin MST/CCCD/STK).`);
      return lines.join('\n').slice(0, 3900);
    }

    async function copyTelegramReport() {
      const text = buildTelegramSummaryReport();
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(text);
          toast('Đã copy báo cáo tóm tắt — dán vào Zalo hoặc Telegram', 'success');
          return { ok: true, text };
        }
      } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:part-init-02-telegram-zalo]', e && e.message ? e.message : e); }
      if (typeof setCloudSyncStatus === 'function') setCloudSyncStatus(text, 'info');
      toast('Đã tạo báo cáo tóm tắt (không truy cập được clipboard)', 'warn');
      return { ok: false, text };
    }

    async function setupTelegramWebhookFromApp() {
      setCloudSyncStatus('Đang cài lại Webhook Telegram...', 'info');
      try {
        const res = await cloudApiFetch('/api/telegram/set-webhook', { method: 'POST' });
        if (res && res.ok) {
          setCloudSyncStatus('Đã cài lại Webhook Telegram thành công: ' + (res.webhook || ''), 'ok');
          if (typeof toast === 'function') toast('Đã cài lại Webhook Telegram — hãy gõ /menu trong Telegram', 'success');
        } else {
          setCloudSyncStatus('Cài Webhook chưa thành công: ' + ((res && res.error) || 'kiểm tra quyền admin / AUTH_TOKEN'), 'err');
        }
        return res;
      } catch (err) {
        const msg = err && err.message ? err.message : String(err);
        setCloudSyncStatus('Lỗi cài Webhook Telegram: ' + msg, 'err');
        if (typeof toast === 'function') toast('Lỗi cài Webhook Telegram', 'error');
        return { ok: false, error: msg };
      }
    }
    window.setupTelegramWebhookFromApp = setupTelegramWebhookFromApp;

    async function checkTelegramWebhookInfo() {
      setCloudSyncStatus('Đang kiểm tra trạng thái Webhook Telegram...', 'info');
      try {
        const res = await cloudApiFetch('/api/telegram/info', { method: 'GET' });
        const hook = (res && res.webhook) || {};
        const pending = Number(hook.pending_update_count) || 0;
        const lastErr = hook.last_error_message ? String(hook.last_error_message) : 'Không có';
        const urlStr = hook.url ? String(hook.url) : '(chưa cài)';
        const botName = (res && res.bot && res.bot.username) ? '@' + res.bot.username : 'bot';
        const summary = `Bot ${botName} • URL: ${urlStr} • Chờ xử lý: ${pending} • Lỗi gần nhất: ${lastErr}`;
        setCloudSyncStatus(summary, hook.last_error_message ? 'err' : 'ok');
        return { ok: true, summary, webhook: hook };
      } catch (err) {
        const msg = err && err.message ? err.message : String(err);
        setCloudSyncStatus('Không kiểm tra được Webhook: ' + msg, 'err');
        return { ok: false, error: msg };
      }
    }
    window.checkTelegramWebhookInfo = checkTelegramWebhookInfo;

    async function sendTelegramReport() {
      const text = buildTelegramSummaryReport();
      if (typeof setCloudSyncStatus === 'function') setCloudSyncStatus('Đang gửi báo cáo tóm tắt lên Telegram qua Cloud...', 'info');
      try {
        const res = await cloudApiFetch('/api/telegram', {
          method: 'POST',
          body: JSON.stringify({ text })
        });
        if (!res?.ok || !Number.isInteger(res.sent) || res.sent<1) throw Error('Chưa có xác nhận gửi báo cáo từ Telegram.');
        if (typeof setCloudSyncStatus === 'function') setCloudSyncStatus('Đã gửi báo cáo tóm tắt sang Telegram thành công.', 'ok');
        try { await addLog('Gửi báo cáo Telegram', `Đã gửi tóm tắt (${text.length} ký tự) qua Cloud Worker.`, ''); } catch { console.warn('Không lưu được nhật ký gửi Telegram.'); }
        toast('Đã gửi báo cáo sang Telegram', 'success');
        return { ok: true, res };
      } catch (err) {
        const msg = err && err.message ? err.message : String(err);
        if (typeof setCloudSyncStatus === 'function') {
          setCloudSyncStatus(`Chưa gửi được Telegram: ${msg}.`, 'err');
        }
        toast('Chưa gửi được Telegram: ' + msg, 'error');
        return { ok: false, error: msg, text };
      }
    }

    window.buildTelegramSummaryReport = buildTelegramSummaryReport;
    window.copyTelegramReport = copyTelegramReport;
    window.sendTelegramReport = sendTelegramReport;
    /* ==================== END TELEGRAM / ZALO ==================== */

