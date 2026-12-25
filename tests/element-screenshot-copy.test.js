const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

/**
 * 元素截图复制的端到端单元测试：
 * 在 vm 中加载真实 content-script.js，用最小 DOM 桩驱动 _copyElementScreenshot，
 * 验证裁剪拼接、分段滚动恢复、限流重试、提示浮层隐藏与并发保护。
 */

const EXT = path.join(__dirname, "../extension");
const read = (name) => fs.readFileSync(path.join(EXT, name), "utf8");

function dummy() {
  const fn = function () {};
  return new Proxy(fn, {
    get: (_, key) => {
      if (key === Symbol.toPrimitive) return () => "";
      if (key === "then") return undefined;
      if (key === "length") return 0;
      return dummy();
    },
    set: () => true,
    apply: () => dummy(),
    construct: () => dummy(),
  });
}

function createCanvas(record) {
  const ctx = {
    drawImage(...args) {
      record.draws.push(args);
    },
  };
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ctx,
    toBlob: (cb) => cb({ type: "image/png" }),
  };
  record.canvases.push(canvas);
  return canvas;
}

function loadContentScript({
  responses = [],
  elementRect,
  container,
  onSend,
  clipboardWriteError,
  clipboardAvailable = true,
  isSecureContext = true,
} = {}) {
  const state = {
    sends: [],
    draws: [],
    canvases: [],
    clipboardWrites: [],
    messages: [],
    warnings: [],
  };
  const store = { pluginEnabled: "off" };
  const area = {
    get: (keys, cb) => {
      const out = {};
      (Array.isArray(keys) ? keys : [keys]).forEach((k) => {
        if (k in store) out[k] = store[k];
      });
      if (cb) {
        cb(out);
        return undefined;
      }
      return Promise.resolve(out);
    },
    set: () => Promise.resolve(),
    onChanged: { addListener() {} },
  };

  const document = {
    hasFocus: () => true,
    activeElement: { tagName: "BODY" },
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: (tag) => (tag === "canvas" ? createCanvas(state) : dummy()),
    addEventListener() {},
    removeEventListener() {},
    head: dummy(),
    body: { appendChild() {}, scrollHeight: 2000, scrollWidth: 800 },
    documentElement: { appendChild() {}, scrollHeight: 2000, scrollWidth: 800, clientWidth: 800, clientHeight: 600 },
    styleSheets: [],
    readyState: "complete",
  };

  const win = {
    innerWidth: 800,
    innerHeight: 600,
    devicePixelRatio: 1,
    scrollX: 0,
    scrollY: 0,
    isSecureContext,
    addEventListener() {},
    removeEventListener() {},
    getSelection: () => ({ toString: () => "" }),
    getComputedStyle: (node) => (node && node._style) || { overflowX: "visible", overflowY: "visible" },
    scrollTo(x, y) {
      if (typeof x === "object") {
        if (typeof x.left === "number") this.scrollX = x.left;
        if (typeof x.top === "number") this.scrollY = x.top;
        return;
      }
      this.scrollX = x;
      this.scrollY = y;
    },
    requestAnimationFrame: (cb) => {
      Promise.resolve().then(cb);
      return 0;
    },
    cancelAnimationFrame() {},
    location: { href: "https://example.com/", protocol: "https:", origin: "https://example.com" },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
  };
  win.top = win;
  win.parent = win;

  const captureSize = { width: 800, height: 600 };
  class FakeImage {
    constructor() {
      this.naturalWidth = captureSize.width;
      this.naturalHeight = captureSize.height;
      this.width = captureSize.width;
      this.height = captureSize.height;
    }
    set src(value) {
      this._src = value;
      Promise.resolve().then(() => this.onload && this.onload());
    }
  }
  class FakeClipboardItem {
    constructor(items) {
      this.items = items;
    }
  }
  class FakeFileReader {
    readAsDataURL(blob) {
      Promise.resolve().then(() => {
        this.result = (blob && blob.dataUrl) || "data:image/png;base64,ZmFrZQ==";
        if (this.onload) this.onload();
      });
    }
  }

  const chrome = {
    storage: { sync: area, local: area, onChanged: { addListener() {} } },
    runtime: {
      id: "ext",
      getURL: (p) => p,
      sendMessage: (message) => {
        state.sends.push({ message, atScrollY: win.scrollY, messageDisplay: win.__message ? win.__message.style.display : undefined });
        if (onSend) onSend(state);
        const result = responses.length
          ? responses.shift()
          : message.type === "writeImageToClipboard"
            ? { ok: true }
            : { ok: true, dataUrl: "data:image/png;base64,x" };
        return Promise.resolve(result);
      },
      onMessage: { addListener() {} },
    },
    i18n: { getMessage: (k) => k, getUILanguage: () => "zh-CN" },
  };

  class HistoryPanel {
    close() {}
  }

  const navigator = clipboardAvailable
    ? {
        clipboard: {
          writeText: () => Promise.resolve(),
          write: (items) => {
            state.clipboardWrites.push(items);
            if (clipboardWriteError) {
              const error = typeof clipboardWriteError === "function" ? clipboardWriteError() : clipboardWriteError;
              return Promise.reject(error);
            }
            return Promise.resolve();
          },
        },
      }
    : {};

  const fakeConsole = {
    warn: (...args) => state.warnings.push(args.map((arg) => String(arg)).join(" ")),
    log: () => {},
    error: () => {},
  };

  const context = vm.createContext({
    document,
    chrome,
    HistoryPanel,
    window: win,
    location: win.location,
    navigator,
    ClipboardItem: FakeClipboardItem,
    FileReader: FakeFileReader,
    Image: FakeImage,
    MutationObserver: class {
      observe() {}
      disconnect() {}
    },
    console: fakeConsole,
    setTimeout: (fn) => {
      Promise.resolve().then(fn);
      return 0;
    },
    clearTimeout: () => {},
    Promise,
    URL,
    module: undefined,
  });
  Object.assign(context, win);

  ["i18n.js", "theme.js", "text-cleaner.js", "content-type.js", "history-store.js", "html-to-markdown.js", "copy-formatter.js", "shortcut-utils.js", "drag-select-copy.js", "element-screenshot.js"].forEach(
    (name) => vm.runInContext(read(name), context, { filename: name })
  );
  const source = read("content-script.js").replace(/new AutoClipboard\(\);\s*$/, "globalThis.__ac = new AutoClipboard();");
  vm.runInContext(source, context, { filename: "content-script.js" });

  const settle = () => new Promise((resolve) => setTimeout(resolve, 30));

  const makeElement = (rectFn, parent) => ({
    tagName: "DIV",
    getBoundingClientRect: rectFn,
    parentElement: parent || document.body,
  });

  return { state, win, document, settle, makeElement, elementRect, container, context };
}

