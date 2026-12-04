import { state } from '../state/store.js';

const KEY = 'hiby_settings_v2';

export function loadSettings() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const data = JSON.parse(raw);
      if (data && typeof data === 'object') {
        Object.assign(state.settings, data);
      }
    }
  } catch (e) {}
}

export function saveSettings(patch) {
  if (patch) Object.assign(state.settings, patch);
  try {
    localStorage.setItem(KEY, JSON.stringify(state.settings));
  } catch (e) {}
}

export function setTipDismissed() {
  saveSettings({ tipDismissed: true });
}
