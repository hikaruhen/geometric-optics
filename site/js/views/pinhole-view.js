/**
 * Unit A: 3D Perspective Pinhole Camera Imaging (針孔成像 v2.1) interactive view & reusable SVG renderer.
 * Renders a true axonometric 3D optical bench using pure project3D(x, y, z):
 *   - 3D Object Plane (F-letter / Candle / Arrow) with 4 color-coded corner markers
 *   - 4 high-contrast 3D straight rays per hole:
 *       Yellow (#fde047): Top -> Bottom
 *       Orange (#fb923c): Bottom -> Top
 *       Cyan   (#38bdf8): Left (-z) -> Right (+z)
 *       Pink   (#f472b6): Right (+z) -> Left (-z)
 *   - 3D Extruded Pinhole Board with perspective aperture cutout(s) (Circle / Triangle / Square, Single / Double)
 *   - 3D Semi-Transparent Screen showing perspective inverted & L/R-reversed real image (with blur / hole-spot degradation)
 *   - Safe right-side compact 2D Front Preview inset (never overlaps 3D screen)
 */

import { clamp } from '../physics/optics.js';
import {
  HOLE_SHAPES,
  PINHOLE_LIMITS,
  PINHOLE_RAY_META,
  PROJECT_3D_SCALE_X,
  computePinholeState,
  project3D,
} from '../physics/pinhole.js';
import {
  svgBenchGrid,
  svgEl,
  svgHorizontalDragPill,
  svgPoeBadge,
  svgRayArrow,
  svgRuler,
  svgText,
} from '../ui/svg-utils.js';

function pSvg(x, y, z = 0) {
  const pt = project3D(x, y, z);
  return { x: pt.x, y: -pt.y };
}

function polyStr(pts) {
  return pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
}

function planeCornersSvg(x, yMin, yMax, zMin, zMax) {
  return [
    pSvg(x, yMax, zMin),
    pSvg(x, yMax, zMax),
    pSvg(x, yMin, zMax),
    pSvg(x, yMin, zMin),
  ];
}

export function renderPinholeRayLegend(legendEl, visible) {
  if (!visible) {
    legendEl.hidden = true;
    return;
  }
  legendEl.hidden = false;
  legendEl.innerHTML = `
    <span class="ray-legend-item"><span class="ray-swatch" style="background:${PINHOLE_RAY_META.top.color}"></span>${PINHOLE_RAY_META.top.label}</span>
    <span class="ray-legend-item"><span class="ray-swatch" style="background:${PINHOLE_RAY_META.bottom.color}"></span>${PINHOLE_RAY_META.bottom.label}</span>
    <span class="ray-legend-item"><span class="ray-swatch" style="background:${PINHOLE_RAY_META.left.color}"></span>${PINHOLE_RAY_META.left.label}</span>
    <span class="ray-legend-item"><span class="ray-swatch" style="background:${PINHOLE_RAY_META.right.color}"></span>${PINHOLE_RAY_META.right.label}</span>
  `;
}

/**
 * Draw 3D projected object OR inverted/L-R-reversed 3D projected image in plane x = planeX.
 * Flip sign: invert = false for object, invert = true for image (y -> centerY - y, z -> -z).
 */
