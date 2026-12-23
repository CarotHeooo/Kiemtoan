const CACHE_NAME = 'auditpro-cache-v9.91';
const CORE_ASSETS = [
  './',
  './index.html',
  './accounting-pro.css?v=991',
  './accounting-pro.js?v=991',
  './smart-scan-accounting.css?v=991',
  './smart-scan-accounting.js?v=991',
  './expert-system.css?v=991',
  './expert-system.js?v=991',
  './expert-library.css?v=991',
  './expert-library.js?v=991',
  './js-core-state.js?v=991',
  './js-core-utils.js?v=991',
  './js-data-db.js?v=991',
  './js-data-sample-data.js?v=991',
  './js-ui-navigation-dashboard.js?v=991',
  './js-auditing-audits-findings.js?v=991',
  './js-smart-scan-camera.js?v=991',
  './js-smart-scan-import-image.js?v=991',
  './js-smart-scan-ocr-extraction.js?v=991',
  './js-documents-documents.js?v=991',
  './js-auditing-data-quality.js?v=991',
  './js-auditing-anomaly.js?v=991',
  './js-ai-assistant.js?v=991',
  './js-ui-settings.js?v=991',
  './js-auditing-phase2-views.js?v=991',
  './js-auditing-procedures.js?v=991',
  './js-auditing-sampling.js?v=991',
  './js-reports-reviews-reports.js?v=991',
  './js-auditing-risk-planning.js?v=991',
  './js-documents-contract-crop-search.js?v=991',
  './js-security-pin-roles.js?v=991',
  './js-auditing-finding-qa.js?v=991',
  './js-auditing-analytics-rcm.js?v=991',
  './js-modules-programs-staff-cases-library.js?v=991',
  './js-ai-providers.js?v=991',
  './js-data-excel-backup.js?v=991',
  './js-documents-pdf-zip-sla.js?v=991',
  './js-auditing-rootcause-minutes.js?v=991',
  './js-data-legal-library.js?v=991',
  './js-ui-smart-alerts-tabbar.js?v=991',
  './js-auditing-enterprise-detectors.js?v=991',
  './js-auditing-intelligence.js?v=991',
  './js-auditing-traceability.js?v=991',
  './js-cloud-cloud-core.js?v=991',
  './js-cloud-cloud-sync.js?v=991',
  './js-cloud-r2-files.js?v=991',
  './js-data-guide-autobackup.js?v=991',
  './js-app-init.js?v=991',
  './css-main.css?v=991',
  './css-findings-compact.css?v=991',
  './manifest.json',
  './og-share-tu-v921.jpg',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      // Từng asset riêng: 1 file thiếu (VD icon) không làm hỏng toàn bộ precache offline
      return Promise.allSettled(CORE_ASSETS.map((u) => cache.add(u)))
        .then((rs) => {
          const failed = rs.filter((r) => r.status === 'rejected').length;
          if (failed) console.warn('[AuditPro SW] Precache thiếu ' + failed + '/' + CORE_ASSETS.length + ' asset');
        });
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Không cache các lời gọi API AI
  if (
    url.hostname.includes('anthropic.com') ||
    url.hostname.includes('openai.com') ||
    url.hostname.includes('generativelanguage.googleapis.com') ||
    url.hostname.includes('api.groq.com') ||
    url.hostname.includes('openrouter.ai') ||
    url.hostname.endsWith('.workers.dev')
  ) {
    return;
  }

  // Network-first cho HTML, Cache-first cho tài nguyên tĩnh cùng origin & CDN
  if (req.mode === 'navigate' || url.pathname.endsWith('index.html')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
          return res;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  if (url.origin === self.location.origin) {
    // Network-first cho JS/CSS để không bao giờ kẹt bản sửa lỗi cũ trên iPhone Safari
    if (url.pathname.endsWith('.js') || url.pathname.endsWith('.css')) {
      event.respondWith(
        fetch(req)
          .then((res) => {
            if (res && res.status === 200) {
              const clone = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
            }
            return res;
          })
          .catch(() => caches.match(req))
      );
      return;
    }
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.status === 200) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
          }
          return res;
        });
      })
    );
    return;
  }

  // Cache-first có fallback cho CDN (Chart.js, Tesseract.js)
  if (url.hostname.includes('jsdelivr.net') || url.hostname.includes('cdnjs.cloudflare.com')) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req)
          .then((res) => {
            if (res && res.status === 200) {
              const clone = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
            }
            return res;
          })
          .catch(() => cached);
      })
    );
  }
});
