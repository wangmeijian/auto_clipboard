/**
 * 离屏文档：接收 background 转发的图片并写入剪贴板
 *   不依赖页面焦点，用于页面失焦或非安全上下文时的兜底写入
 */
const OFFSCREEN_TARGET = "offscreen";
const WRITE_RETRY_LIMIT = 3;
let writeQueue = Promise.resolve();

function errorMessage(error) {
  return error && error.message ? error.message : String(error || "");
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function dataUrlToBlob(dataUrl) {
  const response = await fetch(dataUrl);
  return response.blob();
}

async function writeImage(dataUrl) {
  if (
    typeof ClipboardItem === "undefined" ||
    !navigator.clipboard ||
    typeof navigator.clipboard.write !== "function"
  ) {
    return { ok: false, reason: "unsupported" };
  }
  let blob;
  try {
    blob = await dataUrlToBlob(dataUrl);
  } catch (error) {
    return { ok: false, reason: errorMessage(error) };
  }
  if (blob.type !== "image/png") {
    blob = new Blob([blob], { type: "image/png" });
  }
  let lastError = null;
  for (let attempt = 0; attempt < WRITE_RETRY_LIMIT; attempt++) {
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      return { ok: true };
    } catch (error) {
      lastError = error;
      if (attempt < WRITE_RETRY_LIMIT - 1) await delay(100 * (attempt + 1));
    }
  }
  return { ok: false, reason: errorMessage(lastError) };
}

function enqueueWrite(dataUrl) {
  const task = writeQueue.then(() => writeImage(dataUrl));
  writeQueue = task.catch(() => {});
  return task;
}

if (typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.onMessage) {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message || message.target !== OFFSCREEN_TARGET || message.type !== "writeImage") return;
    if (sender && sender.id && sender.id !== chrome.runtime.id) return;
    enqueueWrite(message.dataUrl).then(sendResponse);
    return true;
  });
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { writeImage, dataUrlToBlob, enqueueWrite };
}
