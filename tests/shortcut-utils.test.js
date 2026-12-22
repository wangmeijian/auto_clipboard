const test = require("node:test");
const assert = require("node:assert/strict");
const ShortcutUtils = require("../extension/shortcut-utils.js");

const { normalizeKey, normalizeColor, hexToRgba, isOnlyModifier, isShortcutConflict, highlightStyle, KEYS } = ShortcutUtils;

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
