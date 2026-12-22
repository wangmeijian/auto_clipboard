/**
 * captureVisibleTab 限流器：Chrome 限制每秒最多调用 2 次，这里自行记录时间窗口
 * 由 background.js 通过 importScripts 加载
 */
const CaptureRateLimit = (() => {
  function createRateLimiter({ maxCalls = 2, windowMs = 1000, now = () => Date.now() } = {}) {
    const slots = [];

    function prune(t) {
      while (slots.length && t - slots[0].at >= windowMs) slots.shift();
    }

    return {
      /**
       * @desc 尝试占用一个调用额度，成功返回令牌，限流时返回 null
       */
      tryAcquire() {
        const at = now();
        prune(at);
        if (slots.length >= maxCalls) return null;
        const token = { at };
        slots.push(token);
        return token;
      },
      /**
       * @desc 调用失败时归还额度，避免失败请求占用窗口
       */
      release(token) {
        const index = slots.indexOf(token);
        if (index !== -1) slots.splice(index, 1);
      },
    };
  }

  return { createRateLimiter };
})();

if (typeof globalThis !== "undefined") globalThis.CaptureRateLimit = CaptureRateLimit;

if (typeof module !== "undefined" && module.exports) {
  module.exports = CaptureRateLimit;
}
