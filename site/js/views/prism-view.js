/**
 * Unit C: Prisms & Dispersion (三稜鏡與色散 v2.1) interactive view & reusable SVG renderer.
 * Supports:
 *   - Shapes: Single Prism, Double-Prism Focusing (底對底聚光), Double-Prism Recombination (牛頓合光), Rect Slab, Semicircle
 *   - Independent Second Light Source (光源2) with separate drag/angle handles & optional independent wavelength
 *   - Right-side white spectrum screen with clean right-margin Red/Violet labels (zero ray overlap)
 */

import { clamp } from '../physics/optics.js';
import {
  PRISM_MATERIALS,
  PRISM_SHAPES,
  computePrismScene,
  describePrismInfo,
  wavelengthToHex,
} from '../physics/prism.js';
import {
  createStraightedgeHitTargets,
  svgBenchGrid,
  svgEl,
  svgPoeBadge,
  svgRayArrow,
  svgRotatableStraightedge,
  svgText,
} from '../ui/svg-utils.js';

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
const ROT_HANDLE_R = 72;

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
    const rh = blockRotHandleWorld(geom);
    g.appendChild(
      svgEl('line', {
        x1: geom.cx,
        y1: -geom.cy,
        x2: rh.x,
        y2: -rh.y,
        stroke: 'rgba(148, 163, 184, 0.35)',
        'stroke-width': 1.1,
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

function drawLaserEmitter(svgElTarget, { x, y, angleDeg, nozzleColor, badgeText, accentColor, draggable }) {
  const emitterG = svgEl('g', {
    transform: `translate(${x} ${(-y).toFixed(1)}) rotate(${(-angleDeg).toFixed(1)})`,
  });
  emitterG.appendChild(
    svgEl('rect', {
      x: -34,
      y: -11,
      width: 38,
      height: 22,
      rx: 5,
      fill: '#334155',
      stroke: accentColor,
      'stroke-width': 1.6,
    }),
  );
  emitterG.appendChild(
    svgEl('rect', {
      x: 1,
      y: -6,
      width: 7,
      height: 12,
      rx: 2,
      fill: nozzleColor,
    }),
  );
  if (draggable) {
    emitterG.appendChild(
      svgEl('circle', {
        cx: -16,
        cy: 0,
        r: 5.5,
        fill: 'rgba(250,204,21,0.28)',
        stroke: '#fef08a',
        'stroke-width': 1.2,
      }),
    );
  }
  if (badgeText) {
    emitterG.appendChild(
      svgText(badgeText, {
        x: -16,
        y: 3.5,
        'text-anchor': 'middle',
        fill: '#f8fafc',
        'font-size': 9.5,
        'font-weight': 800,
      }),
    );
  }
  svgElTarget.appendChild(emitterG);

  if (draggable) {
    const aimR = 54;
    const rad = angleDeg * DEG2RAD;
    const ax = x + Math.cos(rad) * aimR;
    const ay = y + Math.sin(rad) * aimR;
    svgElTarget.appendChild(
      svgEl('circle', {
        cx: ax,
        cy: -ay,
        r: 5.5,
        fill: 'rgba(56, 189, 248, 0.25)',
        stroke: accentColor,
        'stroke-width': 1.4,
      }),
    );
  }
}

/**
 * Reusable pure SVG renderer for Unit C: Prisms & Dispersion (Exploration + Quiz Level 5).
 */
export function renderPrismSvg(svgElTarget, scene, options = {}) {
  const {
    showDispersion = true,
    showScreen = true,
    showNormals = false,
    showStraightedge = false,
    straightedge = null,
    draggable = true,
    poeHidden = false,
  } = options;

  svgElTarget.innerHTML = '';
  svgElTarget.appendChild(svgBenchGrid(0.18));

  // Optical axis guide in double-focus mode to clearly illustrate convex-lens-like focusing
  if (scene.shape === PRISM_SHAPES.DOUBLE_FOCUS) {
    svgElTarget.appendChild(
      svgEl('line', {
        x1: -315,
        y1: 0,
        x2: 315,
        y2: 0,
        stroke: '#64748b',
        'stroke-width': 1.3,
        'stroke-dasharray': '6 5',
      }),
    );
  }

  // Optical blocks
  for (const geom of scene.blocks) {
    svgElTarget.appendChild(drawOpticalBlock(geom, draggable));
  }

  // Right-side White Spectrum Screen (x = scene.screenX, default 224 -> spacious clean right margin [242..316])
  const screenVisible =
    showScreen && (scene.shape === PRISM_SHAPES.PRISM || scene.shape === PRISM_SHAPES.DOUBLE_PRISM);
  if (screenVisible) {
    const sx = scene.screenX;
    svgElTarget.appendChild(
      svgEl('rect', {
        x: sx,
        y: -145,
        width: 12,
        height: 290,
        rx: 3,
        fill: '#e2e8f0',
        stroke: '#94a3b8',
        'stroke-width': 1.5,
      }),
    );

    if (showDispersion && scene.screenHits.length > 0) {
      if (scene.recombinedWhite) {
        const primaryHits = scene.screenHits.filter((h) => h.source === 1);
        const hitsToAvg = primaryHits.length > 0 ? primaryHits : scene.screenHits;
        const avgY = hitsToAvg.reduce((acc, h) => acc + h.y, 0) / hitsToAvg.length;
        svgElTarget.appendChild(
          svgEl('ellipse', {
            cx: sx + 6,
            cy: -avgY,
            rx: 5.5,
            ry: 14,
            fill: '#ffffff',
            stroke: '#fde047',
            'stroke-width': 1.5,
          }),
        );
        svgElTarget.appendChild(
          svgText('合回白光', {
            x: sx + 18,
            y: -avgY + 4,
            'text-anchor': 'start',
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
              x: sx + 1.5,
              y: -h.y - 3.5,
              width: 9,
              height: 7,
              rx: 2,
              fill: h.color,
            }),
          );
        }
        // P2-4: Crisp 2-line right-margin Red & Violet speed/bend labels ("玻璃中較快/較慢")
        const src1Hits = scene.screenHits.filter((h) => h.source === 1);
        if (scene.lightMode === 'white' && src1Hits.length >= 2) {
          const redHit = src1Hits[0];
          const vioHit = src1Hits[src1Hits.length - 1];
          const redY = clamp(-redHit.y - 6, -138, 108);
          const vioY = Math.max(redY + 28, clamp(-vioHit.y + 4, -108, 134));

          const makeTwoLine = (line1, line2, yTop, fill) => {
            const t = svgEl('text', {
              x: sx + 16,
              y: yTop,
              'text-anchor': 'start',
              fill,
              'font-size': 9.8,
              'font-weight': 800,
              class: 'svg-label',
            });
            const s1 = svgEl('tspan', { x: sx + 16, dy: '0' });
            s1.textContent = line1;
            const s2 = svgEl('tspan', { x: sx + 16, dy: '12' });
            s2.textContent = line2;
            t.appendChild(s1);
            t.appendChild(s2);
            return t;
          };

          svgElTarget.appendChild(makeTwoLine('紅：偏折小', '（玻璃中較快）', redY, '#fca5a5'));
          svgElTarget.appendChild(makeTwoLine('紫：偏折大', '（玻璃中較慢）', vioY, '#d8b4fe'));
        }
      }
    }
  }

  // Traced rays helper for both Source 1 and Source 2
  const rayG = svgEl('g', { class: 'ray-layer' });
  const isWhite = scene.lightMode === 'white';

  const drawBeamGroup = (beams) => {
    if (!beams || beams.length === 0) return;

    // Unified crisp white incident beam up to first hit
    if (isWhite && beams[0].segments.length > 0) {
      const seg0 = beams[0].segments[0];
      rayG.appendChild(
        svgEl('line', {
          x1: seg0.from.x,
          y1: -seg0.from.y,
          x2: seg0.to.x,
          y2: -seg0.to.y,
          stroke: '#f8fafc',
          'stroke-width': 3.5,
        }),
      );
      const incArr = svgRayArrow(seg0.from, seg0.to, 0.52, '#f8fafc', 5.4);
      if (incArr) rayG.appendChild(incArr);
    }

    if (showDispersion) {
      // P1-2: Detect spatially overlapping white-light segments (e.g. inside prism or exiting rect slab)
      // so overlapped 7-color rays render as crisp WHITE instead of violet painting on top!
      const whiteOverlapIdx = new Set();
      if (isWhite && beams.length === 7) {
        const redSegs = beams[0].segments.filter((s) => !s.isReflection);
        const vioSegs = beams[6].segments.filter((s) => !s.isReflection);
        const maxShared = Math.min(redSegs.length, vioSegs.length);
        for (let k = 1; k < maxShared; k += 1) {
          const rs = redSegs[k];
          const vs = vioSegs[k];
          const midRx = (rs.from.x + rs.to.x) / 2;
          const midRy = (rs.from.y + rs.to.y) / 2;
          const midVx = (vs.from.x + vs.to.x) / 2;
          const midVy = (vs.from.y + vs.to.y) / 2;
          const midSep = Math.hypot(midRx - midVx, midRy - midVy);
          const endSep = Math.hypot(rs.to.x - vs.to.x, rs.to.y - vs.to.y);
          if (midSep < 2.2 && endSep < 3.6) {
            whiteOverlapIdx.add(k);
          }
        }
      }

      for (const beam of beams) {
        let nonReflIdx = 0;
        beam.segments.forEach((seg, idx) => {
          const curNonRefl = seg.isReflection ? -1 : nonReflIdx++;
          if (isWhite && idx === 0) return;
          if (isWhite && !seg.isReflection && whiteOverlapIdx.has(curNonRefl)) {
            // Draw single crisp white beam once (on first beam red) and skip duplicate colored paint!
            if (beam.id !== 'red') return;
          }
          let toX = seg.to.x;
          let toY = seg.to.y;
          if (screenVisible && !seg.isReflection && seg.from.x < scene.screenX && seg.to.x > scene.screenX) {
            const t = (scene.screenX - seg.from.x) / (seg.to.x - seg.from.x);
            toX = scene.screenX;
            toY = seg.from.y + t * (seg.to.y - seg.from.y);
          }
          const isOverlappedWhite = isWhite && !seg.isReflection && whiteOverlapIdx.has(curNonRefl);
          const strokeCol = isOverlappedWhite ? '#f8fafc' : beam.color;
          const strokeW = isOverlappedWhite ? 3.2 : isWhite ? 1.85 : 2.6;
          rayG.appendChild(
            svgEl('line', {
              x1: seg.from.x,
              y1: -seg.from.y,
              x2: toX,
              y2: -toY,
              stroke: strokeCol,
              'stroke-width': strokeW,
              opacity: (seg.intensity ?? 1).toFixed(2),
            }),
          );
          if (
            !seg.isReflection &&
            idx === beam.segments.length - 1 &&
            (isOverlappedWhite || !isWhite || beam.id === 'red' || beam.id === 'violet')
          ) {
            const arr = svgRayArrow(seg.from, { x: toX, y: toY }, 0.46, strokeCol, isOverlappedWhite ? 5.2 : 4.5);
            if (arr) rayG.appendChild(arr);
          }
        });
      }
    } else if (!isWhite) {
      for (const beam of beams) {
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
  };

  drawBeamGroup(scene.tracedBeams);
  if (scene.laser2Enabled) {
    drawBeamGroup(scene.tracedBeams2);
  }
  svgElTarget.appendChild(rayG);

  // Convergence / Focus Point Marker when Dual Light Sources converge!
  if (showDispersion && scene.laser2Enabled && scene.focusPoint) {
    const fp = scene.focusPoint;
    const fg = svgEl('g', { class: 'prism-focus-point' });
    fg.appendChild(
      svgEl('circle', {
        cx: fp.x,
        cy: -fp.y,
        r: 10,
        fill: 'rgba(250, 204, 21, 0.2)',
        stroke: '#facc15',
        'stroke-width': 1.6,
        'stroke-dasharray': '3 2',
      }),
    );
    fg.appendChild(
      svgEl('circle', {
        cx: fp.x,
        cy: -fp.y,
        r: 3.8,
        fill: '#fef08a',
        stroke: '#0f172a',
        'stroke-width': 1,
      }),
    );
    fg.appendChild(
      svgText('聚光點', {
        x: clamp(fp.x, -260, 260),
        y: clamp(-fp.y - 16, -145, 145),
        'text-anchor': 'middle',
        fill: '#fef08a',
        'font-size': 12,
        'font-weight': 800,
        class: 'svg-label',
      }),
    );
    svgElTarget.appendChild(fg);
  }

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

  // Draggable Laser 1 Emitter
  const nozzle1 =
    scene.lightMode === 'white'
      ? '#f8fafc'
      : scene.lightMode === 'mono'
        ? wavelengthToHex(scene.wavelengthNm)
        : '#fde047';
  drawLaserEmitter(svgElTarget, {
    x: scene.laserX,
    y: scene.laserY,
    angleDeg: scene.laserAngleDeg,
    nozzleColor: nozzle1,
    badgeText: scene.laser2Enabled ? '1' : '',
    accentColor: '#cbd5e1',
    draggable,
  });

  // Draggable Laser 2 Emitter (when enabled)
  if (scene.laser2Enabled) {
    const nozzle2 =
      scene.lightMode === 'white'
        ? '#f8fafc'
        : scene.lightMode === 'mono'
          ? wavelengthToHex(scene.laser2WavelengthNm)
          : '#38bdf8';
    drawLaserEmitter(svgElTarget, {
      x: scene.laserX,
      y: scene.laser2Y,
      angleDeg: scene.laser2AngleDeg,
      nozzleColor: nozzle2,
      badgeText: '2',
      accentColor: '#38bdf8',
      draggable,
    });
  }

  if (draggable && !poeHidden) {
    const isPortrait = svgElTarget.dataset.portrait === '1';
    svgElTarget.appendChild(
      svgText(isPortrait ? '拖曳光源調位／轉角 • 黃點移 • 藍圈轉' : '操控：拖曳光源調位／轉角 • 黃點移元件 • 藍圈旋轉', {
        x: isPortrait ? -282 : -308,
        y: isPortrait ? 186 : 155,
        'text-anchor': 'start',
        fill: '#94a3b8',
        'font-size': 9.8,
        'font-weight': 600,
        class: 'svg-label prism-hint-text',
      }),
    );
  }

  if (poeHidden) svgElTarget.appendChild(svgPoeBadge('課堂提問中：出射色散與會聚光路已隱藏'));
  if (showStraightedge && straightedge) {
    svgElTarget.appendChild(svgRotatableStraightedge(straightedge));
  }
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

  let mountedSig = null;

  function mountControls(cfg) {
    const isDouble = cfg.shape === PRISM_SHAPES.DOUBLE_FOCUS || cfg.shape === PRISM_SHAPES.DOUBLE_PRISM;
    const sig = `${cfg.lightMode}|${isDouble ? 'double' : 'single'}`;
    if (mountedSig === sig) return;
    mountedSig = sig;

    extraDockEl.innerHTML = `
      <div class="dock-group" id="prism-shape-group">
        <button type="button" class="seg-btn" data-pshape="prism">三稜鏡</button>
        <button type="button" class="seg-btn" data-pshape="double-focus" id="prism-btn-double">雙稜鏡</button>
        <button type="button" class="seg-btn" data-pshape="rect">長方磚</button>
        <button type="button" class="seg-btn" data-pshape="semicircle">半圓磚</button>
      </div>
      ${
        isDouble
          ? `<div class="dock-group" id="prism-double-sub" aria-label="雙稜鏡模式">
               <button type="button" class="seg-btn" data-pshape="double-focus">聚光</button>
               <button type="button" class="seg-btn" data-pshape="double-prism">合光</button>
             </div>`
          : ''
      }
      <div class="dock-group" id="prism-light-group">
        <button type="button" class="seg-btn" data-plight="white">白光</button>
        <button type="button" class="seg-btn" data-plight="mono">單色</button>
        <button type="button" class="seg-btn" data-plight="five">五道</button>
      </div>
      <button type="button" id="prism-btn-laser2" class="seg-btn" title="開啟或關閉第二道獨立雷射光源">光源2</button>
      ${
        cfg.lightMode === 'mono'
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
      <div class="drawer-section" id="prism-l2-section">
        <div class="drawer-row-head">
          <span class="drawer-label">第二光源單色波長</span>
          <div class="mini-seg" id="prism-l2-wmode">
            <button type="button" class="mini-seg-btn" data-l2-wmode="same">同光源1</button>
            <button type="button" class="mini-seg-btn" data-l2-wmode="custom">獨立波長</button>
          </div>
        </div>
        <label class="slider-row" id="prism-l2-nm-row">
          <span class="slider-label">光源2 λ₂</span>
          <input id="prism-l2-nm-slider" class="slider-input" type="range" min="400" max="680" step="5" value="430" />
          <span id="prism-l2-nm-val" class="slider-val">430nm</span>
        </label>
      </div>
      <div class="drawer-section">
        <span class="drawer-label">顯示圖層與工具</span>
        <div class="chip-wrap">
          <button type="button" id="prism-btn-screen" class="chip-btn">白屏光譜</button>
          <button type="button" id="prism-btn-normals" class="chip-btn">法線</button>
          <button type="button" id="prism-btn-internal" class="chip-btn">內部反射</button>
          <button type="button" id="prism-btn-straightedge" class="chip-btn" title="顯示半透明可旋轉長尺，對齊入射與偏折光線方向">旋轉長尺</button>
        </div>
      </div>
    `;

    extraDockEl.querySelector('#prism-shape-group').addEventListener('click', (e) => {
      const b = e.target.closest('[data-pshape]');
      if (b) store.updateBench('prism', { shape: b.dataset.pshape });
    });
    const doubleSub = extraDockEl.querySelector('#prism-double-sub');
    if (doubleSub) {
      doubleSub.addEventListener('click', (e) => {
        const b = e.target.closest('[data-pshape]');
        if (b) store.updateBench('prism', { shape: b.dataset.pshape });
      });
    }
    extraDockEl.querySelector('#prism-light-group').addEventListener('click', (e) => {
      const b = e.target.closest('[data-plight]');
      if (b) store.updateBench('prism', { lightMode: b.dataset.plight });
    });
    extraDockEl.querySelector('#prism-btn-laser2').addEventListener('click', () => {
      const cur = store.state.config.prism;
      const nextOn = !cur.laser2Enabled;
      const patch = { laser2Enabled: nextOn };
      // Ensure non-overlapping default position when toggling laser 2 on manually
      if (nextOn && Math.abs(cur.laser2Y - cur.laserY) < 34) {
        patch.laser2Y = cur.laserY >= 0 ? clamp(cur.laserY - 68, -96, -24) : clamp(cur.laserY + 68, 24, 96);
      }
      store.updateBench('prism', patch);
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
    extraDrawerEl.querySelector('#prism-l2-wmode').addEventListener('click', (e) => {
      const b = e.target.closest('[data-l2-wmode]');
      if (b) store.updateBench('prism', { laser2WavelengthMode: b.dataset.l2Wmode });
    });
    extraDrawerEl.querySelector('#prism-l2-nm-slider').addEventListener('input', (e) => {
      store.updateBench('prism', {
        laser2WavelengthMode: 'custom',
        laser2WavelengthNm: Number(e.target.value),
      });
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
    extraDrawerEl.querySelector('#prism-btn-straightedge').addEventListener('click', () => {
      store.updateBench('prism', { showStraightedge: !store.state.config.prism.showStraightedge });
    });
  }

  function unmount() {
    mountedSig = null;
  }

  function syncTargets(cfg, scene) {
    const aimR = 54;
    const rad = cfg.laserAngleDeg * DEG2RAD;
    const aimX = scene.laserX + Math.cos(rad) * aimR;
    const aimY = cfg.laserY + Math.sin(rad) * aimR;

    const targets = [
      {
        id: 'prism-laser-move',
        wx: scene.laserX - 34,
        wy: cfg.laserY + 18,
        wWidth: 42,
        wHeight: 36,
        zIndex: 5,
        cursor: 'ns-resize',
        label: '上下拖曳光源 1 位置',
        enabled: true,
        getSnapshot: () => ({ laserY: cfg.laserY }),
        onDrag: (_w, d, snap) => store.updateBench('prism', { laserY: clamp(snap.laserY + d.dy, -105, 105) }),
        onCancel: (snap) => snap && store.updateBench('prism', snap),
        onNudge: (_dx, dy) => store.updateBench('prism', { laserY: clamp(cfg.laserY + dy, -105, 105) }),
      },
      {
        id: 'prism-laser-aim',
        wx: aimX - 18,
        wy: aimY + 18,
        wWidth: 36,
        wHeight: 36,
        zIndex: 6,
        cursor: 'grab',
        label: '拖曳旋轉光源 1 入射角度',
        enabled: true,
        getSnapshot: () => ({ laserAngleDeg: cfg.laserAngleDeg }),
        onDrag: (curWorld) => {
          const dx = Math.max(12, curWorld.x - scene.laserX);
          const dy = curWorld.y - cfg.laserY;
          const deg = clamp(Math.round(Math.atan2(dy, dx) * RAD2DEG), -42, 42);
          store.updateBench('prism', { laserAngleDeg: deg });
        },
        onCancel: (snap) => snap && store.updateBench('prism', snap),
      },
    ];

    if (cfg.laser2Enabled) {
      const rad2 = cfg.laser2AngleDeg * DEG2RAD;
      const aim2X = scene.laserX + Math.cos(rad2) * aimR;
      const aim2Y = cfg.laser2Y + Math.sin(rad2) * aimR;
      targets.push(
        {
          id: 'prism-laser2-move',
          wx: scene.laserX - 34,
          wy: cfg.laser2Y + 18,
          wWidth: 42,
          wHeight: 36,
          zIndex: 5,
          cursor: 'ns-resize',
          label: '上下拖曳光源 2 位置',
          enabled: true,
          getSnapshot: () => ({ laser2Y: cfg.laser2Y }),
          onDrag: (_w, d, snap) => store.updateBench('prism', { laser2Y: clamp(snap.laser2Y + d.dy, -105, 105) }),
          onCancel: (snap) => snap && store.updateBench('prism', snap),
          onNudge: (_dx, dy) => store.updateBench('prism', { laser2Y: clamp(cfg.laser2Y + dy, -105, 105) }),
        },
        {
          id: 'prism-laser2-aim',
          wx: aim2X - 18,
          wy: aim2Y + 18,
          wWidth: 36,
          wHeight: 36,
          zIndex: 6,
          cursor: 'grab',
          label: '拖曳旋轉光源 2 入射角度',
          enabled: true,
          getSnapshot: () => ({ laser2AngleDeg: cfg.laser2AngleDeg }),
          onDrag: (curWorld) => {
            const dx = Math.max(12, curWorld.x - scene.laserX);
            const dy = curWorld.y - cfg.laser2Y;
            const deg = clamp(Math.round(Math.atan2(dy, dx) * RAD2DEG), -42, 42);
            store.updateBench('prism', { laser2AngleDeg: deg });
          },
          onCancel: (snap) => snap && store.updateBench('prism', snap),
        },
      );
    }

    const addBlockHandles = (blockKey, blockCfg, geom) => {
      targets.push({
        id: `prism-${blockKey}-move`,
        wx: geom.cx - 26,
        wy: geom.cy + 26,
        wWidth: 52,
        wHeight: 52,
        zIndex: 4,
        cursor: 'move',
        label: '拖曳移動光學元件位置',
        enabled: true,
        getSnapshot: () => ({ [blockKey]: { ...blockCfg } }),
        onDrag: (_w, d, snap) =>
          store.updateBench('prism', {
            [blockKey]: {
              ...snap[blockKey],
              cx: clamp(Math.round(snap[blockKey].cx + d.dx), -170, 175),
              cy: clamp(Math.round(snap[blockKey].cy + d.dy), -110, 110),
            },
          }),
        onCancel: (snap) => snap && store.updateBench('prism', snap),
      });

      const rh = blockRotHandleWorld(geom);
      targets.push({
        id: `prism-${blockKey}-rot`,
        wx: rh.x - 18,
        wy: rh.y + 18,
        wWidth: 36,
        wHeight: 36,
        zIndex: 6,
        cursor: 'grab',
        label: '拖曳旋轉光學元件角度',
        enabled: true,
        getSnapshot: () => ({ [blockKey]: { ...blockCfg } }),
        onDrag: (curWorld) => {
          const ang = Math.round(Math.atan2(curWorld.y - geom.cy, curWorld.x - geom.cx) * RAD2DEG - 90);
          store.updateBench('prism', {
            [blockKey]: { ...blockCfg, angleDeg: ang },
          });
        },
        onCancel: (snap) => snap && store.updateBench('prism', snap),
      });
    };

    if (scene.blocks[0]) addBlockHandles('block1', cfg.block1, scene.blocks[0]);
    if (scene.blocks[1]) addBlockHandles('block2', cfg.block2, scene.blocks[1]);

    if (cfg.showStraightedge && cfg.straightedge) {
      targets.push(
        ...createStraightedgeHitTargets({
          straightedge: cfg.straightedge,
          onChange: (next) => store.updateBench('prism', { straightedge: next }),
          zIndexBase: 8,
        }),
      );
    }

    hitLayer.sync(targets);
  }

  function render() {
    const cfg = store.state.config.prism;
    mountControls(cfg);
    const scene = computePrismScene(cfg);
    const poeHidden = !cfg.showInfoCard;

    quickJumpEl.hidden = true;
    rayLegendEl.hidden = true;
    lampBadgeEl.hidden = true;

    cardImgPosEl.classList.toggle('is-masked', poeHidden);
    cardImgPropEl.classList.toggle('is-masked', poeHidden);
    btnToggleInfo.classList.toggle('is-poe-active', poeHidden);
    btnToggleInfo.textContent = poeHidden ? '👁 揭曉' : '👁 提問';
    btnToggleInfo.setAttribute('aria-pressed', String(poeHidden));

    const srcTag = cfg.laser2Enabled ? '雙光源' : '單光源';
    infoObjPosEl.textContent =
      cfg.lightMode === 'white'
        ? `${srcTag}：白光`
        : cfg.lightMode === 'mono'
          ? `${srcTag} ${cfg.wavelengthNm}nm`
          : `${srcTag}：平行光`;
    infoObjNumEl.textContent = `${scene.materialName} n=${scene.nBase.toFixed(2)}`;

    if (poeHidden) {
      infoImgPosEl.textContent = '色散／會聚';
      infoImgNumEl.textContent = '—';
      infoImgPropEl.textContent = '提問中：點揭曉';
      infoImgMagEl.textContent = '—';
    } else {
      const info = describePrismInfo(scene, cfg);
      infoImgPosEl.textContent = info.posLabel;
      infoImgNumEl.textContent = info.numLabel;
      infoImgPropEl.textContent = info.propLabel;
      infoImgMagEl.textContent = info.magLabel;
    }

    const isDouble = cfg.shape === PRISM_SHAPES.DOUBLE_FOCUS || cfg.shape === PRISM_SHAPES.DOUBLE_PRISM;
    for (const b of extraDockEl.querySelectorAll('#prism-shape-group [data-pshape]')) {
      const active = b.id === 'prism-btn-double' ? isDouble : b.dataset.pshape === cfg.shape;
      b.classList.toggle('is-active', active);
    }
    for (const b of extraDockEl.querySelectorAll('#prism-double-sub [data-pshape]')) {
      b.classList.toggle('is-active', b.dataset.pshape === cfg.shape);
    }
    for (const b of extraDockEl.querySelectorAll('[data-plight]')) {
      b.classList.toggle('is-active', b.dataset.plight === cfg.lightMode);
    }
    const l2Btn = extraDockEl.querySelector('#prism-btn-laser2');
    l2Btn.classList.toggle('is-active', cfg.laser2Enabled);
    l2Btn.setAttribute('aria-pressed', String(cfg.laser2Enabled));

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

    const l2Sec = extraDrawerEl.querySelector('#prism-l2-section');
    l2Sec.hidden = cfg.lightMode !== 'mono';
    for (const b of extraDrawerEl.querySelectorAll('[data-l2-wmode]')) {
      b.classList.toggle('is-active', b.dataset.l2Wmode === cfg.laser2WavelengthMode);
    }
    const l2NmSl = extraDrawerEl.querySelector('#prism-l2-nm-slider');
    l2NmSl.value = String(cfg.laser2WavelengthNm);
    extraDrawerEl.querySelector('#prism-l2-nm-val').textContent = `${cfg.laser2WavelengthNm}nm`;

    extraDrawerEl.querySelector('#prism-btn-screen').classList.toggle('is-active', cfg.showScreen);
    extraDrawerEl.querySelector('#prism-btn-normals').classList.toggle('is-active', cfg.showNormals);
    extraDrawerEl.querySelector('#prism-btn-internal').classList.toggle('is-active', cfg.showInternalRefl);
    const pSeBtn = extraDrawerEl.querySelector('#prism-btn-straightedge');
    if (pSeBtn) {
      pSeBtn.classList.toggle('is-active', Boolean(cfg.showStraightedge));
      pSeBtn.setAttribute('aria-pressed', String(Boolean(cfg.showStraightedge)));
    }

    renderPrismSvg(svgElTarget, scene, {
      showDispersion: !poeHidden,
      showScreen: cfg.showScreen,
      showNormals: cfg.showNormals,
      showStraightedge: cfg.showStraightedge,
      straightedge: cfg.straightedge,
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
