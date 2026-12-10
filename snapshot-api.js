import fs from 'node:fs/promises';
import path from 'node:path';

const API = '/api/snapshots';
const MAX_BODY = 256 * 1024 * 1024;

function pad(n) {
  return String(n).padStart(2, '0');
}

function snapshotBaseName(date) {
  return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) +
    '_' + pad(date.getHours()) + '-' + pad(date.getMinutes());
}

function parseDateFromName(name) {
  const m = String(name).match(/(\d{4}-\d{2}-\d{2})[_-](\d{2})-(\d{2})/);
  if (!m) return '';
  return m[1] + 'T' + m[2] + ':' + m[3] + ':00';
}

function safeFileName(name) {
  if (!name || path.basename(name) !== name) return '';
  return /^[^\\/:*?"<>|]+\.(db|sqlite)$/i.test(name) ? name : '';
}

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

// Same-origin only: a random website must not write/delete snapshots on localhost.
export function originAllowed(req) {
  const origin = req.headers && req.headers.origin;
  if (!origin) return true; // curl or same-origin GET
  if (origin === 'null') return false;
  try {
    return new URL(origin).host === (req.headers.host || '');
  } catch (e) {
    return false;
  }
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new Error('too-large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function readMeta(dir, name) {
  try {
    const raw = await fs.readFile(path.join(dir, name), 'utf8');
    const data = JSON.parse(raw);
    return data && typeof data === 'object' ? data : null;
  } catch (e) {
    return null;
  }
}

async function fileExists(file) {
  try {
    await fs.access(file);
    return true;
  } catch (e) {
    return false;
  }
}

async function listSnapshots(dir) {
  let entries = [];
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch (e) {
    return [];
  }

  const out = [];
  for (const entry of entries) {
    if (!entry.isFile() || !/\.(db|sqlite)$/i.test(entry.name)) continue;
    const dbName = entry.name;
    const base = dbName.replace(/\.(db|sqlite)$/i, '').replace(/_most_played$/i, '');
    const metaName = base + '_meta.json';
    const meta = await readMeta(dir, metaName);
    let stat = null;
    try { stat = await fs.stat(path.join(dir, dbName)); } catch (e) {}
    const date = (meta && meta.date) || parseDateFromName(dbName) || (stat ? stat.mtime.toISOString() : '');
    out.push({
      id: (meta && meta.id) || 'system:' + dbName,
      label: (meta && meta.label) || ('Снимок от ' + (date ? date.slice(0, 10) : dbName)),
      date,
      createdAt: (meta && meta.createdAt) || (stat ? stat.mtime.toISOString() : ''),
      source: 'system',
      fileName: dbName,
      metaFileName: metaName,
      dbSize: (meta && (meta.dbSize || meta.size)) || (stat ? stat.size : 0),
      hash: (meta && (meta.sha256 || meta.hash)) || '',
      summary: (meta && meta.summary) || null,
      auto: false,
    });
  }
  return out.sort((a, b) => (Date.parse(a.date) || 0) - (Date.parse(b.date) || 0));
}

async function saveSnapshot(dir, req, url) {
  const body = await readBody(req);
  if (!body.length) throw new Error('empty');

  const dateRaw = url.searchParams.get('date') || '';
  const when = dateRaw ? new Date(dateRaw) : new Date();
  const safeDate = isNaN(when.getTime()) ? new Date() : when;
  const label = String(url.searchParams.get('label') || '').trim() ||
    ('Снимок от ' + snapshotBaseName(safeDate).slice(0, 10));
  const hash = String(url.searchParams.get('hash') || '');
  let summary = null;
  try {
    const raw = url.searchParams.get('summary');
    if (raw) summary = JSON.parse(raw);
  } catch (e) {}

  const base0 = snapshotBaseName(safeDate);
  let base = base0;
  let i = 2;
  while (await fileExists(path.join(dir, base + '_most_played.db')) ||
         await fileExists(path.join(dir, base + '_meta.json'))) {
    base = base0 + '-' + i;
    i++;
  }

  const dbName = base + '_most_played.db';
  const metaName = base + '_meta.json';
  const createdAt = new Date().toISOString();
  const meta = {
    app: 'hiby-itogi',
    version: 2,
    id: 'system:' + dbName,
    label,
    date: safeDate.toISOString(),
    createdAt,
    source: 'system',
    dbName: 'most_played.db',
    dbSize: body.length,
    sha256: hash,
    summary,
  };

  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, dbName), body);
  await fs.writeFile(path.join(dir, metaName), JSON.stringify(meta, null, 2), 'utf8');

  return {
    id: meta.id,
    label: meta.label,
    date: meta.date,
    createdAt,
    source: 'system',
    fileName: dbName,
    metaFileName: metaName,
    dbSize: meta.dbSize,
    hash: meta.sha256,
    summary: meta.summary,
    auto: false,
  };
}

async function removeSnapshot(dir, name) {
  const dbName = safeFileName(name);
  if (!dbName) return false;
  const base = dbName.replace(/\.(db|sqlite)$/i, '').replace(/_most_played$/i, '');
  let removed = false;
  try {
    await fs.unlink(path.join(dir, dbName));
    removed = true;
  } catch (e) {}
  try {
    await fs.unlink(path.join(dir, base + '_meta.json'));
  } catch (e) {}
  return removed;
}

export function snapshotApiPlugin() {
  let dbDir = path.resolve(process.cwd(), 'SnapshotDb');

  const middleware = async (req, res, next) => {
    let url;
    try {
      url = new URL(req.url || '/', 'http://localhost');
    } catch (e) {
      return next();
    }
    if (url.pathname !== API && !url.pathname.startsWith(API + '/')) return next();
    if (!originAllowed(req)) return sendJson(res, 403, { error: 'forbidden-origin' });

    try {
      if (url.pathname === API && req.method === 'GET') {
        return sendJson(res, 200, { app: 'hiby-itogi', snapshots: await listSnapshots(dbDir) });
      }

      if (url.pathname === API + '/file' && req.method === 'GET') {
        const name = safeFileName(url.searchParams.get('name'));
        if (!name) return sendJson(res, 400, { error: 'bad-name' });
        try {
          const data = await fs.readFile(path.join(dbDir, name));
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/octet-stream');
          res.setHeader('Content-Length', data.length);
          res.setHeader('Cache-Control', 'no-store');
          return res.end(data);
        } catch (e) {
          return sendJson(res, 404, { error: 'not-found' });
        }
      }

      if (url.pathname === API && req.method === 'POST') {
        const snapshot = await saveSnapshot(dbDir, req, url);
        return sendJson(res, 200, { ok: true, snapshot });
      }

      if (url.pathname === API && req.method === 'DELETE') {
        const ok = await removeSnapshot(dbDir, url.searchParams.get('name'));
        return sendJson(res, ok ? 200 : 404, { ok });
      }

      return sendJson(res, 405, { error: 'method-not-allowed' });
    } catch (e) {
      const msg = e && e.message === 'too-large' ? 'too-large' : 'server-error';
      return sendJson(res, msg === 'too-large' ? 413 : 500, { error: msg });
    }
  };

  return {
    name: 'hiby-snapshot-api',
    configResolved(config) {
      dbDir = path.resolve(config.root || process.cwd(), 'SnapshotDb');
    },
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}
