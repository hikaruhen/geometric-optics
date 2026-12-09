/**
 * Unit D: Light & Color (光與顏色) interactive view & reusable SVG renderer.
 * Supports two submodes:
 *   1. 'mix'    : Additive RGB Spotlights (三原色混色) with true screen-blend overlapping circles
 *   2. 'filter' : Light × 0/1/2 Filters × Opaque Object (紅花綠葉白底 / 單色卡) RGB channel beam tracing
 */

import { clamp } from '../physics/optics.js';
import {
  COLOR_CHANNELS,
  FILTER_CHOICES,
  LIGHT_CHOICES,
  OBJECT_CARD_CHOICES,
  computeFilterObjectScene,
  computeSpotlightMix,
} from '../physics/color.js';
import { svgEl, svgPoeBadge, svgRayArrow, svgText } from '../ui/svg-utils.js';

const CHANNEL_COLORS = ['#ef4444', '#22c55e', '#3b82f6'];
const CHANNEL_OFFSETS = [-8, 0, 8];

function drawRgbBeamBundle(parent, x1, y1, x2, y2, rgbTuple, showAbsorbedAtEnd = false, absorbedMask = [0, 0, 0]) {
  for (let i = 0; i < 3; i += 1) {
    if (!rgbTuple[i]) continue;
    const oy = CHANNEL_OFFSETS[i];
    const col = CHANNEL_COLORS[i];
    parent.appendChild(
      svgEl('line', {
        x1,
        y1: -(y1 + oy),
        x2,
        y2: -(y2 + oy),
        stroke: col,
        'stroke-width': 3.2,
        'stroke-linecap': 'round',
      }),
    );
    const arr = svgRayArrow({ x: x1, y: y1 + oy }, { x: x2, y: y2 + oy }, 0.54, col, 4.4);
    if (arr) parent.appendChild(arr);

    if (showAbsorbedAtEnd && absorbedMask[i]) {
      const ex = x2 - 4;
      const ey = -(y2 + oy);
      parent.appendChild(
        svgEl('path', {
          d: `M ${ex - 4} ${ey - 4} L ${ex + 4} ${ey + 4} M ${ex + 4} ${ey - 4} L ${ex - 4} ${ey + 4}`,
          stroke: '#f8fafc',
          'stroke-width': 1.8,
        }),
      );
    }
  }
}

function drawFilterPane(x, filter, label) {
  const g = svgEl('g', { class: 'color-filter-pane' });
  const active = filter.id !== 'none';
  g.appendChild(
    svgEl('rect', {
      x: x - 9,
      y: -84,
      width: 18,
      height: 168,
      rx: 4,
      fill: active ? filter.hex : 'rgba(148, 163, 184, 0.08)',
      'fill-opacity': active ? '0.42' : '1',
      stroke: active ? filter.hex : '#475569',
      'stroke-width': active ? 2.4 : 1.4,
      'stroke-dasharray': active ? null : '5 4',
    }),
  );
  g.appendChild(
    svgText(active ? `${filter.name}濾片` : `${label}：無`, {
      x,
      y: -94,
      'text-anchor': 'middle',
      fill: active ? '#f8fafc' : '#94a3b8',
      'font-size': 11.5,
      'font-weight': 700,
      class: 'svg-label',
    }),
  );
  return g;
}

/**
 * Reusable pure SVG renderer for Unit D: RGB Mix OR Filter + Object.
 */