function makeTarget(page, rectFn) {
  return page.makeElement(rectFn);
}

test("元素完整可见：按元素矩形裁剪并复制到剪切板，不滚动页面", async () => {
  const page = loadContentScript();
  await page.settle();
  const ac = page.context.__ac;
  ac._enabled = true;
  ac._showMessageWithText = (text, variant = "success") => page.state.messages.push({ text, variant });

  const el = makeTarget(page, () => ({ left: 100, top: 80, width: 200, height: 120 }));
  await ac._copyElementScreenshot(el);

  assert.equal(page.state.sends.length, 1);
  assert.equal(page.state.sends[0].message.type, "captureVisibleTab");
  assert.equal(page.state.draws.length, 1);
  assert.deepEqual(page.state.draws[0].slice(1), [100, 80, 200, 120, 0, 0, 200, 120]);
  assert.equal(page.state.clipboardWrites.length, 1);
  assert.deepEqual(page.state.messages, [{ text: "copySuccess", variant: "success" }]);
  assert.equal(page.win.scrollY, 0);
});

test("超出视口的元素：分段滚动截图、拼接偏移正确，结束后恢复滚动位置", async () => {
  const page = loadContentScript();
  await page.settle();
  const ac = page.context.__ac;
  ac._enabled = true;
  ac._showMessageWithText = (text, variant = "success") => page.state.messages.push({ text, variant });

  // 元素高 1000，视口高 600，元素起点在文档 y=500
  const el = makeTarget(page, () => ({ left: 100, top: 500 - page.win.scrollY, width: 300, height: 1000 }));
  await ac._copyElementScreenshot(el);

  assert.equal(page.state.sends.length, 2);
  assert.deepEqual(page.state.sends.map((s) => s.atScrollY), [500, 1100]);
  assert.equal(page.state.draws.length, 2);
  assert.deepEqual(page.state.draws[0].slice(1), [100, 0, 300, 600, 0, 0, 300, 600]);
  assert.deepEqual(page.state.draws[1].slice(1), [100, 0, 300, 400, 0, 600, 300, 400]);
  assert.equal(page.win.scrollY, 0);
  assert.equal(page.state.clipboardWrites.length, 1);
  assert.deepEqual(page.state.messages, [{ text: "copySuccess", variant: "success" }]);
});

