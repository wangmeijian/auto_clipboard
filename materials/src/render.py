#!/usr/bin/env python3
"""Render Chrome Web Store promotional images for Auto Clipboard.

Outputs:
  materials/screenshots/{zh,en}/01..05-*.png  (1280x800 PNG)
  materials/promo/small-promo-440x280-en.jpg  (440x280 JPEG)
  materials/promo/marquee-promo-1400x560-en.jpg (1400x560 JPEG)
  materials/promo/marquee-promo-1400x560-zh.jpg (1400x560 JPEG)
"""
import base64
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
MATERIALS = ROOT / "materials"
ICON_PATH = ROOT / "extension" / "images" / "icon@128.png"
ICON_B64 = base64.b64encode(ICON_PATH.read_bytes()).decode()

FONT_STACK = ('"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", '
              '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif')
MONO_STACK = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace'

CHECK_SVG = ('<svg viewBox="0 0 13 10" width="14" height="11" fill="none">'
             '<path d="M1.5 5L5 8.5L11.5 1.5" stroke="currentColor" stroke-width="2" '
             'stroke-linecap="round" stroke-linejoin="round"/></svg>')

BASE_CSS = """
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { background: #fafaf7; }
body { -webkit-font-smoothing: antialiased; text-rendering: optimizeLegibility; }
.slide {
  position: relative; width: 1280px; height: 800px; overflow: hidden;
  background: #fafaf7; color: #14211a;
  font-family: FONT;
}
.slide::before {
  content: ""; position: absolute; inset: 0;
  background:
    radial-gradient(560px 560px at 88% 4%, rgba(81,179,98,.20), rgba(81,179,98,0) 68%),
    radial-gradient(460px 460px at 2% 100%, rgba(81,179,98,.12), rgba(81,179,98,0) 68%),
    linear-gradient(180deg, #fbfcf9 0%, #f7f9f5 100%);
}
.grid-bg {
  position: absolute; inset: 0;
  background-image: radial-gradient(rgba(47,138,65,.14) 1px, transparent 1.1px);
  background-size: 26px 26px;
  -webkit-mask-image: radial-gradient(720px 620px at 78% 48%, #000 10%, transparent 78%);
  mask-image: radial-gradient(720px 620px at 78% 48%, #000 10%, transparent 78%);
}
.topbar {
  position: absolute; left: 56px; right: 56px; top: 40px; height: 44px;
  display: flex; align-items: center; justify-content: space-between; z-index: 30;
}
.brand { display: flex; align-items: center; gap: 11px; font-size: 19px; font-weight: 750; letter-spacing: -.01em; }
.brand img { width: 38px; height: 38px; border-radius: 10px; box-shadow: 0 6px 16px -6px rgba(20,70,35,.35), 0 0 0 1px rgba(20,33,26,.06); }
.top-right { display: flex; align-items: center; gap: 16px; }
.part-chip {
  display: inline-flex; align-items: center; gap: 8px; height: 32px; padding: 0 14px;
  border-radius: 999px; background: rgba(255,255,255,.82); border: 1px solid #e2e8e0;
  font-family: MONO; font-size: 11.5px; font-weight: 650; letter-spacing: .07em;
  text-transform: uppercase; color: #2f8a41;
}
.part-chip i { width: 7px; height: 7px; border-radius: 50%; background: #51b362; display: block; }
.steps { display: flex; align-items: center; gap: 7px; }
.steps .d { width: 7px; height: 7px; border-radius: 50%; background: #d3dbd3; display: block; }
.steps .d.on { width: 22px; border-radius: 999px; background: #2f8a41; }
.counter { font-family: MONO; font-size: 13px; font-weight: 600; color: #6c7a71; margin-left: 4px; }

.copy-col { position: absolute; left: 64px; top: 50%; transform: translateY(-45%); width: 430px; z-index: 20; }
.eyebrow {
  display: inline-flex; align-items: center; gap: 8px; padding: 8px 14px;
  border-radius: 999px; background: #eaf6ec; color: #2f8a41;
  font-family: MONO; font-size: 12.5px; font-weight: 700; letter-spacing: .085em;
  text-transform: uppercase;
}
.eyebrow.zh { font-family: FONT; font-size: 13px; letter-spacing: .06em; }
h1.title { margin-top: 22px; font-size: 62px; line-height: 1.06; letter-spacing: -.035em; font-weight: 820; }
h1.title.zh { font-size: 58px; letter-spacing: -.02em; line-height: 1.12; }
.title .accent {
  background: linear-gradient(100deg, #2f8a41 0%, #51b362 82%);
  -webkit-background-clip: text; background-clip: text; color: transparent;
}
.lead { margin-top: 20px; font-size: 17px; line-height: 1.65; color: #5d6b63; letter-spacing: .002em; }
.features { margin-top: 28px; display: grid; gap: 13px; }
.feature { display: flex; align-items: center; gap: 11px; font-size: 15px; font-weight: 620; color: #24352b; }
.fi {
  width: 25px; height: 25px; border-radius: 50%; flex: none; display: grid; place-items: center;
  background: #eaf6ec; color: #2f8a41;
}
.fi svg { width: 12px; height: 9px; }
.platform-note { margin-top: 34px; display: flex; align-items: center; gap: 10px; font-size: 13px; color: #7b8a80; }
.platform-note b { color: #2f8a41; font-weight: 700; }
.free-pill { display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 11px; border-radius: 999px; border: 1px solid #dfe7de; background: rgba(255,255,255,.75); font-size: 12px; font-weight: 650; color: #46594c; }

.stage { position: absolute; left: 520px; top: 104px; width: 712px; height: 652px; z-index: 10; }
.browser {
  position: absolute; border-radius: 18px; background: #fff; overflow: hidden;
  box-shadow: 0 36px 72px -26px rgba(20,70,35,.42), 0 8px 24px -12px rgba(20,70,35,.18), 0 0 0 1px rgba(20,33,26,.08);
}
.browser-bar {
  height: 42px; background: #f4f6f3; border-bottom: 1px solid #e6ebe4;
  display: flex; align-items: center; padding: 0 16px; position: relative;
}
.dots { display: flex; gap: 7px; }
.dots i { width: 11px; height: 11px; border-radius: 50%; display: block; }
.dots i:nth-child(1) { background: #ff5f57; }
.dots i:nth-child(2) { background: #febc2e; }
.dots i:nth-child(3) { background: #28c840; }
.url {
  position: absolute; left: 50%; transform: translateX(-50%); height: 26px; padding: 0 14px;
  border-radius: 8px; background: #fff; border: 1px solid #e4e9e2;
  display: flex; align-items: center; gap: 6px; font-size: 12px; color: #7c8a81; white-space: nowrap;
}
.url svg { width: 10px; height: 12px; color: #93a198; }
.page { position: relative; background: #fff; }

.toast {
  position: absolute; z-index: 40; display: inline-flex; align-items: center; gap: 7px;
  height: 38px; padding: 0 16px; border-radius: 19px; background: #51b362; color: #fff;
  font-size: 14px; font-weight: 650; letter-spacing: .01em; white-space: nowrap;
  box-shadow: 0 12px 28px -8px rgba(47,138,65,.55), 0 2px 6px rgba(0,0,0,.10);
}
.toast svg { width: 14px; height: 11px; }
.toast.dark { background: #1f2d24; }
.callout {
  position: absolute; z-index: 40; display: inline-flex; align-items: center; gap: 8px;
  height: 36px; padding: 0 14px; border-radius: 12px; background: rgba(255,255,255,.96);
  border: 1px solid #dfe8df; box-shadow: 0 12px 28px -12px rgba(20,60,35,.38);
  font-size: 13px; font-weight: 650; color: #2f8a41; white-space: nowrap;
}
.callout svg { width: 15px; height: 15px; }
.kbd {
  display: inline-flex; align-items: center; justify-content: center; height: 40px; min-width: 50px;
  padding: 0 15px; border-radius: 11px; background: #fff; color: #1d3126;
  border: 1px solid #d7dfd6; border-bottom: 3px solid #c9d4c8;
  font-family: MONO; font-size: 15px; font-weight: 700;
  box-shadow: 0 12px 24px -10px rgba(20,50,30,.42);
}
.kbd.pressed { background: #eaf6ec; border-color: #8fce9b; border-bottom-width: 1px; transform: translateY(2px); color: #236b33; }
.key-row { position: absolute; z-index: 45; display: flex; align-items: center; gap: 8px; }
.key-label { font-family: MONO; font-size: 11px; font-weight: 650; color: #6d7c72; letter-spacing: .04em; background: rgba(255,255,255,.84); border: 1px solid #e2e8e0; border-radius: 8px; padding: 4px 8px; }

.cursor { position: absolute; z-index: 50; width: 26px; height: 30px; filter: drop-shadow(0 3px 4px rgba(0,0,0,.28)); }
.sel { background: #51b362; color: #fff; padding: 2px 0; border-radius: 2px; box-decoration-break: clone; -webkit-box-decoration-break: clone; }
.hl-box { position: relative; }
.hl-box::after {
  content: ""; position: absolute; inset: -3px; border: 3px solid #51b362; border-radius: 4px;
  background: rgba(81,179,98,.12); pointer-events: none; z-index: 15;
}
.hl-tag {
  position: absolute; z-index: 35; display: inline-flex; align-items: center; gap: 6px;
  height: 26px; padding: 0 10px; border-radius: 8px; background: #2f8a41; color: #fff;
  font-family: MONO; font-size: 11px; font-weight: 650; letter-spacing: .03em; white-space: nowrap;
  box-shadow: 0 8px 18px -8px rgba(20,70,35,.55);
}
.page-surface { background: #fff; }
.muted-line { height: 9px; border-radius: 5px; background: #eef1ee; }

@keyframes none { from { opacity: 1; } to { opacity: 1; } }
""".replace("FONT", FONT_STACK).replace("MONO", MONO_STACK)


def icon_img(size=38, radius=10):
    return f'<img src="data:image/png;base64,{ICON_B64}" width="{size}" height="{size}" style="border-radius:{radius}px" alt="">'


def check_icon():
    return f'<span class="fi">{CHECK_SVG}</span>'


