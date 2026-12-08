/**
 * Pure 3D perspective physics model for Unit A: Pinhole Camera Imaging (針孔成像 v2.1).
 * Zero DOM dependencies.
 * 3D world coordinates (cm):
 *   +x : along optical axis from object -> pinhole -> screen
 *   +y : vertical upward
 *   +z : transverse depth (out of page / right-front); -z = left-back
 * Pure 3D -> 2D oblique axonometric projection `project3D(x, y, z)` maps 3D world points
 * into 2D stage math coordinates (y upward; SVG uses svgY = -pt.y).
 */

import { clamp } from './optics.js';

export const PINHOLE_LIMITS = Object.freeze({
  objectX: { min: -245, max: -75, default: -185 },
  pinholeX: { min: -95, max: 55, default: -20 },
  screenX: { min: 40, max: 180, default: 145 },
  minGap: 28,
  objectHeight: { min: 24, max: 90, default: 58 },
  apertureD: { min: 1, max: 52, step: 1, default: 4 },
  doubleHoleOffset: 24,
});

export const HOLE_SHAPES = Object.freeze({
  CIRCLE: 'circle',
  TRIANGLE: 'triangle',
  SQUARE: 'square',
});

export const PINHOLE_RAY_META = Object.freeze({
  top: { id: 'top', color: '#fde047', label: '黃 上→下' },
  bottom: { id: 'bottom', color: '#fb923c', label: '橘 下→上' },
  left: { id: 'left', color: '#38bdf8', label: '青 左→右' },
  right: { id: 'right', color: '#f472b6', label: '粉 右→左' },
});

export const PROJECT_3D_SCALE_X = 0.9;
export const PROJECT_3D_SKEW_X = 0.56;
export const PROJECT_3D_SKEW_Y = -0.34;

/**
 * Pure 3D -> 2D axonometric perspective projection (zero DOM).
 * Input: 3D world (x, y, z) with +y upward.
 * Output: 2D stage math coordinates { x, y } with +y upward (SVG y = -pt.y).
 */
export function project3D(x, y, z = 0) {
  return {
    x: x * PROJECT_3D_SCALE_X + z * PROJECT_3D_SKEW_X,
    y: y + z * PROJECT_3D_SKEW_Y,
  };
}

/**
 * Compute exact 3D pinhole camera geometry, 4 color-coded 3D straight rays per hole
 * (top->bottom, bottom->top, left(-z)->right(+z), right(+z)->left(-z)),
 * blur radius, brightness, and 3D/2D screen image projections.
 */
