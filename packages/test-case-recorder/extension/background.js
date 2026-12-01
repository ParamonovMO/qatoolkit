// background.js — хранит шаги по вкладкам (Map) + состояние записи.

const stepsByTab = new Map(); // tabId -> [steps]
const recordingByTab = new Map(); // tabId -> boolean
const MAX_STEPS = 500;

chrome.tabs.onRemoved.addListener((tabId) => {
  stepsByTab.delete(tabId);
  recordingByTab.delete(tabId);
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg.type !== "string") return;

  const tabId = msg.tabId != null ? msg.tabId : sender.tab && sender.tab.id;

  if (msg.type === "SET_RECORDING") {
    if (tabId == null) return sendResponse(false);
    recordingByTab.set(tabId, !!msg.value);
    if (msg.value) stepsByTab.set(tabId, []);
    sendResponse(true);
    return true;
  }

  if (msg.type === "ADD_STEPS") {
    if (tabId == null) return sendResponse(false);
    const list = stepsByTab.get(tabId) || [];
    const incoming = Array.isArray(msg.steps) ? msg.steps : [];
    const next = list.concat(incoming).slice(-MAX_STEPS);
    stepsByTab.set(tabId, next);
    sendResponse(next.length);
    return true;
  }

  if (msg.type === "GET_STEPS_BG") {
    sendResponse(tabId == null ? [] : stepsByTab.get(tabId) || []);
    return true;
  }

  if (msg.type === "CLEAR_STEPS_BG") {
    if (tabId != null) stepsByTab.delete(tabId);
    sendResponse(true);
    return true;
  }
});