export function renderColorSvg(svgElTarget, cfg, options = {}) {
  const { showResult = true, poeHidden = false, draggable = true } = options;
  svgElTarget.innerHTML = '';

  if (cfg.subMode === 'mix') {
    const mix = computeSpotlightMix({
      spotR: cfg.spotR,
      spotG: cfg.spotG,
      spotB: cfg.spotB,
      radius: 76,
    });

    // Pitch-black full-bleed backdrop for pure additive screen-blend colors
    svgElTarget.appendChild(svgEl('rect', { x: -640, y: -360, width: 1280, height: 720, fill: '#02040a' }));

    const spots = [
      { key: 'R', spot: mix.spotR, color: '#ff0000', label: '紅(R)' },
      { key: 'G', spot: mix.spotG, color: '#00ff00', label: '綠(G)' },
      { key: 'B', spot: mix.spotB, color: '#0000ff', label: '藍(B)' },
    ];

    const blendG = svgEl('g', { style: 'isolation: isolate;' });
    for (const item of spots) {
      const op = clamp(item.spot.intensity, 0, 1);
      if (op > 0.01) {
        blendG.appendChild(
          svgEl('circle', {
            cx: item.spot.x,
            cy: -item.spot.y,
            r: mix.radius,
            fill: item.color,
            opacity: op.toFixed(2),
            style: 'mix-blend-mode: screen;',
          }),
        );
      }
    }
    svgElTarget.appendChild(blendG);

    // Subtle handle rings & channel labels
    for (const item of spots) {
      if (!draggable && item.spot.intensity <= 0.01) continue;
      svgElTarget.appendChild(
        svgEl('circle', {
          cx: item.spot.x,
          cy: -item.spot.y,
          r: mix.radius,
          fill: 'none',
          stroke: 'rgba(255,255,255,0.22)',
          'stroke-width': 1.2,
          'stroke-dasharray': '4 4',
        }),
      );
      if (draggable) {
        svgElTarget.appendChild(
          svgEl('circle', {
            cx: item.spot.x,
            cy: -item.spot.y,
            r: 7,
            fill: 'rgba(15, 23, 42, 0.55)',
            stroke: '#ffffff',
            'stroke-width': 1.6,
          }),
        );
      }
      const lblDx = item.key === 'R' ? -30 : item.key === 'G' ? 30 : 0;
      const lblDy = item.key === 'B' ? 34 : -22;
      svgElTarget.appendChild(
        svgText(`${item.label} ${Math.round(item.spot.intensity * 100)}%`, {
          x: item.spot.x + lblDx,
          y: -item.spot.y + lblDy,
          'text-anchor': 'middle',
          fill: '#ffffff',
          'font-size': 11.5,
          'font-weight': 800,
          class: 'svg-label',
        }),
      );
    }

    // Dynamic overlap labels
    if (showResult) {
      for (const lbl of mix.labels) {
        svgElTarget.appendChild(
          svgText(lbl.text, {
            x: lbl.x,
            y: -lbl.y + 4,
            'text-anchor': 'middle',
            fill: lbl.darkText ? '#0f172a' : '#f8fafc',
            'font-size': 12,
            'font-weight': 800,
            style: lbl.darkText ? 'paint-order:stroke;stroke:rgba(255,255,255,0.55);stroke-width:3px;' : '',
          }),
        );
      }
    } else if (poeHidden) {
      svgElTarget.appendChild(svgPoeBadge('課堂提問中：混色標示已隱藏'));
    }
    return;
  }

  // Submode 2: Light -> Filter 1 -> [Filter 2] -> Opaque Object -> Observer Eye
  const scene = computeFilterObjectScene(cfg);
  const xLight = -255;
  const xF1 = -132;
  const xF2 = -52;
  const xObj = 65;
  const xEye = 228;

  // Light source lamp box
  svgElTarget.appendChild(
    svgEl('rect', {
      x: xLight - 36,
      y: -38,
      width: 56,
      height: 76,
      rx: 10,
      fill: '#1e293b',
      stroke: scene.light.hex,
      'stroke-width': 2.5,
    }),
  );
  svgElTarget.appendChild(
    svgEl('circle', {
      cx: xLight - 8,
      cy: 0,
      r: 18,
      fill: scene.light.hex,
      opacity: '0.92',
    }),
  );
  svgElTarget.appendChild(
    svgText(`${scene.light.name}光(${scene.light.code})`, {
      x: xLight - 8,
      y: 56,
      'text-anchor': 'middle',
      fill: '#f8fafc',
      'font-size': 12,
      'font-weight': 800,
      class: 'svg-label',
    }),
  );

  // Filter 1 & optional Filter 2
  svgElTarget.appendChild(drawFilterPane(xF1, scene.filter1, '濾片1'));
  if (scene.filter2Enabled) {
    svgElTarget.appendChild(drawFilterPane(xF2, scene.filter2, '濾片2'));
  }

  // Segment 1: Light -> Filter 1 (ALWAYS visible!)
  const absAtF1 = scene.light.rgb.map((v, i) => (v === 1 && scene.afterFilter1Rgb[i] === 0 ? 1 : 0));
  drawRgbBeamBundle(svgElTarget, xLight + 20, 0, xF1 - 10, 0, scene.light.rgb, showResult && scene.filter1.id !== 'none', absAtF1);

  if (showResult) {
    // Segment 2: After Filter 1 -> Filter 2 (or directly to Object)
    if (scene.filter2Enabled) {
      const absAtF2 = scene.afterFilter1Rgb.map((v, i) => (v === 1 && scene.incidentRgb[i] === 0 ? 1 : 0));
      drawRgbBeamBundle(svgElTarget, xF1 + 10, 0, xF2 - 10, 0, scene.afterFilter1Rgb, scene.filter2.id !== 'none', absAtF2);
      // After Filter 2 -> Object
      const primarySurf = scene.surfaces[0];
      const absAtObj = scene.incidentRgb.map((v, i) => (v === 1 && primarySurf.reflectedRgb[i] === 0 ? 1 : 0));
      drawRgbBeamBundle(svgElTarget, xF2 + 10, 0, xObj - 34, 0, scene.incidentRgb, scene.objectMode === 'card', absAtObj);
    } else {
      const primarySurf = scene.surfaces[0];
      const absAtObj = scene.incidentRgb.map((v, i) => (v === 1 && primarySurf.reflectedRgb[i] === 0 ? 1 : 0));
      drawRgbBeamBundle(svgElTarget, xF1 + 10, 0, xObj - 34, 0, scene.incidentRgb, scene.objectMode === 'card', absAtObj);
    }
  }

  // Opaque Object Display
  if (scene.objectMode === 'flower') {
    const [flowerS, leafS, paperS] = scene.surfaces;
    const pCol = showResult ? paperS.seenColor.hex : '#f8fafc';
    const fCol = showResult ? flowerS.seenColor.hex : '#ef4444';
    const lCol = showResult ? leafS.seenColor.hex : '#22c55e';

    // White paper card backdrop
    svgElTarget.appendChild(
      svgEl('rect', {
        x: xObj - 34,
        y: -76,
        width: 82,
        height: 152,
        rx: 10,
        fill: pCol,
        stroke: '#94a3b8',
        'stroke-width': 2,
      }),
    );
    // Stem + Leaves (P2-5: bold dark contour ensures clear leaf silhouette even under green light on green paper)
    svgElTarget.appendChild(svgEl('line', { x1: xObj + 7, y1: -10, x2: xObj + 7, y2: 52, stroke: '#0f172a', 'stroke-width': 8.2, 'stroke-linecap': 'round' }));
    svgElTarget.appendChild(svgEl('line', { x1: xObj + 7, y1: -10, x2: xObj + 7, y2: 52, stroke: lCol, 'stroke-width': 4.8, 'stroke-linecap': 'round' }));
    svgElTarget.appendChild(svgEl('ellipse', { cx: xObj - 8, cy: 26, rx: 16, ry: 8, fill: lCol, stroke: '#0f172a', 'stroke-width': 2.2, transform: `rotate(-25 ${xObj - 8} 26)` }));
    svgElTarget.appendChild(svgEl('ellipse', { cx: xObj + 22, cy: 32, rx: 16, ry: 8, fill: lCol, stroke: '#0f172a', 'stroke-width': 2.2, transform: `rotate(25 ${xObj + 22} 32)` }));
    // Flower Petals
    for (let k = 0; k < 5; k += 1) {
      const ang = (k * 72 * Math.PI) / 180;
      svgElTarget.appendChild(
        svgEl('circle', {
          cx: xObj + 7 + Math.cos(ang) * 14,
          cy: -26 + Math.sin(ang) * 14,
          r: 11,
          fill: fCol,
          stroke: '#0f172a',
          'stroke-width': 1,
        }),
      );
    }
    svgElTarget.appendChild(svgEl('circle', { cx: xObj + 7, cy: -26, r: 7, fill: showResult ? flowerS.seenColor.hex : '#fca5a5' }));

    // Intrinsic label above card
    svgElTarget.appendChild(
      svgText('白底紅花綠葉', {
        x: xObj + 7,
        y: -86,
        'text-anchor': 'middle',
        fill: '#e2e8f0',
        'font-size': 11.5,
        'font-weight': 800,
        class: 'svg-label',
      }),
    );

    // Reflected rays from flower (upper) & leaf (lower) toward observer eye
    if (showResult) {
      drawRgbBeamBundle(svgElTarget, xObj + 48, 28, xEye - 26, 20, flowerS.reflectedRgb);
      drawRgbBeamBundle(svgElTarget, xObj + 48, -26, xEye - 26, -20, leafS.reflectedRgb);
    }
  } else {
    const cardS = scene.surfaces[0];
    const fillHex = showResult ? cardS.seenColor.hex : cardS.intrinsicColor.hex;
    svgElTarget.appendChild(
      svgEl('rect', {
        x: xObj - 32,
        y: -66,
        width: 76,
        height: 132,
        rx: 10,
        fill: fillHex,
        stroke: '#94a3b8',
        'stroke-width': 2.2,
      }),
    );
    svgElTarget.appendChild(
      svgText(`原色：${cardS.intrinsicColor.name}卡`, {
        x: xObj + 6,
        y: -78,
        'text-anchor': 'middle',
        fill: '#e2e8f0',
        'font-size': 11.5,
        'font-weight': 800,
        class: 'svg-label',
      }),
    );
    if (showResult) {
      drawRgbBeamBundle(svgElTarget, xObj + 44, 0, xEye - 26, 0, cardS.reflectedRgb);
    }
  }

  // Observer Eye + Result Badge on right
  const eyeG = svgEl('g', { transform: `translate(${xEye} 0)` });
  eyeG.appendChild(svgEl('path', { d: 'M -22 0 Q 0 -17 22 0 Q 0 17 -22 0 Z', fill: '#f8fafc', stroke: '#38bdf8', 'stroke-width': 2 }));
  eyeG.appendChild(svgEl('circle', { cx: -5, cy: 0, r: 7.5, fill: '#0284c7' }));
  eyeG.appendChild(svgEl('circle', { cx: -6.5, cy: 0, r: 3.5, fill: '#0f172a' }));
  svgElTarget.appendChild(eyeG);

  // Perceived result badge below eye
  svgElTarget.appendChild(
    svgText(showResult ? scene.primarySummary : '提問中：所見顏色？', {
      x: xEye,
      y: 42,
      'text-anchor': 'middle',
      fill: showResult ? '#fde047' : '#fde68a',
      'font-size': 12,
      'font-weight': 800,
      class: 'svg-label',
    }),
  );

  // Concise bottom causal explanation bar
  if (showResult) {
    svgElTarget.appendChild(
      svgText(scene.causalText, {
        x: 0,
        y: 146,
        'text-anchor': 'middle',
        fill: '#cbd5e1',
        'font-size': 11.5,
        'font-weight': 700,
        class: 'svg-label',
      }),
    );
  } else if (poeHidden) {
    svgElTarget.appendChild(svgPoeBadge('課堂提問中：濾後光路與所見顏色已隱藏'));
  }
}

