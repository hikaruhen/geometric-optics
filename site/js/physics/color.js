/**
 * Pure physics model for Unit D: Light and Color (光與顏色).
 * Zero DOM dependencies. Includes:
 *   1. Additive RGB spotlight mixing (三原色混色)
 *   2. Light × 0/1/2 Filters × Opaque Object RGB channel beam tracing (濾光片與物體)
 */

import { clamp } from './optics.js';

export const COLOR_CHANNELS = Object.freeze({
  white: { id: 'white', name: '白', rgb: [1, 1, 1], hex: '#f8fafc', code: 'RGB' },
  red: { id: 'red', name: '紅', rgb: [1, 0, 0], hex: '#ef4444', code: 'R' },
  green: { id: 'green', name: '綠', rgb: [0, 1, 0], hex: '#22c55e', code: 'G' },
  blue: { id: 'blue', name: '藍', rgb: [0, 0, 1], hex: '#3b82f6', code: 'B' },
  yellow: { id: 'yellow', name: '黃', rgb: [1, 1, 0], hex: '#facc15', code: 'RG' },
  cyan: { id: 'cyan', name: '青', rgb: [0, 1, 1], hex: '#22d3ee', code: 'GB' },
  magenta: { id: 'magenta', name: '洋紅', rgb: [1, 0, 1], hex: '#e879f9', code: 'RB' },
  black: { id: 'black', name: '黑', rgb: [0, 0, 0], hex: '#1e293b', code: '無' },
});

export const LIGHT_CHOICES = Object.freeze([
  'white',
  'red',
  'green',
  'blue',
  'yellow',
  'cyan',
  'magenta',
]);

export const FILTER_CHOICES = Object.freeze([
  { id: 'none', name: '無', rgb: [1, 1, 1], hex: 'transparent', code: '全過' },
  COLOR_CHANNELS.red,
  COLOR_CHANNELS.green,
  COLOR_CHANNELS.blue,
  COLOR_CHANNELS.yellow,
  COLOR_CHANNELS.cyan,
  COLOR_CHANNELS.magenta,
]);

export const OBJECT_CARD_CHOICES = Object.freeze([
  'red',
  'green',
  'blue',
  'yellow',
  'cyan',
  'magenta',
  'white',
  'black',
]);

/**
 * Resolve exact binary RGB tuple [r, g, b] to its canonical color metadata.
 */
export function rgbTupleToColor(rgb) {
  const [r, g, b] = rgb.map((v) => (v > 0.5 ? 1 : 0));
  for (const entry of Object.values(COLOR_CHANNELS)) {
    if (entry.rgb[0] === r && entry.rgb[1] === g && entry.rgb[2] === b) {
      return entry;
    }
  }
  return COLOR_CHANNELS.black;
}

/**
 * Additive mixing of continuous RGB intensities (0..1) for Spotlight mode.
 */
export function mixAdditiveRgb(r, g, b) {
  const cr = clamp(r, 0, 1);
  const cg = clamp(g, 0, 1);
  const cb = clamp(b, 0, 1);
  const toHex = (v) => Math.round(v * 255).toString(16).padStart(2, '0');
  const hex = `#${toHex(cr)}${toHex(cg)}${toHex(cb)}`;

  const hiR = cr >= 0.35;
  const hiG = cg >= 0.35;
  const hiB = cb >= 0.35;
  const canonical = rgbTupleToColor([hiR ? 1 : 0, hiG ? 1 : 0, hiB ? 1 : 0]);
  return {
    r: cr,
    g: cg,
    b: cb,
    hex,
    name: canonical.name === '黑' ? '暗（無光）' : `${canonical.name}光`,
    shortName: canonical.name,
    code: canonical.code,
  };
}

/**
 * Evaluate which RGB spotlights overlap and return overlap label coordinates.
 */
export function computeSpotlightMix({
  spotR = { x: -55, y: 26, intensity: 1 },
  spotG = { x: 55, y: 26, intensity: 1 },
  spotB = { x: 0, y: -42, intensity: 1 },
  radius = 74,
}) {
  const dRG = Math.hypot(spotR.x - spotG.x, spotR.y - spotG.y);
  const dGB = Math.hypot(spotG.x - spotB.x, spotG.y - spotB.y);
  const dRB = Math.hypot(spotR.x - spotB.x, spotR.y - spotB.y);

  const overlapRG = dRG < radius * 1.65 && spotR.intensity > 0.25 && spotG.intensity > 0.25;
  const overlapGB = dGB < radius * 1.65 && spotG.intensity > 0.25 && spotB.intensity > 0.25;
  const overlapRB = dRB < radius * 1.65 && spotR.intensity > 0.25 && spotB.intensity > 0.25;

  const centerX = (spotR.x + spotG.x + spotB.x) / 3;
  const centerY = (spotR.y + spotG.y + spotB.y) / 3;
  const inAllThree =
    Math.hypot(centerX - spotR.x, centerY - spotR.y) < radius * 0.92 &&
    Math.hypot(centerX - spotG.x, centerY - spotG.y) < radius * 0.92 &&
    Math.hypot(centerX - spotB.x, centerY - spotB.y) < radius * 0.92 &&
    spotR.intensity > 0.25 &&
    spotG.intensity > 0.25 &&
    spotB.intensity > 0.25;

  const centerMix = mixAdditiveRgb(
    inAllThree ? spotR.intensity : 0,
    inAllThree ? spotG.intensity : 0,
    inAllThree ? spotB.intensity : 0,
  );

  const labels = [];
  if (inAllThree) {
    labels.push({
      id: 'center',
      x: centerX,
      y: centerY,
      text: `${centerMix.shortName}(${centerMix.code})`,
      darkText: centerMix.r + centerMix.g + centerMix.b > 1.8,
    });
  }
  if (overlapRG) {
    const mx = (spotR.x + spotG.x) / 2;
    const my = (spotR.y + spotG.y) / 2 + (inAllThree ? 26 : 0);
    labels.push({ id: 'rg', x: mx, y: my, text: '黃(R+G)', darkText: true });
  }
  if (overlapGB) {
    const mx = (spotG.x + spotB.x) / 2 + (inAllThree ? 24 : 0);
    const my = (spotG.y + spotB.y) / 2 - (inAllThree ? 12 : 0);
    labels.push({ id: 'gb', x: mx, y: my, text: '青(G+B)', darkText: true });
  }
  if (overlapRB) {
    const mx = (spotR.x + spotB.x) / 2 - (inAllThree ? 24 : 0);
    const my = (spotR.y + spotB.y) / 2 - (inAllThree ? 12 : 0);
    labels.push({ id: 'rb', x: mx, y: my, text: '洋紅(R+B)', darkText: false });
  }

  return {
    spotR,
    spotG,
    spotB,
    radius,
    overlapRG,
    overlapGB,
    overlapRB,
    inAllThree,
    centerMix,
    labels,
  };
}

