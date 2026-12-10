/**
 * Exploration view (Lens & Mirror tabs) — v1.2:
 * - Ultra-compact info strip + POE questioning toggle (👁 提問 ↔ 👁 揭曉)
 * - Maximized optical bench stage + bottom-floating quick-jump pill bar + single-line 3-color legend
 * - Single-row bottom core dock + floating ⚙ Settings drawer
 * - Zero-overlap screen-space separation between horizontal body drag & top vertical height handle
 */

import {
  ELEMENT_TYPES,
  PARAM_LIMITS,
  applyKeyPointSnap,
  clamp,
  computeImage,
  computeOpticalParams,
  computeScreenSpot,
  formatImageDistance,
  formatMagnification,
  formatObjectDistance,
  getFocalSides,
  getPresetObjectX,
  getPrincipalRayLegend,
  isLensElement,
  traceRays,
} from '../physics/optics.js';
import { renderOpticsSvg } from '../ui/optics-svg.js';
import { createHitLayer } from '../ui/hit-layer.js';
import { createStraightedgeHitTargets } from '../ui/svg-utils.js';

const LENS_ELEMENTS = [
  { type: ELEMENT_TYPES.CONVEX_LENS, label: '凸透鏡' },
  { type: ELEMENT_TYPES.CONCAVE_LENS, label: '凹透鏡' },
];

const MIRROR_ELEMENTS = [
  { type: ELEMENT_TYPES.CONCAVE_MIRROR, label: '凹面鏡' },
  { type: ELEMENT_TYPES.CONVEX_MIRROR, label: '凸面鏡' },
  { type: ELEMENT_TYPES.PLANE_MIRROR, label: '平面鏡' },
];

const LENS_OBJECTS = [
  { kind: 'candle', label: '蠟燭' },
  { kind: 'arrow', label: '箭頭' },
  { kind: 'penguin', label: '企鵝' },
  { kind: 'lamp', label: '光源' },
];

const MIRROR_OBJECTS = [
  { kind: 'candle', label: '蠟燭' },
  { kind: 'arrow', label: '箭頭' },
  { kind: 'penguin', label: '企鵝' },
];

const STANDARD_PRESETS = [
  { code: 'infinity', label: '平行光(∞)' },
  { code: 'gt2f', label: '>2F' },
  { code: 'eq2f', label: '=2F' },
  { code: 'between', label: 'F~2F' },
  { code: 'eqf', label: '=F' },
  { code: 'ltf', label: '<F' },
];

const CONVEX_MIRROR_PRESETS = [
  { code: 'infinity', label: '平行光(∞)' },
  { code: 'far', label: '遠' },
  { code: 'mid', label: '中' },
  { code: 'near', label: '近' },
];

const PLANE_MIRROR_PRESETS = [
  { code: 'infinity', label: '平行光(∞)' },
  { code: 'finite', label: '物體' },
];

export function renderRayLegend(legendEl, elementType, visible, isInfinity = false) {
  if (!visible) {
    legendEl.hidden = true;
    return;
  }
  legendEl.hidden = false;
  const items = isInfinity
    ? [{ color: '#fde047', label: '黃 平行主軸入射光束' }]
    : getPrincipalRayLegend(elementType);
  legendEl.innerHTML = items
    .map(
      (it) =>
        `<span class="ray-legend-item"><span class="ray-swatch" style="background:${it.color}"></span>${it.label}</span>`,
    )
    .join('');
}

