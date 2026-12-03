# QA Toolkit

Три QA-инструмента в одном расширении Manifest V3 для Chrome и Яндекс Браузера. Набор помогает собрать контекст дефекта, записать шаги и подобрать локаторы для UI-автоматизации.

| Инструмент | Результат |
| --- | --- |
| [Bug Reporter](packages/bug-reporter/README.md) | Markdown-заготовка баг-репорта, ошибки консоли и сети, скриншот. Сохранение на локальный FastAPI-сервер доступно при его запуске. |
| [Test Case Recorder](packages/test-case-recorder/README.md) | Шаги в виде черновика сценария Playwright Python. Assertions добавляются вручную. |
| [Selector Picker](packages/selector-picker/README.md) | Локаторы, уникальные в текущем DOM, и сниппеты для Playwright и Selenium. |

## Установка

1. Откройте `chrome://extensions` или `browser://extensions` в режиме разработчика.
2. Выберите «Загрузить распакованное расширение» и укажите корень репозитория с [manifest.json](manifest.json).
3. Перезагрузите тестируемую вкладку и выберите нужный инструмент в меню расширения.

## Сохранение баг-репортов

Из корня репозитория запустите сервер через Docker.

```bash
docker compose -f packages/bug-reporter/docker-compose.yml up -d --build
```

Сервер доступен на `http://localhost:8765`. Отчёты сохраняются в `packages/bug-reporter/reports/`. Порядок запуска на Python описан в [документации Bug Reporter](packages/bug-reporter/README.md).

## Проверки и структура

```bash
cd packages/test-case-recorder
npm ci
npm test
```

Эти тесты проверяют подбор локаторов Recorder на Vitest и jsdom. Автоматический прогон собранного расширения в репозитории пока отсутствует. [popup](popup) содержит общий интерфейс, а [packages](packages) — реализации отдельных инструментов.
