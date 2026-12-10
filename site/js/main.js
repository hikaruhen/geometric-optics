/**
 * Application bootstrap — v2.0 (6 Optics Exploration Units + 5-Level Quiz):
 * Wires 4-layer store, shared SVG hit-layer across all 6 units, floating 6-unit popover,
 * unified POE toggle, floating Settings drawer, context-aware Help modal, Quiz view,
 * fullscreen toggle, reset confirmation modal, and resize sync.
 */

import { UNIT_CATALOG, createStore } from './state/store.js';
import { createHitLayer } from './ui/hit-layer.js';
import { createSimView } from './views/sim-view.js';
import { createPinholeView } from './views/pinhole-view.js';
import { createRefractionView } from './views/refraction-view.js';
import { createPrismView } from './views/prism-view.js';
import { createColorView } from './views/color-view.js';
import { createQuizView } from './views/quiz-view.js';

const HELP_CONTENT = {
  lens: {
    title: '透鏡成像 — 操作與物理法則',
    html: `
      <h3>直接拖曳與互動操作</h3>
      <ul>
        <li><strong>左右拖曳物體底座</strong>：改變物距 p（物高鎖定不誤偏）；<strong>上下拖曳頂端圓點</strong>：單獨改變物高 h。</li>
        <li><strong>拖曳焦點 F 與平行光(∞)</strong>：直接焦距模式下可拖曳焦點 F；點選舞台下方 <strong>平行光(∞) / &gt;2F / =2F / F~2F / =F / &lt;F</strong> 可快速跳位（點選「平行光(∞)」可演示無窮遠平行光聚焦或發散）。</li>
        <li><strong>光源＋紙屏與旋轉長尺</strong>：切換物體為「光源」時可拖曳右側紙屏觀察聚焦光點（搭配「平行光(∞)」可將紙屏移至 x = +f 演示太陽光聚光）；於 ⚙ 設定可開啟<strong>旋轉長尺</strong>對齊光線與焦點。</li>
        <li><strong>課堂提問（👁 提問／👁 揭曉）</strong>：隱藏像、光線與成像數據，保留物距供預測討論。</li>
      </ul>
      <h3>三條主光線與成像公式</h3>
      <ul>
        <li><strong style="color:#fde047">黃線（平行→過焦點）</strong>：平行主軸入射，經凸透鏡通過對側焦點 F（凹透鏡則反向延長過同側 F）。</li>
        <li><strong style="color:#4ade80">綠線（過鏡心不偏折）</strong>：通過透鏡光心 O 的光線直線前進。</li>
        <li><strong style="color:#fb923c">橘線（過焦點→平行）</strong>：通過焦點入射，折射後平行主軸射出。</li>
        <li>薄透鏡高斯公式：<strong>1/f = 1/p + 1/q</strong>，放大率 <strong>M = |q / p|</strong>。</li>
      </ul>
    `,
  },
  mirror: {
    title: '面鏡反射成像 — 操作與物理法則',
    html: `
      <h3>直接拖曳與互動操作</h3>
      <ul>
        <li><strong>凹面鏡／凸面鏡／平面鏡與平行光(∞)</strong>：可於底部切換元件，並點選舞台下方「平行光(∞)」演示凹面鏡聚光、凸面鏡發散與平面鏡平行反射；⚙ 設定提供<strong>旋轉長尺</strong>輔助對齊光路。</li>
        <li><strong>企鵝左右翻轉</strong>：透過不對稱企鵝物體，清楚觀察平面鏡「左右相反、正立等大虛像」與球面鏡倒立實像的差別。</li>
        <li><strong>單側焦點標示</strong>：球面鏡焦點僅位於單側（凹面鏡在鏡前實焦點、凸面鏡在鏡後虛焦點）。</li>
      </ul>
      <h3>反射定律與主光線</h3>
      <ul>
        <li><strong style="color:#fde047">黃線</strong>：平行主軸入射，反射後通過（或反向延長過）焦點 F；平面鏡為垂直鏡面入射原路反射。</li>
        <li><strong style="color:#4ade80">綠線</strong>：射向鏡面頂點，依「入射角＝反射角」對稱反射。</li>
        <li><strong style="color:#fb923c">橘線</strong>：通過焦點入射，反射後平行主軸射出。</li>
      </ul>
    `,
  },
  pinhole: {
    title: '立體 3D 針孔成像 — 操作與物理法則',
    html: `
      <h3>立體四色光線與互動操作</h3>
      <ul>
        <li><strong>四色 3D 光路</strong>：<strong style="color:#fde047">黃（上→下）</strong>、<strong style="color:#fb923c">橘（下→上）</strong>、<strong style="color:#38bdf8">青（左→右）</strong>、<strong style="color:#f472b6">粉（右→左）</strong>四道直線光束全數穿過針孔，直觀呈現「上下顛倒且左右相反」。</li>
        <li><strong>三元件自由拖曳</strong>：直接左右拖曳「物體」、「立體針孔板」與「立體紙屏」改變物距 u 與像距 v；上下拖曳頂端圓點可調物高。</li>
        <li><strong>孔徑與雙針孔實驗</strong>：展開 ⚙ 設定可切換圓／三角／方孔並開啟相似三角形；孔過大時像會模糊並漸退化為孔形亮斑，雙孔則同時呈現兩個 3D 實像。</li>
      </ul>
      <h3>核心原理</h3>
      <ul>
        <li><strong>光的直線傳播</strong>：光源各點直線穿過針孔抵達紙屏，形成<strong>上下顛倒、左右相反的實像</strong>。</li>
        <li><strong>相似三角形</strong>：像高 / 物高 ＝ 像距 v / 物距 u；當 v = u 成等大實像、v &gt; u 成放大、v &lt; u 成縮小。</li>
      </ul>
    `,
  },
  refraction: {
    title: '光的折射與視深 — 操作與物理法則',
    html: `
      <h3>直接拖曳與互動操作</h3>
      <ul>
        <li><strong>交界面折射</strong>：拖曳雷射筆改變入射角 θ₁；可切換光線／波前模式、快速選擇介質組合，並在 ⚙ 設定開啟可拖曳的 360° 量角器與<strong>旋轉長尺</strong>對齊入射／折射光線方向。</li>
        <li><strong>水中視深</strong>：切換子模式後，可直接拖曳水中實魚與岸上觀察者眼睛，並搭配<strong>旋轉長尺</strong>對齊折射光與水中虛像延長線。</li>
      </ul>
      <h3>核心原理</h3>
      <ul>
        <li><strong>司乃耳定律</strong>：<strong>n₁ sin θ₁ = n₂ sin θ₂</strong>，光在折射率 n 越大的介質中速率越慢（v = c / n）、波長越短。</li>
        <li><strong>偏折口訣</strong>：由快（光疏）進入慢（光密）會<strong>偏向法線</strong>；由慢進入快會<strong>偏離法線</strong>。</li>
        <li><strong>全反射（TIR）</strong>：光由光密射向光疏且入射角 θ₁ &gt; 臨界角 θc（sin θc = n₂/n₁）時，無折射光、100% 反射。</li>
      </ul>
    `,
  },
  prism: {
    title: '三稜鏡與色散（含雙光源聚光）— 操作與物理法則',
    html: `
      <h3>直接拖曳與互動操作</h3>
      <ul>
        <li><strong>獨立雙光源（光源 1／光源 2）</strong>：點擊底部「光源2」可開啟第二道獨立雷射筆，自由上下拖曳位置與旋轉角度；單色模式下可在 ⚙ 設定獨立波長以同屏比較紅、紫光偏折差。</li>
        <li><strong>雙稜鏡「聚光」與「合光」</strong>：選擇「雙稜鏡」後可切換<strong>聚光（底對底上下對齊，演繹凸透鏡會聚於聚光點）</strong>與<strong>合光（牛頓倒置雙稜鏡將七色合回白光）</strong>。</li>
        <li><strong>自由移動與旋轉</strong>：拖曳稜鏡／玻璃磚中心移動位置，拖曳外圈旋轉鈕改變角度；⚙ 設定提供<strong>旋轉長尺</strong>對齊入射原方向與偏折出射光；另有長方磚（側向平移）與半圓磚。</li>
      </ul>
      <h3>核心原理</h3>
      <ul>
        <li><strong>色散成因</strong>：白光由多種色光混合而成；玻璃中<strong>紅光速率最快、偏折最小</strong>；<strong>紫光速率最慢、偏折最大</strong>。</li>
        <li><strong>雙三稜鏡聚光原理</strong>：光線通過稜鏡會向較厚的底部偏折，因此上下底對底拼接的雙稜鏡可將平行光會聚於同一個聚光點。</li>
      </ul>
    `,
  },
  color: {
    title: '光與顏色 — 操作與物理法則',
    html: `
      <h3>直接拖曳與互動操作</h3>
      <ul>
        <li><strong>三原色混色</strong>：拖曳紅（R）、綠（G）、藍（B）三盞投射光束自由重疊，或拖動下方強度滑桿與 ⚙ 預設組合。</li>
        <li><strong>濾光片與物體</strong>：自由搭配入射光色、第一片與第二片濾光片，觀察「白底紅花綠葉」或單色卡在各色光下的所見顏色。</li>
      </ul>
      <h3>核心原理</h3>
      <ul>
        <li><strong>光的加法混色</strong>：紅＋綠＝黃、綠＋藍＝青、紅＋藍＝洋紅、紅＋綠＋藍＝白。</li>
        <li><strong>透明濾光片</strong>：只允許自身對應的色光通過，其餘色光全數吸收（紅＋綠兩片疊加將完全不透光呈黑色）。</li>
        <li><strong>不透明物體</strong>：物體的顏色取決於「被反射進眼睛的色光」；白物體全反射、黑物體全吸收、紅花只反射紅光（綠光照射下呈黑色）。</li>
      </ul>
    `,
  },
  quiz: {
    title: '測驗模式 — 5 關挑戰說明',
    html: `
      <h3>關卡架構與計分方式</h3>
      <ul>
        <li><strong>關卡 1～3（透鏡與面鏡）</strong>：涵蓋凸透鏡、凹透鏡、凹面鏡、凸面鏡與平面鏡之觀念判斷、實作拖曳與元件反推。</li>
        <li><strong>關卡 4（針孔與折射）</strong>：涵蓋 F 字三角形針孔迷思、拖曳紙屏達等大成像、折射偏折方向、全反射與水中視深。</li>
        <li><strong>關卡 5（色散與光色）</strong>：涵蓋紅紫光速率與偏折比較、單色光不色散、RGB 加法混色、雙濾光片與紅花綠葉經典題。</li>
        <li><strong>作答與星等</strong>：答錯立即提供提示並可無限次重試，答對立即展開真實光路驗證；星等依首次答對率紀錄於本機瀏覽器。</li>
      </ul>
    `,
  },
};

