/**
 * Unit B: Refraction of Light (光的折射原理) interactive view & reusable SVG renderer.
 * Supports two submodes:
 *   1. 'interface'      : Laser interface refraction (Snell, Fresnel, TIR, Wavefronts, Protractor)
 *   2. 'apparent-depth' : Underwater fish apparent depth (水中視深)
 */

import { clamp } from '../physics/optics.js';
import {
  MEDIA_PRESETS,
  REFRACTION_LIMITS,
  computeApparentDepth,
  computeInterfaceRefraction,
} from '../physics/refraction.js';
import {
  createStraightedgeHitTargets,
  svgEl,
  svgPoeBadge,
  svgRayArrow,
  svgRotatableStraightedge,
  svgText,
} from '../ui/svg-utils.js';

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
const LASER_ARC_R = 132;

function mediumFill(n) {
  const density = clamp((n - 1.0) / 1.42, 0, 1);
  const alpha = (0.04 + density * 0.42).toFixed(2);
  return `rgba(56, 189, 248, ${alpha})`;
}

function drawWavefronts(parent, startPt, dir, maxLen, spacing, color, opacity) {
  const perpX = -dir.dy;
  const perpY = dir.dx;
  const halfW = 14;
  for (let d = spacing * 0.6; d < maxLen; d += spacing) {
    const cx = startPt.x + dir.dx * d;
    const cy = startPt.y + dir.dy * d;
    parent.appendChild(
      svgEl('line', {
        x1: cx - perpX * halfW,
        y1: -(cy - perpY * halfW),
        x2: cx + perpX * halfW,
        y2: -(cy + perpY * halfW),
        stroke: color,
        'stroke-width': 2.2,
        'stroke-linecap': 'round',
        opacity: opacity.toFixed(2),
      }),
    );
  }
}

function drawProtractor(x, y) {
  const g = svgEl('g', {
    class: 'refr-protractor',
    transform: `translate(${x.toFixed(1)} ${(-y).toFixed(1)})`,
  });
  const R = 92;
  g.appendChild(
    svgEl('circle', {
      cx: 0,
      cy: 0,
      r: R,
      fill: 'rgba(15, 23, 42, 0.25)',
      stroke: 'rgba(251, 191, 36, 0.85)',
      'stroke-width': 1.8,
    }),
  );
  g.appendChild(svgEl('circle', { cx: 0, cy: 0, r: 3.5, fill: '#fbbf24' }));
  g.appendChild(svgEl('line', { x1: -R, y1: 0, x2: R, y2: 0, stroke: 'rgba(251,191,36,0.45)', 'stroke-width': 1 }));
  g.appendChild(svgEl('line', { x1: 0, y1: -R, x2: 0, y2: R, stroke: 'rgba(251,191,36,0.45)', 'stroke-width': 1 }));

  for (let deg = 0; deg < 360; deg += 10) {
    const rad = deg * DEG2RAD;
    const major = deg % 30 === 0;
    const rIn = major ? R - 11 : R - 6;
    g.appendChild(
      svgEl('line', {
        x1: Math.sin(rad) * rIn,
        y1: -Math.cos(rad) * rIn,
        x2: Math.sin(rad) * R,
        y2: -Math.cos(rad) * R,
        stroke: '#fde68a',
        'stroke-width': major ? 1.4 : 0.85,
      }),
    );
    if (major && deg % 90 !== 0) {
      const labelDeg = deg <= 90 ? deg : deg <= 180 ? 180 - deg : deg <= 270 ? deg - 180 : 360 - deg;
      g.appendChild(
        svgText(`${labelDeg}°`, {
          x: Math.sin(rad) * (R + 13),
          y: -Math.cos(rad) * (R + 13) + 3.5,
          'text-anchor': 'middle',
          fill: '#fef08a',
          'font-size': 9.5,
          'font-weight': 700,
          class: 'svg-label',
        }),
      );
    }
  }
  return g;
}

function drawFish(x, depth, isVirtual = false) {
  const g = svgEl('g', {
    transform: `translate(${x.toFixed(1)} ${depth.toFixed(1)})`,
    opacity: isVirtual ? '0.58' : '1',
  });
  const bodyCol = isVirtual ? '#7dd3fc' : '#fb923c';
  g.appendChild(
    svgEl('polygon', {
      points: '-22,0 -34,-10 -34,10',
      fill: bodyCol,
      stroke: isVirtual ? '#38bdf8' : '#fed7aa',
      'stroke-width': 1.2,
    }),
  );
  g.appendChild(
    svgEl('ellipse', {
      cx: 0,
      cy: 0,
      rx: 22,
      ry: 12,
      fill: bodyCol,
      stroke: isVirtual ? '#bae6fd' : '#ffedd5',
      'stroke-width': 1.5,
      'stroke-dasharray': isVirtual ? '4 3' : null,
    }),
  );
  g.appendChild(svgEl('circle', { cx: 11, cy: -3, r: 3, fill: '#ffffff' }));
  g.appendChild(svgEl('circle', { cx: 12, cy: -3, r: 1.5, fill: '#0f172a' }));
  return g;
}

