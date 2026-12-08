/**
 * Pure 2D optical prism & block ray-tracing engine with Cauchy dispersion (三稜鏡與色散).
 * Zero DOM dependencies.
 * Supports shapes: 'prism' | 'double-prism' | 'rect' | 'semicircle'
 * Supports light modes: 'white' (7 spectral colors) | 'mono' (400-680 nm) | 'five' (5 parallel beams)
 */

import { STAGE_BOUNDS, clamp } from './optics.js';

export const PRISM_MATERIALS = Object.freeze([
  { id: 'glass', name: '玻璃', nBase: 1.52, dispersionB: 0.022 },
  { id: 'flint', name: '火石玻璃', nBase: 1.65, dispersionB: 0.038 },
  { id: 'water', name: '水', nBase: 1.333, dispersionB: 0.012 },
]);

export const SPECTRUM_RAYS = Object.freeze([
  { id: 'red', name: '紅', nm: 650, color: '#ef4444' },
  { id: 'orange', name: '橙', nm: 605, color: '#f97316' },
  { id: 'yellow', name: '黃', nm: 580, color: '#facc15' },
  { id: 'green', name: '綠', nm: 530, color: '#22c55e' },
  { id: 'blue', name: '藍', nm: 470, color: '#3b82f6' },
  { id: 'indigo', name: '靛', nm: 445, color: '#6366f1' },
  { id: 'violet', name: '紫', nm: 405, color: '#a855f7' },
]);

export const PRISM_SHAPES = Object.freeze({
  PRISM: 'prism',
  DOUBLE_PRISM: 'double-prism',
  RECT: 'rect',
  SEMICIRCLE: 'semicircle',
});

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
const EPS = 1e-4;

/**
 * Cauchy dispersion model: n(λ) = nBase + B * (1/λ_um^2 - 1/0.58^2).
 * Strictly monotonic: shorter wavelength (violet) has higher refractive index -> larger bend & slower speed.
 */
export function computeCauchyN(wavelengthNm, nBase = 1.52, dispersionB = 0.022) {
  const lamUm = clamp(wavelengthNm, 380, 720) / 1000;
  const refUm = 0.58;
  return clamp(nBase + dispersionB * (1 / (lamUm * lamUm) - 1 / (refUm * refUm)), 1.02, 2.5);
}

/**
 * Approximate perceptual sRGB hex color for visible wavelength 400..680 nm.
 */
