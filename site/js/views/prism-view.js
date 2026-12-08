/**
 * Unit C: Prisms & Dispersion (三稜鏡與色散) interactive view & reusable SVG renderer.
 */

import { clamp } from '../physics/optics.js';
import {
  PRISM_MATERIALS,
  PRISM_SHAPES,
  computePrismScene,
  wavelengthToHex,
} from '../physics/prism.js';
import { svgBenchGrid, svgEl, svgPoeBadge, svgRayArrow, svgText } from '../ui/svg-utils.js';

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
const ROT_HANDLE_R = 76;

function blockRotHandleWorld(block) {
  const rad = (block.angleDeg + 90) * DEG2RAD;
  return {
    x: block.cx + Math.cos(rad) * ROT_HANDLE_R,
    y: block.cy + Math.sin(rad) * ROT_HANDLE_R,
  };
}

function drawOpticalBlock(geom, draggable = false) {
  const g = svgEl('g', { class: 'prism-block' });
  if (geom.kind === 'polygon') {
    const pts = geom.verts.map((v) => `${v.x.toFixed(1)},${(-v.y).toFixed(1)}`).join(' ');
    g.appendChild(
      svgEl('polygon', {
        points: pts,
        fill: 'rgba(56, 189, 248, 0.22)',
        stroke: '#7dd3fc',
        'stroke-width': 2.2,
        'stroke-linejoin': 'round',
      }),
    );
  } else {
    // Semicircle path: flat diameter pTop -> pBot, arc pBot -> pTop clockwise in SVG
    const d = `M ${geom.pTop.x.toFixed(1)} ${(-geom.pTop.y).toFixed(1)} L ${geom.pBot.x.toFixed(1)} ${(-geom.pBot.y).toFixed(1)} A ${geom.R.toFixed(1)} ${geom.R.toFixed(1)} 0 0 0 ${geom.pTop.x.toFixed(1)} ${(-geom.pTop.y).toFixed(1)} Z`;
    g.appendChild(
      svgEl('path', {
        d,
        fill: 'rgba(56, 189, 248, 0.22)',
        stroke: '#7dd3fc',
        'stroke-width': 2.2,
      }),
    );
  }

  if (draggable) {
    // Center move dot
    g.appendChild(
      svgEl('circle', {
        cx: geom.cx,
        cy: -geom.cy,
        r: 5.5,
        fill: 'rgba(250, 204, 21, 0.28)',
        stroke: '#fef08a',
        'stroke-width': 1.4,
      }),
    );
    // Outer rotation handle
    const rh = blockRotHandleWorld(geom);
    g.appendChild(
      svgEl('line', {
        x1: geom.cx,
        y1: -geom.cy,
        x2: rh.x,
        y2: -rh.y,
        stroke: 'rgba(125, 211, 252, 0.35)',
        'stroke-width': 1.2,
        'stroke-dasharray': '3 3',
      }),
    );
    g.appendChild(
      svgEl('circle', {
        cx: rh.x,
        cy: -rh.y,
        r: 6.5,
        fill: 'rgba(56, 189, 248, 0.28)',
        stroke: '#7dd3fc',
        'stroke-width': 1.6,
      }),
    );
    g.appendChild(
      svgText('↻', {
        x: rh.x,
        y: -rh.y + 3.5,
        'text-anchor': 'middle',
        fill: '#e0f2fe',
        'font-size': 9.5,
        'font-weight': 800,
      }),
    );
  }
  return g;
}

/**
 * Reusable pure SVG renderer for Unit C: Prisms & Dispersion (Exploration + Quiz Level 5).
 */
