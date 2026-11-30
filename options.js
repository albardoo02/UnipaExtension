const $ = (id) => document.getElementById(id);

globalThis.mountSettings({ root: $('settings'), status: $('status'), full: true }).then(({ reset }) => {
  $('reset').addEventListener('click', () => {
    if (confirm('すべての設定を初期状態に戻します。よろしいですか？')) reset();
  });
});
