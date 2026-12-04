import { describe, it, expect } from 'vitest';
import { aggregate } from '../src/core/aggregate.js';
import { buildAllArtists, buildArtistCatalog } from '../src/core/catalog.js';
import { normKey, LOOSE_ALBUM } from '../src/core/paths.js';

const COLS = ['path', 'name', 'info_id', 'frequency', 'begin_time', 'end_time'];

const rows = [
  ['Artist/Album A (2020)/01 - One.flac', 'One', null, 2, 0, 120000],
  ['Artist/Album A (2020)/02 - Two.flac', 'Two', null, 1, 0, 100000],
  ['Artist/Album B/03 - Three.flac', 'Three', null, 1, 0, 90000],
  ['Other/Album C (2019)/01 - Other.flac', 'Other', null, 1, 0, 80000],
];

const stats = aggregate(rows, COLS);

function entry(rawPath) {
  const name = rawPath.split('/').pop();
  return {
    name,
    rawPath,
    rawDir: rawPath.split('/').slice(0, -1).join('/'),
    size: 1000,
    getFile: async () => new File([], name),
  };
}

const files = new Map([
  ['Artist/Album A (2020)/01 - One.flac', entry('Artist/Album A (2020)/01 - One.flac')],
  ['Artist/Album A (2020)/02 - Two.flac', entry('Artist/Album A (2020)/02 - Two.flac')],
  ['Artist/Album A (2020)/04 - Four.flac', entry('Artist/Album A (2020)/04 - Four.flac')],
  ['Artist/Album B/03 - Three.flac', entry('Artist/Album B/03 - Three.flac')],
  ['Artist/Album B/05 - Five.flac', entry('Artist/Album B/05 - Five.flac')],
  ['Other/Album C (2019)/01 - Other.flac', entry('Other/Album C (2019)/01 - Other.flac')],
  ['New Artist/Album D/01 - Fresh.flac', entry('New Artist/Album D/01 - Fresh.flac')],
].map(([path, value]) => [normKey(path), value]));

describe('artist catalog', () => {
  it('splits an artist into listened and unlistened albums', () => {
    const c = buildArtistCatalog(stats, 'Artist', files);
    expect(c.listenedCount).toBe(3);
    expect(c.unlistenedCount).toBe(2);
    expect(c.totalCount).toBe(5);
    expect(c.albums).toHaveLength(2);
    expect(c.listened.map(t => t.title)).toEqual(['One', 'Two', 'Three']);
    expect(c.unlistened.map(t => t.title)).toEqual(['Four', 'Five']);

    const a = c.albums.find(x => x.album === 'Album A (2020)');
    expect(a).toMatchObject({ year: 2020, listenedCount: 2, unlistenedCount: 1, tracks: 3, plays: 3 });
    expect(a.listened.map(t => t.title)).toEqual(['One', 'Two']);
    expect(a.unlistened.map(t => t.title)).toEqual(['Four']);

    const b = c.albums.find(x => x.album === 'Album B');
    expect(b).toMatchObject({ year: null, listenedCount: 1, unlistenedCount: 1, tracks: 2 });
  });

  it('builds the grid list, including artists that exist only on disk', () => {
    const all = buildAllArtists(stats, files);
    expect(all.map(a => a.artist)).toEqual(['Artist', 'Other', 'New Artist']);

    const artist = all.find(a => a.artist === 'Artist');
    expect(artist).toMatchObject({
      unlistenedOnly: false, filesCount: 5, albumCount: 2, tracks: 3, plays: 4,
    });

    const fresh = all.find(a => a.artist === 'New Artist');
    expect(fresh).toMatchObject({
      unlistenedOnly: true, filesCount: 1, albumCount: 1, plays: 0,
    });
    expect(fresh.topTrack.title).toBe('Fresh');
    expect(fresh.topTrack.album).toBe('Album D');
  });

  it('groups a loose file into the singles album', () => {
    const c = buildArtistCatalog(stats, 'Loose', new Map([
      [normKey('Loose/only.flac'), entry('Loose/only.flac')],
    ]));
    expect(c.albums[0].album).toBe(LOOSE_ALBUM);
    expect(c.unlistened[0].title).toBe('only');
  });

  it('strips the selected music folder prefix before reading paths', () => {
    const prefixed = new Map([
      [normKey('Music/Artist/Album A (2020)/01 - One.flac'), entry('Music/Artist/Album A (2020)/01 - One.flac')],
      [normKey('Music/Artist/Album A (2020)/04 - Four.flac'), entry('Music/Artist/Album A (2020)/04 - Four.flac')],
      [normKey('Music/New Artist/Album D/01 - Fresh.flac'), entry('Music/New Artist/Album D/01 - Fresh.flac')],
    ]);
    const c = buildArtistCatalog(stats, 'Artist', prefixed);
    expect(c.unlistenedCount).toBe(1);
    expect(c.unlistened[0]).toMatchObject({
      title: 'Four', artist: 'Artist', album: 'Album A (2020)',
    });

    const fresh = buildArtistCatalog(stats, 'New Artist', prefixed);
    expect(fresh.unlistenedCount).toBe(1);
    expect(fresh.unlistened[0]).toMatchObject({
      title: 'Fresh', artist: 'New Artist', album: 'Album D',
    });

    const all = buildAllArtists(stats, prefixed);
    expect(all.find(a => a.artist === 'Artist').filesCount).toBe(2);
    expect(all.some(a => a.artist === 'Music')).toBe(false);
  });
});
