/**
 * Quiz Mode view: 3 freely accessible levels, 3 question types (Concept / Drag / Reverse),
 * silent F/2F micro-snap on drag questions, two-step confirmation for progress reset,
 * and instant 3-color principal ray reveal upon solving.
 */

import { PARAM_LIMITS, applyKeyPointSnap, clamp, traceRays } from '../physics/optics.js';
import {
  ELEMENT_CHOICES,
  PROPERTY_CHOICES,
  QUIZ_LEVELS,
  QUIZ_TYPES,
  evaluateQuestionPhysics,
  getLevelById,
  getPositionChoicesForElement,
  getSignedFocalForQuestion,
  gradeQuestion,
} from '../physics/quiz-engine.js';
import { renderOpticsSvg } from '../ui/optics-svg.js';
import { createHitLayer } from '../ui/hit-layer.js';
import { renderRayLegend } from './sim-view.js';

const TYPE_LABELS = {
  [QUIZ_TYPES.CONCEPT]: '觀念判斷題',
  [QUIZ_TYPES.DRAG]: '實作拖曳題',
  [QUIZ_TYPES.REVERSE]: '元件反推題',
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
          <div class="level-meta">共 ${lvl.questions.length} 題｜涵蓋觀念判斷、實作拖曳、元件反推</div>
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
          ? '太棒了！你已完全掌握這組光學成像規律！'
          : session.earnedStars === 2
            ? '表現很穩健！再挑戰一次即可拿下滿星。'
            : '已完成全部題目，建議回到模擬分頁多拖曳觀察，再來衝刺高星等！'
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

  function renderActiveQuestion(session) {
    hubEl.hidden = true;
    summaryEl.hidden = true;
    playEl.hidden = false;

    const level = getLevelById(session.levelId);
    const question = level.questions[session.questionIndex];
    const ans = session.answers[question.id];

    levelNameEl.textContent = level.title;
    typeBadgeEl.textContent = TYPE_LABELS[question.type];
    counterEl.textContent = `第 ${session.questionIndex + 1} / ${level.questions.length} 題`;
    promptEl.textContent = question.prompt;

    const currentObjX =
      question.type === QUIZ_TYPES.DRAG ? ans.dragObjectX : question.objectX;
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
    }

    const actionBar = document.createElement('div');
    actionBar.className = 'quiz-action-bar';

    if (question.type === QUIZ_TYPES.DRAG) {
      const readout = document.createElement('span');
      readout.className = 'quiz-drag-readout';
      readout.textContent = `目前物距 p = ${Math.round(Math.abs(currentObjX))} cm（焦距 f = ${question.focalMag} cm）`;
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
      submitBtn.textContent = question.type === QUIZ_TYPES.DRAG ? '送出目前位置' : '送出作答';

      const canSubmit =
        question.type === QUIZ_TYPES.DRAG ||
        (question.type === QUIZ_TYPES.CONCEPT && ans.selectedPosition && ans.selectedProperty) ||
        (question.type === QUIZ_TYPES.REVERSE && ans.selectedElement);
      submitBtn.disabled = !canSubmit;

      submitBtn.addEventListener('click', () => {
        const submission =
          question.type === QUIZ_TYPES.CONCEPT
            ? { positionCode: ans.selectedPosition, propertyCode: ans.selectedProperty }
            : question.type === QUIZ_TYPES.DRAG
              ? { objectX: ans.dragObjectX }
              : { elementType: ans.selectedElement };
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
        const hintEl = document.createElement('span');
        hintEl.className = 'quiz-hint-text';
        hintEl.textContent = `提示：${question.hint}`;
        fb.appendChild(hintEl);
      }
      answerPanelEl.appendChild(fb);
    }
  }

  function render() {
    if (store.state.config.activeTab !== 'quiz') {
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
    if (store.state.config.activeTab === 'quiz' && store.state.progress.quizSession) {
      render();
    }
  }

  return { render, syncLayout, cancelDrag: () => hitLayer.cancelActiveDrag() };
}
