import { state, setLibrary } from '../../state/store.js';
import { statsFromBuffer } from '../../core/aggregate.js';
import { baseSnap, pickDefaultBase, buildViews } from '../../state/views.js';
import { computeMatches } from '../player/matching.js';
import { cancelEnrichment } from '../player/enrich.js';
import { saveAutoSnapshot, importSnapshotBuffer, restoreAutoStats } from '../snapshots/repository.js';
import { appHooks } from '../../app/hooks.js';
import { toast } from '../../ui/dom.js';

export async function loadDbBuffer(buffer, fname, { auto = true, preserveView = false } = {}) {
  cancelEnrichment();
  const stats = statsFromBuffer(buffer);
  const prevKey = state.activeKey;

  setLibrary(stats, { label: 'Текущая статистика плеера', source: 'db' });
  state.player.dbBuffer = buffer;
  state.player.dbName = fname || state.player.dbName || 'most_played.db';
  state.player.status = 'ready';
  state.player.enrichment = { done: 0, total: 0, changed: 0, running: false };

  if (state.player.files.size) computeMatches();

  if (auto) {
    try { await saveAutoSnapshot(buffer, stats, fname); } catch (e) { /* автоснимок не критичен */ }
  }

  if (!baseSnap()) pickDefaultBase();
  buildViews();
  state.activeKey = preserveView && state.views.some(v => v.key === prevKey) ? prevKey : 'full';

  appHooks.showApp();
  appHooks.renderAll();
  if (state.player.files.size) appHooks.enrich();
  return stats;
}

export function orderDbFiles(fileList) {
  return [...fileList]
    .filter(f => /\.(db|sqlite)$/i.test(f.name))
    .sort((a, b) => (b.lastModified || 0) - (a.lastModified || 0));
}

export async function handleDbFiles(fileList) {
  const files = orderDbFiles(fileList);
  let currentChosen = false;
  let loaded = 0;
  let imported = 0;
  let loadedName = '';
  const errors = [];
  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    try {
      const buf = await f.arrayBuffer();
      if (!currentChosen) {
        await loadDbBuffer(buf, f.name);
        currentChosen = true;
        loaded++;
        loadedName = f.name;
      } else {
        const meta = await importSnapshotBuffer(buf, f.name, new Date(f.lastModified || Date.now()).toISOString());
        if (meta) imported++;
      }
    } catch (e) {
      errors.push(f.name + ': ' + (e.message || e.name));
    }
  }
  if (loaded && imported) {
    toast('Загружена текущая БД и добавлено снимков: <b>' + imported + '</b>');
  } else if (loaded) {
    toast('Статистика загружена из <b>' + loadedName + '</b>');
  } else if (imported) {
    toast('Добавлено снимков: <b>' + imported + '</b>');
  }
  if (!loaded && !imported && errors.length) {
    toast('Не удалось прочитать файл: ' + errors[0]);
  }
  return { loaded, imported, errors };
}

export async function restoreFromAuto() {
  const res = await restoreAutoStats();
  if (!res) return false;
  setLibrary(res.stats, { label: 'Последняя загрузка', source: 'auto' });
  state.player.dbBuffer = res.buffer || null;
  state.player.dbName = (res.meta && res.meta.dbName) || '';
  if (!baseSnap()) pickDefaultBase();
  buildViews();
  appHooks.showApp();
  appHooks.renderAll();
  return true;
}