const store = createStore();

const simSvgEl = document.getElementById('sim-svg');
const simHitOverlayEl = document.getElementById('sim-hit-layer');
const simHitLayer = createHitLayer(simSvgEl, simHitOverlayEl);

const simView = createSimView(store, simHitLayer);
const extraViews = {
  pinhole: createPinholeView(store, simHitLayer),
  refraction: createRefractionView(store, simHitLayer),
  prism: createPrismView(store, simHitLayer),
  color: createColorView(store, simHitLayer),
};
const quizView = createQuizView(store);

const simWorkspaceEl = document.getElementById('sim-workspace');
const quizWorkspaceEl = document.getElementById('quiz-workspace');
const modeButtons = Array.from(document.querySelectorAll('.tab-btn[data-mode]'));

const unitMenuAnchorEl = document.querySelector('.unit-menu-anchor');
const btnUnitMenu = document.getElementById('btn-unit-menu');
const unitPillLabelEl = document.getElementById('unit-pill-label');
const unitPopoverEl = document.getElementById('unit-popover');
const unitPopoverGridEl = document.getElementById('unit-popover-grid');

const lensMirrorDockEl = document.getElementById('lens-mirror-dock');
const extraDockEl = document.getElementById('extra-dock');
const lensMirrorDrawerEl = document.getElementById('lens-mirror-drawer');
const extraDrawerEl = document.getElementById('extra-drawer');

