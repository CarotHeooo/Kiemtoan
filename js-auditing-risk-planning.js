
    /* -------------------- MODULE 4: RỦI RO & KẾ HOẠCH NĂM -------------------- */
    function riskTier(score) {
      const _s = Number(score);
      if (!Number.isFinite(_s) || _s <= 0) return { label: 'Chưa đánh giá', cls: 'hm-low', badge: 'badge-muted' };
      if (_s >= 15) return { label: 'Cực cao', cls: 'hm-crit', badge: 'badge-cao' };
      if (_s >= 10) return { label: 'Cao', cls: 'hm-high', badge: 'badge-tb' };
      if (_s >= 5) return { label: 'Trung bình', cls: 'hm-med', badge: 'badge-info' };
      return { label: 'Thấp', cls: 'hm-low', badge: 'badge-thap' };
    }

    function renderHeatmap() {
      const grid = document.getElementById('heatmapGrid');
      if (!grid) return;
      let html = '<div class="hm-axis">K\\T</div>';
      for (let imp = 1; imp <= 5; imp++) html += `<div class="hm-axis">T${imp}</div>`;
      for (let prob = 5; prob >= 1; prob--) {
        html += `<div class="hm-axis">K${prob}</div>`;
        for (let imp = 1; imp <= 5; imp++) {
          const score = prob * imp;
          const tier = riskTier(score);
          const count = APP.risk_universe.filter((r) => Number(r.prob) === prob && Number(r.impact) === imp).length;
          const active = APP.hmFilter && APP.hmFilter.prob === prob && APP.hmFilter.impact === imp;
          html += `<button type="button" class="hm-cell ${tier.cls} ${active?'active':''}" data-ap-act="toggleHmCell" data-ap-a="${prob}" data-ap-b="${imp}">${score}<small>${count ? count + ' mục' : ''}</small></button>`;
        }
      }
      grid.innerHTML = html;
      document.getElementById('btnClearHmFilter').style.display = APP.hmFilter ? 'inline-flex' : 'none';
    }

    function toggleHmCell(prob, impact) {
      if (APP.hmFilter && APP.hmFilter.prob === prob && APP.hmFilter.impact === impact) APP.hmFilter = null;
      else APP.hmFilter = { prob, impact };
      renderHeatmap();
      renderRiskUniverse();
    }
    function clearHmFilter() { APP.hmFilter = null; renderHeatmap(); renderRiskUniverse(); }

    function renderRiskUniverse() {
      const q = (document.getElementById('riskSearch').value || '').toLowerCase().trim();
      const tp = document.getElementById('riskFilterType').value;
      const sort = document.getElementById('riskSort').value;

      let list = APP.risk_universe.filter((r) => {
        if (APP.hmFilter && (Number(r.prob) !== APP.hmFilter.prob || Number(r.impact) !== APP.hmFilter.impact)) return false;
        if (tp && r.type !== tp) return false;
        if (!q) return true;
        return [r.name, r.owner, r.type, r.notes].join(' ').toLowerCase().includes(q);
      });
      list.sort((a, b) => sort === 'name_asc' ? a.name.localeCompare(b.name, 'vi') : (b.score||0) - (a.score||0));
      document.getElementById('riskCountBadge').textContent = list.length;

      const el = document.getElementById('riskUniverseList');
      el.innerHTML = list.map((r, i) => {
        const tier = riskTier(r.score || (r.prob * r.impact));
        return `
          <div class="item-card" data-ap-act="openRiskModal" data-ap-a="${esc(r.id)}">
            <div class="item-top">
              <div>
                <div class="text-xs text-muted">#${i+1} • ${esc(r.type)} • ${esc(r.owner || '—')}</div>
                <h3 class="item-title">${esc(r.name)}</h3>
              </div>
              <span class="badge ${tier.badge}">${r.score || r.prob*r.impact}đ • ${tier.label}</span>
            </div>
            <div class="text-xs text-muted">Khả năng: ${r.prob}/5 × Tác động: ${r.impact}/5 ${r.notes ? '• ' + esc(r.notes) : ''}</div>
          </div>`;
      }).join('') || '<div class="empty">Không có đối tượng kiểm toán phù hợp bộ lọc.</div>';
    }

    function openRiskModal(id = null) {
      const r = id ? APP.risk_universe.find((x) => x.id === id) : null;
      document.getElementById('riskModalTitle').textContent = r ? 'Sửa đối tượng kiểm toán' : 'Thêm đối tượng kiểm toán';
      document.getElementById('rkId').value = r ? r.id : '';
      document.getElementById('rkName').value = r ? r.name : '';
      document.getElementById('rkType').value = r ? r.type : 'Quy trình';
      document.getElementById('rkOwner').value = r ? (r.owner || '') : '';
      document.getElementById('rkProb').value = r ? r.prob : 3;
      document.getElementById('rkImpact').value = r ? r.impact : 3;
      document.getElementById('rkNotes').value = r ? (r.notes || '') : '';
      document.getElementById('btnDelRisk').classList.toggle('hidden', !r);
      updateRiskScorePreview();
      document.getElementById('riskModal').classList.add('open');
    }

    function updateRiskScorePreview() {
      const p = Number(document.getElementById('rkProb').value) || 1;
      const i = Number(document.getElementById('rkImpact').value) || 1;
      const sc = p * i;
      document.getElementById('rkScorePreview').textContent = `Điểm rủi ro: ${sc} / 25 (${riskTier(sc).label})`;
    }

    async function saveRiskItem() {
      const name = document.getElementById('rkName').value.trim();
      if (!name) return toast('Nhập tên đối tượng kiểm toán', 'warn');
      const id = document.getElementById('rkId').value || uid('rk');
      const prob = Number(document.getElementById('rkProb').value) || 1;
      const impact = Number(document.getElementById('rkImpact').value) || 1;
      await dbPut('risk_universe', {
        id, name,
        type: document.getElementById('rkType').value,
        owner: document.getElementById('rkOwner').value.trim(),
        prob, impact, score: prob * impact,
        notes: document.getElementById('rkNotes').value.trim()
      });
      await addLog('Cập nhật rủi ro', `${name} (${prob}×${impact}=${prob*impact})`);
      closeModal('riskModal');
      renderHeatmap(); renderRiskUniverse();
      toast('Đã lưu đối tượng kiểm toán', 'success');
    }

    async function deleteCurrentRisk() {
      const id = document.getElementById('rkId').value;
      if (!id) return;
      const linkedProcs = (APP.procedures || []).filter((p) => Array.isArray(p.direct_risk_ids) && p.direct_risk_ids.includes(id));
      openConfirm('Xóa rủi ro', linkedProcs.length ? `Có ${linkedProcs.length} thủ tục đang liên kết rủi ro này. Xóa sẽ gỡ liên kết khỏi các thủ tục đó. Tiếp tục?` : 'Bạn chắc chắn muốn xóa rủi ro này?', async () => {
        for (const p of linkedProcs) {
          p.direct_risk_ids = p.direct_risk_ids.filter((rid) => rid !== id);
          p.updated_at = new Date().toISOString();
          await dbPut('procedures', p);
        }
        await dbDelete('risk_universe', id);
        closeModal('riskModal');
        renderHeatmap(); renderRiskUniverse();
        toast('Đã xóa đối tượng rủi ro', 'success');
      });
    }

    function renderAnnualPlanBoard() {
      const board = document.getElementById('annualPlanBoard');
      if (!board) return;
      const quarters = ['Q1', 'Q2', 'Q3', 'Q4'];
      board.innerHTML = quarters.map((q) => {
        const items = APP.annual_plan.filter((p) => p.quarter === q).sort((a, b) => (b.score||0) - (a.score||0));
        return `
          <div class="quarter-col" ondragover="event.preventDefault(); this.classList.add('drag-over');" ondragleave="this.classList.remove('drag-over');" ondrop="onPlanDrop(event,'${q}', this)">
            <div class="quarter-head"><span>Quý ${q.slice(1)}</span><span class="badge badge-muted">${items.length}</span></div>
            ${items.map((p) => {
              const tier = riskTier(p.score || 0);
              return `
                <div class="plan-card" draggable="true" ondragstart="event.dataTransfer.setData('text/plain','${esc(p.id)}')">
                  <div style="font-weight:700;">${esc(p.name)}</div>
                  <div class="flex-gap mt-2" style="justify-content:space-between;">
                    <span class="badge ${tier.badge}">${p.score || 0}đ</span>
                    <select style="width:70px; min-height:30px; padding:2px 4px; font-size:13px !important;" onchange="movePlanToQuarter('${escJs(p.id)}', this.value)">
                      ${quarters.map((qq) => `<option value="${qq}" ${qq===q?'selected':''}>${qq}</option>`).join('')}
                    </select>
                  </div>
                  <div class="mt-2">
                    ${p.audit_id
                      ? `<button class="btn-ghost btn-sm" style="padding:0;" data-ap-act="openAuditDetail" data-ap-a="${esc(p.audit_id)}">Đã tạo cuộc KT →</button>`
                      : `<button class="btn-secondary btn-sm" style="width:100%;" data-ap-act="createAuditFromPlan" data-ap-a="${esc(p.id)}">+ Tạo cuộc kiểm toán</button>`}
                  </div>
                </div>`;
            }).join('') || '<div class="text-xs text-muted">Trống — kéo thẻ vào đây</div>'}
          </div>`;
      }).join('');
    }

    async function onPlanDrop(ev, quarter, el) {
      ev.preventDefault();
      el.classList.remove('drag-over');
      const pid = ev.dataTransfer.getData('text/plain');
      if (pid) await movePlanToQuarter(pid, quarter);
    }

    async function movePlanToQuarter(planId, quarter) {
      const p = APP.annual_plan.find((x) => x.id === planId);
      if (!p) return;
      p.quarter = quarter;
      await dbPut('annual_plan', p);
      renderAnnualPlanBoard();
      toast(`Đã chuyển "${p.name}" sang ${quarter}`, 'info');
    }

    async function autoProposeAnnualPlan() {
      const sorted = [...APP.risk_universe].sort((a, b) => (b.score||0) - (a.score||0));
      const qs = ['Q1', 'Q2', 'Q3', 'Q4'];
      let added = 0;
      for (let i = 0; i < sorted.length; i++) {
        const r = sorted[i];
        if (APP.annual_plan.some((p) => p.risk_id === r.id)) continue;
        await dbPut('annual_plan', {
          id: uid('pl'), risk_id: r.id, name: r.name, score: r.score || (r.prob * r.impact),
          quarter: qs[i % 4], status: 'Dự kiến', audit_id: ''
        });
        added++;
      }
      renderAnnualPlanBoard();
      await addLog('Đề xuất kế hoạch năm', `Tự động gán ${added} mục mới theo thứ tự điểm rủi ro.`);
      toast(added ? `Đã thêm ${added} mục vào kế hoạch năm` : 'Tất cả đối tượng rủi ro đã có trong kế hoạch.', 'success');
    }

    async function createAuditFromPlan(planId) {
      const p = APP.annual_plan.find((x) => x.id === planId);
      if (!p) return;
      const newAudit = {
        id: uid('aud'),
        code: `KT-2026-0${APP.audits.length + 1}`,
        name: `Kiểm toán ${p.name}`,
        scope: `Theo kế hoạch năm 2026 (${p.quarter}) — điểm rủi ro ${p.score}/25.`,
        objective: 'Đánh giá thiết kế và hiệu lực vận hành các kiểm soát trọng yếu.',
        start_date: todayISO(), end_date: '', team: '', status: 'Lập kế hoạch', progress: 10,
        budget_hours: null, actual_hours: 0, review_status: 'Đang thực hiện', review_history: [], locked: false,
        checklist: [{ id: uid('chk'), code: 'TT-01', text: 'Thu thập quy chế và hồ sơ mẫu', objective: '', assignee: '', date: todayISO(), result: 'Chưa test', note: '', doc_refs: [] }]
      };
      await dbPut('audits', newAudit);
      p.audit_id = newAudit.id;
      p.status = 'Đang chạy';
      await dbPut('annual_plan', p);
      await addLog('Tạo cuộc KT từ kế hoạch', `${newAudit.code} — ${newAudit.name}`);
      renderAll();
      renderAnnualPlanBoard();
      toast('Đã tạo cuộc kiểm toán từ kế hoạch năm', 'success');
    }
