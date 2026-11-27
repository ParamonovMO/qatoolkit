const btn = document.getElementById('toggle');
const box = document.getElementById('lastBox');
const tagEl = document.getElementById('lastTag');
const bestEl = document.getElementById('lastBest');

async function refresh() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let active = false;
  try {
    const res = await chrome.tabs.sendMessage(tab.id, { type: 'SP_STATE' });
    active = !!(res && res.active);
  } catch {}
  btn.textContent = active ? 'Выключить режим выбора' : 'Включить выбор элемента';
  btn.classList.toggle('off', active);
}

btn.addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  try {
    await chrome.tabs.sendMessage(tab.id, { type: 'SP_TOGGLE' });
  } catch {}
  window.close(); // попап закрывается, чтобы не мешать выбору
});

chrome.storage.local.get('spLast', ({ spLast }) => {
  if (spLast) {
    box.hidden = false;
    tagEl.textContent = spLast.tag + ' — ' + (spLast.url || '');
    bestEl.textContent = spLast.best || 'уникальный локатор не найден — используйте «Скопировать всё»';
  }
});

refresh();
