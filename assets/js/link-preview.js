// 本文中の資料参照用。通常のリンクを変更せず、検索と同じ静的索引を再利用する。
import { loadDocumentIndex } from './search.js';

export function resolveReference(href, current, root) {
  if (typeof href !== 'string' || !href.trim() || href.trim() === '#' || /[\\\u0000-\u001f]/u.test(href)) return null;
  try {
    const base = new URL(root);
    const url = new URL(href, current);
    if (!['http:', 'https:'].includes(base.protocol) || !base.pathname.endsWith('/') ||
        url.origin !== base.origin || url.username || url.password || url.search ||
        /%2f|%5c/i.test(url.pathname)) return null;
    // GitHub Pagesのサブパス境界を越えない。 /omniwing 自体はルートの別表記。
    const pathname = decodeURIComponent(url.pathname);
    let path;
    if (pathname === base.pathname.slice(0, -1)) path = '';
    else if (pathname.startsWith(base.pathname)) path = pathname.slice(base.pathname.length);
    else return null;
    if (/[\\:?#%]/u.test(path) || path.split('/').some(part => part === '.' || part === '..')) return null;
    if (path === 'index.html') path = '';
    else if (path.endsWith('/index.html')) path = path.slice(0, -'index.html'.length);
    const last = path.split('/').at(-1);
    let candidates;
    if (!path || path.endsWith('/') || path.endsWith('.html')) candidates = [path];
    else if (!last.includes('.')) candidates = [path + '.html', path + '/'];
    else return null;
    // この資料の公開ページ構造だけを候補にし、認証・静的資産等を対象外にする。
    candidates = candidates.filter(p => p === '' || p === 'GUIDELINES.html' || p.startsWith('docs/'));
    return candidates.length ? { candidates, anchor: decodeURIComponent(url.hash.slice(1)) } : null;
  } catch {
    return null;
  }
}

export function createPreviewLookup(entries) {
  const pages = new Map();
  for (const entry of entries) {
    if (!pages.has(entry.path)) pages.set(entry.path, new Map());
    pages.get(entry.path).set(entry.anchor, entry);
  }
  return pages;
}

export function excerptOf(text, max = 180) {
  const chars = Array.from(text.trim());
  return chars.length > max ? chars.slice(0, max).join('') + '…' : chars.join('');
}

export function previewFor(lookup, reference) {
  if (!reference) return null;
  for (const path of reference.candidates) {
    const sections = lookup.get(path);
    const page = sections?.get('');
    if (!page) continue;
    const section = reference.anchor ? sections.get(reference.anchor) : page;
    const target = section || page;
    const own = target.text || target.excerpt;
    const fallback = Boolean(reference.anchor && (!section || !own));
    const text = own || (fallback ? page.excerpt || page.text : '') || '';
    return {
      title: target.title,
      heading: section?.heading || '',
      text: excerptOf(text),
      fallback,
      descendant: Boolean(section?.descendantExcerpt)
    };
  }
  return null;
}

export function placePreview(rect, width, height, viewportWidth, viewportHeight) {
  const gap = 8, margin = 12;
  const left = Math.max(margin, Math.min(rect.left, viewportWidth - width - margin));
  const below = rect.bottom + gap;
  const above = rect.top - height - gap;
  let top = below + height <= viewportHeight - margin ? below : above >= margin ? above :
    (viewportHeight - rect.bottom >= rect.top ? below : above);
  top = Math.max(margin, Math.min(top, viewportHeight - height - margin));
  return { left, top };
}

export function installLinkPreviews(doc, win, fetchIndex = loadDocumentIndex) {
  const main = doc.getElementById('main_content');
  const search = doc.getElementById('document-search');
  if (!main || !search || !win.fetch || !win.matchMedia) return;
  const root = new URL(search.dataset.siteRoot, win.location.href);
  if (root.origin !== win.location.origin) return;
  const touch = win.matchMedia('(any-pointer: coarse), (hover: none), (pointer: coarse)');
  const panel = doc.createElement('div');
  panel.id = 'document-link-preview';
  panel.className = 'docs-link-preview';
  panel.hidden = true;
  panel.setAttribute('role', 'tooltip');
  const closeButton = doc.createElement('button');
  closeButton.type = 'button';
  closeButton.className = 'docs-link-preview-close';
  closeButton.textContent = '閉じる';
  closeButton.setAttribute('aria-label', '参照先の概要を閉じる');
  closeButton.hidden = true;
  const title = doc.createElement('p');
  title.className = 'docs-link-preview-title';
  const heading = doc.createElement('p');
  heading.className = 'docs-link-preview-heading';
  const excerpt = doc.createElement('p');
  excerpt.className = 'docs-link-preview-excerpt';
  const note = doc.createElement('p');
  note.className = 'docs-link-preview-note';
  panel.append(closeButton, title, heading, excerpt, note);
  const announcement = doc.createElement('p');
  announcement.className = 'docs-visually-hidden';
  announcement.setAttribute('role', 'status');
  announcement.setAttribute('aria-live', 'polite');
  announcement.setAttribute('aria-atomic', 'true');
  doc.body.append(panel, announcement);

  let active = null, lookupPromise, showTimer, leaveTimer, serial = 0, frame = false;
  const buttons = new Map();
  let touchToggle = null;
  let touchEnabled = false;
  const referenceFor = anchor => {
    if (!anchor || !main.contains(anchor) || anchor.hasAttribute('download') ||
        anchor.closest('.docs-page-toc-panel')) return null;
    return resolveReference(anchor.getAttribute('href'), doc.baseURI || win.location.href, root);
  };

  function forgetDescription(anchor) {
    const ids = (anchor.getAttribute('aria-describedby') || '').split(/\s+/u).filter(Boolean).filter(id => id !== panel.id);
    if (ids.length) anchor.setAttribute('aria-describedby', ids.join(' '));
    else anchor.removeAttribute('aria-describedby');
  }

  function dismiss(restoreFocus = false) {
    win.clearTimeout(showTimer);
    win.clearTimeout(leaveTimer);
    serial++;
    const old = active;
    active = null;
    if (old) {
      forgetDescription(old.anchor);
      if (old.mode === 'touch') old.trigger.setAttribute('aria-expanded', 'false');
    }
    panel.hidden = true;
    announcement.textContent = '';
    if (restoreFocus && old?.mode === 'touch' && old.trigger.isConnected) old.trigger.focus({preventScroll: true});
  }

  function layout() {
    if (!active || panel.hidden || active.mode === 'touch') return;
    const rect = active.anchor.getBoundingClientRect();
    const w = doc.documentElement.clientWidth, h = doc.documentElement.clientHeight;
    if (rect.bottom <= 0 || rect.top >= h || rect.right <= 0 || rect.left >= w) { dismiss(); return; }
    const p = panel.getBoundingClientRect();
    const {left, top} = placePreview(rect, p.width, p.height, w, h);
    panel.style.left = left + 'px';
    panel.style.top = top + 'px';
  }

  function display(data, request, loading = false) {
    if (active !== request) return;
    if (!data && !loading && request.mode !== 'touch') { dismiss(); return; }
    const pinned = request.mode === 'touch';
    panel.classList.toggle('docs-link-preview-touch', pinned);
    panel.setAttribute('role', pinned ? 'region' : 'tooltip');
    if (pinned) panel.setAttribute('aria-label', '参照先の概要');
    else panel.removeAttribute('aria-label');
    closeButton.hidden = !pinned;
    title.textContent = data?.title || (loading ? '概要を読み込み中…' : '概要を表示できません。');
    heading.textContent = data?.heading && data.heading !== data.title ? data.heading : '';
    excerpt.textContent = data?.text || '';
    note.textContent = data?.fallback && data.text ? '該当節の抜粋がないため、ページの概要を表示しています。' :
      data?.descendant ? '下位節の本文から抜粋しています。' :
      !loading && !data?.text ? '本文の抜粋がありません。元のリンクから資料を閲覧できます。' : '';
    for (const element of [heading, excerpt, note]) element.hidden = !element.textContent;
    panel.hidden = false;
    if (!pinned && data) {
      const ids = new Set((request.anchor.getAttribute('aria-describedby') || '').split(/\s+/u).filter(Boolean));
      ids.add(panel.id);
      request.anchor.setAttribute('aria-describedby', [...ids].join(' '));
    }
    layout();
    if (pinned || request.mode === 'focus') {
      announcement.textContent = [title.textContent, heading.textContent, excerpt.textContent, note.textContent].filter(Boolean).join('。');
    }
    if (pinned && loading) closeButton.focus({preventScroll: true});
  }

  function getLookup() {
    if (!lookupPromise) {
      lookupPromise = fetchIndex(search.dataset.indexUrl, root)
        .then(createPreviewLookup)
        .catch(error => { lookupPromise = undefined; throw error; });
    }
    return lookupPromise;
  }

  function open(anchor, mode, trigger = anchor) {
    const ref = referenceFor(anchor);
    if (!ref) return;
    win.clearTimeout(leaveTimer);
    if (active?.anchor === anchor && active.mode === 'touch' && mode === 'touch') { dismiss(true); return; }
    if (active?.mode === 'touch' && mode !== 'touch') return;
    if (active?.anchor === anchor && mode !== 'touch') {
      if (mode === 'focus') active.mode = 'focus';
      return;
    }
    dismiss();
    const request = {anchor, mode, trigger};
    active = request;
    const generation = serial;
    if (mode === 'touch') trigger.setAttribute('aria-expanded', 'true');
    showTimer = win.setTimeout(async () => {
      if (serial !== generation || active !== request) return;
      if (request.mode === 'touch') display(null, request, true);
      if (active !== request) return;
      try {
        const lookup = await getLookup();
        if (serial !== generation || active !== request) return;
        display(previewFor(lookup, ref), request);
      } catch {
        if (serial === generation && active === request) display(null, request);
      }
    }, mode === 'touch' ? 0 : 250);
  }

  function scheduleLeave() {
    if (panel.hidden) { dismiss(); return; }
    win.clearTimeout(leaveTimer);
    leaveTimer = win.setTimeout(() => {
      if (active?.mode === 'hover') dismiss();
    }, 150);
  }
  const anchorOf = target => target?.closest?.('a[href]');
  const triggerOf = target => target?.closest?.('.docs-link-preview-trigger');

  main.addEventListener('pointerover', event => {
    if (event.pointerType === 'touch') return;
    const anchor = anchorOf(event.target);
    if (!referenceFor(anchor) || anchor.contains(event.relatedTarget)) return;
    open(anchor, 'hover');
  });
  main.addEventListener('pointerout', event => {
    const anchor = anchorOf(event.target);
    if (!active || active.anchor !== anchor || active.mode !== 'hover' ||
        anchor.contains(event.relatedTarget) || panel.contains(event.relatedTarget)) return;
    scheduleLeave();
  });
  panel.addEventListener('pointerenter', () => win.clearTimeout(leaveTimer));
  panel.addEventListener('pointerleave', event => {
    if (active?.mode === 'hover' && !active.anchor.contains(event.relatedTarget)) scheduleLeave();
  });
  doc.addEventListener('focusin', event => {
    if (active?.mode === 'touch' && !panel.contains(event.target) && event.target !== active.trigger) dismiss();
    const anchor = anchorOf(event.target);
    if (referenceFor(anchor)) open(anchor, 'focus');
  });
  doc.addEventListener('focusout', event => {
    if (active?.mode === 'focus' && active.anchor.contains(event.target) &&
        !active.anchor.contains(event.relatedTarget)) dismiss();
  });
  doc.addEventListener('keydown', event => {
    if (event.key === 'Escape' && active && !event.defaultPrevented && !event.isComposing) {
      event.preventDefault();
      dismiss(true);
    }
  });
  doc.addEventListener('pointerdown', event => {
    if (active && !panel.contains(event.target) && !active.anchor.contains(event.target) &&
        event.target !== active.trigger && !triggerOf(event.target)) dismiss();
  });
  main.addEventListener('click', event => {
    const trigger = triggerOf(event.target);
    if (trigger && buttons.has(trigger)) {
      event.preventDefault();
      open(buttons.get(trigger), 'touch', trigger);
    } else if (anchorOf(event.target)) {
      dismiss(); // href・修飾キー・ハッシュ遷移には介入しない。
    }
  });
  closeButton.addEventListener('click', () => dismiss(true));
  win.addEventListener('hashchange', () => dismiss());
  win.addEventListener('pagehide', () => dismiss());
  function scheduleLayout(event) {
    if (event?.target?.nodeType && panel.contains(event.target)) return;
    if (frame || !active || active.mode === 'touch' || panel.hidden) return;
    frame = true;
    win.requestAnimationFrame(() => { frame = false; layout(); });
  }
  doc.addEventListener('scroll', scheduleLayout, {capture: true, passive: true});
  win.addEventListener('resize', scheduleLayout, {passive: true});

  function clearTouchButtons() {
    if (active?.mode === 'touch') dismiss();
    for (const button of buttons.keys()) button.remove();
    buttons.clear();
  }

  function syncTouchButtons() {
    if (!touch.matches) {
      clearTouchButtons();
      touchToggle?.remove();
      touchToggle = null;
      touchEnabled = false;
      return;
    }
    const anchors = [...main.querySelectorAll('a[href]')].filter(referenceFor);
    if (!anchors.length) return;
    if (!touchToggle) {
      touchToggle = doc.createElement('button');
      touchToggle.type = 'button';
      touchToggle.className = 'docs-link-preview-toggle';
      touchToggle.setAttribute('aria-pressed', 'false');
      touchToggle.textContent = 'リンク概要ボタンを表示';
      touchToggle.addEventListener('click', () => {
        touchEnabled = !touchEnabled;
        touchToggle.setAttribute('aria-pressed', String(touchEnabled));
        touchToggle.textContent = touchEnabled ? 'リンク概要ボタンを非表示' : 'リンク概要ボタンを表示';
        syncTouchButtons();
      });
      main.prepend(touchToggle);
    }
    if (!touchEnabled) { clearTouchButtons(); return; }
    if (buttons.size) return;
    for (const anchor of anchors) {
      const button = doc.createElement('button');
      button.type = 'button';
      button.className = 'docs-link-preview-trigger';
      button.textContent = '概要';
      const label = (anchor.textContent.trim() || anchor.getAttribute('aria-label') ||
        anchor.querySelector('img[alt]')?.getAttribute('alt') || '参照先').trim();
      button.setAttribute('aria-label', label + 'の概要');
      button.setAttribute('aria-controls', panel.id);
      button.setAttribute('aria-expanded', 'false');
      anchor.after(button);
      buttons.set(button, anchor);
    }
  }
  syncTouchButtons();
  if (touch.addEventListener) touch.addEventListener('change', syncTouchButtons);
  else touch.addListener?.(syncTouchButtons);
}

if (typeof document !== 'undefined') installLinkPreviews(document, window);
