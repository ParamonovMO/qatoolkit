// content.js — ISOLATED-мир.
// Мост между MAIN (content_main.js) и background/popup.
// Паттерн: requestId + Map + таймаут.

(function () {
  "use strict";

  const CHANNEL = "__recorder_channel__";
  const TIMEOUT_MS = 1500;

  let nextId = 1;
  const pending = new Map(); // requestId -> resolve

  window.addEventListener("message", (event) => {
    if (event.source !== window) return;
    const data = event.data;
    if (!data || data.channel !== CHANNEL) return;

    if (data.type === "STEPS_RESPONSE" || data.type === "STATUS_RESPONSE") {
      const resolve = pending.get(data.requestId);
      if (resolve) {
        pending.delete(data.requestId);
        resolve(data);
      }
    }
  });

  function askMain(payload) {
    return new Promise((resolve) => {
      const requestId = nextId++;
      const timer = setTimeout(() => {
        pending.delete(requestId);
        resolve(null);
      }, TIMEOUT_MS);

      pending.set(requestId, (value) => {
        clearTimeout(timer);
        resolve(value);
      });

      window.postMessage({ channel: CHANNEL, requestId, ...payload }, "*");
    });
  }

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || typeof msg.type !== "string") return;

    if (msg.type === "START_RECORDING") {
      window.postMessage({ channel: CHANNEL, type: "START_RECORDING" }, "*");
      sendResponse({ ok: true });
      return true;
    }

    if (msg.type === "STOP_RECORDING") {
      window.postMessage({ channel: CHANNEL, type: "STOP_RECORDING" }, "*");
      askMain({ type: "GET_STEPS" })
        .then((res) => sendResponse((res && res.steps) || []))
        .catch(() => sendResponse([]));
      return true;
    }

    if (msg.type === "GET_STEPS") {
      askMain({ type: "GET_STEPS" })
        .then((res) => sendResponse((res && res.steps) || []))
        .catch(() => sendResponse([]));
      return true;
    }

    if (msg.type === "GET_STATUS") {
      askMain({ type: "GET_STATUS" })
        .then((res) =>
          sendResponse({
            recording: !!(res && res.recording),
            stepsCount: (res && res.stepsCount) || 0,
          })
        )
        .catch(() => sendResponse({ recording: false, stepsCount: 0 }));
      return true;
    }

    if (msg.type === "CLEAR_STEPS") {
      window.postMessage({ channel: CHANNEL, type: "CLEAR_STEPS" }, "*");
      sendResponse({ ok: true });
      return true;
    }
  });
})();