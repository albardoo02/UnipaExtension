// 課題一覧・テスト一覧で、締切と状態を名前の下に出す(横スクロールせずに見えるように)
(() => {
  const K = globalThis.KASPA;
  if (!K || !K.T || K.listEnhanceLoaded) return;
  K.listEnhanceLoaded = true;
  const T = K.T;

  const TABLES = [
    { id: 'funcForm:gakKdiTstList', noun: '課題', name: '課題名', end: '課題提出終了日時', again: '再提出期限' },
    { id: 'funcForm:testList', noun: 'テスト', name: 'テスト名', end: 'テスト終了日時', again: '再テスト期限' }
  ];

  let hideDone = false;
  let icsExport = true;

  const readRows = (def, table) => {
    const heads = [...table.querySelectorAll('thead th')].map((th) => T.text(th.querySelector('.ui-column-title') || th));
    const col = Object.fromEntries(
      Object.entries({ name: def.name, end: def.end, again: def.again, status: 'ステータス', missing: '未提出' }).map(
        ([k, label]) => [k, heads.indexOf(label)]
      )
    );
    if (col.name < 0 || col.end < 0 || col.status < 0) return []; // 想定と違う表には手を出さない
    return [...table.querySelectorAll('tbody tr[data-ri]')]
      .map((tr) => {
        const at = (k) => (col[k] >= 0 ? T.text(tr.cells[col[k]]) : '');
        const cell = tr.cells[col.name];
        const link = cell && cell.querySelector('a.ui-commandlink');
        if (!link) return null;
        const status = at('status');
        const done = /終了|公開/.test(status);
        const before = /開始前/.test(status);
        const again = /再/.test(status) && T.parseDate(at('again'));
        return {
          tr,
          cell,
          title: T.text(link),
          status,
          done,
          before,
          missing: !done && !before && at('missing') !== '',
          limit: again || T.parseDate(at('end'))
        };
      })
      .filter(Boolean);
  };

  const decorate = (row) => {
    const r = row.limit && T.remaining(row.limit.date);
    const level = row.done ? 'done' : r ? r.level : 'far';
    // 残り時間の表示が変わったら書き直す
    const key = JSON.stringify([row.status, row.missing, row.limit && row.limit.date.getTime(), r && r.label]);
    let info = row.cell.querySelector('.kaspa-rowinfo');
    if (!info || info.dataset.key !== key) {
      if (info) info.remove();
      info = T.el('div', { class: `kaspa-rowinfo kaspa-lv-${level}` }, [
        !row.done && r ? T.el('span', { class: 'kaspa-badge', text: row.before ? '開始前' : r.label }) : null,
        row.missing ? T.el('span', { class: 'kaspa-missing', text: '未提出' }) : null,
        T.el('span', {
          class: 'kaspa-sub',
          text: [row.status, row.limit && `締切 ${T.formatDate(row.limit.date, row.limit.allDay)}`].filter(Boolean).join(' ・ ')
        })
      ]);
      info.dataset.key = key;
      row.cell.appendChild(info);
    }
    row.tr.classList.toggle('kaspa-row-missing', row.missing);
    row.tr.classList.toggle('kaspa-hidden', hideDone && row.done);
  };

  const render = () => {
    for (const def of TABLES) {
      const table = document.getElementById(def.id);
      if (!table) continue;
      const rows = readRows(def, table);
      rows.forEach(decorate);

      const active = rows.filter((r) => !r.done && !r.before);
      const summary = `受付中 ${active.length}件(未提出 ${rows.filter((r) => r.missing).length}件)・全${rows.length}件`;
      let bar = table.previousElementSibling;
      if (!bar || !bar.classList.contains('kaspa-listbar')) {
        if (!rows.length) continue;
        bar = T.el('div', { class: 'kaspa-toolbar kaspa-listbar' }, [
          T.el('span', { class: 'kaspa-count' }),
          T.check(`終了した${def.noun}を隠す`, hideDone, (on) => {
            hideDone = on;
            T.save('hideDone', on);
            render();
          }),
          icsExport && T.button('締切を.icsで保存', () => {
            const course = K.getCourse() || '';
            const events = readRows(def, table)
              .filter((r) => !r.done && r.limit && r.limit.date > new Date())
              .map((r) =>
                T.deadlineEvent(r.title, r.limit, course, `${course}|${def.noun}|${r.title}`)
              );
            if (events.length) T.downloadIcs(`${KASPA_SITE()}_${def.noun}締切.ics`, events);
            else K.toast(`これから締切になる${def.noun}はありません`);
          })
        ]);
        table.before(bar);
      }
      const count = bar.querySelector('.kaspa-count');
      if (count.textContent !== summary) count.textContent = summary;
    }
  };

  (async () => {
    const settings = await K.getSettings();
    if (!settings.listEnhance) return;
    icsExport = settings.icsExport;
    hideDone = await T.load('hideDone', false);
    T.watch(render);
  })();
})();
