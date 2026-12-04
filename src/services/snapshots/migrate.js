import { statsFromRows, summaryFromStats } from '../../core/snapshot.js';
import { saveIdbSnapshot } from './idb-store.js';

const LEGACY_KEY = 'hiby_snapshots_v1';

export async function migrateLegacySnapshots() {
  let raw = null;
  try { raw = localStorage.getItem(LEGACY_KEY); } catch (e) { return 0; }
  if (!raw) return 0;
  let arr = null;
  try { arr = JSON.parse(raw); } catch (e) { return 0; }
  if (!Array.isArray(arr)) return 0;

  let saved = 0;
  let failed = 0;
  for (const s of arr) {
    if (!s || !Array.isArray(s.rows)) continue;
    try {
      const rows = s.rows.map(r => [String(r[0]), String(r[1]), +r[2] || 0, +r[3] || 0]);
      const stats = statsFromRows(rows);
      const auto = !!s.auto;
      const id = auto ? 'auto' : 'legacy:' + (s.id || Date.now());
      const meta = {
        id,
        label: s.label || (auto ? 'Автоснимок (перенос)' : 'Снимок (перенос)'),
        date: s.date || new Date().toISOString(),
        createdAt: s.date || new Date().toISOString(),
        source: 'legacy',
        summary: summaryFromStats(stats),
        auto,
      };
      const ok = await saveIdbSnapshot({ meta, rows });
      if (ok) saved++; else failed++;
    } catch (e) {
      failed++;
    }
  }
  if (saved > 0 && failed === 0) {
    try { localStorage.removeItem(LEGACY_KEY); } catch (e) {}
  }
  return saved;
}
