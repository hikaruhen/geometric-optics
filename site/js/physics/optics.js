/**
 * Pure geometric optics physics engine (thin lens & paraxial spherical/plane mirror).
 * Zero DOM dependencies. World coordinates in centimeters (cm):
 *   - Optical element center at (0, 0)
 *   - Principal axis at y = 0, +y upward, +x rightward
 */

export const STAGE_BOUNDS = Object.freeze({
  minX: -320,
  maxX: 320,
  minY: -165,
  maxY: 165,
});

export const PARAM_LIMITS = Object.freeze({
  focalMag: { min: 40, max: 140, step: 1, default: 80 },
  radius: { min: 60, max: 160, step: 1, default: 80 },
  refractiveIndex: { min: 1.2, max: 1.9, step: 0.01, default: 1.5 },
  diameter: { min: 60, max: 140, step: 2, default: 100 },
  objectHeight: { min: -95, max: 95, default: 56 },
  objectDist: { min: 14, max: 280 },
  screenDist: { min: 28, max: 285 },
});

export const ELEMENT_TYPES = Object.freeze({
  CONVEX_LENS: 'convex-lens',
  CONCAVE_LENS: 'concave-lens',
  CONCAVE_MIRROR: 'concave-mirror',
  CONVEX_MIRROR: 'convex-mirror',
  PLANE_MIRROR: 'plane-mirror',
});

export const ELEMENT_META = Object.freeze({
  'convex-lens': { name: '凸透鏡', kind: 'lens', converging: true, isPlane: false },
  'concave-lens': { name: '凹透鏡', kind: 'lens', converging: false, isPlane: false },
  'concave-mirror': { name: '凹面鏡', kind: 'mirror', converging: true, isPlane: false },
  'convex-mirror': { name: '凸面鏡', kind: 'mirror', converging: false, isPlane: false },
  'plane-mirror': { name: '平面鏡', kind: 'mirror', converging: false, isPlane: true },
});

export const FOCAL_TOLERANCE_CM = 1.5;
export const SNAP_THRESHOLD_CM = 3.5;
export const EQUAL_SIZE_TOLERANCE = 0.035;

export function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

export function isLensElement(elementType) {
  return ELEMENT_META[elementType]?.kind === 'lens';
}

export function isConvergingElement(elementType) {
  return Boolean(ELEMENT_META[elementType]?.converging);
}

/**
 * Compute signed focal length and derived optical parameters.
 * Lens maker formula for symmetric thin lens: |f| = R / (2 * (n - 1))
 * Spherical mirror paraxial formula: |f| = R / 2
 */
export function computeOpticalParams({
  elementType,
  controlMode = 'direct',
  focalLengthMag = PARAM_LIMITS.focalMag.default,
  radiusOfCurvature = PARAM_LIMITS.radius.default,
  refractiveIndex = PARAM_LIMITS.refractiveIndex.default,
  diameter = PARAM_LIMITS.diameter.default,
}) {
  const meta = ELEMENT_META[elementType];
  if (!meta) {
    throw new Error(`Unknown optical element type: ${elementType}`);
  }

  const D = clamp(diameter, PARAM_LIMITS.diameter.min, PARAM_LIMITS.diameter.max);
  const n = clamp(refractiveIndex, PARAM_LIMITS.refractiveIndex.min, PARAM_LIMITS.refractiveIndex.max);

  if (meta.isPlane) {
    return {
      elementType,
      signedF: Infinity,
      focalMag: Infinity,
      power: 0,
      radiusOfCurvature: Infinity,
      refractiveIndex: n,
      diameter: D,
    };
  }

  let fMag;
  let R;

  if (controlMode === 'indirect') {
    R = clamp(radiusOfCurvature, PARAM_LIMITS.radius.min, PARAM_LIMITS.radius.max);
    if (meta.kind === 'lens') {
      fMag = R / (2 * (n - 1));
    } else {
      fMag = R / 2;
    }
  } else {
    fMag = clamp(focalLengthMag, PARAM_LIMITS.focalMag.min, PARAM_LIMITS.focalMag.max);
    if (meta.kind === 'lens') {
      R = 2 * (n - 1) * fMag;
    } else {
      R = 2 * fMag;
    }
  }

  const signedF = meta.converging ? fMag : -fMag;
  return {
    elementType,
    signedF,
    focalMag: fMag,
    power: 1 / signedF,
    radiusOfCurvature: R,
    refractiveIndex: n,
    diameter: D,
  };
}

