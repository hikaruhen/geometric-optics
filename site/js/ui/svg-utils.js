/**
 * Shared pure SVG DOM helpers for all optics exploration & quiz renderers.
 * World coordinates: x right, +y UP -> SVG coordinates: svgX = x, svgY = -y.
 */

import { clamp } from '../physics/optics.js';
import {
  STRAIGHTEDGE_HANDLE_OFFSET,
  STRAIGHTEDGE_LENGTH,
  STRAIGHTEDGE_WIDTH,
  clampStraightedgeCenter,
  computeStraightedgeGeometry,
  computeStraightedgeRotatedAngle,
  formatStraightedgeAngle,
  normalizeAngleDeg,
} from '../physics/straightedge.js';

export const SVG_NS = 'http://www.w3.org/2000/svg';

export function svgEl(tag, attrs = {}, children = []) {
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

export function svgText(text, attrs = {}) {
  const node = svgEl('text', attrs);
  node.textContent = text;
  return node;
}

/**
 * Draw collinear arrowhead along segment p1 -> p2 at fractional position t.
 */
export function svgRayArrow(p1, p2, t, color, size = 5.2, opacity = 1) {
  const x1 = p1.x;
  const y1 = -p1.y;
  const x2 = p2.x;
  const y2 = -p2.y;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 16) return null;

  const ct = clamp(t, 0.1, 0.9);
  const cx = x1 + dx * ct;
  const cy = y1 + dy * ct;
  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
  return svgEl('path', {
    d: `M ${-size} ${-size * 0.62} L ${size * 0.72} 0 L ${-size} ${size * 0.62} Z`,
    fill: color,
    opacity: opacity.toFixed(2),
    transform: `translate(${cx.toFixed(2)} ${cy.toFixed(2)}) rotate(${angleDeg.toFixed(2)})`,
  });
}

/**
 * Standard subtle dark bench reference grid.
 */
export function svgBenchGrid(opacity = 0.2) {
  const g = svgEl('g', { class: 'bench-grid', opacity: String(opacity) });
  for (let gx = -280; gx <= 280; gx += 40) {
    g.appendChild(
      svgEl('line', {
        x1: gx,
        y1: -165,
        x2: gx,
        y2: 165,
        stroke: gx === 0 ? '#475569' : '#334155',
        'stroke-width': gx === 0 ? 1.1 : 0.7,
      }),
    );
  }
  for (let gy = -120; gy <= 120; gy += 40) {
    g.appendChild(
      svgEl('line', {
        x1: -320,
        y1: gy,
        x2: 320,
        y2: gy,
        stroke: '#334155',
        'stroke-width': 0.7,
      }),
    );
  }
  return g;
}

/**
 * Subtle amber horizontal drag pill (< >) centered at (x, svgY).
 */
export function svgHorizontalDragPill(x, svgY) {
  const g = svgEl('g', { class: 'drag-affordance' });
  g.appendChild(
    svgEl('rect', {
      x: x - 14,
      y: svgY - 4,
      width: 28,
      height: 8,
      rx: 4,
      fill: 'rgba(250, 204, 21, 0.24)',
      stroke: 'rgba(250, 204, 21, 0.78)',
      'stroke-width': 1.15,
    }),
  );
  g.appendChild(
    svgEl('path', {
      d: `M ${x - 8} ${svgY} L ${x - 5} ${svgY - 2} M ${x - 8} ${svgY} L ${x - 5} ${svgY + 2} M ${x + 8} ${svgY} L ${x + 5} ${svgY - 2} M ${x + 8} ${svgY} L ${x + 5} ${svgY + 2}`,
      stroke: '#fef08a',
      'stroke-width': 1.15,
      'stroke-linecap': 'round',
    }),
  );
  return g;
}

/**
 * Subtle POE questioning overlay pill in top-right of stage.
 */
