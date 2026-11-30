// ホームに、期限の近い順の一覧と週の時間割をまとめて表示する
// ホームの画面に元から入っている情報だけを使い、通信はしない
(() => {
  const K = globalThis.KASPA;
  if (!K || !K.T || K.homeBoardLoaded) return;
  K.homeBoardLoaded = true;
  const T = K.T;
  const CP_TITLE = 'クラスプロファイルトップ画面を表示します。';
  const lessonAreas = () => [...document.querySelectorAll('#portalLessonList .lessonArea')];
  const cpButton = (area) => [...area.querySelectorAll('button')].find((b) => b.title === CP_TITLE);

  const readDeadlines = () =>
    [...document.querySelectorAll('.dispTab_2 .ui-datalist-item')]
      .map((li) => {
        const label = li.querySelector('.textLimitdate');
        const dates = [...li.querySelectorAll('.textDate')];
        // 「期限」より後ろにある日付が期限
        const limit = label && dates.find((d) => label.compareDocumentPosition(d) & Node.DOCUMENT_POSITION_FOLLOWING);
        const parsed = limit && T.parseDate(T.text(limit));
        const link = li.querySelector('a.textTitle');
        if (!parsed || !link) return null;
        const from = [...li.querySelectorAll('.textFrom')].map(T.text).find((s) => /[^\s[\]：／]/.test(s)) || '';
        return { kind: T.text(li.querySelector('.signPortal')), title: T.text(link), from, parsed, link };
      })
      .filter(Boolean)
      .sort((a, b) => a.parsed.date - b.parsed.date);

  const readLessons = () =>
    lessonAreas().map((area, index) => {
      const head = T.text(area.querySelector('.lessonHead'));
      return {
        index,
        title: T.text(area.querySelector('.lessonTitle')),
        slots: T.parseSlots([...area.querySelectorAll('.lessonHead .period')].map(T.text).join(' ')),
        room: [...area.querySelectorAll('.lessonDetail > div')].map(T.text).filter(Boolean).join(' '),
        rate: (head.match(/出席率\s*[:：]\s*([\d.]+)/) || [])[1] || '',
        isNew: !!area.querySelector('.cpBtnNew'),
        notices: area.querySelectorAll('.lessonKeijiArea .signPortal').length
      };
    });

  // 描き直しで要素が入れ替わるので、押すときに探し直す
  const openLesson = (lesson) => {
    if (K.isAjaxBusy() || K.isJobRunning()) return;
    const area = lessonAreas()[lesson.index];
    const btn = area && T.text(area.querySelector('.lessonTitle')) === lesson.title && cpButton(area);
    if (btn) btn.click();
    else K.toast('授業のボタンが見つかりませんでした。画面を開き直してください');
  };
  const openDeadline = (item) => {
    if (K.isAjaxBusy() || K.isJobRunning()) return;
    const now = readDeadlines().find((d) => d.kind === item.kind && d.title === item.title);
    if (now) now.link.click();
  };

  const deadlineList = (items) => {
    if (!items.length) return T.el('p', { class: 'kaspa-empty', text: 'ホームに出ている期限はありません' });
    return T.el(
      'ul',
      { class: 'kaspa-deadlines' },
      items.map((d) => {
        const r = T.remaining(d.parsed.date);
        return T.el('li', { class: `kaspa-lv-${r.level}` }, [
          T.el('span', { class: 'kaspa-badge', text: r.label }),
          T.el('span', { class: 'kaspa-date', text: T.formatDate(d.parsed.date, d.parsed.allDay) }),
          T.el('button', {
            type: 'button',
            class: 'kaspa-link',
            text: d.title,
            title: 'カスパで開く',
            onclick: () => openDeadline(d)
          }),
          T.el('span', { class: 'kaspa-sub', text: [d.kind, d.from].filter(Boolean).join(' / ') })
        ]);
      })
    );
  };

  const lessonChip = (l) =>
    T.el('div', { class: 'kaspa-lesson' }, [
      T.el('button', {
        type: 'button',
        class: 'kaspa-link',
        text: l.title,
        title: `${l.title} のクラスプロファイルを開く`,
        onclick: () => openLesson(l)
      }),
      view === 'all' && l.term ? T.el('span', { class: 'kaspa-termtag', text: `第${l.term}` }) : null,
      l.isNew ? T.el('span', { class: 'kaspa-new', text: 'NEW' }) : null,
      l.room ? T.el('div', { class: 'kaspa-sub', text: l.room.replace(/（\d+名）/g, '') }) : null,
      l.rate || l.notices
        ? T.el('div', {
            class: 'kaspa-sub',
            text: [l.rate && `出席率 ${l.rate}%`, l.notices && `お知らせ ${l.notices}`].filter(Boolean).join(' ・ ')
          })
        : null
    ]);

  const timetable = (lessons) => {
    const slots = lessons.flatMap((l) => l.slots);
    const days = [...'月火水木金'].concat([...'土日'].filter((d) => slots.some((s) => s.day === d)));
    const maxPeriod = Math.max(5, ...slots.map((s) => s.period));
    const today = '日月火水木金土'[new Date().getDay()];
    const cls = (d) => (d === today ? 'kaspa-today' : '');
    const head = T.el('tr', {}, [T.el('th'), ...days.map((d) => T.el('th', { class: cls(d), text: d }))]);
    const rows = [];
    for (let p = 1; p <= maxPeriod; p++) {
      const time = T.PERIODS[p];
      rows.push(
        T.el('tr', {}, [
          T.el('th', {}, [String(p), time ? T.el('div', { class: 'kaspa-sub', text: `${time[0]}-${time[1]}` }) : null]),
          ...days.map((d) =>
            T.el(
              'td',
              { class: cls(d) },
              lessons.filter((l) => l.slots.some((s) => s.day === d && s.period === p)).map(lessonChip)
            )
          )
        ])
      );
    }
    const others = lessons.filter((l) => !l.slots.length);
    return T.el('div', {}, [
      T.el('div', { class: 'kaspa-scroll' }, [
        T.el('table', { class: 'kaspa-timetable' }, [T.el('thead', {}, [head]), T.el('tbody', {}, rows)])
      ]),
      others.length
        ? T.el('div', { class: 'kaspa-others' }, [T.el('b', { text: '集中など' }), ...others.map(lessonChip)])
        : null
    ]);
  };

  // 表示するタームの切り替え
  const termBar = (terms, current) =>
    T.el('div', { class: 'kaspa-termbar', role: 'group', 'aria-label': '表示するターム' }, [
      ...[...terms.map((n) => [n, `第${n}ターム${n === current ? '(今)' : ''}`]), ['all', 'すべて']].map(([value, text]) => {
        const b = T.button(text, () => {
          view = value;
          render();
        }, view === value ? 'kaspa-btn-primary' : '');
        b.setAttribute('aria-pressed', String(view === value));
        return b;
      })
    ]);

  // 学生時間割表をまだ開いていない学期の案内
  const termHint = () =>
    T.el('div', { class: 'kaspa-termbar' }, [
      T.el('span', { class: 'kaspa-sub', text: 'ターム別に分けるには、学生時間割表を一度開いてください(学期ごとに1回)。' }),
      T.button('学生時間割表を開く', () => {
        if (K.isAjaxBusy() || K.isJobRunning()) return;
        const link = [...document.querySelectorAll('a.ui-menuitem-link')].find((a) => T.text(a) === '学生時間割表');
        if (link) link.click();
        else K.toast('メニューの「学生時間割表」が見つかりませんでした');
      })
    ]);

  const deadlineSection = (deadlines) => [
    T.el('div', { class: 'kaspa-board-head' }, [
      T.el('h3', { text: '締切' }),
      settings.icsExport && deadlines.length
        ? T.button('締切を.icsで保存', () =>
            T.downloadIcs(
              'カスパ_締切.ics',
              readDeadlines().map((d) => T.deadlineEvent(d.title, d.parsed, d.from, `home|${d.kind}|${d.title}|${d.from}`))
            )
          )
        : null
    ]),
    deadlineList(deadlines),
    T.el('p', { class: 'kaspa-sub', text: 'カスパのホームに出ている期限だけです。授業ごとの課題は各授業の課題提出で確認してください。' })
  ];

  const timetableSection = (lessons, term, terms, current) => [
    T.el('div', { class: 'kaspa-board-head' }, [
      T.el('h3', { text: '時間割' }),
      !settings.termSplit ? null : terms.length ? termBar(terms, current) : term ? termHint() : null
    ]),
    timetable(lessons)
  ];

  let settings = {};
  let open = true;
  let lastSignature = '';
  let view = null; // null: 自動(今のターム) / ターム番号 / 'all'
  let viewLabel = '';
  let termMaps = {};
  let courseDates = null;
  const render = () => {
    const wrap = document.getElementById('mainWrapBottomPortal');
    if (!wrap || !document.querySelector('#funcForm .infoBtn')) return;
    const allLessons = readLessons();
    const deadlines = readDeadlines();
    if (!allLessons.length && !deadlines.length) return; // 描き直しの途中
    const term = T.text(document.querySelector('#portalCont .currentNendo'));
    const map = settings.termSplit ? termMaps[term] : undefined;
    const terms = map ? K.term.termsOf(term) : [];
    const dates = courseDates && courseDates.term === term ? courseDates.dates : null;
    const started = allLessons.filter((l) => l.rate).map((l) => l.title);
    const current = terms.length ? K.term.currentTerm(term, map, dates, started) : null;
    if (viewLabel !== term) {
      viewLabel = term; // 学期を切り替えたら自動に戻す
      view = null;
    }
    if (!terms.length) view = 'all';
    else if (view === null) view = current || 'all';
    // 印のない授業(通し・集中)と、取り込み後に増えた授業は、どのタームでも出す
    for (const l of allLessons) l.term = (map && map[l.title]) || 0;
    const lessons = allLessons.filter((l) => view === 'all' || !l.term || l.term === view);

    const signature = JSON.stringify([
      view,
      current,
      !!map,
      new Date().toDateString(),
      term,
      lessons,
      deadlines.map((d) => [d.kind, d.title, d.parsed.date.getTime()])
    ]);
    const board = wrap.querySelector(':scope > .kaspa-board');
    if (board && signature === lastSignature) return;
    lastSignature = signature;

    const { boardDeadlines, boardTimetable } = settings;
    const heading = [boardDeadlines && '締切', boardTimetable && '時間割'].filter(Boolean).join('と');
    const details = T.el('details', { class: 'kaspa-board', open }, [
      T.el('summary', { text: `${heading}${term ? `(${term})` : ''}` }),
      ...(boardDeadlines ? deadlineSection(deadlines) : []),
      ...(boardTimetable ? timetableSection(lessons, term, terms, current) : [])
    ]);
    details.addEventListener('toggle', () => {
      open = details.open;
      T.save('boardOpen', open);
    });
    if (board) board.replaceWith(details);
    else wrap.prepend(details);

    // カレンダー書き出し(出欠画面)で教室を付けるために覚えておく
    if (term && allLessons.length) {
      T.save('rooms', { term, rooms: Object.fromEntries(allLessons.filter((l) => l.room).map((l) => [l.title, l.room])) });
    }
  };

  (async () => {
    settings = await K.getSettings();
    if (!settings.homeBoard || (!settings.boardDeadlines && !settings.boardTimetable)) return;
    open = await T.load('boardOpen', true);
    termMaps = await K.term.load();
    courseDates = await T.load('courseDates', null);
    T.watch(render);
  })();
})();
