import { cleanStr, normPath, fallbackTitle, partsDepth, LOOSE_ALBUM } from './paths.js';
import { parseDb } from './sqlite.js';
import { yearFromAlbumName } from './year.js';

export function aggregate(rawRows, columns, opts = {}) {
  const colIdx = {};
  const cols = columns || ['path', 'name', 'info_id', 'frequency', 'begin_time', 'end_time'];
  cols.forEach((c, i) => { colIdx[String(c).toLowerCase()] = i; });
  const get = (rec, name, dflt) => {
    const i = colIdx[name];
    const v = (i === undefined || i >= rec.length) ? dflt : rec[i];
    return v === null || v === undefined ? dflt : v;
  };

  // Merge duplicate rows for the same file.
  const merged = new Map();
  for (const rec of rawRows) {
    const p = normPath(get(rec, 'path', ''));
    if (!p) continue;
    const freq = Number(get(rec, 'frequency', 0)) || 0;
    const end = Number(get(rec, 'end_time', 0));
    const name = cleanStr(get(rec, 'name', '')) || fallbackTitle(p);
    const m = merged.get(p) || { path: p, plays: 0, dur: 0, name: '' };
    m.plays += freq;
    if (end > m.dur) m.dur = end;
    if (!m.name) m.name = name;
    merged.set(p, m);
  }

  const tracks = [];
  const artistMap = new Map(), albumMap = new Map(), decadeMap = new Map();
  let totalPlays = 0, totalMs = 0, unknownDur = 0;
  let longest = null, oldest = null;
  const yearByPath = opts.yearByPath || null;

  for (const m of merged.values()) {
    const parts = m.path.split('/');
    const artist = cleanStr(parts[0]) || 'Неизвестный исполнитель';
    const album = parts.length >= 3 ? cleanStr(parts[1]) : LOOSE_ALBUM;
    const folderYear = yearFromAlbumName(album);
    const rawTagYear = yearByPath ? yearByPath.get(m.path) : null;
    const tagYear = rawTagYear ? Number(rawTagYear) || null : null;
    const year = tagYear || folderYear;
    const dur = m.dur > 0 ? m.dur : null;
    if (!dur) unknownDur++;
    const t = {
      path: m.path, title: m.name || fallbackTitle(m.path),
      artist, album, year, folderYear, tagYear, plays: m.plays,
      dur, ms: (dur || 0) * m.plays,
    };
    tracks.push(t);
    totalPlays += t.plays;
    totalMs += t.ms;
    if (dur && (!longest || t.dur > longest.dur)) longest = t;
    if (year && (!oldest || year < oldest.year)) oldest = t;

    let A = artistMap.get(artist);
    if (!A) { A = { artist, ms: 0, plays: 0, tracks: 0, albums: new Set(), topTrack: null }; artistMap.set(artist, A); }
    A.ms += t.ms; A.plays += t.plays; A.tracks++; A.albums.add(album);
    if (!A.topTrack || t.plays > A.topTrack.plays || (t.plays === A.topTrack.plays && t.ms > A.topTrack.ms)) A.topTrack = t;

    const ak = artist + '\x1f' + album;
    let AL = albumMap.get(ak);
    if (!AL) {
      AL = { artist, album, year: null, folderYear: null, tagYear: null, ms: 0, plays: 0, tracks: 0 };
      albumMap.set(ak, AL);
    }
    if (!AL.folderYear && folderYear) AL.folderYear = folderYear;
    if (!AL.tagYear && tagYear) AL.tagYear = tagYear;
    AL.ms += t.ms; AL.plays += t.plays; AL.tracks++;
    AL.year = album === LOOSE_ALBUM ? null : (AL.tagYear || AL.folderYear);

    const dk = year ? (Math.floor(year / 10) * 10) + 's' : 'Год неизвестен';
    let D = decadeMap.get(dk);
    if (!D) { D = { decade: dk, ms: 0, plays: 0, albums: new Set(), minYear: null, maxYear: null }; decadeMap.set(dk, D); }
    D.ms += t.ms; D.plays += t.plays; D.albums.add(ak);
    if (year) {
      if (D.minYear === null || year < D.minYear) D.minYear = year;
      if (D.maxYear === null || year > D.maxYear) D.maxYear = year;
    }
  }

  const artists = [...artistMap.values()].sort((a, b) => b.ms - a.ms);
  for (const A of artists) A.albumCount = A.albums.size;
  const albums = [...albumMap.values()].sort((a, b) => b.ms - a.ms);
  const decades = [...decadeMap.values()].sort((a, b) => (a.decade === 'Год неизвестен') - (b.decade === 'Год неизвестен') || (parseInt(a.decade) || 0) - (parseInt(b.decade) || 0));
  // Equal play counts keep the order from the player DB, like the player's own list.
  const tracksByPlays = [...tracks].sort((a, b) => b.plays - a.plays);
  const tracksByMs = [...tracks].sort((a, b) => b.ms - a.ms);

  const topArtist = artists[0] || null;
  const topShare = (totalMs > 0 && topArtist) ? topArtist.ms / totalMs : 0;
  const repeatCount = tracks.filter(t => t.plays >= 2).length;
  const repeatShare = tracks.length ? repeatCount / tracks.length : 0;
  const avgPlays = tracks.length ? totalPlays / tracks.length : 0;

  // Rotation depth: how many times tracks get repeated.
  const buckets = [
    { label: '1 раз', min: 1, max: 1, n: 0, ms: 0 },
    { label: '2-5 раз', min: 2, max: 5, n: 0, ms: 0 },
    { label: '6-15 раз', min: 6, max: 15, n: 0, ms: 0 },
    { label: '16+ раз', min: 16, max: Infinity, n: 0, ms: 0 },
  ];
  for (const t of tracks) {
    const b = buckets.find(x => t.plays >= x.min && t.plays <= x.max) || buckets[buckets.length - 1];
    b.n++; b.ms += t.ms;
  }
  const top10 = tracksByPlays.slice(0, 10);
  const top10Plays = top10.reduce((s, t) => s + t.plays, 0);
  const top10Share = totalPlays ? top10Plays / totalPlays : 0;
  const top5ArtistShare = totalMs ? artists.slice(0, 5).reduce((s, a) => s + a.ms, 0) / totalMs : 0;
  const oneHitArtists = artists.filter(a => a.tracks === 1);
  const deepArtists = artists.filter(a => a.tracks >= 10);
  const avgListenMs = totalPlays ? totalMs / totalPlays : 0;
  const mostRepeated = tracksByPlays[0] || null;
  const mostRepeated2 = tracksByPlays[1] || null;
  const singles = tracks.filter(t => partsDepth(t.path) <= 1);

  const persona = [];
  if (topShare >= 0.4) persona.push('Моноамур - ' + Math.round(topShare * 100) + '% времени ушло на одного исполнителя');
  else if (topShare >= 0.25) persona.push('Верный слушатель - ' + Math.round(topShare * 100) + '% времени ушло на исполнителя №1');
  else persona.push('Исследователь - ни один исполнитель не занял больше четверти времени');
  if (repeatShare >= 0.25) persona.push('На репите - ' + Math.round(repeatShare * 100) + '% треков слушал больше одного раза');
  else persona.push('Вперкончик - ' + Math.round(repeatShare * 100) + '% треков дожили до второго прослушивания');
  if (avgPlays >= 1.5) persona.push('Плейлист-консерватор: в среднем ' + avgPlays.toFixed(1) + ' прослушивания на трек');
  else persona.push('Плейлист-первопроходец: в среднем ' + avgPlays.toFixed(1) + ' прослушивания на трек');

  return {
    totals: {
      tracks: tracks.length, plays: totalPlays, ms: totalMs,
      hours: totalMs / 3600000, minutes: Math.round(totalMs / 60000),
      artists: artistMap.size, albums: albumMap.size,
      unknownDur, avgPlays, repeatShare, repeatCount, topShare,
      longest, oldest,
      buckets, top10Share, top10, top5ArtistShare,
      oneHitArtists, deepArtists, avgListenMs, mostRepeated, mostRepeated2,
      singles,
    },
    artists, albums, decades, tracksByPlays, tracksByMs,
    persona, tracks,
  };
}

export function statsFromBuffer(buffer) {
  const { rows, columns, tableName } = parseDb(buffer);
  const agg = aggregate(rows, columns);
  agg.tableName = tableName;
  return agg;
}
