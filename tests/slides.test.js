import { describe, it, expect } from 'vitest';
import { aggregate } from '../src/core/aggregate.js';
import { albumTopTrack, backgroundCandidates } from '../src/ui/slides.js';

const COLS = ['path', 'name', 'info_id', 'frequency', 'begin_time', 'end_time'];

function stats() {
  return aggregate([
    ['Artist A/Album A (2020)/01 - First.flac', 'First', null, 3, 0, 200000],
    ['Artist A/Album A (2020)/02 - Hit.flac', 'Hit', null, 9, 0, 200000],
    ['Artist A/Album A (2020)/03 - Third.flac', 'Third', null, 5, 0, 200000],
    ['Artist B/Album B (2019)/01 - Other.flac', 'Other', null, 4, 0, 200000],
    ['Artist C/Album C (2018)/01 - Global.flac', 'Global', null, 20, 0, 100000],
  ], COLS);
}

describe('album preview', () => {
  it('picks the most played track of the top album, not its first file', () => {
    const st = stats();
    const album = st.albums[0];
    expect(album.album).toBe('Album A (2020)');
    expect(albumTopTrack(st, album).title).toBe('Hit');
  });

  it('returns null when the album or stats are missing', () => {
    const st = stats();
    expect(albumTopTrack(st, null)).toBeNull();
    expect(albumTopTrack(null, st.albums[0])).toBeNull();
  });
});

describe('slide background pool', () => {
  it('excludes the top track and the top album track', () => {
    const pool = backgroundCandidates(stats()).map(t => t.title);
    expect(pool).not.toContain('Global');
    expect(pool).not.toContain('Hit');
    expect(pool).toContain('First');
    expect(pool).toContain('Other');
  });

  it('uses only the 20 most played tracks', () => {
    const st = stats();
    const pool = backgroundCandidates(st).map(t => t.path);
    const top20 = new Set(st.tracksByPlays.slice(0, 20).map(t => t.path));
    for (const path of pool) expect(top20.has(path)).toBe(true);
  });

  it('falls back to the popular list when nothing else is available', () => {
    const st = stats();
    st.tracksByPlays = [st.tracksByPlays[0]];
    st.albums = [];
    expect(backgroundCandidates(st).map(t => t.title)).toEqual(['Global']);
  });

  it('returns an empty list without stats', () => {
    expect(backgroundCandidates(null)).toEqual([]);
  });
});
