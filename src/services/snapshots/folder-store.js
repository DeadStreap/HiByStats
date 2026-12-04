import { localDateISO } from '../../core/format.js';

function pad(n) { return String(n).padStart(2, '0'); }

export function snapshotBaseName(date = new Date()) {
  return localDateISO(date) + '_' + pad(date.getHours()) + '-' + pad(date.getMinutes());
}

function parseDateFromName(name) {
  const m = String(name).match(/(\d{4}-\d{2}-\d{2})[_-](\d{2})-(\d{2})/);
  if (!m) return '';
  return m[1] + 'T' + m[2] + ':' + m[3] + ':00';
}

async function readMetaFile(dir, name) {
  try {
    const fh = await dir.getFileHandle(name);
    const f = await fh.getFile();
    const data = JSON.parse(await f.text());
    return data && typeof data === 'object' ? data : null;
  } catch (e) {
    return null;
  }
}

export async function listFolderSnapshots(dir) {
  if (!dir) return [];
  const dbs = [];
  try {
    for await (const entry of dir.values()) {
      if (entry.kind !== 'file') continue;
      if (!/\.(db|sqlite)$/i.test(entry.name)) continue;
      dbs.push(entry);
    }
  } catch (e) {
    return [];
  }
  const out = [];
  for (const entry of dbs) {
    let file = null;
    try { file = await entry.getFile(); } catch (e) {}
    const base = entry.name.replace(/\.(db|sqlite)$/i, '').replace(/_most_played$/i, '');
    const metaName = base + '_meta.json';
    const meta = await readMetaFile(dir, metaName);
    const date = (meta && meta.date) || parseDateFromName(entry.name) || (file ? new Date(file.lastModified).toISOString() : '');
    out.push({
      id: (meta && meta.id) || 'folder:' + entry.name,
      label: (meta && meta.label) || ('Снимок от ' + (date ? date.slice(0, 10) : entry.name)),
      date,
      createdAt: (meta && meta.createdAt) || (file ? new Date(file.lastModified).toISOString() : ''),
      source: 'folder',
      fileName: entry.name,
      metaFileName: metaName,
      dbSize: (meta && meta.dbSize) || (file ? file.size : 0),
      hash: (meta && meta.sha256) || '',
      summary: (meta && meta.summary) || null,
      auto: false,
    });
  }
  return out;
}

export async function readFolderSnapshot(dir, snapshot) {
  const fh = await dir.getFileHandle(snapshot.fileName);
  const f = await fh.getFile();
  return f.arrayBuffer();
}

async function exists(dir, name) {
  try {
    await dir.getFileHandle(name);
    return true;
  } catch (e) {
    return false;
  }
}

export async function saveFolderSnapshot(dir, { buffer, label, date, summary, hash }) {
  const when = date ? new Date(date) : new Date();
  const base0 = snapshotBaseName(isNaN(when.getTime()) ? new Date() : when);
  let base = base0;
  let i = 2;
  while (await exists(dir, base + '_most_played.db') || await exists(dir, base + '_meta.json')) {
    base = base0 + '-' + i;
    i++;
  }
  const dbName = base + '_most_played.db';
  const metaName = base + '_meta.json';
  const id = 'folder:' + dbName;
  const createdAt = new Date().toISOString();
  const meta = {
    app: 'hiby-itogi',
    version: 2,
    id,
    label: label || ('Снимок от ' + localDateISO(when)),
    date: date || when.toISOString(),
    createdAt,
    source: 'folder',
    dbName: 'most_played.db',
    dbSize: buffer.byteLength,
    sha256: hash || '',
    summary: summary || null,
  };

  const dbHandle = await dir.getFileHandle(dbName, { create: true });
  const dbWritable = await dbHandle.createWritable();
  await dbWritable.write(buffer);
  await dbWritable.close();

  const metaHandle = await dir.getFileHandle(metaName, { create: true });
  const metaWritable = await metaHandle.createWritable();
  await metaWritable.write(new Blob([JSON.stringify(meta, null, 2)], { type: 'application/json' }));
  await metaWritable.close();

  return {
    id,
    label: meta.label,
    date: meta.date,
    createdAt,
    source: 'folder',
    fileName: dbName,
    metaFileName: metaName,
    dbSize: meta.dbSize,
    hash: meta.sha256,
    summary: meta.summary,
    auto: false,
  };
}

export async function deleteFolderSnapshot(dir, snapshot) {
  if (!dir) return false;
  let ok = false;
  try {
    await dir.removeEntry(snapshot.fileName);
    ok = true;
  } catch (e) {}
  try {
    await dir.removeEntry(snapshot.metaFileName);
  } catch (e) {}
  return ok;
}