const btnToggleInfo = document.getElementById('btn-toggle-info');
const btnReset = document.getElementById('btn-reset');
const btnHelp = document.getElementById('btn-help');
const btnFullscreen = document.getElementById('btn-fullscreen');
const helpModalEl = document.getElementById('help-modal');
const helpModalTitleEl = document.getElementById('help-modal-title');
const helpModalBodyEl = document.getElementById('help-modal-body');
const btnCloseHelp = document.getElementById('btn-close-help');

const btnSettings = document.getElementById('btn-settings');
const settingsDrawerEl = document.getElementById('settings-drawer');
const btnCloseSettings = document.getElementById('btn-close-settings');

const confirmResetModalEl = document.getElementById('confirm-reset-modal');
const btnConfirmResetClose = document.getElementById('btn-confirm-reset-close');
const btnConfirmResetCancel = document.getElementById('btn-confirm-reset-cancel');
const btnConfirmResetYes = document.getElementById('btn-confirm-reset-yes');

let lastRenderedUnit = null;

// Populate 6-unit floating card grid once
for (const u of UNIT_CATALOG) {
  const card = document.createElement('button');
  card.type = 'button';
  card.className = 'unit-card-btn';
  card.dataset.unitId = u.id;
  card.setAttribute('role', 'menuitem');
  card.innerHTML = `
    <span class="unit-card-name">${u.name}</span>
    <span class="unit-card-desc">${u.desc}</span>
  `;
  card.addEventListener('click', () => {
    simHitLayer.cancelActiveDrag();
    quizView.cancelDrag();
    store.setUnit(u.id);
  });
  unitPopoverGridEl.appendChild(card);
}

