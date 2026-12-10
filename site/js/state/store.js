/**
 * Single source of truth state store with 4-layer separation (v2.0 — 6 Optics Units + 5-Level Quiz):
 *   1. config     : activeMode ('explore'|'quiz'), activeUnit (6 units), per-unit experiment configs
 *   2. progress   : 5-level quiz session & localStorage-persisted star ratings
 *   3. playIntent : static/paused intent & floating panels/modals
 *   4. ephemeral  : transient drag state & snap badge
 */

import { ELEMENT_TYPES, PARAM_LIMITS, clamp } from '../physics/optics.js';
import { HOLE_SHAPES, PINHOLE_LIMITS } from '../physics/pinhole.js';
import { REFRACTION_LIMITS } from '../physics/refraction.js';
import { PRISM_SHAPES } from '../physics/prism.js';
import { QUIZ_LEVELS, QUIZ_TYPES, computeStars, shuffleChoices } from '../physics/quiz-engine.js';

const STORAGE_KEY = 'geometric-optics-quiz-progress-v1';

export const UNIT_CATALOG = Object.freeze([
  { id: 'pinhole', name: '針孔成像', short: '針孔成像', desc: '直線傳播、上下左右相反、孔徑與雙孔' },
  { id: 'mirror', name: '面鏡', short: '面鏡', desc: '凹面鏡、凸面鏡與平面鏡反射成像' },
  { id: 'refraction', name: '光的折射', short: '光的折射', desc: '司乃耳定律、全反射、波前與水中視深' },
  { id: 'lens', name: '透鏡', short: '透鏡', desc: '凸透鏡與凹透鏡成像、三色主光線與紙屏' },
  { id: 'prism', name: '三稜鏡與色散', short: '色散', desc: '白光七色色散、雙稜鏡合光與單色光' },
  { id: 'color', name: '光與顏色', short: '光與顏色', desc: 'RGB 三原色混色、濾光片與紅花綠葉' },
]);

