import { state } from '../../state/store.js';
import { pickDirHandle, scanHandleRoot, findDbHandle, walkFileList } from './fs.js';
import { storeHandle, queryHandlePermission, requestHandlePermission } from '../storage/handles.js';
import { preloadCoversFromIdb } from './covers.js';
import { clearMatchCache, computeMatches } from './matching.js';
import { cancelEnrichment } from './enrich.js';
import { loadDbBuffer } from '../db/load.js';
import { stopPlayback } from './audio.js';
import { stopPreview } from './preview.js';
import { appHooks } from '../../app/hooks.js';
import { toast } from '../../ui/dom.js';
import { fmtNum } from '../../core/format.js';

async function ensurePermission(handle, mode) {
  if (!handle) return false;
  let perm = await queryHandlePermission(handle, mode);
  if (perm === 'granted') return true;
  perm = await requestHandlePermission(handle, mode);
  return perm === 'granted';
}

async function scanAndLoad(root, { preserveView = false } = {}) {
  cancelEnrichment();
  state.player.rootHandle = root;
  state.player.status = 'scanning';
  state.player.filesCount = 0;
  state.player.error = null;
  appHooks.renderHeader();

  let last = 0;
  const { files, images } = await scanHandleRoot(root, (n) => {
    state.player.filesCount = n;
    if (n - last >= 200) {
      last = n;
      appHooks.renderHeader();
    }
  });

  state.player.files = files;
  state.player.images = images;
  state.player.filesCount = files.size;
  state.player.matched = 0;
  state.player.total = 0;
  state.player.matchedFiles = 0;
  state.player.extraFiles = 0;
  state.player.unmatchedSample = [];
  state.player.enrichment = { done: 0, total: 0, changed: 0, running: false };
  clearMatchCache();

  state.player.status = 'reading-db';
  appHooks.renderHeader();

  const dbHandle = await findDbHandle(root);
  state.player.dbHandle = dbHandle || null;

  await preloadCoversFromIdb();

  if (dbHandle) {
    const f = await dbHandle.getFile();
    state.player.dbName = f.name;
    await loadDbBuffer(await f.arrayBuffer(), f.name, { preserveView });
  } else {
    state.player.status = 'ready';
    if (state.library.stats) {
      computeMatches();
      appHooks.renderAll();
      appHooks.enrich();
      toast('Папка подключена: ' + fmtNum(files.size) + ' аудиофайлов, но most_played.db не найден. Выбери файл БД вручную.');
    } else {
      appHooks.showWelcome(true);
      appHooks.renderHeader();
      toast('Папка открыта (' + fmtNum(files.size) + ' аудиофайлов), но most_played.db не найден - выбери файл БД вручную.');
    }
  }
  state.player.status = 'ready';
  state.player.lastConnectedAt = new Date().toISOString();
  appHooks.renderHeader();
  return true;
}

export async function connectPlayer({ rootHandle = null, silent = false } = {}) {
  let root = rootHandle;
  if (root) {
    const ok = await ensurePermission(root, 'read');
    if (!ok) {
      toast('Доступ к сохранённой папке плеера истёк. Выбери диск заново.');
      return false;
    }
  } else {
    try {
      root = await pickDirHandle();
    } catch (e) {
      if (e && e.name === 'AbortError') return false;
      if (e && e.message === 'nosupport') {
        if (!state.library.stats) appHooks.showWelcome(false);
        toast('Этот браузер не умеет открывать папки напрямую. Нажми «Выбрать файл БД», а для папок используй Chrome или Edge.');
        return false;
      }
      toast('Не получилось открыть папку: ' + (e.message || e.name));
      return false;
    }
  }

  try {
    await storeHandle('playerRoot', root);
    state.handles.playerRoot = root;
    await scanAndLoad(root);
    if (!silent) {
      toast('Плеер подключён: <b>' + fmtNum(state.player.matched) + '</b> из ' + fmtNum(state.player.total) + ' треков найдено.');
    }
    return true;
  } catch (e) {
    state.player.status = 'error';
    state.player.error = e;
    appHooks.renderHeader();
    toast('Ошибка при чтении плеера: ' + (e.message || e.name));
    return false;
  }
}