/**
 * Filter & Opaque Object RGB channel simulation:
 * Light -> [Filter 1] -> [Optional Filter 2] -> Opaque Object -> Reflected to Observer Eye.
 */
export function computeFilterObjectScene({
  lightId = 'white',
  filter1Id = 'none',
  filter2Enabled = false,
  filter2Id = 'none',
  objectMode = 'flower', // 'flower' (紅花綠葉白底) | 'card'
  cardColorId = 'red',
}) {
  const light = COLOR_CHANNELS[lightId] || COLOR_CHANNELS.white;
  const filter1 = FILTER_CHOICES.find((f) => f.id === filter1Id) || FILTER_CHOICES[0];
  const filter2 =
    filter2Enabled ? FILTER_CHOICES.find((f) => f.id === filter2Id) || FILTER_CHOICES[0] : FILTER_CHOICES[0];

  const afterFilter1Rgb = light.rgb.map((v, i) => (v && filter1.rgb[i] ? 1 : 0));
  const afterFilter1 = rgbTupleToColor(afterFilter1Rgb);

  const afterFilter2Rgb = afterFilter1Rgb.map((v, i) => (v && filter2.rgb[i] ? 1 : 0));
  const incidentOnObject = rgbTupleToColor(afterFilter2Rgb);

  const evaluateSurface = (surfaceName, surfaceColorId) => {
    const surf = COLOR_CHANNELS[surfaceColorId] || COLOR_CHANNELS.white;
    const reflectedRgb = afterFilter2Rgb.map((v, i) => (v && surf.rgb[i] ? 1 : 0));
    const seen = rgbTupleToColor(reflectedRgb);
    const absorbedChannels = ['R', 'G', 'B'].filter((_, i) => afterFilter2Rgb[i] === 1 && reflectedRgb[i] === 0);
    const passedChannels = ['R', 'G', 'B'].filter((_, i) => reflectedRgb[i] === 1);

    const steps = [`${light.name}(${light.code})`];
    if (filter1.id !== 'none') steps.push(`${filter1.name}濾片(過${afterFilter1.code})`);
    if (filter2Enabled && filter2.id !== 'none') steps.push(`${filter2.name}濾片(過${incidentOnObject.code})`);

    if (incidentOnObject.id === 'black') {
      steps.push('無光抵達物體');
    } else if (seen.id === 'black') {
      steps.push(`${surfaceName}吸收${absorbedChannels.join('')}`);
    } else {
      steps.push(`${surfaceName}反射${passedChannels.join('')}`);
    }
    steps.push(`${seen.name}色`);

    return {
      surfaceName,
      intrinsicColor: surf,
      reflectedRgb,
      seenColor: seen,
      absorbedChannels,
      passedChannels,
      causalText: steps.join(' → '),
    };
  };

  if (objectMode === 'flower') {
    const flower = evaluateSurface('紅花', 'red');
    const leaf = evaluateSurface('綠葉', 'green');
    const paper = evaluateSurface('白底', 'white');
    return {
      light,
      filter1,
      filter2Enabled,
      filter2,
      afterFilter1Rgb,
      afterFilter1,
      incidentRgb: afterFilter2Rgb,
      incidentOnObject,
      objectMode,
      surfaces: [flower, leaf, paper],
      primarySummary: `花:${flower.seenColor.name} 葉:${leaf.seenColor.name} 底:${paper.seenColor.name}`,
      causalText: `${flower.causalText} ｜ ${leaf.causalText}`,
    };
  }

  const cardColor = COLOR_CHANNELS[cardColorId] || COLOR_CHANNELS.red;
  const card = evaluateSurface(`${cardColor.name}色卡`, cardColor.id);
  return {
    light,
    filter1,
    filter2Enabled,
    filter2,
    afterFilter1Rgb,
    afterFilter1,
    incidentRgb: afterFilter2Rgb,
    incidentOnObject,
    objectMode,
    cardColorId: cardColor.id,
    surfaces: [card],
    primarySummary: `人眼所見：${card.seenColor.name}色`,
    causalText: card.causalText,
  };
}
