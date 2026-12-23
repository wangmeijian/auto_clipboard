/**
 * 快捷键与高亮框共享工具：划选复制、元素截图、设置页共用
 * 由 manifest / popup.html 按顺序加载，同时作为全局变量供其他脚本使用
 */
const ShortcutUtils = (() => {
  const KEYS = ["Shift", "Control", "Alt", "Meta"];
  const HIGHLIGHT_COLOR = "#51b362";

  function normalizeKey(key, fallback) {
    return KEYS.includes(key) ? key : fallback;
  }

  function normalizeColor(color) {
    if (typeof color !== "string") return HIGHLIGHT_COLOR;
    const value = color.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(value)) return value;
    if (/^#[0-9a-fA-F]{3}$/.test(value)) {
      return `#${value[1]}${value[1]}${value[2]}${value[2]}${value[3]}${value[3]}`;
    }
    return HIGHLIGHT_COLOR;
  }

  function hexToRgba(color, alpha) {
    const hex = normalizeColor(color);
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r},${g},${b},${alpha})`;
  }

  // 事件上只按下了配置的这一个修饰键，没有其他修饰键
  function isOnlyModifier(e, key) {
    return (
      Boolean(e.shiftKey) === (key === "Shift") &&
      Boolean(e.ctrlKey) === (key === "Control") &&
      Boolean(e.altKey) === (key === "Alt") &&
      Boolean(e.metaKey) === (key === "Meta")
    );
  }

  // 两个功能都开启且快捷键相同时才视为冲突
  function isShortcutConflict(enabledA, keyA, enabledB, keyB) {
    return Boolean(enabledA) && Boolean(enabledB) && keyA === keyB;
  }

  function highlightStyle(color, display) {
    return (
      `position:fixed;z-index:2147483646;pointer-events:none;display:${display};` +
      `box-sizing:border-box;border:3px solid ${color};border-radius:2px;` +
      `background:${hexToRgba(color, 0.12)};`
    );
  }

  class HighlightBox {
    constructor(attribute) {
      this.attribute = attribute;
      this.color = HIGHLIGHT_COLOR;
      this.element = null;
    }

    setColor(color) {
      this.color = normalizeColor(color);
      this._apply();
    }

    ensure() {
      if (this.element && this.element.isConnected !== false) return this.element;
      const div = document.createElement("div");
      div.setAttribute(this.attribute, "");
      this.element = div;
      this._apply();
      (document.body || document.documentElement).appendChild(div);
      return div;
    }

    show(element) {
      this.showRect(element.getBoundingClientRect());
    }

    showRect(rect) {
      const div = this.ensure();
      div.style.display = "block";
      div.style.left = `${rect.left}px`;
      div.style.top = `${rect.top}px`;
      div.style.width = `${rect.width}px`;
      div.style.height = `${rect.height}px`;
    }

    hide() {
      if (this.element) this.element.style.display = "none";
    }

    _apply() {
      const div = this.element;
      if (!div) return;
      div.style.cssText = highlightStyle(this.color, div.style.display || "none");
    }
  }

  return {
    KEYS,
    HIGHLIGHT_COLOR,
    normalizeKey,
    normalizeColor,
    hexToRgba,
    isOnlyModifier,
    isShortcutConflict,
    highlightStyle,
    HighlightBox,
  };
})();

if (typeof globalThis !== "undefined") globalThis.ShortcutUtils = ShortcutUtils;

if (typeof module !== "undefined" && module.exports) {
  module.exports = ShortcutUtils;
}