/**
 * Apply subtle magnetic snapping to F and 2F along the object side.
 */
export function applyKeyPointSnap({
  objectX,
  focalMag,
  elementType,
  snapEnabled = true,
  threshold = SNAP_THRESHOLD_CM,
}) {
  const side = objectX <= 0 ? -1 : 1;
  const rawP = clamp(Math.abs(objectX), PARAM_LIMITS.objectDist.min, PARAM_LIMITS.objectDist.max);

  if (!snapEnabled || !Number.isFinite(focalMag) || elementType === ELEMENT_TYPES.PLANE_MIRROR) {
    return { objectX: side * rawP, snappedTo: null };
  }

  if (Math.abs(rawP - focalMag) <= threshold) {
    return { objectX: side * focalMag, snappedTo: 'F' };
  }
  if (Math.abs(rawP - 2 * focalMag) <= threshold && 2 * focalMag <= PARAM_LIMITS.objectDist.max) {
    return { objectX: side * (2 * focalMag), snappedTo: '2F' };
  }
  return { objectX: side * rawP, snappedTo: null };
}

/**
 * Compute preset object X coordinate for quick-jump buttons in exploration mode.
 */
export function getPresetObjectX(preset, focalMag, side = -1) {
  const s = side >= 0 ? 1 : -1;
  if (!Number.isFinite(focalMag)) {
    return s * 140;
  }
  const maxP = PARAM_LIMITS.objectDist.max - 10;
  const minP = PARAM_LIMITS.objectDist.min + 4;
  let targetP;
  switch (preset) {
    case 'gt2f':
      targetP = Math.min(maxP, Math.max(2 * focalMag + 22, 2.55 * focalMag));
      break;
    case 'eq2f':
      targetP = Math.min(maxP, 2 * focalMag);
      break;
    case 'between':
      targetP = clamp(1.48 * focalMag, focalMag + 8, Math.min(maxP, 2 * focalMag - 8));
      break;
    case 'eqf':
      targetP = clamp(focalMag, minP, maxP);
      break;
    case 'ltf':
      targetP = clamp(0.55 * focalMag, minP, focalMag - 8);
      break;
    default:
      targetP = clamp(2.1 * focalMag, minP, maxP);
  }
  return s * targetP;
}

/**
 * Classify object distance interval relative to F and 2F.
 */
export function classifyObjectPosition(p, focalMag, elementType) {
  if (elementType === ELEMENT_TYPES.PLANE_MIRROR || !Number.isFinite(focalMag)) {
    return {
      code: 'plane-front',
      shortLabel: '鏡前任意位置',
      fullLabel: '鏡前任意位置',
    };
  }

  if (Math.abs(p - focalMag) <= FOCAL_TOLERANCE_CM) {
    return { code: 'eqf', shortLabel: '= F', fullLabel: '焦點上 (= F)' };
  }
  if (Math.abs(p - 2 * focalMag) <= FOCAL_TOLERANCE_CM * 1.4) {
    return { code: 'eq2f', shortLabel: '= 2F', fullLabel: '二倍焦距上 (= 2F)' };
  }
  if (p > 2 * focalMag) {
    return { code: 'gt2f', shortLabel: '> 2F', fullLabel: '二倍焦距外 (> 2F)' };
  }
  if (p > focalMag) {
    return { code: 'between', shortLabel: 'F ~ 2F', fullLabel: '焦點與二倍焦距間 (F~2F)' };
  }
  return { code: 'ltf', shortLabel: '< F', fullLabel: '焦點內 (< F)' };
}

