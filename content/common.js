// 各機能で共通に使うユーティリティ
(() => {
  const K = (globalThis.KASPA = globalThis.KASPA || {});

  const { DEFAULTS, PAUSED, isPaused, resolve } = globalThis.KASPA_SETTINGS; // settings.js

  K.sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // 拡張の API(テスト時は globalThis.__kaspaShim で差し替え可能)
  K.send = (msg) =>
    globalThis.__kaspaShim ? globalThis.__kaspaShim.send(msg) : chrome.runtime.sendMessage(msg);

  K.getSettings = async () => {
    if (globalThis.__kaspaShim) return resolve(globalThis.__kaspaShim.settings);
    try {
      // 一時停止中は、保存した設定を変えずに、すべての機能をオフとして扱う
      if (await isPaused()) return resolve({ ...PAUSED, rootFolder: (await chrome.storage.sync.get(DEFAULTS)).rootFolder });
      return resolve(await chrome.storage.sync.get(DEFAULTS));
    } catch (e) {
      return resolve({});
    }
  };

  K.isAjaxBusy = () => {
    const v = document.documentElement.dataset.kaspaAjax;
    return v !== undefined && v !== '0';
  };

  // Ajax が落ち着く(連続 3 回アイドル)まで待つ
  K.waitAjaxIdle = async (timeout = 30000) => {
    await K.sleep(300);
    const end = Date.now() + timeout;
    let stable = 0;
    while (Date.now() < end) {
      if (!K.isAjaxBusy()) {
        if (++stable >= 3) return;
      } else {
        stable = 0;
      }
      await K.sleep(100);
    }
    throw new Error(`${KASPA_SITE()}の応答待ちがタイムアウトしました`);
  };

  K.waitFor = async (fn, timeout = 15000, interval = 100) => {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      const v = fn();
      if (v) return v;
      await K.sleep(interval);
    }
    return null;
  };

  K.byId = (id) => document.getElementById(id);

  // ダイアログ(PrimeFaces)が開いているか
  K.isDialogOpen = (el) => !!el && el.getAttribute('aria-hidden') === 'false';

  // 現在表示中の授業("<授業コード><授業名>")。クラスプロファイル外では null
  K.getCourse = () => {
    const f = K.byId('functionHeaderForm');
    if (!f) return null;
    const line = f.innerText
      .split('\n')
      .map((s) => s.trim())
      .find(Boolean);
    return line || null;
  };

  K.isErrorPage = () => document.title === 'Error Page';

  // 画面に表示されている要素か
  // (カスパのダイアログは position: fixed で、offsetParent では判定できない)
  K.isVisible = (el) => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';

  // 「サーバーとの通信中にエラーが発生しました」(カスパの ajaxErrorDlg)のような通信エラーが画面に出ていれば、その文言
  // (資料名などを誤検知しないよう「発生」まで含めて見る)
  const SERVER_ERROR = /サーバー?(との|への|に)?.{0,4}(接続|通信).{0,6}エラーが.{0,4}発生/;
  K.getServerError = () => {
    const line = (document.body.innerText || '').split('\n').find((s) => SERVER_ERROR.test(s));
    return line ? line.trim() : null;
  };

  // 通信エラーのダイアログが閉じられる形なら閉じる
  K.dismissServerError = () => {
    for (const dlg of document.querySelectorAll('.ui-dialog')) {
      if (!SERVER_ERROR.test(dlg.innerText) || !K.isVisible(dlg)) continue;
      const close =
        dlg.querySelector('.ui-dialog-titlebar-close') ||
        [...dlg.querySelectorAll('button')].find((b) => /^(OK|閉じる)$/i.test(b.innerText.trim()));
      if (close) close.click();
    }
  };

  // カスパのエラー/警告メッセージダイアログの中身
  K.getMessages = () =>
    [...document.querySelectorAll('#errorMessageDialog li, #warningMessageDialog li')]
      .map((e) => e.innerText.trim())
      .filter(Boolean);

  // バルク処理中か(戻るボタンなど他機能の抑止用)
  K.JOB_KEY = 'kaspaBulkJob';
  K.isJobRunning = () => {
    try {
      return !!sessionStorage.getItem(K.JOB_KEY);
    } catch (e) {
      return false;
    }
  };

  // 画面右下に一時的な通知を出す
  K.toast = (text, ms = 3000) => {
    const el = document.createElement('div');
    el.className = 'kaspa-toast';
    el.textContent = text;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), ms);
  };
})();
