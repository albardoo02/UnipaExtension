const $ = (id) => document.getElementById(id);

let sayTimer = null;
const say = (text, isError) => {
  const status = $('status');
  status.textContent = text;
  status.classList.toggle('error', !!isError);
  clearTimeout(sayTimer);
  if (!isError) sayTimer = setTimeout(() => (status.textContent = ''), 4000);
};

// いちぽるのヘッダーのパネルの中で開いたとき(?embed=1)。見出しを省き、Esc でパネルを閉じる
if (new URLSearchParams(location.search).has('embed')) {
  document.body.classList.add('embed');
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !e.defaultPrevented) window.parent.postMessage({ kaspa: 'closePanel' }, '*');
  });
}

globalThis.mountPause({ button: $('pause'), title: $('pauseTitle'), note: $('pauseNote') });

globalThis.mountSettings({ root: $('settings'), status: $('status'), full: true }).then(({ reset }) => {
  // ヘッダー画像はテーマの欄のすぐ下に置く
  globalThis.mountHeaderImage({ after: $('theme').closest('section'), say });
  $('reset').addEventListener('click', async () => {
    if (!confirm('すべての設定を初期状態に戻します(ヘッダー画像も元に戻します)。よろしいですか？')) return;
    await chrome.storage.local.remove('headerImage');
    reset();
  });
});
