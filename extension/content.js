(() => {
  let active = false;
  let highlight = null, hint = null, panel = null;

  const cls = (n) => 'sp-' + n;

  function ensureOverlay() {
    if (!highlight) {
      highlight = document.createElement('div');
      highlight.className = cls('highlight');
      hint = document.createElement('div');
      hint.className = cls('hint');
      hint.textContent = 'Кликните по элементу, чтобы увидеть локаторы. Esc — выход.';
      document.documentElement.appendChild(highlight);
      document.documentElement.appendChild(hint);
    }
  }

  function moveHighlight(el) {
    const r = el.getBoundingClientRect();
    highlight.style.left = r.left + 'px';
    highlight.style.top = r.top + 'px';
    highlight.style.width = r.width + 'px';
    highlight.style.height = r.height + 'px';
  }

  function start() {
    if (active) return;
    active = true;
    ensureOverlay();
    highlight.style.display = 'block';
    hint.style.display = 'block';
    document.addEventListener('mousemove', onMove, true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('keydown', onKey, true);
    chrome.storage.local.set({ spActive: true });
  }

  function stop() {
    active = false;
    if (highlight) highlight.style.display = 'none';
    if (hint) hint.style.display = 'none';
    if (panel) panel.remove(), panel = null;
    document.removeEventListener('mousemove', onMove, true);
    document.removeEventListener('click', onClick, true);
    document.removeEventListener('keydown', onKey, true);
    chrome.storage.local.set({ spActive: false });
  }

  function onMove(e) {
    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (el && el !== highlight && el !== hint) moveHighlight(el);
  }

  function onKey(e) {
    if (e.key === 'Escape') { e.stopPropagation(); stop(); }
  }

  function onClick(e) {
    e.preventDefault();
    e.stopPropagation();
    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (el) showPanel(el);
  }

  // ---------- генерация локаторов ----------

  const cssUnique = (sel) => {
    try { return document.querySelectorAll(sel).length === 1; } catch { return false; }
  };
  const xpathUnique = (xp) => {
    try {
      return document.evaluate('count(' + xp + ')', document, null,
        XPathResult.NUMBER_TYPE, null).numberValue === 1;
    } catch { return false; }
  };
  const nth = (el) => {
    let i = 1, s = el;
    while ((s = s.previousElementSibling)) if (s.tagName === el.tagName) i++;
    return i;
  };

  function shortCss(el) {
    const cands = [];
    if (el.id) cands.push('#' + CSS.escape(el.id));
    if (el.hasAttribute('data-testid')) cands.push('[data-testid="' + el.getAttribute('data-testid') + '"]');
    if (el.name) cands.push('[name="' + el.name + '"]');
    if (el.tagName === 'INPUT' && el.getAttribute('type')) cands.push(el.tagName.toLowerCase() + '[type="' + el.getAttribute('type') + '"]');
    if (el.classList.length) cands.push(el.tagName.toLowerCase() + '.' + [...el.classList].map(CSS.escape).join('.'));
    for (const c of cands) if (cssUnique(c)) return c;
    // подъём по DOM до первого уникального предка
    let parts = [], node = el;
    while (node && node !== document.body) {
      parts.unshift(node.tagName.toLowerCase() + ':nth-of-type(' + nth(node) + ')');
      node = node.parentElement;
      if (node && node !== document.body) {
        const sel = node.tagName.toLowerCase() + parts.join(' > ');
        // уникален ли предок с частью пути до цели?
        if (cssUnique(sel) ) { parts.unshift(node.tagName.toLowerCase() + ':nth-of-type(' + nth(node) + ')'); break; }
      }
    }
    let sel = parts.join(' > ');
    if (node && node !== document.body) sel = node.tagName.toLowerCase() + ' ' + sel;
    else if (node === document.body) sel = 'body ' + sel;
    return cssUnique(sel) ? sel : null;
  }

  function fullCss(el) {
    const parts = [];
    let node = el;
    while (node && node !== document.documentElement) {
      parts.unshift(node.tagName.toLowerCase() + ':nth-of-type(' + nth(node) + ')');
      node = node.parentElement;
    }
    return parts.join(' > ');
  }

  function xpathByText(el) {
    const text = (el.childNodes.length && [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join(' ')) || '';
    if (!text) return null;
    const q = text.includes('"') && text.includes("'") ? null : (text.includes('"') ? "'" : '"');
    if (!q) return null; // XPath 1.0 не умеет экранировать обе кавычки в литерале
    const short = text.length <= 60 ? text : text.slice(0, 57) + '...';
    if (short !== text) return '//'+el.tagName.toLowerCase()+'[contains(text(),' + q + short.replace(/'/g, "\\'") + q + ')]';
    return '//' + el.tagName.toLowerCase() + '[text()=' + q + text + q + ']';
  }

  function absXpath(el) {
    const parts = [];
    let node = el;
    while (node && node !== document.documentElement) {
      parts.unshift('/' + node.tagName.toLowerCase() + '[' + nth(node) + ']');
      node = node.parentElement;
    }
    return '/html' + parts.join('');
  }

  function buildLocators(el) {
    const out = [];
    const push = (label, value) => { if (value) out.push({ label, value }); };
    if (el.id) push('id', '#' + CSS.escape(el.id));
    if (el.hasAttribute('data-testid')) push('data-testid', '[data-testid="' + el.getAttribute('data-testid') + '"]');
    if (el.name) push('name', '[name="' + el.name + '"]');
    if (el.getAttribute('aria-label')) push('aria-label', '[aria-label="' + el.getAttribute('aria-label') + '"]');
    const sc = shortCss(el);
    if (sc) push('CSS (короткий)', sc);
    push('CSS (полный)', fullCss(el));
    const xt = xpathByText(el);
    if (xt) push('XPath (текст)', xt);
    push('XPath (абс.)', absXpath(el));
    return out.map(l => ({ ...l, unique: l.label.startsWith('XPath') ? xpathUnique(l.value) : cssUnique(l.value) }));
  }

  // ---------- панель ----------

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
    } else fallbackCopy(text);
  }
  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta);
    ta.select(); document.execCommand('copy'); ta.remove();
  }

  function showPanel(el) {
    if (panel) panel.remove();
    panel = document.createElement('div');
    panel.className = cls('panel');
    const locs = buildLocators(el);
    const tag = el.tagName.toLowerCase() + (el.id ? '#' + el.id : '');
    let html = '<header><b>🔍 ' + tag + '</b><button class="' + cls('close') + '">✕</button></header>';
    html += '<button class="' + cls('copyall') + '">Скопировать всё</button>';
    if (!locs.length) html += '<div class="' + cls('empty') + '">Локаторы не найдены</div>';
    for (const l of locs) {
      html += '<div class="' + cls('row') + '">'
        + '<span class="' + cls('label') + '">' + l.label + '</span>'
        + '<code class="' + cls('code') + '">' + l.value.replace(/</g, '&lt;') + '</code>'
        + '<span class="' + cls('badge') + (l.unique ? ' ok' : ' dup') + '">' + (l.unique ? 'уникален' : 'не уник.') + '</span>'
        + '<button class="' + cls('copy') + '">Копировать</button>'
        + '</div>';
    }
    panel.innerHTML = html;
    document.documentElement.appendChild(panel);

    panel.querySelector('.' + cls('close')).onclick = () => { panel.remove(); panel = null; };
    panel.querySelector('.' + cls('copyall')).onclick = () => {
      const all = locs.map(l => l.label + ': ' + l.value + (l.unique ? '  (уникален)' : '  (НЕ уникален)')).join('\n');
      copyText(all);
      panel.querySelector('.' + cls('copyall')).textContent = 'Скопировано ✓';
    };
    panel.querySelectorAll('.' + cls('copy')).forEach((btn, i) => {
      btn.onclick = (ev) => {
        copyText(locs[i].value);
        const old = btn.textContent; btn.textContent = '✓';
        setTimeout(() => { btn.textContent = old; }, 800);
      };
    });

    const tagFull = el.tagName.toLowerCase() + (el.id ? '#' + el.id : '');
    const best = locs.find(l => l.unique) || null;
    chrome.storage.local.set({
      spLast: {
        tag: tagFull,
        best: best ? best.label + ': ' + best.value : null,
        all: locs.map(l => l.label + ': ' + l.value).join('\n'),
        url: location.href
      }
    });
  }

  chrome.runtime.onMessage.addListener((msg, _s, send) => {
    if (msg && msg.type === 'SP_TOGGLE') {
      active ? stop() : start();
      send({ active });
    } else if (msg && msg.type === 'SP_STATE') {
      send({ active });
    }
    return true;
  });

  window.addEventListener('beforeunload', () => chrome.storage.local.set({ spActive: false }));
})();
