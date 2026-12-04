import { state } from '../../state/store.js';
import { normKey } from '../../core/paths.js';
import { fmtDur, stripAlbumYear } from '../../core/format.js';
import { matchTrack } from './matching.js';
import { getCoverUrl } from './covers.js';
import { stopPreview } from './preview.js';
import { icon, toast } from '../../ui/dom.js';

const pl = { a: null, queue: [], qi: -1, cur: null, url: null };
const queues = new Map();

export function registerQueue(name, arr) {
  queues.set(name, arr);
  return name;
}

export function getQueue(name) {
  return queues.get(name) || [];
}

export function clearQueues() {
  queues.clear();
}

export function ensureAudio() {
  if (!pl.a) {
    pl.a = new Audio();
    pl.a.addEventListener('timeupdate', pbSync);
    pl.a.addEventListener('ended', () => playerNext());
    pl.a.addEventListener('loadedmetadata', pbSync);
    pl.a.addEventListener('error', () => {
      if (pl.cur) toast('Не удалось воспроизвести «' + escapeHtml(pl.cur.title) + '» - возможно, кодек не поддерживается браузером.');
      pbReset();
    });
    pl.a.addEventListener('play', pbIcon);
    pl.a.addEventListener('pause', pbIcon);
  }
  return pl.a;
}

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export async function playTrack(track, queueRef) {
  if (!state.player.files || !state.player.files.size) {
    toast('Подключи плеер в Chrome / Edge (кнопка «Подключить плеер») - тогда треки заиграют прямо здесь.');
    return;
  }
  const m = matchTrack(track);
  if (!m) {
    toast('Файл не найден на подключённом плеере:<br><span style="color:#86868B;font-size:12px">' + escapeHtml(track.path) + '</span>', 5000);
    return;
  }
  stopPreview({ fade: false });
  const a = ensureAudio();
  if (pl.cur === track && !a.paused) { a.pause(); pbIcon(); return; }
  if (pl.cur === track && a.paused) { try { await a.play(); } catch (e) {} pbIcon(); return; }
  try {
    if (pl.url) { URL.revokeObjectURL(pl.url); pl.url = null; }
    const f = await m.getFile();
    pl.url = URL.createObjectURL(f);
    a.src = pl.url;
    const queue = Array.isArray(queueRef) ? queueRef : getQueue(queueRef);
    pl.queue = queue && queue.length ? queue : [track];
    pl.qi = Math.max(0, pl.queue.indexOf(track));
    pl.cur = track;
    await a.play();
    pbShow(track);
    pbIcon();
  } catch (e) {
    toast('Не удалось воспроизвести «' + escapeHtml(track.title) + '»: ' + (e && e.name === 'NotAllowedError' ? 'браузер заблокировал автозапуск - нажми кнопку воспроизведения ещё раз.' : 'формат может не поддерживаться.'));
    pl.cur = null;
  }
}

export function pbShow(track) {
  const bar = document.querySelector('#playerbar');
  bar.classList.add('on');
  document.querySelector('#pb-title').textContent = track.title;
  document.querySelector('#pb-artist').textContent = track.artist + (track.album ? ' - ' + stripAlbumYear(track.album) : '');
  const cov = document.querySelector('#pb-cover');
  const url = state.covers.get(normKey(track.path));
  cov.style.display = '';
  if (url) cov.src = url;
  else {
    cov.removeAttribute('src');
    cov.style.background = 'hsl(' + hue(track.title) + ',32%,30%)';
    getCoverUrl(track).then(u => {
      if (u && pl.cur && pl.cur.path === track.path) { cov.removeAttribute('style'); cov.src = u; }
    }).catch(() => {});
  }
  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title, artist: track.artist, album: stripAlbumYear(track.album),
        artwork: url ? [{ src: url, sizes: '512x512' }] : [],
      });
    } catch (e) {}
  }
}

function hue(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) % 360;
  return h;
}

export function pbIcon() {
  const a = pl.a;
  state.playing = !!(a && pl.cur && !a.paused);
  const btn = document.querySelector('#pb-play');
  if (btn) btn.classList.toggle('playing', state.playing);
  document.querySelectorAll('[data-p]').forEach(b => {
    b.classList.toggle('playing', state.playing && !!pl.cur && b.dataset.p === pl.cur.path);
  });
}

