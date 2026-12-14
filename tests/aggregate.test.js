import { describe, it, expect } from 'vitest';
import { aggregate } from '../src/core/aggregate.js';

const COLS = ['path', 'name', 'info_id', 'frequency', 'begin_time', 'end_time'];

describe('aggregate', () => {
  const rows = [
    ['Artist/Album (2020)/01 - Song.flac', 'Song', null, 3, 0, 180000],
    ['Artist/Album (2020)/02 - Other.flac', 'Other', null, 1, 0, 200000],
    ['Artist/Album (2020)/01 - Song.flac', 'Song', null, 2, 0, 180000],
    ['Solo/loose.flac', 'Loose', null, 1, 0, -1],
  ];
  const st = aggregate(rows, COLS);

  it('merges duplicate rows for the same path', () => {
    expect(st.tracks).toHaveLength(3);
    const song = st.tracks.find(t => t.title === 'Song');
    expect(song.plays).toBe(5);
    expect(song.ms).toBe(900000);
  });

  it('computes totals, artists, albums and decades', () => {
    expect(st.totals.plays).toBe(7);
    expect(st.totals.tracks).toBe(3);
    expect(st.totals.artists).toBe(2);
    expect(st.totals.albums).toBe(2);
    expect(st.totals.ms).toBe(1100000);
    expect(st.totals.unknownDur).toBe(1);
    expect(st.artists[0].artist).toBe('Artist');
    expect(st.artists[0].plays).toBe(6);
    expect(st.albums[0].year).toBe(2020);
    expect(st.decades.map(d => d.decade)).toEqual(['2020s', 'Год неизвестен']);
    expect(st.totals.oldest.year).toBe(2020);
  });

  it('computes rotation buckets and top track', () => {
    expect(st.totals.buckets[0].n).toBe(2);
    expect(st.totals.buckets[1].n).toBe(1);
    expect(st.totals.mostRepeated.title).toBe('Song');
    expect(st.totals.mostRepeated.plays).toBe(5);
    expect(st.totals.top10Share).toBe(1);
    expect(st.totals.repeatCount).toBe(1);
    expect(st.totals.repeatShare).toBeCloseTo(1 / 3, 5);
  });

  it('detects singles and one-hit artists', () => {
    expect(st.totals.singles).toHaveLength(1);
    expect(st.totals.singles[0].title).toBe('Loose');
    expect(st.totals.oneHitArtists.map(a => a.artist)).toEqual(['Solo']);
    expect(st.persona).toHaveLength(3);
  });

  it('handles an empty library', () => {
    const empty = aggregate([], COLS);
    expect(empty.totals.tracks).toBe(0);
    expect(empty.totals.ms).toBe(0);
    expect(empty.artists).toEqual([]);
    expect(empty.totals.mostRepeated).toBeNull();
  });

  it('keeps the real minute total for the hours slide', () => {
    const st = aggregate([['Artist/Album (2020)/01 - Long.flac', 'Long', null, 1, 0, 3690000]], COLS);
    expect(st.totals.minutes).toBe(62);
    expect(Math.floor(st.totals.hours) * 60).toBe(60);
  });

  it('prefers a tag year and falls back to the album folder year', () => {
    const tagged = aggregate([
      ['Artist/Album (1999)/01 - Tagged.flac', 'Tagged', null, 1, 0, 100000],
      ['Artist/Album (1999)/02 - Folder.flac', 'Folder', null, 1, 0, 100000],
      ['Artist/Album (1999)/03 - Invalid.flac', 'Invalid', null, 1, 0, 100000],
    ], COLS, {
      yearByPath: new Map([
        ['Artist/Album (1999)/01 - Tagged.flac', 2021],
        ['Artist/Album (1999)/03 - Invalid.flac', null],
      ]),
    });
    const byTitle = (title) => tagged.tracks.find(t => t.title === title);
    expect(byTitle('Tagged')).toMatchObject({ year: 2021, tagYear: 2021, folderYear: 1999 });
    expect(byTitle('Folder')).toMatchObject({ year: 1999, tagYear: null, folderYear: 1999 });
    expect(byTitle('Invalid')).toMatchObject({ year: 1999, tagYear: null, folderYear: 1999 });
    expect(tagged.albums[0]).toMatchObject({ year: 2021, tagYear: 2021, folderYear: 1999 });
    expect(tagged.decades.map(d => d.decade)).toEqual(['1990s', '2020s']);
  });

  it('keeps the player order for tracks with equal play counts', () => {
    const tied = aggregate([
      ['Bape/Album/01.flac', 'Bape freestyle', null, 4, 0, 231256],
      ['Stigma/Album/02.flac', 'стигма', null, 4, 0, 205592],
      ['Skolko/Album/03.flac', 'сколько раз?', null, 4, 0, 181017],
      ['Other/Album/04.flac', 'Other', null, 3, 0, 100000],
    ], COLS);
    expect(tied.tracksByPlays.map(t => t.title)).toEqual([
      'Bape freestyle', 'стигма', 'сколько раз?', 'Other',
    ]);
  });
});
