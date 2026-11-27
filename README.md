# 🔍 Selector Picker — локатор-помощник

Расширение для Chrome и Яндекс Браузера: кликните по элементу на странице — получите **все возможные локаторы** с проверкой уникальности и кнопкой «Копировать».

![Python](https://img.shields.io/badge/JavaScript-MV3-F7DF1E?style=flat-square)
![Chrome](https://img.shields.io/badge/Chrome-MV3-4285F4?style=flat-square&logo=googlechrome&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-green?style=flat-square)

Инструмент для QA-инженеров и автотестировщиков: быстрее находить селекторы для Playwright, Selenium и любых фреймворков.

## Возможности

- 🎯 Режим выбора: элемент под курсором подсвечивается рамкой
- 📋 Все локаторы в одной панели: `id`, `data-testid`, `name`, `aria-label`, короткий и полный CSS, XPath по тексту (`text()` и `contains()`), абсолютный XPath
- ✅ Проверка **уникальности** каждого локатора в реальном DOM (метки «уникален» / «не уникален»)
- 🖱 Кнопка «Копировать» у каждого локатора + «Скопировать всё» одним блоком
- 🔁 Последний выбор дублируется в попапе (localStorage) — удобно переключаться между вкладками
- ⌨️ `Esc` — выход из режима

## Установка (режим разработчика)

1. Склонируйте репозиторий
2. Откройте `browser://extensions` (в Яндекс Браузере — `browser://tune` → Расширения)
3. Включите «Режим разработчика» → «Загрузить распакованное расширение»
4. Укажите папку `extension/`
5. Обновите вкладку, нажмите иконку расширения → «Включить выбор элемента»

## Архитектура

```
extension/
├── manifest.json   # MV3, permissions: activeTab + storage + clipboardWrite
├── content.js      # режим выбора, генерация локаторов, панель
├── content.css     # подсветка и панель
├── popup.html      # управление режимом, последний выбор
├── popup.js        # обмен сообщениями с content-скриптом
└── icons/          # 16 / 48 / 128
```

Ключевые механики:

- `document.elementFromPoint` — попадание в элемент под курсором
- Проверка уникальности: `querySelectorAll` для CSS, `document.evaluate` с `count()` для XPath
- Экранирование селекторов через `CSS.escape`; XPath 1.0 не умеет экранировать кавычки внутри литерала — такие текстовые XPath не предлагаются
- Подсветка и панель живут в слое с `pointer-events: none` — не мешают работе страницы

## Roadmap

- [ ] Копирование в формате Playwright (`page.locator(...)`) и Selenium (`By.CSS_SELECTOR`)
- [ ] Элементы внутри Shadow DOM
- [ ] Поддержка iframe
- [ ] Генерация сниппета Page Object

## Лицензия

MIT — см. [LICENSE](LICENSE).