def topbar(lang, part_label, index, total=5):
    name = "自动剪切板" if lang == "zh" else "Auto Clipboard"
    dots = "".join(
        f'<span class="d{" on" if i == index else ""}"></span>' for i in range(1, total + 1)
    )
    return f"""
    <div class="topbar">
      <div class="brand">{icon_img(38, 10)}<span>{name}</span></div>
      <div class="top-right">
        <span class="part-chip"><i></i>{part_label}</span>
        <span class="steps">{dots}</span>
        <span class="counter">0{index} / 0{total}</span>
      </div>
    </div>"""


def copy_col(lang, eyebrow, title_html, lead, features, note_html=""):
    feats = "".join(f'<div class="feature">{check_icon()}<span>{f}</span></div>' for f in features)
    title_cls = "title zh" if lang == "zh" else "title"
    eyebrow_cls = "eyebrow zh" if lang == "zh" else "eyebrow"
    return f"""
    <div class="copy-col">
      <span class="{eyebrow_cls}">{eyebrow}</span>
      <h1 class="{title_cls}">{title_html}</h1>
      <p class="lead">{lead}</p>
      <div class="features">{feats}</div>
      {note_html}
    </div>"""


def browser(url, page_html, style, page_style=""):
    return f"""
    <div class="browser" style="{style}">
      <div class="browser-bar">
        <div class="dots"><i></i><i></i><i></i></div>
        <div class="url">
          <svg viewBox="0 0 10 12" fill="none"><rect x="1" y="5" width="8" height="6" rx="1.6" stroke="currentColor" stroke-width="1.4"/><path d="M3 5V3.6a2 2 0 1 1 4 0V5" stroke="currentColor" stroke-width="1.4"/></svg>
          {url}
        </div>
      </div>
      <div class="page" style="{page_style}">{page_html}</div>
    </div>"""


CURSOR_SVG = ('<svg class="cursor" viewBox="0 0 26 30" fill="none">'
              '<path d="M4 2.5L21 15.5L12.6 16.8L10.4 25.5L4 2.5Z" fill="#14211a" stroke="#fff" '
              'stroke-width="1.8" stroke-linejoin="round"/></svg>')


# ---------------------------------------------------------------------------
# Slide 1 — Select to copy / bypass copy locks (text copy part, overview)
# ---------------------------------------------------------------------------
def slide1(lang, total=5):
    if lang == "zh":
        copy = copy_col(
            lang,
            "第 1 部分 · 复制文本",
            '选中文字，<br><span class="accent">即刻复制。</span>',
            "划选任意文字，立刻进入剪切板。自动破解禁止选中、禁止复制的网页限制，复制从未如此顺手。",
            ["选中即自动复制到剪切板", "破解复制 / 选中限制，支持强力粘贴", "自动去掉版权尾巴与多余空行"],
        )
        site, nav = "晨间笔记", ["随笔", "旅行", "关于"]
        title = "城市的清晨"
        meta = "林晚 · 6 分钟阅读"
        para1 = "最好的清晨从不需要计划：一杯热咖啡、一条安静的街，还有翻开的几页书。"
        para2 = "没有通知，也不必赶路，只听城市慢慢醒来。"
        toast = "复制成功"
        callout = "已解除复制限制"
    else:
        copy = copy_col(
            lang,
            "PART 1 · TEXT COPY",
            "Select it.<br><span class=\"accent\">It's copied.</span>",
            "Highlight any text and it lands in your clipboard. Copy locks on stubborn websites are simply removed.",
            ["Copy the moment you select", "Bypass copy & selection locks", "Strip copyright tails and clutter"],
        )
        site, nav = "Field Notes", ["Essays", "Travel", "About"]
        title = "A slower morning in the city"
        meta = "By Mira Chen · 6 min read"
        para1 = "The best mornings start without a plan — a warm cup, a quiet street, and a few pages before the day begins."
        para2 = "No notifications, no rush. Just the low hum of a city waking up."
        toast = "Copied"
        callout = "Copy lock removed"

    nav_html = "".join(f"<span>{n}</span>" for n in nav)
    page = f"""
      <div style="padding:26px 34px 30px">
        <div style="display:flex;align-items:center;justify-content:space-between;padding-bottom:16px;border-bottom:1px solid #edf0ec">
          <div style="display:flex;align-items:center;gap:8px;font-weight:800;font-size:15px;letter-spacing:-.01em">
            <span style="width:22px;height:22px;border-radius:6px;background:#51b362;display:grid;place-items:center;color:#fff;font-size:11px;font-weight:800">F</span>{site}
          </div>
          <div style="display:flex;gap:18px;font-size:12px;color:#8a978e">{nav_html}</div>
        </div>
        <div style="margin-top:22px;font-family:MONO;font-size:11px;letter-spacing:.09em;color:#2f8a41;font-weight:700">{'ESSAY · 04' if lang == 'en' else '随笔 · 04'}</div>
        <div style="margin-top:8px;font-size:30px;line-height:1.18;font-weight:800;letter-spacing:-.02em">{title}</div>
        <div style="margin-top:10px;font-size:12px;color:#93a198">{meta}</div>
        <div style="margin-top:22px;font-size:18px;line-height:1.78;color:#2c372f;letter-spacing:.001em">
          <span class="sel">{para1}</span>
        </div>
        <div style="margin-top:16px;font-size:16px;line-height:1.75;color:#8e9a92">{para2}</div>
        <div style="margin-top:24px;display:grid;gap:10px">
          <div class="muted-line" style="width:92%"></div>
          <div class="muted-line" style="width:78%"></div>
        </div>
        <div style="margin-top:26px;height:118px;border-radius:14px;background:
          radial-gradient(220px 120px at 22% 30%, rgba(255,255,255,.55), transparent 70%),
          linear-gradient(120deg, #dcefdc 0%, #bfe2c4 42%, #f0e6cf 100%);
          position:relative;overflow:hidden;border:1px solid #e3ece2">
          <div style="position:absolute;left:26px;bottom:22px;width:120px;height:52px;border-radius:26px 26px 8px 8px;background:rgba(47,138,65,.22)"></div>
          <div style="position:absolute;right:58px;bottom:22px;width:74px;height:74px;border-radius:50%;background:rgba(255,255,255,.55)"></div>
          <div style="position:absolute;right:150px;top:24px;width:130px;height:10px;border-radius:5px;background:rgba(47,138,65,.18)"></div>
          <div style="position:absolute;right:150px;top:44px;width:84px;height:10px;border-radius:5px;background:rgba(47,138,65,.12)"></div>
        </div>
      </div>"""

    stage = f"""
    <div class="stage">
      {browser('fieldnotes.example.com/morning', page, 'left:10px;top:46px;width:692px')}
      <div class="callout" style="left:-6px;top:18px">
        <svg viewBox="0 0 16 16" fill="none"><rect x="3" y="7" width="10" height="7" rx="2" stroke="currentColor" stroke-width="1.6"/><path d="M5.5 7V5.5a2.5 2.5 0 0 1 4.8-.9" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
        {callout}
      </div>
      <div class="toast" style="right:40px;top:374px">{CHECK_SVG}<span>{toast}</span></div>
      {CURSOR_SVG.replace('class="cursor"', f'class="cursor" style="position:absolute;left:{656 if lang == "zh" else 328}px;top:{296 if lang == "zh" else 330}px"')}
    </div>"""

    return f"""<!doctype html><html lang="{'zh-CN' if lang == 'zh' else 'en'}"><head><meta charset="utf-8">
    <style>{BASE_CSS}</style></head><body>
    <div class="slide">
      <div class="grid-bg"></div>
      {topbar(lang, '复制文本' if lang == 'zh' else 'TEXT COPY', 1, total)}
      {copy}
      {stage}
    </div>
    </body></html>"""


EXTRA_CSS = """
.hpanel { position:absolute; left:0; top:22px; width:396px; border-radius:20px; overflow:hidden; background:#fff;
  box-shadow: 0 30px 60px -22px rgba(20,70,35,.38), 0 0 0 1px rgba(20,33,26,.07); }
.hheader { height:72px; background:linear-gradient(135deg,#51b362,#45a557); color:#fff; display:flex; align-items:center; justify-content:center; position:relative; }
.hheader .htitle { font-size:17px; font-weight:700; letter-spacing:.02em; }
.hheader .hgear { position:absolute; right:14px; top:50%; transform:translateY(-50%); width:21px; height:21px; opacity:.95; }
.htoggle { position:absolute; right:46px; top:50%; transform:translateY(-50%); width:42px; height:22px; border-radius:999px; background:#fff; }
.htoggle::after { content:""; position:absolute; right:2px; top:2px; width:18px; height:18px; border-radius:50%; background:#51b362; }
.hbody { padding:12px 14px 10px; }
.hsearch { height:40px; border-radius:12px; border:1px solid #e6ebe6; background:#fff; box-shadow:0 2px 8px rgba(20,50,30,.06); display:flex; align-items:center; gap:8px; padding:0 12px; font-size:13px; color:#9aa69e; }
.hchips { display:flex; gap:6px; margin-top:11px; }
.hchip { height:28px; padding:0 11px; border-radius:999px; border:1px solid #e6ebe6; background:#fff; display:flex; align-items:center; font-size:11px; font-weight:600; color:#6d7a71; white-space:nowrap; }
.hchip.on { background:#51b362; border-color:#51b362; color:#fff; }
.hitems { margin-top:11px; display:grid; gap:6px; }
.hitem { position:relative; display:flex; align-items:flex-start; gap:7px; padding:8px 10px 8px 12px; border-radius:12px; background:#fff; border:1px solid #edf0ed; box-shadow:0 1px 2px rgba(20,40,25,.03); overflow:hidden; }
.hitem::before { content:""; position:absolute; left:0; top:0; bottom:0; width:3px; background:var(--bar); }
.hitem.pinned { background:#f5faf6; border-color:#d9ecdd; }
.hpin { color:#9aa69e; width:14px; height:14px; margin-top:2px; flex:none; }
.hval { font-size:12.5px; font-weight:700; color:#1f2d24; line-height:1.3; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:315px; }
.hmeta { display:flex; align-items:center; gap:5px; margin-top:4px; font-size:10.5px; color:#93a097; white-space:nowrap; }
.htag { padding:1px 6px; border-radius:5px; font-size:10px; font-weight:700; }
.hprivacy { margin-top:12px; text-align:center; font-size:10px; color:#b3bdb6; letter-spacing:.01em; }
.hfooter { border-top:1px solid #f0f2f0; margin-top:8px; height:38px; display:flex; align-items:center; justify-content:center; gap:26px; font-size:11.5px; font-weight:600; color:#5d6b63; }
.quick-card { position:absolute; border-radius:18px; background:#fff; padding:16px; box-shadow:0 26px 50px -20px rgba(20,70,35,.36), 0 0 0 1px rgba(20,33,26,.07); }
.qhead { display:flex; align-items:center; gap:6px; font-size:12.5px; font-weight:700; color:#24352b; }
.qhead img { width:22px; height:22px; border-radius:6px; }
.qkeys { margin-left:auto; display:flex; gap:4px; }
.qk { height:22px; padding:0 7px; border-radius:6px; background:#f3f7f3; border:1px solid #dfe8df; font-family:MONO; font-size:10px; font-weight:700; color:#2f8a41; display:flex; align-items:center; }
.qlabel { margin-top:14px; font-size:10.5px; font-weight:650; color:#8a978e; }
.qinput { margin-top:5px; height:38px; border-radius:10px; border:1.5px solid #51b362; box-shadow:0 0 0 3px rgba(81,179,98,.13); display:flex; align-items:center; padding:0 11px; font-size:13px; font-weight:600; color:#1f2d24; gap:1px; }
.caret { width:1.5px; height:16px; background:#2f8a41; display:inline-block; }
.qbadge { margin-top:12px; display:inline-flex; align-items:center; gap:6px; height:28px; padding:0 10px; border-radius:8px; background:#eaf6ec; color:#2f8a41; font-size:11px; font-weight:700; }
.dash-card { border-radius:14px; border:1px solid #edf0ed; background:#fff; padding:16px; box-shadow:0 2px 6px rgba(20,50,30,.04); }
.chip-soft { display:inline-flex; align-items:center; gap:5px; height:24px; padding:0 9px; border-radius:999px; background:#eaf6ec; color:#2f8a41; font-size:11px; font-weight:700; }
"""
BASE_CSS += EXTRA_CSS


