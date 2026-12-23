const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const EXT = path.join(__dirname, "../extension");
const read = (name) => fs.readFileSync(path.join(EXT, name), "utf8");
const manifest = JSON.parse(read("manifest.json"));

const flush = async () => {
  for (let i = 0; i < 10; i++) await new Promise((r) => setImmediate(r));
};

test("更新提示存在时，点击图标打开更新内容页并清除提示", async () => {
  const actions = [];
  let stored = { pendingUpdateVersion: manifest.version };
  const sandbox = {
    chrome: {
      runtime: {
        lastError: undefined,
        getManifest: () => ({ version: manifest.version }),
        getURL: (p) => `chrome-extension://id/${p}`,
      },
      storage: {
        local: {
          get: async () => ({ ...stored }),
          set: async (obj) => Object.assign(stored, obj),
          remove: async (key) => {
            delete stored[key];
          },
        },
      },
      tabs: {
        create: (opts, cb) => {
          actions.push(`create:${opts.url}`);
          cb && cb();
        },
      },
    },
    window: {
      close: () => actions.push("close"),
    },
  };
  const context = vm.createContext(sandbox);
  vm.runInContext(read("update-notice.js"), context, { filename: "update-notice.js" });
  vm.runInContext(read("popup.js"), context, { filename: "popup.js" });
  await flush();
  assert.deepEqual(actions, [
    "create:chrome-extension://id/changelog.html",
    "close",
  ]);
  assert.equal(stored.pendingUpdateVersion, undefined);
});

test("无更新提示时 openOnPending 返回 false 且不跳转", async () => {
  const actions = [];
  const sandbox = {
    chrome: {
      runtime: {
        lastError: undefined,
        getManifest: () => ({ version: manifest.version }),
        getURL: (p) => `chrome-extension://id/${p}`,
      },
      storage: {
        local: {
          get: async () => ({}),
          set: async () => {},
          remove: async () => {},
        },
      },
      tabs: {
        create: () => actions.push("create"),
      },
    },
    window: { close: () => actions.push("close") },
  };
  const context = vm.createContext(sandbox);
  vm.runInContext(read("update-notice.js"), context, { filename: "update-notice.js" });
  const opened = await vm.runInContext(
    "UpdateNotice.openOnPending('changelog.html')",
    context
  );
  assert.equal(opened, false);
  assert.deepEqual(actions, []);
});

test("更新内容数据完整且包含当前版本", () => {
  const { RELEASES } = require(path.join(EXT, "changelog-data.js"));
  assert.ok(Array.isArray(RELEASES) && RELEASES.length > 0);
  for (const release of RELEASES) {
    assert.match(release.version, /^\d+\.\d+\.\d+$/);
    assert.ok(Array.isArray(release.changes) && release.changes.length > 0);
    for (const change of release.changes) {
      assert.ok(change.zh_CN && change.en, "每条更新需包含中英文文案");
    }
  }
  assert.ok(
    RELEASES.some((release) => release.version === manifest.version),
    "更新内容应包含 manifest 当前版本"
  );
});

test("更新内容页渲染当前版本及中文文案", async () => {
  const elements = {};
  const getEl = (id) => {
    elements[id] = elements[id] || {
      innerHTML: "",
      textContent: "",
      addEventListener() {},
    };
    return elements[id];
  };
  const sandbox = {
    document: {
      title: "",
      getElementById: getEl,
    },
    window: { close() {} },
    I18n: {
      init: async () => {},
      onChange() {},
      getLocale: () => "zh-CN",
      t: (key) => key,
    },
    Theme: { init: async () => {} },
    ChangelogData: require(path.join(EXT, "changelog-data.js")),
    chrome: {
      runtime: { getManifest: () => ({ version: manifest.version }) },
      i18n: { getMessage: () => "" },
      tabs: { getCurrent: async () => null, remove: async () => {} },
    },
  };
  vm.runInNewContext(read("changelog.js"), sandbox, { filename: "changelog.js" });
  await flush();
  const html = elements.releases.innerHTML;
  assert.match(html, new RegExp(`v${manifest.version.replace(/\./g, "\\.")}`));
  assert.match(html, /release__badge/);
  assert.match(html, /元素截图复制/);
  assert.equal(elements.changelogTitle.textContent, "changelogTitle");
});
