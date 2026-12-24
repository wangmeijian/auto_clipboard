(() => {
  const STORAGE_KEY = 'ac-lang';

  const dict = {
    en: {
      title: 'Auto Clipboard — Select to copy. Copy restrictions, gone.',
      'nav.demo': 'Demo', 'nav.screenshot': 'Screenshot', 'nav.privacy': 'Privacy',
      'tour.eyebrow': 'See it in action',
      'tour.title': 'Seven screens, one calmer way to copy & paste.',
      'tour.lead': 'Every panel below comes straight from the extension — the copy beside it is live text.',
      'tour.1.kicker': 'Text copy', 'tour.1.title': "Select it. It's copied.",
      'tour.1.desc': 'Highlight any text and it lands in your clipboard instantly — even on sites that block selection and copying.',
      'tour.1.p1': 'Copy on select', 'tour.1.p2': 'Bypasses copy & selection locks', 'tour.1.p3': 'Strips copyright tails and extra line breaks',
      'tour.2.kicker': 'Drag-select', 'tour.2.title': 'Hold Ctrl. Swipe to copy.',
      'tour.2.desc': "Hover over text or an image, hold Ctrl and sweep across it word by word. Release and it's copied.",
      'tour.2.p1': 'Works on text and images', 'tour.2.p2': 'Custom shortcut key & highlight color', 'tour.2.p3': 'Copied images skip history',
      'tour.3.kicker': 'History & quick panel', 'tour.3.title': 'Copied it? Find it again.',
      'tour.3.desc': 'Search, pin and filter everything you copy. Press Alt+Shift+V to fill any field in one click.',
      'tour.3.p1': 'Search, pin & filter by type', 'tour.3.p2': 'Detects links, emails, colors and JSON', 'tour.3.p3': 'Quick panel with Alt+Shift+V',
      'tour.4.kicker': 'Element screenshot', 'tour.4.title': 'Hold Alt. Snap any element.',
      'tour.4.desc': 'Hover any element to highlight its exact bounds. Release to capture and copy it straight to the clipboard.',
      'tour.4.p1': 'Precise element highlight', 'tour.4.p2': 'Release to capture & copy', 'tour.4.p3': 'Screenshots stay out of history',
      'tour.5.kicker': 'Stitching', 'tour.5.title': 'Long pages, stitched whole.',
      'tour.5.desc': 'Tall or wide elements scroll and stitch automatically. Hold Shift to combine adjacent sibling elements.',
      'tour.5.p1': 'Auto-scroll & stitch tall or wide elements', 'tour.5.p2': 'Shift + hover sibling elements', 'tour.5.p3': 'Copies instantly, no history clutter',
      'tour.6.kicker': 'Force paste', 'tour.6.title': 'Paste blocked? Paste anyway.',
      'tour.6.desc': 'Some sites block pasting. Turn on Force paste and Ctrl+V drops your clipboard straight into the field.',
      'tour.6.p1': 'Bypasses paste-blocking pages', 'tour.6.p2': 'Ctrl+V and right-click paste', 'tour.6.p3': 'Toggle anytime in settings',
      'tour.7.kicker': 'Password peek', 'tour.7.title': 'Peek inside password fields.',
      'tour.7.desc': 'Hover the eye button beside any password field to reveal it, and click to copy — without saving it to clipboard history.',
      'tour.7.p1': 'Hover to reveal the password', 'tour.7.p2': 'Click to copy, kept out of history', 'tour.7.p3': 'Finds password fields automatically',
      'hero.eyebrow': 'Free · Open source · Chrome & Edge',
      'hero.title1': 'Select it.', 'hero.title2': "It's copied.",
      'hero.lead': 'Highlight any text and it lands in your clipboard. Copy locks on stubborn websites are removed, and everything you copy is kept in a searchable history.',
      'hero.stat': 'users since 2022', 'hero.toast': '✓ Copied',
      'cta.chrome': 'Add to Chrome', 'cta.edge': 'Add to Edge',
      'privacy.title': 'Your clipboard stays yours.',
      'privacy.d': 'All data is stored locally in your browser. Nothing is uploaded, ever. The code is fully open source under the MIT license — read it, fork it, improve it.',
      'privacy.cta': 'View source on GitHub',
      'support.title': 'Buy me a coffee ☕',
      'support.d': 'Auto Clipboard is free and maintained in spare time. If it saves you a few clicks a day, consider supporting it.',
      'footer.note': 'For research and learning only. Please use responsibly.'
    },
    zh: {
      title: '自动剪切板 — 选中即复制，破解复制限制',
      'nav.demo': '演示', 'nav.screenshot': '截图', 'nav.privacy': '隐私',
      'tour.eyebrow': '实际效果',
      'tour.title': '七张图，看懂复制粘贴的正确姿势。',
      'tour.lead': '以下画面全部来自插件真实界面，旁边的说明是网页原生文字，任何屏幕都清晰。',
      'tour.1.kicker': '文本复制', 'tour.1.title': '选中文字，即刻复制。',
      'tour.1.desc': '划选任意文字立刻进入剪切板，禁止选中、禁止复制的网页也照常生效。',
      'tour.1.p1': '选中即自动复制', 'tour.1.p2': '破解复制 / 选中限制', 'tour.1.p3': '自动去掉版权尾巴与多余空行',
      'tour.2.kicker': '划选复制', 'tour.2.title': '按住 Ctrl，逐词划选。',
      'tour.2.desc': '悬停在文字或图片上，按住 Ctrl 移动鼠标逐词划选，松开即复制。',
      'tour.2.p1': '文字与图片都能划选复制', 'tour.2.p2': '快捷键与高亮色可自定义', 'tour.2.p3': '图片复制不进历史记录',
      'tour.3.kicker': '历史与快捷面板', 'tour.3.title': '复制过的，随时找回。',
      'tour.3.desc': '搜索、置顶、按类型筛选复制记录；按 Alt+Shift+V 呼出面板，一键填充输入框。',
      'tour.3.p1': '搜索 / 置顶 / 按类型筛选', 'tour.3.p2': '自动识别链接、邮箱、颜色、JSON', 'tour.3.p3': '快捷面板 Alt+Shift+V 一键填充',
      'tour.4.kicker': '元素截图', 'tour.4.title': '按住 Alt，元素截图。',
      'tour.4.desc': '悬停任意元素高亮精准边界，松开快捷键立即截图并复制到剪切板。',
      'tour.4.p1': '悬停高亮，精准识别边界', 'tour.4.p2': '松开即截图并复制', 'tour.4.p3': '截图不计入历史记录',
      'tour.5.kicker': '长图拼接', 'tour.5.title': '超长元素，自动拼接。',
      'tour.5.desc': '超长或超宽元素自动分段滚动拼接；按住 Shift 依次悬停可合并相邻兄弟元素。',
      'tour.5.p1': '超长 / 超宽元素自动拼接', 'tour.5.p2': 'Shift + 快捷键连选相邻元素', 'tour.5.p3': '松开即复制，截图不进历史',
      'tour.6.kicker': '强力粘贴', 'tour.6.title': '禁止粘贴？照样粘进去。',
      'tour.6.desc': '有些网站会拦截粘贴。开启强力粘贴，Ctrl+V 照常生效，内容顺利进入输入框。',
      'tour.6.p1': '绕过网页的禁止粘贴限制', 'tour.6.p2': '支持 Ctrl+V 与右键粘贴', 'tour.6.p3': '可在设置中随时开关',
      'tour.7.kicker': '查看密码', 'tour.7.title': '密码框里，一眼看清。',
      'tour.7.desc': '鼠标移到密码框旁的按钮，悬停即可查看明文，点击直接复制，且不会写入剪切板历史。',
      'tour.7.p1': '悬停即显示密码明文', 'tour.7.p2': '点击复制，不留历史记录', 'tour.7.p3': '自动识别页面上的密码框',
      'hero.eyebrow': '免费 · 开源 · 支持 Chrome 与 Edge',
      'hero.title1': '选中文字，', 'hero.title2': '即刻复制。',
      'hero.lead': '划选任意文字，立刻进入剪切板。自动破解网页的复制限制，并把复制过的内容保存为可搜索的历史记录。',
      'hero.stat': '用户，自 2022 年起', 'hero.toast': '✓ 已复制',
      'cta.chrome': '添加到 Chrome', 'cta.edge': '添加到 Edge',
      'privacy.title': '你的剪切板，只属于你。',
      'privacy.d': '所有数据仅保存在你的浏览器本地，不会上传任何内容。代码基于 MIT 协议完全开源——欢迎阅读、Fork 与改进。',
      'privacy.cta': '在 GitHub 查看源码',
      'support.title': '请我喝杯咖啡 ☕',
      'support.d': '自动剪切板免费开源，业余时间维护。如果它每天帮你省下几次点击，欢迎支持一下。',
      'footer.note': '仅用于研究学习，请勿用于非法用途。'
    }
  };

  const supported = Object.keys(dict);

  const detect = () => {
    let saved = null;
    try { saved = localStorage.getItem(STORAGE_KEY); } catch (_) { /* storage unavailable */ }
    if (supported.includes(saved)) return saved;
    return (navigator.language || 'en').toLowerCase().startsWith('zh') ? 'zh' : 'en';
  };

  const apply = (lang) => {
    const t = dict[lang];
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
    document.title = t.title;
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const value = t[el.dataset.i18n];
      if (value !== undefined) el.textContent = value;
    });
    document.querySelectorAll('.lang button').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.lang === lang));
    });
    try { localStorage.setItem(STORAGE_KEY, lang); } catch (_) { /* ignore */ }
  };

  document.querySelectorAll('.lang button').forEach((btn) => {
    btn.addEventListener('click', () => apply(btn.dataset.lang));
  });

  document.getElementById('year').textContent = new Date().getFullYear();
  apply(detect());
})();
