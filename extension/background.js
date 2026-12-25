importScripts(
  "i18n.js",
  "history-store.js",
  "capture-rate-limit.js",
  "update-notice.js",
  "shortcut-utils.js",
  "offscreen-clipboard.js"
);

const i18n = (key) => I18n.t(key);
// content script 通过 background 获取语言包，监听需在顶层同步注册
I18n.serveMessages();
// 各页面的新增历史统一由这里串行写入，避免多个标签页同时复制时互相覆盖
HistoryStore.serveRecord();
const i18nReady = I18n.init().catch(() => {});
// 切换语言后同步右键菜单文案
I18n.onChange(() => ensureContextMenus());

const BYPASS_SCRIPT_ID = "bypass";
const BYPASS_PASTE_SCRIPT_ID = "bypass-paste";
const ICON_SIZES = [16, 24, 32, 48, 128];
const COLOR_ICON_PATH = ICON_SIZES.reduce((acc, size) => {
  acc[size] = "images/icon@128.png";
  return acc;
}, {});

const OFF_BADGE_COLOR = "#FF8A00";
const NEW_BADGE_COLOR = "#16A34A";

let disabledIconCache = null;

/**
 * 将彩色 icon 转为纯黑 ImageData（保留透明度，轮廓不变），缓存供 chrome.action.setIcon 使用
 * 关闭状态用黑色而不是灰色：灰色在浅色工具栏上太淡，几乎看不见
 * service worker 重启会丢缓存，下次调用时按需重新生成
 */
async function getDisabledIcon() {
  if (disabledIconCache) return disabledIconCache;
  const response = await fetch(chrome.runtime.getURL("images/icon@128.png"));
  const blob = await response.blob();
  const bitmap = await createImageBitmap(blob);
  const result = {};
  for (const size of ICON_SIZES) {
    const canvas = new OffscreenCanvas(size, size);
    const ctx = canvas.getContext("2d");
    ctx.drawImage(bitmap, 0, 0, size, size);
    const imageData = ctx.getImageData(0, 0, size, size);
    const data = imageData.data;
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 0;
      data[i + 1] = 0;
      data[i + 2] = 0;
    }
    ctx.putImageData(imageData, 0, 0);
    result[size] = imageData;
  }
  disabledIconCache = result;
  return disabledIconCache;
}

async function getSyncState() {
  const { whitelist, pluginEnabled, forcePaste } = await chrome.storage.sync.get([
    "whitelist",
    "pluginEnabled",
    "forcePaste",
  ]);
  return { whitelist: whitelist || {}, pluginEnabled, forcePaste };
}

function isOriginDisabledBy(state, origin) {
  if (state.pluginEnabled === "off") return true;
  if (!origin) return false;
  return !!state.whitelist[origin];
}

function safeOrigin(url) {
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch (e) {
    return null;
  }
}

/**
 * 调用 chrome.action 的方法并显式读取 lastError。
 * 标签页关闭的瞬间（onUpdated 在页面卸载时仍会触发）tabId 已失效，
 * Promise 形式下 try/catch 拦不住 Chrome 内部记录的 "No tab with id"，
 * 会在扩展错误页留下 Unchecked runtime.lastError。
 */
function callAction(method, details) {
  return new Promise((resolve) => {
    try {
      chrome.action[method](details, () => {
        void chrome.runtime.lastError;
        resolve();
      });
    } catch (e) {
      resolve();
    }
  });
}

async function setBadge(tabId, text, color) {
  if (!text) {
    await callAction("setBadgeText", { tabId, text: "" });
    return;
  }
  await callAction("setBadgeBackgroundColor", { tabId, color });
  // setBadgeTextColor 需 Chrome 110+，低版本跳过
  if (chrome.action.setBadgeTextColor) {
    await callAction("setBadgeTextColor", { tabId, color: "#FFFFFF" });
  }
  await callAction("setBadgeText", { tabId, text });
}

