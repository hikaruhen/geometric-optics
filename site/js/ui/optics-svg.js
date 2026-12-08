/**
 * Pure SVG optical bench renderer (PhET-inspired dark high-contrast visuals).
 * Reads only physics outputs and state; never computes physics from DOM coordinates.
 * Coordinate mapping: svgX = worldX, svgY = -worldY.
 */

import { ELEMENT_META, ELEMENT_TYPES, clamp, isLensElement } from '../physics/optics.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function el(tag, attrs = {}, children = []) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== null && v !== undefined) {
      node.setAttribute(k, String(v));
    }
  }
  for (const child of children) {
    if (child) node.appendChild(child);
  }
  return node;
}

function textNode(text, attrs = {}) {
  const node = el('text', attrs);
  node.textContent = text;
  return node;
}

export function worldToSvg(x, y) {
  return { x, y: -y };
}

/**
 * Draw crisp arrow head along segment p1 -> p2 at fractional position t.
 */
function buildRayArrow(p1, p2, t, color, size = 5.5) {
  const x1 = p1.x;
  const y1 = -p1.y;
  const x2 = p2.x;
  const y2 = -p2.y;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 16) return null;

  const cx = x1 + dx * t;
  const cy = y1 + dy * t;
  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
  return el('path', {
    d: `M ${-size} ${-size * 0.62} L ${size * 0.7} 0 L ${-size} ${size * 0.62} Z`,
    fill: color,
    transform: `translate(${cx.toFixed(2)} ${cy.toFixed(2)}) rotate(${angleDeg.toFixed(2)})`,
  });
}

/**
 * Render optical element geometry (convex/concave lens, concave/convex/plane mirror, or mystery box).
 */
function buildOpticalElement({ elementType, focalMag, diameter, hiddenMystery = false }) {
  const g = el('g', { class: 'optical-element' });
  const halfD = diameter / 2;

  if (hiddenMystery) {
    const boxW = 46;
    const boxH = Math.max(120, diameter + 18);
    g.appendChild(
      el('rect', {
        x: -boxW / 2,
        y: -boxH / 2,
        width: boxW,
        height: boxH,
        rx: 10,
        fill: 'url(#mysteryGrad)',
        stroke: '#f59e0b',
        'stroke-width': 2.5,
        'stroke-dasharray': '6 4',
      }),
    );
    g.appendChild(
      textNode('?', {
        x: 0,
        y: 12,
        'text-anchor': 'middle',
        fill: '#fef08a',
        'font-size': 36,
        'font-weight': 800,
        class: 'svg-label-strong',
      }),
    );
    return g;
  }

  // Curvature bulge proportional to 1 / focalMag for realistic visual feedback
  const invF = Number.isFinite(focalMag) ? clamp(80 / focalMag, 0.5, 1.8) : 0;

  if (elementType === ELEMENT_TYPES.CONVEX_LENS) {
    const bulge = clamp(10 + 9 * invF, 11, 24);
    const d = `M 0 ${-halfD} Q ${bulge} 0 0 ${halfD} Q ${-bulge} 0 0 ${-halfD} Z`;
    g.appendChild(
      el('path', {
        d,
        fill: 'url(#lensGlassGrad)',
        stroke: '#7dd3fc',
        'stroke-width': 2.2,
      }),
    );
    // Specular highlight along left face
    g.appendChild(
      el('path', {
        d: `M ${-bulge * 0.25} ${-halfD * 0.72} Q ${-bulge * 0.62} 0 ${-bulge * 0.25} ${halfD * 0.72}`,
        fill: 'none',
        stroke: 'rgba(255,255,255,0.45)',
        'stroke-width': 1.8,
        'stroke-linecap': 'round',
      }),
    );
    // Optical center line
    g.appendChild(
      el('line', {
        x1: 0,
        y1: -halfD,
        x2: 0,
        y2: halfD,
        stroke: 'rgba(186, 230, 253, 0.35)',
        'stroke-width': 1,
        'stroke-dasharray': '3 3',
      }),
    );
  } else if (elementType === ELEMENT_TYPES.CONCAVE_LENS) {
    const edgeHalf = clamp(9 + 6 * invF, 11, 18);
    const waist = clamp(edgeHalf * 0.36, 3.5, 6);
    const d = [
      `M ${-edgeHalf} ${-halfD}`,
      `L ${edgeHalf} ${-halfD}`,
      `Q ${waist} 0 ${edgeHalf} ${halfD}`,
      `L ${-edgeHalf} ${halfD}`,
      `Q ${-waist} 0 ${-edgeHalf} ${-halfD}`,
      'Z',
    ].join(' ');
    g.appendChild(
      el('path', {
        d,
        fill: 'url(#lensGlassGrad)',
        stroke: '#7dd3fc',
        'stroke-width': 2.2,
      }),
    );
    g.appendChild(
      el('line', {
        x1: 0,
        y1: -halfD,
        x2: 0,
        y2: halfD,
        stroke: 'rgba(186, 230, 253, 0.35)',
        'stroke-width': 1,
        'stroke-dasharray': '3 3',
      }),
    );
  } else if (
    elementType === ELEMENT_TYPES.CONCAVE_MIRROR ||
    elementType === ELEMENT_TYPES.CONVEX_MIRROR
  ) {
    const isConcave = elementType === ELEMENT_TYPES.CONCAVE_MIRROR;
    const curve = clamp(9 + 8 * invF, 10, 22);
    // Reflective surface faces LEFT (-x), with vertex touching EXACTLY x = 0 at y = 0:
    // Quadratic Bezier midpoint B_x(0.5) = 0.5 * edgeX + 0.5 * (-edgeX) = 0
    const edgeX = isConcave ? -curve : curve;
    const ctrlX = -edgeX;
    const backOffset = 10;
    const reflectPath = `M ${edgeX} ${-halfD} Q ${ctrlX} 0 ${edgeX} ${halfD}`;
    const bodyPath = [
      `M ${edgeX} ${-halfD}`,
      `Q ${ctrlX} 0 ${edgeX} ${halfD}`,
      `L ${edgeX + backOffset} ${halfD}`,
      `Q ${ctrlX + backOffset} 0 ${edgeX + backOffset} ${-halfD}`,
      'Z',
    ].join(' ');

    g.appendChild(
      el('path', {
        d: bodyPath,
        fill: 'url(#mirrorBackHatch)',
        stroke: '#64748b',
        'stroke-width': 1.4,
      }),
    );
    g.appendChild(
      el('path', {
        d: reflectPath,
        fill: 'none',
        stroke: '#e0f2fe',
        'stroke-width': 4,
        'stroke-linecap': 'round',
      }),
    );
    g.appendChild(
      el('path', {
        d: reflectPath,
        fill: 'none',
        stroke: '#38bdf8',
        'stroke-width': 1.5,
      }),
    );
  } else if (elementType === ELEMENT_TYPES.PLANE_MIRROR) {
    g.appendChild(
      el('rect', {
        x: 0,
        y: -halfD,
        width: 11,
        height: diameter,
        fill: 'url(#mirrorBackHatch)',
        stroke: '#64748b',
        'stroke-width': 1.2,
      }),
    );
    g.appendChild(
      el('line', {
        x1: 0,
        y1: -halfD,
        x2: 0,
        y2: halfD,
        stroke: '#e0f2fe',
        'stroke-width': 4,
        'stroke-linecap': 'round',
      }),
    );
    g.appendChild(
      el('line', {
        x1: -1.2,
        y1: -halfD,
        x2: -1.2,
        y2: halfD,
        stroke: '#38bdf8',
        'stroke-width': 1.5,
      }),
    );
  }

  return g;
}