/**
 * Classify image position interval and side relative to optical element.
 */
export function classifyImagePosition({ elementType, focalMag, status, p, q, imageType }) {
  if (status === 'no-image') {
    return {
      code: 'infinity',
      label: '無窮遠（不成像）',
    };
  }
  if (status !== 'ok') {
    return {
      code: 'invalid',
      label: '—',
    };
  }

  const lens = isLensElement(elementType);
  if (elementType === ELEMENT_TYPES.PLANE_MIRROR) {
    return {
      code: 'behind-equal',
      label: '鏡後與物等距',
    };
  }

  const absQ = Math.abs(q);
  if (lens) {
    if (imageType === 'real') {
      if (Math.abs(absQ - 2 * focalMag) <= Math.max(2.2, 0.03 * focalMag)) {
        return { code: 'opp-eq2f', label: '異側二倍焦距上 (= 2F)' };
      }
      if (absQ > 2 * focalMag) {
        return { code: 'opp-gt2f', label: '異側二倍焦距外 (> 2F)' };
      }
      return { code: 'opp-between', label: '異側焦點與二倍焦距間 (F~2F)' };
    }
    // Virtual lens image (same side as object)
    if (elementType === ELEMENT_TYPES.CONCAVE_LENS) {
      return { code: 'same-ltf', label: '同側焦點內 (< F)' };
    }
    return { code: 'same-behind-object', label: '同側物體後方' };
  }

  // Spherical mirror
  if (imageType === 'real') {
    if (Math.abs(absQ - 2 * focalMag) <= Math.max(2.2, 0.03 * focalMag)) {
      return { code: 'front-eq2f', label: '鏡前二倍焦距上 (= 2F)' };
    }
    if (absQ > 2 * focalMag) {
      return { code: 'front-gt2f', label: '鏡前二倍焦距外 (> 2F)' };
    }
    return { code: 'front-between', label: '鏡前焦點與二倍焦距間 (F~2F)' };
  }

  if (elementType === ELEMENT_TYPES.CONVEX_MIRROR) {
    return { code: 'behind-ltf', label: '鏡後焦點內 (< F)' };
  }
  return { code: 'behind-magnified', label: '鏡後（較物距遠）' };
}

/**
 * Build standard Chinese description of image properties.
 */
export function describeImageProperties({ status, orientation, sizeRelation, imageType, objectY }) {
  if (status === 'no-image') {
    return { code: 'no-image', label: '平行光不成像' };
  }
  if (status !== 'ok') {
    return { code: 'invalid', label: '—' };
  }
  if (Math.abs(objectY) < 1e-6) {
    return {
      code: `axis-point-${imageType}`,
      label: imageType === 'real' ? '主軸上點實像（像高 0 cm）' : '主軸上點虛像（像高 0 cm）',
    };
  }

  const orientText = orientation === 'upright' ? '正立' : '倒立';
  const sizeText =
    sizeRelation === 'magnified' ? '放大' : sizeRelation === 'diminished' ? '縮小' : '等大';
  const typeText = imageType === 'real' ? '實像' : '虛像';
  return {
    code: `${orientation}-${sizeRelation}-${imageType}`,
    label: `${orientText}${sizeText}${typeText}`,
  };
}

/**
 * Core thin-lens & paraxial-mirror imaging calculation.
 * Orientation-independent: works identically whether object is on left (x < 0) or right (x > 0).
 */
