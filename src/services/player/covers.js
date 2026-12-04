import { state } from '../../state/store.js';
import { normKey } from '../../core/paths.js';
import { parseAudioMeta } from '../../core/metadata/index.js';
import { matchTrack } from './matching.js';
import { idbGetAllEntries, idbPut } from '../storage/idb.js';
import { curStats } from '../../state/views.js';

export async function preloadCoversFromIdb() {
  const items = await idbGetAllEntries('covers');
  for (const it of items) {
    if (state.covers.has(it.key)) continue;
    try { state.covers.set(it.key, URL.createObjectURL(it.value)); } catch (e) {}
  }
}

export async function getCoverUrl(track) {
  const k = normKey(track.path);
  if (state.covers.get(k)) return state.covers.get(k);
  let blob = null;
  const m = matchTrack(track);
  if (m) {
    try {
      const f = await m.getFile();
      const info = await parseAudioMeta(f, true);
      blob = info.cover;
    } catch (e) {}
  }
  if (!blob && state.player.images) {
    const dirKey = m ? m.dir : normKey(track.path.split('/').slice(0, -1).join('/'));
    let img = state.player.images.get(dirKey);
    if (!img && dirKey.includes('/')) img = state.player.images.get(dirKey.split('/').slice(0, -1).join('/'));
    if (img) {
      try {
        const f = await img.getFile();
        if (f.size < 6 * 1024 * 1024) blob = f;
      } catch (e) {}
    }
  }
  if (!blob) return '';
  const url = URL.createObjectURL(blob);
  state.covers.set(k, url);
  if (blob.size < 2.5 * 1024 * 1024) idbPut('covers', blob, k);
  return url;
}

let coverQueue = [];
let coverBusy = 0;

export function scheduleCovers(extraTracks) {
  const stats = curStats();
  const trackMap = new Map();
  if (stats) {
    for (const t of stats.tracks) trackMap.set(t.path, t);
  }
  for (const t of (extraTracks || [])) {
    if (t && t.path) trackMap.set(t.path, t);
  }
  if (!trackMap.size) return;
  const holders = Array.from(document.querySelectorAll('[data-cov]'));
  for (const h of holders) {
    if (h.dataset.done) continue;
    const track = trackMap.get(h.dataset.cov);
    if (!track) { h.dataset.done = '1'; continue; }
    if (!coverQueue.some(x => x.holder === h)) coverQueue.push({ holder: h, track });
  }
  const free = Math.max(0, 4 - coverBusy);
  for (let i = 0; i < free; i++) pumpCovers();
}

async function pumpCovers() {
  coverBusy++;
  try {
    for (;;) {
      const item = coverQueue.shift();
      if (!item) break;
      const { holder, track } = item;
      if (!holder.isConnected || holder.dataset.done) continue;
      holder.dataset.done = '1';
      try {
        const url = await getCoverUrl(track);
        if (url && holder.isConnected) {
          holder.innerHTML = '<img class="' + (holder.dataset.cls || 'cov') + '" src="' + url + '" alt="">';
        }
      } catch (e) {}
    }
  } finally {
    coverBusy--;
  }
}

export function resetCoverQueue() {
  coverQueue = [];
}