export function wavelengthToHex(nm) {
  const w = clamp(nm, 400, 680);
  let r = 0;
  let g = 0;
  let b = 0;
  if (w < 440) {
    r = -(w - 440) / 40;
    b = 1;
  } else if (w < 490) {
    g = (w - 440) / 50;
    b = 1;
  } else if (w < 510) {
    g = 1;
    b = -(w - 510) / 20;
  } else if (w < 580) {
    r = (w - 510) / 70;
    g = 1;
  } else if (w < 645) {
    r = 1;
    g = -(w - 645) / 65;
  } else {
    r = 1;
  }
  const toHex = (c) => Math.round(clamp(c, 0, 1) * 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function rotatePoint(px, py, cx, cy, angleRad) {
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  return {
    x: cx + px * c - py * s,
    y: cy + px * s + py * c,
  };
}

/**
 * Build geometric primitives (line segments or circular arc) for each optical block shape.
 */
export function buildOpticalBlockGeometry(block) {
  const { shape, cx, cy, angleDeg = 0, size = 104 } = block;
  const rad = angleDeg * DEG2RAD;

  if (shape === 'prism') {
    // Equilateral triangle centered at centroid (0, 0)
    const R = size * 0.62;
    const localVerts = [
      { x: 0, y: R }, // top apex
      { x: -R * Math.cos(Math.PI / 6), y: -R * Math.sin(Math.PI / 6) }, // bottom-left
      { x: R * Math.cos(Math.PI / 6), y: -R * Math.sin(Math.PI / 6) }, // bottom-right
    ];
    const verts = localVerts.map((v) => rotatePoint(v.x, v.y, cx, cy, rad));
    return { kind: 'polygon', verts, cx, cy, angleDeg, size };
  }

  if (shape === 'rect') {
    const hw = size * 0.44;
    const hh = size * 0.66;
    const localVerts = [
      { x: -hw, y: hh },
      { x: hw, y: hh },
      { x: hw, y: -hh },
      { x: -hw, y: -hh },
    ];
    const verts = localVerts.map((v) => rotatePoint(v.x, v.y, cx, cy, rad));
    return { kind: 'polygon', verts, cx, cy, angleDeg, size };
  }

  // Semicircle: flat face along local x = 0 (y in [-R, R]), circular arc on local x >= 0
  const R = size * 0.62;
  const pTop = rotatePoint(0, R, cx, cy, rad);
  const pBot = rotatePoint(0, -R, cx, cy, rad);
  const flatNormal = rotatePoint(-1, 0, 0, 0, rad); // outward normal of flat face
  return {
    kind: 'semicircle',
    cx,
    cy,
    R,
    angleRad: rad,
    angleDeg,
    pTop,
    pBot,
    flatNormal,
  };
}

function pointInBlock(px, py, geom) {
  if (geom.kind === 'polygon') {
    const { verts } = geom;
    let inside = false;
    for (let i = 0, j = verts.length - 1; i < verts.length; j = i++) {
      const xi = verts[i].x;
      const yi = verts[i].y;
      const xj = verts[j].x;
      const yj = verts[j].y;
      const hit = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
      if (hit) inside = !inside;
    }
    return inside;
  }
  // Semicircle: inside circle AND on arc side of flat face
  const dx = px - geom.cx;
  const dy = py - geom.cy;
  if (dx * dx + dy * dy > geom.R * geom.R) return false;
  const sideDot = dx * geom.flatNormal.x + dy * geom.flatNormal.y;
  return sideDot <= 0;
}

function intersectRaySegment(ox, oy, dx, dy, ax, ay, bx, by) {
  const sx = bx - ax;
  const sy = by - ay;
  const denom = dx * sy - dy * sx;
  if (Math.abs(denom) < 1e-9) return null;
  const t = ((ax - ox) * sy - (ay - oy) * sx) / denom;
  const u = ((ax - ox) * dy - (ay - oy) * dx) / denom;
  if (t > EPS && u >= -1e-6 && u <= 1 + 1e-6) {
    // Outward normal (will be oriented against ray later, also compute geometric normal)
    const len = Math.hypot(sx, sy);
    return {
      t,
      x: ox + t * dx,
      y: oy + t * dy,
      nx: sy / len,
      ny: -sx / len,
    };
  }
  return null;
}

function intersectRayBlock(ox, oy, dx, dy, geom) {
  let best = null;

  if (geom.kind === 'polygon') {
    const { verts } = geom;
    for (let i = 0; i < verts.length; i += 1) {
      const a = verts[i];
      const b = verts[(i + 1) % verts.length];
      const hit = intersectRaySegment(ox, oy, dx, dy, a.x, a.y, b.x, b.y);
      if (hit && (!best || hit.t < best.t)) {
        // Ensure normal points outward away from centroid (geom.cx, geom.cy)
        const toHitX = hit.x - geom.cx;
        const toHitY = hit.y - geom.cy;
        if (hit.nx * toHitX + hit.ny * toHitY < 0) {
          hit.nx = -hit.nx;
          hit.ny = -hit.ny;
        }
        best = hit;
      }
    }
    return best;
  }

  // Semicircle: check flat diameter + circular arc
  const flatHit = intersectRaySegment(
    ox,
    oy,
    dx,
    dy,
    geom.pTop.x,
    geom.pTop.y,
    geom.pBot.x,
    geom.pBot.y,
  );
  if (flatHit) {
    flatHit.nx = geom.flatNormal.x;
    flatHit.ny = geom.flatNormal.y;
    best = flatHit;
  }

  // Circle intersection: |o + t*d - c|^2 = R^2
  const fx = ox - geom.cx;
  const fy = oy - geom.cy;
  const b = 2 * (fx * dx + fy * dy);
  const c = fx * fx + fy * fy - geom.R * geom.R;
  const disc = b * b - 4 * c;
  if (disc >= 0) {
    const sq = Math.sqrt(disc);
    for (const t of [(-b - sq) / 2, (-b + sq) / 2]) {
      if (t <= EPS) continue;
      const hx = ox + t * dx;
      const hy = oy + t * dy;
      const sideDot = (hx - geom.cx) * geom.flatNormal.x + (hy - geom.cy) * geom.flatNormal.y;
      if (sideDot <= 1e-4 && (!best || t < best.t)) {
        const len = Math.hypot(hx - geom.cx, hy - geom.cy) || 1;
        best = {
          t,
          x: hx,
          y: hy,
          nx: (hx - geom.cx) / len,
          ny: (hy - geom.cy) / len,
        };
      }
    }
  }
  return best;
}

function extendToStage(ox, oy, dx, dy) {
  const minX = STAGE_BOUNDS.minX - 25;
  const maxX = STAGE_BOUNDS.maxX + 25;
  const minY = STAGE_BOUNDS.minY - 25;
  const maxY = STAGE_BOUNDS.maxY + 25;
  let bestT = Infinity;
  if (dx > 1e-9) bestT = Math.min(bestT, (maxX - ox) / dx);
  else if (dx < -1e-9) bestT = Math.min(bestT, (minX - ox) / dx);
  if (dy > 1e-9) bestT = Math.min(bestT, (maxY - oy) / dy);
  else if (dy < -1e-9) bestT = Math.min(bestT, (minY - oy) / dy);
  if (!Number.isFinite(bestT) || bestT < 0) bestT = 700;
  return { x: ox + dx * bestT, y: oy + dy * bestT };
}

/**
 * Trace a single monochromatic ray of index nGlass through one or more optical blocks.
 */
function traceSingleRay({ origin, dir, nGlass, geoms, maxBounces = 6, showInternalRefl = false }) {
  const segments = [];
  const normals = [];
  let curO = { ...origin };
  let curD = { ...dir };
  let insideBlockIdx = geoms.findIndex((g) => pointInBlock(curO.x, curO.y, g));
  let exitDir = { ...curD };

  for (let step = 0; step < maxBounces; step += 1) {
    let bestHit = null;
    let bestIdx = -1;
    for (let i = 0; i < geoms.length; i += 1) {
      const h = intersectRayBlock(curO.x, curO.y, curD.dx, curD.dy, geoms[i]);
      if (h && (!bestHit || h.t < bestHit.t)) {
        bestHit = h;
        bestIdx = i;
      }
    }

    if (!bestHit) {
      const endPt = extendToStage(curO.x, curO.y, curD.dx, curD.dy);
      segments.push({ from: curO, to: endPt, intensity: 1, internal: insideBlockIdx >= 0 });
      exitDir = { ...curD };
      break;
    }

    const hitPt = { x: bestHit.x, y: bestHit.y };
    segments.push({ from: curO, to: hitPt, intensity: 1, internal: insideBlockIdx >= 0 });

    // Determine entering vs exiting
    const entering = insideBlockIdx !== bestIdx;
    const n1 = entering ? 1.0 : nGlass;
    const n2 = entering ? nGlass : 1.0;

    // Orient normal against incoming ray direction (dot(curD, N) < 0)
    let nx = bestHit.nx;
    let ny = bestHit.ny;
    if (curD.dx * nx + curD.dy * ny > 0) {
      nx = -nx;
      ny = -ny;
    }

    normals.push({ x: hitPt.x, y: hitPt.y, nx, ny });

    const cosI = -(curD.dx * nx + curD.dy * ny);
    const ratio = n1 / n2;
    const sin2T = ratio * ratio * Math.max(0, 1 - cosI * cosI);

    // Optional faint internal reflection visualization on exit face
    if (showInternalRefl && !entering && sin2T < 1) {
      const rdx = curD.dx + 2 * cosI * nx;
      const rdy = curD.dy + 2 * cosI * ny;
      const reflStart = { x: hitPt.x + rdx * 0.02, y: hitPt.y + rdy * 0.02 };
      const reflHit = intersectRayBlock(reflStart.x, reflStart.y, rdx, rdy, geoms[bestIdx]);
      const reflEnd = reflHit
        ? { x: reflHit.x, y: reflHit.y }
        : extendToStage(reflStart.x, reflStart.y, rdx, rdy);
      segments.push({ from: hitPt, to: reflEnd, intensity: 0.3, internal: true, isReflection: true });
    }

    if (sin2T >= 1 - 1e-9) {
      // Total Internal Reflection (stays inside same block)
      const rdx = curD.dx + 2 * cosI * nx;
      const rdy = curD.dy + 2 * cosI * ny;
      const len = Math.hypot(rdx, rdy) || 1;
      curD = { dx: rdx / len, dy: rdy / len };
      curO = { x: hitPt.x + curD.dx * 0.02, y: hitPt.y + curD.dy * 0.02 };
      exitDir = { ...curD };
    } else {
      const cosT = Math.sqrt(Math.max(0, 1 - sin2T));
      const tdx = ratio * curD.dx + (ratio * cosI - cosT) * nx;
      const tdy = ratio * curD.dy + (ratio * cosI - cosT) * ny;
      const len = Math.hypot(tdx, tdy) || 1;
      curD = { dx: tdx / len, dy: tdy / len };
      curO = { x: hitPt.x + curD.dx * 0.02, y: hitPt.y + curD.dy * 0.02 };
      insideBlockIdx = entering ? bestIdx : -1;
      exitDir = { ...curD };
    }
  }

  // Total deflection angle relative to initial incident ray
  const incAngle = Math.atan2(dir.dy, dir.dx);
  const outAngle = Math.atan2(exitDir.dy, exitDir.dx);
  let diffDeg = (outAngle - incAngle) * RAD2DEG;
  while (diffDeg > 180) diffDeg -= 360;
  while (diffDeg < -180) diffDeg += 360;

  return {
    segments,
    normals,
    exitDir,
    deflectionDeg: Math.abs(diffDeg),
    signedDeflectionDeg: diffDeg,
  };
}

/**
 * Full prism scene simulation: builds block geometry, traces white / mono / 5-beam rays,
 * and calculates white-screen spectrum spots + recombination indicator for double-prism.
 */
export function computePrismScene({
  shape = PRISM_SHAPES.PRISM,
  lightMode = 'white', // 'white' | 'mono' | 'five'
  wavelengthNm = 530,
  materialId = 'glass',
  customN = 1.52,
  laserY = -20,
  laserAngleDeg = 16,
  block1 = { cx: -20, cy: 36, angleDeg: 0 },
  block2 = { cx: 65, cy: -14, angleDeg: 180 },
  showInternalRefl = false,
  screenX = 250,
}) {
  const mat = PRISM_MATERIALS.find((m) => m.id === materialId) || {
    id: 'custom',
    name: '自訂',
    nBase: clamp(customN, 1.1, 2.2),
    dispersionB: 0.024,
  };
  const nBase = materialId === 'custom' ? clamp(customN, 1.1, 2.2) : mat.nBase;
  const dispB = mat.dispersionB;

  const blocks = [];
  if (shape === PRISM_SHAPES.DOUBLE_PRISM) {
    blocks.push(
      buildOpticalBlockGeometry({
        shape: 'prism',
        cx: block1.cx,
        cy: block1.cy,
        angleDeg: block1.angleDeg,
        size: 102,
      }),
    );
    blocks.push(
      buildOpticalBlockGeometry({
        shape: 'prism',
        cx: block2.cx,
        cy: block2.cy,
        angleDeg: block2.angleDeg,
        size: 102,
      }),
    );
  } else {
    blocks.push(
      buildOpticalBlockGeometry({
        shape,
        cx: block1.cx,
        cy: block1.cy,
        angleDeg: block1.angleDeg,
        size: 112,
      }),
    );
  }

  const laserX = -255;
  const lY = clamp(laserY, -110, 110);
  const rad = clamp(laserAngleDeg, -45, 45) * DEG2RAD;
  const dir = { dx: Math.cos(rad), dy: Math.sin(rad) };

  const tracedBeams = [];
  const allNormals = [];

  if (lightMode === 'white') {
    for (const sp of SPECTRUM_RAYS) {
      const nLam = computeCauchyN(sp.nm, nBase, dispB);
      const res = traceSingleRay({
        origin: { x: laserX, y: lY },
        dir,
        nGlass: nLam,
        geoms: blocks,
        showInternalRefl,
      });
      tracedBeams.push({
        id: sp.id,
        name: sp.name,
        nm: sp.nm,
        color: sp.color,
        n: nLam,
        ...res,
      });
      if (sp.id === 'yellow') {
        allNormals.push(...res.normals);
      }
    }
  } else if (lightMode === 'mono') {
    const nm = clamp(wavelengthNm, 400, 680);
    const nLam = computeCauchyN(nm, nBase, dispB);
    const res = traceSingleRay({
      origin: { x: laserX, y: lY },
      dir,
      nGlass: nLam,
      geoms: blocks,
      showInternalRefl,
    });
    tracedBeams.push({
      id: 'mono',
      name: `${Math.round(nm)}nm`,
      nm,
      color: wavelengthToHex(nm),
      n: nLam,
      ...res,
    });
    allNormals.push(...res.normals);
  } else {
    // 5 parallel beams
    const nLam = computeCauchyN(580, nBase, dispB);
    const offsets = [-32, -16, 0, 16, 32];
    const perpX = -Math.sin(rad);
    const perpY = Math.cos(rad);
    for (let i = 0; i < offsets.length; i += 1) {
      const off = offsets[i];
      const res = traceSingleRay({
        origin: { x: laserX + perpX * off, y: lY + perpY * off },
        dir,
        nGlass: nLam,
        geoms: blocks,
        showInternalRefl,
      });
      tracedBeams.push({
        id: `beam-${i}`,
        name: `光束${i + 1}`,
        nm: 580,
        color: '#fde047',
        n: nLam,
        ...res,
      });
      if (i === 2) allNormals.push(...res.normals);
    }
  }

  // Compute screen hits at x = screenX for spectrum display
  const screenHits = [];
  for (const beam of tracedBeams) {
    const lastSeg = [...beam.segments].reverse().find((s) => !s.isReflection);
    if (!lastSeg) continue;
    const { from, to } = lastSeg;
    if (to.x > from.x + 1e-4 && from.x < screenX && to.x >= screenX) {
      const t = (screenX - from.x) / (to.x - from.x);
      const yHit = from.y + t * (to.y - from.y);
      if (Math.abs(yHit) <= 145) {
        screenHits.push({
          id: beam.id,
          name: beam.name,
          color: beam.color,
          y: yHit,
          deflectionDeg: beam.deflectionDeg,
        });
      }
    }
  }

  // Check if double-prism recombined white light (spread of exit angles < 2.5 deg and rays passed through both blocks)
  let recombinedWhite = false;
  if (shape === PRISM_SHAPES.DOUBLE_PRISM && lightMode === 'white' && tracedBeams.length === 7) {
    const red = tracedBeams[0];
    const violet = tracedBeams[6];
    const angleSpread = Math.abs(red.signedDeflectionDeg - violet.signedDeflectionDeg);
    if (red.segments.length >= 4 && violet.segments.length >= 4 && angleSpread < 2.8) {
      recombinedWhite = true;
    }
  }

  const redBeam = tracedBeams.find((b) => b.id === 'red');
  const violetBeam = tracedBeams.find((b) => b.id === 'violet');
  const dispersionSpreadDeg =
    redBeam && violetBeam
      ? Math.abs(violetBeam.signedDeflectionDeg - redBeam.signedDeflectionDeg)
      : 0;

  return {
    shape,
    lightMode,
    wavelengthNm,
    materialName: mat.name,
    nBase,
    dispersionB: dispB,
    laserX,
    laserY: lY,
    laserAngleDeg,
    blocks,
    tracedBeams,
    normals: allNormals,
    screenX,
    screenHits,
    recombinedWhite,
    dispersionSpreadDeg,
    redDeflectionDeg: redBeam ? redBeam.deflectionDeg : null,
    violetDeflectionDeg: violetBeam ? violetBeam.deflectionDeg : null,
  };
}
