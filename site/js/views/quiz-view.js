/**
 * Quiz Mode view (v2.0):
 * - 5 freely accessible levels covering Lens, Mirror, Pinhole, Refraction, Dispersion & Color
 * - 5 question types: Concept / Drag / Reverse (Levels 1-3) + Choice / Pinhole Drag (Levels 4-5)
 * - Silent F/2F micro-snap on drag questions, two-step confirmation for progress reset,
 *   and instant authentic ray/phenomenon reveal upon solving.
 */

import { PARAM_LIMITS, applyKeyPointSnap, clamp, traceRays } from '../physics/optics.js';
import {
  PINHOLE_LIMITS,
  PROJECT_3D_SCALE_X,
  computePinholeState,
  project3D,
} from '../physics/pinhole.js';
import { computePrismScene } from '../physics/prism.js';
import {
  ELEMENT_CHOICES,
  PROPERTY_CHOICES,
  QUIZ_LEVELS,
  QUIZ_TYPES,
  evaluateQuestionPhysics,
  getLevelById,
  getPositionChoicesForElement,
  getQuizHintForAttempts,
  getSignedFocalForQuestion,
  gradeQuestion,
} from '../physics/quiz-engine.js';
import { renderOpticsSvg } from '../ui/optics-svg.js';
import { createHitLayer } from '../ui/hit-layer.js';
import { renderRayLegend } from './sim-view.js';
import { renderPinholeRayLegend, renderPinholeSvg } from './pinhole-view.js';
import { renderRefractionSvg } from './refraction-view.js';
import { renderPrismSvg } from './prism-view.js';
import { renderColorSvg } from './color-view.js';

const TYPE_LABELS = {
  [QUIZ_TYPES.CONCEPT]: '觀念判斷題',
  [QUIZ_TYPES.DRAG]: '實作拖曳題',
  [QUIZ_TYPES.REVERSE]: '元件反推題',
  [QUIZ_TYPES.CHOICE]: '觀念選擇題',
  [QUIZ_TYPES.PINHOLE_DRAG]: '實作拖曳題',
};

function renderStarsText(stars) {
  const filled = '★'.repeat(Math.max(0, Math.min(3, stars)));
  const empty = '☆'.repeat(Math.max(0, 3 - stars));
  return `${filled}${empty}`;
}