export function pbSync() {
  const a = pl.a;
  if (!a) return;
  const seek = document.querySelector('#pb-seek');
  if (a.duration && isFinite(a.duration)) {
    if (!seek.dataset.drag) {
      seek.value = Math.round(a.currentTime / a.duration * 1000);
      seek.style.setProperty('--p', (seek.value / 10) + '%');
    }
    document.querySelector('#pb-dur').textContent = fmtDur(a.duration * 1000);
  }
  document.querySelector('#pb-cur').textContent = fmtDur(a.currentTime * 1000 || 0);
}

export function pbReset() {
  pl.cur = null;
  state.playing = false;
  const bar = document.querySelector('#playerbar');
  if (bar) bar.classList.remove('on');
  document.querySelectorAll('[data-p]').forEach(b => b.classList.remove('playing'));
  const btn = document.querySelector('#pb-play');
  if (btn) btn.classList.remove('playing');
}

export function stopPlayback() {
  if (pl.a) {
    try { pl.a.pause(); } catch (e) {}
    pl.a.removeAttribute('src');
    try { pl.a.load(); } catch (e) {}
  }
  if (pl.url) { URL.revokeObjectURL(pl.url); pl.url = null; }
  pbReset();
}

export function playerToggle() {
  const a = ensureAudio();
  if (!pl.cur) return;
  if (a.paused) a.play().catch(() => {}); else a.pause();
}

export function playerNext() {
  if (pl.qi + 1 < pl.queue.length) playTrack(pl.queue[pl.qi + 1], pl.queue);
  else pbReset();
}

export function playerPrev() {
  if (pl.qi - 1 >= 0) playTrack(pl.queue[pl.qi - 1], pl.queue);
  else if (pl.a) pl.a.currentTime = 0;
}

export function wirePlayer() {
  const playBtn = document.querySelector('#pb-play');
  if (playBtn) {
    playBtn.innerHTML = icon('play') + icon('pause');
    playBtn.onclick = () => playerToggle();
  }
  const nextBtn = document.querySelector('#pb-next');
  if (nextBtn) {
    nextBtn.innerHTML = icon('next');
    nextBtn.onclick = () => playerNext();
  }
  const prevBtn = document.querySelector('#pb-prev');
  if (prevBtn) {
    prevBtn.innerHTML = icon('prev');
    prevBtn.onclick = () => playerPrev();
  }
  const closeBtn = document.querySelector('#pb-close');
  if (closeBtn) {
    closeBtn.innerHTML = icon('close');
    closeBtn.onclick = () => { stopPlayback(); };
  }
  const volIcon = document.querySelector('.pb-vol-icon');
  if (volIcon) volIcon.innerHTML = icon('volume');

  const seek = document.querySelector('#pb-seek');
  if (seek) {
    seek.style.setProperty('--p', '0%');
    seek.addEventListener('input', () => {
      const a = ensureAudio();
      if (a.duration && isFinite(a.duration)) a.currentTime = (+seek.value / 1000) * a.duration;
      seek.style.setProperty('--p', (+seek.value / 10) + '%');
    });
    seek.addEventListener('pointerdown', () => { seek.dataset.drag = '1'; });
    seek.addEventListener('pointerup', () => { delete seek.dataset.drag; });
  }

  const vol = document.querySelector('#pb-vol');
  if (vol) {
    vol.style.setProperty('--p', vol.value + '%');
    vol.oninput = (e) => {
      ensureAudio().volume = e.target.value / 100;
      e.target.style.setProperty('--p', e.target.value + '%');
    };
  }
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-q]');
    if (!btn) return;
    e.stopPropagation();
    const queue = getQueue(btn.dataset.q);
    const track = queue && queue[+btn.dataset.i];
    if (track) playTrack(track, btn.dataset.q);
  });
  document.addEventListener('keydown', (e) => {
    if (e.target instanceof Element && e.target.matches('input,select,textarea')) return;
    if (e.code === 'Space' && state.playing && state.settings.mode === 'dash') { e.preventDefault(); playerToggle(); }
  });
  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.setActionHandler('play', () => playerToggle());
      navigator.mediaSession.setActionHandler('pause', () => playerToggle());
      navigator.mediaSession.setActionHandler('nexttrack', () => playerNext());
      navigator.mediaSession.setActionHandler('previoustrack', () => playerPrev());
    } catch (e) {}
  }
}
