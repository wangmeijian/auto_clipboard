const test = require("node:test");
const assert = require("node:assert/strict");
const ElementScreenshot = require("../extension/element-screenshot.js");
const DragSelectCopy = require("../extension/drag-select-copy.js");

const { normalizeKey, computeCrop, computeDestOffset, computeCanvasScale, computeScrollPositions, getTopFrameMetrics, isFrameSupported, intersectRect, KEYS } = ElementScreenshot;

/** 构造最小可用的 DOM 环境，驱动 ElementScreenshot 的完整交互流程 */
function createEnv() {
  const docListeners = {};
  const winListeners = {};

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
      getBoundingClientRect: () => ({ left: 10, top: 20, width: 100, height: 50 }),
      appendChild() {},
      ...props,
    };
    return register(el);
  };

  const points = new Map();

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
    createElement: () => highlightDiv,
    body: { appendChild() {} },
    documentElement: { appendChild() {} },
  };

  const window = {
    addEventListener: (type, fn) => {
      (winListeners[type] = winListeners[type] || []).push(fn);
    },
  };

  global.document = document;
  global.window = window;

  const dispatch = (target, type, event) => {
    const map = target === document ? docListeners : winListeners;
    (map[type] || []).forEach((fn) => fn(event));
  };

  const setPoint = (x, y, data) => points.set(`${x},${y}`, data);

  const keyEvent = (key, extra = {}) => ({
    key,
    repeat: false,
    shiftKey: key === "Shift",
    ctrlKey: key === "Control",
    altKey: key === "Alt",
    metaKey: key === "Meta",
    ...extra,
  });

  return {
    document,
    window,
    makeEl,
    setPoint,
    keydown: (key, extra = {}) => dispatch(document, "keydown", keyEvent(key, extra)),
    keyup: (key, extra = {}) => {
      const event = keyEvent(key, extra);
      dispatch(document, "keyup", event);
      return event;
    },
    mousemove: (x, y) => dispatch(document, "mousemove", { clientX: x, clientY: y }),
    blur: () => dispatch(window, "blur", {}),
    highlightDiv,
  };
}

function setup(env, opts = {}) {
  const calls = { captures: [] };
  const instance = new ElementScreenshot({
    isActive: opts.isActive || (() => true),
    onCapture: (el) => calls.captures.push(el),
  });
  instance.setConfig({ enabled: opts.enabled !== false, key: opts.key || "Alt", color: opts.color });
  return { instance, calls };
}

test("normalizeKey：Windows 默认 Control，其他平台默认 Alt，支持四种修饰键，非法值回退默认键", () => {
  const windows = { platform: "Win32" };
  const mac = { platform: "MacIntel" };
  assert.deepEqual(KEYS, ["Shift", "Control", "Alt", "Meta"]);
  assert.equal(normalizeKey(undefined, mac), "Alt");
  assert.equal(normalizeKey(undefined, windows), "Control");
  assert.equal(normalizeKey("Shift", mac), "Shift");
  assert.equal(normalizeKey("Control", mac), "Control");
  assert.equal(normalizeKey("Meta", mac), "Meta");
  assert.equal(normalizeKey("a", mac), "Alt");
  assert.equal(normalizeKey("a", windows), "Control");
});

test("normalizeKey：Windows 上 Alt 不可用，强制回退 Control；其他平台仍允许 Alt", () => {
  const windows = { platform: "Win32" };
  const mac = { platform: "MacIntel" };
  assert.equal(ElementScreenshot.isAllowedKey("Alt", windows), false);
  assert.equal(ElementScreenshot.isAllowedKey("Alt", mac), true);
  assert.equal(ElementScreenshot.isAllowedKey("Control", windows), true);
  assert.equal(ElementScreenshot.isAllowedKey("a", windows), false);
  assert.equal(normalizeKey("Alt", windows), "Control");
  assert.equal(normalizeKey("Alt", mac), "Alt");
});

