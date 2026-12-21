// 設定ページ: 拡張を動かすサイト(UNIVERSAL PASSPORT RX の URL)と、画面の文言で使う呼び名
(() => {
  const S = globalThis.KASPA_SETTINGS; // settings.js

  const el = (tag, props = {}, children = []) => {
    const node = Object.assign(document.createElement(tag), props);
    for (const c of children) if (c) node.append(c);
    return node;
  };

  globalThis.mountSite = async ({ root, say }) => {
    const saved = await chrome.storage.sync.get(S.SITE_DEFAULTS);
    const url = el('input', { type: 'url', id: 'siteUrl', spellcheck: false, value: saved.siteUrl, placeholder: S.SITE_DEFAULTS.siteUrl });
    const name = el('input', { type: 'text', id: 'siteName', spellcheck: false, value: saved.siteName, placeholder: S.SITE_DEFAULTS.siteName });
    const scope = el('span', { className: 'note' });
    const save = el('button', { type: 'button', className: 'primary', textContent: 'このサイトで使う' });
    const back = el('button', { type: 'button', textContent: '初期設定(広島市立大学)に戻す' });

    const showScope = () => {
      const site = S.parseSite(url.value);
      scope.textContent = site
        ? `${site.match} のページで動きます。ログイン後の画面の URL を貼っても、/uprx/ までを使います。`
        : 'https:// で始まる URL を入れてください。';
    };
    url.addEventListener('input', showScope);
    showScope();

    back.addEventListener('click', () => {
      url.value = S.SITE_DEFAULTS.siteUrl;
      name.value = S.SITE_DEFAULTS.siteName;
      showScope();
      say('入力を初期設定に戻しました。「このサイトで使う」で保存します');
    });

    save.addEventListener('click', async () => {
      const site = S.parseSite(url.value);
      if (!site) {
        say('https:// で始まる URL を入れてください', true);
        return;
      }
      // 許可の確認は押した直後に出す必要があるので、ほかの処理より先に呼ぶ
      let granted = false;
      try {
        granted = await chrome.permissions.request({ origins: [site.origin] });
      } catch (e) {
        say('このサイトへのアクセスの許可を求められませんでした。設定を新しいタブで開いてやり直してください', true);
        return;
      }
      if (!granted) {
        say('サイトへのアクセスが許可されなかったので、保存しませんでした', true);
        return;
      }
      const before = S.parseSite(saved.siteUrl);
      saved.siteUrl = site.url;
      saved.siteName = name.value.trim() || S.SITE_DEFAULTS.siteName;
      url.value = saved.siteUrl;
      name.value = saved.siteName;
      showScope();
      await chrome.storage.sync.set({ siteUrl: saved.siteUrl, siteName: saved.siteName });
      // 前のサイトで追加した許可は返す(初期設定のサイトは manifest の権限なので外れない)
      if (before && before.origin !== site.origin) chrome.permissions.remove({ origins: [before.origin] }).catch(() => {});
      say(`保存しました。${site.url} のページを開き直すと、そこで動きます`);
    });

    root.append(
      el('h2', { textContent: '対象のサイト' }),
      el('div', { className: 'field' }, [
        el('label', { htmlFor: 'siteUrl', className: 'name', textContent: 'UNIVERSAL PASSPORT RX の URL' }),
        url,
        scope
      ]),
      el('div', { className: 'field' }, [
        el('label', { htmlFor: 'siteName', className: 'name', textContent: '呼び名' }),
        name,
        el('span', { className: 'note', textContent: '拡張の画面やメッセージ、保存フォルダ名(空のとき)に使います。' })
      ]),
      el('div', { className: 'field site-actions' }, [save, back])
    );
  };
})();
