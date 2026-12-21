// 画面改善の各機能で使う道具(日付・カレンダー・部品づくり)
(() => {
  const K = globalThis.KASPA;
  if (!K || K.T) return;
  const T = (K.T = {});

  T.text = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');

  // 部品を作る。文字は必ず textContent で入れる(カスパの文字列を HTML として解釈しない)
  T.el = (tag, props = {}, children = []) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k in e) e[k] = v;
      else e.setAttribute(k, v);
    }
    for (const c of children) if (c) e.append(c);
    return e;
  };
  T.button = (text, onclick, extra = '') =>
    T.el('button', { type: 'button', class: `kaspa-btn ${extra}`.trim(), text, onclick });
  T.check = (text, checked, onchange) => {
    const box = T.el('input', { type: 'checkbox', checked });
    box.addEventListener('change', () => onchange(box.checked));
    return T.el('label', { class: 'kaspa-check' }, [box, ` ${text}`]);
  };

  // ---------- 保存(この PC の Chrome 内だけ) ----------
  T.load = async (key, fallback) => {
    if (globalThis.__kaspaShim) return (globalThis.__kaspaShim.store || {})[key] ?? fallback;
    try {
      const v = (await chrome.storage.local.get(key))[key];
      return v === undefined ? fallback : v;
    } catch (e) {
      return fallback;
    }
  };
  T.save = async (key, value) => {
    if (globalThis.__kaspaShim) {
      (globalThis.__kaspaShim.store ||= {})[key] = value;
      return;
    }
    try {
      await chrome.storage.local.set({ [key]: value });
    } catch (e) {
      // 保存できなくても画面の動作は続ける
    }
  };

  // ---------- 画面の変化の監視 ----------
  // カスパは Ajax で画面を描き直すので、落ち着いたところで fn を呼び直す。
  // fn は何度呼ばれても同じ結果になり、変化がなければ DOM を書き換えないこと
  T.watch = (fn) => {
    let timer = null;
    const run = () => {
      timer = null;
      if (K.isJobRunning()) return;
      try {
        fn();
      } catch (e) {
        console.warn(`[${KASPA_SITE()}拡張]`, e);
      }
    };
    const schedule = () => {
      if (!timer) timer = setTimeout(run, 300);
    };
    new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
    run();
  };

  // ---------- 日付 ----------
  // "2026/12/04(金) 23:59" / "2026/12/04" → { date, allDay }
  T.parseDate = (s) => {
    const m = String(s || '').match(/(\d{4})\/(\d{1,2})\/(\d{1,2})(?:\s*[（(].[）)])?(?:\s+(\d{1,2}):(\d{2}))?/);
    if (!m) return null;
    const allDay = m[4] === undefined;
    return {
      date: new Date(+m[1], +m[2] - 1, +m[3], allDay ? 23 : +m[4], allDay ? 59 : +m[5]),
      allDay
    };
  };

  // 期限までの残り。level: over / today / soon / near / far
  T.remaining = (date, now = new Date()) => {
    const day = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const days = Math.round((day(date) - day(now)) / 86400000);
    if (date < now) return { days, level: 'over', label: '期限切れ' };
    if (days === 0) {
      const h = Math.floor((date - now) / 3600000);
      return { days, level: 'today', label: h >= 1 ? `今日まで(あと${h}時間)` : '今日まで(1時間以内)' };
    }
    if (days === 1) return { days, level: 'soon', label: '明日まで' };
    return { days, level: days <= 3 ? 'soon' : days <= 7 ? 'near' : 'far', label: `あと${days}日` };
  };

  const WEEK = '日月火水木金土';
  const pad = (n) => String(n).padStart(2, '0');
  T.formatDate = (d, allDay) =>
    `${d.getMonth() + 1}/${d.getDate()}(${WEEK[d.getDay()]})` +
    (allDay ? '' : ` ${d.getHours()}:${pad(d.getMinutes())}`);

  // ---------- 時限 ----------
  // カスパの日表示・学生時間割表で確認した時刻(日本時間)
  T.PERIODS = {
    1: ['09:00', '10:30'],
    2: ['10:40', '12:10'],
    3: ['13:00', '14:30'],
    4: ['14:40', '16:10'],
    5: ['16:20', '17:50'],
    6: ['18:00', '19:30']
  };
  // 授業ごとの色(0〜count-1)を決める。授業名から選び、重なったら空いている隣の色にずらす。
  // 授業が count より多いときだけ、同じ色を使い回す
  T.assignColors = (titles, count) => {
    const out = new Map();
    const used = new Set();
    for (const title of [...new Set(titles)].sort()) {
      let h = 5381;
      for (const ch of title) h = (Math.imul(h, 33) ^ ch.codePointAt(0)) >>> 0;
      let c = h % count;
      if (used.size < count) while (used.has(c)) c = (c + 1) % count;
      used.add(c);
      out.set(title, c);
    }
    return out;
  };

  // "月4 火4" / "月 4／火 4" → [{ day: '月', period: 4 }, ...]
  T.parseSlots = (s) =>
    [...String(s || '').matchAll(/([月火水木金土日])\s*(\d+)/g)].map((m) => ({ day: m[1], period: +m[2] }));

  // 授業日の一覧と時間割から、各日の時限を決める。
  // 振替などで決めきれない日は periods: null(時刻不明)にする
  T.assignPeriods = (dates, slots) => {
    const out = [];
    const byDate = new Map();
    for (const d of dates) byDate.set(d.getTime(), (byDate.get(d.getTime()) || 0) + 1);
    const allSamePeriod = slots.length > 0 && slots.every((s) => s.period === slots[0].period);
    const allSameDay = slots.length > 0 && slots.every((s) => s.day === slots[0].day);
    for (const [time, count] of byDate) {
      const date = new Date(time);
      const todays = slots
        .filter((s) => s.day === WEEK[date.getDay()])
        .map((s) => s.period)
        .sort((a, b) => a - b);
      let periods = null;
      if (todays.length && count === todays.length) periods = todays;
      else if (todays.length === 1) periods = todays;
      else if (!todays.length && allSameDay && count === slots.length) {
        periods = slots.map((s) => s.period).sort((a, b) => a - b); // 丸ごと別の曜日に振り替え
      } else if (!todays.length && allSamePeriod && count === 1) periods = [slots[0].period];
      if (periods && periods.some((p) => !T.PERIODS[p])) periods = null;
      out.push({ date, periods });
    }
    return out;
  };

  // [1,2,4] → [[1,2],[4]]
  T.groupConsecutive = (list) =>
    list.reduce((acc, p) => {
      const last = acc[acc.length - 1];
      if (last && last[last.length - 1] + 1 === p) last.push(p);
      else acc.push([p]);
      return acc;
    }, []);

  // ---------- カレンダー(.ics) ----------
  const icsEscape = (s) =>
    String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  // 1 行 75 バイトまで(文字の途中で切らない)
  const icsFold = (line) => {
    const enc = new TextEncoder();
    const parts = [];
    let cur = '';
    let size = 0;
    for (const ch of line) {
      const n = enc.encode(ch).length;
      if (size + n > (parts.length ? 74 : 75)) {
        parts.push(cur);
        cur = '';
        size = 0;
      }
      cur += ch;
      size += n;
    }
    parts.push(cur);
    return parts.join('\r\n ');
  };
  const icsDay = (d) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  // 画面の日時は日本時間なので、PC の時間帯によらず JST として UTC に直す
  const icsTime = (d) =>
    new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() - 9, d.getMinutes()))
      .toISOString()
      .replace(/[-:]|\.\d{3}/g, '');
  // 同じ予定には同じ ID を付け、取り込み直しても二重にならないようにする
  const icsUid = (key) => {
    let a = 0x811c9dc5;
    let b = 5381;
    for (const ch of key) {
      const c = ch.codePointAt(0);
      a = Math.imul(a ^ c, 0x01000193) >>> 0;
      b = (Math.imul(b, 33) + c) >>> 0;
    }
    return `${a.toString(16)}${b.toString(16)}@kaspa-ext`;
  };

  // events: { key, title, start, end, allDay, location, description, alarmDays }
  T.buildIcs = (events, now = new Date()) => {
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//kaspa-ext//JA', 'CALSCALE:GREGORIAN'];
    const stamp = now.toISOString().replace(/[-:]|\.\d{3}/g, '');
    for (const e of events) {
      lines.push('BEGIN:VEVENT', `UID:${icsUid(e.key)}`, `DTSTAMP:${stamp}`);
      if (e.allDay) {
        const next = new Date(e.start.getFullYear(), e.start.getMonth(), e.start.getDate() + 1);
        lines.push(`DTSTART;VALUE=DATE:${icsDay(e.start)}`, `DTEND;VALUE=DATE:${icsDay(next)}`);
      } else {
        lines.push(`DTSTART:${icsTime(e.start)}`, `DTEND:${icsTime(e.end)}`);
      }
      lines.push(`SUMMARY:${icsEscape(e.title)}`);
      if (e.location) lines.push(`LOCATION:${icsEscape(e.location)}`);
      if (e.description) lines.push(`DESCRIPTION:${icsEscape(e.description)}`);
      if (e.alarmDays) {
        lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEscape(e.title)}`, `TRIGGER:-P${e.alarmDays}D`, 'END:VALARM');
      }
      lines.push('END:VEVENT');
    }
    lines.push('END:VCALENDAR');
    return lines.map(icsFold).join('\r\n') + '\r\n';
  };

  T.deadlineEvent = (title, parsed, course, key) => ({
    key: `deadline|${key}`,
    title: `【締切】${title}`,
    start: parsed.allDay ? parsed.date : new Date(parsed.date.getTime() - 30 * 60000),
    end: parsed.date,
    allDay: parsed.allDay,
    description: course || '',
    alarmDays: 1
  });

  T.downloadIcs = (name, events) => {
    const url = URL.createObjectURL(new Blob([T.buildIcs(events)], { type: 'text/calendar;charset=utf-8' }));
    T.el('a', { href: url, download: name }).click(); // 画面には足さない(カスパのクリック処理を動かさない)
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    K.toast(`${events.length}件を ${name} に書き出しました`);
  };
})();
