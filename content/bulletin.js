// 掲示板で、画面に出ている掲示をその場で絞り込む(通信はしない)
(() => {
  const K = globalThis.KASPA;
  if (!K || !K.T || K.bulletinLoaded) return;
  K.bulletinLoaded = true;
  const T = K.T;

  const tabs = () => document.getElementById('funcForm:tabArea');
  const items = () =>
    [...(tabs() ? tabs().querySelectorAll('dl.keiji') : [])].map((dl) => {
      const link = dl.querySelector('a.ui-commandlink');
      return {
        // 1件分(件名・ボタン・区切り線)を包む要素
        box: dl.parentElement.querySelectorAll('dl.keiji').length === 1 ? dl.parentElement : dl,
        panel: dl.closest('.ui-tabs-panel'),
        text: T.text(dl).normalize('NFKC').toLowerCase(),
        unread: !!link && link.classList.contains('fontBold'),
        important: !!dl.querySelector('.iconColorAttention:not(.hiddenStyle)')
      };
    });

  const state = { query: '', unread: false, important: false };
  let bar = null;

  const apply = () => {
    if (!bar) return;
    const words = state.query.normalize('NFKC').toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    let total = 0;
    for (const i of items()) {
      const ok =
        words.every((w) => i.text.includes(w)) && (!state.unread || i.unread) && (!state.important || i.important);
      i.box.classList.toggle('kaspa-hidden', !ok);
      // 裏のタブにある掲示は件数に入れない
      if (!i.panel || K.isVisible(i.panel)) {
        total++;
        if (ok) shown++;
      }
    }
    const label = `${shown} / ${total}件`;
    const count = bar.querySelector('.kaspa-count');
    if (count.textContent !== label) count.textContent = label;
  };

  const render = () => {
    const t = tabs();
    if (!t || !t.querySelector('dl.keiji')) return;
    if (!bar || !document.body.contains(bar)) {
      const input = T.el('input', {
        type: 'search',
        class: 'kaspa-search',
        placeholder: '表示中の掲示を絞り込み(件名・差出人)',
        value: state.query
      });
      input.addEventListener('input', () => {
        state.query = input.value;
        apply();
      });
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') e.preventDefault(); // いちぽるの検索を動かさない
      });
      bar = T.el('div', { class: 'kaspa-toolbar' }, [
        input,
        T.check('未読だけ', state.unread, (on) => {
          state.unread = on;
          apply();
        }),
        T.check('重要だけ', state.important, (on) => {
          state.important = on;
          apply();
        }),
        T.el('span', { class: 'kaspa-count' }),
        T.el('span', { class: 'kaspa-sub', text: '「すべて表示する」を押していない掲示は対象外です' })
      ]);
      t.before(bar);
    }
    apply();
  };

  (async () => {
    const { bulletin } = await K.getSettings();
    if (!bulletin) return;
    T.watch(render);
    // タブの切り替えは要素の増減を伴わないので、クリック後に件数を数え直す
    document.addEventListener('click', (e) => {
      if (e.target.closest && e.target.closest('.ui-tabs-nav')) setTimeout(apply, 300);
    });
  })();
})();