/**
 * Render PhET-style optical guides (wedge refraction markers at top & bottom of lens).
 */
function buildLensGuides(elementType, diameter) {
  if (!isLensElement(elementType)) return null;
  const g = el('g', { class: 'lens-guides' });
  const halfD = diameter / 2;
  const isConvex = elementType === ELEMENT_TYPES.CONVEX_LENS;
  const guideLen = 34;
  const bendAngle = isConvex ? 18 : -18; // deg toward or away from axis

  for (const sign of [-1, 1]) {
    const y = sign * (halfD - 4);
    const rot = sign * bendAngle;
    const arm = el('g', { transform: `translate(0 ${y})` });
    // Incident arm (horizontal)
    arm.appendChild(
      el('line', {
        x1: -guideLen,
        y1: 0,
        x2: 0,
        y2: 0,
        stroke: '#fb923c',
        'stroke-width': 2.5,
        'stroke-dasharray': '4 3',
      }),
    );
    // Bent arm
    arm.appendChild(
      el('line', {
        x1: 0,
        y1: 0,
        x2: guideLen,
        y2: 0,
        stroke: '#fb923c',
        'stroke-width': 2.5,
        transform: `rotate(${-rot})`,
      }),
    );
    arm.appendChild(el('circle', { cx: 0, cy: 0, r: 3.2, fill: '#fdba74' }));
    g.appendChild(arm);
  }
  return g;
}

/**
 * Draw one of the 4 allowed objects (arrow, penguin, candle, lamp) from (x, 0) to (x, heightY).
 * For image rendering, scales gracefully and supports virtual translucency + aperture brightness.
 */
