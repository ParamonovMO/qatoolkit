// background.js
// Хранит сетевые ошибки по вкладкам и отдаёт их по запросу из popup.
// Ловит и onErrorOccurred (сетевые сбои), и onCompleted со статусом >= 400.

// tabId -> [{ url, error, statusCode, time }]
const networkErrors = new Map();
const MAX_PER_TAB = 50;

function pushError(tabId, entry) {
  if (tabId == null || tabId < 0) return;
  const list = networkErrors.get(tabId) || [];
  list.push(entry);
  networkErrors.set(tabId, list.slice(-MAX_PER_TAB));
}

chrome.webRequest.onErrorOccurred.addListener(
  (details) => {
    pushError(details.tabId, {
      url: details.url,
      error: details.error,
      statusCode: null,
      time: new Date().toISOString(),
    });
  },
  { urls: ["<all_urls>"] }
);

chrome.webRequest.onCompleted.addListener(
  (details) => {
    if (details.statusCode >= 400) {
      pushError(details.tabId, {
        url: details.url,
        error: "HTTP " + details.statusCode,
        statusCode: details.statusCode,
        time: new Date().toISOString(),
      });
    }
  },
  { urls: ["<all_urls>"] }
);

// Чистим при закрытии вкладки, чтобы Map не тёк.
chrome.tabs.onRemoved.addListener((tabId) => {
  networkErrors.delete(tabId);
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || typeof msg.type !== "string") return;

  if (msg.type === "GET_NET_ERRORS") {
    const tabId = msg.tabId != null ? msg.tabId : sender.tab && sender.tab.id;
    sendResponse(networkErrors.get(tabId) || []);
    return true;
  }

  if (msg.type === "CLEAR_NET_ERRORS") {
    const tabId = msg.tabId != null ? msg.tabId : sender.tab && sender.tab.id;
    if (tabId != null) networkErrors.delete(tabId);
    sendResponse(true);
    return true;
  }
});