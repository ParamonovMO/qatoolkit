// popup.js — сбор и отправка баг-репортов.

const $ = (id) => document.getElementById(id);
const SERVER_URL = "http://localhost:8765/report";
const STORAGE_KEY = "lastReportData";

// Данные последнего собранного отчёта — храним в chrome.storage.session,
// чтобы они выжили закрытие попапа (но не переживали перезапуск браузера).
let lastData = null;

function setStatus(text, isError) {
  const el = $("status");
  el.textContent = text;
  el.classList.toggle("error", !!isError);
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function loadLastData() {
  try {
    const stored = await chrome.storage.session.get(STORAGE_KEY);
    lastData = stored[STORAGE_KEY] || null;
    if (lastData) {
      $("copy").disabled = false;
      $("send").disabled = false;
      $("report").value = lastData.report || "";
      setStatus("Загружен последний отчёт");
    }
  } catch (_) {
    lastData = null;
  }
}

async function saveLastData(data) {
  lastData = data;
  try {
    await chrome.storage.session.set({ [STORAGE_KEY]: data });
  } catch (_) {
    /* не критично */
  }
}

async function safeSendMessage(tabId, payload) {
  try {
    return await chrome.tabs.sendMessage(tabId, payload);
  } catch (_) {
    return null;
  }
}

async function safeExecuteScript(tabId, func) {
  try {
    const res = await chrome.scripting.executeScript({
      target: { tabId },
      func,
    });
    return res && res[0] ? res[0].result : null;
  } catch (_) {
    return null;
  }
}

async function safeCaptureVisibleTab(windowId) {
  try {
    return await chrome.tabs.captureVisibleTab(windowId);
  } catch (_) {
    return null;
  }
}

async function collect() {
  const tab = await getActiveTab();
  if (!tab || tab.id == null) {
    setStatus("Нет активной вкладки", true);
    return;
  }

  // 1) Ошибки консоли/исключения — из content.js
  let errors = (await safeSendMessage(tab.id, { type: "GET_ERRORS" })) || [];

  // 2) Сетевые ошибки — из background.js, для конкретной вкладки
  let netErrors = [];
  try {
    netErrors =
      (await chrome.runtime.sendMessage({
        type: "GET_NET_ERRORS",
        tabId: tab.id,
      })) || [];
  } catch (_) {
    netErrors = [];
  }

  // 3) Выделение и окружение — через executeScript (не падает на спец-страницах)
  const [selection, info] = await Promise.all([
    safeExecuteScript(tab.id, () => String(window.getSelection())),
    safeExecuteScript(tab.id, () => ({
      userAgent: navigator.userAgent,
      viewport: window.innerWidth + "x" + window.innerHeight,
      language: navigator.language,
    })),
  ]);

  // 4) Скриншот
  const screenshot = await safeCaptureVisibleTab(tab.windowId);

  const data = {
    url: tab.url || "",
    title: tab.title || "",
    time: new Date().toLocaleString("ru-RU"),
    userAgent: info ? info.userAgent : "n/a",
    viewport: info ? info.viewport : "n/a",
    language: info ? info.language : "n/a",
    selection: selection || "",
    errors: Array.isArray(errors) ? errors : [],
    netErrors: Array.isArray(netErrors) ? netErrors : [],
    screenshot: screenshot || null,
    report: "",
  };

  data.report = formatMarkdown(data);

  $("report").value = data.report;
  $("copy").disabled = false;
  $("send").disabled = false;
  setStatus("Собрано");

  await saveLastData(data);
}

function formatMarkdown(data) {
  const lines = [
    "## Баг-репорт",
    "",
    "**URL:** " + (data.url || "n/a"),
    "**Заголовок:** " + (data.title || "n/a"),
    "**Время:** " + data.time,
    "",
    "### Окружение",
    "- User-Agent: " + data.userAgent,
    "- Viewport: " + data.viewport,
    "- Язык: " + data.language,
    "",
    "### Выделенный текст",
    data.selection ? data.selection.replace(/\n/g, " ") : "_(ничего не выделено)_",
    "",
    "### Ошибки консоли и исключения (" + data.errors.length + ")",
  ];

  if (data.errors.length) {
    for (const e of data.errors) {
      const text = String(e.text || "").replace(/\n/g, " ").slice(0, 500);
      lines.push("- [" + (e.type || "?") + "] " + (e.time || "") + " " + text);
    }
  } else {
    lines.push("_(не зафиксировано)_");
  }

  lines.push("");
  lines.push("### Сетевые ошибки (" + data.netErrors.length + ")");
  if (data.netErrors.length) {
    for (const e of data.netErrors) {
      const code = e.statusCode ? "HTTP " + e.statusCode : e.error;
      lines.push("- " + code + ": " + e.url);
    }
  } else {
    lines.push("_(не зафиксировано)_");
  }

  lines.push("");
  lines.push("### Ожидаемый результат");
  lines.push("_(впишите)_");
  lines.push("");
  lines.push("### Фактический результат");
  lines.push("_(впишите)_");
  lines.push("");

  return lines.join("\n");
}

$("collect").addEventListener("click", () =>
  collect().catch((e) => setStatus("Ошибка: " + e.message, true))
);

$("copy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText($("report").value);
    setStatus("Скопировано в буфер");
  } catch (e) {
    setStatus("Не удалось скопировать: " + e.message, true);
  }
});

$("send").addEventListener("click", async () => {
  try {
    const payload = {
      report: $("report").value,
      screenshot: lastData ? lastData.screenshot : null,
    };
    const resp = await fetch(SERVER_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!resp.ok) throw new Error(await resp.text());
    const result = await resp.json();
    setStatus("Сохранено: " + result.folder);
  } catch (e) {
    setStatus("Сервер недоступен (запустите server/app.py)", true);
  }
});

// При открытии попапа — подтянуть предыдущий отчёт.
loadLastData();