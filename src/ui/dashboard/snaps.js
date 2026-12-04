import { state } from '../../state/store.js';
import { $, esc, toast } from '../dom.js';
import { fmtDate, fmtHours, fmtNum, localDateISO } from '../../core/format.js';
import { appHooks } from '../../app/hooks.js';
import { setTipDismissed } from '../../services/settings.js';
import {
  saveSnapshot, deleteSnapshot, setBaseSnapshot, openSnapshot,
  refreshSnapshots, exportSnapshots,
} from '../../services/snapshots/repository.js';

function sourceBadge(s) {
  if (s.source === 'system') return '<span class="badge folder">SnapshotDb</span>';
  if (s.source === 'idb') return '<span class="badge idb">браузер</span>';
  if (s.source === 'import') return '<span class="badge import">импорт</span>';
  return '<span class="badge">перенос</span>';
}

function summaryText(s) {
  const sm = s.summary;
  if (!sm) return s.date ? fmtDate(s.date) : 'дата неизвестна';
  return fmtDate(s.date) + ' · ' + fmtNum(sm.tracks) + ' треков · ' + fmtNum(sm.plays) + ' прослушиваний · ' + fmtHours(sm.ms);
}

function storageBarHtml() {
  const on = state.snapshotSystemAvailable;
  const title = on ? 'Снимки хранятся в папке SnapshotDb проекта' : 'Папка SnapshotDb сейчас недоступна';
  const sub = on
    ? 'Каждый снимок - копия most_played.db и файл meta.json рядом с сайтом. Браузерное хранилище не расходуется.'
    : 'Сайт открыт без dev-сервера, поэтому новые снимки будут сохраняться в IndexedDB браузера. Для переноса используй экспорт JSON.';
  return '<div class="folder-bar"><div class="info"><div class="t">' + esc(title) + '</div><div class="s">' + esc(sub) + '</div></div>' +
    '<button class="btn sm" id="snap-refresh">Обновить список</button></div>';
}

function autoSnapshotHtml() {
  const a = state.autoSnapshot;
  if (!a) return '';
  const sm = a.summary;
  return '<h3>Восстановление после перезагрузки</h3>' +
    '<div class="snap-card"><div class="info"><div class="t">Автоснимок <span class="badge">IndexedDB</span></div>' +
    '<div class="s">' + (sm ? fmtNum(sm.tracks) + ' треков · ' + fmtNum(sm.plays) + ' прослушиваний · ' : '') +
    (a.date ? fmtDate(a.date) : 'дата неизвестна') + '</div></div>' +
    '<div class="acts"><span class="mut">Нужен, чтобы статистика открывалась без повторного выбора БД. В SnapshotDb не пишется.</span></div></div>';
}

export function renderSnapsTab() {
  const pane = $('#tab-snaps');
  if (!pane) return;
  const snaps = state.snapshots.filter(s => !s.auto);

  let html = '<h3 style="margin-top:0">Снимки</h3>' + storageBarHtml();

  html += '<h3>Сохранить снимок</h3>' +
    '<div class="snap-form">' +
    '<div class="mut">Снимок копирует <b>точную most_played.db</b> с датой и названием. Позже сайт прочитает эту копию и вычтет её из текущих цифр: получится чистая статистика периода, а не приблизительный пересчёт по строкам.</div>' +
    '<div class="fr">' +
    '<input type="text" id="snap-label" style="flex:1;min-width:220px" placeholder="Название, например: Итог 2026" maxlength="60">' +
    '<button class="btn btn-primary" id="snap-save">Сохранить снимок</button>' +
    '</div>' +
    '<div class="hint">' + (state.player.dbBuffer
      ? 'Копия БД уже в памяти - снимок можно сохранить без повторного выбора файла.'
      : 'Копии БД нет: подключи плеер или выбери файл most_played.db, иначе сохранять нечего.') + '</div>' +
    '</div>';

  html += '<h3>Мои снимки</h3>';
  if (!snaps.length) {
    html += '<div class="cmp-note">' + (state.snapshotSystemAvailable
      ? 'Пока пусто. Нажми «Сохранить снимок», и копия базы появится в папке SnapshotDb проекта.'
      : 'Пока пусто. Снимки будут сохраняться в IndexedDB браузера, а для страховки используй экспорт JSON.') + '</div>';
  } else {
    html += snaps.slice().reverse().map(s => {
      const isBase = s.id === state.baseId;
      return '<div class="snap-card">' +
        '<div class="info"><div class="t">' + esc(s.label) + ' ' + sourceBadge(s) +
        (isBase ? ' <span class="chip ok" style="margin-left:8px">база сравнения</span>' : '') + '</div>' +
        '<div class="s">' + summaryText(s) + (s.dbSize ? ' · ' + Math.round(s.dbSize / 1024) + ' КБ' : '') + '</div></div>' +
        '<div class="acts">' +
        (isBase ? '' : '<button class="btn sm btn-primary" data-base="' + esc(s.id) + '">Сравнить с ним</button>') +
        '<button class="btn sm" data-open="' + esc(s.id) + '">Открыть</button>' +
        '<button class="btn sm danger" data-del="' + esc(s.id) + '">Удалить</button>' +
        '</div></div>';
    }).join('');
  }

  html += '<div class="fr" style="margin-top:18px;display:flex;gap:10px;flex-wrap:wrap">' +
    '<button class="btn" id="snap-export">Экспорт снимков в JSON</button>' +
    '<button class="btn" id="snap-import">Импорт JSON</button>' +
    '<button class="btn" id="snap-import-db">Импорт .db как снимок</button>' +
    '</div>' +
    '<div class="mut" style="margin-top:14px;max-width:680px">Как это работает: частота прослушиваний в БД плеера накопительная. Снимок от 01.01.2027 - это копия базы на ту дату. Подключив плеер в 2028-м, выбери снимок как базу сравнения: сайт прочитает старую копию, вычтет её из текущей и покажет чистую статистику за 2027 год. Снимки в SnapshotDb не занимают место в браузере.</div>';

  html += autoSnapshotHtml();
  pane.innerHTML = html;
  wireSnapsTab();
}