function buildObjectGraphic({
  kind,
  x,
  heightY,
  isImage = false,
  isVirtual = false,
  opacity = 1,
}) {
  const g = el('g', {
    class: isImage ? 'optical-image' : 'optical-object',
    opacity: opacity.toFixed(2),
  });

  if (Math.abs(heightY) < 1.5) {
    // Point on principal axis
    g.appendChild(
      el('circle', {
        cx: x,
        cy: 0,
        r: isImage ? 4.5 : 6,
        fill: isVirtual ? '#38bdf8' : '#facc15',
        stroke: '#0f172a',
        'stroke-width': 1.5,
      }),
    );
    return g;
  }

  // Clamp visual height only for extreme near-focal blowups so SVG stays readable
  const clampedY = clamp(heightY, -145, 145);
  const absH = Math.abs(clampedY);
  const flipSign = clampedY >= 0 ? 1 : -1; // +1 upright (draws upward into -svgY), -1 inverted (draws downward into +svgY)

  if (kind === 'arrow') {
    const strokeCol = isImage ? (isVirtual ? '#7dd3fc' : '#fbbf24') : '#facc15';
    const tipY = -clampedY;
    const headLen = clamp(absH * 0.24, 9, 18);
    const headW = clamp(absH * 0.16, 6, 12);
    const dir = tipY < 0 ? -1 : 1; // -1 = up in SVG

    g.appendChild(
      el('line', {
        x1: x,
        y1: 0,
        x2: x,
        y2: tipY - dir * headLen * 0.7,
        stroke: strokeCol,
        'stroke-width': isImage ? 5 : 6,
        'stroke-linecap': 'round',
        'stroke-dasharray': isVirtual ? '5 3' : null,
      }),
    );
    g.appendChild(
      el('polygon', {
        points: `${x},${tipY} ${x - headW},${tipY - dir * headLen} ${x + headW},${tipY - dir * headLen}`,
        fill: strokeCol,
        stroke: '#0f172a',
        'stroke-width': 1.2,
      }),
    );
    // Base dot on axis
    g.appendChild(
      el('circle', {
        cx: x,
        cy: 0,
        r: 3.5,
        fill: '#e2e8f0',
      }),
    );
    return g;
  }

  if (kind === 'lamp') {
    // Light source bulb centered at tip (x, -clampedY) mounted on a sleek vertical stem from axis
    const tipY = -clampedY;
    const r = clamp(absH * 0.22, 8, 15);
    g.appendChild(
      el('line', {
        x1: x,
        y1: 0,
        x2: x,
        y2: tipY + (tipY < 0 ? r : -r),
        stroke: '#94a3b8',
        'stroke-width': 3.5,
      }),
    );
    g.appendChild(
      el('rect', {
        x: x - 7,
        y: -4,
        width: 14,
        height: 8,
        rx: 2,
        fill: '#64748b',
      }),
    );
    // Outer glow
    g.appendChild(
      el('circle', {
        cx: x,
        cy: tipY,
        r: r * 1.9,
        fill: 'url(#lampGlow)',
      }),
    );
    // Glass bulb
    g.appendChild(
      el('circle', {
        cx: x,
        cy: tipY,
        r,
        fill: '#fef08a',
        stroke: '#f59e0b',
        'stroke-width': 2,
      }),
    );
    // Bright core filament
    g.appendChild(
      el('circle', {
        cx: x,
        cy: tipY,
        r: r * 0.42,
        fill: '#ffffff',
      }),
    );
    return g;
  }

  // Scalable vector objects anchored at foot (0, 0) with normalized height 100 upward (y: 0 to -100)
  const scale = absH / 100;
  const wrap = el('g', {
    transform: `translate(${x.toFixed(2)} 0) scale(${scale.toFixed(3)} ${(scale * flipSign).toFixed(3)})`,
  });

  if (kind === 'candle') {
    // Candle base holder
    wrap.appendChild(
      el('rect', {
        x: -18,
        y: -6,
        width: 36,
        height: 6,
        rx: 2,
        fill: '#94a3b8',
        stroke: '#334155',
        'stroke-width': 1.5,
      }),
    );
    // Wax body
    wrap.appendChild(
      el('rect', {
        x: -12,
        y: -66,
        width: 24,
        height: 60,
        rx: 3,
        fill: isVirtual ? '#fda4af' : '#f43f5e',
        stroke: '#ffe4e6',
        'stroke-width': 1.5,
      }),
    );
    // Wax drip highlight
    wrap.appendChild(
      el('path', {
        d: 'M -8 -66 L -8 -50 Q -5 -46 -2 -52 L -2 -66 Z',
        fill: '#fecdd3',
        opacity: '0.85',
      }),
    );
    // Wick
    wrap.appendChild(
      el('line', {
        x1: 0,
        y1: -66,
        x2: 0,
        y2: -74,
        stroke: '#1e293b',
        'stroke-width': 2.5,
      }),
    );
    // Flame aura
    wrap.appendChild(
      el('circle', {
        cx: 0,
        cy: -86,
        r: 22,
        fill: 'url(#lampGlow)',
      }),
    );
    // Outer orange flame reaching exact tip (0, -100)
    wrap.appendChild(
      el('path', {
        d: 'M 0 -100 C 12 -86 12 -74 0 -72 C -12 -74 -12 -86 0 -100 Z',
        fill: '#fb923c',
        stroke: '#fef08a',
        'stroke-width': 1.2,
      }),
    );
    // Inner bright yellow flame
    wrap.appendChild(
      el('path', {
        d: 'M 0 -94 C 6 -85 6 -76 0 -75 C -6 -76 -6 -85 0 -94 Z',
        fill: '#fef08a',
      }),
    );
  } else if (kind === 'penguin') {
    // Feet
    wrap.appendChild(
      el('ellipse', { cx: -9, cy: -4, rx: 9, ry: 4, fill: '#f97316' }),
    );
    wrap.appendChild(
      el('ellipse', { cx: 10, cy: -4, rx: 10, ry: 4, fill: '#f97316' }),
    );
    // Dark body
    wrap.appendChild(
      el('ellipse', {
        cx: 0,
        cy: -44,
        rx: 23,
        ry: 38,
        fill: '#1e293b',
        stroke: '#94a3b8',
        'stroke-width': 1.8,
      }),
    );
    // White belly (shifted slightly right to show facing direction clearly)
    wrap.appendChild(
      el('ellipse', {
        cx: 4,
        cy: -40,
        rx: 14,
        ry: 28,
        fill: '#f8fafc',
      }),
    );
    // Wing / flipper on left-back
    wrap.appendChild(
      el('path', {
        d: 'M -16 -58 C -30 -44 -28 -24 -14 -28 C -10 -36 -10 -50 -16 -58 Z',
        fill: '#334155',
        stroke: '#94a3b8',
        'stroke-width': 1.4,
      }),
    );
    // Head reaching exact tip (0, -100)
    wrap.appendChild(
      el('circle', {
        cx: 2,
        cy: -83,
        r: 17,
        fill: '#1e293b',
        stroke: '#94a3b8',
        'stroke-width': 1.8,
      }),
    );
    // Eye
    wrap.appendChild(el('circle', { cx: 9, cy: -86, r: 4, fill: '#ffffff' }));
    wrap.appendChild(el('circle', { cx: 10.5, cy: -86, r: 2, fill: '#0f172a' }));
    // Orange beak pointing right
    wrap.appendChild(
      el('polygon', {
        points: '16,-85 30,-80 16,-75',
        fill: '#fb923c',
        stroke: '#9a3412',
        'stroke-width': 1.2,
      }),
    );
    // Red scarf for extra charm & clear orientation
    wrap.appendChild(
      el('path', {
        d: 'M -13 -68 Q 2 -62 17 -68 L 15 -61 Q 2 -56 -11 -61 Z',
        fill: '#ef4444',
      }),
    );
  }

  if (isVirtual) {
    // Subtle virtual dashed outline halo
    wrap.appendChild(
      el('rect', {
        x: -24,
        y: -102,
        width: 52,
        height: 104,
        rx: 8,
        fill: 'none',
        stroke: '#38bdf8',
        'stroke-width': 1.5,
        'stroke-dasharray': '5 4',
        opacity: '0.65',
      }),
    );
  }

  g.appendChild(wrap);
  return g;
}