btnUnitMenu.addEventListener('click', (e) => {
  e.stopPropagation();
  store.setUnitMenu(!store.state.playIntent.showUnitMenu);
});

for (const btn of modeButtons) {
  btn.addEventListener('click', () => {
    simHitLayer.cancelActiveDrag();
    quizView.cancelDrag();
    store.setMode(btn.dataset.mode);
  });
}

// Unified POE toggle across ALL 6 exploration units
btnToggleInfo.addEventListener('click', () => {
  if (store.state.config.activeMode !== 'explore') return;
  const unit = store.state.config.activeUnit;
  const cfg = store.state.config[unit];
  if (!cfg) return;
  store.updateBench(unit, { showInfoCard: !cfg.showInfoCard });
});

btnReset.addEventListener('click', () => {
  const mode = store.state.config.activeMode;
  if (mode === 'explore') {
    simHitLayer.cancelActiveDrag();
    store.resetBench(store.state.config.activeUnit);
  } else {
    const session = store.state.progress.quizSession;
    if (session) {
      quizView.cancelDrag();
      store.startQuizLevel(session.levelId);
    } else {
      store.setConfirmResetModal(true);
    }
  }
});

btnHelp.addEventListener('click', () => {
  store.setSettingsDrawer(false);
  store.setUnitMenu(false);
  store.setHelpModal(true);
});
btnCloseHelp.addEventListener('click', () => store.setHelpModal(false));
helpModalEl.addEventListener('click', (e) => {
  if (e.target === helpModalEl) store.setHelpModal(false);
});

btnSettings.addEventListener('click', (e) => {
  e.stopPropagation();
  store.setSettingsDrawer(!store.state.playIntent.showSettingsDrawer);
});
btnCloseSettings.addEventListener('click', () => store.setSettingsDrawer(false));

// Close floating drawers/popovers when clicking/tapping outside
document.addEventListener('pointerdown', (e) => {
  if (store.state.playIntent.showSettingsDrawer) {
    if (!settingsDrawerEl.contains(e.target) && !btnSettings.contains(e.target)) {
      store.setSettingsDrawer(false);
    }
  }
  if (store.state.playIntent.showUnitMenu) {
    if (!unitPopoverEl.contains(e.target) && !btnUnitMenu.contains(e.target)) {
      store.setUnitMenu(false);
    }
  }
});

btnConfirmResetClose.addEventListener('click', () => store.setConfirmResetModal(false));
btnConfirmResetCancel.addEventListener('click', () => store.setConfirmResetModal(false));
btnConfirmResetYes.addEventListener('click', () => store.resetAllQuizProgress());
confirmResetModalEl.addEventListener('click', (e) => {
  if (e.target === confirmResetModalEl) store.setConfirmResetModal(false);
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (store.state.playIntent.showConfirmResetModal) {
      e.preventDefault();
      store.setConfirmResetModal(false);
    } else if (store.state.playIntent.showHelpModal) {
      e.preventDefault();
      store.setHelpModal(false);
    } else if (store.state.playIntent.showUnitMenu) {
      e.preventDefault();
      store.setUnitMenu(false);
    } else if (store.state.playIntent.showSettingsDrawer) {
      e.preventDefault();
      store.setSettingsDrawer(false);
    }
  }
});

