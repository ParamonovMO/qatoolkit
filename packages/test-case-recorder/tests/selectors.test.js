// tests/selectors.test.js
import { describe, it, expect, beforeEach } from "vitest";
import {
  getBestSelector,
  toPlaywrightPython,
  cssPath,
  accessibleName,
  isStableId,
} from "../extension/selectors.js";

beforeEach(() => {
  document.body.innerHTML = "";
});

describe("isStableId", () => {
  it("принимает обычные id", () => {
    expect(isStableId("submit-btn")).toBe(true);
    expect(isStableId("user_email")).toBe(true);
  });
  it("отбрасывает автогенерированные", () => {
    expect(isStableId(":r1a:")).toBe(false);
    expect(isStableId("react-123")).toBe(false);
    expect(isStableId("ember42")).toBe(false);
    expect(isStableId("j_id0")).toBe(false);
    expect(isStableId("__next")).toBe(false);
  });
  it("отбрасывает пустые/длинные/цифровые", () => {
    expect(isStableId("")).toBe(false);
    expect(isStableId(null)).toBe(false);
    expect(isStableId("a".repeat(81))).toBe(false);
    expect(isStableId("1abc")).toBe(false);
  });
});

describe("accessibleName", () => {
  it("aria-label", () => {
    document.body.innerHTML = `<button aria-label="Закрыть">×</button>`;
    expect(accessibleName(document.querySelector("button"))).toBe("Закрыть");
  });
  it("label[for]", () => {
    document.body.innerHTML = `<label for="email">Email</label><input id="email" />`;
    expect(accessibleName(document.getElementById("email"))).toBe("Email");
  });
  it("текст кнопки", () => {
    document.body.innerHTML = `<button>Сохранить</button>`;
    expect(accessibleName(document.querySelector("button"))).toBe("Сохранить");
  });
  it("alt картинки", () => {
    document.body.innerHTML = `<img alt="Логотип" />`;
    expect(accessibleName(document.querySelector("img"))).toBe("Логотип");
  });
});

describe("getBestSelector", () => {
  it("testid приоритетнее всего", () => {
    document.body.innerHTML = `<button id="save" data-testid="save-btn">Сохранить</button>`;
    const sel = getBestSelector(document.querySelector("button"));
    expect(sel.type).toBe("testid");
    expect(sel.value).toBe("save-btn");
  });
  it("стабильный id — если нет testid", () => {
    document.body.innerHTML = `<button id="save-btn">Сохранить</button>`;
    expect(getBestSelector(document.querySelector("button")).type).toBe("id");
  });
  it("role+name — если нет testid/id", () => {
    document.body.innerHTML = `<button>Сохранить</button>`;
    const sel = getBestSelector(document.querySelector("button"));
    expect(sel.type).toBe("role");
    expect(sel.value).toEqual({ role: "button", name: "Сохранить" });
  });
  it("нестабильный id игнорируется", () => {
    document.body.innerHTML = `<button id=":r1a:">OK</button>`;
    expect(getBestSelector(document.querySelector("button")).type).not.toBe("id");
  });
  it("css — fallback", () => {
    document.body.innerHTML = `<div class="a"><div class="b">x</div></div>`;
    expect(getBestSelector(document.querySelector(".b")).type).toBe("css");
  });
  it("input → role=textbox", () => {
    document.body.innerHTML = `<input type="email" aria-label="Email" />`;
    expect(getBestSelector(document.querySelector("input")).value).toEqual({
      role: "textbox",
      name: "Email",
    });
  });
});

describe("toPlaywrightPython", () => {
  it("testid", () => {
    expect(toPlaywrightPython({ type: "testid", value: "save" })).toBe(
      `get_by_test_id("save")`
    );
  });
  it("role", () => {
    expect(
      toPlaywrightPython({ type: "role", value: { role: "button", name: "OK" } })
    ).toBe(`get_by_role("button", name="OK")`);
  });
  it("text", () => {
    expect(toPlaywrightPython({ type: "text", value: "OK" })).toBe(
      `get_by_text("OK")`
    );
  });
  it("css", () => {
    expect(toPlaywrightPython({ type: "css", value: ".a > .b" })).toBe(
      `locator(".a > .b")`
    );
  });
});

describe("cssPath", () => {
  it("останавливается на стабильном id", () => {
    document.body.innerHTML = `<section id="main"><div class="x"><span>t</span></div></section>`;
    expect(cssPath(document.querySelector("span"))).toBe("#main > div.x > span");
  });
  it("nth-of-type при одинаковых тегах", () => {
    document.body.innerHTML = `<ul><li>a</li><li>b</li></ul>`;
    expect(cssPath(document.querySelectorAll("li")[1])).toContain(
      "li:nth-of-type(2)"
    );
  });
  it("игнорирует css-/sc-/jsx- классы", () => {
    document.body.innerHTML = `<div class="css-1a2b3c stable">x</div>`;
    const p = cssPath(document.querySelector("div"));
    expect(p).not.toContain("css-1a2b3c");
    expect(p).toContain("stable");
  });
});