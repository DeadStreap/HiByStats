import { state } from '../state/store.js';
import { $, esc, toast } from './dom.js';
import { fmtNum, plural } from '../core/format.js';
import { baseSnap } from '../state/views.js';
import { appHooks } from '../app/hooks.js';
import { openSnapshot } from '../services/snapshots/repository.js';

function chipInfo() {
  const p = state.player;
  if (p.status === 'scanning' || p.status === 'reading-db') {
    return {
      cls: 'busy',
      text: p.status === 'reading-db' ? 'Читаю БД…' : 'Индексирую файлы… ' + fmtNum(p.filesCount || 0),
      title: 'Сайт читает выбранную папку. Это может занять несколько секунд.',
    };
  }
  if (p.files.size) {
    const rate = p.total ? p.matched / p.total : 0;
    const text = p.total
      ? 'БД: ' + fmtNum(p.matched) + '/' + fmtNum(p.total) + ' · файлов: ' + fmtNum(p.files.size)
      : 'Файлов: ' + fmtNum(p.files.size) + ' · БД не загружена';
    const title = p.total
      ? 'В базе ' + fmtNum(p.total) + ' уникальных треков. Найдено на диске: ' + fmtNum(p.matched) +
        '. Всего аудиофайлов на диске: ' + fmtNum(p.files.size) + '.' +
        (p.extraFiles ? ' Вне базы: ' + fmtNum(p.extraFiles) + ' ' + plural(p.extraFiles, 'файл', 'файла', 'файлов') + '.' : '') +
        (p.unmatchedSample.length ? ' Не найдено: ' + p.unmatchedSample.slice(0, 3).join(' | ') : '')
      : 'Папка подключена, но most_played.db не найден.';
    return { cls: rate >= 0.7 ? 'ok' : 'warn', text, title };
  }
  if (state.library.stats) {
    return {
      cls: 'warn',
      text: 'Плеер не подключён',
      title: 'Статистика загружена, но без доступа к файлам не будет обложек, точных длительностей и воспроизведения.',
    };
  }
  return null;
}

export function renderHeader() {
  const chip = $('#usb-chip');
  const info = chipInfo();
  if (info) {
    chip.style.display = '';
    chip.className = 'chip ' + info.cls;
    chip.textContent = info.text;
    chip.title = info.title;
  } else {
    chip.style.display = 'none';
  }

  const menu = $('#view-menu');
  const views = state.views;
  if (views.length > 1) {
    menu.style.display = '';
    const active = views.find(v => v.key === state.activeKey) || views[0];
    $('#view-label').textContent = active.label + (active.kind === 'snap' ? ' (снимок)' : '');
    $('#view-list').innerHTML = views.map(v =>
      '<button type="button" class="view-item' + (v.key === state.activeKey ? ' on' : '') +
      '" role="option" aria-selected="' + (v.key === state.activeKey) + '" data-view="' + esc(v.key) + '">' +
      esc(v.label) + (v.kind === 'snap' ? ' (снимок)' : '') + '</button>').join('');
    wireViewMenu();
  } else {
    menu.style.display = 'none';
    closeViewMenu();
  }

  const connected = !!state.player.files.size;
  const hasStats = !!state.library.stats;
  const canRefresh = connected && !!(state.player.rootHandle || state.handles.playerRoot);
  const refresh = $('#btn-player-refresh');
  const disconnect = $('#btn-player-disconnect');
  const connect = $('#btn-player-connect');
  if (refresh) refresh.style.display = canRefresh ? '' : 'none';
  if (disconnect) disconnect.style.display = connected ? '' : 'none';
  if (connect) connect.style.display = (!connected && hasStats) ? '' : 'none';

  const compareBtn = $('#tabbar [data-tab=compare]');
  if (compareBtn) compareBtn.style.display = baseSnap() ? '' : 'none';
}

function closeViewMenu() {
  const menu = $('#view-menu');
  const btn = $('#view-btn');
  if (!menu || !btn) return;
  menu.classList.remove('open');
  btn.setAttribute('aria-expanded', 'false');
}

let viewMenuWired = false;

function wireViewMenu() {
  if (viewMenuWired) return;
  viewMenuWired = true;
  const btn = $('#view-btn');
  const list = $('#view-list');
  if (!btn || !list) return;
  btn.onclick = () => {
    const open = !$('#view-menu').classList.contains('open');
    $('#view-menu').classList.toggle('open', open);
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  };
  list.onclick = async (e) => {
    const item = e.target.closest('[data-view]');
    if (!item) return;
    closeViewMenu();
    if (item.dataset.view === state.activeKey) return;
    const view = state.views.find(v => v.key === item.dataset.view);
    if (!view) return;
    if (view.kind === 'snap' && !view.stats) {
      item.disabled = true;
      try {
        await openSnapshot(view.key.slice(5));
      } catch (err) {
        toast('Не удалось открыть снимок: ' + (err.message || err.name));
        return;
      }
    } else {
      state.activeKey = view.key;
    }
    appHooks.renderAll();
  };
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#view-menu')) closeViewMenu();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeViewMenu();
  });
}
