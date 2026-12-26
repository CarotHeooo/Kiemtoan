/* AuditPro v11.03 — Emerald & Warm Cream Navigation & Auto Device Shell
 * Tự động nhận diện MacBook / Windows / iPhone / iPad và đồng bộ điều hướng sidebar desktop.
 * Không thay đổi dữ liệu, API, đăng nhập, Smart Scan, AI, Telegram hay nghiệp vụ.
 */
(function () {
  'use strict';

  function detectDeviceProfile() {
    var ua = (navigator.userAgent || '').toLowerCase();
    var plat = (navigator.platform || '').toLowerCase();
    var w = window.innerWidth || document.documentElement.clientWidth || 1280;
    var touch = (navigator.maxTouchPoints || 0) > 1;

    var isIPhone = /iphone|ipod/.test(ua) || (/android/.test(ua) && /mobile/.test(ua));
    var isIPad = /ipad/.test(ua) || (plat === 'macintel' && touch);
    var isMac = !isIPhone && !isIPad && (/macintosh|mac os x/.test(ua) || plat.indexOf('mac') !== -1);
    var isWin = /windows|win32|win64/.test(ua) || plat.indexOf('win') !== -1;

    var device = isIPhone ? 'iphone' : isIPad ? 'ipad' : isMac ? 'macbook' : isWin ? 'windows' : 'desktop';
    var layout = (isIPhone || w < 768) ? 'mobile' : (isIPad || w < 1024) ? 'tablet' : 'desktop';

    var root = document.documentElement;
    root.setAttribute('data-device', device);
    root.setAttribute('data-layout', layout);
    root.setAttribute('data-platform-os', isMac ? 'mac' : isWin ? 'win' : isIPhone ? 'ios' : isIPad ? 'ipados' : 'other');
    return { device: device, layout: layout, width: w };
  }

  function clickIfExists(selector) {
    var el = document.querySelector(selector);
    if (el && typeof el.click === 'function') {
      el.click();
      return true;
    }
    return false;
  }

  function safeSwitchTab(tabId) {
    if (typeof window.switchTab === 'function') {
      try {
        window.switchTab(tabId);
        return true;
      } catch (_) {}
    }
    return (
      clickIfExists('#bottomBarAudit [data-tab="' + tabId + '"]') ||
      clickIfExists('[data-tab="' + tabId + '"]')
    );
  }

  function openAccountingMode() {
    var accBtn = document.querySelector('.hdr-mode-tab[data-hdr-mode="accounting"]');
    if (accBtn) {
      accBtn.click();
      return;
    }
    if (window.AccountingPro && typeof window.AccountingPro.openModule === 'function') {
      try {
        window.AccountingPro.openModule('home');
      } catch (_) {}
    }
  }

  function openAuditMode(targetTab) {
    var auditBtn = document.querySelector('.hdr-mode-tab[data-hdr-mode="audit"]');
    if (auditBtn && !auditBtn.classList.contains('active')) {
      auditBtn.click();
    }
    if (targetTab) safeSwitchTab(targetTab);
  }

  function openExpertAssistant() {
    var fab = document.getElementById('expertFab');
    if (fab) {
      fab.click();
      return;
    }
    safeSwitchTab('assistant');
  }

  function openToolsMenu() {
    if (clickIfExists('#hdrAccGuideBtn')) return;
    if (clickIfExists('#bottomBarAudit [data-action="more"]')) return;
    safeSwitchTab('guide');
  }

  function setActiveSidebarItem(key) {
    var sidebar = document.getElementById('emeraldSidebar');
    if (!sidebar) return;
    var items = sidebar.querySelectorAll('[data-em-nav]');
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      if (item.getAttribute('data-em-nav') === key) {
        item.classList.add('active');
        item.setAttribute('aria-current', 'page');
      } else {
        item.classList.remove('active');
        item.removeAttribute('aria-current');
      }
    }
  }

  function syncSidebarActiveState() {
    var accTab = document.querySelector('.hdr-mode-tab[data-hdr-mode="accounting"]');
    if (accTab && accTab.classList.contains('active')) {
      setActiveSidebarItem('accounting');
      return;
    }

    var activeView = document.querySelector('.tab-view.active, .view.active, main section.active[id^="view-"]');
    var id = activeView ? (activeView.id || '') : '';
    var map = {
      'view-dashboard': 'dashboard',
      'tab-dashboard': 'dashboard',
      'view-documents': 'documents',
      'tab-documents': 'documents',
      'view-docs': 'documents',
      'view-scan': 'scan',
      'tab-scan': 'scan',
      'view-assistant': 'ai',
      'tab-assistant': 'ai',
      'view-audits': 'audits',
      'tab-audits': 'audits',
      'view-findings': 'audits',
      'view-reports': 'reports',
      'tab-reports': 'reports',
      'view-guide': 'tools',
      'tab-guide': 'tools',
      'view-settings': 'tools',
      'tab-settings': 'tools'
    };

    if (id && map[id]) {
      setActiveSidebarItem(map[id]);
      return;
    }

    var activeBottom = document.querySelector('#bottomBarAudit .tab-btn.active, #bottomBarAudit .active[data-tab]');
    if (activeBottom) {
      var tab = activeBottom.getAttribute('data-tab') || '';
      if (tab === 'dashboard' || tab === 'home') setActiveSidebarItem('dashboard');
      else if (tab === 'documents' || tab === 'docs') setActiveSidebarItem('documents');
      else if (tab === 'scan' || tab === 'smartscan') setActiveSidebarItem('scan');
      else if (tab === 'assistant' || tab === 'ai') setActiveSidebarItem('ai');
      else if (tab === 'audits' || tab === 'findings') setActiveSidebarItem('audits');
      else if (tab === 'reports' || tab === 'report') setActiveSidebarItem('reports');
      else if (tab === 'guide' || tab === 'settings' || tab === 'tools') setActiveSidebarItem('tools');
      return;
    }

    setActiveSidebarItem('dashboard');
  }

  function handleNavClick(key) {
    switch (key) {
      case 'dashboard':
        openAuditMode('dashboard');
        break;
      case 'documents':
        openAuditMode('documents');
        break;
      case 'scan':
        openAuditMode('scan');
        break;
      case 'ai':
        openExpertAssistant();
        break;
      case 'accounting':
        openAccountingMode();
        break;
      case 'audits':
        openAuditMode('audits');
        break;
      case 'reports':
        openAuditMode('reports');
        break;
      case 'tools':
        openToolsMenu();
        break;
      case 'support':
        openExpertAssistant();
        break;
      default:
        break;
    }
    setActiveSidebarItem(key === 'support' ? 'ai' : key);
  }

  function initEmeraldShell() {
    detectDeviceProfile();
    window.addEventListener('resize', detectDeviceProfile, { passive: true });
    window.addEventListener('orientationchange', function () {
      window.setTimeout(detectDeviceProfile, 120);
    }, { passive: true });

    var sidebar = document.getElementById('emeraldSidebar');
    if (sidebar) {
      sidebar.addEventListener('click', function (ev) {
        var btn = ev.target && ev.target.closest ? ev.target.closest('[data-em-nav]') : null;
        if (!btn) return;
        ev.preventDefault();
        var key = btn.getAttribute('data-em-nav');
        if (key) handleNavClick(key);
      });
    }

    document.addEventListener('click', function (ev) {
      var t = ev.target;
      if (!t || !t.closest) return;
      if (t.closest('.hdr-mode-tab') || t.closest('#bottomBarAudit') || t.closest('#bottomBarAccounting')) {
        window.setTimeout(syncSidebarActiveState, 40);
      }
    });

    if (typeof MutationObserver === 'function') {
      var mo = new MutationObserver(function () {
        syncSidebarActiveState();
      });
      var modeTabs = document.querySelector('.hdr-mode-tabs');
      if (modeTabs) {
        mo.observe(modeTabs, { attributes: true, subtree: true, attributeFilter: ['class'] });
      }
      var mainEl = document.querySelector('main.app-main');
      if (mainEl) {
        mo.observe(mainEl, { attributes: true, subtree: true, attributeFilter: ['class'] });
      }
    }

    syncSidebarActiveState();
    startCrossDeviceSync();
  }


  var _xdevSyncing = false;
  var _xdevLastAt = 0;

  async function pullNewDocsFromPhone(trigger) {
    if (_xdevSyncing) return;
    if (document.visibilityState === 'hidden') return;
    if (navigator.onLine === false) return;
    if (typeof window.cloudSyncPull !== 'function') return;
    var now = Date.now();
    if (now - _xdevLastAt < 5000) return;

    // Chỉ chạy khi đã cấu hình Cloud Sync hoặc có phiên đăng nhập (auditpro_cloud_session_v2)
    var hasSession = false;
    try {
      hasSession = Boolean(
        (typeof localStorage !== 'undefined' && localStorage.getItem('auditpro_cloud_session_v2')) ||
        (typeof sessionStorage !== 'undefined' && sessionStorage.getItem('auditpro_cloud_session_v2'))
      );
      if (!hasSession && typeof window.getCloudSyncConfig === 'function') {
        var cfg = window.getCloudSyncConfig();
        hasSession = Boolean(cfg && cfg.workerUrl && cfg.authToken);
      }
    } catch (_) {}
    if (!hasSession) return;

    _xdevSyncing = true;
    _xdevLastAt = now;
    try {
      var prevIds = new Set(
        (window.APP && Array.isArray(window.APP.documents) ? window.APP.documents : []).map(function (d) { return String(d.id); })
      );
      await window.cloudSyncPull(false);
      var afterDocs = (window.APP && Array.isArray(window.APP.documents)) ? window.APP.documents : [];
      var added = afterDocs.filter(function (d) { return d && !prevIds.has(String(d.id)); }).length;
      if (added > 0) {
        if (typeof window.renderDocs === 'function') window.renderDocs();
        if (typeof window.renderAll === 'function') window.renderAll();
        if (typeof window.toast === 'function') {
          window.toast('Đã nhận ' + added + ' chứng từ mới từ iPhone', 'success');
        }
      }
    } catch (_) {
      // Im lặng khi background poll gặp mạng yếu
    } finally {
      _xdevSyncing = false;
    }
  }

  function startCrossDeviceSync() {
    var prof = detectDeviceProfile();
    if (prof.layout !== 'desktop') return;
    window.addEventListener('focus', function () { pullNewDocsFromPhone('focus'); }, { passive: true });
    window.addEventListener('online', function () { pullNewDocsFromPhone('online'); }, { passive: true });
    window.setInterval(function () { pullNewDocsFromPhone('poll'); }, 20000);
  }

  window.AuditProDevice = { detect: detectDeviceProfile, pullNewDocsFromPhone: pullNewDocsFromPhone };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initEmeraldShell);
  } else {
    initEmeraldShell();
  }
})();
