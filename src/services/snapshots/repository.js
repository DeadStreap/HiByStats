import { state } from '../../state/store.js';
import { statsFromRows, statsFromSnapshotBuffer, rowsFromTracks, summaryFromStats } from '../../core/snapshot.js';
import { localDateISO } from '../../core/format.js';
import { baseSnap, buildViews, pickDefaultBase } from '../../state/views.js';
import { getCachedStats, setCachedStats, clearCachedStats } from './cache.js';
import { migrateLegacySnapshots } from './migrate.js';
import {
  listSystemSnapshots, readSystemSnapshot, saveSystemSnapshot, deleteSystemSnapshot,
} from './system-store.js';
import {
  listIdbSnapshots, readIdbSnapshot, saveIdbSnapshot, deleteIdbSnapshot,
  getAutoSnapshotRecord, saveAutoSnapshotRecord,
} from './idb-store.js';

function sortSnapshots(list) {
  return [...list].sort((a, b) => {
    const da = Date.parse(a.date) || 0;
    const db = Date.parse(b.date) || 0;
    return da - db;
  });
}

function mergeSnapshots(...lists) {
  const map = new Map();
  for (const list of lists) {
    for (const s of (list || [])) {
      if (!s || !s.id || s.auto) continue;
      map.set(s.id, s);
    }
  }
  return sortSnapshots([...map.values()]);
}

async function sha256(buffer) {
  try {
    if (!crypto || !crypto.subtle) return '';
    const digest = await crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
  } catch (e) {
    return '';
  }
}

async function scanSystemFolder() {
  const list = await listSystemSnapshots();
  state.snapshotSystemAvailable = Array.isArray(list);
  return Array.isArray(list) ? list : [];
}

export async function initSnapshots() {
  await migrateLegacySnapshots();
  const idb = await listIdbSnapshots();
  const system = await scanSystemFolder();
  state.snapshots = mergeSnapshots(idb, system);

  try {
    const auto = await getAutoSnapshotRecord();
    state.autoSnapshot = auto && auto.meta ? auto.meta : null;
  } catch (e) {
    state.autoSnapshot = null;
  }

  if (!state.baseId || !state.snapshots.some(s => s.id === state.baseId)) pickDefaultBase();
  const base = baseSnap();
  if (base) {
    try { await loadSnapshotStats(base); } catch (e) {}
  }
  buildViews();
  return state.snapshots;
}

export async function refreshSnapshots() {
  const idb = await listIdbSnapshots();
  const system = await scanSystemFolder();
  state.snapshots = mergeSnapshots(idb, system);
  if (!state.baseId || !state.snapshots.some(s => s.id === state.baseId)) pickDefaultBase();
  const base = baseSnap();
  if (base && !getCachedStats(base.id)) {
    try { await loadSnapshotStats(base); } catch (e) {}
  }
  buildViews();
  return state.snapshots;
}

export async function loadSnapshotStats(snapshot) {
  if (!snapshot) throw new Error('Снимок не найден');
  const cached = getCachedStats(snapshot.id);
  if (cached) return cached;

  if (snapshot.rows) {
    return setCachedStats(snapshot.id, statsFromRows(snapshot.rows));
  }

  if (snapshot.source === 'system' || snapshot.fileName) {
    const buffer = await readSystemSnapshot(snapshot);
    return setCachedStats(snapshot.id, statsFromSnapshotBuffer(buffer));
  }

  const record = await readIdbSnapshot(snapshot.id);
  if (!record) throw new Error('Снимок не найден в браузере');
  if (record.buffer) return setCachedStats(snapshot.id, statsFromSnapshotBuffer(record.buffer));
  if (record.rows) return setCachedStats(snapshot.id, statsFromRows(record.rows));
  throw new Error('В снимке нет данных');
}

export async function saveSnapshot({ label, date }) {
  if (!state.library.stats) throw new Error('Сначала загрузи статистику плеера');
  let buffer = state.player.dbBuffer;
  if (!buffer && state.player.dbHandle) {
    try {
      const f = await state.player.dbHandle.getFile();
      buffer = await f.arrayBuffer();
      state.player.dbBuffer = buffer;
    } catch (e) {}
  }
  if (!buffer) throw new Error('Нет копии БД: подключи плеер или выбери файл most_played.db');

  const hash = await sha256(buffer);
  const summary = summaryFromStats(state.library.stats);
  const when = date ? new Date(date) : new Date();
  const finalDate = isNaN(when.getTime()) ? new Date().toISOString() : when.toISOString();
  let meta = null;

  try {
    meta = await saveSystemSnapshot({ buffer, label, date: finalDate, summary, hash });
    state.snapshotSystemAvailable = true;
  } catch (e) {
    meta = null;
    state.snapshotSystemAvailable = false;
  }

  if (!meta) {
    const id = 'idb:' + Date.now();
    meta = {
      id,
      label: label || ('Снимок от ' + localDateISO(when)),
      date: finalDate,
      createdAt: new Date().toISOString(),
      source: 'idb',
      dbSize: buffer.byteLength,
      hash,
      summary,
      auto: false,
    };
    const ok = await saveIdbSnapshot({ meta, buffer });
    if (!ok) throw new Error('Не удалось сохранить снимок в браузере');
  }

  setCachedStats(meta.id, state.library.stats);
  state.snapshots = mergeSnapshots(state.snapshots, [meta]);
  state.baseId = meta.id;
  buildViews();
  return meta;
}

