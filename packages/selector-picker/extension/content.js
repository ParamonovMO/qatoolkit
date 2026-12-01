/* content.js — режим выбора, генерация локаторов, панель с вкладками. */
(function () {
  'use strict';

  const PANEL_ID = 'sp-panel';
  const HIGHLIGHT_ID = 'sp-highlight';
  const STORAGE_KEY = 'sp:lastPick';

  let active = false;
  let highlightEl = null;
  let panelEl = null;
  let currentTab = 'locators'; // 'locators' | 'playwright' | 'selenium'
  let lastLocators = [];
  let pwAsync = false;

  // ---------- Инициализация ----------
  function ensureHighlight() {
    if (highlightEl) return highlightEl;
    highlightEl = document.createElement('div');
    highlightEl.id = HIGHLIGHT_ID;
    highlightEl.style.cssText =
      'position:fixed;pointer-events:none;z-index:2147483646;border:2px solid #2563eb;' +
      'background:rgba(37,99,235,.08);border-radius:2px;display:none;';
    document.documentElement.appendChild(highlightEl);
    return highlightEl;
  }

  function ensurePanel() {
    if (panelEl) return panelEl;
    panelEl = document.createElement('div');
    panelEl.id = PANEL_ID;
    panelEl.innerHTML = `
      <div class="sp-tabs">
        <button class="sp-tab" data-tab="locators">Локаторы</button>
        <button class="sp-tab" data-tab="playwright">Playwright</button>
        <button class="sp-tab" data-tab="selenium">Selenium</button>
        <button class="sp-close" title="Закрыть (Esc)">✕</button>
      </div>
      <div class="sp-body" id="sp-body"></div>
    `;
    panelEl.addEventListener('click', onPanelClick);
    document.documentElement.appendChild(panelEl);
    return panelEl;
  }

  // ---------- Логика выбора ----------
  // >>> ВСТАВИТЬ СЮДА ВАШУ ФУНКЦИЮ generateLocators(el) — она должна вернуть
  // массив вида [{ kind, value, unique }, ...].
  // Ниже — минимальная заглушка, если у вас её нет в этом файле:
  function generateLocators(el) {
  const out = [];
  const push = (kind, value) => {
    if (!value) return;
    let unique = false;
    try {
      if (kind.startsWith('xpath')) {
        const r = document.evaluate(
          'count(' + value + ')',
          document,
          null,
          XPathResult.NUMBER_TYPE,
          null
        );
        unique = r.numberValue === 1;
      } else {
        unique = document.querySelectorAll(value).length === 1;
      }
    } catch (e) {
      unique = false;
    }
    // Оставляем только уникальные
    if (unique) out.push({ kind, value, unique: true });
  };

  const testid = el.getAttribute('data-testid');
  if (testid) push('data-testid', testid);

  if (el.id) push('id', el.id);

  if (el.getAttribute('name')) push('name', el.getAttribute('name'));

  if (el.getAttribute('aria-label')) push('aria-label', el.getAttribute('aria-label'));

  const tag = el.tagName.toLowerCase();

  if (el.classList.length) {
    push('css-short', tag + '.' + [...el.classList].map((c) => CSS.escape(c)).join('.'));
  }

  push('css-full', buildCssPath(el));

  const text = (el.textContent || '').trim();
  if (text && text.length < 80 && !text.includes("'") && !text.includes('"')) {
    push('xpath-text', `//${tag}[text()="${text}"]`);
  }

  // xpath-abs больше не генерируем

  return out; // уже только уникальные
}

  function buildCssPath(el) {
    const parts = [];
    while (el && el.nodeType === 1 && el !== document.documentElement) {
      let part = el.tagName.toLowerCase();
      if (el.id) {
        part = '#' + CSS.escape(el.id);
        parts.unshift(part);
        break;
      }
      const parent = el.parentElement;
      if (parent) {
        const same = [...parent.children].filter((c) => c.tagName === el.tagName);
        if (same.length > 1) part += `:nth-of-type(${same.indexOf(el) + 1})`;
      }
      parts.unshift(part);
      el = el.parentElement;
    }
    return parts.join(' > ');
  }

  // ---------- Рендер ----------
  function setTab(tab) {
    currentTab = tab;
    if (!panelEl) return;
    panelEl.querySelectorAll('.sp-tab').forEach((b) => {
      b.classList.toggle('active', b.dataset.tab === tab);
    });
    renderBody();
  }

  function renderBody() {
    const body = panelEl && panelEl.querySelector('#sp-body');
    if (!body) return;
    body.innerHTML = '';

    if (currentTab === 'locators') {
      body.appendChild(renderLocatorsTab(lastLocators));
    } else if (currentTab === 'playwright') {
      body.appendChild(renderCodeTab('playwright'));
    } else if (currentTab === 'selenium') {
      body.appendChild(renderCodeTab('selenium'));
    }
  }

  function renderLocatorsTab(locators) {
    const wrap = document.createElement('div');
    if (!locators.length) {
      wrap.textContent = 'Нет локаторов';
      return wrap;
    }
    locators.forEach((loc) => {
      const row = document.createElement('div');
      row.className = 'sp-row';
      const badge = document.createElement('span');
      badge.className = 'sp-badge ' + (loc.unique ? 'ok' : 'bad');
      badge.textContent = loc.unique ? 'уникален' : 'не уникален';
      const kind = document.createElement('span');
      kind.className = 'sp-kind';
      kind.textContent = loc.kind;
      const code = document.createElement('code');
      code.textContent = loc.value;
      const btn = document.createElement('button');
      btn.className = 'sp-copy';
      btn.textContent = 'Копировать';
      btn.addEventListener('click', () => copyText(loc.value));
      row.append(badge, kind, code, btn);
      wrap.appendChild(row);
    });
    return wrap;
  }

  function renderCodeTab(framework) {
    const wrap = document.createElement('div');
    const res = window.SelectorSnippets.buildSnippets(lastLocators, framework, {
      async: pwAsync,
    });

    if (framework === 'playwright') {
      const cb = document.createElement('label');
      cb.className = 'sp-checkbox';
      cb.innerHTML = `<input type="checkbox" ${pwAsync ? 'checked' : ''}> async API`;
      cb.querySelector('input').addEventListener('change', (e) => {
        pwAsync = e.target.checked;
        renderBody();
      });
      wrap.appendChild(cb);
    }

    if (res.warning) {
      const warn = document.createElement('div');
      warn.className = 'sp-warning';
      warn.textContent = '⚠ ' + res.warning;
      wrap.appendChild(warn);
    }

    if (res.header) {
      wrap.appendChild(renderCodeBlock('Импорты', res.header));
    }

    res.lines.forEach(([title, code]) => {
      wrap.appendChild(renderCodeBlock(title, code));
    });

    const allBtn = document.createElement('button');
    allBtn.className = 'sp-copy-all';
    allBtn.textContent = 'Скопировать всё';
    allBtn.addEventListener('click', () => {
      const all = [res.header, ...res.lines.map(([, c]) => c)].filter(Boolean).join('\n\n');
      copyText(all);
    });
    wrap.appendChild(allBtn);

    return wrap;
  }

  function renderCodeBlock(title, code) {
    const block = document.createElement('div');
    block.className = 'sp-code-block';
    const head = document.createElement('div');
    head.className = 'sp-code-head';
    head.textContent = title;
    const btn = document.createElement('button');
    btn.className = 'sp-copy';
    btn.textContent = 'Копировать';
    btn.addEventListener('click', () => copyText(code));
    head.appendChild(btn);
    const pre = document.createElement('pre');
    pre.textContent = code;
    block.append(head, pre);
    return block;
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
    } else {
      fallbackCopy(text);
    }
  }

  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;left:-9999px;';
    document.documentElement.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
    } finally {
      ta.remove();
    }
  }

  // ---------- Обработчики ----------
  function onPanelClick(e) {
    const tabBtn = e.target.closest('.sp-tab');
    if (tabBtn) {
      setTab(tabBtn.dataset.tab);
      return;
    }
    if (e.target.closest('.sp-close')) {
      stop();
    }
  }

  function onMouseMove(e) {
    if (!active) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (!el || el === highlightEl || panelEl && panelEl.contains(el)) return;
    const h = ensureHighlight();
    const r = el.getBoundingClientRect();
    h.style.display = 'block';
    h.style.left = r.left + 'px';
    h.style.top = r.top + 'px';
    h.style.width = r.width + 'px';
    h.style.height = r.height + 'px';
  }

  function onClick(e) {
    if (!active) return;
    if (panelEl && panelEl.contains(e.target)) return;
    e.preventDefault();
    e.stopPropagation();
    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (!el) return;
    lastLocators = generateLocators(el);
    // сохранить для popup
    try {
      chrome.storage?.local?.set({ [STORAGE_KEY]: { locators: lastLocators } });
    } catch (_) {}
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ locators: lastLocators }));
    } catch (_) {}
    ensurePanel();
    panelEl.style.display = 'block';
    setTab(currentTab || 'locators');
    ensureHighlight().style.display = 'none';
  }

  function onKey(e) {
    if (e.key === 'Escape') stop();
  }

  function start() {
    active = true;
    ensureHighlight();
    document.addEventListener('mousemove', onMouseMove, true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('keydown', onKey, true);
  }

  function stop() {
    active = false;
    document.removeEventListener('mousemove', onMouseMove, true);
    document.removeEventListener('click', onClick, true);
    document.removeEventListener('keydown', onKey, true);
    if (highlightEl) highlightEl.style.display = 'none';
    if (panelEl) panelEl.style.display = 'none';
  }

  // ---------- Сообщения из popup ----------
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg && msg.type === 'sp:start') {
      start();
      sendResponse({ ok: true });
    } else if (msg && msg.type === 'sp:stop') {
      stop();
      sendResponse({ ok: true });
    } else if (msg && msg.type === 'sp:getLast') {
      sendResponse({ locators: lastLocators });
    }
    return true;
  });

  // Экспорт для отладки
  window.__selectorPicker = { start, stop, generateLocators };
})();