export function svgPoeBadge(text = '課堂提問中：結果已隱藏') {
  const g = svgEl('g', { class: 'poe-stage-badge' });
  g.appendChild(
    svgEl('rect', {
      x: 112,
      y: -154,
      width: 196,
      height: 26,
      rx: 13,
      fill: 'rgba(251, 191, 36, 0.16)',
      stroke: 'rgba(251, 191, 36, 0.65)',
      'stroke-width': 1.3,
    }),
  );
  g.appendChild(
    svgText(text, {
      x: 210,
      y: -137,
      'text-anchor': 'middle',
      fill: '#fde68a',
      'font-size': 11.2,
      'font-weight': 700,
    }),
  );
  return g;
}

/**
 * Reusable cm ruler for units that support measuring (e.g. Pinhole).
 */
export function svgRuler(orientation, x, y) {
  const g = svgEl('g', {
    class: `ruler ruler-${orientation}`,
    transform: `translate(${x.toFixed(1)} ${(-y).toFixed(1)})`,
  });
  if (orientation === 'horizontal') {
    const len = 300;
    g.appendChild(
      svgEl('rect', {
        x: 0,
        y: 0,
        width: len,
        height: 26,
        rx: 3,
        fill: 'rgba(254, 243, 199, 0.88)',
        stroke: '#d97706',
        'stroke-width': 1.5,
      }),
    );
    for (let cm = 0; cm <= len; cm += 10) {
      const major = cm % 50 === 0;
      g.appendChild(
        svgEl('line', {
          x1: cm,
          y1: 0,
          x2: cm,
          y2: major ? 11 : 6,
          stroke: '#78350f',
          'stroke-width': major ? 1.4 : 0.9,
        }),
      );
      if (major && cm < len) {
        g.appendChild(svgText(`${cm}`, { x: cm + 2, y: 21, fill: '#78350f', 'font-size': 9.5, 'font-weight': 700 }));
      }
    }
    g.appendChild(svgText('cm', { x: len - 16, y: 21, fill: '#92400e', 'font-size': 9, 'font-weight': 700 }));
  } else {
    const half = 110;
    g.appendChild(
      svgEl('rect', {
        x: -14,
        y: -half,
        width: 28,
        height: 220,
        rx: 3,
        fill: 'rgba(254, 243, 199, 0.88)',
        stroke: '#d97706',
        'stroke-width': 1.5,
      }),
    );
    for (let cm = -100; cm <= 100; cm += 10) {
      const major = cm % 50 === 0;
      g.appendChild(
        svgEl('line', {
          x1: 14 - (major ? 10 : 5.5),
          y1: -cm,
          x2: 14,
          y2: -cm,
          stroke: '#78350f',
          'stroke-width': major ? 1.4 : 0.9,
        }),
      );
      if (major) {
        g.appendChild(svgText(`${Math.abs(cm)}`, { x: -12, y: -cm + 3.5, fill: '#78350f', 'font-size': 8.5, 'font-weight': 700 }));
      }
    }
  }
  return g;
}

/**
 * Shared translucent rotatable straightedge (v2.3) for Lens, Mirror, Refraction, and Prism units.
 * Local coordinates:
 *   - Top alignment edge sits along svgY = 0 from x = -L/2 to +L/2 (passes right through pivot (cx, cy))
 *   - Translucent acrylic body extends downward to svgY = +W
 *   - Center amber move circle at (0, W/2), left & right blue rotation handles (↻) at (±HANDLE_OFFSET, W/2)
 */
