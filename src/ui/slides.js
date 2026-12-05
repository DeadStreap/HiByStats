import { state } from '../state/store.js';
import { curStats, curView } from '../state/views.js';
import { esc, $, covHolder, icon, playBtnHtml } from './dom.js';
import { hbarRow, rankRow, numcard } from './components.js';
import { fmtNum, fmtHours, fmtDur, fmtDate, plural, stripAlbumYear, capWords } from '../core/format.js';
import { normKey } from '../core/paths.js';
import { registerQueue } from '../services/player/audio.js';
import { previewTrack, stopPreview, isPreviewEnabled, togglePreviewEnabled } from '../services/player/preview.js';
import { saveSettings } from '../services/settings.js';
import { appHooks } from '../app/hooks.js';

let SLIDES = [];

export function slidesLength() {
  return SLIDES.length;
}

/* The most played track of an album - used for the quiet background preview. */
export function albumTopTrack(st, album) {
  if (!st || !album) return null;
  return st.tracksByPlays.find(x => x.artist === album.artist && x.album === album.album) || null;
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* Popular tracks for quiet slide backgrounds, minus the two hero tracks. */
export function backgroundCandidates(st) {
  if (!st || !Array.isArray(st.tracksByPlays) || !st.tracksByPlays.length) return [];
  const topTrack = st.tracksByPlays[0];
  const topAlbum = st.albums && st.albums[0];
  const topAlbumTrack = topAlbum ? albumTopTrack(st, topAlbum) : null;
  const featured = new Set();
  if (topTrack) featured.add(normKey(topTrack.path));
  if (topAlbumTrack) featured.add(normKey(topAlbumTrack.path));
  const popular = st.tracksByPlays.slice(0, 20);
  const candidates = popular.filter(x => !featured.has(normKey(x.path)));
  return candidates.length ? candidates : popular;
}

export function buildSlides() {
  const st = curStats();
  const view = curView();
  SLIDES = [];
  if (!st || !view) return;
  const t = st.totals;
  const label = view.kind === 'full' ? 'вся статистика плеера' : view.label.toLowerCase();

  /*
   * Every slide gets a quiet background track. The two hero slides keep their
   * own preview, so the random pool excludes those two tracks and never
   * repeats them. Picks come from the top 15-20 most played tracks.
   */
  const topTrack = st.tracksByPlays[0] || null;
  const topAlbum = st.albums[0] || null;
  const topAlbumTrack = topAlbum ? albumTopTrack(st, topAlbum) : null;
  const bgPool = shuffle(backgroundCandidates(st));
  let bgPos = 0;
  const nextBackground = () => {
    if (!bgPool.length) return null;
    const track = bgPool[bgPos % bgPool.length];
    bgPos++;
    return track;
  };
  const push = (html, preview) => SLIDES.push({ html, preview: preview || nextBackground() });

  push(
    '<div class="s-kicker">HiBy R1 · итоги</div>' +
    '<div class="s-hero">' + Math.floor(t.hours) + '<small> ч</small></div>' +
    '<div class="s-sub">музыки наиграно на плеере · ' + esc(label) + '</div>' +
    '<div class="s-cta">нажми, чтобы листать →</div>'
  );

  push(
    '<div class="s-kicker">Сколько это?</div>' +
    '<div class="numgrid">' +
    '<div class="numcard"><div class="v">' + fmtNum(t.plays) + '</div><div class="l">прослушиваний</div></div>' +
    '<div class="numcard"><div class="v">' + fmtNum(t.tracks) + '</div><div class="l">разных треков</div></div>' +
    '<div class="numcard"><div class="v">' + fmtNum(t.artists) + '</div><div class="l">исполнителей</div></div>' +
    '</div>' +
    '<div class="s-note">Это как ' + fmtNum(Math.round(t.hours * 60 / 3.5)) + ' поездок в метро - или ' + Math.round(t.hours / 24) + ' суток непрерывного слушания подряд.</div>'
  );

  const top = st.artists[0];
  if (top) {
    push(
      '<div class="s-kicker">Исполнитель №1</div>' +
      covHolder(top.topTrack ? top.topTrack.path : '', top.artist, 's-cover') +
      '<div class="s-title">' + esc(top.artist) + '</div>' +
      '<div class="s-sub">' + fmtHours(top.ms) + ' · ' + Math.round(t.topShare * 100) + '% всего времени · ' + top.albumCount + ' ' + plural(top.albumCount, 'альбом', 'альбома', 'альбомов') + ' · ' + fmtNum(top.plays) + ' прослушиваний</div>'
    );
    push(
      '<div class="s-kicker">Твой топ-5 исполнителей</div>' +
      '<div style="margin-top:6px">' + st.artists.slice(0, 5).map((a, i) => rankRow(
        i + 1,
        esc(a.artist),
        fmtHours(a.ms),
        a.ms / (st.artists[0].ms || 1),
        covHolder(a.topTrack ? a.topTrack.path : '', a.artist, 'cov')
      )).join('') + '</div>'
    );
  }

  const tt = topTrack;
  if (tt) {
    const queue = st.tracksByPlays.slice(0, 50);
    registerQueue('slides', queue);
    const previewNote = state.player.files.size && isPreviewEnabled()
      ? '<div class="s-preview-note">Трек звучит тихо фоном. Кнопка воспроизведения запускает его полностью.</div>'
      : '';
    push(
      '<div class="s-kicker">Трек №1</div>' +
      covHolder(tt.path, tt.title, 's-cover') +
      '<div class="s-title">' + esc(tt.title) + '</div>' +
      '<div class="s-track-actions">' +
      '<div class="s-sub">' + esc(tt.artist) + ' · ' + tt.plays + '× · ' + fmtHours(tt.ms) + ' суммарно</div>' +
      playBtnHtml('slides', 0, tt.path, true) +
      '</div>' + previewNote,
      tt
    );
    push(
      '<div class="s-kicker">Топ-5 треков</div>' +
      '<div style="margin-top:6px">' + st.tracksByPlays.slice(0, 5).map((tr, i) => rankRow(
        i + 1,
        esc(tr.title) + '<span class="rank-sub">' + esc(tr.artist) + '</span>',
        tr.plays + '× · ' + fmtDur(tr.dur || tr.realDur),
        tr.plays / (st.tracksByPlays[0].plays || 1),
        covHolder(tr.path, tr.title, 'cov')
      )).join('') + '</div>'
    );
  }

  if (topAlbum) {
    const al = topAlbum;
    const albumTop = topAlbumTrack;
    const firstTr = albumTop || st.tracks.find(x => x.artist === al.artist && x.album === al.album);
    const albumPreviewNote = albumTop && state.player.files.size && isPreviewEnabled()
      ? '<div class="s-preview-note">«' + esc(albumTop.title) + '» - самый частый трек альбома.</div>'
      : '';
    push(
      '<div class="s-kicker">Альбом №1</div>' +
      covHolder(firstTr ? firstTr.path : '', al.artist + ' ' + al.album, 's-cover') +
      '<div class="s-title">' + esc(stripAlbumYear(al.album)) + '</div>' +
      '<div class="s-sub">' + esc(al.artist) + (al.year ? ' · ' + al.year : '') + ' · ' + fmtHours(al.ms) + ' · ' + al.tracks + ' треков в ротации</div>' +
      albumPreviewNote,
      albumTop
    );
    const albumList = st.albums.filter(a => a.album !== '(синглы и loose-файлы)');
    if (albumList.length >= 5) {
      push(
        '<div class="s-kicker">Топ-5 альбомов</div>' +
        '<div style="margin-top:6px">' + albumList.slice(0, 5).map((a, i) => {
          const tr = st.tracks.find(x => x.artist === a.artist && x.album === a.album);
          return rankRow(
            i + 1,
            esc(stripAlbumYear(a.album)) + '<span class="rank-sub">' + esc(a.artist) + '</span>',
            fmtHours(a.ms),
            a.ms / (albumList[0].ms || 1),
            covHolder(tr ? tr.path : '', a.artist + ' ' + a.album, 'cov')
          );
        }).join('') + '</div>'
      );
    }
  }

  if (state.genres && state.genres.length >= 2 && view.kind === 'full') {
    push(
      '<div class="s-kicker">Жанры твоей ротации</div>' +
      '<div class="chips" style="margin-top:8px">' + state.genres.slice(0, 8).map(g =>
        '<div class="gchip"><b>' + esc(capWords(g.name)) + '</b><span>' + fmtHours(g.ms) + '</span></div>').join('') + '</div>' +
      '<div class="s-note">Жанры читаются из тегов файлов на плеере - чем точнее теги, тем точнее картина.</div>'
    );
  }

  if (st.decades.length) {
    const maxDec = Math.max(...st.decades.map(d => d.ms));
    push(
      '<div class="s-kicker">Из какой эпохи музыка</div>' +
      '<div style="margin-top:8px">' + st.decades.map(d => hbarRow(d.decade, fmtHours(d.ms), d.ms / maxDec)).join('') + '</div>' +
      (t.oldest ? '<div class="s-note">Самый старый релиз в ротации - ' + t.oldest.year + ' год: «' + esc(t.oldest.title) + '» (' + esc(t.oldest.artist) + ')</div>' : '')
    );
  }

  const yearAgg = new Map();
  for (const al of st.albums) {
    if (!al.year) continue;
    const Y = yearAgg.get(al.year) || { year: al.year, ms: 0, plays: 0, albums: 0 };
    Y.ms += al.ms; Y.plays += al.plays; Y.albums++;
    yearAgg.set(al.year, Y);
  }
  const years = [...yearAgg.values()].sort((a, b) => b.ms - a.ms).slice(0, 6);
  if (years.length >= 2) {
    const maxY = years[0].ms;
    push(
      '<div class="s-kicker">Годы релизов, которые ты слушал больше всего</div>' +
      '<div style="margin-top:8px">' + years.map(y => hbarRow(String(y.year), fmtHours(y.ms) + ' · ' + y.albums + ' алб.', y.ms / maxY)).join('') + '</div>'
    );
  }

  if (t.buckets) {
    const maxB = Math.max(...t.buckets.map(b => b.n), 1);
    push(
      '<div class="s-kicker">Глубина ротации</div>' +
      '<div style="margin-top:8px">' + t.buckets.map(b => hbarRow(b.label, fmtNum(b.n) + ' ' + plural(b.n, 'трек', 'трека', 'треков'), b.n / maxB)).join('') + '</div>' +
      '<div class="s-note">' + Math.round(t.repeatShare * 100) + '% треков дожили до второго прослушивания, а ' + fmtNum(t.buckets[3].n) + ' треков стали настоящими фаворитами - 16+ повторов каждый.</div>'
    );
  }

  push(
    '<div class="s-kicker">Концентрация слушания</div>' +
    '<div class="s-hero">' + Math.round(t.top10Share * 100) + '<small> %</small></div>' +
    '<div class="s-sub">всех прослушиваний пришлось всего на 10 треков</div>' +
    '<div class="s-note">Исполнитель №1 забирает ' + Math.round(t.topShare * 100) + '% времени, топ-5 исполнителей - ' + Math.round(t.top5ArtistShare * 100) + '%. ' +
    (t.top10Share >= 0.3 ? 'Ротация концентрированная: у тебя есть костяк фаворитов.' : 'Ротация широкая: ты постоянно добавляешь новое.') + '</div>'
  );

  push(
    '<div class="s-kicker">Рекорды</div>' +
    '<div class="numgrid g2" style="margin-top:6px">' +
    (t.longest ? numcard(fmtDur(t.longest.dur), 'самый длинный трек - «' + esc(t.longest.title) + '»') : '') +
    (t.oldest ? numcard(String(t.oldest.year), 'самый старый релиз - «' + esc(t.oldest.title) + '»') : '') +
    (t.mostRepeated ? numcard(t.mostRepeated.plays + '×', 'самый повторяемый - «' + esc(t.mostRepeated.title) + '»') : '') +
    numcard(fmtNum(t.oneHitArtists.length), plural(t.oneHitArtists.length, 'исполнитель с одним треком', 'исполнителя с одним треком', 'исполнителей с одним треком')) +
    '</div>'
  );

  push(
    '<div class="s-kicker">Характер слушания</div>' +
    '<div class="persona" style="margin-top:8px">' + st.persona.map(p => '<div class="p">' + esc(p) + '</div>').join('') + '</div>'
  );

  if (view.kind === 'period' && view.per) {
    const per = view.per;
    push(
      '<div class="s-kicker">Итог периода</div>' +
      '<div class="s-hero">' + fmtHours(view.stats.totals.ms) + '</div>' +
      '<div class="s-sub">прослушано после снимка «' + esc(per.base.label) + '» (' + fmtDate(per.base.date) + ')</div>' +
      '<div class="s-note">Это чистые цифры периода: из общей статистики плеера вычтено всё, что было на момент снимка.</div>'
    );
  }

  push(
    '<div class="s-kicker">Итог</div>' +
    '<div class="numgrid g2">' +
    numcard(fmtHours(t.ms), 'музыки') +
    numcard(fmtNum(t.plays), 'прослушиваний') +
    numcard(fmtNum(t.tracks), 'треков') +
    numcard(fmtNum(t.artists), 'исполнителей') +
    '</div>' +
    '<button class="btn btn-primary" id="to-dash" style="margin-top:24px;margin-right:10px">Подробная статистика</button>' +
    '<button class="btn" id="replay" style="margin-top:24px">Показать ещё раз</button>'
  );
}

function updatePreviewToggle(slide) {
  const btn = $('#preview-toggle');
  if (!btn) return;
  const has = !!(slide && slide.preview) && state.player.files.size > 0;
  btn.style.display = has ? '' : 'none';
  const on = isPreviewEnabled();
  btn.innerHTML = icon(on ? 'volume' : 'volumeOff');
  btn.classList.toggle('off', !on);
  btn.title = on ? 'Выключить звук на слайде' : 'Включить звук на слайде';
  btn.setAttribute('aria-label', btn.title);
}

export function renderSlide(i) {
  const box = $('#slide-box');
  if (!SLIDES.length) {
    if (box) box.innerHTML = '';
    return;
  }
  if (!Number.isFinite(i)) i = 0;
  i = Math.max(0, Math.min(i, SLIDES.length - 1));
  state.slideIdx = i;
  const slide = SLIDES[i];
  box.innerHTML = '<div class="slide">' + slide.html + '</div>';
  $('#segbar').innerHTML = SLIDES.map((_, k) =>
    '<span class="seg' + (k === i ? ' on' : (k < i ? ' done' : '')) + '"></span>').join('');
  updatePreviewToggle(slide);

  if (slide.preview && isPreviewEnabled()) {
    previewTrack(slide.preview);
  } else {
    stopPreview({ fade: true });
  }
  if (state.player.files.size) appHooks.scheduleCovers();
}

export function nextSlide(d) {
  const n = state.slideIdx + d;
  if (n < 0) return;
  if (n >= SLIDES.length) { appHooks.openMode('dash'); return; }
  renderSlide(n);
}

export function closeSlides() {
  stopPreview({ fade: true });
  appHooks.openMode('dash');
}

export function toggleSlidePreview() {
  const slide = SLIDES[state.slideIdx];
  if (state.previewBlocked && isPreviewEnabled()) {
    state.previewBlocked = false;
    if (slide && slide.preview) previewTrack(slide.preview);
    return;
  }
  const enabled = togglePreviewEnabled();
  updatePreviewToggle(slide);
  if (enabled && slide && slide.preview) {
    state.previewBlocked = false;
    previewTrack(slide.preview);
  }
  saveSettings({ previewEnabled: enabled });
}