function draw3DObjectShape({ kind, planeX, centerY, halfH, halfW, invert = false, opacity = 1 }) {
  const g = svgEl('g', { opacity: opacity.toFixed(2) });
  const s = invert ? -1 : 1;
  const pt = (localY, localZ) => pSvg(planeX, centerY + s * localY, s * localZ);

  if (kind === 'f-letter') {
    // Asymmetric 3D 'F': vertical spine on left (-z), arms pointing right (+z)
    const zSpine = -halfW * 0.62;
    const zTopEnd = halfW * 0.82;
    const zMidEnd = halfW * 0.48;
    const yTop = halfH * 0.94;
    const yBot = -halfH * 0.94;
    const yMid = halfH * 0.08;

    const pBot = pt(yBot, zSpine);
    const pTop = pt(yTop, zSpine);
    const pArmTop = pt(yTop, zTopEnd);
    const pMidBase = pt(yMid, zSpine);
    const pMidEnd = pt(yMid, zMidEnd);

    const strokeW = clamp(halfH * 0.22, 4, 7.5);
    g.appendChild(
      svgEl('path', {
        d: `M ${pBot.x.toFixed(1)} ${pBot.y.toFixed(1)} L ${pTop.x.toFixed(1)} ${pTop.y.toFixed(1)} L ${pArmTop.x.toFixed(1)} ${pArmTop.y.toFixed(1)} M ${pMidBase.x.toFixed(1)} ${pMidBase.y.toFixed(1)} L ${pMidEnd.x.toFixed(1)} ${pMidEnd.y.toFixed(1)}`,
        fill: 'none',
        stroke: '#facc15',
        'stroke-width': strokeW.toFixed(1),
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      }),
    );
    // Distinct rose marker at upper-right arm tip for unmistakable orientation
    g.appendChild(
      svgEl('circle', {
        cx: pArmTop.x,
        cy: pArmTop.y,
        r: clamp(strokeW * 0.65, 3, 5.2),
        fill: '#f472b6',
        stroke: '#0f172a',
        'stroke-width': 0.9,
      }),
    );
    return g;
  }

  if (kind === 'candle') {
    // 3D candle body + flame + asymmetric left/right stand bars
    const zBody = halfW * 0.24;
    const yWaxTop = halfH * 0.34;
    const yBot = -halfH * 0.94;
    const bodyPoly = [
      pt(yWaxTop, -zBody),
      pt(yWaxTop, zBody),
      pt(yBot, zBody),
      pt(yBot, -zBody),
    ];
    g.appendChild(
      svgEl('polygon', {
        points: polyStr(bodyPoly),
        fill: '#f43f5e',
        stroke: '#fecdd3',
        'stroke-width': 1.2,
      }),
    );
    // Base dish showing L(-z) to R(+z) span
    const pL = pt(yBot, -halfW * 0.72);
    const pR = pt(yBot, halfW * 0.72);
    g.appendChild(
      svgEl('line', {
        x1: pL.x,
        y1: pL.y,
        x2: pR.x,
        y2: pR.y,
        stroke: '#94a3b8',
        'stroke-width': 2.6,
        'stroke-linecap': 'round',
      }),
    );
    // Flame diamond
    const fTip = pt(halfH * 0.96, 0);
    const fL = pt(halfH * 0.56, -zBody * 0.95);
    const fBase = pt(yWaxTop + 2, 0);
    const fR = pt(halfH * 0.56, zBody * 0.95);
    g.appendChild(
      svgEl('polygon', {
        points: polyStr([fTip, fR, fBase, fL]),
        fill: '#fbbf24',
        stroke: '#fef08a',
        'stroke-width': 1.1,
      }),
    );
    return g;
  }

  // 'arrow' with asymmetric horizontal cross-wing so both up-down and L-R flip are visible
  const pBot = pt(-halfH * 0.94, 0);
  const pTop = pt(halfH * 0.96, 0);
  const pHeadL = pt(halfH * 0.52, -halfW * 0.42);
  const pHeadR = pt(halfH * 0.52, halfW * 0.42);
  const pWingL = pt(0, -halfW * 0.88);
  const pWingR = pt(0, halfW * 0.88);

  g.appendChild(
    svgEl('line', {
      x1: pBot.x,
      y1: pBot.y,
      x2: pTop.x,
      y2: pTop.y,
      stroke: '#facc15',
      'stroke-width': 4.2,
      'stroke-linecap': 'round',
    }),
  );
  g.appendChild(
    svgEl('polygon', {
      points: polyStr([pTop, pHeadL, pHeadR]),
      fill: '#fde047',
    }),
  );
  g.appendChild(
    svgEl('line', {
      x1: pWingL.x,
      y1: pWingL.y,
      x2: pWingR.x,
      y2: pWingR.y,
      stroke: '#e2e8f0',
      'stroke-width': 2.6,
      'stroke-linecap': 'round',
    }),
  );
  return g;
}

/**
 * Draw 3D projected aperture shape (circle / triangle / square) in plane x = planeX.
 */
function draw3DHoleShape(planeX, centerY, radius, shape, fill = '#060b16', stroke = '#fbbf24', strokeW = 1.4) {
  const r = Math.max(2.2, radius);
  if (shape === HOLE_SHAPES.TRIANGLE) {
    const pts = [
      pSvg(planeX, centerY + r * 1.12, 0),
      pSvg(planeX, centerY - r * 0.78, -r * 0.96),
      pSvg(planeX, centerY - r * 0.78, r * 0.96),
    ];
    return svgEl('polygon', { points: polyStr(pts), fill, stroke, 'stroke-width': strokeW });
  }
  if (shape === HOLE_SHAPES.SQUARE) {
    const h = r * 0.86;
    const pts = [
      pSvg(planeX, centerY + h, -h),
      pSvg(planeX, centerY + h, h),
      pSvg(planeX, centerY - h, h),
      pSvg(planeX, centerY - h, -h),
    ];
    return svgEl('polygon', { points: polyStr(pts), fill, stroke, 'stroke-width': strokeW });
  }
  // Projected circle as 18-vertex 3D polygon
  const pts = [];
  for (let i = 0; i < 18; i += 1) {
    const a = (i / 18) * Math.PI * 2;
    pts.push(pSvg(planeX, centerY + Math.sin(a) * r, Math.cos(a) * r));
  }
  return svgEl('polygon', { points: polyStr(pts), fill, stroke, 'stroke-width': strokeW });
}

