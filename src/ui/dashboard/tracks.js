import { state } from '../../state/store.js';
import { curStats } from '../../state/views.js';
import { $, esc, covHolder, playBtnHtml } from '../dom.js';
import { tbl, sortArrByKey, minibarTd, wireSort, filterBar, wireFilter, searchKey, linkArtist } from '../components.js';
import { fmtHours, fmtDur } from '../../core/format.js';
import { registerQueue } from '../../services/player/audio.js';
import { scheduleCovers } from '../../services/player/covers.js';

export function renderTracksTab() {
  const st = curStats();
  if (!st) return;
  const s = state.sort.tracks;
  const arr = sortArrByKey(st.tracks, s.key, s.dir);
  const list = arr.slice(0, 300);
  const canPlay = state.player.files.size > 0;
  if (canPlay) registerQueue('tracks', list);
  const maxPlays = st.tracksByPlays[0] ? st.tracksByPlays[0].plays : 1;
  const cols = [
    { t: 'Трек', w: 27, s: 'title' },
    { t: 'Исполнитель', w: 16, s: 'artist' },
    { t: 'Повторы', w: 10, s: 'plays' },
    { t: 'Длина', w: 8, s: 'dur' },
    { t: 'Суммарно', w: 13, s: 'ms' },
    { t: '', w: 14 },
  ];
  const rows = list.map((tr, i) => '<tr data-search="' + searchKey([tr.title, tr.artist, tr.album]) + '">' +
    '<td><div class="cell-main">' + covHolder(tr.path, tr.title, 'cov sm') +
    '<span class="tt">' + esc(tr.title) + '</span>' +
    (canPlay ? '<span class="play-holder">' + playBtnHtml('tracks', i, tr.path) + '</span>' : '') +
    '</div></td>' +
    '<td>' + linkArtist(tr.artist) + '</td>' +
    '<td>' + tr.plays + '×</td>' +
    '<td>' + fmtDur(tr.dur || tr.realDur) + '</td>' +
    '<td>' + fmtHours(tr.ms) + '</td>' +
    minibarTd(tr.plays / (maxPlays || 1)) + '</tr>');
  $('#tab-tracks').innerHTML = filterBar('tracks', 'Фильтр по треку, исполнителю или альбому', state.filters.tracks) +
    tbl('tracks', cols, rows) +
    '<p class="mut" style="margin-top:10px">Показаны первые 300 треков из ' + new Intl.NumberFormat('ru-RU').format(st.tracks.length) + '. «Повторы» - сколько раз трек включался. Длина - из тегов FLAC/MP3, если плеер подключён. Кнопка воспроизведения запускает трек прямо в браузере.</p>';
  wireSort('tracks', renderTracksTab);
  wireFilter('tracks');
  scheduleCovers();
}