export function createSimView(store, sharedHitLayer = null) {
  const svgEl = document.getElementById('sim-svg');
  const rayLegendEl = document.getElementById('sim-ray-legend');
  const hitOverlayEl = document.getElementById('sim-hit-layer');
  const hitLayer = sharedHitLayer || createHitLayer(svgEl, hitOverlayEl);

  const cardImgPosEl = document.getElementById('card-img-pos');
  const cardImgPropEl = document.getElementById('card-img-prop');
  const infoObjPosEl = document.getElementById('info-obj-pos');
  const infoObjNumEl = document.getElementById('info-obj-num');
  const infoImgPosEl = document.getElementById('info-img-pos');
  const infoImgNumEl = document.getElementById('info-img-num');
  const infoImgPropEl = document.getElementById('info-img-prop');
  const infoImgMagEl = document.getElementById('info-img-mag');
  const lampScreenBadgeEl = document.getElementById('lamp-screen-badge');
  const btnToggleInfo = document.getElementById('btn-toggle-info');

  const quickJumpGroupEl = document.getElementById('quick-jump-group');
  const elementSelectorEl = document.getElementById('element-selector');
  const objectSelectorEl = document.getElementById('object-selector');
  const coreSliderLabelEl = document.getElementById('core-slider-label');
  const coreSliderEl = document.getElementById('core-slider');
  const coreSliderValEl = document.getElementById('core-slider-val');
  const raySelectorEl = document.getElementById('ray-selector');

  // Settings drawer controls
  const paramModeToggleEl = document.getElementById('param-mode-toggle');
  const btnIndirectMode = document.getElementById('btn-indirect-mode');
  const drawerSlidersEl = document.getElementById('drawer-sliders');
  const layerTogglesEl = document.getElementById('layer-toggles');
  const btnSnapToggle = document.getElementById('btn-snap-toggle');
  const btnHRuler = document.getElementById('btn-hruler');
  const btnVRuler = document.getElementById('btn-vruler');
  const btnStraightedge = document.getElementById('btn-straightedge');

  let lastControlsSignature = '';

  function currentBenchKey() {
    return store.state.config.activeUnit === 'mirror' ? 'mirror' : 'lens';
  }

  btnSnapToggle.addEventListener('click', () => {
    const key = currentBenchKey();
    const bench = store.state.config[key];
    store.updateBench(key, { snapEnabled: !bench.snapEnabled });
  });

  btnHRuler.addEventListener('click', () => {
    const key = currentBenchKey();
    const bench = store.state.config[key];
    store.updateBench(key, { showHRuler: !bench.showHRuler });
  });

  btnVRuler.addEventListener('click', () => {
    const key = currentBenchKey();
    const bench = store.state.config[key];
    store.updateBench(key, { showVRuler: !bench.showVRuler });
  });

  if (btnStraightedge) {
    btnStraightedge.addEventListener('click', () => {
      const key = currentBenchKey();
      const bench = store.state.config[key];
      store.updateBench(key, { showStraightedge: !bench.showStraightedge });
    });
  }

  quickJumpGroupEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-preset]');
    if (!btn) return;
    const key = currentBenchKey();
    const bench = store.state.config[key];
    const preset = btn.dataset.preset;
    if (preset === 'infinity') {
      store.updateBench(key, { objectAtInfinity: true });
      return;
    }
    if (preset === 'finite') {
      store.updateBench(key, { objectAtInfinity: false });
      return;
    }
    const params = computeOpticalParams(bench);
    const side = bench.objectX <= 0 ? -1 : 1;
    const newX = getPresetObjectX(preset, params.focalMag, side);
    store.updateBench(key, { objectX: newX, objectAtInfinity: false });
  });

  coreSliderEl.addEventListener('input', () => {
    const key = currentBenchKey();
    const bench = store.state.config[key];
    const val = Number(coreSliderEl.value);
    if (bench.elementType === ELEMENT_TYPES.PLANE_MIRROR) {
      store.updateBench(key, { diameter: val });
    } else if (bench.controlMode === 'indirect') {
      store.updateBench(key, { radiusOfCurvature: val });
    } else {
      store.updateBench(key, { focalLengthMag: val });
    }
  });

  paramModeToggleEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-param-mode]');
    if (!btn) return;
    const key = currentBenchKey();
    store.updateBench(key, { controlMode: btn.dataset.paramMode });
  });

  raySelectorEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-ray]');
    if (!btn) return;
    const key = currentBenchKey();
    store.updateBench(key, { rayMode: btn.dataset.ray });
  });

  function renderDynamicControlShells(benchKey, bench, params) {
    const isPlane = bench.elementType === ELEMENT_TYPES.PLANE_MIRROR;
    const isDiverging =
      bench.elementType === ELEMENT_TYPES.CONVEX_MIRROR ||
      bench.elementType === ELEMENT_TYPES.CONCAVE_LENS;
    const sig = `${benchKey}|${bench.elementType}|${bench.controlMode}`;
    if (sig === lastControlsSignature) return;
    lastControlsSignature = sig;

    // Floating quick-jump pills inside stage bottom edge (v2.3: includes 平行光(∞) on all 5 elements!)
    quickJumpGroupEl.innerHTML = '';
    const list = isPlane
      ? PLANE_MIRROR_PRESETS
      : isDiverging
        ? CONVEX_MIRROR_PRESETS
        : STANDARD_PRESETS;
    for (const item of list) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pill-btn';
      b.dataset.preset = item.code;
      b.textContent = item.label;
      quickJumpGroupEl.appendChild(b);
    }

    // Core dock element selector
    const elemOpts = benchKey === 'lens' ? LENS_ELEMENTS : MIRROR_ELEMENTS;
    elementSelectorEl.innerHTML = '';
    for (const opt of elemOpts) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'seg-btn';
      b.dataset.elem = opt.type;
      b.textContent = opt.label;
      b.addEventListener('click', () => {
        store.updateBench(benchKey, { elementType: opt.type });
      });
      elementSelectorEl.appendChild(b);
    }

    // Core dock object selector
    const objOpts = benchKey === 'lens' ? LENS_OBJECTS : MIRROR_OBJECTS;
    objectSelectorEl.innerHTML = '';
    for (const opt of objOpts) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'seg-btn';
      b.dataset.obj = opt.kind;
      b.textContent = opt.label;
      b.addEventListener('click', () => {
        store.updateBench(benchKey, { objectKind: opt.kind });
      });
      objectSelectorEl.appendChild(b);
    }

    // Configure core slider range (f in direct, R in indirect, D in plane mirror)
    if (isPlane) {
      coreSliderLabelEl.textContent = 'D';
      coreSliderEl.min = String(PARAM_LIMITS.diameter.min);
      coreSliderEl.max = String(PARAM_LIMITS.diameter.max);
      coreSliderEl.step = String(PARAM_LIMITS.diameter.step);
      coreSliderEl.setAttribute('aria-label', '直徑 D 調整');
    } else if (bench.controlMode === 'indirect') {
      const rLimits = benchKey === 'lens' ? PARAM_LIMITS.lensRadius : PARAM_LIMITS.mirrorRadius;
      coreSliderLabelEl.textContent = 'R';
      coreSliderEl.min = String(rLimits.min);
      coreSliderEl.max = String(rLimits.max);
      coreSliderEl.step = String(rLimits.step);
      coreSliderEl.setAttribute('aria-label', '曲率半徑 R 調整');
    } else {
      coreSliderLabelEl.textContent = 'f';
      coreSliderEl.min = String(PARAM_LIMITS.focalMag.min);
      coreSliderEl.max = String(PARAM_LIMITS.focalMag.max);
      coreSliderEl.step = String(PARAM_LIMITS.focalMag.step);
      coreSliderEl.setAttribute('aria-label', '焦距 f 調整');
    }

    // Settings drawer parameter mode & sliders
    paramModeToggleEl.hidden = isPlane;
    btnIndirectMode.textContent = benchKey === 'lens' ? '曲率與折射率' : '曲率半徑';
    drawerSlidersEl.innerHTML = '';

    const addDrawerSlider = ({ id, label, min, max, step, value, unit, onInput }) => {
      const row = document.createElement('label');
      row.className = 'slider-row';
      row.innerHTML = `
        <span class="slider-label">${label}</span>
        <input id="${id}" class="slider-input" type="range" min="${min}" max="${max}" step="${step}" value="${value}" />
        <span id="${id}-val" class="slider-val">${value}${unit}</span>
      `;
      const input = row.querySelector('input');
      input.addEventListener('input', () => onInput(Number(input.value)));
      drawerSlidersEl.appendChild(row);
    };

    if (isPlane) {
      const note = document.createElement('div');
      note.className = 'derived-note';
      note.textContent = '平面鏡 f = ∞（焦度 1/f = 0），主列可直接調直徑 D';
      drawerSlidersEl.appendChild(note);
    } else {
      if (bench.controlMode === 'indirect') {
        const rLimits = benchKey === 'lens' ? PARAM_LIMITS.lensRadius : PARAM_LIMITS.mirrorRadius;
        addDrawerSlider({
          id: 'slider-radius',
          label: '曲率半徑 R',
          min: rLimits.min,
          max: rLimits.max,
          step: rLimits.step,
          value: clamp(Math.round(bench.radiusOfCurvature), rLimits.min, rLimits.max),
          unit: 'cm',
          onInput: (val) => store.updateBench(benchKey, { radiusOfCurvature: val }),
        });
        if (benchKey === 'lens') {
          addDrawerSlider({
            id: 'slider-n',
            label: '折射率 n',
            min: PARAM_LIMITS.refractiveIndex.min,
            max: PARAM_LIMITS.refractiveIndex.max,
            step: PARAM_LIMITS.refractiveIndex.step,
            value: bench.refractiveIndex.toFixed(2),
            unit: '',
            onInput: (val) => store.updateBench(benchKey, { refractiveIndex: val }),
          });
        }
        const derived = document.createElement('div');
        derived.id = 'derived-focal-note';
        derived.className = 'derived-note';
        derived.textContent = `換算焦距 |f| = ${params.focalMag.toFixed(1)} cm`;
        drawerSlidersEl.appendChild(derived);
      }

      addDrawerSlider({
        id: 'slider-diameter',
        label: '直徑 D',
        min: PARAM_LIMITS.diameter.min,
        max: PARAM_LIMITS.diameter.max,
        step: PARAM_LIMITS.diameter.step,
        value: Math.round(bench.diameter),
        unit: 'cm',
        onInput: (val) => store.updateBench(benchKey, { diameter: val }),
      });
    }

    // Layer toggles inside Settings drawer
    const toggles = [
      { key: 'showF', label: '焦點 F', hide: isPlane },
      { key: 'show2F', label: '2F', hide: isPlane },
      { key: 'showVirtualImage', label: '虛像', hide: false },
      { key: 'showLabels', label: '標籤', hide: false },
      { key: 'secondPointEnabled', label: '第二點', hide: false },
      {
        key: 'showGuides',
        label: '輔助線',
        hide: benchKey !== 'lens',
        title: '顯示透鏡上下邊緣的楔形偏折輔助線，幫助理解凸透鏡會聚與凹透鏡發散方向',
      },
    ];
    layerTogglesEl.innerHTML = '';
    for (const t of toggles) {
      if (t.hide) continue;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip-btn';
      b.dataset.layerKey = t.key;
      b.textContent = t.label;
      if (t.title) b.title = t.title;
      b.addEventListener('click', () => {
        const cur = store.state.config[benchKey][t.key];
        store.updateBench(benchKey, { [t.key]: !cur });
      });
      layerTogglesEl.appendChild(b);
    }
  }

  function updateInfoStrip(bench, img, screenSpot) {
    const poeHidden = !bench.showInfoCard;
    cardImgPosEl.classList.toggle('is-masked', poeHidden);
    cardImgPropEl.classList.toggle('is-masked', poeHidden);
    btnToggleInfo.classList.toggle('is-poe-active', poeHidden);
    btnToggleInfo.textContent = poeHidden ? '👁 揭曉' : '👁 提問';
    btnToggleInfo.setAttribute('aria-pressed', String(poeHidden));

    // POE Rule: ALWAYS keep Object Position visible (P1-8: explicit p=, q=, M= symbols)
    infoObjPosEl.textContent = img.objectPosition.shortLabel;
    infoObjNumEl.textContent = formatObjectDistance(img.p);

    if (poeHidden) {
      infoImgPosEl.textContent = '像：提問中';
      infoImgNumEl.textContent = '—';
      infoImgPropEl.textContent = '提問中：點揭曉';
      infoImgMagEl.textContent = '—';
      lampScreenBadgeEl.hidden = true;
      return;
    }

    infoImgPosEl.textContent = img.imagePosition.shortLabel;
    infoImgNumEl.textContent = formatImageDistance(img);

    const hiddenVirt =
      img.status === 'ok' && img.imageType === 'virtual' && !bench.showVirtualImage
        ? '（已隱）'
        : '';
    infoImgPropEl.textContent = `${img.properties.shortLabel}${hiddenVirt}`;

    if (bench.objectKind === 'lamp' && isLensElement(bench.elementType) && screenSpot) {
      infoImgMagEl.textContent = '';
      lampScreenBadgeEl.hidden = false;
      lampScreenBadgeEl.textContent = screenSpot.shortStatus;
      lampScreenBadgeEl.classList.toggle('is-focused', screenSpot.isFocused);
    } else {
      lampScreenBadgeEl.hidden = true;
      infoImgMagEl.textContent = formatMagnification(img);
    }
  }

  function syncControlActiveStates(bench, params) {
    const isPlane = bench.elementType === ELEMENT_TYPES.PLANE_MIRROR;
    const isDiverging =
      bench.elementType === ELEMENT_TYPES.CONVEX_MIRROR ||
      bench.elementType === ELEMENT_TYPES.CONCAVE_LENS;
    quickJumpGroupEl.hidden = false;
    btnSnapToggle.hidden = isPlane || isDiverging;

    btnSnapToggle.classList.toggle('is-active', bench.snapEnabled);
    btnSnapToggle.setAttribute('aria-pressed', String(bench.snapEnabled));
    btnHRuler.classList.toggle('is-active', bench.showHRuler);
    btnHRuler.setAttribute('aria-pressed', String(bench.showHRuler));
    btnVRuler.classList.toggle('is-active', bench.showVRuler);
    btnVRuler.setAttribute('aria-pressed', String(bench.showVRuler));
    if (btnStraightedge) {
      btnStraightedge.classList.toggle('is-active', Boolean(bench.showStraightedge));
      btnStraightedge.setAttribute('aria-pressed', String(Boolean(bench.showStraightedge)));
    }

    for (const b of elementSelectorEl.querySelectorAll('[data-elem]')) {
      b.classList.toggle('is-active', b.dataset.elem === bench.elementType);
    }
    for (const b of objectSelectorEl.querySelectorAll('[data-obj]')) {
      b.classList.toggle('is-active', b.dataset.obj === bench.objectKind);
    }
    for (const b of paramModeToggleEl.querySelectorAll('[data-param-mode]')) {
      b.classList.toggle('is-active', b.dataset.paramMode === bench.controlMode);
    }
    for (const b of raySelectorEl.querySelectorAll('[data-ray]')) {
      b.classList.toggle('is-active', b.dataset.ray === bench.rayMode);
    }
    for (const b of layerTogglesEl.querySelectorAll('[data-layer-key]')) {
      const on = Boolean(bench[b.dataset.layerKey]);
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', String(on));
    }

    // Sync core slider
    if (isPlane) {
      coreSliderEl.value = String(Math.round(bench.diameter));
      coreSliderValEl.textContent = `${Math.round(bench.diameter)}cm`;
    } else if (bench.controlMode === 'indirect') {
      coreSliderEl.value = String(Math.round(bench.radiusOfCurvature));
      coreSliderValEl.textContent = `${Math.round(bench.radiusOfCurvature)}cm`;
    } else {
      coreSliderEl.value = String(Math.round(bench.focalLengthMag));
      coreSliderValEl.textContent = `${Math.round(bench.focalLengthMag)}cm`;
    }

    // Sync drawer sliders
    const syncSlider = (id, val, display) => {
      const input = document.getElementById(id);
      const out = document.getElementById(`${id}-val`);
      if (input && Number(input.value) !== Number(val)) input.value = String(val);
      if (out) out.textContent = display;
    };
    syncSlider('slider-radius', Math.round(bench.radiusOfCurvature), `${Math.round(bench.radiusOfCurvature)}cm`);
    syncSlider('slider-n', bench.refractiveIndex.toFixed(2), bench.refractiveIndex.toFixed(2));
    syncSlider('slider-diameter', Math.round(bench.diameter), `${Math.round(bench.diameter)}cm`);

    const derived = document.getElementById('derived-focal-note');
    if (derived) {
      derived.textContent = `換算焦距 |f| = ${params.focalMag.toFixed(1)} cm`;
    }
  }

  function syncHitTargets(benchKey, bench, params) {
    const targets = [];
    const upright = bench.objectY >= 0;

    // 1 & 2. Primary object body/base & top height handle (finite-object mode only)
    if (!bench.objectAtInfinity) {
      targets.push({
        id: 'primary-object',
        wx: bench.objectX - 24,
        wy: bench.objectY,
        wWidth: 48,
        wHeight: Math.max(24, Math.abs(bench.objectY) + 10),
        alignY: upright ? 'top-at-wy' : 'bottom-at-wy',
        offsetPxY: upright ? 3 : -3,
        minWidthPx: 48,
        minHeightPx: 46,
        zIndex: 4,
        cursor: 'ew-resize',
        label: '水平拖曳物體底座改變物距（物高鎖定）',
        enabled: true,
        getSnapshot: () => ({ objectX: bench.objectX }),
        onDrag: (curWorld, delta, snap) => {
          const rawX = clamp(
            snap.objectX + delta.dx,
            -PARAM_LIMITS.objectDist.max,
            -PARAM_LIMITS.objectDist.min,
          );
          const snapped = applyKeyPointSnap({
            objectX: rawX,
            focalMag: params.focalMag,
            elementType: bench.elementType,
            snapEnabled: bench.snapEnabled,
          });
          store.setEphemeral({ draggingId: 'primary-object', snappedLabel: snapped.snappedTo });
          store.updateBench(benchKey, { objectX: snapped.objectX });
        },
        onCancel: (snap) => {
          store.setEphemeral({ draggingId: null, snappedLabel: null });
          if (snap) store.updateBench(benchKey, snap);
        },
        onEnd: () => {
          store.setEphemeral({ draggingId: null, snappedLabel: null });
        },
        onNudge: (dx) => {
          const nextX = clamp(bench.objectX + dx, -PARAM_LIMITS.objectDist.max, -PARAM_LIMITS.objectDist.min);
          store.updateBench(benchKey, { objectX: nextX });
        },
      });

      // 2. Top height handle: VERTICAL DRAG ONLY (0px overlap with primary-object on ALL viewports!)
      targets.push({
        id: 'primary-object-height',
        wx: bench.objectX - 18,
        wy: bench.objectY,
        wWidth: 36,
        wHeight: 24,
        alignY: upright ? 'bottom-at-wy' : 'top-at-wy',
        offsetPxY: upright ? 1 : -1,
        minWidthPx: 46,
        minHeightPx: 46,
        zIndex: 6,
        cursor: 'ns-resize',
        label: '上下拖曳頂端圓點調整物高',
        enabled: true,
        getSnapshot: () => ({ objectY: bench.objectY }),
        onDrag: (curWorld, delta, snap) => {
          const minY = bench.objectKind === 'arrow' ? PARAM_LIMITS.objectHeight.min : 18;
          const nextY = clamp(snap.objectY + delta.dy, minY, PARAM_LIMITS.objectHeight.max);
          store.setEphemeral({ draggingId: 'primary-object-height', snappedLabel: null });
          store.updateBench(benchKey, { objectY: nextY });
        },
        onCancel: (snap) => {
          store.setEphemeral({ draggingId: null, snappedLabel: null });
          if (snap) store.updateBench(benchKey, snap);
        },
        onEnd: () => {
          store.setEphemeral({ draggingId: null, snappedLabel: null });
        },
        onNudge: (dx, dy) => {
          const minY = bench.objectKind === 'arrow' ? PARAM_LIMITS.objectHeight.min : 18;
          const nextY = clamp(bench.objectY + dy, minY, PARAM_LIMITS.objectHeight.max);
          store.updateBench(benchKey, { objectY: nextY });
        },
      });
    }

    // 3. Focal Point F handle(s)
    const focalSides = getFocalSides(bench.elementType);
    if (focalSides.length > 0 && bench.showF && bench.controlMode === 'direct') {
      for (const side of focalSides) {
        const fx = side * params.focalMag;
        if (Math.abs(fx) <= 305) {
          targets.push({
            id: side < 0 ? 'focal-left' : 'focal-right',
            wx: fx - 16,
            wy: 16,
            wWidth: 32,
            wHeight: 32,
            zIndex: 5,
            cursor: 'ew-resize',
            label: side < 0 ? '拖曳左側焦點 F 調整焦距' : '拖曳右側焦點 F 調整焦距',
            enabled: true,
            getSnapshot: () => ({ focalLengthMag: bench.focalLengthMag }),
            onDrag: (curWorld, delta, snap) => {
              const nextF = clamp(
                Math.round(snap.focalLengthMag + side * delta.dx),
                PARAM_LIMITS.focalMag.min,
                PARAM_LIMITS.focalMag.max,
              );
              store.updateBench(benchKey, { focalLengthMag: nextF });
            },
            onCancel: (snap) => {
              if (snap) store.updateBench(benchKey, snap);
            },
            onNudge: (dx) => {
              const nextF = clamp(
                Math.round(bench.focalLengthMag + side * dx),
                PARAM_LIMITS.focalMag.min,
                PARAM_LIMITS.focalMag.max,
              );
              store.updateBench(benchKey, { focalLengthMag: nextF });
            },
          });
        }
      }
    }

    // 4. Projection screen (Lens + Lamp only)
    if (bench.objectKind === 'lamp' && isLensElement(bench.elementType)) {
      targets.push({
        id: 'projection-screen',
        wx: bench.screenX - 20,
        wy: 82,
        wWidth: 40,
        wHeight: 168,
        zIndex: 5,
        cursor: 'ew-resize',
        label: '拖曳紙屏觀察聚焦與散焦',
        enabled: true,
        getSnapshot: () => ({ screenX: bench.screenX }),
        onDrag: (curWorld, delta, snap) => {
          const nextSX = clamp(
            snap.screenX + delta.dx,
            PARAM_LIMITS.screenDist.min,
            PARAM_LIMITS.screenDist.max,
          );
          store.updateBench(benchKey, { screenX: nextSX });
        },
        onCancel: (snap) => {
          if (snap) store.updateBench(benchKey, snap);
        },
        onNudge: (dx) => {
          const nextSX = clamp(
            bench.screenX + dx,
            PARAM_LIMITS.screenDist.min,
            PARAM_LIMITS.screenDist.max,
          );
          store.updateBench(benchKey, { screenX: nextSX });
        },
      });
    }

    // 5. Second point (finite-object mode only)
    if (bench.secondPointEnabled && !bench.objectAtInfinity) {
      targets.push({
        id: 'second-point',
        wx: bench.secondPointX - 16,
        wy: bench.secondPointY + 16,
        wWidth: 32,
        wHeight: 32,
        zIndex: 6,
        cursor: 'grab',
        label: '拖曳第二點光源',
        enabled: true,
        getSnapshot: () => ({ secondPointX: bench.secondPointX, secondPointY: bench.secondPointY }),
        onDrag: (curWorld, delta, snap) => {
          store.updateBench(benchKey, {
            secondPointX: clamp(snap.secondPointX + delta.dx, -275, -16),
            secondPointY: clamp(snap.secondPointY + delta.dy, -110, 110),
          });
        },
        onCancel: (snap) => {
          if (snap) store.updateBench(benchKey, snap);
        },
        onNudge: (dx, dy) => {
          store.updateBench(benchKey, {
            secondPointX: clamp(bench.secondPointX + dx, -275, -16),
            secondPointY: clamp(bench.secondPointY + dy, -110, 110),
          });
        },
      });
    }

    // 6. Rulers
    if (bench.showHRuler) {
      targets.push({
        id: 'h-ruler',
        wx: bench.hRulerPos.x,
        wy: bench.hRulerPos.y,
        wWidth: 300,
        wHeight: 28,
        zIndex: 7,
        cursor: 'move',
        label: '拖曳水平尺',
        enabled: true,
        getSnapshot: () => ({ hRulerPos: { ...bench.hRulerPos } }),
        onDrag: (curWorld, delta, snap) => {
          store.updateBench(benchKey, {
            hRulerPos: {
              x: clamp(snap.hRulerPos.x + delta.dx, -315, 220),
              y: clamp(snap.hRulerPos.y + delta.dy, -130, 155),
            },
          });
        },
        onCancel: (snap) => {
          if (snap) store.updateBench(benchKey, snap);
        },
      });
    }

    if (bench.showVRuler) {
      targets.push({
        id: 'v-ruler',
        wx: bench.vRulerPos.x - 16,
        wy: bench.vRulerPos.y + 110,
        wWidth: 32,
        wHeight: 220,
        zIndex: 7,
        cursor: 'move',
        label: '拖曳垂直尺',
        enabled: true,
        getSnapshot: () => ({ vRulerPos: { ...bench.vRulerPos } }),
        onDrag: (curWorld, delta, snap) => {
          store.updateBench(benchKey, {
            vRulerPos: {
              x: clamp(snap.vRulerPos.x + delta.dx, -305, 305),
              y: clamp(snap.vRulerPos.y + delta.dy, -100, 100),
            },
          });
        },
        onCancel: (snap) => {
          if (snap) store.updateBench(benchKey, snap);
        },
      });
    }

    // 7. Shared Rotatable Straightedge (v2.3)
    if (bench.showStraightedge && bench.straightedge) {
      targets.push(
        ...createStraightedgeHitTargets({
          straightedge: bench.straightedge,
          onChange: (next) => store.updateBench(benchKey, { straightedge: next }),
          zIndexBase: 8,
        }),
      );
    }

    hitLayer.sync(targets);
  }

  function render() {
    if (store.state.config.activeMode !== 'explore') return;
    const tab = store.state.config.activeUnit;
    if (tab !== 'lens' && tab !== 'mirror') return;

    const bench = store.state.config[tab];
    const params = computeOpticalParams(bench);
    const poeHidden = !bench.showInfoCard;
    const isInf = Boolean(bench.objectAtInfinity);

    const imageResult = computeImage({
      elementType: bench.elementType,
      signedF: params.signedF,
      objectX: bench.objectX,
      objectY: bench.objectY,
      diameter: params.diameter,
      objectKind: bench.objectKind,
      objectAtInfinity: isInf,
    });

    const activeScreenX =
      bench.objectKind === 'lamp' && isLensElement(bench.elementType) ? bench.screenX : null;

    // In POE + Infinity mode, keep incident parallel beam visible and hide outgoing rays/extensions/focus
    const shouldTracePrimary = bench.rayMode !== 'none' && (!poeHidden || isInf);
    const rays = shouldTracePrimary
      ? traceRays({
          elementType: bench.elementType,
          signedF: params.signedF,
          diameter: params.diameter,
          objectX: bench.objectX,
          objectY: bench.objectY,
          rayMode: bench.rayMode,
          imageResult,
          screenX: activeScreenX,
          objectAtInfinity: isInf,
        })
      : [];

    let secondImageResult = null;
    let secondRays = [];
    if (bench.secondPointEnabled && !poeHidden && !isInf) {
      secondImageResult = computeImage({
        elementType: bench.elementType,
        signedF: params.signedF,
        objectX: bench.secondPointX,
        objectY: bench.secondPointY,
        diameter: params.diameter,
      });
      secondRays = traceRays({
        elementType: bench.elementType,
        signedF: params.signedF,
        diameter: params.diameter,
        objectX: bench.secondPointX,
        objectY: bench.secondPointY,
        rayMode: bench.rayMode,
        imageResult: secondImageResult,
        screenX: activeScreenX,
      });
    }

    const screenSpot =
      bench.objectKind === 'lamp' && isLensElement(bench.elementType)
        ? computeScreenSpot({
            lampX: bench.objectX,
            lampY: bench.objectY,
            screenX: bench.screenX,
            diameter: params.diameter,
            imageResult,
          })
        : null;

    renderDynamicControlShells(tab, bench, params);
    syncControlActiveStates(bench, params);
    updateInfoStrip(bench, imageResult, screenSpot);

    const showRaysNow = shouldTracePrimary;
    renderRayLegend(
      rayLegendEl,
      bench.elementType,
      !poeHidden && bench.rayMode !== 'none' && (isInf || bench.rayMode === 'principal'),
      isInf,
    );

    renderOpticsSvg(svgEl, {
      elementType: bench.elementType,
      focalMag: params.focalMag,
      diameter: params.diameter,
      objectKind: bench.objectKind,
      objectX: bench.objectX,
      objectY: bench.objectY,
      objectAtInfinity: isInf,
      hideOutgoingRays: poeHidden && isInf,
      imageResult,
      rays,
      rayMode: bench.rayMode,
      showRays: showRaysNow,
      showImage: !poeHidden,
      showF: bench.showF,
      show2F: bench.show2F,
      showVirtualImage: bench.showVirtualImage,
      showLabels: bench.showLabels,
      showGuides: bench.showGuides,
      secondPointEnabled: bench.secondPointEnabled,
      secondPointX: bench.secondPointX,
      secondPointY: bench.secondPointY,
      secondImageResult,
      secondRays,
      screenX: bench.screenX,
      screenSpot,
      showHRuler: bench.showHRuler,
      showVRuler: bench.showVRuler,
      hRulerPos: bench.hRulerPos,
      vRulerPos: bench.vRulerPos,
      showStraightedge: bench.showStraightedge,
      straightedge: bench.straightedge,
      hideElement: false,
      snappedLabel: store.state.ephemeral.snappedLabel,
      draggableObject: !isInf,
      draggableHeight: !isInf,
      draggableFocus: bench.controlMode === 'direct',
      poeHidden,
    });

    const isPlane = bench.elementType === ELEMENT_TYPES.PLANE_MIRROR;
    for (const btn of quickJumpGroupEl.querySelectorAll('[data-preset]')) {
      const active = isInf
        ? btn.dataset.preset === 'infinity'
        : isPlane
          ? btn.dataset.preset === 'finite'
          : btn.dataset.preset === imageResult.objectPosition.code;
      btn.classList.toggle('is-active', active);
    }

    syncHitTargets(tab, bench, params);
  }

  function syncLayout() {
    if (
      store.state.config.activeMode === 'explore' &&
      (store.state.config.activeUnit === 'lens' || store.state.config.activeUnit === 'mirror')
    ) {
      const key = currentBenchKey();
      const bench = store.state.config[key];
      const params = computeOpticalParams(bench);
      syncHitTargets(key, bench, params);
    }
  }

  return { render, syncLayout, cancelDrag: () => hitLayer.cancelActiveDrag() };
}