test("normalizeColor：合法十六进制归一化，非法值回退默认色", () => {
  const { normalizeColor, hexToRgba } = ElementScreenshot;
  assert.equal(normalizeColor("#ff0000"), "#ff0000");
  assert.equal(normalizeColor("#f00"), "#ff0000");
  assert.equal(normalizeColor(" #00FF00 "), "#00FF00");
  assert.equal(normalizeColor("red"), "#51b362");
  assert.equal(normalizeColor("#12345"), "#51b362");
  assert.equal(normalizeColor(undefined), "#51b362");
  assert.equal(hexToRgba("#ff0000", 0.12), "rgba(255,0,0,0.12)");
  assert.equal(hexToRgba("bad", 0.5), "rgba(81,179,98,0.5)");
});

test("高亮边框色应用 selectionBgColor，配置变化时实时更新", () => {
  const env = createEnv();
  const box = env.makeEl();
  env.setPoint(50, 50, { el: box });
  env.setPoint(51, 50, { el: box });
  const { instance } = setup(env, { color: "#ff0000" });

  env.mousemove(50, 50);
  env.keydown("Alt");
  env.mousemove(51, 50);
  assert.match(env.highlightDiv.style.cssText, /border:3px solid #ff0000/);
  assert.match(env.highlightDiv.style.cssText, /rgba\(255,0,0,0\.12\)/);

  instance.setConfig({ enabled: true, key: "Alt", color: "#00f" });
  assert.match(env.highlightDiv.style.cssText, /border:3px solid #0000ff/);
  assert.match(env.highlightDiv.style.cssText, /display:block/);
  env.keyup("Alt");
});

test("默认高亮边框色为 #51b362", () => {
  const env = createEnv();
  const box = env.makeEl();
  env.setPoint(50, 50, { el: box });
  env.setPoint(51, 50, { el: box });
  setup(env);
  env.mousemove(50, 50);
  env.keydown("Alt");
  env.mousemove(51, 50);
  assert.match(env.highlightDiv.style.cssText, /border:3px solid #51b362/);
  env.keyup("Alt");
});

test("computeCrop：按可见区域裁剪并按设备像素比换算", () => {
  assert.deepEqual(
    computeCrop({ left: 10, top: 20, width: 100, height: 50 }, { width: 800, height: 600 }, 2),
    { sx: 20, sy: 40, sw: 200, sh: 100 }
  );
  // 超出视口部分被裁掉
  assert.deepEqual(
    computeCrop({ left: -10, top: 580, width: 100, height: 50 }, { width: 800, height: 600 }, 1),
    { sx: 0, sy: 580, sw: 90, sh: 20 }
  );
  // 完全在视口外
  assert.equal(computeCrop({ left: 900, top: 0, width: 50, height: 50 }, { width: 800, height: 600 }, 1), null);
  // 尺寸为 0
  assert.equal(computeCrop({ left: 10, top: 10, width: 0, height: 50 }, { width: 800, height: 600 }, 1), null);
  // 裁剪到图片实际尺寸内
  assert.deepEqual(
    computeCrop({ left: 0, top: 0, width: 100, height: 100 }, { width: 800, height: 600 }, 2, { width: 150, height: 150 }),
    { sx: 0, sy: 0, sw: 150, sh: 150 }
  );
  // 可见区域带偏移（iframe / 滚动容器裁剪）
  assert.deepEqual(
    computeCrop({ left: 50, top: 50, width: 200, height: 200 }, { left: 100, top: 120, width: 100, height: 80 }, 1),
    { sx: 100, sy: 120, sw: 100, sh: 80 }
  );
});

test("computeDestOffset：元素被裁掉左侧或顶部时保留画布内偏移", () => {
  assert.deepEqual(computeDestOffset({ sx: 20, sy: 40, sw: 200, sh: 100 }, { left: 10, top: 20 }, 2), { x: 0, y: 0 });
  // 元素左上角在可见区域之外（left/top 为负），片段应绘制到画布对应位置
  assert.deepEqual(computeDestOffset({ sx: 0, sy: 0, sw: 90, sh: 20 }, { left: -10, top: -20 }, 1), { x: 10, y: 20 });
});

test("intersectRect：计算两个矩形的交集，无交集返回 null", () => {
  assert.deepEqual(intersectRect({ left: 0, top: 0, width: 100, height: 100 }, { left: 50, top: 60, width: 100, height: 100 }), {
    left: 50,
    top: 60,
    width: 50,
    height: 40,
  });
  assert.equal(intersectRect({ left: 0, top: 0, width: 10, height: 10 }, { left: 20, top: 20, width: 10, height: 10 }), null);
  assert.equal(intersectRect(null, { left: 0, top: 0, width: 1, height: 1 }), null);
});

test("computeCanvasScale：超出 Canvas 最大边长或面积时等比缩小", () => {
  assert.equal(computeCanvasScale(800, 600), 1);
  assert.equal(computeCanvasScale(32767, 100), 1);
  // 高度超过 32767（如高分屏下的超长元素）
  const tall = computeCanvasScale(1512, 38228);
  assert.ok(tall < 1);
  assert.ok(38228 * tall <= 32767 + 1e-6);
  assert.ok(1512 * tall <= 32767 + 1e-6);
  // 面积超限
  const huge = computeCanvasScale(20000, 20000);
  assert.ok(20000 * huge * (20000 * huge) <= 268435456 + 1);
  // 非法尺寸不缩放
  assert.equal(computeCanvasScale(0, 100), 1);
});

test("computeScrollPositions：元素在视口内只滚动一次，超出视口时按视口高度分段", () => {
  // 元素高 300，视口高 800：滚到元素起点即可
  assert.deepEqual(computeScrollPositions(500, 300, 800, 2000), [500]);
  // 元素高 1000，视口高 800，从 0 开始：两段
  assert.deepEqual(computeScrollPositions(0, 1000, 800, 2000), [0, 800]);
  // 元素高 2500，视口高 800，最大滚动 2000：末段被最大滚动限制
  assert.deepEqual(computeScrollPositions(0, 2500, 800, 2000), [0, 800, 1600, 2000]);
  // 元素起点超过最大滚动时贴底
  assert.deepEqual(computeScrollPositions(2200, 300, 800, 2000), [2000]);
  // 非法尺寸
  assert.deepEqual(computeScrollPositions(0, 0, 800, 2000), []);
  assert.deepEqual(computeScrollPositions(0, 100, 0, 2000), []);
  // 最大滚动为负按 0 处理
  assert.deepEqual(computeScrollPositions(0, 100, 800, -10), [0]);
  // 元素已完整可见时不滚动
  assert.deepEqual(computeScrollPositions(500, 300, 800, 2000, 480), [480]);
  // 元素底部被裁掉时只滚动最小距离
  assert.deepEqual(computeScrollPositions(700, 300, 800, 2000, 0), [200]);
  assert.deepEqual(computeScrollPositions(700, 300, 800, 2000, 500), [500]);
  // 元素顶部已在视口上方时，滚动到刚好完整显示
  assert.deepEqual(computeScrollPositions(100, 300, 800, 2000, 500), [100]);
});

test("getTopFrameMetrics：顶层偏移为 0，同源 iframe 累加偏移，跨域返回 null", () => {
  const top = { innerWidth: 1200, innerHeight: 800, devicePixelRatio: 2 };
  top.top = top;
  top.parent = top;
  assert.deepEqual(getTopFrameMetrics(top), {
    offsetX: 0,
    offsetY: 0,
    viewport: { width: 1200, height: 800 },
    clip: { left: 0, top: 0, width: 1200, height: 800 },
    dpr: 2,
  });
  assert.equal(isFrameSupported(top), true);

  const frameEl = {
    getBoundingClientRect: () => ({ left: 100, top: 50 }),
    clientLeft: 2,
    clientTop: 3,
    clientWidth: 500,
    clientHeight: 400,
  };
  const child = { top, parent: top, frameElement: frameEl, innerWidth: 500, innerHeight: 400 };
  assert.deepEqual(getTopFrameMetrics(child), {
    offsetX: 102,
    offsetY: 53,
    viewport: { width: 1200, height: 800 },
    clip: { left: 102, top: 53, width: 500, height: 400 },
    dpr: 2,
  });

  // iframe 部分超出顶层视口时裁剪区域取交集
  const overflowFrame = {
    getBoundingClientRect: () => ({ left: 1000, top: 700 }),
    clientLeft: 0,
    clientTop: 0,
    clientWidth: 500,
    clientHeight: 400,
  };
  const overflowChild = { top, parent: top, frameElement: overflowFrame };
  assert.deepEqual(getTopFrameMetrics(overflowChild).clip, { left: 1000, top: 700, width: 200, height: 100 });

  // 跨域 iframe 拿不到 frameElement
  const crossOrigin = { top, parent: top, frameElement: null };
  assert.equal(getTopFrameMetrics(crossOrigin), null);
  assert.equal(isFrameSupported(crossOrigin), false);
  assert.equal(getTopFrameMetrics(undefined), null);
});

test("isSelecting：按住快捷键期间为 true，松开后为 false", () => {
  const env = createEnv();
  const box = env.makeEl();
  env.setPoint(50, 50, { el: box });
  const { instance } = setup(env);
  assert.equal(instance.isSelecting(), false);
  env.mousemove(50, 50);
  env.keydown("Alt");
  assert.equal(instance.isSelecting(), true);
  env.keyup("Alt");
  assert.equal(instance.isSelecting(), false);
});

test("悬停元素按住快捷键并移动鼠标：高亮当前元素，松手后截图该元素", () => {
  const env = createEnv();
  const box = env.makeEl({ getBoundingClientRect: () => ({ left: 30, top: 40, width: 120, height: 60 }) });
  env.setPoint(50, 50, { el: box });
  env.setPoint(51, 50, { el: box });
  const { instance, calls } = setup(env);

  env.mousemove(50, 50);
  env.keydown("Alt");
  // 按下快捷键但鼠标未移动：不高亮
  assert.notEqual(env.highlightDiv.style.display, "block");

  env.mousemove(51, 50);
  assert.equal(env.highlightDiv.style.display, "block");
  assert.equal(env.highlightDiv.style.left, "30px");
  assert.equal(env.highlightDiv.style.top, "40px");
  assert.equal(env.highlightDiv.style.width, "120px");
  assert.equal(env.highlightDiv.style.height, "60px");
  assert.equal(calls.captures.length, 0);

  const keyupEvent = env.keyup("Alt");
  assert.equal(calls.captures.length, 1);
  assert.equal(calls.captures[0], box);
  assert.equal(env.highlightDiv.style.display, "none");
  assert.equal(instance.isHandledEvent(keyupEvent), true);
  assert.equal(instance.isHandledEvent(keyupEvent), false);
});

test("同时按住其他键时不生效：先按其他键或按住期间再按其他键", () => {
  const env = createEnv();
  const box = env.makeEl();
  env.setPoint(50, 50, { el: box });
  env.setPoint(51, 50, { el: box });

  // 先按住 Control 再按 Alt：不启动
  const first = setup(env);
  env.mousemove(50, 50);
  env.keydown("Control");
  env.keydown("Alt");
  assert.notEqual(env.highlightDiv.style.display, "block");
  env.keyup("Alt");
  env.keyup("Control");
  assert.equal(first.calls.captures.length, 0);

  // 先按住 Alt 再按字母键：取消高亮，松手也不截图
  const second = setup(env);
  env.mousemove(50, 50);
  env.keydown("Alt");
  assert.notEqual(env.highlightDiv.style.display, "block");
  env.mousemove(51, 50);
  assert.equal(env.highlightDiv.style.display, "block");
  env.keydown("a", { altKey: true });
  assert.equal(env.highlightDiv.style.display, "none");
  env.keyup("a");
  env.keyup("Alt");
  assert.equal(second.calls.captures.length, 0);
});

test("按住快捷键移动鼠标：高亮与截图目标跟随当前元素", () => {
  const env = createEnv();
  const a = env.makeEl({ getBoundingClientRect: () => ({ left: 0, top: 0, width: 10, height: 10 }) });
  const b = env.makeEl({ getBoundingClientRect: () => ({ left: 20, top: 20, width: 30, height: 40 }) });
  env.setPoint(5, 5, { el: a });
  env.setPoint(6, 5, { el: a });
  env.setPoint(30, 30, { el: b });
  const { calls } = setup(env);

  env.mousemove(5, 5);
  env.keydown("Alt");
  env.mousemove(6, 5);
  assert.equal(env.highlightDiv.style.width, "10px");

  env.mousemove(30, 30);
  assert.equal(env.highlightDiv.style.left, "20px");
  assert.equal(env.highlightDiv.style.width, "30px");

  env.keyup("Alt");
  assert.equal(calls.captures.length, 1);
  assert.equal(calls.captures[0], b);
});

test("快捷键可配置：Shift 触发、Alt 不触发", () => {
  const env = createEnv();
  const box = env.makeEl();
  env.setPoint(50, 50, { el: box });
  env.setPoint(51, 50, { el: box });
  const { calls } = setup(env, { key: "Shift" });

  env.mousemove(50, 50);
  env.keydown("Alt");
  assert.notEqual(env.highlightDiv.style.display, "block");
  env.keyup("Alt");
  assert.equal(calls.captures.length, 0);

  env.keydown("Shift");
  assert.notEqual(env.highlightDiv.style.display, "block");
  env.mousemove(51, 50);
  assert.equal(env.highlightDiv.style.display, "block");
  env.keyup("Shift");
  assert.equal(calls.captures.length, 1);
  assert.equal(calls.captures[0], box);
});

test("功能未开启、当前站点禁用或窗口失焦时不响应", () => {
  const env = createEnv();
  const box = env.makeEl();
  env.setPoint(50, 50, { el: box });
  env.setPoint(51, 50, { el: box });

  const disabled = setup(env, { enabled: false });
  env.mousemove(50, 50);
  env.keydown("Alt");
  env.keyup("Alt");
  assert.equal(disabled.calls.captures.length, 0);

  const inactive = setup(env, { isActive: () => false });
  env.keydown("Alt");
  env.keyup("Alt");
  assert.equal(inactive.calls.captures.length, 0);

  const active = setup(env);
  env.mousemove(50, 50);
  env.keydown("Alt");
  env.mousemove(51, 50);
  assert.equal(env.highlightDiv.style.display, "block");
  env.blur();
  assert.equal(env.highlightDiv.style.display, "none");
  env.keyup("Alt");
  assert.equal(active.calls.captures.length, 0);
});

test("按下快捷键后未移动鼠标就松开：不高亮也不截图", () => {
  const env = createEnv();
  const box = env.makeEl();
  env.setPoint(50, 50, { el: box });
  const { instance, calls } = setup(env);

  env.mousemove(50, 50);
  env.keydown("Alt");
  // 坐标未变化不激活
  env.mousemove(50, 50);
  assert.notEqual(env.highlightDiv.style.display, "block");

  const keyupEvent = env.keyup("Alt");
  assert.equal(calls.captures.length, 0);
  assert.equal(instance.isHandledEvent(keyupEvent), true);
  assert.equal(instance.isSelecting(), false);
});

test("setConfig 关闭时取消进行中的高亮", () => {
  const env = createEnv();
  const box = env.makeEl();
  env.setPoint(50, 50, { el: box });
  env.setPoint(51, 50, { el: box });
  const { instance, calls } = setup(env);

  env.mousemove(50, 50);
  env.keydown("Alt");
  env.mousemove(51, 50);
  assert.equal(env.highlightDiv.style.display, "block");

  instance.setConfig({ enabled: false, key: "Alt" });
  assert.equal(env.highlightDiv.style.display, "none");
  env.keyup("Alt");
  assert.equal(calls.captures.length, 0);
});

function linkSiblings(parent, children) {
  children.forEach((el) => {
    el.parentElement = parent;
  });
  children.forEach((el, index) => {
    el.previousElementSibling = children[index - 1] || null;
    el.nextElementSibling = children[index + 1] || null;
  });
  return children;
}

test("同时按住 Alt+Shift 依次悬停相邻兄弟元素：合并高亮，松开后一起截图", () => {
  const env = createEnv();
  const parent = env.makeEl();
  const [a, b, c] = linkSiblings(parent, [
    env.makeEl({ getBoundingClientRect: () => ({ left: 0, top: 0, width: 50, height: 20 }) }),
    env.makeEl({ getBoundingClientRect: () => ({ left: 50, top: 0, width: 50, height: 20 }) }),
    env.makeEl({ getBoundingClientRect: () => ({ left: 100, top: 0, width: 50, height: 20 }) }),
  ]);
  env.setPoint(10, 10, { el: a });
  env.setPoint(60, 10, { el: b });
  env.setPoint(110, 10, { el: c });
  const { instance, calls } = setup(env);

  env.mousemove(10, 10);
  env.keydown("Alt");
  env.keydown("Shift", { altKey: true });
  env.mousemove(60, 10);
  assert.equal(env.highlightDiv.style.display, "block");
  assert.equal(env.highlightDiv.style.left, "0px");
  assert.equal(env.highlightDiv.style.top, "0px");
  assert.equal(env.highlightDiv.style.width, "100px");
  assert.equal(env.highlightDiv.style.height, "20px");

  env.keyup("Alt", { shiftKey: true });
  assert.equal(calls.captures.length, 1);
  assert.deepEqual(calls.captures[0], [a, b]);
  const shiftUp = env.keyup("Shift");
  assert.equal(instance.isHandledEvent(shiftUp), true);
});

test("Alt+Shift 先按 Shift 再按 Alt、反向悬停也按 DOM 顺序累积", () => {
  const env = createEnv();
  const parent = env.makeEl();
  const [a, b, c] = linkSiblings(parent, [
    env.makeEl({ getBoundingClientRect: () => ({ left: 0, top: 0, width: 50, height: 20 }) }),
    env.makeEl({ getBoundingClientRect: () => ({ left: 50, top: 0, width: 50, height: 20 }) }),
    env.makeEl({ getBoundingClientRect: () => ({ left: 100, top: 0, width: 50, height: 20 }) }),
  ]);
  env.setPoint(110, 10, { el: c });
  env.setPoint(60, 10, { el: b });
  env.setPoint(10, 10, { el: a });
  const { calls } = setup(env);

  env.mousemove(110, 10);
  env.keydown("Shift");
  env.keydown("Alt", { shiftKey: true });
  env.mousemove(60, 10);
  env.mousemove(10, 10);
  assert.equal(env.highlightDiv.style.left, "0px");
  assert.equal(env.highlightDiv.style.width, "150px");

  env.keyup("Shift", { altKey: true });
  assert.equal(calls.captures.length, 1);
  assert.deepEqual(calls.captures[0], [a, b, c]);
  env.keyup("Alt");
  assert.equal(calls.captures.length, 1);
});

test("Alt+Shift 先按 Alt 再按 Shift 升级为兄弟元素模式", () => {
  const env = createEnv();
  const parent = env.makeEl();
  const [a, b] = linkSiblings(parent, [
    env.makeEl({ getBoundingClientRect: () => ({ left: 0, top: 0, width: 50, height: 20 }) }),
    env.makeEl({ getBoundingClientRect: () => ({ left: 50, top: 0, width: 50, height: 20 }) }),
  ]);
  env.setPoint(10, 10, { el: a });
  env.setPoint(11, 10, { el: a });
  env.setPoint(60, 10, { el: b });
  const { calls } = setup(env);

  env.mousemove(10, 10);
  env.keydown("Alt");
  env.mousemove(11, 10);
  assert.equal(env.highlightDiv.style.width, "50px");
  env.keydown("Shift", { altKey: true });
  env.mousemove(60, 10);
  assert.equal(env.highlightDiv.style.width, "100px");
  env.keyup("Alt", { shiftKey: true });
  assert.deepEqual(calls.captures[0], [a, b]);
});

test("Alt+Shift 悬停非相邻兄弟或不同父节点时重置为当前元素", () => {
  const env = createEnv();
  const parent = env.makeEl();
  const [a, , c, d] = linkSiblings(parent, [
    env.makeEl({ getBoundingClientRect: () => ({ left: 0, top: 0, width: 50, height: 20 }) }),
    env.makeEl({ getBoundingClientRect: () => ({ left: 50, top: 0, width: 50, height: 20 }) }),
    env.makeEl({ getBoundingClientRect: () => ({ left: 100, top: 0, width: 50, height: 20 }) }),
    env.makeEl({ getBoundingClientRect: () => ({ left: 150, top: 0, width: 50, height: 20 }) }),
  ]);
  const other = env.makeEl({ getBoundingClientRect: () => ({ left: 200, top: 0, width: 50, height: 20 }) });
  env.setPoint(10, 10, { el: a });
  env.setPoint(110, 10, { el: c });
  env.setPoint(160, 10, { el: d });
  env.setPoint(210, 10, { el: other });
  const { calls } = setup(env);

  env.mousemove(10, 10);
  env.keydown("Alt");
  env.keydown("Shift", { altKey: true });
  env.mousemove(110, 10);
  assert.equal(env.highlightDiv.left, undefined);
  assert.equal(env.highlightDiv.style.left, "100px");
  assert.equal(env.highlightDiv.style.width, "50px");
  env.mousemove(160, 10);
  assert.equal(env.highlightDiv.style.left, "100px");
  assert.equal(env.highlightDiv.style.width, "100px");
  env.mousemove(210, 10);
  assert.equal(env.highlightDiv.style.left, "200px");
  assert.equal(env.highlightDiv.style.width, "50px");
  env.keyup("Alt", { shiftKey: true });
  assert.deepEqual(calls.captures[0], [other]);
});

test("Alt+Shift 来回悬停已选中的兄弟元素不会收缩选择范围", () => {
  const env = createEnv();
  const parent = env.makeEl();
  const [a, b] = linkSiblings(parent, [
    env.makeEl({ getBoundingClientRect: () => ({ left: 0, top: 0, width: 50, height: 20 }) }),
    env.makeEl({ getBoundingClientRect: () => ({ left: 50, top: 0, width: 50, height: 20 }) }),
  ]);
  env.setPoint(10, 10, { el: a });
  env.setPoint(60, 10, { el: b });
  const { calls } = setup(env);

  env.mousemove(10, 10);
  env.keydown("Alt");
  env.keydown("Shift", { altKey: true });
  env.mousemove(60, 10);
  env.mousemove(10, 10);
  assert.equal(env.highlightDiv.style.width, "100px");
  env.keyup("Alt", { shiftKey: true });
  assert.deepEqual(calls.captures[0], [a, b]);
});

test("配置其他快捷键时，配置键 + Shift 生效，Alt+Shift 不生效", () => {
  const env = createEnv();
  const parent = env.makeEl();
  const [a, b] = linkSiblings(parent, [
    env.makeEl({ getBoundingClientRect: () => ({ left: 0, top: 0, width: 50, height: 20 }) }),
    env.makeEl({ getBoundingClientRect: () => ({ left: 50, top: 0, width: 50, height: 20 }) }),
  ]);
  env.setPoint(10, 10, { el: a });
  env.setPoint(60, 10, { el: b });
  const { calls } = setup(env, { key: "Control" });

  env.mousemove(10, 10);
  env.keydown("Alt");
  env.keydown("Shift", { altKey: true });
  env.mousemove(60, 10);
  assert.notEqual(env.highlightDiv.style.display, "block");
  env.keyup("Alt", { shiftKey: true });
  env.keyup("Shift");

  env.keydown("Shift");
  env.keydown("Control", { shiftKey: true });
  env.mousemove(10, 10);
  assert.equal(env.highlightDiv.style.display, "block");
  assert.equal(env.highlightDiv.style.width, "100px");
  env.keyup("Control", { shiftKey: true });
  assert.equal(calls.captures.length, 1);
  assert.deepEqual(calls.captures[0], [a, b]);
});

test("划选复制开启时，先按 Shift 再按 Alt 仍能累积相邻兄弟元素截图", () => {
  const env = createEnv();
  const parent = env.makeEl();
  const [a, b] = linkSiblings(parent, [
    env.makeEl({ getBoundingClientRect: () => ({ left: 0, top: 0, width: 50, height: 20 }) }),
    env.makeEl({ getBoundingClientRect: () => ({ left: 50, top: 0, width: 50, height: 20 }) }),
  ]);
  env.setPoint(10, 10, { el: a });
  env.setPoint(60, 10, { el: b });
  let screenshot = null;
  const drag = new DragSelectCopy({
    isActive: () => !(screenshot && screenshot.isSelecting()),
    onCopyText() {},
    onCopyImage() {},
  });
  drag.setConfig({ enabled: true, key: "Shift" });
  const { instance, calls } = setup(env);
  screenshot = instance;

  env.mousemove(10, 10);
  env.keydown("Shift");
  env.keydown("Alt", { shiftKey: true });
  env.mousemove(60, 10);
  assert.equal(env.highlightDiv.style.width, "100px");
  env.keyup("Alt", { shiftKey: true });
  assert.deepEqual(calls.captures[0], [a, b]);
  assert.equal(drag.isSelecting(), false);
});

test("Alt+Shift 悬停到兄弟元素内部的子节点时，自动回溯到共同父级并累积", () => {
  const env = createEnv();
  const parent = env.makeEl();
  const cardA = env.makeEl({ getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 50 }) });
  const cardB = env.makeEl({ getBoundingClientRect: () => ({ left: 100, top: 0, width: 100, height: 50 }) });
  const cardC = env.makeEl({ getBoundingClientRect: () => ({ left: 200, top: 0, width: 100, height: 50 }) });
  linkSiblings(parent, [cardA, cardB, cardC]);
  const innerA = env.makeEl({ parentElement: cardA });
  const innerB = env.makeEl({ parentElement: cardB });
  env.setPoint(10, 10, { el: innerA });
  env.setPoint(110, 10, { el: innerB });
  const { calls } = setup(env);

  env.mousemove(10, 10);
  env.keydown("Alt");
  env.keydown("Shift", { altKey: true });
  env.mousemove(110, 10);
  assert.equal(env.highlightDiv.style.left, "0px");
  assert.equal(env.highlightDiv.style.width, "200px");
  env.keyup("Alt", { shiftKey: true });
  assert.deepEqual(calls.captures[0], [cardA, cardB]);
});

test("Alt+Shift 选中兄弟元素后，悬停其内部子节点不会重置选择", () => {
  const env = createEnv();
  const parent = env.makeEl();
  const cardA = env.makeEl({ getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 50 }) });
  const cardB = env.makeEl({ getBoundingClientRect: () => ({ left: 100, top: 0, width: 100, height: 50 }) });
  linkSiblings(parent, [cardA, cardB]);
  const innerA = env.makeEl({ parentElement: cardA });
  const innerB = env.makeEl({ parentElement: cardB });
  env.setPoint(10, 10, { el: innerA });
  env.setPoint(110, 10, { el: innerB });
  const { calls } = setup(env);

  env.mousemove(10, 10);
  env.keydown("Alt");
  env.keydown("Shift", { altKey: true });
  env.mousemove(110, 10);
  env.mousemove(10, 10);
  assert.equal(env.highlightDiv.style.width, "200px");
  env.keyup("Alt", { shiftKey: true });
  assert.deepEqual(calls.captures[0], [cardA, cardB]);
});
