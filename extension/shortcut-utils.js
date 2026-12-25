/**
 * 快捷键与高亮框共享工具：划选复制、元素截图、设置页共用
 * 由 manifest / popup.html 按顺序加载，同时作为全局变量供其他脚本使用
 */
const ShortcutUtils = (() => {
  const KEYS = ["Shift", "Control", "Alt", "Meta"];
  const HIGHLIGHT_COLOR = "#51b362";
  // Windows 上单独按 Alt 松开会把焦点移到浏览器菜单，导致页面无法写入剪贴板
  const SHORTCUT_DEFAULTS_VERSION = 1;

  function normalizeKey(key, fallback) {
    return KEYS.includes(key) ? key : fallback;
  }

  function getPlatformText(nav) {
    const n = nav === undefined ? (typeof navigator !== "undefined" ? navigator : null) : nav;
    if (!n) return "";
    if (n.userAgentData && typeof n.userAgentData.platform === "string" && n.userAgentData.platform) {
      return n.userAgentData.platform;
    }
    if (typeof n.platform === "string" && n.platform) return n.platform;
    if (typeof n.userAgent === "string") return n.userAgent;
    return "";
  }

  function isWindowsPlatform(nav) {
    return /\bwindows\b|\bwin(?:32|64)\b/i.test(getPlatformText(nav));
  }

  function defaultElementScreenshotKey(nav) {
    return isWindowsPlatform(nav) ? "Control" : "Alt";
  }

  function defaultDragSelectCopyKey(nav) {
    return isWindowsPlatform(nav) ? "Shift" : "Control";
  }

  /**
   * @desc Windows 快捷键迁移：旧默认值（划选 Ctrl / 截图 Alt）迁移到新默认值；
   *   已标记版本但截图仍为 Alt 时也强制回退 Control（Windows 上松开 Alt 会失焦）
   */
  function migrateLegacyShortcutDefaults(config, nav) {
    if (!isWindowsPlatform(nav)) return { changed: false, updates: {} };
    if (!config) return { changed: false, updates: {} };
    const version = typeof config.shortcutDefaultsVersion === "number" ? config.shortcutDefaultsVersion : 0;
    const updates = {};
    let changed = false;
    if (version < SHORTCUT_DEFAULTS_VERSION) {
      updates.shortcutDefaultsVersion = SHORTCUT_DEFAULTS_VERSION;
      const dragKey = config.dragSelectCopyKey;
      const screenshotKey = config.elementScreenshotKey;
      if (dragKey === "Control" && (screenshotKey === "Alt" || screenshotKey === undefined)) {
        updates.dragSelectCopyKey = "Shift";
        updates.elementScreenshotKey = "Control";
        changed = true;
      } else if (screenshotKey === "Alt") {
        updates.elementScreenshotKey = "Control";
        changed = true;
      }
    } else if (config.elementScreenshotKey === "Alt") {
      updates.elementScreenshotKey = "Control";
      changed = true;
    }
    return { changed, updates };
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
    SHORTCUT_DEFAULTS_VERSION,
    normalizeKey,
    isWindowsPlatform,
    defaultElementScreenshotKey,
    defaultDragSelectCopyKey,
    migrateLegacyShortcutDefaults,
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
