/**
 * Pure SVG optical bench renderer (PhET-inspired dark high-contrast visuals).
 * Reads only physics outputs and state; never computes physics from DOM coordinates.
 * Coordinate mapping: svgX = worldX, svgY = -worldY.
 */

import {
  ELEMENT_META,
  ELEMENT_TYPES,
  SCREEN_HALF_HEIGHT_CM,
  clamp,
  getFocalSides,
  getMirrorSagitta,
  isLensElement,
  shouldFlipImageX,
} from '../physics/optics.js';
import { svgRotatableStraightedge } from './svg-utils.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

// High-contrast 3-color coding for principal rays
const PRINCIPAL_RAY_COLORS = Object.freeze({
  parallel: { solid: '#fde047', virtual: '#fef08a' }, // Bright yellow
  center: { solid: '#4ade80', virtual: '#86efac' }, // Bright emerald green
  focal: { solid: '#fb923c', virtual: '#fdba74' }, // Bright coral-orange
});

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

/**
 * Draw crisp arrow head along segment p1 -> p2 at fractional position t.
 */
function buildRayArrow(p1, p2, t, color, size = 5.4, opacity = 1) {
  const x1 = p1.x;
  const y1 = -p1.y;
  const x2 = p2.x;
  const y2 = -p2.y;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 16) return null;

  const clampedT = clamp(t, 0.08, 0.92);
  const cx = x1 + dx * clampedT;
  const cy = y1 + dy * clampedT;
  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
  return el('path', {
    d: `M ${-size} ${-size * 0.62} L ${size * 0.72} 0 L ${-size} ${size * 0.62} Z`,
    fill: color,
    opacity: opacity.toFixed(2),
    transform: `translate(${cx.toFixed(2)} ${cy.toFixed(2)}) rotate(${angleDeg.toFixed(2)})`,
  });
}

/**
 * Render optical element geometry (lenses, paraxial shallow-arc mirrors, plane mirror, or mystery box).
 * Spherical mirror arc uses exact parabola matching optics.js getMirrorSurfaceX(y).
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

  const invF = Number.isFinite(focalMag) ? clamp(80 / focalMag, 0.55, 1.8) : 0;

  if (elementType === ELEMENT_TYPES.CONVEX_LENS) {
    const bulge = clamp(9 + 8 * invF, 10, 21);
    const d = `M 0 ${-halfD} Q ${bulge} 0 0 ${halfD} Q ${-bulge} 0 0 ${-halfD} Z`;
    g.appendChild(
      el('path', {
        d,
        fill: 'url(#lensGlassGrad)',
        stroke: '#7dd3fc',
        'stroke-width': 2.2,
      }),
    );
    g.appendChild(
      el('path', {
        d: `M ${-bulge * 0.24} ${-halfD * 0.72} Q ${-bulge * 0.6} 0 ${-bulge * 0.24} ${halfD * 0.72}`,
        fill: 'none',
        stroke: 'rgba(255,255,255,0.45)',
        'stroke-width': 1.8,
        'stroke-linecap': 'round',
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
  } else if (elementType === ELEMENT_TYPES.CONCAVE_LENS) {
    const edgeHalf = clamp(9 + 5.5 * invF, 10, 17);
    const waist = clamp(edgeHalf * 0.36, 3.5, 5.8);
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
    // Exact shallow paraxial parabola matching optics.js getMirrorSurfaceX(y):
    // Quadratic Bezier M (edgeX, -halfD) Q (-edgeX, 0) (edgeX, halfD) -> x(y) = edgeX * (y/halfD)^2
    const sagitta = getMirrorSagitta(elementType, focalMag);
    const edgeX = isConcave ? -sagitta : sagitta;
    const ctrlX = -edgeX;
    const backOffset = 9;
    const reflectPath = `M ${edgeX.toFixed(2)} ${-halfD} Q ${ctrlX.toFixed(2)} 0 ${edgeX.toFixed(2)} ${halfD}`;
    const bodyPath = [
      `M ${edgeX.toFixed(2)} ${-halfD}`,
      `Q ${ctrlX.toFixed(2)} 0 ${edgeX.toFixed(2)} ${halfD}`,
      `L ${(edgeX + backOffset).toFixed(2)} ${halfD}`,
      `Q ${(ctrlX + backOffset).toFixed(2)} 0 ${(edgeX + backOffset).toFixed(2)} ${-halfD}`,
      'Z',
    ].join(' ');

    g.appendChild(
      el('path', {
        d: bodyPath,
        fill: 'url(#mirrorBackHatch)',
        stroke: '#64748b',
        'stroke-width': 1.3,
      }),
    );
    g.appendChild(
      el('path', {
        d: reflectPath,
        fill: 'none',
        stroke: '#e0f2fe',
        'stroke-width': 3.6,
        'stroke-linecap': 'round',
      }),
    );
    g.appendChild(
      el('path', {
        d: reflectPath,
        fill: 'none',
        stroke: '#38bdf8',
        'stroke-width': 1.4,
      }),
    );
  } else if (elementType === ELEMENT_TYPES.PLANE_MIRROR) {
    g.appendChild(
      el('rect', {
        x: 0,
        y: -halfD,
        width: 10,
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
        'stroke-width': 3.6,
        'stroke-linecap': 'round',
      }),
    );
    g.appendChild(
      el('line', {
        x1: -1.1,
        y1: -halfD,
        x2: -1.1,
        y2: halfD,
        stroke: '#38bdf8',
        'stroke-width': 1.4,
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
  const bendAngle = isConvex ? 18 : -18;

  for (const sign of [-1, 1]) {
    const y = sign * (halfD - 4);
    const rot = sign * bendAngle;
    const arm = el('g', { transform: `translate(0 ${y})` });
    arm.appendChild(
      el('line', {
        x1: -guideLen,
        y1: 0,
        x2: 0,
        y2: 0,
        stroke: '#fb923c',
        'stroke-width': 2.4,
        'stroke-dasharray': '4 3',
      }),
    );
    arm.appendChild(
      el('line', {
        x1: 0,
        y1: 0,
        x2: guideLen,
        y2: 0,
        stroke: '#fb923c',
        'stroke-width': 2.4,
        transform: `rotate(${-rot})`,
      }),
    );
    arm.appendChild(el('circle', { cx: 0, cy: 0, r: 3.2, fill: '#fdba74' }));
    g.appendChild(arm);
  }
  return g;
}

/**
 * Draw one of the 4 objects (arrow, penguin, candle, lamp).
 * Supports horizontal mirror flip (flipX = true for all mirror images).
 */
