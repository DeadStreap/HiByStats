import '../styles/base.css';
import '../styles/slides.css';
import '../styles/dashboard.css';

import { state } from '../state/store.js';
import { $, toast, icon } from '../ui/dom.js';
import { loadSettings } from '../services/settings.js';
import { loadStoredHandles, queryHandlePermission } from '../services/storage/handles.js';
import { initSnapshots, importSnapshots, importSnapshotBuffer, refreshSnapshots } from '../services/snapshots/repository.js';
import { preloadCoversFromIdb, scheduleCovers } from '../services/player/covers.js';
import { enrichInBackground } from '../services/player/enrich.js';
import { restoreFromAuto, handleDbFiles } from '../services/db/load.js';
import {
  connectPlayer, refreshPlayer, reconnectPlayer, disconnectPlayer,
  connectMusicFolder, connectMusicFiles,
} from '../services/player/connect.js';
import { wirePlayer } from '../services/player/audio.js';
import { wirePreviewVisibility } from '../services/player/preview.js';
import { renderAll, openMode, openTab, showWelcome } from '../ui/shell.js';
import { nextSlide, closeSlides, toggleSlidePreview, renderSlide } from '../ui/slides.js';
import { openArtist } from '../ui/dashboard/artists.js';
import { appHooks } from './hooks.js';

appHooks.scheduleCovers = scheduleCovers;
appHooks.enrich = enrichInBackground;

function resetInput(input) {
  if (input) input.value = '';
}

function wireWelcome() {
  $('#btn-player').onclick = () => connectPlayer();
  $('#btn-pick-db').onclick = () => $('#file-db').click();
  $('#btn-music-folder').onclick = () => connectMusicFolder();

  const dbInput = $('#file-db');
  dbInput.onchange = async () => {
    const files = dbInput.files;
    try {
      await handleDbFiles(files);
    } catch (e) {
      toast('Не удалось загрузить БД: ' + (e.message || e.name));
    } finally {
      resetInput(dbInput);
    }
  };

  const musicInput = $('#file-music');
  musicInput.onchange = async () => {
    try {
      await connectMusicFiles(musicInput.files);
    } catch (e) {
      toast('Не удалось прочитать папку с музыкой: ' + (e.message || e.name));
    } finally {
      resetInput(musicInput);
    }
  };

  const importInput = $('#file-import');
  importInput.onchange = async () => {
    const f = importInput.files[0];
    try {
      if (f) {
        const n = await importSnapshots(f);
        await refreshSnapshots();
        renderAll();
        toast('Импортировано снимков: <b>' + n + '</b>');
      }
    } catch (e) {
      toast('Не удалось прочитать JSON - нужен файл, экспортированный этим сайтом.');
    } finally {
      resetInput(importInput);
    }
  };

  const snapDbInput = $('#file-snap-db');
  snapDbInput.onchange = async () => {
    let n = 0;
    try {
      for (const f of snapDbInput.files) {
        if (!/\.(db|sqlite)$/i.test(f.name)) continue;
        const meta = await importSnapshotBuffer(await f.arrayBuffer(), f.name, new Date(f.lastModified || Date.now()).toISOString());
        if (meta) n++;
      }
      await refreshSnapshots();
      renderAll();
      toast(n ? 'Добавлено снимков из .db: <b>' + n + '</b>' : 'В выбранных файлах не нашлось базы статистики.');
    } catch (e) {
      toast('Не удалось импортировать .db: ' + (e.message || e.name));
    } finally {
      resetInput(snapDbInput);
    }
  };

  const dz = $('#dropzone');
  dz.ondragover = (e) => { e.preventDefault(); dz.classList.add('drag'); };
  dz.ondragleave = () => dz.classList.remove('drag');
  dz.ondrop = async (e) => {
    e.preventDefault();
    dz.classList.remove('drag');
    const all = [...e.dataTransfer.files];
    const dbs = all.filter(f => /\.(db|sqlite)$/i.test(f.name));
    const json = all.find(f => /\.json$/i.test(f.name));
    try {
      if (dbs.length) await handleDbFiles(dbs);
      if (json) {
        const n = await importSnapshots(json);
        await refreshSnapshots();
        renderAll();
        toast('Импортировано снимков: <b>' + n + '</b>');
      }
      if (!dbs.length && !json) {
        toast('Перетащи файл most_played.db (или экспортированный JSON со снимками).');
      }
    } catch (e2) {
      toast('Не удалось прочитать файл: ' + (e2.message || e2.name));
    }
  };
}

