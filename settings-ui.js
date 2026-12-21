// 設定の一覧を画面に並べ、保存と連動させる(ポップアップと設定ページで共通)
(() => {
  const { GROUPS, ITEMS, FIELDS, DEFAULTS, resolve } = globalThis.KASPA_SETTINGS;

  const el = (tag, props = {}, children = []) => {
    const e = Object.assign(document.createElement(tag), props);
    e.append(...children.filter(Boolean));
    return e;
  };

  // フォントの選択肢。総称は PC に合わせてブラウザが選ぶ
  const GENERIC_FONTS = [
    ['sans-serif', 'ゴシック体(標準)'],
    ['serif', '明朝体(標準)'],
    ['monospace', '等幅(標準)']
  ];
  const cssFont = (name) =>
    !name ? '' : GENERIC_FONTS.some(([v]) => v === name) ? name : `"${name.replace(/["\\]/g, '')}", sans-serif`;
  // この PC に入っているフォント(chrome.fontSettings。使えなければ空)
  let fontList = null;
  const loadFonts = () =>
    (fontList ||= new Promise((resolve) => {
      try {
        chrome.fontSettings.getFontList((list) =>
          // CSS には fontId(英語名のことが多い)を使い、表示は displayName(日本語名)にする
          resolve(
            [...new Map((list || []).map((f) => [f.fontId, f.displayName || f.fontId]))]
              .map(([id, name]) => ({ id, name }))
              .sort((a, b) => a.name.localeCompare(b.name, 'ja'))
          )
        );
      } catch (e) {
        resolve([]);
      }
    }));

  const depthOf = (item) => (item.parent ? 1 + depthOf(ITEMS.find((i) => i.key === item.parent)) : 0);

  // root に項目を並べる。full: 説明と下位の項目も出す
  // 一時停止のボタン(ポップアップと設定ページで共通)。押すたびに止める/再開するを切り替える
  globalThis.mountPause = async ({ button, title, note }) => {
    const { isPaused, setPaused, PAUSE_KEY } = globalThis.KASPA_SETTINGS;
    const show = (paused) => {
      button.textContent = paused ? '再開する' : `一時停止して元の${KASPA_SITE()}に戻す`;
      button.classList.toggle('paused', paused);
      if (title) title.textContent = paused ? `${KASPA_SITE()}拡張は一時停止中です` : `${KASPA_SITE()}拡張は動いています`;
      if (note) {
        note.textContent = paused
          ? '設定はそのまま残っています。再開すると元どおりに動きます。'
          : `設定はそのまま、すべての機能と見た目を止めて元の${KASPA_SITE()}に戻します。テーマやフォントはすぐ、ほかの機能は次に画面を開いたときから止まります。`;
      }
      document.documentElement.classList.toggle('kaspa-paused', paused);
    };
    button.addEventListener('click', async () => setPaused(!(await isPaused())));
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes[PAUSE_KEY]) show(!!changes[PAUSE_KEY].newValue);
    });
    show(await isPaused());
  };

  globalThis.mountSettings = async ({ root, status, full }) => {
    const boxes = new Map();
    const inputs = new Map(); // チェックボックス以外の項目
    let folder = null;
    let last = DEFAULTS; // 最後に表示した設定(フォント一覧が後から届いたときに選び直す)
    let timer = null;

    const say = (text, isError) => {
      status.textContent = text;
      status.classList.toggle('error', !!isError);
      clearTimeout(timer);
      if (!isError) timer = setTimeout(() => (status.textContent = ''), 4000);
    };

    const show = (values) => {
      last = values;
      for (const [key, box] of boxes) box.checked = !!values[key];
      if (folder && document.activeElement !== folder) folder.value = values.rootFolder;
      for (const [key, input] of inputs) {
        if (document.activeElement !== input) {
          // 一覧にないフォント(消したものなど)も、選ばれていることがわかるよう足しておく
          // (一覧が届く前は、まだ判断しない)
          const ready = input.dataset.ready === '1';
          if (ready && values[key] && ![...input.options].some((o) => o.value === values[key])) {
            input.append(el('option', { value: values[key], textContent: `${values[key]}(見つかりません)` }));
          }
          input.value = values[key];
          if (input.kaspaLabel) input.kaspaLabel();
        }
        if (key === 'font' && preview) preview.style.fontFamily = cssFont(values[key]);
        // when の条件に合わないときは操作できなくする
        const f = FIELDS.find((x) => x.key === key);
        input.disabled = !!f.when && Object.entries(f.when).some(([k, v]) => values[k] !== v);
      }
      // 親がオフの項目は、選択を残したまま操作できなくする
      const effective = resolve(values);
      for (const item of ITEMS) {
        const box = boxes.get(item.key);
        if (box) box.disabled = !!item.parent && !effective[item.parent];
      }
    };
    const refresh = async () => show(await chrome.storage.sync.get(DEFAULTS));

    const save = async (change) => {
      try {
        await chrome.storage.sync.set(change);
        const live = Object.keys(change).every((k) => ['theme', 'themeColor', 'font', 'headerHeight'].includes(k));
        say(live ? `保存しました。開いている${KASPA_SITE()}のページにもすぐ反映されます` : `保存しました。${KASPA_SITE()}のページを再読み込みすると反映されます`);
      } catch (e) {
        say('保存できませんでした。少し待ってからやり直してください', true);
      }
      await refresh();
    };

    const row = (item) => {
      const box = el('input', { type: 'checkbox', id: item.key });
      box.addEventListener('change', () => save({ [item.key]: box.checked }));
      boxes.set(item.key, box);
      let note = null;
      if (full) {
        note = el('span', { className: 'note', id: `${item.key}-note`, textContent: globalThis.KASPA_SETTINGS.fill(item.note) });
        box.setAttribute('aria-describedby', note.id);
      }
      const label = el('label', { className: 'item', htmlFor: item.key }, [
        box,
        el('span', { className: 'text' }, [el('span', { className: 'name', textContent: item.label }), note])
      ]);
      label.style.setProperty('--depth', full ? depthOf(item) : 0);
      return label;
    };

    let preview = null;
    const field = (f) => {
      let input;
      if (f.type === 'font') {
        input = el('select', { id: f.key }, [
          el('option', { value: '', textContent: 'そのまま' }),
          ...GENERIC_FONTS.map(([value, text]) => el('option', { value, textContent: text }))
        ]);
        loadFonts().then((fonts) => {
          const group = el(
            'optgroup',
            { label: 'この PC のフォント' },
            fonts.map(({ id, name }) => {
              const o = el('option', { value: id, textContent: name });
              o.style.fontFamily = cssFont(id);
              return o;
            })
          );
          input.append(group);
          input.dataset.ready = '1';
          show(last);
        });
        if (full) preview = el('div', { className: 'font-preview', textContent: `${KASPA_SITE()}の文字はこう見えます。Aa あア亜 0123` });
      } else if (f.type === 'select') {
        input = el(
          'select',
          { id: f.key },
          f.options.map(([value, text]) => el('option', { value, textContent: text }))
        );
      } else if (f.type === 'range') {
        input = el('input', { type: 'range', id: f.key, min: f.min, max: f.max, step: f.step });
        const out = el('output', { htmlFor: f.key, className: 'range-value' });
        const label = () => (out.textContent = `${input.value}${f.unit || ''}`);
        input.addEventListener('input', label);
        input.kaspaLabel = label;
        input.kaspaWrap = el('div', { className: 'range-row' }, [input, out]);
      } else {
        input = el('input', { type: f.type, id: f.key });
      }
      // 色やつまみはドラッグ中に何度も保存しないよう、決まったとき(change)だけ保存する
      input.addEventListener('change', () => save({ [f.key]: f.type === 'range' ? Number(input.value) : input.value }));
      inputs.set(f.key, input);
      return el('div', { className: `field field-${f.type}` }, [
        el('label', { htmlFor: f.key, className: 'name', textContent: f.label }),
        input.kaspaWrap || input,
        f.type === 'font' && preview,
        full && el('span', { className: 'note', textContent: globalThis.KASPA_SETTINGS.fill(f.note) })
      ]);
    };

    for (const group of GROUPS) {
      const items = group.items.filter((i) => full || i.popup);
      const fields = (group.fields || []).filter((f) => full || f.popup);
      if (!items.length && !fields.length) continue;
      const section = el('section', {}, [
        full && el('h2', { textContent: group.title }),
        ...items.map(row),
        ...fields.map(field)
      ]);
      if (full && group.items.some((i) => i.key === 'bulkDownload')) {
        folder = el('input', { type: 'text', id: 'rootFolder', spellcheck: false, placeholder: KASPA_SITE() });
        folder.addEventListener('change', () => {
          const value = folder.value.trim();
          folder.value = value;
          save({ rootFolder: value }); // 空ならサイトの呼び名を使う
        });
        section.append(
          el('div', { className: 'field' }, [
            el('label', { htmlFor: 'rootFolder', className: 'name', textContent: '保存フォルダ名' }),
            folder,
            el('span', { className: 'note', textContent: `ダウンロードフォルダ/〈この名前〉/授業名/ に保存します。空のときは「${KASPA_SITE()}」です。` })
          ])
        );
      }
      root.append(section);
    }

    await refresh();
    // ポップアップと設定ページを同時に開いているときも表示をそろえる
    chrome.storage.onChanged.addListener((_, area) => {
      if (area === 'sync') refresh();
    });
    return { reset: () => save({ ...DEFAULTS }) };
  };
})();
