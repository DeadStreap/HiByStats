export const state = {
  player: {
    status: 'disconnected', // disconnected | requesting | scanning | reading-db | ready | error
    rootHandle: null,
    dbHandle: null,
    dbName: '',
    dbBuffer: null,
    files: new Map(),
    images: new Map(),
    matched: 0,
    total: 0,
    filesCount: 0,
    matchedFiles: 0,
    extraFiles: 0,
    unmatchedSample: [],
    error: null,
    lastConnectedAt: null,
    enrichment: { done: 0, total: 0, changed: 0, running: false },
  },
  library: {
    label: 'Текущая статистика плеера',
    stats: null,
    source: 'db',
  },
  autoSnapshot: null,
  snapshots: [],
  views: [],
  activeKey: 'full',
  slideIdx: 0,
  baseId: null,
  artistPage: { artist: '', album: '', mode: 'grid' },
  covers: new Map(),
  genres: null,
  sort: {
    artists: { key: 'ms', dir: -1 },
    albums: { key: 'ms', dir: -1 },
    tracks: { key: 'plays', dir: -1 },
    years: { key: 'year', dir: 1 },
    yearsA: { key: 'year', dir: 1 },
    artistTracks: { key: 'plays', dir: -1 },
    albumTracks: { key: 'plays', dir: -1 },
  },
  filters: { artists: '', albums: '', tracks: '' },
  settings: {
    previewEnabled: true,
    tipDismissed: false,
    activeTab: 'overview',
    mode: 'slides',
  },
  handles: {
    playerRoot: null,
  },
  snapshotSystemAvailable: false,
  previewBlocked: false,
  ready: false,
};

const listeners = new Set();

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function emit(event = 'change', payload) {
  for (const fn of listeners) {
    try { fn(event, payload); } catch (e) { console.error(e); }
  }
}

export function setPlayer(patch) {
  Object.assign(state.player, patch);
}

export function setLibrary(stats, patch = {}) {
  state.library = Object.assign({ label: 'Текущая статистика плеера', stats, source: 'db' }, patch);
}