export function svgRotatableStraightedge(straightedge) {
  const geom = computeStraightedgeGeometry(straightedge);
  const halfL = geom.length / 2;
  const W = geom.width;
  const off = geom.handleOffset;
  const ext = 46;

  const g = svgEl('g', {
    class: 'rotatable-straightedge',
    transform: `translate(${geom.cx.toFixed(1)} ${(-geom.cy).toFixed(1)}) rotate(${(-geom.angleDeg).toFixed(1)})`,
  });

  // Subtle dashed alignment extension lines past both ends of the straight edge
  g.appendChild(
    svgEl('line', {
      x1: -halfL - ext,
      y1: 0,
      x2: -halfL,
      y2: 0,
      stroke: 'rgba(254, 240, 138, 0.52)',
      'stroke-width': 1.2,
      'stroke-dasharray': '4 4',
    }),
  );
  g.appendChild(
    svgEl('line', {
      x1: halfL,
      y1: 0,
      x2: halfL + ext,
      y2: 0,
      stroke: 'rgba(254, 240, 138, 0.52)',
      'stroke-width': 1.2,
      'stroke-dasharray': '4 4',
    }),
  );

  // Translucent acrylic straightedge body (lets underlying rays & focal markers shine through)
  g.appendChild(
    svgEl('rect', {
      x: -halfL,
      y: 0,
      width: geom.length,
      height: W,
      rx: 3,
      fill: 'rgba(254, 243, 199, 0.72)',
      stroke: '#d97706',
      'stroke-width': 1.35,
    }),
  );

  // High-contrast top precision alignment straight edge
  g.appendChild(
    svgEl('line', {
      x1: -halfL,
      y1: 0,
      x2: halfL,
      y2: 0,
      stroke: '#fef08a',
      'stroke-width': 2.2,
    }),
  );
  g.appendChild(
    svgEl('line', {
      x1: -halfL,
      y1: 0.9,
      x2: halfL,
      y2: 0.9,
      stroke: '#92400e',
      'stroke-width': 0.9,
    }),
  );

  // Precision cm ticks along the alignment edge (every 10 cm, major every 50 cm)
  const flipText = Math.abs(geom.angleDeg) > 90;
  for (let cm = 0; cm <= geom.length; cm += 10) {
    const xPos = -halfL + cm;
    const major = cm % 50 === 0;
    const tickLen = major ? 8.5 : 4.8;
    g.appendChild(
      svgEl('line', {
        x1: xPos,
        y1: 0,
        x2: xPos,
        y2: tickLen,
        stroke: '#78350f',
        'stroke-width': major ? 1.35 : 0.85,
      }),
    );
    // Keep major labels clear of left/center/right handles
    if (major && cm >= 50 && cm <= geom.length - 50 && Math.abs(xPos) > 16) {
      const lbl = svgText(`${cm}`, {
        x: xPos,
        y: 17.2,
        'text-anchor': 'middle',
        fill: '#78350f',
        'font-size': 8.2,
        'font-weight': 700,
      });
      if (flipText) {
        lbl.setAttribute('transform', `rotate(180 ${xPos} 14.5)`);
      }
      g.appendChild(lbl);
    }
  }

  // Subtle angle readout near right-inner corner
  const angTextX = off - 34;
  const angTextY = 17.5;
  const angBadge = svgEl('g', {
    transform: flipText ? `rotate(180 ${angTextX} 14)` : null,
  });
  angBadge.appendChild(
    svgEl('rect', {
      x: angTextX - 20,
      y: 8.8,
      width: 40,
      height: 11.2,
      rx: 3,
      fill: 'rgba(15, 23, 42, 0.72)',
      stroke: 'rgba(251, 191, 36, 0.55)',
      'stroke-width': 0.8,
    }),
  );
  angBadge.appendChild(
    svgText(formatStraightedgeAngle(geom.angleDeg), {
      x: angTextX,
      y: 17.1,
      'text-anchor': 'middle',
      fill: '#fef08a',
      'font-size': 8.2,
      'font-weight': 800,
    }),
  );
  g.appendChild(angBadge);

  // Center pivot tick on alignment edge + center translate handle circle
  g.appendChild(
    svgEl('circle', {
      cx: 0,
      cy: 0,
      r: 2.3,
      fill: '#f59e0b',
      stroke: '#0f172a',
      'stroke-width': 0.9,
    }),
  );
  g.appendChild(
    svgEl('circle', {
      cx: 0,
      cy: W / 2,
      r: 6.8,
      fill: 'rgba(245, 158, 11, 0.88)',
      stroke: '#fffbeb',
      'stroke-width': 1.5,
    }),
  );
  // 4-way move cross icon inside center handle
  g.appendChild(
    svgEl('path', {
      d: `M -3.4 ${W / 2} L 3.4 ${W / 2} M 0 ${W / 2 - 3.4} L 0 ${W / 2 + 3.4}`,
      stroke: '#0f172a',
      'stroke-width': 1.4,
      'stroke-linecap': 'round',
    }),
  );

  // Left & Right blue rotation handles (↻)
  for (const hx of [-off, off]) {
    g.appendChild(
      svgEl('circle', {
        cx: hx,
        cy: W / 2,
        r: 7.4,
        fill: 'rgba(14, 165, 233, 0.88)',
        stroke: '#e0f2fe',
        'stroke-width': 1.6,
      }),
    );
    const rotIcon = svgText('↻', {
      x: hx,
      y: W / 2 + 3.6,
      'text-anchor': 'middle',
      fill: '#ffffff',
      'font-size': 10.5,
      'font-weight': 800,
    });
    g.appendChild(rotIcon);
  }

  return g;
}

