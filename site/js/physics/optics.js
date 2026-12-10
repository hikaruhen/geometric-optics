/**
 * Pure geometric optics physics engine (thin lens & paraxial spherical/plane mirror).
 * Zero DOM dependencies. World coordinates in centimeters (cm):
 *   - Optical element vertex/center at (0, 0)
 *   - Principal axis at y = 0, +y upward, +x rightward
 */

export const STAGE_BOUNDS = Object.freeze({
  minX: -320,
  maxX: 320,
  minY: -165,
  maxY: 165,
});

export const PARAM_LIMITS = Object.freeze({
  // Max direct focal length 115 cm ensures 2F = 230 cm < objectDist.max (280 cm),
  // so clicking "> 2F" ALWAYS satisfies p > 2F strictly.
  focalMag: { min: 40, max: 115, step: 1, default: 80 },
  // Lens indirect limits: R in [60, 110], n in [1.45, 1.95] -> |f| in [31.6, 122.2] cm (always inside stage!)
  lensRadius: { min: 60, max: 110, step: 1, default: 80 },
  // Mirror indirect limits: R in [80, 230] -> |f| = R/2 in [40, 115] cm
  mirrorRadius: { min: 80, max: 230, step: 2, default: 160 },
  refractiveIndex: { min: 1.45, max: 1.95, step: 0.01, default: 1.5 },
  diameter: { min: 60, max: 140, step: 2, default: 100 },
  objectHeight: { min: -95, max: 95, default: 44 },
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
export const SCREEN_HALF_HEIGHT_CM = 74;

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
 * Determine horizontal flip (flipX) for rendered images (v2.2.1):
 *   - Real images ALWAYS rotate 180° (vertically inverted + horizontally flipped, flipX = true)
 *   - Virtual images flip horizontally in mirrors (face-to-face) and do NOT flip in lenses
 */
export function shouldFlipImageX(elementType, imageType) {
  return !isLensElement(elementType) || imageType === 'real';
}

/**
 * Return which sides (-1 = left, +1 = right) have physical/virtual F & 2F points.
 * - Lenses: both sides [-1, 1]
 * - Concave mirror (reflecting left): mirror-front left [-1] only
 * - Convex mirror (reflecting left): mirror-back right [1] only
 * - Plane mirror: none []
 */
export function getFocalSides(elementType) {
  if (isLensElement(elementType)) return [-1, 1];
  if (elementType === ELEMENT_TYPES.CONCAVE_MIRROR) return [-1];
  if (elementType === ELEMENT_TYPES.CONVEX_MIRROR) return [1];
  return [];
}

/**
 * Paraxial shallow-arc sagitta (cm) at mirror rim y = ±D/2.
 * Shared single source of truth between SVG curve rendering and ray-surface hit points.
 */
export function getMirrorSagitta(elementType, focalMag) {
  if (
    elementType !== ELEMENT_TYPES.CONCAVE_MIRROR &&
    elementType !== ELEMENT_TYPES.CONVEX_MIRROR
  ) {
    return 0;
  }
  const invF = Number.isFinite(focalMag) ? clamp(80 / focalMag, 0.55, 1.8) : 1;
  return clamp(4.2 + 2.6 * invF, 4.5, 8.2);
}

/**
 * Exact x-coordinate of the reflective surface at height y (for |y| <= D/2).
 * Matches the quadratic Bezier curve M (edgeX, -D/2) Q (-edgeX, 0) (edgeX, +D/2):
 *   x(y) = edgeX * (y / (D/2))^2
 * Vertex at y = 0 is strictly x = 0. Outside physical aperture returns 0 (ideal principal plane).
 */
export function getMirrorSurfaceX(elementType, y, focalMag, diameter = PARAM_LIMITS.diameter.default) {
  const halfD = diameter / 2;
  if (Math.abs(y) > halfD) return 0;
  if (elementType === ELEMENT_TYPES.CONCAVE_MIRROR) {
    const sag = getMirrorSagitta(elementType, focalMag);
    const u = y / halfD;
    return -sag * u * u;
  }
  if (elementType === ELEMENT_TYPES.CONVEX_MIRROR) {
    const sag = getMirrorSagitta(elementType, focalMag);
    const u = y / halfD;
    return sag * u * u;
  }
  return 0;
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
  radiusOfCurvature = null,
  refractiveIndex = PARAM_LIMITS.refractiveIndex.default,
  diameter = PARAM_LIMITS.diameter.default,
}) {
  const meta = ELEMENT_META[elementType];
  if (!meta) {
    throw new Error(`Unknown optical element type: ${elementType}`);
  }

  const D = clamp(diameter, PARAM_LIMITS.diameter.min, PARAM_LIMITS.diameter.max);
  const n = clamp(
    refractiveIndex,
    PARAM_LIMITS.refractiveIndex.min,
    PARAM_LIMITS.refractiveIndex.max,
  );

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
    if (meta.kind === 'lens') {
      const rawR = radiusOfCurvature ?? PARAM_LIMITS.lensRadius.default;
      R = clamp(rawR, PARAM_LIMITS.lensRadius.min, PARAM_LIMITS.lensRadius.max);
      fMag = R / (2 * (n - 1));
    } else {
      const rawR = radiusOfCurvature ?? PARAM_LIMITS.mirrorRadius.default;
      R = clamp(rawR, PARAM_LIMITS.mirrorRadius.min, PARAM_LIMITS.mirrorRadius.max);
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
 * Only applies when real/front-side F & 2F exist (lenses & concave mirror; not convex/plane mirror).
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
  const focalSides = getFocalSides(elementType);
  const hasObjectSideFocus = focalSides.includes(side);

  if (
    !snapEnabled ||
    !Number.isFinite(focalMag) ||
    !hasObjectSideFocus ||
    elementType === ELEMENT_TYPES.PLANE_MIRROR
  ) {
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
  if (preset === 'far') return s * 225;
  if (preset === 'mid') return s * 130;
  if (preset === 'near') return s * 52;

  if (!Number.isFinite(focalMag)) {
    return s * 140;
  }
  const maxP = PARAM_LIMITS.objectDist.max - 2;
  const minP = PARAM_LIMITS.objectDist.min + 4;
  let targetP;
  switch (preset) {
    case 'gt2f':
      // Guarantees strictly > 2F for all allowed focal lengths
      targetP = Math.min(maxP, Math.max(2 * focalMag + 22, 2.45 * focalMag));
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
 * Plane mirror & convex mirror have no front-side real F/2F -> always "鏡前任意位置".
 */
export function classifyObjectPosition(p, focalMag, elementType) {
  if (
    elementType === ELEMENT_TYPES.PLANE_MIRROR ||
    elementType === ELEMENT_TYPES.CONVEX_MIRROR ||
    !Number.isFinite(focalMag)
  ) {
    return {
      code: 'mirror-front',
      shortLabel: '物：鏡前',
      fullLabel: '鏡前任意位置',
    };
  }

  if (Math.abs(p - focalMag) <= FOCAL_TOLERANCE_CM) {
    return { code: 'eqf', shortLabel: '物：=F', fullLabel: '焦點上 (= F)' };
  }
  if (Math.abs(p - 2 * focalMag) <= FOCAL_TOLERANCE_CM * 1.4) {
    return { code: 'eq2f', shortLabel: '物：=2F', fullLabel: '二倍焦距上 (= 2F)' };
  }
  if (p > 2 * focalMag) {
    return { code: 'gt2f', shortLabel: '物：>2F', fullLabel: '二倍焦距外 (> 2F)' };
  }
  if (p > focalMag) {
    return { code: 'between', shortLabel: '物：F~2F', fullLabel: '焦點與二倍焦距間 (F~2F)' };
  }
  return { code: 'ltf', shortLabel: '物：<F', fullLabel: '焦點內 (< F)' };
}

/**
 * Classify image position interval and side relative to optical element.
 */
export function classifyImagePosition({ elementType, focalMag, status, p, q, imageType }) {
  if (status === 'no-image') {
    return {
      code: 'infinity',
      shortLabel: '像：無窮遠',
      label: '無窮遠（不成像）',
    };
  }
  if (status !== 'ok') {
    return {
      code: 'invalid',
      shortLabel: '像：—',
      label: '—',
    };
  }

  const lens = isLensElement(elementType);
  if (elementType === ELEMENT_TYPES.PLANE_MIRROR) {
    return {
      code: 'behind-equal',
      shortLabel: '像：鏡後等距',
      label: '鏡後與物等距',
    };
  }

  const absQ = Math.abs(q);
  if (lens) {
    if (imageType === 'real') {
      if (Math.abs(absQ - 2 * focalMag) <= Math.max(2.2, 0.03 * focalMag)) {
        return { code: 'opp-eq2f', shortLabel: '像：異側 =2F', label: '異側二倍焦距上 (= 2F)' };
      }
      if (absQ > 2 * focalMag) {
        return { code: 'opp-gt2f', shortLabel: '像：異側 >2F', label: '異側二倍焦距外 (> 2F)' };
      }
      return { code: 'opp-between', shortLabel: '像：異側 F~2F', label: '異側焦點與二倍焦距間 (F~2F)' };
    }
    if (elementType === ELEMENT_TYPES.CONCAVE_LENS) {
      return { code: 'same-ltf', shortLabel: '像：同側 <F', label: '同側焦點內 (< F)' };
    }
    return { code: 'same-behind-object', shortLabel: '像：同側後方', label: '同側物體後方' };
  }

  if (imageType === 'real') {
    if (Math.abs(absQ - 2 * focalMag) <= Math.max(2.2, 0.03 * focalMag)) {
      return { code: 'front-eq2f', shortLabel: '像：鏡前 =2F', label: '鏡前二倍焦距上 (= 2F)' };
    }
    if (absQ > 2 * focalMag) {
      return { code: 'front-gt2f', shortLabel: '像：鏡前 >2F', label: '鏡前二倍焦距外 (> 2F)' };
    }
    return { code: 'front-between', shortLabel: '像：鏡前 F~2F', label: '鏡前焦點與二倍焦距間 (F~2F)' };
  }

  if (elementType === ELEMENT_TYPES.CONVEX_MIRROR) {
    return { code: 'behind-ltf', shortLabel: '像：鏡後 <F', label: '鏡後焦點內 (< F)' };
  }
  return { code: 'behind-magnified', shortLabel: '像：鏡後較遠', label: '鏡後（較物距遠）' };
}

/**
 * Build standard Chinese description of image properties.
 * Uses dedicated point-source semantics for the lamp object (avoids confusing "倒立" for a point bulb).
 */
export function describeImageProperties({
  status,
  orientation,
  sizeRelation,
  imageType,
  objectY,
  objectKind = 'candle',
}) {
  if (status === 'no-image') {
    return {
      code: 'no-image',
      shortLabel: objectKind === 'lamp' ? '平行光，無法成像於紙屏' : '平行光不成像',
      label: objectKind === 'lamp' ? '平行光（無法於紙屏聚焦）' : '平行光不成像',
    };
  }
  if (status !== 'ok') {
    return { code: 'invalid', shortLabel: '—', label: '—' };
  }
  if (objectKind === 'lamp') {
    return imageType === 'real'
      ? { code: 'lamp-real-focus', shortLabel: '可聚焦實像亮點', label: '可聚焦實像亮點' }
      : { code: 'lamp-virtual-diverge', shortLabel: '虛像，無法成像於紙屏', label: '發散光（虛像，無法成像於紙屏）' };
  }
  if (Math.abs(objectY) < 1e-6) {
    return {
      code: `axis-point-${imageType}`,
      shortLabel: imageType === 'real' ? '主軸點實像' : '主軸點虛像',
      label: imageType === 'real' ? '主軸上點實像（像高 0 cm）' : '主軸上點虛像（像高 0 cm）',
    };
  }

  const orientText = orientation === 'upright' ? '正立' : '倒立';
  const sizeText =
    sizeRelation === 'magnified' ? '放大' : sizeRelation === 'diminished' ? '縮小' : '等大';
  const typeText = imageType === 'real' ? '實像' : '虛像';
  const label = `${orientText}${sizeText}${typeText}`;
  return {
    code: `${orientation}-${sizeRelation}-${imageType}`,
    shortLabel: label,
    label,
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
  objectKind = 'candle',
  objectAtInfinity = false,
}) {
  const meta = ELEMENT_META[elementType];
  if (!meta) {
    throw new Error(`Unknown optical element type: ${elementType}`);
  }

  const brightness = clamp(Math.pow(diameter / 100, 1.35), 0.35, 1.0);
  const focalMag = Number.isFinite(signedF) ? Math.abs(signedF) : Infinity;

  // v2.3: Object at infinity (parallel beam incident horizontally from left)
  if (objectAtInfinity) {
    const objectSide = -1;
    const realSide = meta.kind === 'lens' ? 1 : -1;
    const objectPosition = {
      code: 'infinity',
      shortLabel: '物：無窮遠(平行光)',
      fullLabel: '無窮遠（平行主軸光）',
    };

    if (meta.isPlane || !Number.isFinite(signedF)) {
      return {
        status: 'no-image',
        isInfinity: true,
        reason: '平行反射（不聚光）',
        elementType,
        objectSide,
        realSide,
        p: Infinity,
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
        imagePosition: {
          code: 'infinity',
          shortLabel: '像：無窮遠',
          label: '無窮遠（平行反射）',
        },
        properties: {
          code: 'infinity-plane-parallel',
          shortLabel: '平行反射（不聚光）',
          label: '平行反射（不聚光）',
        },
      };
    }

    const isReal = meta.converging;
    const q = isReal ? focalMag : -focalMag;
    const imageX = realSide * q;
    const imagePosition =
      elementType === ELEMENT_TYPES.CONVEX_LENS
        ? { code: 'opp-eqf', shortLabel: '像：異側焦點上(=F)', label: '異側焦點上 (= F)' }
        : elementType === ELEMENT_TYPES.CONCAVE_LENS
          ? { code: 'same-eqf', shortLabel: '像：同側焦點上(=F)', label: '同側焦點上 (= F)' }
          : elementType === ELEMENT_TYPES.CONCAVE_MIRROR
            ? { code: 'front-eqf', shortLabel: '像：鏡前焦點上(=F)', label: '鏡前焦點上 (= F)' }
            : { code: 'behind-eqf', shortLabel: '像：鏡後焦點上(=F)', label: '鏡後焦點上 (= F)' };

    const properties = isReal
      ? {
          code: 'infinity-real-focus',
          shortLabel: '焦點上實像亮點（聚光）',
          label: '焦點上實像亮點（聚光）',
        }
      : {
          code: 'infinity-virtual-focus',
          shortLabel: '焦點上點虛像（發散）',
          label: '焦點上點虛像（發散）',
        };

    return {
      status: 'ok',
      isInfinity: true,
      reason: null,
      elementType,
      objectSide,
      realSide,
      p: Infinity,
      q,
      imageX,
      imageY: 0,
      magnification: 0,
      absMagnification: 0,
      imageType: isReal ? 'real' : 'virtual',
      orientation: null,
      sizeRelation: 'point',
      brightness,
      objectPosition,
      imagePosition,
      properties,
    };
  }

  const objectSide = objectX <= 0 ? -1 : 1;
  const p = Math.abs(objectX);
  const realSide = meta.kind === 'lens' ? -objectSide : objectSide;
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
    const imageX = realSide * q;
    const M = 1;
    const imageY = objectY === 0 ? 0 : objectY;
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
      objectKind,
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
      properties: describeImageProperties({ status: 'no-image', objectY, objectKind }),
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
    objectKind,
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
 * Trace optical rays from (objectX, objectY) through/off the optical element.
 * - Spherical mirror rays hit the exact paraxial surface x = getMirrorSurfaceX(...)
 * - Principal rays hitting outside physical aperture (|yHit| > D/2) are flagged outsideAperture: true
 * - Marginal & Many rays stay strictly inside [-D/2, +D/2]
 * - Optional screenX clips outgoing lens rays hitting the opaque projection screen
 */
export function traceRays({
  elementType,
  signedF,
  diameter = PARAM_LIMITS.diameter.default,
  objectX,
  objectY,
  rayMode = 'principal',
  imageResult = null,
  screenX = null,
  screenHalfHeight = SCREEN_HALF_HEIGHT_CM,
  objectAtInfinity = false,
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
      objectAtInfinity,
    });

  if (img.status === 'invalid') {
    return [];
  }

  const halfD = diameter / 2;
  const focalMag = Number.isFinite(signedF) ? Math.abs(signedF) : Infinity;

  // v2.3: Parallel horizontal beam from left infinity (evenly distributed inside physical diameter)
  if (objectAtInfinity || img.isInfinity) {
    const beamSpan = halfD * 0.88;
    const count = rayMode === 'marginal' ? 3 : rayMode === 'many' ? 9 : 5;
    const startX = STAGE_BOUNDS.minX - 24;
    const rays = [];

    for (let i = 0; i < count; i += 1) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      const yHit = beamSpan - t * (2 * beamSpan);
      const hitX = getMirrorSurfaceX(elementType, yHit, focalMag, diameter);
      const pStart = { x: startX, y: yHit };
      const pHit = { x: hitX, y: yHit };

      let outDx;
      let outDy;
      let virtualExt = null;

      if (elementType === ELEMENT_TYPES.PLANE_MIRROR || img.status === 'no-image') {
        outDx = -1;
        outDy = 0;
      } else if (img.imageType === 'real') {
        outDx = img.imageX - pHit.x;
        outDy = 0 - pHit.y;
      } else {
        outDx = pHit.x - img.imageX;
        outDy = pHit.y - 0;
        virtualExt = [pHit, { x: img.imageX, y: 0 }];
      }

      if (outDx * img.realSide < 0) {
        outDx = -outDx;
        outDy = -outDy;
      }

      let pEnd = extendRayToBounds(pHit.x, pHit.y, outDx, outDy);
      let blockedByScreen = false;

      if (
        typeof screenX === 'number' &&
        Number.isFinite(screenX) &&
        isLensElement(elementType) &&
        (screenX - pHit.x) * (pEnd.x - pHit.x) > 0 &&
        Math.abs(pEnd.x - pHit.x) >= Math.abs(screenX - pHit.x)
      ) {
        const tScreen = (screenX - pHit.x) / (pEnd.x - pHit.x);
        const yAtScreen = pHit.y + tScreen * (pEnd.y - pHit.y);
        if (Math.abs(yAtScreen) <= screenHalfHeight) {
          pEnd = { x: screenX, y: yAtScreen };
          blockedByScreen = true;
        }
      }

      rays.push({
        kind: 'parallel-beam',
        yHit,
        hitX,
        outsideAperture: false,
        blockedByScreen,
        incident: [pStart, pHit],
        outgoing: [pHit, pEnd],
        virtualExt,
      });
    }
    return rays;
  }

  const apertureLimit = halfD * 0.96;
  const hitSpecs = [];

  if (rayMode === 'principal') {
    hitSpecs.push({ yHit: objectY, kind: 'parallel' });
    hitSpecs.push({ yHit: 0, kind: 'center' });
    if (Number.isFinite(signedF) && img.status === 'ok') {
      const f3x = isConvergingElement(elementType)
        ? img.objectSide * focalMag
        : -img.objectSide * focalMag;
      const denom = objectX - f3x;
      if (Math.abs(denom) > 2.5) {
        const yHit3 = objectY * (-f3x / denom);
        if (Math.abs(yHit3) <= 240) {
          hitSpecs.push({ yHit: yHit3, kind: 'focal' });
        }
      }
    }
  } else if (rayMode === 'marginal') {
    hitSpecs.push({ yHit: apertureLimit, kind: 'marginal-top' });
    hitSpecs.push({ yHit: 0, kind: 'marginal-center' });
    hitSpecs.push({ yHit: -apertureLimit, kind: 'marginal-bottom' });
  } else if (rayMode === 'many') {
    const count = 11;
    for (let i = 0; i < count; i += 1) {
      const t = i / (count - 1);
      const yHit = apertureLimit - t * (2 * apertureLimit);
      hitSpecs.push({ yHit, kind: 'many' });
    }
  }

  const rays = [];
  for (const spec of hitSpecs) {
    const outsideAperture = Math.abs(spec.yHit) > halfD + 0.01;
    const hitX = outsideAperture
      ? 0
      : getMirrorSurfaceX(elementType, spec.yHit, focalMag, diameter);
    const pStart = { x: objectX, y: objectY };
    const pHit = { x: hitX, y: spec.yHit };

    let outDx;
    let outDy;
    let virtualExt = null;

    if (img.status === 'no-image') {
      outDx = img.realSide * img.p;
      outDy = -objectY;
    } else if (img.imageType === 'real') {
      outDx = img.imageX - pHit.x;
      outDy = img.imageY - pHit.y;
    } else {
      outDx = pHit.x - img.imageX;
      outDy = pHit.y - img.imageY;
      virtualExt = [pHit, { x: img.imageX, y: img.imageY }];
    }

    if (outDx * img.realSide < 0) {
      outDx = -outDx;
      outDy = -outDy;
    }

    let pEnd = extendRayToBounds(pHit.x, pHit.y, outDx, outDy);
    let blockedByScreen = false;

    // Clip outgoing rays that strike the opaque projection screen (Lens + Lamp mode)
    if (
      typeof screenX === 'number' &&
      Number.isFinite(screenX) &&
      isLensElement(elementType) &&
      !outsideAperture &&
      (screenX - pHit.x) * (pEnd.x - pHit.x) > 0 &&
      Math.abs(pEnd.x - pHit.x) >= Math.abs(screenX - pHit.x)
    ) {
      const tScreen = (screenX - pHit.x) / (pEnd.x - pHit.x);
      const yAtScreen = pHit.y + tScreen * (pEnd.y - pHit.y);
      if (Math.abs(yAtScreen) <= screenHalfHeight) {
        pEnd = { x: screenX, y: yAtScreen };
        blockedByScreen = true;
      }
    }

    rays.push({
      kind: spec.kind,
      yHit: spec.yHit,
      hitX,
      outsideAperture,
      blockedByScreen,
      incident: [pStart, pHit],
      outgoing: [pHit, pEnd],
      virtualExt,
    });
  }

  return rays;
}

/**
 * Compute projection screen illumination spot for the Lens + Light Lamp object.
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
      shortStatus: '無法成像',
      statusText: '無法於紙屏聚焦',
    };
  }

  const s = Math.abs(screenX);
  const halfD = diameter / 2;

  if (screenX * imageResult.realSide <= 0) {
    return {
      canFocus: false,
      isFocused: false,
      spotY: lampY,
      spotRadius: halfD,
      intensity: 0.05,
      defocusCm: null,
      shortStatus: '無法成像',
      statusText: '紙屏位於入射側',
    };
  }

  const centralY = imageResult.isInfinity ? 0 : lampY * (screenX / lampX);

  if (imageResult.status === 'no-image') {
    return {
      canFocus: false,
      isFocused: false,
      spotY: centralY,
      spotRadius: clamp(halfD * 0.9, 24, 68),
      intensity: 0.22,
      defocusCm: null,
      shortStatus: '無法成像',
      statusText: '平行光不成像，紙屏呈散射光斑',
    };
  }

  if (imageResult.imageType !== 'real') {
    const absQ = Math.abs(imageResult.q);
    const radius = clamp(halfD * ((s + absQ) / Math.max(15, absQ)), 28, 72);
    return {
      canFocus: false,
      isFocused: false,
      spotY: centralY,
      spotRadius: radius,
      intensity: clamp(14 / radius, 0.08, 0.24),
      defocusCm: null,
      shortStatus: '無法成像',
      statusText: '虛像無法投射聚焦於紙屏',
    };
  }

  const defocusCm = Math.abs(s - imageResult.q);
  const sharpRadius = 4.2;
  const geomBlur = halfD * (defocusCm / Math.max(12, imageResult.q));
  const spotRadius = clamp(Math.hypot(sharpRadius, geomBlur), sharpRadius, 70);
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
    shortStatus: isFocused ? '已聚焦' : `失焦 ${Math.round(defocusCm)}cm`,
    statusText: isFocused
      ? '紙屏已聚焦：呈現清晰實像亮點'
      : `紙屏偏離實像位置 ${Math.round(defocusCm)} cm（光斑模糊）`,
  };
}

/**
 * Pure helper returning element-accurate 3-color principal ray legend entries (P1-4).
 */
export function getPrincipalRayLegend(elementType) {
  if (elementType === ELEMENT_TYPES.PLANE_MIRROR) {
    return [
      { color: '#fde047', label: '黃 垂直反射' },
      { color: '#4ade80', label: '綠 過頂點' },
    ];
  }
  if (elementType === ELEMENT_TYPES.CONCAVE_LENS) {
    return [
      { color: '#fde047', label: '黃 平行→延長線過F' },
      { color: '#4ade80', label: '綠 過鏡心' },
      { color: '#fb923c', label: '橘 射向另側F→平行' },
    ];
  }
  if (elementType === ELEMENT_TYPES.CONVEX_LENS) {
    return [
      { color: '#fde047', label: '黃 平行→F' },
      { color: '#4ade80', label: '綠 過鏡心' },
      { color: '#fb923c', label: '橘 過F→平行' },
    ];
  }
  if (elementType === ELEMENT_TYPES.CONVEX_MIRROR) {
    return [
      { color: '#fde047', label: '黃 平行→延長線過F' },
      { color: '#4ade80', label: '綠 過頂點' },
      { color: '#fb923c', label: '橘 射向鏡後F→平行' },
    ];
  }
  return [
    { color: '#fde047', label: '黃 平行→F' },
    { color: '#4ade80', label: '綠 過頂點' },
    { color: '#fb923c', label: '橘 過F→平行' },
  ];
}

/**
 * Pure info-strip variable formatters (P1-8): explicit p=, q=, M= symbols.
 */
export function formatObjectDistance(p) {
  if (p === Infinity) return 'p=∞';
  if (!Number.isFinite(p)) return '—';
  return `p=${Math.round(Math.abs(p))}cm`;
}

export function formatImageDistance(img) {
  if (!img) return '—';
  if (img.status === 'no-image') return 'q=∞';
  if (img.isInfinity) {
    return img.imageType === 'virtual' ? 'q=|f|(虛)' : 'q=f';
  }
  if (img.status !== 'ok' || !Number.isFinite(img.q)) return '—';
  const suffix = img.imageType === 'virtual' ? '(虛)' : '';
  return `q=${Math.round(Math.abs(img.q))}cm${suffix}`;
}

export function formatMagnification(img) {
  if (!img || img.isInfinity || img.status !== 'ok' || img.absMagnification === null || !Number.isFinite(img.absMagnification)) {
    return img?.isInfinity ? '' : '—';
  }
  return `M=${img.absMagnification.toFixed(2)}×`;
}
