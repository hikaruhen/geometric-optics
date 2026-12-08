/**
 * Unit A: Pinhole Camera Imaging (針孔成像) interactive view & reusable SVG renderer.
 */

import { clamp } from '../physics/optics.js';
import { HOLE_SHAPES, PINHOLE_LIMITS, computePinholeState } from '../physics/pinhole.js';
import {
  svgBenchGrid,
  svgEl,
  svgHorizontalDragPill,
  svgPoeBadge,
  svgRayArrow,
  svgRuler,
  svgText,
} from '../ui/svg-utils.js';

function drawPinholeObject(kind, x, hO, flip180 = false, opacity = 1) {
  const g = svgEl('g', {
    transform: `translate(${x.toFixed(1)} 0) scale(${flip180 ? -1 : 1} ${flip180 ? -1 : 1})`,
    opacity: opacity.toFixed(2),
  });
  const half = hO / 2;

  if (kind === 'f-letter') {
    // Bold asymmetric F so up-down AND left-right inversion is unmistakable!
    const w = hO * 0.56;
    const strokeW = clamp(hO * 0.14, 4.5, 9);
    const d = `M ${-w * 0.45} ${half} L ${-w * 0.45} ${-half} L ${w * 0.55} ${-half} M ${-w * 0.45} ${-half * 0.08} L ${w * 0.32} ${-half * 0.08}`;
    g.appendChild(
      svgEl('path', {
        d,
        fill: 'none',
        stroke: '#facc15',
        'stroke-width': strokeW,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      }),
    );
    // Bright dot on upper-right arm tip so orientation is extra clear
    g.appendChild(svgEl('circle', { cx: w * 0.55, cy: -half, r: strokeW * 0.55, fill: '#fb7185' }));
    return g;
  }

  if (kind === 'arrow') {
    const hw = clamp(hO * 0.16, 6, 12);
    const hl = clamp(hO * 0.24, 9, 16);
    g.appendChild(
      svgEl('line', {
        x1: 0,
        y1: half,
        x2: 0,
        y2: -half + hl * 0.7,
        stroke: '#facc15',
        'stroke-width': 5.5,
        'stroke-linecap': 'round',
      }),
    );
    g.appendChild(
      svgEl('polygon', {
        points: `0,${-half} ${-hw},${-half + hl} ${hw},${-half + hl}`,
        fill: '#facc15',
        stroke: '#0f172a',
        'stroke-width': 1.1,
      }),
    );
    return g;
  }

  // Candle centered vertically from +half (base) to -half (flame tip)
  const scale = hO / 100;
  const wrap = svgEl('g', { transform: `translate(0 ${half.toFixed(1)}) scale(${scale.toFixed(3)})` });
  wrap.appendChild(svgEl('rect', { x: -15, y: -6, width: 30, height: 6, rx: 2, fill: '#94a3b8' }));
  wrap.appendChild(svgEl('rect', { x: -11, y: -66, width: 22, height: 60, rx: 3, fill: '#f43f5e', stroke: '#ffe4e6', 'stroke-width': 1.4 }));
  wrap.appendChild(svgEl('line', { x1: 0, y1: -66, x2: 0, y2: -74, stroke: '#1e293b', 'stroke-width': 2.5 }));
  wrap.appendChild(svgEl('path', { d: 'M 0 -100 C 12 -86 12 -74 0 -72 C -12 -74 -12 -86 0 -100 Z', fill: '#fb923c', stroke: '#fef08a', 'stroke-width': 1.2 }));
  wrap.appendChild(svgEl('path', { d: 'M 0 -94 C 6 -85 6 -76 0 -75 C -6 -76 -6 -85 0 -94 Z', fill: '#fef08a' }));
  g.appendChild(wrap);
  return g;
}

