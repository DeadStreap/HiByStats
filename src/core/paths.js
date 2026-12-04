/* Path helpers shared by core and UI. No DOM access. */

export const LOOSE_ALBUM = '(синглы и loose-файлы)';

export function cleanStr(s) {
  if (typeof s !== 'string') return '';
  let out = '';
  for (const ch of s) {
    const c = ch.charCodeAt(0);
    if (c < 32 || c === 127) continue;            // control chars (incl. NUL padding)
    if (c >= 0x200B && c <= 0x200F) continue;     // zero-width & direction marks
    if (c === 0xFEFF) continue;                   // BOM
    if (c === 0x00A0) { out += ' '; continue; }   // NBSP -> normal space
    out += ch;
  }
  try { out = out.normalize('NFC'); } catch (e) {}
  return out.trim();
}

export function normPath(raw) {
  let p = cleanStr(raw).replace(/[\\/]+/g, '/');
  const ci = p.indexOf(':');
  if (ci >= 0 && /^[a-zA-Z]$/.test(p[ci - 1])) p = p.slice(ci + 1);
  return p.replace(/^\/+|\/+$/g, '');
}

export function fallbackTitle(path) {
  const f = String(path).split('/').pop() || '';
  let t = f.replace(/\.[a-z0-9]+$/i, '');
  t = t.replace(/^\(?\d{1,3}\)?\s*[-\u2013\u2014.)]\s*/, '');
  t = t.replace(/^\d{1,3}[.\s]+/, '');
  return t || f;
}

export function partsDepth(path) {
  return String(path).split('/').length - 1;
}

/* Stable key for matching: NFC + no control chars + lowercase + forward slashes, drive letter stripped. */
export function normKey(p) {
  return normPath(p).toLowerCase();
}
