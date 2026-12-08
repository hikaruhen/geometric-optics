/**
 * Pure physics model for Unit B: Refraction of Light (光的折射原理).
 * Zero DOM dependencies. Includes:
 *   1. Laser interface refraction (Snell's law, Fresnel reflectance/transmittance, TIR, wavefronts)
 *   2. Underwater apparent depth (exact numeric Snell solver for fish -> eye virtual image)
 */

import { clamp } from './optics.js';

export const MEDIA_PRESETS = Object.freeze([
  { id: 'air', name: '空氣', n: 1.0, tint: 'rgba(15, 23, 42, 0.35)' },
  { id: 'water', name: '水', n: 1.33, tint: 'rgba(14, 116, 144, 0.34)' },
  { id: 'glass', name: '玻璃', n: 1.5, tint: 'rgba(37, 99, 235, 0.34)' },
  { id: 'diamond', name: '鑽石', n: 2.42, tint: 'rgba(99, 102, 241, 0.42)' },
]);

export const REFRACTION_LIMITS = Object.freeze({
  n: { min: 1.0, max: 2.42, step: 0.01 },
  incidentDeg: { min: 0, max: 88, default: 45 },
  fishX: { min: -210, max: -25, default: -105 },
  fishDepth: { min: 35, max: 130, default: 95 },
  eyeX: { min: 25, max: 230, default: 115 },
  eyeHeight: { min: 45, max: 135, default: 92 },
});

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

export function getMediumName(n) {
  for (const m of MEDIA_PRESETS) {
    if (Math.abs(m.n - n) < 0.015) return m.name;
  }
  return '自訂介質';
}

/**
 * Exact Fresnel unpolarized reflectance R = 0.5 * (Rs + Rp) and transmittance T = 1 - R.
 */
export function computeFresnel(n1, n2, rad1, rad2) {
  if (rad1 < 1e-4) {
    const r0 = (n1 - n2) / (n1 + n2);
    const R = r0 * r0;
    return { R, T: 1 - R };
  }
  const c1 = Math.cos(rad1);
  const c2 = Math.cos(rad2);
  const rsNum = n1 * c1 - n2 * c2;
  const rsDen = n1 * c1 + n2 * c2;
  const rpNum = n1 * c2 - n2 * c1;
  const rpDen = n1 * c2 + n2 * c1;
  const Rs = Math.abs(rsDen) < 1e-12 ? 1 : (rsNum / rsDen) ** 2;
  const Rp = Math.abs(rpDen) < 1e-12 ? 1 : (rpNum / rpDen) ** 2;
  const R = clamp(0.5 * (Rs + Rp), 0, 1);
  return { R, T: 1 - R };
}

/**
 * Compute Snell refraction, TIR, critical angle, Fresnel intensities, and relative light speeds.
 * Interface at y = 0, normal along x = 0. Incident beam originates in upper-left quadrant (x <= 0, y >= 0).
 */
export function computeInterfaceRefraction({
  n1 = 1.0,
  n2 = 1.33,
  incidentDeg = 45,
}) {
  const idx1 = clamp(n1, REFRACTION_LIMITS.n.min, REFRACTION_LIMITS.n.max);
  const idx2 = clamp(n2, REFRACTION_LIMITS.n.min, REFRACTION_LIMITS.n.max);
  const theta1Deg = clamp(incidentDeg, REFRACTION_LIMITS.incidentDeg.min, REFRACTION_LIMITS.incidentDeg.max);
  const rad1 = theta1Deg * DEG2RAD;

  const v1Ratio = 1 / idx1; // v1 / c
  const v2Ratio = 1 / idx2; // v2 / c
  const criticalAngleDeg = idx1 > idx2 ? Math.asin(idx2 / idx1) * RAD2DEG : null;

  const sinTheta2 = (idx1 / idx2) * Math.sin(rad1);
  const isTIR = sinTheta2 >= 1 - 1e-9;

  let theta2Deg = null;
  let rad2 = null;
  let reflectance;
  let transmittance;

  if (isTIR) {
    reflectance = 1;
    transmittance = 0;
  } else {
    rad2 = Math.asin(clamp(sinTheta2, 0, 1));
    theta2Deg = rad2 * RAD2DEG;
    const fresnel = computeFresnel(idx1, idx2, rad1, rad2);
    reflectance = fresnel.R;
    transmittance = fresnel.T;
  }

  let behaviorCode;
  let behaviorShort;
  if (isTIR) {
    behaviorCode = 'tir';
    behaviorShort = `全反射（θc=${criticalAngleDeg.toFixed(1)}°）`;
  } else if (theta1Deg < 0.5) {
    behaviorCode = 'normal';
    behaviorShort = '垂直入射（不偏折）';
  } else if (Math.abs(idx1 - idx2) < 0.005) {
    behaviorCode = 'same-medium';
    behaviorShort = '同介質（直線前進）';
  } else if (idx2 > idx1) {
    behaviorCode = 'toward-normal';
    behaviorShort = '快→慢（偏向法線）';
  } else {
    behaviorCode = 'away-normal';
    behaviorShort = '慢→快（偏離法線）';
  }

  // Unit direction vectors in world coordinates (+x right, +y up)
  // Incident starts at (-L*sin1, +L*cos1) heading to (0, 0)
  const incDir = { dx: Math.sin(rad1), dy: -Math.cos(rad1) };
  // Reflected leaves (0, 0) into upper-right (+x, +y)
  const reflDir = { dx: Math.sin(rad1), dy: Math.cos(rad1) };
  // Refracted leaves (0, 0) into lower-right (+x, -y)
  const refrDir = isTIR ? null : { dx: Math.sin(rad2), dy: -Math.cos(rad2) };

  // Wavefront wavelength proportional to v = c/n (base 26 cm in vacuum/air)
  const baseLambda = 24;
  const lambda1 = baseLambda / idx1;
  const lambda2 = baseLambda / idx2;

  return {
    n1: idx1,
    n2: idx2,
    medium1Name: getMediumName(idx1),
    medium2Name: getMediumName(idx2),
    theta1Deg,
    theta2Deg,
    reflectedDeg: theta1Deg,
    criticalAngleDeg,
    isTIR,
    reflectance,
    transmittance,
    v1Ratio,
    v2Ratio,
    lambda1,
    lambda2,
    behaviorCode,
    behaviorShort,
    incDir,
    reflDir,
    refrDir,
  };
}