btnFullscreen.addEventListener('click', async () => {
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
    } else {
      await document.exitFullscreen();
    }
  } catch {
    // Fullscreen may be blocked in headless or restricted iframes
  }
});

function computeResponsiveViewBox(svgEl, mode, unit) {
  const rect = svgEl.getBoundingClientRect();
  const stageW = rect.width;
  const stageH = rect.height;
  // Standard 640x330 on desktop, tablets, and landscape
  if (!stageW || !stageH || stageW > 500 || stageH <= stageW * 1.15) {
    svgEl.setAttribute('viewBox', '-320 -165 640 330');
    svgEl.classList.remove('is-portrait-stage');
    delete svgEl.dataset.portrait;
    svgEl.style.removeProperty('--portrait-label-size');
    return;
  }

  // P1-6: Mobile portrait narrow-width stage -> tighten horizontal span around active unit core
  // and match stage aspect vertically so graphics enlarge and backgrounds fill 100% with zero black bands!
  let xMin = -245;
  let xMax = 245;

  if (mode === 'quiz') {
    xMin = -255;
    xMax = 255;
  } else if (unit === 'lens' || unit === 'mirror') {
    const cfg = store.state.config[unit];
    const objX = cfg.objectAtInfinity ? -205 : (cfg.objectX ?? -195);
    const f = cfg.focalLengthMag ?? 80;
    const rightNeed =
      cfg.objectKind === 'lamp' && unit === 'lens'
        ? Math.max(210, (cfg.screenX ?? 145) + 46)
        : Math.max(210, Math.min(260, 2 * f + 38));
    const leftNeed = Math.min(-230, objX - 42);
    xMin = Math.max(-310, leftNeed);
    xMax = Math.min(310, rightNeed);
  } else if (unit === 'refraction') {
    xMin = -210;
    xMax = 210;
  } else if (unit === 'pinhole') {
    xMin = -205;
    xMax = 332;
  } else if (unit === 'prism') {
    const cfg = store.state.config.prism;
    if (cfg.shape === 'double-focus') {
      xMin = -292;
      xMax = 218;
    } else {
      xMin = -292;
      xMax = 308;
    }
  } else if (unit === 'color') {
    const cfg = store.state.config.color;
    if (cfg.subMode === 'mix') {
      xMin = -205;
      xMax = 205;
    } else {
      xMin = -295;
      xMax = 295;
    }
  }

  const vbW = Math.max(400, xMax - xMin);
  const vbH = Math.max(330, Math.round(vbW * (stageH / stageW)));
  const yMin = -Math.round(vbH / 2);

  svgEl.setAttribute('viewBox', `${Math.round(xMin)} ${yMin} ${Math.round(vbW)} ${vbH}`);
  svgEl.classList.add('is-portrait-stage');
  svgEl.dataset.portrait = '1';

  // Ensure every major .svg-label renders at >= 12.2 CSS px regardless of unit span!
  const pxPerUnit = stageW / vbW;
  const labelSvgPx = Math.max(13.5, Math.min(21, Math.ceil(12.4 / pxPerUnit)));
  svgEl.style.setProperty('--portrait-label-size', `${labelSvgPx}px`);
}

function syncActiveLayout() {
  const mode = store.state.config.activeMode;
  const unit = store.state.config.activeUnit;
  if (mode === 'quiz') {
    const quizSvgEl = document.getElementById('quiz-svg');
    if (quizSvgEl) {
      const prev = quizSvgEl.dataset.portrait || '';
      computeResponsiveViewBox(quizSvgEl, 'quiz', unit);
      if ((quizSvgEl.dataset.portrait || '') !== prev) {
        quizView.render();
        return;
      }
    }
    quizView.syncLayout();
    return;
  }
  const prev = simSvgEl.dataset.portrait || '';
  computeResponsiveViewBox(simSvgEl, 'explore', unit);
  if ((simSvgEl.dataset.portrait || '') !== prev) {
    renderAll();
    return;
  }
  if (unit === 'lens' || unit === 'mirror') {
    simView.syncLayout();
  } else if (extraViews[unit]) {
    extraViews[unit].syncLayout();
  }
}

