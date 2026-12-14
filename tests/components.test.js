import { describe, it, expect } from 'vitest';
import { sortArrByKey, rec, linkArtist, linkAlbum } from '../src/ui/components.js';

describe('sortArrByKey', () => {
  const rows = [
    { title: 'Beta', plays: 2 },
    { title: 'Alpha', plays: 9 },
    { title: 'Gamma', plays: 0 },
  ];

  it('sorts by plays descending with unlistened tracks last', () => {
    expect(sortArrByKey(rows, 'plays', -1).map(t => t.title)).toEqual(['Alpha', 'Beta', 'Gamma']);
  });

  it('sorts titles alphabetically', () => {
    expect(sortArrByKey(rows, 'title', 1).map(t => t.title)).toEqual(['Alpha', 'Beta', 'Gamma']);
  });
});

describe('records', () => {
  it('adds a cover holder when the record points at a track', () => {
    const html = rec('Самый длинный трек', '«Song» - 5:00', {
      path: 'Artist/Album/01 Song.flac',
      title: 'Song',
    });
    expect(html).toContain('data-cov="Artist/Album/01 Song.flac"');
    expect(html).toContain('Самый длинный трек');
  });

  it('keeps a plain card for records without a track', () => {
    expect(rec('Средний охват альбома', '8 треков')).not.toContain('data-cov');
  });
});

describe('links', () => {
  it('renders escaped artist links', () => {
    const html = linkArtist('AC/DC & Friends');
    expect(html).toContain('data-artist-link="AC/DC &amp; Friends"');
    expect(html).toContain('AC/DC &amp; Friends');
  });

  it('renders album links with the raw album name and a short label', () => {
    const html = linkAlbum('Artist', 'Album (2020)', 'Album');
    expect(html).toContain('data-artist-link="Artist"');
    expect(html).toContain('data-album-link="Album (2020)"');
    expect(html).toContain('>Album</button>');
  });
});
