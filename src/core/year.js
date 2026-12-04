/* Release year helpers: tag first, folder name as a fallback. */

const TAG_KEYS = [
  'DATE', 'YEAR', 'TDRC', 'TYER', 'RELEASEDATE', '©DAY',
  'TDOR', 'TORY', 'ORIGINALDATE', 'ORIGINALYEAR',
];

export function yearFromValue(value) {
  const m = String(value == null ? '' : value).match(/(19|20)\d{2}/);
  return m ? parseInt(m[0], 10) : null;
}

export function yearFromAlbumName(name) {
  return yearFromValue(name);
}

export function yearFromTags(tags) {
  if (!tags || typeof tags !== 'object') return null;
  const norm = {};
  for (const [k, v] of Object.entries(tags)) norm[String(k).toUpperCase()] = v;
  for (const key of TAG_KEYS) {
    const y = yearFromValue(norm[key]);
    if (y) return y;
  }
  return null;
}

/* Map normalized track path -> year read from file tags. */
export function yearOverridesFromTracks(tracks) {
  const map = new Map();
  for (const t of (tracks || [])) {
    if (!t || !t.path) continue;
    const y = t.tagYear || yearFromTags(t.tags);
    if (y) map.set(t.path, y);
  }
  return map;
}
