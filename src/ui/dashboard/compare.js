import { state } from '../../state/store.js';
import { compareData } from '../../state/views.js';
import { $, esc, covHolder } from '../dom.js';
import { card, tbl, minibarTd, rankRow, linkArtist, linkAlbum } from '../components.js';
import { fmtHours, fmtNum, fmtDate, stripAlbumYear } from '../../core/format.js';
import { setBaseSnapshot } from '../../services/snapshots/repository.js';
import { appHooks } from '../../app/hooks.js';

export function renderCompareTab() {
  const pane = $('#tab-compare');
  if (!pane) return;
  const c = compareData();
  const snaps = state.snapshots.filter(s => !s.auto);
  if (!c) {
    let html = '<div class="cmp-note">Сравнение появится, когда будет сохранён хотя бы один снимок. Сохрани его сейчас на вкладке <b>«Снимки»</b> - а через год подключи плеер снова: сайт вычтет старые цифры и покажет чистую статистику периода.</div>';
    if (snaps.length) {
      html += baseSelectHtml();
      html += '<div class="warnbox">Снимок выбран, но его данные ещё не загружены. Нажми «Сравнить с ним» на вкладке «Снимки» или выбери снимок в списке выше.</div>';
    } else {
      html += '<button class="btn btn-primary" data-open-tab="snaps">Перейти к снимкам</button>';
    }
    pane.innerHTML = html;
    wireBaseSelect();
    return;
  }

  const { base, live, bs, diff, period, deltas, newArtists, newArtistsCount, topTracks, albumsPeriod } = c;
  const grow = deltas.slice(0, 15);
  const maxGrow = Math.max(...grow.map(d => d.ms - d.was), 1);
  const baseSet = new Set(bs.tracks.map(x => x.path));
  const brandNew = live.tracks.filter(x => !baseSet.has(x.path)).sort((a, b) => b.plays - a.plays).slice(0, 10);

  let html = '<div class="cmp-note">База сравнения: <b>«' + esc(base.label) + '»</b> от ' + fmtDate(base.date).replace(/\.$/, '') +
    '. На момент снимка: ' + fmtHours(bs.totals.ms) + ' музыки и ' + fmtNum(bs.totals.plays) + ' прослушиваний. ' +
    'Сейчас на плеере: ' + fmtHours(live.totals.ms) + ' и ' + fmtNum(live.totals.plays) + '.' +
    (diff.resetDetected ? '<br><b style="color:var(--orange)">Внимание: текущие цифры меньше сохранённых - похоже, счётчики плеера обнулялись. Дельта ниже может быть неточной.</b>' : '') +
    '</div>';

  html += baseSelectHtml();

  html += '<div class="cards">' +
    card(fmtHours(period.totals.ms), 'прослушано за период', '') +
    card(fmtNum(period.totals.plays), 'прослушиваний за период', '') +
    card(fmtNum(diff.newTracks), 'совершенно новых треков', '') +
    card(fmtNum(newArtistsCount), 'новых исполнителей', '') +
    '</div>';

  html += '<h3>Рост по исполнителям</h3>' + tbl('cmp', [
    { t: 'Исполнитель', w: 30 },
    { t: 'Было', w: 13 },
    { t: 'Стало', w: 13 },
    { t: 'Рост', w: 14 },
    { t: '', w: 30 },
  ], grow.map(d => '<tr>' +
    '<td><div class="cell-main">' + linkArtist(d.artist) + (d.newArtist ? '<span class="chip ok">новый</span>' : '') + '</div></td>' +
    '<td>' + fmtHours(d.was) + '</td>' +
    '<td>' + fmtHours(d.ms) + '</td>' +
    '<td>' + (d.ms - d.was > 0 ? '+' : '') + fmtHours(d.ms - d.was) + '</td>' +
    minibarTd((d.ms - d.was) / (maxGrow || 1)) + '</tr>'));

  if (newArtists.length) {
    html += '<h3>Новички периода</h3><div style="margin-top:6px">' + newArtists.slice(0, 6).map((d, i) => rankRow(
      i + 1, linkArtist(d.artist), fmtHours(d.ms), 1, covHolder('', d.artist, 'cov')
    )).join('') + '</div>';
  }

  html += '<h3>Топ треков периода</h3>' + tbl('cmpT', [
    { t: 'Трек', w: 34 },
    { t: 'Исполнитель', w: 22 },
    { t: 'Прослуш.', w: 14 },
    { t: 'Часы', w: 14 },
  ], topTracks.map(tr => '<tr>' +
    '<td>' + esc(tr.title) + '</td><td>' + linkArtist(tr.artist) + '</td><td>' + tr.plays + '×</td><td>' + fmtHours(tr.ms) + '</td></tr>'));

  if (albumsPeriod.length) {
    html += '<h3>Топ альбомов периода</h3>' + tbl('cmpA', [
      { t: 'Альбом', w: 32 },
      { t: 'Исполнитель', w: 22 },
      { t: 'Часы', w: 13 },
      { t: 'Прослуш.', w: 13 },
    ], albumsPeriod.map(al => '<tr>' +
      '<td>' + linkAlbum(al.artist, al.album, stripAlbumYear(al.album)) + '</td><td>' + linkArtist(al.artist) + '</td><td>' + fmtHours(al.ms) + '</td><td>' + fmtNum(al.plays) + '</td></tr>'));
  }

  if (brandNew.length) {
    html += '<h3>Совершенно новые треки (в снимке их не было)</h3>' + tbl('cmpN', [
      { t: 'Трек', w: 34 },
      { t: 'Исполнитель', w: 22 },
      { t: 'Прослуш.', w: 14 },
    ], brandNew.map(tr => '<tr><td>' + esc(tr.title) + '</td><td>' + linkArtist(tr.artist) + '</td><td>' + tr.plays + '×</td></tr>'));
  }

  pane.innerHTML = html;
  wireBaseSelect();
}

function baseSelectHtml() {
  const snaps = state.snapshots.filter(s => !s.auto);
  if (!snaps.length) return '';
  return '<div class="snap-card" style="margin:0 0 18px"><div class="info"><div class="t">Сравнивать с</div>' +
    '<div class="s">Менять базу сравнения для вкладки и слайдов периода</div></div>' +
    '<select id="base-select">' + snaps.map(s =>
      '<option value="' + esc(s.id) + '"' + (s.id === state.baseId ? ' selected' : '') + '>' +
      esc(s.label + ' · ' + (s.date ? s.date.slice(0, 10) : '')) + '</option>').join('') + '</select></div>';
}

function wireBaseSelect() {
  const sel = $('#base-select');
  if (!sel) return;
  sel.onchange = async () => {
    sel.disabled = true;
    try {
      await setBaseSnapshot(sel.value);
      appHooks.renderAll();
    } finally {
      sel.disabled = false;
    }
  };
}