test("分段截图遇到限流：等待后重试成功", async () => {
  const page = loadContentScript({
    responses: [
      { ok: true, dataUrl: "data:image/png;base64,a" },
      { ok: false, reason: "rate-limit" },
      { ok: true, dataUrl: "data:image/png;base64,b" },
    ],
  });
  await page.settle();
  const ac = page.context.__ac;
  ac._enabled = true;
  ac._showMessageWithText = (text, variant = "success") => page.state.messages.push({ text, variant });

  const el = makeTarget(page, () => ({ left: 100, top: 500 - page.win.scrollY, width: 300, height: 1000 }));
  await ac._copyElementScreenshot(el);

  assert.equal(page.state.sends.length, 3);
  assert.equal(page.state.draws.length, 2);
  assert.equal(page.state.clipboardWrites.length, 1);
  assert.deepEqual(page.state.messages, [{ text: "copySuccess", variant: "success" }]);
});

test("首段即被限流：提示操作过快，不写入剪切板并恢复滚动", async () => {
  const page = loadContentScript({ responses: [{ ok: false, reason: "rate-limit" }] });
  await page.settle();
  const ac = page.context.__ac;
  ac._enabled = true;
  ac._showMessageWithText = (text, variant = "success") => page.state.messages.push({ text, variant });

  const el = makeTarget(page, () => ({ left: 100, top: 500 - page.win.scrollY, width: 300, height: 1000 }));
  await ac._copyElementScreenshot(el);

  assert.equal(page.state.sends.length, 1);
  assert.equal(page.state.draws.length, 0);
  assert.equal(page.state.clipboardWrites.length, 0);
  assert.deepEqual(page.state.messages, [{ text: "tooFast", variant: "error" }]);
  assert.equal(page.win.scrollY, 0);
});

test("截图进行中再次触发：忽略第二次请求，不并发滚动", async () => {
  const page = loadContentScript();
  await page.settle();
  const ac = page.context.__ac;
  ac._enabled = true;
  ac._showMessageWithText = (text, variant = "success") => page.state.messages.push({ text, variant });

  const el = makeTarget(page, () => ({ left: 100, top: 80, width: 200, height: 120 }));
  const first = ac._copyElementScreenshot(el);
  const second = ac._copyElementScreenshot(el);
  await Promise.all([first, second]);

  assert.equal(page.state.sends.length, 1);
  assert.equal(page.state.clipboardWrites.length, 1);
  assert.equal(ac._capturingElement, false);
});

test("截图期间隐藏上一次的提示浮层，结束后恢复显示", async () => {
  const page = loadContentScript();
  await page.settle();
  const ac = page.context.__ac;
  ac._enabled = true;
  ac._showMessageWithText = (text, variant = "success") => page.state.messages.push({ text, variant });
  const messageEl = { style: { display: "block" } };
  ac.message = messageEl;
  page.win.__message = messageEl;

  const el = makeTarget(page, () => ({ left: 100, top: 80, width: 200, height: 120 }));
  await ac._copyElementScreenshot(el);

  assert.equal(page.state.sends[0].messageDisplay, "none");
  assert.equal(messageEl.style.display, "block");
});

