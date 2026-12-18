// 設定の一覧を画面に並べ、保存と連動させる(ポップアップと設定ページで共通)
(() => {
  const { GROUPS, ITEMS, FIELDS, DEFAULTS, resolve } = globalThis.KASPA_SETTINGS;

  const el = (tag, props = {}, children = []) => {
    const e = Object.assign(document.createElement(tag), props);
    e.append(...children.filter(Boolean));
    return e;
  };

  const depthOf = (item) => (item.parent ? 1 + depthOf(ITEMS.find((i) => i.key === item.parent)) : 0);

  // root に項目を並べる。full: 説明と下位の項目も出す
  globalThis.mountSettings = async ({ root, status, full }) => {
    const boxes = new Map();
    const inputs = new Map(); // チェックボックス以外の項目
    let folder = null;
    let timer = null;

    const say = (text, isError) => {
      status.textContent = text;
      status.classList.toggle('error', !!isError);
      clearTimeout(timer);
      if (!isError) timer = setTimeout(() => (status.textContent = ''), 4000);
    };

    const show = (values) => {
      for (const [key, box] of boxes) box.checked = !!values[key];
      if (folder && document.activeElement !== folder) folder.value = values.rootFolder;
      for (const [key, input] of inputs) {
        if (document.activeElement !== input) input.value = values[key];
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
        const live = Object.keys(change).every((k) => k === 'theme' || k === 'themeColor');
        say(live ? '保存しました。開いているカスパのページにもすぐ反映されます' : '保存しました。カスパのページを再読み込みすると反映されます');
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
        note = el('span', { className: 'note', id: `${item.key}-note`, textContent: item.note });
        box.setAttribute('aria-describedby', note.id);
      }
      const label = el('label', { className: 'item', htmlFor: item.key }, [
        box,
        el('span', { className: 'text' }, [el('span', { className: 'name', textContent: item.label }), note])
      ]);
      label.style.setProperty('--depth', full ? depthOf(item) : 0);
      return label;
    };

    const field = (f) => {
      let input;
      if (f.type === 'select') {
        input = el(
          'select',
          { id: f.key },
          f.options.map(([value, text]) => el('option', { value, textContent: text }))
        );
      } else {
        input = el('input', { type: f.type, id: f.key });
      }
      // 色はドラッグ中に何度も保存しないよう、決まったとき(change)だけ保存する
      input.addEventListener('change', () => save({ [f.key]: input.value }));
      inputs.set(f.key, input);
      return el('div', { className: `field field-${f.type}` }, [
        el('label', { htmlFor: f.key, className: 'name', textContent: f.label }),
        input,
        full && el('span', { className: 'note', textContent: f.note })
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
        folder = el('input', { type: 'text', id: 'rootFolder', spellcheck: false });
        folder.addEventListener('change', () => {
          const value = folder.value.trim() || DEFAULTS.rootFolder;
          folder.value = value;
          save({ rootFolder: value });
        });
        section.append(
          el('div', { className: 'field' }, [
            el('label', { htmlFor: 'rootFolder', className: 'name', textContent: '保存フォルダ名' }),
            folder,
            el('span', { className: 'note', textContent: 'ダウンロードフォルダ/〈この名前〉/授業名/ に保存します。' })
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