export async function deleteSnapshot(id) {
  const snap = state.snapshots.find(s => s.id === id);
  if (!snap) return false;
  if (snap.source === 'system' || snap.fileName) {
    const ok = await deleteSystemSnapshot(snap);
    if (!ok) throw new Error('Не удалось удалить файл снимка');
  } else {
    const ok = await deleteIdbSnapshot(id);
    if (!ok) throw new Error('Не удалось удалить снимок в браузере');
  }
  state.snapshots = state.snapshots.filter(s => s.id !== id);
  clearCachedStats(id);
  if (state.baseId === id) {
    pickDefaultBase();
    const base = baseSnap();
    if (base) {
      try { await loadSnapshotStats(base); } catch (e) {}
    }
  }
  buildViews();
  return true;
}

export async function setBaseSnapshot(id) {
  state.baseId = id || null;
  const base = baseSnap();
  if (base) await loadSnapshotStats(base);
  buildViews();
  return base;
}

export async function openSnapshot(id) {
  const snap = state.snapshots.find(s => s.id === id);
  if (!snap) throw new Error('Снимок не найден');
  await loadSnapshotStats(snap);
  buildViews();
  state.activeKey = 'snap:' + id;
  return snap;
}

export async function importSnapshots(file) {
  const data = JSON.parse(await file.text());
  const arr = Array.isArray(data) ? data : data.snapshots;
  if (!Array.isArray(arr)) throw new Error('bad');
  let n = 0;
  for (const s of arr) {
    if (!s || !Array.isArray(s.rows)) continue;
    const rows = s.rows.map(r => [String(r[0]), String(r[1]), +r[2] || 0, +r[3] || 0]);
    const stats = statsFromRows(rows);
    const id = 'import:' + Date.now() + ':' + n;
    const meta = {
      id,
      label: s.label || 'Импорт',
      date: s.date || new Date().toISOString(),
      createdAt: new Date().toISOString(),
      source: 'import',
      summary: summaryFromStats(stats),
      auto: false,
    };
    const ok = await saveIdbSnapshot({ meta, rows });
    if (ok) {
      state.snapshots.push(meta);
      n++;
    }
  }
  state.snapshots = sortSnapshots(state.snapshots);
  if (!state.baseId) pickDefaultBase();
  buildViews();
  return n;
}

export async function exportSnapshots() {
  const snapshots = [];
  for (const s of state.snapshots) {
    try {
      const stats = await loadSnapshotStats(s);
      snapshots.push({
        id: s.id,
        date: s.date,
        label: s.label,
        rows: rowsFromTracks(stats.tracks),
      });
    } catch (e) {}
  }
  return {
    app: 'hiby-itogi',
    v: 2,
    exported: new Date().toISOString(),
    snapshots,
  };
}

export async function saveAutoSnapshot(buffer, stats, dbName) {
  const meta = {
    id: 'auto',
    label: 'Автоснимок при последней загрузке',
    date: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    source: 'idb',
    dbName: dbName || '',
    dbSize: buffer ? buffer.byteLength : 0,
    summary: summaryFromStats(stats),
    auto: true,
  };
  const record = { meta, buffer: buffer || null, rows: buffer ? null : rowsFromTracks(stats.tracks) };
  const ok = await saveAutoSnapshotRecord(record);
  if (ok) state.autoSnapshot = meta;
  return ok;
}

export async function restoreAutoStats() {
  const record = await getAutoSnapshotRecord();
  if (!record) return null;
  state.autoSnapshot = record.meta || null;
  let stats = null;
  if (record.buffer) stats = statsFromSnapshotBuffer(record.buffer);
  else if (record.rows) stats = statsFromRows(record.rows);
  if (!stats) return null;
  return { stats, buffer: record.buffer || null, meta: record.meta || null };
}

export async function importSnapshotBuffer(buffer, name, date) {
  const stats = statsFromSnapshotBuffer(buffer);
  const id = 'import-db:' + Date.now() + ':' + Math.random().toString(36).slice(2, 7);
  const meta = {
    id,
    label: 'Снимок из файла: ' + String(name || 'most_played.db').replace(/\.(db|sqlite)$/i, ''),
    date: date || new Date().toISOString(),
    createdAt: new Date().toISOString(),
    source: 'import',
    dbSize: buffer.byteLength,
    summary: summaryFromStats(stats),
    auto: false,
  };
  const ok = await saveIdbSnapshot({ meta, buffer });
  if (ok) {
    state.snapshots.push(meta);
    state.snapshots = sortSnapshots(state.snapshots);
    setCachedStats(id, stats);
    if (!state.baseId) pickDefaultBase();
    buildViews();
  }
  return ok ? meta : null;
}
