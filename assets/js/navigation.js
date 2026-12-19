/* 目次パネルの表示幅切替のみ。通信・外部依存なし。 */
(() => {
  'use strict';
  const panel = document.getElementById('document-sidebar');
  if (!panel || !window.matchMedia) return;

  const desktop = window.matchMedia('(min-width: 900px)');

  function syncLayout() {
    // 大画面では常駐。小画面では読者が必要な時だけ目次を展開する。
    panel.open = desktop.matches;
    if (desktop.matches) {
      const sidebar = panel.closest('.docs-sidebar');
      const active = panel.querySelector('[aria-current="page"]');
      if (sidebar && active) {
        const top = active.getBoundingClientRect().top - sidebar.getBoundingClientRect().top;
        // 本文やハッシュ位置をスクロールさせず、目次内だけを調整する。
        if (top < 0 || top + active.offsetHeight > sidebar.clientHeight) {
          sidebar.scrollTop += top - Math.max(8, sidebar.clientHeight / 3);
        }
      }
    }
  }

  syncLayout();
  if (typeof desktop.addEventListener === 'function') {
    desktop.addEventListener('change', syncLayout);
  } else if (typeof desktop.addListener === 'function') {
    desktop.addListener(syncLayout);
  }
})();
