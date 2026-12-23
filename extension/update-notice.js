/**
 * 新版本提示：扩展更新后在工具栏图标上显示 "new" 角标，
 * 用户点击图标打开 popup 后清除
 */
const UpdateNotice = (() => {
  const STORAGE_KEY = "pendingUpdateVersion";

  function currentVersion() {
    return chrome.runtime.getManifest().version;
  }

  async function markPending() {
    await chrome.storage.local.set({ [STORAGE_KEY]: currentVersion() });
  }

  async function isPending() {
    try {
      const data = await chrome.storage.local.get([STORAGE_KEY]);
      return !!data[STORAGE_KEY] && data[STORAGE_KEY] === currentVersion();
    } catch (e) {
      return false;
    }
  }

  async function clear() {
    try {
      await chrome.storage.local.remove(STORAGE_KEY);
    } catch (e) {}
  }

  /**
   * 存在更新提示时清除标记并打开本地更新内容页，返回是否已处理
   * 由 popup 启动时调用
   */
  async function openOnPending(page) {
    if (!(await isPending())) return false;
    await clear();
    chrome.tabs.create(
      { url: chrome.runtime.getURL(page) },
      () => void chrome.runtime.lastError
    );
    window.close();
    return true;
  }

  return { STORAGE_KEY, markPending, isPending, clear, openOnPending };
})();

if (typeof module !== "undefined" && module.exports) {
  module.exports = UpdateNotice;
}
