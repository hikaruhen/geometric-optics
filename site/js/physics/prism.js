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
  DOUBLE_FOCUS: 'double-focus',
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

  if (shape === 'focus-prism') {
    // Isosceles focusing prism (apex angle ~38 deg) so horizontal parallel rays refract smoothly without TIR
    const H = size; // default ~96
    const halfBase = H * Math.tan(19 * DEG2RAD);
    const localVerts = [
      { x: 0, y: (2 * H) / 3 }, // apex
      { x: -halfBase, y: -H / 3 }, // bottom-left
      { x: halfBase, y: -H / 3 }, // bottom-right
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
function intersectInfiniteRays(segA, segB) {
  if (!segA || !segB) return null;
  const dx1 = segA.to.x - segA.from.x;
  const dy1 = segA.to.y - segA.from.y;
  const dx2 = segB.to.x - segB.from.x;
  const dy2 = segB.to.y - segB.from.y;
  const denom = dx1 * dy2 - dy1 * dx2;
  if (Math.abs(denom) < 1e-6) return null;
  const rx = segB.from.x - segA.from.x;
  const ry = segB.from.y - segA.from.y;
  const t1 = (rx * dy2 - ry * dx2) / denom;
  const t2 = (rx * dy1 - ry * dx1) / denom;
  if (t1 <= 0.02 || t2 <= 0.02) return null;
  const x = segA.from.x + t1 * dx1;
  const y = segA.from.y + t1 * dy1;
  if (x < -250 || x > 295 || Math.abs(y) > 152) return null;
  return { x, y };
}

/**
 * Compute full prism/block scene with single or dual independent light sources.
 */
export function computePrismScene({
  shape = PRISM_SHAPES.PRISM,
  lightMode = 'white', // 'white' | 'mono' | 'five'
  wavelengthNm = 530,
  materialId = 'glass',
  customN = 1.52,
  laserY = -20,
  laserAngleDeg = 16,
  laser2Enabled = false,
  laser2Y = -36,
  laser2AngleDeg = 0,
  laser2WavelengthMode = 'same', // 'same' | 'custom'
  laser2WavelengthNm = 430,
  block1 = { cx: -20, cy: 36, angleDeg: 0 },
  block2 = { cx: 36, cy: -18, angleDeg: 180 },
  showInternalRefl = false,
  screenX = 216,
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
  } else if (shape === PRISM_SHAPES.DOUBLE_FOCUS) {
    blocks.push(
      buildOpticalBlockGeometry({
        shape: 'focus-prism',
        cx: block1.cx,
        cy: block1.cy,
        angleDeg: block1.angleDeg,
        size: 96,
      }),
    );
    blocks.push(
      buildOpticalBlockGeometry({
        shape: 'focus-prism',
        cx: block2.cx,
        cy: block2.cy,
        angleDeg: block2.angleDeg,
        size: 96,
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

  const l2Y = clamp(laser2Y, -110, 110);
  const rad2 = clamp(laser2AngleDeg, -45, 45) * DEG2RAD;
  const dir2 = { dx: Math.cos(rad2), dy: Math.sin(rad2) };

  const allNormals = [];

  function traceSource(sourceIndex, originY, angleRad, dirVec, monoNm) {
    const beams = [];
    if (lightMode === 'white') {
      for (const sp of SPECTRUM_RAYS) {
        const nLam = computeCauchyN(sp.nm, nBase, dispB);
        const res = traceSingleRay({
          origin: { x: laserX, y: originY },
          dir: dirVec,
          nGlass: nLam,
          geoms: blocks,
          showInternalRefl,
        });
        beams.push({
          source: sourceIndex,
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
      const nm = clamp(monoNm, 400, 680);
      const nLam = computeCauchyN(nm, nBase, dispB);
      const res = traceSingleRay({
        origin: { x: laserX, y: originY },
        dir: dirVec,
        nGlass: nLam,
        geoms: blocks,
        showInternalRefl,
      });
      beams.push({
        source: sourceIndex,
        id: 'mono',
        name: `${Math.round(nm)}nm`,
        nm,
        color: wavelengthToHex(nm),
        n: nLam,
        ...res,
      });
      allNormals.push(...res.normals);
    } else {
      const nLam = computeCauchyN(580, nBase, dispB);
      const offsets = laser2Enabled ? [-16, 0, 16] : [-32, -16, 0, 16, 32];
      const perpX = -Math.sin(angleRad);
      const perpY = Math.cos(angleRad);
      for (let i = 0; i < offsets.length; i += 1) {
        const off = offsets[i];
        const res = traceSingleRay({
          origin: { x: laserX + perpX * off, y: originY + perpY * off },
          dir: dirVec,
          nGlass: nLam,
          geoms: blocks,
          showInternalRefl,
        });
        beams.push({
          source: sourceIndex,
          id: `beam-${sourceIndex}-${i}`,
          name: `光束${i + 1}`,
          nm: 580,
          color: sourceIndex === 1 ? '#fde047' : '#38bdf8',
          n: nLam,
          ...res,
        });
        if (i === Math.floor(offsets.length / 2)) allNormals.push(...res.normals);
      }
    }
    return beams;
  }

  const tracedBeams = traceSource(1, lY, rad, dir, wavelengthNm);
  const effectiveNm2 = laser2WavelengthMode === 'custom' ? laser2WavelengthNm : wavelengthNm;
  const tracedBeams2 = laser2Enabled ? traceSource(2, l2Y, rad2, dir2, effectiveNm2) : [];

  // Compute screen hits at x = screenX for spectrum display
  const screenHits = [];
  for (const beam of [...tracedBeams, ...tracedBeams2]) {
    const lastSeg = [...beam.segments].reverse().find((s) => !s.isReflection);
    if (!lastSeg) continue;
    const { from, to } = lastSeg;
    if (to.x > from.x + 1e-4 && from.x < screenX && to.x >= screenX) {
      const t = (screenX - from.x) / (to.x - from.x);
      const yHit = from.y + t * (to.y - from.y);
      if (Math.abs(yHit) <= 145) {
        screenHits.push({
          source: beam.source,
          id: beam.id,
          name: beam.name,
          color: beam.color,
          y: yHit,
          deflectionDeg: beam.deflectionDeg,
        });
      }
    }
  }

  // Compute convergence / focus point when two light sources are active
  let focusPoint = null;
  if (laser2Enabled && tracedBeams.length > 0 && tracedBeams2.length > 0) {
    const pickRep = (arr) =>
      arr.find((b) => b.id === 'green') || arr[Math.floor(arr.length / 2)];
    const rep1 = pickRep(tracedBeams);
    const rep2 = pickRep(tracedBeams2);
    const last1 = rep1 ? [...rep1.segments].reverse().find((s) => !s.isReflection) : null;
    const last2 = rep2 ? [...rep2.segments].reverse().find((s) => !s.isReflection) : null;
    // Only mark focus if at least one beam refracted through a block (segments.length >= 3)
    if (rep1.segments.length >= 3 && rep2.segments.length >= 3) {
      focusPoint = intersectInfiniteRays(last1, last2);
    }
  }

  // Check if double-prism recombined white light (spread of exit angles < 2.8 deg and rays passed through both blocks)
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
    laser2Enabled,
    laser2Y: l2Y,
    laser2AngleDeg,
    laser2WavelengthMode,
    laser2WavelengthNm: effectiveNm2,
    blocks,
    tracedBeams,
    tracedBeams2,
    normals: allNormals,
    screenX,
    screenHits,
    focusPoint,
    recombinedWhite,
    dispersionSpreadDeg,
    redDeflectionDeg: redBeam ? redBeam.deflectionDeg : null,
    violetDeflectionDeg: violetBeam ? violetBeam.deflectionDeg : null,
  };
}

/**
 * Pure info-strip descriptor for Prism/Block unit (P1-2):
 * Accurately reports parallel lateral shift for rectangular slabs (0.0 deg spread -> still white!)
 * and checks actual dispersion spread for semicircular blocks.
 */
export function describePrismInfo(scene, cfg) {
  if (cfg.shape === PRISM_SHAPES.DOUBLE_FOCUS) {
    return {
      posLabel: '雙稜鏡聚光',
      numLabel: scene.focusPoint ? '已會聚' : '未交會',
      propLabel: scene.focusPoint
        ? '底對底雙稜鏡使平行光向軸會聚'
        : '拖曳光源對準上下稜鏡觀察聚光',
      magLabel:
        cfg.lightMode === 'mono' && cfg.laser2WavelengthMode === 'custom'
          ? `λ₁=${cfg.wavelengthNm} vs λ₂=${cfg.laser2WavelengthNm}nm`
          : cfg.lightMode === 'white'
            ? '含色散'
            : '類凸透鏡',
    };
  }
  if (scene.recombinedWhite) {
    return {
      posLabel: '雙稜鏡合光',
      numLabel: '0°展角',
      propLabel: '七色重組為白光',
      magLabel: '平行出射',
    };
  }
  if (cfg.lightMode === 'white') {
    if (cfg.shape === PRISM_SHAPES.RECT && scene.dispersionSpreadDeg < 0.5) {
      return {
        posLabel: '平行側移',
        numLabel: `展角 ${scene.dispersionSpreadDeg.toFixed(1)}°`,
        propLabel: '出射仍為白光（色散極小）',
        magLabel: '',
      };
    }
    if (cfg.shape === PRISM_SHAPES.SEMICIRCLE && scene.dispersionSpreadDeg < 0.5) {
      return {
        posLabel: '無明顯色散',
        numLabel: `展角 ${scene.dispersionSpreadDeg.toFixed(1)}°`,
        propLabel: '近垂直介面通過（幾乎不色散）',
        magLabel: '',
      };
    }
    return {
      posLabel: '七色色散',
      numLabel: `展角 ${scene.dispersionSpreadDeg.toFixed(1)}°`,
      propLabel: '紅偏折小(玻璃中較快) • 紫偏折大(較慢)',
      magLabel: scene.focusPoint ? '兩束光會聚' : '',
    };
  }
  if (cfg.lightMode === 'mono') {
    const b0 = scene.tracedBeams[0];
    return {
      posLabel: '單色不色散',
      numLabel: b0 ? `偏折 ${b0.deflectionDeg.toFixed(1)}°` : '—',
      propLabel:
        cfg.laser2Enabled && cfg.laser2WavelengthMode === 'custom'
          ? `λ₁=${cfg.wavelengthNm}nm vs λ₂=${cfg.laser2WavelengthNm}nm`
          : `折射率 n(λ)=${b0 ? b0.n.toFixed(3) : '—'}`,
      magLabel: scene.focusPoint ? '已會聚' : '',
    };
  }
  return {
    posLabel: '多道光束',
    numLabel:
      cfg.shape === PRISM_SHAPES.RECT
        ? '平行側移'
        : cfg.shape === PRISM_SHAPES.SEMICIRCLE
          ? '圓心直穿'
          : '稜鏡偏折',
    propLabel: '可拖曳元件旋轉角度',
    magLabel: '',
  };
}
