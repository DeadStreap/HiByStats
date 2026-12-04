import { describe, it, expect } from 'vitest';
import { fmtDur, fmtHours, fmtDate, plural, stripAlbumYear, normGenre, localDateISO } from '../src/core/format.js';

describe('format', () => {
  it('uses a plain hyphen for unknown duration', () => {
    expect(fmtDur(0)).toBe('-');
    expect(fmtDur(-5)).toBe('-');
    expect(fmtDur(61000)).toBe('1:01');
  });

  it('formats hours and minutes', () => {
    expect(fmtHours(0)).toBe('0 мин');
    expect(fmtHours(59 * 60000)).toBe('59 мин');
    expect(fmtHours(3600000)).toBe('1 ч 0 мин');
    expect(fmtHours(3660000)).toBe('1 ч 1 мин');
  });

  it('formats dates and handles invalid input', () => {
    expect(fmtDate('2026-12-03T12:00:00')).toMatch(/2026/);
    expect(fmtDate('')).toBe('дата неизвестна');
    expect(fmtDate('not-a-date')).toBe('дата неизвестна');
  });

  it('declines Russian nouns', () => {
    expect(plural(1, 'трек', 'трека', 'треков')).toBe('трек');
    expect(plural(2, 'трек', 'трека', 'треков')).toBe('трека');
    expect(plural(5, 'трек', 'трека', 'треков')).toBe('треков');
    expect(plural(11, 'трек', 'трека', 'треков')).toBe('треков');
    expect(plural(21, 'трек', 'трека', 'треков')).toBe('трек');
  });

  it('strips a year prefix from album names', () => {
    expect(stripAlbumYear('(2023) - ANEMONE')).toBe('ANEMONE');
    expect(stripAlbumYear('2020 – Album')).toBe('Album');
    expect(stripAlbumYear('Album')).toBe('Album');
  });

  it('normalizes genre separators', () => {
    expect(normGenre('Rock; Pop | Indie')).toEqual(['rock', 'pop', 'indie']);
    expect(normGenre('hip-hop')).toEqual(['hip hop']);
  });

  it('builds a local date without timezone drift', () => {
    expect(localDateISO(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});
