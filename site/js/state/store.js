/**
 * Single source of truth state store with 4-layer separation:
 *   1. config     : experiment setup & view toggles (lens bench, mirror bench, active tab)
 *   2. progress   : quiz challenge state & localStorage-persisted star ratings
 *   3. playIntent : static/paused intent & modal states (never auto-plays or wipes progress)
 *   4. ephemeral  : transient drag state, snap indicator, selection
 */

import { ELEMENT_TYPES, PARAM_LIMITS, clamp } from '../physics/optics.js';
import { QUIZ_LEVELS, QUIZ_TYPES, computeStars } from '../physics/quiz-engine.js';

const STORAGE_KEY = 'geometric-optics-quiz-progress-v1';

export function createDefaultBenchConfig(mode) {
  if (mode === 'mirror') {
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
      snapEnabled: true,
      showInfoCard: true,
    };
  }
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
    snapEnabled: true,
    showInfoCard: true,
  };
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
      solved: false,
      firstTryCorrect: false,
      selectedPosition: '',
      selectedProperty: '',
      selectedElement: '',
      dragObjectX: q.type === QUIZ_TYPES.DRAG ? q.initialObjectX : q.objectX,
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
      activeTab: 'lens', // 'lens' | 'mirror' | 'quiz'
      lens: createDefaultBenchConfig('lens'),
      mirror: createDefaultBenchConfig('mirror'),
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
    },
    ephemeral: {
      draggingId: null,
      snappedLabel: null,
      selectedTargetId: null,
    },
  };

  const listeners = new Set();

  function notify() {
    for (const fn of listeners) {
      fn(state);
    }
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function getActiveBench() {
    return state.config.activeTab === 'mirror' ? state.config.mirror : state.config.lens;
  }

  function setTab(tab) {
    if (!['lens', 'mirror', 'quiz'].includes(tab)) return;
    if (state.config.activeTab === tab) return;
    state.config.activeTab = tab;
    state.ephemeral.draggingId = null;
    state.ephemeral.snappedLabel = null;
    state.ephemeral.selectedTargetId = null;
    state.playIntent.showConfirmResetModal = false;
    state.playIntent.showSettingsDrawer = false;
    notify();
  }

  function updateBench(benchKey, patch) {
    const bench = state.config[benchKey];
    if (!bench) return;
    Object.assign(bench, patch);

    // Prevent upside-down candle/penguin/lamp when switching away from an inverted arrow
    if ('objectKind' in patch && patch.objectKind !== 'arrow' && bench.objectY < 18) {
      bench.objectY = clamp(Math.abs(bench.objectY), 18, PARAM_LIMITS.objectHeight.max);
    }

    // Keep radiusOfCurvature and focalLengthMag synchronized when switching controlMode
    if ('controlMode' in patch) {
      const n = bench.refractiveIndex;
      if (patch.controlMode === 'indirect') {
        const limits = benchKey === 'lens' ? PARAM_LIMITS.lensRadius : PARAM_LIMITS.mirrorRadius;
        const targetR =
          benchKey === 'lens' ? 2 * (n - 1) * bench.focalLengthMag : 2 * bench.focalLengthMag;
        bench.radiusOfCurvature = clamp(Math.round(targetR), limits.min, limits.max);
      } else {
        const targetF =
          benchKey === 'lens'
            ? bench.radiusOfCurvature / (2 * (n - 1))
            : bench.radiusOfCurvature / 2;
        bench.focalLengthMag = clamp(
          Math.round(targetF),
          PARAM_LIMITS.focalMag.min,
          PARAM_LIMITS.focalMag.max,
        );
      }
    }
    notify();
  }

  function resetBench(benchKey) {
    state.config[benchKey] = createDefaultBenchConfig(benchKey);
    state.ephemeral.draggingId = null;
    state.ephemeral.snappedLabel = null;
    state.ephemeral.selectedTargetId = null;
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
    getActiveBench,
    setTab,
    updateBench,
    resetBench,
    setEphemeral,
    setHelpModal,
    setConfirmResetModal,
    setSettingsDrawer,
    startQuizLevel,
    exitQuizLevel,
    updateQuizAnswer,
    recordQuizAttempt,
    goToQuizQuestion,
    resetAllQuizProgress,
  };
}
