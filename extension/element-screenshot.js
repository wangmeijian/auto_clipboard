/**
 * 元素截图复制：鼠标悬停在元素上，单独按住快捷键高亮当前元素，松开后截图并复制到剪切板
 * 依赖 DOM API，由 content-script.js 创建并控制启停
 */
const ElementScreenshot = (() => {
  const utils =
    (typeof globalThis !== "undefined" && globalThis.ShortcutUtils) ||
    (typeof module !== "undefined" && module.require ? module.require("./shortcut-utils.js") : null);
  const { KEYS, HIGHLIGHT_COLOR } = utils;

  function normalizeColor(color) {
    return utils.normalizeColor(color);
  }

  function hexToRgba(color, alpha) {
    return utils.hexToRgba(color, alpha);
  }

  function isAllowedKey(key, nav) {
    if (!KEYS.includes(key)) return false;
    if (utils.isWindowsPlatform(nav) && key === "Alt") return false;
    return true;
  }

  function normalizeKey(key, nav) {
    return isAllowedKey(key, nav) ? key : utils.defaultElementScreenshotKey(nav);
  }

  /**
   * @desc 计算当前 frame 相对顶层视口的偏移与可见裁剪区域
   *   裁剪区域取顶层视口与各层 iframe 内容区的交集（顶层视口坐标）
   *   跨域 iframe 拿不到祖先偏移，返回 null（该 frame 内不启用截图）
   */
  function getTopFrameMetrics(win) {
    if (!win || !win.top) return null;
    try {
      const top = win.top;
      const frames = [];
      let current = win;
      while (current !== top) {
        const frame = current.frameElement;
        if (!frame) return null;
        frames.push(frame);
        current = current.parent;
      }
      let offsetX = 0;
      let offsetY = 0;
      let clip = { left: 0, top: 0, width: top.innerWidth, height: top.innerHeight };
      // 从最外层 iframe 向内累加偏移，并逐层收紧可见裁剪区域
      for (let i = frames.length - 1; i >= 0; i--) {
        const frame = frames[i];
        const rect = frame.getBoundingClientRect();
        const frameLeft = offsetX + rect.left + (frame.clientLeft || 0);
        const frameTop = offsetY + rect.top + (frame.clientTop || 0);
        offsetX = frameLeft;
        offsetY = frameTop;
        clip = intersectRect(clip, {
          left: frameLeft,
          top: frameTop,
          width: frame.clientWidth,
          height: frame.clientHeight,
        }) || { left: 0, top: 0, width: 0, height: 0 };
      }
      return {
        offsetX,
        offsetY,
        viewport: { width: top.innerWidth, height: top.innerHeight },
        clip,
        dpr: top.devicePixelRatio || 1,
      };
    } catch (e) {
      return null;
    }
  }

  function isFrameSupported(win) {
    return getTopFrameMetrics(win) !== null;
  }

  function intersectRect(a, b) {
    if (!a || !b) return null;
    const left = Math.max(a.left || 0, b.left || 0);
    const top = Math.max(a.top || 0, b.top || 0);
    const right = Math.min((a.left || 0) + a.width, (b.left || 0) + b.width);
    const bottom = Math.min((a.top || 0) + a.height, (b.top || 0) + b.height);
    if (!(right > left) || !(bottom > top)) return null;
    return { left, top, width: right - left, height: bottom - top };
  }

  // 事件上只按下了配置的这一个修饰键，没有其他修饰键
  function isOnlyModifier(e, key) {
    return utils.isOnlyModifier(e, key);
  }

  // 事件上只按下了配置键 + Shift
  function isKeyWithShift(e, key) {
    if (key === "Shift") return false;
    return (
      Boolean(e.shiftKey) &&
      Boolean(e.ctrlKey) === (key === "Control") &&
      Boolean(e.altKey) === (key === "Alt") &&
      Boolean(e.metaKey) === (key === "Meta")
    );
  }

  function isAdjacentSibling(a, b) {
    if (!a || !b || !a.parentElement || a.parentElement !== b.parentElement) return false;
    return a.previousElementSibling === b || a.nextElementSibling === b;
  }

  // 返回 element 自身或祖先中，直接子级为 parent 的那个节点
  function ancestorChildOf(element, parent) {
    let node = element;
    while (node && node.parentElement) {
      if (node.parentElement === parent) return node;
      node = node.parentElement;
    }
    return null;
  }

  function computeUnionRect(elements) {
    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;
    (elements || []).forEach((el) => {
      if (!el || typeof el.getBoundingClientRect !== "function") return;
      const r = el.getBoundingClientRect();
      if (!r) return;
      left = Math.min(left, r.left);
      top = Math.min(top, r.top);
      right = Math.max(right, r.left + r.width);
      bottom = Math.max(bottom, r.top + r.height);
    });
    if (!isFinite(left)) return { left: 0, top: 0, width: 0, height: 0 };
    return { left, top, width: right - left, height: bottom - top };
  }

  /**
   * @desc 计算需要滚动到的位置，使 [docStart, docStart + size] 完整经过视口
   * @arg {number} docStart 元素在文档滚动方向上的起点
   * @arg {number} size 元素在滚动方向上的尺寸
   * @arg {number} frameSize 视口在滚动方向上的尺寸
   * @arg {number} maxScroll 最大可滚动距离
   * @arg {number} [currentScroll] 当前滚动位置，元素已在视口内时尽量不滚动
   * @returns {number[]}
   */
  function computeScrollPositions(docStart, size, frameSize, maxScroll, currentScroll) {
    if (!(size > 0) || !(frameSize > 0)) return [];
    const limit = Math.max(0, maxScroll || 0);
    const start = Math.max(0, Math.min(docStart, limit));
    if (size <= frameSize) {
      if (typeof currentScroll === "number") {
        // 能完整显示元素的滚动区间：[end - frameSize, docStart]
        const minStart = Math.max(0, Math.min(docStart + size - frameSize, limit));
        const maxStart = Math.max(0, Math.min(docStart, limit));
        if (minStart <= maxStart) {
          return [Math.max(minStart, Math.min(currentScroll, maxStart))];
        }
      }
      return [start];
    }
    const positions = [start];
    const end = docStart + size;
    let current = start;
    while (current + frameSize < end && current < limit) {
      const next = Math.min(current + frameSize, limit);
      if (next === current) break;
      current = next;
      positions.push(current);
    }
    return positions;
  }

  /**
   * @desc 计算元素在截图中的裁剪区域，超出可见区域部分裁掉，按设备像素比换算
   * @arg {{left:number,top:number,width:number,height:number}} rect 元素视口坐标
   * @arg {{left?:number,top?:number,width:number,height:number}} viewport 可见区域
   * @arg {number} dpr 设备像素比
   * @arg {{width:number,height:number}} [imageSize] 截图实际尺寸，用于再次裁剪
   * @returns {{sx:number,sy:number,sw:number,sh:number}|null}
   */
  function computeCrop(rect, viewport, dpr, imageSize) {
    if (!rect || !viewport || !dpr) return null;
    const vpLeft = viewport.left || 0;
    const vpTop = viewport.top || 0;
    const left = Math.max(vpLeft, rect.left);
    const top = Math.max(vpTop, rect.top);
    const right = Math.min(vpLeft + viewport.width, rect.left + rect.width);
    const bottom = Math.min(vpTop + viewport.height, rect.top + rect.height);
    if (!(right > left) || !(bottom > top)) return null;
    let sx = Math.round(left * dpr);
    let sy = Math.round(top * dpr);
    let ex = Math.round(right * dpr);
    let ey = Math.round(bottom * dpr);
    if (imageSize) {
      sx = Math.max(0, Math.min(sx, imageSize.width));
      sy = Math.max(0, Math.min(sy, imageSize.height));
      ex = Math.max(0, Math.min(ex, imageSize.width));
      ey = Math.max(0, Math.min(ey, imageSize.height));
    }
    const sw = ex - sx;
    const sh = ey - sy;
    if (!(sw > 0) || !(sh > 0)) return null;
    return { sx, sy, sw, sh };
  }

  /**
   * @desc 计算裁剪片段在整张元素画布中的绘制起点
   *   元素被视口/容器裁掉左侧或顶部时，片段在画布内需要保留对应偏移
   */
  function computeDestOffset(crop, rect, dpr) {
    return {
      x: Math.round(crop.sx - rect.left * dpr),
      y: Math.round(crop.sy - rect.top * dpr),
    };
  }

  // Chrome Canvas 最大边长与最大面积限制，超出时需等比缩小
  const MAX_CANVAS_DIMENSION = 32767;
  const MAX_CANVAS_AREA = 268435456;

  function computeCanvasScale(pixelWidth, pixelHeight) {
    if (!(pixelWidth > 0) || !(pixelHeight > 0)) return 1;
    const scale = Math.min(
      1,
      MAX_CANVAS_DIMENSION / pixelWidth,
      MAX_CANVAS_DIMENSION / pixelHeight,
      Math.sqrt(MAX_CANVAS_AREA / (pixelWidth * pixelHeight))
    );
    return scale > 0 ? scale : 1;
  }

  class ElementScreenshot {
    /**
     * @arg {object} options
     * @arg {() => boolean} options.isActive 当前页面是否允许该功能
     * @arg {(element: Element) => void} options.onCapture 松开快捷键后截图该元素
     */
    constructor({ isActive, onCapture }) {
      this.isActive = isActive;
      this.onCapture = onCapture;
      this.enabled = false;
      this.key = normalizeKey();
      this.color = HIGHLIGHT_COLOR;
      this.pressed = new Set();
      this.session = null;
      this.pointer = null;
      this.highlightBox = new utils.HighlightBox("data-ac-screenshot-highlight");
      this._handledKeyup = null;
      this._suppressedKeys = new Set();
      this._shiftDown = false;

      this._onKeyDown = this._onKeyDown.bind(this);
      this._onKeyUp = this._onKeyUp.bind(this);
      this._onMouseMove = this._onMouseMove.bind(this);
      this._onBlur = this._onBlur.bind(this);

      document.addEventListener("keydown", this._onKeyDown, true);
      document.addEventListener("keyup", this._onKeyUp, true);
      document.addEventListener("mousemove", this._onMouseMove, true);
      window.addEventListener("blur", this._onBlur);
    }

    setConfig({ enabled, key, color } = {}) {
      this.enabled = enabled === true;
      this.key = normalizeKey(key);
      if (color !== undefined) {
        this.color = normalizeColor(color);
        this.highlightBox.setColor(this.color);
      }
      if (!this.enabled) this.cancel();
    }

    /**
     * @desc 判断 keyup 事件是否已被本功能消费，避免触发原有的按键自动复制
     */
    isHandledEvent(event) {
      if (this._handledKeyup === event) {
        this._handledKeyup = null;
        return true;
      }
      if (event && this._suppressedKeys.delete(event.key)) return true;
      return false;
    }

    cancel() {
      if (this.session && this.session.group) {
        if (this._shiftDown) this._suppressedKeys.add("Shift");
        if (this.key === "Control" || this.key === "Meta") this._suppressedKeys.add(this.key);
      }
      this.session = null;
      this._hideHighlight();
    }

    isSelecting() {
      return this.session !== null;
    }

    _onKeyDown(e) {
      if (e.repeat) return;
      const code = e.code || e.key;
      if (code) this.pressed.add(code);
      if (e.key === "Shift") this._shiftDown = true;
      if (!this.enabled || !this.isActive()) return;
      if (this.session) {
        if (!this.session.group && this.key !== "Shift" && e.key === "Shift" && isKeyWithShift(e, this.key)) {
          // 按住单个快捷键后再按 Shift，切换为兄弟元素累积模式
          this.session.group = true;
          this.session.elements = this.session.element ? [this.session.element] : [];
          return;
        }
        // 按住快捷键期间又按下了其他键，本次操作作废
        if (e.key !== this.key) this.cancel();
        return;
      }
      if (e.key !== this.key) return;
      const group = isKeyWithShift(e, this.key);
      const single = isOnlyModifier(e, this.key);
      if (!group && !single) return;
      if (this.pressed.size !== (group ? 2 : 1)) return;
      if (!this.pointer) return;
      this._suppressedKeys.clear();
      // 先进入待激活状态，鼠标移动后才高亮元素，避免误触
      this.session = {
        pending: true,
        group,
        startX: this.pointer.x,
        startY: this.pointer.y,
        element: null,
        elements: [],
      };
    }

    _onKeyUp(e) {
      const code = e.code || e.key;
      if (code) this.pressed.delete(code);
      if (e.key === "Shift") this._shiftDown = false;
      if (!this.session) return;
      const isKey = e.key === this.key;
      const isGroupShift = this.session.group && e.key === "Shift";
      if (!isKey && !isGroupShift) return;
      this._handledKeyup = e;
      const session = this.session;
      this.session = null;
      this._hideHighlight();
      if (session.group) {
        // 先松开的修饰键消费掉本次事件，另一个键后续松开也不能再触发自动复制
        if (isGroupShift) {
          if (this.key !== "Shift") this._suppressedKeys.add(this.key);
        } else {
          this._suppressedKeys.add("Shift");
        }
        if (!session.pending && session.elements.length) this.onCapture(session.elements.slice());
        return;
      }
      if (session.pending) return;
      if (session.element) this.onCapture(session.element);
    }

    _onBlur() {
      this.pressed.clear();
      this._shiftDown = false;
      this.cancel();
      this._suppressedKeys.clear();
    }

    _onMouseMove(e) {
      this.pointer = { x: e.clientX, y: e.clientY };
      if (!this.session) return;
      if (!this.enabled || !this.isActive()) {
        this.cancel();
        return;
      }
      if (this.session.pending) {
        if (e.clientX === this.session.startX && e.clientY === this.session.startY) return;
        this.session.pending = false;
        if (this.session.group && !this.session.elements.length) {
          const startEl = document.elementFromPoint(this.session.startX, this.session.startY);
          if (startEl) this.session.elements.push(startEl);
        }
      }
      const el = document.elementFromPoint(e.clientX, e.clientY);
      if (this.session.group) {
        this._updateGroupElements(el);
        if (this.session.elements.length) this.highlightBox.showRect(computeUnionRect(this.session.elements));
        return;
      }
      if (!el || el === this.session.element) return;
      this.session.element = el;
      this.highlightBox.show(el);
    }

    _updateGroupElements(el) {
      if (!el) return;
      const elements = this.session.elements;
      if (!elements.length) {
        elements.push(el);
        return;
      }
      const first = elements[0];
      const last = elements[elements.length - 1];
      const parent = first.parentElement;
      if (parent) {
        // 悬停在已有兄弟元素内部的子节点时，回溯到该兄弟元素本身
        const candidate = ancestorChildOf(el, parent);
        if (candidate) {
          if (elements.includes(candidate)) return;
          if (first.previousElementSibling === candidate) {
            elements.unshift(candidate);
            return;
          }
          if (last.nextElementSibling === candidate) {
            elements.push(candidate);
            return;
          }
          this.session.elements = [candidate];
          return;
        }
      }
      // 悬停元素与当前选择不在同一父级：向上寻找共同父级下的相邻兄弟
      let node = el;
      while (node && node.parentElement) {
        const ancestorParent = node.parentElement;
        const promoted = [];
        let matched = true;
        for (const item of elements) {
          const child = ancestorChildOf(item, ancestorParent);
          if (!child) {
            matched = false;
            break;
          }
          if (!promoted.includes(child)) promoted.push(child);
        }
        if (matched) {
          const promotedFirst = promoted[0];
          const promotedLast = promoted[promoted.length - 1];
          if (promotedFirst.previousElementSibling === node) {
            this.session.elements = [node, ...promoted];
          } else if (promotedLast.nextElementSibling === node) {
            this.session.elements = [...promoted, node];
          } else {
            this.session.elements = [node];
          }
          return;
        }
        node = node.parentElement;
      }
      this.session.elements = [el];
    }

    _hideHighlight() {
      this.highlightBox.hide();
    }
  }

  ElementScreenshot.KEYS = KEYS;
  ElementScreenshot.HIGHLIGHT_COLOR = HIGHLIGHT_COLOR;
  ElementScreenshot.normalizeColor = normalizeColor;
  ElementScreenshot.hexToRgba = hexToRgba;
  ElementScreenshot.normalizeKey = normalizeKey;
  ElementScreenshot.isAllowedKey = isAllowedKey;
  ElementScreenshot.computeCrop = computeCrop;
  ElementScreenshot.computeUnionRect = computeUnionRect;
  ElementScreenshot.isKeyWithShift = isKeyWithShift;
  ElementScreenshot.isAdjacentSibling = isAdjacentSibling;
  ElementScreenshot.ancestorChildOf = ancestorChildOf;
  ElementScreenshot.computeDestOffset = computeDestOffset;
  ElementScreenshot.computeCanvasScale = computeCanvasScale;
  ElementScreenshot.computeScrollPositions = computeScrollPositions;
  ElementScreenshot.getTopFrameMetrics = getTopFrameMetrics;
  ElementScreenshot.isFrameSupported = isFrameSupported;
  ElementScreenshot.intersectRect = intersectRect;
  return ElementScreenshot;
})();

// 显式挂到全局对象，确保后续脚本（content-script / popup）一定能访问到
if (typeof globalThis !== "undefined") globalThis.ElementScreenshot = ElementScreenshot;

if (typeof module !== "undefined" && module.exports) {
  module.exports = ElementScreenshot;
}
