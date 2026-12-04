import { aggregate, statsFromBuffer } from './aggregate.js';

export const AGG_COLS = ['path', 'name', 'info_id', 'frequency', 'begin_time', 'end_time'];

export function rowsFromTracks(tracks) {
  return (tracks || []).map(t => [t.path, t.title, t.plays, (t.realDur || t.dur || 0)]);
}

export function statsFromRows(rows) {
  return aggregate((rows || []).map(r => [r[0], r[1], null, r[2], 0, r[3] != null ? r[3] : -1]), AGG_COLS);
}

export function statsFromSnapshotBuffer(buffer) {
  return statsFromBuffer(buffer);
}

export function summaryFromStats(stats) {
  if (!stats) return null;
  return {
    tracks: stats.totals.tracks,
    plays: stats.totals.plays,
    ms: stats.totals.ms,
    artists: stats.totals.artists,
    albums: stats.totals.albums,
  };
}