test("滚动容器内的元素：按容器可见区域裁剪并滚动容器后恢复", async () => {
  const page = loadContentScript();
  await page.settle();
  const ac = page.context.__ac;
  ac._enabled = true;
  ac._showMessageWithText = (text, variant = "success") => page.state.messages.push({ text, variant });

  const container = {
    tagName: "DIV",
    parentElement: page.document.body,
    _style: { overflowX: "auto", overflowY: "visible" },
    clientLeft: 0,
    clientTop: 0,
    clientWidth: 300,
    clientHeight: 200,
    scrollWidth: 600,
    scrollHeight: 200,
    scrollLeft: 0,
    scrollTop: 0,
    getBoundingClientRect: () => ({ left: 50, top: 50, width: 300, height: 200 }),
  };
  const el = page.makeElement(() => ({ left: -container.scrollLeft, top: 0, width: 500, height: 100 }), container);
  await ac._copyElementScreenshot(el);

  assert.equal(page.state.draws.length, 2);
  // 可见区域 = 容器内容区与顶层视口的交集 {left:50, top:50, width:300, height:200}
  assert.deepEqual(page.state.draws[0].slice(1), [50, 50, 300, 50, 50, 50, 300, 50]);
  assert.deepEqual(page.state.draws[1].slice(1), [50, 50, 150, 50, 350, 50, 150, 50]);
  assert.equal(container.scrollLeft, 0);
  assert.equal(page.state.clipboardWrites.length, 1);
});

test("懒加载图片：先改为 eager 并等待加载完成后再测量元素尺寸", async () => {
  let loaded = false;
  const listeners = {};
  const img = {
    complete: false,
    naturalWidth: 0,
    naturalHeight: 0,
    _loading: "lazy",
    addEventListener(type, fn) {
      (listeners[type] = listeners[type] || []).push(fn);
    },
    removeEventListener(type, fn) {
      listeners[type] = (listeners[type] || []).filter((item) => item !== fn);
    },
    decode: () => Promise.resolve(),
  };
  Object.defineProperty(img, "loading", {
    get() {
      return this._loading;
    },
    set(value) {
      this._loading = value;
      if (value === "eager") {
        Promise.resolve().then(() => {
          loaded = true;
          img.complete = true;
          img.naturalWidth = 100;
          img.naturalHeight = 100;
          (listeners.load || []).slice().forEach((fn) => fn());
        });
      }
    },
  });

  const page = loadContentScript();
  await page.settle();
  const ac = page.context.__ac;
  ac._enabled = true;
  ac._showMessageWithText = (text, variant = "success") => page.state.messages.push({ text, variant });

  const el = {
    tagName: "DIV",
    isConnected: true,
    getBoundingClientRect: () => ({ left: 100, top: 80, width: 300, height: loaded ? 200 : 100 }),
    querySelectorAll: (selector) => (selector === "img" ? [img] : []),
    parentElement: page.document.body,
  };
  await ac._copyElementScreenshot(el);

  assert.equal(img.loading, "eager");
  assert.equal(page.state.canvases[0].height, 200);
  assert.deepEqual(page.state.draws[0].slice(1), [100, 80, 300, 200, 0, 0, 300, 200]);
});

test("遮挡元素的 sticky / fixed 浮层在截图期间隐藏并在结束后恢复", async () => {
  const visibilityDuringCapture = [];
  let header = null;
  const page = loadContentScript({
    onSend: () => visibilityDuringCapture.push(header.style.visibility),
  });
  await page.settle();
  const ac = page.context.__ac;
  ac._enabled = true;
  ac._showMessageWithText = (text, variant = "success") => page.state.messages.push({ text, variant });

  header = { style: { visibility: "visible" }, _style: { position: "sticky" }, contains: () => false };
  const el = {
    tagName: "DIV",
    isConnected: true,
    contains: (node) => node === el,
    getBoundingClientRect: () => ({ left: 100, top: 80, width: 300, height: 120 }),
    parentElement: page.document.body,
  };
  page.document.elementsFromPoint = () => [header, el];
  await ac._copyElementScreenshot(el);

  assert.deepEqual(visibilityDuringCapture, ["hidden"]);
  assert.equal(header.style.visibility, "visible");
});