# ---------------------------------------------------------------------------
# Slide 2 — Hold Ctrl to drag-select text & images
# ---------------------------------------------------------------------------
def slide2(lang, total=5):
    if lang == "zh":
        copy = copy_col(
            lang,
            "第 1 部分 · 复制文本",
            '按住 Ctrl，<br><span class="accent">逐词划选。</span>',
            "悬停在文字或图片上，按住快捷键移动鼠标逐词划选，松开即复制，图片同样支持。快捷键与高亮色都能自定义。",
            ["文字与图片都能划选复制", "松开快捷键即自动复制", "快捷键与高亮颜色可自定义"],
        )
        site, nav = "晨间笔记", ["随笔", "旅行", "关于"]
        title = "轻装上路，慢慢走"
        para1 = '好好旅行的秘诀是：<span class="sel">少带一点，多走几步，给意外留些余地</span>。'
        para2 = "每一站，都会成为真正记得的地方。"
        toast = "复制成功"
        key_label = "按住并移动鼠标"
        img_tag = "图片已选中"
        caption = "旅途随拍 · 清晨的山谷"
    else:
        copy = copy_col(
            lang,
            "PART 1 · TEXT COPY",
            'Hold Ctrl.<br><span class="accent">Swipe to copy.</span>',
            "Hover over text or an image, hold the shortcut key and swipe to select word by word. Release to copy — images included. Both the key and highlight color are yours to pick.",
            ["Drag-select text and images", "Release the key to copy", "Custom shortcut key and highlight color"],
        )
        site, nav = "Field Notes", ["Essays", "Travel", "About"]
        title = "Packing light, moving slow"
        para1 = 'The trick to travelling well is to <span class="sel">carry less, walk more, and leave room</span> for the unexpected.'
        para2 = "Every stop becomes a place you actually remember."
        toast = "Copied"
        key_label = "Hold & move"
        img_tag = "Image selected"
        caption = "Field photo · Morning valley"

    nav_html = "".join(f"<span>{n}</span>" for n in nav)
    page = f"""
      <div style="padding:24px 32px 26px">
        <div style="display:flex;align-items:center;justify-content:space-between;padding-bottom:14px;border-bottom:1px solid #edf0ec">
          <div style="display:flex;align-items:center;gap:8px;font-weight:800;font-size:14px">
            <span style="width:21px;height:21px;border-radius:6px;background:#51b362;display:grid;place-items:center;color:#fff;font-size:10px;font-weight:800">F</span>{site}
          </div>
          <div style="display:flex;gap:16px;font-size:11.5px;color:#8a978e">{nav_html}</div>
        </div>
        <div style="margin-top:18px;font-size:27px;line-height:1.2;font-weight:800;letter-spacing:-.02em">{title}</div>
        <div style="margin-top:16px;font-size:16.5px;line-height:1.85;color:#2c372f">
          {para1}
        </div>
        <div class="hl-box" style="margin-top:20px;height:196px;border-radius:11px">
          <div style="position:relative;height:100%;border-radius:11px;overflow:hidden;background:
            radial-gradient(220px 140px at 78% 22%, rgba(255,255,255,.65), transparent 70%),
            linear-gradient(160deg, #cfe6d2 0%, #9fcaa8 48%, #e7ddc2 100%)">
            <div style="position:absolute;left:0;right:0;bottom:0;height:82px;background:rgba(47,138,65,.22);clip-path:polygon(0 100%, 0 46%, 22% 12%, 40% 58%, 58% 22%, 78% 66%, 100% 30%, 100% 100%)"></div>
            <div style="position:absolute;right:46px;top:30px;width:48px;height:48px;border-radius:50%;background:rgba(255,255,255,.75)"></div>
            <div style="position:absolute;left:18px;bottom:14px;font-size:11.5px;font-weight:600;color:rgba(255,255,255,.92)">{caption}</div>
            <div class="hl-tag" style="left:12px;top:12px">{img_tag}</div>
          </div>
        </div>
        <div style="margin-top:18px;font-size:15px;line-height:1.7;color:#8e9a92">{para2}</div>
        <div style="margin-top:20px;display:grid;gap:9px">
          <div class="muted-line" style="width:90%"></div>
          <div class="muted-line" style="width:72%"></div>
        </div>
      </div>"""

    stage = f"""
    <div class="stage">
      {browser('fieldnotes.example.com/packing-light', page, 'left:10px;top:50px;width:692px')}
      <div class="key-row" style="right:40px;top:6px">
        <span class="kbd pressed">Ctrl</span>
        <span class="key-label">{key_label}</span>
      </div>
      <div class="toast" style="right:26px;top:470px">{CHECK_SVG}<span>{toast}</span></div>
      {CURSOR_SVG.replace('class="cursor"', f'class="cursor" style="position:absolute;left:{460 if lang == "zh" else 538}px;top:230px"')}
    </div>"""

    return f"""<!doctype html><html lang="{'zh-CN' if lang == 'zh' else 'en'}"><head><meta charset="utf-8">
    <style>{BASE_CSS}</style></head><body>
    <div class="slide">
      <div class="grid-bg"></div>
      {topbar(lang, '复制文本' if lang == 'zh' else 'TEXT COPY', 2, total)}
      {copy}
      {stage}
    </div>
    </body></html>"""


# ---------------------------------------------------------------------------
# Slide 3 — Clipboard history & quick panel
# ---------------------------------------------------------------------------
def popup_panel(lang):
    zh = lang == "zh"
    if zh:
        title, search, privacy, footer = "剪切板", "搜索剪切板记录", "剪切板数据仅保存在您的浏览器本地", ["捐助", "建议/贡献"]
        chips = ["全部", "链接", "邮箱", "颜色", "JSON"]
        items = [
            ("https://github.com/wangmeijian/auto_clipboard", "链接", "github.com · 1 分钟前", "#51b362", "#e7f4e9", "#2f8a41", True),
            ("hello@example.com", "邮箱", "mail.google.com · 10 分钟前", "#8b5cf6", "#f0eaff", "#6d3fd4", False),
            ("#51b362", "颜色", "tailwindcss.com · 1 小时前", "#f97316", "#ffedd5", "#c2410c", False),
            ('{"name":"auto_clipboard","v":1}', "JSON", "2 小时前", "#51b362", "#e7f4e9", "#2f8a41", False),
            ("const sum = (a, b) => a + b;", "", "developer.mozilla.org · 3 天前", "#0ea5e9", "", "", False),
        ]
    else:
        title, search, privacy, footer = "Clipboard", "Search clipboard history", "Clipboard data is stored locally in your browser", ["Donate", "Feedback"]
        chips = ["All", "Link", "Email", "Color", "JSON"]
        items = [
            ("https://github.com/wangmeijian/auto_clipboard", "Link", "github.com · 1 min ago", "#51b362", "#e7f4e9", "#2f8a41", True),
            ("hello@example.com", "Email", "mail.google.com · 10 min ago", "#8b5cf6", "#f0eaff", "#6d3fd4", False),
            ("#51b362", "Color", "tailwindcss.com · 1 hr ago", "#f97316", "#ffedd5", "#c2410c", False),
            ('{"name":"auto_clipboard","v":1}', "JSON", "2 hr ago", "#51b362", "#e7f4e9", "#2f8a41", False),
            ("const sum = (a, b) => a + b;", "", "developer.mozilla.org · 3 days ago", "#0ea5e9", "", "", False),
        ]
    chip_html = "".join(
        f'<span class="hchip{" on" if i == 0 else ""}">{c}</span>' for i, c in enumerate(chips)
    )
    pin_svg = ('<svg class="hpin" viewBox="0 0 14 14" fill="none">'
               '<path d="M7 12V3M7 3L3.5 6.5M7 3l3.5 3.5" stroke="currentColor" stroke-width="1.4" '
               'stroke-linecap="round" stroke-linejoin="round"/></svg>')
    item_html = ""
    for val, tag, meta, bar, tag_bg, tag_fg, pinned in items:
        tag_html = f'<span class="htag" style="background:{tag_bg};color:{tag_fg}">{tag}</span>' if tag else ""
        item_html += f"""
        <div class="hitem{' pinned' if pinned else ''}" style="--bar:{bar}">
          {pin_svg}
          <div style="min-width:0">
            <div class="hval">{val}</div>
            <div class="hmeta">{tag_html}<span>{meta}</span></div>
          </div>
        </div>"""
    gear = ('<svg class="hgear" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">'
            '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4'
            'M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7" stroke-linecap="round"/></svg>')
    search_svg = ('<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6">'
                  '<circle cx="7" cy="7" r="4.6"/><path d="M10.6 10.6L14 14" stroke-linecap="round"/></svg>')
    return f"""
    <div class="hpanel">
      <div class="hheader">
        <span class="htitle">{title}</span>
        <span class="htoggle"></span>
        {gear}
      </div>
      <div class="hbody">
        <div class="hsearch">{search_svg}<span>{search}</span></div>
        <div class="hchips">{chip_html}</div>
        <div class="hitems">{item_html}</div>
        <div class="hprivacy">{privacy}</div>
        <div class="hfooter"><span>{footer[0]}</span><span>{footer[1]}</span></div>
      </div>
    </div>"""


