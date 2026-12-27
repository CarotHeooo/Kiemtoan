/* AuditPro v11.05 — Smart Multi-Signal Device Shell (Mac / Windows / iPad / iPhone)
 * Kết hợp: chiều rộng màn hình, pointer: coarse/fine, hover: hover/none, hướng dọc/ngang,
 * safe-area và UA để gắn class: is-mac, is-windows, is-iphone, is-ipad, is-touch, is-desktop,
 * is-portrait, is-landscape, is-compact (hỗ trợ cả iPad Split View).
 * Chỉ điều phối giao diện và đồng bộ nền; KHÔNG sửa dữ liệu, API hay logic nghiệp vụ.
 */
(function () {
  'use strict';

  function mq(query) {
    try {
      return typeof window.matchMedia === 'function' ? window.matchMedia(query).matches : false;
    } catch (_) {
      return false;
    }
  }

  function detectDeviceProfile() {
    var ua = (navigator.userAgent || '').toLowerCase();
    var plat = (navigator.platform || '').toLowerCase();
    var w = window.innerWidth || document.documentElement.clientWidth || 1280;
    var h = window.innerHeight || document.documentElement.clientHeight || 800;
    var maxTouch = navigator.maxTouchPoints || 0;

    var hasCoarsePointer = mq('(pointer: coarse)') || maxTouch > 0;
    var hasFinePointer = mq('(pointer: fine)');
    var hasHover = mq('(hover: hover)');
    var isPortrait = h >= w || mq('(orientation: portrait)');

    var isIPhoneUA = /iphone|ipod/.test(ua);
    var isIPadUA = /ipad/.test(ua) || (plat === 'macintel' && maxTouch > 1);
    var isMacUA = !isIPhoneUA && !isIPadUA && (/macintosh|mac os x/.test(ua) || plat.indexOf('mac') !== -1);
    var isWinUA = /windows|win32|win64/.test(ua) || plat.indexOf('win') !== -1;

    var isTouch = hasCoarsePointer && (!hasFinePointer || !hasHover || isIPhoneUA || isIPadUA);
    var isIPhone = isIPhoneUA || (isTouch && w < 768 && !isIPadUA);
    var isIPad = isIPadUA || (isTouch && !isIPhone && w >= 768 && w <= 1366);
    var isCompact = w < 768; // Bao gồm iPhone & iPad Split View thu hẹp
    var isDesktop = !isCompact && (!isTouch || (isIPad && !isPortrait && w >= 1024)) && (w >= 1024);

    var device = isIPhone ? 'iphone' : isIPad ? 'ipad' : isMacUA ? 'mac' : isWinUA ? 'windows' : (isDesktop ? 'desktop' : 'mobile');
    var layout = isCompact ? 'mobile' : (isIPad && isPortrait) ? 'tablet-portrait' : (isIPad && !isPortrait) ? 'tablet-landscape' : (w >= 1024 ? 'desktop' : 'tablet-portrait');

    var root = document.documentElement;
    var cl = root.classList;
    cl.toggle('is-mac', isMacUA && !isIPhone && !isIPad);
    cl.toggle('is-windows', isWinUA);
    cl.toggle('is-iphone', isIPhone);
    cl.toggle('is-ipad', isIPad);
    cl.toggle('is-touch', isTouch);
    cl.toggle('is-desktop', isDesktop);
    cl.toggle('is-portrait', isPortrait);
    cl.toggle('is-landscape', !isPortrait);
    cl.toggle('is-compact', isCompact);

    root.setAttribute('data-device', device);
    root.setAttribute('data-layout', layout);
    root.setAttribute('data-shortcut-mod', isMacUA ? '⌘' : 'Ctrl');

    // Cập nhật ký hiệu phím tắt theo hệ điều hành (Cmd trên Mac, Ctrl trên Windows)
    var modLabel = isMacUA ? '⌘' : 'Ctrl';
    var shortcutNodes = document.querySelectorAll('[data-shortcut-key]');
    for (var i = 0; i < shortcutNodes.length; i++) {
      var k = shortcutNodes[i].getAttribute('data-shortcut-key') || '';
      shortcutNodes[i].textContent = modLabel + (k ? ' + ' + k : '');
    }

    return {
      device: device,
      layout: layout,
      width: w,
      height: h,
      isMac: isMacUA && !isIPhone && !isIPad,
      isWindows: isWinUA,
      isIPhone: isIPhone,
      isIPad: isIPad,
      isTouch: isTouch,
      isDesktop: isDesktop,
      isPortrait: isPortrait,
      isCompact: isCompact,
      shortcutMod: modLabel
    };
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
      } catch (_) { console.warn('[AuditPro] switchTab'); }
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
        window.AccountingPro.openModule('overview');
      } catch (_) { console.warn('[AuditPro] openOverview'); }
    }
  }

  function openAuditMode(targetTab) {
    if (targetTab) safeSwitchTab(targetTab);
  }

  function openExpertAssistant() {
    var fab = document.getElementById('accountingAssistant');
    if (fab) {
      fab.click();
      return;
    }
    safeSwitchTab('assistant');
  }

  function openToolsMenu() {
    safeSwitchTab('more');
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
      'view-audits': 'documents',
      'view-more': 'tools',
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
        openAuditMode('audits');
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
        openAuditMode('findings');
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

  var _xdevSyncing = false;
  var _xdevLastAt = 0;

  async function pullNewDocsFromPhone() {
    if (_xdevSyncing) return;
    if (document.visibilityState === 'hidden') return;
    if (navigator.onLine === false) return;
    if (typeof window.cloudSyncPull !== 'function') return;
    var now = Date.now();
    if (now - _xdevLastAt < 5000) return;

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
    } catch (_) { console.warn('[AuditPro] sessionRead'); }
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
    } catch (_) { console.warn('[AuditPro] crossDeviceSync'); } finally {
      _xdevSyncing = false;
    }
  }

  function startCrossDeviceSync() {
    var prof = detectDeviceProfile();
    if (!prof.isDesktop && !prof.isIPad) return;
    window.addEventListener('focus', function () { pullNewDocsFromPhone(); }, { passive: true });
    window.addEventListener('online', function () { pullNewDocsFromPhone(); }, { passive: true });
    window.setInterval(function () { pullNewDocsFromPhone(); }, 20000);
  }

  function bindMediaListeners() {
    var queries = ['(pointer: coarse)', '(pointer: fine)', '(hover: hover)', '(orientation: portrait)'];
    for (var i = 0; i < queries.length; i++) {
      try {
        var list = window.matchMedia(queries[i]);
        if (list && typeof list.addEventListener === 'function') {
          list.addEventListener('change', detectDeviceProfile);
        } else if (list && typeof list.addListener === 'function') {
          list.addListener(detectDeviceProfile);
        }
      } catch (_) { console.warn('[AuditPro] deviceListener'); }
    }
  }

  function initEmeraldShell() {
    detectDeviceProfile();
    bindMediaListeners();
    window.addEventListener('resize', detectDeviceProfile, { passive: true });
    window.addEventListener('orientationchange', function () {
      window.setTimeout(detectDeviceProfile, 120);
    }, { passive: true });

    // Phím tắt Cmd+K (Mac) / Ctrl+K (Windows) đưa con trỏ vào ô tìm kiếm nhanh
    document.addEventListener('keydown', function (ev) {
      var mod = ev.metaKey || ev.ctrlKey;
      if (mod && String(ev.key || '').toLowerCase() === 'k') {
        var s = document.getElementById('globalSearch') || document.getElementById('docSearch') || document.querySelector('input[type="search"]');
        if (s) {
          ev.preventDefault();
          s.focus();
        }
      }
    });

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

  window.AuditProDevice = {
    detect: detectDeviceProfile,
    pullNewDocsFromPhone: pullNewDocsFromPhone
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initEmeraldShell);
  } else {
    initEmeraldShell();
  }
})();

// Keep the disclosure menus local to the current task.
document.addEventListener('click', function(event) {
  document.querySelectorAll('.ap-menu[open], #auditTools[open]').forEach(function(menu) {
    if (!menu.contains(event.target)) menu.open = false;
  });
});
