import { state } from '../../state/store.js';
import { curStats } from '../../state/views.js';
import { $ } from '../dom.js';
import { tbl, sortArrByKey, hbarRow, wireSort, linkArtist, linkAlbum } from '../components.js';
import { fmtHours, fmtNum, stripAlbumYear } from '../../core/format.js';

function yearList(st) {
  const m = new Map();
  for (const al of st.albums) {
    if (!al.year) continue;
    const Y = m.get(al.year) || { year: al.year, ms: 0, plays: 0, albums: 0 };
    Y.ms += al.ms; Y.plays += al.plays; Y.albums++;
    m.set(al.year, Y);
  }
  return [...m.values()].sort((a, b) => a.year - b.year);
}

export function renderYearsTab() {
  const st = curStats();
  if (!st) return;
  const years = yearList(st);
  const maxMs = Math.max(...years.map(y => y.ms), 1);
  let html = '';
  if (st.decades.length) {
    const maxDec = Math.max(...st.decades.map(d => d.ms));
    html += '<h3>По десятилетиям релизов</h3><div>' + st.decades.map(d => hbarRow(d.decade, fmtHours(d.ms), d.ms / maxDec)).join('') + '</div>';
  }
  if (years.length) {
    html += '<h3>Слушание по годам релиза</h3><div>' + years.map(y => hbarRow(String(y.year), fmtHours(y.ms), y.ms / maxMs)).join('') + '</div>';
    const cols = [
      { t: 'Год релиза', w: 16, s: 'year' },
      { t: 'Альбомов', w: 16, s: 'albums' },
      { t: 'Часы', w: 34, s: 'ms' },
      { t: 'Прослуш.', w: 34, s: 'plays' },
    ];
    const sorted = sortArrByKey(years, state.sort.years.key, state.sort.years.dir);
    const rows = sorted.map(y => '<tr>' +
      '<td>' + y.year + '</td>' +
      '<td>' + fmtNum(y.albums) + '</td>' +
      '<td>' + fmtHours(y.ms) + '</td>' +
      '<td>' + fmtNum(y.plays) + '</td></tr>');
    html += '<h3>Годы в цифрах</h3>' + tbl('years', cols, rows);
  } else {
    html += '<p class="mut">Годы релизов не распознаются - в тегах файлов и названиях папок альбомов нет (ГГГГ).</p>';
  }
  html += '<h3>Альбомы по годам релиза</h3>';
  const acols = [
    { t: 'Год', w: 9, s: 'year' },
    { t: 'Альбом', w: 30, s: 'album' },
    { t: 'Исполнитель', w: 22, s: 'artist' },
    { t: 'Часы', w: 13, s: 'ms' },
    { t: 'Прослуш.', w: 12, s: 'plays' },
    { t: 'Треки', w: 8, s: 'tracks' },
  ];
  const albumRows = sortArrByKey(st.albums.filter(a => a.year), state.sort.yearsA.key, state.sort.yearsA.dir)
    .slice(0, 80)
    .map(al => '<tr>' +
      '<td>' + al.year + '</td>' +
      '<td>' + linkAlbum(al.artist, al.album, stripAlbumYear(al.album)) + '</td>' +
      '<td>' + linkArtist(al.artist) + '</td>' +
      '<td>' + fmtHours(al.ms) + '</td>' +
      '<td>' + fmtNum(al.plays) + '</td>' +
      '<td>' + al.tracks + '</td></tr>');
  html += tbl('yearsA', acols, albumRows);
  $('#tab-years').innerHTML = html;
  wireSort('years', renderYearsTab);
  wireSort('yearsA', renderYearsTab);
}