export function computeImage({
  elementType,
  signedF,
  objectX,
  objectY,
  diameter = PARAM_LIMITS.diameter.default,
}) {
  const meta = ELEMENT_META[elementType];
  if (!meta) {
    throw new Error(`Unknown optical element type: ${elementType}`);
  }

  const objectSide = objectX <= 0 ? -1 : 1;
  const p = Math.abs(objectX);
  const focalMag = Number.isFinite(signedF) ? Math.abs(signedF) : Infinity;
  const realSide = meta.kind === 'lens' ? -objectSide : objectSide;
  const brightness = clamp(Math.pow(diameter / 100, 1.35), 0.35, 1.0);
  const objectPosition = classifyObjectPosition(p, focalMag, elementType);

  if (p < 1e-6) {
    return {
      status: 'invalid',
      reason: '物體不可位於光學元件平面上',
      elementType,
      objectSide,
      realSide,
      p: 0,
      q: null,
      imageX: null,
      imageY: null,
      magnification: null,
      absMagnification: null,
      imageType: null,
      orientation: null,
      sizeRelation: null,
      brightness,
      objectPosition,
      imagePosition: { code: 'invalid', label: '—' },
      properties: { code: 'invalid', label: '—' },
    };
  }

  if (meta.isPlane || !Number.isFinite(signedF)) {
    const q = -p;
    const imageX = realSide * q; // Opposite side of mirror, symmetric across x = 0
    const M = 1;
    const imageY = objectY;
    const imagePosition = classifyImagePosition({
      elementType,
      focalMag: Infinity,
      status: 'ok',
      p,
      q,
      imageType: 'virtual',
    });
    const properties = describeImageProperties({
      status: 'ok',
      orientation: 'upright',
      sizeRelation: 'equal',
      imageType: 'virtual',
      objectY,
    });
    return {
      status: 'ok',
      reason: null,
      elementType,
      objectSide,
      realSide,
      p,
      q,
      imageX,
      imageY,
      magnification: M,
      absMagnification: 1,
      imageType: 'virtual',
      orientation: 'upright',
      sizeRelation: 'equal',
      brightness,
      objectPosition,
      imagePosition,
      properties,
    };
  }

  // Focal point singularity for converging elements (convex lens, concave mirror)
  if (signedF > 0 && Math.abs(p - signedF) <= FOCAL_TOLERANCE_CM) {
    return {
      status: 'no-image',
      reason: '平行光不成像',
      elementType,
      objectSide,
      realSide,
      p,
      q: Infinity,
      imageX: null,
      imageY: null,
      magnification: null,
      absMagnification: null,
      imageType: 'none',
      orientation: null,
      sizeRelation: null,
      brightness,
      objectPosition,
      imagePosition: classifyImagePosition({
        elementType,
        focalMag,
        status: 'no-image',
        p,
        q: Infinity,
        imageType: 'none',
      }),
      properties: describeImageProperties({ status: 'no-image', objectY }),
    };
  }

  const q = (p * signedF) / (p - signedF);
  const imageX = realSide * q;
  const M = -q / p;
  const absM = Math.abs(M);
  const rawImageY = M * objectY;
  const imageY = rawImageY === 0 ? 0 : rawImageY;
  const imageType = q > 0 ? 'real' : 'virtual';
  const orientation = M >= 0 ? 'upright' : 'inverted';
  const sizeRelation =
    Math.abs(absM - 1) <= EQUAL_SIZE_TOLERANCE
      ? 'equal'
      : absM > 1
        ? 'magnified'
        : 'diminished';

  const imagePosition = classifyImagePosition({
    elementType,
    focalMag,
    status: 'ok',
    p,
    q,
    imageType,
  });
  const properties = describeImageProperties({
    status: 'ok',
    orientation,
    sizeRelation,
    imageType,
    objectY,
  });

  return {
    status: 'ok',
    reason: null,
    elementType,
    objectSide,
    realSide,
    p,
    q,
    imageX,
    imageY,
    magnification: M,
    absMagnification: absM,
    imageType,
    orientation,
    sizeRelation,
    brightness,
    objectPosition,
    imagePosition,
    properties,
  };
}

/**
 * Extend a ray starting at (x0, y0) along direction (dx, dy) to the stage bounding box.
 */