function wireHeader() {
  $('#btn-slides').onclick = () => openMode('slides');
  $('#btn-dash').onclick = () => openMode('dash');
  $('#btn-player-refresh').onclick = () => refreshPlayer();
  $('#btn-player-disconnect').onclick = () => disconnectPlayer();
  $('#btn-player-connect').onclick = () => reconnectPlayer();
  document.querySelectorAll('.tabbtn').forEach(b => {
    b.onclick = () => openTab(b.dataset.tab);
  });
}

function wireSlides() {
  const closeBtn = $('#slides-close');
  closeBtn.innerHTML = icon('close');
  closeBtn.onclick = () => closeSlides();
  $('#preview-toggle').onclick = () => toggleSlidePreview();

  const wrap = $('#slides-wrap');
  wrap.addEventListener('click', (e) => {
    if (e.target.closest('button, input, select, textarea, a')) return;
    const nav = e.target.closest('.slide-nav');
    if (nav) { nextSlide(nav.classList.contains('right') ? 1 : -1); return; }
    nextSlide(1);
  });

  document.addEventListener('click', (e) => {
    if (e.target.id === 'to-dash') openMode('dash');
    if (e.target.id === 'replay') { state.slideIdx = 0; renderSlide(0); }
    const tabLink = e.target.closest('[data-open-tab]');
    if (tabLink) openTab(tabLink.dataset.openTab);
    const artistLink = e.target.closest('[data-artist-link]');
    if (artistLink) openArtist(artistLink.dataset.artistLink, artistLink.dataset.albumLink || '');
  });

  document.addEventListener('keydown', (e) => {
    if (state.settings.mode === 'slides' && e.key === 'Escape') {
      e.preventDefault();
      closeSlides();
      return;
    }
    if (e.target instanceof Element && e.target.closest('input, select, textarea, button, a')) return;
    if (state.settings.mode === 'slides') {
      if (['ArrowRight', ' ', 'PageDown', 'Enter'].includes(e.key)) { e.preventDefault(); nextSlide(1); }
      if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); nextSlide(-1); }
    }
  });

  let touchX = null;
  wrap.addEventListener('touchstart', (e) => { touchX = e.touches[0].clientX; }, { passive: true });
  wrap.addEventListener('touchend', (e) => {
    if (touchX == null) return;
    const dx = e.changedTouches[0].clientX - touchX;
    touchX = null;
    if (Math.abs(dx) > 40) nextSlide(dx < 0 ? 1 : -1);
  }, { passive: true });
}

async function boot() {
  loadSettings();
  await loadStoredHandles();
  await initSnapshots();
  await preloadCoversFromIdb();

  wireWelcome();
  wireHeader();
  wireSlides();
  wirePlayer();
  wirePreviewVisibility();

  const restored = await restoreFromAuto();
  if (!restored) showWelcome(false);

  const root = state.handles.playerRoot;
  if (root) {
    try {
      const perm = await queryHandlePermission(root, 'read');
      if (perm === 'granted') {
        connectPlayer({ rootHandle: root, silent: true }).catch(() => {});
      }
    } catch (e) { /* автоподключение не критично */ }
  }

  if (window.__TEST_DB_B64__ && !state.testLoaded) {
    state.testLoaded = true;
    const bin = atob(window.__TEST_DB_B64__);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    import('../services/db/load.js').then(m => m.loadDbBuffer(bytes.buffer, 'most_played.db'))
      .then(() => { window.__TEST_READY__ = true; })
      .catch(() => { window.__TEST_READY__ = true; });
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
