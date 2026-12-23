const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const EXT = path.join(__dirname, "../extension");
const read = (name) => fs.readFileSync(path.join(EXT, name), "utf8");

function createChrome({ localStorage = {}, syncStorage = {} } = {}) {
  const local = { ...localStorage };
  const sync = { whitelist: {}, pluginEnabled: "on", ...syncStorage };
  const calls = [];
  const events = {};
  const makeEvent = (name) => {
    const listeners = [];
    events[name] = listeners;
    return { addListener: (fn) => listeners.push(fn) };
  };
  const record = (name, details) => calls.push({ name, details });

  const chrome = {
    runtime: {
      id: "ext",
      lastError: undefined,
      getManifest: () => ({ version: "0.18.0" }),
      getURL: (p) => p,
      onInstalled: makeEvent("onInstalled"),
      onStartup: makeEvent("onStartup"),
      onMessage: makeEvent("onMessage"),
    },
    storage: {
      sync: {
        get: async (keys) => {
          const result = {};
          for (const key of keys) result[key] = sync[key];
          return result;
        },
        set: async (obj) => Object.assign(sync, obj),
      },
      local: {
        get: async (keys) => {
          const result = {};
          for (const key of keys) result[key] = local[key];
          return result;
        },
        set: async (obj) => Object.assign(local, obj),
        remove: async (key) => {
          delete local[key];
        },
      },
      onChanged: makeEvent("storageOnChanged"),
    },
    action: {
      setIcon: (details, cb) => {
        record("setIcon", details);
        cb && cb();
      },
      setBadgeText: (details, cb) => {
        record("setBadgeText", details);
        cb && cb();
      },
      setBadgeBackgroundColor: (details, cb) => {
        record("setBadgeBackgroundColor", details);
        cb && cb();
      },
      setBadgeTextColor: (details, cb) => {
        record("setBadgeTextColor", details);
        cb && cb();
      },
      openPopup: async () => {},
    },
    tabs: {
      query: async () => [{ id: 1, url: "https://example.com" }],
      get: async (tabId) => ({ id: tabId, url: "https://example.com" }),
      onActivated: makeEvent("tabsOnActivated"),
      onUpdated: makeEvent("tabsOnUpdated"),
      sendMessage: async () => {},
      captureVisibleTab: async () => "",
    },
    scripting: {
      getRegisteredContentScripts: async () => [],
      registerContentScripts: async () => {},
      updateContentScripts: async () => {},
      unregisterContentScripts: async () => {},
    },
    contextMenus: {
      create: (_, cb) => cb && cb(),
      update: (_, __, cb) => cb && cb(),
      remove: (_, cb) => cb && cb(),
      onClicked: makeEvent("contextMenusOnClicked"),
    },
    commands: {
      onCommand: makeEvent("commandsOnCommand"),
    },
  };

  const sandbox = {
    chrome,
    console,
    URL,
    setTimeout,
    clearTimeout,
    I18n: { t: (k) => k, serveMessages() {}, init: async () => {}, onChange() {} },
    HistoryStore: { serveRecord() {} },
    CaptureRateLimit: {
      createRateLimiter: () => ({ tryAcquire: () => ({}), release() {} }),
    },
    importScripts: (...names) => {
      for (const name of names) {
        if (name === "update-notice.js") {
          vm.runInContext(read(name), context);
        }
      }
    },
    fetch: async () => ({ blob: async () => ({}) }),
    createImageBitmap: async () => ({}),
    OffscreenCanvas: class {
      getContext() {
        return {
          drawImage() {},
          getImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
          putImageData() {},
        };
      }
    },
  };
  const context = vm.createContext(sandbox);
  vm.runInContext(read("background.js"), context, { filename: "background.js" });

  const flush = async () => {
    for (let i = 0; i < 10; i++) await new Promise((r) => setImmediate(r));
  };

  const lastCall = (name) => {
    const matched = calls.filter((c) => c.name === name);
    return matched[matched.length - 1];
  };

  return { chrome, calls, events, local, sync, context, flush, lastCall };
}

test("启动时无更新提示：角标为空", async () => {
  const { flush, lastCall } = createChrome();
  await flush();
  assert.equal(lastCall("setBadgeText").details.text, "");
});

test("更新版本后显示绿色 new 角标", async () => {
  const { events, flush, lastCall } = createChrome();
  await flush();
  for (const listener of events.onInstalled) {
    await listener({ reason: "update", previousVersion: "0.17.0" });
  }
  await flush();
  assert.equal(lastCall("setBadgeText").details.text, "new");
  assert.equal(lastCall("setBadgeBackgroundColor").details.color, "#16A34A");
  assert.equal(lastCall("setBadgeTextColor").details.color, "#FFFFFF");
});

test("首次安装不显示 new 角标", async () => {
  const { events, flush, lastCall } = createChrome();
  const before = () => lastCall("setBadgeText");
  await flush();
  for (const listener of events.onInstalled) {
    await listener({ reason: "install" });
  }
  await flush();
  assert.equal(before().details.text, "");
});

test("点击图标清除后恢复无角标状态", async () => {
  const { events, flush, lastCall, context } = createChrome({
    localStorage: { pendingUpdateVersion: "0.18.0" },
  });
  await flush();
  assert.equal(lastCall("setBadgeText").details.text, "new");

  await vm.runInContext("UpdateNotice.clear()", context);
  for (const listener of events.storageOnChanged) {
    await listener({ pendingUpdateVersion: { oldValue: "0.18.0" } }, "local");
  }
  await flush();
  assert.equal(lastCall("setBadgeText").details.text, "");
});

test("站点被禁用时 new 角标优先于 off", async () => {
  const { flush, lastCall } = createChrome({
    localStorage: { pendingUpdateVersion: "0.18.0" },
    syncStorage: { whitelist: { "https://example.com": true } },
  });
  await flush();
  assert.equal(lastCall("setBadgeText").details.text, "new");
  assert.ok(lastCall("setIcon").details.imageData, "禁用站点仍显示黑色图标");
});
