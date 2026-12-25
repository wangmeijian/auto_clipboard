/**
 * 版本更新内容：每次发布新版本时在 RELEASES 顶部追加一条
 * 每条 changes 按语言给出文案，新增语言时补充对应 key
 */
const ChangelogData = (() => {
  const RELEASES = [
    {
      version: "0.17.1",
      changes: [
        {
          zh_CN: "修复 Windows 上松开 Alt 导致页面失焦、元素截图复制失败的问题",
          en: "Fixed element screenshots failing to copy on Windows when releasing Alt caused the page to lose focus",
        },
        {
          zh_CN: "Windows 上元素截图快捷键不再支持 Alt；元素截图默认使用 Ctrl，划选复制默认使用 Shift，旧配置会自动迁移",
          en: "Alt is no longer available for element screenshots on Windows; element screenshots now default to Ctrl and hover-drag selection copy to Shift, with existing settings migrated automatically",
        },
        {
          zh_CN: "页面无法直接写入剪切板时自动回退到后台或离屏文档写入，提高图片复制成功率",
          en: "Image copy now falls back to the background service worker or an offscreen document when the page cannot write to the clipboard directly, improving reliability",
        },
        {
          zh_CN: "图片复制失败时提示具体原因，如页面未聚焦、元素不可见、页面截取失败等",
          en: "Image copy failures now report the specific cause, such as the page not being focused, the element no longer being visible, or page capture failing",
        },
      ],
    },
    {
      version: "0.17.0",
      changes: [
        {
          zh_CN: "新增元素截图复制：按住快捷键悬停元素，松开即自动截图并复制到剪切板",
          en: "Element screenshot: hold the shortcut and hover an element, then release to capture and copy it",
        },
        {
          zh_CN: "同时按住快捷键和 Shift 依次悬停连续相邻的兄弟元素，可合并截图",
          en: "Hold the shortcut and Shift while hovering adjacent sibling elements to merge them into one screenshot",
        },
        {
          zh_CN: "超长或超宽元素自动分段滚动拼接，截图不计入剪切板历史",
          en: "Long or wide elements are scrolled and stitched automatically; screenshots are not saved to history",
        },
        {
          zh_CN: "新增鼠标悬停滑动选择文案：按住快捷键移动鼠标逐词划选，松开即自动复制，支持图片",
          en: "Hover-drag selection copy: hold the shortcut and drag to select text word by word, or images, and release to copy",
        },
        {
          zh_CN: "快捷键冲突校验：设置的快捷键已被占用时会提示修改",
          en: "Shortcut conflict check: you are notified when a shortcut is already taken",
        },
      ],
    },
  ];

  return { RELEASES };
})();

if (typeof module !== "undefined" && module.exports) {
  module.exports = ChangelogData;
}
