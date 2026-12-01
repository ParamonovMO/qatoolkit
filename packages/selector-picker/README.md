# 🔍 Selector Picker — локатор-помощник

Расширение для Chrome и Яндекс Браузера: кликните по элементу на странице — получите **все уникальные локаторы** и **готовый код действий** для Selenium / Playwright на Python.

Инструмент для QA-инженеров и автотестировщиков: быстрее находить селекторы и сразу копировать рабочие сниппеты.

## Возможности

- 🎯 Режим выбора: элемент под курсором подсвечивается рамкой
- 📋 Все локаторы в одной панели: `id`, `data-testid`, `name`, `aria-label`, короткий и полный CSS, XPath по тексту (`text()` / `contains()`)
- ✅ **Только уникальные локаторы.** Каждый кандидат проверяется в реальном DOM (`querySelectorAll` для CSS, `document.evaluate` с `count()` для XPath). Неуникальные отбрасываются сразу
- 🧭 **Только относительные пути.** Абсолютные XPath (`/html/body/...`) не генерируются — все локаторы переносимы
- 🖱 Кнопка «Копировать» у каждого локатора + «Скопировать всё» одним блоком
- 🐍 **Вкладка Playwright** — готовые строки кода на Python: клик, ввод текста, очистка+ввод, чтение текста, проверка видимости, проверка количества, скролл, ожидание кликабельности. Переключатель sync / async API
- 🐍 **Вкладка Selenium** — те же действия через `By.CSS_SELECTOR` / `By.XPATH` / `By.ID` с `WebDriverWait` и `expected_conditions`
- 🧩 Локатор для сниппета выбирается по приоритету: `data-testid > id > name > aria-label > css > xpath`. В коде импорты и `WebDriverWait` подставляются автоматически
- 🔁 Последний выбор дублируется в попапе — удобно копировать код, не возвращаясь на страницу
- ⌨️ `Esc` — выход из режима

## Установка (режим разработчика)

1. Склонируйте репозиторий
2. Откройте `chrome://extensions` (в Яндекс Браузере — `browser://tune` → Расширения)
3. Включите «Режим разработчика» → «Загрузить распакованное расширение»
4. Укажите папку `extension/`
5. Обновите вкладку (F5), нажмите иконку расширения → «Включить выбор элемента»

> После любого обновления расширения в `chrome://extensions` перезагружайте и вкладку, на которой тестируете — content-script не инжектится в уже открытые страницы задним числом.

## Как пользоваться

1. Откройте страницу и нажмите иконку расширения → «Включить выбор элемента». Попап закроется, на странице включится режим выбора.
2. Наведите курсор на нужный элемент — он подсветится рамкой. Кликните.
3. Откроется панель с тремя вкладками:
   - **Локаторы** — только уникальные, относительные. У каждого — кнопка «Копировать».
   - **Playwright** — готовые строки для Python. Переключатель `async API` добавляет `await`.
   - **Selenium** — готовые строки с `WebDriverWait` там, где это нужно.
4. На вкладках кода — кнопка «Копировать» у каждого действия и «Скопировать всё» для блока целиком.
5. `Esc` — выйти из режима.

### Пример сгенерированного кода

Playwright (sync):

```python
from playwright.sync_api import sync_playwright, expect

page.getByTestId("login-submit").click()
page.getByTestId("login-submit").fill("значение")
text = page.getByTestId("login-submit").inner_text()
expect(page.getByTestId("login-submit")).to_be_visible()

### Selenium
from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC

el = driver.find_element(By.CSS_SELECTOR, '[data-testid="login-submit"]')
el.click()
el.send_keys("значение")
WebDriverWait(driver, 10).until(
    EC.visibility_of_element_located((By.CSS_SELECTOR, '[data-testid="login-submit"]'))
)
```

## Архитектура

```
extension/
├── manifest.json   # MV3, permissions: activeTab + storage + clipboardWrite + scripting
├── snippets.js     # чистые генераторы кода для Playwright / Selenium
├── content.js      # режим выбора, генерация уникальных локаторов, панель с табами
├── content.css     # подсветка, панель, табы, блоки кода
├── popup.html      # управление режимом, вкладки с последним выбором
├── popup.js        # обмен сообщениями с content-скриптом, рендер сниппетов
└── icons/          # 16 / 48 / 128
```

Ключевые механики:

- `document.elementFromPoint — попадание в элемент под курсором
- Проверка уникальности: querySelectorAll для CSS, document.evaluate с count() для XPath
- Экранирование селекторов через CSS.escape; XPath 1.0 не умеет экранировать кавычки внутри литерала — такие текстовые XPath не предлагаются
- snippets.js — чистые функции без DOM: один и тот же генератор используется и в content.js, и в popup.js. Удобно тестировать (node --check, при желании — unit-тесты)
- Подсветка и панель живут в слое с pointer-events: none — не мешают работе страницы


## Roadmap

- [ ] Копирование в формате Playwright (`page.locator(...)`) и Selenium (`By.CSS_SELECTOR`)
- [ ] Элементы внутри Shadow DOM
- [ ] Поддержка iframe
- [ ] Генерация сниппета Page Object

## Лицензия

MIT — см. [LICENSE](LICENSE).
