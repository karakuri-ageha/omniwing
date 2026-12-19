// 静的索引とブラウザの標準機能のみ。検索語はURL・通信・永続ストレージに渡さない。
export const normalize = value => value.normalize('NFKC').toLowerCase().replace(/\s+/gu, ' ').trim();

export function resultUrl(root, path, anchor = '') {
  if (typeof path !== 'string' || /[\\:?#%]/u.test(path) ||
      path.startsWith('/') || path.split('/').some(part => part === '.' || part === '..')) {
    throw new Error('資料の相対URLが不正です。');
  }
  const base = new URL(root);
  if (!base.pathname.endsWith('/') || !['https:', 'http:'].includes(base.protocol)) throw new Error('サイト基準URLが不正です。');
  const url = new URL(path, base);
  if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) throw new Error('サイト外のURLです。');
  if (anchor) url.hash = encodeURIComponent(anchor);
  return url;
}

export function prepareIndex(index, root) {
  if (index?.schema_version !== 2 || !Array.isArray(index.pages) || !index.pages.length) throw new Error('索引形式が不正です。');
  const entries = [];
  const paths = new Set();
  for (const page of index.pages) {
    if (!page || typeof page.title !== 'string' || !Array.isArray(page.sections) || !page.sections.length || paths.has(page.path)) throw new Error('索引ページが不正です。');
    paths.add(page.path);
    if (page.sections[0]?.anchor !== '') throw new Error('ページ概要がありません。');
    const anchors = new Set();
    for (const section of page.sections) {
      if (!section || typeof section.anchor !== 'string' || typeof section.heading !== 'string' ||
          typeof section.text !== 'string' ||
          !Array.isArray(section.trail) || section.trail.some(t => typeof t !== 'string') ||
          anchors.has(section.anchor)) throw new Error('索引の節が不正です。');
      anchors.add(section.anchor);
      const url = resultUrl(root, page.path, section.anchor).href;
      entries.push({
        path: page.path, title: page.title, heading: section.heading, trail: section.trail,
        text: section.text, excerpt: section.text,
        body: normalize(section.text), url, anchor: section.anchor,
        titleNorm: normalize(page.title), headingNorm: normalize(section.heading),
        trailNorm: normalize(section.trail.join(' ')), order: entries.length
      });
    }
    // ページ概要と、見出し直後に本文がない節の下位節抜粋を元文から取得する。
    const pageEntries = entries.slice(-page.sections.length);
    const overview = pageEntries[0];
    overview.excerpt ||= pageEntries.find(e => e.text)?.text || '';
    for (let i = 1; i < pageEntries.length; i++) {
      const entry = pageEntries[i];
      if (entry.text) continue;
      const prefix = [...entry.trail, entry.heading];
      for (const child of pageEntries.slice(i + 1)) {
        if (!prefix.every((title, j) => child.trail[j] === title)) break;
        if (child.text) { entry.excerpt = child.text; entry.descendantExcerpt = true; break; }
      }
    }
  }
  return entries;
}

export function search(entries, input) {
  const phrase = normalize(input);
  if (!phrase) return [];
  const tokens = [...new Set(phrase.split(' '))];
  const matches = [], pages = new Map(), exactPages = new Set();
  for (const entry of entries) {
    const { titleNorm: title, headingNorm: heading, trailNorm: trail, body } = entry;
    const has = word => title.includes(word) || heading.includes(word) || trail.includes(word) || body.includes(word);
    if (!pages.has(entry.path)) pages.set(entry.path, {entries: [], found: new Set()});
    const page = pages.get(entry.path);
    page.entries.push(entry);
    for (const word of tokens) if (has(word)) page.found.add(word);
    if (!tokens.every(has)) continue;
    // ページ題・祖先見出しだけの一致で全節が重複するのを避ける。
    if (entry.anchor && !tokens.some(word => heading.includes(word) || body.includes(word))) continue;
    let score = (title === phrase ? 150 : 0) + (heading === phrase ? 140 : 0) +
      (title.includes(phrase) ? 60 : 0) + (heading.includes(phrase) ? 75 : 0) +
      (body.includes(phrase) ? 30 : 0);
    for (const word of tokens) {
      if (heading.includes(word)) score += 28;
      if (title.includes(word)) score += 18;
      if (body.includes(word)) score += 10;
      if (trail.includes(word)) score += 3;
    }
    matches.push({ entry, score });
    exactPages.add(entry.path);
  }

  // 全語が同じページの異なる節にある場合は、ページ単位の結果を1件補完する。
  // 同じ節で全語一致した結果があるページには重複追加しない。
  for (const [path, page] of pages) {
    if (exactPages.has(path) || page.found.size !== tokens.length) continue;
    const overview = page.entries.find(e => e.anchor === '');
    if (!overview) continue;
    const remaining = new Set(tokens.filter(word => !overview.titleNorm.includes(word)));
    const snippets = [];
    const candidates = page.entries.map(e => ({e, words: tokens.filter(word =>
      e.headingNorm.includes(word) || e.body.includes(word))}));
    while (remaining.size) {
      candidates.sort((a, b) => b.words.filter(w => remaining.has(w)).length -
        a.words.filter(w => remaining.has(w)).length || a.e.order - b.e.order);
      const best = candidates.shift();
      const covered = best?.words.filter(w => remaining.has(w)) || [];
      if (!covered.length) break;
      snippets.push({heading: best.e.heading, text: best.e.text, query: covered.join(' ')});
      for (const word of covered) remaining.delete(word);
    }
    matches.push({entry: {...overview, pageMatch: true, snippets}, score: -1});
  }
  return matches.sort((a, b) => b.score - a.score || a.entry.order - b.entry.order).map(match => match.entry);
}

