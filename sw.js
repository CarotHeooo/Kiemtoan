const CACHE_NAME = 'auditpro-cache-v9.59-modular3';
const CORE_ASSETS = [
  './',
  './index.html',
  './app-main.css?v=9593',
  './app-responsive.css?v=9593',
  './audit-01-core-state-storage.js?v=9593',
  './audit-02-navigation-dashboard-audits-findings.js?v=9593',
  './audit-03-camera-ocr.js?v=9593',
  './audit-04-masking-ai.js?v=9593',
  './audit-05-documents-crosscheck-anomalies.js?v=9593',
  './audit-06-assistant-settings.js?v=9593',
  './audit-07-workpapers-sampling.js?v=9593',
  './audit-08-reviews-reports-risk-contract.js?v=9593',
  './audit-09-crop-search-security.js?v=9593',
  './audit-10-analytics-rcm-evidence.js?v=9593',
  './audit-11-finance-ai-pool.js?v=9593',
  './audit-12-excel-pdf-zip-sla.js?v=9593',
  './audit-13-root-cause-legal-enterprise.js?v=9593',
  './audit-14-intelligence-traceability.js?v=9593',
  './audit-15-cloud-sync-r2.js?v=9593',
  './audit-16-guide-auto-backup.js?v=9593',
  './audit-17-all-in-one-backup.js?v=9593',
  './audit-18-telegram-report.js?v=9593',
  './audit-19-cloud-account-admin.js?v=9593',
  './audit-20-bootstrap.js?v=9593',
  './accounting-pro.css?v=9593',
  './accounting-pro.js?v=9593',
  './smart-scan-accounting.css?v=9593',
  './smart-scan-accounting.js?v=9593',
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
