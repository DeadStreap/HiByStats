import { state } from '../../state/store.js';
import { idbGet, idbPut, idbDelete } from './idb.js';

export async function loadStoredHandles() {
  state.handles.playerRoot = await idbGet('handles', 'playerRoot');
  state.handles.snapshotDir = await idbGet('handles', 'snapshotDir');
  return state.handles;
}

export async function storeHandle(name, handle) {
  state.handles[name] = handle || null;
  if (handle) await idbPut('handles', handle, name);
  else await idbDelete('handles', name);
}

export async function queryHandlePermission(handle, mode = 'read') {
  if (!handle || typeof handle.queryPermission !== 'function') return 'prompt';
  try { return await handle.queryPermission({ mode }); } catch (e) { return 'prompt'; }
}

export async function requestHandlePermission(handle, mode = 'read') {
  if (!handle || typeof handle.requestPermission !== 'function') return 'prompt';
  try { return await handle.requestPermission({ mode }); } catch (e) { return 'denied'; }
}
