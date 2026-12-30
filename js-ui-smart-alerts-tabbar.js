
    // ==================== v7.0 (GIAI ĐOẠN 4): SMART ALERTS, 5 WHYS & DEVIL'S ADVOCATE ====================
    function evaluateFindingQuality(f) {
      const issues = [];
      if (!String(f.condition || '').trim()) issues.push('Thiếu Điều kiện (thực trạng thực tế).');
      if (!String(f.criteria || '').trim()) issues.push('Thiếu Tiêu chí (quy định/chuẩn mực đối chiếu).');
      if (!String(f.cause || '').trim()) issues.push('Thiếu Nguyên nhân chi tiết.');
      if (!String(f.root_cause_cat || '').trim()) issues.push('Chưa phân loại mã nguyên nhân gốc rễ (RC-01..RC-06).');
      if (!String(f.effect || '').trim()) issues.push('Thiếu Hậu quả / mức độ ảnh hưởng.');
      if (!String(f.recommendation || '').trim() || String(f.recommendation || '').trim().length < 20) issues.push('Kiến nghị còn quá ngắn hoặc thiếu hành động cụ thể.');
      if (!String(f.owner || '').trim()) issues.push('Chưa gán người/đơn vị chịu trách nhiệm khắc phục.');
      if (!String(f.due_date || '').trim()) issues.push('Chưa có hạn khắc phục (SLA).');
      if ((f.risk === 'Cao' || f.risk === 'Nghiêm trọng') && (!Array.isArray(f.doc_refs) || !f.doc_refs.length)) {
        issues.push('Phát hiện mức Cao/Nghiêm trọng nhưng chưa đính kèm bằng chứng (doc_refs).');
      }
      return issues;
    }

    async function runFindingChallenge() {
      const box = document.getElementById('fnAiChallengeBox');
      if (!box) return;
      const docRefsSel = document.getElementById('fnDocRefs');
      const selectedRefs = docRefsSel ? Array.from(docRefsSel.selectedOptions).map((o) => o.value).filter(Boolean) : [];
      const draft = {
        title: (document.getElementById('fnTitle') && document.getElementById('fnTitle').value || '').trim(),
        risk: (document.getElementById('fnRisk') && document.getElementById('fnRisk').value) || '',
        condition: (document.getElementById('fnCondition') && document.getElementById('fnCondition').value || '').trim(),
        criteria: (document.getElementById('fnCriteria') && document.getElementById('fnCriteria').value || '').trim(),
        root_cause_cat: (document.getElementById('fnRootCauseCat') && document.getElementById('fnRootCauseCat').value) || '',
        cause: (document.getElementById('fnCause') && document.getElementById('fnCause').value || '').trim(),
        effect: (document.getElementById('fnEffect') && document.getElementById('fnEffect').value || '').trim(),
        recommendation: (document.getElementById('fnRecommendation') && document.getElementById('fnRecommendation').value || '').trim(),
        owner: (document.getElementById('fnOwner') && document.getElementById('fnOwner').value || '').trim(),
        due_date: (document.getElementById('fnDue') && document.getElementById('fnDue').value) || '',
        doc_refs: selectedRefs
      };

      const qaIssues = evaluateFindingQuality(draft);
      let out = '1) KIỂM TRA CHẤT LƯỢNG TẤT ĐỊNH (OFFLINE):\n' +
        (qaIssues.length ? qaIssues.map((x) => '• ' + x).join('\n') : '• Hồ sơ phát hiện đã điền đủ các trường trọng yếu 5C.');

      box.classList.remove('hidden', 'alert-success', 'alert-warn');
      box.classList.add(qaIssues.length ? 'alert-warn' : 'alert-info');
      box.textContent = out + (hasAnyAiKey() ? '\n\nĐang nhờ AI phân tích 5 Whys & phản biện độc lập...' : '');

      if (!hasAnyAiKey()) {
        toast('Đã kiểm tra chất lượng phát hiện (offline). Thêm API key để bật gợi ý 5 Whys từ AI.', 'info');
        return;
      }

      const combinedText = [draft.title, draft.condition, draft.criteria, draft.cause, draft.effect, draft.recommendation].join('\n');
      const inj = detectPromptInjection(combinedText);
      if (inj.detected) {
        box.classList.remove('alert-info');
        box.classList.add('alert-warn');
        box.textContent = out + '\n\n⚠️ CẢNH BÁO BẢO MẬT (Prompt Injection): phát hiện mẫu lệnh đáng ngờ trong nội dung (' + inj.hits.join(', ') + '). Đã tạm chặn gửi AI để an toàn.';
        await addLog('Chặn Prompt Injection', inj.hits.join(', '), draft.title);
        return;
      }

      try {
        const prompt = `Bạn là Trưởng phòng Kiểm toán Nội bộ & QA Reviewer độc lập (chuẩn IIA GIAS 2024).
Hãy phân tích phát hiện nháp dưới đây bằng tiếng Việt ngắn gọn, rõ ràng theo đúng 3 mục:
A. PHÂN TÍCH 5 WHYS (gợi ý chuỗi nguyên nhân gốc rễ, KHÔNG bịa số liệu/chứng từ ngoài thông tin được cung cấp).
B. PHẢN BIỆN ĐỘC LẬP (bằng chứng nào còn thiếu? Có giả thuyết thay thế không? Mức rủi ro có bị đánh giá quá cao/thấp không?).
C. ĐỀ XUẤT CẢI THIỆN KIẾN NGHỊ (giải quyết đúng nguyên nhân gốc rễ, khả thi đo lường được).
Ghi rõ lưu ý: Đây là gợi ý tham khảo, kiểm toán viên phải tự xác minh trước khi ghi nhận chính thức.`;
        const aiText = await callAI({
          system: prompt,
          userText: JSON.stringify(draft, null, 2),
          imagesBase64: []
        });
        await addLog('AI 5 Whys & Phản biện', draft.title || 'Phát hiện nháp', `qaIssues=${qaIssues.length}`);
        box.classList.remove('alert-warn');
        box.classList.add('alert-info');
        box.textContent = out + '\n\n2) PHÂN TÍCH 5 WHYS & PHẢN BIỆN (AI THAM KHẢO):\n' + aiText;
        toast('Đã hoàn tất phân tích 5 Whys & Phản biện', 'success');
      } catch (err) {
        box.textContent = out + '\n\n(Không gọi được AI lúc này: ' + (err.message || err) + ')';
      }
    }

    function computeSmartAlerts() {
      const alerts = [];
      const b = typeof computeSlaBuckets === 'function' ? computeSlaBuckets() : { overdue: [], dueSoon: [] };
      const findings = AuditEvidence.current(APP.findings||[],APP.documents);

      if (b.overdue.length) {
        alerts.push({ level: 'danger', text: `${b.overdue.length} kiến nghị đang QUÁ HẠN khắc phục SLA.`, tab: 'findings' });
      }
      if (b.dueSoon.length) {
        alerts.push({ level: 'warn', text: `${b.dueSoon.length} kiến nghị sắp đến hạn trong 7 ngày tới.`, tab: 'findings' });
      }
      const noEvidenceHigh = findings.filter((f) => (f.risk === 'Cao' || f.risk === 'Nghiêm trọng') && (!Array.isArray(f.doc_refs) || !f.doc_refs.length)).length;
      if (noEvidenceHigh) {
        alerts.push({ level: 'danger', text: `${noEvidenceHigh} phát hiện mức Cao/Nghiêm trọng chưa gắn bằng chứng (doc_refs).`, tab: 'findings' });
      }
      const noRootCause = findings.filter((f) => !String(f.root_cause_cat || '').trim()).length;
      if (noRootCause) {
        alerts.push({ level: 'warn', text: `${noRootCause} phát hiện chưa phân loại nguyên nhân gốc rễ (Root Cause Taxonomy).`, tab: 'findings' });
      }
      const repeats = typeof detectRepeatFindings === 'function' ? detectRepeatFindings(findings, APP.audits || []) : [];
      const repBadge = document.getElementById('repeatCountBadge');
      if (repBadge) repBadge.textContent = String(repeats.length);
      if (repeats.length) {
        alerts.push({ level: 'danger', text: `${repeats.length} nhóm phát hiện TÁI DIỄN qua nhiều kỳ — cần xem xét báo cáo Ủy ban Kiểm toán.`, tab: 'findings' });
      }
      const noOwnerOrDue = findings.filter((f) => f.status !== 'Đã đóng' && (!String(f.owner || '').trim() || !String(f.due_date || '').trim())).length;
      if (noOwnerOrDue) {
        alerts.push({ level: 'info', text: `${noOwnerOrDue} phát hiện đang mở thiếu người phụ trách hoặc hạn SLA.`, tab: 'findings' });
      }
      try {
        const last = localStorage.getItem('auditpro_last_backup_v1');
        if (!last) {
          alerts.push({ level: 'warn', text: 'Chưa từng xuất bản sao lưu JSON/mã hóa trên thiết bị này.', tab: 'settings' });
        } else {
          const days = Math.floor((Date.now() - new Date(last).getTime()) / 86400000);
          if (days >= 7) {
            alerts.push({ level: 'warn', text: `Đã ${days} ngày chưa sao lưu dữ liệu IndexedDB — nên xuất sao lưu ngay.`, tab: 'settings' });
          }
        }
      } catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-ui-smart-alerts-tabbar]', e && e.message ? e.message : e); }
      return alerts;
    }

    function toggleDashboardMore(btn) {
      const view = document.getElementById('view-dashboard');
      const opening = !view.classList.contains('show-more');
      view.classList.toggle('show-more', opening);
      btn.textContent = opening ? 'Thu gọn' : 'Xem chi tiết';
      if (opening && typeof renderCharts === 'function') renderCharts();
    }
    function toggleCompactExtra(btn) {
      const box = btn.parentElement;
      const extras = box.querySelectorAll('.compact-extra');
      const opening = extras.length && extras[0].style.display === 'none';
      extras.forEach((el) => { el.style.display = opening ? 'flex' : 'none'; });
      btn.textContent = opening ? 'Thu gọn' : ('Xem thêm ' + extras.length + ' cảnh báo');
    }
    function renderSmartAlerts() {
      const box = document.getElementById('smartAlertsBox');
      const badge = document.getElementById('smartAlertsBadge');
      if (!box || !badge) return;
      const alerts = computeSmartAlerts();
      document.getElementById('smartAlertsCard')?.toggleAttribute('hidden',!alerts.length);
      badge.textContent = `${alerts.length} cảnh báo`;
      if (!alerts.length) {
        box.innerHTML = '<span style="color:var(--success); font-weight:600;">✓ Không có cảnh báo tồn đọng. Hồ sơ kiểm toán đang ở trạng thái tốt.</span>';
        return;
      }
      const colorMap = { danger: '#9fa8da', warn: '#90b4d4', info: '#0284c7' };
      box.innerHTML = alerts.map((a, i) =>
        `<div class="${i >= 2 ? 'compact-extra' : ''}" data-ap-act="switchTab" data-ap-a="${esc(a.tab)}" style="${i >= 2 ? 'display:none;' : ''}cursor:pointer; display:${i >= 2 ? 'none' : 'flex'}; align-items:center; justify-content:space-between; gap:8px; padding:6px 8px; margin-bottom:5px; border-radius:8px; border-left:3px solid ${colorMap[a.level] || '#0284c7'}; background:var(--surface-2);">
          <span>${esc(a.text)}</span>
          <span style="color:var(--accent); font-weight:700; white-space:nowrap;">Xem →</span>
        </div>`
      ).join('') + (alerts.length > 2 ? `<button type="button" class="btn-ghost btn-sm compact-more" data-ap-act="toggleCompactExtra">Xem thêm ${alerts.length - 2} cảnh báo</button>` : '');
    }

    // ==================== ALWAYS-VISIBLE BOTTOM TAB BAR ====================
    let _tabHideTimer = null;
    function getTabHideDelay() { return 0; }
    function hideTabBar() {
      const bar = document.querySelector('.tab-bar');
      const handle = document.getElementById('tabBarHandle');
      if (bar) bar.classList.remove('tab-bar-hidden');
      if (handle) handle.classList.remove('visible');
      clearTimeout(_tabHideTimer);
    }
    function showTabBarTemporarily() {
      hideTabBar();
    }
    function initAutoHideTabBar() {
      hideTabBar();
    }
