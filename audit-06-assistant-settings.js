/* AuditPro v9.59 — Module 06/20: audit-06-assistant-settings.js
 * Trợ lý AI, cài đặt, sao lưu/log, bộ nạp lựa chọn dùng chung.
 * Thứ tự nạp cố định trong index.html; không đổi thứ tự nếu chưa kiểm thử hồi quy.
 */
    /* -------------------- AI Assistant Chat -------------------- */
    function renderAssistantChat() {
      const box = document.getElementById('assistantChat');
      if (!APP.chatHistory.length) {
        box.innerHTML = '<div class="msg msg-ai">Xin chào! Tôi là Trợ lý AI AuditPro. Chọn một cuộc kiểm toán ở trên và hỏi tôi về rủi ro, phát hiện hoặc chứng từ liên quan.</div>';
        return;
      }
      box.innerHTML = APP.chatHistory.map((m) => `<div class="msg ${m.role === 'user' ? 'msg-user' : 'msg-ai'}">${esc(m.text)}</div>`).join('');
      box.scrollTop = box.scrollHeight;
    }

    function askQuickPrompt(q) {
      document.getElementById('assistantInput').value = q;
      sendAssistantMsg();
    }

        function _normViText(s) {
      return String(s || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    }

    function retrieveSmartLibraryContext(query) {
      const qNorm = _normViText(query);
      if (!qNorm) return [];
      const stopWords = new Set(['cho', 'cua', 'voi', 'cac', 'nhung', 'nay', 'nhu', 'the', 'nao', 'la', 'gi', 'co', 'khong', 'trong', 'hay', 'can', 'mot', 'de', 'va', 'khi', 'tu', 'den', 'bi']);
      const tokens = Array.from(new Set(qNorm.split(' ').filter((w) => w.length >= 2 && !stopWords.has(w))));
      if (!tokens.length) return [];

      const pool = [];
      (APP.library || []).forEach((it) => {
        if (it) pool.push({ source: 'Thư viện', title: it.title || '', category: it.category || '', content: it.content || it.summary || '' });
      });
      (APP.cases || []).forEach((cs) => {
        if (cs) pool.push({ source: 'Tiền lệ', title: cs.title || cs.name || '', category: cs.category || cs.type || '', content: `${cs.description || cs.situation || ''} ${cs.lesson || cs.conclusion || ''}`.trim() });
      });

      return pool
        .map((it) => {
          const tNorm = _normViText(it.title);
          const cNorm = _normViText(it.category);
          const bNorm = _normViText(it.content);
          let score = 0;
          if (qNorm.length >= 6 && (`${tNorm} ${bNorm}`).includes(qNorm)) score += 5;
          tokens.forEach((tk) => {
            if (tNorm.includes(tk)) score += 3;
            if (cNorm.includes(tk)) score += 2;
            if (bNorm.includes(tk)) score += 1;
          });
          return { ...it, score };
        })
        .filter((it) => it.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 4)
        .map((it) => ({
          nguon: it.source,
          tieu_de: it.title,
          nhom: it.category,
          diem_khop: it.score,
          trich_doan: typeof maskSensitiveText === 'function' ? maskSensitiveText(String(it.content).slice(0, 600)) : String(it.content).slice(0, 600)
        }));
    }

    function buildAuditIntelligenceBrief(audId) {
      const today = new Date().toISOString().slice(0, 10);
      const findings = (APP.findings || []).filter((f) => f && (!audId || f.audit_id === audId));
      const docs = (APP.documents || []).filter((d) => d && (!audId || d.audit_id === audId));
      const risks = (APP.risk_universe || []).filter((r) => r && (!audId || r.audit_id === audId));
      const rcm = (APP.rcm || []).filter((c) => c && (!audId || c.audit_id === audId));
      const procs = (APP.procedures || []).filter((p) => p && (!audId || p.audit_id === audId));

      const bySeverity = { cao: 0, trung_binh: 0, thap: 0 };
      const overdue = [];
      findings.forEach((f) => {
        const rv = _normViText(f.risk || f.severity || '');
        if (rv.includes('cao') || rv.includes('nghiem trong') || rv.includes('high') || rv.includes('critical')) bySeverity.cao++;
        else if (rv.includes('thap') || rv.includes('low')) bySeverity.thap++;
        else bySeverity.trung_binh++;

        const st = _normViText(f.status || '');
        const isClosed = st.includes('dong') || st.includes('da khac phuc') || st.includes('hoan thanh') || st.includes('closed');
        if (!isClosed && f.due_date && String(f.due_date).slice(0, 10) < today) {
          overdue.push({ id: f.id, title: f.title, due_date: f.due_date, owner: f.owner || '' });
        }
      });

      let completeProcs = 0;
      let gapProcs = 0;
      const gapCodeCount = {};
      if (typeof resolveProcedureChain === 'function' && typeof evaluateTraceabilityGaps === 'function') {
        procs.forEach((p) => {
          const ev = evaluateTraceabilityGaps(p, resolveProcedureChain(p));
          if (ev && ev.complete) completeProcs++;
          else {
            gapProcs++;
            ((ev && ev.gaps) || []).forEach((g) => {
              gapCodeCount[g.code] = (gapCodeCount[g.code] || 0) + 1;
            });
          }
        });
      }

      const docMath = typeof computeCrossCheckAuditFacts === 'function' ? computeCrossCheckAuditFacts(docs) : null;
      const highRisks = risks.filter((r) => {
        const lv = _normViText(r.level || r.rating || r.inherent_level || '');
        return lv.includes('cao') || lv.includes('nghiem trong') || lv.includes('high') || lv.includes('critical');
      }).length;

      return {
        ngay_phan_tich: today,
        phat_hien_theo_muc_do: { tong: findings.length, ...bySeverity },
        phat_hien_qua_han: { so_luong: overdue.length, danh_sach: overdue.slice(0, 5) },
        rui_ro: { tong: risks.length, muc_cao: highRisks },
        kiem_soat_rcm: rcm.length,
        truy_vet_thu_tuc: { tong: procs.length, hoan_chinh: completeProcs, co_lo_hong: gapProcs, ma_lo_hong: gapCodeCount },
        bat_thuong_chung_tu: docMath ? {
          so_chung_tu: docMath.so_chung_tu,
          tong_cong: docMath.tong_cong,
          trung_so_ct: docMath.trung_so_ct.length,
          nghi_trung_combo: docMath.nghi_trung_ncc_ngay_tien.length,
          sai_lech_so_hoc: docMath.sai_lech_so_hoc.length,
          ncc_nhieu_mst: docMath.ncc_nhieu_mst_khac_nhau.length,
          thieu_duyet_ky: docMath.thieu_kiem_soat_duyet_ky.length
        } : null
      };
    }

    function selectSmartAuditContext(query, findings, docs, preCalc) {
      const qNorm = _normViText(query);
      const qTokens = qNorm.split(' ').filter((w) => w.length >= 2);
      const today = new Date().toISOString().slice(0, 10);

      // Map anomaly scores for documents from preCalc
      const docScores = new Map();
      const bumpDocNo = (no, pts, tag) => {
        if (!no) return;
        const k = String(no).toLowerCase();
        const cur = docScores.get(k) || { pts: 0, tags: [] };
        if (!cur.tags.includes(tag)) {
          cur.tags.push(tag);
          cur.pts += pts;
        }
        docScores.set(k, cur);
      };
      if (preCalc) {
        (preCalc.sai_lech_so_hoc || []).forEach((m) => bumpDocNo(m.so_ct, m.muc_do === 'Trọng yếu' ? 6 : 3, `Lệch số học (${m.muc_do})`));
        (preCalc.trung_so_ct || []).forEach((m) => bumpDocNo(m.so_ct, 5, 'Trùng số CT'));
        (preCalc.thieu_kiem_soat_duyet_ky || []).forEach((m) => bumpDocNo(m.so_ct, 3, 'Thiếu duyệt/ký'));
      }
      const taxConflictVendors = new Set(((preCalc && preCalc.ncc_nhieu_mst_khac_nhau) || []).map((x) => String(x.ncc || '').toLowerCase()));
      const dupComboKeys = new Set(((preCalc && preCalc.nghi_trung_ncc_ngay_tien) || []).map((x) => `${String(x.ncc || '').toLowerCase()}|${x.ngay}|${x.tong_tien}`));

      const scoredDocs = (docs || []).map((d) => {
        const no = String(d.doc_number || '').trim();
        const noLower = no.toLowerCase();
        const vendorLower = String(d.vendor || '').trim().toLowerCase();
        const hayNorm = _normViText(`${d.id || ''} ${no} ${d.vendor || ''} ${d.notes || ''} ${d.doc_date || ''}`);
        const exactMatch = qTokens.some((tk) => tk.length >= 3 && (noLower.includes(tk) || String(d.id || '').toLowerCase() === tk || (hayNorm.includes(tk) && (tk.includes('hd') || /^\d+$/.test(tk)))));
        const info = docScores.get(noLower) || { pts: 0, tags: [] };
        let score = info.pts;
        const tags = [...info.tags];
        if (taxConflictVendors.has(vendorLower)) { score += 4; tags.push('NCC nhiều MST'); }
        const ck = `${vendorLower}|${String(d.doc_date || '').trim()}|${Number(d.total) || 0}`;
        if (dupComboKeys.has(ck)) { score += 2; tags.push('Nghi trùng combo'); }
        if (exactMatch) { score += 1000; tags.unshift('Khớp câu hỏi'); }
        return { d, score, tags, exactMatch };
      }).sort((a, b) => b.score - a.score || (Number(b.d.total) || 0) - (Number(a.d.total) || 0));

      const MAX_DOCS = 35;
      const selectedDocs = scoredDocs.slice(0, MAX_DOCS).map((x) => ({
        id: x.d.id,
        type: x.d.doc_type,
        no: x.d.doc_number,
        date: x.d.doc_date,
        vendor: x.d.vendor,
        total: x.d.total,
        sig: x.d.has_signature,
        approver: x.d.approver || '',
        co_canh_bao: x.tags.length ? x.tags.join(', ') : undefined,
        notes: typeof maskSensitiveText === 'function' ? maskSensitiveText(x.d.notes) : x.d.notes
      }));

      const scoredFindings = (findings || []).map((f) => {
        const hayNorm = _normViText(`${f.id || ''} ${f.title || ''} ${f.owner || ''} ${f.cause || ''}`);
        const exactMatch = qTokens.some((tk) => tk.length >= 2 && (String(f.id || '').toLowerCase() === tk || hayNorm.includes(tk)));
        const st = _normViText(f.status || '');
        const isClosed = st.includes('dong') || st.includes('da khac phuc') || st.includes('hoan thanh') || st.includes('closed');
        const isOverdue = !isClosed && f.due_date && String(f.due_date).slice(0, 10) < today;
        const rv = _normViText(f.risk || f.severity || '');
        let score = 0;
        if (isOverdue) score += 10;
        if (rv.includes('cao') || rv.includes('nghiem trong') || rv.includes('high') || rv.includes('critical')) score += 6;
        else if (rv.includes('trung binh') || rv.includes('medium')) score += 3;
        else score += 1;
        if (!isClosed) score += 2;
        if (exactMatch) score += 50;
        return { f, score, isOverdue };
      }).sort((a, b) => b.score - a.score);

      const MAX_FINDINGS = 40;
      const selectedFindings = scoredFindings.slice(0, MAX_FINDINGS).map((x) => ({
        id: x.f.id,
        title: x.f.title,
        risk: x.f.risk,
        status: x.f.status,
        due: x.f.due_date,
        qua_han: x.isOverdue || undefined
      }));

      return {
        selectedDocs,
        selectedFindings,
        totalDocs: (docs || []).length,
        totalFindings: (findings || []).length
      };
    }

async function sendAssistantMsg() {
      const btn = document.getElementById('btnSendChat');
      if (btn.disabled) return;
      const input = document.getElementById('assistantInput');
      const q = input.value.trim();
      if (!q) return;
      input.value = '';

      APP.chatHistory.push({ role: 'user', text: q });
      APP.chatHistory.push({ role: 'ai', text: '⏳ Đang phân tích hồ sơ...' });
      renderAssistantChat();

      btn.disabled = true;
      btn.textContent = '...';

      const audId = document.getElementById('assistantAuditSelect').value;
      const aud = APP.audits.find((a) => a.id === audId);
      const ctxFindings = APP.findings.filter((f) => !audId || f.audit_id === audId);
      const rawScopeDocs = APP.documents.filter((d) => !audId || d.audit_id === audId);
      const rawScopeProcs = (APP.procedures || []).filter((p) => !audId || p.audit_id === audId);
      const fullPreCalc = computeCrossCheckAuditFacts(rawScopeDocs);
      const smartCtx = selectSmartAuditContext(q, ctxFindings, rawScopeDocs, fullPreCalc);

      const recentChat = (APP.chatHistory || [])
        .slice(0, -2)
        .filter((m) => m && m.text && !String(m.text).startsWith('⏳') && !String(m.text).startsWith('⚠️'))
        .slice(-4)
        .map((m) => `${m.role === 'user' ? 'Người dùng' : 'AI'}: ${maskSensitiveText(String(m.text).slice(0, 600))}`)
        .join('\n');
      const libRefs = retrieveSmartLibraryContext(q);
      const intelBrief = buildAuditIntelligenceBrief(audId);
      const intelCenter = buildAuditIntelligenceSummary(audId);
      const scopeLine = `📌 Phạm vi đã quét: ${rawScopeDocs.length}/${rawScopeDocs.length} CT | ${ctxFindings.length}/${ctxFindings.length} PH | ${rawScopeProcs.length}/${rawScopeProcs.length} thủ tục (gửi chi tiết ${smartCtx.selectedDocs.length} CT & ${smartCtx.selectedFindings.length} PH ưu tiên lỗi nặng/khớp câu hỏi)`;

      try {
        const reply = await callAI({
          system: 'Bạn là Trưởng ban Kiểm toán nội bộ / CAE cao cấp (chuẩn IIA). QUY TẮC BẮT BUỘC: (1) Bạn đã được cung cấp sẵn BAO_CAO_TRINH_THAM_SO_HOA (tính bằng code trên 100% toàn bộ dữ liệu) — HÃY DÙNG CHÍNH XÁC số liệu, mã lỗ hổng GAP, phát hiện quá hạn và bất thường chứng từ đó, tuyệt đối không kết luận nhầm rằng cuộc kiểm toán chỉ có các dòng nằm trong danh sách mẫu ưu tiên. (2) Phân tích CHI TIẾT, có chiều sâu nghiệp vụ, phân biệt rõ dấu hiệu rủi ro/giả thuyết cần xác minh với kết luận vi phạm đã có bằng chứng. (3) Trích dẫn mã chứng từ/phát hiện/tài liệu Thư viện hoặc Tiền lệ cụ thể. (4) Khi đề xuất xử lý, nêu rõ nguyên nhân gốc rễ, kiến nghị thực tiễn và câu hỏi phỏng vấn/thủ tục kiểm tra tiếp theo bằng tiếng Việt có dấu. (5) TUYỆT ĐỐI KHÔNG tự tạo số liệu và KHÔNG tự xác nhận chứng từ là hợp lệ/tuân thủ pháp luật; khi trích con số cụ thể từ chứng từ, kèm vị trí nguồn [Tên tài liệu | Trang X | Vùng Y] từ source_locations nếu có, nếu thiếu ghi rõ "Chưa có tọa độ nguồn".',
          userText: `HỒ SƠ: ${aud ? JSON.stringify({ code: aud.code, name: aud.name, scope: aud.scope, objective: aud.objective, status: aud.status }) : JSON.stringify({ pham_vi: 'Toàn bộ kế hoạch' })}\nPHAM_VI_DU_LIEU: ${JSON.stringify({ tong_ct: rawScopeDocs.length, da_gui_chi_tiet_ct: smartCtx.selectedDocs.length, tong_ph: ctxFindings.length, da_gui_chi_tiet_ph: smartCtx.selectedFindings.length })}\nBAO_CAO_TRINH_THAM_SO_HOA: ${JSON.stringify(intelBrief)}\nAUDIT_INTELLIGENCE_CENTER: ${JSON.stringify(intelCenter)}\nPHÁT HIỆN ƯU TIÊN: ${JSON.stringify(smartCtx.selectedFindings)}\nCHỨNG TỪ ƯU TIÊN: ${JSON.stringify(smartCtx.selectedDocs)}${libRefs.length ? `\nTHƯ VIỆN & TIỀN LỆ LIÊN QUAN: ${JSON.stringify(libRefs)}` : ''}${recentChat ? `\nTRAO ĐỔI GẦN NHẤT:\n${recentChat}` : ''}\n\nCÂU HỎI: ${maskSensitiveText(q)}`
        });
        if (APP.chatHistory.length && APP.chatHistory[APP.chatHistory.length-1].text.startsWith('⏳')) APP.chatHistory.pop();
        APP.chatHistory.push({ role: 'ai', text: `${scopeLine}\n\n${unmaskSensitiveText(reply)}` });
        await addLog('Trợ lý AI hỏi đáp', q.slice(0, 120));
      } catch (err) {
        if (APP.chatHistory.length && APP.chatHistory[APP.chatHistory.length-1].text.startsWith('⏳')) APP.chatHistory.pop();
        APP.chatHistory.push({ role: 'ai', text: '⚠️ ' + err.message });
      } finally {
        btn.disabled = false;
        btn.textContent = 'Gửi';
        renderAssistantChat();
      }
    }

    /* -------------------- Settings, Backup & Logs -------------------- */
    function renderSettings() {
      document.getElementById('setProvider').value = APP.prefs.provider;
      populateModelSelect();
      document.getElementById('setApiKey').value = getApiKey();
      document.getElementById('setOcrLang').value = APP.prefs.ocrLang;
      document.getElementById('setTheme').value = APP.prefs.theme;
      document.getElementById('setMaskSensitive').checked = APP.prefs.maskSensitive !== false;
      document.getElementById('anthropicNote').classList.toggle('hidden', APP.prefs.provider !== 'anthropic');
      renderLogs();
    }

    function populateModelSelect() {
      const p = document.getElementById('setProvider').value;
      const models = PROVIDER_MODELS[p] || [];
      const sel = document.getElementById('setModelSelect');
      sel.innerHTML = models.map((m) => `<option value="${esc(m.id)}">${esc(m.label)}</option>`).join('');
      const hasPreset = models.some((m) => m.id === APP.prefs.model);
      sel.value = hasPreset ? APP.prefs.model : models[0].id;
      document.getElementById('setCustomModel').value = APP.prefs.customModel || '';
      onModelSelectChange();
    }

    function onProviderChange() {
      const p = document.getElementById('setProvider').value;
      APP.prefs.provider = p;
      APP.prefs.model = PROVIDER_MODELS[p][0].id;
      populateModelSelect();
      document.getElementById('anthropicNote').classList.toggle('hidden', p !== 'anthropic');
    }

    function onModelSelectChange() {
      const val = document.getElementById('setModelSelect').value;
      document.getElementById('customModelWrap').classList.toggle('hidden', val !== 'custom');
    }

    function saveSettings() {
      APP.prefs.provider = document.getElementById('setProvider').value;
      APP.prefs.model = document.getElementById('setModelSelect').value;
      APP.prefs.customModel = document.getElementById('setCustomModel').value.trim();
      savePrefsLocal();
      setApiKey(document.getElementById('setApiKey').value);
      toast('Đã lưu cấu hình AI cục bộ trên thiết bị', 'success');
    }

    function savePrefsSilent() {
      APP.prefs.ocrLang = document.getElementById('setOcrLang').value;
      APP.prefs.maskSensitive = document.getElementById('setMaskSensitive').checked;
      savePrefsLocal();
    }

    function toggleKeyVisibility() {
      const inp = document.getElementById('setApiKey');
      const btn = document.getElementById('btnToggleKey');
      if (inp.type === 'password') {
        inp.type = 'text'; btn.textContent = 'Ẩn';
      } else {
        inp.type = 'password'; btn.textContent = 'Hiện';
      }
    }

    function deleteApiKey() {
      openConfirm('Xóa API Key', 'Xóa khóa API khỏi thiết bị này?', () => {
        document.getElementById('setApiKey').value = '';
        setApiKey('');
        toast('Đã xóa API Key khỏi thiết bị', 'success');
      });
    }

    function applyThemeFromSelect() {
      const t = document.getElementById('setTheme').value;
      APP.prefs.theme = t;
      savePrefsLocal();
      applyTheme(t);
      renderCharts();
    }

    function applyTheme(t) {
      if (t === 'system') document.documentElement.removeAttribute('data-theme');
      else document.documentElement.setAttribute('data-theme', t);
    }

    /* [v8.16] Đã dọn override cũ không còn dùng: exportBackupJson (v1.0) */

    /* [v8.16] Đã dọn override cũ không còn dùng: importBackupJson (v1) */

    function confirmSeedReset() {
      openConfirm('Khôi phục dữ liệu mẫu', 'Thao tác này sẽ thay thế toàn bộ dữ liệu hiện tại bằng 3 cuộc kiểm toán mẫu (Mua hàng, Chi phí, CNTT). API key vẫn được giữ nguyên.', () => resetToSampleData(true));
    }

    function confirmClearAll() {
      openConfirm('Xóa toàn bộ dữ liệu (13/13 bảng)', 'Xóa sạch TẤT CẢ 13 bảng dữ liệu kiểm toán (cuộc KT, phát hiện, chứng từ, nhật ký, rủi ro, RCM, mẫu, thủ tục, nhân sự, tiền lệ, thư viện, soát xét, kế hoạch năm)? (API key giữ riêng)', async () => {
        const stores = (typeof ALL_AUDITPRO_STORES !== 'undefined' && Array.isArray(ALL_AUDITPRO_STORES))
          ? ALL_AUDITPRO_STORES
          : ['audits','findings','documents','logs','risk_universe','annual_plan','reviews','samples','rcm','employees','cases','library','procedures'];
        for (const s of stores) { await dbClear(s); if (Array.isArray(APP[s])) APP[s] = []; }
        try { localStorage.setItem(LS_SKIP_SAMPLE_SEED, '1'); } catch (e) {}
        renderAll();
        if (typeof renderSmartAlerts === 'function') renderSmartAlerts();
        toast(`Đã xóa sạch toàn bộ ${stores.length}/13 bảng (mở lại sẽ KHÔNG tự nạp dữ liệu mẫu)`, 'success');
      });
    }

    function renderLogs() {
      const box = document.getElementById('logsContainer');
      if (!box) return;
      const sorted = [...APP.logs].sort((a, b) => (b.time || '').localeCompare(a.time || ''));
      if (!sorted.length) {
        box.innerHTML = '<div class="empty">Chưa có nhật ký thao tác.</div>';
        return;
      }
      box.innerHTML = sorted.slice(0, 60).map((l) => `
        <div class="log-item">
          <div style="display:flex; justify-content:space-between; gap:8px;">
            <strong>${esc(l.action)}</strong>
            <span class="text-xs text-muted">${new Date(l.time).toLocaleString('vi-VN')}</span>
          </div>
          <div class="text-muted">${esc(l.detail)}</div>
          ${l.userChange ? `<div class="text-xs" style="color:var(--accent);">Người dùng chỉnh sửa: ${esc(l.userChange)}</div>` : ''}
        </div>
      `).join('');
    }

    async function clearLogs() {
      openConfirm('Xóa nhật ký thao tác', 'Xóa nhật ký sẽ làm đứt chuỗi dấu vết kiểm toán hiện tại. Nên sao lưu JSON trước khi xóa. Bạn chắc chắn muốn xóa?', async () => {
        await dbClear('logs');
        renderLogs();
        toast('Đã xóa nhật ký thao tác', 'success');
      });
    }

    /* -------------------- Shared Populators -------------------- */
    function populateAuditSelects() {
      const optsAll = '<option value="">Tất cả cuộc kiểm toán</option>' +
        APP.audits.map((a) => `<option value="${esc(a.id)}">${esc(a.code)} — ${esc(a.name)}</option>`).join('');
      const opts = APP.audits.map((a) => `<option value="${esc(a.id)}">${esc(a.code)} — ${esc(a.name)}</option>`).join('') || '<option value="">Chưa có cuộc kiểm toán</option>';

      const fDocAudit = document.getElementById('fDocAudit');
      if (fDocAudit) fDocAudit.innerHTML = opts;
      const fnAuditId = document.getElementById('fnAuditId');
      if (fnAuditId) fnAuditId.innerHTML = opts;
      const docFilterAudit = document.getElementById('docFilterAudit');
      if (docFilterAudit) {
        const cur = docFilterAudit.value;
        docFilterAudit.innerHTML = optsAll;
        docFilterAudit.value = cur;
      }
      const asstSel = document.getElementById('assistantAuditSelect');
      if (asstSel) {
        const cur = asstSel.value;
        asstSel.innerHTML = optsAll;
        asstSel.value = cur;
      }
    }

    function renderAll() {
      populateAuditSelects();
      refreshDashboard();
      renderAudits();
      renderFindings();
      renderDocs();
      renderLogs();
      updateHeaderStatus();
    }


