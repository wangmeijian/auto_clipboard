const test = require("node:test");
const assert = require("node:assert/strict");
const DragSelectCopy = require("../extension/drag-select-copy.js");

const { normalizeKey, expandWord, KEYS } = DragSelectCopy;

/** 构造最小可用的 DOM 环境，驱动 DragSelectCopy 的完整交互流程 */
function createEnv() {
  const docListeners = {};
  const winListeners = {};
  const selection = {
    ranges: [],
    removeAllRanges() {
      this.ranges = [];
    },
    addRange(range) {
      this.ranges.push(range);
    },
  };

  const elements = new Map();
  const register = (el) => {
    if (el._x === undefined) el._x = elements.size + 1;
    elements.set(el._x, el);
    return el;
  };

  const makeEl = (props = {}) => {
    const el = {
      tagName: "DIV",
      isContentEditable: false,
      style: {},
      setAttribute() {},
      closest() {
        return null;
      },
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 50 }),
      appendChild() {},
      ...props,
    };
    return register(el);
  };

  const textNode = { nodeType: 3, data: "Hello 世界 world" };
  const image = makeEl({ tagName: "IMG", src: "https://example.com/a.png", currentSrc: "https://example.com/a.png" });
  const editable = makeEl({ tagName: "INPUT" });
  const link = makeEl({
    tagName: "A",
    closest: (sel) => (sel === "img" ? image : null),
  });

  // 坐标 → (元素, 光标偏移) 的映射，由测试通过 env.points 配置
  const points = new Map();

  const createRange = () => {
    const range = {
      startContainer: null,
      startOffset: 0,
      endContainer: null,
      endOffset: 0,
      setStart(node, offset) {
        this.startContainer = node;
        this.startOffset = offset;
      },
      setEnd(node, offset) {
        this.endContainer = node;
        this.endOffset = offset;
      },
      collapse() {},
      comparePoint(node, offset) {
        const a = this.startContainer === node ? this.startOffset : -Infinity;
        return offset - a;
      },
    };
    return range;
  };

  const highlightDiv = makeEl({ isConnected: true });

  const document = {
    activeElement: { tagName: "BODY" },
    addEventListener: (type, fn) => {
      (docListeners[type] = docListeners[type] || []).push(fn);
    },
    removeEventListener() {},
    elementFromPoint: (x, y) => {
      const p = points.get(`${x},${y}`);
      return p ? p.el : null;
    },
    caretRangeFromPoint: (x, y) => {
      const p = points.get(`${x},${y}`);
      if (!p) return null;
      if (p.node) return { startContainer: p.node, startOffset: p.offset };
      if (p.el !== textNode._owner) return null;
      return { startContainer: textNode, startOffset: p.offset };
    },
    createRange,
    createElement: () => highlightDiv,
    body: { appendChild() {} },
    documentElement: { appendChild() {} },
  };

  const window = {
    addEventListener: (type, fn) => {
      (winListeners[type] = winListeners[type] || []).push(fn);
    },
    getSelection: () => selection,
  };

  global.document = document;
  global.window = window;

  const dispatch = (target, type, event) => {
    const map = target === document ? docListeners : winListeners;
    (map[type] || []).forEach((fn) => fn(event));
  };

  const setPoint = (x, y, data) => points.set(`${x},${y}`, data);

  return {
    document,
    window,
    selection,
    textNode,
    image,
    editable,
    link,
    makeEl,
    setPoint,
    keydown: (key, extra = {}) =>
      dispatch(document, "keydown", {
        key,
        repeat: false,
        shiftKey: key === "Shift",
        ctrlKey: key === "Control",
        altKey: key === "Alt",
        metaKey: key === "Meta",
        ...extra,
      }),
    keyup: (key) => {
      const event = { key };
      dispatch(document, "keyup", event);
      return event;
    },
    mousemove: (x, y) => dispatch(document, "mousemove", { clientX: x, clientY: y }),
    blur: () => dispatch(window, "blur", {}),
    highlightDiv,
  };
}

function setup(env, opts = {}) {
  const calls = { text: 0, images: [] };
  const instance = new DragSelectCopy({
    isActive: opts.isActive || (() => true),
    onCopyText: () => calls.text++,
    onCopyImage: (img) => calls.images.push(img),
  });
  instance.setConfig({ enabled: opts.enabled !== false, key: opts.key || "Control", color: opts.color });
  return { instance, calls };
}

