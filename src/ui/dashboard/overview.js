import { state } from '../../state/store.js';
import { curStats, curView, baseSnap } from '../../state/views.js';
import { $, esc, icon } from '../dom.js';
import { card, deltaVsBase, rec, hbarRow } from '../components.js';
import { fmtHours, fmtNum, fmtDur, fmtDate, plural, capWords } from '../../core/format.js';
import { getCachedStats } from '../../services/snapshots/cache.js';
import { setTipDismissed } from '../../services/settings.js';

export function renderOverview() {
  const st = curStats();
  if (!st) return;
  const t = st.totals;
  const view = curView();
  const base = baseSnap();
  const baseStats = base ? getCachedStats(base.id) : null;
  const was = (baseStats && view.kind === 'full') ? baseStats.totals : null;
  let html = '';

  if (view.kind === 'period') {
    html += '<div class="cmp-note"><b>Режим периода.</b> Показаны только прослушивания после снимка «' + esc(view.per.base.label) +
      '» (' + fmtDate(view.per.base.date) + ') - общие цифры плеера минус сохранённые. Полная статистика доступна в селекторе сверху.</div>';
  } else if (view.kind === 'snap') {
    html += '<div class="cmp-note"><b>Смотрится снимок</b> «' + esc(view.label) + '» - сохранённое состояние на его дату.</div>';
  } else if (base) {
    html += '<div class="cmp-note">Сравнения с прошлым годом - на вкладке <b>«Сравнение»</b>. Чтобы зафиксировать текущие цифры, сохрани снимок на вкладке «Снимки».</div>';
  } else if (!state.settings.tipDismissed) {
    html += '<div class="cmp-note" id="snapshot-tip">Совет: сохрани <b>снимок</b> сегодняшней статистики (вкладка «Снимки») - через год сайт вычтет его из общих цифр и покажет, что было прослушано чисто за этот год.' +
      '<button class="tip-close" id="tip-close" title="Скрыть совет" aria-label="Скрыть совет">' + icon('close') + '</button></div>';
  }

  html += '<div class="cards">' +
    card(fmtHours(t.ms), 'музыки', deltaVsBase(t.ms, was && was.ms, 'ms')) +
    card(fmtNum(t.plays), 'прослушиваний', deltaVsBase(t.plays, was && was.plays, 'n')) +
    card(fmtNum(t.tracks), 'треков', deltaVsBase(t.tracks, was && was.tracks, 'n')) +
    card(fmtNum(t.artists), 'исполнителей', deltaVsBase(t.artists, was && was.artists, 'n')) +
    card(fmtNum(t.albums), 'альбомов', deltaVsBase(t.albums, was && was.albums, 'n')) +
    card(Math.round(t.repeatShare * 100) + '%', 'треков слушались повторно') +
    '</div>';

  html += '<h3>Концентрация слушания</h3><div class="records">' +
    rec('Исполнитель №1 - ' + esc(st.artists[0] ? st.artists[0].artist : '-'), Math.round(t.topShare * 100) + '% всего времени · ' + (st.artists[0] ? fmtHours(st.artists[0].ms) : '')) +
    rec('Топ-10 треков', Math.round(t.top10Share * 100) + '% всех прослушиваний - «' + (t.mostRepeated ? esc(t.mostRepeated.title) : '-') + '» впереди') +
    rec('Топ-5 исполнителей', Math.round(t.top5ArtistShare * 100) + '% времени прослушивания') +
    rec('Средняя длина одного прослушивания', fmtDur(t.avgListenMs) + ' - столько в среднем играет трек за один раз') +
    '</div>';

  if (t.buckets) {
    const maxB = Math.max(...t.buckets.map(b => b.n), 1);
    html += '<h3>Глубина ротации - сколько раз ты возвращался к трекам</h3><div>' +
      t.buckets.map(b => hbarRow(b.label, fmtNum(b.n) + ' ' + plural(b.n, 'трек', 'трека', 'треков'), b.n / maxB)).join('') + '</div>';
  }

  if (state.genres && state.genres.length >= 2 && view.kind === 'full') {
    html += '<h3>Жанры</h3><div class="chips">' + state.genres.slice(0, 10).map(g =>
      '<div class="gchip"><b>' + esc(capWords(g.name)) + '</b><span>' + fmtHours(g.ms) + ' · ' + fmtNum(g.plays) + ' просл.</span></div>').join('') + '</div>';
  }

  if (st.decades.length) {
    const maxDec = Math.max(...st.decades.map(d => d.ms));
    html += '<h3>Эпохи релизов</h3><div>' + st.decades.map(d => hbarRow(d.decade, fmtHours(d.ms), d.ms / maxDec)).join('') + '</div>';
  }

  html += '<h3>Рекорды</h3><div class="records">' +
    rec('Самый длинный трек', t.longest ? '«' + esc(t.longest.title) + '» - ' + fmtDur(t.longest.dur) + ' (' + esc(t.longest.artist) + ')' : '-') +
    rec('Самый старый релиз', t.oldest ? t.oldest.year + ' - «' + esc(t.oldest.title) + '» (' + esc(t.oldest.artist) + ')' : '-') +
    rec('Самый повторяемый трек', t.mostRepeated ? '«' + esc(t.mostRepeated.title) + '» - ' + t.mostRepeated.plays + '× (' + esc(t.mostRepeated.artist) + ')' : '-') +
    rec('Исполнители с одним треком', fmtNum(t.oneHitArtists.length) + ' ' + plural(t.oneHitArtists.length, 'исполнитель', 'исполнителя', 'исполнителей') + (t.oneHitArtists.length ? ' - например, ' + esc(t.oneHitArtists[0].artist) : '')) +
    rec('Глубокие погружения', fmtNum(t.deepArtists.length) + ' ' + plural(t.deepArtists.length, 'исполнитель с 10+ треками', 'исполнителя с 10+ треками', 'исполнителей с 10+ треками') + (t.deepArtists.length ? ' - лидер: ' + esc(t.deepArtists[0].artist) + ' (' + t.deepArtists[0].tracks + ')' : '')) +
    rec('Средний охват альбома', t.albums ? Math.round(st.albums.reduce((s, a) => s + a.tracks, 0) / t.albums) + ' треков на альбом в ротации' : '-') +
    '</div>';

  html += '<h3>Характер слушания</h3><div class="persona">' + st.persona.map(p => '<div class="p">' + esc(p) + '</div>').join('') + '</div>';

  $('#tab-overview').innerHTML = html;

  const close = $('#tip-close');
  if (close) {
    close.onclick = () => {
      setTipDismissed();
      renderOverview();
    };
  }
}
