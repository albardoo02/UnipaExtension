// Enter キーで、入力欄に対応するボタン(検索・登録など)を押す
//
// いちぽるは input での Enter を keypress で打ち消しているため、そのままでは何も起きない。
// ここでは keydown の段階で受け取り、画面上のボタンをクリックする。
//   1. メッセージのダイアログ → ボタンが1つだけなら押す(OK・閉じる)
//   2. 入力欄 → 近い方から順に「検索」などのボタンを探して押す
//   3. チェックボックスや何も選んでいないとき → 画面に1つだけある「検索」を押す
// 提出・回答・確定・削除など、押し間違えると困るボタンは対象にしない
(() => {
  const K = globalThis.KASPA;
  if (!K || K.enterLoaded) return;
  K.enterLoaded = true;

  const SEARCH = /^(検索|検索する|絞り?込み?|絞り込む)$/;
  // 同じ枠に文字の入力欄が1つだけのときに限って押すもの(授業メモの登録など)
  const SINGLE = /^(登録|追加|保存|適用|表示|反映|この検索条件を保存)$/;
  const MAX_SINGLE_DEPTH = 3;
  // 検索より先にこれらが見つかる欄は検索条件ではない(外側の検索を押すと入力が失われる)
  const COMMIT = /^(登録|提出|回答|確定|送信|申込|一時保存|保存|更新)/;

  const label = (b) => (b.innerText || b.value || '').trim();
  const usable = (b) =>
    K.isVisible(b) && !b.disabled && b.getAttribute('aria-disabled') !== 'true' && !b.classList.contains('ui-state-disabled');
  const buttonsIn = (root) =>
    [...root.querySelectorAll('button, input[type="submit"], input[type="button"]')].filter(
      (b) => usable(b) && !b.closest('[class*="kaspa-"]')
    );
  const isSearch = (b) => b.classList.contains('btnSearch') || SEARCH.test(label(b));
  // PrimeFaces のプルダウン用の見えない入力欄
  const isMenuFocus = (el) => /_focus$/.test(el.id) && !!el.closest('.ui-selectonemenu');
  const isTextField = (el) =>
    el.tagName === 'INPUT' && /^(text|search|number|tel|email|url|date|time|month)$/.test(el.type) && !isMenuFocus(el);
  const textFieldsIn = (root) =>
    [...root.querySelectorAll('input, textarea')].filter((el) => (isTextField(el) || el.tagName === 'TEXTAREA') && K.isVisible(el));

  // 一番手前のダイアログ(aria-hidden を持たない jQuery UI のものも含む)
  const topDialog = () =>
    [...document.querySelectorAll('.ui-dialog')]
      .filter((d) => d.getAttribute('aria-hidden') !== 'true' && K.isVisible(d))
      .sort((a, b) => (Number(b.style.zIndex) || 0) - (Number(a.style.zIndex) || 0))[0] || null;

  const onlyOne = (list) => (list.length === 1 ? list[0] : null);

  // 入力欄から外側へたどり、最初に見つかった枠のボタンを使う。1つに決まらなければ押さない
  const buttonForField = (field, dialog) => {
    let depth = 0;
    for (let box = field.parentElement; box && box !== document.body; box = box.parentElement) {
      depth++;
      const buttons = buttonsIn(box);
      const search = buttons.filter(isSearch);
      if (search.length) return onlyOne(search);
      // クラスプロファイルのテスト・課題では、解答の入力中に登録などを押さない
      if (depth <= MAX_SINGLE_DEPTH && !K.getCourse() && textFieldsIn(box).length === 1) {
        const single = buttons.filter((b) => SINGLE.test(label(b)));
        if (single.length) return onlyOne(single);
      }
      if (buttons.some((b) => COMMIT.test(label(b)))) return null;
      if (box === dialog || box.tagName === 'FORM') break;
    }
    return null;
  };

  // 押すべきボタン。{ focus } は選ぶだけ(もう一度 Enter で押せる)。null なら何もしない
  K.findEnterTarget = (el) => {
    const dialog = topDialog();
    if (dialog) {
      const inside = dialog.contains(el) && el !== dialog;
      if (inside) {
        // 入力欄以外(ボタンなど)は本来の動きに任せる
        const button = isTextField(el) && buttonForField(el, dialog);
        return button ? { button } : null;
      }
      const buttons = buttonsIn(dialog);
      if (buttons.length === 1) return { button: buttons[0] };
      // はい・いいえを選ぶ確認は勝手に進めない
      if (dialog.classList.contains('ui-confirm-dialog') && buttons.length) return { focus: buttons[0] };
      const search = onlyOne(buttons.filter(isSearch));
      return search ? { button: search } : { focus: null }; // 背後のボタンは押させない
    }
    if (isTextField(el)) {
      const button = buttonForField(el, null);
      return button && { button };
    }
    const neutral =
      el === document.body ||
      el === document.documentElement ||
      isMenuFocus(el) ||
      (el.tagName === 'INPUT' && /^(checkbox|radio)$/.test(el.type));
    const search = neutral && onlyOne(buttonsIn(document).filter(isSearch));
    return search ? { button: search } : null;
  };

  let enabled = false; // 設定を読み終えたら有効になる
  let last = 0;

  // 値の変更をいちぽるに伝える(change で通信する欄がある)。通信が起きたら終わるまで待ち、
  // その間に画面が差し替えられていることがあるので、ボタンを探し直して押す
  const press = async (el, button) => {
    if (isTextField(el)) el.blur();
    await K.sleep(0);
    if (K.isAjaxBusy()) {
      try {
        await K.waitAjaxIdle();
      } catch (e) {
        return;
      }
      const field = el.isConnected ? el : el.id && document.getElementById(el.id);
      const again = field && K.findEnterTarget(field);
      if (!again || !again.button) return;
      button = again.button;
    }
    if (button.isConnected && usable(button)) button.click();
  };

  window.addEventListener(
    'keydown',
    (e) => {
      if (!enabled || e.key !== 'Enter') return;
      if (e.defaultPrevented || e.isComposing || e.keyCode === 229) return; // 日本語変換の確定
      if (e.ctrlKey || e.altKey || e.shiftKey || e.metaKey) return;
      const el = e.target;
      if (!el || !el.closest || el.isContentEditable || /^(TEXTAREA|SELECT)$/.test(el.tagName)) return;
      // いちぽるや部品が自分で Enter を扱うもの、拡張が足した入力欄
      if (el.closest('.ctrl-enter, .ui-autocomplete, .ui-column-filter, .ui-paginator, [class*="kaspa-"]')) return;
      if (K.isJobRunning() || K.isOverlayOpen()) return;
      const target = K.findEnterTarget(el);
      if (!target) {
        if (!e.repeat) last = Date.now(); // 選ばれているボタンが押された直後に、開いたダイアログまで進めない
        return;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      const now = Date.now();
      const tooSoon = e.repeat || now - last < 500; // 押しっぱなし・連打対策
      last = now;
      if (tooSoon || K.isAjaxBusy()) return;
      if (target.button) press(el, target.button);
      else if (target.focus) target.focus.focus();
    },
    true
  );

  K.getSettings().then((s) => {
    enabled = !!s.enterKey;
  });
})();