def slide3(lang, total=5):
    zh = lang == "zh"
    if zh:
        copy = copy_col(
            lang,
            "第 1 部分 · 复制文本",
            '复制过的，<br><span class="accent">随时找回。</span>',
            "搜索、置顶、按类型筛选，自动识别链接、邮箱、JSON 等内容，并可跳回来源页。按 Alt+Shift+V 呼出快捷面板，一键填充输入框。",
            ["搜索 / 置顶 / 按类型筛选", "自动识别链接、邮箱、颜色、JSON", "快捷面板 Alt+Shift+V 一键填充"],
        )
        q_title, q_label, q_badge = "快捷面板", "收件人", "一键填充"
        note = "数据仅保存在本地浏览器"
    else:
        copy = copy_col(
            lang,
            "PART 1 · TEXT COPY",
            'Copied it?<br><span class="accent">Find it again.</span>',
            "Search, pin and filter by type. Links, emails and JSON are detected automatically, and every entry links back to its source. Press Alt+Shift+V to fill any input in one click.",
            ["Search, pin and filter by type", "Detects links, emails, colors & JSON", "Quick panel Alt+Shift+V to fill inputs"],
        )
        q_title, q_label, q_badge = "Quick panel", "To", "One-click fill"
        note = "Stored locally in your browser"

    quick = f"""
    <div class="quick-card" style="left:424px;top:250px;width:286px">
      <div class="qhead">
        {icon_img(22, 6)}
        <span>{q_title}</span>
        <span class="qkeys"><span class="qk">Alt</span><span class="qk">Shift</span><span class="qk">V</span></span>
      </div>
      <div class="qlabel">{q_label}</div>
      <div class="qinput"><span>hello@example.com</span><span class="caret"></span></div>
      <div class="qbadge">{CHECK_SVG}<span>{q_badge}</span></div>
      <div style="margin-top:14px;padding-top:12px;border-top:1px solid #eff2ef;font-size:10.5px;color:#9aa69e;display:flex;align-items:center;gap:6px">
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="#51b362" stroke-width="1.4"><path d="M6 1.6l4.2 1.8v3.2c0 2.4-1.7 3.9-4.2 4.8-2.5-.9-4.2-2.4-4.2-4.8V3.4L6 1.6Z"/></svg>
        {note}
      </div>
    </div>"""

    stage = f"""
    <div class="stage">
      {popup_panel(lang)}
      {quick}
    </div>"""

    return f"""<!doctype html><html lang="{'zh-CN' if zh else 'en'}"><head><meta charset="utf-8">
    <style>{BASE_CSS}</style></head><body>
    <div class="slide">
      <div class="grid-bg"></div>
      {topbar(lang, '复制文本' if zh else 'TEXT COPY', 3, total)}
      {copy}
      {stage}
    </div>
    </body></html>"""


# ---------------------------------------------------------------------------
# Slide 4 — Element screenshot
# ---------------------------------------------------------------------------
def slide4(lang, total=5):
    zh = lang == "zh"
    if zh:
        copy = copy_col(
            lang,
            "第 2 部分 · 截图",
            '按住 Alt，<br><span class="accent">元素截图。</span>',
            "鼠标悬停任意元素，按住快捷键高亮当前元素，松开即自动截图并复制到剪切板。",
            ["悬停高亮，精准识别元素边界", "松开快捷键立即截图并复制", "截图不计入历史记录"],
        )
        site, nav = "数据面板", ["概览", "报告", "团队"]
        page_title, range_txt = "本周报告", "10 月 14 日 – 20 日"
        card_title, card_num, card_delta = "本周访问", "12,480", "+18.2% 较上周"
        s1t, s1v = "新注册", "318"
        s2t, s2v = "平均时长", "4 分 12 秒"
        list_t = "热门页面"
        rows = [("/pricing", "3,240"), ("/docs", "2,118"), ("/blog", "1,764")]
        toast, key_label, hl_tag = "复制成功", "按住并悬停", "目标元素"
    else:
        copy = copy_col(
            lang,
            "PART 2 · SCREENSHOT",
            'Hold Alt.<br><span class="accent">Snap any element.</span>',
            "Hover over any element on the page and hold the shortcut key to highlight it. Release to capture it and copy it straight to your clipboard.",
            ["Hover to highlight exact element bounds", "Release to screenshot & copy", "Screenshots stay out of history"],
        )
        site, nav = "Metricly", ["Overview", "Reports", "Team"]
        page_title, range_txt = "Weekly report", "Oct 14 – 20"
        card_title, card_num, card_delta = "Weekly visits", "12,480", "+18.2% vs last week"
        s1t, s1v = "Signups", "318"
        s2t, s2v = "Avg. time", "4m 12s"
        list_t = "Top pages"
        rows = [("/pricing", "3,240"), ("/docs", "2,118"), ("/blog", "1,764")]
        toast, key_label, hl_tag = "Copied", "Hold & hover", "Target element"

    nav_html = "".join(f"<span>{n}</span>" for n in nav)
    bars = [38, 52, 44, 66, 58, 78, 62, 88, 72, 94, 80, 100]
    bar_html = "".join(
        f'<div style="flex:1;height:{h}%;border-radius:4px 4px 2px 2px;background:{"#51b362" if i >= 9 else "#d9ecdd"}"></div>'
        for i, h in enumerate(bars)
    )
    rows_html = "".join(
        f'<div style="display:flex;justify-content:space-between;font-size:11px;color:#5d6b63;padding:5px 0;border-bottom:1px solid #f1f4f1"><span style="font-family:MONO;font-size:10.5px">{a}</span><b style="color:#24352b">{b}</b></div>'
        for a, b in rows
    )
    page = f"""
      <div style="padding:20px 26px 24px">
        <div style="display:flex;align-items:center;justify-content:space-between;padding-bottom:13px;border-bottom:1px solid #edf0ec">
          <div style="display:flex;align-items:center;gap:8px;font-weight:800;font-size:14px">
            <span style="width:21px;height:21px;border-radius:6px;background:#51b362;display:grid;place-items:center;color:#fff;font-size:10px;font-weight:800">M</span>{site}
          </div>
          <div style="display:flex;gap:16px;font-size:11.5px;color:#8a978e">{nav_html}</div>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;margin-top:16px">
          <div style="font-size:24px;font-weight:800;letter-spacing:-.02em">{page_title}</div>
          <span style="font-size:11px;color:#6d7a71;border:1px solid #e4e9e3;border-radius:999px;padding:4px 10px;background:#fafcf9">{range_txt}</span>
        </div>
        <div style="display:flex;gap:14px;margin-top:42px;align-items:stretch">
          <div class="hl-box" style="width:328px;flex:none;border-radius:14px">
            <div class="dash-card" style="height:206px;display:flex;flex-direction:column">
              <div style="display:flex;align-items:center;justify-content:space-between">
                <span style="font-size:12px;font-weight:700;color:#46594c">{card_title}</span>
                <span class="chip-soft">{card_delta}</span>
              </div>
              <div style="font-size:30px;font-weight:800;letter-spacing:-.02em;margin-top:6px">{card_num}</div>
              <div style="display:flex;align-items:flex-end;gap:5px;height:78px;margin-top:auto">{bar_html}</div>
              <div style="display:flex;justify-content:space-between;font-family:MONO;font-size:9px;color:#a4afa7;margin-top:6px">
                <span>W1</span><span>W4</span><span>W8</span><span>W12</span>
              </div>
            </div>
            <div class="hl-tag" style="left:-6px;top:-32px">{hl_tag}</div>
          </div>
          <div style="flex:1;display:flex;flex-direction:column;gap:12px">
            <div style="display:flex;gap:12px">
              <div class="dash-card" style="flex:1;padding:12px">
                <div style="font-size:10.5px;color:#8a978e">{s1t}</div>
                <div style="font-size:20px;font-weight:800;margin-top:2px">{s1v}</div>
              </div>
              <div class="dash-card" style="flex:1;padding:12px">
                <div style="font-size:10.5px;color:#8a978e">{s2t}</div>
                <div style="font-size:20px;font-weight:800;margin-top:2px">{s2v}</div>
              </div>
            </div>
            <div class="dash-card" style="flex:1;padding:12px 14px">
              <div style="font-size:11.5px;font-weight:700;color:#46594c;margin-bottom:4px">{list_t}</div>
              {rows_html}
            </div>
          </div>
        </div>
        <div class="dash-card" style="margin-top:14px;padding:14px 16px 10px">
          <div style="display:flex;align-items:center;justify-content:space-between">
            <span style="font-size:12px;font-weight:700;color:#46594c">{'流量趋势' if zh else 'Traffic trend'}</span>
            <span style="font-size:10.5px;color:#8a978e">{'最近 30 天' if zh else 'Last 30 days'}</span>
          </div>
          <svg viewBox="0 0 620 92" style="width:100%;height:92px;margin-top:6px;display:block" preserveAspectRatio="none">
            <defs>
              <linearGradient id="acArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#51b362" stop-opacity=".34"/>
                <stop offset="100%" stop-color="#51b362" stop-opacity="0"/>
              </linearGradient>
            </defs>
            <path d="M0 74 C40 68 62 50 96 54 C132 58 150 34 192 40 C232 46 250 58 290 44 C330 30 350 14 396 24 C438 33 458 46 500 30 C540 15 570 22 620 8 L620 92 L0 92 Z" fill="url(#acArea)"/>
            <path d="M0 74 C40 68 62 50 96 54 C132 58 150 34 192 40 C232 46 250 58 290 44 C330 30 350 14 396 24 C438 33 458 46 500 30 C540 15 570 22 620 8" fill="none" stroke="#51b362" stroke-width="2.4" stroke-linecap="round"/>
          </svg>
        </div>
      </div>"""

    stage = f"""
    <div class="stage">
      {browser('metricly.example.com/reports/weekly', page, 'left:10px;top:56px;width:692px')}
      <div class="key-row" style="left:22px;top:8px">
        <span class="kbd pressed">Alt</span>
        <span class="key-label">{key_label}</span>
      </div>
      <div class="toast" style="right:28px;top:8px">{CHECK_SVG}<span>{toast}</span></div>
      {CURSOR_SVG.replace('class="cursor"', 'class="cursor" style="position:absolute;left:300px;top:382px"')}
    </div>"""

    return f"""<!doctype html><html lang="{'zh-CN' if zh else 'en'}"><head><meta charset="utf-8">
    <style>{BASE_CSS}</style></head><body>
    <div class="slide">
      <div class="grid-bg"></div>
      {topbar(lang, '截图' if zh else 'SCREENSHOT', 4, total)}
      {copy}
      {stage}
    </div>
    </body></html>"""


