import { idbGet, idbPut, idbDelete, idbGetAll } from '../storage/idb.js';

export async function listIdbSnapshots() {
  const all = await idbGetAll('snapshots');
  return (all || [])
    .filter(r => r && r.meta && !r.meta.auto && r.meta.id !== 'auto')
    .map(r => r.meta);
}

export async function readIdbSnapshot(id) {
  return idbGet('snapshots', id);
}

export async function saveIdbSnapshot(record) {
  return idbPut('snapshots', record, record.meta.id);
}

export async function deleteIdbSnapshot(id) {
  return idbDelete('snapshots', id);
}

export async function getAutoSnapshotRecord() {
  return idbGet('snapshots', 'auto');
}

export async function saveAutoSnapshotRecord(record) {
  return idbPut('snapshots', record, 'auto');
}
