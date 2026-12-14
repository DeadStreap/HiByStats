import comparisons from '../data/comparisons.json' with { type: 'json' };

/* Two comparisons from the band that matches the total listening time. */
export function comparisonFor(totalMs) {
  const hours = Math.max(0, Number(totalMs) || 0) / 3600000;
  const bands = comparisons.bands;
  const band = bands.find(b => hours < b.maxHours) || bands[bands.length - 1];
  let pool = band.items.filter(item => item.hours <= hours);
  let start = pool.length ? Math.floor(hours * 60) % pool.length : 0;
  if (new Set(pool.map(item => item.kind)).size < 2) {
    pool = [...band.items].sort((a, b) => a.hours - b.hours);
    start = 0;
  }
  const first = pool[start];
  const second = pool.find((item, i) => i !== start && item.kind !== first.kind) ||
    pool.find((item, i) => i !== start) || first;
  const count = item => Math.max(1, Math.round(hours / item.hours));
  return [first, second].map(item => ({ ...item, count: count(item) }));
}
