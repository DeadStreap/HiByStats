import { state } from '../state/store.js';
import { $, $$ } from './dom.js';
import { saveSettings } from '../services/settings.js';
import { stopPreview } from '../services/player/preview.js';
import { renderHeader } from './header.js';
import { renderDash } from './dashboard/index.js';
import { buildSlides, renderSlide, slidesLength } from './slides.js';
import { appHooks } from '../app/hooks.js';

export function setWelcomeMsg(m) {
  const el = $('#welcome-msg');
  if (el) el.textContent = m || '';
}

export function showWelcome(keepApp) {
  $('#welcome').style.display = 'flex';
  if (!keepApp) $('#app').style.display = 'none';
}

export function showApp() {
  $('#welcome').style.display = 'none';
  $('#app').style.display = 'block';
}

export function openTab(tab) {
  state.settings.activeTab = tab;
  saveSettings();
  $$('.tabpane').forEach(p => { p.style.display = 'none'; });
  const pane = $('#tab-' + tab);
  if (pane) pane.style.display = 'block';
  $$('.tabbtn').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
}

function applyModeChrome(mode) {
  $('#slides-wrap').classList.toggle('on', mode === 'slides');
  $('#dash-wrap').style.display = mode === 'dash' ? 'block' : 'none';
  $('#btn-slides').style.display = mode === 'dash' ? '' : 'none';
  $('#btn-dash').style.display = mode === 'slides' ? '' : 'none';
}

export function openMode(mode) {
  state.settings.mode = mode;
  saveSettings();
  applyModeChrome(mode);
  if (mode === 'dash') {
    stopPreview({ fade: true });
    openTab(state.settings.activeTab || 'overview');
    return;
  }
  buildSlides();
  state.slideIdx = Math.min(state.slideIdx, Math.max(0, slidesLength() - 1));
  renderSlide(state.slideIdx);
}

export function renderAll() {
  renderHeader();
  renderDash();
  buildSlides();
  const mode = state.settings.mode === 'slides' ? 'slides' : 'dash';
  applyModeChrome(mode);
  if (mode === 'slides') {
    state.slideIdx = Math.min(state.slideIdx, Math.max(0, slidesLength() - 1));
    renderSlide(state.slideIdx);
  } else {
    openTab(state.settings.activeTab || 'overview');
  }
}

appHooks.renderAll = renderAll;
appHooks.renderHeader = renderHeader;
appHooks.showApp = showApp;
appHooks.showWelcome = showWelcome;
appHooks.openMode = openMode;
appHooks.openTab = openTab;