export function createDefaultBenchConfig(unitId) {
  switch (unitId) {
    case 'mirror':
      return {
        elementType: ELEMENT_TYPES.CONCAVE_MIRROR,
        objectKind: 'candle',
        controlMode: 'direct',
        focalLengthMag: 80,
        radiusOfCurvature: PARAM_LIMITS.mirrorRadius.default,
        refractiveIndex: PARAM_LIMITS.refractiveIndex.default,
        diameter: PARAM_LIMITS.diameter.default,
        objectX: -195,
        objectY: 44,
        objectAtInfinity: false,
        secondPointEnabled: false,
        secondPointX: -150,
        secondPointY: 34,
        screenX: 160,
        rayMode: 'principal',
        showF: true,
        show2F: true,
        showVirtualImage: true,
        showLabels: true,
        showGuides: false,
        showHRuler: false,
        showVRuler: false,
        hRulerPos: { x: -200, y: -120 },
        vRulerPos: { x: -265, y: 0 },
        showStraightedge: false,
        straightedge: { cx: 0, cy: 62, angleDeg: 0 },
        snapEnabled: true,
        showInfoCard: true,
      };
    case 'pinhole':
      return {
        objectKind: 'f-letter',
        objectX: PINHOLE_LIMITS.objectX.default,
        pinholeX: PINHOLE_LIMITS.pinholeX.default,
        screenX: PINHOLE_LIMITS.screenX.default,
        objectHeight: PINHOLE_LIMITS.objectHeight.default,
        apertureD: PINHOLE_LIMITS.apertureD.default,
        holeShape: HOLE_SHAPES.CIRCLE,
        holeMode: 'single',
        showTriangles: false,
        showHRuler: false,
        showVRuler: false,
        hRulerPos: { x: -200, y: -122 },
        vRulerPos: { x: -265, y: 0 },
        showInfoCard: true,
      };
    case 'refraction':
      return {
        subMode: 'interface', // 'interface' | 'apparent-depth'
        n1: 1.0,
        n2: 1.33,
        incidentDeg: REFRACTION_LIMITS.incidentDeg.default,
        viewMode: 'ray', // 'ray' | 'wave'
        showNormal: true,
        showAngles: true,
        showSpeed: true,
        showIntensity: true,
        showProtractor: false,
        protractorPos: { x: 0, y: 0 },
        showStraightedge: false,
        straightedge: { cx: 0, cy: -52, angleDeg: 0 },
        fishX: REFRACTION_LIMITS.fishX.default,
        fishDepth: REFRACTION_LIMITS.fishDepth.default,
        eyeX: REFRACTION_LIMITS.eyeX.default,
        eyeHeight: REFRACTION_LIMITS.eyeHeight.default,
        showInfoCard: true,
      };
    case 'prism':
      return {
        shape: PRISM_SHAPES.PRISM,
        lightMode: 'white', // 'white' | 'mono' | 'five'
        wavelengthNm: 530,
        materialId: 'glass',
        customN: 1.52,
        laserY: -20,
        laserAngleDeg: 16,
        laser2Enabled: false,
        laser2Y: -36,
        laser2AngleDeg: 0,
        laser2WavelengthMode: 'same', // 'same' | 'custom'
        laser2WavelengthNm: 430,
        block1: { cx: -20, cy: 36, angleDeg: 0 },
        block2: { cx: 36, cy: -18, angleDeg: 180 },
        showScreen: true,
        showNormals: false,
        showInternalRefl: false,
        showStraightedge: false,
        straightedge: { cx: 0, cy: -86, angleDeg: 0 },
        showInfoCard: true,
      };
    case 'color':
      return {
        subMode: 'mix', // 'mix' | 'filter'
        spotR: { x: -46, y: 26, intensity: 1 },
        spotG: { x: 46, y: 26, intensity: 1 },
        spotB: { x: 0, y: -38, intensity: 1 },
        lightId: 'white',
        filter1Id: 'none',
        filter2Enabled: false,
        filter2Id: 'none',
        objectMode: 'flower', // 'flower' | 'card'
        cardColorId: 'red',
        showInfoCard: true,
      };
    case 'lens':
    default:
      return {
        elementType: ELEMENT_TYPES.CONVEX_LENS,
        objectKind: 'candle',
        controlMode: 'direct',
        focalLengthMag: 80,
        radiusOfCurvature: PARAM_LIMITS.lensRadius.default,
        refractiveIndex: PARAM_LIMITS.refractiveIndex.default,
        diameter: PARAM_LIMITS.diameter.default,
        objectX: -195,
        objectY: 44,
        objectAtInfinity: false,
        secondPointEnabled: false,
        secondPointX: -150,
        secondPointY: 34,
        screenX: 145,
        rayMode: 'principal',
        showF: true,
        show2F: true,
        showVirtualImage: true,
        showLabels: true,
        showGuides: false,
        showHRuler: false,
        showVRuler: false,
        hRulerPos: { x: -200, y: -120 },
        vRulerPos: { x: -265, y: 0 },
        showStraightedge: false,
        straightedge: { cx: 0, cy: 62, angleDeg: 0 },
        snapEnabled: true,
        showInfoCard: true,
      };
  }
}

function loadSavedStars() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveStars(starsByLevel) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(starsByLevel));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

function createLevelSession(levelId) {
  const level = QUIZ_LEVELS.find((l) => l.id === levelId) || QUIZ_LEVELS[0];
  const answers = {};
  for (const q of level.questions) {
    answers[q.id] = {
      attempts: 0,
      wrongAttempts: 0,
      solved: false,
      firstTryCorrect: false,
      selectedPosition: '',
      selectedProperty: '',
      selectedElement: '',
      selectedChoice: '',
      shuffledChoices: q.type === QUIZ_TYPES.CHOICE && q.choices ? shuffleChoices(q.choices) : null,
      dragObjectX: q.type === QUIZ_TYPES.DRAG ? q.initialObjectX : q.objectX ?? -180,
      pinholeScreenX: q.type === QUIZ_TYPES.PINHOLE_DRAG ? q.sceneSpec.initialScreenX : 140,
      lastFeedback: '',
      lastCorrect: null,
      showHint: false,
      revealed: false,
    };
  }
  return {
    levelId: level.id,
    questionIndex: 0,
    answers,
    completed: false,
    earnedStars: 0,
  };
}

