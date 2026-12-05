const API = '/api/snapshots';

function canUseApi() {
  return typeof location !== 'undefined' && /^https?:$/.test(location.protocol);
}

async function readJson(res) {
  const type = res.headers.get('content-type') || '';
  if (!type.includes('application/json')) return null;
  try { return await res.json(); } catch (e) { return null; }
}

export async function listSystemSnapshots() {
  if (!canUseApi()) return null;
  try {
    const res = await fetch(API, {
      headers: { accept: 'application/json' },
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = await readJson(res);
    if (!data || data.app !== 'hiby-itogi' || !Array.isArray(data.snapshots)) return null;
    return data.snapshots;
  } catch (e) {
    return null;
  }
}

export async function readSystemSnapshot(snapshot) {
  if (!canUseApi()) throw new Error('Папка SnapshotDb недоступна');
  const name = snapshot && snapshot.fileName;
  if (!name) throw new Error('В снимке нет имени файла');
  const res = await fetch(API + '/file?name=' + encodeURIComponent(name), { cache: 'no-store' });
  if (!res.ok) throw new Error('Не удалось прочитать файл снимка');
  return res.arrayBuffer();
}

export async function saveSystemSnapshot({ buffer, label, date, summary, hash }) {
  if (!canUseApi()) throw new Error('Папка SnapshotDb недоступна');
  const params = new URLSearchParams();
  if (label) params.set('label', label);
  if (date) params.set('date', date);
  if (hash) params.set('hash', hash);
  if (summary) params.set('summary', JSON.stringify(summary));

  const res = await fetch(API + (params.toString() ? '?' + params.toString() : ''), {
    method: 'POST',
    headers: { 'content-type': 'application/octet-stream' },
    body: buffer,
  });
  const data = await readJson(res);
  if (!res.ok || !data || !data.snapshot) {
    throw new Error('Папка SnapshotDb недоступна');
  }
  return data.snapshot;
}

export async function deleteSystemSnapshot(snapshot) {
  if (!canUseApi()) return false;
  const name = snapshot && snapshot.fileName;
  if (!name) return false;
  const res = await fetch(API + '?name=' + encodeURIComponent(name), { method: 'DELETE' });
  return res.ok;
}