# ---------------------------------------------------------------------------
# Slide 5 — Long element stitching & sibling multi-select
# ---------------------------------------------------------------------------
def slide5(lang, total=5):
    zh = lang == "zh"
    if zh:
        copy = copy_col(
            lang,
            "第 2 部分 · 截图",
            '超长元素，<br><span class="accent">自动拼接。</span>',
            "超长或超宽元素自动分段滚动并拼接成完整长图；按住 Shift 依次悬停相邻兄弟元素，还能合并截图。",
            ["超长 / 超宽元素自动分段拼接", "Shift + 快捷键连选相邻元素", "松开即复制，截图不进历史"],
        )
        site, nav = "晨间笔记", ["随笔", "旅行", "关于"]
        title = "完整打包清单"
        intro = "出发前照着一项项勾选，轻装上路。"
        rows = [
            ("证件与现金", ["护照 / 身份证", "银行卡与少量现金", "机票与酒店确认单"]),
            ("衣物", ["三件轻量上衣", "防风外套", "舒适的步行鞋"]),
            ("数码", ["充电宝与数据线", "相机与备用电池", "转换插头"]),
        ]
        toast, key_label, stitch_label, size_txt, sib_txt = "复制成功", "超长元素拼接", "自动拼接", "692 × 1840", "Shift 连选相邻元素"
    else:
        copy = copy_col(
            lang,
            "PART 2 · SCREENSHOT",
            'Long pages,<br><span class="accent">stitched whole.</span>',
            "Tall or wide elements are captured across scrolls and stitched into one clean image. Hold Shift and hover adjacent sibling elements to capture them together.",
            ["Auto-scroll & stitch tall or wide elements", "Shift + key to combine sibling elements", "Release to copy — screenshots skip history"],
        )
        site, nav = "Field Notes", ["Essays", "Travel", "About"]
        title = "The complete packing list"
        intro = "Tick things off before you go and travel light."
        rows = [
            ("Documents & money", ["Passport / ID card", "Cards and a little cash", "Flight & hotel confirmations"]),
            ("Clothing", ["Three light tops", "Windproof jacket", "Comfortable walking shoes"]),
            ("Tech", ["Power bank & cables", "Camera & spare battery", "Travel adapter"]),
        ]
        toast, key_label, stitch_label, size_txt, sib_txt = "Copied", "Stitch long elements", "Auto-stitched", "692 × 1840", "Shift + hover"

    nav_html = "".join(f"<span>{n}</span>" for n in nav)
    rows_html = ""
    for group, items in rows:
        lis = "".join(
            f'<div style="display:flex;align-items:center;gap:7px;font-size:11.5px;color:#3c4c42;padding:4px 0">'
            f'<span style="width:12px;height:12px;border-radius:4px;border:1.5px solid #b9d8bf;background:#f2faf3;flex:none"></span>{it}</div>'
            for it in items
        )
        rows_html += f"""
        <div style="margin-top:12px">
          <div style="font-size:10.5px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#2f8a41">{group}</div>
          {lis}
        </div>"""

    page = f"""
      <div style="padding:22px 26px 0">
        <div style="display:flex;align-items:center;justify-content:space-between;padding-bottom:12px;border-bottom:1px solid #edf0ec">
          <div style="display:flex;align-items:center;gap:8px;font-weight:800;font-size:13.5px">
            <span style="width:20px;height:20px;border-radius:6px;background:#51b362;display:grid;place-items:center;color:#fff;font-size:10px;font-weight:800">F</span>{site}
          </div>
          <div style="display:flex;gap:14px;font-size:11px;color:#8a978e">{nav_html}</div>
        </div>
        <div style="margin-top:16px;font-size:24px;font-weight:800;letter-spacing:-.02em">{title}</div>
        <div style="margin-top:6px;font-size:12px;color:#8a978e">{intro}</div>
        <div class="hl-box" style="margin-top:44px;border-radius:12px">
          <div class="dash-card" style="padding:6px 16px 18px;border-radius:12px">
            {rows_html}
            <div style="margin-top:12px;height:70px;border-radius:10px;background:linear-gradient(120deg,#e5f2e6,#f1ecdd)"></div>
          </div>
          <div style="position:absolute;left:0;right:0;top:33%;border-top:1.5px dashed #2f8a41;z-index:20"></div>
          <div style="position:absolute;left:0;right:0;top:66%;border-top:1.5px dashed #2f8a41;z-index:20"></div>
          <span class="hl-tag" style="right:-8px;top:calc(33% - 14px)">2</span>
          <span class="hl-tag" style="right:-8px;top:calc(66% - 14px)">3</span>
          <span class="hl-tag" style="left:-8px;top:-28px">1 / 3</span>
        </div>
      </div>
      <div style="position:absolute;right:6px;top:104px;height:388px;width:6px;border-radius:4px;background:#f0f3f0">
        <div style="width:6px;height:170px;border-radius:4px;background:#c9d3cb"></div>
      </div>"""

    stitch_rows = "".join(
        f'<div style="height:{h}px;border-radius:{r}px;background:{bg};margin-top:4px"></div>'
        for h, r, bg in [(20, "5px", "#eaf6ec"), (9, "4px", "#e3f0e5"), (9, "4px", "#e3f0e5"),
                         (9, "4px", "#e3f0e5"), (16, "5px", "#f0ead8"), (9, "4px", "#e3f0e5"),
                         (9, "4px", "#e3f0e5"), (9, "4px", "#e3f0e5"), (16, "5px", "#eaf6ec"),
                         (9, "4px", "#e3f0e5"), (9, "4px", "#e3f0e5"), (13, "5px", "#f0ead8")]
    )
    stitch = f"""
    <div class="quick-card" style="left:516px;top:240px;width:196px;padding:12px;border-radius:16px">
      <div style="display:flex;align-items:center;justify-content:space-between">
        <span style="display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:800;color:#24352b">
          <span style="width:18px;height:18px;border-radius:50%;background:#eaf6ec;color:#2f8a41;display:grid;place-items:center">{CHECK_SVG}</span>
          {stitch_label}
        </span>
        <span style="font-family:MONO;font-size:8.5px;font-weight:650;color:#2f8a41;background:#eaf6ec;border-radius:5px;padding:2px 5px;white-space:nowrap">{size_txt}</span>
      </div>
      <div style="margin-top:9px;padding:7px;border-radius:9px;background:#fbfcfa;border:1px solid #edf1ed">
        {stitch_rows}
      </div>
      <div style="margin-top:8px;display:flex;align-items:center;gap:4px;flex-wrap:wrap;font-size:9.5px;font-weight:650;color:#5d6b63">
        <span class="qk" style="height:20px;padding:0 5px;font-size:9px">Alt</span><span class="qk" style="height:20px;padding:0 5px;font-size:9px">Shift</span><span>{sib_txt}</span>
      </div>
    </div>"""

    stage = f"""
    <div class="stage">
      {browser('fieldnotes.example.com/packing-list', page, 'left:0;top:56px;width:500px;height:560px')}
      <div class="key-row" style="left:14px;top:8px">
        <span class="kbd pressed">Alt</span>
        <span class="kbd pressed">Shift</span>
        <span class="key-label">{key_label}</span>
      </div>
      <div class="toast" style="left:350px;top:8px">{CHECK_SVG}<span>{toast}</span></div>
      {stitch}
    </div>"""

    return f"""<!doctype html><html lang="{'zh-CN' if zh else 'en'}"><head><meta charset="utf-8">
    <style>{BASE_CSS}</style></head><body>
    <div class="slide">
      <div class="grid-bg"></div>
      {topbar(lang, '截图' if zh else 'SCREENSHOT', 5, total)}
      {copy}
      {stage}
    </div>
    </body></html>"""


