// content_main.js — MAIN-мир.
// Слушает клики/ввод/навигацию в capture phase, сериализует элемент
// и отправляет шаг в ISOLATED через window.postMessage.

(function () {
  "use strict";

  const CHANNEL = "__recorder_channel__";
  const MAX_STEPS = 500;

  let recording = false;
  let steps = [];
  let lastUrl = location.href;

  function serializeElement(el) {
    if (!el || el.nodeType !== 1) return null;

    const attrs = {};
    for (const name of [
      "id",
      "name",
      "type",
      "role",
      "aria-label",
      "aria-labelledby",
      "placeholder",
      "href",
      "alt",
      "title",
    ]) {
      if (el.hasAttribute && el.hasAttribute(name)) {
        attrs[name] = el.getAttribute(name);
      }
    }

    const testid = {};
    for (const a of ["data-testid", "data-test", "data-cy", "data-qa"]) {
      if (el.hasAttribute && el.hasAttribute(a)) testid[a] = el.getAttribute(a);
    }

    let candidates = [];
    try {
      if (
        window.RecorderSelectors &&
        window.RecorderSelectors.getSelectorCandidates
      ) {
        candidates = window.RecorderSelectors.getSelectorCandidates(el);
      }
    } catch (_) {
      candidates = [];
    }

    return {
      tag: el.tagName,
      text: (el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 120),
      attrs,
      testid,
      candidates,
      css: candidates.find((c) => c.type === "css")?.value || null,
    };
  }

  function emit(step) {
    if (!recording) return;
    if (steps.length >= MAX_STEPS) return;
    step.time = Date.now();
    steps.push(step);
    window.postMessage({ channel: CHANNEL, type: "STEP", step }, "*");
  }

  document.addEventListener(
    "click",
    (e) => {
      if (!recording) return;
      const el = e.target;
      if (!el || el.nodeType !== 1) return;
      if (el.closest && el.closest("[data-recorder-ignore]")) return;
      emit({ action: "click", target: serializeElement(el) });
    },
    true
  );

  const inputTimers = new WeakMap();

  document.addEventListener(
    "input",
    (e) => {
      if (!recording) return;
      const el = e.target;
      if (!el || el.nodeType !== 1) return;
      if (!el.matches || !el.matches("input, textarea, select")) return;
      if (el.closest && el.closest("[data-recorder-ignore]")) return;

      const existing = inputTimers.get(el);
      if (existing) clearTimeout(existing);

      const timer = setTimeout(() => {
        inputTimers.delete(el);
        emit({
          action: "fill",
          target: serializeElement(el),
          value:
            el.type === "password"
              ? "***"
              : String(el.value == null ? "" : el.value).slice(0, 2000),
        });
      }, 300);

      inputTimers.set(el, timer);
    },
    true
  );

  document.addEventListener(
    "change",
    (e) => {
      if (!recording) return;
      const el = e.target;
      if (!el || el.nodeType !== 1) return;
      if (
        !el.matches ||
        !el.matches("select, input[type=checkbox], input[type=radio]")
      )
        return;
      if (el.closest && el.closest("[data-recorder-ignore]")) return;

      let value;
      if (el.type === "checkbox" || el.type === "radio") {
        value = el.checked;
      } else {
        value = String(el.value == null ? "" : el.value);
      }

      emit({ action: "select", target: serializeElement(el), value });
    },
    true
  );

  function emitNavigation(url) {
    if (!recording) return;
    if (!url) return;
    emit({ action: "navigate", url });
  }

  function checkUrlChange() {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      emitNavigation(lastUrl);
    }
  }

  window.addEventListener("popstate", checkUrlChange, true);
  window.addEventListener("hashchange", checkUrlChange, true);

  try {
    const origPush = history.pushState;
    const origReplace = history.replaceState;
    history.pushState = function () {
      const r = origPush.apply(this, arguments);
      checkUrlChange();
      return r;
    };
    history.replaceState = function () {
      const r = origReplace.apply(this, arguments);
      checkUrlChange();
      return r;
    };
  } catch (_) {
    /* ignore */
  }

  window.addEventListener("message", (event) => {
    if (event.source !== window) return;
    const data = event.data;
    if (!data || data.channel !== CHANNEL) return;

    if (data.type === "START_RECORDING") {
      recording = true;
      steps = [];
      lastUrl = location.href;
      window.postMessage({ channel: CHANNEL, type: "RECORDING_STARTED" }, "*");
    } else if (data.type === "STOP_RECORDING") {
      recording = false;
      window.postMessage(
        { channel: CHANNEL, type: "RECORDING_STOPPED", steps: steps.slice() },
        "*"
      );
    } else if (data.type === "GET_STEPS") {
      window.postMessage(
        {
          channel: CHANNEL,
          type: "STEPS_RESPONSE",
          requestId: data.requestId,
          steps: steps.slice(),
        },
        "*"
      );
    } else if (data.type === "GET_STATUS") {
      window.postMessage(
        {
          channel: CHANNEL,
          type: "STATUS_RESPONSE",
          requestId: data.requestId,
          recording,
          stepsCount: steps.length,
        },
        "*"
      );
    } else if (data.type === "CLEAR_STEPS") {
      steps = [];
    }
  });
})();