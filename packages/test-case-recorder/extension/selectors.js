// selectors.js — «умные» селекторы.
// Работает в MAIN-мире (для content_main.js) и в popup (для генератора).
// Приоритет: testid > id > role+name > text > css.

(function (global) {
  "use strict";

  const TESTID_ATTRS = ["data-testid", "data-test", "data-cy", "data-qa"];
  const UNSTABLE_ID_RE =
    /^(?::r[0-9a-z]+:|react-|ember\d|ext-gen|yui_|j_id|__)/i;
  const TEXT_UNFRIENDLY = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE"]);

  function isStableId(id) {
    if (!id) return false;
    if (id.length > 80) return false;
    if (/^\d/.test(id)) return false;
    return !UNSTABLE_ID_RE.test(id);
  }

  function implicitRole(el) {
    const tag = el.tagName;
    if (tag === "BUTTON") return "button";
    if (tag === "A" && el.hasAttribute("href")) return "link";
    if (tag === "SELECT") return "combobox";
    if (tag === "TEXTAREA") return "textbox";
    if (tag === "INPUT") {
      const t = (el.getAttribute("type") || "text").toLowerCase();
      if (t === "checkbox") return "checkbox";
      if (t === "radio") return "radio";
      if (t === "submit" || t === "button" || t === "reset") return "button";
      if (t === "search") return "searchbox";
      if (t === "range") return "slider";
      if (t === "number") return "spinbutton";
      return "textbox";
    }
    if (/^H[1-6]$/.test(tag)) return "heading";
    if (tag === "IMG") return "img";
    if (tag === "LI") return "listitem";
    if (tag === "UL" || tag === "OL") return "list";
    return null;
  }

  function cssEscape(value) {
    if (global.CSS && typeof global.CSS.escape === "function") {
      return global.CSS.escape(value);
    }
    return String(value).replace(/(["\\])/g, "\\$1");
  }

  function accessibleName(el) {
    const labelledBy = el.getAttribute("aria-labelledby");
    if (labelledBy) {
      const parts = labelledBy
        .split(/\s+/)
        .map((id) => {
          const ref = el.ownerDocument.getElementById(id);
          return ref ? (ref.textContent || "").trim() : "";
        })
        .filter(Boolean);
      if (parts.length) return parts.join(" ");
    }
    const ariaLabel = el.getAttribute("aria-label");
    if (ariaLabel && ariaLabel.trim()) return ariaLabel.trim();
    if (el.id) {
      const label = el.ownerDocument.querySelector(
        `label[for="${cssEscape(el.id)}"]`
      );
      if (label) {
        const t = (label.textContent || "").trim();
        if (t) return t;
      }
    }
    const wrapping = el.closest && el.closest("label");
    if (wrapping) {
      const clone = wrapping.cloneNode(true);
      clone.querySelectorAll("input, textarea, select").forEach((n) => n.remove());
      const t = (clone.textContent || "").trim();
      if (t) return t;
    }
    if (el.tagName === "IMG" && el.alt) return el.alt.trim();
    const title = el.getAttribute("title");
    if (title && title.trim()) return title.trim();
    if (!TEXT_UNFRIENDLY.has(el.tagName)) {
      const t = (el.textContent || "").trim().replace(/\s+/g, " ");
      if (t && t.length <= 80) return t;
    }
    return null;
  }

  function cssPath(el) {
    if (!el || el.nodeType !== 1) return null;
    const parts = [];
    let node = el;
    while (node && node.nodeType === 1 && parts.length < 6) {
      if (node.id && isStableId(node.id)) {
        parts.unshift("#" + cssEscape(node.id));
        break;
      }
      let part = node.tagName.toLowerCase();
      const classes = Array.from(node.classList || [])
        .filter((c) => c.length <= 30 && !/^(css-|sc-|jsx-)/.test(c))
        .slice(0, 2);
      if (classes.length) part += "." + classes.map(cssEscape).join(".");
      const parent = node.parentElement;
      if (parent) {
        const sameTag = Array.from(parent.children).filter(
          (c) => c.tagName === node.tagName
        );
        if (sameTag.length > 1) {
          part += `:nth-of-type(${sameTag.indexOf(node) + 1})`;
        }
      }
      parts.unshift(part);
      node = node.parentElement;
    }
    return parts.length ? parts.join(" > ") : null;
  }

  function getSelectorCandidates(el) {
    if (!el || el.nodeType !== 1) return [];
    const out = [];

    for (const attr of TESTID_ATTRS) {
      const v = el.getAttribute && el.getAttribute(attr);
      if (v && v.trim()) {
        out.push({ type: "testid", value: v.trim(), priority: 1 });
        break;
      }
    }

    if (isStableId(el.id)) {
      out.push({ type: "id", value: el.id, priority: 2 });
    }

    const role = el.getAttribute && el.getAttribute("role");
    const finalRole = role || implicitRole(el);
    const name = accessibleName(el);
    if (finalRole && name) {
      out.push({ type: "role", value: { role: finalRole, name }, priority: 3 });
    }

    if (
      name &&
      ["BUTTON", "A", "H1", "H2", "H3", "H4", "H5", "H6", "SPAN", "LI"].includes(
        el.tagName
      ) &&
      name.length <= 80
    ) {
      out.push({ type: "text", value: name, priority: 4 });
    }

    const css = cssPath(el);
    if (css) out.push({ type: "css", value: css, priority: 9 });

    return out.sort((a, b) => a.priority - b.priority);
  }

  function getBestSelector(el) {
    const c = getSelectorCandidates(el);
    return c.length ? c[0] : null;
  }

  function q(s) {
    return JSON.stringify(String(s));
  }

  function toPlaywrightPython(sel) {
    if (!sel) return "locator('body')";
    switch (sel.type) {
      case "testid":
        return `get_by_test_id(${q(sel.value)})`;
      case "id":
        return `locator(${q("#" + sel.value)})`;
      case "role":
        return `get_by_role(${q(sel.value.role)}, name=${q(sel.value.name)})`;
      case "text":
        return `get_by_text(${q(sel.value)})`;
      case "css":
        return `locator(${q(sel.value)})`;
      default:
        return "locator('body')";
    }
  }

  const api = {
    getSelectorCandidates,
    getBestSelector,
    toPlaywrightPython,
    cssPath,
    accessibleName,
    implicitRole,
    isStableId,
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    global.RecorderSelectors = api;
  }
})(typeof window !== "undefined" ? window : globalThis);