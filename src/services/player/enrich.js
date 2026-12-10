import { state } from '../../state/store.js';
import { aggregate } from '../../core/aggregate.js';
import { AGG_COLS } from '../../core/snapshot.js';
import { parseAudioMeta } from '../../core/metadata/index.js';
import { normGenre, capWords } from '../../core/format.js';
import { yearFromTags, yearOverridesFromTracks } from '../../core/year.js';
import { matchTrack } from './matching.js';
import { buildViews } from '../../state/views.js';
import { appHooks } from '../../app/hooks.js';

let enrichToken = 0;

export function cancelEnrichment() {
  enrichToken++;
}

export async function enrichInBackground() {
  if (!state.player.files.size || !state.library.stats) return;
  const en = state.player.enrichment;
  if (en.running) return;

  const token = ++enrichToken;
  const list = [...state.library.stats.tracks].sort((a, b) => b.plays - a.plays);
  Object.assign(en, { done: 0, total: list.length, changed: 0, running: true });
  let done = 0;
  let changed = 0;
  let lastHeader = 0;
  const CONC = 4;

  async function worker() {
    for (;;) {
      if (token !== enrichToken) return;
      const i = done++;
      if (i >= list.length) return;
      const t = list[i];
      const m = matchTrack(t);
      if (!m) continue;
      try {
        const f = await m.getFile();
        const info = await parseAudioMeta(f, false);
        if (token !== enrichToken) return;
        // end_time из БД - то, что реально играл плеер; теги только заполняют пропуски.
        if (info.durMs && !t.dur) {
          t.realDur = info.durMs;
          changed++;
        }
        if (info.tags && Object.keys(info.tags).length) {
          t.tags = info.tags;
          const tagYear = yearFromTags(info.tags);
          if (tagYear && tagYear !== t.tagYear) {
            t.tagYear = tagYear;
            changed++;
          }
        }
      } catch (e) { /* отдельный файл может не читаться - пропускаем */ }
      en.done = done;
      if (done - lastHeader >= 150) {
        lastHeader = done;
        appHooks.renderHeader();
      }
    }
  }

  await Promise.all(Array.from({ length: CONC }, worker));
  if (token !== enrichToken) return;
  en.done = list.length;
  en.changed = changed;
  en.running = false;

  if (changed) rebuildLiveFromReal();
  collectGenres();
  buildViews();
  appHooks.renderAll();
}

export function rebuildLiveFromReal() {
  const old = state.library.stats;
  if (!old) return;
  const meta = new Map();
  for (const t of old.tracks) {
    meta.set(t.path, {
      tags: t.tags,
      realDur: t.realDur,
      tagYear: t.tagYear || yearFromTags(t.tags),
    });
  }
  const rows = old.tracks.map(t => {
    const dur = t.dur || t.realDur;
    return [t.path, t.title, null, t.plays, 0, dur != null ? dur : -1];
  });
  const stats = aggregate(rows, AGG_COLS, { yearByPath: yearOverridesFromTracks(old.tracks) });
  for (const nt of stats.tracks) {
    const o = meta.get(nt.path);
    if (!o) continue;
    if (o.tags) nt.tags = o.tags;
    if (o.realDur) nt.realDur = o.realDur;
    if (o.tagYear) nt.tagYear = o.tagYear;
  }
  state.library.stats = stats;
}

export function collectGenres() {
  if (!state.library.stats) return;
  const g = new Map();
  for (const t of state.library.stats.tracks) {
    const raw = t.tags && (t.tags.GENRE || t.tags.STYLE || t.tags.TCON);
    if (!raw) continue;
    for (const nm of normGenre(raw)) {
      let G = g.get(nm);
      if (!G) { G = { name: nm, plays: 0, ms: 0, tracks: 0 }; g.set(nm, G); }
      G.plays += t.plays; G.ms += t.ms; G.tracks++;
    }
  }
  state.genres = [...g.values()].sort((a, b) => b.ms - a.ms).slice(0, 12);
}

export { capWords };
