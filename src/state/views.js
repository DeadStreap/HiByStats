import { state } from '../state/store.js';
import { aggregate } from '../core/aggregate.js';
import { diffTracks } from '../core/diff.js';
import { AGG_COLS } from '../core/snapshot.js';
import { getCachedStats } from '../services/snapshots/cache.js';
import { localDateISO } from '../core/format.js';
import { yearOverridesFromTracks } from '../core/year.js';

export function baseSnap() {
  return state.snapshots.find(s => s.id === state.baseId && !s.auto) || null;
}

export function pickDefaultBase() {
  const today = localDateISO();
  const dated = state.snapshots.filter(s => !s.auto && s.date && s.date.slice(0, 10) !== today);
  const any = state.snapshots.filter(s => !s.auto);
  const pool = dated.length ? dated : any;
  state.baseId = pool.length ? pool[pool.length - 1].id : null;
  return state.baseId;
}

export function buildViews() {
  if (!state.library.stats) {
    state.views = [];
    return;
  }
  const views = [{ key: 'full', label: 'Вся статистика', kind: 'full', stats: state.library.stats }];

  for (const s of state.snapshots.filter(s => !s.auto)) {
    const cached = getCachedStats(s.id);
    views.push({
      key: 'snap:' + s.id,
      label: s.label,
      kind: 'snap',
      stats: cached || null,
    });
  }

  const base = baseSnap();
  if (base) {
    const baseStats = getCachedStats(base.id);
    if (baseStats) {
      const diff = diffTracks(state.library.stats.tracks, baseStats.tracks);
      const stats = aggregate(diff.rows, AGG_COLS, { yearByPath: yearOverridesFromTracks(state.library.stats.tracks) });
      views.push({
        key: 'period',
        label: 'Период после «' + base.label + '»',
        kind: 'period',
        stats,
        per: { rows: diff.rows, newTracks: diff.newTracks, reset: diff.resetDetected, base },
      });
    }
  }

  state.views = views;
  if (!views.find(v => v.key === state.activeKey)) state.activeKey = 'full';
}

export function curView() {
  return state.views.find(v => v.key === state.activeKey) || state.views[0] || null;
}

export function curStats() {
  const view = curView();
  return view ? view.stats : null;
}

export function compareData() {
  const base = baseSnap();
  if (!base || !state.library.stats) return null;
  const baseStats = getCachedStats(base.id);
  if (!baseStats) return null;
  const live = state.library.stats;
  const diff = diffTracks(live.tracks, baseStats.tracks);
  const period = aggregate(diff.rows, AGG_COLS, { yearByPath: yearOverridesFromTracks(live.tracks) });
  const baseArt = new Map(baseStats.artists.map(a => [a.artist, a]));
  const deltas = live.artists.map(a => {
    const b = baseArt.get(a.artist);
    return { artist: a.artist, ms: a.ms, was: b ? b.ms : 0, plays: a.plays, wasPlays: b ? b.plays : 0, tracks: a.tracks, newArtist: !b };
  });
  deltas.sort((x, y) => (y.ms - y.was) - (x.ms - x.was));
  const allNewArtists = deltas.filter(d => d.newArtist && d.plays > 0);
  const newArtists = allNewArtists.slice(0, 10);
  const topTracks = [...period.tracks].sort((a, b) => b.plays - a.plays).slice(0, 10);
  const albumsPeriod = period.albums.slice(0, 10);
  return {
    base, live, bs: baseStats, diff, period, deltas, newArtists,
    newArtistsCount: allNewArtists.length, topTracks, albumsPeriod,
  };
}