function extendRayToBounds(x0, y0, dx, dy, bounds = STAGE_BOUNDS) {
  const margin = 40;
  const minX = bounds.minX - margin;
  const maxX = bounds.maxX + margin;
  const minY = bounds.minY - margin;
  const maxY = bounds.maxY + margin;

  const norm = Math.hypot(dx, dy);
  if (norm < 1e-9) {
    return { x: x0, y: y0 };
  }
  const ux = dx / norm;
  const uy = dy / norm;

  let bestT = Infinity;
  if (ux > 1e-9) bestT = Math.min(bestT, (maxX - x0) / ux);
  else if (ux < -1e-9) bestT = Math.min(bestT, (minX - x0) / ux);

  if (uy > 1e-9) bestT = Math.min(bestT, (maxY - y0) / uy);
  else if (uy < -1e-9) bestT = Math.min(bestT, (minY - y0) / uy);

  if (!Number.isFinite(bestT) || bestT < 0) bestT = 800;
  return { x: x0 + ux * bestT, y: y0 + uy * bestT };
}

/**
 * Trace optical rays from a source point (objectX, objectY) through/off the optical element.
 * Supports rayMode: 'principal' | 'marginal' | 'many' | 'none'.
 */
export function traceRays({
  elementType,
  signedF,
  diameter = PARAM_LIMITS.diameter.default,
  objectX,
  objectY,
  rayMode = 'marginal',
  imageResult = null,
}) {
  if (rayMode === 'none') {
    return [];
  }

  const img =
    imageResult ||
    computeImage({
      elementType,
      signedF,
      objectX,
      objectY,
      diameter,
    });

  if (img.status === 'invalid') {
    return [];
  }

  const halfD = (diameter / 2) * 0.96;
  const focalMag = Number.isFinite(signedF) ? Math.abs(signedF) : Infinity;
  const hitSpecs = [];

  if (rayMode === 'principal') {
    // 1. Parallel to principal axis -> hits element at y = objectY
    hitSpecs.push({ yHit: objectY, kind: 'parallel' });
    // 2. Through optical center (lens) or vertex (mirror) -> hits at y = 0
    hitSpecs.push({ yHit: 0, kind: 'center' });
    // 3. Through focal point (for curved elements when not at F)
    if (Number.isFinite(signedF) && img.status === 'ok') {
      // Focal point governing ray 3:
      // Convex lens: object-side F at (objectSide * f, 0)
      // Concave lens: opposite-side virtual F at (-objectSide * |f|, 0)
      // Concave mirror: mirror-front F at (objectSide * f, 0)
      // Convex mirror: mirror-back virtual F at (-objectSide * |f|, 0)
      const f3x = isConvergingElement(elementType) ? img.objectSide * focalMag : -img.objectSide * focalMag;
      const denom = objectX - f3x;
      if (Math.abs(denom) > 2.5) {
        const yHit3 = objectY * (-f3x / denom);
        if (Math.abs(yHit3) <= 240) {
          hitSpecs.push({ yHit: yHit3, kind: 'focal' });
        }
      }
    }
  } else if (rayMode === 'marginal') {
    hitSpecs.push({ yHit: halfD, kind: 'marginal-top' });
    hitSpecs.push({ yHit: 0, kind: 'marginal-center' });
    hitSpecs.push({ yHit: -halfD, kind: 'marginal-bottom' });
  } else if (rayMode === 'many') {
    const count = 11;
    for (let i = 0; i < count; i += 1) {
      const t = i / (count - 1);
      const yHit = halfD - t * (2 * halfD);
      hitSpecs.push({ yHit, kind: 'many' });
    }
  }

  const rays = [];
  for (const spec of hitSpecs) {
    const pStart = { x: objectX, y: objectY };
    const pHit = { x: 0, y: spec.yHit };

    let outDx;
    let outDy;
    let virtualExt = null;

    if (img.status === 'no-image') {
      // All outgoing rays emerge parallel to the central / vertex ray
      // For convex lens: central ray continues from (objectX, objectY) through (0, 0) -> dx = -objectX = realSide * p, dy = -objectY
      // For concave mirror: ray hitting vertex (0,0) reflects with dx = realSide * p, dy = -objectY
      outDx = img.realSide * img.p;
      outDy = -objectY;
    } else if (img.imageType === 'real') {
      // Outgoing ray passes directly through the real image point (imageX, imageY)
      outDx = img.imageX;
      outDy = img.imageY - spec.yHit;
    } else {
      // Virtual image: outgoing ray diverges away from (imageX, imageY) into realSide
      outDx = -img.imageX;
      outDy = spec.yHit - img.imageY;
      virtualExt = [pHit, { x: img.imageX, y: img.imageY }];
    }

    // Ensure outgoing ray strictly travels into realSide
    if (outDx * img.realSide < 0) {
      outDx = -outDx;
      outDy = -outDy;
    }

    const pEnd = extendRayToBounds(pHit.x, pHit.y, outDx, outDy);
    rays.push({
      kind: spec.kind,
      yHit: spec.yHit,
      incident: [pStart, pHit],
      outgoing: [pHit, pEnd],
      virtualExt,
    });
  }

  return rays;
}

