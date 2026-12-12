function applyFrontier() {
  const root = document.documentElement;
  if (!root || root.hasAttribute('data-frontier')) return;

  const style = document.createElement('style');
  style.id = 'frontier-codex-theme';
  style.textContent = FRONTIER_STYLES;
  root.append(style);
  root.setAttribute('data-frontier', '2.5.0');

  const activeAttribute = 'data-app-action-sidebar-thread-active';
  const pageSelector = '[data-app-shell-main-surface]:not([data-app-shell-active-page="false"], [data-app-shell-active-page="false"] *)';
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let cue = null;
  let queued = false;

  const motionOff = () =>
    document.hidden || reducedMotion.matches || root.dataset.reducedMotion === 'true';

  function setAttrIfChanged(el, name, val) {
    if (el.getAttribute(name) !== val) el.setAttribute(name, val);
  }
  function setVarIfChanged(el, name, val) {
    if (el.style.getPropertyValue(name) !== val) el.style.setProperty(name, val);
  }

  /* ==================== 1. 会话/主题切换顶部双层快门光带 + 锐利光学扫描刃 ==================== */
  function animateThemeShutter() {
    if (motionOff() || !document.body) return;
    document.getElementById('frontier-shutter-veil')?.remove();
    const veil = document.createElement('div');
    veil.id = 'frontier-shutter-veil';
    veil.setAttribute('aria-hidden', 'true');
    document.body.append(veil);
    const anim = veil.animate(
      [
        { transform: 'translateX(-60%)', opacity: 0.94 },
        { transform: 'translateX(60%)', opacity: 0.18 }
      ],
      { duration: 360, easing: 'cubic-bezier(.7, 0, .2, 1)' }
    );
    anim.finished.then(
      () => veil.remove(),
      () => veil.remove()
    );
  }

  function ensureGridLayer(page) {
    if (!page) return;
    if (!page.querySelector('#frontier-grid-layer')) {
      const layer = document.createElement('div');
      layer.id = 'frontier-grid-layer';
      layer.setAttribute('aria-hidden', 'true');
      page.append(layer);
    }
  }

  function animatePage() {
    if (queued || motionOff()) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      if (motionOff()) return;
      const page = document.querySelector(pageSelector);
      if (!page) return;
      ensureGridLayer(page);

      cue?.remove();
      cue = document.createElement('div');
      cue.setAttribute('aria-hidden', 'true');
      cue.style.cssText =
        'position:absolute;inset:0 0 auto;height:3px;z-index:5;pointer-events:none;transform-origin:left;' +
        'background:linear-gradient(90deg,transparent 0%,var(--frontier-trace) 24%,var(--frontier-yellow) 76%,transparent 100%)';
      page.append(cue);
      const current = cue;
      const animation = cue.animate(
        [
          { transform: 'translateX(-18%) scaleX(.18)', opacity: 0 },
          { transform: 'translateX(0) scaleX(.92)', opacity: 0.95, offset: 0.42 },
          { transform: 'translateX(12%) scaleX(1)', opacity: 0 }
        ],
        { duration: 340, easing: 'cubic-bezier(.7, 0, .2, 1)' }
      );
      animation.finished.then(
        () => current.remove(),
        () => current.remove()
      );

      // 主内容区极轻量水平落位（对齐 endfield-ui snap 曲线，播完即清除 transform）
      const scrollHost = page.querySelector('[data-app-action-timeline-scroll], .main-scroll');
      if (scrollHost) {
        scrollHost.animate(
          [
            { transform: 'translateX(8px)', opacity: 0.88 },
            { transform: 'translateX(0)', opacity: 1 }
          ],
          { duration: 260, easing: 'cubic-bezier(.16, 1, .3, 1)' }
        );
      }
    });
  }

  /* ==================== 1.5 实时空心会话编号水印 + 阅读进度细线 + 打字遥测脉冲 + 瞬闪黄波 ==================== */
  let lastWmNo = '';
  let wmRaf = 0;
  function scrambleWatermark(noEl, finalText) {
    if (wmRaf) cancelAnimationFrame(wmRaf);
    if (motionOff()) {
      noEl.textContent = finalText;
      return;
    }
    const start = performance.now();
    const dur = 340;
    const digits = '0123456789';
    let lastTick = 0;
    function step(now) {
      const p = Math.min(1, (now - start) / dur);
      if (p >= 1) {
        noEl.textContent = finalText;
        wmRaf = 0;
        return;
      }
      if (now - lastTick >= 32) {
        lastTick = now;
        const locked = Math.floor(p * finalText.length);
        let out = '';
        for (let i = 0; i < finalText.length; i++) {
          out += i < locked ? finalText[i] : digits[(Math.floor(now / 32) + i * 3) % 10];
        }
        if (noEl.textContent !== out) noEl.textContent = out;
      }
      wmRaf = requestAnimationFrame(step);
    }
    wmRaf = requestAnimationFrame(step);
  }

  function syncThreadWatermark() {
    const page = document.querySelector(pageSelector);
    if (!page) return;
    ensureGridLayer(page);
    const rows = [...document.querySelectorAll('[data-app-action-sidebar-thread-row]')];
    const idx = rows.findIndex((r) => r.getAttribute(activeAttribute) === 'true');
    let wm = page.querySelector('#frontier-thread-watermark');
    if (idx < 0 || page.querySelector('[data-settings-panel]')) {
      if (wm) wm.classList.remove('is-visible');
      return;
    }
    const noStr = String(idx + 1).padStart(3, '0');
    if (!wm) {
      wm = document.createElement('div');
      wm.id = 'frontier-thread-watermark';
      wm.setAttribute('aria-hidden', 'true');
      const noEl = document.createElement('span');
      noEl.className = 'ef-wm-no';
      const tagEl = document.createElement('span');
      tagEl.className = 'ef-wm-tag';
      wm.append(noEl, tagEl);
      page.append(wm);
    }
    wm.classList.add('is-visible');
    if (lastWmNo !== noStr) {
      lastWmNo = noStr;
      scrambleWatermark(wm.querySelector('.ef-wm-no'), noStr);
      wm.querySelector('.ef-wm-tag').textContent = '// THREAD ' + noStr;
    }
  }

  /* ==================== 1.55 左上角当前项目自适应背景水印（精准关联项目、响应窗口宽度与顶栏高度） ==================== */
  const threadProjectCache = new Map();
  const urlProjectCache = new Map();
  const genericProjectRe = /^(project|projects|no project|don't work in a project|项目|无项目|不使用项目|选择项目)$/i;
  let lastProjName = '';
  let projResizeObs = null;
  let projResizeHost = null;
  let projResizeRaf = 0;

  function cleanProjectLabel(raw) {
    if (!raw) return '';
    const cleaned = String(raw).replace(/\u200b/g, '').replace(/\s+/g, ' ').trim();
    if (!cleaned || genericProjectRe.test(cleaned)) return '';
    return cleaned;
  }

  function readProjectRowLabel(projRow) {
    if (!projRow) return '';
    const attrLabel = cleanProjectLabel(projRow.getAttribute('data-app-action-sidebar-project-label'));
    if (attrLabel) return attrLabel;
    // 兜底提取可见文本，严格跳过按钮与图标槽
    let text = '';
    for (const child of projRow.childNodes) {
      if (child.nodeType === 3) {
        text += ' ' + child.textContent;
      } else if (child.nodeType === 1) {
        if (child.matches('button, svg, [data-sidebar-project-container-id]')) continue;
        if (child.querySelector('button') && !child.matches('span, p, div[title]')) continue;
        text += ' ' + (child.textContent || '');
      }
    }
    return cleanProjectLabel(text);
  }

  function resolveProjectFromList(listEl) {
    if (!listEl) return '';
    const pid = listEl.getAttribute('data-app-action-sidebar-project-list-id');
    if (pid) {
      const row = document.querySelector(
        '[data-app-action-sidebar-project-row][data-app-action-sidebar-project-id="' + CSS.escape(pid) + '"]'
      );
      const label = readProjectRowLabel(row);
      if (label) return label;
    }
    // 兼容精简 DOM（列表紧跟项目行且未填 project-id）
    let prev = listEl.previousElementSibling;
    while (prev) {
      if (prev.matches('[data-app-action-sidebar-project-row]')) return readProjectRowLabel(prev);
      if (prev.matches('[data-app-action-sidebar-section], [data-app-action-sidebar-section-heading], [data-app-action-sidebar-project-list-id]')) break;
      prev = prev.previousElementSibling;
    }
    return '';
  }

  function resolveProjectFromPicker(page) {
    const picker = page?.querySelector?.('[data-chatgpt-project-picker]');
    if (!picker) return '';
    const aria = picker.getAttribute('aria-label') || '';
    const m = aria.match(/(?:Change project|更改项目|切换项目)\s*[:：]\s*(.+)$/i);
    if (m) return cleanProjectLabel(m[1]);
    if (picker.getAttribute('data-chatgpt-project-picker') === 'true') {
      return cleanProjectLabel(picker.textContent);
    }
    return '';
  }

  function resolveCurrentProjectName(page) {
    if (!page || page.querySelector('[data-settings-panel]')) return '';
    const activeRows = [...document.querySelectorAll('[data-app-action-sidebar-thread-row][' + activeAttribute + '="true"]')];

    // 1. 优先匹配位于项目列表容器内的激活会话行
    for (const row of activeRows) {
      const list = row.closest('[data-app-action-sidebar-project-list-id]');
      if (list) {
        const name = resolveProjectFromList(list);
        if (name) {
          const tid = row.getAttribute('data-app-action-sidebar-thread-id');
          if (tid) threadProjectCache.set(tid, name);
          urlProjectCache.set(location.href, name);
          return name;
        }
      }
    }

    // 2. 若激活会话处于置顶区（Pinned），通过 thread-id 反查其所属项目列表或缓存
    for (const row of activeRows) {
      const tid = row.getAttribute('data-app-action-sidebar-thread-id');
      if (tid) {
        const twin = document.querySelector(
          '[data-app-action-sidebar-project-list-id] [data-app-action-sidebar-thread-row][data-app-action-sidebar-thread-id="' + CSS.escape(tid) + '"]'
        );
        if (twin) {
          const name = resolveProjectFromList(twin.closest('[data-app-action-sidebar-project-list-id]'));
          if (name) {
            threadProjectCache.set(tid, name);
            urlProjectCache.set(location.href, name);
            return name;
          }
        }
        if (row.getAttribute('data-app-action-sidebar-thread-pinned') === 'true' && threadProjectCache.has(tid)) {
          return threadProjectCache.get(tid);
        }
      }
    }

    // 3. 兜底检查页面内项目选择器（适用于项目内新建会话或云端项目会话）
    const pickerName = resolveProjectFromPicker(page);
    if (pickerName) {
      urlProjectCache.set(location.href, pickerName);
      return pickerName;
    }

    // 4. 若当前激活会话明确不在任何项目列表内，则属于无项目对话，不显示项目水印
    if (activeRows.length > 0) {
      urlProjectCache.delete(location.href);
      return '';
    }

    // 5. 侧栏折叠导致列表暂未挂载时，保留同 URL 已解析的项目名（新会话页除外）
    const onNewChat = Boolean(document.querySelector('[data-sidebar-destination="new-chat"][aria-current="page"]'));
    if (!onNewChat && document.querySelector('[data-app-shell-sidebar-open="false"]')) {
      return urlProjectCache.get(location.href) || '';
    }
    return '';
  }

  function measureVisualUnits(text) {
    let units = 0;
    for (const ch of text) {
      units += ch.charCodeAt(0) > 0x2e80 ? 1.8 : 1;
    }
    return units;
  }

  function ensureProjectResizeObserver(page) {
    if (typeof ResizeObserver === 'undefined' || !page) return;
    if (projResizeHost === page && projResizeObs) return;
    if (projResizeObs) projResizeObs.disconnect();
    projResizeHost = page;
    projResizeObs = new ResizeObserver(() => {
      if (projResizeRaf) return;
      projResizeRaf = requestAnimationFrame(() => {
        projResizeRaf = 0;
        syncProjectWatermark();
      });
    });
    projResizeObs.observe(page);
  }

  function syncProjectWatermark() {
    const page = document.querySelector(pageSelector);
    if (!page) return;
    ensureProjectResizeObserver(page);

    const projectName = resolveCurrentProjectName(page);
    let el = page.querySelector('#frontier-project-watermark');
    const pageRect = page.getBoundingClientRect();

    // 窄分屏或极低高度下自动隐去，避免与正文或底部待机简报互相挤压
    if (!projectName || pageRect.width < 420 || pageRect.height < 340) {
      if (el) el.classList.remove('is-visible');
      page.removeAttribute('data-frontier-proj-strip');
      lastProjName = '';
      return;
    }

    if (!el) {
      el = document.createElement('div');
      el.id = 'frontier-project-watermark';
      el.setAttribute('aria-hidden', 'true');
      const kicker = document.createElement('span');
      kicker.className = 'ef-proj-kicker';
      kicker.textContent = '// PROJECT';
      const nameEl = document.createElement('span');
      nameEl.className = 'ef-proj-name';
      const rule = document.createElement('span');
      rule.className = 'ef-proj-rule';
      el.append(kicker, nameEl, rule);
      page.append(el);
    }

    // 检测主区正文列左侧留白：宽留白走大号双行背景标（绝不被消息盖住），窄留白切单行顶檐标尺并留出呼吸缝
    const contentCol = page.querySelector(
      '[data-user-message-bubble], [data-turn-response], [data-message-id], [data-codex-composer-root] [data-composer-surface-variant]'
    );
    const leftGutter = contentCol ? Math.max(0, Math.round(contentCol.getBoundingClientRect().left - pageRect.left)) : 0;
    const useGutter = leftGutter >= 156;
    const layoutMode = useGutter ? 'gutter' : 'strip';
    setAttrIfChanged(el, 'data-layout', layoutMode);
    if (useGutter) {
      page.removeAttribute('data-frontier-proj-strip');
      setVarIfChanged(el, '--frontier-proj-maxw', Math.min(360, leftGutter - 28) + 'px');
    } else {
      setAttrIfChanged(page, 'data-frontier-proj-strip', 'true');
      if (el.style.getPropertyValue('--frontier-proj-maxw')) el.style.removeProperty('--frontier-proj-maxw');
    }

    // 动态避开吸顶页眉与折叠侧栏左上角浮动按钮
    const hdr = page.querySelector('[data-app-shell-page-header], [data-app-shell-inline-page-header]');
    let topPx = useGutter ? 56 : 48;
    if (hdr) {
      const hdrRect = hdr.getBoundingClientRect();
      const relBottom = hdrRect.bottom - pageRect.top;
      if (relBottom > 0 && relBottom < 140) {
        topPx = Math.max(12, Math.round(relBottom + (useGutter ? 14 : 8)));
      }
    } else if (document.querySelector('[data-app-shell-sidebar-open="false"]')) {
      topPx = 56;
    }
    setVarIfChanged(el, '--frontier-proj-top', topPx + 'px');

    const units = measureVisualUnits(projectName);
    const lenBucket = units <= 14 ? 'short' : units <= 26 ? 'medium' : 'long';
    setAttrIfChanged(el, 'data-len', lenBucket);
    setAttrIfChanged(el, 'data-compact', pageRect.width < 680 ? 'true' : 'false');

    const nameEl = el.querySelector('.ef-proj-name');
    if (nameEl.textContent !== projectName) {
      nameEl.textContent = projectName;
    }

    if (lastProjName !== projectName && !motionOff() && el.classList.contains('is-visible')) {
      el.classList.remove('is-visible');
      void el.offsetWidth;
    }
    lastProjName = projectName;
    el.classList.add('is-visible');
  }

  let readRaf = 0;
  function updateReadProgress(target) {
    if (readRaf) return;
    readRaf = requestAnimationFrame(() => {
      readRaf = 0;
      const page = document.querySelector(pageSelector);
      if (!page || !target || !page.contains(target)) return;
      const maxScroll = target.scrollHeight - target.clientHeight;
      let bar = page.querySelector('#frontier-read-progress');
      if (maxScroll < 80) {
        if (bar) bar.classList.remove('is-visible');
        return;
      }
      if (!bar) {
        bar = document.createElement('div');
        bar.id = 'frontier-read-progress';
        bar.setAttribute('aria-hidden', 'true');
        page.append(bar);
      }
      const ratio = Math.max(0, Math.min(1, target.scrollTop / maxScroll));
      bar.style.transform = 'scaleX(' + ratio.toFixed(4) + ')';
      bar.classList.toggle('is-visible', ratio > 0.01);
    });
  }
  document.addEventListener(
    'scroll',
    (ev) => {
      const t = ev.target;
      if (!(t instanceof HTMLElement)) return;
      if (t.closest?.('[data-app-shell-main-surface]')) {
        updateReadProgress(t);
      }
      // 仅在输入框自身或其祖先滚屏时同步光标（瞬间跟随零拖影），绝不因对话区流式滚动触发回流
      if (caretVisible && document.activeElement?.closest?.('[data-codex-composer-root]')) {
        if (t.contains(document.activeElement) || document.activeElement.contains(t)) {
          scheduleCaret(true);
        }
      }
    },
    { capture: true, passive: true }
  );

  /* ==================== 1.6 120fps 亚像素 GPU 顺滑工业光标（不穿浮层、零滚屏回流、完美兼容中文 IME） ==================== */
  let caretEl = null;
  let caretHost = null;
  let caretIdleTimer = null;
  let caretFrame = 0;
  let caretSnapNext = true;
  let caretVisible = false;
  let caretComposing = false;
  let lastCaretX = 0;
  let lastCaretY = 0;

  function hideSmoothCaret() {
    root.removeAttribute('data-frontier-smooth-caret');
    caretVisible = false;
    caretSnapNext = true;
    if (caretEl) caretEl.classList.remove('is-visible', 'is-idle');
  }

  function ensureCaretInHost(host) {
    if (!host) return null;
    if (!caretEl) {
      caretEl = document.createElement('div');
      caretEl.id = 'frontier-smooth-caret';
      caretEl.setAttribute('aria-hidden', 'true');
    }
    if (caretHost !== host || !host.contains(caretEl)) {
      caretHost = host;
      caretSnapNext = true;
      host.append(caretEl);
    }
    return caretEl;
  }

  function updateSmoothCaret() {
    caretFrame = 0;
    if (motionOff() || caretComposing) {
      hideSmoothCaret();
      return;
    }
    const active = document.activeElement;
    if (!active || !active.isContentEditable || !active.closest?.('[data-codex-composer-root]')) {
      hideSmoothCaret();
      return;
    }
    const sel = document.getSelection();
    if (!sel || !sel.rangeCount || !sel.isCollapsed) {
      hideSmoothCaret();
      return;
    }

    const host =
      active.closest('[data-composer-surface-variant]:not([data-composer-utility-bar-variant="home"], [data-composer-placement="home"])') ||
      active.closest('[data-composer-body]') ||
      active.closest('[data-codex-composer-root]');
    if (!host) {
      hideSmoothCaret();
      return;
    }

    const range = sel.getRangeAt(0).cloneRange();
    range.collapse(true);

    let rect = null;
    const rects = range.getClientRects();
    if (rects.length > 0) {
      // 多行折行处取最后一个非零 rect，更贴合实际光标落点
      rect = rects[rects.length - 1];
    }
    if (!rect || (rect.width === 0 && rect.height === 0)) {
      rect = range.getBoundingClientRect();
    }
    if (!rect || (rect.left === 0 && rect.top === 0 && rect.height === 0)) {
      const anchor = sel.anchorNode?.nodeType === 1 ? sel.anchorNode : sel.anchorNode?.parentElement;
      const lineBoxEl = anchor?.closest?.('p, li, div, [contenteditable="true"]') || active;
      const box = lineBoxEl.getBoundingClientRect();
      const cs = getComputedStyle(lineBoxEl);
      const lh = parseFloat(cs.lineHeight) || 22;
      const pl = parseFloat(cs.paddingLeft) || 0;
      const pt = parseFloat(cs.paddingTop) || 0;
      rect = { left: box.left + pl, top: box.top + pt, bottom: box.top + pt + lh, height: lh };
    }

    const editorRect = active.getBoundingClientRect();
    const rectBottom = rect.bottom ?? rect.top + (rect.height || 20);
    if (
      rect.top < editorRect.top - 4 ||
      rectBottom > editorRect.bottom + 6 ||
      rect.left < editorRect.left - 4 ||
      rect.left > editorRect.right + 4
    ) {
      hideSmoothCaret();
      return;
    }

    const hostRect = host.getBoundingClientRect();
    const el = ensureCaretInHost(host);
    if (!el) return;

    const h = Math.max(16, Math.min(26, Math.round(rect.height || 20)));
    const x = +(rect.left - hostRect.left).toFixed(2);
    const y = +(rect.top - hostRect.top).toFixed(2);

    // 首次聚焦、滚屏、或跨越大段跳跃时瞬间落位，绝不从左上角飞入或拖影
    const jumpDist = Math.hypot(x - lastCaretX, y - lastCaretY);
    const shouldSnap = caretSnapNext || !caretVisible || jumpDist > 260;
    caretSnapNext = false;
    lastCaretX = x;
    lastCaretY = y;

    el.classList.toggle('is-snap', shouldSnap);
    el.style.height = h + 'px';
    el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    if (shouldSnap) void el.offsetWidth;

    root.setAttribute('data-frontier-smooth-caret', 'on');
    el.classList.add('is-visible');
    el.classList.remove('is-idle');
    caretVisible = true;

    clearTimeout(caretIdleTimer);
    caretIdleTimer = setTimeout(() => {
      if (caretEl?.classList.contains('is-visible')) caretEl.classList.add('is-idle');
    }, 480);
  }

  function scheduleCaret(snap) {
    if (snap) caretSnapNext = true;
    if (caretFrame) return;
    caretFrame = requestAnimationFrame(updateSmoothCaret);
  }

  document.addEventListener('selectionchange', () => scheduleCaret(false), true);
  document.addEventListener('input', (ev) => {
    if (ev.target?.closest?.('[data-codex-composer-root]')) scheduleCaret(false);
  }, true);
  document.addEventListener('keydown', (ev) => {
    if (ev.target?.closest?.('[data-codex-composer-root]')) scheduleCaret(false);
  }, true);
  document.addEventListener('pointerup', (ev) => {
    if (ev.target?.closest?.('[data-codex-composer-root]')) scheduleCaret(false);
  }, true);
  document.addEventListener('focusin', (ev) => {
    if (ev.target?.closest?.('[data-codex-composer-root]')) {
      scheduleCaret(true);
      syncComposerTelemetry();
    }
  }, true);
  document.addEventListener('focusout', () => setTimeout(() => scheduleCaret(true), 0), true);
  document.addEventListener('compositionstart', () => {
    caretComposing = true;
    hideSmoothCaret();
  }, true);
  document.addEventListener('compositionend', () => {
    caretComposing = false;
    scheduleCaret(true);
  }, true);
  window.addEventListener('resize', () => scheduleCaret(true), { passive: true });
  reducedMotion.addEventListener?.('change', () => {
    if (reducedMotion.matches) hideSmoothCaret();
  });

  /* ==================== 1.7 输入框外檐实时遥测铭牌（字数 + 任务秒表）与空页待机简报 ==================== */
  let telemetryEl = null;
  let telemetryHost = null;
  let telemetryRoot = null;
  let stopwatchTimer = null;
  let telemetryFollowTimer = null;

  function formatMmSs(ms) {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const m = String(Math.floor(totalSec / 60)).padStart(2, '0');
    const s = String(totalSec % 60).padStart(2, '0');
    return m + ':' + s;
  }

  function isElementVisible(el) {
    if (!el || !el.isConnected) return false;
    if (el.closest('[hidden], [aria-hidden="true"], [data-app-shell-active-page="false"]')) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 80 || r.height < 20) return false;
    if (r.right <= 0 || r.left >= window.innerWidth || r.bottom <= 0 || r.top >= window.innerHeight) return false;
    const cs = getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden';
  }

  function scheduleTelemetryFollowup() {
    clearTimeout(telemetryFollowTimer);
    telemetryFollowTimer = setTimeout(syncComposerTelemetry, 260);
  }

  function resolveTelemetryTarget() {
    const roots = [...document.querySelectorAll('[data-codex-composer-root]')].filter(isElementVisible);
    if (!roots.length) return null;

    const activeRoot = document.activeElement?.closest?.('[data-codex-composer-root]');
    const page = document.querySelector(pageSelector);
    const chosenRoot =
      (activeRoot && roots.includes(activeRoot) ? activeRoot : null) ||
      (page ? roots.find((r) => page.contains(r)) : null) ||
      roots[roots.length - 1];

    const hostCandidates = [
      chosenRoot.querySelector('[data-composer-surface-variant]:not([data-composer-utility-bar-variant="home"], [data-composer-placement="home"])'),
      chosenRoot.querySelector('[data-composer-body]'),
      chosenRoot.querySelector('[data-composer-surface-variant]'),
      chosenRoot
    ];
    const host = hostCandidates.find((el) => el && isElementVisible(el)) || chosenRoot;
    return { root: chosenRoot, host };
  }

  function ensureTelemetry() {
    const target = resolveTelemetryTarget();
    if (!target) return null;
    const { root: composerRoot, host: composerHost } = target;
    if (!telemetryEl) {
      telemetryEl = document.createElement('div');
      telemetryEl.id = 'frontier-composer-telemetry';
      telemetryEl.setAttribute('aria-hidden', 'true');
      const tri = document.createElement('span');
      tri.className = 'ef-tel-tri';
      tri.setAttribute('aria-hidden', 'true');
      tri.append(document.createElement('i'), document.createElement('i'), document.createElement('i'));
      const chr = document.createElement('span');
      chr.className = 'ef-tel-chr';
      chr.textContent = '0000 CHR';
      const st = document.createElement('span');
      st.className = 'ef-tel-state';
      const dots = document.createElement('span');
      dots.className = 'ef-tel-dots';
      dots.setAttribute('aria-hidden', 'true');
      dots.append(document.createElement('i'), document.createElement('i'), document.createElement('i'));
      const lbl = document.createElement('span');
      lbl.className = 'ef-tel-label';
      lbl.textContent = 'READY';
      st.append(dots, lbl);
      telemetryEl.append(tri, chr, st);
    }
    if (getComputedStyle(composerHost).position === 'static') {
      composerHost.style.position = 'relative';
    }
    if (telemetryHost !== composerHost || !composerHost.contains(telemetryEl)) {
      telemetryHost = composerHost;
      telemetryRoot = composerRoot;
      composerHost.append(telemetryEl);
    } else {
      telemetryRoot = composerRoot;
    }
    return { el: telemetryEl, composerRoot };
  }

  function syncComposerTelemetry(fastTyping) {
    let el = telemetryEl;
    let composerRoot = telemetryRoot;
    // 打字热路径：若铭牌已挂在当前活跃输入框内，跳过全页 DOM 查询与布局读取，实现零延迟键入
    if (!(fastTyping && el && telemetryHost?.isConnected && telemetryHost.contains(el) && composerRoot?.isConnected && composerRoot.contains(document.activeElement))) {
      const res = ensureTelemetry();
      if (!res) return;
      el = res.el;
      composerRoot = res.composerRoot;
    }
    const editor =
      composerRoot.querySelector(':is(.ProseMirror, [contenteditable="true"], textarea)') ||
      document.querySelector('[data-codex-composer-root] :is(.ProseMirror, [contenteditable="true"], textarea)');
    const rawText = editor ? (editor.tagName === 'TEXTAREA' ? editor.value : editor.textContent || '') : '';
    const count = rawText.replace(/\u200b/g, '').trim().length;
    const chrEl = el.querySelector('.ef-tel-chr');
    const stEl = el.querySelector('.ef-tel-label') || el.querySelector('.ef-tel-state');
    const chrText = String(Math.min(9999, count)).padStart(4, '0') + ' CHR';
    if (chrEl.textContent !== chrText) {
      chrEl.textContent = chrText;
      if (fastTyping && !motionOff()) {
        el.classList.add('is-typing');
        clearTimeout(el._typingTimer);
        el._typingTimer = setTimeout(() => el.classList.remove('is-typing'), 260);
      }
    }

    if (wasRunning && !document.hidden) {
      el.classList.add('is-running');
      const runText = 'RUNNING │ ' + formatMmSs(Date.now() - runStartedAt);
      if (stEl.textContent !== runText) stEl.textContent = runText;
    } else {
      el.classList.remove('is-running');
      const idleText = count > 0 ? 'INPUT' : 'READY';
      if (stEl.textContent !== idleText) stEl.textContent = idleText;
    }
  }

  function startStopwatch() {
    if (stopwatchTimer) return;
    syncComposerTelemetry();
    stopwatchTimer = setInterval(() => {
      if (!wasRunning || document.hidden) {
        stopStopwatch();
        return;
      }
      syncComposerTelemetry();
    }, 1000);
  }
  function stopStopwatch() {
    if (stopwatchTimer) {
      clearInterval(stopwatchTimer);
      stopwatchTimer = null;
    }
    syncComposerTelemetry();
  }

  function formatTodayDot() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return y + '.' + m + '.' + day;
  }

  function syncStandbyBrief() {
    const page = document.querySelector(pageSelector);
    if (!page) return;
    const hasMessages = Boolean(page.querySelector('[data-message-id], [data-user-message-bubble], [data-turn-response]'));
    let brief = page.querySelector('#frontier-standby-brief');
    if (hasMessages) {
      if (brief) brief.classList.remove('is-visible');
      return;
    }
    const threadCount = document.querySelectorAll('[data-app-action-sidebar-thread-row]').length;
    if (!brief) {
      brief = document.createElement('div');
      brief.id = 'frontier-standby-brief';
      brief.setAttribute('aria-hidden', 'true');
      const hero = document.createElement('div');
      hero.className = 'ef-sb-hero';
      hero.textContent = 'VALLEY-IV // OUTPOST';
      const ruler = document.createElement('div');
      ruler.className = 'ef-sb-ruler';
      const meta = document.createElement('div');
      meta.className = 'ef-sb-meta';
      brief.append(hero, ruler, meta);
      page.append(brief);
    }
    const nowD = new Date();
    const hhmm = String(nowD.getHours()).padStart(2, '0') + ':' + String(nowD.getMinutes()).padStart(2, '0');
    const text = formatTodayDot() + ' ' + hhmm + ' │ ' + String(threadCount).padStart(2, '0') + ' THREADS │ PROTOCOL STANDBY';
    const metaEl = brief.querySelector('.ef-sb-meta');
    if (metaEl.textContent !== text) metaEl.textContent = text;
    brief.classList.add('is-visible');
  }

  /* 输入框实时字数遥测同步 */
  document.addEventListener(
    'input',
    (ev) => {
      if (ev.target?.closest?.('[data-codex-composer-root]')) {
        syncComposerTelemetry(true);
      }
    },
    true
  );

  /* ==================== 1.8 侧栏分组（最近/已固定/项目）与折叠块双向收回动画（补齐 React 瞬时卸载 / Framer 0fr 跳变） ==================== */
  const activeCollapseGhosts = new Map();

  function clearCollapseGhost(key) {
    const entry = activeCollapseGhosts.get(key);
    if (!entry) return;
    activeCollapseGhosts.delete(key);
    try { entry.anim?.cancel(); } catch {}
    try { entry.innerAnim?.cancel(); } catch {}
    try { entry.ghost?.remove(); } catch {}
  }

  function clearAllCollapseGhosts() {
    for (const key of [...activeCollapseGhosts.keys()]) {
      clearCollapseGhost(key);
    }
  }

  function findSectionCollapseBody(toggle, section) {
    if (!section) return null;
    // 1. 优先匹配 Codex 真实折叠体（D8ee / sGhZ / Q9sx 里的 overflow-hidden.grid 或 inert 包装层）
    const inertWrap = [...section.querySelectorAll('div')].find((el) => {
      if (el.contains(toggle)) return false;
      const cls = el.getAttribute('class') || '';
      return (cls.includes('nav-section-chevron-opacity') || (cls.includes('overflow-hidden') && cls.includes('grid'))) &&
        el.getBoundingClientRect().height >= 8;
    });
    if (inertWrap) return inertWrap;
    // 2. 兜底匹配 Pinned / 自定义分区中紧跟标题栏的列表容器
    let headerBranch = toggle;
    while (headerBranch && headerBranch.parentElement && headerBranch.parentElement !== section) {
      if (headerBranch.nextElementSibling && !headerBranch.nextElementSibling.contains(toggle)) {
        const sib = headerBranch.nextElementSibling;
        if (sib.getBoundingClientRect().height >= 8) return sib;
      }
      headerBranch = headerBranch.parentElement;
    }
    return null;
  }

  function resolveCollapseTarget(target) {
    if (!(target instanceof Element)) return null;

    // A. 侧栏分区标题（最近 / 已固定 / 项目 / Agents / 自定义分区）
    const sectionToggle = target.closest('[data-app-action-sidebar-section-toggle]');
    if (sectionToggle) {
      const section =
        sectionToggle.closest('[data-app-action-sidebar-section]') ||
        sectionToggle.closest('section') ||
        sectionToggle.parentElement?.parentElement?.parentElement;
      const expanded =
        sectionToggle.getAttribute('aria-expanded') === 'true' ||
        section?.getAttribute('data-app-action-sidebar-section-collapsed') === 'false';
      return {
        key: section || sectionToggle,
        expanded,
        body: expanded ? findSectionCollapseBody(sectionToggle, section) : null,
        isCollapsedNow: () =>
          sectionToggle.getAttribute('aria-expanded') === 'false' ||
          section?.getAttribute('data-app-action-sidebar-section-collapsed') === 'true'
      };
    }

    // B. 侧栏单个项目折叠行（避开行内右侧“新建/更多”子按钮）
    const projRow = target.closest('[data-app-action-sidebar-project-row]');
    if (projRow) {
      const innerBtn = target.closest('button');
      if (innerBtn && innerBtn !== projRow && projRow.contains(innerBtn) && !innerBtn.hasAttribute('aria-expanded')) {
        return null;
      }
      const expanded = projRow.getAttribute('data-app-action-sidebar-project-collapsed') === 'false';
      const pid = projRow.getAttribute('data-app-action-sidebar-project-id');
      let body = null;
      if (expanded) {
        body =
          (pid ? document.querySelector('[data-app-action-sidebar-project-list-id="' + CSS.escape(pid) + '"]') : null) ||
          (projRow.nextElementSibling?.getBoundingClientRect?.().height >= 8 ? projRow.nextElementSibling : null);
      }
      return {
        key: projRow,
        expanded,
        body,
        isCollapsedNow: () => projRow.getAttribute('data-app-action-sidebar-project-collapsed') === 'true'
      };
    }

    // C. 对话区思考/工具调用折叠块
    const discBtn = target.closest('[data-turn-disclosure-button]');
    if (discBtn) {
      const expanded = discBtn.getAttribute('aria-expanded') === 'true';
      const turnBox = discBtn.closest('[data-turn-section]') || discBtn.parentElement?.parentElement;
      let body = null;
      if (expanded && turnBox) {
        const win = turnBox.querySelector('[data-turn-activity-window]');
        body = win && !win.contains(discBtn) ? win : null;
      }
      return {
        key: discBtn,
        expanded,
        body,
        isCollapsedNow: () => discBtn.getAttribute('aria-expanded') === 'false'
      };
    }

    return null;
  }

  function handleCollapseTrigger(ev) {
    if (ev.type === 'keydown' && ev.key !== 'Enter' && ev.key !== ' ') return;
    const info = resolveCollapseTarget(ev.target);
    if (!info) return;

    // 无论展开还是收起，先清理该分区正在播放的旧收回快照，确保快速连点零重影
    clearCollapseGhost(info.key);
    if (!info.expanded || !info.body || motionOff()) return;

    const bodyEl = info.body;
    const rect = bodyEl.getBoundingClientRect();
    if (rect.height < 8 || rect.width < 16) return;

    const parent = bodyEl.parentElement;
    if (!parent) return;
    const prevSib = bodyEl.previousElementSibling;
    const startH = Math.min(rect.height, 440);

    const ghost = document.createElement('div');
    ghost.className = 'frontier-collapse-ghost';
    ghost.setAttribute('aria-hidden', 'true');
    ghost.style.height = startH + 'px';
    ghost.style.width = '100%';

    const snap = bodyEl.cloneNode(true);
    snap.removeAttribute('id');
    snap.removeAttribute('inert');
    snap.removeAttribute('aria-hidden');
    snap.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
    snap.style.margin = '0';
    snap.style.opacity = '1';
    snap.style.height = 'auto';
    snap.style.gridTemplateRows = '1fr';
    snap.style.overflow = 'visible';
    ghost.append(snap);

    let launched = false;
    const launchGhostIfTeleported = () => {
      if (launched || motionOff()) return false;
      const collapsed = info.isCollapsedNow() || !bodyEl.isConnected;
      if (!collapsed) return false;
      const nowH = bodyEl.isConnected ? bodyEl.getBoundingClientRect().height : 0;
      if (nowH >= Math.max(10, startH * 0.45)) return false;

      launched = true;
      if (!parent.isConnected) return true;
      if (bodyEl.isConnected && bodyEl.parentElement === parent) {
        bodyEl.after(ghost);
      } else if (prevSib && prevSib.isConnected && prevSib.parentElement === parent) {
        prevSib.after(ghost);
      } else {
        parent.append(ghost);
      }

      const anim = ghost.animate(
        [
          { height: startH + 'px', opacity: 1 },
          { height: '0px', opacity: 0 }
        ],
        { duration: 220, easing: 'cubic-bezier(.25, .8, .25, 1)', fill: 'forwards' }
      );
      const innerAnim = snap.animate(
        [
          { transform: 'translate3d(0, 0, 0)' },
          { transform: 'translate3d(-6px, -6px, 0)' }
        ],
        { duration: 210, easing: 'cubic-bezier(.25, .8, .25, 1)', fill: 'forwards' }
      );
      activeCollapseGhosts.set(info.key, { ghost, anim, innerAnim });
      const cleanup = () => clearCollapseGhost(info.key);
      anim.finished.then(cleanup, cleanup);
      return true;
    };

    // React 离散点击同步提交：microtask 在首帧绘制前即拦截瞬移，rAF 兜底异步过渡
    queueMicrotask(() => {
      if (!launchGhostIfTeleported()) {
        requestAnimationFrame(() => {
          launchGhostIfTeleported();
        });
      }
    });
  }

  document.addEventListener('click', handleCollapseTrigger, true);
  document.addEventListener('keydown', handleCollapseTrigger, true);

  /* 终末地实机按压特效：四角光学准星向内咬合 + 高速斜向扫光锋线 + 1px 细脉冲框（纯 GPU 零重绘） */
  let lastCopyToastAt = 0;
  let lastPressAt = 0;
  function flashButton(btn, tier) {
    if (motionOff() || !btn || !document.body) return;
    const r = btn.getBoundingClientRect();
    if (r.width < 12 || r.height < 12 || r.width > 520 || r.height > 120) return;
    const isPrimary = tier === 'primary';

    // 1. 四角光学定位准星：从按钮外围高速向内收束锁紧到四角再干脆消隐
    const ret = document.createElement('div');
    ret.className = 'frontier-click-reticle';
    ret.setAttribute('aria-hidden', 'true');
    const pad = isPrimary ? 4 : 3;
    ret.style.left = (r.left - pad) + 'px';
    ret.style.top = (r.top - pad) + 'px';
    ret.style.width = (r.width + pad * 2) + 'px';
    ret.style.height = (r.height + pad * 2) + 'px';
    document.body.append(ret);
    const rx0 = ((r.width + pad * 2 + (isPrimary ? 14 : 9)) / (r.width + pad * 2)).toFixed(3);
    const ry0 = ((r.height + pad * 2 + (isPrimary ? 12 : 8)) / (r.height + pad * 2)).toFixed(3);
    const retAnim = ret.animate(
      [
        { transform: `scale(${rx0}, ${ry0})`, opacity: 0.95 },
        { transform: 'scale(1, 1)', opacity: 0.92, offset: 0.52 },
        { transform: 'scale(1, 1)', opacity: 0 }
      ],
      { duration: isPrimary ? 210 : 165, easing: 'cubic-bezier(.16, 1, .3, 1)' }
    );
    retAnim.finished.then(() => ret.remove(), () => ret.remove());

    // 2. 高速斜向光学扫光锋线（仅主按钮/确认/大控件，干脆掠过表面）
    if (isPrimary || r.width >= 68) {
      const sheen = document.createElement('div');
      sheen.className = 'frontier-click-sheen';
      sheen.setAttribute('aria-hidden', 'true');
      sheen.style.left = r.left + 'px';
      sheen.style.top = r.top + 'px';
      sheen.style.width = r.width + 'px';
      sheen.style.height = r.height + 'px';
      document.body.append(sheen);
      setTimeout(() => sheen.remove(), 210);
    }

    // 3. 主确认键附带 1px 外扩硬脉冲细框
    if (isPrimary) {
      const pulse = document.createElement('div');
      pulse.className = 'frontier-click-pulse';
      pulse.setAttribute('aria-hidden', 'true');
      pulse.style.left = r.left + 'px';
      pulse.style.top = r.top + 'px';
      pulse.style.width = r.width + 'px';
      pulse.style.height = r.height + 'px';
      document.body.append(pulse);
      const sx = ((r.width + 10) / r.width).toFixed(3);
      const sy = ((r.height + 10) / r.height).toFixed(3);
      const anim = pulse.animate(
        [
          { transform: 'scale(1, 1)', opacity: 0.82 },
          { transform: `scale(${sx}, ${sy})`, opacity: 0 }
        ],
        { duration: 220, easing: 'cubic-bezier(.16, 1, .3, 1)' }
      );
      anim.finished.then(() => pulse.remove(), () => pulse.remove());
    }
  }
  document.addEventListener(
    'click',
    (ev) => {
      const btn = ev.target?.closest?.('button, [role="tab"], [role="switch"]');
      if (!btn || btn.disabled || btn.getAttribute('aria-disabled') === 'true') return;
      const now = Date.now();
      const label = btn.getAttribute('aria-label') || btn.textContent || '';
      if (
        btn.classList.contains('bg-composer-primary') ||
        btn.classList.contains('bg-button-primary') ||
        btn.getAttribute('data-variant') === 'primary' ||
        (btn.getAttribute('data-variant') === 'solid' && btn.getAttribute('data-color') === 'primary')
      ) {
        lastPressAt = now;
        flashButton(btn, 'primary');
      } else if (/copy|复制/i.test(label) && btn.closest('[data-app-shell-main-surface]')) {
        lastPressAt = now;
        flashButton(btn, 'primary');
        if (now - lastCopyToastAt > 900) {
          lastCopyToastAt = now;
          showToast('已复制', 'CLIPBOARD');
        }
      } else if (now - lastPressAt > 70) {
        lastPressAt = now;
        flashButton(btn, 'subtle');
      }
    },
    true
  );

  /* ==================== 2. 工业分段额度同步（零无限循环 + 正确区分剩余/已用） ==================== */
  const quotaKeyword = /(limit|usage|quota|remaining|credit|left|额度|剩余|用量|限额|已用)/i;
  const usedKeyword = /(used|consumed|spent|已用|消耗|使用率)/i;
  const leftKeyword = /(left|remaining|available|剩余|可用)/i;
  let quotaScheduled = false;
  let quotaFollowTimer = null;
  const observedMeterSvgs = new WeakSet();

  function attachMeterObserver(svg) {
    if (observedMeterSvgs.has(svg)) return;
    observedMeterSvgs.add(svg);
    // 仅针对 usage-meter SVG 内部子树监听 Framer Motion 的 style/stroke-dashoffset 变化（绝不监听全页 style）
    const mo = new MutationObserver(() => scheduleQuotaSync());
    mo.observe(svg, { subtree: true, attributes: true, attributeFilter: ['style', 'stroke-dashoffset', 'data-hovered', 'opacity'] });
  }

  function extractQuotaPercent(el) {
    if (el.tagName === 'PROGRESS') {
      const max = parseFloat(el.getAttribute('max') || '100') || 100;
      const val = parseFloat(el.getAttribute('value') || '0');
      if (Number.isFinite(val)) return Math.max(0, Math.min(100, (val / max) * 100));
    }
    const now = el.getAttribute('aria-valuenow');
    if (now !== null && now !== '') {
      const max = parseFloat(el.getAttribute('aria-valuemax') || '100') || 100;
      const min = parseFloat(el.getAttribute('aria-valuemin') || '0') || 0;
      const val = parseFloat(now);
      if (Number.isFinite(val) && max > min) {
        return Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100));
      }
    }
    const clipped = el.querySelector('[style*="clip-path"]');
    if (clipped) {
      const cp = clipped.style.clipPath || '';
      const m = cp.match(/inset\(\s*0(?:px|%)?\s+([\d.]+)%/i);
      if (m) {
        const rightCut = parseFloat(m[1]);
        if (Number.isFinite(rightCut)) return Math.max(0, Math.min(100, 100 - rightCut));
      }
    }
    // 向上取包含文本的容器（避开 el 自身为空 div）
    const box =
      (el.textContent && el.textContent.includes('%') ? el : null) ||
      el.parentElement?.closest('div, li, section') ||
      el.parentElement;
    if (box) {
      const txt = (box.textContent || '').slice(0, 160);
      const m = txt.match(/(\d{1,3}(?:\.\d+)?)\s*%/);
      if (m) {
        const raw = parseFloat(m[1]);
        if (Number.isFinite(raw)) {
          const clamped = Math.max(0, Math.min(100, raw));
          // 修复 Bug 7：若文案明确标示“已用 / used”且未标示“剩余 / left”，转为剩余百分比
          if (usedKeyword.test(txt) && !leftKeyword.test(txt)) {
            return Math.max(0, Math.min(100, 100 - clamped));
          }
          return clamped;
        }
      }
    }
    return null;
  }

  function isQuotaElement(el) {
    if (el.closest('[data-codex-composer-root]') && /upload|preview|loading/i.test(el.getAttribute('aria-label') || '')) {
      return false;
    }
    const label = el.getAttribute('aria-label') || '';
    if (quotaKeyword.test(label)) return true;
    if (el.tagName === 'PROGRESS') return true;
    const parentText = (el.parentElement?.parentElement?.textContent || '').slice(0, 120);
    return quotaKeyword.test(parentText);
  }

  function readMeterPercent(svg) {
    const hovered = svg.querySelector('g[data-hovered="true"] path[pathLength="100"]');
    // 修复 Bug 7：跳过背景 track 路径，避免误抓底轨恒定返回 100%
    const candidates = [...svg.querySelectorAll('path[pathLength="100"]')].filter(
      (p) => !/(track|bg|background)/i.test(p.getAttribute('stroke') || '')
    );
    const target = hovered || candidates[0] || svg.querySelector('path[pathLength="100"]');
    if (!target) return null;
    const cs = getComputedStyle(target);
    const op = parseFloat(cs.opacity || target.getAttribute('opacity') || '1');
    if (op <= 0.01) return 0;
    const rawOffset =
      cs.strokeDashoffset || target.style.strokeDashoffset || target.getAttribute('stroke-dashoffset') || '0';
    const offset = parseFloat(rawOffset);
    if (!Number.isFinite(offset)) return null;
    return Math.max(0, Math.min(100, 100 - offset));
  }

  function formatQuotaLabel(pct) {
    return String(Math.round(pct)).padStart(3, '0') + '%';
  }

  /* 终末地仪表盘读数短跳落定（仅在真实数值变化时触发一次 260ms 逐位锁定，不循环） */
  const quotaTargetMap = new WeakMap();
  const quotaRafMap = new WeakMap();
  function setQuotaLabelSmooth(el, finalText) {
    if (quotaTargetMap.get(el) === finalText) return;
    quotaTargetMap.set(el, finalText);
    const prevRaf = quotaRafMap.get(el);
    if (prevRaf) cancelAnimationFrame(prevRaf);
    if (motionOff()) {
      setAttrIfChanged(el, 'data-frontier-quota-label', finalText);
      return;
    }
    const start = performance.now();
    const dur = 340;
    const digits = '0123456789';
    let lastTick = 0;
    function step(now) {
      const p = Math.min(1, (now - start) / dur);
      if (p >= 1) {
        setAttrIfChanged(el, 'data-frontier-quota-label', finalText);
        quotaRafMap.delete(el);
        return;
      }
      if (now - lastTick >= 32) {
        lastTick = now;
        const locked = Math.floor(p * 3);
        let out = '';
        for (let i = 0; i < 3; i++) {
          out += i < locked ? finalText[i] : digits[(Math.floor(now / 32) + i * 3) % 10];
        }
        setAttrIfChanged(el, 'data-frontier-quota-label', out + '%');
      }
      quotaRafMap.set(el, requestAnimationFrame(step));
    }
    quotaRafMap.set(el, requestAnimationFrame(step));
  }

  function syncQuotaCrystals() {
    quotaScheduled = false;

    let activeMeter = false;
    const meterSvgs = document.querySelectorAll('svg[viewBox="2.5 2.5 27 27"]');
    for (const svg of meterSvgs) {
      if (
        !svg.querySelector('path[pathLength="100"], path[stroke*="usage-meter-track"], path[stroke*="usage-reserve-track"]')
      ) {
        continue;
      }
      attachMeterObserver(svg);
      const pct = readMeterPercent(svg);
      if (pct === null) continue;
      activeMeter = true;
      setAttrIfChanged(svg, 'data-frontier-quota-svg', 'true');
      const host = svg.parentElement;
      if (host) {
        setAttrIfChanged(host, 'data-frontier-quota', 'originium');
        setQuotaLabelSmooth(host, formatQuotaLabel(pct));
        setAttrIfChanged(host, 'data-frontier-quota-alert', pct <= 20 ? 'true' : 'false');
        setVarIfChanged(host, '--frontier-quota-pct', pct.toFixed(1) + '%');
      }
    }

    const candidates = new Set(document.querySelectorAll('progress, [role="progressbar"]'));
    for (const clipped of document.querySelectorAll('[style*="clip-path"][style*="inset("]')) {
      const box = clipped.closest('div.relative') || clipped.parentElement;
      if (box && !box.closest('[data-frontier-quota]')) candidates.add(box);
    }

    for (const el of candidates) {
      if (!isQuotaElement(el)) continue;
      const pct = extractQuotaPercent(el);
      if (pct === null) continue;

      const rect = el.getBoundingClientRect();
      // 修复 Bug 4：使用 getAttribute('class')，避免 SVGElement.className (SVGAnimatedString) 抛 TypeError
      const cls = el.getAttribute('class') || '';
      const isBar =
        rect.width === 0 ? el.tagName === 'PROGRESS' || cls.includes('w-') : rect.width > rect.height * 1.8;
      const pctText = pct.toFixed(1) + '%';
      const alertVal = pct <= 20 ? 'true' : 'false';

      // SVG 元素不支持 CSS ::after 伪元素；若匹配到裸 SVG progressbar，仅当父容器是单子项包装器时把徽章挂到父容器
      if (!isBar && el instanceof SVGElement) {
        const host = el.parentElement;
        if (host && host.children.length === 1) {
          setAttrIfChanged(el, 'data-frontier-quota-svg', 'true');
          setAttrIfChanged(host, 'data-frontier-quota', 'icon');
          setAttrIfChanged(host, 'data-frontier-quota-alert', alertVal);
          setAttrIfChanged(host, 'data-frontier-quota-label', formatQuotaLabel(pct));
          setVarIfChanged(host, '--frontier-quota-pct', pctText);
        } else {
          setAttrIfChanged(el, 'data-frontier-quota-alert', alertVal);
          setAttrIfChanged(el, 'data-frontier-quota-label', formatQuotaLabel(pct));
          setVarIfChanged(el, '--frontier-quota-pct', pctText);
        }
        continue;
      }

      setAttrIfChanged(el, 'data-frontier-quota', isBar ? 'bar' : 'icon');
      setAttrIfChanged(el, 'data-frontier-quota-alert', alertVal);
      if (!isBar) setAttrIfChanged(el, 'data-frontier-quota-label', formatQuotaLabel(pct));
      setVarIfChanged(el, '--frontier-quota-pct', pctText);
    }

    if (activeMeter && !document.hidden) {
      clearTimeout(quotaFollowTimer);
      quotaFollowTimer = setTimeout(() => {
        for (const svg of document.querySelectorAll('svg[data-frontier-quota-svg="true"]')) {
          const pct = readMeterPercent(svg);
          if (pct !== null && svg.parentElement) {
            setQuotaLabelSmooth(svg.parentElement, formatQuotaLabel(pct));
            setAttrIfChanged(svg.parentElement, 'data-frontier-quota-alert', pct <= 20 ? 'true' : 'false');
            setVarIfChanged(svg.parentElement, '--frontier-quota-pct', pct.toFixed(1) + '%');
          }
        }
      }, 260);
    }
  }

  function scheduleQuotaSync() {
    if (quotaScheduled || document.hidden) return;
    quotaScheduled = true;
    requestAnimationFrame(syncQuotaCrystals);
  }

  /* ==================== 3. 任务状态机与贴角轻量 toast（过滤手动停止/切页误报） ==================== */
  let wasRunning = false;
  let runStartedAt = 0;
  let lastToastAt = 0;
  let toastTimer = null;
  let missionCheckTimer = null;
  let activeNavSwitchAt = 0;
  let manualStopAt = 0;

  // 捕获用户主动点击“停止”按钮，防止中止任务误报“完成”
  document.addEventListener(
    'pointerdown',
    (ev) => {
      const btn = ev.target?.closest?.('button');
      if (!btn) return;
      const label = btn.getAttribute('aria-label') || btn.textContent || '';
      if (btn.closest('[data-codex-composer-root]') && /stop|停止|取消/i.test(label)) {
        manualStopAt = Date.now();
      }
      if (btn.closest('[data-sidebar-destination]') || btn.hasAttribute('data-sidebar-destination')) {
        activeNavSwitchAt = Date.now();
      }
    },
    true
  );

  function isTaskRunning() {
    if (document.querySelector('[data-streaming="true"], .loading-shimmer, .loading-shimmer-pure-text, [class*="activeCommentary-"]')) return true;
    if (
      document.querySelector(
        '[data-talvt-turn-state="running"], [data-talvt-turn-state="streaming"], [data-talvt-turn-state="in_progress"], [data-talvt-turn-state="inProgress"], [data-talvt-turn-state="pending"]'
      )
    ) {
      return true;
    }
    return Boolean(
      document.querySelector('[data-codex-composer-root] button:is([aria-label*="Stop" i], [aria-label*="停止"])')
    );
  }

  function showToast(titleText, metaText) {
    if (!document.body || document.hidden) return;
    const old = document.getElementById('frontier-toast');
    if (old) old.remove();
    clearTimeout(toastTimer);

    const toast = document.createElement('div');
    toast.id = 'frontier-toast';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    if (!motionOff()) toast.className = 'is-entering';

    const flag = document.createElement('span');
    flag.className = 'ef-toast-flag';
    const body = document.createElement('span');
    body.className = 'ef-toast-body';
    const msg = document.createElement('span');
    msg.textContent = titleText;
    const meta = document.createElement('span');
    meta.className = 'ef-toast-meta';
    meta.textContent = '// ' + metaText;
    body.append(msg, meta);
    const timerBar = document.createElement('span');
    timerBar.className = 'ef-toast-timer';
    toast.append(flag, body, timerBar);
    document.body.append(toast);

    toastTimer = setTimeout(() => {
      if (motionOff()) {
        toast.remove();
        return;
      }
      toast.classList.remove('is-entering');
      toast.classList.add('is-leaving');
      setTimeout(() => toast.remove(), 180);
    }, 2000);
  }

  function showCompletionToast(durationMs) {
    const sec = Math.max(0.1, durationMs / 1000).toFixed(1).padStart(4, '0');
    showToast('回复完成', sec + 'S');
  }

  function evaluateMissionState() {
    const running = isTaskRunning();
    const busyNow = running && !document.hidden;
    if (busyNow !== root.hasAttribute('data-frontier-busy')) {
      root.toggleAttribute('data-frontier-busy', busyNow);
    }
    const now = Date.now();
    if (running) {
      if (!wasRunning) {
        wasRunning = true;
        runStartedAt = now;
      }
      startStopwatch();
      return;
    }
    if (wasRunning) {
      wasRunning = false;
      stopStopwatch();
      const elapsed = now - runStartedAt;
      const ranLongEnough = elapsed >= 800;
      const switchedRecently = now - activeNavSwitchAt < 1500;
      const stoppedManually = now - manualStopAt < 2000;
      const cooledDown = now - lastToastAt >= 3000;
      const hasFailedState = Boolean(
        document.querySelector('[data-talvt-turn-state="error"], [data-talvt-turn-state="failed"], [data-talvt-turn-state="cancelled"]')
      );
      if (ranLongEnough && !switchedRecently && !stoppedManually && !hasFailedState && cooledDown && !document.hidden) {
        lastToastAt = now;
        showCompletionToast(elapsed);
      }
    }
  }

  function scheduleMissionCheck() {
    clearTimeout(missionCheckTimer);
    missionCheckTimer = setTimeout(evaluateMissionState, 220);
  }

  /* ==================== 4. 观察器注册与可见性同步（单帧 rAF 合并节流，防止高频流式掉帧） ==================== */
  let uiSyncRaf = 0;
  let pendingThread = false;
  let pendingProject = false;
  let pendingQuota = false;
  function scheduleUiSync({ thread = false, project = false, quota = false } = {}) {
    if (thread) pendingThread = true;
    if (project) pendingProject = true;
    if (quota) pendingQuota = true;
    if (uiSyncRaf || document.hidden) return;
    uiSyncRaf = requestAnimationFrame(() => {
      uiSyncRaf = 0;
      const doThread = pendingThread;
      const doProject = pendingProject;
      const doQuota = pendingQuota;
      pendingThread = pendingProject = pendingQuota = false;
      if (doThread) {
        animatePage();
        syncThreadWatermark();
        syncProjectWatermark();
        syncStandbyBrief();
        syncComposerTelemetry();
        scheduleTelemetryFollowup();
      } else if (doProject) {
        syncThreadWatermark();
        syncProjectWatermark();
        syncStandbyBrief();
        syncComposerTelemetry();
        scheduleTelemetryFollowup();
      }
      if (doQuota) {
        scheduleQuotaSync();
        syncComposerTelemetry();
      }
    });
  }

  const rootObserver = new MutationObserver((records) => {
    for (const r of records) {
      if (r.attributeName === 'data-theme') {
        animateThemeShutter();
        animatePage();
        scheduleQuotaSync();
      } else if (r.attributeName === 'data-reduced-motion' && motionOff()) {
        cue?.remove();
        hideSmoothCaret();
      }
    }
  });
  rootObserver.observe(root, { attributes: true, attributeFilter: ['data-theme', 'data-reduced-motion'] });

  const ownIds = new Set([
    'frontier-toast',
    'frontier-thread-watermark',
    'frontier-project-watermark',
    'frontier-read-progress',
    'frontier-shutter-veil',
    'frontier-smooth-caret',
    'frontier-composer-telemetry',
    'frontier-standby-brief',
    'frontier-grid-layer'
  ]);
  const isOwnNode = (n) =>
    ownIds.has(n.id) ||
    n === cue ||
    Boolean(n.classList?.contains('frontier-click-pulse')) ||
    Boolean(n.classList?.contains('frontier-click-reticle')) ||
    Boolean(n.classList?.contains('frontier-click-sheen')) ||
    Boolean(n.classList?.contains('frontier-collapse-ghost'));

  const domObserver = new MutationObserver((records) => {
    let threadChanged = false;
    let projectTouched = false;
    let quotaTouched = false;
    let stateTouched = false;
    for (const r of records) {
      if (r.type === 'attributes') {
        if (r.attributeName === activeAttribute) {
          projectTouched = true;
          if (r.target.getAttribute(activeAttribute) === 'true') {
            threadChanged = true;
            activeNavSwitchAt = Date.now();
          }
        } else if (r.attributeName === 'aria-current' && r.target.hasAttribute('data-sidebar-destination')) {
          activeNavSwitchAt = Date.now();
          projectTouched = true;
        } else if (
          r.attributeName === 'data-app-action-sidebar-project-label' ||
          r.attributeName === 'data-app-shell-sidebar-open' ||
          r.attributeName === 'data-app-shell-active-page'
        ) {
          projectTouched = true;
        } else if (r.attributeName === 'data-streaming' || r.attributeName === 'data-talvt-turn-state') {
          stateTouched = true;
        } else if (
          r.attributeName === 'aria-valuenow' ||
          r.attributeName === 'value' ||
          r.attributeName === 'data-hovered' ||
          r.attributeName === 'stroke-dashoffset'
        ) {
          if (
            r.target.matches?.('progress, [role="progressbar"], path[pathLength="100"], g[data-hovered]') ||
            r.target.closest?.('[role="progressbar"], svg[viewBox="2.5 2.5 27 27"]')
          ) {
            quotaTouched = true;
          }
        }
      } else if (r.addedNodes.length > 0 || r.removedNodes.length > 0) {
        let external = false;
        for (const n of r.addedNodes) {
          if (!isOwnNode(n)) { external = true; break; }
        }
        if (!external) {
          for (const n of r.removedNodes) {
            if (!isOwnNode(n)) { external = true; break; }
          }
        }
        if (external) {
          quotaTouched = true;
          stateTouched = true;
          projectTouched = true;
        }
      }
    }
    if (threadChanged || projectTouched || quotaTouched) {
      scheduleUiSync({ thread: threadChanged, project: projectTouched, quota: quotaTouched });
    }
    if (stateTouched) scheduleMissionCheck();
  });

  // 修复 Bug 4：不再监听全局 style 属性（彻底杜绝自身 setProperty 导致的无限 rAF 循环）
  const observerOptions = {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: [
      activeAttribute,
      'aria-current',
      'aria-valuenow',
      'value',
      'data-hovered',
      'stroke-dashoffset',
      'data-streaming',
      'data-talvt-turn-state',
      'data-app-action-sidebar-project-label',
      'data-app-shell-sidebar-open',
      'data-app-shell-active-page'
    ]
  };

  if (document.body) {
    domObserver.observe(document.body, observerOptions);
    scheduleQuotaSync();
    syncThreadWatermark();
    syncProjectWatermark();
    syncStandbyBrief();
    syncComposerTelemetry();
    setTimeout(() => { scheduleQuotaSync(); syncThreadWatermark(); syncProjectWatermark(); syncStandbyBrief(); syncComposerTelemetry(); }, 500);
    setTimeout(scheduleQuotaSync, 1600);
    setTimeout(scheduleQuotaSync, 3200);
  } else {
    document.addEventListener(
      'DOMContentLoaded',
      () => {
        domObserver.observe(document.body, observerOptions);
        scheduleQuotaSync();
        syncThreadWatermark();
        syncProjectWatermark();
        syncStandbyBrief();
        syncComposerTelemetry();
        setTimeout(() => { scheduleQuotaSync(); syncThreadWatermark(); syncProjectWatermark(); syncStandbyBrief(); syncComposerTelemetry(); }, 500);
        setTimeout(scheduleQuotaSync, 1600);
        setTimeout(scheduleQuotaSync, 3200);
      },
      { once: true }
    );
  }

  function syncVisibility() {
    root.toggleAttribute('data-frontier-hidden', document.hidden);
    if (document.hidden) {
      root.removeAttribute('data-frontier-busy');
      stopStopwatch();
      cue?.remove();
      hideSmoothCaret();
      clearAllCollapseGhosts();
      document.getElementById('frontier-toast')?.remove();
    } else {
      scheduleQuotaSync();
      syncProjectWatermark();
      syncStandbyBrief();
      syncComposerTelemetry();
      scheduleMissionCheck();
    }
  }
  document.addEventListener('visibilitychange', syncVisibility);
  syncVisibility();
}

if (document.documentElement) {
  applyFrontier();
} else {
  document.addEventListener('DOMContentLoaded', applyFrontier, { once: true });
}