function drawHoleCutout(x, svgY, d, shape) {
  const r = clamp(d * 0.48, 2.5, 22);
  if (shape === HOLE_SHAPES.TRIANGLE) {
    return svgEl('polygon', {
      points: `${x},${svgY - r} ${x - r * 0.9},${svgY + r * 0.8} ${x + r * 0.9},${svgY + r * 0.8}`,
      fill: '#fde047',
      stroke: '#f59e0b',
      'stroke-width': 1.1,
    });
  }
  if (shape === HOLE_SHAPES.SQUARE) {
    return svgEl('rect', {
      x: x - r * 0.82,
      y: svgY - r * 0.82,
      width: r * 1.64,
      height: r * 1.64,
      fill: '#fde047',
      stroke: '#f59e0b',
      'stroke-width': 1.1,
    });
  }
  return svgEl('circle', {
    cx: x,
    cy: svgY,
    r,
    fill: '#fde047',
    stroke: '#f59e0b',
    'stroke-width': 1.1,
  });
}

/**
 * Reusable pure SVG renderer for Pinhole Camera (used in Exploration + Quiz Level 4).
 */
export function renderPinholeSvg(svgElTarget, state, options = {}) {
  const {
    showRays = true,
    showImage = true,
    showTriangles = false,
    showHRuler = false,
    showVRuler = false,
    hRulerPos = null,
    vRulerPos = null,
    draggableObject = true,
    draggableHeight = true,
    draggablePinhole = true,
    draggableScreen = true,
    poeHidden = false,
  } = options;

  svgElTarget.innerHTML = '';

  const blurStd = clamp((state.blurRadius - 2.5) * 0.32, 0, 9.5);
  const defs = svgEl('defs', {}, [
    svgEl('filter', { id: 'pinholeBlur', x: '-40%', y: '-40%', width: '180%', height: '180%' }, [
      svgEl('feGaussianBlur', { stdDeviation: blurStd.toFixed(2) }),
    ]),
    svgEl('clipPath', { id: 'pinholeScreenClip' }, [
      svgEl('rect', { x: 218, y: -96, width: 92, height: 192, rx: 8 }),
    ]),
  ]);
  svgElTarget.appendChild(defs);
  svgElTarget.appendChild(svgBenchGrid(0.2));

  // Optical axis
  svgElTarget.appendChild(
    svgEl('line', {
      x1: -315,
      y1: 0,
      x2: 205,
      y2: 0,
      stroke: '#64748b',
      'stroke-width': 1.3,
      'stroke-dasharray': '6 5',
    }),
  );

  // Similar triangles highlight overlay
  if (showRays && showTriangles && state.projections.length > 0) {
    const p0 = state.projections[0];
    const triG = svgEl('g', { class: 'similar-triangles' });
    triG.appendChild(
      svgEl('polygon', {
        points: `${state.objectX},${-state.objTopY} ${state.objectX},${-state.objBotY} ${state.pinholeX},${-p0.holeY}`,
        fill: 'rgba(56, 189, 248, 0.14)',
        stroke: 'rgba(56, 189, 248, 0.5)',
        'stroke-width': 1.1,
      }),
    );
    triG.appendChild(
      svgEl('polygon', {
        points: `${state.pinholeX},${-p0.holeY} ${state.screenX},${-p0.imgTopY} ${state.screenX},${-p0.imgBotY}`,
        fill: 'rgba(250, 204, 21, 0.14)',
        stroke: 'rgba(250, 204, 21, 0.5)',
        'stroke-width': 1.1,
      }),
    );
    svgElTarget.appendChild(triG);
  }

  // Straight-line pinhole rays
  if (showRays) {
    const rayG = svgEl('g', { class: 'ray-layer' });
    for (const proj of state.projections) {
      for (const ray of proj.rays) {
        const col = ray.kind === 'top' ? '#fde047' : '#fb923c';
        rayG.appendChild(
          svgEl('line', {
            x1: ray.from.x,
            y1: -ray.from.y,
            x2: ray.to.x,
            y2: -ray.to.y,
            stroke: col,
            'stroke-width': 1.9,
            opacity: '0.92',
          }),
        );
        const a1 = svgRayArrow(ray.from, ray.through, 0.52, col, 4.8);
        const a2 = svgRayArrow(ray.through, ray.to, 0.55, col, 4.8);
        if (a1) rayG.appendChild(a1);
        if (a2) rayG.appendChild(a2);
      }
    }
    svgElTarget.appendChild(rayG);
  }

  // Object
  svgElTarget.appendChild(drawPinholeObject(state.objectKind, state.objectX, state.objectHeight, false, 1));
  if (draggableObject) {
    svgElTarget.appendChild(svgHorizontalDragPill(state.objectX, state.objTopY + 12));
  }
  if (draggableHeight) {
    const hY = -state.objTopY - 12;
    svgElTarget.appendChild(
      svgEl('circle', {
        cx: state.objectX,
        cy: hY,
        r: 6,
        fill: 'rgba(56, 189, 248, 0.28)',
        stroke: '#7dd3fc',
        'stroke-width': 1.6,
      }),
    );
    svgElTarget.appendChild(
      svgEl('path', {
        d: `M ${state.objectX} ${hY - 3.2} L ${state.objectX} ${hY + 3.2} M ${state.objectX - 2} ${hY - 1.5} L ${state.objectX} ${hY - 3.6} L ${state.objectX + 2} ${hY - 1.5} M ${state.objectX - 2} ${hY + 1.5} L ${state.objectX} ${hY + 3.6} L ${state.objectX + 2} ${hY + 1.5}`,
        fill: 'none',
        stroke: '#e0f2fe',
        'stroke-width': 1.15,
      }),
    );
  }
  svgElTarget.appendChild(
    svgText('物體', {
      x: state.objectX,
      y: state.objTopY + 30,
      'text-anchor': 'middle',
      fill: '#fef08a',
      'font-size': 12,
      'font-weight': 700,
      class: 'svg-label',
    }),
  );

  // Pinhole Board (opaque barrier with 1 or 2 apertures)
  const boardHalfH = 104;
  const boardG = svgEl('g', { class: 'pinhole-board' });
  boardG.appendChild(
    svgEl('rect', {
      x: state.pinholeX - 5,
      y: -boardHalfH,
      width: 10,
      height: boardHalfH * 2,
      rx: 2,
      fill: '#334155',
      stroke: '#94a3b8',
      'stroke-width': 1.5,
    }),
  );
  // Visual aperture slit(s) on board edge
  for (const hy of state.holeYs) {
    const slitH = clamp(state.apertureD * 0.9, 3, 44);
    boardG.appendChild(
      svgEl('rect', {
        x: state.pinholeX - 6,
        y: -hy - slitH / 2,
        width: 12,
        height: slitH,
        fill: '#060b16',
        stroke: '#fbbf24',
        'stroke-width': 1.1,
      }),
    );
  }
  // Tiny front-view hole shape badge on top of board
  boardG.appendChild(svgEl('circle', { cx: state.pinholeX, cy: -boardHalfH - 16, r: 12, fill: '#1e293b', stroke: '#64748b', 'stroke-width': 1.2 }));
  boardG.appendChild(drawHoleCutout(state.pinholeX, -boardHalfH - 16, Math.min(state.apertureD + 6, 16), state.holeShape));
  if (draggablePinhole) {
    boardG.appendChild(svgHorizontalDragPill(state.pinholeX, boardHalfH + 10));
  }
  boardG.appendChild(
    svgText('針孔板', {
      x: state.pinholeX,
      y: boardHalfH + 28,
      'text-anchor': 'middle',
      fill: '#bae6fd',
      'font-size': 12,
      'font-weight': 700,
      class: 'svg-label',
    }),
  );
  svgElTarget.appendChild(boardG);

  // Side-view Projection Screen
  const scrHalfH = 104;
  const scrG = svgEl('g', { class: 'pinhole-screen' });
  scrG.appendChild(
    svgEl('rect', {
      x: state.screenX - 5,
      y: -scrHalfH,
      width: 10,
      height: scrHalfH * 2,
      rx: 2,
      fill: '#1e293b',
      stroke: '#e2e8f0',
      'stroke-width': 1.8,
    }),
  );
  if (showImage) {
    for (const proj of state.projections) {
      const y1 = clamp(-proj.imgTopY, -scrHalfH + 4, scrHalfH - 4);
      const y2 = clamp(-proj.imgBotY, -scrHalfH + 4, scrHalfH - 4);
      scrG.appendChild(
        svgEl('line', {
          x1: state.screenX - 1.5,
          y1,
          x2: state.screenX - 1.5,
          y2,
          stroke: '#fde047',
          'stroke-width': 4,
          opacity: state.brightness.toFixed(2),
        }),
      );
    }
  }
  if (draggableScreen) {
    scrG.appendChild(svgHorizontalDragPill(state.screenX, scrHalfH + 10));
  }
  scrG.appendChild(
    svgText('紙屏', {
      x: state.screenX,
      y: scrHalfH + 28,
      'text-anchor': 'middle',
      fill: '#86efac',
      'font-size': 12,
      'font-weight': 700,
      class: 'svg-label',
    }),
  );
  svgElTarget.appendChild(scrG);

  // 2D Front-View Screen Inset (far right safe zone x=218..310)
  const insetG = svgEl('g', { class: 'pinhole-2d-inset' });
  insetG.appendChild(
    svgEl('rect', {
      x: 218,
      y: -96,
      width: 92,
      height: 192,
      rx: 8,
      fill: '#020617',
      stroke: '#64748b',
      'stroke-width': 1.8,
    }),
  );
  insetG.appendChild(
    svgText('紙屏正面(2D)', {
      x: 264,
      y: -104,
      'text-anchor': 'middle',
      fill: '#cbd5e1',
      'font-size': 11,
      'font-weight': 700,
      class: 'svg-label',
    }),
  );

  if (showImage) {
    const clipped = svgEl('g', { 'clip-path': 'url(#pinholeScreenClip)' });
    for (const proj of state.projections) {
      const cySvg = clamp(-proj.imgCenterY, -78, 78);
      if (state.clarityCode === 'hole-spot') {
        // Large aperture degrades into bright spot taking the HOLE SHAPE!
        const spot = svgEl('g', {
          filter: 'url(#pinholeBlur)',
          opacity: state.brightness.toFixed(2),
        });
        spot.appendChild(drawHoleCutout(264, cySvg, clamp(state.apertureD * 1.15, 22, 54), state.holeShape));
        clipped.appendChild(spot);
      } else {
        const imgG = svgEl('g', {
          transform: `translate(0 ${cySvg.toFixed(1)})`,
          filter: blurStd > 0.3 ? 'url(#pinholeBlur)' : null,
        });
        // Inverted AND left-right reversed (180° rotation) real image!
        imgG.appendChild(
          drawPinholeObject(
            state.objectKind,
            264,
            clamp(state.imageHeight, 16, 150),
            true,
            state.brightness,
          ),
        );
        clipped.appendChild(imgG);
      }
    }
    insetG.appendChild(clipped);
  } else {
    insetG.appendChild(
      svgText('?', {
        x: 264,
        y: 12,
        'text-anchor': 'middle',
        fill: '#fde68a',
        'font-size': 30,
        'font-weight': 800,
      }),
    );
  }
  svgElTarget.appendChild(insetG);

  // Distance annotations u & v
  const dimY = -134;
  svgElTarget.appendChild(
    svgText(`u = ${Math.round(state.u)}cm`, {
      x: (state.objectX + state.pinholeX) / 2,
      y: dimY,
      'text-anchor': 'middle',
      fill: '#7dd3fc',
      'font-size': 11.5,
      'font-weight': 700,
      class: 'svg-label',
    }),
  );
  svgElTarget.appendChild(
    svgText(`v = ${Math.round(state.v)}cm`, {
      x: (state.pinholeX + state.screenX) / 2,
      y: dimY,
      'text-anchor': 'middle',
      fill: '#86efac',
      'font-size': 11.5,
      'font-weight': 700,
      class: 'svg-label',
    }),
  );

  if (poeHidden) {
    svgElTarget.appendChild(svgPoeBadge('課堂提問中：光路與 2D 成像已隱藏'));
  }

  if (showHRuler && hRulerPos) svgElTarget.appendChild(svgRuler('horizontal', hRulerPos.x, hRulerPos.y));
  if (showVRuler && vRulerPos) svgElTarget.appendChild(svgRuler('vertical', vRulerPos.x, vRulerPos.y));
}