// Unicodeの文字列境界を維持したまま、元文の抜粋・強調範囲を生成する。
// 正規化によって対応が曖昧になる文字は誤った強調を行わない。
const graphemes = typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter(undefined, {granularity: 'grapheme'}) : null;

export function markedParts(text, query, limit = Infinity) {
  const tokens = [...new Set(normalize(query).split(' ').filter(Boolean))].sort((a, b) => b.length - a.length);
  const chars = Array.from(text);
  // 正規化は文字単位でなく書記素単位で対応付ける（濁点、結合文字など）。
  // Segmenter のない環境でも、結合記号と正規化で結合する隣接文字をまとめる。
  const segments = [];
  if (graphemes) {
    for (const {segment} of graphemes.segment(text)) segments.push(segment);
  } else {
    for (const char of chars) {
      const last = segments.at(-1);
      if (last && (/\p{M}/u.test(char) || (last + char).normalize('NFKC') !== last.normalize('NFKC') + char.normalize('NFKC'))) {
        segments[segments.length - 1] += char;
      } else segments.push(char);
    }
  }
  const offsets = [];
  let unfolded = '', position = 0;
  for (const segment of segments) {
    const n = segment.normalize('NFKC');
    const end = position + Array.from(segment).length;
    unfolded += n;
    for (let j = 0; j < n.toLowerCase().length; j++) offsets.push([position, end]);
    position = end;
  }
  const normalized = text.normalize('NFKC');
  const mapped = normalized.toLowerCase();
  const ranges = [];
  // 例外的な正規化境界は、誤強調を防ぎながら実際の一致位置を探す。
  if (unfolded !== normalized || offsets.length !== mapped.length) {
    offsets.length = 0;
    let prefix = '', previous = '';
    for (let i = 0; i < chars.length; i++) {
      prefix += chars[i];
      const next = prefix.normalize('NFKC').toLowerCase();
      let common = 0;
      while (common < previous.length && common < next.length && previous[common] === next[common]) common++;
      // 変化した正規化区間に関与する元の文字すべてを保持する。
      const start = offsets.slice(common).reduce((min, range) => Math.min(min, range[0]), i);
      offsets.length = common;
      for (let j = common; j < next.length; j++) offsets[j] = [start, i + 1];
      previous = next;
    }
  }
  for (const token of tokens) {
    for (let start = 0; start < mapped.length;) {
      const at = mapped.indexOf(token, start);
      if (at === -1) break;
      if (offsets[at] && offsets[at + token.length - 1]) ranges.push([offsets[at][0], offsets[at + token.length - 1][1]]);
      start = at + token.length;
    }
  }
  ranges.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const first = ranges[0]?.[0] ?? 0;
  const begin = limit === Infinity ? 0 : Math.max(0, first - Math.floor(limit / 4));
  const end = Math.min(chars.length, begin + limit);
  const parts = [];
  if (begin > 0) parts.push({ text: '…', marked: false });
  let cursor = begin;
  for (const [a, b] of ranges) {
    const from = Math.max(begin, a), to = Math.min(end, b);
    if (to <= cursor || from >= end) continue;
    if (from > cursor) parts.push({ text: chars.slice(cursor, from).join(''), marked: false });
    parts.push({ text: chars.slice(Math.max(cursor, from), to).join(''), marked: true });
    cursor = to;
  }
  if (cursor < end) parts.push({ text: chars.slice(cursor, end).join(''), marked: false });
  if (end < chars.length) parts.push({ text: '…', marked: false });
  return parts;
}

let indexPromise;
// 同一ページ内で、今後のリンクプレビューとも共用可能な取得処理。
export function loadDocumentIndex(indexUrl, root) {
  const url = new URL(indexUrl, root);
  const base = new URL(root);
  if (url.origin !== base.origin || url.pathname !== base.pathname + 'assets/data/document-index.json' || url.search || url.hash) {
    return Promise.reject(new Error('索引URLが不正です。'));
  }
  if (!indexPromise) {
    indexPromise = fetch(url, { credentials: 'same-origin', redirect: 'error' })
      .then(response => {
        if (!response.ok) throw new Error('索引取得失敗');
        return response.json();
      }).then(data => prepareIndex(data, root))
      .catch(error => { indexPromise = undefined; throw error; });
  }
  return indexPromise;
}

