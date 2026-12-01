/* snippets.js — генерация строк кода для Selenium / Playwright.
 * Чистые функции, без DOM. Используется в content.js и popup.js.
 * Глобальный объект: window.SelectorSnippets
 */
(function (global) {
  'use strict';

  // Приоритет выбора "лучшего" локатора для сниппета
const PRIORITY = [
  'data-testid',
  'id',
  'name',
  'aria-label',
  'css-short',
  'css-full',
  'xpath-text',
];

function pickBest(locators) {
  if (!Array.isArray(locators) || locators.length === 0) return null;
  return locators
    .slice()
    .sort((a, b) => {
      const ia = PRIORITY.indexOf(a.kind);
      const ib = PRIORITY.indexOf(b.kind);
      return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
    })[0];
}

  // Экранирование для Python-строки в двойных кавычках
  function pyStr(s) {
    return '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
  }

  // ---------- Playwright ----------
  // options: { async: boolean }
  function toPlaywright(loc, options) {
    const isAsync = !!(options && options.async);
    const p = isAsync ? 'await ' : '';
    const L = (expr) => expr; // просто читаемость
    switch (loc.kind) {
      case 'data-testid':
        return `page.getByTestId(${pyStr(loc.value)})`;
      case 'id':
        return `page.locator(${pyStr('#' + loc.value)})`;
      case 'name':
        return `page.locator(${pyStr(`[name="${loc.value}"]`)})`;
      case 'aria-label':
        return `page.getByLabel(${pyStr(loc.value)})`;
      case 'css-short':
      case 'css-full':
        return `page.locator(${pyStr(loc.value)})`;
      case 'xpath-text':
      case 'xpath-abs':
        return `page.locator(${pyStr('xpath=' + loc.value)})`;
      default:
        return `page.locator(${pyStr(loc.value)})`;
    }
    // p не используется здесь — префикс добавляется в buildPlaywrightSnippets
  }

  function buildPlaywrightSnippets(loc, options) {
    const isAsync = !!(options && options.async);
    const a = isAsync ? 'await ' : '';
    const base = toPlaywright(loc, options);
    const txt = 'значение';

    const lines = [
      ['Клик', `${a}${base}.click()`],
      ['Ввод текста', `${a}${base}.fill(${pyStr(txt)})`],
      ['Очистка и ввод', `${a}${base}.fill(${pyStr('')}); ${a}${base}.fill(${pyStr(txt)})`],
      ['Получить текст', `text = ${a}${base}.inner_text()`],
      ['Проверить видимость', `${a}expect(${base}).to_be_visible()`],
      ['Проверить наличие (1 шт.)', `${a}expect(${base}).to_have_count(1)`],
      ['Скролл к элементу', `${a}${base}.scroll_into_view_if_needed()`],
      ['Дождаться кликабельности', `${a}${base}.wait_for(state=${pyStr('visible')})`],
    ];

    const header = isAsync
      ? 'from playwright.async_api import async_playwright, expect'
      : 'from playwright.sync_api import sync_playwright, expect';

    return { header, lines };
  }

  // ---------- Selenium ----------
  function toSeleniumLocator(loc) {
    switch (loc.kind) {
      case 'data-testid':
        return `By.CSS_SELECTOR, '[data-testid="${loc.value.replace(/'/g, "\\'")}"]'`;
      case 'id':
        return `By.ID, ${pyStr(loc.value)}`;
      case 'name':
        return `By.NAME, ${pyStr(loc.value)}`;
      case 'aria-label':
        return `By.CSS_SELECTOR, '[aria-label="${loc.value.replace(/'/g, "\\'")}"]'`;
      case 'css-short':
      case 'css-full':
        return `By.CSS_SELECTOR, ${pyStr(loc.value)}`;
      case 'xpath-text':
      case 'xpath-abs':
        return `By.XPATH, ${pyStr(loc.value)}`;
      default:
        return `By.CSS_SELECTOR, ${pyStr(loc.value)}`;
    }
  }

  function buildSeleniumSnippets(loc) {
    const locator = toSeleniumLocator(loc); // "By.ID, \"foo\"" — вставляем в кортеж
    const tuple = `(${locator})`;
    const txt = 'значение';

    const lines = [
      ['Найти элемент', `el = driver.find_element(${locator})`],
      ['Клик', `el.click()`],
      ['Ввод текста', `el.send_keys(${pyStr(txt)})`],
      ['Очистка и ввод', `el.clear()\nel.send_keys(${pyStr(txt)})`],
      ['Получить текст', `text = el.text`],
      [
        'Дождаться видимости',
        `WebDriverWait(driver, 10).until(\n    EC.visibility_of_element_located(${tuple})\n)`,
      ],
      [
        'Проверить наличие (1 шт.)',
        `assert len(driver.find_elements(${locator})) == 1`,
      ],
      [
        'Скролл к элементу',
        `driver.execute_script("arguments[0].scrollIntoView()", el)`,
      ],
      [
        'Дождаться кликабельности',
        `el = WebDriverWait(driver, 10).until(\n    EC.element_to_be_clickable(${tuple})\n)`,
      ],
    ];

    const header = [
      'from selenium import webdriver',
      'from selenium.webdriver.common.by import By',
      'from selenium.webdriver.support.ui import WebDriverWait',
      'from selenium.webdriver.support import expected_conditions as EC',
    ].join('\n');

    return { header, lines };
  }

  // ---------- Общий билдер ----------
  // framework: 'playwright' | 'selenium'
function buildSnippets(locators, framework, options) {
  const best = pickBest(locators);
  if (!best) return { best: null, header: '', lines: [], warning: null };

  if (framework === 'selenium') {
    return { best, warning: null, ...buildSeleniumSnippets(best) };
  }
  return { best, warning: null, ...buildPlaywrightSnippets(best, options) };
}

  global.SelectorSnippets = {
    pickBest,
    buildSnippets,
    buildPlaywrightSnippets,
    buildSeleniumSnippets,
    toPlaywright,
    toSeleniumLocator,
  };
})(window);