export function createPinholeView(store, hitLayer) {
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

  let mounted = false;

  function mountControls() {
    if (mounted) return;
    mounted = true;

    extraDockEl.innerHTML = `
      <div class="dock-group" id="pin-obj-group" role="group" aria-label="針孔物體">
        <button type="button" class="seg-btn" data-pin-obj="f-letter">F字</button>
        <button type="button" class="seg-btn" data-pin-obj="candle">蠟燭</button>
        <button type="button" class="seg-btn" data-pin-obj="arrow">箭頭</button>
      </div>
      <div class="core-slider-box">
        <label for="pin-aperture-slider" class="core-slider-label">d</label>
        <input id="pin-aperture-slider" class="slider-input" type="range" min="${PINHOLE_LIMITS.apertureD.min}" max="${PINHOLE_LIMITS.apertureD.max}" step="1" value="4" aria-label="孔徑調整" />
        <span id="pin-aperture-val" class="core-slider-val">4cm</span>
      </div>
      <div class="dock-group" id="pin-hole-mode-group" role="group" aria-label="單孔或雙孔">
        <button type="button" class="seg-btn" data-hole-mode="single">單孔</button>
        <button type="button" class="seg-btn" data-hole-mode="double">雙孔</button>
      </div>
    `;

    extraDrawerEl.innerHTML = `
      <div class="drawer-section">
        <span class="drawer-label">針孔形狀（破除孔形迷思）</span>
        <div class="chip-wrap" id="pin-shape-group">
          <button type="button" class="chip-btn" data-hole-shape="circle">圓孔</button>
          <button type="button" class="chip-btn" data-hole-shape="triangle">三角孔</button>
          <button type="button" class="chip-btn" data-hole-shape="square">方孔</button>
        </div>
      </div>
      <div class="drawer-section">
        <span class="drawer-label">輔助與量測工具</span>
        <div class="chip-wrap">
          <button type="button" id="pin-btn-triangles" class="chip-btn">相似三角形</button>
          <button type="button" id="pin-btn-hruler" class="chip-btn">水平尺</button>
          <button type="button" id="pin-btn-vruler" class="chip-btn">垂直尺</button>
        </div>
      </div>
    `;

    extraDockEl.querySelector('#pin-obj-group').addEventListener('click', (e) => {
      const b = e.target.closest('[data-pin-obj]');
      if (b) store.updateBench('pinhole', { objectKind: b.dataset.pinObj });
    });
    extraDockEl.querySelector('#pin-aperture-slider').addEventListener('input', (e) => {
      store.updateBench('pinhole', { apertureD: Number(e.target.value) });
    });
    extraDockEl.querySelector('#pin-hole-mode-group').addEventListener('click', (e) => {
      const b = e.target.closest('[data-hole-mode]');
      if (b) store.updateBench('pinhole', { holeMode: b.dataset.holeMode });
    });
    extraDrawerEl.querySelector('#pin-shape-group').addEventListener('click', (e) => {
      const b = e.target.closest('[data-hole-shape]');
      if (b) store.updateBench('pinhole', { holeShape: b.dataset.holeShape });
    });
    extraDrawerEl.querySelector('#pin-btn-triangles').addEventListener('click', () => {
      store.updateBench('pinhole', { showTriangles: !store.state.config.pinhole.showTriangles });
    });
    extraDrawerEl.querySelector('#pin-btn-hruler').addEventListener('click', () => {
      store.updateBench('pinhole', { showHRuler: !store.state.config.pinhole.showHRuler });
    });
    extraDrawerEl.querySelector('#pin-btn-vruler').addEventListener('click', () => {
      store.updateBench('pinhole', { showVRuler: !store.state.config.pinhole.showVRuler });
    });
  }

  function unmount() {
    mounted = false;
  }

  function syncTargets(cfg, state) {
    const targets = [
      // Object horizontal drag (anchored below object top -> 0px overlap with top height handle!)
      {
        id: 'pinhole-object',
        wx: state.objectX - 24,
        wy: state.objTopY,
        wWidth: 48,
        wHeight: state.objectHeight + 18,
        alignY: 'top-at-wy',
        offsetPxY: 3,
        minWidthPx: 48,
        minHeightPx: 46,
        zIndex: 4,
        cursor: 'ew-resize',
        label: '水平拖曳物體改變物距',
        enabled: true,
        getSnapshot: () => ({ objectX: cfg.objectX }),
        onDrag: (_w, d, snap) => {
          const nx = clamp(snap.objectX + d.dx, PINHOLE_LIMITS.objectX.min, cfg.pinholeX - PINHOLE_LIMITS.minGap);
          store.updateBench('pinhole', { objectX: nx });
        },
        onCancel: (snap) => snap && store.updateBench('pinhole', snap),
      },
      // Object top height handle (0px overlap!)
      {
        id: 'pinhole-object-height',
        wx: state.objectX - 18,
        wy: state.objTopY,
        wWidth: 36,
        wHeight: 24,
        alignY: 'bottom-at-wy',
        offsetPxY: 1,
        minWidthPx: 46,
        minHeightPx: 46,
        zIndex: 6,
        cursor: 'ns-resize',
        label: '上下拖曳調整物體高度',
        enabled: true,
        getSnapshot: () => ({ objectHeight: cfg.objectHeight }),
        onDrag: (_w, d, snap) => {
          const nh = clamp(snap.objectHeight + d.dy * 1.6, PINHOLE_LIMITS.objectHeight.min, PINHOLE_LIMITS.objectHeight.max);
          store.updateBench('pinhole', { objectHeight: nh });
        },
        onCancel: (snap) => snap && store.updateBench('pinhole', snap),
      },
      // Pinhole board horizontal drag
      {
        id: 'pinhole-board',
        wx: state.pinholeX - 20,
        wy: 108,
        wWidth: 40,
        wHeight: 224,
        zIndex: 5,
        cursor: 'ew-resize',
        label: '水平拖曳針孔板',
        enabled: true,
        getSnapshot: () => ({ pinholeX: cfg.pinholeX }),
        onDrag: (_w, d, snap) => {
          const nx = clamp(
            snap.pinholeX + d.dx,
            cfg.objectX + PINHOLE_LIMITS.minGap,
            cfg.screenX - PINHOLE_LIMITS.minGap,
          );
          store.updateBench('pinhole', { pinholeX: nx });
        },
        onCancel: (snap) => snap && store.updateBench('pinhole', snap),
      },
      // Screen horizontal drag
      {
        id: 'pinhole-screen',
        wx: state.screenX - 20,
        wy: 108,
        wWidth: 40,
        wHeight: 224,
        zIndex: 5,
        cursor: 'ew-resize',
        label: '水平拖曳紙屏',
        enabled: true,
        getSnapshot: () => ({ screenX: cfg.screenX }),
        onDrag: (_w, d, snap) => {
          const nx = clamp(
            snap.screenX + d.dx,
            cfg.pinholeX + PINHOLE_LIMITS.minGap,
            PINHOLE_LIMITS.screenX.max,
          );
          store.updateBench('pinhole', { screenX: nx });
        },
        onCancel: (snap) => snap && store.updateBench('pinhole', snap),
      },
    ];

    if (cfg.showHRuler) {
      targets.push({
        id: 'h-ruler',
        wx: cfg.hRulerPos.x,
        wy: cfg.hRulerPos.y,
        wWidth: 300,
        wHeight: 28,
        zIndex: 7,
        cursor: 'move',
        label: '拖曳水平尺',
        enabled: true,
        getSnapshot: () => ({ hRulerPos: { ...cfg.hRulerPos } }),
        onDrag: (_w, d, snap) =>
          store.updateBench('pinhole', {
            hRulerPos: { x: clamp(snap.hRulerPos.x + d.dx, -315, 200), y: clamp(snap.hRulerPos.y + d.dy, -130, 155) },
          }),
        onCancel: (snap) => snap && store.updateBench('pinhole', snap),
      });
    }
    if (cfg.showVRuler) {
      targets.push({
        id: 'v-ruler',
        wx: cfg.vRulerPos.x - 16,
        wy: cfg.vRulerPos.y + 110,
        wWidth: 32,
        wHeight: 220,
        zIndex: 7,
        cursor: 'move',
        label: '拖曳垂直尺',
        enabled: true,
        getSnapshot: () => ({ vRulerPos: { ...cfg.vRulerPos } }),
        onDrag: (_w, d, snap) =>
          store.updateBench('pinhole', {
            vRulerPos: { x: clamp(snap.vRulerPos.x + d.dx, -305, 290), y: clamp(snap.vRulerPos.y + d.dy, -100, 100) },
          }),
        onCancel: (snap) => snap && store.updateBench('pinhole', snap),
      });
    }

    hitLayer.sync(targets);
  }

  function render() {
    mountControls();
    const cfg = store.state.config.pinhole;
    const state = computePinholeState(cfg);
    const poeHidden = !cfg.showInfoCard;

    rayLegendEl.hidden = true;
    quickJumpEl.hidden = true;
    lampBadgeEl.hidden = true;

    // Update info strip (POE keeps u & v, hides image property & magnification)
    cardImgPosEl.classList.remove('is-masked');
    cardImgPropEl.classList.toggle('is-masked', poeHidden);
    btnToggleInfo.classList.toggle('is-poe-active', poeHidden);
    btnToggleInfo.textContent = poeHidden ? '👁 揭曉' : '👁 提問';
    btnToggleInfo.setAttribute('aria-pressed', String(poeHidden));

    infoObjPosEl.textContent = '物距 u';
    infoObjNumEl.textContent = `${Math.round(state.u)}cm`;
    infoImgPosEl.textContent = '像距 v';
    infoImgNumEl.textContent = `${Math.round(state.v)}cm`;
    if (poeHidden) {
      infoImgPropEl.textContent = '提問中：點揭曉';
      infoImgMagEl.textContent = '—';
    } else {
      infoImgPropEl.textContent = state.propertyShort;
      infoImgMagEl.textContent = `${state.magnification.toFixed(2)}×`;
    }

    // Sync controls active states
    for (const b of extraDockEl.querySelectorAll('[data-pin-obj]')) {
      b.classList.toggle('is-active', b.dataset.pinObj === cfg.objectKind);
    }
    for (const b of extraDockEl.querySelectorAll('[data-hole-mode]')) {
      b.classList.toggle('is-active', b.dataset.holeMode === cfg.holeMode);
    }
    const apSlider = extraDockEl.querySelector('#pin-aperture-slider');
    apSlider.value = String(Math.round(cfg.apertureD));
    extraDockEl.querySelector('#pin-aperture-val').textContent = `${Math.round(cfg.apertureD)}cm`;

    for (const b of extraDrawerEl.querySelectorAll('[data-hole-shape]')) {
      b.classList.toggle('is-active', b.dataset.holeShape === cfg.holeShape);
    }
    extraDrawerEl.querySelector('#pin-btn-triangles').classList.toggle('is-active', cfg.showTriangles);
    extraDrawerEl.querySelector('#pin-btn-hruler').classList.toggle('is-active', cfg.showHRuler);
    extraDrawerEl.querySelector('#pin-btn-vruler').classList.toggle('is-active', cfg.showVRuler);

    renderPinholeSvg(svgElTarget, state, {
      showRays: !poeHidden,
      showImage: !poeHidden,
      showTriangles: cfg.showTriangles,
      showHRuler: cfg.showHRuler,
      showVRuler: cfg.showVRuler,
      hRulerPos: cfg.hRulerPos,
      vRulerPos: cfg.vRulerPos,
      poeHidden,
    });

    syncTargets(cfg, state);
  }

  function syncLayout() {
    const cfg = store.state.config.pinhole;
    syncTargets(cfg, computePinholeState(cfg));
  }

  return { render, syncLayout, unmount };
}
