// 設定ページ: カスパのヘッダー画像を、好きな画像の一部に差し替える
// 画像は PC の中で切り抜いて chrome.storage.local に保存する(どこにも送らない)
(() => {
  const KEY = 'headerImage';
  // よくある画面幅 1920px と、設定のヘッダーの高さ(元は 60px)から縦横比を決めて切り抜き、
  // 高解像度の画面でもぼやけないよう 2 倍の大きさで保存する
  const SCREEN_W = 1920;
  const OUT_W = SCREEN_W * 2;
  let RATIO = SCREEN_W / 60;

  const el = (tag, props = {}, children = []) => {
    const e = Object.assign(document.createElement(tag), props);
    e.append(...children.filter(Boolean));
    return e;
  };

  globalThis.mountHeaderImage = async ({ after, say }) => {
    const preview = el('div', { className: 'header-preview' });
    const file = el('input', { type: 'file', accept: 'image/*', id: 'headerImageFile' });
    const remove = el('button', { type: 'button', textContent: '元の画像に戻す' });

    const stageImg = el('img', { alt: '' });
    const box = el('div', { className: 'crop-box', tabIndex: 0, title: 'ドラッグで動かせます(矢印キーでも動きます)' });
    const stage = el('div', { className: 'crop-stage' }, [stageImg, box]);
    const size = el('input', { type: 'range', min: '20', max: '100', value: '100', id: 'cropSize' });
    const result = el('canvas', { className: 'crop-result', width: OUT_W, height: OUT_W / RATIO });
    const save = el('button', { type: 'button', className: 'primary', textContent: 'この範囲で保存' });
    const cancel = el('button', { type: 'button', textContent: 'やめる' });
    const editor = el('div', { className: 'crop-editor', hidden: true }, [
      el('span', { className: 'note', textContent: '明るい枠の中がヘッダーになります。枠をドラッグして位置を、下のつまみで大きさを決めてください。' }),
      stage,
      el('label', { className: 'crop-size', htmlFor: 'cropSize' }, ['範囲の大きさ', size]),
      el('span', { className: 'name', textContent: '仕上がり' }),
      result,
      el('div', { className: 'crop-actions' }, [save, cancel])
    ]);

    const section = el('section', { className: 'header-image' }, [
      el('h2', { textContent: 'ヘッダー画像' }),
      el('div', { className: 'field' }, [
        el('span', { className: 'name', textContent: '今のヘッダー' }),
        preview,
        el('label', { className: 'name', htmlFor: 'headerImageFile', textContent: '画像を選ぶ' }),
        file,
        el('span', {
          className: 'note',
          textContent: `${KASPA_SITE()}の画面上部の画像を、好きな画像の一部に差し替えます。画像はこの PC の Chrome の中だけに保存します。`
        }),
        editor,
        el('div', { className: 'crop-actions' }, [remove])
      ])
    ]);
    after.after(section);

    // ---------- 今の画像 ----------
    const showCurrent = async () => {
      const { [KEY]: url } = await chrome.storage.local.get(KEY);
      preview.style.backgroundImage = url ? `url("${url}")` : '';
      preview.textContent = url ? '' : `${KASPA_SITE()}の元の画像`;
      remove.disabled = !url;
    };
    remove.addEventListener('click', async () => {
      await chrome.storage.local.remove(KEY);
      say('ヘッダー画像を元に戻しました');
      showCurrent();
    });

    // ---------- 切り抜き ----------
    // 範囲は元の画像のピクセルで持つ(高さ = 幅 / RATIO)
    let crop = null;
    const maxW = () => Math.min(stageImg.naturalWidth, stageImg.naturalHeight * RATIO);
    const clamp = () => {
      crop.w = Math.min(Math.max(crop.w, 1), maxW());
      crop.x = Math.min(Math.max(crop.x, 0), stageImg.naturalWidth - crop.w);
      crop.y = Math.min(Math.max(crop.y, 0), stageImg.naturalHeight - crop.w / RATIO);
    };
    const draw = () => {
      if (!crop) return;
      clamp();
      const scale = stageImg.clientWidth / stageImg.naturalWidth;
      Object.assign(box.style, {
        left: `${crop.x * scale}px`,
        top: `${crop.y * scale}px`,
        width: `${crop.w * scale}px`,
        height: `${(crop.w / RATIO) * scale}px`
      });
      const ctx = result.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(stageImg, crop.x, crop.y, crop.w, crop.w / RATIO, 0, 0, OUT_W, OUT_W / RATIO);
    };
    new ResizeObserver(draw).observe(stageImg);

    // 大きさを変えても、範囲の中心は動かさない
    size.addEventListener('input', () => {
      const cx = crop.x + crop.w / 2;
      const cy = crop.y + crop.w / RATIO / 2;
      crop.w = (maxW() * Number(size.value)) / 100;
      crop.x = cx - crop.w / 2;
      crop.y = cy - crop.w / RATIO / 2;
      draw();
    });

    let drag = null;
    box.addEventListener('pointerdown', (e) => {
      drag = { px: e.clientX, py: e.clientY, x: crop.x, y: crop.y };
      box.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    box.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const scale = stageImg.clientWidth / stageImg.naturalWidth;
      crop.x = drag.x + (e.clientX - drag.px) / scale;
      crop.y = drag.y + (e.clientY - drag.py) / scale;
      draw();
    });
    const end = () => (drag = null);
    box.addEventListener('pointerup', end);
    box.addEventListener('pointercancel', end);
    box.addEventListener('keydown', (e) => {
      const step = (crop.w / RATIO) * (e.shiftKey ? 1 : 0.1);
      const move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (!move) return;
      e.preventDefault();
      crop.x += move[0];
      crop.y += move[1];
      draw();
    });

    let objectUrl = null;
    const close = () => {
      editor.hidden = true;
      crop = null;
      file.value = '';
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      objectUrl = null;
    };
    cancel.addEventListener('click', close);

    file.addEventListener('change', () => {
      const f = file.files[0];
      if (!f) return;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      objectUrl = URL.createObjectURL(f);
      stageImg.onload = () => {
        editor.hidden = false;
        size.value = '100';
        const w = maxW();
        // 最初は横いっぱい(横長でない画像は幅いっぱい)で、上下の真ん中
        crop = { w, x: (stageImg.naturalWidth - w) / 2, y: (stageImg.naturalHeight - w / RATIO) / 2 };
        draw();
        box.focus();
      };
      stageImg.onerror = () => {
        close();
        say('この画像は読み込めませんでした。JPEG や PNG で試してください', true);
      };
      stageImg.src = objectUrl;
    });

    save.addEventListener('click', async () => {
      if (!crop) return;
      draw();
      try {
        await chrome.storage.local.set({ [KEY]: result.toDataURL('image/jpeg', 0.85) });
        say(`ヘッダー画像を保存しました。開いている${KASPA_SITE()}のページにもすぐ反映されます`);
        close();
        showCurrent();
      } catch (e) {
        say('保存できませんでした。もう少し小さい画像で試してください', true);
      }
    });

    // ヘッダーの高さに合わせて、枠と今のヘッダーの見本の縦横比を変える
    const setHeight = (h) => {
      const height = Number(h) || 60;
      // 中心を保ったまま、新しい縦横比で選び直す(中心は前の縦横比で求める)
      const center = crop && { cx: crop.x + crop.w / 2, cy: crop.y + crop.w / RATIO / 2 };
      RATIO = SCREEN_W / height;
      result.height = Math.round(OUT_W / RATIO);
      preview.style.height = `${Math.round(height / 2)}px`;
      if (crop) {
        const { cx, cy } = center;
        crop.w = (maxW() * Number(size.value)) / 100;
        crop.x = cx - crop.w / 2;
        crop.y = cy - crop.w / RATIO / 2;
        draw();
      }
    };
    setHeight((await chrome.storage.sync.get({ headerHeight: 60 })).headerHeight);
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'sync' && changes.headerHeight) setHeight(changes.headerHeight.newValue);
    });

    await showCurrent();
  };
})();
