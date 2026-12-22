const test = require("node:test");
const assert = require("node:assert/strict");
const CaptureRateLimit = require("../extension/capture-rate-limit.js");

const { createRateLimiter } = CaptureRateLimit;

test("createRateLimiter：每秒最多放行 2 次，窗口过后释放额度", () => {
  let now = 1000;
  const limiter = createRateLimiter({ now: () => now });
  assert.ok(limiter.tryAcquire());
  assert.ok(limiter.tryAcquire());
  assert.equal(limiter.tryAcquire(), null);

  // 不足 1 秒仍限流
  now = 1999;
  assert.equal(limiter.tryAcquire(), null);

  // 满 1 秒后最早的两条同时滑出窗口，可再放行两次
  now = 2000;
  assert.ok(limiter.tryAcquire());
  assert.ok(limiter.tryAcquire());
  assert.equal(limiter.tryAcquire(), null);
});

test("createRateLimiter：release 归还失败调用的额度，不影响其他调用", () => {
  let now = 1000;
  const limiter = createRateLimiter({ now: () => now });
  const first = limiter.tryAcquire();
  const second = limiter.tryAcquire();
  assert.equal(limiter.tryAcquire(), null);

  // 第二次调用失败，归还额度后可以再获取一次
  limiter.release(second);
  const third = limiter.tryAcquire();
  assert.ok(third);
  assert.equal(limiter.tryAcquire(), null);

  // 重复 release 不会误删其他令牌
  limiter.release(second);
  assert.equal(limiter.tryAcquire(), null);
  limiter.release(first);
  assert.ok(limiter.tryAcquire());
});

test("createRateLimiter：自定义窗口与上限", () => {
  let now = 0;
  const limiter = createRateLimiter({ maxCalls: 1, windowMs: 500, now: () => now });
  assert.ok(limiter.tryAcquire());
  assert.equal(limiter.tryAcquire(), null);
  now = 500;
  assert.ok(limiter.tryAcquire());
});
