/**
 * 通过 chrome.offscreen 文档写入图片到剪贴板
 *   页面失焦（如 Windows 松开 Alt 后焦点移到浏览器菜单）时页面内 Clipboard API 会失败，
 *   离屏文档不依赖页面焦点，可作为兜底
 */
const OffscreenClipboard = (() => {
  const DOCUMENT_PATH = "offscreen.html";
  const OFFSCREEN_TARGET = "offscreen";
  let creating = null;

  function errorMessage(error) {
    return error && error.message ? error.message : String(error || "");
  }

  async function hasDocument(chromeApi) {
    if (!chromeApi || !chromeApi.runtime || typeof chromeApi.runtime.getContexts !== "function") return false;
    try {
      const contexts = await chromeApi.runtime.getContexts({
        contextTypes: ["OFFSCREEN_DOCUMENT"],
        documentUrls: [chromeApi.runtime.getURL(DOCUMENT_PATH)],
      });
      return Array.isArray(contexts) && contexts.length > 0;
    } catch (error) {
      return false;
    }
  }

  async function ensureDocument(chromeApi) {
    if (!chromeApi || !chromeApi.offscreen || typeof chromeApi.offscreen.createDocument !== "function") {
      throw new Error("unsupported");
    }
    if (await hasDocument(chromeApi)) return;
    if (!creating) {
      creating = (async () => {
        try {
          await chromeApi.offscreen.createDocument({
            url: DOCUMENT_PATH,
            reasons: ["CLIPBOARD"],
            justification: "Write captured image to the clipboard when the page is not focused",
          });
        } catch (error) {
          // 并发创建时已有文档存在，直接复用
          if (!/single offscreen document/i.test(errorMessage(error))) throw error;
        }
      })().finally(() => {
        creating = null;
      });
    }
    await creating;
  }

  async function writeImage(dataUrl, chromeApi = typeof chrome !== "undefined" ? chrome : null) {
    if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:image/")) {
      return { ok: false, reason: "invalid image" };
    }
    if (!chromeApi || !chromeApi.offscreen) return { ok: false, reason: "unsupported" };
    try {
      await ensureDocument(chromeApi);
    } catch (error) {
      return { ok: false, reason: errorMessage(error) };
    }
    try {
      const result = await chromeApi.runtime.sendMessage({
        target: OFFSCREEN_TARGET,
        type: "writeImage",
        dataUrl,
      });
      if (result && typeof result === "object") return result;
      return { ok: false, reason: "no response" };
    } catch (error) {
      return { ok: false, reason: errorMessage(error) };
    }
  }

  // Chrome 157+ 允许带 clipboardWrite 权限的 service worker 直接写剪贴板
  async function writeImageDirect(dataUrl, navigatorApi = typeof navigator !== "undefined" ? navigator : null) {
    if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:image/")) {
      return { ok: false, reason: "invalid image" };
    }
    if (
      !navigatorApi ||
      !navigatorApi.clipboard ||
      typeof navigatorApi.clipboard.write !== "function" ||
      typeof ClipboardItem === "undefined"
    ) {
      return { ok: false, reason: "unsupported" };
    }
    try {
      const response = await fetch(dataUrl);
      const blob = await response.blob();
      const pngBlob = blob.type === "image/png" ? blob : new Blob([blob], { type: "image/png" });
      await navigatorApi.clipboard.write([new ClipboardItem({ "image/png": pngBlob })]);
      return { ok: true };
    } catch (error) {
      return { ok: false, reason: errorMessage(error) };
    }
  }

  async function writeImageWithFallback(
    dataUrl,
    chromeApi = typeof chrome !== "undefined" ? chrome : null,
    navigatorApi = typeof navigator !== "undefined" ? navigator : null
  ) {
    if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:image/")) {
      return { ok: false, reason: "invalid image" };
    }
    const direct = await writeImageDirect(dataUrl, navigatorApi);
    if (direct.ok) return direct;
    const offscreen = await writeImage(dataUrl, chromeApi);
    if (offscreen.ok) return offscreen;
    if (direct.reason === "unsupported" && offscreen.reason === "unsupported") {
      return { ok: false, reason: "unsupported" };
    }
    const directReason = direct.reason || "unknown";
    const offscreenReason = offscreen.reason || "unknown";
    return { ok: false, reason: `service-worker: ${directReason}; offscreen: ${offscreenReason}` };
  }

  return { DOCUMENT_PATH, OFFSCREEN_TARGET, writeImage, writeImageDirect, writeImageWithFallback };
})();

if (typeof module !== "undefined" && module.exports) module.exports = OffscreenClipboard;
