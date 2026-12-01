// generator.js — превращает шаги в код Playwright Python.
// Используется в popup.js. Зависит от selectors.js (window.RecorderSelectors).

(function (global) {
  "use strict";

  const S = global.RecorderSelectors;

  function pickSelector(target) {
    if (!target) return null;
    if (target.candidates && target.candidates.length) {
      return target.candidates[0];
    }
    if (target.testid) {
      const v = Object.values(target.testid)[0];
      if (v) return { type: "testid", value: v };
    }
    if (target.attrs && target.attrs.id) {
      return { type: "id", value: target.attrs.id };
    }
    if (target.css) return { type: "css", value: target.css };
    return null;
  }

  function esc(s) {
    return JSON.stringify(String(s));
  }

  function stepToPy(step) {
    if (step.action === "navigate") {
      return `await page.goto(${esc(step.url)})`;
    }

    const sel = pickSelector(step.target);
    if (!sel) return `# TODO: ${step.action} (no selector)`;

    const loc = `page.${S.toPlaywrightPython(sel)}`;

    if (step.action === "click") {
      return `await ${loc}.click()`;
    }

    if (step.action === "fill") {
      return `await ${loc}.fill(${esc(step.value)})`;
    }

    if (step.action === "select") {
      if (typeof step.value === "boolean") {
        return step.value
          ? `await ${loc}.check()`
          : `await ${loc}.uncheck()`;
      }
      return `await ${loc}.select_option(${esc(step.value)})`;
    }

    return `# TODO: ${step.action}`;
  }

  function generatePy(steps, options) {
    const baseUrl = (options && options.baseUrl) || "";
    const lines = [
      `from playwright.async_api import Page`,
      ``,
      `async def test_recorded_flow(page: Page) -> None:`,
    ];
    if (baseUrl) {
      lines.push(`    await page.goto(${esc(baseUrl)})`);
    }
    for (const step of steps) {
      lines.push("    " + stepToPy(step));
    }
    lines.push("");
    return lines.join("\n");
  }

  const api = { generatePy, stepToPy, pickSelector };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else global.RecorderGenerator = api;
})(typeof window !== "undefined" ? window : globalThis);