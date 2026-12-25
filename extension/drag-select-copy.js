/**
 * 划选复制：鼠标悬停在文字或图片上，按住快捷键并移动鼠标连续选中，松开按键后自动复制
 * 依赖 DOM API，由 content-script.js 创建并控制启停
 */
const DragSelectCopy = (() => {
  const utils =
    (typeof globalThis !== "undefined" && globalThis.ShortcutUtils) ||
    (typeof module !== "undefined" && module.require ? module.require("./shortcut-utils.js") : null);
  const { KEYS, HIGHLIGHT_COLOR } = utils;

  function normalizeKey(key, nav) {
    return utils.normalizeKey(key, utils.defaultDragSelectCopyKey(nav));
  }

  const normalizeColor = utils.normalizeColor;
  const hexToRgba = utils.hexToRgba;

  function isWordChar(ch) {
    if (!ch) return false;
    if (/[A-Za-z0-9_À-ɏ]/.test(ch)) return true;
    return /[぀-ヿ㐀-䶿一-鿿가-힯]/.test(ch);
  }

  // 小数点位于两个数字之间时视为数字串的一部分（如 3.14）
  function isWordBoundaryChar(text, index, ch) {
    if (ch !== ".") return false;
    return /\d/.test(text[index - 1] || "") && /\d/.test(text[index + 1] || "");
  }

  /**
   * @desc 计算光标所在「词」的范围：英文/数字按单词（含小数），CJK 按连续汉字/假名
   */
  function expandWord(text, offset) {
    if (!text) return { start: 0, end: 0 };
    let index = Math.min(offset, text.length - 1);
    if (
      !isWordChar(text[index]) &&
      !isWordBoundaryChar(text, index, text[index]) &&
      offset > 0 &&
      (isWordChar(text[offset - 1]) || isWordBoundaryChar(text, offset - 1, text[offset - 1]))
    ) {
      index = offset - 1;
    }
    if (!isWordChar(text[index])) {
      if (isWordBoundaryChar(text, index, text[index])) {
        // 落在数字中的小数点上，按数字串处理
        let start = index;
        let end = index + 1;
        while (start > 0 && (isWordChar(text[start - 1]) || isWordBoundaryChar(text, start - 1, text[start - 1]))) start -= 1;
        while (end < text.length && (isWordChar(text[end]) || isWordBoundaryChar(text, end, text[end]))) end += 1;
        return { start, end };
      }
      if (offset >= text.length) return { start: text.length - 1, end: text.length };
      return { start: offset, end: offset + 1 };
    }
    let start = index;
    let end = index + 1;
    while (start > 0 && (isWordChar(text[start - 1]) || isWordBoundaryChar(text, start - 1, text[start - 1]))) start -= 1;
    while (end < text.length && (isWordChar(text[end]) || isWordBoundaryChar(text, end, text[end]))) end += 1;
    return { start, end };
  }

  function findImage(el) {
    if (!el || !el.tagName) return null;
    if (el.tagName === "IMG") return el;
    return typeof el.closest === "function" ? el.closest("img") : null;
  }

  function isEditable(el) {
    if (!el) return false;
    if (el.tagName === "INPUT" || el.tagName === "TEXTAREA") return true;
    if (el.isContentEditable) return true;
    return typeof el.closest === "function" && !!el.closest('[contenteditable="true"]');
  }

  class DragSelectCopy {
    /**
     * @arg {object} options
     * @arg {() => boolean} options.isActive 当前页面是否允许该功能
     * @arg {() => void} options.onCopyText 松开按键后复制选中文字
     * @arg {(img: HTMLImageElement) => void} options.onCopyImage 松开按键后复制图片
     */
    constructor({ isActive, onCopyText, onCopyImage }) {
      this.isActive = isActive;
      this.onCopyText = onCopyText;
      this.onCopyImage = onCopyImage;
      this.enabled = false;
      this.key = normalizeKey();
      this.color = HIGHLIGHT_COLOR;
      this.session = null;
      this.pointer = null;
      this.highlightBox = new utils.HighlightBox("data-ac-drag-highlight");
      this._handledKeyup = null;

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
     * @desc 判断 keyup 事件是否已被划选复制消费，避免触发原有的按键自动复制
     */
    isHandledEvent(event) {
      if (this._handledKeyup === event) {
        this._handledKeyup = null;
        return true;
      }
      return false;
    }

    cancel() {
      this.session = null;
      this._hideHighlight();
    }

    isSelecting() {
      return this.session !== null;
    }

    _onKeyDown(e) {
      if (this.session) {
        // 按下其他键（如与元素截图组合的 Alt）时取消当前待激活/划选状态
        if (e.key !== this.key) this.cancel();
        return;
      }
      if (!this.enabled || !this.isActive()) return;
      if (e.key !== this.key || e.repeat) return;
      if (!utils.isOnlyModifier(e, this.key)) return;
      const active = document.activeElement;
      if (active && (active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.isContentEditable)) {
        return;
      }
      if (!this.pointer) return;
      // 先进入待激活状态，鼠标移动后才真正开始划选，避免误触
      this.session = { pending: true, startX: this.pointer.x, startY: this.pointer.y };
    }

    _onKeyUp(e) {
      if (!this.session || e.key !== this.key) return;
      this._handledKeyup = e;
      const session = this.session;
      this.session = null;
      this._hideHighlight();
      if (session.pending) return;
      if (session.type === "image") {
        if (session.image) this.onCopyImage(session.image);
      } else {
        this.onCopyText();
      }
    }

    _onBlur() {
      this.cancel();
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
        this._start(e.clientX, e.clientY);
        return;
      }
      const el = document.elementFromPoint(e.clientX, e.clientY);
      if (!el) return;

      if (this.session.type === "image") {
        const image = findImage(el);
        if (image) {
          if (image !== this.session.image) {
            this.session.image = image;
            this._showHighlight(image);
          }
          return;
        }
        if (isEditable(el)) return;
        const point = this._caretAt(e.clientX, e.clientY);
        if (!point) return;
        const word =
          point.node.nodeType === 3
            ? expandWord(point.node.data || "", point.offset)
            : { start: point.offset, end: point.offset };
        const anchor = { node: point.node, offset: word.start };
        if (!this._applySelection(anchor, { node: point.node, offset: word.end })) return;
        this._hideHighlight();
        this.session = { type: "text", anchor };
        return;
      }

      const image = findImage(el);
      if (image) {
        this._clearSelection();
        this.session = { type: "image", image };
        this._showHighlight(image);
        return;
      }
      if (isEditable(el)) return;
      const point = this._caretAt(e.clientX, e.clientY);
      if (!point) return;
      const focus = this._snapFocusToWord(this.session.anchor, point);
      this._applySelection(this.session.anchor, focus);
    }

    /**
     * @desc 把光标位置吸附到所在单词/数字串的边界，保证移动时按整词选中
     */
    _snapFocusToWord(anchor, point) {
      if (point.node.nodeType !== 3) {
        return { node: point.node, offset: point.offset };
      }
      const word = expandWord(point.node.data || "", point.offset);
      const afterAnchor = this._isPointAfter(anchor, point.node, point.offset);
      return {
        node: point.node,
        offset: afterAnchor ? word.end : word.start,
      };
    }

    _isPointAfter(anchor, node, offset) {
      try {
        const probe = document.createRange();
        probe.setStart(anchor.node, anchor.offset);
        probe.collapse(true);
        return probe.comparePoint(node, offset) >= 0;
      } catch (e) {
        return true;
      }
    }

    _start(x, y) {
      this.session = null;
      this._hideHighlight();
      const el = document.elementFromPoint(x, y);
      if (!el || isEditable(el)) return;

      const image = findImage(el);
      if (image) {
        this.session = { type: "image", image };
        this._showHighlight(image);
        return;
      }

      const point = this._caretAt(x, y);
      if (!point) return;
      let anchor = { node: point.node, offset: point.offset };
      let focus = { node: point.node, offset: point.offset };
      if (point.node.nodeType === 3) {
        const word = expandWord(point.node.data || "", point.offset);
        anchor = { node: point.node, offset: word.start };
        focus = { node: point.node, offset: word.end };
      }
      if (!this._applySelection(anchor, focus)) return;
      this.session = { type: "text", anchor };
    }

    _caretAt(x, y) {
      if (typeof document.caretRangeFromPoint === "function") {
        const range = document.caretRangeFromPoint(x, y);
        if (range) return { node: range.startContainer, offset: range.startOffset };
      } else if (typeof document.caretPositionFromPoint === "function") {
        const pos = document.caretPositionFromPoint(x, y);
        if (pos) return { node: pos.offsetNode, offset: pos.offset };
      }
      return null;
    }

    _applySelection(anchor, focus) {
      const selection = window.getSelection();
      if (!selection) return false;
      try {
        const probe = document.createRange();
        probe.setStart(anchor.node, anchor.offset);
        probe.collapse(true);
        const cmp = probe.comparePoint(focus.node, focus.offset);
        const range = document.createRange();
        if (cmp < 0) {
          range.setStart(focus.node, focus.offset);
          range.setEnd(anchor.node, anchor.offset);
        } else {
          range.setStart(anchor.node, anchor.offset);
          range.setEnd(focus.node, focus.offset);
        }
        selection.removeAllRanges();
        selection.addRange(range);
        return true;
      } catch (e) {
        return false;
      }
    }

    _clearSelection() {
      const selection = window.getSelection();
      if (selection && typeof selection.removeAllRanges === "function") {
        selection.removeAllRanges();
      }
    }

    _showHighlight(image) {
      this.highlightBox.show(image);
    }

    _hideHighlight() {
      this.highlightBox.hide();
    }
  }

  DragSelectCopy.KEYS = KEYS;
  DragSelectCopy.HIGHLIGHT_COLOR = HIGHLIGHT_COLOR;
  DragSelectCopy.normalizeColor = normalizeColor;
  DragSelectCopy.hexToRgba = hexToRgba;
  DragSelectCopy.normalizeKey = normalizeKey;
  DragSelectCopy.expandWord = expandWord;
  return DragSelectCopy;
})();

if (typeof module !== "undefined" && module.exports) {
  module.exports = DragSelectCopy;
}
