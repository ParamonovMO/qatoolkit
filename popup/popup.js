const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
const preference = "qaToolkitActivePanel";

function activate(tab, { focus = false } = {}) {
  for (const candidate of tabs) {
    const selected = candidate === tab;
    const panel = document.getElementById(candidate.getAttribute("aria-controls"));
    candidate.setAttribute("aria-selected", String(selected));
    candidate.tabIndex = selected ? 0 : -1;
    panel.hidden = !selected;

    if (selected) {
      const frame = panel.querySelector("iframe");
      if (!frame.hasAttribute("src")) frame.src = frame.dataset.page;
    }
  }

  if (focus) tab.focus();
}

function select(tab, options) {
  activate(tab, options);
  localStorage.setItem(preference, tab.id);
}

tabs.forEach((tab, index) => {
  tab.addEventListener("click", () => select(tab));
  tab.addEventListener("keydown", (event) => {
    const target = {
      ArrowLeft: tabs[(index - 1 + tabs.length) % tabs.length],
      ArrowRight: tabs[(index + 1) % tabs.length],
      Home: tabs[0],
      End: tabs[tabs.length - 1],
    }[event.key];

    if (target instanceof HTMLButtonElement) {
      event.preventDefault();
      select(target, { focus: true });
    }
  });
});

activate(tabs.find((tab) => tab.id === localStorage.getItem(preference)) ?? tabs[0]);
