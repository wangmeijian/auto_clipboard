const test = require("node:test");
const assert = require("node:assert/strict");
const ShortcutUtils = require("../extension/shortcut-utils.js");

const {
  normalizeKey,
  normalizeColor,
  hexToRgba,
  isOnlyModifier,
  isShortcutConflict,
  highlightStyle,
  KEYS,
  isWindowsPlatform,
  defaultElementScreenshotKey,
  defaultDragSelectCopyKey,
  migrateLegacyShortcutDefaults,
  SHORTCUT_DEFAULTS_VERSION,
} = ShortcutUtils;

test("normalizeKey：支持四种修饰键，非法值回退指定默认键", () => {
  assert.deepEqual(KEYS, ["Shift", "Control", "Alt", "Meta"]);
  assert.equal(normalizeKey("Shift", "Alt"), "Shift");
  assert.equal(normalizeKey("Control", "Alt"), "Control");
  assert.equal(normalizeKey("Alt", "Shift"), "Alt");
  assert.equal(normalizeKey("Meta", "Shift"), "Meta");
  assert.equal(normalizeKey("a", "Shift"), "Shift");
  assert.equal(normalizeKey(undefined, "Alt"), "Alt");
});

test("normalizeColor：合法十六进制归一化，非法值回退默认色", () => {
  assert.equal(normalizeColor("#ff0000"), "#ff0000");
  assert.equal(normalizeColor("#f00"), "#ff0000");
  assert.equal(normalizeColor(" #00FF00 "), "#00FF00");
  assert.equal(normalizeColor("red"), "#51b362");
  assert.equal(normalizeColor("#12345"), "#51b362");
  assert.equal(normalizeColor(undefined), "#51b362");
});

test("hexToRgba：按归一化后的颜色输出 rgba", () => {
  assert.equal(hexToRgba("#ff0000", 0.12), "rgba(255,0,0,0.12)");
  assert.equal(hexToRgba("#0f0", 0.5), "rgba(0,255,0,0.5)");
  assert.equal(hexToRgba("bad", 0.5), "rgba(81,179,98,0.5)");
});

test("isOnlyModifier：只按下了指定修饰键时返回 true", () => {
  assert.equal(isOnlyModifier({ altKey: true }, "Alt"), true);
  assert.equal(isOnlyModifier({ shiftKey: true, altKey: true }, "Alt"), false);
  assert.equal(isOnlyModifier({ altKey: false }, "Alt"), false);
  assert.equal(isOnlyModifier({ metaKey: true }, "Meta"), true);
});

test("isShortcutConflict：仅当两个功能都开启且快捷键相同时冲突", () => {
  assert.equal(isShortcutConflict(true, "Shift", true, "Shift"), true);
  assert.equal(isShortcutConflict(true, "Shift", true, "Alt"), false);
  assert.equal(isShortcutConflict(true, "Shift", false, "Shift"), false);
  assert.equal(isShortcutConflict(false, "Alt", false, "Alt"), false);
});

test("highlightStyle：输出带边框与半透明背景的固定定位样式", () => {
  const css = highlightStyle("#ff0000", "block");
  assert.match(css, /position:fixed/);
  assert.match(css, /display:block/);
  assert.match(css, /border:3px solid #ff0000/);
  assert.match(css, /rgba\(255,0,0,0\.12\)/);
});

test("isWindowsPlatform：根据 navigator 平台信息判断 Windows", () => {
  assert.equal(isWindowsPlatform({ platform: "Win32" }), true);
  assert.equal(isWindowsPlatform({ userAgentData: { platform: "Windows" } }), true);
  assert.equal(isWindowsPlatform({ userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" }), true);
  assert.equal(isWindowsPlatform({ platform: "MacIntel" }), false);
  assert.equal(isWindowsPlatform({ userAgentData: { platform: "macOS" }, platform: "MacIntel" }), false);
  assert.equal(isWindowsPlatform({ platform: "Linux x86_64" }), false);
  assert.equal(isWindowsPlatform({ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Darwin" }), false);
  assert.equal(isWindowsPlatform(null), false);
});

test("平台默认快捷键：Windows 避开 Alt，其他平台保持 Alt / Ctrl", () => {
  assert.equal(defaultElementScreenshotKey({ platform: "Win32" }), "Control");
  assert.equal(defaultDragSelectCopyKey({ platform: "Win32" }), "Shift");
  assert.equal(defaultElementScreenshotKey({ platform: "MacIntel" }), "Alt");
  assert.equal(defaultDragSelectCopyKey({ platform: "MacIntel" }), "Control");
  assert.equal(defaultElementScreenshotKey({ platform: "Linux x86_64" }), "Alt");
  assert.equal(defaultDragSelectCopyKey({ platform: "Linux x86_64" }), "Control");
});

test("migrateLegacyShortcutDefaults：Windows 旧默认 Alt / Ctrl 迁移为 Control / Shift", () => {
  const windows = { platform: "Win32" };
  const migrated = migrateLegacyShortcutDefaults(
    { dragSelectCopyKey: "Control", elementScreenshotKey: "Alt" },
    windows
  );
  assert.equal(migrated.changed, true);
  assert.deepEqual(migrated.updates, {
    shortcutDefaultsVersion: SHORTCUT_DEFAULTS_VERSION,
    dragSelectCopyKey: "Shift",
    elementScreenshotKey: "Control",
  });
  assert.deepEqual(
    migrateLegacyShortcutDefaults(
      {
        dragSelectCopyKey: "Control",
        elementScreenshotKey: "Alt",
        shortcutDefaultsVersion: SHORTCUT_DEFAULTS_VERSION,
      },
      windows
    ),
    { changed: true, updates: { elementScreenshotKey: "Control" } }
  );
  assert.deepEqual(
    migrateLegacyShortcutDefaults(
      {
        dragSelectCopyKey: "Control",
        elementScreenshotKey: "Control",
        shortcutDefaultsVersion: SHORTCUT_DEFAULTS_VERSION,
      },
      windows
    ),
    { changed: false, updates: {} }
  );
  assert.deepEqual(
    migrateLegacyShortcutDefaults(
      { dragSelectCopyKey: "Control", elementScreenshotKey: "Alt" },
      { platform: "MacIntel" }
    ),
    { changed: false, updates: {} }
  );
});

test("migrateLegacyShortcutDefaults：仅元素截图仍为旧默认 Alt 时迁移到 Control", () => {
  const windows = { platform: "Win32" };
  const custom = migrateLegacyShortcutDefaults(
    { dragSelectCopyKey: "Shift", elementScreenshotKey: "Alt" },
    windows
  );
  assert.equal(custom.changed, true);
  assert.equal(custom.updates.elementScreenshotKey, "Control");
  assert.equal(custom.updates.dragSelectCopyKey, undefined);
  assert.equal(custom.updates.shortcutDefaultsVersion, SHORTCUT_DEFAULTS_VERSION);

  const fresh = migrateLegacyShortcutDefaults({}, windows);
  assert.equal(fresh.changed, false);
  assert.deepEqual(fresh.updates, { shortcutDefaultsVersion: SHORTCUT_DEFAULTS_VERSION });
});