/**
 * Compute projection screen illumination spot for the Lens + Light Lamp object.
 * Models circle of confusion based on lens aperture and defocus distance.
 */
export function computeScreenSpot({
  lampX,
  lampY,
  screenX,
  diameter = PARAM_LIMITS.diameter.default,
  imageResult,
}) {
  if (!imageResult || imageResult.status === 'invalid') {
    return {
      canFocus: false,
      isFocused: false,
      spotY: 0,
      spotRadius: 40,
      intensity: 0.08,
      defocusCm: null,
      statusText: '無法於紙屏聚焦',
    };
  }

  const s = Math.abs(screenX);
  const halfD = diameter / 2;

  // Screen must be on realSide (opposite side of lamp for lenses)
  if (screenX * imageResult.realSide <= 0) {
    return {
      canFocus: false,
      isFocused: false,
      spotY: lampY,
      spotRadius: halfD,
      intensity: 0.05,
      defocusCm: null,
      statusText: '紙屏位於入射側',
    };
  }

  // Central ray intersection at screenX
  const centralY = lampY * (screenX / lampX);

  if (imageResult.status === 'no-image') {
    // Parallel beam of width ~ diameter
    return {
      canFocus: false,
      isFocused: false,
      spotY: centralY,
      spotRadius: clamp(halfD * 0.9, 24, 75),
      intensity: 0.22,
      defocusCm: null,
      statusText: '平行光不成像，紙屏呈散射光斑',
    };
  }

  if (imageResult.imageType !== 'real') {
    // Diverging rays from virtual image at |q| behind lens
    const absQ = Math.abs(imageResult.q);
    const radius = clamp(halfD * ((s + absQ) / Math.max(15, absQ)), 28, 95);
    return {
      canFocus: false,
      isFocused: false,
      spotY: centralY,
      spotRadius: radius,
      intensity: clamp(14 / radius, 0.08, 0.24),
      defocusCm: null,
      statusText: '虛像無法投射聚焦於紙屏',
    };
  }

  // Real image formed at q > 0 on realSide
  const defocusCm = Math.abs(s - imageResult.q);
  const sharpRadius = 4.2;
  const geomBlur = halfD * (defocusCm / Math.max(12, imageResult.q));
  const spotRadius = clamp(Math.hypot(sharpRadius, geomBlur), sharpRadius, 92);
  const apertureFactor = clamp(Math.pow(diameter / 100, 1.35), 0.4, 1.25);
  const focusFactor = Math.pow(sharpRadius / spotRadius, 1.05);
  const intensity = clamp(focusFactor * apertureFactor, 0.1, 1.0);
  const isFocused = defocusCm <= 6.5;

  return {
    canFocus: true,
    isFocused,
    spotY: centralY,
    spotRadius,
    intensity,
    defocusCm,
    statusText: isFocused
      ? '紙屏已聚焦：呈現清晰實像亮點'
      : `紙屏偏離實像位置 ${Math.round(defocusCm)} cm（光斑模糊）`,
  };
}
