import { state } from '../state/store.js';
import { normKey } from '../core/paths.js';
import { hueFromString, initials } from '../core/format.js';

export const $ = (sel, root) => (root || document).querySelector(sel);
export const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

export function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

const ICON_PATHS = {
  play: '<path d="M6.2 5.1v13.8a.9.9 0 0 0 1.4.8l10.2-6.9a.9.9 0 0 0 0-1.6L7.6 4.3A.9.9 0 0 0 6.2 5.1Z"/>',
  pause: '<path d="M7 4.5h3.4v15H7zM13.6 4.5H17v15h-3.4z"/>',
  prev: '<path d="M6 5h2.2v14H6zM18 5.6v12.8L8.8 12z"/>',
  next: '<path d="M16 5h2v14h-2zM6 5.6v12.8L15.2 12z"/>',
  close: '<path d="m6.3 5 5.7 5.7L17.7 5 19 6.3 13.3 12l5.7 5.7-1.3 1.3-5.7-5.7L6.3 19 5 17.7 10.7 12 5 6.3z"/>',
  volume: '<path d="M4 9.5v5h3.2L12 18V6L7.2 9.5H4Z"/><path d="M14.5 8.5a4.5 4.5 0 0 1 0 7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
  volumeOff: '<path d="M4 9.5v5h3.2L12 18V6L7.2 9.5H4Z"/><path d="m15 9.5 4 4m0-4-4 4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>',
};

export function icon(name, size = 16) {
  return '<svg class="ic ic-' + name + '" width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">' + (ICON_PATHS[name] || '') + '</svg>';
}

export function playBtnHtml(queue, i, path, big) {
  return '<button type="button" class="playbtn' + (big ? ' big' : '') + '" data-q="' + esc(queue) + '" data-i="' + i + '" data-p="' + esc(path) + '" title="Слушать в браузере" aria-label="Слушать">' + icon('play') + icon('pause') + '</button>';
}

let toastTimer = null;

export function toast(msg, ms) {
  const el = $('#toast');
  if (!el) return;
  el.innerHTML = msg;
  el.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('on'), ms || 3800);
}

export function ph(name, cls) {
  const hue = hueFromString(name || 'x');
  return '<div class="' + cls + ' ph" style="background:hsl(' + hue + ',32%,30%)">' + esc(initials(name)) + '</div>';
}

export function coverImg(trackPath, name, cls) {
  const url = trackPath ? state.covers.get(normKey(trackPath)) : null;
  if (url) return '<img class="' + cls + '" src="' + url + '" alt="" loading="lazy">';
  return ph(name, cls);
}

/**
 * Cover holder. If the cover is already cached, render the <img> immediately.
 * This is what keeps covers from disappearing when a table is re-rendered or filtered.
 */
export function covHolder(trackPath, name, cls) {
  const klass = cls || 'cov';
  const url = trackPath ? state.covers.get(normKey(trackPath)) : null;
  const inner = url
    ? '<img class="' + klass + '" src="' + url + '" alt="" loading="lazy">'
    : ph(name, klass);
  return '<span class="cov-holder" data-cov="' + esc(trackPath || '') + '" data-cls="' + esc(klass) + '"' +
    (url ? ' data-done="1"' : '') + '>' + inner + '</span>';
}

export function debounce(fn, ms = 120) {
  let t = null;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}