# ---------------------------------------------------------------------------
# Slide 6 — Force paste on pages that block pasting
# ---------------------------------------------------------------------------
def slide6(lang, total=6):
    zh = lang == "zh"
    if zh:
        copy = copy_col(
            lang,
            "第 1 部分 · 复制文本",
            '禁止粘贴？<br><span class="accent">照样粘进去。</span>',
            "有些网站会拦截粘贴。开启强力粘贴后，Ctrl+V 照常生效，剪切板内容顺利进入输入框。",
            ["绕过网页的禁止粘贴限制", "支持 Ctrl+V 与右键粘贴", "可在设置中随时开关"],
        )
        site, nav = "晨间表单", ["概览", "消息", "设置"]
        page_title, page_sub = "意见反馈", "告诉我们你的想法，我们会尽快回复"
        field_label, placeholder = "留言内容", "写下你的反馈…"
        pasted = "感谢这款插件，日常复制效率提升了不少！<br>希望后续支持更多自定义选项。<br><br>—— 小陈"
        field_tag, toast, key_label, callout = "禁止粘贴的输入框", "粘贴成功", "强力粘贴", "已开启强力粘贴"
    else:
        copy = copy_col(
            lang,
            "PART 1 · TEXT COPY",
            'Paste blocked?<br><span class="accent">Paste anyway.</span>',
            "Some sites intercept paste. Switch on Force paste and Ctrl+V works as usual, dropping your clipboard straight into the field.",
            ["Bypasses paste-blocking pages", "Works with Ctrl+V and paste menu", "Toggle it on or off in settings"],
        )
        site, nav = "Formly", ["Overview", "Inbox", "Settings"]
        page_title, page_sub = "Send feedback", "Tell us what you think — we reply quickly"
        field_label, placeholder = "Message", "Write your feedback…"
        pasted = "Thanks for this extension — copying is so much faster now!<br>Looking forward to more customization options.<br><br>— Alex"
        field_tag, toast, key_label, callout = "Paste-blocked field", "Pasted", "Force paste", "Force paste on"

    nav_html = "".join(f"<span>{n}</span>" for n in nav)
    page = f"""
      <div style="padding:22px 28px 26px">
        <div style="display:flex;align-items:center;justify-content:space-between;padding-bottom:14px;border-bottom:1px solid #edf0ec">
          <div style="display:flex;align-items:center;gap:8px;font-weight:800;font-size:14px">
            <span style="width:21px;height:21px;border-radius:6px;background:#51b362;display:grid;place-items:center;color:#fff;font-size:10px;font-weight:800">F</span>{site}
          </div>
          <div style="display:flex;gap:16px;font-size:11.5px;color:#8a978e">{nav_html}</div>
        </div>
        <div style="margin-top:18px;font-size:26px;font-weight:800;letter-spacing:-.02em">{page_title}</div>
        <div style="margin-top:6px;font-size:12.5px;color:#8a978e">{page_sub}</div>
        <div class="hl-box" style="margin-top:34px;border-radius:14px">
          <span class="hl-tag" style="right:-6px;top:-30px">{field_tag}</span>
          <div class="dash-card" style="padding:16px 16px 18px;border-radius:14px">
            <div style="font-size:12px;font-weight:700;color:#46594c">{field_label}</div>
            <div style="margin-top:8px;min-height:168px;border-radius:11px;border:1.5px solid #51b362;box-shadow:0 0 0 3px rgba(81,179,98,.12);background:#fbfefb;padding:12px 14px;font-size:13.5px;line-height:1.72;color:#24352b">
              {pasted}<span class="caret" style="margin-left:2px"></span>
            </div>
            <div style="margin-top:14px;display:flex;align-items:center;justify-content:space-between">
              <span style="display:inline-flex;align-items:center;gap:5px;font-size:11px;font-weight:650;color:#2f8a41">
                <svg width="13" height="13" viewBox="0 0 13 13" fill="none"><circle cx="6.5" cy="6.5" r="5.6" stroke="#2f8a41" stroke-width="1.4"/><path d="M4 6.6l1.8 1.8L9.2 4.8" stroke="#2f8a41" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
                {'已绕过粘贴限制' if zh else 'Paste lock bypassed'}
              </span>
              <span style="height:30px;padding:0 14px;border-radius:9px;background:#51b362;color:#fff;font-size:11.5px;font-weight:700;display:inline-flex;align-items:center">{'提交反馈' if zh else 'Send'}</span>
            </div>
          </div>
        </div>
        <div style="margin-top:22px;display:grid;gap:9px">
          <div class="muted-line" style="width:88%"></div>
          <div class="muted-line" style="width:70%"></div>
        </div>
      </div>"""

    stage = f"""
    <div class="stage">
      {browser('formly.example.com/feedback', page, 'left:10px;top:52px;width:692px')}
      <div class="callout" style="left:-4px;top:14px">
        <svg viewBox="0 0 16 16" fill="none"><rect x="3" y="7" width="10" height="7" rx="2" stroke="currentColor" stroke-width="1.6"/><path d="M5.5 7V5.5a2.5 2.5 0 0 1 4.8-.9" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
        {callout}
      </div>
      <div class="key-row" style="right:36px;top:6px">
        <span class="kbd pressed">Ctrl</span>
        <span class="kbd pressed">V</span>
        <span class="key-label">{key_label}</span>
      </div>
      <div class="toast" style="right:14px;top:622px">{CHECK_SVG}<span>{toast}</span></div>
      {CURSOR_SVG.replace('class="cursor"', 'class="cursor" style="position:absolute;left:590px;top:394px"')}
    </div>"""

    return f"""<!doctype html><html lang="{'zh-CN' if zh else 'en'}"><head><meta charset="utf-8">
    <style>{BASE_CSS}</style></head><body>
    <div class="slide">
      <div class="grid-bg"></div>
      {topbar(lang, '复制文本' if zh else 'TEXT COPY', 6, total)}
      {copy}
      {stage}
    </div>
    </body></html>"""


# ---------------------------------------------------------------------------
# Slide 7 — Password quick view & copy
# ---------------------------------------------------------------------------
def slide7(lang, total=7):
    zh = lang == "zh"
    if zh:
        copy = copy_col(
            lang,
            "第 1 部分 · 复制文本",
            '密码框里，<br><span class="accent">一眼看清。</span>',
            "鼠标移到密码框旁的按钮，悬停即可查看明文，点击直接复制，且不会写入剪切板历史。",
            ["悬停即显示密码明文", "点击复制，不留历史记录", "自动识别页面上的密码框"],
        )
        site, nav = "极光账户", ["首页", "帮助", "注册"]
        title, sub = "登录账户", "欢迎回来，请输入你的账号信息"
        email_label, email_val = "邮箱", "hello@example.com"
        pwd_label, pwd_mask = "密码", "••••••••••••"
        pwd_plain = "AutoClip@2024"
        remember, forgot, submit = "记住我", "忘记密码？", "登录"
        callout, toast, tip_note = "悬停查看 · 点击复制", "密码已复制", "不会写入历史记录"
    else:
        copy = copy_col(
            lang,
            "PART 1 · TEXT COPY",
            'Peek inside<br><span class="accent">password fields.</span>',
            "Hover the eye button beside any password field to reveal it, and click to copy — without saving it to clipboard history.",
            ["Hover to reveal the password", "Click to copy, kept out of history", "Finds password fields automatically"],
        )
        site, nav = "Lumina", ["Home", "Help", "Sign up"]
        title, sub = "Welcome back", "Sign in to continue to your account"
        email_label, email_val = "Email", "hello@example.com"
        pwd_label, pwd_mask = "Password", "••••••••••••"
        pwd_plain = "AutoClip@2024"
        remember, forgot, submit = "Remember me", "Forgot password?", "Sign in"
        callout, toast, tip_note = "Hover to view · click to copy", "Password copied", "Never saved to history"

    nav_html = "".join(f"<span>{n}</span>" for n in nav)
    eye_svg = ('<svg width="17" height="17" viewBox="0 0 24 24" fill="none">'
               '<path d="M2.5 12C4.5 7.5 8 5.5 12 5.5C16 5.5 19.5 7.5 21.5 12C19.5 16.5 16 18.5 12 18.5C8 18.5 4.5 16.5 2.5 12Z" '
               'stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>'
               '<circle cx="12" cy="12" r="2.6" fill="currentColor"/></svg>')
    page = f"""
      <div style="padding:20px 28px 24px">
        <div style="display:flex;align-items:center;justify-content:space-between;padding-bottom:12px;border-bottom:1px solid #edf0ec">
          <div style="display:flex;align-items:center;gap:8px;font-weight:800;font-size:14px">
            <span style="width:21px;height:21px;border-radius:6px;background:#51b362;display:grid;place-items:center;color:#fff;font-size:10px;font-weight:800">L</span>{site}
          </div>
          <div style="display:flex;gap:16px;font-size:11.5px;color:#8a978e">{nav_html}</div>
        </div>
        <div style="margin-top:22px;display:flex;justify-content:center">
          <div style="width:470px;border-radius:16px;border:1px solid #e8ede7;background:#fff;padding:24px 28px 24px;box-shadow:0 18px 36px -22px rgba(20,70,35,.28)">
            <div style="font-size:24px;font-weight:800;letter-spacing:-.02em">{title}</div>
            <div style="margin-top:5px;font-size:12px;color:#8a978e">{sub}</div>
            <div style="margin-top:20px;font-size:11.5px;font-weight:700;color:#46594c">{email_label}</div>
            <div style="margin-top:6px;height:42px;border-radius:10px;border:1px solid #dfe6de;background:#fbfcfa;display:flex;align-items:center;padding:0 13px;font-size:13px;color:#24352b">{email_val}</div>
            <div style="margin-top:14px;display:flex;align-items:center;justify-content:space-between">
              <span style="font-size:11.5px;font-weight:700;color:#46594c">{pwd_label}</span>
              <span style="font-size:10.5px;color:#93a198">{tip_note}</span>
            </div>
            <div class="hl-box" style="margin-top:48px;border-radius:10px">
              <div style="height:42px;border-radius:10px;border:1.5px solid #51b362;box-shadow:0 0 0 3px rgba(81,179,98,.12);background:#fbfefb;display:flex;align-items:center;justify-content:space-between;padding:0 8px 0 13px">
                <span style="font-size:14px;letter-spacing:.12em;color:#24352b">{pwd_mask}</span>
                <span style="width:28px;height:28px;border-radius:7px;background:#eaf6ec;border:1px solid #b9d8bf;color:#2f8a41;display:grid;place-items:center">{eye_svg}</span>
              </div>
              <div style="position:absolute;left:14px;top:-38px;z-index:45;display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 11px;border-radius:8px;background:#1f2329;color:#fff;font-family:MONO;font-size:12px;font-weight:650;box-shadow:0 8px 18px -6px rgba(0,0,0,.45);white-space:nowrap">
                {pwd_plain}
                <span style="width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:5px solid #1f2329;position:absolute;left:16px;bottom:-5px"></span>
              </div>
            </div>
            <div style="margin-top:16px;display:flex;align-items:center;justify-content:space-between;font-size:11px;color:#6d7a71">
              <span style="display:inline-flex;align-items:center;gap:6px">
                <span style="width:13px;height:13px;border-radius:4px;border:1.5px solid #b9d8bf;background:#f2faf3;display:inline-block"></span>{remember}
              </span>
              <span style="color:#2f8a41;font-weight:650">{forgot}</span>
            </div>
            <div style="margin-top:18px;height:40px;border-radius:10px;background:#51b362;color:#fff;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:700">{submit}</div>
          </div>
        </div>
      </div>"""

    stage = f"""
    <div class="stage">
      {browser('lumina.example.com/sign-in' if not zh else 'lumina.example.com/login', page, 'left:10px;top:46px;width:692px')}
      <div class="callout" style="left:-2px;top:10px">
        <svg viewBox="0 0 16 16" fill="none"><path d="M1.5 8C3.2 4.6 5.6 3.2 8 3.2C10.4 3.2 12.8 4.6 14.5 8C12.8 11.4 10.4 12.8 8 12.8C5.6 12.8 3.2 11.4 1.5 8Z" stroke="currentColor" stroke-width="1.5"/><circle cx="8" cy="8" r="1.9" fill="currentColor"/></svg>
        {callout}
      </div>
      <div class="toast" style="right:14px;top:622px">{CHECK_SVG}<span>{toast}</span></div>
      {CURSOR_SVG.replace('class="cursor"', 'class="cursor" style="position:absolute;left:492px;top:374px"')}
    </div>"""

    return f"""<!doctype html><html lang="{'zh-CN' if zh else 'en'}"><head><meta charset="utf-8">
    <style>{BASE_CSS}</style></head><body>
    <div class="slide">
      <div class="grid-bg"></div>
      {topbar(lang, '复制文本' if zh else 'TEXT COPY', 7, total)}
      {copy}
      {stage}
    </div>
    </body></html>"""


