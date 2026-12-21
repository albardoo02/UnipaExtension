const $ = (id) => document.getElementById(id);

const S = globalThis.KASPA_SETTINGS;

// 呼び名(settings.js で一元管理)を読み込んでから画面を作る
S.siteReady.then(() => {
  S.showSiteName(`${S.site()}拡張`);
  S.onSiteName(() => location.reload());
  globalThis.mountSettings({ root: $('settings'), status: $('status'), full: false });
  globalThis.mountPause({ button: $('pause') });
});
$('open').addEventListener('click', () => chrome.runtime.openOptionsPage());
