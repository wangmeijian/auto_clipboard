const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const EXT = path.join(__dirname, "../extension");
const read = (name) => fs.readFileSync(path.join(EXT, name), "utf8");
const OffscreenClipboard = require("../extension/offscreen-clipboard.js");

function createChrome({ contexts = [], createError = null, sendMessage, onCreate } = {}) {
  const state = {
    contexts: contexts.slice(),
    created: [],
    sent: [],
    lastFilter: null,
  };
  const chrome = {
    runtime: {
      id: "ext",
      getURL: (p) => `chrome-extension://ext/${p}`,
      getContexts: async (filter) => {
        state.lastFilter = filter;
        return state.contexts;
      },
      sendMessage: async (message) => {
        state.sent.push(message);
        return sendMessage ? sendMessage(message, state.sent.length) : { ok: true };
      },
    },
    offscreen: {
      createDocument: async (options) => {
        state.created.push(options);
        if (onCreate) await onCreate(options, state);
        if (createError) throw createError;
        state.contexts = [{ contextType: "OFFSCREEN_DOCUMENT" }];
      },
    },
  };
  return { chrome, state };
}

test("OffscreenClipboard.writeImage：非法 dataUrl 直接拒绝", async () => {
  const { chrome, state } = createChrome();
  const result = await OffscreenClipboard.writeImage("https://example.com/a.png", chrome);
  assert.deepEqual(result, { ok: false, reason: "invalid image" });
  assert.equal(state.created.length, 0);
  assert.equal(state.sent.length, 0);
});

test("OffscreenClipboard.writeImage：浏览器不支持 offscreen API 时返回 unsupported", async () => {
  const result = await OffscreenClipboard.writeImage("data:image/png;base64,AAA", { runtime: {} });
  assert.deepEqual(result, { ok: false, reason: "unsupported" });
});

test("OffscreenClipboard.writeImage：创建离屏文档并转发图片数据", async () => {
  const { chrome, state } = createChrome();
  const result = await OffscreenClipboard.writeImage("data:image/png;base64,AAA", chrome);
  assert.deepEqual(result, { ok: true });
  assert.equal(state.created.length, 1);
  assert.equal(state.created[0].url, "offscreen.html");
  assert.deepEqual(state.created[0].reasons, ["CLIPBOARD"]);
  assert.ok(state.created[0].justification);
  assert.deepEqual(state.lastFilter, {
    contextTypes: ["OFFSCREEN_DOCUMENT"],
    documentUrls: ["chrome-extension://ext/offscreen.html"],
  });
  assert.deepEqual(state.sent, [
    { target: "offscreen", type: "writeImage", dataUrl: "data:image/png;base64,AAA" },
  ]);
});

test("OffscreenClipboard.writeImage：离屏文档已存在时不再重复创建", async () => {
  const { chrome, state } = createChrome({ contexts: [{ contextType: "OFFSCREEN_DOCUMENT" }] });
  const result = await OffscreenClipboard.writeImage("data:image/png;base64,AAA", chrome);
  assert.deepEqual(result, { ok: true });
  assert.equal(state.created.length, 0);
  assert.equal(state.sent.length, 1);
});

test("OffscreenClipboard.writeImage：并发创建冲突时忽略单文档错误", async () => {
  const { chrome, state } = createChrome({
    createError: new Error("Only a single offscreen document may be created."),
  });
  const result = await OffscreenClipboard.writeImage("data:image/png;base64,AAA", chrome);
  assert.deepEqual(result, { ok: true });
  assert.equal(state.created.length, 1);
  assert.equal(state.sent.length, 1);
});

test("OffscreenClipboard.writeImage：并发调用只创建一次离屏文档", async () => {
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const { chrome, state } = createChrome({ onCreate: () => gate });
  const first = OffscreenClipboard.writeImage("data:image/png;base64,AAA", chrome);
  const second = OffscreenClipboard.writeImage("data:image/png;base64,BBB", chrome);
  await Promise.resolve();
  release();
  const results = await Promise.all([first, second]);
  assert.deepEqual(results, [{ ok: true }, { ok: true }]);
  assert.equal(state.created.length, 1);
  assert.equal(state.sent.length, 2);
});

test("OffscreenClipboard.writeImage：透传离屏文档返回的失败原因", async () => {
  const { chrome } = createChrome({ sendMessage: () => ({ ok: false, reason: "Clipboard is busy" }) });
  const result = await OffscreenClipboard.writeImage("data:image/png;base64,AAA", chrome);
  assert.deepEqual(result, { ok: false, reason: "Clipboard is busy" });
});