export function computePinholeState({
  objectX = PINHOLE_LIMITS.objectX.default,
  pinholeX = PINHOLE_LIMITS.pinholeX.default,
  screenX = PINHOLE_LIMITS.screenX.default,
  objectHeight = PINHOLE_LIMITS.objectHeight.default,
  apertureD = PINHOLE_LIMITS.apertureD.default,
  holeShape = HOLE_SHAPES.CIRCLE,
  holeMode = 'single', // 'single' | 'double'
  objectKind = 'f-letter', // 'f-letter' | 'candle' | 'arrow'
}) {
  const gap = PINHOLE_LIMITS.minGap;
  const oX = clamp(objectX, PINHOLE_LIMITS.objectX.min, pinholeX - gap);
  const pX = clamp(pinholeX, oX + gap, screenX - gap);
  const sX = clamp(screenX, pX + gap, PINHOLE_LIMITS.screenX.max);
  const hO = clamp(objectHeight, PINHOLE_LIMITS.objectHeight.min, PINHOLE_LIMITS.objectHeight.max);
  const d = clamp(apertureD, PINHOLE_LIMITS.apertureD.min, PINHOLE_LIMITS.apertureD.max);

  const u = pX - oX;
  const v = sX - pX;
  const magnification = v / u;
  const imageHeight = hO * magnification;

  // Geometric circle-of-confusion radius on screen: r_blur = (d / 2) * (1 + v / u)
  const blurRadius = (d / 2) * (1 + magnification);
  const brightness = clamp(0.24 + 0.76 * Math.min(1, Math.pow(d / 18, 0.75)), 0.24, 1.0);

  let clarityCode;
  let clarityLabel;
  let propertyShort;
  if (d <= 6) {
    clarityCode = 'sharp';
    clarityLabel = '清晰但較暗';
    propertyShort = holeMode === 'double' ? '兩個倒立左右相反實像' : '倒立左右相反實像';
  } else if (d <= 22) {
    clarityCode = 'blurry';
    clarityLabel = '較亮但模糊';
    propertyShort = holeMode === 'double' ? '兩個模糊倒立實像' : '較亮但模糊實像';
  } else {
    clarityCode = 'hole-spot';
    clarityLabel = '退化為孔形亮斑';
    const shapeNames = { circle: '圓形', triangle: '三角形', square: '方形' };
    propertyShort = `退化為${shapeNames[holeShape] || '孔形'}亮斑`;
  }

  // Object spans vertically [-hO/2, +hO/2] and transversely [-objHalfW, +objHalfW]
  const objTopY = hO / 2;
  const objBotY = -hO / 2;
  const objHalfW = clamp(hO * 0.44, 16, 32);
  const imgHalfW = objHalfW * magnification;

  const holeYs =
    holeMode === 'double'
      ? [PINHOLE_LIMITS.doubleHoleOffset, -PINHOLE_LIMITS.doubleHoleOffset]
      : [0];

  const makeRay = (kind, from3D, through3D, to3D) => ({
    kind,
    color: PINHOLE_RAY_META[kind].color,
    from3D,
    through3D,
    to3D,
    from: project3D(from3D.x, from3D.y, from3D.z),
    through: project3D(through3D.x, through3D.y, through3D.z),
    to: project3D(to3D.x, to3D.y, to3D.z),
  });

  const projections = holeYs.map((holeY, idx) => {
    // Vertical inversion through (pX, holeY, 0): y_img = holeY + (holeY - y_obj) * M
    const imgTopY = holeY + (holeY - objTopY) * magnification; // image of object's TOP (now at bottom)
    const imgBotY = holeY + (holeY - objBotY) * magnification; // image of object's BOTTOM (now at top)
    const imgCenterY = holeY + holeY * magnification; // image of (oX, 0, z)

    const hole3D = { x: pX, y: holeY, z: 0 };

    return {
      index: idx,
      holeY,
      hole3D,
      imgTopY,
      imgBotY,
      imgCenterY,
      imgHalfW,
      rays: [
        // 1. Top (+y) -> Bottom (-y)
        makeRay('top', { x: oX, y: objTopY, z: 0 }, hole3D, { x: sX, y: imgTopY, z: 0 }),
        // 2. Bottom (-y) -> Top (+y)
        makeRay('bottom', { x: oX, y: objBotY, z: 0 }, hole3D, { x: sX, y: imgBotY, z: 0 }),
        // 3. Left (-z) -> Right (+z)
        makeRay('left', { x: oX, y: 0, z: -objHalfW }, hole3D, { x: sX, y: imgCenterY, z: imgHalfW }),
        // 4. Right (+z) -> Left (-z)
        makeRay('right', { x: oX, y: 0, z: objHalfW }, hole3D, { x: sX, y: imgCenterY, z: -imgHalfW }),
      ],
    };
  });

  return {
    objectX: oX,
    pinholeX: pX,
    screenX: sX,
    objectHeight: hO,
    objTopY,
    objBotY,
    objHalfW,
    imgHalfW,
    apertureD: d,
    holeShape,
    holeMode,
    objectKind,
    u,
    v,
    magnification,
    imageHeight,
    blurRadius,
    brightness,
    clarityCode,
    clarityLabel,
    propertyShort,
    holeYs,
    projections,
  };
}