export function createStore() {
  const state = {
    config: {
      activeMode: 'explore', // 'explore' | 'quiz'
      activeUnit: 'lens', // 'pinhole' | 'mirror' | 'refraction' | 'lens' | 'prism' | 'color'
      activeTab: 'lens', // Compatibility mirror: equals 'quiz' when in quiz mode, else activeUnit
      lens: createDefaultBenchConfig('lens'),
      mirror: createDefaultBenchConfig('mirror'),
      pinhole: createDefaultBenchConfig('pinhole'),
      refraction: createDefaultBenchConfig('refraction'),
      prism: createDefaultBenchConfig('prism'),
      color: createDefaultBenchConfig('color'),
    },
    progress: {
      starsByLevel: loadSavedStars(),
      quizSession: null,
    },
    playIntent: {
      paused: true,
      showHelpModal: false,
      showConfirmResetModal: false,
      showSettingsDrawer: false,
      showUnitMenu: false,
    },
    ephemeral: {
      draggingId: null,
      snappedLabel: null,
      selectedTargetId: null,
    },
  };

  const listeners = new Set();

  function notify() {
    state.config.activeTab =
      state.config.activeMode === 'quiz' ? 'quiz' : state.config.activeUnit;
    for (const fn of listeners) {
      fn(state);
    }
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function setMode(mode) {
    if (mode !== 'explore' && mode !== 'quiz') return;
    state.config.activeMode = mode;
    state.ephemeral.draggingId = null;
    state.ephemeral.snappedLabel = null;
    state.playIntent.showSettingsDrawer = false;
    state.playIntent.showUnitMenu = false;
    state.playIntent.showConfirmResetModal = false;
    notify();
  }

  function setUnit(unitId) {
    if (!UNIT_CATALOG.some((u) => u.id === unitId)) return;
    state.config.activeUnit = unitId;
    state.config.activeMode = 'explore';
    state.ephemeral.draggingId = null;
    state.ephemeral.snappedLabel = null;
    state.playIntent.showSettingsDrawer = false;
    state.playIntent.showUnitMenu = false;
    notify();
  }

  // Backward-compatible tab helper
  function setTab(tab) {
    if (tab === 'quiz') {
      setMode('quiz');
    } else {
      setUnit(tab);
    }
  }

  function updateBench(unitKey, patch) {
    const bench = state.config[unitKey];
    if (!bench) return;
    Object.assign(bench, patch);

    if (unitKey === 'lens' || unitKey === 'mirror') {
      if ('objectKind' in patch) {
        // Switching to candle/arrow/penguin exits infinity mode; switching to lamp on lens preserves infinity so teacher can focus sunlight on screen
        if (patch.objectKind !== 'lamp' || unitKey !== 'lens') {
          bench.objectAtInfinity = false;
        }
        if (patch.objectKind !== 'arrow' && bench.objectY < 18) {
          bench.objectY = clamp(Math.abs(bench.objectY), 18, PARAM_LIMITS.objectHeight.max);
        }
      }
      if ('controlMode' in patch) {
        const n = bench.refractiveIndex;
        if (patch.controlMode === 'indirect') {
          const limits = unitKey === 'lens' ? PARAM_LIMITS.lensRadius : PARAM_LIMITS.mirrorRadius;
          const targetR =
            unitKey === 'lens' ? 2 * (n - 1) * bench.focalLengthMag : 2 * bench.focalLengthMag;
          bench.radiusOfCurvature = clamp(Math.round(targetR), limits.min, limits.max);
        } else {
          const targetF =
            unitKey === 'lens'
              ? bench.radiusOfCurvature / (2 * (n - 1))
              : bench.radiusOfCurvature / 2;
          bench.focalLengthMag = clamp(
            Math.round(targetF),
            PARAM_LIMITS.focalMag.min,
            PARAM_LIMITS.focalMag.max,
          );
        }
      }
    }

    // Align Prism defaults cleanly when switching shape
    if (unitKey === 'prism' && 'shape' in patch) {
      if (patch.shape === PRISM_SHAPES.DOUBLE_FOCUS) {
        bench.laserY = 36;
        bench.laserAngleDeg = 0;
        bench.laser2Enabled = true;
        bench.laser2Y = -36;
        bench.laser2AngleDeg = 0;
        bench.block1 = { cx: -55, cy: 32.5, angleDeg: 0 };
        bench.block2 = { cx: -55, cy: -32.5, angleDeg: 180 };
      } else if (patch.shape === PRISM_SHAPES.DOUBLE_PRISM) {
        bench.laserY = -22;
        bench.laserAngleDeg = 12;
        bench.laser2Enabled = false;
        bench.block1 = { cx: -64, cy: 0, angleDeg: 0 };
        bench.block2 = { cx: 36, cy: -18, angleDeg: 180 };
      } else if (patch.shape === PRISM_SHAPES.PRISM) {
        bench.laserY = -20;
        bench.laserAngleDeg = 16;
        bench.block1 = { cx: -20, cy: 36, angleDeg: 0 };
      } else if (patch.shape === PRISM_SHAPES.RECT) {
        bench.laserY = 30;
        bench.laserAngleDeg = -18;
        bench.block1 = { cx: 0, cy: 0, angleDeg: 0 };
      } else if (patch.shape === PRISM_SHAPES.SEMICIRCLE) {
        bench.laserY = 42;
        bench.laserAngleDeg = -18;
        bench.block1 = { cx: -10, cy: 0, angleDeg: 0 };
      }
    }

    notify();
  }

  function resetBench(unitKey) {
    state.config[unitKey] = createDefaultBenchConfig(unitKey);
    state.ephemeral.draggingId = null;
    state.ephemeral.snappedLabel = null;
    notify();
  }

  function setEphemeral(patch) {
    Object.assign(state.ephemeral, patch);
    notify();
  }

  function setHelpModal(open) {
    state.playIntent.showHelpModal = Boolean(open);
    notify();
  }

  function setConfirmResetModal(open) {
    state.playIntent.showConfirmResetModal = Boolean(open);
    notify();
  }

  function setSettingsDrawer(open) {
    state.playIntent.showSettingsDrawer = Boolean(open);
    if (open) state.playIntent.showUnitMenu = false;
    notify();
  }

  function setUnitMenu(open) {
    state.playIntent.showUnitMenu = Boolean(open);
    if (open) state.playIntent.showSettingsDrawer = false;
    notify();
  }

  // Quiz actions
  function startQuizLevel(levelId) {
    state.progress.quizSession = createLevelSession(levelId);
    state.ephemeral.draggingId = null;
    state.ephemeral.snappedLabel = null;
    state.playIntent.showConfirmResetModal = false;
    notify();
  }

  function exitQuizLevel() {
    state.progress.quizSession = null;
    state.ephemeral.draggingId = null;
    notify();
  }

  function updateQuizAnswer(questionId, patch) {
    const session = state.progress.quizSession;
    if (!session || !session.answers[questionId]) return;
    Object.assign(session.answers[questionId], patch);
    notify();
  }

  function recordQuizAttempt(questionId, gradeResult) {
    const session = state.progress.quizSession;
    if (!session || !session.answers[questionId]) return;
    const ans = session.answers[questionId];
    ans.attempts += 1;
    ans.lastFeedback = gradeResult.feedback;
    ans.lastCorrect = gradeResult.isCorrect;

    if (gradeResult.isCorrect) {
      if (!ans.solved && ans.attempts === 1) {
        ans.firstTryCorrect = true;
      }
      ans.solved = true;
      ans.revealed = true;
    } else {
      ans.wrongAttempts = (ans.wrongAttempts || 0) + 1;
      ans.showHint = true;
    }
    notify();
  }

  function goToQuizQuestion(index) {
    const session = state.progress.quizSession;
    if (!session) return;
    const level = QUIZ_LEVELS.find((l) => l.id === session.levelId);
    if (!level) return;
    if (index >= level.questions.length) {
      const firstTryCount = level.questions.filter(
        (q) => session.answers[q.id]?.firstTryCorrect,
      ).length;
      const stars = computeStars(firstTryCount, level.questions.length);
      session.completed = true;
      session.earnedStars = stars;
      const prevBest = state.progress.starsByLevel[level.id] || 0;
      if (stars > prevBest) {
        state.progress.starsByLevel[level.id] = stars;
        saveStars(state.progress.starsByLevel);
      }
    } else {
      session.questionIndex = Math.max(0, index);
    }
    state.ephemeral.draggingId = null;
    notify();
  }

  function resetAllQuizProgress() {
    state.progress.starsByLevel = {};
    state.progress.quizSession = null;
    state.playIntent.showConfirmResetModal = false;
    saveStars({});
    notify();
  }

  return {
    state,
    subscribe,
    setMode,
    setUnit,
    setTab,
    updateBench,
    resetBench,
    setEphemeral,
    setHelpModal,
    setConfirmResetModal,
    setSettingsDrawer,
    setUnitMenu,
    startQuizLevel,
    exitQuizLevel,
    updateQuizAnswer,
    recordQuizAttempt,
    goToQuizQuestion,
    resetAllQuizProgress,
  };
}