function buildObjectGraphic({
  kind,
  x,
  heightY,
  isImage = false,
  isVirtual = false,
  flipX = false,
  opacity = 1,
  showDragAffordance = false,
  showHeightHandle = false,
}) {
  const g = el('g', {
    class: isImage ? 'optical-image' : 'optical-object',
    opacity: opacity.toFixed(2),
  });

  if (Math.abs(heightY) < 1.5) {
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

  const clampedY = clamp(heightY, -145, 145);
  const absH = Math.abs(clampedY);
  const flipSign = clampedY >= 0 ? 1 : -1;

  if (kind === 'arrow') {
    const strokeCol = isImage ? (isVirtual ? '#7dd3fc' : '#fbbf24') : '#facc15';
    const tipY = -clampedY;
    const headLen = clamp(absH * 0.24, 9, 18);
    const headW = clamp(absH * 0.16, 6, 12);
    const dir = tipY < 0 ? -1 : 1;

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
    g.appendChild(el('circle', { cx: x, cy: 0, r: 3.5, fill: '#e2e8f0' }));
  } else if (kind === 'lamp') {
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
    g.appendChild(el('circle', { cx: x, cy: tipY, r: r * 1.9, fill: 'url(#lampGlow)' }));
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
    g.appendChild(el('circle', { cx: x, cy: tipY, r: r * 0.42, fill: '#ffffff' }));
  } else {
    const scale = absH / 100;
    const scaleX = flipX ? -scale : scale;
    const wrap = el('g', {
      transform: `translate(${x.toFixed(2)} 0) scale(${scaleX.toFixed(3)} ${(scale * flipSign).toFixed(3)})`,
    });

    if (kind === 'candle') {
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
      wrap.appendChild(
        el('path', {
          d: 'M -8 -66 L -8 -50 Q -5 -46 -2 -52 L -2 -66 Z',
          fill: '#fecdd3',
          opacity: '0.85',
        }),
      );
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
      wrap.appendChild(el('circle', { cx: 0, cy: -86, r: 22, fill: 'url(#lampGlow)' }));
      wrap.appendChild(
        el('path', {
          d: 'M 0 -100 C 12 -86 12 -74 0 -72 C -12 -74 -12 -86 0 -100 Z',
          fill: '#fb923c',
          stroke: '#fef08a',
          'stroke-width': 1.2,
        }),
      );
      wrap.appendChild(
        el('path', {
          d: 'M 0 -94 C 6 -85 6 -76 0 -75 C -6 -76 -6 -85 0 -94 Z',
          fill: '#fef08a',
        }),
      );
    } else if (kind === 'penguin') {
      wrap.appendChild(el('ellipse', { cx: -9, cy: -4, rx: 9, ry: 4, fill: '#f97316' }));
      wrap.appendChild(el('ellipse', { cx: 10, cy: -4, rx: 10, ry: 4, fill: '#f97316' }));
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
      wrap.appendChild(el('ellipse', { cx: 4, cy: -40, rx: 14, ry: 28, fill: '#f8fafc' }));
      wrap.appendChild(
        el('path', {
          d: 'M -16 -58 C -30 -44 -28 -24 -14 -28 C -10 -36 -10 -50 -16 -58 Z',
          fill: '#334155',
          stroke: '#94a3b8',
          'stroke-width': 1.4,
        }),
      );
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
      wrap.appendChild(el('circle', { cx: 9, cy: -86, r: 4, fill: '#ffffff' }));
      wrap.appendChild(el('circle', { cx: 10.5, cy: -86, r: 2, fill: '#0f172a' }));
      wrap.appendChild(
        el('polygon', {
          points: '16,-85 30,-80 16,-75',
          fill: '#fb923c',
          stroke: '#9a3412',
          'stroke-width': 1.2,
        }),
      );
      wrap.appendChild(
        el('path', {
          d: 'M -13 -68 Q 2 -62 17 -68 L 15 -61 Q 2 -56 -11 -61 Z',
          fill: '#ef4444',
        }),
      );
    }

    if (isVirtual) {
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
  }

  // Subtle horizontal drag affordance pill below axis (clear separation from top height handle)
  if (showDragAffordance && !isImage) {
    const baseY = clampedY >= 0 ? 7.5 : -7.5;
    g.appendChild(
      el('rect', {
        x: x - 14,
        y: baseY - 3.8,
        width: 28,
        height: 7.6,
        rx: 3.8,
        fill: 'rgba(250, 204, 21, 0.24)',
        stroke: 'rgba(250, 204, 21, 0.78)',
        'stroke-width': 1.15,
      }),
    );
    g.appendChild(
      el('path', {
        d: `M ${x - 8} ${baseY} L ${x - 5} ${baseY - 2} M ${x - 8} ${baseY} L ${x - 5} ${baseY + 2} M ${x + 8} ${baseY} L ${x + 5} ${baseY - 2} M ${x + 8} ${baseY} L ${x + 5} ${baseY + 2}`,
        stroke: '#fef08a',
        'stroke-width': 1.15,
        'stroke-linecap': 'round',
      }),
    );
  }

  // Independent top height drag handle (vertical drag only, clearly above tip)
  if (showHeightHandle && !isImage) {
    const tipSvgY = -clampedY;
    const handleY = tipSvgY + (clampedY >= 0 ? -11.5 : 11.5);
    g.appendChild(
      el('circle', {
        cx: x,
        cy: handleY,
        r: 6,
        fill: 'rgba(56, 189, 248, 0.28)',
        stroke: '#7dd3fc',
        'stroke-width': 1.6,
      }),
    );
    g.appendChild(
      el('path', {
        d: `M ${x} ${handleY - 3.2} L ${x} ${handleY + 3.2} M ${x - 2.1} ${handleY - 1.5} L ${x} ${handleY - 3.6} L ${x + 2.1} ${handleY - 1.5} M ${x - 2.1} ${handleY + 1.5} L ${x} ${handleY + 3.6} L ${x + 2.1} ${handleY + 1.5}`,
        fill: 'none',
        stroke: '#e0f2fe',
        'stroke-width': 1.15,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      }),
    );
  }

  return g;
}

/**
 * Render draggable projection screen + 2D circular spot preview (unclipped inside stage top).
 */
function buildProjectionScreen({ screenX, screenSpot, showLabels, showSpot = true }) {
  const g = el('g', { class: 'projection-screen' });
  const halfH = SCREEN_HALF_HEIGHT_CM;

  // Stand base with subtle horizontal drag affordance
  g.appendChild(
    el('rect', {
      x: screenX - 18,
      y: halfH,
      width: 36,
      height: 11,
      rx: 3.5,
      fill: '#334155',
      stroke: '#fbbf24',
      'stroke-width': 1.2,
    }),
  );
  g.appendChild(
    el('path', {
      d: `M ${screenX - 9} ${halfH + 5.5} L ${screenX - 5} ${halfH + 3.2} M ${screenX - 9} ${halfH + 5.5} L ${screenX - 5} ${halfH + 7.8} M ${screenX + 9} ${halfH + 5.5} L ${screenX + 5} ${halfH + 3.2} M ${screenX + 9} ${halfH + 5.5} L ${screenX + 5} ${halfH + 7.8}`,
      stroke: '#fde68a',
      'stroke-width': 1.2,
      'stroke-linecap': 'round',
    }),
  );

  // Screen panel
  const panelW = 14;
  g.appendChild(
    el('rect', {
      x: screenX - panelW / 2,
      y: -halfH,
      width: panelW,
      height: halfH * 2,
      rx: 3,
      fill: '#1e293b',
      stroke: showSpot && screenSpot?.isFocused ? '#4ade80' : '#94a3b8',
      'stroke-width': showSpot && screenSpot?.isFocused ? 2.5 : 2,
    }),
  );

  // Illuminated spot on screen edge
  if (showSpot && screenSpot) {
    const clampedSpotY = clamp(-screenSpot.spotY, -halfH + 6, halfH - 6);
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
      g.appendChild(el('circle', { cx: screenX, cy: clampedSpotY, r: 4.2, fill: '#ffffff' }));
    }
  }

  // 2D circular screen face preview cleanly placed well below top stage boundary (-165)
  const previewR = 22;
  const previewY = -halfH - 30; // -104, top = -126 (39 cm breathing room from -165!)
  const insetG = el('g', { transform: `translate(${screenX.toFixed(1)} ${previewY})` });
  insetG.appendChild(
    el('circle', {
      cx: 0,
      cy: 0,
      r: previewR,
      fill: '#0b1120',
      stroke: showSpot && screenSpot?.isFocused ? '#4ade80' : '#64748b',
      'stroke-width': 2,
    }),
  );
  // Subtle crosshair inside 2D preview so vertical shift is clearly visible
  insetG.appendChild(
    el('line', {
      x1: -previewR + 3,
      y1: 0,
      x2: previewR - 3,
      y2: 0,
      stroke: 'rgba(148, 163, 184, 0.3)',
      'stroke-width': 0.8,
      'stroke-dasharray': '2 2',
    }),
  );
  if (showSpot && screenSpot) {
    const spotR = clamp((screenSpot.spotRadius / 62) * previewR, 3, previewR - 2);
    const offsetY = clamp((-screenSpot.spotY / halfH) * (previewR * 0.6), -(previewR - 4), previewR - 4);
    insetG.appendChild(
      el('circle', {
        cx: 0,
        cy: offsetY.toFixed(1),
        r: spotR.toFixed(1),
        fill: screenSpot.isFocused ? '#fef9c3' : 'url(#screenSpotGrad)',
        opacity: clamp(screenSpot.intensity, 0.18, 1).toFixed(2),
      }),
    );
  }
  g.appendChild(insetG);

  // Clear label above 2D circular spot preview (P1-8)
  if (showLabels) {
    g.appendChild(
      textNode('紙屏光斑', {
        x: clamp(screenX, -265, 265),
        y: previewY - previewR - 6,
        'text-anchor': 'middle',
        fill: showSpot && screenSpot?.isFocused ? '#86efac' : '#cbd5e1',
        'font-size': 10.5,
        'font-weight': 700,
        class: 'svg-label',
      }),
    );
  }

  if (showLabels) {
    const labelText = showSpot && screenSpot?.isFocused ? '紙屏（已聚焦）' : '紙屏';
    g.appendChild(
      textNode(labelText, {
        x: clamp(screenX, -265, 265),
        y: halfH + 27,
        'text-anchor': 'middle',
        fill: showSpot && screenSpot?.isFocused ? '#86efac' : '#cbd5e1',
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
    const length = 300;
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
    const length = 220;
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
 * Render plane mirror perpendicular symmetry guide (object tip <-> image tip with right angle & equal ticks).
 */
function buildPlaneMirrorSymmetryGuide(objectX, objectY, imageX, imageY) {
  if (Math.abs(objectY) < 4) return null;
  const g = el('g', { class: 'plane-symmetry-guide' });
  const sy = -objectY;
  const rightAngleSize = 7;
  const signY = sy < 0 ? 1 : -1;

  // Dashed perpendicular connector across mirror plane
  g.appendChild(
    el('line', {
      x1: objectX,
      y1: sy,
      x2: imageX,
      y2: sy,
      stroke: 'rgba(186, 230, 253, 0.55)',
      'stroke-width': 1.3,
      'stroke-dasharray': '4 4',
    }),
  );

  // Right-angle square marker at mirror (0, sy)
  g.appendChild(
    el('path', {
      d: `M ${-rightAngleSize} ${sy} L ${-rightAngleSize} ${sy + signY * rightAngleSize} L 0 ${sy + signY * rightAngleSize}`,
      fill: 'none',
      stroke: '#7dd3fc',
      'stroke-width': 1.4,
    }),
  );

  // Equal-distance double tick marks on both object side & virtual side
  const midL = objectX / 2;
  const midR = imageX / 2;
  for (const mx of [midL, midR]) {
    g.appendChild(
      el('line', {
        x1: mx - 2.2,
        y1: sy - 4.5,
        x2: mx - 2.2,
        y2: sy + 4.5,
        stroke: '#bae6fd',
        'stroke-width': 1.3,
      }),
    );
    g.appendChild(
      el('line', {
        x1: mx + 2.2,
        y1: sy - 4.5,
        x2: mx + 2.2,
        y2: sy + 4.5,
        stroke: '#bae6fd',
        'stroke-width': 1.3,
      }),
    );
  }
  return g;
}

/**
 * Render the entire optical bench SVG scene from pure computed data.
 */
export function renderOpticsSvg(svgEl, scene) {
  svgEl.innerHTML = '';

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
    el('radialGradient', { id: 'screenSpotGrad', cx: '50%', cy: '50%', r: '50%' }, [
      el('stop', { offset: '0%', 'stop-color': '#fef9c3', 'stop-opacity': '1' }),
      el('stop', { offset: '60%', 'stop-color': '#fde047', 'stop-opacity': '0.68' }),
      el('stop', { offset: '100%', 'stop-color': '#f59e0b', 'stop-opacity': '0.08' }),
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

  // Subtle background reference grid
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

  // Ideal principal-plane vertical dashed extension when any principal ray exceeds physical diameter D (P1-3)
  const allActiveRays = [
    ...(scene.showRays && scene.rays ? scene.rays : []),
    ...(scene.showRays && scene.secondPointEnabled && scene.secondRays ? scene.secondRays : []),
  ];
  const outsideRays = allActiveRays.filter((r) => r.outsideAperture);
  if (outsideRays.length > 0 && !scene.hideElement) {
    const halfD = scene.diameter / 2;
    const maxTop = Math.max(0, ...outsideRays.map((r) => (r.yHit > halfD ? r.yHit : 0)));
    const maxBot = Math.max(0, ...outsideRays.map((r) => (r.yHit < -halfD ? -r.yHit : 0)));
    const extG = el('g', { class: 'principal-plane-extension' });
    const titleY = -clamp(scene.diameter / 2 + 24, 62, 148);
    let extLabelX = 10;
    let extLabelY = null;
    if (maxTop > halfD) {
      const topEnd = -clamp(maxTop + 12, halfD + 18, 158);
      extG.appendChild(
        el('line', {
          x1: 0,
          y1: -halfD,
          x2: 0,
          y2: topEnd,
          stroke: 'rgba(186, 230, 253, 0.78)',
          'stroke-width': 1.7,
          'stroke-dasharray': '5 4',
        }),
      );
      extLabelY = clamp(topEnd + 10, -148, -halfD - 10);
    }
    if (maxBot > halfD) {
      const botEnd = clamp(maxBot + 12, halfD + 18, 158);
      extG.appendChild(
        el('line', {
          x1: 0,
          y1: halfD,
          x2: 0,
          y2: botEnd,
          stroke: 'rgba(186, 230, 253, 0.78)',
          'stroke-width': 1.7,
          'stroke-dasharray': '5 4',
        }),
      );
      // Prefer bottom extension for label when available (completely separated from top element title!)
      extLabelY = clamp((halfD + botEnd) / 2 + 4, halfD + 16, 150);
    }
    // If label is in top half and vertically near element title (x=0, y=titleY), offset clearly to right!
    if (extLabelY !== null && Math.abs(extLabelY - titleY) < 22) {
      extLabelX = 36;
    }
    if (scene.showLabels && extLabelY !== null) {
      extG.appendChild(
        textNode('延伸鏡面（作圖用）', {
          x: extLabelX,
          y: clamp(extLabelY, -148, 152),
          'text-anchor': 'start',
          fill: '#94a3b8',
          'font-size': 10,
          'font-weight': 700,
          class: 'svg-label',
        }),
      );
    }
    svgEl.appendChild(extG);
  }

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

  // Single-side (spherical mirrors) or Dual-side (lenses) F & 2F Markers
  if (!scene.hideElement && Number.isFinite(scene.focalMag)) {
    const f = scene.focalMag;
    const fSides = getFocalSides(scene.elementType);
    const markerG = el('g', { class: 'focal-markers' });
    const isConvexMirror = scene.elementType === ELEMENT_TYPES.CONVEX_MIRROR;

    if (scene.showF) {
      for (const s of fSides) {
        const fx = s * f;
        if (Math.abs(fx) <= 305) {
          if (scene.draggableFocus) {
            // Subtle dashed touch-affordance ring around draggable F marker
            markerG.appendChild(
              el('circle', {
                cx: fx,
                cy: 0,
                r: 11,
                fill: 'rgba(245, 158, 11, 0.1)',
                stroke: 'rgba(252, 211, 77, 0.58)',
                'stroke-width': 1.2,
                'stroke-dasharray': '3 2.5',
              }),
            );
          }
          markerG.appendChild(
            el('path', {
              d: `M ${fx - 5} -5 L ${fx + 5} 5 M ${fx + 5} -5 L ${fx - 5} 5`,
              stroke: isConvexMirror ? '#38bdf8' : '#f59e0b',
              'stroke-width': 2.6,
              'stroke-linecap': 'round',
            }),
          );
          if (scene.showLabels) {
            markerG.appendChild(
              textNode('F', {
                x: fx,
                y: 23,
                'text-anchor': 'middle',
                fill: isConvexMirror ? '#7dd3fc' : '#fcd34d',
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
                y: 23,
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

  // Plane mirror symmetry guide (perpendicular equal-distance dashed line + right angle)
  if (
    scene.elementType === ELEMENT_TYPES.PLANE_MIRROR &&
    !scene.objectAtInfinity &&
    !scene.hideElement &&
    scene.showImage &&
    scene.showVirtualImage &&
    scene.imageResult?.status === 'ok'
  ) {
    const symGuide = buildPlaneMirrorSymmetryGuide(
      scene.objectX,
      scene.objectY,
      scene.imageResult.imageX,
      scene.imageResult.imageY,
    );
    if (symGuide) svgEl.appendChild(symGuide);
  }

  // Ray Renderer (supports 3-color Principal Rays, parallel infinity beams, POE incident-only mode, & non-colliding arrows)
  const drawRayList = (rays, isPrincipalMode, fallbackSolid, fallbackVirtual, arrowOpacity = 1) => {
    const rg = el('g', { class: 'ray-layer' });
    const arrowG = el('g', { class: 'ray-arrows', opacity: arrowOpacity });
    const isPlane = scene.elementType === ELEMENT_TYPES.PLANE_MIRROR;
    const hideOutgoing = Boolean(scene.hideOutgoingRays);

    for (const r of rays) {
      const palette =
        isPrincipalMode && PRINCIPAL_RAY_COLORS[r.kind]
          ? PRINCIPAL_RAY_COLORS[r.kind]
          : { solid: fallbackSolid, virtual: fallbackVirtual };

      const [p0, p1] = r.incident;
      const [q0, q1] = r.outgoing;
      // P1-3: Principal rays ALWAYS draw crisp full-opacity solid lines (extended mirror plane carries the dashed visual cue)
      const isOut = Boolean(r.outsideAperture) && !isPrincipalMode;
      const baseWidth = rays.length > 5 ? 1.45 : isOut ? 1.55 : 2.25;
      const lineOpacity = rays.length > 5 ? 0.72 : isOut ? 0.44 : 0.95;
      const dash = isOut ? '5 4' : null;

      rg.appendChild(
        el('line', {
          x1: p0.x,
          y1: -p0.y,
          x2: p1.x,
          y2: -p1.y,
          stroke: palette.solid,
          'stroke-width': baseWidth,
          'stroke-dasharray': dash,
          opacity: lineOpacity.toFixed(2),
        }),
      );

      if (!hideOutgoing) {
        rg.appendChild(
          el('line', {
            x1: q0.x,
            y1: -q0.y,
            x2: q1.x,
            y2: -q1.y,
            stroke: palette.solid,
            'stroke-width': baseWidth,
            'stroke-dasharray': dash,
            opacity: lineOpacity.toFixed(2),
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
              stroke: palette.virtual,
              'stroke-width': rays.length > 5 ? 1.15 : 1.75,
              'stroke-dasharray': '5 4',
              opacity: isOut ? '0.45' : '0.82',
            }),
          );
        }
      }

      // Collinear direction arrows on top of rays
      const arrowSize = rays.length > 5 ? 4.1 : 5.3;
      const aOpacity = isOut ? 0.55 : 1;
      const isPlaneNormal = isPlane && (r.kind === 'parallel' || r.kind === 'parallel-beam');

      let tInc = isPlaneNormal ? 0.42 : 0.52;
      let tOut = r.blockedByScreen ? 0.52 : 0.28;
      if (r.kind === 'parallel-beam') {
        tInc = isPlane ? 0.35 : 0.48;
        tOut = isPlane ? 0.25 : r.blockedByScreen ? 0.52 : 0.34;
      } else if (isPlaneNormal) {
        // Place reflected left-pointing arrow cleanly LEFT of the object so it never collides with incident arrow
        const outLen = Math.hypot(q1.x - q0.x, q1.y - q0.y);
        tOut = outLen > 1 ? clamp((Math.abs(p0.x) + 42) / outLen, 0.2, 0.85) : 0.72;
      }

      const a1 = buildRayArrow(p0, p1, tInc, palette.solid, arrowSize, aOpacity);
      if (a1) arrowG.appendChild(a1);
      if (!hideOutgoing) {
        const a2 = buildRayArrow(q0, q1, tOut, palette.solid, arrowSize, aOpacity);
        if (a2) arrowG.appendChild(a2);
      }
    }
    svgEl.appendChild(rg);
    svgEl.appendChild(arrowG);
  };

  if (scene.showRays && scene.rays && scene.rays.length > 0) {
    drawRayList(scene.rays, !scene.objectAtInfinity && scene.rayMode === 'principal', '#fde047', '#38bdf8', 1);
  }
  if (
    !scene.objectAtInfinity &&
    scene.showRays &&
    scene.secondPointEnabled &&
    scene.secondRays &&
    scene.secondRays.length > 0
  ) {
    drawRayList(scene.secondRays, false, '#22d3ee', '#a5f3fc', 0.9);
  }

  // Primary Object (hidden when object is at infinity — parallel beam comes from left)
  if (!scene.objectAtInfinity) {
    svgEl.appendChild(
      buildObjectGraphic({
        kind: scene.objectKind,
        x: scene.objectX,
        heightY: scene.objectY,
        isImage: false,
        isVirtual: false,
        flipX: false,
        opacity: 1,
        showDragAffordance: Boolean(scene.draggableObject),
        showHeightHandle: Boolean(scene.draggableHeight),
      }),
    );
  }

  // Second Point (draggable cyan-emerald dot + its image dot; finite-object mode only)
  if (scene.secondPointEnabled && !scene.objectAtInfinity) {
    svgEl.appendChild(
      el('circle', {
        cx: scene.secondPointX,
        cy: -scene.secondPointY,
        r: 10.5,
        fill: 'rgba(34, 211, 238, 0.14)',
        stroke: 'rgba(103, 232, 249, 0.65)',
        'stroke-width': 1.2,
        'stroke-dasharray': '3 2.5',
      }),
    );
    svgEl.appendChild(
      el('circle', {
        cx: scene.secondPointX,
        cy: -scene.secondPointY,
        r: 6,
        fill: '#06b6d4',
        stroke: '#ecfeff',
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
          fill: scene.secondImageResult.imageType === 'real' ? '#22d3ee' : '#a5f3fc',
          stroke: '#083344',
          'stroke-width': 1.5,
          opacity: scene.secondImageResult.imageType === 'real' ? '0.95' : '0.6',
        }),
      );
    }
  }

  // Resulting Image (v2.2.1: real images ALWAYS rotate 180° [flipX=true]; virtual images flip in mirrors only)
  if (scene.showImage && scene.imageResult && scene.imageResult.status === 'ok') {
    const img = scene.imageResult;
    const shouldRenderImg = img.imageType === 'real' || scene.showVirtualImage;
    const withinRenderSpan = Math.abs(img.imageX) <= 345;
    const flipImgX = shouldFlipImageX(scene.elementType, img.imageType);

    if (shouldRenderImg && withinRenderSpan) {
      if (img.isInfinity) {
        // v2.3: Bright focal spot (real converging) or crisp cyan dashed virtual focal point (diverging)
        if (img.imageType === 'real') {
          const spotG = el('g', { class: 'infinity-real-focus-spot' });
          spotG.appendChild(el('circle', { cx: img.imageX, cy: 0, r: 16, fill: 'url(#lampGlow)' }));
          spotG.appendChild(
            el('circle', {
              cx: img.imageX,
              cy: 0,
              r: 6.8,
              fill: '#fef08a',
              stroke: '#f59e0b',
              'stroke-width': 1.8,
            }),
          );
          spotG.appendChild(el('circle', { cx: img.imageX, cy: 0, r: 3.2, fill: '#ffffff' }));
          svgEl.appendChild(spotG);
        } else {
          const vSpotG = el('g', { class: 'infinity-virtual-focus-spot' });
          vSpotG.appendChild(
            el('circle', {
              cx: img.imageX,
              cy: 0,
              r: 10.5,
              fill: 'rgba(56, 189, 248, 0.16)',
              stroke: '#38bdf8',
              'stroke-width': 1.4,
              'stroke-dasharray': '3 2.5',
            }),
          );
          vSpotG.appendChild(
            el('circle', {
              cx: img.imageX,
              cy: 0,
              r: 4.5,
              fill: '#7dd3fc',
              stroke: '#0f172a',
              'stroke-width': 1.2,
            }),
          );
          svgEl.appendChild(vSpotG);
        }
      } else if (scene.objectKind === 'lamp') {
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
            flipX: flipImgX,
            opacity: imgOpacity,
          }),
        );
      }
    } else if (shouldRenderImg && !withinRenderSpan && scene.showLabels) {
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
        showSpot: scene.showImage,
      }),
    );
  }

  // Labels layer
  if (scene.showLabels) {
    const labelG = el('g', { class: 'labels-layer' });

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

    // P2-1: Anti-overlap object label (or clean parallel-beam indicator when object is at infinity)
    if (scene.objectAtInfinity) {
      const isPortrait = svgEl.dataset.portrait === '1';
      const beamTopY = -clamp(scene.diameter * 0.44 + 18, 48, 88);
      labelG.appendChild(
        textNode(isPortrait ? '平行光（物於 ∞）' : '平行主軸光（物於 ∞）', {
          x: isPortrait ? -142 : -200,
          y: beamTopY,
          'text-anchor': 'middle',
          fill: '#fef08a',
          'font-size': 11.8,
          'font-weight': 700,
          class: 'svg-label',
        }),
      );
    } else {
      let objLabelY = scene.objectY >= 0 ? 27 : -18;
      let objLabelX = clamp(scene.objectX, -290, 290);
      if (!scene.hideElement && Number.isFinite(scene.focalMag) && scene.objectY >= 0) {
        const fSides = getFocalSides(scene.elementType);
        const nearF =
          scene.showF && fSides.some((s) => Math.abs(scene.objectX - s * scene.focalMag) < 26);
        const near2F =
          scene.show2F && fSides.some((s) => Math.abs(scene.objectX - s * 2 * scene.focalMag) < 24);
        if (nearF || near2F) {
          objLabelY = 42;
        }
      }
      labelG.appendChild(
        textNode(scene.objectKind === 'lamp' ? '光源' : '物體', {
          x: objLabelX,
          y: objLabelY,
          'text-anchor': 'middle',
          fill: '#fef08a',
          'font-size': 12.5,
          'font-weight': 700,
          class: 'svg-label',
        }),
      );
    }

    if (
      scene.showImage &&
      scene.imageResult &&
      scene.imageResult.status === 'ok' &&
      (scene.imageResult.imageType === 'real' || scene.showVirtualImage) &&
      Math.abs(scene.imageResult.imageX) <= 300
    ) {
      const img = scene.imageResult;
      if (img.isInfinity) {
        const focusTag = img.imageType === 'real' ? '實像亮點' : '點虛像';
        labelG.appendChild(
          textNode(focusTag, {
            x: clamp(img.imageX, -270, 270),
            y: -22,
            'text-anchor': 'middle',
            fill: img.imageType === 'real' ? '#fde047' : '#7dd3fc',
            'font-size': 12,
            'font-weight': 800,
            class: 'svg-label',
          }),
        );
      } else {
        const imgTag = img.imageType === 'real' ? '實像' : '虛像';
        // P2-1: ALWAYS place image label on the SAME side of the optical axis as the image itself!
        // Inverted image (img.imageY < 0, drawn below axis) -> label BELOW image tip (positive svgY)
        // Upright image (img.imageY >= 0, drawn above axis) -> label ABOVE image tip (negative svgY)
        let imgLabelX = clamp(img.imageX, -286, 286);
        let imgLabelY;
        if (img.imageY < 0) {
          imgLabelY = clamp(-img.imageY + 18, 28, 154);
        } else {
          imgLabelY = -clamp(img.imageY + 14, 24, 148);
        }

        // Avoid overlapping object graphic / flame (e.g. Concave Lens virtual image close to object)
        const nearObjX = Math.abs(img.imageX - scene.objectX) < 42;
        if (nearObjX && img.imageY >= 0 && scene.objectY >= 0) {
          // Place virtual image label cleanly to the right (toward lens) or below axis away from object body
          if (img.imageX > scene.objectX) {
            imgLabelX = clamp(img.imageX + 18, -280, -14);
          } else {
            imgLabelX = clamp(img.imageX - 18, -286, 280);
          }
        }

        labelG.appendChild(
          textNode(imgTag, {
            x: imgLabelX,
            y: imgLabelY,
            'text-anchor': 'middle',
            fill: img.imageType === 'real' ? '#fde047' : '#7dd3fc',
            'font-size': 12.5,
            'font-weight': 700,
            class: 'svg-label',
          }),
        );
      }
    } else if (scene.showImage && scene.imageResult && scene.imageResult.status === 'no-image') {
      const noImgText = scene.imageResult.isInfinity ? '平行反射（不聚光）' : '平行光不成像';
      labelG.appendChild(
        textNode(noImgText, {
          x: scene.imageResult.realSide * 165,
          y: -124,
          'text-anchor': 'middle',
          fill: scene.imageResult.isInfinity ? '#bae6fd' : '#fca5a5',
          'font-size': 13,
          'font-weight': 800,
          class: 'svg-label',
        }),
      );
    }

    if (scene.snappedLabel) {
      labelG.appendChild(
        textNode(`已吸附至 ${scene.snappedLabel}`, {
          x: clamp(scene.objectX, -260, 260),
          y: -clamp(Math.abs(scene.objectY) + 28, 46, 146),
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

  // POE Classroom Questioning overlay badge when answers/rays are intentionally hidden
  if (scene.poeHidden) {
    const poeG = el('g', { class: 'poe-stage-badge' });
    poeG.appendChild(
      el('rect', {
        x: 112,
        y: -152,
        width: 194,
        height: 28,
        rx: 14,
        fill: 'rgba(251, 191, 36, 0.16)',
        stroke: 'rgba(251, 191, 36, 0.65)',
        'stroke-width': 1.3,
      }),
    );
    poeG.appendChild(
      textNode(scene.objectAtInfinity ? '課堂提問中：出射光與聚光已隱藏' : '課堂提問中：光路與成像已隱藏', {
        x: 209,
        y: -134,
        'text-anchor': 'middle',
        fill: '#fde68a',
        'font-size': 11.5,
        'font-weight': 700,
      }),
    );
    svgEl.appendChild(poeG);
  }

  // Draggable Rulers & Shared Rotatable Straightedge on top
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
  if (scene.showStraightedge && scene.straightedge) {
    svgEl.appendChild(svgRotatableStraightedge(scene.straightedge));
  }
}