function drawObserverEye(x, heightY) {
  const g = svgEl('g', { transform: `translate(${x.toFixed(1)} ${(-heightY).toFixed(1)})` });
  g.appendChild(
    svgEl('path', {
      d: 'M -22 0 Q 0 -16 22 0 Q 0 16 -22 0 Z',
      fill: '#f8fafc',
      stroke: '#38bdf8',
      'stroke-width': 2,
    }),
  );
  g.appendChild(svgEl('circle', { cx: -5, cy: 2, r: 7.5, fill: '#0284c7' }));
  g.appendChild(svgEl('circle', { cx: -6.5, cy: 3, r: 3.5, fill: '#0f172a' }));
  g.appendChild(svgEl('circle', { cx: -3.5, cy: 0, r: 1.8, fill: '#ffffff' }));
  return g;
}

/**
 * Reusable pure SVG renderer for Unit B: Interface Refraction OR Apparent Depth.
 */
export function renderRefractionSvg(svgElTarget, cfg, options = {}) {
  const {
    showResult = true,
    poeHidden = false,
    draggable = true,
  } = options;

  svgElTarget.innerHTML = '';

  if (cfg.subMode === 'apparent-depth') {
    const ad = computeApparentDepth({
      fishX: cfg.fishX,
      fishDepth: cfg.fishDepth,
      eyeX: cfg.eyeX,
      eyeHeight: cfg.eyeHeight,
      nAir: cfg.n1,
      nWater: cfg.n2,
    });

    // Sky (upper) & Water (lower) full-bleed across all aspect ratios including tall mobile portrait (P1-6)
    svgElTarget.appendChild(svgEl('rect', { x: -1200, y: -1200, width: 2400, height: 1200, fill: mediumFill(ad.nAir) }));
    svgElTarget.appendChild(svgEl('rect', { x: -1200, y: 0, width: 2400, height: 1200, fill: mediumFill(ad.nWater) }));
    svgElTarget.appendChild(svgEl('line', { x1: -1200, y1: 0, x2: 1200, y2: 0, stroke: '#7dd3fc', 'stroke-width': 2.2 }));

    // Medium labels (adapt cleanly to narrow mobile portrait viewBox)
    const isPortrait = svgElTarget.dataset.portrait === '1';
    const adLblX = isPortrait ? -198 : -306;
    const adTopY = isPortrait ? -195 : -146;
    const adBotY = isPortrait ? 205 : 154;
    svgElTarget.appendChild(svgText(`上方：n₁ = ${ad.nAir.toFixed(2)}`, { x: adLblX, y: adTopY, fill: '#cbd5e1', 'font-size': 11.5, 'font-weight': 700, class: 'svg-label' }));
    svgElTarget.appendChild(svgText(`水中：n₂ = ${ad.nWater.toFixed(2)}`, { x: adLblX, y: adBotY, fill: '#bae6fd', 'font-size': 11.5, 'font-weight': 700, class: 'svg-label' }));

    // Rays & Virtual Fish (hidden during POE!)
    if (showResult) {
      const rayG = svgEl('g', { class: 'ray-layer' });
      for (const pair of ad.rayPairs) {
        // Underwater ray: real fish -> water surface
        rayG.appendChild(svgEl('line', { x1: pair.fish.x, y1: -pair.fish.y, x2: pair.surface.x, y2: 0, stroke: '#fde047', 'stroke-width': 2 }));
        // Air ray: water surface -> observer eye
        rayG.appendChild(svgEl('line', { x1: pair.surface.x, y1: 0, x2: pair.eye.x, y2: -pair.eye.y, stroke: '#fde047', 'stroke-width': 2 }));
        // Virtual backward extension into water to apparent fish
        rayG.appendChild(
          svgEl('line', {
            x1: pair.surface.x,
            y1: 0,
            x2: ad.apparentX,
            y2: ad.apparentDepth,
            stroke: '#38bdf8',
            'stroke-width': 1.7,
            'stroke-dasharray': '5 4',
          }),
        );
        const a1 = svgRayArrow(pair.fish, pair.surface, 0.55, '#fde047', 4.6);
        const a2 = svgRayArrow(pair.surface, pair.eye, 0.52, '#fde047', 4.6);
        if (a1) rayG.appendChild(a1);
        if (a2) rayG.appendChild(a2);
      }
      // Normal at center hit point
      rayG.appendChild(svgEl('line', { x1: ad.centerHitX, y1: -48, x2: ad.centerHitX, y2: 48, stroke: '#94a3b8', 'stroke-width': 1.2, 'stroke-dasharray': '4 4' }));
      svgElTarget.appendChild(rayG);

      // Virtual (apparent) fish — place label to the left and strictly below waterline (y >= 22)
      svgElTarget.appendChild(drawFish(ad.apparentX, ad.apparentDepth, true));
      svgElTarget.appendChild(
        svgText(`視像魚 h'=${Math.round(ad.apparentDepth)}cm`, {
          x: clamp(ad.apparentX - 38, -205, 190),
          y: Math.max(22, ad.apparentDepth + 4),
          'text-anchor': 'end',
          fill: '#7dd3fc',
          'font-size': 11.5,
          'font-weight': 800,
          class: 'svg-label',
        }),
      );
    }

    // Real Fish & Observer Eye (always visible!)
    svgElTarget.appendChild(drawFish(ad.fishX, ad.fishDepth, false));
    svgElTarget.appendChild(
      svgText(`真實魚 H=${Math.round(ad.fishDepth)}cm`, {
        x: clamp(ad.fishX, -240, 220),
        y: ad.fishDepth + 26,
        'text-anchor': 'middle',
        fill: '#fdba74',
        'font-size': 12,
        'font-weight': 800,
        class: 'svg-label',
      }),
    );

    svgElTarget.appendChild(drawObserverEye(ad.eyeX, ad.eyeHeight));
    svgElTarget.appendChild(
      svgText('觀察者', {
        x: ad.eyeX,
        y: -ad.eyeHeight - 20,
        'text-anchor': 'middle',
        fill: '#e0f2fe',
        'font-size': 12,
        'font-weight': 700,
        class: 'svg-label',
      }),
    );

    if (poeHidden) svgElTarget.appendChild(svgPoeBadge('課堂提問中：光路與視深已隱藏'));
    if (cfg.showStraightedge && cfg.straightedge) {
      svgElTarget.appendChild(svgRotatableStraightedge(cfg.straightedge));
    }
    return;
  }

  // Submode 1: Interface Laser Refraction
  const res = computeInterfaceRefraction({
    n1: cfg.n1,
    n2: cfg.n2,
    incidentDeg: cfg.incidentDeg,
  });

  // Top & Bottom media full-bleed backgrounds across all aspect ratios including mobile portrait (P1-6)
  svgElTarget.appendChild(svgEl('rect', { x: -1200, y: -1200, width: 2400, height: 1200, fill: mediumFill(res.n1) }));
  svgElTarget.appendChild(svgEl('rect', { x: -1200, y: 0, width: 2400, height: 1200, fill: mediumFill(res.n2) }));
  svgElTarget.appendChild(svgEl('line', { x1: -1200, y1: 0, x2: 1200, y2: 0, stroke: '#bae6fd', 'stroke-width': 2 }));

  const isPortrait = svgElTarget.dataset.portrait === '1';

  // Normal line at x = 0 (extended full-height for portrait viewBox)
  if (cfg.showNormal !== false) {
    svgElTarget.appendChild(
      svgEl('line', {
        x1: 0,
        y1: -1200,
        x2: 0,
        y2: 1200,
        stroke: '#94a3b8',
        'stroke-width': 1.5,
        'stroke-dasharray': '6 5',
      }),
    );
    svgElTarget.appendChild(svgText('法線', { x: 8, y: isPortrait ? -195 : -146, fill: '#94a3b8', 'font-size': 11, 'font-weight': 700, class: 'svg-label' }));
  }

  // Medium labels (speed ratio optional; tucked cleanly inside portrait bounds when narrow)
  const spd1 = cfg.showSpeed !== false ? `  v=${res.v1Ratio.toFixed(2)}c` : '';
  const spd2 = cfg.showSpeed !== false ? `  v=${res.v2Ratio.toFixed(2)}c` : '';
  const medLblX = isPortrait ? 198 : 306;
  const medTopY = isPortrait ? -230 : -144;
  const medBotY = isPortrait ? 235 : 152;
  svgElTarget.appendChild(
    svgText(`${res.medium1Name} n₁=${res.n1.toFixed(2)}${spd1}`, {
      x: medLblX,
      y: medTopY,
      'text-anchor': 'end',
      fill: '#e2e8f0',
      'font-size': 11.5,
      'font-weight': 700,
      class: 'svg-label',
    }),
  );
  svgElTarget.appendChild(
    svgText(`${res.medium2Name} n₂=${res.n2.toFixed(2)}${spd2}`, {
      x: medLblX,
      y: medBotY,
      'text-anchor': 'end',
      fill: '#bae6fd',
      'font-size': 11.5,
      'font-weight': 700,
      class: 'svg-label',
    }),
  );

  // Laser position along upper-left arc
  const rad1 = res.theta1Deg * DEG2RAD;
  const lx = -LASER_ARC_R * Math.sin(rad1);
  const ly = LASER_ARC_R * Math.cos(rad1);
  const origin = { x: 0, y: 0 };
  const laserPt = { x: lx, y: ly };

  const rayG = svgEl('g', { class: 'ray-layer' });

  // Incident beam (ALWAYS visible!)
  if (cfg.viewMode === 'wave') {
    rayG.appendChild(svgEl('line', { x1: lx, y1: -ly, x2: 0, y2: 0, stroke: 'rgba(248,113,113,0.4)', 'stroke-width': 16 }));
    drawWavefronts(rayG, laserPt, res.incDir, LASER_ARC_R, res.lambda1, '#fca5a5', 0.95);
  } else {
    rayG.appendChild(svgEl('line', { x1: lx, y1: -ly, x2: 0, y2: 0, stroke: '#f87171', 'stroke-width': 3 }));
    const incArr = svgRayArrow(laserPt, origin, 0.55, '#f87171', 5.8);
    if (incArr) rayG.appendChild(incArr);
  }

  // Reflected & Refracted beams (hidden during POE!)
  if (showResult) {
    const outLen = 280;
    const reflEnd = { x: res.reflDir.dx * outLen, y: res.reflDir.dy * outLen };
    const reflOp = clamp(0.18 + res.reflectance * 0.82, 0.2, 1.0);
    if (cfg.viewMode === 'wave') {
      drawWavefronts(rayG, origin, res.reflDir, outLen, res.lambda1, '#fca5a5', reflOp * 0.85);
    } else {
      rayG.appendChild(
        svgEl('line', {
          x1: 0,
          y1: 0,
          x2: reflEnd.x,
          y2: -reflEnd.y,
          stroke: '#f87171',
          'stroke-width': res.isTIR ? 3.2 : 2.4,
          opacity: reflOp.toFixed(2),
        }),
      );
      const rArr = svgRayArrow(origin, reflEnd, 0.36, '#f87171', 5.4, reflOp);
      if (rArr) rayG.appendChild(rArr);
    }

    const intR = cfg.showProtractor ? 148 : 115;
    if (cfg.showIntensity !== false) {
      svgElTarget.appendChild(
        svgText(`反射 ${Math.round(res.reflectance * 100)}%`, {
          x: clamp(res.reflDir.dx * intR + (cfg.showProtractor ? 14 : 0), 24, 240),
          y: -clamp(res.reflDir.dy * intR, 18, 134),
          fill: '#fca5a5',
          'font-size': 11,
          'font-weight': 700,
          class: 'svg-label',
        }),
      );
    }

    if (!res.isTIR && res.refrDir) {
      const refrEnd = { x: res.refrDir.dx * outLen, y: res.refrDir.dy * outLen };
      const refrOp = clamp(0.28 + res.transmittance * 0.72, 0.28, 1.0);
      // P1-1: Uniform laser color (#f87171 / #fca5a5) across incident, reflected, and refracted beams
      // to prevent the misconception that light changes color when entering a different medium!
      if (cfg.viewMode === 'wave') {
        rayG.appendChild(svgEl('line', { x1: 0, y1: 0, x2: refrEnd.x, y2: -refrEnd.y, stroke: 'rgba(248,113,113,0.34)', 'stroke-width': 16 }));
        drawWavefronts(rayG, origin, res.refrDir, outLen, res.lambda2, '#fca5a5', refrOp);
      } else {
        rayG.appendChild(
          svgEl('line', {
            x1: 0,
            y1: 0,
            x2: refrEnd.x,
            y2: -refrEnd.y,
            stroke: '#f87171',
            'stroke-width': 3,
            opacity: refrOp.toFixed(2),
          }),
        );
        const tArr = svgRayArrow(origin, refrEnd, 0.36, '#f87171', 5.8, refrOp);
        if (tArr) rayG.appendChild(tArr);
      }
      if (cfg.showIntensity !== false) {
        svgElTarget.appendChild(
          svgText(`折射 ${Math.round(res.transmittance * 100)}%`, {
            x: clamp(res.refrDir.dx * intR + (cfg.showProtractor ? 16 : 0), 24, 240),
            y: clamp(-res.refrDir.dy * intR, 24, 144),
            fill: '#fca5a5',
            'font-size': 11,
            'font-weight': 700,
            class: 'svg-label',
          }),
        );
      }
    }
  }
  svgElTarget.appendChild(rayG);

  // Angle arcs & labels
  if (cfg.showAngles !== false) {
    const arcR = 40;
    if (res.theta1Deg > 2) {
      const ax = -arcR * Math.sin(rad1);
      const ay = -arcR * Math.cos(rad1);
      svgElTarget.appendChild(
        svgEl('path', {
          d: `M 0 ${-arcR} A ${arcR} ${arcR} 0 0 0 ${ax.toFixed(1)} ${ay.toFixed(1)}`,
          fill: 'none',
          stroke: '#fca5a5',
          'stroke-width': 1.6,
        }),
      );
    }
    svgElTarget.appendChild(
      svgText(`θ₁=${res.theta1Deg.toFixed(0)}°`, {
        x: -Math.max(24, 58 * Math.sin(rad1 * 0.55)),
        y: -Math.max(20, 58 * Math.cos(rad1 * 0.55)),
        'text-anchor': 'middle',
        fill: '#fca5a5',
        'font-size': 11.5,
        'font-weight': 800,
        class: 'svg-label',
      }),
    );

    if (showResult && !res.isTIR && res.theta2Deg !== null) {
      const rad2 = res.theta2Deg * DEG2RAD;
      if (res.theta2Deg > 2) {
        const bx = arcR * Math.sin(rad2);
        const by = arcR * Math.cos(rad2);
        svgElTarget.appendChild(
          svgEl('path', {
            d: `M 0 ${arcR} A ${arcR} ${arcR} 0 0 0 ${bx.toFixed(1)} ${by.toFixed(1)}`,
            fill: 'none',
            stroke: '#fde047',
            'stroke-width': 1.6,
          }),
        );
      }
      svgElTarget.appendChild(
        svgText(`θ₂=${res.theta2Deg.toFixed(1)}°`, {
          x: Math.max(26, 62 * Math.sin(rad2 * 0.55)),
          y: Math.max(24, 62 * Math.cos(rad2 * 0.55)),
          'text-anchor': 'middle',
          fill: '#fde047',
          'font-size': 11.5,
          'font-weight': 800,
          class: 'svg-label',
        }),
      );
    }
  }

  // Draggable Laser Pointer Body
  const laserAngleSvg = (Math.atan2(ly, -lx) * RAD2DEG) - 90;
  const lp = svgEl('g', {
    transform: `translate(${lx.toFixed(1)} ${(-ly).toFixed(1)}) rotate(${(90 - res.theta1Deg).toFixed(1)})`,
  });
  lp.appendChild(svgEl('rect', { x: -24, y: -9, width: 32, height: 18, rx: 4, fill: '#334155', stroke: '#cbd5e1', 'stroke-width': 1.6 }));
  lp.appendChild(svgEl('rect', { x: 4, y: -5, width: 7, height: 10, rx: 2, fill: '#ef4444' }));
  if (draggable) {
    lp.appendChild(svgEl('circle', { cx: -8, cy: 0, r: 5, fill: 'rgba(250,204,21,0.35)', stroke: '#fef08a', 'stroke-width': 1.3 }));
  }
  svgElTarget.appendChild(lp);

  // Protractor & Shared Rotatable Straightedge overlays
  if (cfg.showProtractor && cfg.protractorPos) {
    svgElTarget.appendChild(drawProtractor(cfg.protractorPos.x, cfg.protractorPos.y));
  }
  if (cfg.showStraightedge && cfg.straightedge) {
    svgElTarget.appendChild(svgRotatableStraightedge(cfg.straightedge));
  }

  if (poeHidden) svgElTarget.appendChild(svgPoeBadge('課堂提問中：折射與反射已隱藏'));
}

