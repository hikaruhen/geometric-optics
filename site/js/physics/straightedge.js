/**
 * Pure geometry helper for the shared translucent rotatable straightedge (v2.3).
 * Zero DOM dependencies. World coordinates in centimeters (cm):
 *   - +x rightward, +y upward
 *   - Alignment straight edge passes strictly through pivot (cx, cy) along local y = 0
 *   - Translucent ruler body extends into local -y (downward in SVG local +y) by width W
 */

import { clamp } from './optics.js';

export const STRAIGHTEDGE_LENGTH = 380;
export const STRAIGHTEDGE_WIDTH = 22;
export const STRAIGHTEDGE_HANDLE_OFFSET = 174;
export const STRAIGHTEDGE_SNAP_DEG = 1.5;

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

/**
 * Normalize angle to (-180, 180] avoiding -0.
 */
export function normalizeAngleDeg(deg) {
  let a = ((deg + 180) % 360 + 360) % 360 - 180;
  if (a <= -180) a += 360;
  if (Math.abs(a) < 1e-9) return 0;
  return a;
}

/**
 * Apply subtle cardinal snap near 0°, ±90°, ±180° while allowing free 0.1° precision elsewhere.
 */
export function snapCardinalAngleDeg(deg, threshold = STRAIGHTEDGE_SNAP_DEG) {
  const norm = normalizeAngleDeg(deg);
  for (const target of [0, 90, -90, 180, -180]) {
    if (Math.abs(norm - target) <= threshold) {
      return target === -180 ? 180 : target;
    }
  }
  const rounded = Math.round(norm * 10) / 10;
  return Math.abs(rounded) < 1e-9 ? 0 : rounded;
}

/**
 * Clamp straightedge pivot center cleanly inside the optical stage.
 */
export function clampStraightedgeCenter(cx, cy) {
  return {
    cx: clamp(Math.round(cx * 2) / 2, -280, 280),
    cy: clamp(Math.round(cy * 2) / 2, -145, 145),
  };
}

/**
 * Compute world coordinates of the alignment edge endpoints and the 3 independent handles
 * (center move handle + left/right rotation handles).
 */
export function computeStraightedgeGeometry(straightedge, opts = {}) {
  const length = opts.length ?? STRAIGHTEDGE_LENGTH;
  const width = opts.width ?? STRAIGHTEDGE_WIDTH;
  const handleOffset = opts.handleOffset ?? STRAIGHTEDGE_HANDLE_OFFSET;
  const cx = straightedge?.cx ?? 0;
  const cy = straightedge?.cy ?? 0;
  const angleDeg = normalizeAngleDeg(straightedge?.angleDeg ?? 0);

  const rad = angleDeg * DEG2RAD;
  const ux = Math.cos(rad);
  const uy = Math.sin(rad);
  // Perpendicular unit vector pointing from alignment edge into the ruler body
  const nx = Math.sin(rad);
  const ny = -Math.cos(rad);

  const halfL = length / 2;
  const halfW = width / 2;

  return {
    cx,
    cy,
    angleDeg,
    length,
    width,
    handleOffset,
    ux,
    uy,
    nx,
    ny,
    edgeStart: { x: cx - ux * halfL, y: cy - uy * halfL },
    edgeEnd: { x: cx + ux * halfL, y: cy + uy * halfL },
    moveHandle: {
      x: cx + nx * halfW,
      y: cy + ny * halfW,
    },
    leftRotHandle: {
      x: cx - ux * handleOffset + nx * halfW,
      y: cy - uy * handleOffset + ny * halfW,
    },
    rightRotHandle: {
      x: cx + ux * handleOffset + nx * halfW,
      y: cy + uy * handleOffset + ny * halfW,
    },
  };
}

/**
 * Compute new straightedge angle from relative angular drag around pivot (cx, cy).
 * Works identically for left and right rotation handles with zero initial jump.
 */
export function computeStraightedgeRotatedAngle({
  cx,
  cy,
  startWorld,
  curWorld,
  startAngleDeg,
  snapThresholdDeg = STRAIGHTEDGE_SNAP_DEG,
}) {
  const startAng = Math.atan2(startWorld.y - cy, startWorld.x - cx) * RAD2DEG;
  const curAng = Math.atan2(curWorld.y - cy, curWorld.x - cx) * RAD2DEG;
  const delta = normalizeAngleDeg(curAng - startAng);
  const raw = normalizeAngleDeg(startAngleDeg + delta);
  return snapCardinalAngleDeg(raw, snapThresholdDeg);
}

/**
 * Format displayed straightedge angle (e.g. "0.0°", "32.5°", "-18.0°").
 */
export function formatStraightedgeAngle(angleDeg) {
  const norm = normalizeAngleDeg(angleDeg ?? 0);
  const val = Math.abs(norm) < 0.05 ? 0 : norm;
  return `${val.toFixed(1)}°`;
}
