const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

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

function loadPage({ ctrlCopy = "on" } = {}) {
  const docListeners = {};
  const winListeners = {};
  const store = { pluginEnabled: "on", ctrlCopy, passwordQuickView: false };
  const state = {
    writes: [],
    selection: "hello world",
    activeElement: { tagName: "BODY", nodeName: "BODY" },
  };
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
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: () => dummy(),
    addEventListener: (type, fn) => {
      (docListeners[type] = docListeners[type] || []).push(fn);
    },
    removeEventListener() {},
    head: dummy(),
    body: { appendChild() {}, isContentEditable: false, parentElement: null },
    documentElement: { appendChild() {}, clientWidth: 800, clientHeight: 600, scrollHeight: 1000, scrollWidth: 800 },
    styleSheets: [],
    readyState: "complete",
    designMode: "off",
  };
  Object.defineProperty(document, "activeElement", {
    get: () => state.activeElement,
    configurable: true,
  });

  const win = {
    innerWidth: 800,
    innerHeight: 600,
    devicePixelRatio: 1,
    scrollX: 0,
    scrollY: 0,
    isSecureContext: true,
    addEventListener: (type, fn) => {
      (winListeners[type] = winListeners[type] || []).push(fn);
    },
    removeEventListener() {},
    getSelection: () => ({ toString: () => state.selection, anchorNode: null }),
    getComputedStyle: () => ({ overflowX: "visible", overflowY: "visible" }),
    scrollTo() {},
    requestAnimationFrame: (cb) => setTimeout(cb, 0),
    cancelAnimationFrame() {},
    location: { href: "https://example.com/", protocol: "https:", origin: "https://example.com" },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
  };
  win.top = win;
  win.parent = win;

  const chrome = {
    storage: { sync: area, local: area, onChanged: { addListener() {} } },
    runtime: {
      id: "ext",
      getURL: (p) => p,
      sendMessage: () => Promise.resolve({}),
      onMessage: { addListener() {} },
    },
    i18n: { getMessage: (k) => k, getUILanguage: () => "zh-CN" },
  };

  class HistoryPanel {
    isOpen = false;
    close() {}
    containsEvent() {
      return false;
    }
  }

  const context = vm.createContext({
    document,
    chrome,
    HistoryPanel,
    window: win,
    location: win.location,
    navigator: {
      clipboard: {
        writeText: (text) => {
          state.writes.push(text);
          return Promise.resolve();
        },
      },
    },
    ClipboardItem: class {},
    MutationObserver: class {
      observe() {}
      disconnect() {}
    },
    console,
    setTimeout,
    clearTimeout,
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

  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const dispatchDoc = (type, event) => {
    (docListeners[type] || []).forEach((fn) => fn(event));
  };
  return {
    state,
    wait,
    settle: () => wait(30),
    drag: async ({ ctrlKey = false, metaKey = false } = {}) => {
      dispatchDoc("mousedown", { ctrlKey, metaKey });
      dispatchDoc("mouseup", { ctrlKey, metaKey });
      await wait(320);
    },
    keyup: async (key) => {
      dispatchDoc("keyup", { key, ctrlKey: false, metaKey: false });
      await wait(80);
    },
  };
}

test("按住 Ctrl 划选文本会复制", async () => {
  const page = loadPage();
  await page.settle();
  await page.drag({ ctrlKey: true });
  assert.deepEqual(page.state.writes, ["hello world"]);
});

test("按住 ⌘（Meta）划选文本同样会复制", async () => {
  const page = loadPage();
  await page.settle();
  await page.drag({ metaKey: true });
  assert.deepEqual(page.state.writes, ["hello world"]);
});

test("开启后未按住 Ctrl / ⌘ 划选文本不复制", async () => {
  const page = loadPage();
  await page.settle();
  await page.drag({});
  assert.deepEqual(page.state.writes, []);
});

test("输入框内按住 Ctrl / ⌘ 划选文本会复制，未按住不复制", async () => {
  const page = loadPage();
  await page.settle();
  page.state.activeElement = { tagName: "INPUT", nodeName: "INPUT" };

  await page.drag({});
  assert.deepEqual(page.state.writes, []);

  await page.drag({ ctrlKey: true });
  assert.deepEqual(page.state.writes, ["hello world"]);

  await page.drag({ metaKey: true });
  assert.deepEqual(page.state.writes, ["hello world", "hello world"]);
});

test("富文本编辑器内按住 Ctrl 划选文本会复制", async () => {
  const page = loadPage();
  await page.settle();
  page.state.activeElement = {
    tagName: "DIV",
    nodeName: "DIV",
    isContentEditable: true,
    parentElement: { parentElement: null },
  };
  await page.drag({ ctrlKey: true });
  assert.deepEqual(page.state.writes, ["hello world"]);
});

test("松开 Ctrl / ⌘ 键时也会触发复制", async () => {
  const page = loadPage();
  await page.settle();
  await page.keyup("Control");
  assert.deepEqual(page.state.writes, ["hello world"]);
  await page.keyup("Meta");
  assert.deepEqual(page.state.writes, ["hello world", "hello world"]);
});

test("关闭开关后普通划选文本仍会复制", async () => {
  const page = loadPage({ ctrlCopy: null });
  await page.settle();
  await page.drag({});
  assert.deepEqual(page.state.writes, ["hello world"]);
});
