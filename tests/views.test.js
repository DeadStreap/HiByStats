import { describe, it, expect, afterAll } from 'vitest';
import { state } from '../src/state/store.js';
import { buildViews } from '../src/state/views.js';
import { setCachedStats, clearAllStats } from '../src/services/snapshots/cache.js';
import { aggregate } from '../src/core/aggregate.js';

const COLS = ['path', 'name', 'info_id', 'frequency', 'begin_time', 'end_time'];
const st = aggregate([['Artist/Album (2020)/01 - Song.flac', 'Song', null, 3, 0, 180000]], COLS);

describe('views', () => {
  afterAll(() => {
    clearAllStats();
    state.snapshots = [];
    state.library.stats = null;
    state.baseId = null;
    state.views = [];
  });

  it('lists every snapshot, even before its stats are cached', () => {
    state.library.stats = st;
    state.snapshots = [
      { id: 's1', label: 'Первый', date: '2026-01-01T00:00:00Z' },
      { id: 's2', label: 'Второй', date: '2026-02-01T00:00:00Z' },
    ];
    state.baseId = 's1';
    setCachedStats('s1', st);
    buildViews();

    const first = state.views.find(v => v.key === 'snap:s1');
    const second = state.views.find(v => v.key === 'snap:s2');
    expect(first.stats).toBe(st);
    expect(second).toMatchObject({ label: 'Второй', stats: null });
  });
});
