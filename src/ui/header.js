import { state } from '../state/store.js';
import { $ } from './dom.js';
import { fmtNum, plural } from '../core/format.js';
import { baseSnap } from '../state/views.js';
import { appHooks } from '../app/hooks.js';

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

  const sel = $('#view-select');
  const views = state.views.filter(v => v.kind !== 'snap' || v.key === state.activeKey);
  if (views.length > 1) {
    sel.style.display = '';
    sel.innerHTML = views.map(v => '<option value="' + v.key + '"' +
      (v.key === state.activeKey ? ' selected' : '') + '>' + escapeOption(v.label) + '</option>').join('');
    sel.onchange = () => {
      state.activeKey = sel.value;
      appHooks.renderAll();
    };
  } else {
    sel.style.display = 'none';
    sel.innerHTML = '';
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

function escapeOption(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}