function initialize() {
  const form = document.getElementById('document-search');
  if (!form || !window.fetch || !String.prototype.normalize) return;
  const input = document.getElementById('document-search-input');
  const panel = document.getElementById('document-search-results');
  const status = document.getElementById('document-search-status');
  const list = document.getElementById('document-search-list');
  const live = document.getElementById('document-search-announcement');
  const submit = form.querySelector('button[type=submit]');
  const more = document.getElementById('document-search-more');
  const closeButton = document.getElementById('document-search-close');
  const root = new URL(form.dataset.siteRoot, location.href);
  if (root.origin !== location.origin) return;
  let timer, revision = 0, composing = false, results = [], shown = 0, query = '';

  function announce(message) {
    status.textContent = message;
    if (live) live.textContent = message;
  }
  function setOpen(open) {
    panel.hidden = !open;
    submit?.setAttribute('aria-expanded', String(open));
  }
  function close() {
    clearTimeout(timer);
    revision++;
    setOpen(false);
    if (live) live.textContent = '';
  }
  function appendParts(node, value, max = Infinity, terms = query) {
    for (const part of markedParts(value, terms, max)) {
      if (part.marked) {
        const mark = document.createElement('mark');
        mark.textContent = part.text;
        node.append(mark);
      } else node.append(document.createTextNode(part.text));
    }
  }
  function renderMore() {
    const fragment = document.createDocumentFragment();
    const end = Math.min(shown + 20, results.length);
    for (const entry of results.slice(shown, end)) {
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = entry.url;
      const title = document.createElement('span');
      title.className = 'docs-search-result-title';
      appendParts(title, entry.title);
      link.append(title);
      if (entry.heading && entry.heading !== entry.title) {
        const heading = document.createElement('span');
        heading.className = 'docs-search-result-section';
        appendParts(heading, entry.heading);
        link.append(heading);
      }
      if (entry.pageMatch) {
        const label = document.createElement('span');
        label.className = 'docs-search-result-section';
        label.textContent = 'ページ内の複数の節に一致';
        link.append(label);
        for (const snippet of entry.snippets.slice(0, 4)) {
          const part = document.createElement('span');
          part.className = 'docs-search-result-excerpt';
          if (snippet.heading) {
            appendParts(part, snippet.heading, 75, snippet.query);
            if (snippet.text) part.append(document.createTextNode('：'));
          }
          appendParts(part, snippet.text, 100, snippet.query);
          link.append(part);
        }
      } else if (entry.excerpt) {
        const excerpt = document.createElement('span');
        excerpt.className = 'docs-search-result-excerpt';
        appendParts(excerpt, entry.excerpt, 125);
        link.append(excerpt);
      }
      item.append(link);
      fragment.append(item);
    }
    list.append(fragment);
    shown = end;
    announce(results.length ? results.length + '件（' + shown + '件表示）' : '該当する資料がありません。');
    more.hidden = shown >= results.length;
  }
  async function run() {
    if (composing) return;
    clearTimeout(timer);
    const current = ++revision;
    const value = input.value.trim();
    if (!value) { close(); return; }
    setOpen(true);
    list.replaceChildren();
    more.hidden = true;
    announce('検索中…');
    try {
      const entries = await loadDocumentIndex(form.dataset.indexUrl, root);
      if (current !== revision || composing) return;
      query = value;
      results = search(entries, value);
      shown = 0;
      renderMore();
    } catch {
      if (current !== revision) return;
      announce('検索索引を取得できませんでした。検索ボタンで再試行できます。');
    }
  }
  function schedule() {
    clearTimeout(timer);
    revision++;
    if (!input.value.trim()) { close(); return; }
    if (!composing) timer = setTimeout(run, 180);
  }

  form.addEventListener('submit', event => { event.preventDefault(); if (!composing) run(); });
  input.addEventListener('input', schedule);
  input.addEventListener('compositionstart', () => { composing = true; close(); });
  input.addEventListener('compositionend', () => { composing = false; schedule(); });
  input.addEventListener('focus', () => { if (input.value.trim() && panel.hidden) schedule(); });
  form.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.isComposing && !composing && !panel.hidden) {
      event.preventDefault();
      close();
      input.focus();
      // focus listener may schedule a search when focus returns from a result.
      close();
    }
  });
  closeButton.addEventListener('click', () => { close(); input.focus(); close(); });
  more.addEventListener('click', () => {
    const previous = shown;
    renderMore();
    list.children[previous]?.querySelector('a')?.focus();
  });
  list.addEventListener('click', event => { if (event.target.closest('a')) close(); });
  document.addEventListener('pointerdown', event => { if (!form.contains(event.target)) close(); });
  form.addEventListener('focusout', event => { if (event.relatedTarget && !form.contains(event.relatedTarget)) close(); });
  form.hidden = false;
}

if (typeof document !== 'undefined') initialize();
