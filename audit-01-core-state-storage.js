/* AuditPro v9.59 — Module 01/20: audit-01-core-state-storage.js
 * Trạng thái APP, helper, prefs/API key, IndexedDB, dữ liệu mẫu.
 * Thứ tự nạp cố định trong index.html; không đổi thứ tự nếu chưa kiểm thử hồi quy.
 */

    /* ============================================================
     * AuditPro — Giai đoạn 1 (HTML/CSS/JS thuần, không backend)
     * Lưu trữ: IndexedDB (fallback bộ nhớ) + API key chỉ trong localStorage
     * ============================================================ */

    const DB_NAME = 'AuditProDB';
    const DB_VERSION = 5;
    const LS_PIN_HASH = 'auditpro_pin_hash_v1';
    const DATA_SCHEMA_VERSION = 4;
    const LS_LAST_BACKUP = 'auditpro_last_backup_v1';
    const LS_API_KEY = 'auditpro_api_key_v1';
    const LS_PREFS = 'auditpro_prefs_v1';

    const PROVIDER_MODELS = {
      anthropic: [
        { id: 'claude-sonnet-4-20250514', label: 'Claude Sonnet 4 (Khuyến nghị Vision & OCR)' },
        { id: 'claude-3-7-sonnet-20250219', label: 'Claude 3.7 Sonnet' },
        { id: 'claude-3-5-haiku-20241022', label: 'Claude 3.5 Haiku (Nhanh, tiết kiệm)' },
        { id: 'custom', label: 'Tùy chỉnh mã mô hình...' }
      ],
      openai: [
        { id: 'gpt-4o', label: 'GPT-4o (Vision chất lượng cao)' },
        { id: 'gpt-4o-mini', label: 'GPT-4o mini (Nhanh, tiết kiệm)' },
        { id: 'custom', label: 'Tùy chỉnh mã mô hình...' }
      ],
      gemini: [
        { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash (Khuyến nghị)' },
        { id: 'gemini-3.6-flash', label: 'Gemini 3.6 Flash' },
        { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash (Ổn định)' },
        { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro (Phân tích sâu)' },
        { id: 'custom', label: 'Tùy chỉnh mã mô hình...' }
      ]
    };

    const APP = {
      db: null,
      memMode: false,
      audits: [],
      findings: [],
      documents: [],
      logs: [],
      risk_universe: [],
      procedures: [],
      annual_plan: [],
      reviews: [],
      samples: [],
      rcm: [],
      employees: [],
      cases: [],
      library: [],
      analyticsRows: [],
      analyticsAnomalies: [],
      charts: { status: null, risk: null, overdue: null },
      prefs: {
        provider: 'anthropic',
        model: 'claude-sonnet-4-20250514',
        customModel: '',
        ocrLang: 'vie+eng',
        theme: 'system',
        maskSensitive: true,
        userRole: 'Người thực hiện',
        splitThreshold: 20000000
      },
      hmFilter: null,
      maskMap: {},
      pendingAiProcedures: [],
      lastSamplingResult: null,
      cropState: null,
      // Scan state
      scanQueue: [], // [{ id, origDataUrl, curDataUrl, rotation, contrast, cropLevel, sizeKB }]
      activePageIdx: -1,
      lastAiSuggestion: null,
      lastConfidence: {},
      liveStream: null,
      chatHistory: [],
      editingConfirmCb: null
    };

    /* -------------------- Helpers -------------------- */
    function uid(prefix = 'id') {
      return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
    }

    function fmtMoney(n) {
      const num = Number(n) || 0;
      return num.toLocaleString('vi-VN') + 'đ';
    }

    function fmtDate(dStr) {
      if (!dStr) return '—';
      const parts = dStr.split('-');
      if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
      return dStr;
    }

    function esc(s) {
      return String(s ?? '').replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
      }[c]));
    }

    function escJs(s) {
      return String(s ?? '')
        .replace(/\\/g, '\\\\')
        .replace(/'/g, "\\'")
        .replace(/\r/g, '\\r')
        .replace(/\n/g, '\\n')
        .replace(/\u2028/g, '\\u2028')
        .replace(/\u2029/g, '\\u2029')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    }

    function todayISO() {
      const d = new Date();
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    }

    function isOverdue(f) {
      if (!f || !f.due_date) return false;
      if (['Đã đóng', 'Đã khắc phục', 'Hoàn thành'].includes(f.status)) return false;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(f.due_date)) return f.status === 'Quá hạn';
      return f.due_date < todayISO() || f.status === 'Quá hạn';
    }

    function toast(msg, type = 'info') {
      const wrap = document.getElementById('toastWrap');
      const el = document.createElement('div');
      el.className = 'toast ' + (type === 'error' ? 'err' : type === 'success' ? 'ok' : type === 'warn' ? 'warn' : '');
      el.textContent = msg;
      wrap.appendChild(el);
      setTimeout(() => {
        el.style.opacity = '0';
        el.style.transition = 'opacity 0.25s';
        setTimeout(() => el.remove(), 260);
      }, 3300);
    }

    function openConfirm(title, message, onOk) {
      document.getElementById('confirmTitle').textContent = title;
      document.getElementById('confirmMessage').textContent = message;
      const btn = document.getElementById('confirmOkBtn');
      btn.onclick = () => {
        closeModal('confirmModal');
        if (onOk) onOk();
      };
      document.getElementById('confirmModal').classList.add('open');
    }

    function closeModal(id) {
      document.getElementById(id).classList.remove('open');
    }

    /* -------------------- Safe Storage (Prefs + API Key) -------------------- */
    function loadPrefs() {
      try {
        const raw = localStorage.getItem(LS_PREFS);
        if (raw) APP.prefs = Object.assign(APP.prefs, JSON.parse(raw));
      } catch (e) {}
      // Auto-migrate retired Gemini model IDs stored in old localStorage
      if (APP.prefs.provider === 'gemini' && (APP.prefs.model === 'gemini-2.0-flash' || APP.prefs.model === 'gemini-1.5-pro')) {
        APP.prefs.model = 'gemini-3.8-flash';
        savePrefsLocal();
      }
      if (APP.prefs.provider === 'gemini' && APP.prefs.model === 'custom' && APP.prefs.customModel === 'gemini-2.0-flash') {
        APP.prefs.customModel = 'gemini-3.8-flash';
        savePrefsLocal();
      }
    }
    function savePrefsLocal() {
      try {
        localStorage.setItem(LS_PREFS, JSON.stringify(APP.prefs));
      } catch (e) {}
    }
    function getApiKey() {
      try { return localStorage.getItem(LS_API_KEY) || ''; } catch (e) { return ''; }
    }
    function setApiKey(k) {
      try {
        if (k) localStorage.setItem(LS_API_KEY, k.trim());
        else localStorage.removeItem(LS_API_KEY);
      } catch (e) {}
      updateHeaderStatus();
    }
    function getEffectiveModel() {
      let m = APP.prefs.model === 'custom' ? (APP.prefs.customModel || '').trim() : APP.prefs.model;
      if (APP.prefs.provider === 'gemini' && (m === 'gemini-2.0-flash' || m === 'gemini-1.5-pro')) {
        m = 'gemini-3.8-flash';
      }
      return m;
    }

    function _aiProviderLabel(p) {
      const k = String(p || '').toLowerCase();
      if (k === 'anthropic') return 'Claude';
      if (k === 'openai') return 'OpenAI';
      if (k === 'groq') return 'Groq';
      if (k === 'openrouter') return 'OpenRouter';
      if (k === 'gemini') return 'Gemini';
      return p ? String(p) : 'AI';
    }

    function _getEffectiveHeaderAiProvider() {
      if (typeof APP !== 'undefined' && APP._activeAiProvider) return APP._activeAiProvider;
      if (typeof getApiKey === 'function' && getApiKey()) return APP.prefs.provider;
      if (typeof getAiPool === 'function') {
        const first = getAiPool().find((it) => it && (it.key || '').trim() && it.provider);
        if (first) return first.provider;
      }
      return '';
    }

    function updateHeaderStatus() {
      const pill = document.getElementById('aiStatusPill');
      if (!pill) return;
      const effProvider = _getEffectiveHeaderAiProvider();
      const hasKey = !!(typeof getApiKey === 'function' && getApiKey()) || !!effProvider;
      const online = navigator.onLine !== false;
      if (!online) {
        pill.innerHTML = '<span class="dot off"></span>Ngoại tuyến';
      } else if (hasKey) {
        const pName = _aiProviderLabel(effProvider || APP.prefs.provider);
        pill.innerHTML = `<span class="dot"></span>AI: ${esc(pName)}`;
      } else {
        pill.innerHTML = '<span class="dot warn"></span>Chưa có key';
      }
    }

    /* -------------------- IndexedDB Layer -------------------- */
    function openDB() {
      return new Promise((resolve) => {
        if (!('indexedDB' in window)) {
          APP.memMode = true;
          return resolve(null);
        }
        try {
          const req = indexedDB.open(DB_NAME, DB_VERSION);
          req.onupgradeneeded = (e) => {
            const db = e.target.result;
            ['audits', 'findings', 'documents', 'logs', 'risk_universe', 'annual_plan', 'reviews', 'samples', 'rcm', 'employees', 'cases', 'library', 'procedures'].forEach((s) => {
              if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id' });
            });
          };
          req.onsuccess = (e) => {
            const db = e.target.result;
            db.onversionchange = () => {
              try { db.close(); } catch (_) {}
              APP.db = null;
            };
            APP.db = db;
            resolve(APP.db);
          };
          req.onblocked = () => {
            console.warn('[AuditPro] IndexedDB bị chặn bởi tab khác — chuyển tạm chế độ bộ nhớ.');
            APP.memMode = true;
            resolve(null);
          };
          req.onerror = () => {
            APP.memMode = true;
            resolve(null);
          };
        } catch (err) {
          APP.memMode = true;
          resolve(null);
        }
      });
    }

    function dbGetAll(store) {
      return new Promise((resolve, reject) => {
        if (!APP.db || APP.memMode) return resolve(APP[store] || []);
        try {
          const tx = APP.db.transaction(store, 'readonly');
          const req = tx.objectStore(store).getAll();
          req.onsuccess = () => resolve(req.result || []);
          req.onerror = () => {
            APP._lastDbReadError = { store, time: new Date().toISOString(), message: String((req.error && req.error.message) || 'Lỗi đọc IndexedDB') };
            reject(req.error || new Error(`Lỗi đọc IndexedDB (${store}).`));
          };
        } catch (e) {
          APP._lastDbReadError = { store, time: new Date().toISOString(), message: String((e && e.message) || e) };
          reject(e);
        }
      });
    }

    function dbPut(store, item, preserveTimestamp) {
      return new Promise((resolve, reject) => {
        if (!Array.isArray(APP[store])) APP[store] = [];
        if (!item || typeof item !== 'object' || !item.id) {
          return reject(new Error(`dbPut(${store}): bản ghi thiếu id hợp lệ.`));
        }
        const record = Object.assign({}, item);
        if (!preserveTimestamp && store !== 'logs') {
          record.updated_at = new Date().toISOString();
        }
        const applyMem = () => {
          if (record.updated_at !== undefined) item.updated_at = record.updated_at;
          const idx = APP[store].findIndex((x) => x.id === record.id);
          if (idx >= 0) APP[store][idx] = record; else APP[store].push(record);
        };
        if (!APP.db || APP.memMode) {
          applyMem();
          return resolve(record);
        }
        try {
          const tx = APP.db.transaction(store, 'readwrite');
          const req = tx.objectStore(store).put(record);
          tx.oncomplete = () => {
            applyMem();
            resolve(record);
          };
          tx.onerror = () => reject((tx && tx.error) || (req && req.error) || new Error(`Lỗi ghi IndexedDB (${store}).`));
          tx.onabort = () => reject((tx && tx.error) || new Error(`Giao dịch IndexedDB bị hủy (${store}).`));
        } catch (e) {
          reject(e);
        }
      });
    }

    function dbDelete(store, id, fromCloud) {
      return new Promise((resolve, reject) => {
        if (!Array.isArray(APP[store])) APP[store] = [];
        const applyMem = () => {
          APP[store] = APP[store].filter((x) => x.id !== id);
          if (!fromCloud && typeof recordCloudTombstone === 'function') {
            recordCloudTombstone(store, id);
          }
        };
        if (!APP.db || APP.memMode) {
          applyMem();
          return resolve();
        }
        try {
          const tx = APP.db.transaction(store, 'readwrite');
          const req = tx.objectStore(store).delete(id);
          tx.oncomplete = () => {
            applyMem();
            resolve();
          };
          tx.onerror = () => reject((tx && tx.error) || (req && req.error) || new Error(`Lỗi xóa IndexedDB (${store}).`));
          tx.onabort = () => reject((tx && tx.error) || new Error(`Giao dịch xóa IndexedDB bị hủy (${store}).`));
        } catch (e) {
          reject(e);
        }
      });
    }

    function dbClear(store) {
      return new Promise((resolve, reject) => {
        const applyMem = () => { APP[store] = []; };
        if (!APP.db || APP.memMode) {
          applyMem();
          return resolve();
        }
        try {
          const tx = APP.db.transaction(store, 'readwrite');
          const req = tx.objectStore(store).clear();
          tx.oncomplete = () => {
            applyMem();
            resolve();
          };
          tx.onerror = () => reject((tx && tx.error) || (req && req.error) || new Error(`Lỗi xóa store IndexedDB (${store}).`));
          tx.onabort = () => reject((tx && tx.error) || new Error(`Giao dịch xóa store bị hủy (${store}).`));
        } catch (e) {
          reject(e);
        }
      });
    }

    async function addLog(action, detail, aiProposal = null, userChange = null) {
      const sortedPrev = [...(APP.logs || [])].sort((a, b) => (b.time || '').localeCompare(a.time || ''));
      const prevHash = (sortedPrev[0] && sortedPrev[0].hash) ? String(sortedPrev[0].hash) : 'GENESIS';
      const entry = {
        id: uid('log'),
        time: new Date().toISOString(),
        action,
        detail: String(detail || '').slice(0, 400),
        aiProposal: aiProposal ? String(aiProposal).slice(0, 400) : '',
        userChange: userChange ? String(userChange).slice(0, 400) : '',
        prev_hash: prevHash,
        hash: ''
      };
      if (typeof computeSha256Hex === 'function') {
        try {
          entry.hash = await computeSha256Hex(`${prevHash}|${entry.time}|${entry.action}|${entry.detail}|${entry.userChange}`);
        } catch (_) {}
      }
      await dbPut('logs', entry);
      if (APP.logs.length > 2000) {
        APP.logs.sort((a, b) => (b.time || '').localeCompare(a.time || ''));
        const extra = APP.logs.slice(2000);
        for (const e of extra) await dbDelete('logs', e.id);
      }
      renderLogs();
    }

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
          criteria: 'Chế độ chứng từ kế toán (TT200/2014) và Quy chế chi tiêu nội bộ yêu cầu đủ chữ ký trước khi thủ quỹ xuất tiền.',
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
      if (isSampleSeedSkipped()) return;
      if (APP.audits.length === 0 && APP.findings.length === 0 && APP.documents.length === 0) {
        await resetToSampleData(false);
      }
    }

    async function resetToSampleData(showMsg = true) {
      try { localStorage.removeItem(LS_SKIP_SAMPLE_SEED); } catch (e) {}
      await dbClear('audits');
      await dbClear('findings');
      await dbClear('documents');
      const s = getSampleData();
      for (const a of s.audits) await dbPut('audits', a);
      for (const f of s.findings) await dbPut('findings', f);
      for (const d of s.documents) await dbPut('documents', d);
      await addLog('Khởi tạo dữ liệu', 'Đã nạp 3 cuộc kiểm toán mẫu (Mua hàng, Chi phí, CNTT), 5 phát hiện và 6 chứng từ.');
      renderAll();
      if (showMsg) toast('Đã khôi phục dữ liệu mẫu thực tế', 'success');
    }

