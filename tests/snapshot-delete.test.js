import { describe, it, expect, beforeEach, vi } from 'vitest';
import { state } from '../src/state/store.js';
import { deleteSnapshot } from '../src/services/snapshots/repository.js';

globalThis.location = { protocol: 'http:' };

describe('deleteSnapshot', () => {
  beforeEach(() => {
    state.library.stats = null;
    state.baseId = null;
    state.snapshots = [];
    state.activeKey = 'full';
    globalThis.fetch = vi.fn();
  });

  it('keeps the card when the API did not delete the file', async () => {
    state.snapshots = [{ id: 'system:a.db', source: 'system', fileName: 'a.db', label: 'A' }];
    globalThis.fetch = vi.fn(async () => ({ ok: false }));
    await expect(deleteSnapshot('system:a.db')).rejects.toThrow('Не удалось удалить файл снимка');
    expect(state.snapshots).toHaveLength(1);
  });

  it('removes the card after the file is deleted', async () => {
    state.snapshots = [{ id: 'system:a.db', source: 'system', fileName: 'a.db', label: 'A' }];
    globalThis.fetch = vi.fn(async () => ({ ok: true }));
    expect(await deleteSnapshot('system:a.db')).toBe(true);
    expect(state.snapshots).toHaveLength(0);
  });

  it('keeps the card when IndexedDB is unavailable', async () => {
    state.snapshots = [{ id: 'idb:1', source: 'idb', label: 'A' }];
    await expect(deleteSnapshot('idb:1')).rejects.toThrow('Не удалось удалить снимок в браузере');
    expect(state.snapshots).toHaveLength(1);
  });
});
