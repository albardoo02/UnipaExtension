// ターム(第1〜第4)の判定
// ホームの授業一覧にはタームの情報がないので、学生時間割表を開いたときに
// 授業ごとの印(前前・前後・後前・後後)を読み取って覚えておき、ホームで使う
(() => {
  const K = globalThis.KASPA;
  if (!K || !K.T || K.termLoaded) return;
  K.termLoaded = true;
  const T = K.T;

  const NUMBER = { 前前: 1, 前後: 2, 後前: 3, 後後: 4 };
  const TERMS_KEY = 'terms'; // { "2026年度 後期": { 授業名: ターム番号(0 は通し) } }

  // ---------- 学生時間割表からの取り込み ----------
  const readTimetable = () => {
    const out = {};
    for (const fs of document.querySelectorAll('fieldset.colGakki')) {
      const label = (T.text(fs.querySelector('legend')).match(/\d{4}年度\s*[前後]期/) || [])[0];
      const infos = [...fs.querySelectorAll('.jugyo-info')];
      if (!label || !infos.length) continue;
      const found = new Map();
      for (const info of infos) {
        const title = T.text(info.querySelector('.fontB'));
        if (!title) continue;
        if (!found.has(title)) found.set(title, new Set());
        for (const s of info.querySelectorAll('.signClass')) {
          const n = NUMBER[T.text(s)];
          if (n) found.get(title).add(n);
        }
      }
      // 印がない・両方のタームにある授業は学期を通した授業
      out[label] = Object.fromEntries([...found].map(([title, ns]) => [title, ns.size === 1 ? [...ns][0] : 0]));
    }
    return out;
  };

  let lastSaved = '';
  const importTimetable = async () => {
    const read = readTimetable();
    const json = JSON.stringify(read);
    if (json === '{}' || json === lastSaved) return;
    lastSaved = json;
    const before = await T.load(TERMS_KEY, {});
    const after = { ...before, ...read };
    if (JSON.stringify(before) === JSON.stringify(after)) return;
    await T.save(TERMS_KEY, after);
    K.toast('ターム情報を取り込みました。ホームの時間割に反映されます');
  };

  // ---------- 判定 ----------
  // "2026年度 後期" → [3, 4]
  const termsOf = (label) => (/前期/.test(label) ? [1, 2] : /後期/.test(label) ? [3, 4] : []);

  // 今のターム。確かな手がかりから順に使う
  // map: 授業名 → ターム番号 / dates: 授業名 → [最初の授業日, 最後の授業日](出欠画面で覚えたもの)
  // started: 出席率が付いている(始まっている)授業名の一覧
  const currentTerm = (label, map, dates, started, now = new Date()) => {
    const [early, late] = termsOf(label);
    const year = +label.slice(0, 4);
    if (!early || !year) return null;
    // その学期の期間でなければ「今のターム」はない(前期: 4/1〜、後期: 9/20〜翌3/31)
    const [from, to] =
      early === 1 ? [new Date(year, 3, 1), new Date(year, 8, 20)] : [new Date(year, 8, 20), new Date(year + 1, 3, 1)];
    if (now < from || now >= to) return null;
    const titles = (n) => Object.keys(map).filter((t) => map[t] === n);
    const day = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const pick = (n, i) => titles(n).map((t) => dates && dates[t] && dates[t][i]).filter(Boolean).sort();
    const lateStart = pick(late, 0)[0];
    if (lateStart) return day(now) >= lateStart ? late : early;
    if (titles(late).some((t) => started.includes(t))) return late;
    // 授業日が分からないときの目安(手動で切り替えられる)
    const border = early === 1 ? new Date(year, 5, 8) : new Date(year, 11, 1);
    return now >= border ? late : early;
  };

  K.term = { readTimetable, termsOf, currentTerm, load: () => T.load(TERMS_KEY, {}) };

  (async () => {
    const { termSplit } = await K.getSettings();
    if (!termSplit) return;
    T.watch(() => {
      if (document.querySelector('fieldset.colGakki .jugyo-info')) importTimetable();
    });
  })();
})();
