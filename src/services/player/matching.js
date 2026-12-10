import { state } from '../../state/store.js';
import { normKey } from '../../core/paths.js';

let matchCache = new Map();

export function clearMatchCache() {
  matchCache.clear();
  state.player._idx = null;
}

export function buildSuffixIndex(files) {
  const byName = new Map(), bySuffix2 = new Map(), bySuffix3 = new Map();
  for (const [k, v] of files) {
    const comps = k.split('/');
    const nm = comps[comps.length - 1];
    if (!byName.has(nm)) byName.set(nm, []);
    byName.get(nm).push(v);
    if (comps.length >= 2) {
      const s2 = comps.slice(-2).join('/');
      if (!bySuffix2.has(s2)) bySuffix2.set(s2, v);
    }
    if (comps.length >= 3) {
      const s3 = comps.slice(-3).join('/');
      if (!bySuffix3.has(s3)) bySuffix3.set(s3, v);
    }
  }
  return { byName, bySuffix2, bySuffix3 };
}

export function usbIndex() {
  if (!state.player._idx) state.player._idx = buildSuffixIndex(state.player.files);
  return state.player._idx;
}

export function matchEntry(trackPath) {
  if (!state.player.files || !state.player.files.size) return null;
  const key = normKey(trackPath);
  const files = state.player.files;
  let hit = files.get(key);
  if (hit) return hit;
  const comps = key.split('/');
  const idx = usbIndex();
  if (comps.length >= 3) { hit = idx.bySuffix3.get(comps.slice(-3).join('/')); if (hit) return hit; }
  if (comps.length >= 2) { hit = idx.bySuffix2.get(comps.slice(-2).join('/')); if (hit) return hit; }
  const nm = comps[comps.length - 1];
  const list = idx.byName.get(nm);
  if (list && list.length === 1) return list[0];
  if (list && list.length > 1) {
    const album = comps.length >= 2 ? comps[comps.length - 2] : null;
    if (album) {
      const c = list.find(v => v.dir.endsWith('/' + album) || v.dir === album);
      if (c) return c;
    }
    return list[0];
  }
  return null;
}

export function matchTrack(track) {
  if (!state.player.files || !state.player.files.size) return null;
  const k = track.path;
  if (matchCache.has(k)) return matchCache.get(k);
  const m = matchEntry(track.path);
  matchCache.set(k, m);
  return m;
}

export function computeMatches() {
  if (!state.player.files || !state.library.stats) return;
  let ok = 0;
  const miss = [];
  const matchedFileKeys = new Set();
  matchCache.clear();
  for (const t of state.library.stats.tracks) {
    const m = matchEntry(t.path);
    if (m) {
      ok++;
      matchedFileKeys.add(m.dir + '/' + m.name);
    } else if (miss.length < 10) {
      miss.push(t.path);
    }
  }
  state.player.matched = ok;
  state.player.total = state.library.stats.tracks.length;
  state.player.filesCount = state.player.files.size;
  state.player.matchedFiles = matchedFileKeys.size;
  state.player.extraFiles = Math.max(0, state.player.files.size - matchedFileKeys.size);
  state.player.unmatchedSample = miss;
}