export function createColorView(store, hitLayer) {
  const svgElTarget = document.getElementById('sim-svg');
  const rayLegendEl = document.getElementById('sim-ray-legend');
  const quickJumpEl = document.getElementById('quick-jump-group');
  const extraDockEl = document.getElementById('extra-dock');
  const extraDrawerEl = document.getElementById('extra-drawer');

  const cardImgPosEl = document.getElementById('card-img-pos');
  const cardImgPropEl = document.getElementById('card-img-prop');
  const infoObjPosEl = document.getElementById('info-obj-pos');
  const infoObjNumEl = document.getElementById('info-obj-num');
  const infoImgPosEl = document.getElementById('info-img-pos');
  const infoImgNumEl = document.getElementById('info-img-num');
  const infoImgPropEl = document.getElementById('info-img-prop');
  const infoImgMagEl = document.getElementById('info-img-mag');
  const lampBadgeEl = document.getElementById('lamp-screen-badge');
  const btnToggleInfo = document.getElementById('btn-toggle-info');

  let lastSubMode = null;

  function mountControls(subMode) {
    if (lastSubMode === subMode) return;
    lastSubMode = subMode;

    if (subMode === 'mix') {
      extraDockEl.innerHTML = `
        <div class="dock-group" id="col-sub-group">
          <button type="button" class="seg-btn" data-col-sub="mix">三原色混色</button>
          <button type="button" class="seg-btn" data-col-sub="filter">濾光片與物體</button>
        </div>
        <div class="rgb-sliders-inline">
          <div class="rgb-mini-slider">
            <label for="col-r" style="color:#f87171">R</label>
            <input id="col-r" class="slider-input" type="range" min="0" max="100" step="5" value="100" aria-label="紅光強度" />
          </div>
          <div class="rgb-mini-slider">
            <label for="col-g" style="color:#4ade80">G</label>
            <input id="col-g" class="slider-input" type="range" min="0" max="100" step="5" value="100" aria-label="綠光強度" />
          </div>
          <div class="rgb-mini-slider">
            <label for="col-b" style="color:#60a5fa">B</label>
            <input id="col-b" class="slider-input" type="range" min="0" max="100" step="5" value="100" aria-label="藍光強度" />
          </div>
        </div>
        <button type="button" id="col-btn-stack" class="seg-btn">一鍵疊合</button>
      `;
      extraDrawerEl.innerHTML = `
        <div class="drawer-section">
          <span class="drawer-label">快捷混色預設</span>
          <div class="chip-wrap" id="col-mix-presets">
            <button type="button" class="chip-btn" data-mix="1,1,1">全亮白光</button>
            <button type="button" class="chip-btn" data-mix="1,1,0">紅+綠=黃</button>
            <button type="button" class="chip-btn" data-mix="0,1,1">綠+藍=青</button>
            <button type="button" class="chip-btn" data-mix="1,0,1">紅+藍=洋紅</button>
          </div>
        </div>
      `;
    } else {
      const lightBtns = LIGHT_CHOICES.map((id) => {
        const c = COLOR_CHANNELS[id];
        return `<button type="button" class="color-swatch-btn" data-light-id="${id}" title="${c.name}光"><span class="swatch-dot" style="background:${c.hex}"></span>${c.name}</button>`;
      }).join('');

      const filterBtns = (attr) =>
        FILTER_CHOICES.map((f) => {
          const dot = f.id === 'none' ? '' : `<span class="swatch-dot" style="background:${f.hex}"></span>`;
          return `<button type="button" class="color-swatch-btn" ${attr}="${f.id}">${dot}${f.name}</button>`;
        }).join('');

      const cardBtns = OBJECT_CARD_CHOICES.map((id) => {
        const c = COLOR_CHANNELS[id];
        return `<button type="button" class="color-swatch-btn" data-card-id="${id}"><span class="swatch-dot" style="background:${c.hex}"></span>${c.name}</button>`;
      }).join('');

      extraDockEl.innerHTML = `
        <div class="dock-group" id="col-sub-group">
          <button type="button" class="seg-btn" data-col-sub="mix">三原色混色</button>
          <button type="button" class="seg-btn" data-col-sub="filter">濾光片與物體</button>
        </div>
        <div class="dock-group" id="col-quick-light">
          <button type="button" class="seg-btn" data-light-id="white">白光</button>
          <button type="button" class="seg-btn" data-light-id="red">紅光</button>
          <button type="button" class="seg-btn" data-light-id="green">綠光</button>
          <button type="button" class="seg-btn" data-light-id="blue">藍光</button>
          <button type="button" class="seg-btn" data-light-id="yellow">黃光</button>
        </div>
        <div class="dock-group" id="col-obj-mode">
          <button type="button" class="seg-btn" data-obj-mode="flower">紅花綠葉</button>
          <button type="button" class="seg-btn" data-obj-mode="card">單色卡</button>
        </div>
      `;

      extraDrawerEl.innerHTML = `
        <div class="drawer-section">
          <span class="drawer-label">光源色光</span>
          <div class="chip-wrap" id="col-drawer-lights">${lightBtns}</div>
        </div>
        <div class="drawer-section">
          <span class="drawer-label">濾光片 1（玻璃紙）</span>
          <div class="chip-wrap" id="col-drawer-f1">${filterBtns('data-f1-id')}</div>
        </div>
        <div class="drawer-section">
          <div class="drawer-row-head">
            <span class="drawer-label">第二片濾光片（疊片演示）</span>
            <button type="button" id="col-btn-f2-toggle" class="chip-btn">開啟濾片 2</button>
          </div>
          <div class="chip-wrap" id="col-drawer-f2">${filterBtns('data-f2-id')}</div>
        </div>
        <div class="drawer-section" id="col-card-section">
          <span class="drawer-label">單色卡原色</span>
          <div class="chip-wrap" id="col-drawer-cards">${cardBtns}</div>
        </div>
      `;
    }

    extraDockEl.querySelector('#col-sub-group').addEventListener('click', (e) => {
      const b = e.target.closest('[data-col-sub]');
      if (b) store.updateBench('color', { subMode: b.dataset.colSub });
    });

    if (subMode === 'mix') {
      const bindSpotSlider = (id, key) => {
        extraDockEl.querySelector(id).addEventListener('input', (e) => {
          const prev = store.state.config.color[key];
          store.updateBench('color', { [key]: { ...prev, intensity: Number(e.target.value) / 100 } });
        });
      };
      bindSpotSlider('#col-r', 'spotR');
      bindSpotSlider('#col-g', 'spotG');
      bindSpotSlider('#col-b', 'spotB');

      extraDockEl.querySelector('#col-btn-stack').addEventListener('click', () => {
        const c = store.state.config.color;
        store.updateBench('color', {
          spotR: { ...c.spotR, x: -46, y: 26, intensity: 1 },
          spotG: { ...c.spotG, x: 46, y: 26, intensity: 1 },
          spotB: { ...c.spotB, x: 0, y: -38, intensity: 1 },
        });
      });

      extraDrawerEl.querySelector('#col-mix-presets').addEventListener('click', (e) => {
        const b = e.target.closest('[data-mix]');
        if (!b) return;
        const [r, g, bl] = b.dataset.mix.split(',').map(Number);
        const c = store.state.config.color;
        store.updateBench('color', {
          spotR: { ...c.spotR, x: -34, y: 18, intensity: r },
          spotG: { ...c.spotG, x: 34, y: 18, intensity: g },
          spotB: { ...c.spotB, x: 0, y: -26, intensity: bl },
        });
      });
    } else {
      const bindLight = (container) => {
        container.addEventListener('click', (e) => {
          const b = e.target.closest('[data-light-id]');
          if (b) store.updateBench('color', { lightId: b.dataset.lightId });
        });
      };
      bindLight(extraDockEl.querySelector('#col-quick-light'));
      bindLight(extraDrawerEl.querySelector('#col-drawer-lights'));

      extraDockEl.querySelector('#col-obj-mode').addEventListener('click', (e) => {
        const b = e.target.closest('[data-obj-mode]');
        if (b) store.updateBench('color', { objectMode: b.dataset.objMode });
      });
      extraDrawerEl.querySelector('#col-drawer-f1').addEventListener('click', (e) => {
        const b = e.target.closest('[data-f1-id]');
        if (b) store.updateBench('color', { filter1Id: b.dataset.f1Id });
      });
      extraDrawerEl.querySelector('#col-btn-f2-toggle').addEventListener('click', () => {
        const cur = store.state.config.color.filter2Enabled;
        store.updateBench('color', { filter2Enabled: !cur });
      });
      extraDrawerEl.querySelector('#col-drawer-f2').addEventListener('click', (e) => {
        const b = e.target.closest('[data-f2-id]');
        if (b) store.updateBench('color', { filter2Enabled: true, filter2Id: b.dataset.f2Id });
      });
      extraDrawerEl.querySelector('#col-drawer-cards').addEventListener('click', (e) => {
        const b = e.target.closest('[data-card-id]');
        if (b) store.updateBench('color', { objectMode: 'card', cardColorId: b.dataset.cardId });
      });
    }
  }

  function unmount() {
    lastSubMode = null;
  }

  function syncTargets(cfg) {
    if (cfg.subMode !== 'mix') {
      hitLayer.sync([]);
      return;
    }
    const makeSpotTarget = (id, key, label, z) => ({
      id,
      wx: cfg[key].x - 30,
      wy: cfg[key].y + 30,
      wWidth: 60,
      wHeight: 60,
      zIndex: z,
      cursor: 'grab',
      label,
      enabled: true,
      getSnapshot: () => ({ [key]: { ...cfg[key] } }),
      onDrag: (_w, d, snap) => {
        store.updateBench('color', {
          [key]: {
            ...snap[key],
            x: clamp(snap[key].x + d.dx, -220, 220),
            y: clamp(snap[key].y + d.dy, -95, 95),
          },
        });
      },
      onCancel: (snap) => snap && store.updateBench('color', snap),
    });

    hitLayer.sync([
      makeSpotTarget('spot-r', 'spotR', '拖曳紅光聚光燈', 5),
      makeSpotTarget('spot-g', 'spotG', '拖曳綠光聚光燈', 5),
      makeSpotTarget('spot-b', 'spotB', '拖曳藍光聚光燈', 5),
    ]);
  }

  function render() {
    const cfg = store.state.config.color;
    mountControls(cfg.subMode);
    const poeHidden = !cfg.showInfoCard;

    rayLegendEl.hidden = true;
    quickJumpEl.hidden = true;
    lampBadgeEl.hidden = true;

    cardImgPosEl.classList.toggle('is-masked', poeHidden);
    cardImgPropEl.classList.toggle('is-masked', poeHidden);
    btnToggleInfo.classList.toggle('is-poe-active', poeHidden);
    btnToggleInfo.textContent = poeHidden ? '👁 揭曉' : '👁 提問';
    btnToggleInfo.setAttribute('aria-pressed', String(poeHidden));

    if (cfg.subMode === 'mix') {
      const mix = computeSpotlightMix({ spotR: cfg.spotR, spotG: cfg.spotG, spotB: cfg.spotB });
      infoObjPosEl.textContent = '光三原色';
      infoObjNumEl.textContent = `R${Math.round(cfg.spotR.intensity * 100)} G${Math.round(cfg.spotG.intensity * 100)} B${Math.round(cfg.spotB.intensity * 100)}`;
      if (poeHidden) {
        infoImgPosEl.textContent = '交疊：提問中';
        infoImgNumEl.textContent = '—';
        infoImgPropEl.textContent = '提問中：點揭曉';
        infoImgMagEl.textContent = '—';
      } else {
        infoImgPosEl.textContent = mix.inAllThree ? '三圓重疊中心' : '拖曳光斑重疊';
        infoImgNumEl.textContent = mix.inAllThree ? mix.centerMix.name : '—';
        infoImgPropEl.textContent = 'R+G=黃 · G+B=青 · R+B=洋紅';
        infoImgMagEl.textContent = '';
      }

      extraDockEl.querySelector('#col-r').value = String(Math.round(cfg.spotR.intensity * 100));
      extraDockEl.querySelector('#col-g').value = String(Math.round(cfg.spotG.intensity * 100));
      extraDockEl.querySelector('#col-b').value = String(Math.round(cfg.spotB.intensity * 100));
    } else {
      const scene = computeFilterObjectScene(cfg);
      infoObjPosEl.textContent = `光源：${scene.light.name}光`;
      infoObjNumEl.textContent = scene.light.code;
      if (poeHidden) {
        infoImgPosEl.textContent = '濾片：條件保留';
        infoImgNumEl.textContent = scene.filter1.id === 'none' ? '無' : `${scene.filter1.name}濾片`;
        infoImgPropEl.textContent = '提問中：點揭曉';
        infoImgMagEl.textContent = '—';
      } else {
        infoImgPosEl.textContent = `抵達物體：${scene.incidentOnObject.name}光`;
        infoImgNumEl.textContent = scene.incidentOnObject.code;
        infoImgPropEl.textContent = scene.primarySummary;
        infoImgMagEl.textContent = '';
      }

      for (const b of extraDockEl.querySelectorAll('[data-light-id]')) {
        b.classList.toggle('is-active', b.dataset.lightId === cfg.lightId);
      }
      for (const b of extraDockEl.querySelectorAll('[data-obj-mode]')) {
        b.classList.toggle('is-active', b.dataset.objMode === cfg.objectMode);
      }
      for (const b of extraDrawerEl.querySelectorAll('[data-light-id]')) {
        b.classList.toggle('is-active', b.dataset.lightId === cfg.lightId);
      }
      for (const b of extraDrawerEl.querySelectorAll('[data-f1-id]')) {
        b.classList.toggle('is-active', b.dataset.f1Id === cfg.filter1Id);
      }
      extraDrawerEl.querySelector('#col-btn-f2-toggle').classList.toggle('is-active', cfg.filter2Enabled);
      extraDrawerEl.querySelector('#col-drawer-f2').hidden = !cfg.filter2Enabled;
      for (const b of extraDrawerEl.querySelectorAll('[data-f2-id]')) {
        b.classList.toggle('is-active', b.dataset.f2Id === cfg.filter2Id);
      }
      extraDrawerEl.querySelector('#col-card-section').hidden = cfg.objectMode !== 'card';
      for (const b of extraDrawerEl.querySelectorAll('[data-card-id]')) {
        b.classList.toggle('is-active', b.dataset.cardId === cfg.cardColorId);
      }
    }

    for (const b of extraDockEl.querySelectorAll('[data-col-sub]')) {
      b.classList.toggle('is-active', b.dataset.colSub === cfg.subMode);
    }

    renderColorSvg(svgElTarget, cfg, { showResult: !poeHidden, poeHidden, draggable: true });
    syncTargets(cfg);
  }

  function syncLayout() {
    syncTargets(store.state.config.color);
  }

  return { render, syncLayout, unmount };
}
