import { state } from '../../state/store.js';
import { curStats } from '../../state/views.js';
import { $, $$, esc, covHolder, debounce, playBtnHtml } from '../dom.js';
import { tbl, sortArrByKey, minibarTd, wireSort, filterBar, wireFilter, searchKey, linkArtist, linkAlbum } from '../components.js';
import { fmtHours, fmtNum, fmtDur, plural, stripAlbumYear } from '../../core/format.js';
import { buildAllArtists, buildArtistCatalog } from '../../core/catalog.js';
import { LOOSE_ALBUM } from '../../core/paths.js';
import { scheduleCovers } from '../../services/player/covers.js';
import { registerQueue } from '../../services/player/audio.js';
import { appHooks } from '../../app/hooks.js';

function page() {
  if (!state.artistPage) state.artistPage = { artist: '', album: '', mode: 'grid' };
  return state.artistPage;
}

export function openArtist(artist, album) {
  const p = page();
  p.artist = artist || '';
  p.album = album || '';
  appHooks.openTab('artists');
  renderArtistsTab();
  scrollDashTop();
}

function scrollDashTop() {
  if (typeof window !== 'undefined' && window.scrollTo) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

function albumLabel(name) {
  return name === LOOSE_ALBUM ? 'Синглы и loose-файлы' : stripAlbumYear(name);
}

function playBtn(queue, i, path) {
  return '<span class="play-holder">' + playBtnHtml(queue, i, path) + '</span>';
}

export function renderArtistsTab() {
  const st = curStats();
  const pane = $('#tab-artists');
  if (!pane) return;
  if (!st) {
    pane.innerHTML = '';
    return;
  }

  const p = page();
  if (p.artist) {
    const catalog = buildArtistCatalog(st, p.artist, state.player.files);
    if (!catalog.listenedCount && !catalog.unlistenedCount) {
      p.artist = '';
      p.album = '';
      renderArtistGrid(pane, st);
      return;
    }
    if (p.album) {
      const album = catalog.albums.find(a => a.album === p.album);
      if (album) {
        renderAlbumDetail(pane, catalog, album);
        return;
      }
      p.album = '';
    }
    renderArtistDetail(pane, st, catalog);
    return;
  }

  renderArtistGrid(pane, st);
}

function renderArtistGrid(pane, st) {
  const p = page();
  if (p.mode === 'table') {
    renderArtistsTable(pane, st);
    return;
  }

  const all = buildAllArtists(st, state.player.files);
  const listened = all.filter(a => !a.unlistenedOnly).length;
  const q = state.filters.artists || '';
  const coverTracks = all.map(a => a.topTrack).filter(Boolean);
  const cards = all.map(a => {
    const search = esc([a.artist, a.topTrack && a.topTrack.title].filter(Boolean).join(' ').toLowerCase());
    const meta = a.plays > 0
      ? (a.ms > 0 ? fmtHours(a.ms) + ' · ' : '') + fmtNum(a.plays) + ' прослуш.'
      : (a.filesCount
        ? fmtNum(a.filesCount) + ' ' + plural(a.filesCount, 'трек', 'трека', 'треков')
        : 'нет прослушиваний');
    return '<button type="button" class="artist-card" data-artist-open="' + esc(a.artist) + '" data-search="' + search + '">' +
      '<span class="artist-card-cover">' + covHolder(a.topTrack ? a.topTrack.path : '', a.artist, 'artist-img') + '</span>' +
      '<span class="artist-name">' + esc(a.artist) + '</span>' +
      '<span class="artist-meta">' + meta + '</span>' +
      (a.unlistenedOnly ? '<span class="artist-meta dim">только каталог</span>' : '') +
      '</button>';
  }).join('');

  pane.innerHTML =
    '<div class="artists-head">' +
      '<div><div class="artists-title">Артисты</div>' +
      '<div class="mut">' + fmtNum(all.length) + ' ' + plural(all.length, 'артист', 'артиста', 'артистов') +
      ' · ' + fmtNum(listened) + ' с прослушиваниями' +
      (state.player.files.size ? ' · библиотека подключена' : ' · только статистика') + '</div></div>' +
      '<div class="artist-tools">' +
        '<input type="text" id="artist-search" placeholder="Найти артиста" value="' + esc(q) + '" autocomplete="off" spellcheck="false">' +
        '<div class="seg-toggle"><button type="button" class="on" data-artist-mode="grid">Сетка</button><button type="button" data-artist-mode="table">Таблица</button></div>' +
      '</div>' +
    '</div>' +
    '<div class="artist-grid" id="artist-grid">' + cards + '</div>';

  const input = $('#artist-search');
  if (input) {
    const apply = () => {
      const query = input.value.trim().toLowerCase();
      state.filters.artists = input.value;
      $$('#artist-grid .artist-card').forEach(card => {
        card.hidden = !!query && !(card.dataset.search || '').includes(query);
      });
    };
    input.oninput = debounce(apply, 80);
    input.onkeydown = (e) => {
      if (e.key === 'Escape') {
        input.value = '';
        apply();
      }
    };
    apply();
  }

  wireArtistModeButtons();
  $$('#tab-artists [data-artist-open]').forEach(btn => {
    btn.onclick = () => {
      p.artist = btn.dataset.artistOpen;
      p.album = '';
      renderArtistsTab();
      scrollDashTop();
    };
  });
  scheduleCovers(coverTracks);
}

function renderArtistsTable(pane, st) {
  const all = buildAllArtists(st, state.player.files);
  const s = state.sort.artists;
  const arr = sortArrByKey(all, s.key === 'albums' ? 'albumCount' : s.key, s.dir).slice(0, 300);
  const maxMs = all.length ? Math.max(...all.map(a => a.ms), 1) : 1;
  const cols = [
    { t: 'Артист', w: 26, s: 'artist' },
    { t: 'Часы', w: 13, s: 'ms' },
    { t: 'Прослуш.', w: 12, s: 'plays' },
    { t: 'Треки', w: 8, s: 'tracks' },
    { t: 'Альбомы', w: 9, s: 'albums' },
    { t: 'Топ-трек', w: 18 },
    { t: '', w: 14 },
  ];
  const rows = arr.map(a => '<tr data-search="' + searchKey([a.artist, a.topTrack && a.topTrack.title]) + '">' +
    '<td><div class="cell-main">' + covHolder(a.topTrack ? a.topTrack.path : '', a.artist, 'cov sm') +
    linkArtist(a.artist) +
    (a.unlistenedOnly ? ' <span class="badge">каталог</span>' : '') + '</div></td>' +
    '<td>' + fmtHours(a.ms) + '</td>' +
    '<td>' + fmtNum(a.plays) + '</td>' +
    '<td>' + fmtNum(a.tracks) + '</td>' +
    '<td>' + fmtNum(a.albumCount) + '</td>' +
    '<td>' + esc(a.topTrack ? a.topTrack.title : '-') + '</td>' +
    minibarTd(a.ms / (maxMs || 1)) + '</tr>');

  pane.innerHTML =
    '<div class="artists-head">' +
      '<div><div class="artists-title">Артисты</div><div class="mut">Таблица: часы, прослушивания и альбомы. Показаны первые 300.</div></div>' +
      '<div class="artist-tools"><div class="seg-toggle"><button type="button" data-artist-mode="grid">Сетка</button><button type="button" class="on" data-artist-mode="table">Таблица</button></div></div>' +
    '</div>' +
    filterBar('artists', 'Фильтр по артисту или топ-треку', state.filters.artists) +
    tbl('artists', cols, rows) +
    '<p class="mut" style="margin-top:10px">Часы - суммарное время звучания всех прослушиваний артиста. Сортировка - кликом по заголовку.</p>';

  wireArtistModeButtons();
  wireSort('artists', renderArtistsTab);
  wireFilter('artists');
  $$('#tab-artists [data-artist-open]').forEach(btn => {
    btn.onclick = () => {
      page().artist = btn.dataset.artistOpen;
      page().album = '';
      renderArtistsTab();
      scrollDashTop();
    };
  });
  scheduleCovers(arr.map(a => a.topTrack).filter(Boolean));
}

function wireArtistModeButtons() {
  $$('#tab-artists [data-artist-mode]').forEach(btn => {
    btn.onclick = () => {
      page().mode = btn.dataset.artistMode === 'table' ? 'table' : 'grid';
      renderArtistsTab();
    };
  });
}

function renderArtistDetail(pane, st, catalog) {
  const statsArtist = st.artists.find(a => a.artist === catalog.artist) ||
    st.artists.find(a => String(a.artist).toLowerCase() === catalog.artist.toLowerCase());
  const top = statsArtist && statsArtist.topTrack ? statsArtist.topTrack : (catalog.listened[0] || catalog.unlistened[0]);
  const canPlay = state.player.files.size > 0;
  const s = state.sort.artistTracks;
  const listened = sortArrByKey(catalog.listened, s.key, s.dir);
  if (canPlay && listened.length) registerQueue('artist-listened', listened);

  const albumCards = catalog.albums.map(al => {
    const cover = al.listened[0] || al.unlistened[0];
    const meta = (al.year ? al.year + ' · ' : '') + fmtHours(al.ms) + ' · ' +
      (canPlay
        ? fmtNum(al.listenedCount) + ' из ' + fmtNum(al.tracks) + ' ' + plural(al.tracks, 'трека', 'треков', 'треков')
        : fmtNum(al.listenedCount) + ' ' + plural(al.listenedCount, 'трек', 'трека', 'треков'));
    return '<button type="button" class="album-card" data-album-open="' + esc(al.album) + '">' +
      '<span class="album-card-cover">' + covHolder(cover ? cover.path : '', albumLabel(al.album), 'album-img') + '</span>' +
      '<span class="album-name">' + esc(albumLabel(al.album)) + '</span>' +
      '<span class="album-meta">' + meta + '</span>' +
      (al.unlistenedCount ? '<span class="album-meta dim">не прослушано: ' + fmtNum(al.unlistenedCount) + '</span>' : '') +
      '</button>';
  }).join('');

  const maxPlays = catalog.listened[0] ? catalog.listened[0].plays : 1;
  const listenedRows = listened.slice(0, 300).map((t, i) => '<tr data-search="' + searchKey([t.title, t.album]) + '">' +
    '<td><div class="cell-main">' + covHolder(t.path, t.title, 'cov sm') +
    '<span class="tt">' + esc(t.title) + '</span>' + (canPlay ? playBtn('artist-listened', i, t.path) : '') + '</div></td>' +
    '<td>' + linkAlbum(t.artist, t.album, albumLabel(t.album)) + '</td>' +
    '<td>' + fmtNum(t.plays) + '×</td>' +
    '<td>' + fmtHours(t.ms) + '</td>' +
    minibarTd(t.plays / (maxPlays || 1)) + '</tr>');

  const unlistenedRows = catalog.unlistened.slice(0, 300).map((t, i) => '<tr class="row-unlistened" data-search="' + searchKey([t.title, t.album]) + '">' +
    '<td><div class="cell-main">' + covHolder(t.path, t.title, 'cov sm') +
    '<span class="tt">' + esc(t.title) + '</span>' + (canPlay ? playBtn('artist-unlistened', i, t.path) : '') + '</div></td>' +
    '<td>' + linkAlbum(t.artist, t.album, albumLabel(t.album)) + '</td>' +
    '<td><span class="badge dim">не слушал</span></td>' +
    '</tr>');

  if (canPlay && catalog.unlistened.length) registerQueue('artist-unlistened', catalog.unlistened);

  const meta = fmtHours(catalog.ms) + ' · ' + fmtNum(catalog.plays) + ' ' +
    plural(catalog.plays, 'прослушивание', 'прослушивания', 'прослушиваний') + ' · ' +
    fmtNum(catalog.listenedCount) + ' ' + plural(catalog.listenedCount, 'трек', 'трека', 'треков') + ' в ротации · ' +
    fmtNum(catalog.albums.length) + ' ' + plural(catalog.albums.length, 'альбом', 'альбома', 'альбомов') +
    (catalog.unlistenedCount ? ' · ' + fmtNum(catalog.unlistenedCount) + ' в каталоге без прослушиваний' : '');

  pane.innerHTML =
    '<button type="button" class="back-link" data-artist-back>← Все артисты</button>' +
    '<div class="artist-hero">' +
      '<div class="artist-hero-cover">' + covHolder(top ? top.path : '', catalog.artist, 'artist-img big') + '</div>' +
      '<div class="artist-hero-info">' +
        '<div class="eyebrow">Артист</div>' +
        '<h2>' + esc(catalog.artist) + '</h2>' +
        '<div class="artist-hero-meta">' + meta + '</div>' +
        (top && top.plays > 0 ? '<div class="artist-hero-note">Чаще всего: «' + esc(top.title) + '» - ' + fmtNum(top.plays) + '×</div>' : '') +
      '</div>' +
    '</div>' +
    '<h3>Альбомы <span class="h3-count">' + fmtNum(catalog.albums.length) + '</span></h3>' +
    (albumCards ? '<div class="album-grid">' + albumCards + '</div>' : '<p class="mut">Альбомы не найдены.</p>') +
    '<h3>Треки в ротации <span class="h3-count">' + fmtNum(catalog.listenedCount) + '</span></h3>' +
    (catalog.listened.length
      ? tbl('artistTracks', [
        { t: 'Трек', w: 38, s: 'title' },
        { t: 'Альбом', w: 24, s: 'album' },
        { t: 'Повторы', w: 10, s: 'plays' },
        { t: 'Суммарно', w: 14, s: 'ms' },
        { t: '', w: 14 },
      ], listenedRows) + (catalog.listened.length > 300 ? '<p class="mut">Показаны первые 300 из ' + fmtNum(catalog.listened.length) + '.</p>' : '')
      : '<p class="mut">Прослушанных треков пока нет.</p>') +
    '<h3>Каталог без прослушиваний <span class="h3-count">' + fmtNum(catalog.unlistenedCount) + '</span></h3>' +
    (!canPlay
      ? '<p class="mut">Подключи плеер, чтобы увидеть треки из папок артиста, которых нет в выбранном срезе статистики.</p>'
      : (catalog.unlistened.length
        ? tbl('artistUnlistened', [
          { t: 'Трек', w: 58 },
          { t: 'Альбом', w: 28 },
          { t: 'Статус', w: 14 },
        ], unlistenedRows) + (catalog.unlistened.length > 300 ? '<p class="mut">Показаны первые 300 из ' + fmtNum(catalog.unlistened.length) + '.</p>' : '')
        : '<p class="mut">Все найденные треки этого артиста уже есть в статистике.</p>'));

  const back = $('[data-artist-back]', pane);
  if (back) back.onclick = () => {
    page().artist = '';
    page().album = '';
    renderArtistsTab();
    scrollDashTop();
  };
  wireSort('artistTracks', renderArtistsTab);
  $$('#tab-artists [data-album-open]').forEach(btn => {
    btn.onclick = () => {
      page().album = btn.dataset.albumOpen;
      renderArtistsTab();
      scrollDashTop();
    };
  });
  scheduleCovers(catalog.listened.concat(catalog.unlistened));
}

function renderAlbumDetail(pane, catalog, album) {
  const canPlay = state.player.files.size > 0;
  const pathOrder = [...album.listened, ...album.unlistened].sort((a, b) =>
    String(a.path).localeCompare(String(b.path), 'ru', { numeric: true }));
  const s = state.sort.albumTracks;
  const all = sortArrByKey(pathOrder, s.key, s.dir);
  if (canPlay && all.length) registerQueue('album-catalog', all);

  const cover = album.listened[0] || album.unlistened[0];
  const maxPlays = album.listened.reduce((m, t) => Math.max(m, t.plays), 1);
  const rows = all.map((t, i) => {
    const listened = !t.unlistened && t.plays > 0;
    return '<tr class="' + (listened ? '' : 'row-unlistened') + '">' +
      '<td><div class="cell-main">' + covHolder(t.path, t.title, 'cov sm') +
      '<span class="tt">' + esc(t.title) + '</span>' + (canPlay ? playBtn('album-catalog', i, t.path) : '') + '</div></td>' +
      '<td>' + (listened ? fmtNum(t.plays) + '×' : '<span class="badge dim">не слушал</span>') + '</td>' +
      '<td>' + (listened ? fmtHours(t.ms) : '-') + '</td>' +
      '<td>' + (listened ? fmtDur(t.dur || t.realDur) : '-') + '</td>' +
      minibarTd(listened ? t.plays / (maxPlays || 1) : 0) + '</tr>';
  });

  const meta = (album.year ? album.year + ' · ' : '') + fmtHours(album.ms) + ' · ' +
    fmtNum(album.plays) + ' ' + plural(album.plays, 'прослушивание', 'прослушивания', 'прослушиваний') + ' · ' +
    fmtNum(album.listenedCount) + ' из ' + fmtNum(album.tracks) + ' ' +
    plural(album.tracks, 'трека', 'треков', 'треков');

  pane.innerHTML =
    '<button type="button" class="back-link" data-album-back>← ' + esc(catalog.artist) + '</button>' +
    '<div class="artist-hero album-hero">' +
      '<div class="artist-hero-cover">' + covHolder(cover ? cover.path : '', albumLabel(album.album), 'artist-img big') + '</div>' +
      '<div class="artist-hero-info">' +
        '<div class="eyebrow">Альбом · ' + esc(catalog.artist) + '</div>' +
        '<h2>' + esc(albumLabel(album.album)) + '</h2>' +
        '<div class="artist-hero-meta">' + meta + '</div>' +
      '</div>' +
    '</div>' +
    '<h3>Треки альбома <span class="h3-count">' + fmtNum(all.length) + '</span></h3>' +
    (all.length
      ? tbl('albumTracks', [
        { t: 'Трек', w: 48, s: 'title' },
        { t: 'Прослуш.', w: 13, s: 'plays' },
        { t: 'Суммарно', w: 15, s: 'ms' },
        { t: 'Длина', w: 10, s: 'dur' },
        { t: '', w: 14 },
      ], rows)
      : '<p class="mut">В этом альбоме не нашлось треков.</p>') +
    '<p class="mut" style="margin-top:10px">Строки с отметкой «не слушал» есть в папке альбома, но в выбранном срезе статистики их нет.</p>';

  const back = $('[data-album-back]', pane);
  if (back) back.onclick = () => {
    page().album = '';
    renderArtistsTab();
    scrollDashTop();
  };
  wireSort('albumTracks', renderArtistsTab);
  scheduleCovers(all);
}