test("normalizeKey：Windows 默认 Shift，其他平台默认 Control，支持四种修饰键，非法值回退默认键", () => {
  const windows = { platform: "Win32" };
  const mac = { platform: "MacIntel" };
  assert.deepEqual(KEYS, ["Shift", "Control", "Alt", "Meta"]);
  assert.equal(normalizeKey(undefined, mac), "Control");
  assert.equal(normalizeKey(undefined, windows), "Shift");
  assert.equal(normalizeKey("Alt", mac), "Alt");
  assert.equal(normalizeKey("Control", mac), "Control");
  assert.equal(normalizeKey("Meta", mac), "Meta");
  assert.equal(normalizeKey("a", mac), "Control");
  assert.equal(normalizeKey("a", windows), "Shift");
});

test("图片高亮边框色应用 selectionBgColor，配置变化时实时更新", () => {
  const env = createEnv();
  env.setPoint(10, 10, { el: env.image });
  env.setPoint(11, 10, { el: env.image });
  const { instance } = setup(env, { color: "#ff0000" });

  env.mousemove(10, 10);
  env.keydown("Control");
  env.mousemove(11, 10);
  assert.equal(env.highlightDiv.style.display, "block");
  assert.match(env.highlightDiv.style.cssText, /border:3px solid #ff0000/);
  assert.match(env.highlightDiv.style.cssText, /rgba\(255,0,0,0\.12\)/);

  instance.setConfig({ enabled: true, key: "Control", color: "#00f" });
  assert.match(env.highlightDiv.style.cssText, /border:3px solid #0000ff/);
  assert.match(env.highlightDiv.style.cssText, /display:block/);
  env.keyup("Control");
});

test("normalizeColor：合法十六进制归一化，非法值回退默认色", () => {
  const { normalizeColor, hexToRgba } = DragSelectCopy;
  assert.equal(normalizeColor("#ff0000"), "#ff0000");
  assert.equal(normalizeColor("#f00"), "#ff0000");
  assert.equal(normalizeColor("red"), "#51b362");
  assert.equal(normalizeColor(null), "#51b362");
  assert.equal(hexToRgba("#00ff00", 0.2), "rgba(0,255,0,0.2)");
});

test("expandWord：英文按单词、中文按连续汉字、标点回退单字符", () => {
  assert.deepEqual(expandWord("Hello world", 2), { start: 0, end: 5 });
  assert.deepEqual(expandWord("Hello world", 7), { start: 6, end: 11 });
  assert.deepEqual(expandWord("自动剪切板测试", 2), { start: 0, end: 7 });
  assert.deepEqual(expandWord("你好，世界", 3), { start: 3, end: 5 });
  assert.deepEqual(expandWord("a b", 1), { start: 0, end: 1 });
  assert.deepEqual(expandWord("a b", 2), { start: 2, end: 3 });
  // 数字串与小数整体选中
  assert.deepEqual(expandWord("编号 123456 完成", 5), { start: 3, end: 9 });
  assert.deepEqual(expandWord("数字 3.14 结束", 4), { start: 3, end: 7 });
  assert.deepEqual(expandWord("数字 3.14 结束", 5), { start: 3, end: 7 });
  assert.deepEqual(expandWord("", 0), { start: 0, end: 0 });
});

test("悬停文字按下快捷键并移动鼠标后选中当前词，继续移动连续选中，松开后复制", () => {
  const env = createEnv();
  const textOwner = env.makeEl({ tagName: "P" });
  env.textNode._owner = textOwner;
  env.setPoint(10, 10, { el: textOwner, offset: 2 });
  env.setPoint(11, 10, { el: textOwner, offset: 2 });
  env.setPoint(30, 10, { el: textOwner, offset: 11 });
  const { instance, calls } = setup(env);

  env.mousemove(10, 10);
  env.keydown("Control");
  // 按下快捷键但鼠标未移动：不选中
  assert.equal(env.selection.ranges.length, 0);

  // 移动 1px 后开始选中当前词
  env.mousemove(11, 10);
  assert.equal(env.selection.ranges.length, 1);
  assert.equal(env.selection.ranges[0].startOffset, 0);
  assert.equal(env.selection.ranges[0].endOffset, 5);
  assert.equal(calls.text, 0);

  env.mousemove(30, 10);
  assert.equal(env.selection.ranges.length, 1);
  assert.equal(env.selection.ranges[0].startOffset, 0);
  assert.equal(env.selection.ranges[0].endOffset, 14);

  const keyupEvent = env.keyup("Control");
  assert.equal(calls.text, 1);
  assert.equal(instance.isHandledEvent(keyupEvent), true);
  assert.equal(instance.isHandledEvent(keyupEvent), false);
  assert.equal(calls.images.length, 0);
});

test("移动鼠标时按整词/整串数字吸附选区，不逐字选中", () => {
  const env = createEnv();
  const p = env.makeEl({ tagName: "P" });
  const textNode = { nodeType: 3, data: "编号 123456 完成，数字 3.14 结束" };
  textNode._owner = p;
  env.textNode = textNode;
  // 光标落在 123456 中间（下标 5）
  env.setPoint(10, 10, { el: p, node: textNode, offset: 5 });
  env.setPoint(11, 10, { el: p, node: textNode, offset: 5 });
  // 移到 3.14 中间（下标 18）
  env.setPoint(20, 10, { el: p, node: textNode, offset: 18 });
  // 移到「数字」中间（下标 14）
  env.setPoint(30, 10, { el: p, node: textNode, offset: 14 });
  const { calls } = setup(env);

  env.mousemove(10, 10);
  env.keydown("Control");
  env.mousemove(11, 10);
  assert.equal(env.selection.ranges[0].startOffset, 3);
  assert.equal(env.selection.ranges[0].endOffset, 9);

  env.mousemove(20, 10);
  assert.equal(env.selection.ranges[0].startOffset, 3);
  assert.equal(env.selection.ranges[0].endOffset, 20);

  env.mousemove(30, 10);
  assert.equal(env.selection.ranges[0].startOffset, 3);
  assert.equal(env.selection.ranges[0].endOffset, 15);

  env.keyup("Control");
  assert.equal(calls.text, 1);
});

test("向左移动时选中整词的开头", () => {
  const env = createEnv();
  const p = env.makeEl({ tagName: "P" });
  const textNode = { nodeType: 3, data: "alpha beta gamma" };
  textNode._owner = p;
  env.textNode = textNode;
  env.setPoint(10, 10, { el: p, node: textNode, offset: 8 });
  env.setPoint(11, 10, { el: p, node: textNode, offset: 8 });
  env.setPoint(20, 10, { el: p, node: textNode, offset: 1 });
  setup(env);

  env.mousemove(10, 10);
  env.keydown("Control");
  env.mousemove(11, 10);
  assert.equal(env.selection.ranges[0].startOffset, 6);
  assert.equal(env.selection.ranges[0].endOffset, 10);

  env.mousemove(20, 10);
  assert.equal(env.selection.ranges[0].startOffset, 0);
  assert.equal(env.selection.ranges[0].endOffset, 6);
});

test("功能未开启或当前站点禁用时不响应", () => {
  const env = createEnv();
  const p = env.makeEl({ tagName: "P" });
  env.textNode._owner = p;
  env.setPoint(10, 10, { el: p, offset: 2 });

  const disabled = setup(env, { enabled: false });
  env.mousemove(10, 10);
  env.keydown("Control");
  assert.equal(env.selection.ranges.length, 0);
  env.keyup("Control");
  assert.equal(disabled.calls.text, 0);

  const inactive = setup(env, { isActive: () => false });
  env.keydown("Control");
  assert.equal(env.selection.ranges.length, 0);
  env.keyup("Control");
  assert.equal(inactive.calls.text, 0);
});

test("快捷键可配置：Alt 触发、Shift 不触发", () => {
  const env = createEnv();
  const p = env.makeEl({ tagName: "P" });
  env.textNode._owner = p;
  env.setPoint(10, 10, { el: p, offset: 2 });
  env.setPoint(11, 10, { el: p, offset: 2 });
  env.setPoint(12, 10, { el: p, offset: 2 });
  const { calls } = setup(env, { key: "Alt" });

  env.mousemove(10, 10);
  env.keydown("Shift");
  env.mousemove(11, 10);
  assert.equal(env.selection.ranges.length, 0);
  env.keyup("Shift");
  assert.equal(calls.text, 0);

  env.keydown("Alt");
  env.mousemove(12, 10);
  assert.equal(env.selection.ranges.length, 1);
  env.keyup("Alt");
  assert.equal(calls.text, 1);
});

test("悬停图片按下快捷键选中图片，松开复制图片且不按文本复制", () => {
  const env = createEnv();
  env.setPoint(50, 50, { el: env.image });
  env.setPoint(51, 50, { el: env.image });
  const { instance, calls } = setup(env);

  env.mousemove(50, 50);
  env.keydown("Control");
  assert.notEqual(env.highlightDiv.style.display, "block");

  env.mousemove(51, 50);
  assert.equal(env.highlightDiv.style.display, "block");
  assert.equal(calls.images.length, 0);

  const keyupEvent = env.keyup("Control");
  assert.equal(calls.images.length, 1);
  assert.equal(calls.images[0], env.image);
  assert.equal(calls.text, 0);
  assert.equal(instance.isHandledEvent(keyupEvent), true);
  assert.equal(env.highlightDiv.style.display, "none");
});

test("从文字移动到图片：切换为图片选中并清除文字选区", () => {
  const env = createEnv();
  const p = env.makeEl({ tagName: "P" });
  env.textNode._owner = p;
  env.setPoint(10, 10, { el: p, offset: 2 });
  env.setPoint(11, 10, { el: p, offset: 2 });
  env.setPoint(50, 50, { el: env.link });
  const { calls } = setup(env);

  env.mousemove(10, 10);
  env.keydown("Control");
  env.mousemove(11, 10);
  assert.equal(env.selection.ranges.length, 1);

  env.mousemove(50, 50);
  assert.equal(env.selection.ranges.length, 0);
  assert.equal(env.highlightDiv.style.display, "block");

  env.keyup("Control");
  assert.equal(calls.images.length, 1);
  assert.equal(calls.images[0], env.image);
  assert.equal(calls.text, 0);
});

test("输入框上不触发；窗口失焦取消当前划选", () => {
  const env = createEnv();
  env.setPoint(10, 10, { el: env.editable });
  const { calls } = setup(env);
  env.mousemove(10, 10);
  env.keydown("Control");
  env.keyup("Control");
  assert.equal(calls.text, 0);

  const p = env.makeEl({ tagName: "P" });
  env.textNode._owner = p;
  env.setPoint(20, 20, { el: p, offset: 2 });
  env.setPoint(21, 20, { el: p, offset: 2 });
  env.mousemove(20, 20);
  env.keydown("Control");
  env.mousemove(21, 20);
  assert.equal(env.selection.ranges.length, 1);
  env.blur();
  env.keyup("Control");
  assert.equal(calls.text, 0);
});

test("按下快捷键后未移动鼠标就松开：不选中也不复制", () => {
  const env = createEnv();
  const p = env.makeEl({ tagName: "P" });
  env.textNode._owner = p;
  env.setPoint(10, 10, { el: p, offset: 2 });
  const { instance, calls } = setup(env);

  env.mousemove(10, 10);
  env.keydown("Control");
  // 鼠标坐标未变化不激活
  env.mousemove(10, 10);
  assert.equal(env.selection.ranges.length, 0);

  const keyupEvent = env.keyup("Control");
  assert.equal(calls.text, 0);
  assert.equal(calls.images.length, 0);
  assert.equal(instance.isHandledEvent(keyupEvent), true);
  assert.equal(instance.isSelecting(), false);
});

test("Ctrl 待激活时再按 Alt 取消待激活状态，避免占用元素截图的组合键", () => {
  const env = createEnv();
  const p = env.makeEl({ tagName: "P" });
  env.textNode._owner = p;
  env.setPoint(10, 10, { el: p, offset: 2 });
  env.setPoint(11, 10, { el: p, offset: 2 });
  const { instance, calls } = setup(env);

  env.mousemove(10, 10);
  env.keydown("Control");
  assert.equal(instance.isSelecting(), true);
  env.keydown("Alt", { ctrlKey: true });
  assert.equal(instance.isSelecting(), false);

  env.mousemove(11, 10);
  assert.equal(env.selection.ranges.length, 0);
  env.keyup("Control");
  assert.equal(calls.text, 0);
});

test("同时按住其他修饰键时不启动划选复制", () => {
  const env = createEnv();
  const p = env.makeEl({ tagName: "P" });
  env.textNode._owner = p;
  env.setPoint(10, 10, { el: p, offset: 2 });
  env.setPoint(11, 10, { el: p, offset: 2 });
  const { instance } = setup(env);

  env.mousemove(10, 10);
  env.keydown("Control", { altKey: true });
  assert.equal(instance.isSelecting(), false);
  env.mousemove(11, 10);
  assert.equal(env.selection.ranges.length, 0);
});