/**
 * Solve exact interface crossing x where a ray from underwater (fx, -depth) refracts into air toward (ex, eyeH).
 * Satisfies nWater * sin(thetaWater) = nAir * sin(thetaAir) via monotonic bisection.
 */
function solveSnellCrossingX(fx, depth, ex, eyeH, nAir, nWater) {
  const loInit = Math.min(fx, ex);
  const hiInit = Math.max(fx, ex);
  if (Math.abs(hiInit - loInit) < 1e-6) return fx;

  let lo = loInit;
  let hi = hiInit;
  const dir = ex >= fx ? 1 : -1;

  for (let i = 0; i < 48; i += 1) {
    const mid = 0.5 * (lo + hi);
    const dxW = (mid - fx) * dir;
    const dxA = (ex - mid) * dir;
    const sinW = dxW / Math.hypot(dxW, depth);
    const sinA = dxA / Math.hypot(dxA, eyeH);
    const diff = nWater * sinW - nAir * sinA;
    if (dir > 0) {
      if (diff > 0) hi = mid;
      else lo = mid;
    } else {
      if (diff > 0) lo = mid;
      else hi = mid;
    }
  }
  return 0.5 * (lo + hi);
}

/**
 * Intersect two 2D lines defined by (p1 -> p2) and (p3 -> p4).
 */
function intersectLines(p1, p2, p3, p4) {
  const x1 = p1.x;
  const y1 = p1.y;
  const x2 = p2.x;
  const y2 = p2.y;
  const x3 = p3.x;
  const y3 = p3.y;
  const x4 = p4.x;
  const y4 = p4.y;
  const denom = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
  if (Math.abs(denom) < 1e-9) return null;
  const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / denom;
  return { x: x1 + t * (x2 - x1), y: y1 + t * (y2 - y1) };
}

/**
 * Compute underwater apparent depth (水中視深):
 * Traces two exact Snell-refracted rays from the real fish to the observer's eye edges,
 * then back-extends both refracted air rays to find the virtual fish position.
 */
export function computeApparentDepth({
  fishX = REFRACTION_LIMITS.fishX.default,
  fishDepth = REFRACTION_LIMITS.fishDepth.default,
  eyeX = REFRACTION_LIMITS.eyeX.default,
  eyeHeight = REFRACTION_LIMITS.eyeHeight.default,
  nAir = 1.0,
  nWater = 1.33,
}) {
  const fx = clamp(fishX, REFRACTION_LIMITS.fishX.min, REFRACTION_LIMITS.fishX.max);
  const H = clamp(fishDepth, REFRACTION_LIMITS.fishDepth.min, REFRACTION_LIMITS.fishDepth.max);
  const ex = clamp(eyeX, REFRACTION_LIMITS.eyeX.min, REFRACTION_LIMITS.eyeX.max);
  const ey = clamp(eyeHeight, REFRACTION_LIMITS.eyeHeight.min, REFRACTION_LIMITS.eyeHeight.max);
  const na = clamp(nAir, 1.0, 2.42);
  const nw = clamp(nWater, 1.0, 2.42);

  // Two slightly separated rays entering the observer pupil (width 16 cm visual bundle)
  const pupilOffsets = [-9, 9];
  const rayPairs = pupilOffsets.map((off) => {
    const targetEx = ex + off;
    const hitX = solveSnellCrossingX(fx, H, targetEx, ey, na, nw);
    return {
      fish: { x: fx, y: -H },
      surface: { x: hitX, y: 0 },
      eye: { x: targetEx, y: ey },
    };
  });

  const centerHitX = solveSnellCrossingX(fx, H, ex, ey, na, nw);
  const virtualPt = intersectLines(
    rayPairs[0].surface,
    rayPairs[0].eye,
    rayPairs[1].surface,
    rayPairs[1].eye,
  );

  // Fallback to paraxial depth H * (nAir / nWater) if near-vertical degenerate
  const apparentX = virtualPt ? clamp(virtualPt.x, -260, 220) : fx;
  const apparentDepth =
    virtualPt && virtualPt.y < -2 ? clamp(-virtualPt.y, 4, 240) : H * (na / nw);

  const shallower = apparentDepth < H - 1;
  const deeper = apparentDepth > H + 1;
  const summaryShort = shallower
    ? '看起來較淺（虛像上移）'
    : deeper
      ? '看起來較深（虛像下移）'
      : '深度不變（同折射率）';

  return {
    fishX: fx,
    fishDepth: H,
    eyeX: ex,
    eyeHeight: ey,
    nAir: na,
    nWater: nw,
    centerHitX,
    apparentX,
    apparentDepth,
    rayPairs,
    shallower,
    summaryShort,
  };
}
