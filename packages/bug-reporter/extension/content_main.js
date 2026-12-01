// content_main.js — работает в MAIN-мире (там же, где код страницы).
// Перехватывает console.error, ошибки и необработанные promise rejection'ы,
// и пересылает их в ISOLATED-мир через window.postMessage,
// потому что window в MAIN и ISOLATED — разные объекты.

(function () {
  "use strict";

  const CHANNEL = "__bug_collector_channel__";
  const MAX_ITEMS = 50;
  const buffer = [];

  function push(item) {
    buffer.push(item);
    if (buffer.length > MAX_ITEMS) buffer.splice(0, buffer.length - MAX_ITEMS);
  }

  function safeString(value) {
    try {
      return String(value);
    } catch (_) {
      return "[unstringifiable]";
    }
  }

  // Перехват console.error
  const origError = console.error.bind(console);
  console.error = function (...args) {
    push({
      type: "console",
      text: args.map(safeString).join(" ").slice(0, 500),
      time: new Date().toISOString(),
    });
    try {
      origError(...args);
    } catch (_) {
      /* ignore */
    }
  };

  // Ошибки JS
  window.addEventListener(
    "error",
    (e) => {
      push({
        type: "exception",
        text: `${e.message || "error"} @ ${e.filename || "?"}:${e.lineno || 0}`,
        time: new Date().toISOString(),
      });
    },
    true
  );

  // Необработанные promise rejection'ы
  window.addEventListener("unhandledrejection", (e) => {
    push({
      type: "promise",
      text: safeString(e.reason).slice(0, 500),
      time: new Date().toISOString(),
    });
  });

  // Отвечаем на запрос от ISOLATED-мира.
  window.addEventListener("message", (event) => {
    if (event.source !== window) return;
    const data = event.data;
    if (!data || data.channel !== CHANNEL) return;

    if (data.type === "REQUEST_ERRORS") {
      window.postMessage(
        {
          channel: CHANNEL,
          type: "RESPONSE_ERRORS",
          requestId: data.requestId,
          errors: buffer.slice(-MAX_ITEMS),
        },
        "*"
      );
    } else if (data.type === "CLEAR_ERRORS") {
      buffer.length = 0;
    }
  });
})();