# ---------------------------------------------------------------------------
# Promo tiles
# ---------------------------------------------------------------------------
PROMO_CSS = """
* { box-sizing: border-box; margin: 0; padding: 0; }
body { -webkit-font-smoothing: antialiased; }
.small {
  position: relative; width: 440px; height: 280px; overflow: hidden; color: #fff;
  font-family: FONT; background: linear-gradient(135deg, #2f8a41 0%, #3fa353 46%, #51b362 100%);
}
.small .orb { position: absolute; border-radius: 50%; background: rgba(255,255,255,.10); }
.small .dots { position: absolute; inset: 0; background-image: radial-gradient(rgba(255,255,255,.22) 1px, transparent 1.2px); background-size: 20px 20px; opacity: .55; }
.small-in { position: relative; z-index: 2; padding: 24px 26px; height: 100%; display: flex; flex-direction: column; }
.ps-brand { display: flex; align-items: center; gap: 10px; font-size: 16px; font-weight: 750; letter-spacing: -.01em; }
.ps-brand img { width: 34px; height: 34px; border-radius: 9px; box-shadow: 0 8px 18px -6px rgba(0,0,0,.35); }
.ps-toast {
  position: absolute; right: 22px; top: 24px; z-index: 3; display: inline-flex; align-items: center; gap: 5px;
  height: 26px; padding: 0 10px; border-radius: 999px; background: #fff; color: #2f8a41;
  font-size: 11px; font-weight: 750; box-shadow: 0 10px 22px -8px rgba(0,0,0,.35);
}
.ps-toast svg { width: 11px; height: 9px; }
.small h1 { margin-top: 22px; font-size: 41px; line-height: 1.02; letter-spacing: -.035em; font-weight: 830; }
.small h1 span { color: #d9f5df; }
.small p { margin-top: 10px; font-size: 12.5px; line-height: 1.5; color: rgba(255,255,255,.86); max-width: 320px; }
.ps-chips { margin-top: auto; display: flex; gap: 6px; flex-wrap: wrap; }
.ps-chip { height: 24px; padding: 0 9px; border-radius: 999px; background: rgba(255,255,255,.16); border: 1px solid rgba(255,255,255,.24); display: inline-flex; align-items: center; font-size: 10.5px; font-weight: 650; white-space: nowrap; }

.marquee {
  position: relative; width: 1400px; height: 560px; overflow: hidden; color: #14211a;
  font-family: FONT; background: #fafaf7;
}
.marquee::before {
  content: ""; position: absolute; inset: 0;
  background:
    radial-gradient(720px 620px at 86% 10%, rgba(81,179,98,.22), rgba(81,179,98,0) 68%),
    radial-gradient(520px 520px at 0% 100%, rgba(81,179,98,.12), rgba(81,179,98,0) 68%),
    linear-gradient(180deg, #fbfcf9, #f6f9f4);
}
.marquee .dots { position: absolute; inset: 0; background-image: radial-gradient(rgba(47,138,65,.14) 1px, transparent 1.1px); background-size: 26px 26px; -webkit-mask-image: radial-gradient(820px 640px at 78% 50%, #000 8%, transparent 78%); mask-image: radial-gradient(820px 640px at 78% 50%, #000 8%, transparent 78%); }
.mq-left { position: absolute; left: 84px; top: 46px; width: 570px; z-index: 5; }
.mq-brand { display: flex; align-items: center; gap: 11px; font-size: 21px; font-weight: 760; }
.mq-brand img { width: 42px; height: 42px; border-radius: 11px; box-shadow: 0 8px 20px -8px rgba(20,70,35,.35), 0 0 0 1px rgba(20,33,26,.06); }
.mq-eyebrow { margin-top: 22px; display: inline-flex; align-items: center; gap: 8px; height: 32px; padding: 0 13px; border-radius: 999px; background: #eaf6ec; color: #2f8a41; font-family: MONO; font-size: 11.5px; font-weight: 700; letter-spacing: .09em; }
.mq-eyebrow.zh { font-family: FONT; font-size: 13px; letter-spacing: .06em; }
.marquee h1 { margin-top: 14px; font-size: 74px; line-height: .98; letter-spacing: -.045em; font-weight: 840; }
.marquee h1.zh { font-size: 68px; line-height: 1.12; letter-spacing: -.02em; }
.marquee h1 span { display: block; background: linear-gradient(100deg,#2f8a41 0%,#51b362 82%); -webkit-background-clip: text; background-clip: text; color: transparent; }
.marquee .mq-lead { margin-top: 16px; font-size: 17px; line-height: 1.58; color: #5d6b63; max-width: 510px; }
.mq-feats { margin-top: 20px; display: grid; grid-template-columns: 1fr 1fr; gap: 9px 18px; max-width: 530px; }
.mq-feat { display: flex; align-items: center; gap: 9px; font-size: 14px; font-weight: 650; color: #24352b; }
.mq-feat .fi { width: 22px; height: 22px; }
.mq-foot { margin-top: 20px; display: flex; align-items: center; gap: 12px; font-size: 12.5px; color: #7b8a80; }
.mq-badge { display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 12px; border-radius: 999px; background: #fff; border: 1px solid #e0e8df; font-weight: 650; color: #46594c; box-shadow: 0 6px 14px -8px rgba(20,60,35,.25); }
.mq-stage { position: absolute; right: 54px; top: 58px; width: 660px; height: 470px; z-index: 4; }
""".replace("FONT", FONT_STACK).replace("MONO", MONO_STACK)


def promo_small(lang="en"):
    zh = lang == "zh"
    if zh:
        brand, toast = "自动剪切板", "已复制"
        title = '选中文字，<br><span>即刻复制。</span>'
        lead = "选中即复制、破解复制限制、可搜索的剪切板历史与元素截图。"
        chips = ["选中即复制", "破解复制限制", "元素截图"]
        title_cls = ' class="zh"'
    else:
        brand, toast = "Auto Clipboard", "Copied"
        title = "Select it.<br><span>It's copied.</span>"
        lead = "Copy on select, copy locks gone, searchable history and element screenshots."
        chips = ["Auto copy", "Bypass copy locks", "Element screenshot"]
        title_cls = ""
    chips_html = "".join(f'<span class="ps-chip">{c}</span>' for c in chips)
    return f"""<!doctype html><html lang="{'zh-CN' if zh else 'en'}"><head><meta charset="utf-8"><style>{PROMO_CSS}
    .small h1.zh {{ font-size: 34px; letter-spacing: -.02em; line-height: 1.16; }}
    .small h1.zh span {{ color: #d9f5df; }}
    </style></head><body>
    <div class="small">
      <div class="orb" style="width:230px;height:230px;right:-70px;top:-80px"></div>
      <div class="orb" style="width:170px;height:170px;left:-60px;bottom:-80px"></div>
      <div class="dots"></div>
      <div class="ps-toast">{CHECK_SVG}<span>{toast}</span></div>
      <div class="small-in">
        <div class="ps-brand">{icon_img(34, 9)}<span>{brand}</span></div>
        <h1{title_cls}>{title}</h1>
        <p>{lead}</p>
        <div class="ps-chips">{chips_html}</div>
      </div>
    </div>
    </body></html>"""