export function renderPrismSvg(svgElTarget, scene, options = {}) {
  const {
    showDispersion = true,
    showScreen = true,
    showNormals = false,
    draggable = true,
    poeHidden = false,
  } = options;

  svgElTarget.innerHTML = '';
  svgElTarget.appendChild(svgBenchGrid(0.18));

  // Optical blocks
  for (const geom of scene.blocks) {
    svgElTarget.appendChild(drawOpticalBlock(geom, draggable));
  }

  // Right-side White Spectrum Screen
  const screenVisible = showScreen && (scene.shape === PRISM_SHAPES.PRISM || scene.shape === PRISM_SHAPES.DOUBLE_PRISM);
  if (screenVisible) {
    const sx = scene.screenX;
    svgElTarget.appendChild(
      svgEl('rect', {
        x: sx,
        y: -145,
        width: 14,
        height: 290,
        rx: 3,
        fill: '#e2e8f0',
        stroke: '#94a3b8',
        'stroke-width': 1.5,
      }),
    );

    if (showDispersion && scene.screenHits.length > 0) {
      if (scene.recombinedWhite) {
        const avgY = scene.screenHits.reduce((acc, h) => acc + h.y, 0) / scene.screenHits.length;
        svgElTarget.appendChild(
          svgEl('ellipse', {
            cx: sx + 7,
            cy: -avgY,
            rx: 6,
            ry: 16,
            fill: '#ffffff',
            stroke: '#fde047',
            'stroke-width': 1.5,
          }),
        );
        svgElTarget.appendChild(
          svgText('合回白光', {
            x: sx + 22,
            y: -avgY + 4,
            fill: '#ffffff',
            'font-size': 11.5,
            'font-weight': 800,
            class: 'svg-label',
          }),
        );
      } else {
        for (const h of scene.screenHits) {
          svgElTarget.appendChild(
            svgEl('rect', {
              x: sx + 2,
              y: -h.y - 3.5,
              width: 10,
              height: 7,
              rx: 2,
              fill: h.color,
            }),
          );
        }
        if (scene.lightMode === 'white' && scene.screenHits.length >= 2) {
          const redHit = scene.screenHits[0];
          const vioHit = scene.screenHits[scene.screenHits.length - 1];
          svgElTarget.appendChild(
            svgText('紅：偏折小/快', {
              x: sx - 8,
              y: clamp(-redHit.y - 24, -148, 148),
              'text-anchor': 'end',
              fill: '#fca5a5',
              'font-size': 10.5,
              'font-weight': 800,
              class: 'svg-label',
            }),
          );
          svgElTarget.appendChild(
            svgText('紫：偏折大/慢', {
              x: sx - 8,
              y: clamp(-vioHit.y + 22, -138, 152),
              'text-anchor': 'end',
              fill: '#d8b4fe',
              'font-size': 10.5,
              'font-weight': 800,
              class: 'svg-label',
            }),
          );
        }
      }
    }
  }

  // Traced rays
  const rayG = svgEl('g', { class: 'ray-layer' });
  const isWhite = scene.lightMode === 'white';

  // Draw crisp unified white incident beam up to first surface hit!
  if (isWhite && scene.tracedBeams.length > 0 && scene.tracedBeams[0].segments.length > 0) {
    const seg0 = scene.tracedBeams[0].segments[0];
    rayG.appendChild(
      svgEl('line', {
        x1: seg0.from.x,
        y1: -seg0.from.y,
        x2: seg0.to.x,
        y2: -seg0.to.y,
        stroke: '#f8fafc',
        'stroke-width': 3.6,
      }),
    );
    const incArr = svgRayArrow(seg0.from, seg0.to, 0.52, '#f8fafc', 5.6);
    if (incArr) rayG.appendChild(incArr);
  }

  if (showDispersion) {
    for (const beam of scene.tracedBeams) {
      beam.segments.forEach((seg, idx) => {
        if (isWhite && idx === 0) return; // already drawn as crisp white incident beam
        // Clip exiting ray at white screen if visible
        let toX = seg.to.x;
        let toY = seg.to.y;
        if (screenVisible && !seg.isReflection && seg.from.x < scene.screenX && seg.to.x > scene.screenX) {
          const t = (scene.screenX - seg.from.x) / (seg.to.x - seg.from.x);
          toX = scene.screenX;
          toY = seg.from.y + t * (seg.to.y - seg.from.y);
        }
        rayG.appendChild(
          svgEl('line', {
            x1: seg.from.x,
            y1: -seg.from.y,
            x2: toX,
            y2: -toY,
            stroke: beam.color,
            'stroke-width': isWhite ? 1.9 : 2.6,
            opacity: (seg.intensity ?? 1).toFixed(2),
          }),
        );
        if (!seg.isReflection && idx === beam.segments.length - 1 && (!isWhite || beam.id === 'red' || beam.id === 'violet')) {
          const arr = svgRayArrow(seg.from, { x: toX, y: toY }, 0.48, beam.color, 4.6);
          if (arr) rayG.appendChild(arr);
        }
      });
    }
  } else if (!isWhite) {
    // Even in POE hidden mode, show incoming monochromatic/5-beam up to first surface
    for (const beam of scene.tracedBeams) {
      if (beam.segments.length > 0) {
        const s0 = beam.segments[0];
        rayG.appendChild(
          svgEl('line', {
            x1: s0.from.x,
            y1: -s0.from.y,
            x2: s0.to.x,
            y2: -s0.to.y,
            stroke: beam.color,
            'stroke-width': 2.6,
          }),
        );
      }
    }
  }
  svgElTarget.appendChild(rayG);

  // Optional surface normals
  if (showNormals && showDispersion) {
    const nG = svgEl('g', { class: 'prism-normals' });
    for (const n of scene.normals) {
      nG.appendChild(
        svgEl('line', {
          x1: n.x - n.nx * 24,
          y1: -(n.y - n.ny * 24),
          x2: n.x + n.nx * 24,
          y2: -(n.y + n.ny * 24),
          stroke: '#94a3b8',
          'stroke-width': 1.2,
          'stroke-dasharray': '3 3',
        }),
      );
    }
    svgElTarget.appendChild(nG);
  }

  // Draggable Laser Emitter on left
  const emitterG = svgEl('g', {
    transform: `translate(${scene.laserX} ${(-scene.laserY).toFixed(1)}) rotate(${(-scene.laserAngleDeg).toFixed(1)})`,
  });
  emitterG.appendChild(svgEl('rect', { x: -34, y: -11, width: 38, height: 22, rx: 5, fill: '#334155', stroke: '#cbd5e1', 'stroke-width': 1.6 }));
  emitterG.appendChild(
    svgEl('rect', {
      x: 1,
      y: -6,
      width: 7,
      height: 12,
      rx: 2,
      fill: scene.lightMode === 'white' ? '#f8fafc' : scene.lightMode === 'mono' ? wavelengthToHex(scene.wavelengthNm) : '#fde047',
    }),
  );
  if (draggable) {
    emitterG.appendChild(svgEl('circle', { cx: -16, cy: 0, r: 5, fill: 'rgba(250,204,21,0.3)', stroke: '#fef08a', 'stroke-width': 1.2 }));
  }
  svgElTarget.appendChild(emitterG);

  if (draggable) {
    // Laser angle handle cleanly separated to the right of emitter nozzle
    const aimR = 54;
    const rad = scene.laserAngleDeg * DEG2RAD;
    const ax = scene.laserX + Math.cos(rad) * aimR;
    const ay = scene.laserY + Math.sin(rad) * aimR;
    svgElTarget.appendChild(
      svgEl('circle', {
        cx: ax,
        cy: -ay,
        r: 5.5,
        fill: 'rgba(56, 189, 248, 0.25)',
        stroke: '#7dd3fc',
        'stroke-width': 1.4,
      }),
    );
  }

  if (poeHidden) svgElTarget.appendChild(svgPoeBadge('課堂提問中：出射色散光譜已隱藏'));
}