test("超长元素高分屏：Canvas 尺寸限制在最大边长内", async () => {
  const page = loadContentScript();
  await page.settle();
  page.win.devicePixelRatio = 2;
  const ac = page.context.__ac;
  ac._enabled = true;
  ac._showMessageWithText = () => {};

  const el = {
    tagName: "DIV",
    isConnected: true,
    getBoundingClientRect: () => ({ left: 100, top: 100 - page.win.scrollY, width: 300, height: 20000 }),
    parentElement: page.document.body,
  };
  await ac._copyElementScreenshot(el);

  const canvas = page.state.canvases[0];
  assert.ok(canvas.height > 0);
  assert.ok(canvas.height <= 32767);
  assert.ok(canvas.width <= 32767);
  assert.equal(page.state.draws.length, page.state.sends.length);
});

test("多个相邻兄弟元素：按外接矩形合并裁剪为一张截图", async () => {
  const page = loadContentScript();
  await page.settle();
  const ac = page.context.__ac;
  ac._enabled = true;
  ac._showMessageWithText = (text, variant = "success") => page.state.messages.push({ text, variant });

  const parent = page.makeElement(() => ({ left: 100, top: 80, width: 180, height: 80 }));
  const a = page.makeElement(() => ({ left: 100, top: 80, width: 100, height: 50 }), parent);
  const b = page.makeElement(() => ({ left: 200, top: 80, width: 80, height: 80 }), parent);
  a.parentElement = parent;
  b.parentElement = parent;
  a.nextElementSibling = b;
  b.previousElementSibling = a;

  await ac._copyElementScreenshot([a, b]);

  assert.equal(page.state.sends.length, 1);
  assert.equal(page.state.draws.length, 1);
  assert.deepEqual(page.state.draws[0].slice(1), [100, 80, 180, 80, 0, 0, 180, 80]);
  assert.equal(page.state.clipboardWrites.length, 1);
  assert.deepEqual(page.state.messages, [{ text: "copySuccess", variant: "success" }]);
});

function notFocusedError() {
  const error = new Error("Document is not focused");
  error.name = "NotAllowedError";
  return error;
}

test("页面失焦导致 clipboard.write 失败：回退到 background 离屏写入并提示成功", async () => {
  const page = loadContentScript({ clipboardWriteError: notFocusedError() });
  await page.settle();
  const ac = page.context.__ac;
  ac._enabled = true;
  ac._showMessageWithText = (text, variant = "success") => page.state.messages.push({ text, variant });

  const el = makeTarget(page, () => ({ left: 100, top: 80, width: 200, height: 120 }));
  await ac._copyElementScreenshot(el);

  assert.deepEqual(page.state.sends.map((s) => s.message.type), ["captureVisibleTab", "writeImageToClipboard"]);
  assert.match(page.state.sends[1].message.dataUrl, /^data:image\/png;base64,/);
  assert.equal(page.state.clipboardWrites.length, 1);
  assert.deepEqual(page.state.messages, [{ text: "copySuccess", variant: "success" }]);
  assert.ok(page.state.warnings.some((line) => /Document is not focused/.test(line)));
});

test("页面 clipboard.write 与离屏写入都失败：提示页面未聚焦并记录具体原因", async () => {
  const page = loadContentScript({
    clipboardWriteError: notFocusedError(),
    responses: [
      { ok: true, dataUrl: "data:image/png;base64,x" },
      { ok: false, reason: "Document is not focused" },
    ],
  });
  await page.settle();
  const ac = page.context.__ac;
  ac._enabled = true;
  ac._showMessageWithText = (text, variant = "success") => page.state.messages.push({ text, variant });

  const el = makeTarget(page, () => ({ left: 100, top: 80, width: 200, height: 120 }));
  await ac._copyElementScreenshot(el);

  assert.deepEqual(page.state.messages, [{ text: "copyImageFailedFocus", variant: "error" }]);
  assert.ok(page.state.warnings.some((line) => /Document is not focused/.test(line)));
});

