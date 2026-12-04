import { describe, it, expect } from 'vitest';
import {
  yearFromValue, yearFromAlbumName, yearFromTags, yearOverridesFromTracks,
} from '../src/core/year.js';

describe('release year', () => {
  it('extracts a four-digit year from values', () => {
    expect(yearFromValue('2021-05-01')).toBe(2021);
    expect(yearFromValue('(1999)')).toBe(1999);
    expect(yearFromValue('19')).toBeNull();
    expect(yearFromValue('')).toBeNull();
  });

  it('reads a year from an album folder name', () => {
    expect(yearFromAlbumName('(2026) - ЕДИНСТВЕННЫЙ РЭПЕР')).toBe(2026);
    expect(yearFromAlbumName('Album (1999) [Deluxe]')).toBe(1999);
    expect(yearFromAlbumName('Album without a year')).toBeNull();
  });

  it('prefers DATE over YEAR and supports ID3/M4A keys', () => {
    expect(yearFromTags({ DATE: '2020-01-01', YEAR: '1999' })).toBe(2020);
    expect(yearFromTags({ TDRC: '2018' })).toBe(2018);
    expect(yearFromTags({ TYER: '2007' })).toBe(2007);
    expect(yearFromTags({ '©day': '2017' })).toBe(2017);
    expect(yearFromTags({ YEAR: 'not a year' })).toBeNull();
  });

  it('builds path overrides from explicit tag years or tag maps', () => {
    const map = yearOverridesFromTracks([
      { path: 'a.flac', tagYear: 2022 },
      { path: 'b.flac', tags: { YEAR: '2020' } },
      { path: 'c.flac', tags: { YEAR: 'bad' } },
    ]);
    expect([...map]).toEqual([['a.flac', 2022], ['b.flac', 2020]]);
  });
});