export async function refreshPlayer() {
  const root = state.player.rootHandle || state.handles.playerRoot;
  if (!root) {
    toast('Чтобы обновить файлы, выбери папку плеера заново.');
    return connectPlayer();
  }
  const ok = await ensurePermission(root, 'read');
  if (!ok) {
    toast('Нет доступа к папке плеера. Подключи её заново.');
    return false;
  }
  try {
    await scanAndLoad(root, { preserveView: true });
    toast('Плеер обновлён: <b>' + fmtNum(state.player.matched) + '</b> из ' + fmtNum(state.player.total) + ' треков найдено, файлов: ' + fmtNum(state.player.files.size) + '.');
    return true;
  } catch (e) {
    state.player.status = 'error';
    appHooks.renderHeader();
    toast('Не удалось обновить плеер: ' + (e.message || e.name));
    return false;
  }
}

export async function reconnectPlayer() {
  const root = state.handles.playerRoot;
  if (root) {
    const ok = await connectPlayer({ rootHandle: root });
    if (ok) return true;
  }
  return connectPlayer();
}

export function disconnectPlayer() {
  cancelEnrichment();
  stopPlayback();
  stopPreview({ fade: false });
  state.player.files = new Map();
  state.player.images = new Map();
  state.player.dbHandle = null;
  state.player.rootHandle = null;
  state.player.matched = 0;
  state.player.total = 0;
  state.player.filesCount = 0;
  state.player.matchedFiles = 0;
  state.player.extraFiles = 0;
  state.player.unmatchedSample = [];
  state.player.status = 'disconnected';
  state.player.enrichment = { done: 0, total: 0, changed: 0, running: false };
  clearMatchCache();
  appHooks.renderAll();
  toast('Плеер отключён. Статистика осталась на экране; подключить его можно снова кнопкой в шапке.');
}

async function attachFiles(files, images, name, rootHandle) {
  cancelEnrichment();
  state.player.files = files;
  state.player.images = images;
  state.player.filesCount = files.size;
  state.player.matched = 0;
  state.player.total = 0;
  state.player.matchedFiles = 0;
  state.player.extraFiles = 0;
  state.player.unmatchedSample = [];
  state.player.rootHandle = rootHandle || null;
  state.player.dbHandle = null;
  state.player.status = 'ready';
  state.player.enrichment = { done: 0, total: 0, changed: 0, running: false };
  clearMatchCache();
  await preloadCoversFromIdb();

  if (state.library.stats) {
    computeMatches();
    appHooks.renderAll();
    appHooks.enrich();
    toast('Папка подключена: найдено <b>' + fmtNum(state.player.matched) + '</b> из ' + fmtNum(state.player.total) + ' треков.');
  } else {
    appHooks.showWelcome(false);
    appHooks.renderHeader();
    toast('Папка подключена (' + fmtNum(files.size) + ' аудиофайлов). Теперь выбери файл most_played.db.');
  }
}

export async function connectMusicFolder() {
  let root;
  try {
    root = await pickDirHandle();
  } catch (e) {
    if (e && e.message === 'nosupport') {
      const input = document.querySelector('#file-music');
      if (input) input.click();
      return;
    }
    return;
  }
  try {
    state.player.status = 'scanning';
    state.player.filesCount = 0;
    appHooks.renderHeader();
    let last = 0;
    const { files, images } = await scanHandleRoot(root, (n) => {
      state.player.filesCount = n;
      if (n - last >= 200) {
        last = n;
        appHooks.renderHeader();
      }
    });
    await attachFiles(files, images, root.name, root);
  } catch (e) {
    state.player.status = 'error';
    appHooks.renderHeader();
    toast('Не удалось прочитать папку с музыкой: ' + (e.message || e.name));
  }
}

export async function connectMusicFiles(fileList) {
  const files = new Map(), images = new Map();
  await walkFileList(fileList, files, images);
  await attachFiles(files, images, 'выбранная папка', null);
}