async function updateActionIcon(tabId, url, state, hasNew) {
  if (typeof tabId !== "number") return;
  const [syncState, pending] = await Promise.all([
    state || getSyncState(),
    typeof hasNew === "boolean" ? hasNew : UpdateNotice.isPending(),
  ]);
  const origin = safeOrigin(url);
  // 非 http(s) 页面（chrome://、about: 等）按全局开关判断即可
  const disabled = isOriginDisabledBy(syncState, origin);
  try {
    if (disabled) {
      const disabledIcon = await getDisabledIcon();
      await callAction("setIcon", { tabId, imageData: disabledIcon });
    } else {
      await callAction("setIcon", { tabId, path: COLOR_ICON_PATH });
    }
    // 更新提示优先于 off 角标，保证新版本提示一定能被看到
    if (pending) {
      await setBadge(tabId, "new", NEW_BADGE_COLOR);
    } else if (disabled) {
      await setBadge(tabId, "off", OFF_BADGE_COLOR);
    } else {
      await setBadge(tabId, "");
    }
  } catch (e) {
    // 灰度图标生成失败等，忽略
  }
}

async function refreshAllTabIcons() {
  const [state, hasNew] = await Promise.all([
    getSyncState(),
    UpdateNotice.isPending(),
  ]);
  const tabs = await chrome.tabs.query({});
  await Promise.all(
    tabs.map((tab) => updateActionIcon(tab.id, tab.url, state, hasNew))
  );
}

/**
 * origin 转 match pattern 用于 excludeMatches
 * 注意：match pattern 不支持端口，带非默认端口的 origin 会落空
 * 这是 Chrome 的限制，无解，需向用户说明
 */
function originToMatchPattern(origin) {
  try {
    const url = new URL(origin);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return `${url.protocol}//${url.hostname}/*`;
  } catch (e) {
    return null;
  }
}

async function buildExcludeMatches(state) {
  const whitelist = (state || (await getSyncState())).whitelist;
  return Object.keys(whitelist)
    .filter((origin) => whitelist[origin])
    .map(originToMatchPattern)
    .filter(Boolean);
}

async function registerBypassScript() {
  const excludeMatches = await buildExcludeMatches();
  const config = {
    id: BYPASS_SCRIPT_ID,
    matches: ["<all_urls>"],
    // 始终传入完整数组，避免 updateContentScripts 保留旧 excludeMatches 导致站点解除禁用后仍被排除
    excludeMatches,
    allFrames: true,
    js: ["bypass.js"],
    runAt: "document_start",
    world: "MAIN",
  };

  try {
    const existing = await chrome.scripting.getRegisteredContentScripts({
      ids: [BYPASS_SCRIPT_ID],
    });
    if (existing && existing.length) {
      await chrome.scripting.updateContentScripts([config]);
    } else {
      await chrome.scripting.registerContentScripts([config]);
    }
  } catch (e) {
    // 兜底
    try {
      await chrome.scripting.registerContentScripts([config]);
    } catch (e2) {}
  }
}

async function unregisterBypassScript() {
  try {
    await chrome.scripting.unregisterContentScripts({ ids: [BYPASS_SCRIPT_ID] });
  } catch (e) {
    // 未注册，忽略
  }
}

async function syncBypassScript() {
  const { pluginEnabled } = await getSyncState();
  if (pluginEnabled === "off") {
    await unregisterBypassScript();
  } else {
    await registerBypassScript();
  }
}

/**
 * 强力粘贴：默认关闭，仅在设置里开启、且当前站点未被整体禁用时才注册
 */
async function registerBypassPasteScript(state) {
  const excludeMatches = await buildExcludeMatches(state);
  const config = {
    id: BYPASS_PASTE_SCRIPT_ID,
    matches: ["<all_urls>"],
    excludeMatches,
    allFrames: true,
    js: ["bypass-paste.js"],
    runAt: "document_start",
    world: "MAIN",
  };

  try {
    const existing = await chrome.scripting.getRegisteredContentScripts({
      ids: [BYPASS_PASTE_SCRIPT_ID],
    });
    if (existing && existing.length) {
      await chrome.scripting.updateContentScripts([config]);
    } else {
      await chrome.scripting.registerContentScripts([config]);
    }
  } catch (e) {
    try {
      await chrome.scripting.registerContentScripts([config]);
    } catch (e2) {}
  }
}

