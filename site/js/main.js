/**
 * Application bootstrap: wires 4-layer store, Lens/Mirror exploration view,
 * Quiz challenge view, fullscreen toggle, help modal, and responsive layout sync.
 */

import { createStore } from './state/store.js';
import { createSimView } from './views/sim-view.js';
import { createQuizView } from './views/quiz-view.js';

const store = createStore();
const simView = createSimView(store);
const quizView = createQuizView(store);

const simWorkspaceEl = document.getElementById('sim-workspace');
const quizWorkspaceEl = document.getElementById('quiz-workspace');
const tabButtons = Array.from(document.querySelectorAll('.tab-btn'));

const btnReset = document.getElementById('btn-reset');
const btnHelp = document.getElementById('btn-help');
const btnFullscreen = document.getElementById('btn-fullscreen');
const helpModalEl = document.getElementById('help-modal');
const btnCloseHelp = document.getElementById('btn-close-help');

const portraitHintEl = document.getElementById('portrait-hint');
const btnDismissHint = document.getElementById('btn-dismiss-hint');
let portraitHintDismissed = false;

function updatePortraitHint() {
  const isNarrowPortrait = window.innerWidth < 640 && window.innerHeight > window.innerWidth;
  portraitHintEl.hidden = !isNarrowPortrait || portraitHintDismissed;
}

btnDismissHint.addEventListener('click', () => {
  portraitHintDismissed = true;
  portraitHintEl.hidden = true;
});

for (const btn of tabButtons) {
  btn.addEventListener('click', () => {
    simView.cancelDrag();
    quizView.cancelDrag();
    store.setTab(btn.dataset.tab);
  });
}

btnReset.addEventListener('click', () => {
  const tab = store.state.config.activeTab;
  if (tab === 'lens' || tab === 'mirror') {
    store.resetBench(tab);
  } else if (tab === 'quiz') {
    const session = store.state.progress.quizSession;
    if (session) {
      store.startQuizLevel(session.levelId);
    } else {
      store.resetAllQuizProgress();
    }
  }
});

btnHelp.addEventListener('click', () => store.setHelpModal(true));
btnCloseHelp.addEventListener('click', () => store.setHelpModal(false));
helpModalEl.addEventListener('click', (e) => {
  if (e.target === helpModalEl) store.setHelpModal(false);
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && store.state.playIntent.showHelpModal) {
    e.preventDefault();
    store.setHelpModal(false);
  }
});

btnFullscreen.addEventListener('click', async () => {
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
    } else {
      await document.exitFullscreen();
    }
  } catch {
    // Fullscreen may be blocked in headless or restricted iframes
  }
});

document.addEventListener('fullscreenchange', () => {
  btnFullscreen.textContent = document.fullscreenElement ? '⛶ 退出全螢幕' : '⛶ 全螢幕';
  requestAnimationFrame(() => {
    simView.syncLayout();
    quizView.syncLayout();
  });
});

function renderAll() {
  const tab = store.state.config.activeTab;

  for (const btn of tabButtons) {
    const active = btn.dataset.tab === tab;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  }

  simWorkspaceEl.hidden = tab === 'quiz';
  quizWorkspaceEl.hidden = tab !== 'quiz';
  helpModalEl.hidden = !store.state.playIntent.showHelpModal;

  if (tab === 'quiz') {
    quizView.render();
  } else {
    simView.render();
  }
}

store.subscribe(renderAll);

let resizeRaf = null;
window.addEventListener('resize', () => {
  updatePortraitHint();
  if (resizeRaf) cancelAnimationFrame(resizeRaf);
  resizeRaf = requestAnimationFrame(() => {
    simView.syncLayout();
    quizView.syncLayout();
  });
});

// Initial render
updatePortraitHint();
renderAll();
// Sync hit-layer geometry once layout settles
requestAnimationFrame(() => {
  simView.syncLayout();
  quizView.syncLayout();
});