function loadDirectClipboard({ clipboardAvailable = true, clipboardWrite, blobType = "image/png" } = {}) {
  const state = { writes: [], fetchCalls: [] };
  class FakeClipboardItem {
    constructor(items) {
      this.items = items;
    }
  }
  class FakeBlob {
    constructor(parts, options) {
      this.parts = parts;
      this.type = (options && options.type) || "";
    }
  }
  const navigator = clipboardAvailable
    ? {
        clipboard: {
          write: (items) => {
            state.writes.push(items);
            return clipboardWrite ? clipboardWrite(items, state.writes.length) : Promise.resolve();
          },
        },
      }
    : {};
  const context = vm.createContext({
    navigator,
    ClipboardItem: FakeClipboardItem,
    Blob: FakeBlob,
    fetch: async (url) => {
      state.fetchCalls.push(url);
      return { blob: async () => ({ type: blobType, marker: "image" }) };
    },
    console,
    Promise,
    module: undefined,
  });
  vm.runInContext(read("offscreen-clipboard.js"), context, { filename: "offscreen-clipboard.js" });
  return { state, api: vm.runInContext("OffscreenClipboard", context) };
}

test("OffscreenClipboard.writeImageDirect：Service Worker 可用时直接写入 PNG", async () => {
  const { state, api } = loadDirectClipboard();
  const result = await api.writeImageDirect("data:image/png;base64,AAA");
  assert.deepEqual(plain(result), { ok: true });
  assert.deepEqual(state.fetchCalls, ["data:image/png;base64,AAA"]);
  assert.equal(state.writes.length, 1);
  assert.equal(state.writes[0][0].items["image/png"].type, "image/png");
});

test("OffscreenClipboard.writeImageDirect：非 PNG 图片转换为 PNG 后再写入", async () => {
  const { state, api } = loadDirectClipboard({ blobType: "image/jpeg" });
  const result = await api.writeImageDirect("data:image/jpeg;base64,AAA");
  assert.deepEqual(plain(result), { ok: true });
  const written = state.writes[0][0].items["image/png"];
  assert.equal(written.type, "image/png");
  assert.equal(written.parts[0].marker, "image");
});

test("OffscreenClipboard.writeImageDirect：不支持时返回 unsupported，失败时返回错误原因", async () => {
  const unsupported = loadDirectClipboard({ clipboardAvailable: false });
  assert.deepEqual(plain(await unsupported.api.writeImageDirect("data:image/png;base64,AAA")), {
    ok: false,
    reason: "unsupported",
  });
  const failing = loadDirectClipboard({
    clipboardWrite: () => Promise.reject(new Error("Write permission denied")),
  });
  assert.deepEqual(plain(await failing.api.writeImageDirect("data:image/png;base64,AAA")), {
    ok: false,
    reason: "Write permission denied",
  });
  assert.deepEqual(plain(await failing.api.writeImageDirect("https://example.com/a.png")), {
    ok: false,
    reason: "invalid image",
  });
});

test("OffscreenClipboard.writeImageWithFallback：Service Worker 直接写入成功时不创建离屏文档", async () => {
  const { api } = loadDirectClipboard();
  const { chrome, state } = createChrome();
  const result = await api.writeImageWithFallback("data:image/png;base64,AAA", chrome);
  assert.deepEqual(plain(result), { ok: true });
  assert.equal(state.created.length, 0);
  assert.equal(state.sent.length, 0);
});

test("OffscreenClipboard.writeImageWithFallback：直接写入不可用时回退离屏文档", async () => {
  const { api } = loadDirectClipboard({ clipboardAvailable: false });
  const { chrome, state } = createChrome();
  const result = await api.writeImageWithFallback("data:image/png;base64,AAA", chrome);
  assert.deepEqual(plain(result), { ok: true });
  assert.equal(state.created.length, 1);
  assert.equal(state.sent.length, 1);
});

test("OffscreenClipboard.writeImageWithFallback：两条路径都失败时返回合并原因", async () => {
  const { api } = loadDirectClipboard({
    clipboardWrite: () => Promise.reject(new Error("Document is not focused")),
  });
  const { chrome } = createChrome({ sendMessage: () => ({ ok: false, reason: "Clipboard is busy" }) });
  const result = await api.writeImageWithFallback("data:image/png;base64,AAA", chrome);
  assert.deepEqual(plain(result), {
    ok: false,
    reason: "service-worker: Document is not focused; offscreen: Clipboard is busy",
  });
});

test("OffscreenClipboard.writeImageWithFallback：两条路径都不支持时返回 unsupported", async () => {
  const { api } = loadDirectClipboard({ clipboardAvailable: false });
  const result = await api.writeImageWithFallback("data:image/png;base64,AAA", { runtime: {} });
  assert.deepEqual(plain(result), { ok: false, reason: "unsupported" });
});

