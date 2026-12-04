import { describe, it, expect } from 'vitest';
import { aggregate } from '../src/core/aggregate.js';
import { albumTopTrack } from '../src/ui/slides.js';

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