async function unregisterBypassPasteScript() {
  try {
    await chrome.scripting.unregisterContentScripts({ ids: [BYPASS_PASTE_SCRIPT_ID] });
  } catch (e) {
    // 未注册，忽略
  }
}

async function syncBypassPasteScript() {
  const state = await getSyncState();
  if (state.pluginEnabled === "off" || !state.forcePaste) {
    await unregisterBypassPasteScript();
  } else {
    await registerBypassPasteScript(state);
  }
}

function createMenuIdempotent(id, title) {
  return new Promise((resolve) => {
    chrome.contextMenus.create({ id, title, contexts: ["all"] }, () => {
      if (!chrome.runtime.lastError) return resolve();
      // 已存在：更新标题（语言可能已切换）
      chrome.contextMenus.update(id, { title }, () => {
        void chrome.runtime.lastError;
        resolve();
      });
    });
  });
}

function removeMenuIfExists(id) {
  return new Promise((resolve) => {
    chrome.contextMenus.remove(id, () => {
      void chrome.runtime.lastError;
      resolve();
    });
  });
}

/**
 * 幂等地确保右键菜单与当前配置一致
 *   - 不使用 removeAll：避免在用户右键瞬间菜单被清空再重建，造成菜单闪烁/消失
 *   - 旧版本 ID（auto_copy/disable_copy）做一次清理，防止残留
 */
async function ensureContextMenus() {
  await i18nReady;
  const { contextMenu } = await chrome.storage.sync.get(["contextMenu"]);
  const enabled = contextMenu === "on" || contextMenu === undefined;

  // 清理历史遗留的旧菜单 ID
  await removeMenuIfExists("auto_copy");
  await removeMenuIfExists("disable_copy");

  if (!enabled) {
    await removeMenuIfExists("site_enable");
    await removeMenuIfExists("site_disable");
    return;
  }
  await createMenuIdempotent("site_enable", i18n("site_enable"));
  await createMenuIdempotent("site_disable", i18n("site_disable"));
}

// 监听插件开关 / 白名单 / 菜单开关 / 强力粘贴开关变化，实时同步 bypass.js、bypass-paste.js、菜单与图标
chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area === "local") {
    if (UpdateNotice.STORAGE_KEY in changes) await refreshAllTabIcons();
    return;
  }
  if (area !== "sync") return;
  if ("contextMenu" in changes) {
    await ensureContextMenus();
  }
  if ("forcePaste" in changes) {
    await syncBypassPasteScript();
  }
  const touched = "pluginEnabled" in changes || "whitelist" in changes;
  if (!touched) return;
  if ("pluginEnabled" in changes) {
    if (changes.pluginEnabled.newValue === "off") {
      await unregisterBypassScript();
    } else {
      await registerBypassScript();
    }
  } else {
    // 白名单变化（pluginEnabled 不变）
    await registerBypassScript();
  }
  await syncBypassPasteScript();
  await refreshAllTabIcons();
});

// service worker 启动时同步一次（每次唤醒都跑，幂等的菜单创建保证菜单不丢）
async function migrateShortcutDefaults() {
  try {
    const config = await chrome.storage.sync.get([
      "dragSelectCopyKey",
      "elementScreenshotKey",
      "shortcutDefaultsVersion",
    ]);
    const migration = ShortcutUtils.migrateLegacyShortcutDefaults(config);
    if (Object.keys(migration.updates).length) {
      await chrome.storage.sync.set(migration.updates);
    }
  } catch (e) {}
}

migrateShortcutDefaults();
syncBypassScript();
syncBypassPasteScript();
refreshAllTabIcons();
ensureContextMenus();

chrome.runtime.onInstalled.addListener(async (details) => {
  if (details && details.reason === "update") {
    await UpdateNotice.markPending();
  }
  await migrateShortcutDefaults();
  await syncBypassScript();
  await syncBypassPasteScript();
  await ensureContextMenus();
  await refreshAllTabIcons();
});