/**
 * Compact 2D front-view shape helpers for top-right preview & board badge.
 */
function draw2DHoleCutout(cx, cy, size, shape, fill = '#fde047', stroke = '#f59e0b') {
  const r = clamp(size * 0.45, 3, 24);
  if (shape === HOLE_SHAPES.TRIANGLE) {
    const pts = `${cx},${cy - r} ${cx - r * 0.92},${cy + r * 0.8} ${cx + r * 0.92},${cy + r * 0.8}`;
    return svgEl('polygon', { points: pts, fill, stroke, 'stroke-width': 1.1 });
  }
  if (shape === HOLE_SHAPES.SQUARE) {
    return svgEl('rect', {
      x: cx - r * 0.85,
      y: cy - r * 0.85,
      width: r * 1.7,
      height: r * 1.7,
      fill,
      stroke,
      'stroke-width': 1.1,
    });
  }
  return svgEl('circle', { cx, cy, r, fill, stroke, 'stroke-width': 1.1 });
}

function draw2DFrontObject(kind, cx, cy, hO, flip180 = false, opacity = 1) {
  const g = svgEl('g', {
    transform: `translate(${cx.toFixed(1)} ${cy.toFixed(1)}) scale(${flip180 ? -1 : 1} ${flip180 ? -1 : 1})`,
    opacity: opacity.toFixed(2),
  });
  const half = hO / 2;
  if (kind === 'f-letter') {
    const w = hO * 0.56;
    const sw = clamp(hO * 0.14, 3.2, 6.5);
    g.appendChild(
      svgEl('path', {
        d: `M ${-w * 0.45} ${half} L ${-w * 0.45} ${-half} L ${w * 0.55} ${-half} M ${-w * 0.45} ${-half * 0.08} L ${w * 0.32} ${-half * 0.08}`,
        fill: 'none',
        stroke: '#facc15',
        'stroke-width': sw,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      }),
    );
    g.appendChild(svgEl('circle', { cx: w * 0.55, cy: -half, r: sw * 0.58, fill: '#f472b6' }));
    return g;
  }
  if (kind === 'candle') {
    const bw = clamp(hO * 0.18, 5, 11);
    g.appendChild(svgEl('rect', { x: -bw / 2, y: -half + hO * 0.34, width: bw, height: hO * 0.64, rx: 1.5, fill: '#f43f5e' }));
    g.appendChild(svgEl('ellipse', { cx: 0, cy: -half + hO * 0.16, rx: bw * 0.55, ry: hO * 0.16, fill: '#fbbf24' }));
    return g;
  }
  g.appendChild(svgEl('line', { x1: 0, y1: half, x2: 0, y2: -half + 6, stroke: '#facc15', 'stroke-width': 3.6, 'stroke-linecap': 'round' }));
  g.appendChild(svgEl('polygon', { points: `0,${-half} -6,${-half + 9} 6,${-half + 9}`, fill: '#fde047' }));
  g.appendChild(svgEl('line', { x1: -half * 0.5, y1: 0, x2: half * 0.5, y2: 0, stroke: '#e2e8f0', 'stroke-width': 2.2 }));
  return g;
}

