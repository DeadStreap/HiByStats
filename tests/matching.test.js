import { describe, it, expect, beforeEach } from 'vitest';
import { state } from '../src/state/store.js';
import { clearMatchCache, matchEntry } from '../src/services/player/matching.js';

function file(dir, name) {
  return { dir, name, getFile: async () => null };
}

describe('matchEntry', () => {
  beforeEach(() => {
    state.player.files = new Map();
    clearMatchCache();
  });

  it('prefers the three-component suffix when two albums share a file name', () => {
    const wrong = file('artist a/album', '01 - Hit.flac');
    const right = file('artist b/album', '01 - Hit.flac');
    state.player.files.set('artist a/album/01 - hit.flac', wrong);
    state.player.files.set('artist b/album/01 - hit.flac', right);

    expect(matchEntry('Music/Artist B/Album/01 - Hit.flac')).toBe(right);
  });
});