export function createRefractionView(store, hitLayer) {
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

    if (subMode === 'interface') {
      extraDockEl.innerHTML = `
        <div class="dock-group" id="refr-submode-group">
          <button type="button" class="seg-btn" data-refr-sub="interface">雷射折射</button>
          <button type="button" class="seg-btn" data-refr-sub="apparent-depth">水中視深</button>
        </div>
        <div class="dock-group" id="refr-pair-group">
          <button type="button" class="seg-btn" data-pair="1.00,1.33">空→水</button>
          <button type="button" class="seg-btn" data-pair="1.33,1.00">水→空</button>
          <button type="button" class="seg-btn" data-pair="1.50,1.00">玻→空</button>
        </div>
        <div class="dock-group" id="refr-view-group">
          <button type="button" class="seg-btn" data-refr-view="ray">光線</button>
          <button type="button" class="seg-btn" data-refr-view="wave">波前</button>
        </div>
      `;
    } else {
      extraDockEl.innerHTML = `
        <div class="dock-group" id="refr-submode-group">
          <button type="button" class="seg-btn" data-refr-sub="interface">雷射折射</button>
          <button type="button" class="seg-btn" data-refr-sub="apparent-depth">水中視深</button>
        </div>
        <div class="core-slider-box">
          <label for="refr-water-n" class="core-slider-label">n₂</label>
          <input id="refr-water-n" class="slider-input" type="range" min="1.00" max="2.42" step="0.01" value="1.33" aria-label="液體折射率" />
          <span id="refr-water-n-val" class="core-slider-val">1.33</span>
        </div>
      `;
    }

    const makePresetRow = (key, label) => `
      <div class="drawer-section">
        <span class="drawer-label">${label}</span>
        <div class="chip-wrap" data-media-target="${key}">
          ${MEDIA_PRESETS.map((m) => `<button type="button" class="chip-btn" data-n-val="${m.n}">${m.name} ${m.n.toFixed(2)}</button>`).join('')}
        </div>
        <label class="slider-row">
          <span class="slider-label">自訂 ${key === 'n1' ? 'n₁' : 'n₂'}</span>
          <input id="drawer-${key}" class="slider-input" type="range" min="1.00" max="2.42" step="0.01" value="1.00" />
          <span id="drawer-${key}-val" class="slider-val">1.00</span>
        </label>
      </div>
    `;

    extraDrawerEl.innerHTML = `
      ${makePresetRow('n1', '上方介質 n₁')}
      ${makePresetRow('n2', '下方介質 n₂')}
      <div class="drawer-section">
        <span class="drawer-label">顯示與工具</span>
        <div class="chip-wrap">
          <button type="button" id="refr-btn-protractor" class="chip-btn">量角器</button>
          <button type="button" id="refr-btn-straightedge" class="chip-btn" title="顯示半透明可旋轉長尺，對齊折射或視深延長光線">旋轉長尺</button>
          <button type="button" id="refr-btn-normal" class="chip-btn">法線</button>
          <button type="button" id="refr-btn-angles" class="chip-btn">角度</button>
          <button type="button" id="refr-btn-speed" class="chip-btn">光速 v/c</button>
          <button type="button" id="refr-btn-intensity" class="chip-btn">光強 %</button>
        </div>
      </div>
    `;

    extraDockEl.querySelector('#refr-submode-group').addEventListener('click', (e) => {
      const b = e.target.closest('[data-refr-sub]');
      if (!b) return;
      const nextSub = b.dataset.refrSub;
      if (nextSub === 'apparent-depth') {
        store.updateBench('refraction', { subMode: nextSub, n1: 1.0, n2: 1.33 });
      } else {
        store.updateBench('refraction', { subMode: nextSub });
      }
    });

    const pairG = extraDockEl.querySelector('#refr-pair-group');
    if (pairG) {
      pairG.addEventListener('click', (e) => {
        const b = e.target.closest('[data-pair]');
        if (!b) return;
        const [n1, n2] = b.dataset.pair.split(',').map(Number);
        store.updateBench('refraction', { n1, n2 });
      });
    }
    const viewG = extraDockEl.querySelector('#refr-view-group');
    if (viewG) {
      viewG.addEventListener('click', (e) => {
        const b = e.target.closest('[data-refr-view]');
        if (b) store.updateBench('refraction', { viewMode: b.dataset.refrView });
      });
    }
    const waterSlider = extraDockEl.querySelector('#refr-water-n');
    if (waterSlider) {
      waterSlider.addEventListener('input', (e) => {
        store.updateBench('refraction', { n2: Number(e.target.value) });
      });
    }

    for (const grp of extraDrawerEl.querySelectorAll('[data-media-target]')) {
      const targetKey = grp.dataset.mediaTarget;
      grp.addEventListener('click', (e) => {
        const b = e.target.closest('[data-n-val]');
        if (b) store.updateBench('refraction', { [targetKey]: Number(b.dataset.nVal) });
      });
    }
    for (const key of ['n1', 'n2']) {
      extraDrawerEl.querySelector(`#drawer-${key}`).addEventListener('input', (e) => {
        store.updateBench('refraction', { [key]: Number(e.target.value) });
      });
    }
    const bindToggle = (id, key) => {
      extraDrawerEl.querySelector(id).addEventListener('click', () => {
        store.updateBench('refraction', { [key]: !store.state.config.refraction[key] });
      });
    };
    bindToggle('#refr-btn-protractor', 'showProtractor');
    bindToggle('#refr-btn-straightedge', 'showStraightedge');
    bindToggle('#refr-btn-normal', 'showNormal');
    bindToggle('#refr-btn-angles', 'showAngles');
    bindToggle('#refr-btn-speed', 'showSpeed');
    bindToggle('#refr-btn-intensity', 'showIntensity');
  }

  function unmount() {
    lastSubMode = null;
  }

  function syncTargets(cfg) {
    const targets = [];
    if (cfg.subMode === 'interface') {
      const rad = cfg.incidentDeg * DEG2RAD;
      const lx = -LASER_ARC_R * Math.sin(rad);
      const ly = LASER_ARC_R * Math.cos(rad);
      targets.push({
        id: 'refr-laser',
        wx: lx - 22,
        wy: ly + 22,
        wWidth: 44,
        wHeight: 44,
        zIndex: 6,
        cursor: 'grab',
        label: '拖曳旋轉雷射筆調整入射角',
        enabled: true,
        getSnapshot: () => ({ incidentDeg: cfg.incidentDeg }),
        onDrag: (curWorld) => {
          // Compute angle from upper vertical normal (+y) toward upper-left (-x)
          const wx = Math.min(-0.1, curWorld.x);
          const wy = Math.max(2, curWorld.y);
          const deg = clamp(Math.atan2(-wx, wy) * RAD2DEG, 0, 88);
          store.updateBench('refraction', { incidentDeg: Math.round(deg) });
        },
        onCancel: (snap) => snap && store.updateBench('refraction', snap),
      });

      if (cfg.showProtractor) {
        targets.push({
          id: 'refr-protractor',
          wx: cfg.protractorPos.x - 42,
          wy: cfg.protractorPos.y + 42,
          wWidth: 84,
          wHeight: 84,
          zIndex: 4,
          cursor: 'move',
          label: '拖曳量角器對齊交界面',
          enabled: true,
          getSnapshot: () => ({ protractorPos: { ...cfg.protractorPos } }),
          onDrag: (_w, d, snap) =>
            store.updateBench('refraction', {
              protractorPos: {
                x: clamp(snap.protractorPos.x + d.dx, -220, 220),
                y: clamp(snap.protractorPos.y + d.dy, -110, 110),
              },
            }),
          onCancel: (snap) => snap && store.updateBench('refraction', snap),
        });
      }
    } else {
      // Apparent depth: draggable fish & observer eye
      targets.push({
        id: 'refr-fish',
        wx: cfg.fishX - 28,
        wy: -cfg.fishDepth + 20,
        wWidth: 56,
        wHeight: 40,
        zIndex: 5,
        cursor: 'grab',
        label: '拖曳水中的真實魚',
        enabled: true,
        getSnapshot: () => ({ fishX: cfg.fishX, fishDepth: cfg.fishDepth }),
        onDrag: (_w, d, snap) => {
          store.updateBench('refraction', {
            fishX: clamp(snap.fishX + d.dx, REFRACTION_LIMITS.fishX.min, REFRACTION_LIMITS.fishX.max),
            fishDepth: clamp(snap.fishDepth - d.dy, REFRACTION_LIMITS.fishDepth.min, REFRACTION_LIMITS.fishDepth.max),
          });
        },
        onCancel: (snap) => snap && store.updateBench('refraction', snap),
      });
      targets.push({
        id: 'refr-eye',
        wx: cfg.eyeX - 26,
        wy: cfg.eyeHeight + 20,
        wWidth: 52,
        wHeight: 40,
        zIndex: 5,
        cursor: 'grab',
        label: '拖曳觀察者位置',
        enabled: true,
        getSnapshot: () => ({ eyeX: cfg.eyeX, eyeHeight: cfg.eyeHeight }),
        onDrag: (_w, d, snap) => {
          store.updateBench('refraction', {
            eyeX: clamp(snap.eyeX + d.dx, REFRACTION_LIMITS.eyeX.min, REFRACTION_LIMITS.eyeX.max),
            eyeHeight: clamp(snap.eyeHeight + d.dy, REFRACTION_LIMITS.eyeHeight.min, REFRACTION_LIMITS.eyeHeight.max),
          });
        },
        onCancel: (snap) => snap && store.updateBench('refraction', snap),
      });
    }
    if (cfg.showStraightedge && cfg.straightedge) {
      targets.push(
        ...createStraightedgeHitTargets({
          straightedge: cfg.straightedge,
          onChange: (next) => store.updateBench('refraction', { straightedge: next }),
          zIndexBase: 8,
        }),
      );
    }
    hitLayer.sync(targets);
  }

  function render() {
    const cfg = store.state.config.refraction;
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

    if (cfg.subMode === 'interface') {
      const res = computeInterfaceRefraction(cfg);
      infoObjPosEl.textContent = `入射角 θ₁`;
      infoObjNumEl.textContent = `${res.theta1Deg.toFixed(0)}°`;
      if (poeHidden) {
        infoImgPosEl.textContent = '折射角：提問中';
        infoImgNumEl.textContent = '—';
        infoImgPropEl.textContent = '提問中：點揭曉';
        infoImgMagEl.textContent = '—';
      } else {
        infoImgPosEl.textContent = res.isTIR ? '折射角：無' : '折射角 θ₂';
        infoImgNumEl.textContent = res.isTIR ? 'TIR' : `${res.theta2Deg.toFixed(1)}°`;
        infoImgPropEl.textContent = res.behaviorShort;
        infoImgMagEl.textContent = `n₁:${res.n1.toFixed(2)}→n₂:${res.n2.toFixed(2)}`;
      }
    } else {
      const ad = computeApparentDepth({
        fishX: cfg.fishX,
        fishDepth: cfg.fishDepth,
        eyeX: cfg.eyeX,
        eyeHeight: cfg.eyeHeight,
        nAir: cfg.n1,
        nWater: cfg.n2,
      });
      infoObjPosEl.textContent = '實深 H';
      infoObjNumEl.textContent = `${Math.round(ad.fishDepth)}cm`;
      if (poeHidden) {
        infoImgPosEl.textContent = '視深：提問中';
        infoImgNumEl.textContent = '—';
        infoImgPropEl.textContent = '提問中：點揭曉';
        infoImgMagEl.textContent = '—';
      } else {
        infoImgPosEl.textContent = "視深 h'";
        infoImgNumEl.textContent = `${Math.round(ad.apparentDepth)}cm`;
        infoImgPropEl.textContent = ad.summaryShort;
        infoImgMagEl.textContent = `n₂=${ad.nWater.toFixed(2)}`;
      }
    }

    // Active states
    for (const b of extraDockEl.querySelectorAll('[data-refr-sub]')) {
      b.classList.toggle('is-active', b.dataset.refrSub === cfg.subMode);
    }
    for (const b of extraDockEl.querySelectorAll('[data-refr-view]')) {
      b.classList.toggle('is-active', b.dataset.refrView === cfg.viewMode);
    }
    for (const b of extraDockEl.querySelectorAll('[data-pair]')) {
      const [pn1, pn2] = b.dataset.pair.split(',').map(Number);
      b.classList.toggle('is-active', Math.abs(cfg.n1 - pn1) < 0.02 && Math.abs(cfg.n2 - pn2) < 0.02);
    }
    const wSlider = extraDockEl.querySelector('#refr-water-n');
    if (wSlider) {
      wSlider.value = cfg.n2.toFixed(2);
      extraDockEl.querySelector('#refr-water-n-val').textContent = cfg.n2.toFixed(2);
    }

    for (const key of ['n1', 'n2']) {
      const sl = extraDrawerEl.querySelector(`#drawer-${key}`);
      sl.value = cfg[key].toFixed(2);
      extraDrawerEl.querySelector(`#drawer-${key}-val`).textContent = cfg[key].toFixed(2);
      const grp = extraDrawerEl.querySelector(`[data-media-target="${key}"]`);
      for (const b of grp.querySelectorAll('[data-n-val]')) {
        b.classList.toggle('is-active', Math.abs(cfg[key] - Number(b.dataset.nVal)) < 0.015);
      }
    }
    extraDrawerEl.querySelector('#refr-btn-protractor').classList.toggle('is-active', cfg.showProtractor);
    const seBtn = extraDrawerEl.querySelector('#refr-btn-straightedge');
    if (seBtn) {
      seBtn.classList.toggle('is-active', Boolean(cfg.showStraightedge));
      seBtn.setAttribute('aria-pressed', String(Boolean(cfg.showStraightedge)));
    }
    extraDrawerEl.querySelector('#refr-btn-normal').classList.toggle('is-active', cfg.showNormal);
    extraDrawerEl.querySelector('#refr-btn-angles').classList.toggle('is-active', cfg.showAngles);
    extraDrawerEl.querySelector('#refr-btn-speed').classList.toggle('is-active', cfg.showSpeed);
    extraDrawerEl.querySelector('#refr-btn-intensity').classList.toggle('is-active', cfg.showIntensity);

    renderRefractionSvg(svgElTarget, cfg, { showResult: !poeHidden, poeHidden, draggable: true });
    syncTargets(cfg);
  }

  function syncLayout() {
    syncTargets(store.state.config.refraction);
  }

  return { render, syncLayout, unmount };
}
