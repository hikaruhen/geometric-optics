/**
 * Application bootstrap — v1.2:
 * Wires 4-layer store, Lens/Mirror exploration view, floating Settings drawer,
 * Quiz challenge view, fullscreen toggle, help modal, reset confirmation modal, and resize sync.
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

const btnSettings = document.getElementById('btn-settings');
const settingsDrawerEl = document.getElementById('settings-drawer');
const btnCloseSettings = document.getElementById('btn-close-settings');

const confirmResetModalEl = document.getElementById('confirm-reset-modal');
const btnConfirmResetClose = document.getElementById('btn-confirm-reset-close');
const btnConfirmResetCancel = document.getElementById('btn-confirm-reset-cancel');
const btnConfirmResetYes = document.getElementById('btn-confirm-reset-yes');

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
      store.setConfirmResetModal(true);
    }
  }
});

btnHelp.addEventListener('click', () => {
  store.setSettingsDrawer(false);
  store.setHelpModal(true);
});
btnCloseHelp.addEventListener('click', () => store.setHelpModal(false));
helpModalEl.addEventListener('click', (e) => {
  if (e.target === helpModalEl) store.setHelpModal(false);
});

btnSettings.addEventListener('click', (e) => {
  e.stopPropagation();
  store.setSettingsDrawer(!store.state.playIntent.showSettingsDrawer);
});
btnCloseSettings.addEventListener('click', () => store.setSettingsDrawer(false));

// Close floating settings drawer when clicking/tapping outside it
document.addEventListener('pointerdown', (e) => {
  if (!store.state.playIntent.showSettingsDrawer) return;
  if (settingsDrawerEl.contains(e.target) || btnSettings.contains(e.target)) return;
  store.setSettingsDrawer(false);
});

btnConfirmResetClose.addEventListener('click', () => store.setConfirmResetModal(false));
btnConfirmResetCancel.addEventListener('click', () => store.setConfirmResetModal(false));
btnConfirmResetYes.addEventListener('click', () => store.resetAllQuizProgress());
confirmResetModalEl.addEventListener('click', (e) => {
  if (e.target === confirmResetModalEl) store.setConfirmResetModal(false);
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (store.state.playIntent.showConfirmResetModal) {
      e.preventDefault();
      store.setConfirmResetModal(false);
    } else if (store.state.playIntent.showHelpModal) {
      e.preventDefault();
      store.setHelpModal(false);
    } else if (store.state.playIntent.showSettingsDrawer) {
      e.preventDefault();
      store.setSettingsDrawer(false);
    }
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
  btnFullscreen.title = document.fullscreenElement ? '退出全螢幕' : '切換全螢幕';
  btnFullscreen.setAttribute('aria-label', btnFullscreen.title);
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
  confirmResetModalEl.hidden = !store.state.playIntent.showConfirmResetModal;

  const drawerOpen = tab !== 'quiz' && store.state.playIntent.showSettingsDrawer;
  settingsDrawerEl.hidden = !drawerOpen;
  btnSettings.classList.toggle('is-open', drawerOpen);
  btnSettings.setAttribute('aria-expanded', String(drawerOpen));

  if (tab === 'quiz') {
    quizView.render();
  } else {
    simView.render();
  }
}

store.subscribe(renderAll);

let resizeRaf = null;
window.addEventListener('resize', () => {
  if (resizeRaf) cancelAnimationFrame(resizeRaf);
  resizeRaf = requestAnimationFrame(() => {
    simView.syncLayout();
    quizView.syncLayout();
  });
});

renderAll();
requestAnimationFrame(() => {
  simView.syncLayout();
  quizView.syncLayout();
});