export function createPrismView(store, hitLayer) {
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

  let mountedLightMode = null;

  function mountControls(lightMode) {
    if (mountedLightMode === lightMode) return;
    mountedLightMode = lightMode;

    extraDockEl.innerHTML = `
      <div class="dock-group" id="prism-shape-group">
        <button type="button" class="seg-btn" data-pshape="prism">三稜鏡</button>
        <button type="button" class="seg-btn" data-pshape="double-prism">雙稜鏡</button>
        <button type="button" class="seg-btn" data-pshape="rect">長方磚</button>
        <button type="button" class="seg-btn" data-pshape="semicircle">半圓磚</button>
      </div>
      <div class="dock-group" id="prism-light-group">
        <button type="button" class="seg-btn" data-plight="white">白光</button>
        <button type="button" class="seg-btn" data-plight="mono">單色</button>
        <button type="button" class="seg-btn" data-plight="five">五道</button>
      </div>
      ${
        lightMode === 'mono'
          ? `<div class="core-slider-box">
               <label for="prism-nm-slider" class="core-slider-label">λ</label>
               <input id="prism-nm-slider" class="slider-input" type="range" min="400" max="680" step="5" value="530" aria-label="單色光波長" />
               <span id="prism-nm-val" class="core-slider-val">530nm</span>
             </div>`
          : ''
      }
    `;

    extraDrawerEl.innerHTML = `
      <div class="drawer-section">
        <span class="drawer-label">材質與折射率</span>
        <div class="chip-wrap" id="prism-mat-group">
          ${PRISM_MATERIALS.map((m) => `<button type="button" class="chip-btn" data-pmat="${m.id}">${m.name}</button>`).join('')}
          <button type="button" class="chip-btn" data-pmat="custom">自訂 n</button>
        </div>
        <label class="slider-row">
          <span class="slider-label">折射率 n</span>
          <input id="prism-custom-n" class="slider-input" type="range" min="1.15" max="2.10" step="0.01" value="1.52" />
          <span id="prism-custom-n-val" class="slider-val">1.52</span>
        </label>
      </div>
      <div class="drawer-section">
        <span class="drawer-label">顯示圖層</span>
        <div class="chip-wrap">
          <button type="button" id="prism-btn-screen" class="chip-btn">白屏光譜</button>
          <button type="button" id="prism-btn-normals" class="chip-btn">法線</button>
          <button type="button" id="prism-btn-internal" class="chip-btn">內部反射</button>
        </div>
      </div>
    `;

    extraDockEl.querySelector('#prism-shape-group').addEventListener('click', (e) => {
      const b = e.target.closest('[data-pshape]');
      if (b) store.updateBench('prism', { shape: b.dataset.pshape });
    });
    extraDockEl.querySelector('#prism-light-group').addEventListener('click', (e) => {
      const b = e.target.closest('[data-plight]');
      if (b) store.updateBench('prism', { lightMode: b.dataset.plight });
    });
    const nmSlider = extraDockEl.querySelector('#prism-nm-slider');
    if (nmSlider) {
      nmSlider.addEventListener('input', (e) => {
        store.updateBench('prism', { wavelengthNm: Number(e.target.value) });
      });
    }
    extraDrawerEl.querySelector('#prism-mat-group').addEventListener('click', (e) => {
      const b = e.target.closest('[data-pmat]');
      if (!b) return;
      const mat = PRISM_MATERIALS.find((m) => m.id === b.dataset.pmat);
      store.updateBench('prism', {
        materialId: b.dataset.pmat,
        ...(mat ? { customN: mat.nBase } : {}),
      });
    });
    extraDrawerEl.querySelector('#prism-custom-n').addEventListener('input', (e) => {
      store.updateBench('prism', { materialId: 'custom', customN: Number(e.target.value) });
    });
    extraDrawerEl.querySelector('#prism-btn-screen').addEventListener('click', () => {
      store.updateBench('prism', { showScreen: !store.state.config.prism.showScreen });
    });
    extraDrawerEl.querySelector('#prism-btn-normals').addEventListener('click', () => {
      store.updateBench('prism', { showNormals: !store.state.config.prism.showNormals });
    });
    extraDrawerEl.querySelector('#prism-btn-internal').addEventListener('click', () => {
      store.updateBench('prism', { showInternalRefl: !store.state.config.prism.showInternalRefl });
    });
  }

  function unmount() {
    mountedLightMode = null;
  }

  function syncTargets(cfg, scene) {
    const aimR = 54;
    const rad = cfg.laserAngleDeg * DEG2RAD;
    const aimX = scene.laserX + Math.cos(rad) * aimR;
    const aimY = scene.laserY + Math.sin(rad) * aimR;

    const targets = [
      {
        id: 'prism-laser-move',
        wx: scene.laserX - 34,
        wy: cfg.laserY + 18,
        wWidth: 42,
        wHeight: 36,
        zIndex: 5,
        cursor: 'ns-resize',
        label: '上下拖曳光源位置',
        enabled: true,
        getSnapshot: () => ({ laserY: cfg.laserY }),
        onDrag: (_w, d, snap) => store.updateBench('prism', { laserY: clamp(snap.laserY + d.dy, -105, 105) }),
        onCancel: (snap) => snap && store.updateBench('prism', snap),
      },
      {
        id: 'prism-laser-angle',
        wx: aimX - 16,
        wy: aimY + 16,
        wWidth: 32,
        wHeight: 32,
        zIndex: 6,
        cursor: 'grab',
        label: '拖曳調整光源入射角度',
        enabled: true,
        getSnapshot: () => ({ laserAngleDeg: cfg.laserAngleDeg }),
        onDrag: (curWorld) => {
          const deg = clamp(Math.atan2(curWorld.y - cfg.laserY, Math.max(12, curWorld.x - scene.laserX)) * RAD2DEG, -42, 42);
          store.updateBench('prism', { laserAngleDeg: Math.round(deg) });
        },
        onCancel: (snap) => snap && store.updateBench('prism', snap),
      },
      {
        id: 'prism-block1-move',
        wx: cfg.block1.cx - 26,
        wy: cfg.block1.cy + 26,
        wWidth: 52,
        wHeight: 52,
        zIndex: 4,
        cursor: 'move',
        label: '拖曳移動光學塊',
        enabled: true,
        getSnapshot: () => ({ block1: { ...cfg.block1 } }),
        onDrag: (_w, d, snap) =>
          store.updateBench('prism', {
            block1: {
              ...snap.block1,
              cx: clamp(snap.block1.cx + d.dx, -170, 175),
              cy: clamp(snap.block1.cy + d.dy, -100, 100),
            },
          }),
        onCancel: (snap) => snap && store.updateBench('prism', snap),
      },
      (() => {
        const rh = blockRotHandleWorld(cfg.block1);
        return {
          id: 'prism-block1-rot',
          wx: rh.x - 16,
          wy: rh.y + 16,
          wWidth: 32,
          wHeight: 32,
          zIndex: 6,
          cursor: 'grab',
          label: '拖曳旋轉光學塊角度',
          enabled: true,
          getSnapshot: () => ({ block1: { ...cfg.block1 } }),
          onDrag: (curWorld, _d, snap) => {
            const ang = Math.atan2(curWorld.y - snap.block1.cy, curWorld.x - snap.block1.cx) * RAD2DEG - 90;
            store.updateBench('prism', { block1: { ...snap.block1, angleDeg: Math.round(ang) } });
          },
          onCancel: (snap) => snap && store.updateBench('prism', snap),
        };
      })(),
    ];

    if (cfg.shape === PRISM_SHAPES.DOUBLE_PRISM) {
      const rh2 = blockRotHandleWorld(cfg.block2);
      targets.push({
        id: 'prism-block2-move',
        wx: cfg.block2.cx - 26,
        wy: cfg.block2.cy + 26,
        wWidth: 52,
        wHeight: 52,
        zIndex: 4,
        cursor: 'move',
        label: '拖曳移動第二三稜鏡',
        enabled: true,
        getSnapshot: () => ({ block2: { ...cfg.block2 } }),
        onDrag: (_w, d, snap) =>
          store.updateBench('prism', {
            block2: {
              ...snap.block2,
              cx: clamp(snap.block2.cx + d.dx, -120, 200),
              cy: clamp(snap.block2.cy + d.dy, -100, 100),
            },
          }),
        onCancel: (snap) => snap && store.updateBench('prism', snap),
      });
      targets.push({
        id: 'prism-block2-rot',
        wx: rh2.x - 16,
        wy: rh2.y + 16,
        wWidth: 32,
        wHeight: 32,
        zIndex: 6,
        cursor: 'grab',
        label: '拖曳旋轉第二三稜鏡',
        enabled: true,
        getSnapshot: () => ({ block2: { ...cfg.block2 } }),
        onDrag: (curWorld, _d, snap) => {
          const ang = Math.atan2(curWorld.y - snap.block2.cy, curWorld.x - snap.block2.cx) * RAD2DEG - 90;
          store.updateBench('prism', { block2: { ...snap.block2, angleDeg: Math.round(ang) } });
        },
        onCancel: (snap) => snap && store.updateBench('prism', snap),
      });
    }

    hitLayer.sync(targets);
  }

  function render() {
    const cfg = store.state.config.prism;
    mountControls(cfg.lightMode);
    const scene = computePrismScene(cfg);
    const poeHidden = !cfg.showInfoCard;

    rayLegendEl.hidden = true;
    quickJumpEl.hidden = true;
    lampBadgeEl.hidden = true;

    cardImgPosEl.classList.toggle('is-masked', poeHidden);
    cardImgPropEl.classList.toggle('is-masked', poeHidden);
    btnToggleInfo.classList.toggle('is-poe-active', poeHidden);
    btnToggleInfo.textContent = poeHidden ? '👁 揭曉' : '👁 提問';
    btnToggleInfo.setAttribute('aria-pressed', String(poeHidden));

    infoObjPosEl.textContent =
      cfg.lightMode === 'white' ? '光源：白光' : cfg.lightMode === 'mono' ? `單色光 ${cfg.wavelengthNm}nm` : '五道平行光';
    infoObjNumEl.textContent = `${scene.materialName} n=${scene.nBase.toFixed(2)}`;

    if (poeHidden) {
      infoImgPosEl.textContent = '結果：提問中';
      infoImgNumEl.textContent = '—';
      infoImgPropEl.textContent = '提問中：點揭曉';
      infoImgMagEl.textContent = '—';
    } else if (cfg.lightMode === 'white') {
      if (scene.recombinedWhite) {
        infoImgPosEl.textContent = '雙稜鏡合光';
        infoImgNumEl.textContent = '0°展角';
        infoImgPropEl.textContent = '七色重組為白光';
        infoImgMagEl.textContent = '平行出射';
      } else {
        infoImgPosEl.textContent = '七色色散';
        infoImgNumEl.textContent = `展角 ${scene.dispersionSpreadDeg.toFixed(1)}°`;
        infoImgPropEl.textContent = '紅偏折小(快) · 紫偏折大(慢)';
        infoImgMagEl.textContent = '';
      }
    } else if (cfg.lightMode === 'mono') {
      const b = scene.tracedBeams[0];
      infoImgPosEl.textContent = '單色不色散';
      infoImgNumEl.textContent = `偏折 ${b.deflectionDeg.toFixed(1)}°`;
      infoImgPropEl.textContent = `折射率 n(λ)=${b.n.toFixed(3)}`;
      infoImgMagEl.textContent = '';
    } else {
      infoImgPosEl.textContent = '平行光束追蹤';
      infoImgNumEl.textContent = '5 道';
      infoImgPropEl.textContent = cfg.shape === 'rect' ? '長方磚平行側移' : '觀察邊界折射與反射';
      infoImgMagEl.textContent = '';
    }

    for (const b of extraDockEl.querySelectorAll('[data-pshape]')) {
      b.classList.toggle('is-active', b.dataset.pshape === cfg.shape);
    }
    for (const b of extraDockEl.querySelectorAll('[data-plight]')) {
      b.classList.toggle('is-active', b.dataset.plight === cfg.lightMode);
    }
    const nmSl = extraDockEl.querySelector('#prism-nm-slider');
    if (nmSl) {
      nmSl.value = String(cfg.wavelengthNm);
      extraDockEl.querySelector('#prism-nm-val').textContent = `${cfg.wavelengthNm}nm`;
    }
    for (const b of extraDrawerEl.querySelectorAll('[data-pmat]')) {
      b.classList.toggle('is-active', b.dataset.pmat === cfg.materialId);
    }
    const cnSl = extraDrawerEl.querySelector('#prism-custom-n');
    cnSl.value = scene.nBase.toFixed(2);
    extraDrawerEl.querySelector('#prism-custom-n-val').textContent = scene.nBase.toFixed(2);
    extraDrawerEl.querySelector('#prism-btn-screen').classList.toggle('is-active', cfg.showScreen);
    extraDrawerEl.querySelector('#prism-btn-normals').classList.toggle('is-active', cfg.showNormals);
    extraDrawerEl.querySelector('#prism-btn-internal').classList.toggle('is-active', cfg.showInternalRefl);

    renderPrismSvg(svgElTarget, scene, {
      showDispersion: !poeHidden,
      showScreen: cfg.showScreen,
      showNormals: cfg.showNormals,
      draggable: true,
      poeHidden,
    });

    syncTargets(cfg, scene);
  }

  function syncLayout() {
    const cfg = store.state.config.prism;
    syncTargets(cfg, computePrismScene(cfg));
  }

  return { render, syncLayout, unmount };
}
