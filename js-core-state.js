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
        { id: 'gemini-3.6-flash', label: 'Gemini 3.6 Flash (Dự phòng)' },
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
    if (typeof window !== 'undefined') window.APP = APP;
    if (typeof window !== 'undefined') window.__reloadSmartScan = function(){ try{ if(window.SmartScanAccounting&&window.SmartScanAccounting.loadStore){window.SmartScanAccounting.loadStore(); if(window.SmartScanAccounting.render)window.SmartScanAccounting.render();} }catch (e) { if (typeof console !== 'undefined' && console.warn) console.warn('[AuditPro:js-core-state]', e && e.message ? e.message : e); } }; // v9.73: accounting/smart-scan doc global.APP
