import { describe, it, expect } from 'vitest';
import { state } from '../src/state/store.js';
import { rebuildLiveFromReal } from '../src/services/player/enrich.js';

describe('rebuildLiveFromReal', () => {
  it('keeps the DB duration over a parser result and fills only missing durations', () => {
    state.library.stats = {
      tracks: [
        { path: 'Artist/Album/01.flac', title: '01', plays: 3, dur: 200000, realDur: 5000 },
        { path: 'Artist/Album/02.flac', title: '02', plays: 1, dur: 0, realDur: 123000 },
      ],
    };
    rebuildLiveFromReal();
    const [a, b] = state.library.stats.tracks;
    expect(a.dur).toBe(200000);
    expect(a.ms).toBe(600000);
    expect(b.dur).toBe(123000);
    expect(b.ms).toBe(123000);
  });
});
