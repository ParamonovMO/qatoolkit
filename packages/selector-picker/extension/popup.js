/* popup.js — управление режимом + рендер последнего выбора. */
(function () {
  'use strict';

  const STORAGE_KEY = 'sp:lastPick';
  let currentTab = 'locators';
  let pwAsync = false;
  let lastLocators = [];

  const body = document.getElementById('body');

  // ---------- Управление режимом ----------
async function sendToActiveTab(type, { closePopup = false } = {}) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.id) return;
  try {
    await chrome.tabs.sendMessage(tab.id, { type });
    if (closePopup) window.top.close(); // ← закрываем попап после успеха
  } catch (e) {
    console.warn('[Selector Picker] не удалось отправить сообщение:', e.message);
    alert(
      'Content script недоступен на этой странице.\n' +
      'Перезагрузите вкладку (F5) и попробуйте снова.\n' +
      'На служебных страницах (chrome://, browser://, chrome-extension://) расширение не работает.'
    );
  }
}

document.getElementById('btn-start').addEventListener('click', () => {
  sendToActiveTab('sp:start', { closePopup: true });
});

document.getElementById('btn-stop').addEventListener('click', () => {
  sendToActiveTab('sp:stop', { closePopup: true });
});

  // ---------- Табы ----------
  document.querySelectorAll('.tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      currentTab = btn.dataset.tab;
      document.querySelectorAll('.tab').forEach((b) =>
        b.classList.toggle('active', b.dataset.tab === currentTab)
      );
      render();
    });
  });

  // ---------- Загрузка последнего выбора ----------
  async function loadLast() {
    // 1) chrome.storage.local
    try {
      const res = await chrome.storage.local.get(STORAGE_KEY);
      if (res && res[STORAGE_KEY] && Array.isArray(res[STORAGE_KEY].locators)) {
        lastLocators = res[STORAGE_KEY].locators;
        return;
      }
    } catch (_) {}

    // 2) localStorage текущей вкладки через content script
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab && tab.id) {
        const resp = await chrome.tabs.sendMessage(tab.id, { type: 'sp:getLast' });
        if (resp && Array.isArray(resp.locators) && resp.locators.length) {
          lastLocators = resp.locators;
        }
      }
    } catch (_) {}
  }

  // ---------- Рендер ----------
  function render() {
    if (!lastLocators.length) {
      body.innerHTML =
        '<div class="empty">Кликните «Включить выбор элемента» и выберите элемент на странице.</div>';
      return;
    }
    body.innerHTML = '';
    if (currentTab === 'locators') {
      body.appendChild(renderLocatorsTab(lastLocators));
    } else {
      body.appendChild(renderCodeTab(currentTab));
    }
  }

  function renderLocatorsTab(locators) {
    const wrap = document.createElement('div');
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
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = pwAsync;
      input.addEventListener('change', (e) => {
        pwAsync = e.target.checked;
        render();
      });
      cb.append(input, document.createTextNode(' async API'));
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
      const all = [res.header, ...res.lines.map(([, c]) => c)]
        .filter(Boolean)
        .join('\n\n');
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
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
    } finally {
      ta.remove();
    }
  }

  // ---------- Старт ----------
  loadLast().finally(render);
})();