def promo_marquee(lang="en"):
    zh = lang == "zh"

    page = f"""
      <div style="padding:20px 26px 24px">
        <div style="display:flex;align-items:center;justify-content:space-between;padding-bottom:12px;border-bottom:1px solid #edf0ec">
          <div style="display:flex;align-items:center;gap:8px;font-weight:800;font-size:14px">
            <span style="width:21px;height:21px;border-radius:6px;background:#51b362;display:grid;place-items:center;color:#fff;font-size:10px;font-weight:800">F</span>{'拾光笔记' if zh else 'Field Notes'}
          </div>
          <div style="display:flex;gap:16px;font-size:11.5px;color:#8a978e">{'<span>文章</span><span>旅行</span><span>关于</span>' if zh else '<span>Essays</span><span>Travel</span><span>About</span>'}</div>
        </div>
        <div style="margin-top:16px;font-size:25px;font-weight:800;letter-spacing:-.02em">{'城市里慢下来的清晨' if zh else 'A slower morning in the city'}</div>
        <div style="margin-top:14px;font-size:16px;line-height:1.8;color:#2c372f">
          <span class="sel">{'最好的清晨从不需要计划 —— 一杯热茶、一条安静的小街，还有几页书。' if zh else 'The best mornings start without a plan — a warm cup, a quiet street, and a few pages.'}</span>
        </div>
        <div style="margin-top:62px;display:flex;gap:12px">
          <div style="flex:1;height:112px;border-radius:12px;background:linear-gradient(120deg,#dcefdc,#bfe2c4 45%,#f0e6cf);position:relative;overflow:hidden">
            <div style="position:absolute;left:18px;bottom:14px;width:86px;height:38px;border-radius:19px 19px 6px 6px;background:rgba(47,138,65,.22)"></div>
            <div style="position:absolute;right:24px;bottom:14px;width:52px;height:52px;border-radius:50%;background:rgba(255,255,255,.55)"></div>
          </div>
          <div style="flex:1;border-radius:12px;border:1px solid #edf0ed;padding:12px;display:flex;flex-direction:column;gap:8px;justify-content:center">
            <div class="muted-line" style="width:88%"></div>
            <div class="muted-line" style="width:72%"></div>
            <div class="muted-line" style="width:80%"></div>
            <div class="muted-line" style="width:54%"></div>
          </div>
        </div>
      </div>"""

    history = f"""
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px">
        <span style="font-size:12px;font-weight:800;color:#24352b">{'剪切板' if zh else 'Clipboard'}</span>
        <span class="qkeys"><span class="qk">Alt</span><span class="qk">Shift</span><span class="qk">V</span></span>
      </div>
      <div style="height:26px;border-radius:8px;border:1px solid #e6ebe6;display:flex;align-items:center;padding:0 8px;font-size:10px;color:#9aa69e">{'搜索剪切板历史' if zh else 'Search clipboard history'}</div>
      <div style="display:flex;gap:4px;margin-top:6px">
        <span style="height:20px;padding:0 7px;border-radius:999px;background:#51b362;color:#fff;font-size:9px;font-weight:700;display:flex;align-items:center">{'全部' if zh else 'All'}</span>
        <span style="height:20px;padding:0 7px;border-radius:999px;border:1px solid #e6ebe6;color:#6d7a71;font-size:9px;font-weight:600;display:flex;align-items:center">{'链接' if zh else 'Link'}</span>
        <span style="height:20px;padding:0 7px;border-radius:999px;border:1px solid #e6ebe6;color:#6d7a71;font-size:9px;font-weight:600;display:flex;align-items:center">{'邮箱' if zh else 'Email'}</span>
        <span style="height:20px;padding:0 7px;border-radius:999px;border:1px solid #e6ebe6;color:#6d7a71;font-size:9px;font-weight:600;display:flex;align-items:center">JSON</span>
      </div>
      <div style="display:grid;gap:4px;margin-top:6px;min-width:0">
        <div style="border-radius:8px;border:1px solid #d9ecdd;background:#f5faf6;padding:6px 8px;border-left:3px solid #51b362;min-width:0;overflow:hidden">
          <div style="font-size:9.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">https://github.com/wangmeijian/auto_clipboard</div>
          <div style="margin-top:2px;font-size:8px;color:#93a097;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"><span style="background:#e7f4e9;color:#2f8a41;padding:1px 4px;border-radius:4px;font-weight:700">{'链接' if zh else 'Link'}</span> · github.com</div>
        </div>
        <div style="border-radius:8px;border:1px solid #edf0ed;padding:6px 8px;border-left:3px solid #8b5cf6;min-width:0;overflow:hidden">
          <div style="font-size:9.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">hello@example.com</div>
          <div style="margin-top:2px;font-size:8px;color:#93a097;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"><span style="background:#f0eaff;color:#6d3fd4;padding:1px 4px;border-radius:4px;font-weight:700">{'邮箱' if zh else 'Email'}</span> · mail.google.com</div>
        </div>
      </div>"""

    stage = f"""
    <div class="mq-stage">
      {browser('fieldnotes.example.com/morning', page, 'left:70px;top:38px;width:590px')}
      <div class="callout" style="left:44px;top:4px;height:32px;font-size:12px">
        <svg viewBox="0 0 16 16" fill="none" style="width:14px;height:14px"><rect x="3" y="7" width="10" height="7" rx="2" stroke="currentColor" stroke-width="1.6"/><path d="M5.5 7V5.5a2.5 2.5 0 0 1 4.8-.9" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
        {'已解除复制限制' if zh else 'Copy lock removed'}
      </div>
      <div class="toast" style="right:26px;top:270px;height:34px;font-size:13px">{CHECK_SVG}<span>{'已复制' if zh else 'Copied'}</span></div>
      <div class="quick-card" style="left:-4px;top:256px;width:320px;padding:12px 14px;border-radius:16px;overflow:hidden">
        {history}
      </div>
      <div class="key-row" style="right:30px;top:4px">
        <span class="kbd pressed" style="height:34px;font-size:13px">Ctrl</span>
        <span class="kbd" style="height:34px;font-size:13px">Alt</span>
      </div>
    </div>"""

    eyebrow_cls = "mq-eyebrow zh" if zh else "mq-eyebrow"
    title_cls = "zh" if zh else ""
    eyebrow = '免费 · 开源 · 支持 CHROME 和 EDGE' if zh else 'FREE · OPEN SOURCE · CHROME &amp; EDGE'
    title = '选中文字，<span>即刻复制。</span>' if zh else "Select it.<span>It's copied.</span>"
    lead = ('自动复制、破解复制限制、可搜索的剪切板历史与一键元素截图 —— 轻量插件，一次拥有。'
            if zh else
            'Auto copy, copy restrictions gone, searchable clipboard history and one-key element screenshots — in one lightweight extension.')
    feats = (['选中即复制并清理文本', '破解复制与粘贴限制', '可搜索的剪切板历史', '元素截图与长图拼接']
             if zh else
             ['Copy on select &amp; clean text', 'Bypass copy &amp; paste locks', 'Searchable clipboard history', 'Element screenshots &amp; stitching'])
    feats_html = "".join(f'<div class="mq-feat">{check_icon()}<span>{f}</span></div>' for f in feats)
    foot_badge = 'Chrome 与 Edge' if zh else 'Chrome &amp; Edge'
    foot_text = '自 2022 年服务 50,000+ 用户 · 数据仅保存在本地' if zh else '50,000+ users since 2022 · Your data stays local'

    return f"""<!doctype html><html lang="{'zh-CN' if zh else 'en'}"><head><meta charset="utf-8"><style>{BASE_CSS}{PROMO_CSS}</style></head><body>
    <div class="marquee">
      <div class="dots"></div>
      <div class="mq-left">
        <div class="mq-brand">{icon_img(42, 11)}<span>{'自动剪切板' if zh else 'Auto Clipboard'}</span></div>
        <span class="{eyebrow_cls}">{eyebrow}</span>
        <h1 class="{title_cls}">{title}</h1>
        <p class="mq-lead">{lead}</p>
        <div class="mq-feats">
          {feats_html}
        </div>
        <div class="mq-foot">
          <span class="mq-badge">{foot_badge}</span>
          <span>{foot_text}</span>
        </div>
      </div>
      {stage}
    </div>
    </body></html>"""


SLIDES = [
    ("01", "01-select-to-copy.png", slide1),
    ("02", "02-drag-select-copy.png", slide2),
    ("03", "03-clipboard-history.png", slide3),
    ("04", "04-element-screenshot.png", slide4),
    ("05", "05-stitch-screenshot.png", slide5),
    ("06", "06-force-paste.png", slide6),
    ("07", "07-password-peek.png", slide7),
]

TARGETS = {
    "Chrome": {
        "slide_count": 5,
        "promos": [
            ("small-promo-440x280-en.jpg", lambda: promo_small("en"), 440, 280, "jpeg"),
            ("marquee-promo-1400x560-en.jpg", lambda: promo_marquee("en"), 1400, 560, "jpeg"),
            ("marquee-promo-1400x560-zh.jpg", lambda: promo_marquee("zh"), 1400, 560, "jpeg"),
        ],
    },
    "Edge": {
        "slide_count": 6,
        "promos": [
            ("small-promo-440x280-en.png", lambda: promo_small("en"), 440, 280, "png"),
            ("small-promo-440x280-zh.png", lambda: promo_small("zh"), 440, 280, "png"),
            ("marquee-promo-1400x560-en.png", lambda: promo_marquee("en"), 1400, 560, "png"),
            ("marquee-promo-1400x560-zh.png", lambda: promo_marquee("zh"), 1400, 560, "png"),
        ],
    },
}


def render_html(browser_ctx, html, out_path, width, height, fmt="png", quality=93):
    page = browser_ctx.new_page()
    page.set_viewport_size({"width": width, "height": height})
    page.set_content(html, wait_until="load")
    page.evaluate("document.fonts.ready")
    page.wait_for_timeout(150)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    if fmt == "jpeg":
        page.screenshot(path=str(out_path), type="jpeg", quality=quality)
    else:
        page.screenshot(path=str(out_path), type="png")
    page.close()
    print(f"  wrote {out_path.relative_to(ROOT)} ({width}x{height})")


def render_target(browser, target_name, only=""):
    target = TARGETS[target_name]
    base = MATERIALS / target_name
    slide_count = target["slide_count"]
    for idx, filename, fn in SLIDES:
        if int(idx) > slide_count:
            continue
        for lang in ("zh", "en"):
            key = f"{idx}-{lang}"
            if only and only not in key:
                continue
            out = base / "screenshots" / lang / filename
            ctx = browser.new_context(viewport={"width": 1280, "height": 800},
                                      device_scale_factor=1,
                                      locale="zh-CN" if lang == "zh" else "en-US")
            render_html(ctx, fn(lang, slide_count), out, 1280, 800)
            ctx.close()
    for filename, fn, width, height, fmt in target["promos"]:
        if only and only not in "promo" and only not in filename:
            continue
        out = base / "promo" / filename
        ctx = browser.new_context(viewport={"width": width, "height": height},
                                  device_scale_factor=1, locale="en-US")
        render_html(ctx, fn(), out, width, height, fmt=fmt)
        ctx.close()


def main():
    only = sys.argv[1] if len(sys.argv) > 1 else ""
    target_only = sys.argv[2] if len(sys.argv) > 2 else ""
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for target_name in TARGETS:
            if target_only and target_only != target_name:
                continue
            render_target(browser, target_name, only)
        browser.close()


if __name__ == "__main__":
    main()
