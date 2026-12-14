import { state } from '../state/store.js';
import { esc, $, $$, debounce, covHolder } from './dom.js';
import { fmtHours, fmtNum, plural } from '../core/format.js';

export function hbarRow(label, valueText, frac) {
  return '<div class="hbar"><div class="lb">' + esc(label) + '</div>' +
    '<div class="tr"><div class="fill" style="width:' + Math.max(2, Math.round((frac || 0) * 100)) + '%"></div></div>' +
    '<div class="vl">' + valueText + '</div></div>';
}

export function card(v, label, deltaHtml) {
  return '<div class="card"><div class="v">' + v + '</div>' +
    '<div class="card-foot">' + (deltaHtml || '') + '<div class="l">' + label + '</div></div></div>';
}

export function deltaVsBase(cur, was, kind) {
  if (was == null) return '';
  const d = cur - was;
  if (Math.abs(d) < (kind === 'ms' ? 60000 : 0.5)) return '';
  const cls = d > 0 ? 'up' : 'down';
  const sign = d > 0 ? '+' : '-';
  const val = kind === 'ms' ? fmtHours(Math.abs(d)) : fmtNum(Math.abs(Math.round(d)));
  return '<span class="delta ' + cls + '">' + sign + val + ' за период</span>';
}

export function rec(label, value, track) {
  return '<div class="rec">' +
    (track ? covHolder(track.path, track.title || track.artist, 'cov sm') : '') +
    '<div class="rec-body"><div class="l">' + label + '</div><div class="v">' + value + '</div></div></div>';
}

export function linkArtist(name) {
  return '<button type="button" class="link" data-artist-link="' + esc(name) + '">' + esc(name) + '</button>';
}

export function linkAlbum(artist, album, label) {
  return '<button type="button" class="link" data-artist-link="' + esc(artist) +
    '" data-album-link="' + esc(album) + '">' + esc(label == null ? album : label) + '</button>';
}

export function rankRow(n, titleHtml, rightText, frac, holderHtml) {
  return '<div class="rank">' +
    '<div class="rank-n">' + n + '</div>' + (holderHtml || '') +
    '<div class="rank-main">' + titleHtml + '<div class="minibar"><i style="width:' + Math.max(2, Math.round(frac * 100)) + '%"></i></div></div>' +
    '<div class="rank-right">' + rightText + '</div></div>';
}

export function numcard(v, label) {
  return '<div class="numcard"><div class="v">' + v + '</div><div class="l">' + label + '</div></div>';
}

export function sortArrByKey(arr, key, dir) {
  return [...arr].sort((a, b) => {
    let va = a[key], vb = b[key];
    let cmp;
    if (key === 'title' || key === 'artist' || key === 'album') {
      va = String(va || '').toLowerCase();
      vb = String(vb || '').toLowerCase();
      cmp = va.localeCompare(vb, 'ru');
    } else {
      cmp = (Number(va) || 0) - (Number(vb) || 0);
    }
    return dir < 0 ? -cmp : cmp;
  });
}

export function thHtml(col, tableId) {
  const sconf = state.sort[tableId];
  const arrow = (sconf && col.s && sconf.key === col.s)
    ? '<span class="arr">' + (sconf.dir > 0 ? '↑' : '↓') + '</span>'
    : '';
  return '<th' + (col.s && sconf ? ' class="sortable" data-sort="' + col.s + '"' : '') +
    (col.w ? ' style="width:' + col.w + '%"' : '') + '>' + col.t + arrow + '</th>';
}

export function tbl(tableId, cols, bodyRows) {
  const head = '<thead><tr>' + cols.map(c => thHtml(c, tableId)).join('') + '</tr></thead>';
  const width = cols.reduce((s, c) => s + (c.w || 10), 0) * 7.4;
  return '<div class="tbl-wrap" data-table="' + tableId + '"><table class="tbl" style="min-width:' + width + 'px">' +
    head + '<tbody>' + bodyRows.join('') + '</tbody></table></div>';
}

export function wireSort(tableId, rerender) {
  if (!state.sort[tableId]) return;
  $$('[data-table="' + tableId + '"] th.sortable').forEach(th => {
    th.onclick = () => {
      const k = th.dataset.sort;
      const cur = state.sort[tableId];
      if (cur.key === k) cur.dir = -cur.dir;
      else { cur.key = k; cur.dir = -1; }
      rerender();
    };
  });
}

export function minibarTd(frac) {
  return '<td class="bar-td"><div class="minibar"><i style="width:' + Math.max(2, Math.round(frac * 100)) + '%"></i></div></td>';
}

export function filterBar(tableId, placeholder, value) {
  return '<div class="tbl-tools">' +
    '<input type="text" id="filter-' + tableId + '" placeholder="' + esc(placeholder) + '" value="' + esc(value || '') + '" autocomplete="off" spellcheck="false">' +
    '<span class="found" id="found-' + tableId + '"></span>' +
    '<button type="button" class="clear-filter" id="clear-' + tableId + '" style="display:none">Сбросить</button>' +
    '</div>';
}

export function wireFilter(tableId) {
  const input = $('#filter-' + tableId);
  const clear = $('#clear-' + tableId);
  if (!input) return;
  const apply = () => {
    const q = input.value.trim().toLowerCase();
    if (state.filters && Object.prototype.hasOwnProperty.call(state.filters, tableId)) {
      state.filters[tableId] = input.value;
    }
    let shown = 0;
    $$('[data-table="' + tableId + '"] tbody tr').forEach(tr => {
      const hay = (tr.dataset.search || '').toLowerCase();
      const ok = !q || hay.includes(q);
      tr.hidden = !ok;
      if (ok) shown++;
    });
    const found = $('#found-' + tableId);
    if (found) found.textContent = q ? 'найдено: ' + fmtNum(shown) : '';
    if (clear) clear.style.display = q ? '' : 'none';
  };
  const debounced = debounce(apply, 90);
  input.oninput = debounced;
  input.onkeydown = (e) => { if (e.key === 'Escape') { input.value = ''; apply(); } };
  if (clear) clear.onclick = () => { input.value = ''; apply(); input.focus(); };
  apply();
}

export function searchKey(parts) {
  return esc(parts.filter(Boolean).join(' ').toLowerCase());
}

export { plural };
