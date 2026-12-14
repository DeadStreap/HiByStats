import { state } from '../../state/store.js';
import { curStats } from '../../state/views.js';
import { $ } from '../dom.js';
import { tbl, sortArrByKey, minibarTd, wireSort, filterBar, wireFilter, searchKey, linkArtist, linkAlbum } from '../components.js';
import { fmtHours, fmtNum, stripAlbumYear } from '../../core/format.js';
import { scheduleCovers } from '../../services/player/covers.js';

export function renderAlbumsTab() {
  const st = curStats();
  if (!st) return;
  const s = state.sort.albums;
  const arr = sortArrByKey(st.albums, s.key, s.dir).slice(0, 60);
  const maxMs = st.albums[0] ? st.albums[0].ms : 1;
  const cols = [
    { t: 'Альбом', w: 24, s: 'album' },
    { t: 'Исполнитель', w: 17, s: 'artist' },
    { t: 'Год', w: 7, s: 'year' },
    { t: 'Часы', w: 12, s: 'ms' },
    { t: 'Прослуш.', w: 12, s: 'plays' },
    { t: 'Треки', w: 7, s: 'tracks' },
    { t: '', w: 21 },
  ];
  const rows = arr.map(al => '<tr data-search="' + searchKey([stripAlbumYear(al.album), al.artist, al.year]) + '">' +
    '<td><div class="cell-main">' + linkAlbum(al.artist, al.album, stripAlbumYear(al.album)) + '</div></td>' +
    '<td>' + linkArtist(al.artist) + '</td>' +
    '<td>' + (al.year || '-') + '</td>' +
    '<td>' + fmtHours(al.ms) + '</td>' +
    '<td>' + fmtNum(al.plays) + '</td>' +
    '<td>' + al.tracks + '</td>' +
    minibarTd(al.ms / (maxMs || 1)) + '</tr>');
  $('#tab-albums').innerHTML = filterBar('albums', 'Фильтр по альбому, исполнителю или году', state.filters.albums) +
    tbl('albums', cols, rows) +
    '<p class="mut" style="margin-top:10px">Год берётся из тегов файла (DATE / YEAR), а если их нет - из названия папки альбома, например «(2023) - ANEMONE». Сортировка - кликом по заголовку.</p>';
  wireSort('albums', renderAlbumsTab);
  wireFilter('albums');
  scheduleCovers();
}