/**
 * Render draggable projection screen + glowing spot for Lens + Lamp mode.
 */
function buildProjectionScreen({ screenX, screenSpot, showLabels }) {
  const g = el('g', { class: 'projection-screen' });
  const halfH = 92;

  // Stand base
  g.appendChild(
    el('rect', {
      x: screenX - 16,
      y: halfH,
      width: 32,
      height: 10,
      rx: 3,
      fill: '#475569',
      stroke: '#94a3b8',
      'stroke-width': 1.2,
    }),
  );

  // Screen surface (3D isometric-like angled dark panel)
  const panelW = 14;
  g.appendChild(
    el('rect', {
      x: screenX - panelW / 2,
      y: -halfH,
      width: panelW,
      height: halfH * 2,
      rx: 3,
      fill: '#1e293b',
      stroke: screenSpot?.isFocused ? '#4ade80' : '#94a3b8',
      'stroke-width': screenSpot?.isFocused ? 2.6 : 2,
    }),
  );

  // Illuminated projection spot on screen
  if (screenSpot) {
    const clampedSpotY = clamp(-screenSpot.spotY, -halfH + 8, halfH - 8);
    const ry = clamp(screenSpot.spotRadius, 4, halfH - 6);
    const rx = clamp(panelW * 0.42, 4, 6);
    g.appendChild(
      el('ellipse', {
        cx: screenX,
        cy: clampedSpotY,
        rx,
        ry,
        fill: '#fef08a',
        opacity: clamp(screenSpot.intensity, 0.12, 0.96).toFixed(2),
      }),
    );
    if (screenSpot.isFocused) {
      g.appendChild(
        el('circle', {
          cx: screenX,
          cy: clampedSpotY,
          r: 4.5,
          fill: '#ffffff',
        }),
      );
    }
  }

  // Mini circular "screen face view" inset floating right above the screen so students see the 2D circle of confusion!
  const previewR = 24;
  const previewY = -halfH - 32;
  const insetG = el('g', { transform: `translate(${screenX.toFixed(1)} ${previewY})` });
  insetG.appendChild(
    el('circle', {
      cx: 0,
      cy: 0,
      r: previewR,
      fill: '#0b1120',
      stroke: screenSpot?.isFocused ? '#4ade80' : '#64748b',
      'stroke-width': 2,
    }),
  );
  if (screenSpot) {
    const spotR = clamp((screenSpot.spotRadius / 65) * previewR, 2.8, previewR - 2);
    insetG.appendChild(
      el('circle', {
        cx: 0,
        cy: 0,
        r: spotR,
        fill: screenSpot.isFocused ? '#fef9c3' : '#fde047',
        opacity: clamp(screenSpot.intensity, 0.14, 1).toFixed(2),
      }),
    );
  }
  g.appendChild(insetG);

  if (showLabels) {
    const labelText = screenSpot?.isFocused ? '紙屏（已聚焦）' : '紙屏';
    g.appendChild(
      textNode(labelText, {
        x: clamp(screenX, -270, 270),
        y: halfH + 24,
        'text-anchor': 'middle',
        fill: screenSpot?.isFocused ? '#86efac' : '#cbd5e1',
        'font-size': 12,
        'font-weight': 700,
        class: 'svg-label',
      }),
    );
  }

  return g;
}

