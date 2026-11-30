// 設定で選んだ不要な欄を隠す(要素は消さず、見た目だけ)
// ホームの「重要・期限あり」欄は、ボードの中身と合わせて判断するので home-board.js で扱う
(() => {
  const K = globalThis.KASPA;
  if (!K || K.declutterLoaded) return;
  K.declutterLoaded = true;

  (async () => {
    const settings = await K.getSettings();
    const { classList } = document.documentElement;
    classList.toggle('kaspa-hide-login-info', !!settings.hideLoginInfo);
    classList.toggle('kaspa-hide-footer', !!settings.hideFooter);
  })();
})();