/**
 * Reusable pure 3D SVG renderer for Pinhole Camera (Exploration + Quiz Level 4).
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

  const blurStd = clamp((state.blurRadius - 2.5) * 0.32, 0, 8.5);
  const scrPlaneHalfH = 78;
  const scrPlaneHalfW = 48;
  const scrCorners = planeCornersSvg(state.screenX, -scrPlaneHalfH, scrPlaneHalfH, -scrPlaneHalfW, scrPlaneHalfW);

  const defs = svgEl('defs', {}, [
    svgEl('filter', { id: 'pinholeBlur', x: '-45%', y: '-45%', width: '190%', height: '190%' }, [
      svgEl('feGaussianBlur', { stdDeviation: blurStd.toFixed(2) }),
    ]),
    svgEl('clipPath', { id: 'pinhole3DScreenClip' }, [
      svgEl('polygon', { points: polyStr(scrCorners) }),
    ]),
    svgEl('clipPath', { id: 'pinhole2DInsetClip' }, [
      svgEl('rect', { x: 228, y: -92, width: 80, height: 146, rx: 7 }),
    ]),
  ]);
  svgElTarget.appendChild(defs);
  svgElTarget.appendChild(svgBenchGrid(0.18));

  // 1. 3D Optical Axis
  const axisStart = pSvg(-255, 0, 0);
  const axisEnd = pSvg(205, 0, 0);
  svgElTarget.appendChild(
    svgEl('line', {
      x1: axisStart.x,
      y1: axisStart.y,
      x2: axisEnd.x,
      y2: axisEnd.y,
      stroke: '#64748b',
      'stroke-width': 1.3,
      'stroke-dasharray': '6 5',
    }),
  );

  // 2. Optional Similar Triangles overlay (vertical + transverse)
  if (showRays && showTriangles && state.projections.length > 0) {
    const p0 = state.projections[0];
    const rTop = p0.rays.find((r) => r.kind === 'top');
    const rBot = p0.rays.find((r) => r.kind === 'bottom');
    const rLeft = p0.rays.find((r) => r.kind === 'left');
    const rRight = p0.rays.find((r) => r.kind === 'right');
    const triG = svgEl('g', { class: 'similar-triangles' });
    if (rTop && rBot) {
      triG.appendChild(
        svgEl('polygon', {
          points: `${rTop.from.x},${-rTop.from.y} ${rBot.from.x},${-rBot.from.y} ${rTop.through.x},${-rTop.through.y}`,
          fill: 'rgba(250, 204, 21, 0.12)',
          stroke: 'rgba(250, 204, 21, 0.45)',
          'stroke-width': 1,
        }),
      );
      triG.appendChild(
        svgEl('polygon', {
          points: `${rTop.through.x},${-rTop.through.y} ${rTop.to.x},${-rTop.to.y} ${rBot.to.x},${-rBot.to.y}`,
          fill: 'rgba(251, 146, 60, 0.14)',
          stroke: 'rgba(251, 146, 60, 0.48)',
          'stroke-width': 1,
        }),
      );
    }
    if (rLeft && rRight) {
      triG.appendChild(
        svgEl('polygon', {
          points: `${rLeft.from.x},${-rLeft.from.y} ${rRight.from.x},${-rRight.from.y} ${rLeft.through.x},${-rLeft.through.y}`,
          fill: 'rgba(56, 189, 248, 0.11)',
          stroke: 'rgba(56, 189, 248, 0.42)',
          'stroke-width': 1,
        }),
      );
      triG.appendChild(
        svgEl('polygon', {
          points: `${rLeft.through.x},${-rLeft.through.y} ${rLeft.to.x},${-rLeft.to.y} ${rRight.to.x},${-rRight.to.y}`,
          fill: 'rgba(244, 114, 182, 0.12)',
          stroke: 'rgba(244, 114, 182, 0.45)',
          'stroke-width': 1,
        }),
      );
    }
    svgElTarget.appendChild(triG);
  }

  // 3. 3D Object Plane Frame + 3D Object + 4 Color-Coded Source Markers
  const objPlaneHalfH = Math.max(state.objTopY + 10, 42);
  const objPlaneHalfW = state.objHalfW + 10;
  const objCorners = planeCornersSvg(state.objectX, -objPlaneHalfH, objPlaneHalfH, -objPlaneHalfW, objPlaneHalfW);
  svgElTarget.appendChild(
    svgEl('polygon', {
      points: polyStr(objCorners),
      fill: 'rgba(30, 41, 59, 0.34)',
      stroke: 'rgba(148, 163, 184, 0.45)',
      'stroke-width': 1.2,
      'stroke-dasharray': '4 3',
    }),
  );

  // Draw 3D object shape in object plane
  svgElTarget.appendChild(
    draw3DObjectShape({
      kind: state.objectKind,
      planeX: state.objectX,
      centerY: 0,
      halfH: state.objTopY,
      halfW: state.objHalfW,
      invert: false,
      opacity: 1,
    }),
  );

  // 4 color-coded endpoint dots on the 3D object (Top / Bottom / Left / Right)
  const objDots = [
    { kind: 'top', pt: pSvg(state.objectX, state.objTopY, 0), tag: '上' },
    { kind: 'bottom', pt: pSvg(state.objectX, state.objBotY, 0), tag: '下' },
    { kind: 'left', pt: pSvg(state.objectX, 0, -state.objHalfW), tag: '左' },
    { kind: 'right', pt: pSvg(state.objectX, 0, state.objHalfW), tag: '右' },
  ];
  for (const d of objDots) {
    svgElTarget.appendChild(
      svgEl('circle', {
        cx: d.pt.x,
        cy: d.pt.y,
        r: 4.2,
        fill: PINHOLE_RAY_META[d.kind].color,
        stroke: '#0b1120',
        'stroke-width': 1.2,
      }),
    );
  }

  // Object Drag Affordances & Label
  const objAxisPt = pSvg(state.objectX, 0, 0);
  const objTopPt = pSvg(state.objectX, state.objTopY, 0);
  const objBotFrameY = Math.max(...objCorners.map((c) => c.y));
  if (draggableObject) {
    svgElTarget.appendChild(svgHorizontalDragPill(objAxisPt.x, objBotFrameY + 10));
  }
  if (draggableHeight) {
    const hY = objTopPt.y - 14;
    svgElTarget.appendChild(
      svgEl('circle', {
        cx: objTopPt.x,
        cy: hY,
        r: 6,
        fill: 'rgba(56, 189, 248, 0.28)',
        stroke: '#7dd3fc',
        'stroke-width': 1.6,
      }),
    );
    svgElTarget.appendChild(
      svgEl('path', {
        d: `M ${objTopPt.x} ${hY - 3.2} L ${objTopPt.x} ${hY + 3.2} M ${objTopPt.x - 2} ${hY - 1.5} L ${objTopPt.x} ${hY - 3.6} L ${objTopPt.x + 2} ${hY - 1.5} M ${objTopPt.x - 2} ${hY + 1.5} L ${objTopPt.x} ${hY + 3.6} L ${objTopPt.x + 2} ${hY + 1.5}`,
        fill: 'none',
        stroke: '#e0f2fe',
        'stroke-width': 1.15,
      }),
    );
  }
  svgElTarget.appendChild(
    svgText('物體', {
      x: objAxisPt.x,
      y: objBotFrameY + 28,
      'text-anchor': 'middle',
      fill: '#fef08a',
      'font-size': 12,
      'font-weight': 700,
      class: 'svg-label',
    }),
  );

  // 4. Back-half of 4 Colored 3D Rays (Object -> Pinhole)
  const rayG = showRays ? svgEl('g', { class: 'ray-layer' }) : null;
  if (rayG) {
    for (const proj of state.projections) {
      for (const ray of proj.rays) {
        rayG.appendChild(
          svgEl('line', {
            x1: ray.from.x,
            y1: -ray.from.y,
            x2: ray.through.x,
            y2: -ray.through.y,
            stroke: ray.color,
            'stroke-width': 1.9,
            opacity: '0.92',
          }),
        );
        const a1 = svgRayArrow(ray.from, ray.through, 0.54, ray.color, 4.6);
        if (a1) rayG.appendChild(a1);
      }
    }
    svgElTarget.appendChild(rayG);
  }

  // 5. 3D Extruded Pinhole Board (front face + 3D top/right bevel + real 3D perspective aperture cutout)
  const boardHalfH = 76;
  const boardHalfW = 46;
  const thick = 7;
  const bFront = planeCornersSvg(state.pinholeX - thick / 2, -boardHalfH, boardHalfH, -boardHalfW, boardHalfW);
  const bBack = planeCornersSvg(state.pinholeX + thick / 2, -boardHalfH, boardHalfH, -boardHalfW, boardHalfW);
  const boardG = svgEl('g', { class: 'pinhole-board' });

  // Top bevel & right bevel for clear 3D slab depth
  boardG.appendChild(
    svgEl('polygon', {
      points: polyStr([bFront[0], bFront[1], bBack[1], bBack[0]]),
      fill: '#475569',
      stroke: '#94a3b8',
      'stroke-width': 1.1,
    }),
  );
  boardG.appendChild(
    svgEl('polygon', {
      points: polyStr([bFront[1], bFront[2], bBack[2], bBack[1]]),
      fill: '#1e293b',
      stroke: '#64748b',
      'stroke-width': 1.1,
    }),
  );
  // Main board face
  boardG.appendChild(
    svgEl('polygon', {
      points: polyStr(bBack),
      fill: 'rgba(51, 65, 85, 0.86)',
      stroke: '#cbd5e1',
      'stroke-width': 1.5,
    }),
  );
  // 3D aperture cutout(s)
  for (const hy of state.holeYs) {
    const visR = clamp(state.apertureD * 0.44, 3.2, 22);
    boardG.appendChild(draw3DHoleShape(state.pinholeX + thick / 2, hy, visR, state.holeShape));
  }
  // Tiny 2D hole-shape badge above the board top center
  const boardTopPt = pSvg(state.pinholeX, boardHalfH, 0);
  const boardAxisPt = pSvg(state.pinholeX, 0, 0);
  const boardBotY = Math.max(...bBack.map((c) => c.y));
  boardG.appendChild(svgEl('circle', { cx: boardTopPt.x, cy: boardTopPt.y - 18, r: 12, fill: '#1e293b', stroke: '#64748b', 'stroke-width': 1.2 }));
  boardG.appendChild(draw2DHoleCutout(boardTopPt.x, boardTopPt.y - 18, Math.min(state.apertureD + 6, 16), state.holeShape));
  if (draggablePinhole) {
    boardG.appendChild(svgHorizontalDragPill(boardAxisPt.x, boardBotY + 10));
  }
  boardG.appendChild(
    svgText('針孔板', {
      x: boardAxisPt.x,
      y: boardBotY + 28,
      'text-anchor': 'middle',
      fill: '#bae6fd',
      'font-size': 12,
      'font-weight': 700,
      class: 'svg-label',
    }),
  );
  svgElTarget.appendChild(boardG);

  // 6. Front-half of 4 Colored 3D Rays (Pinhole -> 3D Screen)
  if (showRays) {
    const rayFrontG = svgEl('g', { class: 'ray-layer-front' });
    for (const proj of state.projections) {
      for (const ray of proj.rays) {
        rayFrontG.appendChild(
          svgEl('line', {
            x1: ray.through.x,
            y1: -ray.through.y,
            x2: ray.to.x,
            y2: -ray.to.y,
            stroke: ray.color,
            'stroke-width': 2.0,
            opacity: '0.94',
          }),
        );
        const a2 = svgRayArrow(ray.through, ray.to, 0.56, ray.color, 4.6);
        if (a2) rayFrontG.appendChild(a2);
      }
    }
    svgElTarget.appendChild(rayFrontG);
  }

  // 7. 3D Semi-Transparent Projection Screen + Direct 3D Inverted & L/R-Flipped Real Image
  const scrG = svgEl('g', { class: 'pinhole-screen' });
  scrG.appendChild(
    svgEl('polygon', {
      points: polyStr(scrCorners),
      fill: 'rgba(15, 23, 42, 0.72)',
      stroke: '#e2e8f0',
      'stroke-width': 1.9,
    }),
  );
  scrG.appendChild(
    svgEl('polygon', {
      points: polyStr(scrCorners),
      fill: 'rgba(226, 232, 240, 0.08)',
      stroke: 'none',
    }),
  );

  if (showImage) {
    const clipped3D = svgEl('g', { 'clip-path': 'url(#pinhole3DScreenClip)' });
    // P2-3: Boost 3D screen projected image brightness & contrast so it glows vividly on the translucent screen
    const screenImgOpacity = clamp(state.brightness * 1.32, 0.72, 1.0);
    for (const proj of state.projections) {
      if (state.clarityCode === 'hole-spot') {
        const spotG = svgEl('g', {
          filter: 'url(#pinholeBlur)',
          opacity: screenImgOpacity.toFixed(2),
        });
        spotG.appendChild(
          draw3DHoleShape(
            state.screenX,
            proj.imgCenterY,
            clamp(state.apertureD * 0.65, 14, 34),
            state.holeShape,
            '#fef08a',
            '#fbbf24',
            1.4,
          ),
        );
        clipped3D.appendChild(spotG);
      } else {
        const imgWrap = svgEl('g', {
          filter: blurStd > 0.35 ? 'url(#pinholeBlur)' : null,
          style: blurStd <= 0.35 ? 'filter: drop-shadow(0 0 3.5px rgba(254, 240, 138, 0.78));' : null,
        });
        imgWrap.appendChild(
          draw3DObjectShape({
            kind: state.objectKind,
            planeX: state.screenX,
            centerY: proj.imgCenterY,
            halfH: clamp(state.imageHeight / 2, 10, 74),
            halfW: clamp(proj.imgHalfW, 8, 44),
            invert: true,
            opacity: screenImgOpacity,
          }),
        );
        clipped3D.appendChild(imgWrap);
      }
    }
    scrG.appendChild(clipped3D);

    // 4 matching colored endpoint dots on the 3D screen (for primary projection)
    if (showRays && state.projections.length > 0) {
      for (const ray of state.projections[0].rays) {
        scrG.appendChild(
          svgEl('circle', {
            cx: ray.to.x,
            cy: -ray.to.y,
            r: 4.0,
            fill: ray.color,
            stroke: '#0b1120',
            'stroke-width': 1.1,
          }),
        );
      }
    }
  } else {
    const scMid = pSvg(state.screenX, 0, 0);
    scrG.appendChild(
      svgText('?', {
        x: scMid.x,
        y: scMid.y + 10,
        'text-anchor': 'middle',
        fill: '#fde68a',
        'font-size': 28,
        'font-weight': 800,
      }),
    );
  }

  const scrAxisPt = pSvg(state.screenX, 0, 0);
  const scrBotY = Math.max(...scrCorners.map((c) => c.y));
  if (draggableScreen) {
    scrG.appendChild(svgHorizontalDragPill(scrAxisPt.x, scrBotY + 10));
  }
  scrG.appendChild(
    svgText('紙屏(3D)', {
      x: scrAxisPt.x,
      y: scrBotY + 28,
      'text-anchor': 'middle',
      fill: '#86efac',
      'font-size': 12,
      'font-weight': 700,
      class: 'svg-label',
    }),
  );
  svgElTarget.appendChild(scrG);

  // 8. Safe Right-Side Compact 2D Front Preview Inset (x: 226..310, zero overlap with 3D screen)
  const insetG = svgEl('g', { class: 'pinhole-front-inset' });
  insetG.appendChild(
    svgEl('rect', {
      x: 226,
      y: -94,
      width: 84,
      height: 150,
      rx: 8,
      fill: '#050814',
      stroke: '#64748b',
      'stroke-width': 1.5,
    }),
  );
  insetG.appendChild(
    svgText('紙屏正視(2D)', {
      x: 268,
      y: -102,
      'text-anchor': 'middle',
      fill: '#cbd5e1',
      'font-size': 10.5,
      'font-weight': 700,
      class: 'svg-label',
    }),
  );

  const insetMidY = -19;
  if (showImage) {
    const clipped2D = svgEl('g', { 'clip-path': 'url(#pinhole2DInsetClip)' });
    for (const proj of state.projections) {
      const cy2D = insetMidY - proj.imgCenterY * 0.58;
      if (state.clarityCode === 'hole-spot') {
        const spot = svgEl('g', {
          filter: 'url(#pinholeBlur)',
          opacity: state.brightness.toFixed(2),
        });
        spot.appendChild(draw2DHoleCutout(268, cy2D, clamp(state.apertureD * 0.95, 18, 42), state.holeShape));
        clipped2D.appendChild(spot);
      } else {
        const img2D = svgEl('g', {
          filter: blurStd > 0.35 ? 'url(#pinholeBlur)' : null,
        });
        img2D.appendChild(
          draw2DFrontObject(
            state.objectKind,
            268,
            cy2D,
            clamp(state.imageHeight * 0.72, 14, 108),
            true,
            state.brightness,
          ),
        );
        clipped2D.appendChild(img2D);
      }
    }
    insetG.appendChild(clipped2D);
  } else {
    insetG.appendChild(
      svgText('?', {
        x: 268,
        y: insetMidY + 10,
        'text-anchor': 'middle',
        fill: '#fde68a',
        'font-size': 26,
        'font-weight': 800,
      }),
    );
  }
  svgElTarget.appendChild(insetG);

  // 9. Distance annotations u & v cleanly along upper bench
  const dimY = -132;
  svgElTarget.appendChild(
    svgText(`u = ${Math.round(state.u)}cm`, {
      x: (objAxisPt.x + boardAxisPt.x) / 2,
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
      x: (boardAxisPt.x + scrAxisPt.x) / 2,
      y: dimY,
      'text-anchor': 'middle',
      fill: '#86efac',
      'font-size': 11.5,
      'font-weight': 700,
      class: 'svg-label',
    }),
  );

  if (poeHidden) {
    svgElTarget.appendChild(svgPoeBadge('課堂提問中：3D 四色光路與成像已隱藏'));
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
    const obj2D = project3D(state.objectX, 0, 0);
    const board2D = project3D(state.pinholeX, 0, 0);
    const scr2D = project3D(state.screenX, 0, 0);

    const targets = [
      // 1. Object horizontal base drag (0px overlap with top height handle)
      {
        id: 'pinhole-object',
        wx: obj2D.x - 26,
        wy: state.objTopY,
        wWidth: 52,
        wHeight: Math.max(44, state.objectHeight + 16),
        alignY: 'top-at-wy',
        offsetPxY: 4,
        minWidthPx: 48,
        minHeightPx: 46,
        zIndex: 4,
        cursor: 'ew-resize',
        label: '左右拖曳物體改變物距 u',
        enabled: true,
        getSnapshot: () => ({ objectX: cfg.objectX }),
        onDrag: (_w, d, snap) => {
          const nextX = clamp(
            Math.round(snap.objectX + d.dx / PROJECT_3D_SCALE_X),
            PINHOLE_LIMITS.objectX.min,
            cfg.pinholeX - PINHOLE_LIMITS.minGap,
          );
          store.updateBench('pinhole', { objectX: nextX });
        },
        onCancel: (snap) => snap && store.updateBench('pinhole', snap),
        onNudge: (dx) => {
          const nextX = clamp(
            Math.round(cfg.objectX + dx),
            PINHOLE_LIMITS.objectX.min,
            cfg.pinholeX - PINHOLE_LIMITS.minGap,
          );
          store.updateBench('pinhole', { objectX: nextX });
        },
      },
      // 2. Top height handle (vertical only, 0px overlap with object body!)
      {
        id: 'pinhole-object-height',
        wx: obj2D.x - 20,
        wy: state.objTopY,
        wWidth: 40,
        wHeight: 24,
        alignY: 'bottom-at-wy',
        offsetPxY: 0,
        minWidthPx: 46,
        minHeightPx: 46,
        zIndex: 6,
        cursor: 'ns-resize',
        label: '上下拖曳調整物體高度',
        enabled: true,
        getSnapshot: () => ({ objectHeight: cfg.objectHeight }),
        onDrag: (_w, d, snap) => {
          const nextH = clamp(
            Math.round(snap.objectHeight + d.dy * 1.8),
            PINHOLE_LIMITS.objectHeight.min,
            PINHOLE_LIMITS.objectHeight.max,
          );
          store.updateBench('pinhole', { objectHeight: nextH });
        },
        onCancel: (snap) => snap && store.updateBench('pinhole', snap),
        onNudge: (_dx, dy) => {
          const nextH = clamp(
            Math.round(cfg.objectHeight + dy * 2),
            PINHOLE_LIMITS.objectHeight.min,
            PINHOLE_LIMITS.objectHeight.max,
          );
          store.updateBench('pinhole', { objectHeight: nextH });
        },
      },
      // 3. Pinhole board horizontal drag
      {
        id: 'pinhole-board',
        wx: board2D.x - 24,
        wy: 82,
        wWidth: 48,
        wHeight: 168,
        zIndex: 5,
        cursor: 'ew-resize',
        label: '左右拖曳針孔板',
        enabled: true,
        getSnapshot: () => ({ pinholeX: cfg.pinholeX }),
        onDrag: (_w, d, snap) => {
          const nextX = clamp(
            Math.round(snap.pinholeX + d.dx / PROJECT_3D_SCALE_X),
            cfg.objectX + PINHOLE_LIMITS.minGap,
            cfg.screenX - PINHOLE_LIMITS.minGap,
          );
          store.updateBench('pinhole', { pinholeX: nextX });
        },
        onCancel: (snap) => snap && store.updateBench('pinhole', snap),
        onNudge: (dx) => {
          const nextX = clamp(
            Math.round(cfg.pinholeX + dx),
            cfg.objectX + PINHOLE_LIMITS.minGap,
            cfg.screenX - PINHOLE_LIMITS.minGap,
          );
          store.updateBench('pinhole', { pinholeX: nextX });
        },
      },
      // 4. 3D Screen horizontal drag
      {
        id: 'pinhole-screen',
        wx: scr2D.x - 24,
        wy: 84,
        wWidth: 48,
        wHeight: 172,
        zIndex: 5,
        cursor: 'ew-resize',
        label: '左右拖曳紙屏改變像距 v',
        enabled: true,
        getSnapshot: () => ({ screenX: cfg.screenX }),
        onDrag: (_w, d, snap) => {
          const nextX = clamp(
            Math.round(snap.screenX + d.dx / PROJECT_3D_SCALE_X),
            cfg.pinholeX + PINHOLE_LIMITS.minGap,
            PINHOLE_LIMITS.screenX.max,
          );
          store.updateBench('pinhole', { screenX: nextX });
        },
        onCancel: (snap) => snap && store.updateBench('pinhole', snap),
        onNudge: (dx) => {
          const nextX = clamp(
            Math.round(cfg.screenX + dx),
            cfg.pinholeX + PINHOLE_LIMITS.minGap,
            PINHOLE_LIMITS.screenX.max,
          );
          store.updateBench('pinhole', { screenX: nextX });
        },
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
            hRulerPos: { x: clamp(snap.hRulerPos.x + d.dx, -315, 220), y: clamp(snap.hRulerPos.y + d.dy, -130, 155) },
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
            vRulerPos: { x: clamp(snap.vRulerPos.x + d.dx, -305, 305), y: clamp(snap.vRulerPos.y + d.dy, -100, 100) },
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

    quickJumpEl.hidden = true;
    lampBadgeEl.hidden = true;
    renderPinholeRayLegend(rayLegendEl, !poeHidden);

    cardImgPosEl.classList.toggle('is-masked', poeHidden);
    cardImgPropEl.classList.toggle('is-masked', poeHidden);
    btnToggleInfo.classList.toggle('is-poe-active', poeHidden);
    btnToggleInfo.textContent = poeHidden ? '👁 揭曉' : '👁 提問';
    btnToggleInfo.setAttribute('aria-pressed', String(poeHidden));

    infoObjPosEl.textContent = '物距 u';
    infoObjNumEl.textContent = `${Math.round(state.u)}cm`;

    if (poeHidden) {
      infoImgPosEl.textContent = '像距 v';
      infoImgNumEl.textContent = `${Math.round(state.v)}cm`;
      infoImgPropEl.textContent = '提問中：點揭曉';
      infoImgMagEl.textContent = '—';
    } else {
      infoImgPosEl.textContent = '像距 v';
      infoImgNumEl.textContent = `${Math.round(state.v)}cm`;
      infoImgPropEl.textContent = state.propertyShort;
      infoImgMagEl.textContent = `${state.magnification.toFixed(2)}×`;
    }

    for (const b of extraDockEl.querySelectorAll('[data-pin-obj]')) {
      b.classList.toggle('is-active', b.dataset.pinObj === cfg.objectKind);
    }
    for (const b of extraDockEl.querySelectorAll('[data-hole-mode]')) {
      b.classList.toggle('is-active', b.dataset.holeMode === cfg.holeMode);
    }
    const apSlider = extraDockEl.querySelector('#pin-aperture-slider');
    apSlider.value = String(cfg.apertureD);
    extraDockEl.querySelector('#pin-aperture-val').textContent = `${cfg.apertureD}cm`;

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