/**
 * Render draggable horizontal or vertical cm ruler.
 */
function buildRuler({ orientation, x, y }) {
  const g = el('g', {
    class: `ruler ruler-${orientation}`,
    transform: `translate(${x.toFixed(1)} ${(-y).toFixed(1)})`,
  });

  if (orientation === 'horizontal') {
    const length = 300; // 300 cm
    const height = 26;
    g.appendChild(
      el('rect', {
        x: 0,
        y: 0,
        width: length,
        height,
        rx: 3,
        fill: 'rgba(254, 243, 199, 0.88)',
        stroke: '#d97706',
        'stroke-width': 1.5,
      }),
    );
    for (let cm = 0; cm <= length; cm += 10) {
      const major = cm % 50 === 0;
      const tickH = major ? 11 : 6;
      g.appendChild(
        el('line', {
          x1: cm,
          y1: 0,
          x2: cm,
          y2: tickH,
          stroke: '#78350f',
          'stroke-width': major ? 1.4 : 0.9,
        }),
      );
      if (major && cm < length) {
        g.appendChild(
          textNode(`${cm}`, {
            x: cm + 2,
            y: 21,
            fill: '#78350f',
            'font-size': 9.5,
            'font-weight': 700,
          }),
        );
      }
    }
    g.appendChild(
      textNode('cm', {
        x: length - 16,
        y: 21,
        fill: '#92400e',
        'font-size': 9,
        'font-weight': 700,
      }),
    );
  } else {
    const length = 220; // -110 to +110 cm
    const width = 28;
    const half = length / 2;
    g.appendChild(
      el('rect', {
        x: -width / 2,
        y: -half,
        width,
        height: length,
        rx: 3,
        fill: 'rgba(254, 243, 199, 0.88)',
        stroke: '#d97706',
        'stroke-width': 1.5,
      }),
    );
    for (let cm = -100; cm <= 100; cm += 10) {
      const major = cm % 50 === 0;
      const tickW = major ? 10 : 5.5;
      const sy = -cm;
      g.appendChild(
        el('line', {
          x1: width / 2 - tickW,
          y1: sy,
          x2: width / 2,
          y2: sy,
          stroke: '#78350f',
          'stroke-width': major ? 1.4 : 0.9,
        }),
      );
      if (major) {
        g.appendChild(
          textNode(`${Math.abs(cm)}`, {
            x: -width / 2 + 2,
            y: sy + 3.5,
            fill: '#78350f',
            'font-size': 8.5,
            'font-weight': 700,
          }),
        );
      }
    }
  }
  return g;
}

/**
 * Render the entire optical bench SVG scene from pure computed data.
 */