test("OffscreenClipboard.writeImageWithFallback：非法 dataUrl 直接拒绝且不创建离屏文档", async () => {
  const { api } = loadDirectClipboard();
  const { chrome, state } = createChrome();
  const result = await api.writeImageWithFallback("https://example.com/a.png", chrome);
  assert.deepEqual(plain(result), { ok: false, reason: "invalid image" });
  assert.equal(state.created.length, 0);
});

function loadOffscreen({ clipboardAvailable = true, clipboardWrite, blobType = "image/png" } = {}) {
  const state = { writes: [], fetchCalls: [], listener: null };
  class FakeClipboardItem {
    constructor(items) {
      this.items = items;
    }
  }
  class FakeBlob {
    constructor(parts, options) {
      this.parts = parts;
      this.type = (options && options.type) || "";
    }
  }
  const navigator = clipboardAvailable
    ? {
        clipboard: {
          write: (items) => {
            state.writes.push(items);
            return clipboardWrite ? clipboardWrite(items, state.writes.length) : Promise.resolve();
          },
        },
      }
    : {};
  const chrome = {
    runtime: {
      id: "ext",
      onMessage: {
        addListener: (fn) => {
          state.listener = fn;
        },
      },
    },
  };
  const context = vm.createContext({
    navigator,
    ClipboardItem: FakeClipboardItem,
    Blob: FakeBlob,
    fetch: async (url) => {
      state.fetchCalls.push(url);
      return { blob: async () => ({ type: blobType, marker: "image" }) };
    },
    chrome,
    console,
    setTimeout: (fn) => {
      Promise.resolve().then(fn);
      return 0;
    },
    clearTimeout: () => {},
    Promise,
    module: undefined,
  });
  vm.runInContext(read("offscreen.js"), context, { filename: "offscreen.js" });
  return { state, context };
}

function plain(value) {
  return JSON.parse(JSON.stringify(value));
}

test("offscreen.js：写入 PNG 图片并返回成功", async () => {
  const { state, context } = loadOffscreen();
  const result = await context.writeImage("data:image/png;base64,AAA");
  assert.deepEqual(plain(result), { ok: true });
  assert.deepEqual(state.fetchCalls, ["data:image/png;base64,AAA"]);
  assert.equal(state.writes.length, 1);
  assert.equal(state.writes[0][0].items["image/png"].type, "image/png");
});

test("offscreen.js：非 PNG 图片转换为 PNG 后再写入", async () => {
  const { state, context } = loadOffscreen({ blobType: "image/jpeg" });
  const result = await context.writeImage("data:image/jpeg;base64,AAA");
  assert.deepEqual(plain(result), { ok: true });
  const written = state.writes[0][0].items["image/png"];
  assert.equal(written.type, "image/png");
  assert.equal(written.parts[0].marker, "image");
});

test("offscreen.js：剪贴板被占用时重试写入", async () => {
  const { state, context } = loadOffscreen({
    clipboardWrite: (items, attempt) => {
      if (attempt < 3) return Promise.reject(new Error("Clipboard is busy"));
      return Promise.resolve();
    },
  });
  const result = await context.writeImage("data:image/png;base64,AAA");
  assert.deepEqual(plain(result), { ok: true });
  assert.equal(state.writes.length, 3);
});

test("offscreen.js：重试后仍失败时返回最后一次错误", async () => {
  const { state, context } = loadOffscreen({
    clipboardWrite: () => Promise.reject(new Error("Write permission denied")),
  });
  const result = await context.writeImage("data:image/png;base64,AAA");
  assert.deepEqual(plain(result), { ok: false, reason: "Write permission denied" });
  assert.equal(state.writes.length, 3);
});

test("offscreen.js：不支持 Clipboard API 时返回 unsupported", async () => {
  const { context } = loadOffscreen({ clipboardAvailable: false });
  const result = await context.writeImage("data:image/png;base64,AAA");
  assert.deepEqual(plain(result), { ok: false, reason: "unsupported" });
});

test("offscreen.js：仅处理发往 offscreen 的 writeImage 消息", async () => {
  const { state } = loadOffscreen();
  assert.equal(typeof state.listener, "function");
  assert.equal(
    state.listener({ type: "writeImage", dataUrl: "data:image/png;base64,AAA" }, { id: "ext" }, () => {}),
    undefined
  );
  assert.equal(
    state.listener(
      { target: "offscreen", type: "writeImage", dataUrl: "data:image/png;base64,AAA" },
      { id: "other" },
      () => {}
    ),
    undefined
  );
  let response;
  const handled = state.listener(
    { target: "offscreen", type: "writeImage", dataUrl: "data:image/png;base64,AAA" },
    { id: "ext" },
    (value) => {
      response = value;
    }
  );
  assert.equal(handled, true);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual(plain(response), { ok: true });
});