test("页面不支持 Async Clipboard（非安全上下文）时仍通过离屏文档复制成功", async () => {
  const page = loadContentScript({ clipboardAvailable: false, isSecureContext: false });
  await page.settle();
  const ac = page.context.__ac;
  ac._enabled = true;
  ac._showMessageWithText = (text, variant = "success") => page.state.messages.push({ text, variant });

  const el = makeTarget(page, () => ({ left: 100, top: 80, width: 200, height: 120 }));
  await ac._copyElementScreenshot(el);

  assert.deepEqual(page.state.sends.map((s) => s.message.type), ["captureVisibleTab", "writeImageToClipboard"]);
  assert.equal(page.state.clipboardWrites.length, 0);
  assert.deepEqual(page.state.messages, [{ text: "copySuccess", variant: "success" }]);
});

test("页面不支持且离屏不可用：提示当前页面不支持", async () => {
  const page = loadContentScript({
    clipboardAvailable: false,
    isSecureContext: false,
    responses: [
      { ok: true, dataUrl: "data:image/png;base64,x" },
      { ok: false, reason: "unsupported" },
    ],
  });
  await page.settle();
  const ac = page.context.__ac;
  ac._enabled = true;
  ac._showMessageWithText = (text, variant = "success") => page.state.messages.push({ text, variant });

  const el = makeTarget(page, () => ({ left: 100, top: 80, width: 200, height: 120 }));
  await ac._copyElementScreenshot(el);

  assert.deepEqual(page.state.messages, [{ text: "copyImageFailedUnsupported", variant: "error" }]);
});

test("页面不支持且 background 两条路径都因未聚焦失败：提示页面未聚焦", async () => {
  const page = loadContentScript({
    clipboardAvailable: false,
    isSecureContext: false,
    responses: [
      { ok: true, dataUrl: "data:image/png;base64,x" },
      { ok: false, reason: "service-worker: Document is not focused; offscreen: Document is not focused" },
    ],
  });
  await page.settle();
  const ac = page.context.__ac;
  ac._enabled = true;
  ac._showMessageWithText = (text, variant = "success") => page.state.messages.push({ text, variant });

  const el = makeTarget(page, () => ({ left: 100, top: 80, width: 200, height: 120 }));
  await ac._copyElementScreenshot(el);

  assert.deepEqual(page.state.messages, [{ text: "copyImageFailedFocus", variant: "error" }]);
});

test("captureVisibleTab 失败：提示页面截取失败并记录 background 返回的具体错误", async () => {
  const page = loadContentScript({
    responses: [{ ok: false, reason: "capture-failed", error: "The active tab was closed" }],
  });
  await page.settle();
  const ac = page.context.__ac;
  ac._enabled = true;
  ac._showMessageWithText = (text, variant = "success") => page.state.messages.push({ text, variant });

  const el = makeTarget(page, () => ({ left: 100, top: 80, width: 200, height: 120 }));
  await ac._copyElementScreenshot(el);

  assert.deepEqual(page.state.messages, [{ text: "copyImageFailedCapture", variant: "error" }]);
  assert.ok(page.state.warnings.some((line) => /The active tab was closed/.test(line)));
  assert.equal(page.state.clipboardWrites.length, 0);
});

test("元素已从页面移除：提示元素不可见并记录原因", async () => {
  const page = loadContentScript();
  await page.settle();
  const ac = page.context.__ac;
  ac._enabled = true;
  ac._showMessageWithText = (text, variant = "success") => page.state.messages.push({ text, variant });

  const el = {
    tagName: "DIV",
    isConnected: false,
    getBoundingClientRect: () => ({ left: 100, top: 80, width: 200, height: 120 }),
    parentElement: page.document.body,
  };
  await ac._copyElementScreenshot(el);

  assert.deepEqual(page.state.messages, [{ text: "copyImageFailedElement", variant: "error" }]);
  assert.equal(page.state.sends.length, 0);
  assert.ok(page.state.warnings.some((line) => /element disconnected/.test(line)));
});
