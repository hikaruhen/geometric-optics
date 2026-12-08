/**
 * Exploration view (Lens & Mirror tabs):
 * Binds pure physics outputs to the SVG bench, HTML hit layer, info strip, and control deck.
 */

import {
  ELEMENT_TYPES,
  PARAM_LIMITS,
  applyKeyPointSnap,
  clamp,
  computeImage,
  computeOpticalParams,
  computeScreenSpot,
  getPresetObjectX,
  isLensElement,
  traceRays,
} from '../physics/optics.js';
import { renderOpticsSvg } from '../ui/optics-svg.js';
import { createHitLayer } from '../ui/hit-layer.js';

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
  { kind: 'lamp', label: '光源(紙屏)' },
];

const MIRROR_OBJECTS = [
  { kind: 'candle', label: '蠟燭' },
  { kind: 'arrow', label: '箭頭' },
  { kind: 'penguin', label: '企鵝' },
];

export function createSimView(store) {
  const svgEl = document.getElementById('sim-svg');
  const hitOverlayEl = document.getElementById('sim-hit-layer');
  const hitLayer = createHitLayer(svgEl, hitOverlayEl);

  const infoStripEl = document.querySelector('.info-strip');
  const infoObjPosEl = document.getElementById('info-obj-pos');
  const infoObjNumEl = document.getElementById('info-obj-num');
  const infoImgPosEl = document.getElementById('info-img-pos');
  const infoImgNumEl = document.getElementById('info-img-num');
  const infoImgPropEl = document.getElementById('info-img-prop');
  const infoImgMagEl = document.getElementById('info-img-mag');
  const lampScreenBadgeEl = document.getElementById('lamp-screen-badge');
  const btnToggleInfo = document.getElementById('btn-toggle-info');

  const quickJumpGroupEl = document.getElementById('quick-jump-group');
  const btnSnapToggle = document.getElementById('btn-snap-toggle');
  const btnHRuler = document.getElementById('btn-hruler');
  const btnVRuler = document.getElementById('btn-vruler');

  const elementSelectorEl = document.getElementById('element-selector');
  const objectSelectorEl = document.getElementById('object-selector');
  const paramModeToggleEl = document.getElementById('param-mode-toggle');
  const paramSlidersEl = document.getElementById('param-sliders');
  const raySelectorEl = document.getElementById('ray-selector');
  const layerTogglesEl = document.getElementById('layer-toggles');

  let lastControlsSignature = '';

  function currentBenchKey() {
    return store.state.config.activeTab === 'mirror' ? 'mirror' : 'lens';
  }

  // Bind static toolbar buttons
  btnToggleInfo.addEventListener('click', () => {
    const key = currentBenchKey();
    const bench = store.state.config[key];
    store.updateBench(key, { showInfoCard: !bench.showInfoCard });
  });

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

  quickJumpGroupEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-preset]');
    if (!btn) return;
    const key = currentBenchKey();
    const bench = store.state.config[key];
    const params = computeOpticalParams(bench);
    const side = bench.objectX <= 0 ? -1 : 1;
    const newX = getPresetObjectX(btn.dataset.preset, params.focalMag, side);
    store.updateBench(key, { objectX: newX });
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
    const sig = `${benchKey}|${bench.elementType}|${bench.controlMode}`;
    if (sig === lastControlsSignature) return;
    lastControlsSignature = sig;

    // Element selector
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

    // Object selector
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

    // Parameter sliders
    paramModeToggleEl.hidden = isPlane;
    paramSlidersEl.innerHTML = '';

    const addSlider = ({ id, label, min, max, step, value, unit, onInput }) => {
      const row = document.createElement('label');
      row.className = 'slider-row';
      row.innerHTML = `
        <span class="slider-label">${label}</span>
        <input id="${id}" class="slider-input" type="range" min="${min}" max="${max}" step="${step}" value="${value}" />
        <span id="${id}-val" class="slider-val">${value}${unit}</span>
      `;
      const input = row.querySelector('input');
      input.addEventListener('input', () => onInput(Number(input.value)));
      paramSlidersEl.appendChild(row);
    };

    if (isPlane) {
      const note = document.createElement('div');
      note.className = 'derived-note';
      note.textContent = '平面鏡焦距 f = ∞（焦度 1/f = 0）';
      paramSlidersEl.appendChild(note);
    } else if (bench.controlMode === 'direct') {
      addSlider({
        id: 'slider-focal',
        label: '焦距 f',
        min: PARAM_LIMITS.focalMag.min,
        max: PARAM_LIMITS.focalMag.max,
        step: PARAM_LIMITS.focalMag.step,
        value: Math.round(bench.focalLengthMag),
        unit: ' cm',
        onInput: (val) => store.updateBench(benchKey, { focalLengthMag: val }),
      });
    } else {
      addSlider({
        id: 'slider-radius',
        label: '曲率半徑 R',
        min: PARAM_LIMITS.radius.min,
        max: PARAM_LIMITS.radius.max,
        step: PARAM_LIMITS.radius.step,
        value: Math.round(bench.radiusOfCurvature),
        unit: ' cm',
        onInput: (val) => store.updateBench(benchKey, { radiusOfCurvature: val }),
      });
      if (benchKey === 'lens') {
        addSlider({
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
      derived.textContent = `換算焦距 |f| = ${Math.round(params.focalMag)} cm`;
      paramSlidersEl.appendChild(derived);
    }

    addSlider({
      id: 'slider-diameter',
      label: '直徑 D',
      min: PARAM_LIMITS.diameter.min,
      max: PARAM_LIMITS.diameter.max,
      step: PARAM_LIMITS.diameter.step,
      value: Math.round(bench.diameter),
      unit: ' cm',
      onInput: (val) => store.updateBench(benchKey, { diameter: val }),
    });

    // Layer toggles
    const toggles = [
      { key: 'showF', label: '焦點 F', hide: isPlane },
      { key: 'show2F', label: '2F', hide: isPlane },
      { key: 'showVirtualImage', label: '虛像', hide: false },
      { key: 'showLabels', label: '標籤', hide: false },
      { key: 'secondPointEnabled', label: '第二點', hide: false },
      { key: 'showGuides', label: '輔助線', hide: benchKey !== 'lens' },
    ];
    layerTogglesEl.innerHTML = '';
    for (const t of toggles) {
      if (t.hide) continue;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip-btn';
      b.dataset.layerKey = t.key;
      b.textContent = t.label;
      b.addEventListener('click', () => {
        const cur = store.state.config[benchKey][t.key];
        store.updateBench(benchKey, { [t.key]: !cur });
      });
      layerTogglesEl.appendChild(b);
    }
  }

  function updateInfoStrip(bench, img, screenSpot) {
    const visible = bench.showInfoCard;
    infoStripEl.classList.toggle('is-masked', !visible);
    btnToggleInfo.textContent = visible ? '隱藏資訊' : '顯示資訊';
    btnToggleInfo.setAttribute('aria-pressed', String(visible));

    if (!visible) {
      infoObjPosEl.textContent = '已隱藏';
      infoObjNumEl.textContent = '課堂提問中';
      infoImgPosEl.textContent = '已隱藏';
      infoImgNumEl.textContent = '課堂提問中';
      infoImgPropEl.textContent = '已隱藏';
      infoImgMagEl.textContent = '點右側揭曉';
    } else {
      infoObjPosEl.textContent = img.objectPosition.fullLabel;
      infoObjNumEl.textContent = `p = ${Math.round(img.p)} cm`;

      infoImgPosEl.textContent = img.imagePosition.label;
      if (img.status === 'ok' && Number.isFinite(img.q)) {
        infoImgNumEl.textContent = `|q| = ${Math.round(Math.abs(img.q))} cm`;
      } else {
        infoImgNumEl.textContent = '—';
      }

      const hiddenVirtualSuffix =
        img.status === 'ok' && img.imageType === 'virtual' && !bench.showVirtualImage
          ? '（虛像層已隱藏）'
          : '';
      infoImgPropEl.textContent = `${img.properties.label}${hiddenVirtualSuffix}`;
      if (img.status === 'ok' && img.absMagnification !== null) {
        infoImgMagEl.textContent = `|M| = ${img.absMagnification.toFixed(2)}`;
      } else {
        infoImgMagEl.textContent = '—';
      }
    }

    if (bench.objectKind === 'lamp' && isLensElement(bench.elementType) && screenSpot) {
      lampScreenBadgeEl.hidden = false;
      lampScreenBadgeEl.textContent = screenSpot.statusText;
      lampScreenBadgeEl.classList.toggle('is-focused', screenSpot.isFocused);
    } else {
      lampScreenBadgeEl.hidden = true;
    }
  }

  function syncControlActiveStates(bench, params) {
    const isPlane = bench.elementType === ELEMENT_TYPES.PLANE_MIRROR;
    quickJumpGroupEl.hidden = isPlane;
    btnSnapToggle.hidden = isPlane;

    btnSnapToggle.classList.toggle('is-active', bench.snapEnabled);
    btnSnapToggle.setAttribute('aria-pressed', String(bench.snapEnabled));
    btnHRuler.classList.toggle('is-active', bench.showHRuler);
    btnHRuler.setAttribute('aria-pressed', String(bench.showHRuler));
    btnVRuler.classList.toggle('is-active', bench.showVRuler);
    btnVRuler.setAttribute('aria-pressed', String(bench.showVRuler));

    // Active states for segmented buttons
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

    // Update slider values & labels cleanly
    const syncSlider = (id, val, display) => {
      const input = document.getElementById(id);
      const out = document.getElementById(`${id}-val`);
      if (input && Number(input.value) !== Number(val)) input.value = String(val);
      if (out) out.textContent = display;
    };
    syncSlider('slider-focal', Math.round(bench.focalLengthMag), `${Math.round(bench.focalLengthMag)} cm`);
    syncSlider('slider-radius', Math.round(bench.radiusOfCurvature), `${Math.round(bench.radiusOfCurvature)} cm`);
    syncSlider('slider-n', bench.refractiveIndex.toFixed(2), bench.refractiveIndex.toFixed(2));
    syncSlider('slider-diameter', Math.round(bench.diameter), `${Math.round(bench.diameter)} cm`);

    const derived = document.getElementById('derived-focal-note');
    if (derived) {
      derived.textContent = `換算焦距 |f| = ${params.focalMag.toFixed(1)} cm`;
    }
  }

  function syncHitTargets(benchKey, bench, params) {
    const isPlane = bench.elementType === ELEMENT_TYPES.PLANE_MIRROR;
    const targets = [];

    // 1. Primary object hit box (zIndex 4)
    const objTop = Math.max(bench.objectY, 0);
    const objBot = Math.min(bench.objectY, 0);
    const objH = Math.max(36, Math.abs(objTop - objBot) + 12);
    targets.push({
      id: 'primary-object',
      wx: bench.objectX - 24,
      wy: objTop + 6,
      wWidth: 48,
      wHeight: objH,
      zIndex: 4,
      cursor: 'grab',
      label: '拖曳物體改變位置與高度',
      enabled: true,
      getSnapshot: () => ({ objectX: bench.objectX, objectY: bench.objectY }),
      onDrag: (curWorld, delta, snap) => {
        const rawX = snap.objectX + delta.dx;
        // Keep object on left side in mirror mode (reflective side faces left); lens allows left side smoothly
        const clampedRawX = clamp(rawX, -PARAM_LIMITS.objectDist.max, -PARAM_LIMITS.objectDist.min);
        const snapped = applyKeyPointSnap({
          objectX: clampedRawX,
          focalMag: params.focalMag,
          elementType: bench.elementType,
          snapEnabled: bench.snapEnabled,
        });
        const nextY = clamp(
          snap.objectY + delta.dy,
          bench.objectKind === 'arrow' ? PARAM_LIMITS.objectHeight.min : 18,
          PARAM_LIMITS.objectHeight.max,
        );
        store.setEphemeral({ draggingId: 'primary-object', snappedLabel: snapped.snappedTo });
        store.updateBench(benchKey, { objectX: snapped.objectX, objectY: nextY });
      },
      onCancel: (snap) => {
        store.setEphemeral({ draggingId: null, snappedLabel: null });
        if (snap) store.updateBench(benchKey, snap);
      },
      onEnd: () => {
        store.setEphemeral({ draggingId: null, snappedLabel: null });
      },
      onNudge: (dx, dy) => {
        const nextX = clamp(bench.objectX + dx, -PARAM_LIMITS.objectDist.max, -PARAM_LIMITS.objectDist.min);
        const nextY = clamp(
          bench.objectY + dy,
          bench.objectKind === 'arrow' ? PARAM_LIMITS.objectHeight.min : 18,
          PARAM_LIMITS.objectHeight.max,
        );
        store.updateBench(benchKey, { objectX: nextX, objectY: nextY });
      },
    });

    // 2. Draggable F handle (direct focal mode only, zIndex 3)
    if (!isPlane && bench.showF && bench.controlMode === 'direct') {
      targets.push({
        id: 'focal-left',
        wx: -params.focalMag - 16,
        wy: 16,
        wWidth: 32,
        wHeight: 32,
        zIndex: 3,
        cursor: 'ew-resize',
        label: '拖曳焦點 F 調整焦距',
        enabled: true,
        getSnapshot: () => ({ focalLengthMag: bench.focalLengthMag }),
        onDrag: (curWorld, delta, snap) => {
          const nextF = clamp(
            Math.round(snap.focalLengthMag - delta.dx),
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
            Math.round(bench.focalLengthMag - dx),
            PARAM_LIMITS.focalMag.min,
            PARAM_LIMITS.focalMag.max,
          );
          store.updateBench(benchKey, { focalLengthMag: nextF });
        },
      });
    }

    // 3. Projection screen (Lens + Lamp only, zIndex 5)
    if (bench.objectKind === 'lamp' && isLensElement(bench.elementType)) {
      targets.push({
        id: 'projection-screen',
        wx: bench.screenX - 20,
        wy: 96,
        wWidth: 40,
        wHeight: 192,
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

    // 4. Second point (zIndex 6)
    if (bench.secondPointEnabled) {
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

    // 5. Horizontal Ruler (zIndex 7)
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

    // 6. Vertical Ruler (zIndex 7)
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

    hitLayer.sync(targets);
  }

  function render() {
    const tab = store.state.config.activeTab;
    if (tab !== 'lens' && tab !== 'mirror') {
      hitLayer.cancelActiveDrag();
      return;
    }

    const bench = store.state.config[tab];
    const params = computeOpticalParams(bench);

    const imageResult = computeImage({
      elementType: bench.elementType,
      signedF: params.signedF,
      objectX: bench.objectX,
      objectY: bench.objectY,
      diameter: params.diameter,
    });

    const rays = traceRays({
      elementType: bench.elementType,
      signedF: params.signedF,
      diameter: params.diameter,
      objectX: bench.objectX,
      objectY: bench.objectY,
      rayMode: bench.rayMode,
      imageResult,
    });

    let secondImageResult = null;
    let secondRays = [];
    if (bench.secondPointEnabled) {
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

    renderOpticsSvg(svgEl, {
      elementType: bench.elementType,
      focalMag: params.focalMag,
      diameter: params.diameter,
      objectKind: bench.objectKind,
      objectX: bench.objectX,
      objectY: bench.objectY,
      imageResult,
      rays,
      showRays: bench.rayMode !== 'none',
      showImage: true,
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
      hideElement: false,
      snappedLabel: store.state.ephemeral.snappedLabel,
    });

    // Highlight active quick-jump pill matching current interval
    for (const btn of quickJumpGroupEl.querySelectorAll('[data-preset]')) {
      btn.classList.toggle('is-active', btn.dataset.preset === imageResult.objectPosition.code);
    }

    syncHitTargets(tab, bench, params);
  }

  function syncLayout() {
    if (store.state.config.activeTab === 'lens' || store.state.config.activeTab === 'mirror') {
      const key = currentBenchKey();
      const bench = store.state.config[key];
      const params = computeOpticalParams(bench);
      syncHitTargets(key, bench, params);
    }
  }

  return { render, syncLayout, cancelDrag: () => hitLayer.cancelActiveDrag() };
}
