import { describe, it, expect } from 'vitest';
import { diffTracks } from '../src/core/diff.js';

function track(path, plays, dur = 180) {
  return { path, title: path.split('/').pop(), artist: 'A', album: 'B', plays, dur, ms: plays * dur * 1000 };
}

describe('diffTracks', () => {
  it('subtracts base plays and reports new tracks', () => {
    const base = [track('a.flac', 5), track('b.flac', 2)];
    const cur = [track('a.flac', 7), track('c.flac', 1)];
    const d = diffTracks(cur, base);
    expect(d.curPlays).toBe(8);
    expect(d.basePlays).toBe(7);
    expect(d.diffPlays).toBe(3);
    expect(d.newTracks).toBe(1);
    expect(d.resetDetected).toBe(false);
    const a = d.rows.find(r => r[0] === 'a.flac');
    expect(a[3]).toBe(2);
    const c = d.rows.find(r => r[0] === 'c.flac');
    expect(c[3]).toBe(1);
  });

  it('ignores tracks that did not grow', () => {
    const d = diffTracks([track('a.flac', 5)], [track('a.flac', 5)]);
    expect(d.rows).toEqual([]);
    expect(d.diffPlays).toBe(0);
  });

  it('detects a counter reset', () => {
    const d = diffTracks([track('a.flac', 1)], [track('a.flac', 5)]);
    expect(d.resetDetected).toBe(true);
    expect(d.rows).toEqual([]);
  });

  it('treats an empty base as a full period', () => {
    const d = diffTracks([track('a.flac', 3)], []);
    expect(d.newTracks).toBe(1);
    expect(d.diffPlays).toBe(3);
    expect(d.resetDetected).toBe(false);
  });

  it('prefers the duration read from the file over the DB value', () => {
    const t = track('a.flac', 2);
    t.realDur = 205000;
    const d = diffTracks([t], []);
    expect(d.rows[0][5]).toBe(205000);
  });
});
