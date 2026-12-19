/* ページ内目次：既存の見出しとアンカーのみを利用する。通信・外部依存なし。 */
(() => {
  'use strict';
  const main = document.getElementById('main_content');
  const aside = document.getElementById('document-page-toc');
  if (!main || !aside || !window.matchMedia) return;

  const shell = main.closest('.docs-shell');
  if (!shell) return;

  const seen = new Set();
  const headings = [];
  for (const element of main.querySelectorAll('h2[id], h3[id], h4[id]')) {
    const title = element.textContent.trim().replace(/\s+/g, ' ');
    if (!element.id || !title || seen.has(element.id)) continue;
    seen.add(element.id);
    headings.push({ element, title, level: Number(element.tagName.slice(1)) });
  }
  if (headings.length < 2) return;

  const panel = document.createElement('details');
  panel.className = 'docs-page-toc-panel';
  const summary = document.createElement('summary');
  summary.className = 'docs-page-toc-toggle';
  summary.textContent = 'このページの目次';
  panel.append(summary);

  const nav = document.createElement('nav');
  nav.setAttribute('aria-label', 'このページの見出し');
  const makeList = () => {
    const list = document.createElement('ul');
    list.className = 'docs-page-toc-list';
    return list;
  };
  const topList = makeList();
  nav.append(topList);
  panel.append(nav);

  // 見出しの実際の階層をリストで表現する。見出しレベルが飛んでも補造しない。
  const stack = [];
  for (const heading of headings) {
    while (stack.length && stack[stack.length - 1].level >= heading.level) stack.pop();
    let list = topList;
    if (stack.length) {
      const parent = stack[stack.length - 1];
      if (!parent.children) {
        parent.children = makeList();
        parent.item.append(parent.children);
      }
      list = parent.children;
    }
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.className = 'docs-page-toc-link';
    link.setAttribute('href', '#' + encodeURIComponent(heading.element.id));
    link.textContent = heading.title;
    item.append(link);
    list.append(item);
    heading.link = link;
    stack.push({ level: heading.level, item, children: null });
  }

  const desktop = window.matchMedia('(min-width: 1100px)');
  let active = null;
  let pending = false;

  function setActive(heading) {
    if (!heading || active === heading) return;
    if (active) active.link.removeAttribute('aria-current');
    active = heading;
    active.link.setAttribute('aria-current', 'location');
    if (desktop.matches && !aside.hidden) {
      // 本文は動かさず、右側の目次内だけをスクロールする。
      const top = active.link.getBoundingClientRect().top - aside.getBoundingClientRect().top;
      if (top < 0 || top + active.link.offsetHeight > aside.clientHeight) {
        aside.scrollTop += top - Math.max(8, aside.clientHeight / 3);
      }
    }
  }

  function currentHeading() {
    const marker = Math.min(120, window.innerHeight * .25);
    let current = headings[0];
    for (const heading of headings) {
      if (heading.element.getBoundingClientRect().top <= marker) current = heading;
      else break;
    }
    // 文末では、最下部の見出しが画面上端まで来ない場合も現在位置を更新する。
    if (window.scrollY > 0 &&
        window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2) {
      current = headings[headings.length - 1];
    }
    return current;
  }

  function scheduleCurrent() {
    if (pending) return;
    pending = true;
    window.requestAnimationFrame(() => {
      pending = false;
      setActive(currentHeading());
    });
  }

  function selectHash() {
    let id = '';
    try { id = decodeURIComponent(window.location.hash.slice(1)); } catch (_) { return; }
    const match = headings.find(heading => heading.element.id === id);
    if (match) setActive(match);
    else scheduleCurrent();
  }

  function syncLayout() {
    if (desktop.matches) {
      aside.append(panel);
      aside.hidden = false;
      shell.classList.add('has-page-toc');
      panel.open = true;
    } else {
      aside.hidden = true;
      shell.classList.remove('has-page-toc');
      main.prepend(panel);
      panel.open = false;
    }
    scheduleCurrent();
  }

  // ネイティブのリンク・ハッシュ・ブラウザ履歴を利用し、遷移を上書きしない。
  nav.addEventListener('click', event => {
    const link = event.target.closest('a.docs-page-toc-link');
    if (!link) return;
    const heading = headings.find(item => item.link === link);
    if (heading) setActive(heading);
    if (!desktop.matches && event.button === 0 && !event.ctrlKey && !event.metaKey &&
        !event.shiftKey && !event.altKey) panel.open = false;
  });
  syncLayout();
  selectHash();
  window.addEventListener('scroll', scheduleCurrent, { passive: true });
  window.addEventListener('resize', scheduleCurrent, { passive: true });
  window.addEventListener('hashchange', selectHash);
  window.addEventListener('load', scheduleCurrent, { once: true });
  if (typeof desktop.addEventListener === 'function') {
    desktop.addEventListener('change', syncLayout);
  } else if (typeof desktop.addListener === 'function') {
    desktop.addListener(syncLayout);
  }
})();
