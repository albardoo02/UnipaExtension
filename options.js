const $ = (id) => document.getElementById(id);

let sayTimer = null;
const say = (text, isError) => {
  const status = $('status');
  status.textContent = text;
  status.classList.toggle('error', !!isError);
  clearTimeout(sayTimer);
  if (!isError) sayTimer = setTimeout(() => (status.textContent = ''), 4000);
};

globalThis.mountSettings({ root: $('settings'), status: $('status'), full: true }).then(({ reset }) => {
  // ヘッダー画像はテーマの欄のすぐ下に置く
  globalThis.mountHeaderImage({ after: $('theme').closest('section'), say });
  $('reset').addEventListener('click', async () => {
    if (!confirm('すべての設定を初期状態に戻します(ヘッダー画像も元に戻します)。よろしいですか？')) return;
    await chrome.storage.local.remove('headerImage');
    reset();
  });
});
