/* Period diff: current cumulative counts minus a snapshot. */

export function diffTracks(curTracks, baseTracks) {
  const base = new Map();
  for (const b of (baseTracks || [])) base.set(b.path, b);
  const rows = [];
  let newTracks = 0, curPlays = 0, basePlays = 0, diffPlays = 0;
  for (const b of (baseTracks || [])) basePlays += b.plays;
  for (const t of curTracks) {
    curPlays += t.plays;
    const b = base.get(t.path);
    const prev = b ? b.plays : 0;
    if (!b) newTracks++;
    const d = t.plays - prev;
    if (d > 0) {
      diffPlays += d;
      const dur = t.realDur || t.dur;
      rows.push([t.path, t.title || t.path.split('/').pop(), null, d, 0, dur != null ? dur : -1]);
    }
  }
  return {
    rows,
    newTracks,
    resetDetected: baseTracks && baseTracks.length > 0 && curPlays < basePlays,
    curPlays, basePlays, diffPlays,
  };
}