export function createQuizView(store) {
  const hubEl = document.getElementById('quiz-hub');
  const levelGridEl = document.getElementById('quiz-level-grid');
  const btnResetProgress = document.getElementById('btn-reset-quiz-progress');

  const playEl = document.getElementById('quiz-play');
  const btnBack = document.getElementById('btn-quiz-back');
  const levelNameEl = document.getElementById('quiz-level-name');
  const typeBadgeEl = document.getElementById('quiz-type-badge');
  const counterEl = document.getElementById('quiz-counter');
  const promptEl = document.getElementById('quiz-prompt');
  const answerPanelEl = document.getElementById('quiz-answer-panel');
  const summaryEl = document.getElementById('quiz-summary');

  const svgEl = document.getElementById('quiz-svg');
  const rayLegendEl = document.getElementById('quiz-ray-legend');
  const hitOverlayEl = document.getElementById('quiz-hit-layer');
  const hitLayer = createHitLayer(svgEl, hitOverlayEl);

  btnBack.addEventListener('click', () => {
    hitLayer.cancelActiveDrag();
    store.exitQuizLevel();
  });

  // Two-step non-blocking confirmation modal prevents accidental progress wipe
  btnResetProgress.addEventListener('click', () => {
    store.setConfirmResetModal(true);
  });

  function renderHub() {
    hubEl.hidden = false;
    playEl.hidden = true;
    summaryEl.hidden = true;
    rayLegendEl.hidden = true;
    hitLayer.sync([]);

    const starsMap = store.state.progress.starsByLevel;
    levelGridEl.innerHTML = '';

    for (const lvl of QUIZ_LEVELS) {
      const stars = starsMap[lvl.id] || 0;
      const isExtraLevel = lvl.id === 'level-4' || lvl.id === 'level-5';
      const metaDesc = isExtraLevel
        ? `共 ${lvl.questions.length} 題｜涵蓋光學現象判斷與互動實作`
        : `共 ${lvl.questions.length} 題｜涵蓋觀念判斷、實作拖曳、元件反推`;
      const card = document.createElement('article');
      card.className = 'level-card';
      card.dataset.levelId = lvl.id;
      card.innerHTML = `
        <div>
          <div class="level-card-top">
            <span class="level-badge">${lvl.badge}</span>
            <span class="level-stars" aria-label="已獲 ${stars} 顆星">${renderStarsText(stars)}</span>
          </div>
          <h3>${lvl.title}</h3>
          <p>${lvl.subtitle}</p>
        </div>
        <div>
          <div class="level-meta">${metaDesc}</div>
        </div>
      `;
      const startBtn = document.createElement('button');
      startBtn.type = 'button';
      startBtn.className = 'primary-btn';
      startBtn.dataset.startLevel = lvl.id;
      startBtn.textContent = stars > 0 ? '再次挑戰' : '開始挑戰';
      startBtn.addEventListener('click', () => store.startQuizLevel(lvl.id));
      card.appendChild(startBtn);
      levelGridEl.appendChild(card);
    }
  }

  function renderSummary(session) {
    hubEl.hidden = true;
    playEl.hidden = true;
    summaryEl.hidden = false;
    rayLegendEl.hidden = true;
    hitLayer.sync([]);

    const level = getLevelById(session.levelId);
    const total = level.questions.length;
    const firstTry = level.questions.filter((q) => session.answers[q.id]?.firstTryCorrect).length;
    const rate = Math.round((firstTry / total) * 100);

    summaryEl.innerHTML = `
      <span class="level-badge">${level.title} 完成</span>
      <div class="summary-stars" aria-label="獲得 ${session.earnedStars} 顆星">${renderStarsText(session.earnedStars)}</div>
      <h2>首次答對率 ${rate}%（${firstTry} / ${total} 題）</h2>
      <p class="quiz-hub-sub">${
        session.earnedStars === 3
          ? '太棒了！你已完全掌握這組光學規律！'
          : session.earnedStars === 2
            ? '表現很穩健！再挑戰一次即可拿下滿星。'
            : '已完成全部題目，建議回到探索模式多拖曳觀察，再來衝刺高星等！'
      }</p>
      <div class="summary-actions">
        <button type="button" id="btn-retry-level" class="primary-btn">再挑戰一次</button>
        <button type="button" id="btn-return-hub">回到關卡選單</button>
      </div>
    `;

    summaryEl.querySelector('#btn-retry-level').addEventListener('click', () => {
      store.startQuizLevel(level.id);
    });
    summaryEl.querySelector('#btn-return-hub').addEventListener('click', () => {
      store.exitQuizLevel();
    });
  }

  function renderDomainStage(question, ans) {
    rayLegendEl.hidden = true;
    let pinholeState = null;

    if (question.domain === 'pinhole') {
      const screenX =
        question.type === QUIZ_TYPES.PINHOLE_DRAG
          ? ans.pinholeScreenX
          : question.sceneSpec.screenX;
      pinholeState = computePinholeState({
        ...question.sceneSpec,
        screenX,
      });
      renderPinholeRayLegend(rayLegendEl, ans.revealed);
      renderPinholeSvg(svgEl, pinholeState, {
        showRays: ans.revealed,
        showImage: ans.revealed,
        showTriangles: ans.revealed,
        draggableObject: false,
        draggableHeight: false,
        draggablePinhole: false,
        draggableScreen: question.type === QUIZ_TYPES.PINHOLE_DRAG && !ans.solved,
        poeHidden: false,
      });

      if (question.type === QUIZ_TYPES.PINHOLE_DRAG && !ans.solved) {
        const scr2D = project3D(pinholeState.screenX, 0, 0);
        hitLayer.sync([
          {
            id: 'quiz-pinhole-screen',
            wx: scr2D.x - 24,
            wy: 84,
            wWidth: 48,
            wHeight: 172,
            minWidthPx: 48,
            minHeightPx: 48,
            zIndex: 6,
            cursor: 'ew-resize',
            label: '左右拖曳紙屏調整像距 v',
            enabled: true,
            getSnapshot: () => ({ pinholeScreenX: ans.pinholeScreenX }),
            onDrag: (curWorld, delta, snap) => {
              const nextSX = clamp(
                Math.round(snap.pinholeScreenX + delta.dx / PROJECT_3D_SCALE_X),
                pinholeState.pinholeX + 28,
                PINHOLE_LIMITS.screenX.max,
              );
              store.updateQuizAnswer(question.id, { pinholeScreenX: nextSX });
            },
            onCancel: (snap) => {
              if (snap) store.updateQuizAnswer(question.id, snap);
            },
            onNudge: (dx) => {
              const nextSX = clamp(
                Math.round(ans.pinholeScreenX + dx),
                pinholeState.pinholeX + 28,
                PINHOLE_LIMITS.screenX.max,
              );
              store.updateQuizAnswer(question.id, { pinholeScreenX: nextSX });
            },
          },
        ]);
      } else {
        hitLayer.sync([]);
      }
      return { pinholeState };
    }

    hitLayer.sync([]);

    if (question.domain === 'refraction') {
      renderRefractionSvg(
        svgEl,
        {
          subMode: 'interface',
          ...question.sceneSpec,
          viewMode: 'ray',
          showNormal: true,
          showAngles: true,
          showSpeed: true,
          showIntensity: true,
          showProtractor: false,
        },
        { showResult: ans.revealed, draggable: false, poeHidden: false },
      );
      return {};
    }

    if (question.domain === 'apparent-depth') {
      renderRefractionSvg(
        svgEl,
        {
          subMode: 'apparent-depth',
          ...question.sceneSpec,
        },
        { showResult: ans.revealed, draggable: false, poeHidden: false },
      );
      return {};
    }

    if (question.domain === 'prism') {
      const scene = computePrismScene({
        ...question.sceneSpec,
        showScreen: true,
      });
      renderPrismSvg(svgEl, scene, {
        showDispersion: ans.revealed,
        showScreen: true,
        showNormals: false,
        draggable: false,
        poeHidden: false,
      });
      return {};
    }

    if (question.domain === 'color-mix') {
      // Keep spotlights separated before reveal so screen-blend doesn't spoil the answer!
      const cfg = ans.revealed
        ? {
            subMode: 'mix',
            spotR: { x: -34, y: 12, intensity: question.sceneSpec.r ?? 0 },
            spotG: { x: 34, y: 12, intensity: question.sceneSpec.g ?? 0 },
            spotB: { x: 0, y: -26, intensity: question.sceneSpec.b ?? 0 },
          }
        : {
            subMode: 'mix',
            spotR: { x: -96, y: 0, intensity: question.sceneSpec.r ?? 0 },
            spotG: { x: 96, y: 0, intensity: question.sceneSpec.g ?? 0 },
            spotB: { x: 0, y: -96, intensity: question.sceneSpec.b ?? 0 },
          };
      renderColorSvg(svgEl, cfg, { showResult: ans.revealed, draggable: false, poeHidden: false });
      return {};
    }

    if (question.domain === 'color-filter') {
      renderColorSvg(
        svgEl,
        {
          subMode: 'filter',
          ...question.sceneSpec,
        },
        { showResult: ans.revealed, draggable: false, poeHidden: false },
      );
      return {};
    }

    return {};
  }

  function renderActiveQuestion(session) {
    hubEl.hidden = true;
    summaryEl.hidden = true;
    playEl.hidden = false;

    const level = getLevelById(session.levelId);
    const question = level.questions[session.questionIndex];
    const ans = session.answers[question.id];

    levelNameEl.textContent = level.title;
    typeBadgeEl.textContent = TYPE_LABELS[question.type] || '測驗題';
    counterEl.textContent = `第 ${session.questionIndex + 1} / ${level.questions.length} 題`;
    promptEl.textContent = question.prompt;

    const isExtraQuestion =
      question.type === QUIZ_TYPES.CHOICE || question.type === QUIZ_TYPES.PINHOLE_DRAG;

    let currentObjX = null;
    let extraContext = {};

    if (isExtraQuestion) {
      extraContext = renderDomainStage(question, ans);
    } else {
      // Preserved Levels 1-3 Lens / Mirror rendering
      currentObjX = question.type === QUIZ_TYPES.DRAG ? ans.dragObjectX : question.objectX;
      const signedF = getSignedFocalForQuestion(question);
      const imageResult = evaluateQuestionPhysics(question, currentObjX);

      const showElement = question.type !== QUIZ_TYPES.REVERSE || ans.revealed;
      const showRays = ans.revealed;
      const showImage = question.type === QUIZ_TYPES.REVERSE || ans.revealed;

      const rays = showRays
        ? traceRays({
            elementType: question.elementType,
            signedF,
            diameter: 100,
            objectX: currentObjX,
            objectY: question.objectY,
            rayMode: 'principal',
            imageResult,
          })
        : [];

      renderRayLegend(rayLegendEl, question.elementType, showRays);

      renderOpticsSvg(svgEl, {
        elementType: question.elementType,
        focalMag: question.focalMag,
        diameter: 100,
        objectKind: question.objectKind,
        objectX: currentObjX,
        objectY: question.objectY,
        imageResult,
        rays,
        rayMode: 'principal',
        showRays,
        showImage,
        showF: showElement,
        show2F: showElement,
        showVirtualImage: true,
        showLabels: true,
        showGuides: false,
        secondPointEnabled: false,
        showHRuler: false,
        showVRuler: false,
        hideElement: !showElement,
        snappedLabel: null, // Never show snap text in Quiz mode!
        draggableObject: question.type === QUIZ_TYPES.DRAG && !ans.solved,
        draggableHeight: false,
        draggableFocus: false,
        poeHidden: false,
      });

      if (question.type === QUIZ_TYPES.DRAG && !ans.solved) {
        hitLayer.sync([
          {
            id: 'quiz-drag-object',
            wx: currentObjX - 26,
            wy: question.objectY + 8,
            wWidth: 52,
            wHeight: Math.max(48, Math.abs(question.objectY) + 14),
            zIndex: 5,
            cursor: 'ew-resize',
            label: '水平拖曳物體到正確位置',
            enabled: true,
            getSnapshot: () => ({ dragObjectX: ans.dragObjectX }),
            onDrag: (curWorld, delta, snap) => {
              const rawX = clamp(
                snap.dragObjectX + delta.dx,
                -PARAM_LIMITS.objectDist.max,
                -PARAM_LIMITS.objectDist.min,
              );
              // Silent micro-snap near F / 2F improves touch usability without spoiling text
              const snapped = applyKeyPointSnap({
                objectX: rawX,
                focalMag: question.focalMag,
                elementType: question.elementType,
                snapEnabled: true,
                threshold: 4.0,
              });
              store.updateQuizAnswer(question.id, { dragObjectX: snapped.objectX });
            },
            onCancel: (snap) => {
              if (snap) store.updateQuizAnswer(question.id, snap);
            },
            onNudge: (dx) => {
              const nextX = clamp(
                ans.dragObjectX + dx,
                -PARAM_LIMITS.objectDist.max,
                -PARAM_LIMITS.objectDist.min,
              );
              store.updateQuizAnswer(question.id, { dragObjectX: nextX });
            },
          },
        ]);
      } else {
        hitLayer.sync([]);
      }
    }

    // Build Answer Controls
    answerPanelEl.innerHTML = '';

    if (question.type === QUIZ_TYPES.CONCEPT) {
      const posChoices = getPositionChoicesForElement(question.elementType);

      const posSection = document.createElement('div');
      posSection.className = 'quiz-choice-section';
      posSection.innerHTML = '<span class="quiz-choice-title">1. 選擇成像位置</span>';
      const posGrid = document.createElement('div');
      posGrid.className = 'quiz-choice-grid';
      for (const c of posChoices) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `quiz-choice-btn${ans.selectedPosition === c.code ? ' is-selected' : ''}`;
        b.dataset.posChoice = c.code;
        b.disabled = ans.solved;
        b.textContent = c.label;
        b.addEventListener('click', () => {
          const patch = { selectedPosition: c.code };
          if (c.code === 'infinity') {
            if (!ans.selectedProperty) patch.selectedProperty = 'no-image';
          } else if (ans.selectedProperty === 'no-image') {
            // Clear stale "no-image" property when switching away from "infinity"
            patch.selectedProperty = '';
          }
          store.updateQuizAnswer(question.id, patch);
        });
        posGrid.appendChild(b);
      }
      posSection.appendChild(posGrid);
      answerPanelEl.appendChild(posSection);

      const propSection = document.createElement('div');
      propSection.className = 'quiz-choice-section';
      propSection.innerHTML = '<span class="quiz-choice-title">2. 選擇成像性質（正倒立／大小／虛實）</span>';
      const propGrid = document.createElement('div');
      propGrid.className = 'quiz-choice-grid';
      for (const c of PROPERTY_CHOICES) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `quiz-choice-btn${ans.selectedProperty === c.code ? ' is-selected' : ''}`;
        b.dataset.propChoice = c.code;
        b.disabled = ans.solved;
        b.textContent = c.label;
        b.addEventListener('click', () => {
          store.updateQuizAnswer(question.id, { selectedProperty: c.code });
        });
        propGrid.appendChild(b);
      }
      propSection.appendChild(propGrid);
      answerPanelEl.appendChild(propSection);
    } else if (question.type === QUIZ_TYPES.REVERSE) {
      const elemSection = document.createElement('div');
      elemSection.className = 'quiz-choice-section';
      elemSection.innerHTML = '<span class="quiz-choice-title">判斷中央遮罩內的光學元件</span>';
      const elemGrid = document.createElement('div');
      elemGrid.className = 'quiz-choice-grid';
      for (const c of ELEMENT_CHOICES) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `quiz-choice-btn${ans.selectedElement === c.code ? ' is-selected' : ''}`;
        b.dataset.elemChoice = c.code;
        b.disabled = ans.solved;
        b.textContent = c.label;
        b.addEventListener('click', () => {
          store.updateQuizAnswer(question.id, { selectedElement: c.code });
        });
        elemGrid.appendChild(b);
      }
      elemSection.appendChild(elemGrid);
      answerPanelEl.appendChild(elemSection);
    } else if (question.type === QUIZ_TYPES.CHOICE) {
      const choiceSection = document.createElement('div');
      choiceSection.className = 'quiz-choice-section';
      choiceSection.innerHTML = '<span class="quiz-choice-title">選擇正確的光學現象與結論</span>';
      const choiceGrid = document.createElement('div');
      choiceGrid.className = 'quiz-choice-grid';
      const displayChoices = ans.shuffledChoices || question.choices;
      for (const c of displayChoices) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `quiz-choice-btn${ans.selectedChoice === c.code ? ' is-selected' : ''}`;
        b.dataset.choiceCode = c.code;
        b.disabled = ans.solved;
        b.textContent = c.label;
        b.addEventListener('click', () => {
          store.updateQuizAnswer(question.id, { selectedChoice: c.code });
        });
        choiceGrid.appendChild(b);
      }
      choiceSection.appendChild(choiceGrid);
      answerPanelEl.appendChild(choiceSection);
    }

    const actionBar = document.createElement('div');
    actionBar.className = 'quiz-action-bar';

    if (question.type === QUIZ_TYPES.DRAG) {
      const readout = document.createElement('span');
      readout.className = 'quiz-drag-readout';
      readout.textContent = `目前物距 p = ${Math.round(Math.abs(currentObjX))} cm（焦距 f = ${question.focalMag} cm）`;
      actionBar.appendChild(readout);
    } else if (question.type === QUIZ_TYPES.PINHOLE_DRAG && extraContext.pinholeState) {
      const readout = document.createElement('span');
      readout.className = 'quiz-drag-readout';
      readout.textContent = `目前像距 v = ${Math.round(extraContext.pinholeState.v)} cm（物距 u = ${Math.round(extraContext.pinholeState.u)} cm）`;
      actionBar.appendChild(readout);
    } else {
      const spacer = document.createElement('span');
      spacer.className = 'level-meta';
      spacer.textContent = ans.attempts > 0 ? `已嘗試 ${ans.attempts} 次` : '作答後立即展開光路驗證';
      actionBar.appendChild(spacer);
    }

    if (!ans.solved) {
      const submitBtn = document.createElement('button');
      submitBtn.type = 'button';
      submitBtn.id = 'btn-quiz-submit';
      submitBtn.className = 'primary-btn';
      const isDragType =
        question.type === QUIZ_TYPES.DRAG || question.type === QUIZ_TYPES.PINHOLE_DRAG;
      submitBtn.textContent = isDragType ? '送出目前位置' : '送出作答';

      const canSubmit =
        isDragType ||
        (question.type === QUIZ_TYPES.CONCEPT && ans.selectedPosition && ans.selectedProperty) ||
        (question.type === QUIZ_TYPES.REVERSE && ans.selectedElement) ||
        (question.type === QUIZ_TYPES.CHOICE && ans.selectedChoice);
      submitBtn.disabled = !canSubmit;

      submitBtn.addEventListener('click', () => {
        let submission;
        if (question.type === QUIZ_TYPES.CONCEPT) {
          submission = { positionCode: ans.selectedPosition, propertyCode: ans.selectedProperty };
        } else if (question.type === QUIZ_TYPES.DRAG) {
          submission = { objectX: ans.dragObjectX };
        } else if (question.type === QUIZ_TYPES.REVERSE) {
          submission = { elementType: ans.selectedElement };
        } else if (question.type === QUIZ_TYPES.PINHOLE_DRAG) {
          submission = { screenX: ans.pinholeScreenX };
        } else {
          submission = { choiceCode: ans.selectedChoice };
        }
        const result = gradeQuestion(question, submission);
        store.recordQuizAttempt(question.id, result);
      });
      actionBar.appendChild(submitBtn);
    } else {
      const nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.id = 'btn-quiz-next';
      nextBtn.className = 'primary-btn';
      const isLast = session.questionIndex === level.questions.length - 1;
      nextBtn.textContent = isLast ? '查看關卡結算 →' : '下一題 →';
      nextBtn.addEventListener('click', () => {
        store.goToQuizQuestion(session.questionIndex + 1);
      });
      actionBar.appendChild(nextBtn);
    }

    answerPanelEl.appendChild(actionBar);

    if (ans.lastFeedback) {
      const fb = document.createElement('div');
      fb.className = `quiz-feedback ${ans.lastCorrect ? 'is-correct' : 'is-wrong'}`;
      fb.innerHTML = `<span>${ans.lastFeedback}</span>`;
      if (ans.showHint && !ans.solved) {
        const hintObj = getQuizHintForAttempts(question, ans.wrongAttempts || ans.attempts);
        if (hintObj && hintObj.text) {
          const hintEl = document.createElement('span');
          hintEl.className = 'quiz-hint-text';
          hintEl.dataset.hintStage = String(hintObj.stage);
          hintEl.textContent = `${hintObj.label}：${hintObj.text}`;
          fb.appendChild(hintEl);
        }
      }
      answerPanelEl.appendChild(fb);
    }
  }

  function render() {
    if (store.state.config.activeMode !== 'quiz') {
      hitLayer.cancelActiveDrag();
      return;
    }

    const session = store.state.progress.quizSession;
    if (!session) {
      renderHub();
    } else if (session.completed) {
      renderSummary(session);
    } else {
      renderActiveQuestion(session);
    }
  }

  function syncLayout() {
    if (store.state.config.activeMode === 'quiz' && store.state.progress.quizSession) {
      render();
    }
  }

  return { render, syncLayout, cancelDrag: () => hitLayer.cancelActiveDrag() };
}
