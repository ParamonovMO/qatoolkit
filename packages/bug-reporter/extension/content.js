// content.js — работает в ISOLATED-мире.
// Общается с content_main.js (MAIN) через window.postMessage,
// потому что window в двух мирах — это разные объекты.

(function () {
  "use strict";

  const CHANNEL = "__bug_collector_channel__";
  const TIMEOUT_MS = 1000;

  let nextId = 1;
  const pending = new Map(); // requestId -> resolve

  window.addEventListener("message", (event) => {
    if (event.source !== window) return;
    const data = event.data;
    if (!data || data.channel !== CHANNEL) return;
    if (data.type === "RESPONSE_ERRORS") {
      const resolve = pending.get(data.requestId);
      if (resolve) {
        pending.delete(data.requestId);
        resolve(data.errors || []);
      }
    }
  });

  function requestErrorsFromMain() {
    return new Promise((resolve) => {
      const requestId = nextId++;
      const timer = setTimeout(() => {
        pending.delete(requestId);
        resolve([]); // не зависаем, если MAIN-мир не ответил
      }, TIMEOUT_MS);

      pending.set(requestId, (errors) => {
        clearTimeout(timer);
        resolve(errors);
      });

      window.postMessage(
        { channel: CHANNEL, type: "REQUEST_ERRORS", requestId },
        "*"
      );
    });
  }

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || typeof msg.type !== "string") return;

    if (msg.type === "GET_ERRORS") {
      requestErrorsFromMain()
        .then((errors) => sendResponse(errors.slice(-50)))
        .catch(() => sendResponse([]));
      return true; // асинхронный ответ
    }

    if (msg.type === "CLEAR_ERRORS") {
      window.postMessage({ channel: CHANNEL, type: "CLEAR_ERRORS" }, "*");
      sendResponse(true);
      return true;
    }
  });
})();