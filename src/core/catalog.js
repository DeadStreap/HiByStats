/* Artist/album catalog built from the stats DB plus audio files on the player. */

import { cleanStr, normKey, fallbackTitle, LOOSE_ALBUM } from './paths.js';
import { yearFromAlbumName } from './year.js';

function splitRawPath(raw) {
  let p = String(raw || '').replace(/\\/g, '/');
  const ci = p.indexOf(':');
  if (ci >= 0 && /^[a-zA-Z]$/.test(p[ci - 1])) p = p.slice(ci + 1);
  return p.split('/').filter(Boolean);
}

/*
 * When a folder is picked via the file input, webkitRelativePath starts with
 * the selected folder name. Detect that extra prefix from tracks that match
 * the player DB, so "Music/Artist/Album/file" is still read as Artist/Album.
 */
function detectRootPrefix(tracks, files) {
  if (!tracks || !tracks.length || !files || !files.size) return '';
  const trackSet = new Set(tracks.map(t => normKey(t.path)));
  const counts = new Map();
  for (const key of files.keys()) {
    if (trackSet.has(key)) {
      counts.set('', (counts.get('') || 0) + 1);
      continue;
    }
    let slash = key.indexOf('/');
    while (slash >= 0) {
      const suffix = key.slice(slash + 1);
      if (trackSet.has(suffix)) {
        const prefix = key.slice(0, slash + 1);
        counts.set(prefix, (counts.get(prefix) || 0) + 1);
        break;
      }
      slash = key.indexOf('/', slash + 1);
    }
  }
  let best = '', bestN = 0;
  for (const [prefix, n] of counts) {
    if (n > bestN) { best = prefix; bestN = n; }
  }
  return best;
}

function relativeKey(key, rootPrefix) {
  return rootPrefix && key.startsWith(rootPrefix) ? key.slice(rootPrefix.length) : key;
}

/* A file entry from services/player/fs.js. rawPath keeps the original case. */
export function fileInfo(key, entry, rootPrefix) {
  const raw = entry && entry.rawPath ? entry.rawPath : key;
  const parts = splitRawPath(raw);
  const skip = rootPrefix && normKey(raw).startsWith(rootPrefix)
    ? rootPrefix.split('/').filter(Boolean).length
    : 0;
  const rel = skip ? parts.slice(skip) : parts;
  const name = entry && entry.name ? entry.name : (rel[rel.length - 1] || '');
  if (rel.length < 2) return { artist: '', album: LOOSE_ALBUM, title: fallbackTitle(name) };
  return {
    artist: cleanStr(rel[0]),
    album: rel.length >= 3 ? cleanStr(rel[1]) : LOOSE_ALBUM,
    title: fallbackTitle(name),
  };
}

function albumKey(name) {
  return String(name || '').toLowerCase();
}

function trackFromFile(key, entry, artist, album, rootPrefix) {
  const info = fileInfo(key, entry, rootPrefix);
  return {
    path: key,
    title: info.title,
    artist,
    album,
    year: null,
    plays: 0,
    ms: 0,
    dur: null,
    unlistened: true,
  };
}

function sortTracks(list) {
  return [...list].sort((a, b) =>
    b.plays - a.plays ||
    String(a.album || '').localeCompare(String(b.album || ''), 'ru') ||
    String(a.title || '').localeCompare(String(b.title || ''), 'ru'));
}

export function buildArtistCatalog(stats, artistName, files) {
  const name = String(artistName || '').trim();
  const key = name.toLowerCase();
  const listened = stats
    ? stats.tracks.filter(t => t.artist === name || String(t.artist || '').toLowerCase() === key)
    : [];
  const listenedKeys = new Set(listened.map(t => normKey(t.path)));
  const rootPrefix = detectRootPrefix(stats ? stats.tracks : listened, files);
  const albums = new Map();

  function getAlbum(albumName, year) {
    const k = albumKey(albumName);
    let A = albums.get(k);
    if (!A) {
      A = {
        artist: name,
        album: albumName || LOOSE_ALBUM,
        year: year || null,
        ms: 0,
        plays: 0,
        tracks: 0,
        listened: [],
        unlistened: [],
      };
      albums.set(k, A);
    }
    if (!A.year && year) A.year = year;
    return A;
  }

  for (const t of listened) {
    const A = getAlbum(t.album || LOOSE_ALBUM, t.year);
    A.listened.push(t);
    A.ms += t.ms;
    A.plays += t.plays;
    A.tracks++;
  }

  if (files && files.size) {
    for (const [fileKey, entry] of files) {
      if (listenedKeys.has(relativeKey(fileKey, rootPrefix))) continue;
      const info = fileInfo(fileKey, entry, rootPrefix);
      if (!info.artist || info.artist.toLowerCase() !== key) continue;
      const A = getAlbum(info.album, yearFromAlbumName(info.album));
      const t = trackFromFile(fileKey, entry, name || info.artist, A.album, rootPrefix);
      A.unlistened.push(t);
      A.tracks++;
    }
  }

  const albumList = [...albums.values()].map(A => ({
    ...A,
    listened: sortTracks(A.listened),
    unlistened: sortTracks(A.unlistened),
    listenedCount: A.listened.length,
    unlistenedCount: A.unlistened.length,
  })).sort((a, b) =>
    b.ms - a.ms ||
    b.listenedCount - a.listenedCount ||
    String(a.album).localeCompare(String(b.album), 'ru'));

  const allListened = sortTracks(listened);
  const allUnlistened = albumList.flatMap(A => A.unlistened);
  return {
    artist: name,
    listened: allListened,
    unlistened: allUnlistened,
    albums: albumList,
    listenedCount: allListened.length,
    unlistenedCount: allUnlistened.length,
    totalCount: allListened.length + allUnlistened.length,
    ms: allListened.reduce((s, t) => s + (t.ms || 0), 0),
    plays: allListened.reduce((s, t) => s + (t.plays || 0), 0),
  };
}

export function buildAllArtists(stats, files) {
  const tracks = stats ? stats.tracks : [];
  const rootPrefix = detectRootPrefix(tracks, files);
  const map = new Map();
  for (const a of (stats ? stats.artists : [])) {
    map.set(a.artist.toLowerCase(), {
      ...a,
      unlistenedOnly: false,
      filesCount: 0,
      _albums: new Set([...(a.albums || [])].map(albumKey)),
    });
  }

  if (files && files.size) {
    for (const [fileKey, entry] of files) {
      const info = fileInfo(fileKey, entry, rootPrefix);
      if (!info.artist) continue;
      const k = info.artist.toLowerCase();
      let A = map.get(k);
      if (!A) {
        A = {
          artist: info.artist,
          ms: 0,
          plays: 0,
          tracks: 0,
          albumCount: 0,
          topTrack: null,
          unlistenedOnly: true,
          filesCount: 0,
          _albums: new Set(),
        };
        map.set(k, A);
      }
      A.filesCount = (A.filesCount || 0) + 1;
      if (!A.topTrack) {
        A.topTrack = trackFromFile(fileKey, entry, A.artist, info.album, rootPrefix);
      }
      if (A._albums) A._albums.add(albumKey(info.album));
    }
  }

  for (const A of map.values()) {
    if (A._albums) {
      A.albumCount = A._albums.size;
      delete A._albums;
    }
  }

  return [...map.values()].sort((a, b) =>
    b.ms - a.ms ||
    String(a.artist).localeCompare(String(b.artist), 'ru'));
}