/**
 * Shared 3-handle HTML hit-target factory for the rotatable straightedge.
 * Guarantees >= 46 CSS px hit boxes, zero overlap across all 5 viewports,
 * touch drag + 2-finger cancel + Shift+Arrow keyboard fine-tuning.
 */
export function createStraightedgeHitTargets({
  straightedge,
  onChange,
  zIndexBase = 8,
}) {
  const geom = computeStraightedgeGeometry(straightedge);
  const current = {
    cx: geom.cx,
    cy: geom.cy,
    angleDeg: geom.angleDeg,
  };

  const makeRotTarget = (id, handlePt, sideLabel) => ({
    id,
    wx: handlePt.x - 16,
    wy: handlePt.y + 16,
    wWidth: 32,
    wHeight: 32,
    minWidthPx: 46,
    minHeightPx: 46,
    zIndex: zIndexBase + 1,
    cursor: 'grab',
    label: `拖曳${sideLabel}旋轉手把調整長尺角度（方向鍵或 Shift+左右微調）`,
    enabled: true,
    getSnapshot: () => ({ ...current }),
    onDrag: (curWorld, _delta, snap, startWorld) => {
      const nextAngle = computeStraightedgeRotatedAngle({
        cx: snap.cx,
        cy: snap.cy,
        startWorld: startWorld || handlePt,
        curWorld,
        startAngleDeg: snap.angleDeg,
      });
      onChange({ ...snap, angleDeg: nextAngle });
    },
    onCancel: (snap) => {
      if (snap) onChange({ ...snap });
    },
    onNudge: (dx, dy, shiftKey) => {
      const stepDeg = shiftKey ? 0.5 : 2;
      const dir = dx !== 0 ? Math.sign(dx) : Math.sign(dy);
      const nextAngle = normalizeAngleDeg(Math.round((current.angleDeg + dir * stepDeg) * 10) / 10);
      onChange({ ...current, angleDeg: nextAngle });
    },
  });

  return [
    {
      id: 'straightedge-move',
      wx: geom.moveHandle.x - 20,
      wy: geom.moveHandle.y + 20,
      wWidth: 40,
      wHeight: 40,
      minWidthPx: 48,
      minHeightPx: 48,
      zIndex: zIndexBase,
      cursor: 'move',
      label: '拖曳中心圓點平移旋轉長尺（方向鍵移動，Shift+左右微調角度）',
      enabled: true,
      getSnapshot: () => ({ ...current }),
      onDrag: (_curWorld, delta, snap) => {
        const nextPos = clampStraightedgeCenter(snap.cx + delta.dx, snap.cy + delta.dy);
        onChange({ ...snap, ...nextPos });
      },
      onCancel: (snap) => {
        if (snap) onChange({ ...snap });
      },
      onNudge: (dx, dy, shiftKey) => {
        if (shiftKey && dx !== 0) {
          const nextAngle = normalizeAngleDeg(Math.round((current.angleDeg + Math.sign(dx) * 1) * 10) / 10);
          onChange({ ...current, angleDeg: nextAngle });
          return;
        }
        const nextPos = clampStraightedgeCenter(current.cx + dx, current.cy + dy);
        onChange({ ...current, ...nextPos });
      },
    },
    makeRotTarget('straightedge-rot-left', geom.leftRotHandle, '左端'),
    makeRotTarget('straightedge-rot-right', geom.rightRotHandle, '右端'),
  ];
}