document.addEventListener('fullscreenchange', () => {
  btnFullscreen.title = document.fullscreenElement ? '退出全螢幕' : '切換全螢幕';
  btnFullscreen.setAttribute('aria-label', btnFullscreen.title);
  requestAnimationFrame(syncActiveLayout);
});

function renderAll() {
  const mode = store.state.config.activeMode;
  const unit = store.state.config.activeUnit;
  const unitMeta = UNIT_CATALOG.find((u) => u.id === unit) || UNIT_CATALOG[3];

  // P1-7: Clean Quiz Mode Top Bar (hide explore unit-menu pill and ambiguous reset button in quiz mode)
  const isQuizMode = mode === 'quiz';
  if (unitMenuAnchorEl) unitMenuAnchorEl.hidden = isQuizMode;
  btnReset.hidden = isQuizMode;

  // Update Top Bar Unit Pill & Floating Menu
  unitPillLabelEl.textContent = unitMeta.short;
  const menuOpen = !isQuizMode && store.state.playIntent.showUnitMenu;
  unitPopoverEl.hidden = !menuOpen;
  btnUnitMenu.classList.toggle('is-open', menuOpen);
  btnUnitMenu.setAttribute('aria-expanded', String(menuOpen));
  for (const card of unitPopoverGridEl.querySelectorAll('.unit-card-btn')) {
    card.classList.toggle('is-active', card.dataset.unitId === unit && mode === 'explore');
  }

  // Update Mode Tabs
  for (const btn of modeButtons) {
    const active = btn.dataset.mode === mode;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  }

  simWorkspaceEl.hidden = mode === 'quiz';
  quizWorkspaceEl.hidden = mode !== 'quiz';
  helpModalEl.hidden = !store.state.playIntent.showHelpModal;
  confirmResetModalEl.hidden = !store.state.playIntent.showConfirmResetModal;

  // Context-aware Help Modal Content
  const helpKey = mode === 'quiz' ? 'quiz' : unit;
  const helpEntry = HELP_CONTENT[helpKey] || HELP_CONTENT.lens;
  helpModalTitleEl.textContent = helpEntry.title;
  helpModalBodyEl.innerHTML = helpEntry.html;

  // Settings Drawer
  const drawerOpen = mode !== 'quiz' && store.state.playIntent.showSettingsDrawer;
  settingsDrawerEl.hidden = !drawerOpen;
  btnSettings.classList.toggle('is-open', drawerOpen);
  btnSettings.setAttribute('aria-expanded', String(drawerOpen));

  if (mode === 'quiz') {
    simHitLayer.cancelActiveDrag();
    const quizSvgEl = document.getElementById('quiz-svg');
    if (quizSvgEl) computeResponsiveViewBox(quizSvgEl, 'quiz', unit);
    quizView.render();
    return;
  }

  // Switching between units: unmount previous extra view cleanly so dynamic dock/drawer remounts
  if (lastRenderedUnit && lastRenderedUnit !== unit && extraViews[lastRenderedUnit]) {
    extraViews[lastRenderedUnit].unmount();
  }
  lastRenderedUnit = unit;

  const isLensOrMirror = unit === 'lens' || unit === 'mirror';
  lensMirrorDockEl.hidden = !isLensOrMirror;
  extraDockEl.hidden = isLensOrMirror;
  lensMirrorDrawerEl.hidden = !isLensOrMirror;
  extraDrawerEl.hidden = isLensOrMirror;

  // Apply responsive portrait viewBox BEFORE rendering SVG & syncing hit-layer!
  computeResponsiveViewBox(simSvgEl, 'explore', unit);

  if (isLensOrMirror) {
    simView.render();
  } else if (extraViews[unit]) {
    extraViews[unit].render();
  }
}

store.subscribe(renderAll);

let resizeRaf = null;
window.addEventListener('resize', () => {
  if (resizeRaf) cancelAnimationFrame(resizeRaf);
  resizeRaf = requestAnimationFrame(syncActiveLayout);
});

renderAll();
requestAnimationFrame(syncActiveLayout);
