/* AuditPro v11.01 — Emerald & Warm Cream Navigation Shell
 * Chỉ đồng bộ giao diện sidebar desktop (>=1024px) với các hàm điều hướng sẵn có.
 * Không thay đổi dữ liệu, API, đăng nhập, Smart Scan, AI, Telegram hay nghiệp vụ.
 */
(function () {
  'use strict';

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
    var sidebar = document.getElementById('emeraldSidebar');
    if (!sidebar) return;

    sidebar.addEventListener('click', function (ev) {
      var btn = ev.target && ev.target.closest ? ev.target.closest('[data-em-nav]') : null;
      if (!btn) return;
      ev.preventDefault();
      var key = btn.getAttribute('data-em-nav');
      if (key) handleNavClick(key);
    });

    // Cập nhật trạng thái active khi người dùng chuyển tab từ thanh trên / đáy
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
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initEmeraldShell);
  } else {
    initEmeraldShell();
  }
})();
