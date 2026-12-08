/**
 * Pure physics model for Unit A: Pinhole Camera Imaging (針孔成像).
 * Zero DOM dependencies. World coordinates in cm:
 *   x in [-320, 320], optical axis y = 0, +y upward.
 *   objectX < pinholeX < screenX.
 */

import { clamp } from './optics.js';

export const PINHOLE_LIMITS = Object.freeze({
  objectX: { min: -285, max: -80, default: -210 },
  pinholeX: { min: -110, max: 60, default: -30 },
  screenX: { min: 40, max: 195, default: 140 },
  minGap: 28,
  objectHeight: { min: 22, max: 92, default: 54 },
  apertureD: { min: 1, max: 52, step: 1, default: 4 },
  doubleHoleOffset: 24,
});

export const HOLE_SHAPES = Object.freeze({
  CIRCLE: 'circle',
  TRIANGLE: 'triangle',
  SQUARE: 'square',
});

/**
 * Compute exact pinhole camera geometry, rays, blur radius, brightness, and 2D screen image projection.
 */
export function computePinholeState({
  objectX = PINHOLE_LIMITS.objectX.default,
  pinholeX = PINHOLE_LIMITS.pinholeX.default,
  screenX = PINHOLE_LIMITS.screenX.default,
  objectHeight = PINHOLE_LIMITS.objectHeight.default,
  apertureD = PINHOLE_LIMITS.apertureD.default,
  holeShape = HOLE_SHAPES.CIRCLE,
  holeMode = 'single', // 'single' | 'double'
  objectKind = 'f-letter', // 'candle' | 'f-letter' | 'arrow'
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
  // Relative image brightness grows with hole area and drops slightly with distance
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

  // Object spans vertically from yBottom = -hO/2 to yTop = +hO/2 centered on axis (symmetric for clean ray tracing)
  const objTopY = hO / 2;
  const objBotY = -hO / 2;

  const holeYs =
    holeMode === 'double'
      ? [PINHOLE_LIMITS.doubleHoleOffset, -PINHOLE_LIMITS.doubleHoleOffset]
      : [0];

  const projections = holeYs.map((holeY, idx) => {
    // Ray from object top (oX, objTopY) through (pX, holeY) hits screen at sX:
    const imgTopY = holeY + (holeY - objTopY) * magnification;
    const imgBotY = holeY + (holeY - objBotY) * magnification;
    const imgCenterY = (imgTopY + imgBotY) / 2;

    return {
      index: idx,
      holeY,
      imgTopY,
      imgBotY,
      imgCenterY,
      rays: [
        {
          kind: 'top',
          from: { x: oX, y: objTopY },
          through: { x: pX, y: holeY },
          to: { x: sX, y: imgTopY },
        },
        {
          kind: 'bottom',
          from: { x: oX, y: objBotY },
          through: { x: pX, y: holeY },
          to: { x: sX, y: imgBotY },
        },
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
