// popup.js — UI: Start/Stop/Clear, генерация Python-кода, копирование, скачивание.
// Состояние записи хранится в chrome.storage.session и восстанавливается
// при открытии попапа, чтобы «Stop» не терялся после закрытия.

const $ = (id) => document.getElementById(id);
const STORAGE_KEY = "recorderLastReport";
const STATE_KEY = "recorderState";

let lastSteps = [];
let lastBaseUrl = "";
let lastCode = "";
let isRecording = false;

function setStatus(text, kind) {
  const el = $("status");
  el.textContent = text || "";
  el.className = kind || "";
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

async function safeSend(tabId, payload) {
  try {
    return await chrome.tabs.sendMessage(tabId, payload);
  } catch (_) {
    return null;
  }
}

async function safeBg(payload) {
  try {
    return await chrome.runtime.sendMessage(payload);
  } catch (_) {
    return null;
  }
}

function updateButtons() {
  const hasSteps = lastSteps.length > 0;
  $("start").disabled = isRecording;
  $("stop").disabled = !isRecording;
  $("copy").disabled = !hasSteps;
  $("download").disabled = !hasSteps;
  $("clear").disabled = !hasSteps && !isRecording;
}

async function saveState(recording, baseUrl) {
  try {
    await chrome.storage.session.set({
      [STATE_KEY]: { recording, baseUrl: baseUrl || "" },
    });
  } catch (_) {}
}

async function loadState() {
  try {
    const stored = await chrome.storage.session.get([STATE_KEY, STORAGE_KEY]);
    const state = stored[STATE_KEY];
    const report = stored[STORAGE_KEY];
    if (report && Array.isArray(report.steps)) {
      lastSteps = report.steps;
      lastBaseUrl = report.baseUrl || "";
    }
    return state || null;
  } catch (_) {
    return null;
  }
}

async function restoreOnOpen() {
  const tab = await getActiveTab();
  if (!tab || tab.id == null) return;

  const contentStatus = await safeSend(tab.id, { type: "GET_STATUS" });
  const savedState = await loadState();

  let recording = false;
  if (contentStatus && typeof contentStatus.recording === "boolean") {
    recording = contentStatus.recording;
  } else if (savedState && typeof savedState.recording === "boolean") {
    recording = savedState.recording;
  }

  isRecording = recording;

  if (isRecording) {
    if (lastSteps.length) {
      regenerate();
      setStatus(`● Запись... (${lastSteps.length} шаг(ов) уже собрано)`, "rec");
    } else {
      setStatus("● Запись...", "rec");
    }
  } else if (lastSteps.length) {
    regenerate();
    setStatus(`Загружен последний отчёт: ${lastSteps.length} шаг(ов)`);
  }

  updateButtons();
}

async function startRecording() {
  const tab = await getActiveTab();
  if (!tab || tab.id == null) {
    setStatus("Нет активной вкладки", "error");
    return;
  }

  const res = await safeSend(tab.id, { type: "START_RECORDING" });
  if (!res || !res.ok) {
    setStatus("Не удалось запустить запись на этой странице", "error");
    return;
  }

  lastBaseUrl = tab.url || "";
  lastSteps = [];
  lastCode = "";
  $("preview").value = "";

  await safeBg({ type: "SET_RECORDING", tabId: tab.id, value: true });
  await saveState(true, lastBaseUrl);

  isRecording = true;
  setStatus("● Запись...", "rec");
  updateButtons();
}

async function stopRecording() {
  const tab = await getActiveTab();
  if (!tab || tab.id == null) return;

  const stepsFromContent = (await safeSend(tab.id, { type: "STOP_RECORDING" })) || [];
  const stepsFromBg = (await safeBg({ type: "GET_STEPS_BG", tabId: tab.id })) || [];

  lastSteps = Array.isArray(stepsFromContent) && stepsFromContent.length
    ? stepsFromContent
    : stepsFromBg;

  await safeBg({ type: "SET_RECORDING", tabId: tab.id, value: false });
  await saveState(false, lastBaseUrl);

  isRecording = false;
  updateButtons();

  if (!lastSteps.length) {
    setStatus("Записано 0 шагов. Попробуйте ещё раз.", "error");
    return;
  }

  regenerate();
  setStatus(`Готово: ${lastSteps.length} шаг(ов)`);

  try {
    await chrome.storage.session.set({
      [STORAGE_KEY]: { steps: lastSteps, baseUrl: lastBaseUrl },
    });
  } catch (_) {}
}

function regenerate() {
  lastCode = window.RecorderGenerator.generatePy(lastSteps, {
    baseUrl: lastBaseUrl,
  });
  $("preview").value = lastCode;
}

async function clearAll() {
  lastSteps = [];
  lastCode = "";
  $("preview").value = "";
  setStatus("");

  await safeBg({ type: "CLEAR_STEPS_BG" });
  const tab = await getActiveTab();
  if (tab && tab.id != null) await safeSend(tab.id, { type: "CLEAR_STEPS" });

  try {
    await chrome.storage.session.remove([STORAGE_KEY, STATE_KEY]);
  } catch (_) {}

  updateButtons();
}

function downloadCode() {
  const filename = "recorded-flow.py";
  const blob = new Blob([lastCode], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

$("start").addEventListener("click", () =>
  startRecording().catch((e) => setStatus("Ошибка: " + e.message, "error"))
);

$("stop").addEventListener("click", () =>
  stopRecording().catch((e) => setStatus("Ошибка: " + e.message, "error"))
);

$("clear").addEventListener("click", () =>
  clearAll().catch((e) => setStatus("Ошибка: " + e.message, "error"))
);

$("copy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(lastCode);
    setStatus("Скопировано в буфер");
  } catch (e) {
    setStatus("Не удалось скопировать: " + e.message, "error");
  }
});

$("download").addEventListener("click", downloadCode);

restoreOnOpen().catch(() => {
  setStatus("Не удалось прочитать состояние", "error");
});