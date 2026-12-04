import { describe, it, expect } from 'vitest';
import { rowsFromTracks, statsFromRows, summaryFromStats } from '../src/core/snapshot.js';

describe('snapshot rows', () => {
  const tracks = [
    { path: 'Artist/Album (2020)/01 - Song.flac', title: 'Song', plays: 3, dur: 180, realDur: 181500 },
    { path: 'Solo/loose.flac', title: 'Loose', plays: 1, dur: null },
  ];

  it('round-trips tracks through rows', () => {
    const rows = rowsFromTracks(tracks);
    expect(rows[0]).toEqual(['Artist/Album (2020)/01 - Song.flac', 'Song', 3, 181500]);
    expect(rows[1][3]).toBe(0);
    const st = statsFromRows(rows);
    expect(st.totals.tracks).toBe(2);
    expect(st.totals.plays).toBe(4);
    expect(st.totals.ms).toBe(3 * 181500);
  });

  it('builds a compact summary', () => {
    const st = statsFromRows(rowsFromTracks(tracks));
    expect(summaryFromStats(st)).toEqual({
      tracks: 2, plays: 4, ms: 3 * 181500, artists: 2, albums: 2,
    });
  });
});