function wireSnapsTab() {
  const refreshBtn = $('#snap-refresh');
  if (refreshBtn) {
    refreshBtn.onclick = async () => {
      refreshBtn.disabled = true;
      try {
        await refreshSnapshots();
        renderSnapsTab();
        appHooks.renderAll();
        toast('Список снимков обновлён.');
      } finally {
        refreshBtn.disabled = false;
      }
    };
  }

  const saveBtn = $('#snap-save');
  if (saveBtn) {
    saveBtn.onclick = async () => {
      saveBtn.disabled = true;
      const old = saveBtn.textContent;
      saveBtn.textContent = 'Сохраняю…';
      try {
        const label = ($('#snap-label').value || '').trim() ||
          ('Снимок от ' + fmtDate(localDateISO() + 'T12:00:00'));
        const meta = await saveSnapshot({ label });
        setTipDismissed();
        await refreshSnapshots();
        renderSnapsTab();
        appHooks.renderAll();
        toast('Снимок сохранён: <b>' + esc(label) + '</b><br><span style="color:#86868B">' +
          (meta.source === 'system'
            ? 'Файлы most_played.db и meta.json лежат в папке SnapshotDb.'
            : 'Снимок сохранён в IndexedDB браузера.') + '</span>');
      } catch (e) {
        toast('Не удалось сохранить снимок: ' + esc(e.message || e.name));
      } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = old;
      }
    };
  }

  const exportBtn = $('#snap-export');
  if (exportBtn) {
    exportBtn.onclick = async () => {
      exportBtn.disabled = true;
      try {
        const data = await exportSnapshots();
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'hiby-itogi-snapshots-' + localDateISO() + '.json';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
        toast('Файл со снимками скачан - сохрани его как резервную копию.');
      } catch (e) {
        toast('Не удалось экспортировать снимки: ' + esc(e.message || e.name));
      } finally {
        exportBtn.disabled = false;
      }
    };
  }

  const importBtn = $('#snap-import');
  if (importBtn) importBtn.onclick = () => $('#file-import').click();
  const importDbBtn = $('#snap-import-db');
  if (importDbBtn) importDbBtn.onclick = () => $('#file-snap-db').click();

  document.querySelectorAll('#tab-snaps [data-base]').forEach(b => {
    b.onclick = async () => {
      b.disabled = true;
      try {
        await setBaseSnapshot(b.dataset.base);
        renderSnapsTab();
        appHooks.renderAll();
        appHooks.openTab('compare');
      } catch (e) {
        toast('Не удалось загрузить снимок: ' + esc(e.message || e.name));
      } finally {
        b.disabled = false;
      }
    };
  });

  document.querySelectorAll('#tab-snaps [data-open]').forEach(b => {
    b.onclick = async () => {
      b.disabled = true;
      try {
        await openSnapshot(b.dataset.open);
        state.settings.activeTab = 'overview';
        appHooks.renderAll();
        toast('Открыт снимок. Вернуться к текущей статистике можно в селекторе сверху.');
      } catch (e) {
        toast('Не удалось открыть снимок: ' + esc(e.message || e.name));
      } finally {
        b.disabled = false;
      }
    };
  });

  document.querySelectorAll('#tab-snaps [data-del]').forEach(b => {
    b.onclick = async () => {
      const s = state.snapshots.find(x => x.id === b.dataset.del);
      if (!s || !confirm('Удалить снимок «' + s.label + '»?')) return;
      b.disabled = true;
      try {
        await deleteSnapshot(b.dataset.del);
        renderSnapsTab();
        appHooks.renderAll();
        toast('Снимок удалён.');
      } catch (e) {
        toast('Не удалось удалить снимок: ' + esc(e.message || e.name));
      } finally {
        b.disabled = false;
      }
    };
  });
}
