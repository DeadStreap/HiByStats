const cache = new Map();

export function getCachedStats(id) {
  return cache.get(id) || null;
}

export function setCachedStats(id, stats) {
  if (id && stats) cache.set(id, stats);
  return stats;
}

export function clearCachedStats(id) {
  cache.delete(id);
}

export function clearAllStats() {
  cache.clear();
}