chrome.runtime.onStartup.addListener(async () => {
  await migrateShortcutDefaults();
  await syncBypassScript();
  await syncBypassPasteScript();
  await ensureContextMenus();
  await refreshAllTabIcons();
});

chrome.contextMenus.onClicked.addListener(async ({ menuItemId, pageUrl }) => {
  const origin = safeOrigin(pageUrl);
  if (!origin) return;
  const { whitelist } = await getSyncState();

  if (menuItemId === "site_enable") {
    // 从白名单移除该 origin
    delete whitelist[origin];
    await chrome.storage.sync.set({ whitelist });
  } else if (menuItemId === "site_disable") {
    whitelist[origin] = true;
    await chrome.storage.sync.set({ whitelist });
  }
});

// 划选复制：由 background 代取图片，绕过页面跨域限制
// 元素截图复制：由 background 调用 captureVisibleTab 截取当前标签页可视区域
const captureRateLimiter = CaptureRateLimit.createRateLimiter();
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || sender.id !== chrome.runtime.id) return;
  if (message.type === "captureVisibleTab") {
    (async () => {
      let slot = null;
      try {
        if (!sender.tab || typeof sender.tab.windowId !== "number") throw new Error("no tab");
        slot = captureRateLimiter.tryAcquire();
        if (!slot) {
          sendResponse({ ok: false, reason: "rate-limit" });
          return;
        }
        const dataUrl = await chrome.tabs.captureVisibleTab(sender.tab.windowId, { format: "png" });
        sendResponse({ ok: true, dataUrl });
      } catch (e) {
        // 失败调用不占用限流额度
        if (slot) captureRateLimiter.release(slot);
        const message = e && e.message ? e.message : String(e || "");
        const rateLimited = /MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND/.test(message);
        sendResponse({ ok: false, reason: rateLimited ? "rate-limit" : "capture-failed", error: message });
      }
    })();
    return true;
  }
  if (message.type === "writeImageToClipboard") {
    (async () => {
      try {
        sendResponse(await OffscreenClipboard.writeImageWithFallback(message.dataUrl));
      } catch (e) {
        sendResponse({ ok: false, reason: e && e.message ? e.message : String(e || "") });
      }
    })();
    return true;
  }
  if (message.type !== "fetchImage") return;
  (async () => {
    try {
      const response = await fetch(message.url);
      if (!response.ok) throw new Error("HTTP " + response.status);
      const blob = await response.blob();
      const buffer = await blob.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      let binary = "";
      const CHUNK = 0x8000;
      for (let i = 0; i < bytes.length; i += CHUNK) {
        binary += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
      }
      sendResponse({ ok: true, contentType: blob.type || "image/png", base64: btoa(binary) });
    } catch (e) {
      sendResponse({ ok: false });
    }
  })();
  return true;
});

// 快捷键唤起页面内的历史面板，由持有焦点的 frame 自行响应
chrome.commands.onCommand.addListener(async (command, tab) => {
  if (command !== "toggle-history-panel") return;
  const targetTab =
    tab || (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
  if (!targetTab || typeof targetTab.id !== "number") return;
  try {
    await chrome.tabs.sendMessage(targetTab.id, { type: "toggleHistoryPanel" });
  } catch (e) {
    // 只有页面没有 content script（chrome:// 页面、插件安装前已打开的页面）时才退回打开 popup；
    // 其他错误（如没有 frame 响应）下面板可能已打开，打开 popup 会抢走焦点把面板关掉
    if (!/Receiving end does not exist/i.test(String(e && e.message))) return;
    try {
      await chrome.action.openPopup();
    } catch (e2) {}
  }
});

// tab 激活时刷新当前 tab 的图标
chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  try {
    const tab = await chrome.tabs.get(tabId);
    await updateActionIcon(tabId, tab.url);
  } catch (e) {}
});

// 地址栏跳转或页面加载触发图标刷新
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.url || changeInfo.status === "loading") {
    updateActionIcon(tabId, tab.url);
  }
});
