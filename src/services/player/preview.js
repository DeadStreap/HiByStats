import { state } from '../../state/store.js';
import { matchTrack } from './matching.js';
import { saveSettings } from '../settings.js';
import { toast } from '../../ui/dom.js';

const preview = {
  a: null,
  token: 0,
  url: null,
  track: null,
  fadeTimer: null,
  targetVolume: 0.18,
};

function ensurePreviewAudio() {
  if (!preview.a) {
    preview.a = new Audio();
    preview.a.addEventListener('ended', () => stopPreview({ fade: false }));
    preview.a.addEventListener('error', () => stopPreview({ fade: false }));
  }
  return preview.a;
}

function clearFade() {
  if (preview.fadeTimer) {
    clearInterval(preview.fadeTimer);
    preview.fadeTimer = null;
  }
}

function fadeTo(audio, to, ms, done) {
  clearFade();
  const from = audio.volume;
  const steps = Math.max(1, Math.round(ms / 40));
  let i = 0;
  preview.fadeTimer = setInterval(() => {
    i++;
    const t = Math.min(1, i / steps);
    audio.volume = Math.max(0, Math.min(1, from + (to - from) * t));
    if (t >= 1) {
      clearFade();
      if (done) done();
    }
  }, 40);
}

export function isPreviewEnabled() {
  return state.settings.previewEnabled !== false;
}

export function setPreviewEnabled(enabled) {
  state.settings.previewEnabled = !!enabled;
  saveSettings();
  if (!enabled) stopPreview({ fade: false });
}

export function togglePreviewEnabled() {
  setPreviewEnabled(!isPreviewEnabled());
  return isPreviewEnabled();
}

export async function previewTrack(track) {
  if (!track || !isPreviewEnabled()) return;
  if (!state.player.files || !state.player.files.size) return;
  if (state.playing) return;
  if (state.previewBlocked) return;
  const token = ++preview.token;
  stopPreview({ fade: false });
  preview.token = token;
  const m = matchTrack(track);
  if (!m) return;
  try {
    const f = await m.getFile();
    if (preview.token !== token) return;
    if (preview.url) URL.revokeObjectURL(preview.url);
    preview.url = URL.createObjectURL(f);
    const a = ensurePreviewAudio();
    a.src = preview.url;
    a.volume = 0;
    a.loop = false;
    preview.track = track;
    await a.play();
    if (preview.token !== token) { a.pause(); return; }
    state.previewBlocked = false;
    fadeTo(a, preview.targetVolume, 1200);
  } catch (e) {
    if (preview.token !== token) return;
    state.previewBlocked = true;
    toast('Браузер заблокировал автозвук. Нажми кнопку звука на слайде, чтобы включить тихий предпросмотр, или кнопку воспроизведения для полного прослушивания.', 4800);
  }
}

export function stopPreview({ fade = true } = {}) {
  preview.token++;
  const a = preview.a;
  if (!a) return;
  if (fade && !a.paused) {
    fadeTo(a, 0, 250, () => {
      try { a.pause(); } catch (e) {}
      a.removeAttribute('src');
      try { a.load(); } catch (e) {}
      if (preview.url) { URL.revokeObjectURL(preview.url); preview.url = null; }
      preview.track = null;
    });
  } else {
    clearFade();
    try { a.pause(); } catch (e) {}
    a.removeAttribute('src');
    try { a.load(); } catch (e) {}
    if (preview.url) { URL.revokeObjectURL(preview.url); preview.url = null; }
    preview.track = null;
  }
}

export function wirePreviewVisibility() {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') stopPreview({ fade: false });
  });
}
