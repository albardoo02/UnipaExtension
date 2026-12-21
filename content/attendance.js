// 出欠状況確認に、授業ごとの集計とカレンダー書き出しを付ける
(() => {
  const K = globalThis.KASPA;
  if (!K || !K.T || K.attendanceLoaded) return;
  K.attendanceLoaded = true;
  const T = K.T;

  const area = () => document.getElementById('funcForm:jugyoKaisuTbl');
  // 同じ表が見出し固定用に複製されているので、各回の列まで揃った元の表だけを使う
  const mainTable = () =>
    [...(area() ? area().querySelectorAll('table') : [])].find(
      (t) => !t.closest('.fixed_header_display_none_at_print') && t.querySelector('.jugyoDate')
    );

  // "2026年度 後期" → 2026(1〜3月は翌年)
  const readNendo = () => {
    const m = T.text(document.getElementById('funcForm:kaikoNendoGakki_label')).match(/(\d{4})年度/);
    return m ? +m[1] : null;
  };

  const MARKS = [
    ['present', /[〇○]/],
    ['absent', /[×✕]/],
    ['late', /△/],
    ['early', /▽/],
    ['official', /公/],
    ['out', /[休－ー\-外]/]
  ];
  const markOf = (td) => {
    const s = T.text(td.querySelector('.jugyoList'));
    const hit = MARKS.find(([, re]) => re.test(s));
    return hit ? hit[0] : s ? 'other' : 'none';
  };

  const readCourses = (table) => {
    const nendo = readNendo();
    return [...table.rows]
      .filter((tr) => tr.cells.length > 3 && tr.cells[0].tagName === 'TD')
      .map((tr) => {
        const raw = T.text(tr.cells[1]);
        const m = raw.match(/^([0-9A-Za-z]+?)\s*([^0-9A-Za-z].*|.*)$/);
        // 画面では「授業コード(空白画像)授業名（教員）」。空白画像の前後で分ける
        const code = T.text(tr.cells[1].firstChild) || (m ? m[1] : '');
        const name = raw.startsWith(code) ? raw.slice(code.length).trim() : raw;
        const sessions = [...tr.cells].slice(3).map((td) => {
          const d = T.text(td.querySelector('.jugyoDate')).match(/(\d{1,2})\/(\d{1,2})/);
          const date = d && nendo ? new Date(+d[1] >= 4 ? nendo : nendo + 1, +d[1] - 1, +d[2]) : null;
          return { mark: markOf(td), date, dated: !!d };
        });
        return {
          code,
          title: name.replace(/（[^（）]*）$/, '').trim(),
          teacher: (name.match(/（([^（）]*)）$/) || [])[1] || '',
          slots: T.parseSlots(T.text(tr.cells[0])),
          rate: T.text(tr.cells[2]),
          sessions: sessions.filter((s) => s.dated)
        };
      });
  };

  const summarize = (course, threshold, now = new Date()) => {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const n = (mark) => course.sessions.filter((s) => s.mark === mark).length;
    const total = course.sessions.filter((s) => s.mark !== 'out').length;
    const open = course.sessions.filter((s) => s.mark === 'none');
    const rest = open.filter((s) => !s.date || s.date >= today).length;
    const budget = Math.floor(total * (1 - threshold / 100) + 1e-9) - n('absent');
    return {
      total,
      present: n('present'),
      absent: n('absent'),
      late: n('late'),
      early: n('early'),
      official: n('official'),
      rest,
      pending: open.length - rest, // 授業日は過ぎたが記録がまだない
      budget
    };
  };

  const classEvents = (courses, rooms, futureOnly) => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const events = [];
    for (const c of courses) {
      const dates = c.sessions.filter((s) => s.date && s.mark !== 'out' && (!futureOnly || s.date >= today)).map((s) => s.date);
      for (const { date, periods } of T.assignPeriods(dates, c.slots)) {
        const base = { location: rooms[c.title] || '', description: [c.code, c.teacher].filter(Boolean).join(' ') };
        const dayKey = `class|${c.code}|${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
        if (!periods) {
          events.push({ ...base, key: dayKey, title: `${c.title}(時限は${KASPA_SITE()}で確認)`, start: date, end: date, allDay: true });
          continue;
        }
        for (const g of T.groupConsecutive(periods)) {
          const at = (hm) => {
            const [h, m] = hm.split(':').map(Number);
            return new Date(date.getFullYear(), date.getMonth(), date.getDate(), h, m);
          };
          events.push({
            ...base,
            key: `${dayKey}|${g.join('-')}`,
            title: c.title,
            start: at(T.PERIODS[g[0]][0]),
            end: at(T.PERIODS[g[g.length - 1]][1]),
            allDay: false
          });
        }
      }
    }
    return events;
  };

  let threshold = 66.6;
  let futureOnly = true;
  let icsExport = true;
  let lastSignature = '';

  const budgetCell = (s) => {
    if (!s.total) return T.el('td', { text: '―' });
    if (s.budget < 0) return T.el('td', { class: 'kaspa-bad', text: `基準割れ(${-s.budget}回超過)` });
    if (!s.rest && !s.pending) return T.el('td', { text: '終了' });
    return T.el('td', { class: s.budget === 0 ? 'kaspa-warn' : '', text: `${Math.min(s.budget, s.rest + s.pending)}回` });
  };

  const body = (courses) =>
    T.el(
      'tbody',
      {},
      courses.map((c) => {
        const s = summarize(c, threshold);
        const num = (v) => T.el('td', { text: s.total ? String(v) : '―' });
        return T.el('tr', {}, [
          T.el('td', { class: 'kaspa-left', text: c.title, title: [c.code, c.teacher].join(' ') }),
          T.el('td', { text: c.rate || '―' }),
          num(s.present),
          T.el('td', { class: s.absent ? 'kaspa-bad' : '', text: s.total ? String(s.absent) : '―' }),
          num(s.late),
          num(s.early),
          num(s.official),
          num(s.pending),
          num(s.rest),
          budgetCell(s)
        ]);
      })
    );

  const render = () => {
    const box = area();
    const table = mainTable();
    const old = document.querySelector('.kaspa-attendance');
    if (!box || !table) return;
    const courses = readCourses(table);
    const signature = JSON.stringify([courses, threshold, new Date().toDateString()]);
    if (old && old.previousElementSibling === box && signature === lastSignature) return;
    lastSignature = signature;
    if (old) old.remove();

    // ホームで今のタームを判定するために、各授業の最初と最後の授業日を覚えておく
    const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const range = (c) => {
      const days = c.sessions.filter((x) => x.date).map((x) => iso(x.date)).sort();
      return days.length ? [[c.title, [days[0], days[days.length - 1]]]] : [];
    };
    T.save('courseDates', {
      term: T.text(document.getElementById('funcForm:kaikoNendoGakki_label')),
      dates: Object.fromEntries(courses.flatMap(range))
    });

    const input = T.el('input', { type: 'number', min: '1', max: '100', step: '0.1', value: String(threshold), class: 'kaspa-num' });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        input.blur();
      }
    });
    input.addEventListener('change', () => {
      const v = Number(input.value);
      if (v >= 1 && v <= 100) {
        threshold = v;
        T.save('attendThreshold', v);
      }
      render();
    });

    // 見出し固定の複製とずれないよう、カスパの表より下に置く
    box.after(
      T.el('div', { class: 'kaspa-attendance' }, [
        T.el('div', { class: 'kaspa-toolbar' }, [
          T.el('b', { text: '出席の集計' }),
          T.el('label', { class: 'kaspa-check' }, ['必要な出席率 ', input, ' %']),
          icsExport && T.button('授業日を.icsで保存', async () => {
            const saved = await T.load('rooms', null);
            const term = T.text(document.getElementById('funcForm:kaikoNendoGakki_label'));
            const now = mainTable();
            const events = now
              ? classEvents(readCourses(now), saved && saved.term === term ? saved.rooms : {}, futureOnly)
              : [];
            if (events.length) T.downloadIcs(`${KASPA_SITE()}_授業日.ics`, events);
            else K.toast('書き出せる授業日がありません');
          }),
          icsExport && T.check('今日以降だけ', futureOnly, (on) => {
            futureOnly = on;
          })
        ]),
        T.el('div', { class: 'kaspa-scroll' }, [
          T.el('table', { class: 'kaspa-table' }, [
            T.el('thead', {}, [
              T.el(
                'tr',
                {},
                ['授業', '出席率', '出席', '欠席', '遅刻', '早退', '公欠', '未記録', '残り', 'あと休める回数'].map((text) =>
                  T.el('th', { text })
                )
              )
            ]),
            body(courses)
          ])
        ]),
        T.el('p', {
          class: 'kaspa-sub',
          text: '「あと休める回数」は、画面の授業回数と欠席数だけから計算した目安です。遅刻・早退の扱いや必要な出席率は授業ごとに違うので、シラバスで確認してください。'
        })
      ])
    );
  };

  K.attendance = { readCourses, summarize, classEvents, mainTable };

  (async () => {
    const settings = await K.getSettings();
    if (!settings.attendance) return;
    icsExport = settings.icsExport;
    threshold = await T.load('attendThreshold', 66.6);
    T.watch(render);
  })();
})();
