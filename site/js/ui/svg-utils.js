/**
 * Shared pure SVG DOM helpers for all optics exploration & quiz renderers.
 * World coordinates: x right, +y UP -> SVG coordinates: svgX = x, svgY = -y.
 */

import { clamp } from '../physics/optics.js';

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
