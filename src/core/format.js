/* Formatting helpers. Visible copy uses a plain hyphen, not em/en dashes. */

export function fmtHours(ms) {
  if (!ms || ms <= 0) return '0 мин';
  let h = Math.floor(ms / 3600000);
  let m = Math.round((ms % 3600000) / 60000);
  if (m >= 60) { h += 1; m = 0; }
  if (h >= 1) return h + ' ч ' + m + ' мин';
  return Math.max(1, Math.round(ms / 60000)) + ' мин';
}

export function fmtDur(ms) {
  if (!ms || ms <= 0) return '-';
  const s = Math.round(ms / 1000);
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

export function fmtNum(n) {
  return new Intl.NumberFormat('ru-RU').format(n);
}

export function fmtDate(iso) {
  const d = new Date(iso);
  if (!iso || isNaN(d.getTime())) return 'дата неизвестна';
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function localDateISO(d = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

export function hueFromString(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) % 360;
  return h;
}

export function initials(name) {
  const w = String(name || '?').trim().split(/\s+/).slice(0, 2);
  return w.map(x => (x[0] || '').toUpperCase()).join('') || '?';
}

export function stripAlbumYear(album) {
  return String(album || '').replace(/^\(?\d{4}\)?\s*[-\u2013\u2014]?\s*/, '') || album || '';
}

export function plural(n, one, few, many) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 > 20)) return few;
  return many;
}

export function capWords(s) {
  return s.replace(/\b\p{L}/gu, c => c.toUpperCase());
}

export function normGenre(s) {
  return String(s || '').toLowerCase().replace(/[_;|]/g, ',').split(/[,/]/)
    .map(x => x.trim().replace(/\s+/g, ' ').replace(/-/g, ' '))
    .filter(x => x && x.length < 40);
}