export function renderOpticsSvg(svgEl, scene) {
  svgEl.innerHTML = '';

  // Defs for glass gradients, mirror hatching, and glows
  const defs = el('defs', {}, [
    el('linearGradient', { id: 'lensGlassGrad', x1: '0%', y1: '0%', x2: '100%', y2: '100%' }, [
      el('stop', { offset: '0%', 'stop-color': '#bae6fd', 'stop-opacity': '0.52' }),
      el('stop', { offset: '55%', 'stop-color': '#38bdf8', 'stop-opacity': '0.32' }),
      el('stop', { offset: '100%', 'stop-color': '#0284c7', 'stop-opacity': '0.48' }),
    ]),
    el('linearGradient', { id: 'mysteryGrad', x1: '0%', y1: '0%', x2: '0%', y2: '100%' }, [
      el('stop', { offset: '0%', 'stop-color': '#312e81', 'stop-opacity': '0.92' }),
      el('stop', { offset: '100%', 'stop-color': '#1e1b4b', 'stop-opacity': '0.96' }),
    ]),
    el('radialGradient', { id: 'lampGlow', cx: '50%', cy: '50%', r: '50%' }, [
      el('stop', { offset: '0%', 'stop-color': '#fef08a', 'stop-opacity': '0.9' }),
      el('stop', { offset: '55%', 'stop-color': '#f59e0b', 'stop-opacity': '0.35' }),
      el('stop', { offset: '100%', 'stop-color': '#f59e0b', 'stop-opacity': '0' }),
    ]),
    el(
      'pattern',
      {
        id: 'mirrorBackHatch',
        width: 8,
        height: 8,
        patternUnits: 'userSpaceOnUse',
        patternTransform: 'rotate(45)',
      },
      [
        el('rect', { width: 8, height: 8, fill: '#334155' }),
        el('line', { x1: 0, y1: 0, x2: 0, y2: 8, stroke: '#64748b', 'stroke-width': 2.2 }),
      ],
    ),
  ]);
  svgEl.appendChild(defs);

  // Subtle background reference grid (every 40 cm)
  const gridG = el('g', { class: 'bench-grid', opacity: '0.22' });
  for (let gx = -280; gx <= 280; gx += 40) {
    gridG.appendChild(
      el('line', {
        x1: gx,
        y1: -165,
        x2: gx,
        y2: 165,
        stroke: gx === 0 ? '#475569' : '#334155',
        'stroke-width': gx === 0 ? 1.2 : 0.7,
      }),
    );
  }
  for (let gy = -120; gy <= 120; gy += 40) {
    gridG.appendChild(
      el('line', {
        x1: -320,
        y1: gy,
        x2: 320,
        y2: gy,
        stroke: '#334155',
        'stroke-width': 0.7,
      }),
    );
  }
  svgEl.appendChild(gridG);

  // Principal optical axis
  svgEl.appendChild(
    el('line', {
      x1: -320,
      y1: 0,
      x2: 320,
      y2: 0,
      stroke: '#94a3b8',
      'stroke-width': 1.5,
      'stroke-dasharray': '7 5',
    }),
  );

  // Optical element (or mystery box in Reverse quiz)
  svgEl.appendChild(
    buildOpticalElement({
      elementType: scene.elementType,
      focalMag: scene.focalMag,
      diameter: scene.diameter,
      hiddenMystery: scene.hideElement,
    }),
  );

  // Optical guides (Lens only)
  if (scene.showGuides && !scene.hideElement) {
    const guides = buildLensGuides(scene.elementType, scene.diameter);
    if (guides) svgEl.appendChild(guides);
  }

  // F & 2F Markers
  if (!scene.hideElement && Number.isFinite(scene.focalMag)) {
    const f = scene.focalMag;
    const markerG = el('g', { class: 'focal-markers' });
    const fSides = [-1, 1];
    if (scene.showF) {
      for (const s of fSides) {
        const fx = s * f;
        if (Math.abs(fx) <= 305) {
          markerG.appendChild(
            el('path', {
              d: `M ${fx - 5} -5 L ${fx + 5} 5 M ${fx + 5} -5 L ${fx - 5} 5`,
              stroke: '#f59e0b',
              'stroke-width': 2.6,
              'stroke-linecap': 'round',
            }),
          );
          if (scene.showLabels) {
            markerG.appendChild(
              textNode('F', {
                x: fx,
                y: 22,
                'text-anchor': 'middle',
                fill: '#fcd34d',
                'font-size': 13,
                'font-weight': 800,
                class: 'svg-label',
              }),
            );
          }
        }
      }
    }
    if (scene.show2F) {
      for (const s of fSides) {
        const x2f = s * 2 * f;
        if (Math.abs(x2f) <= 305) {
          markerG.appendChild(
            el('circle', {
              cx: x2f,
              cy: 0,
              r: 4.2,
              fill: '#38bdf8',
              stroke: '#0f172a',
              'stroke-width': 1.2,
            }),
          );
          if (scene.showLabels) {
            markerG.appendChild(
              textNode('2F', {
                x: x2f,
                y: 22,
                'text-anchor': 'middle',
                fill: '#7dd3fc',
                'font-size': 12.5,
                'font-weight': 700,
                class: 'svg-label',
              }),
            );
          }
        }
      }
    }
    svgEl.appendChild(markerG);
  }

  // Primary Rays
  const drawRayList = (rays, solidColor, virtualColor, arrowOpacity = 1) => {
    const rg = el('g', { class: 'ray-layer' });
    const arrowG = el('g', { class: 'ray-arrows', opacity: arrowOpacity });
    for (const r of rays) {
      const [p0, p1] = r.incident;
      const [q0, q1] = r.outgoing;
      rg.appendChild(
        el('line', {
          x1: p0.x,
          y1: -p0.y,
          x2: p1.x,
          y2: -p1.y,
          stroke: solidColor,
          'stroke-width': rays.length > 5 ? 1.4 : 2.2,
          opacity: rays.length > 5 ? '0.68' : '0.95',
        }),
      );
      rg.appendChild(
        el('line', {
          x1: q0.x,
          y1: -q0.y,
          x2: q1.x,
          y2: -q1.y,
          stroke: solidColor,
          'stroke-width': rays.length > 5 ? 1.4 : 2.2,
          opacity: rays.length > 5 ? '0.68' : '0.95',
        }),
      );
      if (r.virtualExt && scene.showVirtualImage) {
        const [v0, v1] = r.virtualExt;
        rg.appendChild(
          el('line', {
            x1: v0.x,
            y1: -v0.y,
            x2: v1.x,
            y2: -v1.y,
            stroke: virtualColor,
            'stroke-width': rays.length > 5 ? 1.15 : 1.85,
            'stroke-dasharray': '5 4',
            opacity: '0.82',
          }),
        );
      }
      // Collinear direction arrows on top of rays
      if (rays.length <= 5 || r.kind === 'many') {
        const a1 = buildRayArrow(p0, p1, 0.52, solidColor, rays.length > 5 ? 4.2 : 5.4);
        const a2 = buildRayArrow(q0, q1, 0.28, solidColor, rays.length > 5 ? 4.2 : 5.4);
        if (a1) arrowG.appendChild(a1);
        if (a2) arrowG.appendChild(a2);
      }
    }
    svgEl.appendChild(rg);
    svgEl.appendChild(arrowG);
  };

  if (scene.showRays && scene.rays && scene.rays.length > 0) {
    drawRayList(scene.rays, '#fde047', '#38bdf8', 1);
  }
  if (scene.showRays && scene.secondPointEnabled && scene.secondRays && scene.secondRays.length > 0) {
    drawRayList(scene.secondRays, '#4ade80', '#86efac', 0.9);
  }

  // Primary Object
  svgEl.appendChild(
    buildObjectGraphic({
      kind: scene.objectKind,
      x: scene.objectX,
      heightY: scene.objectY,
      isImage: false,
      isVirtual: false,
      opacity: 1,
    }),
  );

  // Second Point (draggable green source dot + its image dot)
  if (scene.secondPointEnabled) {
    svgEl.appendChild(
      el('circle', {
        cx: scene.secondPointX,
        cy: -scene.secondPointY,
        r: 6.5,
        fill: '#22c55e',
        stroke: '#ecfdf5',
        'stroke-width': 2,
      }),
    );
    if (
      scene.showImage &&
      scene.secondImageResult &&
      scene.secondImageResult.status === 'ok' &&
      (scene.secondImageResult.imageType === 'real' || scene.showVirtualImage) &&
      Math.abs(scene.secondImageResult.imageX) <= 340
    ) {
      svgEl.appendChild(
        el('circle', {
          cx: scene.secondImageResult.imageX,
          cy: clamp(-scene.secondImageResult.imageY, -150, 150),
          r: 5.5,
          fill: scene.secondImageResult.imageType === 'real' ? '#4ade80' : '#86efac',
          stroke: '#052e16',
          'stroke-width': 1.5,
          opacity: scene.secondImageResult.imageType === 'real' ? '0.95' : '0.6',
        }),
      );
    }
  }

  // Resulting Image (for non-lamp objects, or also subtle focus marker for lamp)
  if (scene.showImage && scene.imageResult && scene.imageResult.status === 'ok') {
    const img = scene.imageResult;
    const shouldRenderImg = img.imageType === 'real' || scene.showVirtualImage;
    const withinRenderSpan = Math.abs(img.imageX) <= 345;

    if (shouldRenderImg && withinRenderSpan) {
      if (scene.objectKind === 'lamp') {
        // Show focused real/virtual filament point
        svgEl.appendChild(
          el('circle', {
            cx: img.imageX,
            cy: clamp(-img.imageY, -145, 145),
            r: 6.5,
            fill: img.imageType === 'real' ? '#fef08a' : '#7dd3fc',
            stroke: '#f59e0b',
            'stroke-width': 1.8,
            opacity: img.imageType === 'real' ? img.brightness.toFixed(2) : '0.55',
          }),
        );
      } else {
        const imgOpacity =
          img.imageType === 'real' ? clamp(img.brightness, 0.42, 1.0) : 0.54;
        svgEl.appendChild(
          buildObjectGraphic({
            kind: scene.objectKind,
            x: img.imageX,
            heightY: img.imageY,
            isImage: true,
            isVirtual: img.imageType === 'virtual',
            opacity: imgOpacity,
          }),
        );
      }
    } else if (shouldRenderImg && !withinRenderSpan && scene.showLabels) {
      // Off-screen directional indicator badge when image is far away (e.g., near F)
      const edgeX = img.imageX > 0 ? 286 : -286;
      const arrowSym = img.imageX > 0 ? '→' : '←';
      svgEl.appendChild(
        textNode(
          `${arrowSym} ${img.imageType === 'real' ? '實像' : '虛像'}於 ${Math.round(Math.abs(img.q))} cm`,
          {
            x: edgeX,
            y: -135,
            'text-anchor': img.imageX > 0 ? 'end' : 'start',
            fill: img.imageType === 'real' ? '#fde047' : '#7dd3fc',
            'font-size': 12,
            'font-weight': 700,
            class: 'svg-label',
          },
        ),
      );
    }
  }

  // Projection Screen (Lens + Lamp mode only)
  if (scene.objectKind === 'lamp' && isLensElement(scene.elementType) && !scene.hideElement) {
    svgEl.appendChild(
      buildProjectionScreen({
        screenX: scene.screenX,
        screenSpot: scene.screenSpot,
        showLabels: scene.showLabels,
      }),
    );
  }

  // Labels layer (with paint-order stroke & clamped positioning)
  if (scene.showLabels) {
    const labelG = el('g', { class: 'labels-layer' });

    // Optical element name at top center
    const elemTitle = scene.hideElement
      ? '待測光學元件'
      : ELEMENT_META[scene.elementType]?.name || '';
    labelG.appendChild(
      textNode(elemTitle, {
        x: 0,
        y: -clamp(scene.diameter / 2 + 24, 62, 148),
        'text-anchor': 'middle',
        fill: scene.hideElement ? '#fcd34d' : '#bae6fd',
        'font-size': 13.5,
        'font-weight': 800,
        class: 'svg-label',
      }),
    );

    // Object label
    const objLabelY = scene.objectY >= 0 ? 22 : -14;
    labelG.appendChild(
      textNode(scene.objectKind === 'lamp' ? '光源' : '物體', {
        x: clamp(scene.objectX, -290, 290),
        y: objLabelY,
        'text-anchor': 'middle',
        fill: '#fef08a',
        'font-size': 12.5,
        'font-weight': 700,
        class: 'svg-label',
      }),
    );

    // Image label
    if (
      scene.showImage &&
      scene.imageResult &&
      scene.imageResult.status === 'ok' &&
      (scene.imageResult.imageType === 'real' || scene.showVirtualImage) &&
      Math.abs(scene.imageResult.imageX) <= 300
    ) {
      const img = scene.imageResult;
      const imgTag = img.imageType === 'real' ? '實像' : '虛像';
      const imgLabelY = img.imageY >= 0 ? 38 : -16;
      // Avoid overlapping object label when p ≈ 2F in concave mirror
      const nearObj = Math.abs(img.imageX - scene.objectX) < 34;
      labelG.appendChild(
        textNode(imgTag, {
          x: clamp(img.imageX, -290, 290),
          y: nearObj ? (img.imageY < 0 ? clamp(-img.imageY + 18, 22, 152) : -clamp(img.imageY + 12, 22, 145)) : imgLabelY,
          'text-anchor': 'middle',
          fill: img.imageType === 'real' ? '#fde047' : '#7dd3fc',
          'font-size': 12.5,
          'font-weight': 700,
          class: 'svg-label',
        }),
      );
    } else if (scene.showImage && scene.imageResult && scene.imageResult.status === 'no-image') {
      labelG.appendChild(
        textNode('平行光不成像', {
          x: scene.imageResult.realSide * 165,
          y: -124,
          'text-anchor': 'middle',
          fill: '#fca5a5',
          'font-size': 13,
          'font-weight': 800,
          class: 'svg-label',
        }),
      );
    }

    // Snap badge while dragging near F / 2F
    if (scene.snappedLabel) {
      labelG.appendChild(
        textNode(`已吸附至 ${scene.snappedLabel}`, {
          x: clamp(scene.objectX, -260, 260),
          y: -clamp(Math.abs(scene.objectY) + 22, 42, 142),
          'text-anchor': 'middle',
          fill: '#4ade80',
          'font-size': 12,
          'font-weight': 800,
          class: 'svg-label',
        }),
      );
    }

    svgEl.appendChild(labelG);
  }

  // Draggable Rulers on top
  if (scene.showHRuler && scene.hRulerPos) {
    svgEl.appendChild(
      buildRuler({ orientation: 'horizontal', x: scene.hRulerPos.x, y: scene.hRulerPos.y }),
    );
  }
  if (scene.showVRuler && scene.vRulerPos) {
    svgEl.appendChild(
      buildRuler({ orientation: 'vertical', x: scene.vRulerPos.x, y: scene.vRulerPos.y }),
    );
  }
}
